package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.aiilab.aiigrow.maycon.HienThi
import java.io.File
import java.time.Instant

/** #903: bộ số «sao / phút» — bản chép tinhBoSo chạy HẾT bảng ca chung của máy chủ (server/lib/test-fixtures/bo-so-ca.json). */
class BoSoTest {
    private fun fixture(): JSONArray {
        var d: File? = File(System.getProperty("user.dir") ?: ".").absoluteFile
        while (d != null) {
            val f = File(d, "server/lib/test-fixtures/bo-so-ca.json")
            if (f.isFile) return JSONArray(f.readText())
            d = d.parentFile
        }
        throw AssertionError("không thấy server/lib/test-fixtures/bo-so-ca.json từ ${System.getProperty("user.dir")}")
    }

    private fun gioiHanTu(o: JSONObject?): GioiHanSo? {
        if (o == null) return null
        fun d(k: String) = if (o.has(k) && !o.isNull(k)) o.getDouble(k) else null
        fun s(k: String) = if (o.has(k) && !o.isNull(k)) o.getString(k) else null
        return GioiHanSo(o.getBoolean("apDung"), d("phutToiDa"), d("conNgay"), d("conLuot"), d("ngayPhut"), s("lyDoKhoa"), s("nghiDenGio"))
    }

    @Test fun chayHetBangCaChung() {
        val ca = fixture()
        assertTrue("bảng ca rỗng", ca.length() >= 15)
        for (i in 0 until ca.length()) {
            val c = ca.getJSONObject(i); val vao = c.getJSONObject("vao"); val ra = c.getJSONObject("ra"); val ten = c.getString("ten")
            val b = tinhBoSo(Math.floor(vao.getDouble("tong") + 0.5).toInt(), vao.getInt("no"), vao.getInt("daChoi"), gioiHanTu(vao.optJSONObject("gioiHan")))
            for (k in ra.keys()) {
                val got: Any? = when (k) {
                    "sao" -> b.sao; "no" -> b.no; "daChoi" -> b.daChoi; "saoTru" -> b.saoTru; "saoVayChuaTieu" -> b.saoVayChuaTieu
                    "phutChoiDuoc" -> b.phutChoiDuoc; "saoBiGiu" -> b.saoBiGiu; "lyDo" -> b.lyDo; "conNgay" -> b.conNgay; "gioiHanNgay" -> b.gioiHanNgay
                    "hetSao" -> b.hetSao; "choiDuoc" -> b.choiDuoc; "cauCon" -> b.cauCon; "cauPhut" -> b.cauPhut
                    else -> throw AssertionError("[$ten] khoá lạ trong ra: $k")
                }
                val want: Any? = if (ra.isNull(k)) null else ra.get(k)
                assertEquals("[$ten] $k", want, got)
            }
        }
    }

    @Test fun haiGioiHanBangNhau_laGioiHanNgay() {
        val gh = GioiHanSo(true, 12.0, 12.0, 12.0, 60.0)
        val b = tinhBoSo(50, 0, 0, gh)
        assertEquals(LyDoSo.GIOI_HAN_NGAY, b.lyDo)
        assertEquals("còn 50 sao · hôm nay chơi được 12 phút (theo giới hạn giờ chơi)", b.cauCon)
        // lượt nhỏ hơn ngày ⇒ theo lượt
        assertEquals(LyDoSo.GIOI_HAN_LUOT, tinhBoSo(50, 0, 0, gh.copy(phutToiDa = 11.0, conLuot = 11.0)).lyDo)
        // hết cả hai cùng lúc ⇒ hết giờ ngày (máy chủ khoá het_gio_ngay)
        assertEquals(LyDoSo.HET_GIO_NGAY, tinhBoSo(50, 0, 0, GioiHanSo(true, 0.0, 0.0, 0.0, 60.0, "het_gio_ngay")).lyDo)
    }

    @Test fun soCoChamNghinVaDauTruThat() {
        assertEquals("1.020", soBo(1020)); assertEquals("−20", soBo(-20))
        assertEquals("còn 1.020 sao = 1.020 phút chơi", tinhBoSo(1020, 1500, 0, null).cauCon)
    }

    // ---- đếm lùi offline: số máy chủ đưa − phút «Tính phút» đã chơi tại máy ----
    private fun vn(gio: String) = Instant.parse("2026-12-01T${gio}:00+07:00")
    private val daCai = listOf(GoiCai("com.google.android.youtube", false))
    private val goc = ChinhSach(
        tz = "Asia/Ho_Chi_Minh", ngu = Khung("00:00", "00:00"),
        giaiTri = listOf(MucChung("com.google.android.youtube", "app")), cheDo = "theo_danh_sach",
    )
    private fun quyet(cs: ChinhSach, daChoiTaiCho: Int) =
        quyetDinh(cs, vn("19:30"), daChoiTaiCho, daCai, null, phutLucNhip = 0, ngayNhip = "2026-12-01")

    @Test fun demLuiOffline_49Sao_gioiHanNgay38_choi5Phut() {
        val gh = GioiHan(true, 38, null, null, null, null, ngayPhut = 45)
        val cs = goc.copy(sao = Sao(sao = 49, no = 0, phutCon = 38, hetSao = false, saoTieuDuoc = 49), gioiHan = gh)
        val d0 = quyet(cs, 0)
        assertEquals("Còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi).", d0.cauCon)
        val d5 = quyet(cs, 5)
        assertEquals("Còn 44 sao · hôm nay chơi được 33 phút (theo giới hạn giờ chơi).", d5.cauCon)
        assertEquals(44, d5.bo!!.sao); assertEquals(33, d5.bo!!.phutChoiDuoc); assertEquals(33, d5.conPhut)
        // HienThi mang đúng hai số khác nhau tới màn
        val h = HienThi.doc(HienThi.tu(d5, 0, emptyList(), 0L, false, null).json())!!
        assertEquals(44, h.saoKhaDung); assertEquals(33, h.phutChoiDuoc)
        assertEquals("hôm nay chơi được 33 phút (theo giới hạn giờ chơi)", h.cauPhut)
    }

    @Test fun demLuiOffline_coSoMayChu_d0DungNguyenVan_d5TinhLai() {
        val so = tinhBoSo(49, 0, 7, GioiHanSo(true, 38.0, 38.0, null, 45.0))
        val cs = goc.copy(sao = Sao(sao = 49, no = 0, phutCon = 38, hetSao = false, saoTieuDuoc = 49, so = so),
            gioiHan = GioiHan(true, 38, null, null, null, null, ngayPhut = 45))
        assertEquals("Còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi).", quyet(cs, 0).cauCon)
        val q = quyet(cs, 5)
        assertEquals("Còn 44 sao · hôm nay chơi được 33 phút (theo giới hạn giờ chơi).", q.cauCon)
        assertEquals(12, q.bo!!.daChoi)
    }

    @Test fun docSaoDocKhoiSo_vaMayChuCuKhongCoSo() {
        val c = docChinhSach(JSONObject("""{"sao":{"sao":49,"no":0,"phutCon":38,"hetSao":false,"saoTieuDuoc":49,
            "so":{"sao":49,"no":0,"saoVayChuaTieu":0,"daChoi":7,"saoTru":7,"phutChoiDuoc":38,"saoBiGiu":11,"lyDo":"gioi_han_ngay","gioiHanNgay":45,"conNgay":38,
                  "hetSao":false,"choiDuoc":true,"cau":{"sao":"49 sao","phut":"hôm nay chơi được 38 phút (theo giới hạn giờ chơi)",
                  "con":"còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)","daChoi":"Hôm nay đã chơi 7 phút · −7 sao","no":null}}}}"""))
        val so = c.sao!!.so; assertNotNull(so)
        assertEquals(49, so!!.sao); assertEquals(38, so.phutChoiDuoc); assertEquals(LyDoSo.GIOI_HAN_NGAY, so.lyDo); assertNull(so.cauNo)
        assertNull(docChinhSach(JSONObject("""{"sao":{"sao":30,"no":0,"phutCon":30}}""")).sao!!.so)
    }

    @Test fun catGoiBe_boSoCu_khongConNguyenVan() {
        val goc = JSONObject("""{"chinhSach":{"sao":{"sao":49,"no":0,"phutCon":38,"saoTieuDuoc":49,"so":{"sao":49,"phutChoiDuoc":38,"cau":{}}}}}""")
        val moi = JSONObject(catGoiBe(goc, 5, Instant.parse("2026-12-01T12:00:00Z")))
        val s = moi.getJSONObject("chinhSach").getJSONObject("sao")
        assertEquals(44, s.getInt("saoTieuDuoc")); assertTrue(!s.has("so"))
    }
}
