package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONObject

// #903: BẢN CHÉP của server/lib/quy-doi-sao.ts › tinhBoSo (cùng tên trường, cùng câu chữ). MỘT bộ số «sao / phút» cho mọi màn:
//   • «N sao» luôn là sao KHẢ DỤNG; số phút luôn là phút CHƠI ĐƯỢC lúc này (đã kẹp giới hạn ngày / lượt) — hai số khác nhau khi giới hạn kẹp.
//   • Không màn nào tự ghép «X sao = X phút» từ một số. Test: BoSoTest chạy hết server/lib/test-fixtures/bo-so-ca.json.
const val SAO_MOI_PHUT = 1

/** Vì sao phút chơi được nhỏ hơn số sao (null = không bị kẹp và còn sao). Khớp `LyDoSo` ở máy chủ. */
object LyDoSo {
    const val HET_SAO = "het_sao"
    const val HET_GIO_NGAY = "het_gio_ngay"
    const val DANG_NGHI = "dang_nghi"
    const val GIOI_HAN_NGAY = "gioi_han_ngay"
    const val GIOI_HAN_LUOT = "gioi_han_luot"
}

/** Phần giới hạn giờ chơi cần cho bộ số (khớp `GioiHanSo`). `phutToiDa` null = không giới hạn. */
data class GioiHanSo(
    val apDung: Boolean, val phutToiDa: Double?, val conNgay: Double?, val conLuot: Double? = null, val ngayPhut: Double? = null,
    val lyDoKhoa: String? = null, val nghiDenGio: String? = null,
)

/** Bộ số của một Con lúc này (khớp `BoSo`; câu dựng sẵn nằm phẳng: cauSao / cauPhut / cauCon / cauDaChoi / cauNo). */
data class BoSo(
    val sao: Int, val no: Int, val saoVayChuaTieu: Int, val daChoi: Int, val saoTru: Int,
    val phutChoiDuoc: Int, val saoBiGiu: Int, val lyDo: String?,
    val gioiHanNgay: Int?, val conNgay: Int?, val hetSao: Boolean, val choiDuoc: Boolean,
    val cauSao: String, val cauPhut: String, val cauCon: String, val cauDaChoi: String, val cauNo: String?,
)

/** Số có dấu chấm nghìn «1.020», dấu trừ U+2212 (như `so()` ở máy chủ; làm tròn nửa lên như Math.round). */
fun soBo(n: Int): String = soBo(n.toDouble())
fun soBo(x: Double): String {
    val n = Math.floor(x + 0.5).toLong()
    val s = Math.abs(n).toString().replace(Regex("\\B(?=(\\d{3})+(?!\\d))"), ".")
    return (if (n < 0) "−" else "") + s
}

fun saoKhaDungTu(tong: Int): Int = tong.coerceAtLeast(0)
fun phutTuSao(sao: Int): Int = saoKhaDungTu(sao) / SAO_MOI_PHUT
/** Làm tròn xuống như máy Con khoá (sai số 1e-6 để 48,9999999 không thành 48). */
private fun xuong(x: Double): Int = Math.floor(x + 1e-6).toInt().coerceAtLeast(0)

/** Phút chơi được: sao quy ra phút, kẹp theo phần còn của giới hạn (null = không giới hạn). */
fun phutChoiDuocTu(sao: Int, conGioiHan: Double?): Int = phutTuSao(sao).let { t -> if (conGioiHan == null) t else minOf(t, xuong(conGioiHan)) }
fun saoBiGiuTu(sao: Int, phutChoi: Int): Int = (phutTuSao(sao) - phutChoi.coerceAtLeast(0)).coerceAtLeast(0)

fun cauPhutChoi(sao: Int, phutChoi: Int): String =
    if (saoBiGiuTu(sao, phutChoi) > 0) "hôm nay chơi được ${soBo(phutChoi)} phút (theo giới hạn giờ chơi)" else "= ${soBo(phutTuSao(sao))} phút chơi"

/** Công thức DUY NHẤT của bộ số. `tong` = sao khả dụng (sổ cái) · `no` = nợ Ba Mẹ · `daChoi` = sao đã trừ vì chơi hôm nay · `gioiHan` = trạng thái giới hạn lúc này. */
fun tinhBoSo(tong: Int, no: Int, daChoi: Int, gioiHan: GioiHanSo?): BoSo {
    val sao = saoKhaDungTu(tong); val n = no.coerceAtLeast(0); val dc = daChoi.coerceAtLeast(0)
    val gh = gioiHan?.takeIf { it.apDung }
    val phut = phutChoiDuocTu(sao, gh?.phutToiDa); val giu = sao - phut
    // hai giới hạn bằng nhau ⇒ GIỚI HẠN NGÀY (strict <, như máy chủ)
    val theoLuot = gh != null && gh.conLuot != null && (gh.conNgay == null || gh.conLuot < gh.conNgay)
    val lyDo = when {
        sao <= 0 -> LyDoSo.HET_SAO
        giu <= 0 || gh == null -> null
        gh?.lyDoKhoa == "het_gio_ngay" -> LyDoSo.HET_GIO_NGAY
        gh?.lyDoKhoa == "dang_nghi" -> LyDoSo.DANG_NGHI
        theoLuot -> LyDoSo.GIOI_HAN_LUOT
        else -> LyDoSo.GIOI_HAN_NGAY
    }
    val cauPhut = when (lyDo) {
        LyDoSo.HET_GIO_NGAY -> gh?.ngayPhut?.let { "hôm nay đã chơi đủ ${soBo(it)} phút (theo giới hạn giờ chơi)" } ?: "hôm nay đã hết giờ chơi (theo giới hạn giờ chơi)"
        LyDoSo.DANG_NGHI -> gh?.nghiDenGio?.let { "đang nghỉ giữa hai lượt, chơi tiếp lúc $it" } ?: "đang nghỉ giữa hai lượt chơi"
        LyDoSo.GIOI_HAN_LUOT -> "lượt này chơi được ${soBo(phut)} phút (theo giới hạn mỗi lượt)"
        else -> cauPhutChoi(sao, phut)
    }
    return BoSo(
        sao = sao, no = n, saoVayChuaTieu = minOf(sao, n), daChoi = dc, saoTru = dc, phutChoiDuoc = phut, saoBiGiu = giu, lyDo = lyDo,
        gioiHanNgay = gh?.ngayPhut?.let { Math.floor(it + 0.5).toInt() }, conNgay = gh?.conNgay?.let { xuong(it) }, hetSao = sao <= 0, choiDuoc = phut > 0,
        cauSao = "${soBo(sao)} sao", cauPhut = cauPhut,
        cauCon = if (giu > 0) "còn ${soBo(sao)} sao · $cauPhut" else "còn ${soBo(sao)} sao $cauPhut",
        cauDaChoi = "Hôm nay đã chơi ${soBo(dc)} phút · −${soBo(dc)} sao",
        cauNo = if (n > 0) "Đang nợ Ba Mẹ ${soBo(n)} sao" else null,
    )
}

/** Hoa chữ đầu câu: «còn 49 sao …» ⇒ «Còn 49 sao …». */
fun hoaDau(s: String): String = s.replaceFirstChar { it.uppercaseChar() }

/** Đọc khối `so` máy chủ gửi (khoá `sao.so` của Policy); thiếu / sai kiểu ⇒ null (máy chủ cũ ⇒ dựng từ trường cũ bằng tinhBoSo). */
fun docBoSo(o: JSONObject?): BoSo? {
    if (o == null || !o.has("sao") || !o.has("phutChoiDuoc")) return null
    val cau = o.optJSONObject("cau") ?: return null
    fun soOpt(k: String) = if (o.has(k) && !o.isNull(k)) o.optInt(k) else null
    fun chuoi(k: String, j: JSONObject = o) = if (j.has(k) && !j.isNull(k)) j.optString(k) else null
    return BoSo(
        sao = o.optInt("sao"), no = o.optInt("no"), saoVayChuaTieu = o.optInt("saoVayChuaTieu"), daChoi = o.optInt("daChoi"),
        saoTru = o.optInt("saoTru", o.optInt("daChoi")), phutChoiDuoc = o.optInt("phutChoiDuoc"), saoBiGiu = o.optInt("saoBiGiu"),
        lyDo = chuoi("lyDo"), gioiHanNgay = soOpt("gioiHanNgay"), conNgay = soOpt("conNgay"),
        hetSao = o.optBoolean("hetSao"), choiDuoc = o.optBoolean("choiDuoc"),
        cauSao = chuoi("sao", cau) ?: "", cauPhut = chuoi("phut", cau) ?: "", cauCon = chuoi("con", cau) ?: "",
        cauDaChoi = chuoi("daChoi", cau) ?: "", cauNo = chuoi("no", cau),
    )
}
