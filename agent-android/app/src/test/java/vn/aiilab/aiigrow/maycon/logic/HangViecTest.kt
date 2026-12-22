package vn.aiilab.aiigrow.maycon.logic

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** #1420: tên nhiệm vụ dài hiện đủ — khi nào sao + nút xuống dưới tên. */
class HangViecTest {
    @Test fun tenMotHaiDongGiuMotHang() {
        assertFalse(xepNutXuongDuoi(cotTenPx = 40, coChuPx = 16f, soDong = 1))
        assertFalse(xepNutXuongDuoi(cotTenPx = 40, coChuPx = 16f, soDong = 2))
    }

    @Test fun tenDaiCotDuRongGiuMotHang() = assertFalse(xepNutXuongDuoi(cotTenPx = 118, coChuPx = 16f, soDong = 8))

    @Test fun coChuLonCotHepXuongDuoi() {
        assertTrue(xepNutXuongDuoi(cotTenPx = 118, coChuPx = 32f, soDong = 15))
        assertTrue(xepNutXuongDuoi(cotTenPx = 0, coChuPx = 32f, soDong = 90))
    }
}
