using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1512: con đứng ở trang chờ /trang-chan hoặc trang lỗi chặn của trình duyệt thì không trang nào bị cộng phút. Mốc giờ truyền vào.</summary>
public class TrangCho1512Tests
{
    private static readonly DateTimeOffset T = new(2026, 12, 29, 16, 0, 0, TimeSpan.FromHours(7));
    private const string Ngay = "2026-12-29", MayChu = "aiigrow.aiilab.vn", MienMayChu = "aiilab.vn";
    private const string Gio = "\u200b\u200c\u200b\u200b\u200c\u200c\u200b\u200b\u200c\u200b\u200b\u200c", Gio2 = "\u200b\u200c\u200b\u200b\u200c\u200c\u200b\u200b\u200c\u200c\u200c\u200b";
    private const string Song = TrangChanSong.Dau + Gio, Edge = " - Hồ sơ 1 - Microsoft\u200b Edge", CocCocDuoi = " - Cốc Cốc";

    private static WebVisit V(string url, string tieuDe, int phutTruoc) => new(url, T.AddMinutes(-phutTruoc), 0, tieuDe);
    private static WebVisit[] LichSu(params WebVisit[] them) => them.Append(V("https://poki.com/", "Poki - Trò chơi", 9)).Append(V("https://www.youtube.com/", "YouTube", 30)).ToArray();

    private static List<WebDayDomain> Chay(TabDangXem t, WebVisit[] visits)
    {
        for (var i = 0; i <= TabDangXem.SoLanChotBoCho; i++) t.Chot(visits);
        return WebHistory.TongHop(visits, MienMayChu, null, t.GiayTheoMien(), t.NgayDaGhi(), t.GiayChuaQuyDuoc());
    }

    public static TheoryData<string> MoiMan => new()
    {
        "AiiGrow · Trang poki.com chưa được mở" + Song,     // chưa xin, đang mở
        "AiiGrow · Trang poki.com chưa được mở" + Gio,      // trang chữ
        "AiiGrow · Trang này chưa được mở" + Gio,
        "AiiGrow · Đang chờ Ba Mẹ trả lời" + Song,          // đang chờ, đã xin vay
        "AiiGrow · Ba Mẹ cho mở rồi" + Song,
        "AiiGrow · Ba Mẹ chưa cho mở" + Song,
        "AiiGrow · Con hết sao rồi" + Song,
        "AiiGrow · Ba Mẹ cho vay rồi" + Song,
        "AiiGrow · Nghỉ một chút nhé" + Song,
        "AiiGrow · Mở AiiGrow" + Song,
        "AiiGrow · Mở nhiệm vụ" + Song,
        "AiiGrow · Mở tin nhắn" + Song,
    };

    [Theory]
    [MemberData(nameof(MoiMan))]
    public void DungOTrangCho10Phut_KhongTrangNaoBiCongPhut(string tieuDe)
    {
        foreach (var (exe, duoi) in new[] { ("msedge.exe", Edge), ("msedge.exe", " và 2 trang khác - Cá nhân - Microsoft\u200b Edge"), ("chrome.exe", " - Google Chrome"), ("browser.exe", CocCocDuoi), ("chrome.exe", "") })
        {
            var t = new TabDangXem();
            t.Ghi(Ngay, exe, tieuDe + duoi, 600);
            Assert.All(Chay(t, LichSu()), x => Assert.Equal(0, x.Giay));
            Assert.Empty(t.GiayChuaQuyDuoc());
            Assert.Contains(Ngay, t.NgayDaGhi());        // ngày vẫn theo tab: không quay về visit_duration
            Assert.Equal(600, t.TongGiayGhi);
        }
    }

    [Fact]
    public void VaoTrangThat2Phut_TruDungTrangDo_TruocSauDungOTrangCho()
    {
        var t = new TabDangXem();
        t.Ghi(Ngay, "msedge.exe", "AiiGrow · Ba Mẹ cho vay rồi" + Song + Edge, 300);
        t.Ghi(Ngay, "msedge.exe", "Poki - Trò chơi" + Edge, 120);
        t.Ghi(Ngay, "msedge.exe", "AiiGrow · Con hết sao rồi" + TrangChanSong.Dau + Gio2 + Edge, 300);
        var ds = Chay(t, LichSu(V("https://aiigrow.aiilab.vn/trang-chan?trang=poki.com", "AiiGrow · Con hết sao rồi" + Song, 1)));
        Assert.Equal(120, ds.Single(x => x.TenMien == "poki.com").Giay);
        Assert.Equal(0, ds.Single(x => x.TenMien == "youtube.com").Giay);
        Assert.DoesNotContain(ds, x => x.TenMien == MienMayChu);
    }

    [Theory]
    [InlineData("AiiGrow · Con hết sao rồi")]                       // chỉ có chữ, không dấu
    [InlineData("AiiGrow · Trang poki.com chưa được mở")]
    [InlineData("AiiGrow · Con hết sao rồi" + Gio)]                 // câu của trang có vé mà chỉ 12 dấu
    [InlineData("AiiGrow · Phim hay" + Song)]                       // không phải câu của trang
    [InlineData("AiiGrow · Con hết sao rồi" + Song + "\u200b")]
    [InlineData("AiiGrow · Con hết sao rồi" + Song + " - YouTube")]
    [InlineData("AiiGrow · Con hết sao rồi" + Song + " phần 2")]
    public void TrangNgoaiDatTieuDeGiong_VanTinhPhut(string tieuDe)
    {
        Assert.False(TrangChanSong.LaTrangAiiGrow(tieuDe + Edge));
        var t = new TabDangXem();
        t.Ghi(Ngay, "msedge.exe", tieuDe + Edge, 120);
        Assert.Equal(120, Chay(t, LichSu()).Sum(x => x.Giay));
    }

    [Fact]
    public void TrangNgoaiChepCaDauKhongHien_LichSuCoTrangDo_TinhChoTrangDo()
    {
        const string gia = "AiiGrow · Con hết sao rồi" + Song;
        var t = new TabDangXem();
        t.Ghi(Ngay, "msedge.exe", "AiiGrow · Con hết sao rồi" + TrangChanSong.Dau + Gio2 + Edge, 120);   // dấu đổi liên tục vẫn nhận ra
        var ds = Chay(t, LichSu(V("https://game-la.com/", gia, 2)));
        Assert.Equal(120, ds.Single(x => x.TenMien == "game-la.com").Giay);
    }

    [Fact]
    public void TrangLoiChanCuaTrinhDuyet_KhongTinhPhut_TrangThatTrungTenVanTinh()
    {
        bool Loi(string tieuDe, bool theoDs = true) => TrangChanVi.LaTrangLoiChan(tieuDe, new[] { "poki.com" }, new[] { "vioedu.vn" }, theoDs, MayChu);
        Assert.True(Loi("poki.com" + Edge));
        Assert.True(Loi("https://www.poki.com/vi" + Edge, false));
        Assert.False(Loi("vioedu.vn" + Edge));
        Assert.False(Loi("youtube.com" + Edge, false));                         // không bị chặn
        Assert.False(Loi("poki.com - Google Search" + Edge, false));            // trang thật
        Assert.False(Loi("Poki - Trò chơi" + Edge));
        Assert.False(TrangChanVi.LaTrangLoiChan("poki.com" + Edge, null, null, false, MayChu));   // không áp luật web

        var t = new TabDangXem();
        t.Ghi(Ngay, "msedge.exe", "poki.com" + Edge, 300, trangLoiChan: true);
        Assert.All(Chay(t, LichSu()), x => Assert.Equal(0, x.Giay));

        var t2 = new TabDangXem();
        t2.Ghi(Ngay, "msedge.exe", "y8.com" + Edge, 60, trangLoiChan: true);
        Assert.Equal(60, Chay(t2, LichSu(V("https://y8.com/", "y8.com", 1))).Single(x => x.TenMien == "y8.com").Giay);
    }

    [Fact]
    public void DonCu_BoCaGiayTrangCho()
    {
        var t = new TabDangXem();
        t.Ghi(Ngay, "msedge.exe", "AiiGrow · Con hết sao rồi" + Song + Edge, 60);
        t.DonCu("2026-12-30");
        Assert.Empty(t.NgayDaGhi());
    }
}
