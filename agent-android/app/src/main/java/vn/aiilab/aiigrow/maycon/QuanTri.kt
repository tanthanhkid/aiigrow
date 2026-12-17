package vn.aiilab.aiigrow.maycon

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PersistableBundle

/**
 * DeviceAdminReceiver — `vn.aiilab.aiigrow.con/vn.aiilab.aiigrow.maycon.QuanTri`.
 *  • Đường mạnh: Device Owner (cài bằng QR trên máy vừa khôi phục gốc, hoặc `dpm set-device-owner` trên máy thử).
 *  • Đường không reset: Device Admin thường (chỉ lockNow + chống gỡ dễ) + UsageStats + Trợ năng.
 */
class QuanTri : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) { DichVuNhip.batDau(context) }

    override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
        // Android 9 trở xuống: extras bundle tới đây. Android 10+: ManCaiDat (ADMIN_POLICY_COMPLIANCE) cũng nhận.
        if (Build.VERSION.SDK_INT >= 22) luuExtras(context, intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE))
        DichVuNhip.batDau(context)
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence =
        "Nếu tắt quyền này, Ba Mẹ sẽ nhận được thông báo ngay và giải trí trên máy sẽ tạm khoá."

    /** #1369: Con vừa tắt quyền Quản trị thiết bị ⇒ báo máy chủ ngay (máy chủ cảnh báo + đẩy thông báo Ba Mẹ). onDisabled chạy TRƯỚC khi
     *  Android gỡ hẳn quyền (isAdminActive còn true) ⇒ đợi chút rồi mới ép nhịp; vòng 5 giây của dịch vụ cũng tự thấy quyền đổi (dự phòng). */
    override fun onDisabled(context: Context, intent: Intent) {
        NhatKy.tin("QuanTri", "quyền Quản trị thiết bị bị tắt — báo Ba Mẹ")
        val app = context.applicationContext
        // gỡ bằng mã Ba Mẹ (ThucThi.goHet ⇒ removeActiveAdmin ⇒ onDisabled) xoá Kho ⇒ máy hết ghép ⇒ không bật lại dịch vụ đã dừng (#1093)
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ if (Kho(app).daGhep) DichVuNhip.lamMoi(app) }, 2_000)
    }

    companion object {
        fun ten(ctx: Context) = ComponentName(ctx, QuanTri::class.java)
        fun dpm(ctx: Context) = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        fun laDeviceOwner(ctx: Context) = dpm(ctx).isDeviceOwnerApp(ctx.packageName)
        fun laAdmin(ctx: Context) = dpm(ctx).isAdminActive(ten(ctx))

        fun luuExtras(ctx: Context, b: PersistableBundle?) {
            if (b == null) return
            val k = Kho(ctx)
            b.getString("aiigrow_token")?.takeIf { it.isNotBlank() }?.let { k.tokenGoiCai = it; k.loiGhepGoi = null; DichVuNhip.thuGoiMoi() }   // gói mới ⇒ bỏ câu từ chối của gói cũ (#707)
            b.getString("aiigrow_may_chu")?.takeIf { it.startsWith("https://") }?.let { k.mayChu = it }
        }
    }
}
