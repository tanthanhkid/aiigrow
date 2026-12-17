package vn.aiilab.aiigrow.maycon.logic

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** #1369: tắt quyền ⇒ ép nhịp ngay (máy chủ báo Ba Mẹ), không ép lặp mỗi vòng khi mất mạng. */
class UyQuyenTest {
    private val du = UyQuyen(deviceOwner = false, admin = true, troNang = true, usage = true)
    private val t0 = 1_000_000L

    @Test fun chuaBaoLanNaoThiKhongEp() {
        assertFalse(nenEpNhipViQuyen(null, du.copy(troNang = false), t0, 0))
    }

    @Test fun khongDoiThiKhongEp() {
        assertFalse(nenEpNhipViQuyen(du, du.copy(), t0, 0))
    }

    @Test fun tatTungQuyenThiEpNgay() {
        assertTrue(nenEpNhipViQuyen(du, du.copy(admin = false), t0, 0))
        assertTrue(nenEpNhipViQuyen(du, du.copy(troNang = false), t0, 0))
        assertTrue(nenEpNhipViQuyen(du, du.copy(usage = false), t0, 0))
    }

    @Test fun batLaiCungEp() {   // bật lại quyền ⇒ máy chủ cần nhịp mới để cảnh báo tự hết
        assertTrue(nenEpNhipViQuyen(du.copy(troNang = false), du, t0, 0))
    }

    @Test fun matMangKhongEpLapMoiVong() {
        val tat = du.copy(admin = false)
        assertFalse(nenEpNhipViQuyen(du, tat, t0 + 5_000, t0))
        assertTrue(nenEpNhipViQuyen(du, tat, t0 + EP_QUYEN_CACH_MS, t0))
        assertTrue(nenEpNhipViQuyen(du, tat, t0 - 1, t0))   // đồng hồ lùi ⇒ không kẹt
    }
}
