namespace AiiGrow.Core;

/// <summary>Một tiến trình khay đang chạy (dịch vụ liệt kê): pid, phiên Windows, đường dẫn exe thật (QueryFullProcessImageName — phản ánh việc bộ cập nhật
/// đổi tên tệp đang chạy sang «.cu-…»), tên tiến trình.</summary>
public sealed record KhayDangChay(int Pid, int Phien, string? Anh, string TenTienTrinh);

/// <summary>
/// #777 (test Nghi 01/12 trên 0.2.45): sau tự cập nhật, khay trong phiên của bé ~9 phút sau mới chạy lại bằng bản mới. Gốc: chỉ KHAY CŨ tự quyết việc chạy lại
/// (TheoDoiExe + ChayLaiKhay) — khay bản cũ hơn #912 hoãn tới khi đóng hết hộp, khay mới hơn vẫn hoãn tối đa 10 phút khi có hộp bé đang dùng; còn dịch vụ
/// (đã chạy bản mới) chỉ bật khay khi phiên KHÔNG có khay nào (TuBatLaiKhay, chỉ phiên trước màn hình), khay cũ «.cu-» vẫn tính là «có khay».
/// Luật mới: dịch vụ bản mới thấy khay cũ (tệp exe của nó đã bị thay) ở BẤT KỲ phiên nào ⇒ cho khay cũ <see cref="ChoTuChayLai"/> để tự chạy lại êm
/// (khay tự chạy lại thì mở lại đúng mục app), quá hạn ⇒ dịch vụ bật khay bản mới trong phiên đó rồi kết thúc khay cũ (app to đang mở thì đóng, hộp bé
/// đang nhập dở mất — đánh đổi có chủ ý để khay mới lên ≤30 giây). Máy đang bị khoá ⇒ hoãn tới khi mở khoá. Khay mới lên trong 10–15 giây sau khi dịch vụ mới chạy.
/// THUẦN: mốc giờ và danh sách tiến trình truyền vào.
/// </summary>
public sealed class ThayKhayCu
{
    /// <summary>Khay cũ (bản có TheoDoiExe) tự chạy lại sau ~3–6 giây khi không có hộp giữ — chờ chừng này cho nó tự làm.</summary>
    public static readonly TimeSpan ChoTuChayLai = TimeSpan.FromSeconds(8);
    /// <summary>Thay không được (phiên không lấy được token, tiến trình không kết thúc được) ⇒ thử lại sau chừng này.</summary>
    public static readonly TimeSpan ThuLaiSau = TimeSpan.FromSeconds(30);

    private readonly Dictionary<int, DateTimeOffset> _thayTu = new();
    private readonly Dictionary<int, DateTimeOffset> _lanThu = new();
    private readonly Dictionary<int, int> _soLan = new();
    /// <summary>Thay một khay cũ không được sau chừng này lần (phiên đang đăng xuất, không lấy được token…) ⇒ thử thưa lại mỗi <see cref="ThuLaiChamSau"/>.</summary>
    public const int ToiDaLan = 3;
    public static readonly TimeSpan ThuLaiChamSau = TimeSpan.FromMinutes(5);

    /// <summary>Khay CŨ: tiến trình khay của thư mục cài mà tệp exe đã bị bộ cập nhật thay (tên / đường dẫn «AiiGrow.Tray.exe.cu-…»).
    /// Khay chạy từ chỗ khác (bản sao tên giống) không phải của ta ⇒ không đụng.</summary>
    public static bool LaCu(KhayDangChay k, string duongKhay)
    {
        if (!k.TenTienTrinh.StartsWith(MotBanKhay.TienToTienTrinh, StringComparison.OrdinalIgnoreCase)) return false;
        if (k.Anh is { Length: > 0 } anh)
        {
            if (!KhayThat.La(anh, duongKhay)) return false;   // không phải khay của thư mục cài
            return !string.Equals(TenTep(anh), TenTep(duongKhay), StringComparison.OrdinalIgnoreCase);   // «AiiGrow.Tray.exe.cu-…»
        }
        return false;   // không đọc được đường dẫn ⇒ không chắc là khay của thư mục cài: không đụng
    }

    private static string TenTep(string duong) => duong.Replace('/', '\\').Split('\\')[^1];

    /// <summary>Khay cũ cần dịch vụ thay NGAY lúc <paramref name="bay"/> (đã ghi mốc lần thử). Khay đã thoát được quên đi.</summary>
    /// <param name="dangGo">Đang gỡ AiiGrow ⇒ không bật khay nào.</param>
    /// <param name="khoa">Máy đang bị AiiGrow khoá: khay cũ đang vẽ màn khoá — thay lúc này để lộ màn hình vài giây ⇒ hoãn tới khi mở khoá (như ChayLaiKhay).</param>
    public IReadOnlyList<KhayDangChay> CanThay(DateTimeOffset bay, IEnumerable<KhayDangChay> dangChay, string duongKhay, bool dangGo = false, bool khoa = false)
    {
        var ds = dangChay.ToList();
        var cu = ds.Where(k => LaCu(k, duongKhay)).ToList();
        // phiên đã có khay BẢN MỚI (khay cũ vừa tự chạy lại, đang thoát) ⇒ không bật thêm khay thứ hai
        var coMoi = ds.Where(k => k.Anh is { Length: > 0 } a && KhayThat.La(a, duongKhay) && !LaCu(k, duongKhay)).Select(k => k.Phien).ToHashSet();
        var con = cu.Select(k => k.Pid).ToHashSet();
        foreach (var pid in _thayTu.Keys.Where(p => !con.Contains(p)).ToList()) { _thayTu.Remove(pid); _lanThu.Remove(pid); _soLan.Remove(pid); }
        if (dangGo || khoa) return Array.Empty<KhayDangChay>();
        var ra = new List<KhayDangChay>();
        foreach (var k in cu)
        {
            var tu = _thayTu.TryGetValue(k.Pid, out var t) ? t : (_thayTu[k.Pid] = bay);
            if (bay - tu < ChoTuChayLai || coMoi.Contains(k.Phien)) continue;
            var n = _soLan.TryGetValue(k.Pid, out var c) ? c : 0;
            if (_lanThu.TryGetValue(k.Pid, out var lan) && bay - lan < (n >= ToiDaLan ? ThuLaiChamSau : ThuLaiSau)) continue;
            _soLan[k.Pid] = n + 1;
            _lanThu[k.Pid] = bay;
            ra.Add(k);
        }
        return ra;
    }
}
