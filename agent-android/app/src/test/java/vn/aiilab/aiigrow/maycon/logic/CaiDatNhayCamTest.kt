package vn.aiilab.aiigrow.maycon.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** #1367: nhận ra trang tắt quyền quản trị / tắt Trợ năng / gỡ AiiGrow theo nhiều hãng + ngôn ngữ; trang khác không chặn. */
class CaiDatNhayCamTest {
    private val nhan = NhanAiiGrow("AiiGrow Con", "AiiGrow — màn chặn")
    private val st = "com.android.settings"
    private fun xet(goi: String, vararg chu: String, lop: String? = null, admin: Boolean = true, home: String? = "com.google.android.apps.nexuslauncher") =
        xetTrangNhayCam(goi, lop, chu.toList(), nhan, home, admin)

    @Test fun boDau_khongPhuThuocDauVaHoaThuong() {
        assertEquals("go cai dat", boDau("Gỡ  cài đặt"))
        assertEquals("huy kich hoat", boDau("HUỶ KÍCH HOẠT"))
        assertEquals("dung aiigrow — man chan?", boDau("Dừng AiiGrow — màn chặn?"))
    }

    // ---- Trợ năng
    @Test fun troNang_pixel_congTacVaHopDung() {
        assertEquals(TrangNhayCam.TRO_NANG, xet(st, "AiiGrow — màn chặn", "Use AiiGrow — màn chặn", "AiiGrow — màn chặn shortcut"))
        assertEquals(TrangNhayCam.TRO_NANG, xet(st, "Sử dụng AiiGrow — màn chặn"))
        assertEquals(TrangNhayCam.TRO_NANG, xet(st, "Stop AiiGrow — màn chặn?", "Cancel", "Stop"))
        assertEquals(TrangNhayCam.TRO_NANG, xet(st, "Dừng AiiGrow — màn chặn?", "Hủy", "Dừng"))
    }

    @Test fun troNang_samsungXiaomiOppo() {
        assertEquals(TrangNhayCam.TRO_NANG, xet(st, "Tắt AiiGrow — màn chặn?", "Hủy", "Tắt"))                 // Samsung vi
        assertEquals(TrangNhayCam.TRO_NANG, xet(st, "Turn off AiiGrow — màn chặn?", "Cancel", "Turn off"))  // Samsung en
        assertEquals(TrangNhayCam.TRO_NANG, xet(st, "Phím tắt AiiGrow — màn chặn"))                          // Samsung / Pixel vi
        assertEquals(TrangNhayCam.TRO_NANG, xet("com.oplus.settings", "Dùng AiiGrow — màn chặn"))            // Oppo ColorOS
    }

    @Test fun troNang_danhSachDichVu_khongChan() {
        // trang Trợ năng chính / «Ứng dụng đã tải xuống»: chỉ có nhãn đứng riêng + trạng thái — bé vẫn xem / bật dịch vụ khác được
        assertNull(xet(st, "Trợ năng", "Ứng dụng đã tải xuống", "AiiGrow — màn chặn", "Đang bật", "TalkBack", "Remove animations"))
        assertNull(xet(st, "Installed apps", "AiiGrow — màn chặn", "On", "Bixby Vision", "Off"))
    }

    // ---- Quản trị thiết bị
    @Test fun quanTri_trangHuyKichHoat() {
        assertEquals(TrangNhayCam.QUAN_TRI, xet(st, "AiiGrow Con", "Ba Mẹ quản lý máy này", lop = "com.android.settings.DeviceAdminAdd"))
        assertEquals(TrangNhayCam.QUAN_TRI, xet(st, "Ứng dụng quản trị thiết bị", "AiiGrow Con", "Hủy kích hoạt ứng dụng quản trị thiết bị này"))
        assertEquals(TrangNhayCam.QUAN_TRI, xet(st, "Device admin app", "AiiGrow Con", "Deactivate this device admin app"))
        assertEquals(TrangNhayCam.QUAN_TRI, xet(st, "AiiGrow Con", "Hủy kích hoạt", lop = "com.android.settings.SubSettings"))  // Samsung / MIUI
    }

    @Test fun quanTri_baMeBatLanDau_khongChan() {
        // AiiGrow chưa là quản trị: DeviceAdminAdd là trang BẬT ⇒ không chặn
        assertNull(xet(st, "AiiGrow Con", "Activate this device admin app", lop = "com.android.settings.DeviceAdminAdd", admin = false))
    }

    // ---- Thông tin ứng dụng / gỡ
    @Test fun thongTinApp_cacHang() {
        assertEquals(TrangNhayCam.THONG_TIN_APP, xet(st, "App info", "AiiGrow Con", "Open", "Uninstall", "Force stop"))          // Pixel / Samsung en
        assertEquals(TrangNhayCam.THONG_TIN_APP, xet(st, "Thông tin ứng dụng", "AiiGrow Con", "Mở", "Gỡ cài đặt", "Buộc dừng"))  // vi
        assertEquals(TrangNhayCam.THONG_TIN_APP, xet("com.miui.securitycenter", "AiiGrow Con", "Buộc dừng", "Gỡ cài đặt", "Xóa dữ liệu"))  // Xiaomi
        assertEquals(TrangNhayCam.THONG_TIN_APP, xet(st, "Bộ nhớ", "AiiGrow Con", "Xoá bộ nhớ", "Xoá bộ nhớ đệm"))                // trang Bộ nhớ của AiiGrow
    }

    @Test fun goApp_hopXacNhan() {
        assertEquals(TrangNhayCam.GO_APP, xet("com.google.android.packageinstaller", "AiiGrow Con", "Do you want to uninstall this app?", "Cancel", "OK"))
        assertEquals(TrangNhayCam.GO_APP, xet("com.android.packageinstaller", "AiiGrow Con", "Bạn có muốn gỡ cài đặt ứng dụng này không?"))
        assertEquals(TrangNhayCam.GO_APP, xet("com.samsung.android.packageinstaller", "AiiGrow Con", "Gỡ cài đặt ứng dụng này?"))
        assertEquals(TrangNhayCam.GO_APP, xet("com.miui.home", "Gỡ cài đặt \"AiiGrow Con\"?", "Hủy", "Gỡ cài đặt", home = "com.miui.home"))  // MIUI launcher
    }

    @Test fun capNhatAiiGrow_khongChan() {
        assertNull(xet("com.google.android.packageinstaller", "AiiGrow Con", "Do you want to install an update to this existing app?"))
        assertNull(xet("com.android.packageinstaller", "AiiGrow Con", "Bạn có muốn cài đặt bản cập nhật cho ứng dụng hiện có này không?"))
    }

    // ---- không chặn nhầm
    @Test fun trangKhac_khongChan() {
        assertNull(xet(st, "Wi-Fi", "Nhà", "Đã kết nối"))
        assertNull(xet(st, "Âm thanh", "Âm lượng nhạc chuông", "Độ sáng"))
        assertNull(xet(st, "App info", "YouTube", "Open", "Uninstall", "Force stop"))                  // app khác: bé gỡ / dừng được
        assertNull(xet("com.google.android.packageinstaller", "YouTube", "Do you want to uninstall this app?"))
        assertNull(xet(st, "Apps", "AiiGrow Con", "YouTube", "Zalo", "See all 42 apps"))                  // danh sách app (không có nút gỡ)
        assertNull(xet(st, "Thông báo", "AiiGrow Con", "Cho phép thông báo"))
    }

    @Test fun manHinhChinh_iconAiiGrow_khongChan() {
        // icon AiiGrow trên màn hình chính + menu nhấn giữ app KHÁC có «Gỡ cài đặt» ⇒ không chặn
        assertNull(xet("com.sec.android.app.launcher", "AiiGrow Con", "YouTube", "Gỡ cài đặt", "Thông tin ứng dụng", home = "com.sec.android.app.launcher"))
        assertNull(xet("com.android.launcher", "AiiGrow Con", "Uninstall", home = "com.android.launcher"))
        // launcher Oppo nằm dưới com.oplus.* nhưng không phải Cài đặt
        assertFalse(laGoiCaiDat("com.oplus.launcher"))
    }

    @Test fun appBe_khongDocNoiDung() {
        assertFalse(canDocCuaSo("com.google.android.youtube", "com.google.android.apps.nexuslauncher"))
        assertFalse(canDocCuaSo("com.zing.zalo", null))
        assertTrue(canDocCuaSo("com.android.settings", null))
        assertTrue(canDocCuaSo("com.google.android.packageinstaller", null))
        assertTrue(canDocCuaSo("com.google.android.apps.nexuslauncher", "com.google.android.apps.nexuslauncher"))
    }

    @Test fun choQua_5Phut() {
        val t = 1_761_400_000_000L
        assertTrue(dangChoQua(t + CHO_QUA_CAI_DAT_MS, t + CHO_QUA_CAI_DAT_MS - 1))
        assertFalse(dangChoQua(t + CHO_QUA_CAI_DAT_MS, t + CHO_QUA_CAI_DAT_MS))
        assertFalse(dangChoQua(0, t))
    }
}
