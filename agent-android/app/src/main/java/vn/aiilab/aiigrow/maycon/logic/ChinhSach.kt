package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

// Logic thuần (không import android.*) — chạy unit test trên JVM.
// Hình dạng theo phản hồi POST /api/device/nhip (server/lib/nhip-may.ts): { serverTime, tuanThu, chinhSach, nenTang, lenh }.
// `chinhSach` = ChinhSachChung (server/lib/chinh-sach.ts). Agent chỉ đọc phần cần để thực thi; mọi quyết định điểm / phê duyệt ở máy chủ.

data class Khung(val tu: String, val den: String) {
    val tuPhut get() = phutCua(tu)
    val denPhut get() = phutCua(den)
}

fun phutCua(hhmm: String): Int {
    val p = hhmm.trim().split(":")
    val h = p.getOrNull(0)?.toIntOrNull() ?: 0
    val m = p.getOrNull(1)?.toIntOrNull() ?: 0
    return (h.coerceIn(0, 24) * 60 + m.coerceIn(0, 59)).coerceIn(0, 1440)
}

data class MucChung(val muc: String, val kieu: String)
data class MucTamThoi(val muc: String, val loai: String, val het: Instant?)
data class Phien(val id: String, val muc: String, val conPhut: Int)
data class Lenh(val id: String, val loai: String)

/** 15/11 (#263/#264 — docs/API.md «Sổ sao 15/11»): sổ sao của bé đang dùng máy. `sao` = số dư Con thấy (ÂM khi nợ Ba Mẹ),
 *  `phutCon` = sao tiêu được = phút «Tính phút» còn chơi (1 sao = 1 phút), `hetSao` ⇒ khoá nhóm «Tính phút». */
data class Sao(
    val sao: Int, val no: Int, val phutCon: Int, val hetSao: Boolean = phutCon <= 0,
    /** 16/11 #302: sao thật tiêu được (phutCon đã kẹp theo giới hạn giờ chơi); null = máy chủ cũ ⇒ coi như phutCon. */
    val saoTieuDuoc: Int? = null,
    /** #903: bộ số máy chủ dựng sẵn (`sao.so`); null = máy chủ cũ ⇒ dựng bằng tinhBoSo từ trường cũ (logic/BoSo.kt). */
    val so: BoSo? = null,
)

/** 16/11 #302 mục 4 «Giờ chơi» (`gioiHan` trong Policy): tối đa mỗi ngày + mỗi lượt rồi nghỉ. null = máy chủ cũ ⇒ không đổi gì. */
data class GioiHan(
    val apDung: Boolean, val conNgay: Int?, val lyDoKhoa: String?, val nghiDen: Instant?, val nghiDenGio: String?, val cau: String?,
    /** Phút còn của lượt / tối đa mỗi lượt / tối đa mỗi ngày lúc máy chủ chốt (null = không giới hạn) — suy tại chỗ giữa hai nhịp. */
    val conLuot: Int? = null, val luotPhut: Int? = null, val ngayPhut: Int? = null,
)

const val KHOA_HET_NGAY = "het_gio_ngay"
const val KHOA_DANG_NGHI = "dang_nghi"

data class ChinhSach(
    val tz: String = "Asia/Ho_Chi_Minh",
    val tenCon: String? = null,
    val ngayThuong: List<Khung> = emptyList(),
    val cuoiTuan: List<Khung> = emptyList(),
    val ngu: Khung? = null,
    val tranNgayPhut: Int = 0,
    val heThong: List<String> = emptyList(),
    val hoc: List<MucChung> = emptyList(),
    val giaiTri: List<MucChung> = emptyList(),
    val chan: List<MucChung> = emptyList(),
    val khoaNgay: Boolean = false,
    val phutThemHomNay: Int = 0,
    val mucTamThoi: List<MucTamThoi> = emptyList(),
    val moKhanCapDen: Instant? = null,
    val giaiTriDuocMo: Boolean = true,
    val lyDo: List<String> = emptyList(),
    val phien: Phien? = null,
    val cauTuanThuCon: List<String> = emptyList(),
    /** Chế độ «Mở hết»: app chưa xếp được dùng (ungDung.chuaXep = cho_phep). Mặc định «Theo danh sách» ⇒ app ngoài danh sách tạm dừng + Con xin Ba Mẹ mở. */
    val chuaXepChoPhep: Boolean = false,
    // ---- 15/11 (máy chủ cũ không gửi ⇒ null ⇒ chạy luật quỹ / luật cũ)
    /** Sổ sao (`chinhSach.sao`); null = máy chủ cũ hoặc máy dùng chung chưa chọn bé. */
    val sao: Sao? = null,
    /** Giới hạn giờ chơi (`chinhSach.gioiHan`); null = máy chủ cũ. */
    val gioiHan: GioiHan? = null,
    /** #262 `ungDung.cheDo`: `theo_danh_sach` | `mo_het`; null = máy chủ trước App & web 15/11 (khi đó «mo_het» cũ vẫn tính phút). */
    val cheDo: String? = null,
    /** #337: id bé của chính sách (`chinhSach.con.id`) — máy chung đổi bé lúc mất mạng thì biết nhịp cuối là của bé nào; null = chưa ai vào. */
    val conId: String? = null,
    /** #980: tên máy Ba Mẹ đặt (`chinhSach.may.ten`); null = máy chủ cũ / chưa ghép. */
    val tenMay: String? = null,
    /** #980: hạn «Ba Mẹ khoá» (`chinhSach.khoaHetLuc`); null + [bietHanKhoa] = khoá tới khi Ba Mẹ mở. Chỉ để màn khoá ghi «Khoá tới HH:MM». */
    val khoaHetLuc: Instant? = null,
    /** #980: máy chủ có gửi `khoaHetLuc` (kể cả null) — false = máy chủ cũ / sai định dạng ⇒ màn khoá không ghi hạn. */
    val bietHanKhoa: Boolean = false,
) {
    /** «Mở hết» kiểu 15/11: không chặn gì, không tính phút. Chỉ khi máy chủ gửi `cheDo` (máy chủ cũ: Mở hết vẫn đếm phút giải trí). */
    val moHet: Boolean get() = cheDo == "mo_het"
}

/** Phản hồi nhịp đã đọc. `grantEndsAt`: hạn «thêm giờ được duyệt» — xem CAN-SERVER.md (nhịp Android chưa trả trường này). */
data class PhanHoiNhip(
    val serverTime: Instant?,
    val chinhSach: ChinhSach,
    val lenh: List<Lenh>,
    val grantEndsAt: Instant?,
    val privateDns: String?,
    /** Bí mật mã mở offline (nhịp Android — server/lib/nhip-may.ts); null = máy chủ chưa gửi. */
    val maOfflineBiMat: String? = null,
)

private fun JSONObject.chuoi(k: String): String? = if (has(k) && !isNull(k)) optString(k) else null
private fun thoiDiem(s: String?): Instant? = try { if (s.isNullOrBlank()) null else Instant.parse(s) } catch (_: Exception) { null }

private fun JSONArray?.khung(): List<Khung> = buildList {
    if (this@khung == null) return@buildList
    for (i in 0 until this@khung.length()) {
        val o = this@khung.optJSONObject(i) ?: continue
        add(Khung(o.optString("tu", "00:00"), o.optString("den", "00:00")))
    }
}

private fun JSONArray?.muc(): List<MucChung> = buildList {
    if (this@muc == null) return@buildList
    for (i in 0 until this@muc.length()) {
        val o = this@muc.optJSONObject(i) ?: continue
        val m = o.optString("muc").trim()
        if (m.isNotEmpty()) add(MucChung(m, o.optString("kieu", "app")))
    }
}

private fun JSONArray?.chuoiDs(): List<String> = buildList {
    if (this@chuoiDs == null) return@buildList
    for (i in 0 until this@chuoiDs.length()) this@chuoiDs.optString(i).takeIf { it.isNotBlank() }?.let(::add)
}

fun docChinhSach(o: JSONObject): ChinhSach {
    val g = o.optJSONObject("gioChoi") ?: JSONObject()
    val u = o.optJSONObject("ungDung") ?: JSONObject()
    val nl = o.optJSONObject("ngoaiLe") ?: JSONObject()
    val hl = o.optJSONObject("hieuLuc") ?: JSONObject()
    val ngu = g.optJSONObject("ngu")?.let { Khung(it.optString("tu", "00:00"), it.optString("den", "00:00")) }
    val tamThoi = buildList {
        val a = nl.optJSONArray("mucTamThoi") ?: JSONArray()
        for (i in 0 until a.length()) {
            val x = a.optJSONObject(i) ?: continue
            add(MucTamThoi(x.optString("muc"), x.optString("loai"), thoiDiem(x.chuoi("het"))))
        }
    }
    val ph = o.optJSONObject("phienDiem")?.optJSONObject("phien")
    val tt = o.optJSONObject("tuanThu")
    val cauCon = buildList {
        val a = tt?.optJSONArray("vanDe") ?: JSONArray()
        for (i in 0 until a.length()) a.optJSONObject(i)?.optString("cauCon")?.takeIf { it.isNotBlank() }?.let(::add)
    }
    val han = docHanKhoa(o)
    return ChinhSach(
        tz = o.optString("tz", "Asia/Ho_Chi_Minh").ifBlank { "Asia/Ho_Chi_Minh" },
        tenCon = o.optJSONObject("con")?.chuoi("ten"),
        ngayThuong = g.optJSONArray("ngayThuong").khung(),
        cuoiTuan = g.optJSONArray("cuoiTuan").khung(),
        ngu = ngu,
        tranNgayPhut = g.optInt("tranNgayPhut", 0),
        heThong = u.optJSONArray("heThong").chuoiDs(),
        hoc = u.optJSONArray("hoc").muc(),
        giaiTri = u.optJSONArray("giaiTri").muc(),
        chan = u.optJSONArray("chan").muc(),
        khoaNgay = o.optBoolean("khoaNgay", false),
        phutThemHomNay = nl.optInt("phutThemHomNay", 0),
        mucTamThoi = tamThoi,
        moKhanCapDen = thoiDiem(nl.chuoi("moKhanCapDen")),
        giaiTriDuocMo = hl.optBoolean("giaiTriDuocMo", true),
        lyDo = hl.optJSONArray("lyDo").chuoiDs(),
        phien = ph?.let { Phien(it.optString("id"), it.optString("muc"), it.optInt("conPhut", 0)) },
        cauTuanThuCon = cauCon,
        chuaXepChoPhep = u.optString("chuaXep") == "cho_phep",
        sao = docSao(o.optJSONObject("sao")),
        gioiHan = docGioiHan(o.optJSONObject("gioiHan")),
        cheDo = u.chuoi("cheDo")?.takeIf { it == "mo_het" || it == "theo_danh_sach" },
        conId = o.optJSONObject("con")?.chuoi("id")?.takeIf { it.isNotBlank() },
        tenMay = o.optJSONObject("may")?.chuoi("ten")?.trim()?.takeIf { it.isNotEmpty() },
        khoaHetLuc = han?.getOrNull(),
        bietHanKhoa = han != null,
    )
}

/** #980: `khoaHetLuc` thô — null JSON ⇒ biết, không hạn (Result rỗng); chuỗi ISO ⇒ biết hạn; thiếu / sai định dạng ⇒ null (không biết). */
private fun docHanKhoa(o: JSONObject): Result<Instant?>? = when {
    !o.has("khoaHetLuc") -> null
    o.isNull("khoaHetLuc") -> Result.success(null)
    else -> thoiDiem(o.optString("khoaHetLuc"))?.let { Result.success(it) }
}

/** `{sao, no, phutCon, hetSao, …}` (Policy / chính sách chung) — agent chỉ cần số dư, nợ, phút còn, hết sao; câu chữ dựng tại máy. */
fun docSao(o: JSONObject?): Sao? {
    if (o == null || !o.has("sao") || !o.has("phutCon")) return null
    val phut = o.optInt("phutCon", 0).coerceAtLeast(0)
    return Sao(o.optInt("sao", 0), o.optInt("no", 0).coerceAtLeast(0), phut, if (o.has("hetSao")) o.optBoolean("hetSao") else phut <= 0,
        if (o.has("saoTieuDuoc") && !o.isNull("saoTieuDuoc")) o.optInt("saoTieuDuoc").coerceAtLeast(0) else null,
        docBoSo(o.optJSONObject("so")))
}

/** `gioiHan {apDung, conNgay, lyDoKhoa, nghiDen, nghiDenGio, cau, …}`; thiếu / null ⇒ null (máy chủ cũ). */
fun docGioiHan(o: JSONObject?): GioiHan? {
    if (o == null) return null
    fun chuoiOpt(k: String) = if (o.isNull(k)) null else o.optString(k).ifBlank { null }
    fun soOpt(k: String) = if (o.has(k) && !o.isNull(k)) o.optInt(k).coerceAtLeast(0) else null
    return GioiHan(
        apDung = o.optBoolean("apDung", false),
        conNgay = if (o.has("conNgay") && !o.isNull("conNgay")) o.optInt("conNgay").coerceAtLeast(0) else null,
        lyDoKhoa = chuoiOpt("lyDoKhoa")?.takeIf { it == KHOA_HET_NGAY || it == KHOA_DANG_NGHI },
        nghiDen = chuoiOpt("nghiDen")?.let { try { Instant.parse(it) } catch (_: Exception) { null } },
        nghiDenGio = chuoiOpt("nghiDenGio"),
        cau = chuoiOpt("cau"),
        conLuot = soOpt("conLuot"), luotPhut = soOpt("luotPhut"), ngayPhut = soOpt("ngayPhut"),
    )
}

/** Câu màn khoá khi khoá vì giới hạn giờ chơi (không nói «hết sao»). null = không phải khoá vì giới hạn. */
fun cauKhoaGioiHan(g: GioiHan?): String? = when (g?.lyDoKhoa) {
    KHOA_DANG_NGHI -> "Nghỉ một chút" + (g.nghiDenGio?.let { " · chơi tiếp lúc $it" } ?: "")
    KHOA_HET_NGAY -> g.cau ?: "Hôm nay chơi đủ rồi — mai chơi tiếp nhé"
    else -> null
}

/** Tiêu đề màn khoá khi khoá vì giới hạn. */
fun tieuDeKhoaGioiHan(lyDo: String?): String? = when (lyDo) {
    KHOA_DANG_NGHI -> "Nghỉ một chút"
    KHOA_HET_NGAY -> "Hôm nay chơi đủ rồi"
    else -> null
}

fun docPhanHoiNhip(s: String): PhanHoiNhip {
    val o = JSONObject(s)
    val lenh = buildList {
        val a = o.optJSONArray("lenh") ?: JSONArray()
        for (i in 0 until a.length()) a.optJSONObject(i)?.let { add(Lenh(it.optString("id"), it.optString("loai"))) }
    }
    // grantEndsAt: dong-bo của Windows/Mac trả trong `windows.grantEndsAt`; nhịp Android nhận ở gốc (CAN-SERVER.md) — đọc cả hai.
    val grant = thoiDiem(o.chuoi("grantEndsAt")) ?: thoiDiem(o.optJSONObject("windows")?.chuoi("grantEndsAt"))
    return PhanHoiNhip(
        serverTime = thoiDiem(o.chuoi("serverTime")),
        chinhSach = docChinhSach(o.optJSONObject("chinhSach") ?: JSONObject()),
        lenh = lenh,
        grantEndsAt = grant,
        privateDns = o.chuoi("privateDns") ?: o.optJSONObject("android")?.chuoi("privateDns"),
        maOfflineBiMat = o.chuoi("maOfflineBiMat")?.takeIf { it.isNotBlank() },
    )
}

/** Gói Android trong danh sách mục (bỏ tệp .exe / .app / tên miền). */
fun goiAndroid(ds: List<MucChung>): Set<String> = ds.filter { it.kieu == "app" && laGoiAndroid(it.muc) }.map { it.muc }.toSet()

private val GOI = Regex("^[a-zA-Z][a-zA-Z0-9_]*(\\.[a-zA-Z][a-zA-Z0-9_]*)+$")

/** Tên gói Android hợp lệ. «Roblox.app» (gói .app macOS một chấm) và «game.exe» không phải; «vn.olm.app» là gói Android. */
fun laGoiAndroid(m: String): Boolean =
    GOI.matches(m) && !m.endsWith(".exe") && !(m.endsWith(".app") && m.count { it == '.' } < 2)

/** Luật web cho Chrome (cấu hình quản lý): `chan` → URLBlocklist, `cho` → URLAllowlist. #262 «Theo danh sách» (`cheDo` = theo_danh_sach): chặn mọi web (`*`)
 *  trừ web «Không tính phút» + web «Tính phút» (chỉ khi `tinhPhutMo`: hết sao / khoá thì bỏ nhóm này) + tên miền để AiiGrow chạy (`them`).
 *  Gỡ hẳn khi máy mở hoàn toàn (`moHoanToan`: mã offline, Ba Mẹ đang dùng, Ba Mẹ mở / cho vay, Mở hết). Máy chủ cũ (`cheDo` null): như trước — chỉ chặn web trong `chan`. */
data class LuatWeb(val chan: List<String>, val cho: List<String>)

fun luatWeb(cs: ChinhSach, them: List<String> = emptyList(), moHoanToan: Boolean = false, tinhPhutMo: Boolean = true): LuatWeb {
    if (cs.cheDo != "theo_danh_sach" || cs.chuaXepChoPhep) return LuatWeb(webChan(cs), emptyList())      // Mở hết, hoặc máy chủ cũ chưa có cheDo
    if (moHoanToan) return LuatWeb(emptyList(), emptyList())      // mở hoàn toàn: kể cả trang .edu Ba Mẹ bỏ (#1394 — `chan` Theo danh sách)
    val web = { ds: List<MucChung> -> ds.filter { it.kieu == "web" }.map { it.muc.trim().lowercase() }.filter { it.isNotEmpty() } }
    val duoc = web(cs.hoc) + (if (tinhPhutMo) web(cs.giaiTri) else emptyList())
    // #1394: «edu» / «edu.vn» (Không tính phút tự động) phủ cả đuôi ⇒ trang con Ba Mẹ chặn (`chan`) hay Tính phút lúc hết sao phải nằm trong
    // URLBlocklist — Chrome lấy luật CỤ THỂ hơn, nên mục cụ thể thắng «edu.vn» ở URLAllowlist
    val chanCuThe = webChan(cs).map { it.trim().lowercase() } + (if (tinhPhutMo) emptyList() else web(cs.giaiTri))
    return LuatWeb((listOf("*") + chanCuThe.filter { it.isNotEmpty() }).distinct(), (duoc + them.filter { it.isNotBlank() }).distinct())
}

/** Tên miền (không cổng) của địa chỉ máy chủ, vd «https://aiigrow.vn:443/x» ⇒ «aiigrow.vn». */
fun tenMienMayChu(goc: String): String? = try { java.net.URI(goc.trim()).host?.lowercase() } catch (_: Exception) { null }

/** Tên miền web ngoài luật máy chủ gửi (cho cấu hình quản lý Chrome URLBlocklist). #258: không còn lưới web cấm cứng — chỉ theo danh sách của Ba Mẹ. */
fun webChan(cs: ChinhSach): List<String> = cs.chan.filter { it.kieu == "web" }.map { it.muc }.distinct()

/** Giới hạn giờ chơi hiệu lực tại chỗ: `gh` (null = không khoá vì giới hạn) + lúc chạm trần lượt (ghim một lần, lưu lại) nếu vừa suy ra. */
data class GioiHanHieuLuc(val gh: GioiHan?, val chamLuc: Instant?)

/**
 * 16/11 #302: quyết định khoá theo giới hạn giờ chơi.
 *  - máy chủ báo `het_gio_ngay` ⇒ luôn áp dụng (thắng hết sao); `dang_nghi` ⇒ chỉ khi còn sao thật (`saoCon` > 0).
 *  - máy chủ chưa báo (giữa hai nhịp): lấy conNgay / conLuot lúc nhịp trừ `tieu` phút đã chơi tại chỗ; ngày hết ⇒ `het_gio_ngay`;
 *    lượt hết mà ngày còn + còn sao thật ⇒ `dang_nghi` tới `chamLuc` + luotPhut (`mocCham` đã ghim thì dùng lại, không tính lại từ `now`).
 */
fun gioiHanHieuLuc(gh: GioiHan, saoCon: Int, tieu: Int, now: Instant, mocCham: Instant?, tz: String): GioiHanHieuLuc {
    when (gh.lyDoKhoa) {
        KHOA_HET_NGAY -> return GioiHanHieuLuc(gh, null)
        KHOA_DANG_NGHI -> return GioiHanHieuLuc(gh.takeIf { saoCon > 0 }, null)
    }
    val ngay = gh.conNgay?.let { it - tieu }
    val luot = gh.conLuot?.let { it - tieu }
    if (ngay != null && ngay <= 0)
        return GioiHanHieuLuc(gh.copy(lyDoKhoa = KHOA_HET_NGAY, nghiDen = null, nghiDenGio = null,
            cau = gh.ngayPhut?.let { "Hôm nay đã chơi đủ $it phút — mai chơi tiếp nhé" }), null)
    if (luot != null && luot <= 0 && saoCon > 0 && gh.luotPhut != null) {
        val cham = mocCham ?: now
        val den = cham.plusSeconds(gh.luotPhut * 60L)
        if (!den.isAfter(now)) return GioiHanHieuLuc(null, null)   // nghỉ xong giữa hai nhịp: không khoá oan, nhịp sau chốt lại
        val z = try { java.time.ZoneId.of(tz) } catch (_: Exception) { java.time.ZoneId.of("Asia/Ho_Chi_Minh") }
        return GioiHanHieuLuc(gh.copy(lyDoKhoa = KHOA_DANG_NGHI, nghiDen = den,
            nghiDenGio = java.time.format.DateTimeFormatter.ofPattern("HH:mm").format(den.atZone(z)), cau = null), cham)
    }
    return GioiHanHieuLuc(null, null)
}
