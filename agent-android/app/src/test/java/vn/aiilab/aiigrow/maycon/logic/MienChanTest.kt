package vn.aiilab.aiigrow.maycon.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MienChanTest {
    private val minh = "vn.aiilab.aiigrow.con"
    private val cam = "com.android.camera2"
    private val phim = "com.google.android.inputmethod.latin"
    private val l = LuotChon(cam, 1_000)
    private fun xet(tienCanh: String?, now: Long = 2_000) = xetLuotChon(l, now, tienCanh, minh, phim)

    @Test fun dangChon_conMien() {
        assertNull(xet(cam)); assertNull(xet(null)); assertNull(xet(minh))
        // hỏi quyền camera, bàn phím lúc tìm hình, thanh thông báo: con chưa rời đi
        for (g in listOf("com.google.android.permissioncontroller", "com.android.permissioncontroller", "com.lbe.security.miui", "com.android.systemui", "android", phim)) assertNull(g, xet(g))
    }

    @Test fun homeHoacAppKhac_hetMienNgay() {
        for (g in listOf("com.google.android.apps.nexuslauncher", "com.sec.android.app.launcher", "com.google.android.apps.photos", "com.android.chrome",
            "com.android.settings", "com.miui.securitycenter", "com.lbe.security.miui.khac", "com.roblox.client")) assertEquals(g, KetChon.ROI_DI, xet(g))
    }

    @Test fun quaHan_hetMien_kePhiaDongHoLui() {
        assertNull(xet(cam, 1_000 + HAN_CHON_HINH_MS - 1))
        assertEquals(KetChon.HET_HAN, xet(cam, 1_000 + HAN_CHON_HINH_MS))
        assertEquals(KetChon.HET_HAN, xet(null, 999))
        assertFalse(l.conHan(1_000 + HAN_CHON_HINH_MS)); assertTrue(l.conHan(1_000))
    }

    @Test fun trangThaiMay() {
        assertTrue(duocMienChan(TrangThai.BINH_THUONG.name, false)); assertTrue(duocMienChan(TrangThai.DUOC_THEM_GIO.name, false))
        assertTrue("đang đếm ngược", duocMienChan(TrangThai.HET_GIO.name, false))
        for (t in listOf(TrangThai.HET_GIO, TrangThai.KHOA_NGAY, TrangThai.GIO_NGU, TrangThai.NGOAI_KHUNG)) assertFalse(t.name, duocMienChan(t.name, true))
        assertFalse(duocMienChan(TrangThai.KHONG_TUAN_THU.name, false))
    }

    @Test fun nutHeThong() {
        for (r in listOf("homekey", "recentapps", "lock", "assist")) assertTrue(r, laRoiMan(r))
        assertFalse(laRoiMan(null)); assertFalse(laRoiMan("globalactions"))
    }

    @Test fun chiTruDungMotGoi() {
        val chan = setOf(cam, "com.google.android.apps.photos", "com.android.chrome")
        assertEquals(setOf("com.google.android.apps.photos", "com.android.chrome"), truGoiMien(chan, cam))
        assertEquals(chan, truGoiMien(chan, null)); assertEquals(chan, truGoiMien(chan, "com.khac"))
    }
}
