using System.Text.RegularExpressions;

namespace AiiGrow.Tests;

/// <summary>#1234 (kiem-chop-1210 ở 150 %): bề rộng thẻ của app Con tính từ bề rộng ngoài của vùng nội dung, không từ ClientSize — ClientSize hẹp đi một
/// thanh cuộn khi nội dung dài hơn cửa sổ, làm lần mở đầu dựng thẻ hai lần (rộng rồi hẹp). Quét mã nguồn vì dự án test không nạp WinForms.</summary>
public class BeRongThe1234Tests
{
    [Fact]
    public void CalcWidthKhongTheoClientSize()
    {
        var d = new DirectoryInfo(AppContext.BaseDirectory);
        string? tep = null;
        while (d != null && tep == null)
        {
            var p = Path.Combine(d.FullName, "src", "AiiGrow.Tray", "AppForm.cs");
            if (File.Exists(p)) tep = p;
            d = d.Parent;
        }
        Assert.NotNull(tep);
        var m = Regex.Match(File.ReadAllText(tep!), @"private int CalcWidth\(\)\s*=>(?<than>[^;]*);");
        Assert.True(m.Success, "không thấy CalcWidth trong AppForm.cs");
        Assert.DoesNotContain("ClientSize", m.Groups["than"].Value);
        Assert.Contains("_content.Width", m.Groups["than"].Value);
    }
}
