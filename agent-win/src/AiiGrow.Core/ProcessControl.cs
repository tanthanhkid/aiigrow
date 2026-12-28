namespace AiiGrow.Core;

/// <summary>Một tiến trình đang chạy trong phiên của con (ảnh chụp để quyết định có đóng hay không).</summary>
public sealed record RunningProc(int Id, string Path);

/// <summary>
/// Cổng tới hệ điều hành để liệt kê và đóng tiến trình của con. Tách interface để lớp quyết định (<see cref="ProcessEnforcer"/>)
/// test được bằng bản giả — mọi thao tác hệ thống thật nằm trong bản Windows (dịch vụ), không trong lõi.
/// </summary>
public interface IProcessControl
{
    /// <summary>Các tiến trình đang chạy trong phiên của con, kèm đường dẫn file chạy.</summary>
    IEnumerable<RunningProc> ListChildProcesses(int sessionId);
    /// <summary>Đóng một tiến trình theo Id. Trả true nếu đã đóng.</summary>
    bool Close(int processId);
}

/// <summary>
/// Lớp THUẦN quyết định đóng tiến trình nào trong phiên của con (dự phòng khi AppLocker chưa áp hoặc app đã chạy từ trước).
/// Không đụng hệ thống: chỉ hỏi <see cref="IProcessControl"/>. Giữ app được phép, helper cùng thư mục app được phép, và thư mục hệ thống.
/// </summary>
public static class ProcessEnforcer
{
    /// <summary>Đóng các tiến trình ngoài danh sách cho phép. Trả về tên các exe đã đóng (chữ thường).
    /// <paramref name="dryRun"/> = chế độ giám sát: CHỈ liệt kê tên exe SẼ bị đóng, KHÔNG thật sự đóng (để thử an toàn).</summary>
    /// <param name="tenDaCai">#693: tên exe app đã cài ở chỗ khác (danh sách app quét được) — bản cùng tên ở Desktop / Downloads là giả.</param>
    /// <param name="xetHoSo">#1483: <see cref="HoSoAppKy.Xet"/> — true = exe của app ký số đã thêm; false = không nhận theo tên / thư mục; null = luật thường.</param>
    /// <param name="khongDong">#698: tiến trình phải đóng mà Windows không cho đóng (tên exe chữ thường) — để ghi nhật ký.</param>
    public static IReadOnlyList<string> Enforce(IProcessControl control, int sessionId, IEnumerable<string> allowedApps,
        IEnumerable<string>? safeDirs = null, bool dryRun = false, string? winDir = null, Func<string, bool>? choThem = null,
        Action<string>? khongDong = null, ISet<string>? tenDaCai = null, IReadOnlyCollection<string>? thuMucDaCai = null, Func<string, bool?>? xetHoSo = null)
    {
        var procs = control.ListChildProcesses(sessionId)
            .Where(p => !string.IsNullOrWhiteSpace(p.Path))
            .ToList();
        var allowed = new HashSet<string>(allowedApps.Select(a => a.ToLowerInvariant()), StringComparer.OrdinalIgnoreCase);
        var safe = (safeDirs ?? ProcessGuard.DefaultSafeDirs()).ToList();
        winDir ??= Environment.GetFolderPath(Environment.SpecialFolder.Windows);

        // Thư mục của các app được phép đang chạy: helper cùng thư mục thì không đóng.
        var allowedDirs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var goiCha = new HashSet<string>(StringComparer.OrdinalIgnoreCase);   // #643: gói Store của app cha được phép đang chạy
        foreach (var p in procs)
        {
            // cùng luật với ShouldClose: «notepad.exe» giả trong Downloads không kéo cả Downloads thành «helper cùng thư mục»
            if (!ProcessGuard.DuocPhepTheoLuat(p.Path, allowed, winDir, tenDaCai, thuMucDaCai) || xetHoSo?.Invoke(p.Path) == false) continue;
            if (ProcessGuard.KhoaGoiCha(p.Path) is { } kg) goiCha.Add(kg);
            if (ProcessGuard.LaGocChoThaTep(p.Path, winDir)) continue;   // #693: gốc Desktop / Downloads… không thành «helper cùng thư mục»
            var d = DirName(p.Path);
            // app được phép nằm trong thư mục Windows (vd notepad ở System32) KHÔNG kéo cả System32 thành «helper cùng thư mục» (cmd, powershell…)
            if (d != null && !ProcessGuard.TrongWindows(d, winDir))
                allowedDirs.Add(d);
        }

        var closed = new List<string>();
        foreach (var p in procs)
        {
            if (choThem?.Invoke(p.Path) == true) continue;   // «chặn theo lọc»: trình duyệt lọc web được (TrinhDuyetLoc.ChoChay)
            var hoSo = xetHoSo?.Invoke(p.Path);
            if (hoSo == true || (hoSo == null && !ProcessGuard.ShouldClose(p.Path, allowed, allowedDirs, safe, winDir, goiCha, tenDaCai, thuMucDaCai))) continue;
            if (dryRun) { closed.Add(FileName(p.Path).ToLowerInvariant()); continue; }
            if (control.Close(p.Id)) closed.Add(FileName(p.Path).ToLowerInvariant());
            else khongDong?.Invoke(FileName(p.Path).ToLowerInvariant());
        }
        return closed;
    }

    private static string FileName(string p)
    {
        var i = p.LastIndexOfAny(new[] { '\\', '/' });
        return i < 0 ? p : p[(i + 1)..];
    }

    private static string? DirName(string p)
    {
        var i = p.LastIndexOfAny(new[] { '\\', '/' });
        return i <= 0 ? null : p[..i];
    }
}
