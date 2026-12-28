using System.Xml.Linq;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1482: Ba Mẹ đồng ý bộ cài .exe ⇒ con mở được ĐÚNG tệp đó. Ca lách: đổi tên, tệp khác cùng tên, hết hạn, người ký khác.</summary>
public class BoCaiDuyet1482Tests
{
    private const string Win = @"C:\Windows", Sid = "S-1-5-21-1-2-3-1001";
    private const string Tai = @"C:\Users\Be\Downloads\ZaloSetup.exe", Tai1 = @"C:\Users\Be\Downloads\ZaloSetup (1).exe";
    private static readonly string H1 = new('a', 64), H2 = new('b', 64), Al1 = "0x" + new string('C', 64);
    private const string Pub = "O=VNG CORPORATION, L=HO CHI MINH, C=VN";
    private static readonly DateTimeOffset T0 = new(2026, 12, 28, 9, 0, 0, TimeSpan.FromHours(7));
    private static readonly DateTime Sua = new(2026, 12, 28, 1, 0, 0, DateTimeKind.Utc);

    private static ISet<string> Tap(params string[] a) => new HashSet<string>(a, StringComparer.OrdinalIgnoreCase);
    private static HashSet<string> Sha(params string[] a) => new(a, StringComparer.OrdinalIgnoreCase);
    private static List<BoCaiChoPhep> Cho(params string[] sha) => sha.Select(s => new BoCaiChoPhep { Ten = "zalosetup.exe", Sha256 = s }).ToList();
    private static TepBiChan Tep(string? sha, string path = Tai, string? o = "VNG CORPORATION") => new()
    {
        Ten = BoCaiDuyet.TenTep(path), DuongDan = path, Dai = 1000, SuaUtc = Sua, Luc = T0, Sha256 = sha, Bam = sha == null ? null : Al1, O = o, Publisher = o == null ? null : Pub,
    };
    private static (string O, string Product, string? Goc)? KhongKy(string _) => null;

    [Fact]
    public void Chuan_BoMucSaiDang()
    {
        var kq = BoCaiDuyet.Chuan(new[]
        {
            new BoCaiChoPhep { Ten = "ZaloSetup.exe", Sha256 = H1.ToUpperInvariant() }, new BoCaiChoPhep { Ten = "zalosetup.exe", Sha256 = H1 },
            new BoCaiChoPhep { Ten = @"..\x.exe", Sha256 = H1 }, new BoCaiChoPhep { Ten = "a.exe", Sha256 = "abc" }, new BoCaiChoPhep { Ten = "zalo.me", Sha256 = H1 }, null,
        });
        var x = Assert.Single(kq);
        Assert.Equal(("zalosetup.exe", H1), (x.Ten, x.Sha256));
    }

    [Fact]
    public void Policy_DocBoCai_MayChuCuKhongCo()
    {
        Assert.True(PolicyParser.TryParse("{\"mode\":\"hoc\",\"allowedApps\":[\"zalosetup.exe\"],\"boCai\":[{\"ten\":\"zalosetup.exe\",\"sha256\":\"" + H1 + "\"}]}", out var p));
        Assert.Equal(H1, Assert.Single(p!.BoCai).Sha256);
        Assert.True(PolicyParser.TryParse("{\"mode\":\"hoc\",\"allowedApps\":[\"zalosetup.exe\"]}", out var cu));
        Assert.Empty(cu!.BoCai);
    }

    [Fact]
    public void ChoChay_DungBam_MoiTenTep_KhacBamThiKhong()
    {
        var ds = new[] { Tep(H1, o: null) };
        var luat = BoCaiDuyet.Luat(Cho(H1), ds, null, Tap("zalosetup.exe"), null, T0);
        Assert.True(BoCaiDuyet.ChoChay(Tai, ds, null, luat, _ => 1000, _ => H1, KhongKy, T0));
        Assert.True(BoCaiDuyet.ChoChay(Tai1, ds, null, luat, _ => 1000, _ => H1, KhongKy, T0));            // tải lại «(1)», cùng nội dung
        Assert.False(BoCaiDuyet.ChoChay(Tai, ds, null, luat, _ => 1000, _ => H2, KhongKy, T0));            // game đổi tên thành ZaloSetup.exe
        Assert.False(BoCaiDuyet.ChoChay(Tai, ds, null, luat, _ => 999, _ => throw new InvalidOperationException("khác cỡ thì không băm"), KhongKy, T0));
        Assert.False(BoCaiDuyet.ChoChay(Tai, ds, null, luat, _ => 1000, _ => null, KhongKy, T0));          // không đọc được ⇒ chặn
    }

    [Fact]
    public void Luat_TheoTenDangDuocPhep_VaMayChuKhongDuyetThiRong()
    {
        var ds = new[] { Tep(H1) };
        Assert.Equal(Al1, Assert.Single(BoCaiDuyet.Luat(Cho(H1), ds, null, Tap("zalosetup.exe"), null, T0).Bam).Data);
        Assert.Empty(BoCaiDuyet.Luat(Cho(H1), ds, null, Tap("khac.exe"), null, T0).Bam);                    // Ba Mẹ bỏ mục / hết sao
        Assert.Empty(BoCaiDuyet.Luat(null, ds, null, Tap("zalosetup.exe"), null, T0).Bam);                   // máy chủ cũ, hoặc chỉ thêm theo tên
        Assert.Empty(BoCaiDuyet.Luat(Cho(H2), ds, null, Tap("zalosetup.exe"), null, T0).Bam);                // duyệt tệp khác
    }

    [Fact]
    public void TenTheoBam_KhongVaoLuatTheoTen_TruAppDaCai()
    {
        Assert.Contains("zalosetup.exe", BoCaiDuyet.Luat(Cho(H1), null, null, Tap("zalosetup.exe"), Tap("zalo.exe"), T0).TenTheoBam);
        Assert.Empty(BoCaiDuyet.Luat(Cho(H1), null, null, Tap("zalosetup.exe"), Tap("zalosetup.exe"), T0).TenTheoBam);
    }

    private static bool Nhip(List<CuaSoCai> cs, TepBiChan[] ds, HashSet<string> duyet, HashSet<string> duoc, HashSet<string> chay, DateTimeOffset l, bool al = true, string? be = null) =>
        BoCaiDuyet.CapNhatCuaSo(cs, ds, duyet, duoc, chay, al, l, be);

    [Fact]
    public void CuaSoCai_CungNguoiKy_CoHan()
    {
        var ds = new[] { Tep(H1) };
        var cs = new List<CuaSoCai>();
        (string O, string Product, string? Goc)? Ky(string p) => p.Contains("game") ? ("KHAC LTD", "Game", null) : ("VNG Corporation", "Zalo", null);
        bool Mo(string p, DateTimeOffset l) => BoCaiDuyet.ChoChay(p, ds, cs, BoCaiDuyet.Luat(Cho(H1), ds, cs, Tap("zalosetup.exe"), null, l), _ => 5, _ => H2, Ky, l);
        const string phu = @"C:\Users\Be\AppData\Local\Temp\ns1\Zalo.exe";
        Assert.False(Mo(phu, T0));                                                                    // chưa mở cửa sổ
        Assert.True(Nhip(cs, ds, Sha(H1), Sha(H1), Sha(), T0));
        Assert.True(Mo(phu, T0.AddMinutes(29)));
        Assert.False(Mo(@"C:\Users\Be\AppData\Local\Temp\game.exe", T0.AddMinutes(1)));               // người ký khác
        Assert.False(Mo(phu, T0.AddMinutes(30)));                                                     // hết hạn
        Assert.Empty(BoCaiDuyet.Luat(Cho(H1), ds, cs, Tap("zalosetup.exe"), null, T0.AddMinutes(30)).NguoiKy);
        // chạy lần đầu sau khi duyệt đã lâu ⇒ trọn cửa sổ; chạy lại trong ngày ⇒ không mở thêm; hôm sau ⇒ một cửa sổ
        Assert.True(Nhip(cs, ds, Sha(H1), Sha(H1), Sha(H1), T0.AddHours(5)));
        Assert.True(Mo(phu, T0.AddHours(5).AddMinutes(10)));
        Assert.False(Nhip(cs, ds, Sha(H1), Sha(H1), Sha(H1), T0.AddHours(8)));
        Assert.False(Mo(phu, T0.AddHours(8)));
        Assert.True(Nhip(cs, ds, Sha(H1), Sha(H1), Sha(H1), T0.AddHours(29)));
        // Ba Mẹ bỏ ⇒ đóng cửa sổ ngay
        Assert.True(Nhip(cs, ds, Sha(), Sha(), Sha(H1), T0.AddHours(29).AddMinutes(1)));
        Assert.Empty(cs);
    }

    [Fact]
    public void CuaSoCai_TamKhongDuocMoRoiMoLai_KhongCoCuaSoMoi()
    {
        var ds = new[] { Tep(H1) };
        var cs = new List<CuaSoCai>();
        Assert.True(Nhip(cs, ds, Sha(H1), Sha(H1), Sha(), T0));
        Assert.True(Nhip(cs, ds, Sha(H1), Sha(H1), Sha(H1), T0.AddMinutes(1)));                       // chạy lần đầu
        var l = T0.AddHours(1);                                                                       // đã hết cửa sổ
        Assert.False(Nhip(cs, ds, Sha(H1), Sha(), Sha(), l));                                         // giờ ngủ / khoá / hết sao: allowed rỗng
        Assert.Empty(BoCaiDuyet.Luat(Cho(H1), ds, cs, Tap(), null, l).NguoiKy);
        Assert.False(Nhip(cs, ds, Sha(H1), Sha(H1), Sha(H1), l.AddMinutes(1)));                       // được mở lại, chạy lại
        Assert.Empty(BoCaiDuyet.Luat(Cho(H1), ds, cs, Tap("zalosetup.exe"), null, l.AddMinutes(1)).NguoiKy);
        // cùng bộ cài chép ra chỗ khác, hoặc mục cũ bị đẩy khỏi danh sách ⇒ vẫn là cửa sổ cũ (theo băm)
        Assert.False(Nhip(cs, new[] { Tep(H1, Tai1) }, Sha(H1), Sha(H1), Sha(H1), l.AddMinutes(2)));
        // máy chung: bé khác vào (không có bộ cài này) không xoá mốc; đúng bé mà Ba Mẹ bỏ hẳn thì xoá
        Assert.False(Nhip(cs, ds, Sha(), Sha(), Sha(), l, be: "khac"));
        Assert.Single(cs);
        Assert.True(Nhip(cs, ds, Sha(), Sha(), Sha(), l));
        Assert.Empty(cs);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("Microsoft Corporation")]
    public void CuaSoCai_KhongKyHoacNguoiKyRong_KhongMo(string? o)
    {
        var cs = new List<CuaSoCai>();
        Assert.False(Nhip(cs, new[] { Tep(H1, o: o) }, Sha(H1), Sha(H1), Sha(H1), T0, al: false));
        Assert.Empty(cs);
        Assert.Empty(BoCaiDuyet.NgoaiLeNguoiKy(new[] { "O=MICROSOFT CORPORATION, C=US", "*", "CN=X" }));
    }

    [Fact]
    public void LoiXin_ChuaCoBam_BaoConMoLaiTep_TepQuaLonThiNoiKhongDuyetDuoc()
    {
        const long tran = 512L << 20;
        (XinTheoTep, string?) Xet(TepBiChan t, DateTimeOffset l, bool con = true, bool theoTen = false, ISet<string>? daCai = null, string muc = "ZaloSetup.exe")
        {
            var (k, tep) = BoCaiDuyet.XetLoiXin(new[] { t }, muc, l, tran, daCai, _ => con, _ => theoTen);
            return (k, tep?.Sha256);
        }
        var chua = Tep(null);
        var lon = Tep(null); lon.Dai = tran + 1;
        Assert.Equal((XinTheoTep.CoBam, H1), Xet(Tep(H1), T0.AddMinutes(1)));
        Assert.Equal((XinTheoTep.ChuaBam, (string?)null), Xet(chua, T0.AddMinutes(1)));
        Assert.Equal((XinTheoTep.QuaLon, (string?)null), Xet(lon, T0.AddMinutes(1)));
        Assert.Equal(XinTheoTep.QuaCu, Xet(Tep(H1), T0.AddHours(2)).Item1);
        Assert.Equal(XinTheoTep.QuaLon, Xet(lon, T0.AddHours(2)).Item1);
        // xin theo tên như trước: tệp cũ đã xoá, app đã cài, chỗ mở được theo tên, mục khác
        Assert.Equal(XinTheoTep.TheoTen, Xet(Tep(H1), T0.AddHours(2), con: false).Item1);
        Assert.Equal(XinTheoTep.TheoTen, Xet(Tep(H1), T0.AddHours(2), daCai: Tap("zalosetup.exe")).Item1);
        Assert.Equal(XinTheoTep.TheoTen, Xet(chua, T0.AddMinutes(1), theoTen: true).Item1);
        Assert.Equal(XinTheoTep.TheoTen, Xet(chua, T0.AddMinutes(1), muc: "roblox.exe").Item1);
        foreach (var k in new[] { XinTheoTep.ChuaBam, XinTheoTep.QuaCu, XinTheoTep.QuaLon }) Assert.True(CauLoi.HienDuoc(BoCaiDuyet.CauXin(k)!));
        Assert.Null(BoCaiDuyet.CauXin(XinTheoTep.CoBam));
        Assert.Null(BoCaiDuyet.CauXin(XinTheoTep.TheoTen));
    }

    [Fact]
    public void AppLocker_ThemDungBamVaNguoiKy_KhongMoDownloads()
    {
        var ds = new[] { Tep(H1) };
        var cs = new List<CuaSoCai>();
        Assert.True(Nhip(cs, ds, Sha(H1), Sha(H1), Sha(), T0));
        var luat = BoCaiDuyet.Luat(Cho(H1), ds, cs, Tap("zalosetup.exe"), null, T0);
        var hoc = new AppLockerOptions { ChildSid = Sid, AllowedApps = Array.Empty<string>(), ThuMucCai = Array.Empty<string>(), BoCaiDuyet = luat };
        foreach (var xml in new[] { AppLockerXml.Build(hoc), AppLockerXml.MergeChanApp(null, new[] { Sid }, Array.Empty<LuatChanApp>(), hoc) })
        {
            var ex = XDocument.Parse(xml).Descendants("FilePathRule").Single(r => (string?)r.Attribute("Action") == "Deny").Element("Exceptions")!;
            Assert.Equal(Al1, (string?)Assert.Single(ex.Descendants("FileHash")).Attribute("Data"));
            var k = Assert.Single(ex.Elements("FilePublisherCondition"));
            Assert.Equal((Pub, "*"), ((string?)k.Attribute("PublisherName"), (string?)k.Attribute("ProductName")));
            Assert.DoesNotContain(ex.Elements("FilePathCondition"), c => ((string?)c.Attribute("Path"))!.Contains("Users", StringComparison.OrdinalIgnoreCase) || ((string?)c.Attribute("Path"))!.Contains("zalo", StringComparison.OrdinalIgnoreCase));
        }
    }

    [Fact]
    public void Ghi_TepBiThay_BoDinhDanhCu_GiuMucDaDuyet()
    {
        var ds = BoCaiDuyet.Ghi(new[] { Tep(H1) }, Tai.ToUpperInvariant(), 1000, Sua, T0.AddMinutes(1), Sha());
        Assert.Equal(H1, Assert.Single(ds).Sha256);
        ds = BoCaiDuyet.Ghi(ds, Tai, 2000, Sua, T0.AddMinutes(2), Sha());
        Assert.Null(Assert.Single(ds).Sha256);
        ds = new List<TepBiChan> { Tep(H1) };
        for (var i = 1; i <= BoCaiDuyet.ToiDa + 5; i++) ds = BoCaiDuyet.Ghi(ds, $@"C:\Users\Be\Downloads\g{i}.exe", 1, Sua, T0.AddMinutes(i), Sha(H1));
        Assert.Equal(BoCaiDuyet.ToiDa, ds.Count);
        Assert.Contains(ds, t => t.Sha256 == H1);
    }

    [Fact]
    public void CuaLoiXin_BanGanNhat_CungTen_TrongNuaGio()
    {
        var moi = Tep(H2, @"C:\Users\Be\Desktop\ZaloSetup.exe"); moi.Luc = T0.AddMinutes(5);
        var ds = new[] { Tep(H1), moi, Tep(H1, Tai1) };
        Assert.Equal(H2, BoCaiDuyet.CuaLoiXin(ds, "ZaloSetup.exe", T0.AddMinutes(6))?.Sha256);
        Assert.Null(BoCaiDuyet.CuaLoiXin(ds, "zalosetup.exe", T0.AddHours(1)));
        Assert.Null(BoCaiDuyet.CuaLoiXin(ds, "zalo.me", T0));
    }

    [Theory]
    [InlineData(Tai, true, true)]
    [InlineData(@"C:\Users\Be\AppData\Local\Temp\x\setup.exe", true, false)]
    [InlineData(@"C:\Users\Be\AppData\Roaming\X\x.exe", true, false)]
    [InlineData(@"C:\Program Files\X\x.exe", false, false)]
    [InlineData(@"\\may\chia\x.exe", false, false)]
    [InlineData(@"C:\Users\Be\Downloads\..\x.exe", false, false)]
    [InlineData("", false, false)]
    public void NenGhi_NenBaoCon(string path, bool ghi, bool bao)
    {
        Assert.Equal(ghi, BoCaiDuyet.NenGhi(path, Win));
        Assert.Equal(bao, BoCaiDuyet.NenBaoCon(path, Win));
    }

    [Fact]
    public void ChuaMo_ChoToiKhiMayCoNgoaiLe()
    {
        var t = Tep(H1);
        HashSet<string> Xet(List<BoCaiChoPhep> cho, string[]? thuMuc = null, bool con = true, bool al = true) => BoCaiDuyet.ChuaMo(new[] { "zalosetup.exe" }, new[] { t }, cho, al, thuMuc, _ => con);
        Assert.Empty(Xet(Cho(H1)));
        Assert.Single(Xet(Cho()));                     // duyệt theo tên (máy chủ cũ)
        Assert.Single(Xet(Cho(H2)));                   // duyệt tệp khác
        Assert.Empty(Xet(Cho(), con: false));          // tệp không còn
        Assert.Empty(Xet(Cho(), new[] { @"zalosetup.exe|C:\Users\Be\Downloads" }));
        t.Bam = null;
        Assert.Single(Xet(Cho(H1)));                   // chưa lấy được băm AppLocker
        Assert.Empty(Xet(Cho(H1), al: false));         // Windows Home
        var a = new AnhLuatApp(true, true, true, new[] { "zalosetup.exe" }, new[] { "zalosetup.exe" });
        Assert.False(QuyenHieuLuc.App(a, "ZaloSetup.exe"));
        Assert.True(QuyenHieuLuc.App(a with { ChuaMo = null }, "ZaloSetup.exe"));
    }

    [Fact]
    public void LichQuetLai_KhongQuetDonDap()
    {
        var l = new LichQuetLai();
        Assert.False(l.Lay(0));
        Assert.True(l.Xin("them:zalo.exe", 1000));
        Assert.False(l.Xin("them:zalo.exe", 2000));
        Assert.True(l.Lay(1000));
        Assert.False(l.Lay(1000));
        Assert.True(l.Xin("chan:x", 5000));
        Assert.False(l.Lay(20_000));                   // < 30 giây sau lượt trước: giữ lại, không bỏ
        Assert.True(l.Lay(31_000));
        Assert.True(l.Xin("them:zalo.exe", 1000 + LichQuetLai.CungKhoaMs));
    }
}
