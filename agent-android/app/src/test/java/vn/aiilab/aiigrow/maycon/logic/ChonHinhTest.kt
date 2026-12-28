package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ChonHinhTest {
    @Test fun chonHaiHinh_mayTraCaDataLanClip_nhanDuHai() {
        assertEquals(listOf("content://a/1", "content://a/2"), gopHinhChon(null, listOf("content://a/1", "content://a/2"), "content://a/1"))
        assertEquals(listOf("content://a/1", "content://a/2"), gopHinhChon(null, listOf("content://a/1", "content://a/2"), null))
        assertEquals(listOf("content://a/2", "content://a/1"), gopHinhChon(null, listOf("content://a/2"), "content://a/1"))
        assertEquals(listOf("content://a/1"), gopHinhChon(null, emptyList(), "content://a/1"))
        assertTrue(gopHinhChon(null, listOf(null), null).isEmpty())
    }

    @Test fun chup_dungTepCuaMinh_khongNhanTepRieng() {
        assertEquals(listOf("content://t/chup.jpg"), gopHinhChon("content://t/chup.jpg", listOf("content://a/1"), "content://a/1"))
        assertTrue(gopHinhChon(null, listOf("file:///data/data/vn.aiilab.aiigrow.con/shared_prefs/aiigrow_con.xml"), "http://x/y").isEmpty())
    }

    @Test fun nhanRaHeic() {
        fun dau(hieu: String) = byteArrayOf(0, 0, 0, 24) + "ftyp$hieu".toByteArray(Charsets.ISO_8859_1)
        assertTrue(laHeic(dau("heic"))); assertTrue(laHeic(dau("mif1")))
        assertFalse(laHeic(dau("avif"))); assertFalse(laHeic(dau("isom")))
        assertFalse(laHeic(byteArrayOf(-1, -40, -1, -32, 0, 16, 74, 70, 73, 70, 0, 1))); assertFalse(laHeic(ByteArray(3)))
    }

    @Test fun moLaiDungTrang_boPhienCu() {
        val goc = "https://aiigrow.aiilab.vn"
        assertEquals("/tre/chup/l1?kh=k1&viec=v1", duongMoLai("$goc/tre/chup/l1?kh=k1&phien=abc&viec=v1", goc))
        assertEquals("/tre/ke-hoach", duongMoLai("$goc/tre/ke-hoach?phien=abc", "$goc/"))
        assertNull(duongMoLai("$goc/khac", goc)); assertNull(duongMoLai("https://youtube.com/tre/nha", goc))
        assertNull(duongMoLai("about:blank", goc)); assertNull(duongMoLai(null, goc))
    }

    @Test fun duongHinhVaMaTrang() {
        assertEquals(2, soHinhChoTu("/tre/hinh-tu-may/2"))
        for (d in listOf("/tre/hinh-tu-may/", "/tre/hinh-tu-may/../x", "/tre/hinh-tu-may/-1", "/tre/nha", null)) assertNull(d, soHinhChoTu(d))
        val js = jsDuaHinh(chup = false, so = 2, dot = 7)
        assertTrue(js.contains("'tre-anh-thu-vien'")); assertTrue(js.contains("['/tre/hinh-tu-may/0','/tre/hinh-tu-may/1']"))
        assertTrue(jsDuaHinh(chup = true, so = 1, dot = 1).contains("getElementById('tre-anh')"))
        // tải hình lỗi phải báo «loi», chỉ báo «xong» sau khi trang đã nhận hình; hỏi lại cùng đợt không đưa hình lần hai
        assertTrue(js.contains(".catch(function(){t.tt='loi'})")); assertTrue(js.indexOf("dispatchEvent") < js.indexOf("t.tt='xong'"))
        assertTrue(js.contains("if(t&&t.dot===7)return t.tt;")); assertFalse(js.contains("return 'xong'"))
    }

    @Test fun jpegRatLon_moiThuNho() {
        assertTrue(canThuNho("image/jpeg", 8160, 6120)); assertTrue(canThuNho("image/jpeg", 3000, 9000))
        assertFalse(canThuNho("image/jpeg", 4000, 3000)); assertFalse(canThuNho("image/jpeg", -1, -1))
        assertFalse(canThuNho("image/png", 8160, 6120)); assertFalse(canThuNho(null, 8160, 6120))
        assertEquals(1, mauThuNho(2560)); assertEquals(2, mauThuNho(2561)); assertEquals(4, mauThuNho(8160))
    }

    @Test fun nutTrenTungViec() {
        fun nut(j: String) = nutKhoe(JSONObject(j))
        assertEquals("Khoe Ba Mẹ", nut("""{"trangThai":"san_sang","dangCho":0,"homNay":0,"bangChung":"anh"}""").chu)
        assertEquals(NutKhoe.KHOE, nut("""{"trangThai":"can_bo_sung","dangCho":1}"""))
        assertEquals("Chờ Ba Mẹ xem", nut("""{"trangThai":"san_sang","dangCho":1,"homNay":1}""").chu)
        assertEquals("bài hôm qua chưa duyệt, hôm nay làm tiếp", NutKhoe.KHOE, nut("""{"trangThai":"san_sang","dangCho":1,"homNay":0}"""))
        assertEquals("còn lượt trong ngày", NutKhoe.KHOE, nut("""{"trangThai":"san_sang","dangCho":1,"homNay":1,"toiDaNgay":3}"""))
        assertEquals("không đặt số lần", NutKhoe.CHO, nut("""{"trangThai":"san_sang","dangCho":1,"homNay":1,"toiDaNgay":null}"""))
        assertEquals(NutKhoe.CHO, nut("""{"trangThai":"du_hom_nay","dangCho":1}""")); assertEquals(NutKhoe.XONG, nut("""{"trangThai":"du_hom_nay","dangCho":0}"""))
        assertEquals(NutKhoe.VAO_HOC, nut("""{"trangThai":"san_sang","bangChung":"tu_dong"}"""))
        assertFalse(NutKhoe.CHO.bamDuoc); assertFalse(NutKhoe.XONG.bamDuoc)
        assertEquals("Chưa làm · +10 sao", dongPhuViec(JSONObject("""{"trangThai":"san_sang","sao":10}""")))
        assertEquals("Ba Mẹ nhờ làm lại · +5 sao", dongPhuViec(JSONObject("""{"trangThai":"can_bo_sung","diem":5}""")))
    }
}
