package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONObject

// #1008 (thuộc #1004): máy DÙNG CHUNG tự đăng xuất bé khi không ai dùng — phòng máy nhiều bé thay nhau, bé quên đăng xuất thì bé sau bị tính
// cho bé trước. Cùng hành vi agent Windows (#1006, AiiGrow.Core/TuDangXuat.cs) và macOS (#1007):
//   • Không thao tác N phút (Ba Mẹ chọn: Tắt · 5 · 10 · 15 · 30 · 60; máy chủ chưa có trường ⇒ 10) ⇒ trước hạn 60 giây hiện «Con còn dùng không?»
//     (nút «Con vẫn đang dùng», «Tự đăng xuất sau 0:59»); bé chạm màn hình cũng tính là còn dùng; hết giờ ⇒ về «Ai đang dùng máy?», lyDo khong_dung.
//   • Android tự tắt màn hình sau vài chục giây không chạm ⇒ tắt màn hình LIÊN TỤC ≥ 60 giây mới đăng xuất (khoa_man); bật lại kịp thì giữ phiên.
//   • Máy riêng một bé, «Ba Mẹ đang dùng máy», chưa ai đăng nhập: không áp.
// Hợp đồng máy chủ: ho-so (và dong-bo) có `tuDangXuat: {phut, hoiTruocGiay} | null`; dang-xuat nhận body {lyDo}.
// Lớp THUẦN (mốc giờ truyền vào) — dịch vụ nhịp gọi BoDemTuDangXuat.buoc mỗi vòng.

object LyDoTuDangXuat {
    /** Không thao tác đủ N phút. */
    const val KHONG_DUNG = "khong_dung"
    /** Màn hình tắt / khoá liên tục ≥ 60 giây. */
    const val KHOA_MAN = "khoa_man"
    /** Máy ngủ (Windows / macOS). Android không có giấc ngủ riêng — tắt màn hình lo. */
    const val NGU = "ngu"

    fun hopLe(s: String?) = s == KHONG_DUNG || s == KHOA_MAN || s == NGU
}

const val TU_DANG_XUAT_PHUT_MAC_DINH = 10
const val TU_DANG_XUAT_HOI_GIAY = 60
/** Màn hình tắt liên tục từng này mới đăng xuất (chốt 05/12 cho Android). */
const val TU_DANG_XUAT_TAT_MAN_MS = 60_000L

object TuDangXuatChu {
    const val TIEU = "Con còn dùng không?"
    const val PHU = "Máy này dùng chung. Không ai dùng thì máy tự đăng xuất để bạn khác vào."
    const val NUT_GIU = "Con vẫn đang dùng"

    /** «Tự đăng xuất sau 0:59». */
    fun demNguoc(giay: Int): String = "Tự đăng xuất sau " + demGiay(giay)
}

/** `tuDangXuat` của máy chủ. `coTruong` = phản hồi có trường (kể cả null); `phut` null = máy chủ gửi null (tắt). */
data class CauHinhTuDangXuat(val coTruong: Boolean, val phut: Int?, val hoiTruocGiay: Int = TU_DANG_XUAT_HOI_GIAY)

/** Đọc `tuDangXuat` ở gốc phản hồi ho-so / dong-bo. Phản hồi null (chưa có hồ sơ) ⇒ coi như tắt (không tự bật trái lựa chọn của Ba Mẹ). */
fun docTuDangXuat(o: JSONObject?): CauHinhTuDangXuat {
    if (o == null) return CauHinhTuDangXuat(true, null)
    if (!o.has("tuDangXuat")) return CauHinhTuDangXuat(false, null)
    val t = o.optJSONObject("tuDangXuat") ?: return CauHinhTuDangXuat(true, null)
    val p = t.opt("phut")
    if (p !is Number) return CauHinhTuDangXuat(true, null)
    val h = t.opt("hoiTruocGiay")
    return CauHinhTuDangXuat(true, p.toInt(), if (h is Number) h.toInt() else TU_DANG_XUAT_HOI_GIAY)
}

/** Máy dùng chung theo hồ sơ: không phải máy riêng và nối ≥ 2 bé (như máy chủ — tu-dang-xuat.ts › apDungTuDangXuat). */
fun laMayChung(hs: HoSoMay?): Boolean = hs != null && !hs.mayRieng && hs.con.size >= 2

/** Phút tự đăng xuất áp cho máy (0 = không áp): máy riêng ⇒ 0; máy chủ cũ (không có trường) ⇒ 10; null / phut ≤ 0 ⇒ 0; tối đa 24 giờ. */
fun phutTuDangXuat(mayChung: Boolean, ch: CauHinhTuDangXuat): Int = when {
    !mayChung -> 0
    !ch.coTruong -> TU_DANG_XUAT_PHUT_MAC_DINH
    ch.phut == null || ch.phut <= 0 -> 0
    else -> minOf(ch.phut, 24 * 60)
}

/** Giây hỏi trước hạn: mặc định 60, không quá nửa hạn (hạn 1 phút ⇒ hỏi 30 giây trước); máy chủ gửi 0 ⇒ không hỏi. */
fun hoiGiayTuDangXuat(phut: Int, ch: CauHinhTuDangXuat): Int = ch.hoiTruocGiay.coerceIn(0, maxOf(0, phut * 60 / 2))

/** Áp cho trạng thái này: bé đăng nhập thật (cổng CON) trên máy dùng chung + phút > 0. Ba Mẹ đang dùng / chưa ai / máy riêng ⇒ không. */
fun apTuDangXuat(cong: Cong, conId: String?, phut: Int): Boolean = cong == Cong.CON && !conId.isNullOrEmpty() && phut > 0

enum class ViecTuDangXuat {
    KHONG_LAM,
    /** Hiện (hoặc cập nhật) hộp «Con còn dùng không?». */
    HOI,
    /** Đóng hộp hỏi (bé đã thao tác lại / không còn áp). */
    AN_HOI,
    /** Đăng xuất — lý do ở KetQuaTuDangXuat.lyDo. */
    DANG_XUAT,
}

/** `conGiay` = giây còn tới hạn; `hanLuc` = mốc hết hạn (ms) để hộp tự đếm ngược từng giây. */
data class KetQuaTuDangXuat(val viec: ViecTuDangXuat, val conGiay: Int = 0, val hanLuc: Long = 0, val lyDo: String? = null)

/**
 * Bộ đếm không thao tác (THUẦN — mọi mốc ms truyền vào). Một bản cho một dịch vụ.
 * `lanThaoTac` = lần chạm / sự kiện người dùng gần nhất (trợ năng, chạm ngoài cửa sổ, bật màn hình); `manTatTu` = lúc màn hình tắt (null = đang bật).
 */
class BoDemTuDangXuat {
    private var beId: String? = null
    private var moc = 0L            // lúc bé vào / bấm «Con vẫn đang dùng» — không thao tác tính từ sau mốc này
    private var daDangXuat = false  // đã báo DANG_XUAT cho phiên này — không báo lại tới khi đổi bé

    var dangHoi = false
        private set

    fun buoc(now: Long, lanThaoTac: Long, manTatTu: Long?, apDung: Boolean, conId: String?, phut: Int, hoiGiay: Int): KetQuaTuDangXuat {
        if (!apDung || phut <= 0 || conId.isNullOrEmpty()) {
            beId = null; moc = 0; daDangXuat = false
            return KetQuaTuDangXuat(dongHoi())
        }
        if (conId != beId) {
            val dangHoiCu = dangHoi
            beId = conId; moc = now; daDangXuat = false; dangHoi = false
            if (dangHoiCu) return KetQuaTuDangXuat(ViecTuDangXuat.AN_HOI, phut * 60, now + phut * 60_000L)   // hộp của bé trước còn mở ⇒ đóng
        }
        if (daDangXuat) return KetQuaTuDangXuat(ViecTuDangXuat.KHONG_LAM)
        // màn hình tắt liên tục ≥ 60 giây (tính từ lúc tắt, không sớm hơn lúc bé vào) ⇒ đăng xuất khoa_man
        if (manTatTu != null && now - maxOf(manTatTu, moc) >= TU_DANG_XUAT_TAT_MAN_MS) {
            daDangXuat = true; dangHoi = false
            return KetQuaTuDangXuat(ViecTuDangXuat.DANG_XUAT, lyDo = LyDoTuDangXuat.KHOA_MAN)
        }
        val cuoi = maxOf(lanThaoTac, moc).coerceAtMost(now)
        val han = cuoi + phut * 60_000L
        val conMs = han - now
        if (conMs <= 0) {
            daDangXuat = true; dangHoi = false
            return KetQuaTuDangXuat(ViecTuDangXuat.DANG_XUAT, lyDo = LyDoTuDangXuat.KHONG_DUNG)
        }
        val conGiay = ((conMs + 999) / 1000).toInt()
        if (conMs <= hoiGiay * 1000L) {
            dangHoi = true
            return KetQuaTuDangXuat(ViecTuDangXuat.HOI, conGiay, han)
        }
        return KetQuaTuDangXuat(dongHoi(), conGiay, han)
    }

    /** «Con vẫn đang dùng» ⇒ đếm lại từ đầu. */
    fun giuLai(now: Long) { moc = now; dangHoi = false }

    /** Lệnh đăng xuất không áp được (cổng đã đổi giữa chừng) ⇒ đếm lại từ bây giờ, không tắt bộ đếm cả phiên. */
    fun moLai(now: Long) { daDangXuat = false; moc = now; dangHoi = false }

    private fun dongHoi(): ViecTuDangXuat {
        if (!dangHoi) return ViecTuDangXuat.KHONG_LAM
        dangHoi = false
        return ViecTuDangXuat.AN_HOI
    }
}
