using System.Text;
using System.Xml.Linq;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1483: chương trình phụ cùng thư mục cài + cùng người ký chạy theo app; game chép vào thư mục Zalo / đổi tên thành Zalo.exe vẫn bị chặn.</summary>
public class HoSoAppKy1483Tests
{
    private const string Win = @"C:\Windows", Sid = "S-1-5-21-1-2-3-1001";
    private const string D = @"C:\Users\Be\AppData\Local\Programs\Zalo";
    private const string Zalo = D + @"\Zalo.exe", Cap = D + @"\ZaloCap.exe", Update = D + @"\Update.exe", Game = D + @"\game.exe", GoCai = D + @"\unins000.exe";
    private const string Pub = "O=VNG CORPORATION, L=HO CHI MINH, C=VN";
    private static readonly string[] TheoTen = { "zalo.exe|" + D, "unins000.exe|" + D };

    private readonly Dictionary<string, (string O, string Product, string? Goc)?> _ky = new(StringComparer.OrdinalIgnoreCase)
    {
        [Zalo] = ("VNG Corporation", "Zalo", "Zalo.exe"), [Cap] = ("VNG Corporation", "ZaloCap", "ZaloCap.exe"), [Update] = ("VNG Corporation", "Zalo Update", null),
        [Game] = ("Game Ltd", "Game", "game.exe"), [GoCai] = null,
    };
    private bool _alLoi;

    private static ISet<string> Tap(params string[] a) => new HashSet<string>(a, StringComparer.OrdinalIgnoreCase);
    private (string O, string Product, string? Goc)? Ky(string p) => _ky.TryGetValue(p, out var k) ? k : null;
    private IReadOnlyList<string> LietKe(string d) => _ky.Keys.Where(k => DanhSachApp.Trong(k, d)).OrderBy(k => k.Count(c => c == '\\')).ToList();
    /// <summary>Nhà phát hành AppLocker đọc được phải là của chính người ký tệp (như máy thật).</summary>
    private static string NhaPhatHanh(string o) => o.Equals("VNG Corporation", StringComparison.OrdinalIgnoreCase) ? Pub : $"O={o.ToUpperInvariant()}, L=REDMOND, C=US";
    private IReadOnlyDictionary<string, ExeKy> Al(IReadOnlyList<string> ds) => _alLoi ? new Dictionary<string, ExeKy>() : ds.ToDictionary(p => p, p => new ExeKy
        { Publisher = NhaPhatHanh(Ky(p)!.Value.O), Product = Ky(p)!.Value.Product.ToUpperInvariant(), Binary = Path.GetFileName(p.Replace('\\', '/')).ToUpperInvariant() }, StringComparer.OrdinalIgnoreCase);
    private List<HoSoThuMuc> Tao(IEnumerable<HoSoThuMuc>? cu = null, string[]? theoTen = null, ISet<string>? duyet = null) =>
        HoSoAppKy.Tao(cu, theoTen ?? TheoTen, duyet ?? Tap("zalo.exe"), Win, LietKe, Ky, Al, out _);
    private bool? Xet(string p, IEnumerable<HoSoThuMuc> ds, params string[] cho) => HoSoAppKy.Xet(p, ds, Tap(cho), Win, Ky);

    [Fact]
    public void ChuongTrinhPhu_CungThuMucCungNguoiKy_DuocChay_TepLaThiKhong()
    {
        var ds = Tao();
        foreach (var p in new[] { Zalo, Cap, Update }) Assert.True(Xet(p, ds, "zalo.exe"));
        Assert.False(Xet(Game, ds, "zalo.exe"));                                                     // game chép vào thư mục Zalo
        Assert.False(Xet(GoCai, ds, "zalo.exe"));                                                    // không ký ⇒ phải xin riêng
        Assert.False(Xet(@"C:\Users\Be\AppData\Local\Discord\Zalo.exe", ds, "zalo.exe"));            // game mang tên Zalo.exe ở thư mục app khác
        Assert.Null(Xet(@"C:\Program Files\Khac\khac.exe", ds, "zalo.exe"));
        Assert.Null(Xet(Cap, ds, "chrome.exe"));                                                     // Ba Mẹ bỏ Zalo ⇒ hết hiệu lực
        // bản mới: thư mục / tệp mới, cùng người ký
        _ky[D + @"\26.12\ZaloCall.exe"] = ("VNG CORPORATION", "ZaloCall", null);
        Assert.True(Xet(D + @"\26.12\ZaloCall.exe", ds, "zalo.exe"));
    }

    [Fact]
    public void ThayZaloExeBangGame_NguoiKyDaNhoKhongDoi()
    {
        var ds = Tao();
        _ky[Zalo] = ("Game Ltd", "Game", "game.exe");
        ds = Tao(ds);
        Assert.Equal("VNG Corporation", Assert.Single(ds).O);
        Assert.False(Xet(Zalo, ds, "zalo.exe"));
        // thư mục khác con tự dựng, quét ra cùng tên zalo.exe ⇒ vẫn theo người ký đã nhớ
        const string gia = @"C:\Users\Be\AppData\Local\Gia";
        _ky[gia + @"\zalo.exe"] = null;
        ds = Tao(ds, TheoTen.Append("zalo.exe|" + gia).ToArray());
        Assert.False(Xet(gia + @"\zalo.exe", ds, "zalo.exe"));
        Assert.True(HoSoAppKy.PhuThuMuc(ds, gia));
        // Ba Mẹ bỏ app ⇒ quên
        Assert.Empty(Tao(ds, duyet: Tap("chrome.exe")));
    }

    [Fact]
    public void AppLocker_TheoTungExe_KhongMoCaThuMuc()
    {
        var o = new AppLockerOptions { ChildSid = Sid, AllowedApps = new[] { "zalo.exe", "unins000.exe" }, ThuMucCai = TheoTen, HoSoAppKy = Tao() };
        foreach (var xml in new[] { AppLockerXml.Build(o), AppLockerXml.MergeChanApp(null, new[] { Sid }, Array.Empty<LuatChanApp>(), o) })
        {
            var ex = XDocument.Parse(xml).Descendants("FilePathRule").Single(r => (string?)r.Attribute("Action") == "Deny").Element("Exceptions")!;
            Assert.DoesNotContain(ex.Elements("FilePathCondition"), c => ((string?)c.Attribute("Path"))!.Contains("Zalo", StringComparison.OrdinalIgnoreCase));
            Assert.Equal(new[] { "UPDATE.EXE", "ZALO.EXE", "ZALOCAP.EXE" }, ex.Elements("FilePublisherCondition").Select(c => (string?)c.Attribute("BinaryName")).OrderBy(x => x, StringComparer.Ordinal));
            Assert.All(ex.Elements("FilePublisherCondition"), c => Assert.Equal(Pub, (string?)c.Attribute("PublisherName")));
        }
        o.AllowedApps = new[] { "chrome.exe" };
        Assert.DoesNotContain("VNG", AppLockerXml.Build(o));                                         // bỏ Zalo ⇒ chương trình phụ mất theo
    }

    [Fact]
    public void AppKhongKy_HoacOProgramFiles_GiuLuatThuMuc()
    {
        _ky[Zalo] = null;
        Assert.Empty(Tao());
        Assert.False(HoSoAppKy.PhuThuMuc(Tao(), D));
        const string pf = @"C:\Program Files\Zalo";
        _ky[pf + @"\zalo.exe"] = ("VNG Corporation", "Zalo", null);
        Assert.Empty(Tao(theoTen: new[] { "zalo.exe|" + pf }));
    }

    [Fact]
    public void DocChuKyLoi_GiuHoSoCu_ChuaCoThiChuaDoiLuat()
    {
        var cu = Tao();
        _alLoi = true;
        var kq = HoSoAppKy.Tao(cu, TheoTen, Tap("zalo.exe"), Win, LietKe, Ky, Al, out var thieu);
        Assert.True(thieu);
        Assert.Equal(3, Assert.Single(kq).Exe.Count);
        Assert.Empty(HoSoAppKy.Tao(null, TheoTen, Tap("zalo.exe"), Win, LietKe, Ky, Al, out thieu));
        Assert.True(thieu);
        // Windows Home: không có AppLocker, đóng-app vẫn theo người ký
        var home = HoSoAppKy.Tao(null, TheoTen, Tap("zalo.exe"), Win, LietKe, Ky, null, out thieu);
        Assert.False(thieu);
        Assert.False(Xet(Game, home, "zalo.exe"));
        Assert.True(Xet(Cap, home, "zalo.exe"));
    }

    [Fact]
    public void NguoiKyRong_CanCungSanPham()
    {
        const string v = @"C:\Users\Be\AppData\Local\Programs\Microsoft VS Code";
        _ky[v + @"\Code.exe"] = ("Microsoft Corporation", "Visual Studio Code", null);
        _ky[v + @"\pwsh.exe"] = ("Microsoft Corporation", "PowerShell", null);
        var ds = Tao(theoTen: new[] { "code.exe|" + v }, duyet: Tap("code.exe"));
        Assert.Equal("CODE.EXE", Assert.Single(Assert.Single(ds).Exe).Binary);                        // AppLocker cũng chỉ mở exe cùng sản phẩm
        Assert.True(Xet(v + @"\Code.exe", ds, "code.exe"));
        Assert.False(Xet(v + @"\pwsh.exe", ds, "code.exe"));
    }

    private sealed class Gia : IProcessControl
    {
        public List<RunningProc> Ds = new(); public List<int> Dong = new();
        public IEnumerable<RunningProc> ListChildProcesses(int s) => Ds;
        public bool Close(int id) { Dong.Add(id); return true; }
    }

    [Fact]
    public void DongApp_CungLuatVoiAppLocker()
    {
        var ds = Tao();
        var c = new Gia { Ds = { new(1, Zalo), new(2, Cap), new(3, Game), new(4, @"C:\Users\Be\AppData\Local\Discord\Zalo.exe"), new(5, Update) } };
        void Chay(params string[] cho) => ProcessEnforcer.Enforce(c, 1, cho, Array.Empty<string>(), winDir: Win, tenDaCai: Tap("zalo.exe"),
            thuMucDaCai: new[] { D, @"C:\Users\Be\AppData\Local\Discord" }, xetHoSo: p => HoSoAppKy.Xet(p, ds, Tap(cho), Win, Ky));
        Chay("zalo.exe");
        Assert.Equal(new[] { 3, 4 }, c.Dong);
        c.Dong.Clear();
        Chay("chrome.exe");
        Assert.Equal(new[] { 1, 2, 3, 4, 5 }, c.Dong);
    }

    [Fact]
    public void DocChuKy_BoDongHongVaThieuPhan()
    {
        string B(params string[] x) => Convert.ToBase64String(Encoding.UTF8.GetBytes(string.Join("\n", x)));
        var kq = HoSoAppKy.DocChuKy(B(Zalo, Pub, "ZALO", "ZALO.EXE") + "\r\nhỏng!\r\n" + B(Cap, Pub, "", "ZALOCAP.EXE") + "\r\n");
        Assert.Equal(2, kq.Count);
        Assert.Equal("ZALO.EXE", kq[Zalo].Binary);
        // thiếu sản phẩm / tên gốc ⇒ vẫn có nhà phát hành (cửa sổ cài #1482 chỉ cần phần này); thiếu nhà phát hành ⇒ bỏ
        Assert.Equal((Pub, ""), (kq[Cap].Publisher, kq[Cap].Product));
        var thieuGoc = Assert.Single(HoSoAppKy.DocChuKy(B(Zalo, Pub, "ZALO", "") + "\n" + B(Cap, "", "ZALO", "ZALOCAP.EXE"))).Value;
        Assert.Equal((Pub, ""), (thieuGoc.Publisher, thieuGoc.Binary));
    }

    private static bool CoLuat(IEnumerable<HoSoThuMuc> ds, string binary) =>
        HoSoAppKy.NgoaiLe(ds, Tap("zalo.exe")).Any(x => string.Equals((string?)x.Attribute("BinaryName"), binary, StringComparison.OrdinalIgnoreCase));

    /// <summary>Exe đúng người ký mà không viết được luật ⇒ chờ một lượt quét, còn bị chặn thì tìm được app cha để con xin.</summary>
    private static void PhaiXinDuoc(string path, string? product)
    {
        var cho = new ChoQuetLai();
        Assert.True(cho.ConCho(path, 1_000, null));
        Assert.True(cho.ConCho(path, 2_000, (500, 1_500)));                                          // lượt quét bắt đầu trước lần chặn: chưa tính
        Assert.True(cho.ConCho(path, 40_000, (3_000, 30_000)));                                      // vừa quét xong, luật chưa kịp áp
        Assert.False(cho.ConCho(path, 30_000 + ChoQuetLai.SauQuetMs, (3_000, 30_000)));
        Assert.False(cho.ConCho(path, 31_000 + ChoQuetLai.SauQuetMs, (3_000, 30_000)));              // con mở lại ⇒ không quay về chờ
        Assert.True(cho.ConCho(path + "x", 100_000, (3_000, 30_000)));                               // exe khác: tính riêng
        Assert.False(cho.ConCho(path + "x", 100_000 + ChoQuetLai.ToiDaMs, null));                    // quét lỗi mãi ⇒ không chờ mãi
        var e = new SuKienChanAppLocker(1, path, Sid, ExePhuAppLocker.LuatHoc, 9, Pub, product, null);
        var cha = ExePhuAppLocker.TimCha(e, new[] { new AppChaChay(7, Zalo, "zalo.exe", "Zalo", "VNG Corporation", "Zalo") }, Win);
        Assert.Equal("zalo.exe", cha?.Muc);
        Assert.Equal("Zalo", ExePhuAppLocker.TaoMuc(e, cha!, new DateTimeOffset(2026, 12, 28, 9, 0, 0, TimeSpan.Zero)).TenCha);
    }

    [Fact]
    public void ExeThieuTenGoc_KhongCoLuat_VanXinDuoc()
    {
        IReadOnlyDictionary<string, ExeKy> al(IReadOnlyList<string> ps) => ps.ToDictionary(p => p, p => new ExeKy
            { Publisher = Pub, Product = Ky(p)!.Value.Product, Binary = Ky(p)!.Value.Goc?.ToUpperInvariant() ?? "" }, StringComparer.OrdinalIgnoreCase);
        var ds = HoSoAppKy.Tao(null, TheoTen, Tap("zalo.exe"), Win, LietKe, Ky, al, out var thieu);
        Assert.False(thieu);                                                                          // đọc đủ, chỉ là tệp không có tên gốc ⇒ không thử lại mãi
        Assert.True(CoLuat(ds, "ZALO.EXE"));
        Assert.Equal(2, Assert.Single(ds).Exe.Count);                                                 // Update.exe (Goc = null) không có luật
        Assert.True(Xet(Update, ds, "zalo.exe"));
        PhaiXinDuoc(Update, "Zalo Update");
        // chính exe của app thiếu tên gốc ⇒ giữ luật cũ, không chặn app Ba Mẹ đã thêm
        _ky[Zalo] = ("VNG Corporation", "Zalo", null);
        Assert.Empty(HoSoAppKy.Tao(null, TheoTen, Tap("zalo.exe"), Win, LietKe, Ky, al, out _));
    }

    [Fact]
    public void ThuMucNhieuExe_ExeChinhLuonCoLuat_ExeVuotTranVanXinDuoc()
    {
        for (var i = 0; i < HoSoAppKy.ToiDaExe; i++) _ky[$@"{D}\p{i:00}.exe"] = ("VNG Corporation", "Zalo", $"p{i:00}.exe");
        IReadOnlyList<string> CuoiLaZalo(string d) => LietKe(d).Where(p => p != Zalo).Append(Zalo).ToList();
        var ds = HoSoAppKy.Tao(null, TheoTen, Tap("zalo.exe"), Win, CuoiLaZalo, Ky, Al, out _);
        Assert.Equal(HoSoAppKy.ToiDaExe, Assert.Single(ds).Exe.Count);
        Assert.True(CoLuat(ds, "ZALO.EXE"));
        var sot = _ky.Keys.Where(p => Path.GetFileName(p.Replace('\\', '/')).StartsWith('p') && !CoLuat(ds, Path.GetFileName(p.Replace('\\', '/')))).ToList();
        Assert.NotEmpty(sot);
        Assert.True(Xet(sot[0], ds, "zalo.exe"));
        PhaiXinDuoc(sot[0], "Zalo");
    }

    [Fact]
    public void DocThieuMotExe_ThuLai_KhongMatExeDaBiet()
    {
        var cu = Tao();
        IReadOnlyDictionary<string, ExeKy> al(IReadOnlyList<string> ps) => Al(ps).Where(x => x.Key != Cap).ToDictionary(x => x.Key, x => x.Value, StringComparer.OrdinalIgnoreCase);
        var ds = HoSoAppKy.Tao(cu, TheoTen, Tap("zalo.exe"), Win, LietKe, Ky, al, out var thieu);
        Assert.True(thieu);
        Assert.Equal(3, Assert.Single(ds).Exe.Count);
    }

    [Fact]
    public void ExePhu_GhiRoThuocAppNao() =>
        Assert.Equal("Update (của Zalo)", ExePhuAppLocker.TenHienThi(new ExePhuMuc { Ten = "update.exe", Cha = "zalo.exe", TenCha = "Zalo" }));
}
