using System.Text.RegularExpressions;

namespace AiiGrow.Tests;

/// <summary>#1234: phông lấy từ <c>UI.F</c> là phông DÙNG CHUNG (#1210) — không chỗ nào trong AiiGrow.Tray được Dispose nó
/// (huỷ một lần ⇒ mọi control cùng cỡ/kiểu sau đó ném GDI+ «Parameter is not valid»). Quét mã nguồn Tray vì dự án test không nạp WinForms.</summary>
public class PhongDungChung1234Tests
{
    private static string ThuMucTray()
    {
        var d = new DirectoryInfo(AppContext.BaseDirectory);
        while (d != null)
        {
            var p = Path.Combine(d.FullName, "src", "AiiGrow.Tray");
            if (File.Exists(Path.Combine(p, "UI.cs"))) return p;
            d = d.Parent;
        }
        throw new DirectoryNotFoundException("Không thấy src/AiiGrow.Tray từ " + AppContext.BaseDirectory);
    }

    private static readonly Regex GanTuUiF = new(@"\b(?<ten>[A-Za-z_][A-Za-z0-9_]*)\s*=\s*UI\.F\(", RegexOptions.Compiled);
    private static readonly Regex UsingUiF = new(@"using\s*\(?\s*(var|Font)\s+[A-Za-z_][A-Za-z0-9_]*\s*=\s*UI\.F\(", RegexOptions.Compiled);

    [Fact]
    public void KhongDisposePhongLayTuUiF()
    {
        var loi = new List<string>();
        foreach (var tep in Directory.EnumerateFiles(ThuMucTray(), "*.cs", SearchOption.AllDirectories))
        {
            if (tep.Contains(Path.DirectorySeparatorChar + "obj" + Path.DirectorySeparatorChar)) continue;
            var ma = File.ReadAllText(tep);
            var ten = Path.GetFileName(tep);
            foreach (Match m in UsingUiF.Matches(ma)) loi.Add($"{ten}: using trên UI.F — «{m.Value}»");
            foreach (var bien in GanTuUiF.Matches(ma).Select(m => m.Groups["ten"].Value).Distinct())
            {
                if (bien is "Font") continue;   // gán vào thuộc tính Font của control — Control không huỷ Font được gán
                if (Regex.IsMatch(ma, $@"\b{Regex.Escape(bien)}\s*\??\.Dispose\s*\("))
                    loi.Add($"{ten}: «{bien}» lấy từ UI.F rồi bị Dispose");
            }
            if (Regex.IsMatch(ma, @"\bFont\s*\??\.Dispose\s*\(")) loi.Add($"{ten}: Font?.Dispose() — Font của control có thể là phông dùng chung");
        }
        Assert.True(loi.Count == 0, string.Join("\n", loi));
    }
}
