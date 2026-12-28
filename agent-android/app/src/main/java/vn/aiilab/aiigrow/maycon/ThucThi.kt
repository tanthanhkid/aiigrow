package vn.aiilab.aiigrow.maycon

import android.Manifest
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.UserManager
import android.util.Log
import vn.aiilab.aiigrow.maycon.logic.KetChon
import vn.aiilab.aiigrow.maycon.logic.QuyetDinh
import vn.aiilab.aiigrow.maycon.logic.truGoiMien

/**
 * Áp quyết định lên máy. Hai đường:
 *  • Device Owner: setPackagesSuspended (app hiện xám «Đã tạm dừng», không ẩn), setLockTaskPackages cho màn khoá, hạn chế người dùng,
 *    cấu hình quản lý Chrome, DNS riêng tư, lockNow.
 *  • Không reset (Device Admin + Trợ năng): ghi danh sách chặn cho TroNang (phủ màn chặn khi app bị chặn lên tiền cảnh), lockNow nếu là admin.
 */
object ThucThi {
    private const val TAG = "AiiGrowThucThi"

    /**
     * Hạn chế người dùng khi là Device Owner. DISALLOW_FACTORY_RESET khoá «Khôi phục cài đặt gốc» trong Cài đặt (reset bằng phím cứng
     * ở recovery vẫn làm được — Android không cho app chặn). Thêm hạn chế mới ⇒ tăng BAN_HAN_CHE để máy đã cài từ bản cũ được bổ sung.
     */
    private fun hanCheDo(): List<String> = listOf(UserManager.DISALLOW_ADD_USER, UserManager.DISALLOW_SAFE_BOOT, UserManager.DISALLOW_CONFIG_DATE_TIME,
        UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY.takeIf { Build.VERSION.SDK_INT >= 29 } ?: UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES,
        UserManager.DISALLOW_FACTORY_RESET)
    private const val BAN_HAN_CHE = 2   // 1: bộ đầu; 2: + DISALLOW_FACTORY_RESET (#1368)

    /** Máy đã cài Device Owner từ bản cũ (daCaiDatDo = true): đặt bù các hạn chế mới, mỗi phiên bản một lần. */
    private fun boSungHanChe(ctx: Context, k: Kho) {
        if (k.banHanCheDo >= BAN_HAN_CHE) return
        try {
            val d = QuanTri.dpm(ctx); val a = QuanTri.ten(ctx)
            for (r in hanCheDo()) d.addUserRestriction(a, r)
            k.banHanCheDo = BAN_HAN_CHE
        } catch (e: Exception) { NhatKy.canh(TAG, "bổ sung hạn chế Device Owner lỗi", e) }
    }

    /** Một lần sau khi thành Device Owner. Không đặt DISALLOW_DEBUGGING_FEATURES (giữ adb cho Ba Mẹ / kỹ thuật). */
    fun caiDatDeviceOwner(ctx: Context) {
        val d = QuanTri.dpm(ctx); val a = QuanTri.ten(ctx)
        val k = Kho(ctx)
        if (k.daCaiDatDo) { boSungHanChe(ctx, k); return }
        try {
            d.setLockTaskPackages(a, arrayOf(ctx.packageName))
            if (Build.VERSION.SDK_INT >= 28) d.setLockTaskFeatures(a,
                DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS or DevicePolicyManager.LOCK_TASK_FEATURE_SYSTEM_INFO)
            for (r in hanCheDo()) d.addUserRestriction(a, r)
            k.banHanCheDo = BAN_HAN_CHE
            if (Build.VERSION.SDK_INT >= 30) d.setAutoTimeEnabled(a, true)
            if (Build.VERSION.SDK_INT >= 33) d.setPermissionGrantState(a, ctx.packageName, Manifest.permission.POST_NOTIFICATIONS,
                DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED)
            // Trợ năng AiiGrow luôn được phép (Device Owner không bật hộ được; Con/Ba Mẹ bật trong Cài đặt nếu muốn màn phủ).
            d.setPermittedAccessibilityServices(a, null)
            k.daCaiDatDo = true
        } catch (e: Exception) { NhatKy.canh(TAG, "cài đặt Device Owner lỗi", e) }
    }

    /** Khoá mọi lần tạm dừng / thả gói: vòng áp luật (luồng nhịp) và mở tạm lúc con lấy hình (luồng giao diện) không ghi đè nhau. */
    private val KHOA_DUNG = Any()

    /** #1467 (Device Owner): thả riêng gói camera / bộ chọn hình đang bị tạm dừng. MienChanMay đã ghi lượt miễn TRƯỚC khi gọi. */
    fun moTam(ctx: Context, goi: String) {
        synchronized(KHOA_DUNG) { if (goi in Kho(ctx).goiDaTamDung) datMot(ctx, goi, false) }
    }

    /** #1467 (Device Owner): hết miễn ⇒ tạm dừng lại ngay nếu gói vẫn trong danh sách chặn (không chờ vòng 5 giây). */
    fun chanLai(ctx: Context, goi: String) {
        synchronized(KHOA_DUNG) { if (HienThi.doc(Kho(ctx).hienThi)?.goiChan?.contains(goi) == true) datMot(ctx, goi, true) }
    }

    private fun datMot(ctx: Context, goi: String, dung: Boolean) {
        if (!QuanTri.laDeviceOwner(ctx)) return
        val k = Kho(ctx)
        try {
            val loi = QuanTri.dpm(ctx).setPackagesSuspended(QuanTri.ten(ctx), arrayOf(goi), dung)
            if (loi.isEmpty()) k.goiDaTamDung = if (dung) k.goiDaTamDung + goi else k.goiDaTamDung - goi
        } catch (e: Exception) { NhatKy.canh(TAG, "đổi tạm dừng $goi lỗi", e) }
    }

    fun apDung(ctx: Context, qd: QuyetDinh, goiChan: Set<String>, khoaThat: Boolean, web: vn.aiilab.aiigrow.maycon.logic.LuatWeb) {
        val k = Kho(ctx)
        if (QuanTri.laDeviceOwner(ctx)) {
            caiDatDeviceOwner(ctx)
            val d = QuanTri.dpm(ctx); val a = QuanTri.ten(ctx)
            val loi = synchronized(KHOA_DUNG) {
                val dung = truGoiMien(goiChan, MienChanMay.goiMien())   // #1467: trừ đúng gói con đang dùng để lấy hình
                val cu = k.goiDaTamDung
                val tha = (cu - dung).toTypedArray()
                if (tha.isNotEmpty()) d.setPackagesSuspended(a, tha, false)
                val l = if (dung.isNotEmpty()) d.setPackagesSuspended(a, dung.toTypedArray(), true).toSet() else emptySet()
                // gói chưa cài / gói hệ thống bắt buộc trả về «không tạm dừng được» — không ghi là đã tạm dừng
                k.goiDaTamDung = dung - l
                l
            }
            if (loi != k.goiKhongDung) { k.goiKhongDung = loi; if (loi.isNotEmpty()) NhatKy.tin(TAG, "không tạm dừng được: $loi") }   // chỉ ghi khi đổi
            datWebChrome(ctx, web)
            if (khoaThat && qd.khoaCaMay && k.daLockNow != k.khoaTu) { k.daLockNow = k.khoaTu; d.lockNow() }
        } else {
            k.goiDaTamDung = emptySet()   // đường không reset: TroNang đọc HienThi.goiChan
            if (khoaThat && qd.khoaCaMay && QuanTri.laAdmin(ctx) && k.daLockNow != k.khoaTu) {
                k.daLockNow = k.khoaTu
                try { QuanTri.dpm(ctx).lockNow() } catch (e: SecurityException) { NhatKy.canh(TAG, "lockNow", e) }
            }
        }
    }

    /** Cấu hình quản lý Chrome: URLBlocklist + URLAllowlist (chỉ Device Owner). «Theo danh sách» ⇒ ["*"] + allowlist; «Mở hết» ⇒ không đặt gì. */
    private fun datWebChrome(ctx: Context, web: vn.aiilab.aiigrow.maycon.logic.LuatWeb) {
        val k = Kho(ctx)
        val khoa = web.chan.sorted().joinToString(",") + "|" + web.cho.sorted().joinToString(",")
        if (k.webDaDat == khoa) return
        try {
            val b = Bundle().apply {
                if (web.chan.isNotEmpty()) putStringArray("URLBlocklist", web.chan.toTypedArray())
                if (web.cho.isNotEmpty()) putStringArray("URLAllowlist", web.cho.toTypedArray())
            }
            QuanTri.dpm(ctx).setApplicationRestrictions(QuanTri.ten(ctx), "com.android.chrome", b)
            k.webDaDat = khoa
        } catch (e: Exception) { NhatKy.canh(TAG, "Chrome restrictions", e) }
    }

    /** DNS riêng tư gia đình (Device Owner, API 29+). Trả mô tả kết quả. Gọi trên luồng nền (Android tự kiểm máy chủ DNS). */
    fun datPrivateDns(ctx: Context, host: String?): String {
        if (host.isNullOrBlank()) return "không có DNS gia đình"
        if (!QuanTri.laDeviceOwner(ctx)) return "không phải Device Owner — Ba Mẹ đặt tay: Cài đặt › Mạng › DNS riêng tư › $host"
        if (Build.VERSION.SDK_INT < 29) return "Android < 10 không có DNS riêng tư"
        val k = Kho(ctx)
        if (k.privateDnsDaDat == host) return "đã đặt $host"
        return try {
            val r = QuanTri.dpm(ctx).setGlobalPrivateDnsModeSpecifiedHost(QuanTri.ten(ctx), host)
            if (r == DevicePolicyManager.PRIVATE_DNS_SET_NO_ERROR) { k.privateDnsDaDat = host; "đã đặt $host" } else "lỗi đặt DNS ($r)"
        } catch (e: Exception) { "lỗi đặt DNS: ${e.message}" }
    }

    /** Gỡ từ xa (lệnh «go»): thả mọi chặn, bỏ hạn chế, thôi Device Owner. Không xoá dữ liệu máy. */
    fun goHet(ctx: Context) {
        MienChanMay.ket(ctx, KetChon.KHOA)   // #1467: không để lần chặn lại chen vào sau khi đã thả hết
        val k = Kho(ctx)
        if (QuanTri.laDeviceOwner(ctx)) {
            val d = QuanTri.dpm(ctx); val a = QuanTri.ten(ctx)
            // Bỏ hạn chế (cả DISALLOW_FACTORY_RESET) TRƯỚC clearDeviceOwnerApp để Ba Mẹ reset máy được; mỗi hạn chế một try —
            // một cái lỗi không chặn bỏ cái khác hay chặn thôi Device Owner.
            for (r in hanCheDo()) try { d.clearUserRestriction(a, r) } catch (e: Exception) { NhatKy.canh(TAG, "bỏ hạn chế $r", e) }
            try {
                if (k.goiDaTamDung.isNotEmpty()) d.setPackagesSuspended(a, k.goiDaTamDung.toTypedArray(), false)
                d.setApplicationRestrictions(a, "com.android.chrome", Bundle())
                if (Build.VERSION.SDK_INT >= 29) d.setGlobalPrivateDnsModeOpportunistic(a)
                d.setLockTaskPackages(a, arrayOf())
            } catch (e: Exception) { NhatKy.canh(TAG, "thả chặn khi gỡ", e) }
            // try riêng: một bước thả chặn lỗi phía trên không được làm máy kẹt Device Owner sau khi Kho đã xoá
            try { @Suppress("DEPRECATION") d.clearDeviceOwnerApp(ctx.packageName) } catch (e: Exception) { NhatKy.canh(TAG, "gỡ Device Owner", e) }
        } else if (QuanTri.laAdmin(ctx)) {
            QuanTri.dpm(ctx).removeActiveAdmin(QuanTri.ten(ctx))
        }
        k.xoaHet()
    }
}
