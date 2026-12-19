namespace AiiGrow.Core;

/// <summary>
/// #777: bộ cài AiiGrow luôn chạy được ở tài khoản của bé — không bị chính luật chặn (đóng app ngoài danh sách / AppLocker «Theo danh sách») giữ lại,
/// vì Ba Mẹ / bé cần cài lại hoặc cập nhật bằng tay. KHÔNG mở rộng sang tệp khác: một tệp chỉ được miễn khi
/// (a) tên đúng là bộ cài AiiGrow (<see cref="LaTenBoCai"/>) VÀ
/// (b) băm SHA-256 của tệp nằm trong tập băm tin cậy (bộ cài đã cài trên máy, bản mới máy chủ phát đã tải + khớp sha256 manifest — cùng mức tin dịch vụ dùng để tự chạy bộ cài bằng SYSTEM khi bộ cài chưa ký) HOẶC chữ ký Authenticode
/// hợp lệ của người ký đã ghim trong agent (<see cref="KyBoCai"/>).
/// Chỉ tên thôi thì không đủ (game đổi tên thành AiiGrow-Setup.exe vẫn bị chặn).
/// </summary>
public static class BoCaiAiiGrow
{
    private static readonly string[] TenTep = { "AiiGrow-Setup.exe", Paths.SetupExeName };
    /// <summary>#777: tên trình duyệt / bộ cập nhật đặt cho cùng bộ cài: «AiiGrow-Setup (1).exe» (tải lần hai), «AiiGrow-Setup-0.2.44.exe» (thư mục cập nhật).
    /// Nới tên không mở thêm tệp nào: vẫn phải đúng băm / chữ ký.</summary>
    private static readonly System.Text.RegularExpressions.Regex TenBienThe = new(@"^aiigrow[-.]setup(-\d+(\.\d+){1,3})?( ?\(\d{1,3}\))?\.exe$",
        System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));

    private static readonly HashSet<string> _bam = new(StringComparer.OrdinalIgnoreCase);
    private static readonly object _k = new();

    public static bool LaTenBoCai(string? exePath)
    {
        if (string.IsNullOrWhiteSpace(exePath)) return false;
        var i = exePath.LastIndexOfAny(new[] { '\\', '/' });
        var ten = i < 0 ? exePath : exePath[(i + 1)..];
        return TenTep.Any(t => t.Equals(ten, StringComparison.OrdinalIgnoreCase)) || TenBienThe.IsMatch(ten);
    }

    /// <summary>Thêm băm SHA-256 (hex, 64 ký tự) của một bộ cài AiiGrow đáng tin. Sai dạng ⇒ bỏ qua.</summary>
    public static void GhiNhanBam(string? sha256)
    {
        if (!TuCapNhat.LaSha256(sha256)) return;
        lock (_k) _bam.Add(sha256!.ToLowerInvariant());
    }

    public static IReadOnlyCollection<string> BamTinCay { get { lock (_k) return _bam.ToArray(); } }

    /// <summary>Lõi thuần để test. <paramref name="bam"/> = băm SHA-256 phẳng của tệp (null nếu không đọc được); <paramref name="kyHopLe"/> = chữ ký người ký ghim hợp lệ.</summary>
    public static bool ChoChay(string? exePath, IReadOnlyCollection<string> bamTinCay, Func<string, string?> bam, Func<string, bool>? kyHopLe = null)
    {
        if (!LaTenBoCai(exePath)) return false;
        string? b;
        try { b = bam(exePath!); } catch { b = null; }
        if (b != null && bamTinCay.Any(x => x.Equals(b, StringComparison.OrdinalIgnoreCase))) return true;
        try { return kyHopLe?.Invoke(exePath!) == true; } catch { return false; }
    }

    /// <summary>Dùng tập băm tin cậy của tiến trình dịch vụ.</summary>
    public static bool ChoChay(string? exePath, Func<string, string?> bam, Func<string, bool>? kyHopLe = null) =>
        ChoChay(exePath, BamTinCay, bam, kyHopLe);
}
