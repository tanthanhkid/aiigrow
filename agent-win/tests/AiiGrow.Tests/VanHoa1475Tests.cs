using System.Globalization;
using System.Xml.Linq;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1475: app WinForms không được chạy InvariantGlobalization (đổi bàn phím sang tiếng Việt là vỡ), nhưng chữ số / ngày vẫn bất biến.</summary>
public class VanHoa1475Tests
{
    private static string GocAgentWin()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
            if (File.Exists(Path.Combine(d.FullName, "AiiGrow.sln"))) return d.FullName;
        throw new DirectoryNotFoundException("Không thấy AiiGrow.sln từ " + AppContext.BaseDirectory);
    }

    private static string? GiaTri(XDocument x, string ten) => x.Descendants(ten).LastOrDefault()?.Value.Trim();

    [Fact]
    public void MoiAppWinForms_TatInvariantGlobalization()
    {
        var goc = GocAgentWin();
        var ds = Directory.GetFiles(goc, "*.csproj", SearchOption.AllDirectories)
            .Select(t => (Ten: Path.GetFileName(t), Xml: XDocument.Load(t)))
            .Where(t => string.Equals(GiaTri(t.Xml, "UseWindowsForms"), "true", StringComparison.OrdinalIgnoreCase)
                     && (GiaTri(t.Xml, "OutputType") ?? "").EndsWith("Exe", StringComparison.OrdinalIgnoreCase)).ToList();
        Assert.Contains(ds, t => t.Ten == "AiiGrow.Tray.csproj");
        Assert.Contains(ds, t => t.Ten == "AiiGrow.Setup.csproj");
        Assert.All(ds, t => Assert.True(GiaTri(t.Xml, "InvariantGlobalization") == "false", t.Ten + " phải đặt InvariantGlobalization=false"));
        // cờ truyền từ dòng lệnh thắng csproj ⇒ có thêm cổng lúc build
        Assert.Contains("KiemVanHoaWinForms", File.ReadAllText(Path.Combine(goc, "Directory.Build.targets")));
    }

    [Theory]
    [InlineData("AiiGrow.Tray")]
    [InlineData("AiiGrow.Setup")]
    public void Main_GhimVanHoaTruocMoiViec(string app)
    {
        var ma = File.ReadAllText(Path.Combine(GocAgentWin(), "src", app, "Program.cs"));
        var than = ma[ma.IndexOf('{', ma.IndexOf(" Main(string[] args)", StringComparison.Ordinal))..];
        Assert.StartsWith("VanHoa.GhimBatBien();", than[1..].TrimStart(), StringComparison.Ordinal);
    }

    [Fact]
    public void GhimBatBien_DatVanHoaChoLuongNayVaLuongMoi()
    {
        var cu = (CultureInfo.CurrentCulture, CultureInfo.CurrentUICulture, CultureInfo.DefaultThreadCurrentCulture, CultureInfo.DefaultThreadCurrentUICulture);
        try
        {
            VanHoa.GhimBatBien();
            Assert.Equal(CultureInfo.InvariantCulture, CultureInfo.CurrentCulture);
            Assert.Equal(CultureInfo.InvariantCulture, CultureInfo.CurrentUICulture);
            Assert.Equal(CultureInfo.InvariantCulture, CultureInfo.DefaultThreadCurrentCulture);
            Assert.Equal(CultureInfo.InvariantCulture, CultureInfo.DefaultThreadCurrentUICulture);
        }
        finally
        {
            (CultureInfo.CurrentCulture, CultureInfo.CurrentUICulture, CultureInfo.DefaultThreadCurrentCulture, CultureInfo.DefaultThreadCurrentUICulture) = cu;
        }
    }
}
