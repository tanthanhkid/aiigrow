package vn.aiilab.aiigrow.maycon

import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.PowerManager
import android.text.InputFilter
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import vn.aiilab.aiigrow.maycon.logic.HOI_GOI_Y
import vn.aiilab.aiigrow.maycon.logic.HOI_NOI_DUNG_DAI
import vn.aiilab.aiigrow.maycon.logic.HOI_NUT_CHAC
import vn.aiilab.aiigrow.maycon.logic.HOI_NUT_DE_SAU
import vn.aiilab.aiigrow.maycon.logic.HOI_NUT_QUAY_LAI
import vn.aiilab.aiigrow.maycon.logic.HOI_NUT_TREN_MAY
import vn.aiilab.aiigrow.maycon.logic.HOI_NUT_XONG
import vn.aiilab.aiigrow.maycon.logic.HOI_PHU_1
import vn.aiilab.aiigrow.maycon.logic.HOI_TIEU_DE_1
import vn.aiilab.aiigrow.maycon.logic.HOI_TIEU_DE_2
import vn.aiilab.aiigrow.maycon.logic.HoiCho
import vn.aiilab.aiigrow.maycon.logic.LoaiNguoiDung
import vn.aiilab.aiigrow.maycon.logic.LuaChonHoi
import vn.aiilab.aiigrow.maycon.logic.SuKienHoi
import vn.aiilab.aiigrow.maycon.logic.TraLoiHoi
import vn.aiilab.aiigrow.maycon.logic.XetHoi
import vn.aiilab.aiigrow.maycon.logic.boHangDoiHoi
import vn.aiilab.aiigrow.maycon.logic.boTraLoiKhiLoi
import vn.aiilab.aiigrow.maycon.logic.docHangDoiHoi
import vn.aiilab.aiigrow.maycon.logic.docHoiNhiemVu
import vn.aiilab.aiigrow.maycon.logic.docNguoiDung
import vn.aiilab.aiigrow.maycon.logic.ghiHoiTheoBe
import vn.aiilab.aiigrow.maycon.logic.hangDoiHoiJson
import vn.aiilab.aiigrow.maycon.logic.hoiTheoBe
import vn.aiilab.aiigrow.maycon.logic.ketQuaBuoc1
import vn.aiilab.aiigrow.maycon.logic.moKhoaCanHoi
import vn.aiilab.aiigrow.maycon.logic.thanHoiNhiemVu
import vn.aiilab.aiigrow.maycon.logic.themHangDoiHoi
import vn.aiilab.aiigrow.maycon.logic.xetHoi
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * #1136 «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi mở máy (logic thuần: logic/HoiNhiemVu.kt). CHỈ là nhắc nhở — không đổi
 * trạng thái khoá / mở, không đăng xuất. «Mở máy» = khởi động máy (KhoiDong), bé đăng nhập / đổi bé (PinMay.dangNhap), mở khoá màn hình sau
 * khi màn tắt / khoá ≥ 30 phút (DichVuNhip › nhanManHinh). Sự kiện chỉ ghi lượt chờ; vòng nhịp (DichVuNhip.vong) xét và mở màn hỏi khi
 * công tắc của bé đang dùng (`hoiNhiemVu` trong nhịp) bật. Câu trả lời ⇒ hàng đợi bền ⇒ `POST hoi-nhiem-vu` (mất mạng ⇒ gửi bù sau nhịp).
 */
object HoiNhiemVuMay {
    private const val TAG = "AiiGrowHoi"
    const val MA_TB_HOI = 10
    private val khoa = Any()
    private val nen = Executors.newSingleThreadExecutor { r -> Thread(r, "aiigrow-hoi").apply { isDaemon = true } }
    private val dangGui = AtomicBoolean(false)

    private fun conDangDung(k: Kho): String? = PinMay.nguoiDung(k)?.takeIf { it.loai == LoaiNguoiDung.CON }?.conId

    /** Sự kiện «mở máy» ⇒ ghi lượt hỏi chờ (thay lượt cũ). Vòng nhịp kế xét. */
    fun coSuKien(ctx: Context, sk: SuKienHoi, con: String? = null) {
        try {   // gọi giữa đường đăng nhập / khởi động: không bao giờ ném ra
            val k = Kho(ctx)
            if (k.daGhep) {
                synchronized(khoa) { k.hoiCho = HoiCho(System.currentTimeMillis(), sk, con).json() }
                NhatKy.tin(TAG, "mở máy (${sk.name}) — xét hỏi nhiệm vụ")
            }
        } catch (e: Exception) { NhatKy.canh(TAG, "ghi lượt hỏi nhiệm vụ lỗi", e) }
    }

    /** Màn hình tắt (SCREEN_OFF): nhớ lúc bắt đầu tắt / khoá. */
    fun manTat(ctx: Context, now: Long) { val k = Kho(ctx); if (k.hoiTatTu == 0L) k.hoiTatTu = now }

    /** Bé vào lại máy: USER_PRESENT (mở khoá), hoặc SCREEN_ON khi máy không có màn khoá. Tắt / khoá ≥ 30 phút ⇒ lượt hỏi. */
    fun manMo(ctx: Context, now: Long) {
        val k = Kho(ctx)
        val tat = k.hoiTatTu
        if (tat == 0L) return
        k.hoiTatTu = 0
        if (moKhoaCanHoi(tat, now)) coSuKien(ctx, SuKienHoi.MO_KHOA, conDangDung(k))
    }

    /** Màn hình còn khoá / tắt — chưa hiện màn hỏi (hiện sau khi bé mở khoá). */
    fun manDangKhoa(ctx: Context): Boolean {
        val km = ctx.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
        return km.isKeyguardLocked || !pm.isInteractive
    }

    /** Nhịp vừa nhận (luồng nhịp): nhớ công tắc `hoiNhiemVu` của bé máy chủ báo trong CÙNG phản hồi (dùng khi mất mạng). */
    fun sauNhip(k: Kho, r: JSONObject) {
        val con = docNguoiDung(r)?.takeIf { it.loai == LoaiNguoiDung.CON }?.conId
        k.hoiTheoBe = ghiHoiTheoBe(k.hoiTheoBe, con, docHoiNhiemVu(r), System.currentTimeMillis())
    }

    /** Chế độ thử: công tắc lấy từ tệp chính sách giả, gán cho bé đang dùng. */
    fun theoTepThu(k: Kho, phanHoi: String) {
        val bat = docHoiNhiemVu(phanHoi)
        val ct = hoiTheoBe(k.hoiTheoBe, conDangDung(k))
        if (ct.bat != bat || ct.luc == 0L) k.hoiTheoBe = ghiHoiTheoBe(k.hoiTheoBe, conDangDung(k), bat, System.currentTimeMillis())
    }

    /** Mỗi vòng nhịp: lượt hỏi đang chờ ⇒ hiện / chờ / bỏ (logic/HoiNhiemVu.kt › xetHoi). */
    fun xet(ctx: Context, k: Kho, a: PinMay.AnhCong, now: Long) {
        val s = k.hoiCho ?: return
        val cho = HoiCho.doc(s)
        val conId = a.nd?.takeIf { it.loai == LoaiNguoiDung.CON }?.conId
        // màn khoá AiiGrow (ManKhoa) đang hiện ⇒ chờ như màn khoá hệ thống: không phủ lên màn khoá, hỏi khi máy mở lại
        val kq = xetHoi(cho, a.cong, hoiTheoBe(k.hoiTheoBe, conId), manDangKhoa(ctx) || ManKhoa.dangMo != null, now)
        if (kq == XetHoi.CHO) return
        // chỉ bỏ đúng lượt vừa xét — sự kiện mới chen vào giữa chừng thì giữ lượt mới
        val bo = synchronized(khoa) { if (k.hoiCho == s) { k.hoiCho = null; true } else false }
        if (bo && kq == XetHoi.HIEN) mo(ctx)
    }

    /** Mở màn hỏi (activity riêng, phủ lên trên — không lock task). Thêm thông báo dự phòng: Android chặn mở activity từ nền thì bé chạm vào. */
    private fun mo(ctx: Context) {
        NhatKy.tin(TAG, "hiện màn hỏi nhiệm vụ")
        try { thongBao(ctx) } catch (e: Exception) { NhatKy.canh(TAG, "chưa hiện được thông báo hỏi nhiệm vụ", e) }
        try { ctx.startActivity(Intent(ctx, ManHoiNhiemVu::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
        catch (e: Exception) { NhatKy.canh(TAG, "chưa mở được màn hỏi nhiệm vụ", e) }
    }

    private fun thongBao(ctx: Context) {
        val pi = PendingIntent.getActivity(ctx, MA_TB_HOI, Intent(ctx, ManHoiNhiemVu::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(ctx, DichVuNhip.KENH_NHAC)
            .setSmallIcon(R.drawable.ic_aiigrow).setColor(Diu.KIM_DAM)
            .setContentTitle(HOI_TIEU_DE_1).setContentText(HOI_PHU_1)
            .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setContentIntent(pi).setAutoCancel(true).build()
        (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(MA_TB_HOI, n)
    }

    fun anThongBao(ctx: Context) = try { (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(MA_TB_HOI) } catch (_: Exception) {}

    /** Con trả lời ⇒ lưu hàng đợi (bền) rồi gửi trên luồng nền. Không bao giờ chặn bé: lỗi / mất mạng ⇒ gửi bù sau nhịp. */
    fun traLoi(ctx: Context, lc: LuaChonHoi, noiDung: String) {
        val k = Kho(ctx)
        val t = TraLoiHoi(UUID.randomUUID().toString(), lc, noiDung.trim().take(HOI_NOI_DUNG_DAI),
            Instant.ofEpochMilli(System.currentTimeMillis() + k.lechGioMs).toString(), conDangDung(k))
        NhatKy.tin(TAG, "con trả lời hỏi nhiệm vụ: ${lc.ma}")   // không ghi nội dung con gõ vào nhật ký agent
        if (k.cheDoThu) { try { k.tepYeuCauThu.appendText(JSONObject().put("hoiNhiemVu", t.json()).toString() + "\n") } catch (_: Exception) {}; return }
        synchronized(khoa) { k.hoiGuiCho = hangDoiHoiJson(themHangDoiHoi(docHangDoiHoi(k.hoiGuiCho), t)) }
        gui(ctx)
    }

    /** Gửi hết hàng đợi (luồng nền riêng, một lượt một lúc). Gọi sau mỗi câu trả lời và sau mỗi nhịp thành công. */
    fun gui(ctx: Context) {
        val c = ctx.applicationContext
        if (Kho(c).hoiGuiCho.isNullOrBlank()) return
        if (!dangGui.compareAndSet(false, true)) return
        try { nen.execute { try { guiHet(c) } catch (e: Exception) { NhatKy.canh(TAG, "gửi câu trả lời lỗi", e) } finally { dangGui.set(false) } } }
        catch (_: Exception) { dangGui.set(false) }
    }

    private fun guiHet(c: Context) {
        val k = Kho(c)
        if (k.cheDoThu || k.token == null) return
        val may = MayChu(k.mayChu, k.token)
        // gửi lần lượt bản chụp hàng đợi; mục giữ lại (409 khac_con — bé khác đang dùng máy) không chặn các mục sau
        val ds = synchronized(khoa) { docHangDoiHoi(k.hoiGuiCho) }
        if (ds.isEmpty()) { synchronized(khoa) { if (docHangDoiHoi(k.hoiGuiCho).isEmpty()) k.hoiGuiCho = null }; return }
        for (t in ds) {
            try {
                may.hoiNhiemVu(thanHoiNhiemVu(t, conDangDung(k)))
                NhatKy.tin(TAG, "đã gửi câu trả lời hỏi nhiệm vụ (${t.luaChon.ma})")
            } catch (e: MayChu.Loi) {
                // 4xx (noi_dung_ngan, máy chủ chưa có đường…) ⇒ bỏ, không thử mãi; 409 khac_con / 5xx / 408 / 429 ⇒ giữ, lần sau gửi
                if (!boTraLoiKhiLoi(e.http, e.ma)) continue
                NhatKy.canh(TAG, "máy chủ từ chối câu trả lời hỏi nhiệm vụ (${e.http} ${e.ma}) — bỏ")
            } catch (_: Exception) { return }   // mất mạng ⇒ giữ cả hàng
            synchronized(khoa) { k.hoiGuiCho = boHangDoiHoi(docHangDoiHoi(k.hoiGuiCho), t.ma).let { if (it.isEmpty()) null else hangDoiHoiJson(it) } }
        }
    }
}

/**
 * Màn hỏi (Dịu «Ánh kim» như các màn Con khác). Bước 1: ô gõ + «Xong» (≥ 5 chữ ⇒ co_viec; không ⇒ bước 2, giữ chữ đã gõ). Bước 2: ba lựa chọn
 * + «Quay lại ghi nhiệm vụ». Không có nút đóng; Back ở bước 1 không bỏ qua (bước 2 ⇒ về bước 1). Trả lời xong ⇒ đóng màn, máy vẫn theo
 * cấu hình hiện có của bé (kể cả «Thôi, để con hoàn thành trước đã» — chỉ đóng màn nhắc).
 */
class ManHoiNhiemVu : Activity() {
    private var buoc = 1
    private var noiDung = ""
    private var daXong = false
    private lateinit var goc: LinearLayout
    private var o: EditText? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        @Suppress("DEPRECATION") run {
            window.statusBarColor = Diu.NEN
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
        }
        buoc = savedInstanceState?.getInt("buoc", 1) ?: 1
        noiDung = savedInstanceState?.getString("noiDung") ?: ""
        goc = GiaoDien.cot(this, 24).apply { gravity = Gravity.CENTER_VERTICAL }
        setContentView(ScrollView(this).apply {
            background = GiaoDien.nenMan(); isFillViewport = true; addView(goc)
            setOnApplyWindowInsetsListener { v, i -> @Suppress("DEPRECATION") v.setPadding(0, i.systemWindowInsetTop, 0, i.systemWindowInsetBottom); i }
        })
        ve()
    }

    override fun onResume() { super.onResume(); HoiNhiemVuMay.anThongBao(this) }

    override fun onSaveInstanceState(outState: Bundle) {
        luuChu()
        outState.putInt("buoc", buoc); outState.putString("noiDung", noiDung)
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // bước 1: không bỏ qua bằng Back — phải bấm «Xong»; bước 2: về bước 1
        if (buoc == 2) { buoc = 1; ve() }
    }

    private fun luuChu() { o?.let { noiDung = it.text?.toString() ?: "" } }

    private fun ve() {
        goc.removeAllViews()
        o = null
        val the = Diu.the(this, dem = 24)
        the.addView(android.widget.FrameLayout(this).apply {
            background = Diu.tron(Diu.XANH_NHAT)
            addView(ImageView(this@ManHoiNhiemVu).apply { setImageResource(R.drawable.fl_trang); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO },
                android.widget.FrameLayout.LayoutParams(Diu.dp(this@ManHoiNhiemVu, 40), Diu.dp(this@ManHoiNhiemVu, 40), Gravity.CENTER))
            layoutParams = LinearLayout.LayoutParams(Diu.dp(this@ManHoiNhiemVu, 72), Diu.dp(this@ManHoiNhiemVu, 72))
                .apply { gravity = Gravity.CENTER_HORIZONTAL; bottomMargin = Diu.dp(this@ManHoiNhiemVu, 12) }
        })
        if (buoc == 1) veBuoc1(the) else veBuoc2(the)
        goc.addView(the)
    }

    private fun veBuoc1(the: LinearLayout) {
        the.addView(Diu.chu(this, HOI_TIEU_DE_1, 24f, Diu.CHU, true).giua())
        the.addView(Diu.chu(this, HOI_PHU_1, 16f, Diu.CHU2).giua().apply { setPadding(0, Diu.dp(this@ManHoiNhiemVu, 6), 0, 0) })
        val oGo = EditText(this).apply {
            hint = HOI_GOI_Y; filters = arrayOf(InputFilter.LengthFilter(HOI_NOI_DUNG_DAI))
            minLines = 4; maxLines = 8; gravity = Gravity.TOP or Gravity.START
            background = Diu.khoi(this@ManHoiNhiemVu, Diu.TRANG, 16, Diu.VIEN); setTextColor(Diu.CHU); setHintTextColor(Diu.CHU3); textSize = 16f
            typeface = Diu.font(this@ManHoiNhiemVu)
            setPadding(Diu.dp(this@ManHoiNhiemVu, 14), Diu.dp(this@ManHoiNhiemVu, 12), Diu.dp(this@ManHoiNhiemVu, 14), Diu.dp(this@ManHoiNhiemVu, 12))
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            setText(noiDung); setSelection(text?.length ?: 0)
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = Diu.dp(this@ManHoiNhiemVu, 16) }
        }
        o = oGo
        the.addView(oGo)
        the.addView(Diu.nut(this, HOI_NUT_XONG, Diu.KieuNut.CHINH) {
            luuChu()
            val lc = ketQuaBuoc1(noiDung)
            if (lc != null) xong(lc) else { anBanPhim(); buoc = 2; ve() }
        }.apply { (layoutParams as LinearLayout.LayoutParams).topMargin = Diu.dp(this@ManHoiNhiemVu, 16) })
    }

    private fun veBuoc2(the: LinearLayout) {
        the.addView(Diu.chu(this, HOI_TIEU_DE_2, 24f, Diu.CHU, true).giua())
        the.addView(Diu.gian(this, 8))
        the.addView(Diu.nut(this, HOI_NUT_CHAC, Diu.KieuNut.CHINH) { xong(LuaChonHoi.CHAC_KHONG) })
        the.addView(Diu.nut(this, HOI_NUT_TREN_MAY, Diu.KieuNut.PHU) { xong(LuaChonHoi.LAM_TREN_MAY) })
        the.addView(Diu.nut(this, HOI_NUT_DE_SAU, Diu.KieuNut.NHAT) { xong(LuaChonHoi.DE_SAU) })
        the.addView(Diu.nut(this, HOI_NUT_QUAY_LAI, Diu.KieuNut.CHU) { buoc = 1; ve() })
    }

    /** Gửi (nền, có hàng đợi) rồi đóng màn ngay — không chờ mạng, không đổi gì về khoá. */
    private fun xong(lc: LuaChonHoi) {
        if (daXong) return
        daXong = true
        val nd = noiDung
        val app = applicationContext
        Thread { try { HoiNhiemVuMay.traLoi(app, lc, nd) } catch (e: Exception) { NhatKy.canh("AiiGrowHoi", "lưu câu trả lời lỗi", e) } }.start()
        anBanPhim()
        HoiNhiemVuMay.anThongBao(this)
        finish()
    }

    /** Chữ canh giữa, chiếm hết bề ngang thẻ. */
    private fun android.widget.TextView.giua() = apply {
        gravity = Gravity.CENTER_HORIZONTAL
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
    }

    private fun anBanPhim() {
        try { (getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager).hideSoftInputFromWindow(window.decorView.windowToken, 0) } catch (_: Exception) {}
    }
}
