package vn.aiilab.aiigrow.maycon.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** #1093: mã Ba Mẹ ⇒ hai lựa chọn; mất mạng không mở theo số phút của mã. Mốc giờ truyền vào (không đồng hồ thật). */
class MaBaMeTest {
    private val t = 1_761_400_000_000L

    @Test fun phut_chiNhan1Den720() {
        assertEquals(30, docPhutBaMe("30")); assertEquals(1, docPhutBaMe(" 1 ")); assertEquals(720, docPhutBaMe("720"))
        assertNull(docPhutBaMe("0")); assertNull(docPhutBaMe("721")); assertNull(docPhutBaMe("")); assertNull(docPhutBaMe(null))
        assertNull(docPhutBaMe("3a")); assertNull(docPhutBaMe("-5")); assertNull(docPhutBaMe("99999999999"))
    }

    @Test fun hanBaMe_theoLuaChon_khongTheoMa() {
        assertEquals(t + 45 * 60_000L, hanBaMe(t, 45))
        assertEquals(t + 24 * 3600_000L, hanBaMe(t, null))
        // «Đến khi kết thúc» theo CỜ lưu cùng phiên — sau 12 giờ vẫn không hiện «tới HH:mm»
        assertEquals("Ba Mẹ đang dùng máy đến khi kết thúc phiên · không trừ giờ của con", cauBaMeDung(hanBaMe(t, null), true) { "x" })
        assertEquals("Ba Mẹ đang dùng máy tới 10:30 · không trừ giờ của con", cauBaMeDung(hanBaMe(t, 30), false) { "10:30" })
    }

    @Test fun ve_hetSau10Phut() {
        val v = VeBaMe.mayChu("abc", 600, t)
        assertFalse(v.taiMay); assertTrue(v.conHan(t + 599_999)); assertFalse(v.conHan(t + 600_000))
        val o = VeBaMe.taiMay(t)
        assertTrue(o.taiMay); assertTrue(o.conHan(t + 1)); assertFalse(o.conHan(t + VE_BA_ME_MS))
        assertEquals(t + VE_BA_ME_MS, VeBaMe.mayChu("abc", 0, t).het)   // máy chủ thiếu hetGiay ⇒ 10 phút
    }

    @Test fun cauLoi() {
        assertEquals("Mã chưa đúng · còn 3 lần thử", cauLoiMaBaMe("ma_sai", 3, 0))
        assertEquals("Nhập sai nhiều lần — thử lại sau 10 phút.", cauLoiMaBaMe("ma_tam_khoa", 0, 600))
        assertEquals(CAU_VE_HET, cauLoiMaBaMe("ve_sai", 0, 0))
        assertTrue(cauLoiMaBaMe("ma_da_dung", 0, 0)!!.contains("đã dùng"))
        assertNull(cauLoiMaBaMe("khac", 0, 0))
    }

    @Test fun suKienMoOffline_theoLuaChonBaMe() {
        val a = chiTietBaMeMoOffline("Pixel", null, t)
        assertEquals("1", a["baMe"]); assertEquals("1", a["denKhiKetThuc"]); assertNull(a["phut"])
        val b = chiTietBaMeMoOffline("Pixel", 20, t + 20 * 60_000L)
        assertEquals(20, b["phut"]); assertNull(b["denKhiKetThuc"])
    }

    @Test fun maOffline_baMeXacThuc_nhanMoiBienThe_khongMoCuaSoCon() {
        // mã 30 phút vẫn xác thực được (biến thể nào cũng nhận); một mã một lượt
        val bm = "abcDEF_123-xyz"
        val ma30 = MaOffline.maPhut(bm, 30, t)
        val (kq, st) = MoTamOffline().thu(bm, ma30, t)
        assertEquals(KetQuaMoOffline.DA_MO, kq)
        // luồng Ba Mẹ đóng cửa sổ ngay (moDen = now) ⇒ máy KHÔNG mở theo 30 phút của mã
        val sau = st.copy(moDen = t)
        assertFalse(sau.dangMo(t + 60_000))
        assertEquals(KetQuaMoOffline.DA_DUNG, sau.thu(bm, ma30, t + 60_000).first)
    }

    @Test fun goMayCho_luuDoc_vaKhiNaoBo() {
        val g = GoMayCho("tok", "https://x", t)
        assertEquals(g, GoMayCho.doc(g.json()))
        assertEquals(3, GoMayCho.doc(g.copy(loi = 3).json())!!.loi)
        assertNull(GoMayCho.doc(null)); assertNull(GoMayCho.doc("{}")); assertNull(GoMayCho.doc("hỏng"))
        assertTrue(boGoMayCho(null))          // 2xx
        assertTrue(boGoMayCho(401))           // máy chủ đã xoá máy
        assertFalse(boGoMayCho(503)); assertFalse(boGoMayCho(429)); assertFalse(boGoMayCho(408))
    }
}

class MaBaMeCauTest {
    @Test fun cauOffline_khongNoiSoPhut() {
        val t = 1_761_400_000_000L
        assertEquals("Mã đúng rồi.", cauMaBaMeOffline(KetQuaMoOffline.DA_MO, MoTamOffline(), t))
        assertEquals("Mã chưa đúng. Còn 4 lần thử.", cauMaBaMeOffline(KetQuaMoOffline.SAI, MoTamOffline(saiLuc = listOf(t)), t))
        val cho = MoTamOffline(saiLuc = List(5) { t - it })
        assertEquals("Nhập sai nhiều lần — thử lại sau 10 phút.", cauMaBaMeOffline(KetQuaMoOffline.CHO_THU_LAI, cho, t))
    }
}

class GiuBaMeCucBoTest {
    private val t = 1_761_400_000_000L
    private val den = t + 60 * 60_000L

    @Test fun mayChuChiBietMayTrong_giuPhienTaiMay() {
        assertTrue(giuBaMeCucBo(den, NguoiDung(LoaiNguoiDung.CHUA), false, false, t))
        assertTrue(giuBaMeCucBo(den, null, false, false, t))
    }

    @Test fun mayChuBaoKhac_hoacHetHan_boPhienTaiMay() {
        assertFalse(giuBaMeCucBo(den, NguoiDung(LoaiNguoiDung.CON, "be1", "An", true), false, false, t))
        assertFalse(giuBaMeCucBo(den, NguoiDung(LoaiNguoiDung.BA_ME, baMeDen = den), false, false, t))
        assertFalse(giuBaMeCucBo(den, NguoiDung(LoaiNguoiDung.CHUA), false, false, den))
    }

    @Test fun khoaNgay_chiBoKhiLaLanBamMoiSauLucMo() {
        val chua = NguoiDung(LoaiNguoiDung.CHUA)
        // lúc mở máy đang «Khoá ngay» (Ba Mẹ dùng mã chính vì khoá) ⇒ có mạng lại, khoá cũ còn ⇒ giữ
        var lucMo = true
        assertTrue(giuBaMeCucBo(den, chua, true, lucMo, t))
        lucMo = khoaLucMoSau(lucMo, true); assertTrue(lucMo)
        // Ba Mẹ mở khoá từ xa ⇒ cờ bỏ; sau đó «Khoá ngay» lần nữa = lần bấm mới ⇒ bỏ phiên
        lucMo = khoaLucMoSau(lucMo, false); assertFalse(lucMo)
        assertTrue(giuBaMeCucBo(den, chua, false, lucMo, t))
        assertFalse(giuBaMeCucBo(den, chua, true, lucMo, t))
        // lúc mở KHÔNG khoá ⇒ «Khoá ngay» sau đó ⇒ bỏ ngay
        assertFalse(giuBaMeCucBo(den, chua, true, false, t))
    }
}

class LenhGoTest {
    @Test fun luuDoc_vaViecBaoBu() {
        val a = LenhGo(true, "tok", "https://x")
        assertEquals(a, LenhGo.doc(a.json()))
        assertEquals(GoMayCho("tok", "https://x", 5), a.goMayCho(5))
        assertNull(LenhGo(false, "tok", "https://x").goMayCho(5))   // máy chủ đã biết ⇒ không báo bù
        assertNull(LenhGo(true, null, "https://x").goMayCho(5))
        assertEquals(LenhGo(false, null, "m"), LenhGo.doc(LenhGo(false, null, "m").json()))
        assertNull(LenhGo.doc(null)); assertNull(LenhGo.doc("hỏng"))
    }
}
