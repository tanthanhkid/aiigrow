package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** #1136 «Con nghĩ còn nhiệm vụ nào con chưa làm không?» — phần thuần. */
class HoiNhiemVuTest {
    private val phut = 60_000L

    @Test fun demChuKhopMayChuNfcVaDauCau() {
        assertEquals(0, demChu(". . . . ."))                                   // dấu câu không là chữ
        assertEquals(0, demChu("!!! ??? ... --- :)"))
        assertEquals(5, demChu("Bài tập Toán, trang 25."))
        assertEquals(2, demChu("Toán,Văn"))                                     // dính dấu phẩy vẫn 2 chữ
        // tiếng Việt gõ dạng tổ hợp (NFD: chữ + dấu rời) đếm như dạng dựng sẵn (NFC)
        val nfd = java.text.Normalizer.normalize("Học thuộc bài Tiếng Việt", java.text.Normalizer.Form.NFD)
        assertEquals(5, demChu(nfd))
        assertEquals(5, demChu("Học thuộc bài Tiếng Việt"))
        assertFalse(duChu("a . b . c . d"))
    }

    @Test fun loiGuiTraLoi409KhacConThiGiu() {
        assertFalse(boTraLoiKhiLoi(409, "khac_con"))   // bé khác đang dùng máy ⇒ giữ, gửi sau
        assertTrue(boTraLoiKhiLoi(409, "chua_chon_con"))
        assertTrue(boTraLoiKhiLoi(400, "noi_dung_ngan"))
        assertTrue(boTraLoiKhiLoi(404, "khong_thay"))
        assertFalse(boTraLoiKhiLoi(500, "loi"))
        assertFalse(boTraLoiKhiLoi(429, "cham_lai"))
    }

    @Test fun demChuTheoKhoangTrang() {
        assertEquals(0, demChu(""))
        assertEquals(0, demChu("   \n\t "))
        assertEquals(0, demChu(null))
        assertEquals(1, demChu("Toán"))
        assertEquals(4, demChu("  Bài tập   Toán\ntrang "))
        assertEquals(5, demChu("Bài tập Toán trang 25"))
    }

    @Test fun buoc1DuNamChuThiCoViec() {
        assertEquals(LuaChonHoi.CO_VIEC, ketQuaBuoc1("Bài tập Toán trang 25"))
        assertEquals(LuaChonHoi.CO_VIEC, ketQuaBuoc1("Bài tập Toán trang 25, học thuộc bài Tiếng Việt"))
        assertNull(ketQuaBuoc1(""))                  // để trống ⇒ bước 2
        assertNull(ketQuaBuoc1("không có gì"))       // 3 chữ ⇒ bước 2
        assertNull(ketQuaBuoc1("Bài tập Toán trang")) // 4 chữ ⇒ bước 2
        assertFalse(duChu("a b c d"))
        assertTrue(duChu("a b c d e"))
    }

    @Test fun maLuaChonDungHopDong() {
        assertEquals(listOf("co_viec", "chac_khong", "lam_tren_may", "de_sau"), LuaChonHoi.values().map { it.ma })
    }

    @Test fun chuGiaoDienDungHopDong() {
        assertEquals("Con nghĩ còn nhiệm vụ nào con chưa làm không?", HOI_TIEU_DE_1)
        assertEquals("Con chắc là không còn nhiệm vụ nào ở trường chứ?", HOI_TIEU_DE_2)
        assertEquals("Có, con chắc", HOI_NUT_CHAC)
        assertEquals("Có, con làm trên máy", HOI_NUT_TREN_MAY)
        assertEquals("Thôi, để con hoàn thành trước đã", HOI_NUT_DE_SAU)
        assertEquals("Xong", HOI_NUT_XONG)
    }

    @Test fun docCongTac() {
        assertTrue(docHoiNhiemVu(JSONObject().put("hoiNhiemVu", true)))
        assertFalse(docHoiNhiemVu(JSONObject().put("hoiNhiemVu", false)))
        assertFalse(docHoiNhiemVu(JSONObject()))                          // máy chủ cũ ⇒ không hỏi
        assertFalse(docHoiNhiemVu(JSONObject().put("hoiNhiemVu", "true"))) // chỉ bool true
        assertFalse(docHoiNhiemVu(JSONObject().put("hoiNhiemVu", JSONObject.NULL)))
        assertTrue(docHoiNhiemVu("""{"chinhSach":{},"hoiNhiemVu":true}"""))
        assertFalse(docHoiNhiemVu("hỏng"))
        assertFalse(docHoiNhiemVu(null as String?))
    }

    @Test fun congTacNhoTheoBe() {
        var j = ghiHoiTheoBe(null, "be1", true, 100)
        j = ghiHoiTheoBe(j, "be2", false, 200)
        assertEquals(CongTacHoi(true, 100), hoiTheoBe(j, "be1"))
        assertEquals(CongTacHoi(false, 200), hoiTheoBe(j, "be2"))
        assertEquals(CongTacHoi(false, 0), hoiTheoBe(j, "be3"))      // chưa biết ⇒ không hỏi
        j = ghiHoiTheoBe(j, "be1", false, 300)                       // Ba Mẹ tắt ⇒ ghi đè
        assertEquals(CongTacHoi(false, 300), hoiTheoBe(j, "be1"))
        j = ghiHoiTheoBe(j, null, true, 400)                         // máy chủ cũ / không rõ bé
        assertEquals(CongTacHoi(true, 400), hoiTheoBe(j, null))
        assertEquals(CongTacHoi(true, 400), hoiTheoBe(j, ""))
        assertEquals(CongTacHoi(false, 0), hoiTheoBe("hỏng", "be1"))
        assertEquals(CongTacHoi(false, 0), hoiTheoBe(null, "be1"))
    }

    @Test fun luotChoGhiDoc() {
        val h = HoiCho(123L, SuKienHoi.DANG_NHAP, "be1")
        assertEquals(h, HoiCho.doc(h.json()))
        val k = HoiCho(5L, SuKienHoi.KHOI_DONG)
        assertEquals(k, HoiCho.doc(k.json()))
        assertNull(HoiCho.doc("{}"))
        assertNull(HoiCho.doc(null))
    }

    @Test fun moKhoaBaMuoiPhut() {
        assertFalse(moKhoaCanHoi(0, 100 * phut))                    // không biết lúc tắt ⇒ không hỏi
        assertFalse(moKhoaCanHoi(10 * phut, 39 * phut))             // 29 phút
        assertTrue(moKhoaCanHoi(10 * phut, 40 * phut))              // đúng 30 phút
        assertTrue(moKhoaCanHoi(10 * phut, 300 * phut))
        assertEquals(30 * phut, HOI_SAU_KHOA_MS)
    }

    @Test fun xetLuotHoi() {
        val cho = HoiCho(1_000_000L, SuKienHoi.KHOI_DONG)
        val sau = cho.luc + 1
        val bat = CongTacHoi(true, sau)
        val tat = CongTacHoi(false, sau)
        // không có lượt
        assertEquals(XetHoi.BO, xetHoi(null, Cong.CON, bat, false, sau))
        // Ba Mẹ đang dùng ⇒ không hỏi
        assertEquals(XetHoi.BO, xetHoi(cho, Cong.BA_ME, bat, false, sau))
        // chưa có bé (màn chọn tên) ⇒ chờ bé đăng nhập
        assertEquals(XetHoi.CHO, xetHoi(cho, Cong.CHON_TEN, bat, false, sau))
        // màn còn khoá ⇒ chờ
        assertEquals(XetHoi.CHO, xetHoi(cho, Cong.CON, bat, true, sau))
        // đã nhận công tắc của bé sau sự kiện ⇒ theo công tắc
        assertEquals(XetHoi.HIEN, xetHoi(cho, Cong.CON, bat, false, sau))
        assertEquals(XetHoi.BO, xetHoi(cho, Cong.CON, tat, false, sau))
        // máy chủ cũ (không cổng PIN) như bé đang dùng
        assertEquals(XetHoi.HIEN, xetHoi(cho, Cong.MO, bat, false, sau))
        // công tắc nhớ cũ hơn sự kiện ⇒ chờ nhịp mới tối đa HOI_CHO_NHIP_MS, rồi theo giá trị nhớ (mất mạng)
        val cu = CongTacHoi(true, cho.luc - 1)
        assertEquals(XetHoi.CHO, xetHoi(cho, Cong.CON, cu, false, cho.luc + 5_000))
        assertEquals(XetHoi.HIEN, xetHoi(cho, Cong.CON, cu, false, cho.luc + HOI_CHO_NHIP_MS))
        assertEquals(XetHoi.BO, xetHoi(cho, Cong.CON, CongTacHoi(false, cho.luc - 1), false, cho.luc + HOI_CHO_NHIP_MS))
        // bé mới chưa từng có nhịp trên máy: chờ, mất mạng quá hạn ⇒ không hỏi
        assertEquals(XetHoi.CHO, xetHoi(cho, Cong.CON, CongTacHoi(false, 0), false, sau))
        assertEquals(XetHoi.BO, xetHoi(cho, Cong.CON, CongTacHoi(false, 0), false, cho.luc + HOI_CHO_NHIP_MS))
    }

    @Test fun thanGuiLuonKemConDaTraLoi() {
        val t = TraLoiHoi("ma-1", LuaChonHoi.CO_VIEC, "  Bài tập Toán trang 25  ", "2026-12-11T01:02:03Z", "be1")
        val a = thanHoiNhiemVu(t, "be1")
        assertEquals("co_viec", a.getString("luaChon"))
        assertEquals("Bài tập Toán trang 25", a.getString("noiDung"))
        assertEquals("2026-12-11T01:02:03Z", a.getString("luc"))
        assertEquals("ma-1", a.getString("ma"))
        assertEquals("be1", a.getString("con"))                       // luôn kèm bé đã trả lời (máy chủ ghi đúng bé)
        assertEquals("be1", thanHoiNhiemVu(t, null).getString("con"))  // bé đã đăng xuất
        assertEquals("be1", thanHoiNhiemVu(t, "be2").getString("con")) // đã đổi bé
        assertFalse(thanHoiNhiemVu(t.copy(con = null), null).has("con"))
        val dai = thanHoiNhiemVu(t.copy(noiDung = "a".repeat(5000)), "be1")
        assertEquals(HOI_NOI_DUNG_DAI, dai.getString("noiDung").length)
        // để trống vẫn gửi noiDung rỗng
        assertEquals("", thanHoiNhiemVu(t.copy(luaChon = LuaChonHoi.DE_SAU, noiDung = ""), "be1").getString("noiDung"))
    }

    @Test fun hangDoiGuiBu() {
        val a = TraLoiHoi("a", LuaChonHoi.CHAC_KHONG, "", "2026-12-11T01:00:00Z", "be1")
        val b = TraLoiHoi("b", LuaChonHoi.LAM_TREN_MAY, "abc", "2026-12-11T02:00:00Z", null)
        var ds = themHangDoiHoi(emptyList(), a)
        ds = themHangDoiHoi(ds, b)
        assertEquals(listOf(a, b), docHangDoiHoi(hangDoiHoiJson(ds)))
        assertEquals(2, themHangDoiHoi(ds, a.copy(noiDung = "x")).size)   // trùng mã ⇒ thay
        assertEquals(listOf(b), boHangDoiHoi(ds, "a"))
        var nhieu = emptyList<TraLoiHoi>()
        repeat(HOI_GIU_TOI_DA + 5) { nhieu = themHangDoiHoi(nhieu, a.copy(ma = "m$it")) }
        assertEquals(HOI_GIU_TOI_DA, nhieu.size)
        assertEquals("m5", nhieu.first().ma)                                   // bỏ mục cũ nhất
        assertTrue(docHangDoiHoi("hỏng").isEmpty())
        assertTrue(docHangDoiHoi("""[{"ma":"x","luaChon":"la"}]""").isEmpty())   // mục hỏng bỏ qua
    }
}
