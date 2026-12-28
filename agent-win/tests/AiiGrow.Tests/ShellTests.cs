using System.Text;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>Xử lý đủ ký tự nháy trong đường dẫn đưa vào PowerShell.</summary>
public class ShellTests
{
    public static readonly TheoryData<char> Nhay = new() { '\'', '\u2018', '\u2019', '\u201A', '\u201B' };

    [Theory, MemberData(nameof(Nhay))]
    public void PsQuote_NhanDoiTungKyTuNhay(char c)
    {
        Assert.Equal($"'a{c}{c}b'", Shell.PsQuote($"a{c}b"));
        Assert.Equal($"'{c}{c}{c}{c}'", Shell.PsQuote($"{c}{c}"));
    }

    [Theory, MemberData(nameof(Nhay))]
    public void PsDuongDan_GiuNguyenDuongDan(char c)
    {
        var p = $@"C:\Users\Bé\Downloads\a{c} $b `c (1).exe";
        var s = Shell.PsDuongDan(p);
        Assert.All(s, x => Assert.True(x < 128));
        Assert.DoesNotContain("Users", s);
        var phan = s.Split('\'');
        Assert.Equal(3, phan.Length);
        Assert.Equal(p, Encoding.Unicode.GetString(Convert.FromBase64String(phan[1])));
    }

    [Fact]
    public void PsQuote_ChuoiThuong() => Assert.Equal(@"'C:\Program Files\AiiGrow'", Shell.PsQuote(@"C:\Program Files\AiiGrow"));
}
