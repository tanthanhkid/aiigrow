package vn.aiilab.aiigrow.maycon

import android.app.Activity
import android.app.Application
import android.app.admin.DevicePolicyManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.PersistableBundle
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import vn.aiilab.aiigrow.maycon.logic.GoMayCho
import vn.aiilab.aiigrow.maycon.logic.boGoMayCho
import java.util.concurrent.TimeUnit

/** Khởi động: hẹn WorkManager 15 phút (dự phòng khi hệ điều hành dừng dịch vụ) + kiểm bản mới (CapNhatApp.kt). */
class UngDung : Application() {
    override fun onCreate() {
        super.onCreate()
        NhatKy.gan(this)
        DichVuNhip.taoKenh(this)
        WorkManager.getInstance(this).enqueueUniquePeriodicWork("aiigrow-nhip", ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<ViecNhip>(15, TimeUnit.MINUTES).build())
        // tự cập nhật: kiểm mỗi 6 giờ + ngay mỗi lần tiến trình khởi động (mở app, khởi động máy, sau khi cập nhật để dọn tệp cũ)
        CapNhat.henDinhKy(this)
        CapNhat.chayNgay(this)
    }
}

/** WorkManager định kỳ: đảm bảo dịch vụ tiền cảnh còn chạy (Doze / bị buộc dừng). Dịch vụ tự gửi nhịp khi chạy lại. */
class ViecNhip(ctx: Context, p: WorkerParameters) : Worker(ctx, p) {
    override fun doWork(): Result {
        val k = Kho(applicationContext)
        if (k.daGhep || k.tokenGoiCai != null || k.lenhGo != null) DichVuNhip.batDau(applicationContext)
        if (k.goMayCho != null) ViecBaoGo.hen(applicationContext, thay = false)   // #1093 dự phòng
        return Result.success()
    }
}

/** Bật lại sau khởi động máy / cập nhật app / hẹn lại khi app bị vuốt khỏi gần đây (#709, DichVuNhip.onTaskRemoved). */
class KhoiDong : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val k = Kho(c)
        if (k.daGhep || k.tokenGoiCai != null || k.lenhGo != null || QuanTri.laDeviceOwner(c)) DichVuNhip.batDau(c)
        if (i.action == android.content.Intent.ACTION_BOOT_COMPLETED) {   // #1136: khởi động máy = «mở máy» ⇒ hỏi nhiệm vụ (khi Ba Mẹ bật)
            k.hoiTatTu = 0
            HoiNhiemVuMay.coSuKien(c, vn.aiilab.aiigrow.maycon.logic.SuKienHoi.KHOI_DONG)
        }
        if (k.goMayCho != null) ViecBaoGo.hen(c, thay = false)   // #1093: gỡ bằng mã lúc mất mạng chưa báo máy chủ (WorkManager vốn sống qua khởi động lại)
    }

    companion object {
        const val HEN_LAI = "vn.aiilab.aiigrow.con.HEN_LAI"
    }
}

/** #709: AiiGrow đã được bỏ tối ưu pin (Doze / hãng máy ít dừng dịch vụ; được bật dịch vụ tiền cảnh từ nền). */
fun boQuaToiUuPin(c: Context): Boolean =
    (c.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager).isIgnoringBatteryOptimizations(c.packageName)

/**
 * Cài Device Owner bằng QR (Android 10+): hệ thống hỏi chế độ (GET_PROVISIONING_MODE ⇒ máy được quản lý hoàn toàn) rồi mở
 * ADMIN_POLICY_COMPLIANCE với extras trong QR (aiigrow_token, aiigrow_may_chu) ⇒ lưu, bật dịch vụ ⇒ dịch vụ tự ghép bằng ghep-goi.
 */
class ManCaiDat : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        when (intent?.action) {
            "android.app.action.GET_PROVISIONING_MODE" -> {
                val r = Intent()
                if (Build.VERSION.SDK_INT >= 29) r.putExtra(DevicePolicyManager.EXTRA_PROVISIONING_MODE, DevicePolicyManager.PROVISIONING_MODE_FULLY_MANAGED_DEVICE)
                setResult(RESULT_OK, r)
            }
            "android.app.action.ADMIN_POLICY_COMPLIANCE" -> {
                val b: PersistableBundle? = if (Build.VERSION.SDK_INT >= 33)
                    intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE, PersistableBundle::class.java)
                else @Suppress("DEPRECATION") intent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE)
                QuanTri.luuExtras(this, b)
                ThucThi.caiDatDeviceOwner(this)
                DichVuNhip.batDau(this)
                setResult(RESULT_OK)
            }
            else -> setResult(RESULT_CANCELED)
        }
        finish()
    }
}

/**
 * #1093: gỡ máy bằng mã Ba Mẹ lúc MẤT MẠNG ⇒ báo máy chủ `POST da-go {cach: ma_ba_me}` bằng token cũ (k.goMayCho) khi có mạng.
 * WorkManager (ràng buộc có mạng, lưu qua khởi động lại) — dịch vụ đã tắt sau khi gỡ. Xong / máy chủ đã không còn máy (4xx) ⇒ bỏ token cũ;
 * mạng / 5xx ⇒ thử lại (lùi dần).
 */
class ViecBaoGo(ctx: Context, p: WorkerParameters) : Worker(ctx, p) {
    override fun doWork(): Result {
        val k = Kho(applicationContext)
        val g = GoMayCho.doc(k.goMayCho) ?: return Result.success()
        // 2xx ⇒ xong; máy chủ đã không còn máy (401 / 4xx) ⇒ xong. Không tới được máy chủ (mất mạng / hết giờ — IOException) ⇒ thử lại mãi,
        //     không tính lượt. Máy chủ lỗi (5xx / 408 / 429) ⇒ tính lượt; quá SO_LAN_TOI_DA ⇒ bỏ token cũ.
        val xong = try { MayChu(g.mayChu, g.token).daGo("ma_ba_me"); true }
            catch (e: MayChu.Loi) {
                if (!boGoMayCho(e.http)) {
                    val g2 = g.copy(loi = g.loi + 1)
                    if (g2.loi < SO_LAN_TOI_DA) { if (GoMayCho.doc(k.goMayCho) == g) k.goMayCho = g2.json(); return Result.retry() }
                    NhatKy.canh("AiiGrowGo", "báo gỡ máy bằng mã Ba Mẹ: máy chủ lỗi $SO_LAN_TOI_DA lần — bỏ")
                    false
                } else true
            }
            catch (_: Exception) { return Result.retry() }
        if (GoMayCho.doc(k.goMayCho) == g) k.goMayCho = null
        if (xong) NhatKy.tin("AiiGrowGo", "đã báo máy chủ lần gỡ máy bằng mã Ba Mẹ")
        return Result.success()
    }

    companion object {
        private const val TEN = "aiigrow-bao-go"
        /** Số lần MÁY CHỦ trả lỗi (không tính mất mạng) trước khi bỏ token cũ. Lùi dần từ 1 phút (trần 5 giờ của WorkManager). */
        const val SO_LAN_TOI_DA = 20
        fun hen(ctx: Context, thay: Boolean = true) {
            val r = OneTimeWorkRequestBuilder<ViecBaoGo>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES).build()
            WorkManager.getInstance(ctx).enqueueUniqueWork(TEN, if (thay) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP, r)
        }
    }
}
