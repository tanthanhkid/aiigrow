namespace AiiGrow.Core;

/// <summary>
/// #1095 (thuộc #1091): mã Ba Mẹ 6 số trên máy Con chỉ còn «Đăng xuất» — kết thúc phiên Con, máy về màn chọn tên; không mở tạm 15/30/60,
/// không «Ba Mẹ đang dùng máy». Lớp THUẦN cho lúc MẤT MẠNG (có mạng thì máy chủ làm: POST ba-me-dang-xuat).
/// Kiểm mã bằng bí mật offline như <see cref="MoTamOffline.TryUnlock"/> (mọi biến thể 60/30/15 đều nhận), mỗi mã một lượt, sai 5 lần trong 10 phút phải chờ.
/// Mã đúng ⇒ hạn mở = ngay lúc đó (không mở gì), xoá phiên Con trên máy (<see cref="DangNhapView.Roi"/> — còn báo máy chủ «dang-xuat» khi có mạng lại)
/// và xếp sự kiện <see cref="LoaiSuKien"/> để Ba Mẹ thấy trong nhật ký. Mã sai / đã dùng / đang chờ ⇒ giữ nguyên phiên Con.
/// </summary>
public static class DangXuatBangMa
{
    /// <summary>Loại sự kiện gửi bù (máy chủ: SU_KIEN_MAY.dang_xuat_ma_offline).</summary>
    public const string LoaiSuKien = "dang_xuat_ma_offline";
    public const string DaDangXuat = "Đã đăng xuất — máy về màn chọn tên.";

    /// <summary>Thử mã trên bản cấu hình <paramref name="c"/> (gọi trong khoá đọc – sửa – ghi của ConfigStore). → kết quả + câu cho màn hình.</summary>
    /// <param name="may">Tên máy ghi vào sự kiện.</param>
    public static (KetQuaMoOffline Kq, string Cau) Thu(AgentConfig c, string? code, DateTimeOffset now, string may)
    {
        c.MoTamOffline ??= new MoTamOffline();
        var st = c.MoTamOffline;
        var kq = st.TryUnlock(c.MaOfflineBiMat, code, now);
        // máy đang mở dở bằng mã của bản cũ mà gõ lại đúng mã đó ⇒ mã đã dùng (không đăng xuất bằng mã cũ)
        if (kq == KetQuaMoOffline.DangMo) kq = KetQuaMoOffline.DaDung;
        if (kq == KetQuaMoOffline.DaMo)
        {
            st.UnlockFrom = now;
            st.UnlockUntil = now;   // không mở tạm theo số phút trong mã; mã vẫn nằm trong danh sách đã dùng
            c.Queue.Add(new SuKien { Loai = LoaiSuKien, Luc = now.ToUniversalTime(), ChiTiet = new() { ["may"] = may } });
            c.DangNhap ??= new DangNhapMay();
            DangNhapView.Roi(c.DangNhap, now, baoMayChu: true);
            return (kq, DaDangXuat);
        }
        if (kq == KetQuaMoOffline.Sai && st.WaitSeconds(now) > 0)
            c.Queue.Add(new SuKien
            {
                Loai = "sai_ma_offline", Luc = now.ToUniversalTime(),
                ChiTiet = new() { ["may"] = may, ["soLan"] = MoTamOffline.SaiToiDa.ToString(), ["phut"] = MoTamOffline.CuaSoSaiPhut.ToString() },
            });
        return (kq, st.Cau(kq, now));
    }
}
