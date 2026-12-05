package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// #1008: máy dùng chung tự đăng xuất bé — đồng hồ giả (mốc ms truyền vào).
class TuDangXuatTest {
    private val t = 1_764_900_000_000L
    private fun s(giay: Int) = t + giay * 1000L
    private val be1 = BeHoSo("c1", "Bảo Anh", null, true, null, null)
    private val be2 = BeHoSo("c2", "Minh", null, false, null, null)
    private val chung = HoSoMay(listOf(be1, be2), mayRieng = false, dangDung = "c1", baMeDen = null)
    private val rieng = HoSoMay(listOf(be1), mayRieng = true, dangDung = "c1", baMeDen = null)

    /** Một bước với 10 phút, hỏi trước 60 giây, bé c1 đang dùng, màn hình bật. */
    private fun BoDemTuDangXuat.b(now: Long, thaoTac: Long = t, tat: Long? = null, con: String? = "c1", ap: Boolean = true) =
        buoc(now, thaoTac, tat, ap, con, 10, 60)

    @Test fun hoiDungLucNTru1_hetGioDangXuatKhongDung() {
        val d = BoDemTuDangXuat()
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(t).viec)                 // bé vào
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(s(539)).viec)            // 8:59 chưa hỏi
        val h = d.b(s(540))                                                  // 9:00 = N − 1 phút ⇒ hỏi
        assertEquals(ViecTuDangXuat.HOI, h.viec); assertEquals(60, h.conGiay); assertEquals(s(600), h.hanLuc)
        assertTrue(d.dangHoi)
        assertEquals(ViecTuDangXuat.HOI, d.b(s(599)).viec)
        val x = d.b(s(600))
        assertEquals(ViecTuDangXuat.DANG_XUAT, x.viec); assertEquals(LyDoTuDangXuat.KHONG_DUNG, x.lyDo)
        assertEquals("báo một lần", ViecTuDangXuat.KHONG_LAM, d.b(s(700)).viec)
    }

    @Test fun giuLai_demLaiTuDau() {
        val d = BoDemTuDangXuat()
        d.b(t); assertEquals(ViecTuDangXuat.HOI, d.b(s(550)).viec)
        d.giuLai(s(560))
        assertFalse(d.dangHoi)
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(s(600)).viec)            // hạn cũ qua mà không đăng xuất
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(s(560 + 539)).viec)
        assertEquals(ViecTuDangXuat.HOI, d.b(s(560 + 540)).viec)
        assertEquals(ViecTuDangXuat.DANG_XUAT, d.b(s(560 + 600)).viec)
    }

    @Test fun chamManHinh_dongHoi() {
        val d = BoDemTuDangXuat()
        d.b(t); assertEquals(ViecTuDangXuat.HOI, d.b(s(545)).viec)
        assertEquals(ViecTuDangXuat.AN_HOI, d.b(s(550), thaoTac = s(548)).viec)
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(s(560), thaoTac = s(548)).viec)
    }

    @Test fun tatMan60GiayDangXuat_duoi60Giu() {
        val d = BoDemTuDangXuat()
        d.b(t)
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(s(159), thaoTac = s(90), tat = s(100)).viec)   // tắt 59 giây ⇒ giữ
        // bật lại kịp: màn bật, thao tác lúc bật ⇒ vẫn trong phiên
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(s(160), thaoTac = s(160)).viec)
        val x = d.b(s(260), thaoTac = s(190), tat = s(200))                   // tắt liên tục 60 giây
        assertEquals(ViecTuDangXuat.DANG_XUAT, x.viec); assertEquals(LyDoTuDangXuat.KHOA_MAN, x.lyDo)
    }

    @Test fun doiBe_demLai_vaDongHopBeTruoc() {
        val d = BoDemTuDangXuat()
        d.b(t); assertEquals(ViecTuDangXuat.HOI, d.b(s(550)).viec)
        assertEquals(ViecTuDangXuat.AN_HOI, d.b(s(560), con = "c2").viec)
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(s(560 + 539), con = "c2").viec)   // không mượn giờ không thao tác của bé trước
        assertEquals(ViecTuDangXuat.HOI, d.b(s(560 + 540), con = "c2").viec)
    }

    @Test fun khongAp_dongHop_vaDatLai() {
        val d = BoDemTuDangXuat()
        d.b(t); d.b(s(550))
        assertEquals(ViecTuDangXuat.AN_HOI, d.b(s(555), ap = false).viec)   // Ba Mẹ vào / bé tự đăng xuất
        assertEquals(ViecTuDangXuat.KHONG_LAM, d.b(s(5000), ap = false).viec)
        assertEquals("bé vào lại ⇒ đếm từ lúc vào", ViecTuDangXuat.KHONG_LAM, d.b(s(6000)).viec)
        d.moLai(s(6000))
        assertEquals(ViecTuDangXuat.DANG_XUAT, d.b(s(6600)).viec)
    }

    @Test fun apDung_mayRieng_baMe_chuaAi() {
        assertTrue(laMayChung(chung)); assertFalse(laMayChung(rieng)); assertFalse(laMayChung(null))
        assertFalse("một bé (không cờ máy riêng) vẫn không áp", laMayChung(chung.copy(con = listOf(be1))))
        val ch = docTuDangXuat(JSONObject("""{"tuDangXuat":{"phut":15,"hoiTruocGiay":60}}"""))
        assertEquals(15, phutTuDangXuat(true, ch))
        assertEquals("máy riêng", 0, phutTuDangXuat(false, ch))
        assertTrue(apTuDangXuat(Cong.CON, "c1", 15))
        assertFalse("Ba Mẹ đang dùng", apTuDangXuat(Cong.BA_ME, null, 15))
        assertFalse("chưa ai", apTuDangXuat(Cong.CHON_TEN, null, 15))
        assertFalse("máy chủ cũ không cổng PIN", apTuDangXuat(Cong.MO, "c1", 15))
        assertFalse("tắt", apTuDangXuat(Cong.CON, "c1", 0))
    }

    @Test fun docCauHinh_mayChuCuMacDinh10_nullTat() {
        val cu = docTuDangXuat(JSONObject("""{"con":[]}"""))
        assertFalse(cu.coTruong)
        assertEquals("máy chủ cũ ⇒ 10", 10, phutTuDangXuat(true, cu))
        val tat = docTuDangXuat(JSONObject("""{"tuDangXuat":null}"""))
        assertTrue(tat.coTruong); assertNull(tat.phut)
        assertEquals("null ⇒ tắt", 0, phutTuDangXuat(true, tat))
        assertEquals("chưa có hồ sơ ⇒ tắt", 0, phutTuDangXuat(true, docTuDangXuat(null)))
        assertEquals(0, phutTuDangXuat(true, docTuDangXuat(JSONObject("""{"tuDangXuat":{"phut":0}}"""))))
        assertEquals(24 * 60, phutTuDangXuat(true, docTuDangXuat(JSONObject("""{"tuDangXuat":{"phut":99999}}"""))))
        val ch5 = docTuDangXuat(JSONObject("""{"tuDangXuat":{"phut":5}}"""))
        assertEquals(60, hoiGiayTuDangXuat(5, ch5))
        assertEquals("hạn 1 phút ⇒ hỏi 30 giây trước", 30, hoiGiayTuDangXuat(1, ch5))
        assertEquals(0, hoiGiayTuDangXuat(5, docTuDangXuat(JSONObject("""{"tuDangXuat":{"phut":5,"hoiTruocGiay":0}}"""))))
    }

    @Test fun chuDemNguoc() {
        assertEquals("Tự đăng xuất sau 0:59", TuDangXuatChu.demNguoc(59))
        assertEquals("Tự đăng xuất sau 1:00", TuDangXuatChu.demNguoc(60))
        assertEquals("Tự đăng xuất sau 0:00", TuDangXuatChu.demNguoc(-3))
    }

    @Test fun viecCho_mangLyDoToiDangXuat() {
        val roi = viecSauRoi(ViecCho("vao", "c1", "4821", t), t + 1, LyDoTuDangXuat.KHOA_MAN)
        assertEquals("roi", roi.loai); assertEquals(LyDoTuDangXuat.KHOA_MAN, roi.lyDo)
        assertEquals("giữ qua Kho (mất mạng ⇒ gửi sau)", roi, ViecCho.doc(roi.json()))
        assertNull("bé tự bấm Đăng xuất ⇒ không lyDo", viecSauRoi(null, t).lyDo)
        assertNull("lyDo lạ ⇒ bỏ", viecSauRoi(null, t, "linh_tinh").lyDo)
        assertNull("bản cũ trong Kho (không lyDo) vẫn đọc được", ViecCho.doc("""{"loai":"roi","luc":5}""")!!.lyDo)
    }
}
