package vn.aiilab.aiigrow.maycon.logic

import java.time.DayOfWeek
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime

// Quyết định thực thi từ chính sách + đồng hồ máy chủ + phút đã dùng — hàm thuần, không chạm hệ điều hành.

enum class TrangThai {
    BINH_THUONG,      // trong khung, còn phút
    DUOC_THEM_GIO,    // Ba Mẹ duyệt thêm giờ / mở khẩn cấp: gỡ chặn tới grantEndsAt
    HET_GIO,          // hết trần phút hôm nay · 15/11: HẾT SAO (0 sao = 0 phút) ⇒ khoá nhóm «Tính phút», app «Không tính phút» vẫn mở
    NGOAI_KHUNG,      // ngoài khung giờ chơi
    KHONG_TUAN_THU,   // máy lệch chuẩn (giờ sai, quyền bị tắt…) ⇒ khoá giải trí
    GIO_NGU,          // máy chủ cũ (trước 05/11) còn giờ ngủ ⇒ khoá cả máy; 15/11 bỏ hẳn
    KHOA_NGAY,        // Ba Mẹ bấm «Khoá ngay» ⇒ khoá cả máy
}

data class GoiCai(val goi: String, val heThong: Boolean)

data class QuyetDinh(
    val trangThai: TrangThai,
    /** Gói phải tạm dừng (Device Owner) / chặn bằng màn phủ (đường không reset). */
    val goiChan: Set<String>,
    /** Khoá cả máy: màn khoá + lockNow (sau đếm ngược). */
    val khoaCaMay: Boolean,
    /** Phút giải trí còn lại hôm nay (≥ 0). */
    val conPhut: Int,
    /** Lúc mở lại (nếu biết): hết giờ ngủ / đầu khung kế tiếp / hết thêm giờ. */
    val moLaiLuc: Instant?,
    val cauCon: String,
    /** App bị tạm dừng vì CHƯA được Ba Mẹ cho phép (chế độ «Chặn app & web») — màn chặn hiện «Xin Ba Mẹ duyệt». */
    val goiChuaXep: Set<String> = emptySet(),
    /** 15/11: số dư sao Con thấy (ÂM khi nợ) sau khi trừ phút đo tại chỗ; null = máy chủ cũ (chưa có sổ sao). */
    val soDu: Int? = null,
    /** 15/11: nợ Ba Mẹ (sao). */
    val no: Int = 0,
    /** 15/11 «Mở hết»: không chặn, không tính phút. */
    val moHet: Boolean = false,
    /** 16/11 #302: khoá vì giới hạn giờ chơi (`het_gio_ngay` | `dang_nghi`; null = không / máy chủ cũ) + giờ chơi tiếp «HH:MM». */
    val lyDoKhoa: String? = null, val nghiDenGio: String? = null,
    /** 16/11 #302: phút còn của giới hạn ngày (null = không giới hạn / máy chủ cũ). */
    val conNgay: Int? = null,
    /** 16/11 #302: lúc chạm trần lượt suy tại chỗ (giữa hai nhịp) — dịch vụ ghim lại để giờ nghỉ không trôi theo `now`. */
    val chamLuotLuc: Instant? = null,
    /** #903: bộ số «sao / phút» (MỘT công thức, logic/BoSo.kt) sau khi trừ phút đo tại chỗ; null = không có sổ sao. */
    val bo: BoSo? = null,
)

/** Gói không bao giờ chặn: chính AiiGrow Con, app Ba Mẹ, trình cài / Cài đặt / điện thoại khẩn cấp. */
val GOI_LUON_CHO = setOf(
    "vn.aiilab.aiigrow.con", "vn.aiilab.aiigrow",
    "com.android.settings", "com.android.phone", "com.android.dialer", "com.google.android.dialer",
    "com.android.systemui", "com.android.packageinstaller", "com.google.android.packageinstaller",
    "com.android.emergency", "com.google.android.apps.nexuslauncher", "com.android.launcher3",
)

data class GioDiaPhuong(val phut: Int, val cuoiTuan: Boolean, val zdt: ZonedDateTime)

fun gioDiaPhuong(now: Instant, tz: String): GioDiaPhuong {
    val z = try { ZoneId.of(tz) } catch (_: Exception) { ZoneId.of("Asia/Ho_Chi_Minh") }
    val t = now.atZone(z)
    return GioDiaPhuong(t.hour * 60 + t.minute, t.dayOfWeek == DayOfWeek.SATURDAY || t.dayOfWeek == DayOfWeek.SUNDAY, t)
}

/** Phút `p` có trong khung không (khung qua nửa đêm: tu > den). Khung tu == den = rỗng. */
fun trongKhung(p: Int, k: Khung): Boolean {
    val a = k.tuPhut; val b = k.denPhut
    return when {
        a == b -> false
        a < b -> p in a until b
        else -> p >= a || p < b
    }
}

/** Phút còn tới hết khung đang ở trong (0 nếu ngoài khung). */
fun phutToiHetKhung(p: Int, ds: List<Khung>): Int =
    ds.filter { trongKhung(p, it) }.maxOfOrNull { ((it.denPhut - p + 1440) % 1440).let { d -> if (d == 0) 1440 else d } } ?: 0

/** Thời điểm bắt đầu khung kế tiếp trong hôm nay (null nếu không còn khung nào). */
fun dauKhungKe(g: GioDiaPhuong, ds: List<Khung>): Instant? =
    ds.map { it.tuPhut }.filter { it > g.phut }.minOrNull()?.let { g.zdt.withHour(0).withMinute(0).withSecond(0).withNano(0).plusMinutes(it.toLong()).toInstant() }

fun hetNgu(g: GioDiaPhuong, ngu: Khung): Instant {
    val d = ((ngu.denPhut - g.phut + 1440) % 1440).toLong()
    return g.zdt.withSecond(0).withNano(0).plusMinutes(d).toInstant()
}

fun quyetDinh(
    cs: ChinhSach,
    now: Instant,
    phutGiaiTriHomNay: Int,
    daCai: List<GoiCai>,
    grantEndsAt: Instant?,
    /** Hạn «mở tạm bằng mã offline» Ba Mẹ đọc (MaOffline.kt) — gỡ MỌI khoá kể cả Khoá ngay / giờ ngủ (như agent-win MoTamOffline.ApDung). */
    moOfflineDen: Instant? = null,
    /** Trình duyệt trên máy (trừ Chrome — lọc được bằng URLBlocklist). Chỉ Device Owner truyền vào: trình duyệt không lọc được bị tạm dừng
     *  trừ khi Ba Mẹ đã tự xếp nó (như agent-win chặn Firefox / Opera ở Chặn thật — TrinhDuyetLoc.cs). */
    trinhDuyet: Set<String> = emptySet(),
    /** 05/11: phút giải trí đo tại chỗ lúc nhịp gần nhất thành công + ngày (yyyy-MM-dd, tz gia đình) của nhịp đó — để phút dùng sau nhịp
     *  cộng thêm vào `quy.daDung` của máy chủ (đã gồm máy khác) khi mất mạng; khác ngày ⇒ quỹ hôm qua không còn đúng. */
    phutLucNhip: Int? = null,
    ngayNhip: String? = null,
    /** 15/11: phút «Tính phút» dùng lúc mở bằng mã offline chưa báo máy chủ (SoPhutBe) — máy chủ không trừ sao ⇒ đếm lùi tại chỗ cũng không trừ. */
    phutBoiMa: Int = 0,
    /** 16/11 #302: lúc chạm trần lượt đã ghim cho nhịp hiện tại (null = chưa). */
    mocChamLuot: Instant? = null,
): QuyetDinh {
    val g = gioDiaPhuong(now, cs.tz)
    // Máy chủ hạ chữ thường `muc` (danh sách app thật, server/lib/app-may.ts) mà package Android phân biệt hoa thường
    // ⇒ quy mọi gói trong chính sách về đúng tên gói đang cài trên máy trước khi so.
    // Trùng khớp chính xác thắng (hai gói chỉ khác hoa thường thì không gộp nhầm).
    val tenCai = daCai.map { it.goi }.toSet()
    val tenThuc = daCai.associateBy({ it.goi.lowercase() }, { it.goi })
    fun theoMay(s: Collection<String>) = s.map { if (it in tenCai) it else tenThuc[it.lowercase()] ?: it }.toSet()
    val tamThoiCho = theoMay(cs.mucTamThoi.filter { (it.het == null || it.het.isAfter(now)) && it.loai != "chan" }.map { it.muc })
    val chan = theoMay(goiAndroid(cs.chan)) - tamThoiCho
    val giaiTri = theoMay(goiAndroid(cs.giaiTri)) - tamThoiCho
    val daXep = theoMay(goiAndroid(cs.hoc) + goiAndroid(cs.giaiTri) + goiAndroid(cs.chan) + cs.heThong) + tamThoiCho
    // chua_xep = «chan» (server): app người dùng tự cài chưa được Ba Mẹ xếp ⇒ tạm dừng. App hệ thống không tính.
    // trình duyệt không lọc được: chặn ở MỌI trạng thái (kể cả thêm giờ / mở bằng mã — lúc đó Con đang có giờ tự do, càng cần lọc web)
    val khongLoc = trinhDuyetKhongLoc(trinhDuyet, daXep)
    // 05/11 «Mở hết» (chuaXep = cho_phep): app chưa xếp được dùng — chỉ trình duyệt không lọc web được vẫn chặn.
    // 06/11 (B1): không còn buộc phải có `quy` — máy chủ gửi cho_phep là Ba Mẹ đã chọn «Mở hết», luật cũ (không quỹ) cũng phải theo.
    val chuaXepDayDu = daCai.filter { !it.heThong && it.goi !in daXep }.map { it.goi }.toSet()
    val chuaXepThat = if (cs.chuaXepChoPhep) emptySet() else chuaXepDayDu
    val chuaXep = chuaXepThat + khongLoc
    val coThe = { s: Set<String> -> (s - GOI_LUON_CHO) }

    val khung = if (g.cuoiTuan) cs.cuoiTuan else cs.ngayThuong
    val trongNgu = cs.ngu?.let { trongKhung(g.phut, it) } == true
    val conTran = (cs.tranNgayPhut + cs.phutThemHomNay - phutGiaiTriHomNay).coerceAtLeast(0)
    val conKhung = phutToiHetKhung(g.phut, khung)
    val conPhut = minOf(conTran, conKhung).let { p -> cs.phien?.let { maxOf(p, it.conPhut) } ?: p }
    val mo = listOfNotNull(grantEndsAt, cs.moKhanCapDen).filter { it.isAfter(now) }.maxOrNull()

    fun kq(t: TrangThai, goi: Set<String>, ca: Boolean, phut: Int, moLai: Instant?, cau: String) =
        QuyetDinh(t, coThe(goi), ca, phut.coerceAtLeast(0), moLai, cau, coThe(goi).intersect(chuaXepThat))

    if (cs.sao != null) return quyetDinhSao(cs, cs.sao, now, g, phutGiaiTriHomNay, grantEndsAt, moOfflineDen, chan, giaiTri, chuaXep, khongLoc,
        ::kq, phutLucNhip, ngayNhip, phutBoiMa, mocChamLuot)

    // Mã mở offline của Ba Mẹ thắng mọi khoá (máy mất mạng, đây là đường duy nhất để mở) — chỉ app Ba Mẹ chặn hẳn vẫn chặn.
    if (moOfflineDen != null && moOfflineDen.isAfter(now)) {
        val p = Duration.between(now, moOfflineDen).toMinutes().toInt() + 1
        return kq(TrangThai.DUOC_THEM_GIO, chan + khongLoc, false, p, moOfflineDen, "Ba Mẹ đã mở máy bằng mã.")
    }
    // Khoá ngay / giờ ngủ thắng cả thêm giờ (như agent-win).
    if (cs.khoaNgay) return kq(TrangThai.KHOA_NGAY, chan + giaiTri + chuaXep, true, 0, null, "Ba Mẹ vừa khoá máy. Con nghỉ một chút nhé.")
    if (trongNgu) return kq(TrangThai.GIO_NGU, chan + giaiTri + chuaXep, true, 0, cs.ngu?.let { hetNgu(g, it) }, "Đến giờ ngủ rồi. Chúc con ngủ ngon!")
    if (mo != null) {
        val p = Duration.between(now, mo).toMinutes().toInt() + 1
        return kq(TrangThai.DUOC_THEM_GIO, chan + khongLoc, false, p, mo, "Ba Mẹ đã mở máy cho con.")
    }
    if (!cs.giaiTriDuocMo || "khong_tuan_thu" in cs.lyDo || "gio_may_sai" in cs.lyDo) {
        val cau = cs.cauTuanThuCon.firstOrNull() ?: "Máy đang tạm khoá giải trí. Con nhờ Ba Mẹ kiểm tra giúp nhé."
        // luật cũ (không quỹ): máy lệch chuẩn thì app lạ vẫn dừng kể cả «Mở hết» — như trước 06/11
        return kq(TrangThai.KHONG_TUAN_THU, chan + giaiTri + chuaXep + chuaXepDayDu, false, 0, null, cau)
    }
    if (conKhung == 0 && cs.phien == null) {
        return kq(TrangThai.NGOAI_KHUNG, chan + giaiTri + chuaXep, false, 0, dauKhungKe(g, khung), "Bây giờ chưa phải giờ chơi. App học vẫn dùng được.")
    }
    if (conPhut <= 0) return kq(TrangThai.HET_GIO, chan + giaiTri + chuaXep, false, 0, dauKhungKe(g, khung), "Hết giờ giải trí hôm nay rồi. App học vẫn dùng được.")
    return kq(TrangThai.BINH_THUONG, chan + chuaXep, false, conPhut, null, "Con còn $conPhut phút giải trí hôm nay.")
}

/**
 * Luật 15/11 (máy chủ gửi `sao` — docs/API.md «Sổ sao 15/11», «App & web 15/11»): 1 sao = 1 phút cho nhóm «Tính phút» (giaiTri), không quỹ ngày,
 * không giờ ngủ / giờ học / ngoại lệ / khung giờ. «Theo danh sách»: ngoài danh sách chặn (Con «Xin Ba Mẹ mở»); hết sao ⇒ chặn «Tính phút».
 * «Mở hết»: không chặn, không đếm. Mã mở offline vẫn mở hết (không trừ sao — agent báo `phutBoiMa`). Phút còn = `phutCon` máy chủ − phút
 * «Tính phút» đo tại chỗ SAU nhịp gần nhất ⇒ mất mạng vẫn đếm lùi (sao không về lại theo ngày).
 */
private fun quyetDinhSao(
    cs: ChinhSach, s: Sao, now: Instant, g: GioDiaPhuong, phutGiaiTriHomNay: Int, grantEndsAt: Instant?, moOfflineDen: Instant?,
    chan: Set<String>, giaiTri: Set<String>, chuaXep: Set<String>, khongLoc: Set<String>,
    kq: (TrangThai, Set<String>, Boolean, Int, Instant?, String) -> QuyetDinh,
    phutLucNhip: Int?, ngayNhip: String?, phutBoiMa: Int, mocChamLuot: Instant?,
): QuyetDinh {
    val cungNgay = ngayNhip == null || ngayNhip == g.zdt.toLocalDate().toString()
    // UsageStats đếm theo ngày: cùng ngày ⇒ phần đo thêm sau nhịp; sang ngày mới mà chưa nhịp được ⇒ cả phút hôm nay. Trừ phần dùng lúc mở bằng mã.
    val tieuTaiCho = if (cs.moHet) 0 else ((if (cungNgay) (phutGiaiTriHomNay - (phutLucNhip ?: phutGiaiTriHomNay)).coerceAtLeast(0) else phutGiaiTriHomNay)
        - phutBoiMa).coerceAtLeast(0)
    val conPhut = if (s.hetSao) 0 else (s.phutCon - tieuTaiCho).coerceAtLeast(0)
    // sao THẬT (phutCon đã kẹp theo giới hạn giờ chơi ⇒ không dùng để hiện «X sao»)
    val saoThat = s.so?.sao ?: s.saoTieuDuoc ?: if (s.hetSao) 0 else s.phutCon
    val soDu = (saoThat - tieuTaiCho).coerceAtLeast(0) - s.no
    val ghMayChu = cs.gioiHan?.takeIf { it.apDung && !cs.moHet }
    val saoCon = (saoThat - tieuTaiCho).coerceAtLeast(0)
    val hl = ghMayChu?.let { gioiHanHieuLuc(it, saoCon, tieuTaiCho, now, mocChamLuot, cs.tz) }
    val gh = hl?.gh
    // phút còn của ngày / lượt = số máy chủ chốt − phút đã chơi tại chỗ (không dùng conPhut: đã kẹp theo lượt)
    val conNgayCho = ghMayChu?.conNgay?.let { (it - tieuTaiCho).coerceAtLeast(0) }
    val conLuotCho = ghMayChu?.conLuot?.let { (it - tieuTaiCho).coerceAtLeast(0) }
    // «Mở hết» chỉ là nhãn khi máy thật sự mở bình thường — khoá / không tuân thủ / mở bằng mã thì trạng thái đó ưu tiên
    // #903: bộ số hiển thị. d = 0 và có `so` máy chủ ⇒ dùng nguyên văn; còn lại tinhBoSo gọi lại với số máy chủ đưa trừ phút đã chơi tại chỗ.
    val bo = boSoTaiCho(s, tieuTaiCho, ghMayChu, hl?.gh, saoCon, conNgayCho, conLuotCho)
    fun ra(q: QuyetDinh): QuyetDinh {
        val vi = gh?.takeIf { q.trangThai == TrangThai.HET_GIO }
        return q.copy(bo = bo, soDu = soDu, no = s.no, moHet = cs.moHet && q.trangThai == TrangThai.BINH_THUONG,
            lyDoKhoa = vi?.lyDoKhoa, nghiDenGio = vi?.nghiDenGio, conNgay = conNgayCho, chamLuotLuc = hl?.chamLuc.takeIf { vi != null })
    }
    if (moOfflineDen != null && moOfflineDen.isAfter(now)) {
        val p = Duration.between(now, moOfflineDen).toMinutes().toInt() + 1
        return ra(kq(TrangThai.DUOC_THEM_GIO, chan + khongLoc, false, p, moOfflineDen, "Ba Mẹ đã mở máy bằng mã · không trừ sao."))
    }
    // hạn mở cả máy cũ (mở khẩn cấp) — máy chủ 15/11 không còn gửi, giữ để không khoá oan khi máy chủ còn hạn cũ
    val mo = listOfNotNull(grantEndsAt, cs.moKhanCapDen).filter { it.isAfter(now) }.maxOrNull()
    if (cs.khoaNgay && mo == null) return ra(kq(TrangThai.KHOA_NGAY, chan + giaiTri + chuaXep, true, 0, null, "Ba Mẹ đang khoá máy. Con nghỉ một chút nhé."))
    if (mo != null) {
        val p = Duration.between(now, mo).toMinutes().toInt() + 1
        return ra(kq(TrangThai.DUOC_THEM_GIO, chan + khongLoc, false, p, mo, "Ba Mẹ đã mở máy cho con."))
    }
    if (!cs.giaiTriDuocMo || "khong_tuan_thu" in cs.lyDo || "gio_may_sai" in cs.lyDo) {
        val cau = cs.cauTuanThuCon.firstOrNull() ?: "Máy đang tạm khoá giải trí. Con nhờ Ba Mẹ kiểm tra giúp nhé."
        return ra(kq(TrangThai.KHONG_TUAN_THU, chan + giaiTri + chuaXep, false, 0, null, cau))
    }
    // «Mở hết»: không chặn gì (kể cả trình duyệt — web không lọc), không đếm phút
    if (cs.moHet) return ra(kq(TrangThai.BINH_THUONG, emptySet(), false, conPhut, null, "Hôm nay Ba Mẹ để chế độ Mở hết · không tính phút."))
    if (conPhut <= 0) {
        val cauGh = cauKhoaGioiHan(gh)
        if (cauGh != null) return ra(kq(TrangThai.HET_GIO, chan + giaiTri + chuaXep, false, 0,
            if (gh!!.lyDoKhoa == KHOA_DANG_NGHI) gh.nghiDen else null, cauGh))
        return ra(kq(TrangThai.HET_GIO, chan + giaiTri + chuaXep, false, 0, null, "Hết sao rồi. App học vẫn dùng được."))
    }
    // sao khả dụng ≠ phút chơi được khi giới hạn kẹp: câu «còn N sao …» dựng từ bộ số, không ghép một số thành cả sao lẫn phút
    return ra(kq(TrangThai.BINH_THUONG, chan + chuaXep, false, conPhut, null, hoaDau(bo.cauCon) + "."))
}

/**
 * #903: bộ số tại chỗ. `saoCon` = sao khả dụng sau khi trừ `tieu`, = phút «Tính phút» đã chơi sau đó (d), `gh` = giới hạn máy chủ gửi,
 * `ghHL` = giới hạn đang khoá tại chỗ (null = không khoá), `conNgay` / `conLuot` = phần còn đã trừ d. Không có d và máy chủ đã gửi `so` ⇒ `so` nguyên văn.
 */
internal fun boSoTaiCho(s: Sao, tieu: Int, gh: GioiHan?, ghHL: GioiHan?, saoCon: Int, conNgay: Int?, conLuot: Int?): BoSo {
    if (tieu == 0 && s.so != null) return s.so
    val tong = saoCon
    val no = s.so?.no ?: s.no
    val daChoi = (s.so?.daChoi ?: 0) + tieu
    // lượt đã hết nhưng không còn khoá (nghỉ xong giữa hai nhịp) ⇒ lượt không còn ràng buộc
    val luot = if (conLuot == 0 && ghHL == null && tong > 0) null else conLuot
    val gioiHan = gh?.let {
        val khoa = ghHL?.lyDoKhoa
        val toiDa = if (khoa != null) 0 else if (conNgay == null && luot == null) null else minOf(conNgay ?: Int.MAX_VALUE, luot ?: Int.MAX_VALUE)
        GioiHanSo(true, toiDa?.toDouble(), conNgay?.toDouble(), luot?.toDouble(), it.ngayPhut?.toDouble(), khoa, ghHL?.nghiDenGio)
    }
    return tinhBoSo(tong.coerceAtLeast(0), no, daChoi, gioiHan)
}

/** «−20 sao» (dấu trừ thật U+2212). */
fun soSao(n: Int): String = (if (n < 0) "\u2212${-n}" else "$n") + " sao"

/** «Đang nợ Ba Mẹ 20 sao · sao nhiệm vụ trả nợ trước» (null khi không nợ). */
fun cauNoSao(no: Int): String? = if (no > 0) "Đang nợ Ba Mẹ $no sao · sao nhiệm vụ trả nợ trước" else null

/** Mức xin vay (docs/API.md «Sổ sao 15/11» › `mucVay`, mặc định 15). */
val MUC_VAY = listOf(10, 15, 30)
const val VAY_MAC_DINH = 15

/** Giây tới đầu giờ ngủ kế tiếp (null nếu không đặt giờ ngủ). */
fun giayToiNgu(cs: ChinhSach, now: Instant): Int? {
    val ngu = cs.ngu ?: return null
    if (ngu.tuPhut == ngu.denPhut) return null
    val g = gioDiaPhuong(now, cs.tz)
    val phut = ((ngu.tuPhut - g.phut + 1440) % 1440).let { if (it == 0) 1440 else it }
    return phut * 60 - g.zdt.second
}

/** Trình duyệt không lọc web được: mọi trình duyệt trừ Chrome, trừ gói Ba Mẹ đã xếp (không phân biệt hoa thường), trừ gói luôn cho. */
fun trinhDuyetKhongLoc(trinhDuyet: Set<String>, daXep: Set<String>): Set<String> {
    val xep = daXep.map { it.lowercase() }.toSet()
    return trinhDuyet.filter { it != CHROME && it.lowercase() !in xep && it !in GOI_LUON_CHO }.toSet()
}

const val CHROME = "com.android.chrome"

/** `a` trừ các gói có trong `b`, không phân biệt hoa thường (gói từ chính sách có thể đã bị hạ chữ thường). */
fun truGoi(a: Set<String>, b: Set<String>): Set<String> { val bt = b.map { it.lowercase() }.toSet(); return a.filterNot { it.lowercase() in bt }.toSet() }

// ---------------------------------------------------------------- đếm ngược trước khi khoá
const val DEM_NGUOC_GIAY = 60

/** Giây còn lại trước khi khoá thật; `batDau` = lúc agent thấy trạng thái khoá lần đầu. */
fun demNguocConLai(batDau: Instant, now: Instant, tong: Int = DEM_NGUOC_GIAY): Int =
    (tong - Duration.between(batDau, now).seconds).coerceIn(0, tong.toLong()).toInt()

fun laKhoa(t: TrangThai) = t == TrangThai.KHOA_NGAY || t == TrangThai.GIO_NGU || t == TrangThai.HET_GIO || t == TrangThai.NGOAI_KHUNG

/** Ba Mẹ khoá máy (hoặc máy chủ cũ còn giờ ngủ): Con chỉ «Xin Ba Mẹ mở máy». */
fun chiNgoaiLe(t: String) = t == TrangThai.GIO_NGU.name || t == TrangThai.KHOA_NGAY.name

fun mmss(giay: Int): String = "%d:%02d".format(giay.coerceAtLeast(0) / 60, giay.coerceAtLeast(0) % 60)
