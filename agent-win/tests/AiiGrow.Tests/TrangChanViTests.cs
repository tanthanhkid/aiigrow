using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#741: nền trình duyệt sau hộp chặn là trang chặn tiếng Việt của AiiGrow (máy chủ), không còn trang lỗi tiếng Anh của chính sách URLBlocklist.</summary>
public class TrangChanViTests
{
    [Theory]
    [InlineData("https://aiigrow.aiilab.vn", "tiktok.com", "https://aiigrow.aiilab.vn/trang-chan?trang=tiktok.com")]
    [InlineData("aiigrow.aiilab.vn/", "TikTok.com", "https://aiigrow.aiilab.vn/trang-chan?trang=tiktok.com")]
    [InlineData("http://127.0.0.1:3311/", "m.youtube.com", "http://127.0.0.1:3311/trang-chan?trang=m.youtube.com")]
    [InlineData("https://aiigrow.aiilab.vn/api", "*.poki.com", "https://aiigrow.aiilab.vn/trang-chan?trang=poki.com")]   // chỉ lấy gốc máy chủ
    public void Url_TrangChanTrenMayChu(string mayChu, string mien, string mong) => Assert.Equal(mong, TrangChanVi.Url(mayChu, mien));

    [Fact]
    public void Url_MayChuBiBaMeChan_Null()
    {
        Assert.Null(TrangChanVi.Url("https://aiigrow.aiilab.vn", "tiktok.com", new[] { "aiilab.vn" }));
        Assert.NotNull(TrangChanVi.Url("https://aiigrow.aiilab.vn", "tiktok.com", new[] { "tiktok.com", "lab.vn" }));
    }

    [Theory]
    [InlineData("", "tiktok.com")]
    [InlineData(null, "tiktok.com")]
    [InlineData("https://aiigrow.aiilab.vn", "")]
    [InlineData("https://aiigrow.aiilab.vn", "javascript:alert(1)")]
    [InlineData("https://aiigrow.aiilab.vn", "tiktok com")]
    [InlineData("ftp://aiigrow.aiilab.vn", "tiktok.com")]
    public void Url_ThieuHoacSai_Null(string? mayChu, string mien) => Assert.Null(TrangChanVi.Url(mayChu, mien));

    [Theory]
    [InlineData("tiktok.com - Microsoft Edge", "tiktok.com", true)]
    [InlineData("www.tiktok.com - Hồ sơ 1 - Microsoft Edge", "tiktok.com", true)]
    [InlineData("https://www.tiktok.com/@abc - Google Chrome", "tiktok.com", true)]
    [InlineData("tiktok.com - Cốc Cốc", "tiktok.com", true)]
    // đã sang trang chặn tiếng Việt / trang khác / tab khác ⇒ không gõ lại
    [InlineData("AiiGrow · Trang tiktok.com chưa được mở - Microsoft Edge", "tiktok.com", false)]
    [InlineData("YouTube - Microsoft Edge", "tiktok.com", false)]
    [InlineData("tiktok.com - Google Search - Google Chrome", "tiktok.com", false)]
    [InlineData("tiktok.com - Tìm trên Google - Cốc Cốc", "tiktok.com", false)]
    [InlineData("tiktok.com - Cốc Cốc - Google Chrome", "tiktok.com", false)]   // trang tên «… - Cốc Cốc» mở trong Chrome: trang thật
    [InlineData("nottiktok.com - Microsoft Edge", "tiktok.com", false)]
    [InlineData("", "tiktok.com", false)]
    [InlineData("tiktok.com - Microsoft Edge", "", false)]
    public void VanLaTrangChan(string tieuDe, string mien, bool mong) => Assert.Equal(mong, TrangChanVi.VanLaTrangChan(tieuDe, mien));

    [Fact]
    public void CocCoc_TrangLoiChan_VanNhanRa()
    {
        // đuôi «- Cốc Cốc» là tên trình duyệt, không phải tên trang thật (trước đây TrangThat khớp «cốc cốc» ⇒ bỏ sót trang chặn trên Cốc Cốc)
        Assert.Equal("tiktok.com", TrangChanWeb.TimMien("tiktok.com - Cốc Cốc", Array.Empty<string>(), null, chiChoPhep: true, mayChu: "aiigrow.aiilab.vn"));
    }

    [Fact]
    public void TieuDeTrangChanTiengViet_KhongBiCoiLaTrangChanNua()
    {
        // tiêu đề trang /chan có dấu cách ⇒ dịch vụ không báo «trang chặn» cho chính trang AiiGrow (không chuyển tab / bật hộp lặp)
        Assert.Null(TrangChanWeb.TimMien("AiiGrow · Trang tiktok.com chưa được mở - Microsoft Edge", new[] { "tiktok.com" }));
        Assert.Null(TrangChanWeb.TimMien("AiiGrow · Trang tiktok.com chưa được mở - Microsoft Edge", Array.Empty<string>(), null, chiChoPhep: true, mayChu: "aiigrow.aiilab.vn"));
    }
}
