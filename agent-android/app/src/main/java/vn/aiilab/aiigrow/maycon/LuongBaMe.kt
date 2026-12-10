package vn.aiilab.aiigrow.maycon

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.ViewGroup
import android.widget.LinearLayout
import vn.aiilab.aiigrow.maycon.logic.CAU_VE_HET
import vn.aiilab.aiigrow.maycon.logic.PHUT_BA_ME_TOI_DA
import vn.aiilab.aiigrow.maycon.logic.VeBaMe
import vn.aiilab.aiigrow.maycon.logic.docPhutBaMe

/**
 * #1091 / #1093 — «Ba Mẹ nhập mã» trên máy Con Android (khớp app AiiGrow phía Con `mobile/src/app/tre/ba-me.tsx`):
 * nhập mã 6 số → «Xác nhận mã» (PinMay.baMeXacThuc: có mạng `ba-me-xac-thuc`, mất mạng tự kiểm) → «Mã đúng rồi» với hai lựa chọn:
 *   1. «Mở máy cho Ba Mẹ» — «Đến khi kết thúc» / «Đặt thời lượng» (số phút 1–720) ⇒ phiên Ba Mẹ (không trừ giờ Con).
 *   2. «Gỡ máy này» ⇒ hộp «Gỡ máy này khỏi AiiGrow?» · Hủy (giữ nguyên) · Gỡ máy.
 * #1091 (cập nhật UI 09/12) / #1183: từ «Ai đang dùng máy?» Ba Mẹ chọn việc TRƯỚC rồi mới nhập mã (`batDau(viec)`):
 *   · Viec.MO «Mở máy cho Ba Mẹ»: mã đúng ⇒ chỉ phần chọn thời lượng, không có nút gỡ.
 *   · Viec.GO «Mã gỡ máy»: nhập mã + bấm «Gỡ máy» (đỏ) ⇒ xác thực rồi gỡ luôn (không bước chọn, không hộp hỏi lại).
 *     Gỡ lỗi sau khi mã đã xác thực ⇒ bấm lại dùng vé đó; gõ mã mới ⇒ bỏ vé cũ.
 *   · Viec.CHUNG (màn khoá «Ba Mẹ nhập mã»): hai lựa chọn như trên, nút gỡ «Gỡ máy này» (có hộp hỏi lại).
 * Hộp xác nhận vẽ ngay trong view (dùng được cả trong lớp phủ trợ năng — không có cửa sổ activity cho AlertDialog).
 * Dùng chung cho cổng PIN (ManPin) và màn khoá (GiaoDien «Ba Mẹ mở máy»). Không còn «mở tạm 15/30/60» theo mã.
 */
class LuongBaMe(val c: Context, private val onLui: () -> Unit, private val onXong: () -> Unit) {
    private enum class Buoc { NHAP, CHON, HOI_GO }
    enum class Viec { CHUNG, MO, GO }

    private val h = Handler(Looper.getMainLooper())
    val goc = LinearLayout(c).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT) }
    private var buoc = Buoc.NHAP
    private var go = ""
    private var loi: String? = null
    private var dangGui = false
    private var ve: VeBaMe? = null
    private var datPhut = false
    private var phutGo = ""
    private var viec = Viec.CHUNG

    /** Về đầu (rời luồng / máy đã mở). Giữ `viec` để «Quay lại» từ bước chọn vẫn về đúng màn nhập mã. */
    fun datLai() { buoc = Buoc.NHAP; go = ""; loi = null; ve = null; datPhut = false; phutGo = ""; dangGui = false }

    /** Vào luồng theo việc Ba Mẹ đã chọn (#1091 / #1183). */
    fun batDau(v: Viec) { datLai(); viec = v }

    private fun dp(v: Int) = Diu.dp(c, v)
    private fun chu(s: String, co: Float = 16f, mau: Int = Diu.CHU, dac: Boolean = false) =
        Diu.chu(c, s, co, mau, dac).apply { gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) } }
    private fun nutLui(f: () -> Unit) = Diu.nut(c, "‹  Quay lại", Diu.KieuNut.CHU) { if (!dangGui) f() }.apply {
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { gravity = Gravity.START }
        contentDescription = "Quay lại"
    }
    private fun dongLoi() = loi?.let { goc.addView(chu(it, 15f, Diu.LOI_DAM, dac = true)) }

    /** Vé hết hạn (Ba Mẹ để lâu ở bước chọn) ⇒ về nhập mã. */
    private fun conVe(): VeBaMe? {
        val v = ve
        if (v == null || !v.conHan(System.currentTimeMillis())) { datLai(); loi = CAU_VE_HET; ve(); return null }
        return v
    }

    fun ve() {
        goc.removeAllViews()
        when (buoc) {
            Buoc.NHAP -> if (viec == Viec.GO) veMaGo() else veNhap()
            Buoc.CHON -> veChon()
            Buoc.HOI_GO -> veHoiGo()
        }
    }

    // ---- nhập mã
    private fun veNhap() {
        goc.addView(nutLui { datLai(); onLui() })
        goc.addView(chu(if (viec == Viec.MO) "Mở máy cho Ba Mẹ" else "Ba Mẹ nhập mã", 26f, dac = true))
        goc.addView(chu("Nhập mã rồi bấm «Xác nhận mã»", 16f, Diu.CHU2))
        goc.addView(chu("Mở AiiGrow của Ba Mẹ → Cả nhà → hàng «… máy đã ghép» → chọn máy này → «Mã mở máy» (mục Cài đặt máy)", 15f, Diu.XANH_DAM, dac = true).apply {
            background = Diu.khoi(c, Diu.XANH_NHAT, 16, null); setPadding(dp(12), dp(8), dp(12), dp(8)) })
        val o = Diu.OMa(c); o.ve(go, loi != null && go.isEmpty()); goc.addView(o.goc)
        goc.addView(chu(loi ?: "Mã 6 số · đổi mỗi 5 phút", 14f, if (loi != null) Diu.LOI_DAM else Diu.CHU3, dac = loi != null))
        goc.addView(Diu.banPhim(c, { s -> if (!dangGui && go.length < 6) { go += s; loi = null; ve() } }, { if (go.isNotEmpty() && !dangGui) { go = go.dropLast(1); ve() } }))
        goc.addView(Diu.nut(c, if (dangGui) "Đang kiểm mã…" else "Xác nhận mã") {
            if (dangGui) return@nut
            if (go.length != 6) { loi = "Mã gồm đúng 6 chữ số."; ve(); return@nut }
            val ma = go; dangGui = true; ve()
            Thread {
                val kq = PinMay.baMeXacThuc(c, ma)
                h.post {
                    dangGui = false; go = ""
                    if (kq.ve != null) { ve = kq.ve; loi = null; datPhut = false; phutGo = ""; buoc = Buoc.CHON } else loi = kq.loi
                    ve()
                }
            }.start()
        })
        goc.addView(chu(if (viec == Viec.MO) "Mã đúng: Ba Mẹ chọn dùng đến khi kết thúc hoặc đặt thời lượng."
            else "Mã đúng: Ba Mẹ chọn mở máy cho Ba Mẹ hoặc gỡ máy này.", 13f, Diu.CHU3).apply { setPadding(0, dp(4), 0, dp(8)) })
    }

    // ---- hai lựa chọn
    private fun veChon() {
        goc.addView(nutLui { datLai(); ve() })
        goc.addView(chu(if (viec == Viec.MO) "Mở máy cho Ba Mẹ" else "Mã đúng rồi", 26f, dac = true))
        goc.addView(chu("Ba Mẹ dùng trong bao lâu", 16f, Diu.CHU2))
        val hang = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8) } }
        fun chip(s: String, chon: Boolean, f: () -> Unit) = Diu.nut(c, s, Diu.KieuNut.PHU) { if (!dangGui) f() }.apply {
            Diu.chon(c, this, chon)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = dp(4); marginEnd = dp(4) }
            contentDescription = s + if (chon) " (đang chọn)" else ""
        }
        hang.addView(chip("Đến khi kết thúc", !datPhut) { datPhut = false; loi = null; ve() })
        hang.addView(chip("Đặt thời lượng", datPhut) { datPhut = true; loi = null; ve() })
        goc.addView(hang)
        val phut = docPhutBaMe(phutGo)
        if (datPhut) {
            goc.addView(chu(if (phutGo.isEmpty()) "Nhập số phút" else "$phutGo phút", 24f, if (phut == null && phutGo.isNotEmpty()) Diu.LOI_DAM else Diu.CHU, dac = true)
                .apply { contentDescription = "Số phút Ba Mẹ dùng: ${phutGo.ifEmpty { "chưa nhập" }}" })
            goc.addView(chu("Từ 1 đến $PHUT_BA_ME_TOI_DA phút", 13f, Diu.CHU3))
            goc.addView(Diu.banPhim(c, { s -> if (!dangGui && phutGo.length < 3) { phutGo = (phutGo + s).trimStart('0'); loi = null; ve() } },
                { if (phutGo.isNotEmpty() && !dangGui) { phutGo = phutGo.dropLast(1); ve() } }))
        }
        dongLoi()
        goc.addView(Diu.nut(c, if (dangGui) "Đang mở…" else "Mở máy cho Ba Mẹ") {
            if (dangGui) return@nut
            if (datPhut && phut == null) { loi = "Thời lượng từ 1 đến $PHUT_BA_ME_TOI_DA phút."; ve(); return@nut }
            val v = conVe() ?: return@nut
            dangGui = true; loi = null; ve()
            Thread {
                val l = PinMay.baMeMoTheoVe(c, v, if (datPhut) phut else null)
                h.post { dangGui = false; if (l == null) { datLai(); onXong() } else { if (l == CAU_VE_HET) datLai(); loi = l }; ve() }
            }.start()
        }.apply { isEnabled = !(datPhut && phut == null) })
        if (viec != Viec.MO)
            goc.addView(Diu.nut(c, "Gỡ máy này", Diu.KieuNut.PHU) { if (!dangGui && conVe() != null) { loi = null; buoc = Buoc.HOI_GO; ve() } })
        goc.addView(chu("Kết thúc phiên hoặc hết giờ thì máy về «Ai đang dùng máy?». Máy vẫn được AiiGrow quản lý.", 13f, Diu.CHU2)
            .apply { setPadding(0, dp(4), 0, dp(8)) })
    }

    // ---- «Mã gỡ máy» (#1183): nhập đúng mã + bấm «Gỡ máy» là gỡ luôn
    private fun veMaGo() {
        goc.addView(nutLui { datLai(); onLui() })
        goc.addView(chu("Mã gỡ máy", 26f, dac = true))
        goc.addView(chu("Ba Mẹ nhập mã 6 số để gỡ máy này khỏi AiiGrow. Đúng mã, bấm «Gỡ máy» là xong.", 16f, Diu.CHU2))
        goc.addView(chu("Mở AiiGrow của Ba Mẹ → Cả nhà → hàng «… máy đã ghép» → chọn máy này → «Mã mở máy» (mục Cài đặt máy)", 15f, Diu.XANH_DAM, dac = true).apply {
            background = Diu.khoi(c, Diu.XANH_NHAT, 16, null); setPadding(dp(12), dp(8), dp(12), dp(8)) })
        val o = Diu.OMa(c); o.ve(go, loi != null && go.isEmpty()); goc.addView(o.goc)
        goc.addView(chu(loi ?: "Mã 6 số · đổi mỗi 5 phút", 14f, if (loi != null) Diu.LOI_DAM else Diu.CHU3, dac = loi != null))
        // gõ mã mới ⇒ bỏ vé cũ (vé của lần gỡ lỗi trước) ⇒ mã mới đi xác thực lại
        goc.addView(Diu.banPhim(c, { s -> if (!dangGui && go.length < 6) { ve = null; go += s; loi = null; ve() } }, { if (go.isNotEmpty() && !dangGui) { go = go.dropLast(1); ve() } }))
        goc.addView(Diu.nut(c, if (dangGui) "Đang gỡ…" else "Gỡ máy") {
            if (dangGui) return@nut
            val coVe = ve?.takeIf { it.conHan(System.currentTimeMillis()) }
            if (coVe == null && go.length != 6) { ve = null; loi = "Mã gồm đúng 6 chữ số."; ve(); return@nut }
            val ma = go; dangGui = true; loi = null; ve()
            Thread {
                val kq = if (coVe == null) PinMay.baMeXacThuc(c, ma) else null
                val v: VeBaMe? = coVe ?: kq?.ve
                val l: String? = if (v != null) PinMay.baMeGoMay(c, v) else kq?.loi
                h.post {
                    dangGui = false; go = ""
                    if (v != null && l == null) { datLai(); onXong() }
                    else { ve = if (l == CAU_VE_HET) null else v; loi = l ?: "Chưa gỡ được máy — thử lại nhé." }
                    ve()
                }
            }.start()
        }.apply { background = Diu.khoi(c, Diu.LOI, 18, null); setTextColor(Diu.TRANG); contentDescription = "Gỡ máy" })
        goc.addView(chu("Gỡ xong, AiiGrow ngừng quản lý máy này. Muốn quản lý lại, Ba Mẹ ghép máy lần nữa.", 13f, Diu.CHU2).apply { setPadding(0, dp(4), 0, dp(8)) })
    }

    // ---- hộp «Gỡ máy này khỏi AiiGrow?»
    private fun veHoiGo() {
        val the = Diu.the(c)
        the.addView(chu("Gỡ máy này khỏi AiiGrow?", 22f, dac = true))
        the.addView(chu("AiiGrow sẽ kết thúc phiên Con và ngừng quản lý thiết bị này. Để quản lý lại, Ba Mẹ cần ghép máy lần nữa.", 16f, Diu.CHU2))
        loi?.let { the.addView(chu(it, 15f, Diu.LOI_DAM, dac = true)) }
        val hang = LinearLayout(c).apply { orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8) } }
        val lp = { LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = dp(4); marginEnd = dp(4) } }
        // Hủy: giữ nguyên phiên Con + trạng thái quản lý (vé còn hạn ⇒ về bước chọn)
        hang.addView(Diu.nut(c, "Hủy", Diu.KieuNut.PHU) { if (!dangGui) { loi = null; buoc = Buoc.CHON; ve() } }.apply { layoutParams = lp() })
        hang.addView(Diu.nut(c, if (dangGui) "Đang gỡ…" else "Gỡ máy") {
            if (dangGui) return@nut
            val v = conVe() ?: return@nut
            dangGui = true; loi = null; ve()
            Thread {
                val l = PinMay.baMeGoMay(c, v)
                h.post { dangGui = false; if (l == null) { datLai(); onXong() } else { if (l == CAU_VE_HET) datLai(); loi = l }; ve() }
            }.start()
        }.apply { layoutParams = lp() })
        the.addView(hang)
        goc.addView(the)
    }
}
