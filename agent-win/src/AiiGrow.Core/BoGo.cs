using System.Security.AccessControl;
using System.Security.Principal;

namespace AiiGrow.Core;

/// <summary>#1406: giá trị khay báo dịch vụ (PipeCmd.BoGo) và dịch vụ gửi máy chủ (<c>status.boGo</c>).</summary>
public static class KetQuaBoGo
{
    /// <summary>Bộ gõ tiếng Việt của Windows đã bật và đặt mặc định trong tài khoản con.</summary>
    public const string Windows = "windows";
    /// <summary>UniKey / EVKey đang chạy trong phiên của con. KHÔNG khẳng định nó đang ở chế độ tiếng Việt (không có cách đọc chung cho mọi bộ gõ).</summary>
    public const string Roi = "roi";
    /// <summary>Không bật được bộ gõ nào ⇒ Ba Mẹ cần làm tay.</summary>
    public const string Loi = "loi";
    public static bool HopLe(string? v) => v is Windows or Roi or Loi;
}

public enum ViecBoGo
{
    /// <summary>Bộ gõ rời đang chạy ⇒ để nguyên.</summary>
    Giu,
    /// <summary>Bộ gõ rời đang chạy mà bộ gõ Windows do AiiGrow bật vẫn còn ⇒ tắt cái của AiiGrow, không để hai bộ gõ cùng gõ.</summary>
    TatWindows,
    /// <summary>Đặt bộ gõ Windows (<see cref="ChonBoGo.Tip"/>) làm mặc định.</summary>
    BatWindows,
    /// <summary>Mở bộ gõ rời cài dùng chung (<see cref="ChonBoGo.Duong"/>).</summary>
    MoRoi,
}

public sealed record ChonBoGo(ViecBoGo Viec, string? Tip = null, string? Duong = null);

/// <summary>#1406: chọn bộ gõ tiếng Việt cho tài khoản Windows của con mỗi lần đăng nhập — phần thuần, test được. Phần chạm máy: khay (BoGoKhay.cs), trong
/// chính phiên của con; cấu hình của Ba Mẹ không bị đụng.</summary>
public static class BoGo
{
    /// <summary>Hai bộ gõ tiếng Việt có sẵn trong Windows 10 / 11 (Microsoft Learn › «Default input profiles in Windows», dòng Vietnamese).</summary>
    public const string Clsid = "{C2CB2CF0-AF47-413E-9780-8BC3A3C16068}";
    public const string Telex = "042A:" + Clsid + "{5FB02EC5-0A77-4684-B4FA-DEF8A2195628}";
    public const string PhimSo = "042A:" + Clsid + "{591AE943-56BE-48F6-8966-06B43915CC5A}";

    /// <summary>Tên tệp chạy của UniKey / EVKey. CHỈ để tìm và nhận ra; được miễn chặn hay không thì xét chỗ nằm + quyền ghi (<see cref="BoGoTinCay"/>).</summary>
    public static readonly IReadOnlySet<string> TenBiet = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "unikeynt.exe", "unikey.exe", "evkey64.exe", "evkey32.exe", "evkey.exe",
    };

    public static bool LaTen(string? exe) => exe != null && TenBiet.Contains(exe.Trim());

    /// <summary>Bộ gõ tiếng Việt Windows con đã bật sẵn, đọc từ hồ sơ ngôn ngữ (tên các giá trị dạng «042A:{clsid}{profile}»). Có cả hai ⇒ theo cái đang là
    /// mặc định, không rõ thì Telex. Không có ⇒ null.</summary>
    public static string? TipTrongHoSo(IEnumerable<string> tenGiaTri, string? macDinh)
    {
        var co = tenGiaTri.Select(x => x.Trim()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        bool telex = co.Contains(Telex), so = co.Contains(PhimSo);
        if (telex && so) return PhimSo.Equals(macDinh?.Trim(), StringComparison.OrdinalIgnoreCase) ? PhimSo : Telex;
        return telex ? Telex : so ? PhimSo : null;
    }

    /// <summary>Bộ gõ Windows đang có là cái AiiGrow đã bật (dấu <paramref name="daDat"/>)? Con đã đổi sang kiểu gõ khác ⇒ của con, không được tắt.</summary>
    public static bool CuaAiiGrow(string? daDat, string? dangCo) =>
        daDat != null && (dangCo == null || dangCo.Equals(daDat, StringComparison.OrdinalIgnoreCase));

    /// <summary>Có lệnh tự khởi động nào của Windows (khoá Run) mở UniKey / EVKey không ⇒ chờ nó lên trước khi tự bật bộ gõ khác.</summary>
    public static bool CoTuKhoiDong(IEnumerable<string?> lenhRun) =>
        lenhRun.Any(l => l != null && TenBiet.Any(t => l.Contains(t, StringComparison.OrdinalIgnoreCase)));

    /// <param name="roiDangChay">UniKey / EVKey đang chạy trong phiên này.</param>
    /// <param name="tipDangCo">Bộ gõ tiếng Việt của Windows đang bật trong tài khoản con (của con, hoặc AiiGrow đã bật lần trước).</param>
    /// <param name="tipDoAiiGrow">Cái đó do AiiGrow bật.</param>
    /// <param name="roiTinCay">Bộ gõ rời cài dùng chung, đã được dịch vụ xác nhận.</param>
    /// <param name="roiHong">Lần này đã thử bộ gõ rời mà không chạy được.</param>
    public static ChonBoGo Chon(bool roiDangChay, string? tipDangCo, bool tipDoAiiGrow, IReadOnlyList<string> roiTinCay, bool roiHong)
    {
        if (roiDangChay) return new(tipDoAiiGrow ? ViecBoGo.TatWindows : ViecBoGo.Giu);
        // con đang dùng bộ gõ Windows ⇒ giữ đúng kiểu gõ đó, không mở thêm UniKey
        if (tipDangCo != null) return new(ViecBoGo.BatWindows, Tip: tipDangCo);
        if (!roiHong && roiTinCay.Count > 0) return new(ViecBoGo.MoRoi, Duong: roiTinCay[0]);
        return new(ViecBoGo.BatWindows, Tip: Telex);
    }

    /// <summary>App tiền cảnh là cửa sổ của bộ gõ tin cậy ⇒ không ghi phút. Cùng tên mà có bản chạy từ chỗ khác ⇒ vẫn ghi (game đổi tên).</summary>
    public static bool KhongTinhGio(string? exe, IEnumerable<string> duongDangChay, IReadOnlyList<string> tinCay)
    {
        if (!LaTen(exe) || tinCay.Count == 0) return false;
        var cung = duongDangChay.Where(d => string.Equals(TenTep(d), exe!.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
        return cung.Count > 0 && cung.All(d => tinCay.Contains(d, StringComparer.OrdinalIgnoreCase));
    }

    private static string TenTep(string d) => d[(d.LastIndexOfAny(new[] { '\\', '/' }) + 1)..];
}

/// <summary>Một dòng quyền của tệp / thư mục (đã rút gọn để xét thuần).</summary>
public sealed record DongQuyen(string Sid, bool ChoPhep, int Quyen, bool ChiKeThua = false);

/// <summary>
/// #1406: UniKey / EVKey nào trên máy được chạy trong tài khoản con ở «Theo danh sách». KHÔNG tin tên tệp: tệp phải nằm trong Program Files, và tệp cùng mọi
/// thư mục từ nó lên tới Program Files chỉ quản trị ghi được ⇒ con không thay / đặt được game đổi tên vào đó. Bản nằm ở Desktop, AppData, ổ khác,
/// hoặc thư mục con ghi được ⇒ không tin (con vẫn có bộ gõ của Windows).
/// </summary>
public static class BoGoTinCay
{
    private static readonly HashSet<string> SidQuanTri = new(StringComparer.OrdinalIgnoreCase)
    {
        "S-1-5-18",       // SYSTEM
        "S-1-5-32-544",   // Administrators
        "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464",   // TrustedInstaller
    };

    private const int GenericAll = 0x10000000, GenericWrite = 0x40000000;
    /// <summary>Quyền cho phép đổi nội dung, thêm / xoá tệp, hoặc tự cấp thêm quyền.</summary>
    private const int GhiDuoc = (int)(FileSystemRights.WriteData | FileSystemRights.AppendData | FileSystemRights.Delete | FileSystemRights.DeleteSubdirectoriesAndFiles
        | FileSystemRights.ChangePermissions | FileSystemRights.TakeOwnership) | GenericAll | GenericWrite;

    /// <summary>Chỉ SYSTEM / Administrators / TrustedInstaller sở hữu và ghi được. Dòng Deny không được dùng để «gỡ» một dòng Allow (thà không tin).</summary>
    public static bool ChiQuanTriGhi(string? chuSoHuu, IEnumerable<DongQuyen> quyen) =>
        chuSoHuu != null && SidQuanTri.Contains(chuSoHuu)
        && quyen.All(q => !q.ChoPhep || q.ChiKeThua || SidQuanTri.Contains(q.Sid) || (q.Quyen & GhiDuoc) == 0);

    /// <summary>Tìm UniKey / EVKey trong các thư mục gốc (Program Files). <paramref name="tin"/> xét từng đường dẫn (tệp và thư mục).</summary>
    public static List<string> Tim(IEnumerable<string> gocs, Func<string, bool> tin)
    {
        var ra = new List<string>();
        foreach (var goc in gocs.Where(g => !string.IsNullOrWhiteSpace(g)).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            if (!Directory.Exists(goc)) continue;
            var thuMuc = new List<string>();
            foreach (var d in Con(goc))
            {
                thuMuc.Add(d);
                // «…\UniKey\4.6\UniKeyNT.exe»: chỉ xuống thêm một tầng ở thư mục mang tên bộ gõ
                var ten = Path.GetFileName(d);
                if (ten.Contains("unikey", StringComparison.OrdinalIgnoreCase) || ten.Contains("evkey", StringComparison.OrdinalIgnoreCase)) thuMuc.AddRange(Con(d));
            }
            foreach (var d in thuMuc)
                foreach (var ten in BoGo.TenBiet)
                {
                    var tep = Path.Combine(d, ten);
                    if (!File.Exists(tep)) continue;
                    // tên thật trên đĩa (UniKeyNT.exe) để so và hiện đúng hoa thường
                    try { tep = Directory.GetFiles(d, ten).FirstOrDefault() ?? tep; } catch { }
                    if (TinCaDuong(tep, goc, tin)) ra.Add(tep);
                }
        }
        // bản 64-bit trước (EVKey cài cả hai), rồi theo tên cho ổn định
        return ra.Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x.EndsWith("64.exe", StringComparison.OrdinalIgnoreCase) ? 0 : 1)
            .ThenBy(x => x, StringComparer.OrdinalIgnoreCase).ToList();
    }

    private static IEnumerable<string> Con(string d)
    {
        try { return Directory.GetDirectories(d); } catch { return Array.Empty<string>(); }
    }

    private static bool TinCaDuong(string tep, string goc, Func<string, bool> tin)
    {
        var g = goc.TrimEnd('\\', '/');
        for (var p = tep; p != null && p.Length > g.Length; p = Path.GetDirectoryName(p))
            if (!tin(p)) return false;
        return true;
    }

    /// <summary>Quét máy thật. Đọc quyền lỗi ⇒ không tin tệp đó.</summary>
    public static List<string> Quet() => Tim(new[]
    {
        Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
    }, TinTrenMay);

    private static bool TinTrenMay(string p)
    {
        try
        {
            var thuocTinh = File.GetAttributes(p);
            if ((thuocTinh & FileAttributes.ReparsePoint) != 0) return false;   // junction / symlink trỏ ra chỗ khác
            FileSystemSecurity s = (thuocTinh & FileAttributes.Directory) != 0
                ? new DirectoryInfo(p).GetAccessControl(AccessControlSections.Owner | AccessControlSections.Access)
                : new FileInfo(p).GetAccessControl(AccessControlSections.Owner | AccessControlSections.Access);
            var dong = s.GetAccessRules(true, true, typeof(SecurityIdentifier)).Cast<FileSystemAccessRule>()
                .Select(r => new DongQuyen(r.IdentityReference.Value, r.AccessControlType == AccessControlType.Allow, (int)r.FileSystemRights,
                    (r.PropagationFlags & PropagationFlags.InheritOnly) != 0));
            return ChiQuanTriGhi(s.GetOwner(typeof(SecurityIdentifier))?.Value, dong);
        }
        catch { return false; }
    }
}
