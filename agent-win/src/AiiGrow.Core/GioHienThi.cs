using System.Globalization;

namespace AiiGrow.Core;

/// <summary>
/// #978 (thuộc #968): chữ giờ trên app Con theo GIỜ GIA ĐÌNH (`tz` của policy; không có ⇒ giờ máy) — giống nhau trên mọi nền.
/// Lớp THUẦN: mốc «bây giờ» và múi giờ truyền vào (test không dùng đồng hồ thật).
/// </summary>
public static class GioHienThi
{
    private static readonly CultureInfo Iv = CultureInfo.InvariantCulture;

    /// <summary>Múi gia đình từ trạng thái dịch vụ gửi khay (tên IANA + độ lệch dự phòng); không có ⇒ null (= giờ máy).</summary>
    public static TimeZoneInfo? Mui(string? tz, int? tzPhut)
    {
        if (string.IsNullOrWhiteSpace(tz)) return null;
        NgayGiaDinh.DangKy(tz, tzPhut);
        return NgayGiaDinh.Mui(tz);
    }

    /// <summary>Đổi mốc sang giờ gia đình (<paramref name="mui"/> null ⇒ giờ máy).</summary>
    public static DateTimeOffset VeGiaDinh(DateTimeOffset luc, TimeZoneInfo? mui) => mui == null ? luc.ToLocalTime() : TimeZoneInfo.ConvertTime(luc, mui);

    /// <summary>Giờ tin nhắn: hôm nay «20:15» · hôm qua «Hôm qua 20:15» · cũ hơn «02/12 08:30» · khác năm «02/12/2025 08:30».</summary>
    public static string Tin(DateTimeOffset luc, DateTimeOffset now, TimeZoneInfo? mui)
    {
        var l = VeGiaDinh(luc, mui);
        var n = VeGiaDinh(now, mui);
        var gio = l.ToString("HH:mm", Iv);
        if (l.Date == n.Date) return gio;
        if (l.Date == n.Date.AddDays(-1)) return "Hôm qua " + gio;
        return NgayThang(l, n) + " " + gio;
    }

    /// <summary>
    /// Dòng «Khoá tới …» trên màn khoá Ba Mẹ khoá, theo `khoaHetLuc` của policy:
    /// cùng ngày «Khoá tới 21:00» · sáng mai «Khoá tới 06:30 sáng mai» · chiều/tối mai «Khoá tới 14:00 ngày mai» · xa hơn «Khoá tới 05/12 06:30»;
    /// `khoaHetLuc` rỗng ⇒ «Khoá tới khi Ba Mẹ mở».
    /// → null khi KHÔNG biết hạn (máy chủ cũ / gói luật không mang trường này) hoặc hạn đã qua (máy chưa đồng bộ lại) — không đoán.
    /// </summary>
    /// <param name="biet">Phản hồi máy chủ có trường `khoaHetLuc` (kể cả null).</param>
    public static string? KhoaToi(DateTimeOffset? het, bool biet, DateTimeOffset now, TimeZoneInfo? mui)
    {
        if (!biet) return null;
        if (het is not { } h) return KhoaToiKhiBaMeMo;
        if (h <= now) return null;
        var l = VeGiaDinh(h, mui);
        var n = VeGiaDinh(now, mui);
        var gio = l.ToString("HH:mm", Iv);
        if (l.Date == n.Date) return "Khoá tới " + gio;
        if (l.Date == n.Date.AddDays(1)) return "Khoá tới " + gio + (l.Hour < 12 ? " sáng mai" : " ngày mai");
        return "Khoá tới " + NgayThang(l, n) + " " + gio;
    }

    public const string KhoaToiKhiBaMeMo = "Khoá tới khi Ba Mẹ mở";

    /// <summary>«02/12», khác năm với bây giờ thì «02/12/2025».</summary>
    private static string NgayThang(DateTimeOffset l, DateTimeOffset n) => l.ToString(l.Year == n.Year ? "dd/MM" : "dd/MM/yyyy", Iv);
}

/// <summary>#978: mục «Thông tin máy» ở app Con — số bản app, tên máy, ai đang dùng (Ba Mẹ / AiiLab hỗ trợ đọc được ngay).</summary>
public static class ThongTinMayView
{
    public const string Tieu = "Thông tin máy";

    /// <summary>Ba dòng (nhãn, giá trị): «Bản app» · «Tên máy» · «Đang dùng».</summary>
    /// <param name="ban">Số bản đang chạy (vd «0.2.47»).</param>
    /// <param name="nguoiDung"><see cref="LoaiNguoiDung"/> — Ba Mẹ đang dùng máy bằng mã ⇒ «Ba Mẹ».</param>
    public static IReadOnlyList<(string Nhan, string GiaTri)> Dong(string ban, string? tenMay, string? tenBe, string? nguoiDung = null) => new[]
    {
        ("Bản app", string.IsNullOrWhiteSpace(ban) ? "—" : ban.Trim()),
        ("Tên máy", string.IsNullOrWhiteSpace(tenMay) ? "Máy tính này" : tenMay.Trim()),
        // máy dùng chung chưa ai đăng nhập (Chua): TrayState.ChildName còn tên bé của policy cũ ⇒ không hiện tên đó
        ("Đang dùng", nguoiDung == LoaiNguoiDung.BaMe ? "Ba Mẹ" : nguoiDung == LoaiNguoiDung.Chua || string.IsNullOrWhiteSpace(tenBe) ? "Chưa có bé nào" : tenBe.Trim()),
    };

    /// <summary>Một dòng cho menu khay / chỗ hẹp: «Bản app: 0.2.47».</summary>
    public static string Chu((string Nhan, string GiaTri) d) => d.Nhan + ": " + d.GiaTri;
}
