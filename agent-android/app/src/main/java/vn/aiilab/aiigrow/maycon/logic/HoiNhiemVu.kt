package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONArray
import org.json.JSONObject

// #1136 «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi mở máy — phần thuần JVM (hợp đồng chung mọi máy Con).
// CHỈ là nhắc nhở: không đổi trạng thái khoá / mở, không đăng xuất. Máy chủ: `hoiNhiemVu` (bool, gốc phản hồi nhip / dong-bo) = công tắc
// của bé đang dùng máy; câu trả lời ⇒ `POST /api/device/hoi-nhiem-vu {luaChon, noiDung, luc, ma, con?}` (mất mạng ⇒ hàng đợi, gửi bù).

/** Khoá / tắt màn hình liên tục ít nhất ngần này rồi mở lại ⇒ hỏi lại (một chỗ, dễ đổi). */
const val HOI_SAU_KHOA_MS = 30 * 60_000L
/** Ít hơn ngần này chữ (demChu) = chưa trả lời ⇒ sang bước 2. */
const val HOI_CHU_TOI_THIEU = 5
/** Có sự kiện «mở máy» ⇒ chờ nhịp mới (công tắc của đúng bé) tối đa ngần này; quá (mất mạng) ⇒ theo giá trị nhớ. */
const val HOI_CHO_NHIP_MS = 20_000L
/** Hàng đợi câu trả lời chờ gửi giữ tối đa ngần này mục (mất mạng lâu ⇒ bỏ mục cũ nhất). */
const val HOI_GIU_TOI_DA = 50
/** Nội dung con gõ: ô nhập giới hạn, thân gửi cắt thêm một lần cho chắc. */
const val HOI_NOI_DUNG_DAI = 1000

// ---- chữ giao diện (đúng chữ hợp đồng #1136 — giống nhau mọi OS)
const val HOI_TIEU_DE_1 = "Con nghĩ còn nhiệm vụ nào con chưa làm không?"
const val HOI_PHU_1 = "Con ghi lại để Ba Mẹ cùng xem nhé."
const val HOI_GOI_Y = "Ví dụ: Bài tập Toán trang 25, học thuộc bài Tiếng Việt"
const val HOI_NUT_XONG = "Xong"
const val HOI_TIEU_DE_2 = "Con chắc là không còn nhiệm vụ nào ở trường chứ?"
const val HOI_NUT_CHAC = "Có, con chắc"
const val HOI_NUT_TREN_MAY = "Có, con làm trên máy"
const val HOI_NUT_DE_SAU = "Thôi, để con hoàn thành trước đã"
const val HOI_NUT_QUAY_LAI = "Quay lại ghi nhiệm vụ"

private val CHU_RE = Regex("[\\p{L}\\p{M}\\p{N}]+")

/** Số chữ — khớp máy chủ #1223 (server/lib/hoi-nhiem-vu.ts › demChu): một chữ = dãy [\p{L}\p{M}\p{N}]+ sau chuẩn hoá NFC
 *  (dấu câu / ký hiệu không là chữ: «. . . . .» = 0). Chuỗi trống ⇒ 0. */
fun demChu(s: String?): Int = CHU_RE.findAll(java.text.Normalizer.normalize(s ?: "", java.text.Normalizer.Form.NFC)).count()

/** Đủ chữ để coi là «con có ghi nhiệm vụ» (bước 1 ⇒ `co_viec`). */
fun duChu(s: String?): Boolean = demChu(s) >= HOI_CHU_TOI_THIEU

enum class LuaChonHoi(val ma: String) { CO_VIEC("co_viec"), CHAC_KHONG("chac_khong"), LAM_TREN_MAY("lam_tren_may"), DE_SAU("de_sau") }

/** Bước 1 bấm «Xong»: đủ chữ ⇒ CO_VIEC (gửi, vào máy); không ⇒ null (sang bước 2, giữ chữ đã gõ). */
fun ketQuaBuoc1(noiDung: String?): LuaChonHoi? = if (duChu(noiDung)) LuaChonHoi.CO_VIEC else null

/** `hoiNhiemVu` ở gốc phản hồi nhịp / dong-bo — chỉ đúng `true` (bool) mới hỏi; máy chủ cũ không có trường ⇒ false. */
fun docHoiNhiemVu(goc: JSONObject?): Boolean = goc?.opt("hoiNhiemVu") == true

fun docHoiNhiemVu(s: String?): Boolean = try { if (s.isNullOrBlank()) false else docHoiNhiemVu(JSONObject(s)) } catch (_: Exception) { false }

// ---------------------------------------------------------------- công tắc nhớ theo bé (dùng khi mất mạng)

private const val KHOA_MAY = "_may"   // máy chủ cũ / không rõ bé
private fun khoaBe(conId: String?) = conId?.takeIf { it.isNotBlank() } ?: KHOA_MAY

/** Công tắc nhớ của một bé: `bat` + `luc` = lúc nhận (giờ máy; 0 = chưa từng biết). */
data class CongTacHoi(val bat: Boolean, val luc: Long)

/** Ghi công tắc của bé (theo nhịp vừa nhận — `conId` là bé máy chủ báo trong CÙNG phản hồi) vào bảng nhớ JSON {conId: {bat, luc}}. */
fun ghiHoiTheoBe(json: String?, conId: String?, bat: Boolean, luc: Long): String {
    val o = try { if (json.isNullOrBlank()) JSONObject() else JSONObject(json) } catch (_: Exception) { JSONObject() }
    return o.put(khoaBe(conId), JSONObject().put("bat", bat).put("luc", luc)).toString()
}

/** Công tắc nhớ của bé; chưa từng có nhịp nào của bé này ⇒ tắt, luc 0 (không hỏi khi không biết). */
fun hoiTheoBe(json: String?, conId: String?): CongTacHoi = try {
    val x = if (json.isNullOrBlank()) null else JSONObject(json).optJSONObject(khoaBe(conId))
    if (x == null) CongTacHoi(false, 0) else CongTacHoi(x.opt("bat") == true, x.optLong("luc", 0))
} catch (_: Exception) { CongTacHoi(false, 0) }

// ---------------------------------------------------------------- lượt hỏi đang chờ

/** Sự kiện «mở máy»: khởi động máy, bé đăng nhập / đổi bé, mở khoá màn hình sau ≥ HOI_SAU_KHOA_MS. */
enum class SuKienHoi { KHOI_DONG, DANG_NHAP, MO_KHOA }

/** Lượt hỏi đang chờ hiện (ghi bền — khởi động máy xong dịch vụ mới chạy). `luc` = lúc sự kiện (giờ máy). */
data class HoiCho(val luc: Long, val suKien: SuKienHoi, val con: String? = null) {
    fun json(): String = JSONObject().put("luc", luc).put("suKien", suKien.name).apply { con?.let { put("con", it) } }.toString()

    companion object {
        fun doc(s: String?): HoiCho? = try {
            if (s.isNullOrBlank()) null else JSONObject(s).let { o ->
                HoiCho(o.getLong("luc"), SuKienHoi.valueOf(o.getString("suKien")), o.optString("con").ifBlank { null })
            }
        } catch (_: Exception) { null }
    }
}

/** Mở khoá màn hình (USER_PRESENT / bật màn không khoá) ⇒ có tính là «mở máy» không: màn tắt / khoá từ `tatTu` ≥ 30 phút. */
fun moKhoaCanHoi(tatTu: Long, now: Long): Boolean = tatTu > 0 && now - tatTu >= HOI_SAU_KHOA_MS

enum class XetHoi { HIEN, CHO, BO }

/**
 * Quyết lượt hỏi đang chờ:
 * - không có lượt ⇒ BO; Ba Mẹ đang dùng máy ⇒ BO (không hỏi, bỏ lượt).
 * - máy ở màn chọn tên (chưa có bé) ⇒ CHO — bé đăng nhập sẽ tạo lượt mới.
 * - màn hình còn khoá / tắt ⇒ CHO (hiện sau khi mở).
 * - chưa nhận công tắc của ĐÚNG bé này sau sự kiện (`ct.luc` < lúc sự kiện) và chưa quá HOI_CHO_NHIP_MS ⇒ CHO (chờ nhịp mới);
 *   quá (mất mạng) ⇒ theo giá trị nhớ.
 * - công tắc bật ⇒ HIEN; tắt ⇒ BO.
 * `cong` MO = máy chủ cũ không có cổng PIN ⇒ coi như bé đang dùng.
 */
fun xetHoi(cho: HoiCho?, cong: Cong, ct: CongTacHoi, manKhoa: Boolean, now: Long): XetHoi = when {
    cho == null -> XetHoi.BO
    cong == Cong.BA_ME -> XetHoi.BO
    cong == Cong.CHON_TEN -> XetHoi.CHO
    manKhoa -> XetHoi.CHO
    ct.luc < cho.luc && now - cho.luc < HOI_CHO_NHIP_MS -> XetHoi.CHO
    ct.bat -> XetHoi.HIEN
    else -> XetHoi.BO
}

// ---------------------------------------------------------------- câu trả lời + hàng đợi gửi bù

/** Một câu trả lời. `ma` một lần (chống gửi trùng), `luc` ISO lúc con trả lời, `con` = bé đang dùng lúc trả lời (null = không rõ). */
data class TraLoiHoi(val ma: String, val luaChon: LuaChonHoi, val noiDung: String, val luc: String, val con: String? = null) {
    fun json(): JSONObject = JSONObject().put("ma", ma).put("luaChon", luaChon.ma).put("noiDung", noiDung).put("luc", luc)
        .apply { con?.let { put("con", it) } }

    companion object {
        fun doc(o: JSONObject?): TraLoiHoi? = try {
            o?.let {
                TraLoiHoi(it.getString("ma"), LuaChonHoi.values().first { l -> l.ma == it.getString("luaChon") }, it.optString("noiDung"),
                    it.getString("luc"), it.optString("con").ifBlank { null })
            }
        } catch (_: Exception) { null }
    }
}

/**
 * Thân `POST /api/device/hoi-nhiem-vu`. `con` = bé đã trả lời (biết thì LUÔN kèm): gửi bù sau khi bé đăng xuất / đổi bé thì câu trả lời
 * vẫn ghi cho đúng bé đó; máy chủ cũ bỏ qua `con` khi đang có bé dùng máy. `conDangDung` giữ cho lời gọi cũ, không còn ảnh hưởng.
 */
@Suppress("UNUSED_PARAMETER")
fun thanHoiNhiemVu(t: TraLoiHoi, conDangDung: String?): JSONObject = JSONObject()
    .put("luaChon", t.luaChon.ma).put("noiDung", t.noiDung.trim().take(HOI_NOI_DUNG_DAI)).put("luc", t.luc).put("ma", t.ma.take(64))
    .apply { t.con?.let { put("con", it) } }

fun docHangDoiHoi(s: String?): List<TraLoiHoi> = try {
    if (s.isNullOrBlank()) emptyList() else JSONArray(s).let { a -> (0 until a.length()).mapNotNull { TraLoiHoi.doc(a.optJSONObject(it)) } }
} catch (_: Exception) { emptyList() }

fun hangDoiHoiJson(ds: List<TraLoiHoi>): String = JSONArray().apply { ds.forEach { put(it.json()) } }.toString()

/** Thêm câu trả lời vào hàng đợi (trùng `ma` ⇒ thay), giữ HOI_GIU_TOI_DA mục mới nhất. */
fun themHangDoiHoi(ds: List<TraLoiHoi>, t: TraLoiHoi): List<TraLoiHoi> = (ds.filter { it.ma != t.ma } + t).takeLast(HOI_GIU_TOI_DA)

/** Lỗi máy chủ cho câu trả lời: 409 `khac_con` (máy đang có phiên bé khác) ⇒ GIỮ, gửi lại sau; 4xx khác ⇒ bỏ; 5xx / 408 / 429 ⇒ giữ. */
fun boTraLoiKhiLoi(http: Int, ma: String?): Boolean = !(http == 409 && ma == "khac_con") && boViecCho(http)

/** Bỏ mục đã gửi xong / máy chủ từ chối (theo `ma`) — mục mới thêm trong lúc gửi vẫn giữ. */
fun boHangDoiHoi(ds: List<TraLoiHoi>, ma: String): List<TraLoiHoi> = ds.filter { it.ma != ma }
