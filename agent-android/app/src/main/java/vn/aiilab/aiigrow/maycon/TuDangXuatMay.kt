package vn.aiilab.aiigrow.maycon

import android.app.NotificationManager
import android.app.PendingIntent
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import vn.aiilab.aiigrow.maycon.logic.BoDemTuDangXuat
import vn.aiilab.aiigrow.maycon.logic.TuDangXuatChu
import vn.aiilab.aiigrow.maycon.logic.ViecTuDangXuat
import vn.aiilab.aiigrow.maycon.logic.apTuDangXuat
import vn.aiilab.aiigrow.maycon.logic.docTuDangXuat
import vn.aiilab.aiigrow.maycon.logic.hoiGiayTuDangXuat
import vn.aiilab.aiigrow.maycon.logic.laMayChung
import vn.aiilab.aiigrow.maycon.logic.phutTuDangXuat

/**
 * #1008 máy dùng chung tự đăng xuất bé (logic thuần: logic/TuDangXuat.kt). Phần máy:
 *  • lần thao tác gần nhất: sự kiện trợ năng (TroNang — chạm / cuộn / gõ / đổi cửa sổ, chạm bất kỳ đâu qua ô theo dõi 1×1), sự kiện dùng app
 *    (UsageStats — USER_INTERACTION / app lên tiền cảnh, cho máy Device Owner không bật trợ năng), lúc bật màn hình;
 *  • màn hình tắt / bật (DichVuNhip nghe ACTION_SCREEN_OFF / ON) — tắt liên tục ≥ 60 giây ⇒ đăng xuất khoa_man (xét cả lúc bật lại,
 *    vì máy ngủ thì vòng nhịp không chạy);
 *  • hộp «Con còn dùng không?»: màn phủ trợ năng (nếu bật) + thông báo nổi có nút «Con vẫn đang dùng» (mọi máy).
 * Mọi hàm gọi trên luồng nhịp của DichVuNhip (trừ thaoTac — luồng bất kỳ).
 */
object TuDangXuatMay {
    private const val TAG = "AiiGrowTuDangXuat"
    const val MA_HOI = 10
    const val HANH_DONG_GIU = "vn.aiilab.aiigrow.con.TU_DANG_XUAT_GIU"
    /** UsageEvents ACTIVITY_RESUMED (API 29) = MOVE_TO_FOREGROUND (API 21) = 1. */
    private const val SU_KIEN_LEN_TIEN_CANH = 1

    @Volatile private var lanThaoTac = System.currentTimeMillis()
    @Volatile private var manTatTu: Long? = null
    private val boDem = BoDemTuDangXuat()
    private var lanDocDung = 0L
    @Volatile private var hoiHanLuc = 0L   // hạn của hộp đang hiện (0 = không hiện)

    /** Hạn của hộp hỏi đang mở (0 = không). */
    fun hanHoiDangMo(): Long = hoiHanLuc

    /** Bé chạm / gõ / đổi app (luồng bất kỳ). */
    fun thaoTac(now: Long = System.currentTimeMillis()) { if (now > lanThaoTac) lanThaoTac = now }

    fun manTat(now: Long) { if (manTatTu == null) manTatTu = now }

    /** Bật màn hình: xét trước (đã tắt đủ 60 giây ⇒ đăng xuất), rồi mới tính là thao tác. */
    fun manBat(ctx: Context, now: Long) {
        try { xet(ctx, Kho(ctx), now) } finally { manTatTu = null; thaoTac(now) }
    }

    /** «Con vẫn đang dùng» (hộp phủ / nút thông báo) ⇒ đếm lại từ đầu, đóng hộp. */
    fun giuLai(ctx: Context, now: Long = System.currentTimeMillis()) {
        synchronized(boDem) { boDem.giuLai(now) }
        thaoTac(now)
        anHoi(ctx)
    }

    /** Một bước đếm (mỗi vòng nhịp ~5 giây, và lúc bật màn hình). */
    fun xet(ctx: Context, k: Kho, now: Long) {
        val a = PinMay.anh(k, now)
        val ch = docTuDangXuat(try { k.hoSo?.let { JSONObject(it) } } catch (_: Exception) { null })
        val phut = phutTuDangXuat(laMayChung(a.hs), ch)
        val conId = a.nd?.conId
        val ap = apTuDangXuat(a.cong, conId, phut)
        if (ap) docSuKienDung(ctx, now)
        val kq = synchronized(boDem) { boDem.buoc(now, lanThaoTac, manTatTu, ap, conId, phut, hoiGiayTuDangXuat(phut, ch)) }
        when (kq.viec) {
            ViecTuDangXuat.HOI -> if (manTatTu == null && kq.hanLuc != hoiHanLuc) hienHoi(ctx, kq.hanLuc)
            ViecTuDangXuat.AN_HOI -> anHoi(ctx)
            ViecTuDangXuat.DANG_XUAT -> {
                anHoi(ctx)
                PinMay.roiMay(ctx, false, kq.lyDo, chiCon = conId)
            }
            ViecTuDangXuat.KHONG_LAM -> {}
        }
    }

    /** Sự kiện dùng app từ lần đọc trước (USER_INTERACTION, app lên tiền cảnh) — đường không cần trợ năng. */
    private fun docSuKienDung(ctx: Context, now: Long) {
        val tu = maxOf(lanDocDung, now - 60_000)
        lanDocDung = now
        try {
            val ev = (ctx.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager).queryEvents(tu, now)
            val e = UsageEvents.Event()
            var cuoi = 0L
            while (ev.hasNextEvent()) {
                ev.getNextEvent(e)
                // bỏ sự kiện của chính AiiGrow (màn khoá / màn chính dịch vụ tự mở, thông báo hỏi) — chạm trong app AiiGrow đã có trợ năng / ô theo dõi
                if ((e.eventType == UsageEvents.Event.USER_INTERACTION || e.eventType == SU_KIEN_LEN_TIEN_CANH) && e.packageName != ctx.packageName)
                    cuoi = maxOf(cuoi, e.timeStamp)
            }
            if (cuoi > 0) thaoTac(cuoi)
        } catch (_: Exception) { /* chưa có quyền thống kê sử dụng ⇒ chỉ dựa trợ năng + bật màn hình */ }
    }

    private fun hienHoi(ctx: Context, hanLuc: Long) {
        hoiHanLuc = hanLuc
        NhatKy.tin(TAG, "hỏi «${TuDangXuatChu.TIEU}»")
        TroNang.hienHoi(hanLuc)
        val giu = PendingIntent.getService(ctx, 4, Intent(ctx, DichVuNhip::class.java).setAction(HANH_DONG_GIU),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(ctx, DichVuNhip.KENH_NHAC)
            .setSmallIcon(R.drawable.ic_aiigrow).setColor(Diu.KIM_DAM)
            .setContentTitle(TuDangXuatChu.TIEU).setContentText(TuDangXuatChu.PHU)
            .setStyle(NotificationCompat.BigTextStyle().bigText(TuDangXuatChu.PHU))
            .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setContentIntent(giu).setAutoCancel(true)
            .addAction(0, TuDangXuatChu.NUT_GIU, giu)
            .setWhen(hanLuc).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
            .setTimeoutAfter(maxOf(1_000L, hanLuc - System.currentTimeMillis()))
            .build()
        (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(MA_HOI, n)
    }

    private fun anHoi(ctx: Context) {
        if (hoiHanLuc == 0L) return
        hoiHanLuc = 0
        TroNang.anHoi()
        (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(MA_HOI)
    }
}
