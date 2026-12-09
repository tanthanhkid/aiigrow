package vn.aiilab.aiigrow.maycon

import android.content.Context
import vn.aiilab.aiigrow.maycon.logic.KetQuaMoOffline
import vn.aiilab.aiigrow.maycon.logic.MoTamOffline
import vn.aiilab.aiigrow.maycon.logic.cauMaBaMeOffline

/**
 * Mã Ba Mẹ lúc MẤT MẠNG (#1093, như agent-win TryMaOffline): kiểm ngay trên máy bằng bí mật đã nhớ, không cần máy chủ. Mã 60 / 30 / 15 đều nhận,
 * mỗi mã một lượt, sai 5 lần trong 10 phút ⇒ chờ + sự kiện «sai_ma_offline». Mã đúng CHỈ là bước xác thực: không mở máy theo số phút của mã —
 * Ba Mẹ chọn tiếp «Mở máy cho Ba Mẹ» / «Đăng xuất và gỡ máy» (PinMay). Bỏ hẳn «mở tạm bằng mã» cho Con.
 */
object MoMaOffline {
    private val khoa = Any()

    /** Máy rời gia đình / ghép lại ⇒ quên bí mật + lượt mở cũ (mã của gia đình cũ không mở được máy nữa). */
    fun quen(k: Kho) = synchronized(khoa) { k.maOfflineBiMat = null; k.moTamOffline = null }

    /** Ba Mẹ gõ mã lúc mất mạng: chỉ ghi dấu mã đã dùng + bộ đếm sai, KHÔNG mở cửa sổ mở tạm (moDen = now). Trả kết quả + câu báo. */
    fun xacThucBaMe(ctx: Context, ma: String): Pair<KetQuaMoOffline, String> = synchronized(khoa) {
        val k = Kho(ctx)
        val now = System.currentTimeMillis()
        val (kq, st) = MoTamOffline.doc(k.moTamOffline).thu(k.maOfflineBiMat, ma, now, lechMs = if (k.cheDoThu) 0 else k.lechGioMs)
        // mã đúng ⇒ đóng cửa sổ ngay (giữ dấu mã đã dùng); «đang mở» của lượt cũ không còn — mọi mã từng dùng là DA_DUNG
        k.moTamOffline = (if (kq == KetQuaMoOffline.DA_MO) st.copy(moDen = now) else st).json()
        if (kq == KetQuaMoOffline.SAI && st.choGiay(now) > 0)
            NhatKy.suKien(ctx, "sai_ma_offline", mapOf("may" to (android.os.Build.MODEL ?: "Android"), "soLan" to MoTamOffline.SAI_TOI_DA, "phut" to MoTamOffline.CUA_SO_SAI_PHUT))
        NhatKy.tin("AiiGrowMaOffline", "Ba Mẹ gõ mã offline: $kq")
        val kq2 = if (kq == KetQuaMoOffline.DANG_MO) KetQuaMoOffline.DA_DUNG else kq
        kq2 to cauMaBaMeOffline(kq2, st, now)
    }

    /** Bé rời máy (Đổi người / Đăng xuất / Khoá lại) ⇒ cửa sổ mở bằng mã offline đang chạy kết thúc (giữ dấu mã đã dùng) — bé sau không hưởng. */
    fun dongCuaSo(ctx: Context) = synchronized(khoa) {
        val k = Kho(ctx)
        MoTamOffline.doc(k.moTamOffline).ketThucKhiCoMang(System.currentTimeMillis())?.let { k.moTamOffline = it.json() }
    }

    /** Nhịp máy chủ thành công ⇒ kết thúc lượt mở đang chạy (như agent-win MoTamOffline.KetThucKhiCoMang) + sự kiện «het_ma_offline». */
    fun ketThucKhiCoMang(ctx: Context) = synchronized(khoa) {
        val k = Kho(ctx)
        val now = System.currentTimeMillis()
        val cu = MoTamOffline.doc(k.moTamOffline)
        val moi = cu.ketThucKhiCoMang(now) ?: return@synchronized
        k.moTamOffline = moi.json()
        NhatKy.suKien(ctx, "het_ma_offline", mapOf("may" to (android.os.Build.MODEL ?: "Android"), "ket_thuc" to "co_mang",
            "conPhut" to maxOf(0L, (cu.moDen!! - now) / 60_000).toInt(), "den" to java.time.Instant.ofEpochMilli(cu.moDen).toString()))
    }
}
