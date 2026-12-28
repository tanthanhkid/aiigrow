package vn.aiilab.aiigrow.maycon

import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import vn.aiilab.aiigrow.maycon.logic.HINH_TOI_DA
import vn.aiilab.aiigrow.maycon.logic.KetChon
import vn.aiilab.aiigrow.maycon.logic.cungMayChu
import vn.aiilab.aiigrow.maycon.logic.duocMienChan
import vn.aiilab.aiigrow.maycon.logic.duongMoLai
import vn.aiilab.aiigrow.maycon.logic.duongTre
import vn.aiilab.aiigrow.maycon.logic.gopHinhChon
import vn.aiilab.aiigrow.maycon.logic.jsDuaHinh
import vn.aiilab.aiigrow.maycon.logic.soHinhChoTu
import java.net.URLEncoder

/**
 * Mở màn Con (Nhiệm vụ / Nộp bài / Quà / Chơi…) — mục 1 BANG-TINH-NANG-OS:
 *  • app AiiGrow (Expo, `mobile/`) có trên máy và nhận `aiigrow://tre/<đường>` ⇒ mở thẳng app đó;
 *  • không thì mở web `/tre/<đường>` của chính máy chủ đã ghép trong WebView riêng của AiiGrow Con, kèm phiên Con lấy bằng token máy
 *    (`phien-web`, như khung Kid của agent-win) ⇒ Con không phải chọn hồ sơ + PIN. WebView riêng: không phụ thuộc Chrome (có thể đang bị chặn)
 *    và chỉ đi trong đúng máy chủ AiiGrow — không thành trình duyệt vượt lọc web.
 *
 * #1467 gửi hình: «Chụp hình» mở camera của máy, «Chọn từ thư viện» mở Photo Picker (HinhMay.kt). Gói đó đang bị chặn thì được miễn riêng trong lúc
 * chọn (MienChanMay.kt). Màn hay tiến trình bị hệ thống dựng lại giữa chừng: mở lại đúng trang (hình đã chọn trang tự nhớ — nhap-hinh.ts), hình vừa
 * chụp / chọn được đưa vào ô của trang mới.
 */
class ManTre : Activity() {
    private var web: WebView? = null
    private val h = Handler(Looper.getMainLooper())
    private var choTep: ValueCallback<Array<Uri>>? = null
    /** Lần chụp đang chờ: tên tệp giao cho camera (null = đang chọn thư viện / không chờ gì) và gói camera. */
    private var tepChup: String? = null
    private var goiCamera: String? = null
    /** Trang phải mở lại sau khi màn được dựng lại (null = theo `duongMuon`). */
    private var duongLai: String? = null
    /** Hình có rồi mà ô chọn tệp cũ đã mất ⇒ chờ trang mới; trang đọc qua shouldInterceptRequest (luồng khác). */
    @Volatile private var hinhCho: List<Uri> = emptyList()
    /** Số của lần chọn đang chờ đưa vào trang (jsDuaHinh). */
    private var dotHinh = 0
    private var lanHongWeb = 0
    private var duongMuon = "nha"            // màn Con muốn mở (đổi khi mở lại từ thông báo / nút khác)
    private var phienCon: String? = null     // phiên Con từ phien-web (null = chưa lấy / không lấy được)
    private var daLayPhien = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        dangMo = this
        val duong = duongTre(intent?.getStringExtra(DUONG))
        if (savedInstanceState != null) {
            duongMuon = duong
            duongLai = savedInstanceState.getString(LUU_DUONG)
            tepChup = savedInstanceState.getString(LUU_TEP); goiCamera = savedInstanceState.getString(LUU_CAMERA)
            moWeb(); return
        }
        val deep = Intent(Intent.ACTION_VIEW, Uri.parse("aiigrow://tre/$duong"))
        // chỉ đúng app AiiGrow chính thức (không để app lạ đăng ký aiigrow:// chiếm lối vào)
        val app = packageManager.queryIntentActivities(deep.setPackage(GOI_APP_AIIGROW), 0).firstOrNull()
        if (app != null) {
            try { startActivity(deep.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); return } catch (_: Exception) {}
        }
        duongMuon = duong
        moWeb()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(LUU_DUONG, dangXem())
        outState.putString(LUU_TEP, tepChup); outState.putString(LUU_CAMERA, goiCamera)
    }

    /** Trang con đang xem; chưa tải xong lần mở lại trước ⇒ vẫn là trang đó. */
    private fun dangXem(): String? = duongMoLai(web?.url, Kho(this).mayChu) ?: duongLai

    /** singleTask: mở lại từ thông báo / nút khác ⇒ đi đúng màn mới (không giữ trang cũ). */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent); setIntent(intent)
        duongMuon = duongTre(intent.getStringExtra(DUONG)); duongLai = null; hinhCho = emptyList()
        if (daLayPhien) taiTrang()   // chưa lấy xong phiên ⇒ luồng lấy phiên tự mở đúng màn mới khi xong
    }

    private fun taiTrang() {
        val w = web ?: return
        val duong = duongLai ?: "/tre/$duongMuon"
        w.loadUrl(Kho(this).mayChu.trimEnd('/') + duong + (phienCon?.let { (if ('?' in duong) "&" else "?") + "phien=" + URLEncoder.encode(it, "UTF-8") } ?: ""))
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun moWeb() {
        val k = Kho(this)
        val goc = k.mayChu.trimEnd('/')
        HinhMay.donCu(this)
        val w = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.setSupportMultipleWindows(false)
            settings.allowFileAccess = false
            webViewClient = object : WebViewClient() {
                // chỉ trong máy chủ AiiGrow; liên kết ra ngoài bị bỏ (Con dùng Chrome — nơi có lọc web)
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = !cungMayChu(r.url.toString(), goc)
                override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) {
                    if (r.isForMainFrame) v.loadDataWithBaseURL(null, TRANG_LOI, "text/html", "utf-8", null)
                }
                /** Hình đang chờ đưa vào trang (logic/ChonHinh.kt › jsDuaHinh) — chỉ các hình con vừa chọn, chỉ trong WebView này. */
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
                    val i = soHinhChoTu(r.url.path) ?: return null
                    if (!cungMayChu(r.url.toString(), goc)) return null
                    val u = hinhCho.getOrNull(i) ?: return null
                    return try { WebResourceResponse("image/jpeg", null, contentResolver.openInputStream(u)) } catch (_: Exception) { null }
                }
                /** Máy yếu: hệ thống dừng tiến trình vẽ web lúc camera đang mở. Không xử lý thì cả AiiGrow (cả dịch vụ chặn) bị tắt theo. */
                override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
                    if (v !== web) return true
                    duongLai = dangXem()
                    boWeb()
                    if (++lanHongWeb > 3) finish() else if (!isFinishing) moWeb()
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                    traTep(null); choTep = cb
                    if (!moChonHinh(p.isCaptureEnabled, p.mode == FileChooserParams.MODE_OPEN_MULTIPLE)) traTep(null)   // luôn trả lời, không để ô chọn tệp treo
                    return true
                }
            }
        }
        web = w
        setContentView(FrameLayout(this).apply {
            setBackgroundColor(Diu.NEN)
            addView(w, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            setOnApplyWindowInsetsListener { v, i -> @Suppress("DEPRECATION") v.setPadding(0, i.systemWindowInsetTop, 0, i.systemWindowInsetBottom); i }
        })
        Thread {
            // phiên Con 12 giờ (POST phien-web) — lỗi (mất mạng / máy dùng chung chưa chọn Con) ⇒ web tự hỏi hồ sơ + PIN
            val phien = if (k.token == null || k.cheDoThu) null else try { MayChu(goc, k.token).goi("phien-web", org.json.JSONObject()).optString("phienCon").ifBlank { null } } catch (_: Exception) { null }
            runOnUiThread { if (!isFinishing && web === w) { phienCon = phien; daLayPhien = true; taiTrang() } }
        }.start()
    }

    private fun bao(cau: String) = Toast.makeText(this, cau, Toast.LENGTH_LONG).show()

    /** Trả hình cho ô chọn tệp của trang (null = con huỷ). */
    private fun traTep(ds: Array<Uri>?) { val cb = choTep ?: return; choTep = null; try { cb.onReceiveValue(ds) } catch (_: Exception) {} }

    /** Mở camera (`chup`) hoặc bộ chọn hình; false = không mở được (đã nói lý do với con). */
    private fun moChonHinh(chup: Boolean, nhieu: Boolean): Boolean {
        var noi: Uri? = null
        var tep: java.io.File? = null
        // không mở được ⇒ thu quyền ghi đã giao cho camera, bỏ tệp rỗng, nói lý do
        fun khongMo(cau: String): Boolean {
            noi?.let { HinhMay.thuQuyen(this, it) }
            tep?.delete()
            bao(cau)
            return false
        }
        try {
            val y = if (chup) {
                val t = HinhMay.tepMoi(this)
                tep = t
                val u = HinhMay.uri(this, t)
                noi = u
                HinhMay.yDinhChup(this, u)
            } else HinhMay.yDinhThuVien(this, nhieu)
            val goi = y?.component?.packageName
            if (y == null || goi == null) {
                return khongMo(if (chup) "Máy này chưa có camera. Con chọn hình từ thư viện nhé." else "Máy chưa mở được thư viện hình. Con chụp hình nhé.")
            }
            val ht = HienThi.doc(Kho(this).hienThi)
            val biChan = ht != null && goi in ht.goiChan
            // máy đang khoá / hết giờ ⇒ giữ nguyên luật chặn, gửi hình không phải cách mở máy
            if (biChan && !duocMienChan(ht!!.trangThai, ht.dangKhoaThat)) {
                return khongMo(if (chup) "Camera đang tạm dừng. Con chọn hình từ thư viện, hoặc chụp khi máy mở lại nhé." else "Thư viện hình đang tạm dừng. Con thử lại khi máy mở lại nhé.")
            }
            tepChup = tep?.name; goiCamera = if (chup) goi else null
            if (biChan) MienChanMay.batDau(this, goi)
            startActivityForResult(y, CHON_TEP)
            return true
        } catch (e: Exception) {
            NhatKy.canh("AiiGrowHinh", "mở camera / bộ chọn hình lỗi", e)
            MienChanMay.ket(this, KetChon.XONG)
            tepChup = null; goiCamera = null
            return khongMo(if (chup) "Máy chưa mở được camera. Con chọn hình từ thư viện nhé." else "Máy chưa mở được thư viện hình. Con chụp hình nhé.")
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != CHON_TEP) return
        MienChanMay.ket(this, KetChon.XONG)
        val ten = tepChup; val camera = goiCamera
        tepChup = null; goiCamera = null
        val tep = ten?.let { HinhMay.tep(this, it) }
        tep?.let { HinhMay.thuQuyen(this, HinhMay.uri(this, it)) }
        val clip = data?.clipData
        val co = if (resultCode != RESULT_OK) emptyList()
        else gopHinhChon(tep?.takeIf { it.length() > 0 }?.let { HinhMay.uri(this, it).toString() },
            if (clip == null) emptyList() else (0 until clip.itemCount).map { clip.getItemAt(it).uri?.toString() }, data?.data?.toString())
        // trình chọn tệp của máy cũ không giới hạn số hình ⇒ cắt trước khi đổi / thu nhỏ
        val ds = co.take(HINH_TOI_DA)
        if (co.size > ds.size) bao("Mỗi lần gửi nhiều nhất $HINH_TOI_DA hình nên máy lấy $HINH_TOI_DA hình đầu.")
        if (ds.isEmpty()) {
            tep?.delete()
            if (camera != null && HinhMay.cameraChuaCoQuyen(this, camera))
                bao("Camera chưa được phép dùng. Nhờ Ba Mẹ mở quyền Camera cho app Camera trong Cài đặt máy. Con vẫn chọn hình từ thư viện được.")
            traTep(null)
            return
        }
        val cb = choTep
        choTep = null
        Thread {
            val hinh = ds.map { HinhMay.sangJpeg(applicationContext, Uri.parse(it)) }
            if (tep != null && hinh.none { it == HinhMay.uri(applicationContext, tep) }) tep.delete()   // đã có bản thu nhỏ
            runOnUiThread {
                // `cb` null: màn vừa được dựng lại, hoặc web chết lúc đang chọn ⇒ không còn ai nhận ⇒ chờ trang mới
                if (cb != null) try { cb.onReceiveValue(hinh.toTypedArray()) } catch (_: Exception) {}
                else { hinhCho = hinh; dotHinh++; duaHinh(ten != null, hinh.size, dotHinh, 0) }
            }
        }.start()
    }

    /** Đưa hình đang chờ vào ô của trang khi trang vẽ xong (thử lại tối đa ~40 giây, tính cả lúc lấy phiên + tải trang). */
    private fun duaHinh(chup: Boolean, so: Int, dot: Int, lan: Int) {
        if (isFinishing || isDestroyed || dot != dotHinh || hinhCho.isEmpty()) return
        val het = { hinhCho = emptyList() }
        val hong = { het(); bao("Chưa đưa được hình vào bài. Con chọn lại hình nhé.") }
        if (lan >= 80) { hong(); return }
        val sau = { h.postDelayed({ duaHinh(chup, so, dot, lan + 1) }, 500) }
        val w = web
        if (w == null) { sau(); return }
        w.evaluateJavascript(jsDuaHinh(chup, so, dot)) { kq ->
            if (dot == dotHinh) when (kq) { "\"xong\"" -> het(); "\"loi\"" -> hong(); else -> sau() }
        }
    }

    /** Hết miễn chặn vì con rời đi / hết hạn / máy khoá: đóng camera hay bộ chọn đang mở (MienChanMay). */
    private fun dongChon(lyDo: KetChon) {
        finishActivity(CHON_TEP)
        traTep(null)
        if (lyDo == KetChon.HET_HAN) bao("Con chọn hình hơi lâu nên máy đóng lại rồi. Con bấm chọn lại nhé.")
    }

    private fun boWeb() {
        choTep = null
        web?.let { it.stopLoading(); (it.parent as? ViewGroup)?.removeView(it); it.destroy() }
        web = null; daLayPhien = false
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { val w = web; if (w != null && w.canGoBack()) w.goBack() else super.onBackPressed() }

    override fun onDestroy() {
        if (dangMo === this) dangMo = null
        if (isFinishing) MienChanMay.ket(this, KetChon.XONG)   // hệ thống tự dựng lại màn thì camera vẫn đang mở ⇒ giữ lượt miễn (vẫn hết theo hạn / Home)
        h.removeCallbacksAndMessages(null)
        boWeb()
        super.onDestroy()
    }

    companion object {
        const val DUONG = "duong"
        /** App AiiGrow (Expo, mobile/app.json › android.package). */
        const val GOI_APP_AIIGROW = "vn.aiilab.aiigrow"
        private const val CHON_TEP = 41
        private const val LUU_DUONG = "duongLai"
        private const val LUU_TEP = "tepChup"
        private const val LUU_CAMERA = "goiCamera"
        private var dangMo: ManTre? = null   // chỉ luồng giao diện

        /** Đóng camera / bộ chọn hình mà màn con đang mở (luồng giao diện). Màn con đã bị hệ thống huỷ lúc camera mở ⇒ không còn ai gọi finishActivity:
         *  đóng cả task của màn con (camera nằm trên cùng task đó); chữ và hình đã có trang tự nhớ. */
        fun dongBoChon(ctx: Context, lyDo: KetChon) {
            val m = dangMo
            if (m != null) { m.dongChon(lyDo); return }
            try {
                (ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).appTasks
                    .filter { it.taskInfo.baseIntent.component?.className == ManTre::class.java.name }.forEach { it.finishAndRemoveTask() }
            } catch (e: Exception) { NhatKy.canh("AiiGrowHinh", "đóng camera qua task lỗi", e) }
        }

        private const val TRANG_LOI = "<html><body style='font-family:sans-serif;padding:32px;color:#0a1629;background:#ece4d9'>" +
            "<h2>Chưa mở được</h2><p>Cần mạng để xem nhiệm vụ, nộp bài và đổi quà. Con kiểm tra Wi‑Fi rồi thử lại nhé.</p></body></html>"

        fun mo(ctx: Context, duong: String) =
            ctx.startActivity(Intent(ctx, ManTre::class.java).putExtra(DUONG, duong).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
