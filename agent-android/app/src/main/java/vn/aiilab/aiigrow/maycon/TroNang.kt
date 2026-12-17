package vn.aiilab.aiigrow.maycon

import android.accessibilityservice.AccessibilityService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.view.accessibility.AccessibilityEvent
import vn.aiilab.aiigrow.maycon.logic.GOI_LUON_CHO
import vn.aiilab.aiigrow.maycon.logic.TuDangXuatChu

/**
 * Đường KHÔNG cần khôi phục gốc: dịch vụ Trợ năng chỉ nghe «cửa sổ tiền cảnh đổi sang app nào» (không đọc nội dung màn hình —
 * canRetrieveWindowContent=false). App bị chặn lên tiền cảnh ⇒ về màn hình chính + phủ màn chặn. Khoá cả máy ⇒ phủ màn khoá.
 * Android ghi rõ trong Cài đặt › Trợ năng rằng AiiGrow đang bật; Con / Ba Mẹ tắt được — tắt thì nhịp báo `troNang=false` cho Ba Mẹ.
 */
class TroNang : AccessibilityService() {
    private val h = Handler(Looper.getMainLooper())
    private var phu: GiaoDien.ManKhoaView? = null
    private var goiTienCanh: String? = null
    private var phuGoi: String? = null

    private var theoDoi: View? = null
    private var hoi: View? = null
    private val demHoi = object : Runnable { override fun run() { veHoi(); if (hoi != null) h.postDelayed(this, 1_000) } }
    private var hoiHanLuc = 0L

    override fun onServiceConnected() {
        dangChay = this; DichVuNhip.batDau(this); xet(); ganTheoDoi()
        TuDangXuatMay.hanHoiDangMo().takeIf { it > 0 }?.let { moHoi(it) }   // #1008 trợ năng nối lại khi đang hỏi ⇒ hiện lại hộp
    }
    override fun onDestroy() {
        an(); boHoi(); goTheoDoi(); if (dangChay === this) dangChay = null
        // #1369: Trợ năng bị tắt (Con tắt trong Cài đặt) ⇒ dịch vụ nhịp xét lại ngay: quyền đổi ⇒ nhịp ⇒ Ba Mẹ được báo
        //     Máy hết ghép (đã gỡ bằng mã / chưa ghép) ⇒ không bật dịch vụ tiền cảnh «Ba Mẹ quản lý máy này» (#1093)
        try { if (Kho(applicationContext).daGhep) DichVuNhip.apNgay(applicationContext) } catch (_: Exception) {}
        super.onDestroy()
    }
    override fun onInterrupt() {}

    override fun onAccessibilityEvent(e: AccessibilityEvent?) {
        if (e == null) return
        val g = e.packageName?.toString()
        // #1008: chạm / gõ (mọi app) hoặc app khác lên tiền cảnh = bé còn dùng máy (chỉ lấy GIỜ, không đọc nội dung). Không tính cửa sổ của
        //     systemui (thông báo nổi «Con còn dùng không?») hay của chính AiiGrow (hộp hỏi, màn chặn) — không thì hộp tự đóng, không bao giờ hết giờ.
        //     Cuộn của app khác vẫn tính (đọc / xem video chỉ cuộn) — băng chuyền tự cuộn chỉ làm chậm lúc đăng xuất, không đá bé đang dùng ra.
        if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            if (e.eventType != AccessibilityEvent.TYPE_VIEW_SCROLLED || g != packageName && g != "com.android.systemui") TuDangXuatMay.thaoTac()
            return
        }
        if (g == null || g == "com.android.systemui") return
        if (g != packageName) TuDangXuatMay.thaoTac()
        goiTienCanh = g
        xet()
    }

    /** Device Owner: setPackagesSuspended đã chặn — trợ năng chỉ phủ khi KHÔNG là Device Owner. */
    private fun xet() {
        if (QuanTri.laDeviceOwner(this)) { an(); return }
        val ht = HienThi.doc(Kho(this).hienThi) ?: run { an(); return }
        val g = goiTienCanh
        when {
            ht.khoaCaMay && ht.dangKhoaThat && (g == null || g !in GOI_LUON_CHO) -> hien(ht, null)
            g != null && g in ht.goiChan -> { performGlobalAction(GLOBAL_ACTION_HOME); hien(ht, g) }
            else -> an()
        }
    }

    private fun hien(ht: HienThi, goi: String?) {
        val v = phu ?: GiaoDien.ManKhoaView(this,
            onXin = { an(); startActivity(Intent(this, ManChinh::class.java).putExtra("xin", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) },
            onVe = { an(); performGlobalAction(GLOBAL_ACTION_HOME) },
        ).also {
            phu = it
            val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.OPAQUE)
            val wm = getSystemService(WINDOW_SERVICE) as WindowManager
            wm.addView(it.goc, lp)
            // #1008: hộp «Con còn dùng không?» đang mở ⇒ đưa lên trên màn chặn vừa phủ (bé vẫn thấy và bấm được «Con vẫn đang dùng»)
            hoi?.let { v -> try { val l = v.layoutParams; wm.removeView(v); wm.addView(v, l) } catch (_: Exception) {} }
        }
        phuGoi = goi
        v.ve(ht, goi)
        v.nutVe?.visibility = if (ht.khoaCaMay && ht.dangKhoaThat) android.view.View.GONE else android.view.View.VISIBLE
    }

    private fun an() {
        phu?.huy()
        phu?.let { try { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(it.goc) } catch (_: Exception) {} }
        phu = null; phuGoi = null
    }

    /** #1008: ô 1×1 trong suốt nhận ACTION_OUTSIDE cho MỌI lần chạm màn hình (toạ độ hệ thống xoá về 0 — chỉ biết «có chạm») ⇒ đếm không thao tác
     *  đúng cả với game / app không phát sự kiện trợ năng. Không chặn chạm (NOT_TOUCH_MODAL, không nhận tiêu điểm). */
    private fun ganTheoDoi() {
        if (theoDoi != null) return
        val v = View(this).apply { setOnTouchListener { _, _ -> TuDangXuatMay.thaoTac(); false } }
        val lp = WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSPARENT).apply { gravity = Gravity.TOP or Gravity.START }
        try { (getSystemService(WINDOW_SERVICE) as WindowManager).addView(v, lp); theoDoi = v } catch (_: Exception) {}
    }

    private fun goTheoDoi() {
        theoDoi?.let { try { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(it) } catch (_: Exception) {} }
        theoDoi = null
    }

    /** #1008 hộp «Con còn dùng không?» phủ trên cùng (trên cả màn chặn). Chạm bất kỳ đâu trên hộp cũng tính là còn dùng. */
    private fun moHoi(hanLuc: Long) {
        hoiHanLuc = hanLuc
        if (hoi == null) {
            val c = this
            val the = GiaoDien.the(c).apply {
                orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
                addView(GiaoDien.chu(c, TuDangXuatChu.TIEU, 22f, dam = true).apply { gravity = Gravity.CENTER })
                addView(GiaoDien.chu(c, TuDangXuatChu.PHU, 15f, GiaoDien.CHU_PHU).apply { gravity = Gravity.CENTER; setPadding(0, GiaoDien.dp(c, 8), 0, GiaoDien.dp(c, 8)) })
                addView(GiaoDien.chu(c, "", 16f).apply { gravity = Gravity.CENTER; tag = "dem"; setPadding(0, 0, 0, GiaoDien.dp(c, 16)) })
                addView(GiaoDien.nut(c, TuDangXuatChu.NUT_GIU) { DichVuNhip.giuLai(c) })
            }
            val goc = FrameLayout(c).apply {
                setBackgroundColor(0x99000000.toInt())
                setOnClickListener { DichVuNhip.giuLai(c) }
                addView(the, FrameLayout.LayoutParams(GiaoDien.dp(c, 340), FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
            }
            val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT)
            try { (getSystemService(WINDOW_SERVICE) as WindowManager).addView(goc, lp); hoi = goc } catch (_: Exception) { return }
        }
        h.removeCallbacks(demHoi); demHoi.run()
    }

    private fun veHoi() {
        val giay = ((hoiHanLuc - System.currentTimeMillis() + 999) / 1000).toInt().coerceAtLeast(0)
        (hoi?.findViewWithTag<TextView>("dem"))?.text = TuDangXuatChu.demNguoc(giay)
    }

    private fun boHoi() {
        h.removeCallbacks(demHoi)
        hoi?.let { try { (getSystemService(WINDOW_SERVICE) as WindowManager).removeView(it) } catch (_: Exception) {} }
        hoi = null
    }

    companion object {
        @Volatile private var dangChay: TroNang? = null

        fun hienHoi(hanLuc: Long) { dangChay?.let { s -> s.h.post { s.moHoi(hanLuc) } } }
        fun anHoi() { dangChay?.let { s -> s.h.post { s.boHoi() } } }

        /** Dịch vụ nhịp gọi sau mỗi vòng (luồng bất kỳ). */
        fun capNhat() { dangChay?.let { s -> s.h.post { s.xet() } } }

        fun dangBat(ctx: Context): Boolean {
            val ds = Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
            val ten = ComponentName(ctx, TroNang::class.java)
            return ds.split(':').any { ComponentName.unflattenFromString(it) == ten }
        }
    }
}
