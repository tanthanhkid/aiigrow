package vn.aiilab.aiigrow.maycon.logic

// #1467 — miễn chặn tạm cho ĐÚNG MỘT gói (camera / bộ chọn hình) mà màn con vừa mở để lấy hình gửi Ba Mẹ. Luật thuần, giờ do người gọi truyền
// (đồng hồ đơn điệu, không theo giờ máy). Phần máy: MienChanMay.kt. Chỉ có lượt miễn khi gói đó đang bị chặn; trạng thái chỉ nằm trong bộ nhớ
// ⇒ tiến trình chết là hết miễn.

/** Một lần mở camera / bộ chọn hình tối đa 3 phút. */
const val HAN_CHON_HINH_MS = 3 * 60_000L

data class LuotChon(val goi: String, val moLuc: Long) {
    fun conHan(now: Long): Boolean = now >= moLuc && now - moLuc < HAN_CHON_HINH_MS
}

enum class KetChon { XONG, ROI_DI, HET_HAN, KHOA }

/** Trạng thái máy cho phép miễn không: đang khoá thật (hết giờ, Ba Mẹ khoá, chọn tên…) hoặc máy lệch chuẩn ⇒ không. Đang đếm ngược 60 giây thì còn. */
fun duocMienChan(trangThai: String, dangKhoaThat: Boolean): Boolean = !dangKhoaThat && trangThai != TrangThai.KHONG_TUAN_THU.name

/** Cửa sổ của hệ thống hiện chồng lên bộ chọn (hỏi quyền, bàn phím, thanh thông báo) và chính AiiGrow: không tính là con đã rời đi.
 *  Các gói này KHÔNG được miễn chặn theo. Máy Xiaomi (MIUI / HyperOS) có thể hỏi quyền bằng com.lbe.security.miui — chưa kiểm trên máy thật. */
fun goiChenNgang(goi: String, cuaMinh: String, banPhim: String?): Boolean =
    goi == cuaMinh || goi == "android" || goi == "com.android.systemui" || goi == banPhim ||
        goi == "com.lbe.security.miui" ||
        goi.endsWith(".permissioncontroller") || goi.endsWith(".packageinstaller")

/** Lượt miễn còn không khi `tienCanh` đang ở tiền cảnh (null = không biết). Trả lý do kết thúc, null = còn. */
fun xetLuotChon(l: LuotChon, now: Long, tienCanh: String?, cuaMinh: String, banPhim: String?): KetChon? = when {
    !l.conHan(now) -> KetChon.HET_HAN
    tienCanh != null && tienCanh != l.goi && !goiChenNgang(tienCanh, cuaMinh, banPhim) -> KetChon.ROI_DI
    else -> null
}

/** Lý do trong ACTION_CLOSE_SYSTEM_DIALOGS ⇒ con bấm Home / đa nhiệm / nút nguồn / trợ lý. Kéo thanh thông báo không có lý do ⇒ không tính. */
fun laRoiMan(lyDo: String?): Boolean = lyDo in setOf("homekey", "recentapps", "lock", "assist", "voiceinteraction")

/** Danh sách gói phải tạm dừng lúc này = danh sách chặn trừ đúng gói đang miễn. */
fun truGoiMien(goiChan: Set<String>, goiMien: String?): Set<String> = if (goiMien == null) goiChan else goiChan - goiMien
