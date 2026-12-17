package vn.aiilab.aiigrow.maycon.logic

import java.text.Normalizer

// #1367 — máy Android cài thường (Quản trị thiết bị + Trợ năng, không Device Owner): bé tự gỡ khoá qua Cài đặt theo 3 đường
// (tắt quyền quản trị, tắt Trợ năng, gỡ / buộc dừng / xoá dữ liệu AiiGrow). Trợ năng nhận ra đúng các trang đó ⇒ phủ màn «Trang này cần Ba Mẹ».
// Logic thuần (test JVM): chỉ xét CHỮ trên cửa sổ của Cài đặt / trình gỡ app / màn hình chính, theo nhiều hãng (Pixel/AOSP, Samsung, Xiaomi,
// Oppo/Realme, Vivo, Huawei) và ngôn ngữ (vi, en + vài tiếng hay gặp). Luật chung: trang KHÔNG nhắc tên AiiGrow thì không bao giờ chặn
// ⇒ Wi-Fi, âm lượng, độ sáng, thông tin app khác… dùng bình thường.

/** Trang nhạy cảm — `ten` ghi vào Nhật ký máy cho Ba Mẹ. */
enum class TrangNhayCam(val ten: String) {
    QUAN_TRI("tắt quyền quản trị thiết bị của AiiGrow"),
    TRO_NANG("tắt Trợ năng của AiiGrow"),
    THONG_TIN_APP("Thông tin ứng dụng AiiGrow (gỡ / buộc dừng / xoá dữ liệu)"),
    GO_APP("gỡ AiiGrow"),
}

/** Ba Mẹ nhập mã đúng trên màn chặn ⇒ cho qua các trang này trong 5 phút. */
const val CHO_QUA_CAI_DAT_MS = 5 * 60_000L

/** Tối đa số nút đọc mỗi lần quét một cửa sổ (trang Cài đặt vài chục nút; chặn trường hợp cây lớn bất thường). */
const val QUET_NUT_TOI_DA = 400

/** Chữ thường, bỏ dấu tiếng Việt (đ → d), gộp khoảng trắng — so khớp không phụ thuộc dấu / hoa thường / NBSP. */
fun boDau(s: String): String {
    val d = Normalizer.normalize(s.replace('đ', 'd').replace('Đ', 'D'), Normalizer.Form.NFD)
    return d.replace(Regex("\\p{Mn}+"), "").lowercase().replace(Regex("[\\s\\u00A0]+"), " ").trim()
}

/** Tên AiiGrow như hệ thống hiện (đã bỏ dấu): nhãn app («AiiGrow Con») và nhãn dịch vụ Trợ năng («AiiGrow — màn chặn»). */
data class NhanAiiGrow(val tenApp: String, val tenTroNang: String) {
    val app = boDau(tenApp)
    val troNang = boDau(tenTroNang)
}

/** App Cài đặt / quản lý ứng dụng của các hãng (nơi có trang Trợ năng, Quản trị thiết bị, Thông tin ứng dụng). */
fun laGoiCaiDat(g: String): Boolean = !g.contains("launcher") && (
    g.startsWith("com.android.settings") || g.startsWith("com.samsung.android.settings") ||
        g == "com.miui.securitycenter" || g == "com.miui.securitycore" || g == "com.xiaomi.misettings" ||
        g.startsWith("com.coloros.") || g.startsWith("com.oplus.") || g.startsWith("com.oppo.") || g.startsWith("com.realme.") ||
        g == "com.huawei.systemmanager" || g.startsWith("com.vivo.") || g.startsWith("com.iqoo."))

/** Trình cài / gỡ ứng dụng của hệ thống (hộp «Bạn có muốn gỡ ứng dụng này?»). */
fun laGoiGoApp(g: String): Boolean = g.contains("packageinstaller")

/** Màn hình chính (launcher) — chỉ xét hộp gỡ app riêng của launcher (MIUI, một số máy Oppo / Vivo). */
fun laGoiManHinhChinh(g: String, home: String?): Boolean =
    (home != null && g == home) || g.contains("launcher") || g == "com.miui.home" || g == "com.mi.android.globallauncher"

/** Có cần đọc chữ của cửa sổ app này không (chỉ 3 nhóm trên — app khác của bé không đọc). */
fun canDocCuaSo(g: String, home: String?): Boolean = laGoiCaiDat(g) || laGoiGoApp(g) || laGoiManHinhChinh(g, home)

// ---- từ khoá (đã bỏ dấu)
/** Nút / câu gỡ app. Không dùng «go» trơn (trùng «gõ»), không dùng «remove» trơn (trùng «Remove animations» của trang Trợ năng). */
private val GO = listOf("uninstall", "go cai dat", "go bo cai dat", "go ung dung", "go app", "deinstall", "desinstal", "disinstall",
    "卸载", "解除安装", "удалить")
/** Nút làm AiiGrow ngừng chạy / mất dữ liệu ghép máy trên trang Thông tin ứng dụng và trang Bộ nhớ của nó. */
private val DUNG_XOA = listOf("force stop", "buoc dung", "buoc dong", "dung bat buoc", "buoc thoat", "clear data", "clear storage",
    "xoa du lieu", "xoa bo nho", "xoa tat ca du lieu", "stoppen erzwingen", "forzar detencion", "强行停止", "清除数据")
/** Trang huỷ kích hoạt quản trị thiết bị (DeviceAdminAdd khi app đang là quản trị). */
private val HUY_QUAN_TRI = listOf("deactivate", "huy kich hoat", "vo hieu hoa", "tat ung dung quan tri", "tat quyen quan tri",
    "deaktivieren", "desactivar", "停用", "取消激活")
/** Động từ đứng trước / sau nhãn dịch vụ Trợ năng: công tắc «Use X» / «Sử dụng X», hộp «Stop X?» / «Dừng X?» / «Tắt X?», «Phím tắt X». */
private val TRUOC_TRO_NANG = listOf("use", "su dung", "dung", "stop", "turn off", "turn on", "tat", "bat", "phim tat", "phim tat cho",
    "shortcut for", "verwenden", "usar", "使用", "停止")
private val SAU_TRO_NANG = listOf("shortcut", "phim tat", "kurzbefehl")

/** Chữ đứng riêng một nút (nhãn nút ≤ 60 ký tự, vd «Hủy kích hoạt ứng dụng quản trị thiết bị này») khớp một từ khoá — không khớp câu dài có từ đó. */
private fun nutKhop(chu: List<String>, tu: List<String>) = chu.any { c -> c.length <= 60 && tu.any { c == it || c.startsWith("$it ") || c.endsWith(" $it") } }
private fun coTu(chu: List<String>, tu: List<String>) = chu.any { c -> tu.any { c.contains(it) } }

/** Một dòng chữ là «<động từ> <nhãn Trợ năng>» / «<nhãn> shortcut» (bỏ dấu câu cuối như «?»). */
private fun laCongTacTroNang(c: String, nhan: String): Boolean {
    val i = c.indexOf(nhan)
    if (i < 0) return false
    val truoc = c.substring(0, i).trim().trimEnd(':', '"', '“', '«').trim()
    val sau = c.substring(i + nhan.length).trim().trimStart('"', '”', '»').trimEnd('?', '？', '.', '!').trim()
    return (truoc.isNotEmpty() && TRUOC_TRO_NANG.any { truoc == it || truoc.endsWith(" $it") }) || (sau.isNotEmpty() && SAU_TRO_NANG.any { sau == it || sau.startsWith("$it ") })
}

/**
 * Xét một cửa sổ: `goi` app sở hữu, `lop` tên lớp cửa sổ (từ sự kiện; có thể null), `chuGoc` mọi chữ đọc được (text + contentDescription +
 * tiêu đề cửa sổ), `laAdmin` AiiGrow đang giữ quyền quản trị thiết bị. Trả trang nhạy cảm hoặc null (không chặn).
 */
fun xetTrangNhayCam(goi: String, lop: String?, chuGoc: List<String>, nhan: NhanAiiGrow, home: String?, laAdmin: Boolean): TrangNhayCam? {
    val chu = chuGoc.asSequence().map(::boDau).filter { it.isNotEmpty() }.toList()
    // tên AiiGrow không có trên cửa sổ ⇒ không phải trang của AiiGrow (trang của app khác, Wi-Fi, âm lượng…)
    if (chu.none { it.contains("aiigrow") }) return null
    val lopThuong = lop.orEmpty()

    if (laGoiGoApp(goi)) return if (coTu(chu, GO) && chu.any { it.contains(nhan.app) || it.contains("aiigrow") }) TrangNhayCam.GO_APP else null

    if (laGoiCaiDat(goi)) {
        // 1. Trợ năng: công tắc / hộp tắt / phím tắt của đúng dịch vụ AiiGrow
        if (chu.any { laCongTacTroNang(it, nhan.troNang) }) return TrangNhayCam.TRO_NANG
        // 2. Quản trị thiết bị: trang DeviceAdminAdd (mọi hãng dùng lớp AOSP) hoặc nút «Huỷ kích hoạt» cạnh tên AiiGrow — chỉ khi đang là quản trị
        //    (lúc Ba Mẹ BẬT quyền lần đầu cũng là DeviceAdminAdd ⇒ không chặn)
        if (laAdmin && chu.any { it.contains(nhan.app) } && (lopThuong.contains("DeviceAdminAdd") || nutKhop(chu, HUY_QUAN_TRI))) return TrangNhayCam.QUAN_TRI
        // 3. Thông tin ứng dụng AiiGrow (và trang Bộ nhớ của nó): có tên app + nút Gỡ / Buộc dừng / Xoá dữ liệu
        if (chu.any { it.contains(nhan.app) } && (nutKhop(chu, GO) || nutKhop(chu, DUNG_XOA))) return TrangNhayCam.THONG_TIN_APP
        // hộp «Gỡ cài đặt AiiGrow Con?» do app quản lý ứng dụng của hãng tự vẽ
        if (chu.any { it.contains(nhan.app) && GO.any { g -> it.contains(g) } }) return TrangNhayCam.GO_APP
        return null
    }

    // Màn hình chính: chỉ hộp gỡ của launcher — tên app và chữ «gỡ» CÙNG một dòng (icon AiiGrow nằm trên màn hình chính không tính)
    if (laGoiManHinhChinh(goi, home) && chu.any { it.contains(nhan.app) && GO.any { g -> it.contains(g) } }) return TrangNhayCam.GO_APP
    return null
}

/** Ba Mẹ đã mở bằng mã (hạn `den`, giờ máy) ⇒ không chặn. */
fun dangChoQua(den: Long, now: Long): Boolean = now < den
