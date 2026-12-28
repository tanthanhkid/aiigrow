using System.Security.Cryptography;
using System.Text;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1476: Cốc Cốc — luật web ở đúng khoá registry, dọn khoá cũ, và đếm phút như trình duyệt khác.</summary>
public class CocCoc1476Tests
{
    private const string Con = "S-1-5-21-1-2-3-1001";
    private const string Moi = @"SOFTWARE\Policies\CocCoc";
    private const string Cu = @"SOFTWARE\Policies\CocCoc\Browser";
    private const string That = @"C:\Program Files\CocCoc\Browser\Application\browser.exe";
    private const string Yandex = @"C:\Users\Ken\AppData\Local\Yandex\YandexBrowser\Application\browser.exe";
    private static readonly DateTimeOffset T0 = new(2026, 12, 28, 9, 0, 0, TimeSpan.Zero);

    private static WebPolicy Luat(params string[] chan) { var p = new WebPolicy(); p.Chan.AddRange(chan); return p; }

    /// <summary>Registry như bản ≤0.2.66 để lại: đủ danh sách và cờ ở khoá sai.</summary>
    private static void GhiNhuBanCu(FakeWebRegistry r)
    {
        r.Ds[Cu + @"\URLBlocklist"] = new() { "a.com" };
        r.Ds[Cu + @"\URLAllowlist"] = new() { "b.com" };
        foreach (var (ten, gt) in WebPolicyKeys.Co(WebPolicyKeys.CocCocCu)) r.Dword[Cu + "|" + ten] = gt;
        foreach (var (ten, gt) in WebPolicyKeys.CoChuoi(WebPolicyKeys.CocCocCu)) r.Chuoi[Cu + "|" + ten] = gt;
    }

    private static void KhongConKhoaCu(FakeWebRegistry r)
    {
        Assert.DoesNotContain(r.Ds.Keys, k => k.StartsWith(Cu, StringComparison.Ordinal));
        Assert.DoesNotContain(r.Dword.Keys, k => k.StartsWith(Cu, StringComparison.Ordinal));
        Assert.DoesNotContain(r.Chuoi.Keys, k => k.StartsWith(Cu, StringComparison.Ordinal));
    }

    [Fact]
    public void GhiDungKhoa_KhongGhiKhoaCu()
    {
        var r = new FakeWebRegistry();
        Assert.True(new WebPolicyApplier(r).Ap(Luat("gamek.vn"), null));
        Assert.Equal(new[] { "gamek.vn" }, r.Ds[Moi + @"\URLBlocklist"]);
        Assert.Equal(1, r.Dword[Moi + "|IncognitoModeAvailability"]);
        KhongConKhoaCu(r);
    }

    [Fact]
    public void NangBan_LuatKhongDoi_VanGhiLaiVaDonKhoaCu_KeCaHiveChuaNap()
    {
        var p = Luat("a.com");
        var (chan, cho) = WebPolicyKeys.Lap(p, null);
        var vanTayCu = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join("\n", new[] { p.CheDo }.Concat(chan).Append("|").Concat(cho)))));
        var h = new FakeHiveHost(); h.CoHoSo.Add(Con); h.ChuaNap.Add(Con);
        h.Hive[Con] = new FakeWebRegistry(); GhiNhuBanCu(h.Hive[Con]);
        h.DaLuu[Con] = vanTayCu;
        new WebPolicyHives(h).Ap(p, null, new[] { Con }, T0);
        Assert.Equal(new[] { "a.com" }, h.Hive[Con].Ds[Moi + @"\URLBlocklist"]);
        KhongConKhoaCu(h.Hive[Con]);
        Assert.NotEqual(vanTayCu, h.DaLuu[Con]);
    }

    [Fact]
    public void MoHet_VaGoApp_DonCaHaiKhoa()
    {
        var r = new FakeWebRegistry(); GhiNhuBanCu(r);
        var ap = new WebPolicyApplier(r);
        ap.Ap(new WebPolicy(), null);   // «Mở hết»: danh sách trống
        KhongConKhoaCu(r);
        GhiNhuBanCu(r);
        ap.GoTatCa();
        KhongConKhoaCu(r);
        Assert.DoesNotContain(r.Ds.Keys, k => k.StartsWith(Moi, StringComparison.Ordinal));
        Assert.DoesNotContain(r.Dword.Keys, k => k.StartsWith(Moi, StringComparison.Ordinal));
    }

    [Fact]
    public void Go_KhoaCuLoiQuyen_VanGoHetTrinhDuyetKhac_RoiBaoLoiDeThuLai()
    {
        var r = new FakeWebRegistry();
        var ap = new WebPolicyApplier(r);
        ap.Ap(Luat("a.com"), null);
        GhiNhuBanCu(r);
        r.NemLoiKhoa = Cu;
        Assert.Throws<UnauthorizedAccessException>(() => ap.GoTatCa());
        Assert.DoesNotContain(r.Ds.Keys, k => !k.StartsWith(Cu, StringComparison.Ordinal));
        Assert.DoesNotContain(r.Dword.Keys, k => !k.StartsWith(Cu, StringComparison.Ordinal));
        r.NemLoiKhoa = null;
        Assert.True(ap.GoTatCa());   // lượt sau thử lại
        KhongConKhoaCu(r);
    }

    [Fact]
    public void LichSuTruocKhiNangBan_KhongThanhPhut_ChiTinhTabDangXem()
    {
        const string ngay = "2026-12-28";
        var luc = new DateTimeOffset(2026, 12, 28, 5, 0, 0, TimeSpan.Zero);   // 12:00 giờ VN
        NgayGiaDinh.DangKy("Asia/Ho_Chi_Minh", 420);
        WebVisit Ghe(string thuMuc, string url) => new(url, luc, CocCoc.GiayLichSu(thuMuc, 3 * 3600), null);
        var ds = new[] { Ghe(CocCoc.ThuMucDuLieu, "https://www.youtube.com/watch"), Ghe(@"AppData\Local\Google\Chrome\User Data", "https://vnexpress.net/a") };
        // chưa có dữ liệu tab: Cốc Cốc vẫn đếm lượt mở nhưng 0 giây; Chrome giữ như cũ
        var kq = WebHistory.TongHop(ds, null, "Asia/Ho_Chi_Minh");
        var yt = Assert.Single(kq, x => x.TenMien == "youtube.com");
        Assert.Equal((ngay, 1, 0), (yt.Ngay, yt.SoLan, yt.Giay));
        Assert.Equal(3 * 3600, Assert.Single(kq, x => x.TenMien == "vnexpress.net").Giay);
        // có tab đang xem ⇒ đúng số giây đã xem
        kq = WebHistory.TongHop(ds, null, "Asia/Ho_Chi_Minh", new Dictionary<(string, string), double> { [(ngay, "youtube.com")] = 300 }, new HashSet<string> { ngay });
        Assert.Equal(300, Assert.Single(kq, x => x.TenMien == "youtube.com").Giay);
    }

    [Fact]
    public void KhoaCu_GiaTriNguoiKhacDat_GiuNguyen()
    {
        var r = new FakeWebRegistry();
        r.Dword[Cu + "|IncognitoModeAvailability"] = 2;      // khác giá trị AiiGrow đặt (1)
        r.Dword[Cu + "|HomepageIsNewTabPage"] = 1;
        r.Chuoi[Cu + "|DnsOverHttpsMode"] = "automatic";
        var ap = new WebPolicyApplier(r);
        ap.Ap(Luat("a.com"), null);
        ap.GoTatCa();
        Assert.Equal(2, r.Dword[Cu + "|IncognitoModeAvailability"]);
        Assert.Equal(1, r.Dword[Cu + "|HomepageIsNewTabPage"]);
        Assert.Equal("automatic", r.Chuoi[Cu + "|DnsOverHttpsMode"]);
    }

    [Fact]
    public void Hklm_GoDauBanCu_KhongDungCoCuaItOKhoaMoi()
    {
        var r = new FakeWebRegistry();
        foreach (var t in WebPolicyKeys.HklmCu) foreach (var (ten, gt) in WebPolicyKeys.Co(t)) r.Dword[t.Khoa + "|" + ten] = gt;
        r.Dword[Moi + "|IncognitoModeAvailability"] = 1;     // IT đặt cho cả máy — AiiGrow chưa bao giờ ghi HKLM ở khoá này
        new WebPolicyApplier(r).GoHklmCu();
        Assert.Equal(new[] { Moi + "|IncognitoModeAvailability" }, r.Dword.Keys);
    }

    [Theory]
    [InlineData(That, true)]
    [InlineData(@"C:\Program Files (x86)\coccoc\browser\application\BROWSER.EXE", true)]
    [InlineData(@"C:\Users\Ken\AppData\Local\CocCoc\Browser\Application\browser.exe", true)]
    [InlineData(Yandex, false)]
    [InlineData(@"C:\GiaCocCoc\Browser\Application\browser.exe", false)]
    [InlineData(@"C:\Program Files\CocCoc\Browser\Application\khac.exe", false)]
    [InlineData(null, false)]
    public void NhanDungThuMucCai(string? duong, bool la) => Assert.Equal(la, CocCoc.LaThat(duong));

    [Fact]
    public void BrowserExe_ChiDemKhiLaCocCoc()
    {
        Assert.True(CocCoc.DuocTinh("browser.exe", () => new[] { Yandex, That }));
        Assert.False(CocCoc.DuocTinh("Browser.EXE", () => new[] { Yandex }));
        Assert.True(CocCoc.DuocTinh("browser.exe", () => Array.Empty<string>()), "không đọc được đường dẫn ⇒ vẫn đếm");
        Assert.True(CocCoc.DuocTinh("browser.exe", () => throw new InvalidOperationException()));
        Assert.True(CocCoc.DuocTinh("chrome.exe", () => throw new InvalidOperationException("trình duyệt khác không được hỏi đường dẫn")));
    }

    [Fact]
    public void LichSuTab_VaTrangChan_NhanCocCoc()
    {
        Assert.True(TabDangXem.LaTrinhDuyet("browser.exe"));
        Assert.True(TabDangXem.LaTrinhDuyet("CocCoc.exe"));
        Assert.True(TabDangXem.CoTrangChan("browser.exe"));
        Assert.False(TabDangXem.LaTrinhDuyet("firefox.exe"));
    }

    [Fact]
    public void PhienWebMatMang_CocCocDuocDem_BrowserKhacThiKhong()
    {
        var p = PolicyParser.Parse("""
            {"mode":"hoc","allowedApps":["explorer.exe","chrome.exe"],"playSessionId":"ph2","playApp":"youtube.com","playWeb":true,"playOfflineMinutes":10}
            """);
        HashSet<string> Ten(string duong) => CocCoc.ThemTen(new(StringComparer.OrdinalIgnoreCase) { "explorer.exe", "browser.exe" }, () => new[] { duong });
        Assert.True(TienCanhChoi.DangChoi(p, "browser.exe", true, false, Ten(That)));
        Assert.True(TienCanhChoi.DangChoi(p, null, false, false, Ten(That)), "khay chết, Cốc Cốc đang chạy ⇒ tính");
        Assert.False(TienCanhChoi.DangChoi(p, "browser.exe", true, false, Ten(Yandex)));
        Assert.False(TienCanhChoi.DangChoi(p, "explorer.exe", true, false, Ten(That)), "Cốc Cốc ở nền, đang dùng app khác ⇒ không tính");
    }
}
