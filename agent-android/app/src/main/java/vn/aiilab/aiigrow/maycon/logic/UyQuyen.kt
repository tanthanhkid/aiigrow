package vn.aiilab.aiigrow.maycon.logic

// #1369: Con tắt quyền của AiiGrow (Quản trị thiết bị, Trợ năng, Truy cập dữ liệu sử dụng) ⇒ báo máy chủ NGAY, không chờ nhịp 60 giây kế tiếp.
//     Máy chủ thấy vấn đề mới trong nhịp ⇒ cảnh báo «Cần Ba Mẹ để ý» + đẩy thông báo về điện thoại Ba Mẹ (server/lib/tuan-thu.ts › nhanNhip).

/** Trạng thái quyền máy gửi kèm nhịp (`thanhPhan` trong thanNhip). */
data class UyQuyen(val deviceOwner: Boolean, val admin: Boolean, val troNang: Boolean, val usage: Boolean)

/** Hai lượt ép nhịp vì quyền đổi cách nhau ít nhất chừng này (mất mạng ⇒ không ép lại mỗi vòng 5 giây). */
const val EP_QUYEN_CACH_MS = 10_000L

/**
 * Vòng áp luật (5 giây) có nên ép một nhịp ngay không: quyền hiện tại khác lần đã báo máy chủ thành công.
 * `daGui` null = chưa báo lần nào từ khi dịch vụ bật (nhịp đầu tiên tự đi ngay, không cần ép). `lanEp` = mốc lần ép trước (0 = chưa).
 * Mọi mốc giờ do người gọi truyền (không dùng đồng hồ thật).
 */
fun nenEpNhipViQuyen(daGui: UyQuyen?, hienTai: UyQuyen, now: Long, lanEp: Long): Boolean =
    daGui != null && daGui != hienTai && (lanEp == 0L || now - lanEp >= EP_QUYEN_CACH_MS || now < lanEp)
