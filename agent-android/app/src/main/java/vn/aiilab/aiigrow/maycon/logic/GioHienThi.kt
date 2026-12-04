package vn.aiilab.aiigrow.maycon.logic

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

// #980 (thuộc #968): chữ giờ trên app Con theo GIỜ GIA ĐÌNH (`tz` của chính sách; tên sai ⇒ giờ máy) — cùng chữ với
// agent-win GioHienThi.cs và agent-mac GioHienThi.swift. Thuần: mốc «bây giờ» và múi giờ truyền vào (test không dùng đồng hồ thật).
object GioHienThi {
    const val KHOA_TOI_KHI_BA_ME_MO = "Khoá tới khi Ba Mẹ mở"

    private val HH_MM = DateTimeFormatter.ofPattern("HH:mm")
    private val DD_MM = DateTimeFormatter.ofPattern("dd/MM")
    private val DD_MM_YYYY = DateTimeFormatter.ofPattern("dd/MM/yyyy")

    /** Múi gia đình: tên IANA của chính sách; trống / tra không được ⇒ giờ máy. */
    fun mui(tz: String?): ZoneId =
        tz?.trim()?.takeIf { it.isNotEmpty() }?.let { try { ZoneId.of(it) } catch (_: Exception) { null } } ?: ZoneId.systemDefault()

    /** Giờ tin nhắn: hôm nay «20:15» · hôm qua «Hôm qua 20:15» · cũ hơn «02/12 08:30» · khác năm «02/12/2025 08:30». */
    fun tin(luc: Instant, bayGio: Instant, mui: ZoneId): String {
        val l = luc.atZone(mui); val n = bayGio.atZone(mui).toLocalDate()
        val gio = HH_MM.format(l)
        return when (l.toLocalDate()) {
            n -> gio
            n.minusDays(1) -> "Hôm qua $gio"
            else -> ngayThang(l.toLocalDate(), n) + " " + gio
        }
    }

    /** Như [tin] nhưng đọc chuỗi ISO từ máy chủ; trống / sai định dạng ⇒ null (không ghi giờ). */
    fun tin(lucIso: String?, bayGio: Instant, mui: ZoneId): String? =
        lucIso?.trim()?.takeIf { it.isNotEmpty() && it != "null" }?.let { try { tin(Instant.parse(it), bayGio, mui) } catch (_: Exception) { null } }

    /**
     * Dòng «Khoá tới …» trên màn Ba Mẹ khoá, theo `khoaHetLuc` của chính sách:
     * cùng ngày «Khoá tới 21:00» · sáng mai «Khoá tới 06:30 sáng mai» · chiều / tối mai «Khoá tới 14:00 ngày mai» · xa hơn «Khoá tới 05/12 06:30»;
     * `khoaHetLuc` rỗng ⇒ «Khoá tới khi Ba Mẹ mở».
     * → null khi KHÔNG biết hạn (máy chủ cũ không gửi trường) hoặc hạn đã qua (máy chưa nhịp lại) — không đoán.
     */
    fun khoaToi(het: Instant?, biet: Boolean, bayGio: Instant, mui: ZoneId): String? {
        if (!biet) return null
        if (het == null) return KHOA_TOI_KHI_BA_ME_MO
        if (!het.isAfter(bayGio)) return null
        val l = het.atZone(mui); val n = bayGio.atZone(mui).toLocalDate()
        val gio = HH_MM.format(l)
        return when (l.toLocalDate()) {
            n -> "Khoá tới $gio"
            n.plusDays(1) -> "Khoá tới $gio " + if (l.hour < 12) "sáng mai" else "ngày mai"
            else -> "Khoá tới " + ngayThang(l.toLocalDate(), n) + " " + gio
        }
    }

    /** «02/12», khác năm với bây giờ thì «02/12/2025». */
    private fun ngayThang(d: LocalDate, nay: LocalDate) = if (d.year == nay.year) DD_MM.format(d) else DD_MM_YYYY.format(d)
}

/** #980: mục «Thông tin máy» ở app Con — số bản app, tên máy, ai đang dùng (Ba Mẹ / AiiLab hỗ trợ đọc ngay). Cùng chữ với agent-win / agent-mac. */
object ThongTinMay {
    const val TIEU = "Thông tin máy"

    data class Dong(val nhan: String, val giaTri: String) {
        val chu: String get() = "$nhan: $giaTri"
    }

    /**
     * Ba dòng «Bản app» · «Tên máy» · «Đang dùng».
     * nguoiDung: «ba_me» ⇒ «Ba Mẹ»; «chua» (máy chung chưa ai đăng nhập — tên bé có thể còn của lượt trước) ⇒ «Chưa có bé nào»; khác ⇒ tên bé.
     */
    fun dong(ban: String?, tenMay: String?, tenBe: String?, nguoiDung: String?): List<Dong> {
        fun sach(s: String?) = s?.trim()?.takeIf { it.isNotEmpty() && it != "null" }
        val dung = when (nguoiDung) {
            "ba_me" -> "Ba Mẹ"
            "chua" -> "Chưa có bé nào"
            else -> sach(tenBe) ?: "Chưa có bé nào"
        }
        return listOf(Dong("Bản app", sach(ban) ?: "—"), Dong("Tên máy", sach(tenMay) ?: "Máy này"), Dong("Đang dùng", dung))
    }
}
