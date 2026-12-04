package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.ZonedDateTime

/** #980: «Thông tin máy», «Khoá tới HH:MM», giờ tin nhắn có ngày — theo giờ gia đình, mốc giờ truyền vào (không đồng hồ thật). Cùng ca với agent-mac HienThi979Tests. */
class HienThi980Test {
    private val vn: ZoneId = ZoneOffset.ofHours(7)
    private fun vn7(y: Int, mo: Int, d: Int, h: Int, mi: Int): Instant = ZonedDateTime.of(y, mo, d, h, mi, 0, 0, vn).toInstant()
    private fun utc(y: Int, mo: Int, d: Int, h: Int, mi: Int): Instant = ZonedDateTime.of(y, mo, d, h, mi, 0, 0, ZoneOffset.UTC).toInstant()
    private val nay = vn7(2026, 12, 4, 21, 0)

    @Test fun tin_homNay_homQua_cuHon_khacNam() {
        assertEquals("20:15", GioHienThi.tin(vn7(2026, 12, 4, 20, 15), nay, vn))
        assertEquals("00:05", GioHienThi.tin(vn7(2026, 12, 4, 0, 5), nay, vn))
        assertEquals("Hôm qua 20:15", GioHienThi.tin(vn7(2026, 12, 3, 20, 15), nay, vn))
        assertEquals("02/12 08:30", GioHienThi.tin(vn7(2026, 12, 2, 8, 30), nay, vn))
        assertEquals("30/12/2025 08:30", GioHienThi.tin(vn7(2025, 12, 30, 8, 30), nay, vn))
        // sang năm mới / qua tháng: hôm qua vẫn là «Hôm qua»
        assertEquals("Hôm qua 23:50", GioHienThi.tin(vn7(2026, 12, 31, 23, 50), vn7(2027, 1, 1, 8, 0), vn))
        assertEquals("Hôm qua 07:00", GioHienThi.tin(vn7(2026, 11, 30, 7, 0), vn7(2026, 12, 1, 8, 0), vn))
    }

    @Test fun tin_theoGioGiaDinh_vaChuoiIso() {
        // 17:30 UTC ngày 3/12 = 00:30 ngày 4/12 giờ gia đình ⇒ «hôm nay»
        assertEquals("00:30", GioHienThi.tin(utc(2026, 12, 3, 17, 30), nay, vn))
        assertEquals("00:30", GioHienThi.tin("2026-12-03T17:30:00.000Z", nay, GioHienThi.mui("Asia/Ho_Chi_Minh")))
        assertEquals("Hôm qua 20:15", GioHienThi.tin("2026-12-03T13:15:00Z", nay, GioHienThi.mui("Asia/Ho_Chi_Minh")))
        assertNull(GioHienThi.tin("", nay, vn))
        assertNull(GioHienThi.tin("null", nay, vn))
        assertNull(GioHienThi.tin("khong-phai-gio", nay, vn))
        assertEquals(ZoneId.of("Asia/Ho_Chi_Minh"), GioHienThi.mui(" Asia/Ho_Chi_Minh "))
        assertEquals(ZoneId.systemDefault(), GioHienThi.mui("Khong/Co"))
        assertEquals(ZoneId.systemDefault(), GioHienThi.mui(null))
    }

    @Test fun khoaToi_cungNgay_sangMai_ngayMai_xaHon_khongHan() {
        assertEquals("Khoá tới 22:30", GioHienThi.khoaToi(vn7(2026, 12, 4, 22, 30), true, nay, vn))
        assertEquals("Khoá tới 06:30 sáng mai", GioHienThi.khoaToi(vn7(2026, 12, 5, 6, 30), true, nay, vn))
        assertEquals("Khoá tới 14:00 ngày mai", GioHienThi.khoaToi(vn7(2026, 12, 5, 14, 0), true, nay, vn))
        assertEquals("Khoá tới 07/12 06:30", GioHienThi.khoaToi(vn7(2026, 12, 7, 6, 30), true, nay, vn))
        assertEquals("Khoá tới 02/01/2027 06:30", GioHienThi.khoaToi(vn7(2027, 1, 2, 6, 30), true, nay, vn))
        assertEquals("Khoá tới khi Ba Mẹ mở", GioHienThi.khoaToi(null, true, nay, vn))
        // 23:30 UTC 4/12 = 06:30 5/12 giờ gia đình ⇒ sáng mai
        assertEquals("Khoá tới 06:30 sáng mai", GioHienThi.khoaToi(utc(2026, 12, 4, 23, 30), true, nay, vn))
    }

    @Test fun khoaToi_khongBietHan_hoacHanDaQua_khongGhi() {
        assertNull(GioHienThi.khoaToi(null, false, nay, vn))                          // máy chủ cũ không gửi trường
        assertNull(GioHienThi.khoaToi(vn7(2026, 12, 5, 6, 30), false, nay, vn))
        assertNull(GioHienThi.khoaToi(vn7(2026, 12, 4, 20, 0), true, nay, vn))        // hạn đã qua (chưa nhịp lại)
        assertNull(GioHienThi.khoaToi(nay, true, nay, vn))
    }

    @Test fun docChinhSach_khoaHetLuc_tenMay() {
        val coHan = docChinhSach(JSONObject("""{"khoaNgay":true,"khoaHetLuc":"2026-12-04T23:30:00.000Z","tz":"Asia/Ho_Chi_Minh","may":{"id":"m1","ten":" Máy tính bảng của Na "}}"""))
        assertTrue(coHan.bietHanKhoa)
        assertEquals(utc(2026, 12, 4, 23, 30), coHan.khoaHetLuc)
        assertEquals("Máy tính bảng của Na", coHan.tenMay)
        val khongHan = docChinhSach(JSONObject("""{"khoaNgay":true,"khoaHetLuc":null}"""))
        assertTrue(khongHan.bietHanKhoa); assertNull(khongHan.khoaHetLuc)
        val cu = docChinhSach(JSONObject("""{"khoaNgay":true}"""))         // máy chủ cũ
        assertFalse(cu.bietHanKhoa); assertNull(cu.khoaHetLuc); assertNull(cu.tenMay)
        val sai = docChinhSach(JSONObject("""{"khoaNgay":true,"khoaHetLuc":"sai"}"""))
        assertFalse(sai.bietHanKhoa)
    }

    @Test fun thongTinMay_baDong() {
        val d = ThongTinMay.dong("0.1.42", "Máy của Na", "Na", null)
        assertEquals(listOf("Bản app: 0.1.42", "Tên máy: Máy của Na", "Đang dùng: Na"), d.map { it.chu })
        assertEquals("Ba Mẹ", ThongTinMay.dong("0.1.42", "M", "Na", "ba_me")[2].giaTri)
        assertEquals("Chưa có bé nào", ThongTinMay.dong("0.1.42", "M", "Na", "chua")[2].giaTri)   // máy chung chưa ai đăng nhập: không lấy tên lượt trước
        val trong = ThongTinMay.dong(" ", null, "  ", null)
        assertEquals(listOf("—", "Máy này", "Chưa có bé nào"), trong.map { it.giaTri })
    }
}
