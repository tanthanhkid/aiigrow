package vn.aiilab.aiigrow.maycon

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import vn.aiilab.aiigrow.maycon.logic.TrangNhayCam

/**
 * #1367 — lớp phủ Trợ năng «Trang này cần Ba Mẹ» trên trang tắt quyền quản trị / tắt Trợ năng / gỡ AiiGrow (máy cài thường).
 * «Ba Mẹ nhập mã»: mã mở máy 6 số trong app Ba Mẹ, kiểm bằng PinMay.baMeXacThuc (có mạng: máy chủ; mất mạng: mã offline) — đúng ⇒ `onMo`
 * (cho qua trong 5 phút). Mã chỉ giữ trong bộ nhớ lúc đang gõ, không lưu xuống máy. «Về màn hình chính» ⇒ `onVe`.
 * Lớp phủ trợ năng không có bàn phím hệ thống ⇒ dùng bàn phím số tự vẽ (Diu.banPhim) như màn khoá.
 */
class ManCanBaMe(val c: Context, private val onVe: () -> Unit, private val onMo: () -> Unit) {
    private val h = Handler(Looper.getMainLooper())
    private val cot = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
        setPadding(Diu.dp(c, 20), Diu.dp(c, 20), Diu.dp(c, 20), Diu.dp(c, 20)) }
    /** Nút Back của máy: đang gõ mã ⇒ về bước đầu; bước đầu ⇒ về màn hình chính (luôn có đường thoát, không kẹt trên lớp phủ). */
    val goc = object : ScrollView(c) {
        override fun dispatchKeyEvent(ev: KeyEvent): Boolean {
            if (ev.keyCode != KeyEvent.KEYCODE_BACK) return super.dispatchKeyEvent(ev)
            if (ev.action == KeyEvent.ACTION_UP && !dangGui) { if (nhap) { nhap = false; go = ""; loi = null; ve() } else onVe() }
            return true
        }
    }.apply {
        background = GiaoDien.nenMan(); isFillViewport = true; clipToPadding = false
        addView(cot, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        val toiThieu = Diu.dp(c, 24)
        setPadding(0, toiThieu, 0, toiThieu)
        setOnApplyWindowInsetsListener { v, i -> @Suppress("DEPRECATION") v.setPadding(0, maxOf(toiThieu, i.systemWindowInsetTop), 0, maxOf(toiThieu, i.systemWindowInsetBottom)); i }
    }
    private var trang: TrangNhayCam = TrangNhayCam.THONG_TIN_APP
    private var nhap = false
    private var go = ""
    private var loi: String? = null
    private var dangGui = false
    @Volatile private var conSong = true

    /** Lớp phủ gỡ ⇒ bỏ mã đang gõ, kết quả kiểm mã về sau không vẽ nữa. */
    fun huy() { conSong = false; go = ""; h.removeCallbacksAndMessages(null) }

    fun ve(t: TrangNhayCam) { trang = t; ve() }

    private fun dp(v: Int) = Diu.dp(c, v)
    private fun chu(s: String, co: Float = 16f, mau: Int = Diu.CHU, dac: Boolean = false) =
        Diu.chu(c, s, co, mau, dac).apply { gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) } }

    private fun cauTrang() = when (trang) {
        TrangNhayCam.QUAN_TRI -> "Tắt quyền quản lý máy của AiiGrow cần Ba Mẹ đồng ý."
        TrangNhayCam.TRO_NANG -> "Tắt Trợ năng của AiiGrow cần Ba Mẹ đồng ý."
        TrangNhayCam.THONG_TIN_APP, TrangNhayCam.GO_APP -> "Gỡ, dừng hoặc xoá dữ liệu AiiGrow cần Ba Mẹ đồng ý."
    }

    private fun ve() {
        cot.removeAllViews()
        if (!nhap) {
            cot.addView(FrameLayout(c).apply {
                background = Diu.tron(Diu.XANH_NHAT)
                addView(ImageView(c).apply { setImageResource(R.drawable.fl_khoa); importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO },
                    FrameLayout.LayoutParams(dp(48), dp(48), Gravity.CENTER))
                layoutParams = LinearLayout.LayoutParams(dp(88), dp(88)).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(12) }
            })
            cot.addView(chu("Trang này cần Ba Mẹ", 26f, dac = true).apply { setPadding(0, dp(14), 0, 0) })
            cot.addView(chu(cauTrang(), 16f, Diu.CHU2))
            cot.addView(chu("Ba Mẹ đã được báo trong Nhật ký máy.", 15f, Diu.CHU3))
            cot.addView(Diu.nut(c, "Về màn hình chính") { onVe() })
            cot.addView(Diu.nut(c, "Ba Mẹ nhập mã", Diu.KieuNut.PHU) { nhap = true; go = ""; loi = null; ve() })
            return
        }
        cot.addView(Diu.nut(c, "‹  Quay lại", Diu.KieuNut.CHU) { if (!dangGui) { nhap = false; go = ""; loi = null; ve() } }.apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { gravity = Gravity.START }
            contentDescription = "Quay lại"
        })
        cot.addView(chu("Ba Mẹ nhập mã", 26f, dac = true))
        cot.addView(chu("Mở AiiGrow của Ba Mẹ → Cả nhà → hàng «… máy đã ghép» → chọn máy này → «Mã mở máy» (mục Cài đặt máy)", 15f, Diu.XANH_DAM, dac = true).apply {
            background = Diu.khoi(c, Diu.XANH_NHAT, 16, null); setPadding(dp(12), dp(8), dp(12), dp(8)) })
        val o = Diu.OMa(c); o.ve(go, loi != null && go.isEmpty()); cot.addView(o.goc)
        cot.addView(chu(loi ?: "Mã 6 số · đổi mỗi 5 phút", 14f, if (loi != null) Diu.LOI_DAM else Diu.CHU3, dac = loi != null))
        cot.addView(Diu.banPhim(c, { s -> if (!dangGui && go.length < 6) { go += s; loi = null; ve() } }, { if (go.isNotEmpty() && !dangGui) { go = go.dropLast(1); ve() } }))
        cot.addView(Diu.nut(c, if (dangGui) "Đang kiểm mã…" else "Xác nhận mã") {
            if (dangGui) return@nut
            if (go.length != 6) { loi = "Mã gồm đúng 6 chữ số."; ve(); return@nut }
            val ma = go; go = ""; dangGui = true; ve()
            Thread {
                val kq = PinMay.baMeXacThuc(c, ma)
                h.post {
                    if (!conSong) return@post
                    dangGui = false
                    if (kq.ve != null) { nhap = false; loi = null; onMo() } else { loi = kq.loi ?: "Chưa kiểm được mã — thử lại nhé."; ve() }
                }
            }.start()
        })
        cot.addView(chu("Mã đúng: con dùng được trang này trong 5 phút.", 13f, Diu.CHU3).apply { setPadding(0, dp(4), 0, dp(8)) })
    }
}
