package vn.aiilab.aiigrow.maycon

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import vn.aiilab.aiigrow.maycon.logic.CHO_QUA_CAI_DAT_MS
import vn.aiilab.aiigrow.maycon.logic.GOI_LUON_CHO
import vn.aiilab.aiigrow.maycon.logic.NhanAiiGrow
import vn.aiilab.aiigrow.maycon.logic.QUET_NUT_TOI_DA
import vn.aiilab.aiigrow.maycon.logic.TrangNhayCam
import vn.aiilab.aiigrow.maycon.logic.canDocCuaSo
import vn.aiilab.aiigrow.maycon.logic.dangChoQua
import vn.aiilab.aiigrow.maycon.logic.xetTrangNhayCam
import vn.aiilab.aiigrow.maycon.logic.TuDangXuatChu

/**
 * Đường KHÔNG cần khôi phục gốc: dịch vụ Trợ năng nghe «cửa sổ tiền cảnh đổi sang app nào». App bị chặn lên tiền cảnh ⇒ về màn hình chính
 * + phủ màn chặn. Khoá cả máy ⇒ phủ màn khoá.
 * #1367: CHỈ trên Cài đặt / trình gỡ app / màn hình chính (logic/CaiDatNhayCam.kt › canDocCuaSo) dịch vụ đọc chữ của cửa sổ
 * (canRetrieveWindowContent=true) để nhận ra trang tắt quyền quản trị / tắt Trợ năng / gỡ AiiGrow ⇒ phủ «Trang này cần Ba Mẹ» (ManCanBaMe).
 * Chữ chỉ so khớp tại máy, không lưu, không gửi đi; app khác của bé không đọc.
 * Android ghi rõ trong Cài đặt › Trợ năng rằng AiiGrow đang bật; Con / Ba Mẹ tắt được — tắt thì nhịp báo `troNang=false` cho Ba Mẹ.
 */
class TroNang : AccessibilityService() {
    private val h = Handler(Looper.getMainLooper())
    private var phu: GiaoDien.ManKhoaView? = null
    private var goiTienCanh: String? = null
    private var phuGoi: String? = null

    private var theoDoi: View? = null
    private var hoi: View? = null
    private val demHoi = object : Runnable { override fun run() { veHoi(); if (hoi != null) h.postDelayed(this, 1_000) } }
    private var hoiHanLuc = 0L

    // #1367 màn «Trang này cần Ba Mẹ» trên Cài đặt
    private var phuCaiDat: ManCanBaMe? = null
    private var goiCaiDat: String? = null
    /** App NGOÀI AiiGrow đang ở tiền cảnh + lớp cửa sổ của nó (lớp phủ của chính AiiGrow không ghi đè). */
    private var goiNgoai: String? = null
    private var lopTienCanh: String? = null
    private val ghiLuc = HashMap<TrangNhayCam, Long>()
    private val nhan by lazy { NhanAiiGrow(getString(R.string.ten_app), getString(R.string.ten_tro_nang)) }
    private val home by lazy {
        try { packageManager.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0)?.activityInfo?.packageName } catch (_: Exception) { null }
    }
    private val quet = Runnable { quetCaiDat(null, emptyList()) }

    override fun onServiceConnected() {
        dangChay = this; DichVuNhip.batDau(this); xet(); ganTheoDoi()
        TuDangXuatMay.hanHoiDangMo().takeIf { it > 0 }?.let { moHoi(it) }   // #1008 trợ năng nối lại khi đang hỏi ⇒ hiện lại hộp
    }
    override fun onDestroy() {
        an(); anCaiDat(); boHoi(); goTheoDoi(); if (dangChay === this) dangChay = null
        // #1369: Trợ năng bị tắt (Con tắt trong Cài đặt) ⇒ dịch vụ nhịp xét lại ngay: quyền đổi ⇒ nhịp ⇒ Ba Mẹ được báo
        //     Máy hết ghép (đã gỡ bằng mã / chưa ghép) ⇒ không bật dịch vụ tiền cảnh «Ba Mẹ quản lý máy này» (#1093)
        try { if (Kho(applicationContext).daGhep) DichVuNhip.apNgay(applicationContext) } catch (_: Exception) {}
        super.onDestroy()
    }
    override fun onInterrupt() {}

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (e == null) return
        val g = e.packageName?.toString()
        // #1367: nội dung cửa sổ đổi (Cài đặt chuyển trang trong cùng activity, hộp hiện lên) ⇒ quét lại sau 250 ms. Không tính là «bé thao tác»
        //     (video / đồng hồ tự đổi nội dung) ⇒ không đụng TuDangXuatMay.
        if (e.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
            if (g != null && g == goiNgoai) { h.removeCallbacks(quet); h.postDelayed(quet, 250) }
            return
        }
        // #1008: chạm / gõ (mọi app) hoặc app khác lên tiền cảnh = bé còn dùng máy (chỉ lấy GIỜ, không đọc nội dung). Không tính cửa sổ của
        //     systemui (thông báo nổi «Con còn dùng không?») hay của chính AiiGrow (hộp hỏi, màn chặn) — không thì hộp tự đóng, không bao giờ hết giờ.
        //     Cuộn của app khác vẫn tính (đọc / xem video chỉ cuộn) — băng chuyền tự cuộn chỉ làm chậm lúc đăng xuất, không đá bé đang dùng ra.
        if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            if (e.eventType != AccessibilityEvent.TYPE_VIEW_SCROLLED || g != packageName && g != "com.android.systemui") TuDangXuatMay.thaoTac()
            return
        }
        if (g == null || g == "com.android.systemui") return
        if (g != packageName) TuDangXuatMay.thaoTac()
        if (MienChanMay.suKienCu(g, e.eventTime)) return
        MienChanMay.tienCanh(this, g)   // #1467: con rời camera / bộ chọn hình ⇒ hết miễn, xet() bên dưới chặn ngay
        // đang phủ «Trang này cần Ba Mẹ»: app khác lên tiền cảnh (bé bấm Về / Gần đây) ⇒ gỡ phủ
        if (phuCaiDat != null && g != packageName && g != goiCaiDat) anCaiDat()
        goiTienCanh = g
        xet()
        if (g != packageName) {
            goiNgoai = g; lopTienCanh = e.className?.toString()
            quetCaiDat(lopTienCanh, e.text?.mapNotNull { it?.toString() }.orEmpty())
        }
    }

    /** #1367: máy cài thường đã ghép, không phải Device Owner, Ba Mẹ không đang dùng máy, chưa cho qua bằng mã. */
    private fun canChanCaiDat(): Boolean {
        val k = Kho(this)
        if (!k.daGhep || QuanTri.laDeviceOwner(this)) return false
        val now = System.currentTimeMillis()
        if (dangChoQua(choQuaDen, now)) return false
        return PinMay.baMeDen(k, now) == 0L
    }

    /** #1367: đọc chữ cửa sổ tiền cảnh (chỉ Cài đặt / trình gỡ app / màn hình chính) ⇒ trang tắt / gỡ AiiGrow thì phủ màn cần Ba Mẹ. */
    private fun quetCaiDat(lop: String?, chuSuKien: List<String>) {
        if (phuCaiDat != null) return   // đang phủ: chỉ gỡ khi đổi app / Ba Mẹ nhập mã / bé bấm Về
        val g = goiNgoai ?: return
        if (!canDocCuaSo(g, home)) return
        try {
            if (!canChanCaiDat()) return
            val trang = xetTrangNhayCam(g, lop ?: lopTienCanh, chuSuKien + docChu(g), nhan, home, QuanTri.laAdmin(this)) ?: return
            hienCaiDat(trang, g)
        } catch (ex: Exception) { NhatKy.canh(TAG, "quét trang Cài đặt lỗi", ex) }
    }

    /** Chữ + mô tả của các nút trên cửa sổ đang hoạt động (đúng app `g`), tối đa QUET_NUT_TOI_DA nút. Không lưu. */
    private fun docChu(g: String): List<String> {
        val goc = rootInActiveWindow ?: return emptyList()
        if (goc.packageName?.toString() != g) return emptyList()
        val ra = ArrayList<String>()
        val hang = ArrayDeque<AccessibilityNodeInfo>(); hang.add(goc)
        var dem = 0
        while (hang.isNotEmpty() && dem < QUET_NUT_TOI_DA) {
            val n = hang.removeFirst(); dem++
            n.text?.toString()?.takeIf { it.isNotBlank() }?.let(ra::add)
            n.contentDescription?.toString()?.takeIf { it.isNotBlank() }?.let(ra::add)
            for (i in 0 until n.childCount) n.getChild(i)?.let(hang::add)
        }
        return ra
    }

    private fun hienCaiDat(trang: TrangNhayCam, g: String) {
        val v = ManCanBaMe(this,
            onVe = { anCaiDat(); performGlobalAction(GLOBAL_ACTION_HOME) },
            onMo = {
                choQuaDen = System.currentTimeMillis() + CHO_QUA_CAI_DAT_MS
                NhatKy.tin(TAG, "Ba Mẹ nhập mã đúng — cho mở trang ${trang.ten} trong 5 phút")
                anCaiDat()
            })
        val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.OPAQUE)
        try { (getSystemService(WINDOW_SERVICE) as WindowManager).addView(v.goc, lp) } catch (ex: Exception) { NhatKy.canh(TAG, "không phủ được màn cần Ba Mẹ", ex); return }
        v.ve(trang)
        phuCaiDat = v; goiCaiDat = g
        // Nhật ký máy cho Ba Mẹ (mỗi loại trang tối đa một dòng / phút — bé mở đi mở lại không làm đầy nhật ký)
        val now = System.currentTimeMillis()
        if (now - (ghiLuc[trang] ?: 0L) > 60_000) { ghiLuc[trang] = now; NhatKy.canh(TAG, "Con mở trang ${trang.ten} — AiiGrow đã chặn, cần mã Ba Mẹ") }
    }

    private fun anCaiDat() {
        h.removeCallbacks(quet)
        phuCaiDat?.let { p -> p.huy(); try { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(p.goc) } catch (_: Exception) {} }
        phuCaiDat = null; goiCaiDat = null
    }

    /** Device Owner: setPackagesSuspended đã chặn — trợ năng chỉ phủ khi KHÔNG là Device Owner. */
    private fun xet() {
        if (QuanTri.laDeviceOwner(this)) { an(); return }
        val ht = HienThi.doc(Kho(this).hienThi) ?: run { an(); return }
        val g = goiTienCanh
        when {
            ht.khoaCaMay && ht.dangKhoaThat && (g == null || g !in GOI_LUON_CHO) -> hien(ht, null)
            g != null && g in ht.goiChan && g != MienChanMay.goiMien() -> { performGlobalAction(GLOBAL_ACTION_HOME); hien(ht, g) }
            else -> an()
        }
    }

    private fun hien(ht: HienThi, goi: String?) {
        val v = phu ?: GiaoDien.ManKhoaView(this,
            onXin = { an(); startActivity(Intent(this, ManChinh::class.java).putExtra("xin", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) },
            onVe = { an(); performGlobalAction(GLOBAL_ACTION_HOME) },
        ).also {
            phu = it
            val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.OPAQUE)
            val wm = getSystemService(WINDOW_SERVICE) as WindowManager
            wm.addView(it.goc, lp)
            // #1008: hộp «Con còn dùng không?» đang mở ⇒ đưa lên trên màn chặn vừa phủ (bé vẫn thấy và bấm được «Con vẫn đang dùng»)
            hoi?.let { v -> try { val l = v.layoutParams; wm.removeView(v); wm.addView(v, l) } catch (_: Exception) {} }
        }
        phuGoi = goi
        v.ve(ht, goi)
        v.nutVe?.visibility = if (ht.khoaCaMay && ht.dangKhoaThat) android.view.View.GONE else android.view.View.VISIBLE
    }

    private fun an() {
        phu?.huy()
        phu?.let { try { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(it.goc) } catch (_: Exception) {} }
        phu = null; phuGoi = null
    }

    /** #1008: ô 1×1 trong suốt nhận ACTION_OUTSIDE cho MỌI lần chạm màn hình (toạ độ hệ thống xoá về 0 — chỉ biết «có chạm») ⇒ đếm không thao tác
     *  đúng cả với game / app không phát sự kiện trợ năng. Không chặn chạm (NOT_TOUCH_MODAL, không nhận tiêu điểm). */
    private fun ganTheoDoi() {
        if (theoDoi != null) return
        val v = View(this).apply { setOnTouchListener { _, _ -> TuDangXuatMay.thaoTac(); false } }
        val lp = WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSPARENT).apply { gravity = Gravity.TOP or Gravity.START }
        try { (getSystemService(WINDOW_SERVICE) as WindowManager).addView(v, lp); theoDoi = v } catch (_: Exception) {}
    }

    private fun goTheoDoi() {
        theoDoi?.let { try { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(it) } catch (_: Exception) {} }
        theoDoi = null
    }

    /** #1008 hộp «Con còn dùng không?» phủ trên cùng (trên cả màn chặn). Chạm bất kỳ đâu trên hộp cũng tính là còn dùng. */
    private fun moHoi(hanLuc: Long) {
        hoiHanLuc = hanLuc
        if (hoi == null) {
            val c = this
            val the = GiaoDien.the(c).apply {
                orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
                addView(GiaoDien.chu(c, TuDangXuatChu.TIEU, 22f, dam = true).apply { gravity = Gravity.CENTER })
                addView(GiaoDien.chu(c, TuDangXuatChu.PHU, 15f, GiaoDien.CHU_PHU).apply { gravity = Gravity.CENTER; setPadding(0, GiaoDien.dp(c, 8), 0, GiaoDien.dp(c, 8)) })
                addView(GiaoDien.chu(c, "", 16f).apply { gravity = Gravity.CENTER; tag = "dem"; setPadding(0, 0, 0, GiaoDien.dp(c, 16)) })
                addView(GiaoDien.nut(c, TuDangXuatChu.NUT_GIU) { DichVuNhip.giuLai(c) })
            }
            val goc = FrameLayout(c).apply {
                setBackgroundColor(0x99000000.toInt())
                setOnClickListener { DichVuNhip.giuLai(c) }
                addView(the, FrameLayout.LayoutParams(GiaoDien.dp(c, 340), FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
            }
            val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT)
            try { (getSystemService(WINDOW_SERVICE) as WindowManager).addView(goc, lp); hoi = goc } catch (_: Exception) { return }
        }
        h.removeCallbacks(demHoi); demHoi.run()
    }

    private fun veHoi() {
        val giay = ((hoiHanLuc - System.currentTimeMillis() + 999) / 1000).toInt().coerceAtLeast(0)
        (hoi?.findViewWithTag<TextView>("dem"))?.text = TuDangXuatChu.demNguoc(giay)
    }

    private fun boHoi() {
        h.removeCallbacks(demHoi)
        hoi?.let { try { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(it) } catch (_: Exception) {} }
        hoi = null
    }

    companion object {
        private const val TAG = "AiiGrowCaiDat"
        @Volatile private var dangChay: TroNang? = null
        /** #1367: Ba Mẹ nhập mã đúng ⇒ hạn cho qua trang Cài đặt nhạy cảm (giờ máy). Chỉ trong bộ nhớ — dịch vụ khởi động lại thì chặn lại. */
        @Volatile private var choQuaDen = 0L

        fun hienHoi(hanLuc: Long) { dangChay?.let { s -> s.h.post { s.moHoi(hanLuc) } } }
        fun anHoi() { dangChay?.let { s -> s.h.post { s.boHoi() } } }

        /** #1467: camera / bộ chọn hình `goi` vừa đóng, AiiGrow lên lại (luồng bất kỳ). */
        fun daDong(goi: String) { dangChay?.let { s -> s.h.post { if (s.goiTienCanh == goi) s.goiTienCanh = s.packageName; s.xet() } } }

        /** Dịch vụ nhịp gọi sau mỗi vòng (luồng bất kỳ). */
        fun capNhat() { dangChay?.let { s -> s.h.post { s.xet() } } }

        fun dangBat(ctx: Context): Boolean {
            val ds = Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
            val ten = ComponentName(ctx, TroNang::class.java)
            return ds.split(':').any { ComponentName.unflattenFromString(it) == ten }
        }
    }
}
