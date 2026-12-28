package vn.aiilab.aiigrow.maycon

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import androidx.core.content.ContextCompat
import vn.aiilab.aiigrow.maycon.logic.KetChon
import vn.aiilab.aiigrow.maycon.logic.LuotChon
import vn.aiilab.aiigrow.maycon.logic.laRoiMan
import vn.aiilab.aiigrow.maycon.logic.xetLuotChon

/**
 * #1467: miễn chặn tạm cho đúng một gói — camera / bộ chọn hình hệ thống mà ManTre vừa mở — khi gói đó đang bị Ba Mẹ chặn (luật: logic/MienChan.kt).
 * Hết miễn ngay khi: có kết quả / huỷ, con bấm Home hay đa nhiệm, tắt màn, app khác lên tiền cảnh, quá 3 phút, máy khoá / hết giờ. Hết miễn do
 * con rời đi ⇒ chặn lại rồi đóng luôn camera / bộ chọn. Nhận biết rời đi bằng ba nguồn (thiếu quyền nào vẫn còn nguồn khác): thông báo nút hệ thống,
 * sự kiện Trợ năng, UsageStats mỗi giây. Chỉ nằm trong bộ nhớ: tiến trình chết ⇒ vòng áp luật kế tiếp chặn lại như thường.
 */
object MienChanMay {
    private const val TAG = "AiiGrowMien"
    private val h = Handler(Looper.getMainLooper())
    @Volatile private var luot: LuotChon? = null
    /** Gói vừa hết miễn + lúc hết (SystemClock.uptimeMillis, cùng đồng hồ với sự kiện Trợ năng). */
    @Volatile private var vuaHet: Pair<String, Long>? = null
    private var nghe: BroadcastReceiver? = null
    private var dem: Runnable? = null

    /** Gói đang được miễn (null = không). Quá hạn thì coi như không, kể cả khi bộ đếm chưa kịp chạy. */
    fun goiMien(): String? = luot?.takeIf { it.conHan(SystemClock.elapsedRealtime()) }?.goi

    /** Gọi ngay trước khi mở `goi` (luồng giao diện). Device Owner: gỡ tạm dừng riêng gói này. */
    fun batDau(ctx: Context, goi: String) {
        val app = ctx.applicationContext
        ket(app, KetChon.XONG)
        val moLucMay = System.currentTimeMillis()
        val nhan = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                if (i.action == Intent.ACTION_SCREEN_OFF || laRoiMan(i.getStringExtra("reason"))) ket(app, KetChon.ROI_DI)
            }
        }
        val dem1 = object : Runnable {
            override fun run() {
                val tc = try { DoPhut.tienCanhTu(app, moLucMay, System.currentTimeMillis()) } catch (_: Exception) { null }
                tienCanh(app, tc)
                if (dem === this) h.postDelayed(this, 1_000)
            }
        }
        synchronized(this) {
            luot = LuotChon(goi, SystemClock.elapsedRealtime())
            nghe = nhan; dem = dem1
            // hệ thống phát cả hai thông báo này ⇒ không cần exported
            @Suppress("DEPRECATION")
            val loc = IntentFilter(Intent.ACTION_CLOSE_SYSTEM_DIALOGS).apply { addAction(Intent.ACTION_SCREEN_OFF) }
            try { ContextCompat.registerReceiver(app, nhan, loc, ContextCompat.RECEIVER_NOT_EXPORTED) } catch (e: Exception) { NhatKy.canh(TAG, "chưa nghe được nút Home", e) }
        }
        h.postDelayed(dem1, 1_000)
        ThucThi.moTam(app, goi)
        TroNang.capNhat()
        NhatKy.tin(TAG, "mở tạm $goi để con lấy hình gửi Ba Mẹ")
    }

    /** App `goi` đang ở tiền cảnh (Trợ năng / UsageStats; null = không biết) ⇒ xét còn miễn không. */
    fun tienCanh(ctx: Context, goi: String?) {
        val l = luot ?: return
        val phim = try { Settings.Secure.getString(ctx.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD)?.substringBefore('/') } catch (_: Exception) { null }
        xetLuotChon(l, SystemClock.elapsedRealtime(), goi, ctx.packageName, phim)?.let { ket(ctx, it) }
    }

    /** Kết thúc lượt miễn (luồng bất kỳ; gọi thừa không sao). */
    fun ket(ctx: Context, lyDo: KetChon) {
        val app = ctx.applicationContext
        val l = synchronized(this) {
            val c = luot ?: return
            luot = null; vuaHet = c.goi to SystemClock.uptimeMillis()
            dem?.let { h.removeCallbacks(it) }; dem = null
            nghe?.let { try { app.unregisterReceiver(it) } catch (_: Exception) {} }; nghe = null
            c
        }
        ThucThi.chanLai(app, l.goi)
        // có kết quả ⇒ camera đã đóng, màn con đang lên lại: Trợ năng chưa kịp báo thì đừng coi camera còn ở tiền cảnh (đá con ra màn hình chính)
        if (lyDo == KetChon.XONG) { TroNang.daDong(l.goi); return }
        NhatKy.tin(TAG, "hết mở tạm ${l.goi} (${lyDo.name})")
        // đóng camera trước; một giây sau vẫn còn nó ở tiền cảnh (màn con không còn để đóng) ⇒ Trợ năng chặn như thường
        h.post { if (luot == null) ManTre.dongBoChon(app, lyDo) }
        h.postDelayed({ TroNang.capNhat() }, 1_000)
    }

    /** Sự kiện Trợ năng tới trễ của gói vừa đóng (phát sinh TRƯỚC lúc hết miễn) ⇒ bỏ qua. Sự kiện sau đó vẫn chặn. */
    fun suKienCu(goi: String, luc: Long): Boolean = vuaHet?.let { it.first == goi && luc <= it.second } ?: false
}
