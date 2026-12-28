package vn.aiilab.aiigrow.maycon

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import vn.aiilab.aiigrow.maycon.logic.Cong
import vn.aiilab.aiigrow.maycon.logic.CuaGoi
import vn.aiilab.aiigrow.maycon.logic.HEN_LAI_MS
import vn.aiilab.aiigrow.maycon.logic.ThuGhepGoi
import vn.aiilab.aiigrow.maycon.logic.loiGhepGoiVinhVien
import vn.aiilab.aiigrow.maycon.logic.KetChon
import vn.aiilab.aiigrow.maycon.logic.KetQuaCho
import vn.aiilab.aiigrow.maycon.logic.duocMienChan
import vn.aiilab.aiigrow.maycon.logic.choLaiMs
import vn.aiilab.aiigrow.maycon.logic.docKetQuaCho
import vn.aiilab.aiigrow.maycon.logic.MocPhut
import vn.aiilab.aiigrow.maycon.logic.capNhatMoc
import vn.aiilab.aiigrow.maycon.logic.truMoc
import vn.aiilab.aiigrow.maycon.logic.MoTamOffline
import vn.aiilab.aiigrow.maycon.logic.LenhGo
import vn.aiilab.aiigrow.maycon.logic.NhacGio
import vn.aiilab.aiigrow.maycon.logic.PhanHoiNhip
import vn.aiilab.aiigrow.maycon.logic.giayConTruocKhoa
import vn.aiilab.aiigrow.maycon.logic.giayToiNgu
import vn.aiilab.aiigrow.maycon.logic.vanBiMat
import vn.aiilab.aiigrow.maycon.logic.noiDungNhac
import vn.aiilab.aiigrow.maycon.logic.hoaDau
import vn.aiilab.aiigrow.maycon.logic.tieuDeNhac
import vn.aiilab.aiigrow.maycon.logic.TrangThai
import vn.aiilab.aiigrow.maycon.logic.demNguocConLai
import vn.aiilab.aiigrow.maycon.logic.docPhanHoiNhip
import vn.aiilab.aiigrow.maycon.logic.gioDiaPhuong
import vn.aiilab.aiigrow.maycon.logic.goiAndroid
import vn.aiilab.aiigrow.maycon.logic.laKhoa
import vn.aiilab.aiigrow.maycon.logic.phutGiaiTri
import vn.aiilab.aiigrow.maycon.logic.quyetDinh
import vn.aiilab.aiigrow.maycon.logic.thanGhepToken
import vn.aiilab.aiigrow.maycon.logic.choThuLaiGhepMs
import vn.aiilab.aiigrow.maycon.logic.loiGhepNenThuLai
import vn.aiilab.aiigrow.maycon.logic.thanNhip
import vn.aiilab.aiigrow.maycon.logic.truGoi
import vn.aiilab.aiigrow.maycon.logic.SoPhutBe
import vn.aiilab.aiigrow.maycon.logic.beGhiPhut
import vn.aiilab.aiigrow.maycon.logic.boViecCho
import vn.aiilab.aiigrow.maycon.logic.XetXinVayCho
import vn.aiilab.aiigrow.maycon.logic.cauLuuXinVay
import vn.aiilab.aiigrow.maycon.logic.cauXinVayKhongGui
import vn.aiilab.aiigrow.maycon.logic.xetXinVayCho
import vn.aiilab.aiigrow.maycon.logic.CAU_CHO_MANG_LUAT
import vn.aiilab.aiigrow.maycon.logic.LuatBe
import vn.aiilab.aiigrow.maycon.logic.chonLuatBe
import vn.aiilab.aiigrow.maycon.logic.docGoiOffline
import vn.aiilab.aiigrow.maycon.logic.catGoiBe
import vn.aiilab.aiigrow.maycon.logic.goiOfflineJson
import vn.aiilab.aiigrow.maycon.logic.phutTieuTuMoc
import vn.aiilab.aiigrow.maycon.logic.UyQuyen
import vn.aiilab.aiigrow.maycon.logic.nenEpNhipViQuyen
import java.time.Instant

/**
 * Dịch vụ tiền cảnh thường trực: nhịp máy chủ (mặc định 60 giây), đếm phút, quyết định, thực thi, cập nhật thông báo + màn khoá.
 * Thông báo thường trực «AiiGrow đang bật — Ba Mẹ quản lý máy này» — Con luôn biết máy đang được quản lý.
 */
class DichVuNhip : Service() {
    private lateinit var luong: HandlerThread
    private var threadCho: Thread? = null
    @Volatile private var dangChay = false     // luồng «chờ thay đổi» (P1 07/11)
    private lateinit var h: Handler
    @Volatile private var lanGoiMayChu = 0L
    private var lanGuiHangDoi = 0L
    private var nhac = NhacGio()
    private var daBaoDemNguoc = 0L          // khoaTu của lượt đếm ngược đã bật thông báo
    private var trinhDuyet: Set<String> = emptySet()
    private var lanQuetTrinhDuyet = 0L
    private val dsApp by lazy { DanhSachApp(this) }
    /** #1369: quyền đã báo máy chủ trong nhịp thành công gần nhất (luồng mạng ghi, vòng áp luật đọc) + mốc lần ép nhịp vì quyền đổi. */
    @Volatile private var quyenDaGui: UyQuyen? = null
    private var lanEpQuyen = 0L
    /** #1369: Con tắt / bật «Truy cập dữ liệu sử dụng» trong Cài đặt ⇒ xét lại ngay (vòng áp luật thấy quyền đổi ⇒ ép nhịp). */
    private val ngheUsage = android.app.AppOpsManager.OnOpChangedListener { _, goi ->
        if (goi == packageName && ::h.isInitialized) h.post { try { vong(false) } catch (e: Exception) { NhatKy.canh(TAG, "vòng nhịp lỗi", e) } }
    }
    private val nhanCaiApp = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            DoPhut.lamMoiDaCai()
            dsApp.coSuKienGoi(i.data?.schemeSpecificPart)   // cài / gỡ / cập nhật ⇒ gửi phần đổi danh sách app sớm
            h.post { lanQuetTrinhDuyet = 0 }                 // trình duyệt mới cài ⇒ quét lại ngay (biến của luồng nhịp)
            if (i.action == Intent.ACTION_PACKAGE_ADDED) h.post { vong(true) }   // app mới cài ⇒ xét «chưa xếp» ngay
        }
    }

    /** #1008: màn hình tắt / bật — máy dùng chung tắt màn hình liên tục ≥ 60 giây ⇒ tự đăng xuất bé (TuDangXuatMay). */
    private val nhanManHinh = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val now = System.currentTimeMillis()
            when (i.action) {
                Intent.ACTION_SCREEN_OFF -> TuDangXuatMay.manTat(now)
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> h.post { TuDangXuatMay.manBat(this@DichVuNhip, now) }
            }
            // #1136: màn tắt / khoá ≥ 30 phút rồi bé vào lại (mở khoá; máy không có màn khoá thì lúc bật màn) ⇒ lượt hỏi nhiệm vụ
            try {
                when (i.action) {
                    Intent.ACTION_SCREEN_OFF -> HoiNhiemVuMay.manTat(c, now)
                    Intent.ACTION_USER_PRESENT -> HoiNhiemVuMay.manMo(c, now)
                    Intent.ACTION_SCREEN_ON -> if (!(c.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager).isKeyguardLocked) HoiNhiemVuMay.manMo(c, now)
                }
                if (i.action != Intent.ACTION_SCREEN_OFF) h.post { vong(false) }   // xét lượt hỏi ngay, không chờ vòng 5 giây
            } catch (e: Exception) { NhatKy.canh(TAG, "hỏi nhiệm vụ (màn hình) lỗi", e) }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        NhatKy.gan(this)
        NhatKy.tin(TAG, "dịch vụ bật — bản ${BuildConfig.VERSION_NAME}, Device Owner=${QuanTri.laDeviceOwner(this)}")
        taoKenh(this)
        batTienCanh()
        luong = HandlerThread("aiigrow-nhip").apply { start() }
        h = Handler(luong.looper)
        dangChayDV = this   // sau khi có h (goMayBangMaBaMe post vào h)
        ContextCompat.registerReceiver(this, nhanCaiApp, IntentFilter(Intent.ACTION_PACKAGE_ADDED).apply {
            addAction(Intent.ACTION_PACKAGE_REMOVED); addAction(Intent.ACTION_PACKAGE_REPLACED)
            addAction(Intent.ACTION_PACKAGE_CHANGED)   // bật / tắt activity launcher
            addDataScheme("package") },
            ContextCompat.RECEIVER_NOT_EXPORTED)
        // ACTION_SCREEN_* chỉ nhận bằng đăng ký động (hệ thống phát, không cần exported)
        ContextCompat.registerReceiver(this, nhanManHinh, IntentFilter(Intent.ACTION_SCREEN_OFF).apply {
            addAction(Intent.ACTION_SCREEN_ON); addAction(Intent.ACTION_USER_PRESENT) }, ContextCompat.RECEIVER_NOT_EXPORTED)
        try { (getSystemService(APP_OPS_SERVICE) as android.app.AppOpsManager).startWatchingMode(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS, packageName, ngheUsage) }
        catch (e: Exception) { NhatKy.canh(TAG, "chưa nghe được quyền dữ liệu sử dụng", e) }
        h.post(::lap)
        dangChay = true
        threadCho = Thread(::vongChoThayDoi, "aiigrow-cho").apply { isDaemon = true; start() }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (daGo && ::h.isInitialized) {
            // #1093: bản dịch vụ này đã gỡ (đang tắt). Được bật lại trước khi kịp huỷ: đã ghép lại + không còn lệnh gỡ ⇒ chạy lại bình thường;
            //     còn lại ⇒ tắt tiếp (startForegroundService vẫn cần startForeground trước)
            batTienCanh()
            val k = Kho(this)
            if (k.token != null && k.lenhGo == null) { daGo = false; h.post(::lap) }
            else {
                if (k.lenhGo != null) h.post { thucHienGo(this) }   // lệnh gỡ mới đến trong lúc bản này đang tắt ⇒ làm luôn
                try { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() } catch (_: Exception) {}
                return START_NOT_STICKY
            }
        }
        if (intent?.action == HANH_DONG_LAM_MOI && ::h.isInitialized) h.post { vong(true) }
        if (intent?.action == HANH_DONG_AP && ::h.isInitialized) h.post { vong(false) }   // áp ngay, không ép gọi máy chủ (mã offline)
        if (intent?.action == HANH_DONG_GO && ::h.isInitialized) h.post { goTaiMay() }   // #1093 (lệnh đọc từ k.lenhGo)
        if (intent?.action == TuDangXuatMay.HANH_DONG_GIU && ::h.isInitialized) h.post { TuDangXuatMay.giuLai(this) }   // #1008 «Con vẫn đang dùng»
        return START_STICKY
    }

    /** #709: Con vuốt AiiGrow khỏi gần đây — máy hãng (Xiaomi, Oppo…) giết tiến trình ngay sau đây và không tôn trọng START_STICKY ⇒ hẹn
     *  báo thức bật lại dịch vụ sau vài giây (máy thuần: dịch vụ tiền cảnh vẫn chạy, lượt bật lại chỉ là onStartCommand rỗng). */
    override fun onTaskRemoved(rootIntent: Intent?) {
        try {
            val am = getSystemService(ALARM_SERVICE) as android.app.AlarmManager
            val pi = PendingIntent.getBroadcast(this, 3, Intent(this, KhoiDong::class.java).setAction(KhoiDong.HEN_LAI),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            // Android 12+: bật dịch vụ tiền cảnh từ báo thức chỉ được khi app đã bỏ tối ưu pin (thẻ quyền ở màn chính xin điều này;
            //     Device Owner được miễn sẵn) — không xin quyền báo thức chính xác (Ba Mẹ phải bật tay, không đáng cho một lượt hẹn lại)
            am.setAndAllowWhileIdle(android.app.AlarmManager.ELAPSED_REALTIME_WAKEUP, android.os.SystemClock.elapsedRealtime() + HEN_LAI_MS, pi)
            NhatKy.tin(TAG, "app bị vuốt khỏi gần đây — hẹn bật lại dịch vụ")
        } catch (e: Exception) { NhatKy.canh(TAG, "chưa hẹn bật lại được", e) }
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        if (dangChayDV === this) dangChayDV = null
        dangChay = false
        threadCho?.interrupt()
        try { unregisterReceiver(nhanCaiApp) } catch (_: Exception) {}
        try { unregisterReceiver(nhanManHinh) } catch (_: Exception) {}
        try { (getSystemService(APP_OPS_SERVICE) as android.app.AppOpsManager).stopWatchingMode(ngheUsage) } catch (_: Exception) {}
        dsApp.dung()
        luong.quitSafely()
        super.onDestroy()
    }

    private fun lap() {
        if (daGo) return
        if (Kho(this).lenhGo != null) { goTaiMay(); return }   // #1093: lệnh gỡ bằng mã còn dở (tiến trình chết trước khi gỡ xong)
        try { vong(false) } catch (e: Exception) { NhatKy.canh(TAG, "vòng nhịp lỗi", e) }
        val k = Kho(this)
        h.postDelayed(::lap, if (k.cheDoThu) 3_000 else 5_000)
    }

    /**
     * P1 (07/11): «Ba Mẹ bấm ⇒ máy Con áp trong ≤5 giây». Giữ MỘT long-poll liên tục tới /api/device/cho-thay-doi (máy chủ giữ ≤ ~25 giây);
     * Ba Mẹ đổi gì ⇒ máy chủ trả ngay ⇒ ép vòng nhịp (gọi nhip + áp). Vòng 60 giây trong `vong()` vẫn là dự phòng. Lỗi ⇒ lùi dần 2–30 giây;
     * máy chủ cũ (404) ⇒ nghỉ 5 phút. Luồng riêng: mạng treo ở đây không chặn việc áp luật.
     */
    private fun vongChoThayDoi() {
        var ver: Long? = null
        var loi = 0
        var tokenCu: String? = null
        while (dangChay) {
            var cho = 0L
            try {
                val k = Kho(this)
                if (k.cheDoThu || k.token == null) { ver = null; Thread.sleep(5_000); continue }
                if (k.token != tokenCu) { ver = null; tokenCu = k.token }   // ghép lại ⇒ lấy mốc mới
                val t0 = System.currentTimeMillis()
                val r: KetQuaCho = docKetQuaCho(MayChu(k.mayChu, k.token, docMs = 40_000).choThayDoi(ver).toString())
                    ?: throw java.io.IOException("cho-thay-doi trả sai định dạng")
                loi = 0
                if (ver != null && r.doi) { Log.i(TAG, "Ba Mẹ vừa đổi gì đó (v${r.phienBan}) — nhịp ngay"); if (::h.isInitialized) h.post { vong(true) } }
                ver = r.phienBan
                cho = choLaiMs(0, r, System.currentTimeMillis() - t0)
            } catch (e: InterruptedException) { return
            } catch (e: MayChu.Loi) {
                if (e.http == 404) { cho = 60_000; loi = 0 } else { loi++; cho = choLaiMs(loi, null, 0) }
            } catch (e: Exception) { loi++; cho = choLaiMs(loi, null, 0) }
            if (cho > 0) try { Thread.sleep(cho) } catch (_: InterruptedException) { return }
        }
    }

    private fun batTienCanh() {
        val n = thongBao(this, null)
        if (Build.VERSION.SDK_INT >= 34) {
            val loai = if (QuanTri.laDeviceOwner(this)) ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED else ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            startForeground(MA_TB, n, loai)
        } else startForeground(MA_TB, n)
    }

    /** Một vòng: lấy chính sách (máy chủ ≤ mỗi 60 giây, hoặc tệp thử), đo, quyết, áp. */
    private fun vong(epGoi: Boolean) {
        if (daGo) return
        val k = Kho(this)
        val nowMay = System.currentTimeMillis()
        val ph0: PhanHoiNhip? = if (k.cheDoThu) {
            try { docPhanHoiNhip(k.tepThu.readText()) } catch (e: Exception) { NhatKy.canh(TAG, "tệp thử hỏng", e); null }
        } else {
            // #1369: quyền vừa đổi so với lần đã báo (Con tắt Quản trị thiết bị / Trợ năng / dữ liệu sử dụng, hoặc bật lại) ⇒ nhịp ngay
            //     ⇒ máy chủ cảnh báo + đẩy thông báo Ba Mẹ trong vài giây thay vì chờ nhịp 60 giây
            var ep = epGoi
            if (!ep && k.token != null) {
                val uq = uyQuyen()
                if (nenEpNhipViQuyen(quyenDaGui, uq, nowMay, lanEpQuyen)) {
                    lanEpQuyen = nowMay; ep = true
                    NhatKy.tin(TAG, "quyền AiiGrow vừa đổi (quản trị=${uq.admin}, trợ năng=${uq.troNang}, dữ liệu sử dụng=${uq.usage}) — báo máy chủ ngay")
                }
            }
            goiMayChuNen(k, ep, nowMay)
            dsApp.kich(k)   // gửi app đã cài thật (Ba Mẹ chọn chặn) — chạy luồng riêng, không chặn thực thi
            k.phanHoi?.let { try { docPhanHoiNhip(it) } catch (_: Exception) { null } }
        }
        if (ph0 == null) { capNhatThongBao(null); return }
        if (k.cheDoThu) ph0.maOfflineBiMat?.let { if (it != k.maOfflineBiMat) k.maOfflineBiMat = it }   // thử mã offline không cần máy chủ
        val anhCong = PinMay.anh(k, nowMay)
        // #1136: lượt hỏi «Con còn nhiệm vụ nào chưa làm không?» (chỉ nhắc nhở — không đổi khoá / mở)
        try {
            if (k.cheDoThu) k.tepThu.takeIf { it.exists() }?.let { HoiNhiemVuMay.theoTepThu(k, it.readText()) }
            HoiNhiemVuMay.xet(this, k, anhCong, nowMay)
        } catch (e: Exception) { NhatKy.canh(TAG, "xét hỏi nhiệm vụ lỗi", e) }
        // #1008: máy dùng chung — không thao tác N phút / tắt màn hình ≥ 60 giây ⇒ tự đăng xuất bé (đổi cổng ở vòng sau, roiMay gọi apNgay)
        try { TuDangXuatMay.xet(this, k, nowMay) } catch (e: Exception) { NhatKy.canh(TAG, "tự đăng xuất lỗi", e) }
        // #337: máy chung đổi bé lúc mất mạng ⇒ nhịp cuối là của bé trước: dùng gói luật của ĐÚNG bé đang dùng; chưa có gói ⇒ khoá tới khi có mạng
        val luat = luatTheoBe(k, ph0, anhCong)
        val tuGoi = luat is LuatBe.TuGoi
        val choMang = luat == LuatBe.ChoMang
        val ph = (luat as? LuatBe.TuGoi)?.ph ?: ph0
        // phiên điểm máy này đã biết là hết mà luật nhớ (nhịp máy lỗi) vẫn ghi ⇒ không mở giải trí theo phiên đó nữa
        val cs = ph.chinhSach.let { c -> if (c.phien != null && c.phien.id == k.phienHet) c.copy(phien = null) else c }
        val now = Instant.ofEpochMilli(nowMay + if (k.cheDoThu) 0 else k.lechGioMs)
        val dung = DoPhut.homNay(this, cs.tz, nowMay)
        val lech = if (k.cheDoThu) 0 else k.lechGioMs
        // mở tạm bằng mã offline (đồng hồ máy) ⇒ quy về đồng hồ máy chủ như `now`
        // L13: «Ba Mẹ đang dùng máy» (máy chủ hoặc mã gõ lúc mất mạng) ⇒ mở hết tới hạn như mã offline (thắng giờ ngủ / khoá); hết hạn ⇒ chọn tên
        //     mọi hạn trong PinMay đã ở GIỜ MÁY (hạn máy chủ trừ lechGioMs khi nhận) ⇒ cộng `lech` đúng MỘT lần như mã offline. Đọc Kho một lần / vòng.
        val cong = anhCong.cong
        val baMe = if (cong == Cong.BA_ME) anhCong.baMeDen else 0L
        val moOff = listOfNotNull(MoTamOffline.doc(k.moTamOffline).takeIf { it.dangMo(nowMay) }?.moDen, baMe.takeIf { it > 0 }).maxOrNull()
            ?.let { Instant.ofEpochMilli(it + lech) }
        val laDo = QuanTri.laDeviceOwner(this)
        if (laDo && nowMay - lanQuetTrinhDuyet > 60_000) { trinhDuyet = DoPhut.trinhDuyet(this); lanQuetTrinhDuyet = nowMay }
        val daCai = DoPhut.daCai(this)
        // L13 máy DÙNG CHUNG: UsageStats đếm phút cả máy ⇒ phút của bé = phút cả máy − mốc lúc bé vào (bé trước / Ba Mẹ dùng không tính cho bé sau).
        //     Mốc phút lúc nhịp cũng trừ cùng mốc ⇒ phần «đếm thêm từ nhịp cuối» trong QuyetDinh không đổi. Máy riêng / máy chủ cũ: mốc null.
        val phutCaMay = phutGiaiTri(dung, goiAndroid(cs.giaiTri))
        val mocCu = MocPhut.doc(k.mocBe)
        //     Máy riêng: mốc = phút trong lúc Ba Mẹ dùng (không trừ giờ bé).
        val moc = capNhatMoc(mocCu, anhCong.hs != null && anhCong.nd != null, anhCong.hs?.mayRieng == false, cong, anhCong.nd?.conId,
            gioDiaPhuong(now, cs.tz).zdt.toLocalDate().toString(), phutCaMay, k.lanDoiNguoi)
        if (moc != mocCu) k.mocBe = moc?.json()
        val phutGT = truMoc(phutCaMay, moc)
        // 15/11: sổ phút theo bé (gửi dong-bo ⇒ máy chủ trừ sao đúng bé; phút lúc mở bằng mã offline ⇒ phutBoiMa)
        //     #337 khoá chờ luật của bé ⇒ chỉ dời mốc chốt, không ghi phút cho ai
        if (!k.cheDoThu && cs.sao != null) ghiSo(k, cs, dung, if (choMang) Cong.CHON_TEN else cong, anhCong.nd?.conId, now, MoTamOffline.doc(k.moTamOffline).dangMo(nowMay))
        //     phút bởi mã chưa báo của bé này: máy chủ không trừ sao ⇒ đếm lùi tại chỗ cũng không trừ (không khoá oan «Hết sao»)
        val boiMaPhut = if (cs.sao != null) SoPhutBe.doc(k.soPhutBe).phutBoiMa(beGhiPhut(cong, anhCong.nd?.conId)) else 0
        // gói của bé (#337): bé vào SAU lúc dựng gói ⇒ phút của bé lúc gói = 0 (phutGT tính từ mốc lúc bé vào); ngày theo giờ máy chủ của gói;
        //     không mượn mốc chạm lượt của bé trước
        val phutLucNhip = if (tuGoi) 0 else k.phutLucNhip.takeIf { it >= 0 }?.let { truMoc(it, moc) }
        val ngayNhip = if (tuGoi) ph.serverTime?.let { gioDiaPhuong(it, cs.tz).zdt.toLocalDate().toString() } else k.ngayNhip
        val mocCham = if (tuGoi) null else k.mocChamLuot()
        val qd0 = quyetDinh(cs, now, phutGT, daCai, ph.grantEndsAt, moOff,
            if (laDo) trinhDuyet else emptySet(), phutLucNhip, ngayNhip, boiMaPhut, mocCham)
        // 16/11 #302: ghim lúc chạm trần lượt (suy tại chỗ) MỘT lần cho mỗi nhịp
        if (!tuGoi) qd0.chamLuotLuc?.let { k.ghimChamLuot(it) }
        // L13: máy chưa ai vào (dùng chung) / máy riêng chưa nhập PIN ⇒ khoá cả máy ở màn chọn tên (không đếm ngược 60 giây)
        val chonTen = cong == Cong.CHON_TEN
        // #337: bé đang dùng chưa có luật trên máy (mất mạng, chưa nhận gói) ⇒ khoá cả máy như màn chọn tên, Ba Mẹ mở bằng mã vẫn được
        val khoaCong = chonTen || (choMang && moOff == null)
        val qd = if (khoaCong) qd0.copy(trangThai = TrangThai.KHOA_NGAY, khoaCaMay = true, goiChan = qd0.goiChan + goiAndroid(cs.giaiTri),
            moLaiLuc = null, cauCon = if (chonTen) "Ai đang dùng máy? Chạm vào tên của con nhé." else CAU_CHO_MANG_LUAT) else qd0

        // đếm ngược 60 giây trước khi khoá thật (Con kịp lưu bài / chào bạn)
        if (khoaCong) {
            if (k.trangThaiKhoa != TRANG_THAI_CONG) { k.khoaTu = now.toEpochMilli() - 120_000; k.trangThaiKhoa = TRANG_THAI_CONG; k.daLockNow = k.khoaTu }   // không tắt màn khi bé vừa «Đăng xuất»
        } else if (laKhoa(qd.trangThai)) {
            // từ cổng PIN sang khoá thường (bé vào lúc giờ ngủ / hết giờ / Ba Mẹ khoá) ⇒ khoá NGAY: không tặng thêm 60 giây mỗi lần vào lại
            if (k.trangThaiKhoa == TRANG_THAI_CONG) { k.khoaTu = now.toEpochMilli() - 120_000; k.trangThaiKhoa = qd.trangThai.name; k.daLockNow = k.khoaTu }
            else if (k.khoaTu == 0L || k.trangThaiKhoa != qd.trangThai.name) { k.khoaTu = now.toEpochMilli(); k.trangThaiKhoa = qd.trangThai.name }
        } else { k.khoaTu = 0; k.trangThaiKhoa = null }
        val demNguoc = if (k.khoaTu == 0L) 0 else demNguocConLai(Instant.ofEpochMilli(k.khoaTu), now)
        val khoaThat = laKhoa(qd.trangThai) && demNguoc == 0
        // trong lúc đếm ngược: app giải trí còn chạy; app bị chặn / chưa xếp vẫn chặn ngay
        val goiChan = if (laKhoa(qd.trangThai) && !khoaThat) truGoi(qd.goiChan, goiAndroid(cs.giaiTri)) else qd.goiChan
        // danh sách web trắng: gỡ khi máy mở hoàn toàn (mã offline, Ba Mẹ đang dùng, Ba Mẹ mở / cho thêm, Mở hết); nhóm «Tính phút» chỉ còn khi chơi được
        val moHoanToan = moOff != null || cong == Cong.BA_ME || qd.trangThai == TrangThai.DUOC_THEM_GIO || qd.moHet
        // #1467: hết giờ / Ba Mẹ khoá giữa lúc con lấy hình ⇒ hết miễn chặn trước khi áp luật
        if (!duocMienChan(qd.trangThai.name, khoaThat)) MienChanMay.ket(this, KetChon.KHOA)
        ThucThi.apDung(this, qd, goiChan, khoaThat, vn.aiilab.aiigrow.maycon.logic.luatWeb(cs, listOfNotNull(vn.aiilab.aiigrow.maycon.logic.tenMienMayChu(k.mayChu)),
            moHoanToan, tinhPhutMo = qd.trangThai == TrangThai.BINH_THUONG))
        if (ph0.privateDns != null && QuanTri.laDeviceOwner(this)) Log.i(TAG, "DNS: " + ThucThi.datPrivateDns(this, ph0.privateDns))   // mỗi vòng ⇒ chỉ logcat

        val top = dung.entries.sortedByDescending { it.value }.map { it.key to (it.value / 60_000).toInt() }.filter { it.second > 0 }.take(5)
        val ht = HienThi.tu(qd, demNguoc, top, nowMay, QuanTri.laDeviceOwner(this), anhCong.tenDangDung ?: cs.tenCon ?: k.tenCon)
            .copy(goiChan = goiChan, cong = cong.name, baMeDen = baMe, tz = cs.tz,
                // #980: hạn chỉ cho màn «Ba Mẹ khoá» (hạn của chính sách bé đang dùng)
                bietHanKhoa = qd.trangThai == TrangThai.KHOA_NGAY && cs.bietHanKhoa, khoaHetLuc = cs.khoaHetLuc?.toEpochMilli() ?: 0)
        k.hienThi = ht.json()
        capNhatThongBao(ht)
        TroNang.capNhat()
        // thêm giờ / mở bằng mã: xem lúc hết hạn máy có khoá không (hết hạn mà còn phút ⇒ không «máy sắp khoá» giả)
        // (phút chơi trong lúc thêm giờ vẫn tính vào trần ngày ⇒ cộng phút còn tới hạn vào phút đã dùng; giờ ngủ tới trước hạn thì khoá sớm hơn)
        val sauHan = if (qd.trangThai == TrangThai.DUOC_THEM_GIO) qd.moLaiLuc?.let { mo ->
            val toiHanPhut = java.time.Duration.between(now, mo).toMinutes().toInt().coerceAtLeast(0)
            // mở bằng mã: phút tới hạn cũng là phút bởi mã (không trừ sao)
            quyetDinh(cs, mo.plusSeconds(1), phutGT + toiHanPhut, daCai, ph.grantEndsAt, moOff, if (laDo) trinhDuyet else emptySet(),
                phutLucNhip, ngayNhip, boiMaPhut + if (moOff != null) toiHanPhut else 0)
        } else null
        val nguToi = if (moOff == null && cs.sao == null) giayToiNgu(cs, now) else null   // mã offline gỡ cả giờ ngủ; 15/11 không còn giờ ngủ
        nhacTruocKhoa(k, if (cong == Cong.BA_ME || khoaCong) null else giayConTruocKhoa(qd, sauHan, now.toEpochMilli(), nguToi), demNguoc, khoaThat, nowMay,
            // #903: «Còn N sao» chỉ khi SAO là thứ sắp hết; giới hạn giờ chơi kẹp trước ⇒ nhắc phút
            cs.sao != null && (qd.bo?.saoBiGiu ?: 0) <= 0)
        if (laKhoa(qd.trangThai) && ManKhoa.dangMo == null && QuanTri.laDeviceOwner(this) && (qd.khoaCaMay || k.daBoQua != k.khoaTu)) {
            // Device Owner được mở activity từ nền (miễn trừ BAL cho DPC). Đường không reset: TroNang phủ màn khoá.
            startActivity(Intent(this, ManKhoa::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        // #708: báo xong lệnh gỡ là lời gọi mạng ⇒ luồng mạng (một lượt một lúc), không chặn vòng áp luật
        ph0.lenh.firstOrNull { it.loai == "go" }?.let { l -> if (!k.cheDoThu && dangGo.compareAndSet(false, true))
            mang.execute { var daXep = false; try { daXep = xuLyGo(Kho(this), l.id) } finally { if (!daXep) dangGo.set(false) } } }   // đã xếp gỡ ⇒ giữ cờ: không gỡ lần hai
    }

    /** #1093: máy vừa gỡ bằng mã Ba Mẹ — mọi vòng áp luật / lần ghi kết quả máy chủ đang bay sau đó bị bỏ (không ghi lại luật cũ lên Kho đã xoá). */
    @Volatile private var daGo = false

    /** #1093 «Gỡ máy» bằng mã Ba Mẹ — chạy trên luồng nhịp như xuLyGo: dừng mọi vòng đã xếp, làm lệnh bền k.lenhGo (thucHienGo), rồi tắt dịch vụ.
     *  Gọi từ intent HANH_DONG_GO, và từ lap() khi lần bật trước chết giữa chừng (k.lenhGo còn). Không tự gỡ app. */
    private fun goTaiMay() {
        if (daGo) return
        daGo = true
        h.removeCallbacksAndMessages(null)
        thucHienGo(this)
        try { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() } catch (e: Exception) { NhatKy.canh(TAG, "tắt dịch vụ sau khi gỡ lỗi", e) }
    }

    /** #708: mở một lượt gọi máy chủ trên luồng mạng nếu tới hạn; lượt trước còn chạy (mạng treo) ⇒ bỏ qua, vòng áp luật đi tiếp ngay. */
    private fun goiMayChuNen(k: Kho, epGoi: Boolean, nowMay: Long) {
        val ghep = k.token == null && k.tokenGoiCai != null && thuGhepGoi.nenThu(SystemClock.elapsedRealtime())
        val nhip = k.token != null && (epGoi || nowMay - lanGoiMayChu >= 60_000)
        if (!ghep && !nhip) return
        if (!cuaMang.xin(epGoi)) return
        if (nhip) lanGoiMayChu = nowMay
        mang.execute {
            var ep = false
            var doi = false
            try {
                val k2 = Kho(this)
                var vuaGhep = false
                if (k2.token == null && k2.tokenGoiCai != null) { doi = ghepBangGoi(k2); vuaGhep = k2.token != null }
                if ((nhip || vuaGhep) && k2.token != null) { if (vuaGhep) lanGoiMayChu = System.currentTimeMillis(); if (goiNhip(k2)) doi = true }
            } catch (e: Exception) { NhatKy.canh(TAG, "gọi máy chủ lỗi", e)
            } finally { ep = cuaMang.xong() }
            // Kho đổi (luật mới / vừa ghép / bị gỡ) hoặc Ba Mẹ ép trong lúc chạy ⇒ áp ngay; lượt hỏng / không đổi ⇒ chờ vòng 5 giây thường
            if (doi || ep) h.post { try { vong(ep) } catch (e: Exception) { NhatKy.canh(TAG, "vòng nhịp lỗi", e) } }
        }
    }

    /** Chạy `f` trên luồng nhịp và chờ xong: ghi kết quả máy chủ xen giữa hai vòng áp luật, không giữa một vòng.
     *  false = `f` KHÔNG chạy và sẽ không chạy (dịch vụ đã dừng, hoặc luồng nhịp bận > 30 giây ⇒ huỷ) — người gọi bỏ cả phần sau, không ghi nửa vời. */
    private fun trenLuongNhip(f: () -> Unit): Boolean {
        val xong = java.util.concurrent.CountDownLatch(1)
        val tt = java.util.concurrent.atomic.AtomicInteger(0)   // 0 chờ · 1 đang/đã chạy · 2 huỷ
        // lỗi trong `f` không được làm sập luồng nhịp (Looper) — ghi nhật ký như lỗi lượt gọi máy chủ
        if (daGo) return false
        val daChay = java.util.concurrent.atomic.AtomicBoolean(false)   // #1093: f đã chạy thật (máy vừa gỡ ⇒ không chạy f, trả false)
        if (!h.post { if (tt.compareAndSet(0, 1)) try { if (!daGo) { daChay.set(true); f() } } catch (e: Exception) { NhatKy.canh(TAG, "ghi kết quả máy chủ lỗi", e) } finally { xong.countDown() } }) return false
        val kip = try { xong.await(30, java.util.concurrent.TimeUnit.SECONDS) } catch (_: InterruptedException) { false }
        if (kip) return daChay.get()
        if (tt.compareAndSet(0, 2)) return false   // chưa bắt đầu ⇒ huỷ hẳn
        var cho = true   // đã bắt đầu ⇒ chờ nốt (ngắn: chỉ ghi Kho)
        while (cho) try { xong.await(); cho = false } catch (_: InterruptedException) {}
        return daChay.get()
    }

    /** Ghép bằng token gói cài (QR Device Owner). true = Kho đổi (vừa ghép xong, hoặc gói bị từ chối hẳn). #707: lỗi vĩnh viễn (gói đã dùng /
     *  hết hạn / sai) ⇒ bỏ gói + báo ở màn ghép; lỗi tạm ⇒ lùi dần 5 giây … 5 phút (không gõ máy chủ mỗi 5 giây, không lặp một dòng nhật ký).
     *  Gọi máy chủ trên luồng mạng; ghi Kho trên luồng nhịp (#708 — vòng áp luật không thấy máy nửa ghép). */
    private fun ghepBangGoi(k: Kho): Boolean {
        // #685: không song song với ghép bằng mã (cùng maMay); Con đang ghép bằng mã ⇒ bỏ lượt này (không tính là lỗi)
        if (!dangGhepMay.compareAndSet(false, true)) return false
        try { return ghepBangGoiMot(k) } finally { dangGhepMay.set(false) }
    }

    private fun ghepBangGoiMot(k: Kho): Boolean {
        if (k.token != null) return false
        val goi = k.tokenGoiCai ?: return false
        try {
            val r = MayChu(k.mayChu, null).ghepGoi(thanGhepToken(goi, Build.MODEL ?: "Android", k.maMay))
            thuGhepGoi = ThuGhepGoi()
            val token = r.getString("token")
            val ghi = {
                if (k.token != null) NhatKy.tin(TAG, "gói cài ghép xong nhưng máy đã ghép bằng mã trong lúc gọi — giữ lần ghép bằng mã")
                else {
                    MoMaOffline.quen(k); HocVien.quen(k); PinMay.quen(k)
                    k.token = token; k.deviceId = r.optString("deviceId"); k.tenCon = r.optString("childName").ifBlank { null }
                    NhatKy.tin(TAG, "đã ghép bằng gói cài")
                }
                k.tokenGoiCai = null; k.loiGhepGoi = null
            }
            // máy chủ đã dùng gói (một lần) ⇒ không được bỏ token: dịch vụ vừa dừng / luồng nhịp kẹt thì ghi thẳng
            if (!trenLuongNhip(ghi)) ghi()
            return true
        } catch (e: MayChu.Loi) {
            if (loiGhepGoiVinhVien(e.http, e.ma)) {
                NhatKy.canh(TAG, "máy chủ từ chối gói cài (${e.http} ${e.ma}) — bỏ gói, chờ ghép bằng mã / gói mới", e)
                thuGhepGoi = ThuGhepGoi()
                // chỉ bỏ đúng gói vừa thử (QR mới nạp trong lúc gọi thì giữ)
                return trenLuongNhip { if (k.tokenGoiCai == goi) { k.tokenGoiCai = null; k.loiGhepGoi = e.cau } }
            }
            loiTam(e)
        } catch (e: Exception) { loiTam(e) }
        return false
    }

    /** Lùi tính từ lúc lời gọi vừa lỗi (mạng treo 35 giây thì vẫn nghỉ đủ sau đó), theo đồng hồ đơn điệu. */
    private fun loiTam(e: Exception) {
        val now = SystemClock.elapsedRealtime()
        val t = thuGhepGoi.sauLoiTam(now)
        thuGhepGoi = t
        if (t.nenGhiNhatKy) NhatKy.canh(TAG, "ghép bằng token gói cài lỗi (lần ${t.lanLoi}) — thử lại sau ${(t.thuLaiLuc - now) / 1000} giây", e)
    }

    /** true = Kho đổi (luật mới, hoặc token bị thu hồi). */
    private fun goiNhip(k: Kho): Boolean {
        val truoc = k.lanNhipThanhCong
        val matPhut = if (truoc == 0L) 0 else ((System.currentTimeMillis() - truoc) / 60_000).toInt().coerceAtLeast(0)
        val ht = HienThi.doc(k.hienThi)
        val csCu = k.phanHoi?.let { try { docPhanHoiNhip(it).chinhSach } catch (_: Exception) { null } }
        val tz = csCu?.tz ?: "Asia/Ho_Chi_Minh"
        HocVien.nhipPhienNen(this, csCu)   // phiên chơi bằng điểm máy này mở: nhịp kể cả khi nhịp máy lỗi
        val dung = DoPhut.homNay(this, tz).mapValues { (it.value / 60_000).toInt() }
        val uq = uyQuyen()
        val than = thanNhip(Instant.now().toString(), BuildConfig.VERSION_NAME, ht?.dangKhoaThat == true, uq.deviceOwner,
            uq.admin, uq.troNang, uq.usage, if (matPhut > 2) matPhut else 0, dung)
            .apply { k.maOfflineBiMat?.let { put("maOfflineVan", vanBiMat(it)) } }   // vân bí mật đang nhớ: khớp ⇒ máy chủ khỏi gửi lại, lệch ⇒ gửi bí mật đúng
        val batDau = System.currentTimeMillis()
        // L13: bé vào / đăng xuất lúc mất mạng ⇒ báo máy chủ trước nhịp. Mất mạng ⇒ bỏ nhịp vòng này (khỏi chờ hết hạn kết nối lần nữa)
        if (!PinMay.guiViecCho(k)) { Log.i(TAG, "mất mạng (gửi việc chờ) — bỏ nhịp vòng này"); return false }
        // 15/11: phút theo bé (dong-bo) gửi TRƯỚC nhịp ⇒ `sao.phutCon` trong phản hồi nhịp đã trừ đủ, đếm lùi tại chỗ tính từ đây
        if (csCu?.sao != null) guiNen { guiDongBo(this, k) }
        val r = try { MayChu(k.mayChu, k.token).nhip(than) } catch (e: MayChu.Loi) {
            return e.http == 401 && trenLuongNhip {
                NhatKy.canh(TAG, "token bị thu hồi — máy đã bị gỡ khỏi gia đình"); k.token = null; k.phanHoi = null; MoMaOffline.quen(k); HocVien.quen(k); PinMay.quen(k)
            }
        } catch (e: Exception) { Log.i(TAG, "mất mạng — chạy theo chính sách nhớ: ${e.message}"); return false }
        // người dùng máy + hồ sơ TRƯỚC luật mới (có thể gọi mạng ⇒ luồng mạng): trong lúc tải hồ sơ vòng áp luật vẫn dùng luật cũ; người đổi
        //     trước luật thì luatTheoBe chọn gói của đúng bé (#337). PinMay vốn được ghi từ nhiều luồng (màn chọn tên, «Đăng xuất») dưới PinMay.khoa
        if (daGo) return false   // #1093: máy vừa gỡ bằng mã trong lúc nhịp bay — không ghi gì lên Kho đã xoá
        try { PinMay.sauNhip(k, r, batDau) } catch (e: Exception) { NhatKy.canh(TAG, "đọc người dùng máy lỗi", e) }
        try { PinMay.sauDsCon(this, k, r) } catch (e: Exception) { NhatKy.canh(TAG, "đọc danh sách bé của máy lỗi", e) }   // #339
        // #708: luật mới + mốc phút + giờ máy chủ + hết lượt mở bằng mã (có mạng lại ⇒ Ba Mẹ lại quyết bằng luật online) ghi trên luồng nhịp,
        //     giữa hai vòng — một vòng áp luật không đọc nửa cũ nửa mới
        if (!trenLuongNhip { ghiNhip(k, r, csCu); MoMaOffline.ketThucKhiCoMang(this) }) return false
        quyenDaGui = uq   // #1369: máy chủ đã biết quyền này
        // nhiệm vụ / lời nhắn mới ⇒ thông báo (tạm thay FCM); lời xin thêm giờ đang chờ ⇒ Ba Mẹ trả lời thì báo — luồng riêng, không chặn vòng thực thi
        HocVien.chayNen(this)
        HoiNhiemVuMay.gui(this)   // #1136: câu trả lời lưu lúc mất mạng ⇒ gửi bù
        if (System.currentTimeMillis() - lanGuiHangDoi > 120_000) { lanGuiHangDoi = System.currentTimeMillis(); NhatKy.gui(this, MayChu(k.mayChu, k.token)) }
        // DNS gia đình (server/lib/dns-gia-dinh.ts › hoSoDns): Device Owner tự đặt DNS riêng tư; gia đình chưa bật DNS ⇒ máy chủ trả lỗi, bỏ qua
        if (QuanTri.laDeviceOwner(this) && k.privateDnsDaDat == null) try {
            val host = MayChu(k.mayChu, k.token).hoSoDns().optJSONObject("android")?.optString("privateDns")
            Log.i(TAG, "DNS gia đình: " + ThucThi.datPrivateDns(this, host))   // mỗi nhịp tới khi gia đình bật DNS ⇒ chỉ logcat
        } catch (e: Exception) { Log.i(TAG, "chưa có DNS gia đình: ${e.message}") }
        return true
    }

    /** #1369: quyền hiện tại của AiiGrow trên máy (đọc nhanh — gọi mỗi vòng 5 giây được). */
    private fun uyQuyen() = UyQuyen(QuanTri.laDeviceOwner(this), QuanTri.laAdmin(this), TroNang.dangBat(this), DoPhut.coQuyen(this))

    /** Ghi kết quả nhịp vào Kho (trên luồng nhịp — xem trenLuongNhip). */
    private fun ghiNhip(k: Kho, r: JSONObject, csCu: vn.aiilab.aiigrow.maycon.logic.ChinhSach?) {
        k.phanHoi = r.toString()
        k.lanNhipThanhCong = System.currentTimeMillis()
        try { HoiNhiemVuMay.sauNhip(k, r) } catch (_: Exception) {}   // #1136 công tắc hỏi nhiệm vụ của bé trong phản hồi
        try {   // mốc phút giải trí đo tại chỗ lúc máy chủ chốt quỹ (đếm lùi khi mất mạng)
            val csMoi = docPhanHoiNhip(r.toString()).chinhSach
            // 15/11: máy chủ có sổ sao ⇒ báo phút theo bé để trừ sao (+ gửi lời xin vay lưu lúc mất mạng)
            if (csMoi.sao != null && csCu?.sao == null) guiNen { guiDongBo(this, k) }
            k.phutLucNhip = phutGiaiTri(DoPhut.homNay(this, csMoi.tz), goiAndroid(csMoi.giaiTri))
            // ngày theo ĐỒNG HỒ MÁY CHỦ (như `now` của vòng thực thi) — đồng hồ máy lệch không làm lệch ngày
            val st = r.optString("serverTime").takeIf { it.isNotBlank() }?.let { Instant.parse(it) } ?: Instant.now()
            k.ngayNhip = gioDiaPhuong(st, csMoi.tz).zdt.toLocalDate().toString()
        } catch (_: Exception) {}
        // #684: lời xin vay lưu lúc mất mạng gửi sau MỌI nhịp thành công (trước chỉ khi máy chủ có sổ sao ⇒ có lúc không bao giờ gửi)
        if (k.xinVayCho != null) guiNen { guiXinVayCho(this, k) }
        r.optString("serverTime").takeIf { it.isNotBlank() }?.let { k.lechGioMs = Instant.parse(it).toEpochMilli() - System.currentTimeMillis() }
        r.optString("maOfflineBiMat").takeIf { it.isNotBlank() && it != "null" }?.let { if (it != k.maOfflineBiMat) k.maOfflineBiMat = it }
    }

    /** Nhắc 5 phút / 1 phút (thông báo ưu tiên cao, như bóng báo khay Windows) + thông báo đếm ngược khi bắt đầu 60 giây trước khoá. */
    private fun nhacTruocKhoa(k: Kho, conGiay: Int?, demNguoc: Int, khoaThat: Boolean, nowMay: Long, sao: Boolean = false) {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        val (moc, moi) = nhac.xet(conGiay)
        nhac = moi
        if (moc != null) nm.notify(MA_NHAC, thongBaoNhac(this, tieuDeNhac(moc, sao), noiDungNhac(moc, sao), null))
        if (demNguoc > 0 && !khoaThat) {
            if (daBaoDemNguoc != k.khoaTu) {
                daBaoDemNguoc = k.khoaTu
                nm.cancel(MA_NHAC)
                val tieu = if (sao && k.trangThaiKhoa == TrangThai.HET_GIO.name) "Sắp hết sao" else "Máy sắp khoá"
                nm.notify(MA_DEM, thongBaoNhac(this, tieu, "Lưu bài đang làm nhé. Hết đếm ngược app Tính phút sẽ dừng.".takeIf { tieu == "Sắp hết sao" }
                    ?: "Lưu bài đang làm nhé. Hết đếm ngược máy sẽ khoá.", nowMay + demNguoc * 1000L))
            }
        } else if (daBaoDemNguoc != 0L) { daBaoDemNguoc = 0; nm.cancel(MA_DEM) }
    }

    /** Báo xong lệnh gỡ trên luồng mạng; gỡ quyền + dừng dịch vụ trên luồng nhịp (không chạy xen một vòng áp luật đang khoá / chặn lại). */
    /** true = đã xếp việc gỡ lên luồng nhịp. */
    private fun xuLyGo(k: Kho, id: String): Boolean {
        try { MayChu(k.mayChu, k.token).xongLenh(id) } catch (e: Exception) { NhatKy.canh(TAG, "báo xong lệnh gỡ", e); return false }
        return h.post {
            h.removeCallbacksAndMessages(null)   // vòng đã xếp hàng không áp luật lại sau khi gỡ
            try {
                ThucThi.goHet(this)
                stopForeground(STOP_FOREGROUND_REMOVE); stopSelf()
                startActivity(Intent(Intent.ACTION_DELETE, android.net.Uri.parse("package:$packageName")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e: Exception) { NhatKy.canh(TAG, "gỡ máy lỗi", e) }
        }
    }

    private fun capNhatThongBao(ht: HienThi?) {
        (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(MA_TB, thongBao(this, ht))
    }

    companion object {
        private const val TAG = "AiiGrowNhip"
        const val KENH = "thuong_truc"
        const val MA_TB = 7
        const val HANH_DONG_LAM_MOI = "vn.aiilab.aiigrow.con.LAM_MOI"
        const val HANH_DONG_AP = "vn.aiilab.aiigrow.con.AP_NGAY"
        const val HANH_DONG_GO = "vn.aiilab.aiigrow.con.GO_MA_BA_ME"
        const val KENH_NHAC = "nhac_gio"
        const val MA_NHAC = 8
        const val MA_DEM = 9
        const val TIEU_DE = "AiiGrow đang bật — Ba Mẹ quản lý máy này"
        /** k.trangThaiKhoa khi khoá vì cổng PIN (chọn tên) — khác mọi TrangThai để lượt khoá thường sau đó vẫn đếm ngược đủ 60 giây. */
        private const val TRANG_THAI_CONG = "CONG_PIN"

        fun batDau(ctx: Context) {
            try { ContextCompat.startForegroundService(ctx, Intent(ctx, DichVuNhip::class.java)) }
            catch (e: Exception) { NhatKy.canh(TAG, "chưa bật được dịch vụ (nền bị hạn chế) — WorkManager thử lại", e) }
        }

        /** Áp lại ngay từ trạng thái đã nhớ (không ép gọi máy chủ) — vd vừa mở bằng mã offline. */
        fun apNgay(ctx: Context) {
            try { ContextCompat.startForegroundService(ctx, Intent(ctx, DichVuNhip::class.java).setAction(HANH_DONG_AP)) } catch (_: Exception) {}
        }

        /** #1008 «Con vẫn đang dùng» ⇒ bộ đếm tự đăng xuất chạy trên luồng nhịp. */
        fun giuLai(ctx: Context) {
            try { ContextCompat.startForegroundService(ctx, Intent(ctx, DichVuNhip::class.java).setAction(TuDangXuatMay.HANH_DONG_GIU)) } catch (_: Exception) {}
        }

        fun lamMoi(ctx: Context) {
            try { ContextCompat.startForegroundService(ctx, Intent(ctx, DichVuNhip::class.java).setAction(HANH_DONG_LAM_MOI)) } catch (_: Exception) {}
        }

        fun taoKenh(ctx: Context) {
            if (Build.VERSION.SDK_INT >= 26) {
                val c = NotificationChannel(KENH, "AiiGrow đang bật", NotificationManager.IMPORTANCE_LOW).apply {
                    description = "Luôn hiện khi Ba Mẹ quản lý máy này"; setShowBadge(false)
                }
                val nhac = NotificationChannel(KENH_NHAC, "Nhắc giờ", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Còn 5 phút, còn 1 phút và đếm ngược trước khi máy khoá"
                }
                val tin = NotificationChannel(HocVien.KENH_TIN, "Tin từ Ba Mẹ", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Nhiệm vụ mới, Ba Mẹ duyệt bài, lời nhắn, trả lời lời xin"
                }
                (ctx.getSystemService(NOTIFICATION_SERVICE) as NotificationManager).createNotificationChannels(listOf(c, nhac, tin))
            }
        }

        /** Thông báo nhắc (hiện nổi trên màn). `khoaLuc` ≠ null ⇒ đồng hồ đếm ngược tới lúc khoá. */
        fun thongBaoNhac(ctx: Context, tieu: String, noi: String, khoaLuc: Long?): Notification {
            val mo = PendingIntent.getActivity(ctx, 1, Intent(ctx, ManChinh::class.java), PendingIntent.FLAG_IMMUTABLE)
            return NotificationCompat.Builder(ctx, KENH_NHAC)
                .setSmallIcon(R.drawable.ic_aiigrow).setColor(Diu.KIM_DAM)
                .setContentTitle(tieu).setContentText(noi).setStyle(NotificationCompat.BigTextStyle().bigText(noi))
                .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setContentIntent(mo).setAutoCancel(true)
                .apply {
                    if (khoaLuc != null) {
                        setWhen(khoaLuc).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true).setTimeoutAfter(maxOf(1_000L, khoaLuc - System.currentTimeMillis()))
                    } else setTimeoutAfter(10 * 60_000L)
                }
                .build()
        }

        fun thongBao(ctx: Context, ht: HienThi?): Notification {
            val mo = PendingIntent.getActivity(ctx, 0, Intent(ctx, ManChinh::class.java), PendingIntent.FLAG_IMMUTABLE)
            val noi = when {
                ht == null -> "Chưa ghép với gia đình"
                ht.cong == Cong.BA_ME.name -> vn.aiilab.aiigrow.maycon.logic.cauBaMeDung(ht.baMeDen, Kho(ctx).baMeVoHan) { GiaoDien.gio(it) }
                ht.cong == Cong.CHON_TEN.name -> "Máy đang khoá — chạm tên của con để vào"
                ht.moHet -> "Hôm nay Mở hết · không tính phút"
                ht.coSao && ht.trangThai == TrangThai.HET_GIO.name && ht.lyDoKhoa != null -> ht.cauCon
                ht.coSao && ht.trangThai == TrangThai.HET_GIO.name -> "Hết sao rồi · app học vẫn mở"
                // #903: «Còn N sao …» từ bộ số (N = sao khả dụng; phút = phút chơi được, đã kẹp giới hạn) — không ghép một số thành cả hai
                ht.coSao && ht.trangThai == TrangThai.BINH_THUONG.name -> ht.cauSaoPhut?.let { hoaDau(it) } ?: ht.cauCon.trimEnd('.')
                ht.trangThai == TrangThai.BINH_THUONG.name || ht.trangThai == TrangThai.DUOC_THEM_GIO.name -> "Còn ${ht.conPhut} phút chơi hôm nay"
                else -> ht.cauCon
            }
            return NotificationCompat.Builder(ctx, KENH)
                .setSmallIcon(R.drawable.ic_aiigrow)
                .setContentTitle(TIEU_DE).setContentText(noi)
                .setColor(Diu.KIM_DAM).setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false)
                .setCategory(NotificationCompat.CATEGORY_STATUS).setContentIntent(mo)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .build()
        }

        /** Ghép bằng mã 6 số (gọi trên luồng nền). Chế độ thử: không gọi máy chủ. */
        fun ghepBangMa(ctx: Context, ma: String): String? {
            val k = Kho(ctx)
            if (k.cheDoThu) { k.tenCon = k.tenCon ?: "Con (thử)"; return null }
            // #685: một lượt ghép một lúc (mã 6 số / gói cài cùng maMay ⇒ máy chủ thu hồi bản ghi kia — không chạy song song).
            //     Gói cài đang gọi (mạng treo ≤ 35 giây) ⇒ chờ nó xong; Con đang ghép bằng mã thì vòng nhịp bỏ lượt gói cài (không giữ khoá chờ mạng)
            var cho = 0
            while (!dangGhepMay.compareAndSet(false, true)) {
                if (++cho > 200) return "Máy đang ghép bằng gói cài. Đợi một chút rồi thử lại nhé."
                Thread.sleep(200)
            }
            return try { try {
                if (k.token != null) { lamMoi(ctx); return null }   // gói cài vừa ghép xong trong lúc chờ
                // lỗi đường truyền / 5xx ⇒ thử lại cùng mã + cùng maMay (lần trước đã ghép mà phản hồi mất ⇒ máy chủ cấp lại token, không 409)
                val than = vn.aiilab.aiigrow.maycon.logic.thanGhep(ma, Build.MODEL ?: "Android", k.maMay)
                val batDau = SystemClock.elapsedRealtime()
                fun goi(lan: Int): JSONObject = try { MayChu(k.mayChu, null).ghep(than) } catch (e: java.io.IOException) {
                    if (!loiGhepNenThuLai((e as? MayChu.Loi)?.http, daGuiYeuCau(e))) throw e
                    val cho = choThuLaiGhepMs(lan + 1, SystemClock.elapsedRealtime() - batDau) ?: throw e
                    NhatKy.canh(TAG, "ghép bằng mã lỗi tạm (lần ${lan + 1}) — thử lại", e)
                    Thread.sleep(cho); goi(lan + 1)
                }
                val r = goi(0)
                MoMaOffline.quen(k); HocVien.quen(k); PinMay.quen(k)
                k.token = r.getString("token"); k.deviceId = r.optString("deviceId"); k.tenCon = r.optString("childName").ifBlank { null }
                k.tokenGoiCai = null; k.loiGhepGoi = null   // đã ghép bằng mã ⇒ thôi gói cài
                lamMoi(ctx)
                null
            } catch (e: MayChu.Loi) { e.cau } catch (e: Exception) { "Không kết nối được máy chủ AiiGrow. Kiểm tra mạng rồi thử lại." }
            } finally { dangGhepMay.set(false) }
        }

        /** Lỗi đường truyền xảy ra SAU khi yêu cầu đã đi (máy chủ có thể đã xử lý): hết giờ đọc, đứt kết nối / TLS giữa chừng. Không tới được
         *  máy chủ (tên miền, nối, bắt tay TLS / chứng chỉ, hết giờ nối) ⇒ false. */
        private fun daGuiYeuCau(e: java.io.IOException): Boolean = when (e) {
            is java.net.UnknownHostException, is java.net.ConnectException, is java.net.NoRouteToHostException,
            is javax.net.ssl.SSLHandshakeException, is javax.net.ssl.SSLPeerUnverifiedException -> false
            is java.net.SocketTimeoutException -> e.message?.contains("connect", ignoreCase = true) != true
            else -> true
        }

        /** Kết quả gửi lời xin app / web: `id` (null = chưa gửi được) + câu báo cho Con. */
        class KetXinApp(val id: String?, val cau: String, val daGui: Boolean = id != null)

        /** «Xin Ba Mẹ mở <app>» — app ngoài danh sách (luồng nền). `lyDo` = lời Con nhắn Ba Mẹ (không bắt buộc, như /tre/xin-phep). */
        /** #422: `kieu` app | web (hộp «Xin thêm app / web»); máy chủ cũ bỏ qua trường lạ. Lỗi 400 web_sai / 429 bam_don ⇒ câu máy chủ. */
        fun xinDuyet(ctx: Context, goi: String, ten: String?, lyDo: String = "", kieu: vn.aiilab.aiigrow.maycon.logic.KieuXin? = null): KetXinApp {
            val k = Kho(ctx)
            val than = vn.aiilab.aiigrow.maycon.logic.thanXinDuyet(goi, ten, lyDo, kieu)
            if (k.cheDoThu) { try { k.tepYeuCauThu.appendText(than.toString() + "\n") } catch (_: Exception) {}; return KetXinApp(null, "Đã gửi Ba Mẹ (chế độ thử). Chờ Ba Mẹ trả lời nhé.", daGui = true) }
            return try {
                val r = MayChu(k.mayChu, k.token).xinDuyet(than)
                val id = r.optString("id").ifBlank { null }
                id?.let { HocVien.ghiXinApp(ctx, it, ten ?: goi) }   // #686: theo dõi bền — hộp đóng / app tắt vẫn báo kết quả
                KetXinApp(id, "Đã gửi Ba Mẹ. Chờ Ba Mẹ trả lời nhé.", daGui = true)
            } catch (e: MayChu.Loi) { KetXinApp(null, e.cau) } catch (e: Exception) { KetXinApp(null, "Chưa gửi được — máy đang mất mạng.") }
        }

        /** Hỏi kết quả lời xin app / web `id` (luồng nền); null = chưa hỏi được (mất mạng, lỗi).  */
        fun hoiKetQuaXinApp(ctx: Context, id: String): vn.aiilab.aiigrow.maycon.logic.KetQuaXinApp? {
            val k = Kho(ctx)
            if (k.cheDoThu || k.token == null) return null
            return try {
                vn.aiilab.aiigrow.maycon.logic.docKetQuaXinApp(MayChu(k.mayChu, k.token).yeuCau(id))   // áp luật mới (lamMoi) do màn kết quả gọi khi Con bấm «Xong»
            } catch (e: MayChu.Loi) { if (e.http == 404) vn.aiilab.aiigrow.maycon.logic.KetQuaXinApp(vn.aiilab.aiigrow.maycon.logic.LoaiKetQuaXin.HET_HAN, null) else null } catch (_: Exception) { null }
        }

        /** #337: luật theo bé đang dùng — nhịp cuối của bé khác (máy chung đổi bé lúc mất mạng) ⇒ gói mất mạng của bé này / khoá chờ mạng. */
        private fun luatTheoBe(k: Kho, ph: PhanHoiNhip, a: PinMay.AnhCong): LuatBe =
            if (k.cheDoThu) LuatBe.NhipCuoi
            else a.nd?.conId?.takeIf { a.cong == Cong.CON }.let { con ->
                chonLuatBe(con, a.hs?.mayRieng == false, ph.chinhSach.conId, con?.let { docGoiOffline(k.goiOffline)[it] }, ph.serverTime)
            }

        /** Review #345: bé rời máy chung ⇒ lưu luật + sao mới nhất của bé vào gói của bé (logic/GoiOffline.kt › catGoiBe). */
        private fun catGoiBeRoi(ctx: Context, k: Kho, a: PinMay.AnhCong, luat: LuatBe, ph: PhanHoiNhip,
                                cs: vn.aiilab.aiigrow.maycon.logic.ChinhSach, nowMay: Long) {
            val con = a.nd?.conId?.takeIf { a.cong == Cong.CON && a.hs?.mayRieng == false } ?: return
            val tuGoi = luat is LuatBe.TuGoi
            val goc = if (luat is LuatBe.TuGoi) JSONObject(docGoiOffline(k.goiOffline)[con] ?: return) else JSONObject(k.phanHoi ?: return)
            if (!tuGoi && ph.chinhSach.conId != con) return
            val moc = MocPhut.doc(k.mocBe)
            val phutGT = truMoc(phutGiaiTri(DoPhut.homNay(ctx, cs.tz, nowMay), goiAndroid(cs.giaiTri)), moc)
            val luc = Instant.ofEpochMilli(nowMay + k.lechGioMs)
            val nhipLuc = if (tuGoi) (luat as LuatBe.TuGoi).ph.serverTime else null
            val tieu = phutTieuTuMoc(phutGT, if (tuGoi) 0 else k.phutLucNhip.takeIf { it >= 0 }?.let { truMoc(it, moc) },
                if (tuGoi) nhipLuc?.let { gioDiaPhuong(it, cs.tz).zdt.toLocalDate().toString() } else k.ngayNhip,
                gioDiaPhuong(luc, cs.tz).zdt.toLocalDate().toString(), if (cs.sao != null) SoPhutBe.doc(k.soPhutBe).phutBoiMa(con) else 0, cs.moHet)
            k.goiOffline = goiOfflineJson(docGoiOffline(k.goiOffline) + (con to catGoiBe(goc, tieu, luc)))
        }

        /** #708: gọi máy chủ của vòng nhịp (ghép gói, việc chờ, nhịp, DNS, báo xong lệnh gỡ) chạy trên luồng riêng — mạng treo (≤ 35 giây / lần)
         *  không giữ vòng áp luật 5 giây (khoá, chặn, nhắc giờ). Một lượt một lúc (`cuaMang`), dùng chung cả tiến trình: dịch vụ dừng rồi bật lại
         *  (START_STICKY) trong lúc lượt cũ còn treo thì không mở lượt thứ hai song song. */
        private val mang: java.util.concurrent.ExecutorService = java.util.concurrent.Executors.newSingleThreadExecutor { r -> Thread(r, "aiigrow-mang").apply { isDaemon = true } }
        private val cuaMang = CuaGoi()
        /** #707: thử ghép gói cài có lùi dần (luồng mạng ghi; vòng nhịp đọc). */
        @Volatile private var thuGhepGoi = ThuGhepGoi()
        /** #685: một lượt ghép (mã 6 số / gói cài) một lúc. */
        private val dangGhepMay = java.util.concurrent.atomic.AtomicBoolean(false)
        /** Gói cài mới (QR quét lại) ⇒ thử ngay, không chờ hết lùi của gói cũ. */
        fun thuGoiMoi() { thuGhepGoi = ThuGhepGoi() }
        private val dangGo = java.util.concurrent.atomic.AtomicBoolean(false)

        /** Khoá ghi sổ phút theo bé (vòng nhịp và «Đổi người» trên luồng giao diện). */
        private val KHOA_SO = Any()
        /** Khoá ba khoá Kho của lời xin vay chờ mạng (xinVayCho / Luc / Con) — lưu (luồng giao diện) và gửi (luồng nền). */
        private val KHOA_XIN_VAY = Any()
        /** Khoá gửi dong-bo (một lượt một lúc). */
        private val KHOA_GUI_SO = Any()

        /** Chốt phần tăng phút cả máy cho bé đang dùng (null = không ai). `boiMa` = máy đang mở bằng mã offline. */
        private fun ghiSo(k: Kho, cs: vn.aiilab.aiigrow.maycon.logic.ChinhSach, dungMs: Map<String, Long>, cong: Cong, conId: String?, now: Instant, boiMa: Boolean) {
            synchronized(KHOA_SO) {
                val cu = SoPhutBe.doc(k.soPhutBe)
                val moi = cu.chotToi(gioDiaPhuong(now, cs.tz).zdt.toLocalDate().toString(), dungMs, beGhiPhut(cong, conId), goiAndroid(cs.giaiTri), boiMa)
                if (moi != cu) k.soPhutBe = moi.json()
            }
        }

        /** Một luồng gửi riêng cho dong-bo / lời xin vay — vòng thực thi 5 giây không chờ mạng; việc xếp hàng tuần tự. */
        private val nen: java.util.concurrent.ExecutorService = java.util.concurrent.Executors.newSingleThreadExecutor { r -> Thread(r, "aiigrow-gui").apply { isDaemon = true } }
        private fun guiNen(f: () -> Unit) { try { nen.execute { try { f() } catch (e: Exception) { Log.i(TAG, "gửi nền lỗi: ${e.message}") } } } catch (_: Exception) {} }

        /** `POST dong-bo {usage[], phutBoiMa}` — máy chủ ghi phút theo bé + trừ sao «Tính phút». Gọi trên luồng nền (chặn tới khi xong). */
        fun guiDongBo(ctx: Context, k: Kho) {
            if (k.cheDoThu || k.token == null) return
            synchronized(KHOA_GUI_SO) {
                val so = synchronized(KHOA_SO) { SoPhutBe.doc(k.soPhutBe) }
                // phutBoiMa máy chủ chỉ áp cho bé đang dùng máy ⇒ gửi phần của đúng bé đó
                val a = PinMay.anh(k)
                val conHienTai = beGhiPhut(a.cong, a.nd?.conId)
                val than = so.thanDongBo(Instant.now().toString(), a.nd != null, conHienTai)
                if (than.getJSONArray("usage").length() == 0 && !than.has("phutBoiMa")) return
                try {
                    MayChu(k.mayChu, k.token).dongBo(than)
                    synchronized(KHOA_SO) { k.soPhutBe = SoPhutBe.doc(k.soPhutBe).daGui(so.ngay, conHienTai, than.optInt("phutBoiMa", 0), so.ngayCu).json() }
                } catch (e: Exception) { Log.i(TAG, "dong-bo (phút theo bé) chưa gửi được: ${e.message}") }
            }
        }

        /** Dịch vụ đang chạy (null = chưa bật / đã tắt) — «Gỡ máy» khi không bật lại được dịch vụ vẫn giao đúng luồng nhịp. */
        @Volatile private var dangChayDV: DichVuNhip? = null

        /** #1093 «Gỡ máy» bằng mã Ba Mẹ (Ba Mẹ đã xác nhận): ghi lệnh BỀN k.lenhGo TRƯỚC, rồi giao dịch vụ gỡ trên luồng nhịp (goTaiMay; tiến trình chết
         *  giữa chừng ⇒ lần bật sau lap() gỡ tiếp). `baoBu` = máy chủ chưa biết (mất mạng). Không bật được dịch vụ: đang chạy ⇒ post vào nó;
         *  không chạy ⇒ không vòng nào ghi đè, gỡ tại chỗ. */
        fun goMayBangMaBaMe(ctx: Context, baoBu: Boolean, k: Kho = Kho(ctx)) {
            k.lenhGo = LenhGo(baoBu, k.token, k.mayChu).json()
            try { ContextCompat.startForegroundService(ctx, Intent(ctx, DichVuNhip::class.java).setAction(HANH_DONG_GO)); return }
            catch (e: Exception) { NhatKy.canh(TAG, "chưa bật được dịch vụ để gỡ", e) }
            dangChayDV?.let { dv -> if (dv.h.post { dv.goTaiMay() }) return }
            thucHienGo(ctx)
        }

        /** Làm lệnh k.lenhGo: gỡ mọi hạn chế + quyền quản trị, xoá Kho (goHet ⇒ xoaHet — xoá luôn lenhGo, nên chỉ xoá SAU khi gỡ xong),
         *  rồi (mất mạng) giữ token cũ trong k.goMayCho + hẹn ViecBaoGo báo `da-go`. */
        private fun thucHienGo(ctx: Context) {
            val lenh = LenhGo.doc(Kho(ctx).lenhGo)
            val cho = lenh?.goMayCho(System.currentTimeMillis())
            NhatKy.tin(TAG, "Ba Mẹ gỡ máy bằng mã Ba Mẹ — ngừng quản lý${if (cho != null) ", báo máy chủ khi có mạng" else ""}")
            // thứ tự chịu được chết giữa chừng: (1) ghi việc báo bù (giữ lần trước nếu đã có) → (2) gỡ + xoá Kho (xoaHet GIỮ lenhGo + goMayCho;
            //     dưới khoá PinMay ⇒ lần ghi đang bay không chen vào) → (3) hẹn báo bù → (4) xoá lệnh. Chết trước (4) ⇒ lần bật sau làm lại từ (1).
            if (cho != null && Kho(ctx).goMayCho == null) Kho(ctx).goMayCho = cho.json()
            PinMay.goDuoiKhoa {
                try { ThucThi.goHet(ctx) } catch (e: Exception) { NhatKy.canh(TAG, "gỡ máy bằng mã lỗi", e); Kho(ctx).xoaHet() }
            }
            val k = Kho(ctx)
            if (k.goMayCho != null) ViecBaoGo.hen(ctx)
            k.lenhGo = null
        }

        /**
         * «Đổi người» / «Đăng xuất» (#267): chốt phút của bé đang dùng NGAY (trước khi cổng đổi) rồi gửi `dong-bo` có `con` của bé đó — phút
         * bé trước dừng tính, không đổ sang bé sau. Gọi trên luồng NỀN, TRƯỚC khi báo dang-xuat (tuần tự: dong-bo tới máy chủ khi bé đó
         * vẫn là người dùng máy ⇒ `phutBoiMa` áp đúng bé).
         */
        fun chotPhut(ctx: Context) {
            val k = Kho(ctx)
            if (k.cheDoThu) return
            val ph = k.phanHoi?.let { try { docPhanHoiNhip(it) } catch (_: Exception) { null } } ?: return
            val nowMay = System.currentTimeMillis()
            val a = PinMay.anh(k, nowMay)
            // #337: luật của đúng bé đang dùng (gói mất mạng khi nhịp cuối là của bé khác); chưa có luật ⇒ máy đang khoá, không có phút để chốt
            val luat = luatTheoBe(k, ph, a)
            val cs = when (luat) { is LuatBe.TuGoi -> luat.ph.chinhSach; LuatBe.ChoMang -> return; LuatBe.NhipCuoi -> ph.chinhSach }
            try { catGoiBeRoi(ctx, k, a, luat, ph, cs, nowMay) } catch (e: Exception) { NhatKy.canh(TAG, "cắt gói bé rời máy lỗi", e) }
            if (cs.sao == null) return
            ghiSo(k, cs, DoPhut.homNay(ctx, cs.tz, nowMay), a.cong, a.nd?.conId, Instant.ofEpochMilli(nowMay + k.lechGioMs),
                MoTamOffline.doc(k.moTamOffline).dangMo(nowMay))
            guiDongBo(ctx, k)
        }

        /**
         * «Xin Ba Mẹ cho vay sao» (#263 — `POST hoc-vien/xin-vay {soSao, mucDich, loiNhan?}`) trên luồng nền. Mất mạng ⇒ lưu, có mạng là gửi
         * (them-qpj5mdyr «Đã lưu lời xin · Có mạng là gửi Ba Mẹ ngay»). Trả câu báo cho Con.
         */
        fun xinVay(ctx: Context, soSao: Int, loiNhan: String = ""): String {
            val k = Kho(ctx)
            val than = vn.aiilab.aiigrow.maycon.logic.thanXinVay(soSao, loiNhan)
            if (k.cheDoThu) { k.tepYeuCauThu.appendText(than.toString() + "\n"); return "Đã gửi Ba Mẹ (chế độ thử). Chờ Ba Mẹ trả lời nhé." }
            fun luu(): String = synchronized(KHOA_XIN_VAY) {
                val con = PinMay.nguoiDung(k)?.conId ?: ""
                // #684: chỉ một ô chờ — lời xin cũ của cùng bé bị thay ⇒ nói rõ (trước: cả hai đều «Đã lưu»)
                val cu = k.xinVayCho?.takeIf { xetXinVayCho(k.xinVayChoLuc, k.xinVayChoCon, con, System.currentTimeMillis()) == XetXinVayCho.GUI }
                    ?.let { try { JSONObject(it).optInt("soSao") } catch (_: Exception) { null } }
                k.xinVayCho = than.toString(); k.xinVayChoLuc = System.currentTimeMillis(); k.xinVayChoCon = con
                cauLuuXinVay(soSao, cu)
            }
            return try {
                val r = MayChu(k.mayChu, k.token).xinVay(than)
                HocVien.ghiLoiXin(ctx, r.optString("id").ifBlank { null }, soSao, false, vay = true)
                "Đã gửi Ba Mẹ lời xin vay $soSao sao. Chờ Ba Mẹ trả lời nhé."
            } catch (e: MayChu.Loi) { if (boViecCho(e.http)) e.cau else luu()   // 5xx / 408 / 429 = như mất mạng
            } catch (e: Exception) { luu() }
        }

        /** Gửi lời xin vay đã lưu lúc mất mạng (≤ 24 giờ). #684: bỏ lời xin (máy chủ từ chối, quá hạn) thì báo Con — Con đã được báo «Đã lưu». */
        fun guiXinVayCho(ctx: Context, k: Kho) {
            // đọc / xoá ba khoá lời xin dưới cùng khoá với lúc lưu (luu) — không đọc lời xin mới với mốc giờ / bé của lời xin cũ
            fun boNeuVan(s: String) = synchronized(KHOA_XIN_VAY) { if (k.xinVayCho == s) k.xinVayCho = null }   // Con lưu lời xin mới ⇒ giữ
            val (s, xet) = synchronized(KHOA_XIN_VAY) {
                val s = k.xinVayCho ?: return
                s to xetXinVayCho(k.xinVayChoLuc, k.xinVayChoCon, PinMay.nguoiDung(k)?.conId, System.currentTimeMillis())
            }
            val than = try { JSONObject(s) } catch (_: Exception) { boNeuVan(s); return }
            val soSao = than.optInt("soSao")
            when (xet) {
                XetXinVayCho.QUA_HAN -> { boNeuVan(s); HocVien.baoXinKhongGui(ctx, cauXinVayKhongGui(soSao, null)); return }
                // lời xin của bé khác (đã Đổi người) ⇒ huỷ, không gửi nhầm tên bé đang dùng; không báo bé đang dùng về lời xin của bé khác
                XetXinVayCho.DOI_NGUOI -> { boNeuVan(s); NhatKy.tin(TAG, "bỏ lời xin vay $soSao sao chờ mạng của bé trước (đã đổi người)"); return }
                XetXinVayCho.GUI -> {}
            }
            try {
                val r = MayChu(k.mayChu, k.token).xinVay(than)
                boNeuVan(s)
                HocVien.ghiLoiXin(ctx, r.optString("id").ifBlank { null }, soSao, false, vay = true)
            } catch (e: MayChu.Loi) {
                if (boViecCho(e.http)) {
                    boNeuVan(s)
                    NhatKy.canh(TAG, "máy chủ từ chối lời xin vay chờ mạng (${e.http} ${e.ma})")
                    HocVien.baoXinKhongGui(ctx, cauXinVayKhongGui(soSao, e.cau))
                }
            } catch (_: Exception) {}
        }
    }
}
