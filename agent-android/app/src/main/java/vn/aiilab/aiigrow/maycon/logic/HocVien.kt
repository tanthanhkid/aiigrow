package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONArray
import org.json.JSONObject

// Phía «làm việc để có điểm» của app Con (thuần): tin mới (GET hoc-vien/tin — server/lib/hoc-vien.ts › tinCho), tổng quan
// (hoc-vien/tong-quan), trạng thái lời xin (GET yeu-cau/:id), chơi bằng điểm (phien/xet · phien/mo · phien/nhip — server/lib/phien.ts).

data class Tin(val id: String, val loai: String, val tieu: String, val noi: String, val luc: String)

/** → (tin, mốc `bay` để hỏi lần sau). */
fun docTin(o: JSONObject): Pair<List<Tin>, String?> {
    val a = o.optJSONArray("ds") ?: JSONArray()
    val ds = (0 until a.length()).mapNotNull { i ->
        a.optJSONObject(i)?.let { Tin(it.optString("id"), it.optString("loai"), it.optString("tieu"), it.optString("noi"), it.optString("luc")) }
    }.filter { it.id.isNotBlank() }
    return ds to o.optString("bay").ifBlank { null }
}

/**
 * Tin chưa báo. `daThay` = id đã thấy (máy chủ lùi 5 phút nên tin lặp lại). Lần hỏi đầu (`lanDau`) chỉ ghi nhận, không báo
 * (như khay Windows: không bật bóng báo cho tin 7 ngày cũ). Trả (tin phải báo, tập id đã thấy mới — giữ ≤ 200).
 */
fun locTinMoi(ds: List<Tin>, daThay: List<String>, lanDau: Boolean): Pair<List<Tin>, List<String>> {
    val cu = daThay.toSet()
    val moi = ds.filter { it.id !in cu }
    return (if (lanDau) emptyList() else moi) to (daThay + moi.map { it.id }).takeLast(200)
}

/** Tin nhiệm vụ (mới / cần bổ sung) mở thẳng màn Nhiệm vụ; Ba Mẹ trả lời kế hoạch mở tab Kế hoạch (#1467); còn lại mở Nhà. */
fun duongChoTin(t: Tin): String = if (t.loai in setOf("giao_nhiem_vu", "nhiem_vu_moi", "can_bo_sung", "tu_choi_nhiem_vu")) "nhiem-vu"
    else if (t.loai in setOf("duyet_ke_hoach", "nho_sua_ke_hoach")) "ke-hoach" else "nha"

// ---------------------------------------------------------------- lời xin
enum class TrangThaiXin { CHO, DUOC, TU_CHOI, HET_HAN }

/** GET yeu-cau/:id ⇒ { status: cho|duoc|tu_choi, trangThai: cho|dong_y|tu_choi|het_han|huy|da_thuc_thi }. */
fun docTrangThaiXin(o: JSONObject): TrangThaiXin = when (o.optString("ketQua").takeIf { it.isNotBlank() && it != "null" }
    ?: o.optString("trangThai").ifBlank { o.optString("status") }) {
    // 15/11 `ketQua` (App & web): da_them / mo_tam = được · chua_them = Ba Mẹ chưa thêm (bỏ qua — xin lại được) · «Bỏ qua» 60 giây đầu vẫn «cho»
    "cho" -> TrangThaiXin.CHO
    "da_them", "mo_tam" -> TrangThaiXin.DUOC
    "chua_them" -> TrangThaiXin.TU_CHOI
    "dong_y", "da_thuc_thi", "duoc", "tu_duyet" -> TrangThaiXin.DUOC
    "het_han", "huy" -> TrangThaiXin.HET_HAN
    else -> TrangThaiXin.TU_CHOI
}

/** 15/11 lời xin vay sao (#263): «Mẹ Lan cho vay 20 sao!» / «Ba Mẹ chưa cho vay sao lần này». */
fun cauXinVay(t: TrangThaiXin, soSao: Int): String = when (t) {
    TrangThaiXin.CHO -> "Đang chờ Ba Mẹ trả lời lời xin vay $soSao sao…"
    TrangThaiXin.DUOC -> "Ba Mẹ đã cho con vay sao! Sao vay là nợ — sao nhiệm vụ trả nợ trước."
    TrangThaiXin.TU_CHOI -> "Ba Mẹ chưa cho vay sao lần này."
    TrangThaiXin.HET_HAN -> "Lời xin đã hết hạn hoặc bị huỷ. Con gửi lại nhé."
}

fun cauXin(t: TrangThaiXin, phut: Int): String = when (t) {
    TrangThaiXin.CHO -> "Đang chờ Ba Mẹ trả lời lời xin $phut phút…"
    TrangThaiXin.DUOC -> "Ba Mẹ đã đồng ý cho thêm $phut phút!"
    TrangThaiXin.TU_CHOI -> "Ba Mẹ chưa đồng ý lần này."
    TrangThaiXin.HET_HAN -> "Lời xin đã hết hạn hoặc bị huỷ. Con gửi lại nhé."
}

/** Hỏi lại lời xin đang chờ tối đa 24 giờ sau khi gửi. */
const val HOI_XIN_TOI_DA_MS = 24 * 3600_000L

// ---------------------------------------------------------------- chơi bằng điểm
/** App giải trí có trên máy để đổi điểm (giữ `muc` đúng như chính sách — máy chủ phân loại theo chuỗi đó). */
fun appChoiDiem(cs: ChinhSach, daCai: Collection<String>): List<String> {
    val cai = daCai.map { it.lowercase() }.toSet()
    return goiAndroid(cs.giaiTri).filter { it.lowercase() in cai }.sorted()
}

data class KetXet(val duoc: Boolean, val phutToiDa: Int, val soDu: Int, val cau: String)

/** POST phien/xet ⇒ { duoc, phutToiDa, soDu, cau }. */
fun docXet(o: JSONObject): KetXet = KetXet(o.optBoolean("duoc"), o.optInt("phutToiDa"), o.optInt("soDu"),
    o.optString("cau").takeIf { it.isNotBlank() && it != "null" } ?: if (o.optBoolean("duoc")) "" else "Chưa đổi được lúc này.")

fun cauXetDuoc(x: KetXet, tenApp: String): String = "Đổi sao để chơi $tenApp tối đa ${x.phutToiDa} phút (con có ${x.soDu} sao). Sao trừ theo phút chơi thật."

/** Phiên điểm đang do máy này mở: kết thúc (máy chủ báo ket_thuc / không thấy) ⇒ thôi nhịp. */
fun phienKetThuc(o: JSONObject): Boolean = o.optString("trangThai") == "ket_thuc"

/** Đang «dùng» phiên điểm: app tiền cảnh là app giải trí (đổi điểm cho phép mọi app giải trí như máy chủ mở khoá cả nhóm). */
fun dangDungPhien(tienCanh: String?, giaiTri: Set<String>): Boolean =
    tienCanh != null && giaiTri.any { it.equals(tienCanh, ignoreCase = true) }

/** App đang ở tiền cảnh theo chuỗi sự kiện (MO cuối chưa bị DONG / TAT_MAN). */
fun appTienCanh(ds: List<SuKienDung>): String? {
    var dang: String? = null
    for (e in ds.sortedBy { it.luc }) when (e.loai) {
        LoaiSuKien.MO -> dang = e.goi
        LoaiSuKien.DONG -> if (dang == e.goi) dang = null
        LoaiSuKien.TAT_MAN -> dang = null
    }
    return dang
}

// ---------------------------------------------------------------- mở app Con
/** Đường màn Con hợp lệ (mobile/src/app/tre/…) — chặn chuỗi lạ đi vào URL. */
val DUONG_TRE = setOf("nha", "nhiem-vu", "ke-hoach", "cua-hang", "choi", "vi-qua", "huy-hieu", "quy-tac", "yeu-cau")
fun duongTre(d: String?): String = d?.takeIf { it in DUONG_TRE || Regex("^(nv|ke-hoach)/[A-Za-z0-9_-]{1,64}$").matches(it) } ?: "nha"

/** Chỉ cho WebView đi trong đúng máy chủ đã ghép (không thành trình duyệt vượt lọc web). */
fun cungMayChu(url: String, goc: String): Boolean = try {
    val a = java.net.URI(url); val b = java.net.URI(goc.trimEnd('/'))
    a.scheme.equals(b.scheme, true) && a.host.equals(b.host, true) && (if (a.port == -1) a.toURL().defaultPort else a.port) == (if (b.port == -1) b.toURL().defaultPort else b.port)
} catch (_: Exception) { false }

// ---------------------------------------------------------------- kết quả lời xin app / web (#258)
enum class LoaiKetQuaXin { CHO, DA_THEM, CHUA_THEM, HET_HAN }

/** `nhom`: tinh_phut | khong_tinh_phut (chỉ khi DA_THEM; null = máy chủ không gửi). */
data class KetQuaXinApp(val loai: LoaiKetQuaXin, val nhom: String?)

/** GET yeu-cau/:id của lời xin app / web ⇒ `ketQua`: cho | da_them | mo_tam | chua_them | het_han | huy (mo_tam = Ba Mẹ chỉ mở tạm ⇒ coi như đã thêm). */
fun docKetQuaXinApp(o: JSONObject): KetQuaXinApp {
    val kq = o.optString("ketQua").takeIf { it.isNotBlank() && it != "null" }
        ?: when (o.optString("trangThai").ifBlank { o.optString("status") }) {
            "cho" -> "cho"; "dong_y", "da_thuc_thi", "duoc", "tu_duyet" -> "da_them"; "het_han", "huy" -> "het_han"; else -> "chua_them" }
    val loai = when (kq) { "cho" -> LoaiKetQuaXin.CHO; "da_them", "mo_tam" -> LoaiKetQuaXin.DA_THEM; "het_han", "huy" -> LoaiKetQuaXin.HET_HAN; else -> LoaiKetQuaXin.CHUA_THEM }
    return KetQuaXinApp(loai, o.optString("nhom").takeIf { it.isNotBlank() && it != "null" })
}

/** Chữ màn kết quả: tiêu đề «Ba Mẹ đã thêm Roblox» / «Ba Mẹ chưa thêm Roblox», dòng phụ, câu dưới (them-j4g2mtm8 / them-w8po32o6). */
fun chuKetQuaXinApp(kq: KetQuaXinApp, ten: String): Triple<String, String, String> = when (kq.loai) {
    LoaiKetQuaXin.DA_THEM -> Triple("Ba Mẹ đã thêm $ten",
        when (kq.nhom) { "tinh_phut" -> "Tính phút"; "khong_tinh_phut" -> "Không tính phút"; else -> "Có trong danh sách" },
        if (kq.nhom == "tinh_phut") "Con mở $ten được rồi. Chơi sẽ trừ sao (1 sao = 1 phút)." else "Con mở $ten được rồi.")
    LoaiKetQuaXin.CHUA_THEM -> Triple("Ba Mẹ chưa thêm $ten", "Chưa có trong danh sách", "Ba Mẹ chưa thêm $ten lúc này. Con xin lại sau được nhé")
    LoaiKetQuaXin.HET_HAN -> Triple("Lời xin đã hết hạn", "Chưa có trong danh sách", "Lời xin đã hết hạn hoặc bị huỷ. Con xin lại nhé")
    LoaiKetQuaXin.CHO -> Triple("Đã gửi Ba Mẹ", "Chờ Ba Mẹ trả lời", "Đã gửi Ba Mẹ. Chờ Ba Mẹ trả lời nhé.")
}
