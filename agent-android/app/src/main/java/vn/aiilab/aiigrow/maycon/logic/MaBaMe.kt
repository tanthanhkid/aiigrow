package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONObject

// #1091 / #1093 — mã Ba Mẹ 6 số trên máy Con Android: xác thực mã trước (có mạng: `ba-me-xac-thuc` ⇒ vé máy chủ; mất mạng: tự kiểm mã offline
// ⇒ vé tại máy), rồi Ba Mẹ chọn «Mở máy cho Ba Mẹ» (đến khi kết thúc / đặt thời lượng) hoặc «Đăng xuất và gỡ máy». KHÔNG còn mở tạm 15/30/60
// theo số phút nằm trong mã (mã 60 / 30 / 15 vẫn nhận). Hằng số khớp server/lib/pin-be.ts (VE_GIAY, PHUT_BA_ME_TOI_DA, PHUT_DEN_KHI_KET_THUC).

const val VE_BA_ME_MS = 600_000L
const val PHUT_BA_ME_TOI_DA = 12 * 60
/** «Đến khi kết thúc»: không có hạn thật — giữ bằng trần 24 giờ như máy chủ. */
const val PHUT_DEN_KHI_KET_THUC = 24 * 60

/** Vé sau khi xác thực mã. `ve` = vé máy chủ (null = xác thực tại máy lúc mất mạng). `het` theo giờ máy. */
data class VeBaMe(val ve: String?, val het: Long) {
    val taiMay get() = ve == null
    fun conHan(now: Long) = now < het
    companion object {
        fun mayChu(ve: String, hetGiay: Int, now: Long) = VeBaMe(ve, now + (hetGiay.takeIf { it > 0 } ?: (VE_BA_ME_MS / 1000).toInt()) * 1000L)
        fun taiMay(now: Long) = VeBaMe(null, now + VE_BA_ME_MS)
    }
}

/** Ô «Đặt thời lượng»: số phút 1–720; trống / không phải số / ngoài khoảng ⇒ null (nút «Mở máy cho Ba Mẹ» tắt). */
fun docPhutBaMe(s: String?): Int? = s?.trim()?.takeIf { it.isNotEmpty() && it.all(Char::isDigit) && it.length <= 4 }?.toInt()?.takeIf { it in 1..PHUT_BA_ME_TOI_DA }

/** Hạn phiên Ba Mẹ mở tại máy (mất mạng). `phut` null = «Đến khi kết thúc». KHÔNG theo số phút trong mã. */
fun hanBaMe(now: Long, phut: Int?): Long = now + (phut ?: PHUT_DEN_KHI_KET_THUC) * 60_000L

/** Hạn này là phiên «Đến khi kết thúc» (dài hơn thời lượng tối đa Ba Mẹ đặt được) ⇒ không hiện «tới HH:mm». */
fun laDenKhiKetThuc(den: Long, now: Long) = den - now > PHUT_BA_ME_TOI_DA * 60_000L + 60_000L

/** Dòng trạng thái phiên Ba Mẹ (thông báo thường trực / màn chính). */
fun cauBaMeDung(den: Long, now: Long, gio: (Long) -> String) =
    if (laDenKhiKetThuc(den, now)) "Ba Mẹ đang dùng máy đến khi kết thúc phiên · không trừ giờ của con"
    else "Ba Mẹ đang dùng máy tới ${gio(den)} · không trừ giờ của con"

/** Câu cho lỗi nghiệp vụ máy chủ của luồng mã Ba Mẹ (ba-me-xac-thuc / ba-me-mo / ba-me-go-may); null = không phải lỗi của luồng này. */
fun cauLoiMaBaMe(ma: String, conLan: Int, choGiay: Int): String? = when (ma) {
    "ma_sai" -> "Mã chưa đúng · còn $conLan lần thử"
    "ma_tam_khoa" -> "Nhập sai nhiều lần — thử lại sau ${maxOf(1, (choGiay + 59) / 60)} phút."
    "ma_da_dung" -> "Mã này đã dùng rồi — mở app Ba Mẹ lấy mã mới."
    "ve_sai" -> CAU_VE_HET
    "phut_sai" -> "Thời lượng từ 1 đến $PHUT_BA_ME_TOI_DA phút."
    else -> null
}

const val CAU_VE_HET = "Phiên xác thực đã hết — nhập lại mã Ba Mẹ."

/** Chi tiết sự kiện `mo_ma_offline` khi Ba Mẹ mở máy cho mình lúc mất mạng: theo lựa chọn của Ba Mẹ (không phải số phút của mã). */
fun chiTietBaMeMoOffline(tenMay: String, phut: Int?, den: Long): Map<String, Any> =
    linkedMapOf<String, Any>("may" to tenMay, "baMe" to "1").apply {
        if (phut == null) put("denKhiKetThuc", "1") else put("phut", phut)
        put("den", java.time.Instant.ofEpochMilli(den).toString())
    }

/**
 * Gỡ máy lúc mất mạng (Ba Mẹ đã xác nhận «Gỡ máy»): máy ngừng quản lý ngay tại chỗ, token CŨ giữ ở đây tới khi báo được máy chủ
 * `POST da-go {cach:"ma_ba_me"}` (máy chủ xoá máy khỏi gia đình) — rồi mới bỏ.
 */
data class GoMayCho(val token: String, val mayChu: String, val luc: Long) {
    fun json(): String = JSONObject().put("token", token).put("mayChu", mayChu).put("luc", luc).toString()
    companion object {
        fun doc(s: String?): GoMayCho? = try {
            if (s.isNullOrBlank()) null else JSONObject(s).let { o ->
                val t = o.optString("token"); val m = o.optString("mayChu")
                if (t.isBlank() || m.isBlank()) null else GoMayCho(t, m, o.optLong("luc"))
            }
        } catch (_: Exception) { null }
    }
}

/** Báo gỡ bù: xong (2xx) hoặc máy chủ đã không còn máy này / từ chối nghiệp vụ (4xx trừ 408 / 429) ⇒ bỏ token cũ; mạng / 5xx ⇒ giữ, thử lại. */
fun boGoMayCho(http: Int?): Boolean = http == null || boViecCho(http)

/** Câu cho kết quả kiểm mã Ba Mẹ tại máy (mất mạng). DA_MO = mã đúng (sang bước Ba Mẹ chọn), không nói «đã mở N phút». */
fun cauMaBaMeOffline(kq: KetQuaMoOffline, st: MoTamOffline, now: Long): String = when (kq) {
    KetQuaMoOffline.DA_MO -> "Mã đúng rồi."
    KetQuaMoOffline.SAI -> "Mã chưa đúng." + st.conLanThu(now).let { if (it in 1 until MoTamOffline.SAI_TOI_DA) " Còn $it lần thử." else "" }
    KetQuaMoOffline.HET_HAN -> "Mã hết hạn rồi — mở app Ba Mẹ lấy mã mới."
    KetQuaMoOffline.DA_DUNG, KetQuaMoOffline.DANG_MO -> "Mã này đã dùng rồi — mở app Ba Mẹ lấy mã mới."
    KetQuaMoOffline.CHO_THU_LAI -> "Nhập sai nhiều lần — thử lại sau ${maxOf(1, (st.choGiay(now) + 59) / 60)} phút."
    KetQuaMoOffline.CHUA_CO_BI_MAT -> "Máy chưa nhận được mã của Ba Mẹ. Cần nối mạng một lần đã nhé."
}
