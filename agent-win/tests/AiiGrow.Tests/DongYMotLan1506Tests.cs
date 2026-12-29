using System.Xml.Linq;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1506: app đã cài và đã được Ba Mẹ cho thì mở được mãi, kể cả exe ký số hợp lệ mà không ghi tên sản phẩm (Zalo-«bản»\Zalo.exe).</summary>
public class DongYMotLan1506Tests
{
    private const string Win = @"C:\Windows", Sid = "S-1-5-21-1-2-3-1001";
    private const string D = @"C:\Users\Be\AppData\Local\Programs\Zalo";
    private const string Mo = D + @"\Zalo.exe", Trong = D + @"\Zalo-26.11.12\Zalo.exe", Game = D + @"\game.exe", KhongKy = D + @"\la.exe";
    private const string Pub = "O=VNG CORPORATION, L=HO CHI MINH, C=VN";
    private static readonly string[] TheoTen = { "zalo.exe|" + D };

    private readonly Dictionary<string, (string O, string Product, string? Goc)?> _ky = new(StringComparer.OrdinalIgnoreCase)
    {
        [Mo] = ("VNG Corporation", "Zalo", "Zalo.exe"), [Trong] = ("VNG Corporation", "", null), [Game] = ("Game Ltd", "", null), [KhongKy] = null,
    };
    private readonly Dictionary<string, string?> _bam = new(StringComparer.OrdinalIgnoreCase) { [Mo] = B('1'), [Trong] = B('2'), [Game] = B('3'), [KhongKy] = B('4') };

    private static string B(char c) => "0x" + new string(c, 64);
    private static ISet<string> Tap(params string[] a) => new HashSet<string>(a, StringComparer.OrdinalIgnoreCase);
    private (string O, string Product, string? Goc)? Ky(string p) => _ky.TryGetValue(p, out var k) ? k : null;
    private IReadOnlyList<string> LietKe(string d) => _ky.Keys.Where(k => DanhSachApp.Trong(k, d)).OrderBy(k => k.Count(c => c == '\\')).ToList();
    private IReadOnlyDictionary<string, ExeKy> Al(IReadOnlyList<string> ds) => ds.ToDictionary(p => p, p => new ExeKy
        { Publisher = Ky(p)!.Value.O == "VNG Corporation" ? Pub : $"O={Ky(p)!.Value.O.ToUpperInvariant()}, C=US", Product = Ky(p)!.Value.Product.ToUpperInvariant(), Binary = Ky(p)!.Value.Goc?.ToUpperInvariant() ?? "" }, StringComparer.OrdinalIgnoreCase);
    private (string O, string Product, string Data, long Dai)? Bam(string p) =>
        Ky(p) is { } k && _bam.TryGetValue(p, out var b) && b != null ? (k.O, k.Product, b, 100L) : null;
    private List<HoSoThuMuc> Tao(IEnumerable<HoSoThuMuc>? cu, out bool thieu, string[]? theoTen = null, params string[] duyet) =>
        HoSoAppKy.Tao(cu, theoTen ?? TheoTen, Tap(duyet.Length > 0 ? duyet : new[] { "zalo.exe" }), Win, LietKe, Ky, Al, out thieu, Bam);
    private bool? Xet(string p, IEnumerable<HoSoThuMuc> ds, params string[] cho) => HoSoAppKy.Xet(p, ds, Tap(cho), Win, Ky);
    private static List<string?> BamCua(IEnumerable<HoSoThuMuc> ds, params string[] cho) =>
        HoSoAppKy.NgoaiLe(ds, Tap(cho)).Where(x => x.Name.LocalName == "FileHashCondition").Select(x => (string?)x.Element("FileHash")!.Attribute("Data")).ToList();

    [Fact]
    public void ExeCungNguoiKy_KhongGhiSanPham_VanDuocMo()
    {
        var ds = Tao(null, out var thieu);
        Assert.False(thieu);
        Assert.True(Xet(Trong, ds, "zalo.exe"));
        Assert.Equal(new[] { B('2') }, BamCua(ds, "zalo.exe"));                                       // chỉ đúng tệp thiếu thông tin đi theo băm
        Assert.False(Xet(Game, ds, "zalo.exe"));                                                      // khác người ký
        Assert.False(Xet(KhongKy, ds, "zalo.exe"));                                                   // không ký
        Assert.Empty(HoSoAppKy.NgoaiLe(ds, Tap("chrome.exe")));                                       // Ba Mẹ bỏ Zalo ⇒ mất cả hai loại luật
        Assert.NotEqual(HoSoAppKy.VanTay(ds, Tap("chrome.exe")), HoSoAppKy.VanTay(ds, Tap("zalo.exe")));
    }

    [Fact]
    public void LuatAppLocker_CoBam_KhongMoCaThuMuc()
    {
        var o = new AppLockerOptions { ChildSid = Sid, AllowedApps = new[] { "zalo.exe" }, ThuMucCai = TheoTen, HoSoAppKy = Tao(null, out _) };
        foreach (var xml in new[] { AppLockerXml.Build(o), AppLockerXml.MergeChanApp(null, new[] { Sid }, Array.Empty<LuatChanApp>(), o) })
        {
            var ex = XDocument.Parse(xml).Descendants("FilePathRule").Single(r => (string?)r.Attribute("Action") == "Deny").Element("Exceptions")!;
            Assert.Contains(ex.Descendants("FileHash"), h => (string?)h.Attribute("Data") == B('2'));
            Assert.DoesNotContain(ex.Descendants("FileHash"), h => (string?)h.Attribute("Data") is { } d && (d == B('3') || d == B('4')));
            Assert.DoesNotContain(ex.Elements("FilePathCondition"), c => ((string?)c.Attribute("Path"))!.Contains("Zalo", StringComparison.OrdinalIgnoreCase));
        }
    }

    [Fact]
    public void AppCapNhat_ThemBamMoi_QuetLoiThiGiuBamCu()
    {
        var ds = Tao(null, out _);
        const string moi = D + @"\Zalo-26.12.1\Zalo.exe";
        _ky[moi] = ("VNG Corporation", "", null);
        ds = Tao(ds, out var thieu);                                                                  // tệp mới chưa đọc được băm
        Assert.True(thieu);
        Assert.Contains(B('2'), BamCua(ds, "zalo.exe"));
        _bam[moi] = B('5'); _ky.Remove(Trong);
        ds = Tao(ds, out thieu);
        Assert.False(thieu);
        Assert.Equal(new[] { B('5') }, BamCua(ds, "zalo.exe"));                                       // bản cũ đã gỡ ⇒ bỏ băm cũ
    }

    [Fact]
    public void ExeChinhKhongGhiSanPham_VanTheoNguoiKy_KhongMoCaThuMuc()
    {
        _ky[Mo] = ("VNG Corporation", "", null);
        var ds = Tao(null, out _);
        Assert.Equal("VNG Corporation", Assert.Single(ds).O);
        Assert.Equal(new[] { B('1'), B('2') }, BamCua(ds, "zalo.exe").OrderBy(x => x));
        _bam[Mo] = _bam[Trong] = null;                                                                // chưa lấy được băm nào ⇒ giữ luật cũ, app đang dùng không bị chặn
        Assert.Empty(Tao(null, out var thieu));
        Assert.True(thieu);
    }

    [Fact]
    public void TepBiDoiGiuaChung_NguoiKyCuaBanChepQuyetDinh()
    {
        (string, string, string, long)? doi(string p) => ("Game Ltd", "", B('9'), 100L);
        var ds = HoSoAppKy.Tao(null, TheoTen, Tap("zalo.exe"), Win, LietKe, Ky, Al, out _, doi);
        Assert.Empty(BamCua(ds, "zalo.exe"));
    }

    [Theory]
    [InlineData("Microsoft Corporation"), InlineData("Google LLC")]
    public void NguoiKyNhieuApp_DuyetMotApp_KhongMoAppKhac(string hang)
    {
        const string v = @"C:\Users\Be\AppData\Local\Programs\App";
        _ky[v + @"\app.exe"] = (hang, "App Mot", "app.exe");
        _ky[v + @"\khac.exe"] = (hang, "App Hai", "khac.exe");
        _ky[v + @"\trong.exe"] = (hang, "", null);
        _bam[v + @"\khac.exe"] = B('6'); _bam[v + @"\trong.exe"] = B('7');
        var ds = Tao(null, out _, new[] { "app.exe|" + v }, "app.exe");
        Assert.True(Xet(v + @"\app.exe", ds, "app.exe"));
        Assert.False(Xet(v + @"\khac.exe", ds, "app.exe"));
        Assert.False(Xet(v + @"\trong.exe", ds, "app.exe"));
        Assert.Empty(BamCua(ds, "app.exe"));
    }

    [Fact]
    public void DoiTenAppKhacThanhTenAppDaDuyet_VanBiChan()
    {
        var ds = Tao(null, out _);
        const string gia = @"C:\Users\Be\AppData\Local\Khac\Zalo.exe";
        _ky[gia] = ("Game Ltd", "", null);
        Assert.False(Xet(gia, ds, "zalo.exe"));
        _ky[Trong] = ("Game Ltd", "Zalo", "Zalo.exe");
        Assert.False(Xet(Trong, ds, "zalo.exe"));
    }

    // ------------------------------------------------ app vừa thêm: xét xong người ký mới mở thư mục

    private bool MoCaThuMuc(IReadOnlyList<HoSoThuMuc>? hoSo, IReadOnlyCollection<string>? daXet, string[]? theoTen = null, params string[] cho)
    {
        var duyet = Tap(cho.Length > 0 ? cho : new[] { "zalo.exe" });
        var mo = HoSoAppKy.ThuMucMo(theoTen ?? TheoTen, HoSoAppKy.ChuaXet(theoTen ?? TheoTen, hoSo, daXet, duyet, Win));
        var xml = AppLockerXml.Build(new AppLockerOptions { ChildSid = Sid, AllowedApps = duyet.ToArray(), ThuMucCai = mo, HoSoAppKy = hoSo });
        return XDocument.Parse(xml).Descendants("FilePathRule").Single(r => (string?)r.Attribute("Action") == "Deny").Element("Exceptions")!
            .Elements("FilePathCondition").Any(c => string.Equals((string?)c.Attribute("Path"), D + @"\*", StringComparison.OrdinalIgnoreCase));
    }
    private List<HoSoThuMuc> TaoSo(IEnumerable<HoSoThuMuc>? cu, ref List<string>? so, out bool thieu, Func<IReadOnlyList<string>, IReadOnlyDictionary<string, ExeKy>>? al = null, Func<string, bool>? doc = null)
    {
        var luot = new List<string>();
        var ds = HoSoAppKy.Tao(cu, TheoTen, Tap("zalo.exe"), Win, LietKe, Ky, al ?? Al, out thieu, Bam, doc ?? (_ => true), luot);
        so = HoSoAppKy.SoDaXet(so, luot, TheoTen, Tap("zalo.exe"));
        return ds;
    }

    [Fact]
    public void AppVuaThem_ChuaXetXongNguoiKy_ChuaMoCaThuMuc()
    {
        List<string>? so = new();
        Assert.False(MoCaThuMuc(null, so));                                                           // vừa thêm, chưa xét
        Assert.False(MoCaThuMuc(null, so, new[] { TheoTen[0], "zaloupdate.exe|" + D }, "zalo.exe", "zaloupdate.exe"));   // tên khác cùng thư mục cũng chưa
        var ds = TaoSo(null, ref so, out _);
        Assert.False(MoCaThuMuc(ds, so));                                                             // xét xong: app ký số theo người ký
        Assert.Empty(HoSoAppKy.ChuaXet(TheoTen, ds, so, Tap("zalo.exe"), Win));
        Assert.True(Xet(Mo, ds, "zalo.exe"));
    }

    [Fact]
    public void DocNguoiKyLoi_VanDong_AppDangDungThiGiuNguyen()
    {
        IReadOnlyDictionary<string, ExeKy> loi(IReadOnlyList<string> _) => new Dictionary<string, ExeKy>();
        _bam[Mo] = _bam[Trong] = null;
        List<string>? so = new();
        var ds = TaoSo(null, ref so, out var thieu, loi);
        Assert.True(thieu);
        Assert.False(MoCaThuMuc(ds, so));                                                             // app vừa thêm
        so = HoSoAppKy.SoLucNangCap(TheoTen, Tap("zalo.exe"));
        ds = TaoSo(null, ref so, out _, loi);
        Assert.True(MoCaThuMuc(ds, so));                                                              // app đang dùng từ bản cũ: đọc lỗi không đóng lại
        _ky[Mo] = _ky[Trong] = null; so = new();
        ds = TaoSo(null, ref so, out thieu, doc: p => p != Mo);                                       // tệp đang bị giữ, không đọc được ≠ không ký
        Assert.True(thieu);
        Assert.False(MoCaThuMuc(ds, so));
    }

    [Fact]
    public void AppKhongKy_XetXong_MoNhuCu_BoAppThiXetLai()
    {
        _ky[Mo] = _ky[Trong] = null;
        List<string>? so = new();
        var ds = TaoSo(null, ref so, out var thieu);
        Assert.False(thieu);
        Assert.True(MoCaThuMuc(ds, so));
        Assert.True(MoCaThuMuc(null, null));                                                          // chưa có sổ (vừa lên bản mới) ⇒ như cũ
        Assert.Empty(HoSoAppKy.SoDaXet(so, Array.Empty<string>(), TheoTen, Tap("chrome.exe")));       // Ba Mẹ bỏ app
        Assert.Empty(HoSoAppKy.ChuaXet(new[] { @"x.exe|C:\Program Files\X" }, null, new List<string>(), Tap("x.exe"), Win));   // Program Files: con không ghi được
    }

    [Fact]
    public void ThemAppCungThuMuc_AppKhongKyDangDung_KhongBiDongGiuaChung()
    {
        var hai = new[] { TheoTen[0], "game.exe|" + D };
        var so = HoSoAppKy.SoLucNangCap(TheoTen, Tap("zalo.exe"));
        Assert.Empty(HoSoAppKy.ChuaXet(hai, null, so, Tap("zalo.exe", "game.exe"), Win));
        Assert.Equal(new[] { D }, HoSoAppKy.ChuaXet(hai, null, new List<string>(), Tap("zalo.exe", "game.exe"), Win));
    }

    [Fact]
    public void ThuLaiDocNguoiKy_TangDan_CoTran()
    {
        var l = new LichThuLaiKy();
        Assert.True(l.Den(0));
        long bay = 0;
        foreach (var giay in new[] { 5, 10, 20, 40, 80, 160, 300, 300 })
        {
            l.Loi(bay);
            Assert.False(l.Den(bay + giay * 1000 - 1));
            Assert.True(l.Den(bay += giay * 1000));
        }
        l.Loi(bay); l.Xong();
        Assert.True(l.Den(bay));
    }

    // ------------------------------------------------ app chính của bộ cài đã đồng ý

    private static AppKy A(string muc, string o, params string[] ten) => new(muc, muc, o, ten);
    /// <summary>Hết cửa sổ cài: tệp KHÁC cùng người ký, cùng sản phẩm, mang tên app khác không trúng ngoại lệ nào; chính app đã cho thì trúng dù tệp mang tên gì (cùng nội dung, #1483).</summary>
    [Fact]
    public void HetCuaSoCai_TepKhacCungNguoiKy_KhongTrungNgoaiLe()
    {
        const string dir = @"C:\Users\Be\AppData\Local\Programs\VeTranh13", app = dir + @"\vetranh13.exe", pub = "O=HANG C, C=VN";
        var tuDo = DateTimeOffset.UtcNow;
        var duyet = Tap("vetranh13.exe", "vetranh13-setup.exe");
        var bo = new TepBiChan { Ten = "vetranh13-setup.exe", Sha256 = "s", Bam = "0x" + new string('B', 64), Dai = 9, O = "Hang C", Publisher = pub };
        var hoSo = HoSoAppKy.Tao(null, new[] { "vetranh13.exe|" + dir }, duyet, Win, _ => new[] { app }, _ => ("Hang C", "VeTranh13", "vetranh13.exe"),
            ds => ds.ToDictionary(p => p, _ => new ExeKy { Publisher = pub, Product = "VETRANH13", Binary = "VETRANH13.EXE" }), out _);
        bool Trung(string tenGoc, double phut)
        {
            var luat = BoCaiDuyet.Luat(new[] { new BoCaiChoPhep { Ten = bo.Ten, Sha256 = "s" } }, new[] { bo }, new[] { new CuaSoCai { Sha256 = "s", Tu = tuDo } }, duyet, Tap(), tuDo.AddMinutes(phut));
            var xml = System.Xml.Linq.XDocument.Parse(AppLockerXml.Build(new AppLockerOptions { ChildSid = Sid, AllowedApps = duyet.ToList(), ThuMucCai = new[] { "vetranh13.exe|" + dir, @"xekhac13.exe|C:\Users\Be\AppData\Local\Zz13" }, HoSoAppKy = hoSo, BoCaiDuyet = luat }));
            Assert.DoesNotContain(xml.Descendants("FilePathCondition"), x => ((string)x.Attribute("Path")!).Contains("Zz13") || ((string)x.Attribute("Path")!).Contains("VeTranh13"));
            return xml.Descendants("FilePublisherCondition").Any(x => (string?)x.Attribute("PublisherName") == pub && (string?)x.Attribute("ProductName") is ("*" or "VETRANH13")
                && ((string?)x.Attribute("BinaryName") == "*" || tenGoc.Equals((string?)x.Attribute("BinaryName"), StringComparison.OrdinalIgnoreCase)));
        }
        Assert.True(Trung("phu13.exe", 1));                  // trong cửa sổ cài: mọi tệp cùng người ký
        Assert.False(Trung("phu13.exe", 120));               // hết cửa sổ
        Assert.True(Trung("vetranh13.exe", 120));            // app chính (và bản chép y hệt của nó)
    }

    private const string Vng = "VNG CORPORATION";

    [Fact]
    public void BoCaiCaiRaAppChinh_CungNguoiKy()
    {
        Assert.Equal("zalo.exe", DongYMotLan.Chon(Vng, new[] { "Zalo" }, new[] { A("zalo.exe", "VNG Corporation", "Zalo") })?.Muc);
        Assert.Equal("zalo.exe", DongYMotLan.Chon(Vng, new[] { "Zalo Setup" }, new[] { A("zalo.exe", Vng) })?.Muc);                 // app không ghi tên: chỉ một app mới
        Assert.Equal("telegram.exe", DongYMotLan.Chon("Telegram FZ-LLC", new[] { "Telegram Desktop" }, new[] { A("telegram.exe", "Telegram FZ-LLC", "Telegram Desktop") })?.Muc);
        Assert.Null(DongYMotLan.Chon(Vng, new[] { "Zalo" }, new[] { A("game.exe", "Game Ltd", "Zalo") }));                          // khác người ký, trùng tên
        Assert.Null(DongYMotLan.Chon(null, new[] { "Zalo" }, new[] { A("zalo.exe", Vng, "Zalo") }));                                // bộ cài không ký
        Assert.Null(DongYMotLan.Chon(Vng, new[] { "Zalo" }, Array.Empty<AppKy>()));
    }

    [Fact]
    public void AppDiKem_KhongTuThem()
    {
        var kem = A("zingmp3.exe", Vng, "Zing MP3");
        Assert.Equal("zalo.exe", DongYMotLan.Chon(Vng, new[] { "Zalo" }, new[] { kem, A("zalo.exe", Vng, "Zalo") })?.Muc);
        Assert.Null(DongYMotLan.Chon(Vng, new[] { "Zalo" }, new[] { kem }));
        Assert.Null(DongYMotLan.Chon(Vng, new[] { "Zalo" }, new[] { A("a.exe", Vng), A("b.exe", Vng) }));                           // không rõ app nào là chính
    }

    [Fact]
    public void NguoiKyNhieuApp_PhaiTrungHanTen()
    {
        const string ms = "Microsoft Corporation", gg = "Google LLC";
        Assert.Equal("microsoft.4297127d64ec6", DongYMotLan.Chon(ms, new[] { "MinecraftInstaller" }, new[] { A("microsoft.4297127d64ec6", ms, "Minecraft Launcher") })?.Muc);
        Assert.Null(DongYMotLan.Chon(ms, new[] { "Microsoft Visual Studio Code" }, new[] { A("devenv.exe", ms, "Microsoft Visual Studio") }));
        Assert.Null(DongYMotLan.Chon(ms, Array.Empty<string>(), new[] { A("code.exe", ms, "Visual Studio Code") }));
        Assert.Equal("chrome.exe", DongYMotLan.Chon(gg, new[] { "Google Chrome Installer" }, new[] { A("chrome.exe", gg, "Google Chrome") })?.Muc);
        Assert.Null(DongYMotLan.Chon(gg, new[] { "Google Chrome Installer" }, new[] { A("drive.exe", gg, "Google Drive") }));
    }

    // ------------------------------------------------ mục được cấp quyền phải là tên đã ký, đúng một chỗ trên máy

    [Theory]
    [InlineData("X.exe", "Telegram.exe", "Telegram Desktop", KhopTenTep.Sai)]        // tệp ký thật bị chép thành tên app khác
    [InlineData("X.exe", null, "Telegram Desktop", KhopTenTep.Sai)]
    [InlineData("telegram.exe", "Telegram.exe", "", KhopTenTep.Khop)]
    [InlineData("telegram.exe", "", "Telegram Desktop", KhopTenTep.Khop)]
    [InlineData("coccoc.exe", null, "Cốc Cốc", KhopTenTep.Sai)]                      // dấu khác nhau ⇒ không đoán
    [InlineData("zingmp3.exe", null, "Zing MP3", KhopTenTep.Khop)]
    [InlineData("notepad.exe", "NOTEPAD.EXE.MUI", "Windows", KhopTenTep.Khop)]
    [InlineData("setup.exe", null, "Setup", KhopTenTep.Khop)]
    [InlineData("zalo.exe", null, " ", KhopTenTep.KhongCoTen)]
    [InlineData(".exe", null, null, KhopTenTep.Sai)]
    public void TenTep_PhaiKhopTenDaKy(string tep, string? goc, string? sanPham, KhopTenTep mong) => Assert.Equal(mong, DongYMotLan.XetTenTep(tep, goc, sanPham));

    private static AppThat T(string duong, string ten) => new() { Khoa = "exe:" + duong.ToLowerInvariant(), Muc = BoCaiDuyet.TenTep(duong), Ten = ten, Nguon = "start", DuongDan = duong };

    [Fact]
    public void TrungTenAppKhac_KhongCapTheoTen()
    {
        AppThat that = T(@"C:\Program Files\X\X.exe", "X"), chep = T(@"C:\Users\Be\AppData\Local\Zz\X.exe", "Zz");
        Assert.False(DongYMotLan.ChiMotCho(chep, DanhSachApp.TenThuMuc(new[] { that, chep }, Win)));
        Assert.False(DongYMotLan.ChiMotCho(that, DanhSachApp.TenThuMuc(new[] { that, chep }, Win)));
        Assert.True(DongYMotLan.ChiMotCho(chep, DanhSachApp.TenThuMuc(new[] { chep }, Win)));
        Assert.True(DongYMotLan.ChiMotCho(T(Mo, "Zalo"), DanhSachApp.TenThuMuc(new[] { T(Mo, "Zalo"), T(Trong, "Zalo cũ") }, Win)));   // bản theo số trong cùng thư mục app
        Assert.False(DongYMotLan.ChiMotCho(chep, Array.Empty<string>()));
        // mốc nhớ cả tên mục: tên đã có trên máy thì chỗ mới không phải «app mới»
        var m = Assert.Single(DongYMotLan.CapNhatMoc(null, new[] { "s1" }, null, new[] { that }, DateTimeOffset.UnixEpoch)!);
        Assert.False(DongYMotLan.LaMoi(chep, m));
        Assert.False(DongYMotLan.CoTuTruoc(chep, m));
        Assert.True(DongYMotLan.CoTuTruoc(that, m));
        Assert.True(DongYMotLan.LaMoi(T(Mo, "Zalo"), m));
    }

    [Fact]
    public void AppTungBiGo_CaiLai_ChiNhanKhiTrungHanTen()
    {
        Assert.Equal("zalo.exe", DongYMotLan.ChonCoSan(Vng, new[] { "Zalo Setup" }, new[] { A("zalo.exe", Vng, "Zalo"), A("zingmp3.exe", Vng, "Zing MP3") })?.Muc);
        Assert.Null(DongYMotLan.ChonCoSan(Vng, new[] { "Zalo" }, new[] { A("a.exe", Vng) }));                                        // không ghi tên
        Assert.Null(DongYMotLan.ChonCoSan(Vng, new[] { "Zalo" }, new[] { A("zalopay.exe", Vng, "Zalo Pay") }));
        Assert.Null(DongYMotLan.ChonCoSan(Vng, new[] { "Zalo" }, new[] { A("zalo.exe", "Game Ltd", "Zalo") }));
        Assert.True(DongYMotLan.CoThe("Zalo", new[] { "Zalo Setup" }));
        Assert.False(DongYMotLan.CoThe("Word", new[] { "Zalo Setup" }));
    }

    [Fact]
    public void MayChung_DoiBe_GiuMocCuaBeKia()
    {
        var bay = DateTimeOffset.UnixEpoch;
        var an = DongYMotLan.CapNhatMoc(null, new[] { "s1" }, "an", Array.Empty<AppThat>(), bay)!;
        Assert.Null(DongYMotLan.CapNhatMoc(an, Array.Empty<string>(), "binh", Array.Empty<AppThat>(), bay));                        // đổi bé: luật của Bình không có s1
        var hai = DongYMotLan.CapNhatMoc(an, new[] { "s1" }, "binh", new[] { T(Mo, "Zalo") }, bay)!;
        Assert.Equal(new[] { "an", "binh" }, hai.Select(m => m.Be).OrderBy(x => x));
        Assert.Equal("binh", Assert.Single(DongYMotLan.CapNhatMoc(hai, Array.Empty<string>(), "an", Array.Empty<AppThat>(), bay)!).Be);   // Ba Mẹ gỡ ở An
    }

    [Fact]
    public void LoiXinChoMang_GiuLuotTrangCai()
    {
        var x = new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = "a.exe", Sha256 = "s", KyBoi = "K", TrangCai = "t1", Luc = DateTimeOffset.UtcNow };
        Assert.Equal("t1", System.Text.Json.JsonSerializer.Deserialize<LoiXinCho>(System.Text.Json.JsonSerializer.Serialize(x, Json.Options), Json.Options)!.TrangCai);
        var bo = new XinBoDs();
        bo.Them(new[] { x }, DateTimeOffset.UtcNow);
        Assert.Equal("t1", Assert.Single(bo.Items).TrangCai);
    }

    // ------------------------------------------------ «cho cài app từ trang này»

    private static readonly TrangCaiChoPhep Trang = new() { Id = "t1", Mien = "minecraft.net", Url = new() { "https://aka.ms/minecraftClientWindows", "https://launcher.mojang.com/download/MinecraftInstaller.exe" } };

    [Fact]
    public void NguonTep_DungTrangDaCho()
    {
        string? Cua(string u) => DongYMotLan.CuaTrang(u, new[] { Trang })?.Id;
        Assert.Equal("t1", Cua("https://launcher.mojang.com/download/MinecraftInstaller.exe?ref=mcnet"));
        Assert.Equal("t1", Cua("https://dl.minecraft.net/a.exe"));
        foreach (var u in new[] { "https://launcher.mojang.com/download/khac.exe", "https://minecraft.net.la.example/a.exe", "https://xminecraft.net/a.exe", "http://minecraft.net/a.exe", "https://minecraft.net:8443/a.exe", "https://a@minecraft.net/a.exe", "" })
            Assert.Null(Cua(u));
        Assert.Equal("https://a.example/x.exe", DongYMotLan.HostUrl("[ZoneTransfer]\r\nZoneId=3\r\nReferrerUrl=https://b.example/\r\nHostUrl=https://a.example/x.exe\r\n"));
        Assert.Null(DongYMotLan.HostUrl("[ZoneTransfer]\r\nHostUrl=about:internet"));
    }

    private sealed class MayGia(byte[] tep, bool doan, string? chuyen = null) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage q, CancellationToken ct)
        {
            if (chuyen != null) return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.Found) { Headers = { Location = new Uri(chuyen) } });
            if (!doan) return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.OK) { Content = new ByteArrayContent(tep) });
            var r = q.Headers.Range!.Ranges.Single();
            if (r.To >= tep.Length) return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.RequestedRangeNotSatisfiable));
            var c = new ByteArrayContent(tep[(int)r.From!.Value..((int)r.To!.Value + 1)]);
            c.Headers.ContentRange = new System.Net.Http.Headers.ContentRangeHeaderValue(r.From.Value, r.To.Value, tep.Length);
            return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.PartialContent) { Content = c });
        }
    }

    /// <summary>PE32+ tối giản: khối chữ ký 64 byte ở cuối.</summary>
    private static byte[] Pe(byte chuKy)
    {
        var d = new byte[1064];
        (d[0], d[1], d[0x3c]) = ((byte)'M', (byte)'Z', 0x80);
        (d[0x80], d[0x81]) = ((byte)'P', (byte)'E');
        BitConverter.GetBytes((ushort)0x20b).CopyTo(d, 0x80 + 24);
        BitConverter.GetBytes(1000).CopyTo(d, 0x80 + 24 + 144);
        BitConverter.GetBytes(64).CopyTo(d, 0x80 + 24 + 148);
        Array.Fill(d, chuKy, 1000, 64);
        return d;
    }

    [Fact]
    public async Task MayTuDoiChieuTepVoiTrang()
    {
        const string u = "https://minecraft.net/a.exe";
        async Task<bool> Xet(byte[] may, byte[] trang, bool doan, string? chuyen = null, string url = u)
        {
            using var http = new HttpClient(new MayGia(trang, doan, chuyen));
            return await DongYMotLan.CungTep(http, url, new MemoryStream(may), CancellationToken.None);
        }
        foreach (var doan in new[] { true, false })
        {
            Assert.True(await Xet(Pe(7), Pe(7), doan));
            Assert.False(await Xet(Pe(7), Pe(8), doan));                                // tệp khác mang địa chỉ của trang
            Assert.False(await Xet(Pe(7), Pe(7).Append((byte)0).ToArray(), doan));
        }
        Assert.False(await Xet(Pe(7), Pe(7), true, chuyen: "https://la.example/a.exe"));   // không theo chuyển hướng
        Assert.False(await Xet(Pe(7), Pe(7), true, url: "http://minecraft.net/a.exe"));
        Assert.False(await Xet(new byte[2000], new byte[2000], false));                 // không có khối chữ ký
    }

    /// <summary>Trang có địa chỉ tải cố định; mỗi lần tải chuyển sang một máy phát khác.</summary>
    private sealed class MayPhatGia(Dictionary<string, byte[]> tep) : HttpMessageHandler
    {
        private int _n;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage q, CancellationToken ct)
        {
            var u = q.RequestUri!;
            if (u.Scheme != "https") throw new InvalidOperationException("chỉ được gọi qua https");
            HttpResponseMessage Chuyen(string d) => new(System.Net.HttpStatusCode.Found) { Headers = { Location = new Uri(d, UriKind.RelativeOrAbsolute) } };
            if (u.Host == "zalo.me") return Task.FromResult(u.AbsolutePath == "/pc" ? Chuyen("/tai/pc") : u.AbsolutePath == "/tai/pc" ? Chuyen($"https://may-{++_n}.zcdn.vn/win/ZaloSetup.exe") : u.AbsolutePath == "/http" ? Chuyen("http://may-1.zcdn.vn/win/ZaloSetup.exe") : u.AbsolutePath == "/ip" ? Chuyen("https://10.0.0.1/win/ZaloSetup.exe") : new(System.Net.HttpStatusCode.NotFound));
            return Task.FromResult(tep.TryGetValue(u.AbsolutePath, out var d) ? new HttpResponseMessage(System.Net.HttpStatusCode.OK) { Content = new ByteArrayContent(d) } : new(System.Net.HttpStatusCode.NotFound));
        }
    }

    [Fact]
    public async Task DiaChiTepDoiMoiLanTai_VanNhanRaTepCuaTrang()
    {
        using var http = new HttpClient(new MayPhatGia(new() { ["/win/ZaloSetup.exe"] = Pe(7) }));
        async Task<string?> Cua(byte[] tep, string? host, params string[] goc) =>
            (await DongYMotLan.TrangCua(http, host, new[] { new TrangCaiChoPhep { Id = "t1", Mien = "zalo.me", Goc = goc.ToList() } }, new MemoryStream(tep), CancellationToken.None))?.Id;
        Assert.Equal("t1", await Cua(Pe(7), "https://may-99.zcdn.vn/win/ZaloSetup.exe?t=9", "https://zalo.me/pc"));
        Assert.Equal("t1", await Cua(Pe(7), null, "https://zalo.me/hong", "https://zalo.me/pc"));        // tệp không ghi nguồn tải
        Assert.Null(await Cua(Pe(8), "https://may-1.zcdn.vn/win/ZaloSetup.exe", "https://zalo.me/pc"));  // tệp khác tự nhận địa chỉ của trang
        Assert.Null(await Cua(Pe(7), "https://may-1.zcdn.vn/win/ZaloSetup.exe"));                        // trang không dẫn tới tệp
        Assert.Equal("t1", await Cua(Pe(7), null, "https://zalo.me/http"));                              // chặng http ⇒ vẫn gọi qua https
        Assert.Null(await Cua(Pe(7), null, "https://zalo.me/ip"));
    }

    private sealed class Loi429(int so) : HttpMessageHandler
    {
        public int N;
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage q, CancellationToken ct) => Task.FromResult(new HttpResponseMessage(++N <= so ? System.Net.HttpStatusCode.TooManyRequests : System.Net.HttpStatusCode.OK));
    }

    [Fact]
    public async Task MayChuTrangBaoHoiNhanh_HoiLaiMotLan()
    {
        async Task<(string?, int)> Di(int so) { var g = new Loi429(so); using var http = new HttpClient(g); return (await DongYMotLan.TheoChuyenHuong(http, "https://zalo.me/pc", CancellationToken.None, TimeSpan.Zero), g.N); }
        var (duoc, n1) = await Di(1);
        Assert.Equal("https://zalo.me/pc", duoc);
        Assert.Equal(2, n1);
        var (hong, n2) = await Di(9);
        Assert.Null(hong);
        Assert.Equal(2, n2);
    }

    /// <summary>Máy chủ cũ chưa có đường app-da-cai rồi được nâng cấp.</summary>
    private sealed class MayChu(Queue<System.Net.HttpStatusCode> ma) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage q, CancellationToken ct) =>
            Task.FromResult(new HttpResponseMessage(ma.Dequeue()) { Content = new StringContent("""{"them":true,"error":"x"}""", System.Text.Encoding.UTF8, "application/json") });
    }

    [Fact]
    public async Task MayChuTra404_BaoLaiSauMotGio_KhongThoiHan()
    {
        long gio = 1_000;
        long phut(int n) => 1_000 + n * 60_000L;
        var lich = new LichBaoLai();
        using var api = new ApiClient("https://x.vn", "t", new MayChu(new(new[] { System.Net.HttpStatusCode.NotFound, System.Net.HttpStatusCode.NotFound, System.Net.HttpStatusCode.BadGateway, System.Net.HttpStatusCode.OK })));
        Task<KetQuaAppDaCai> Bao() => lich.Goi(() => api.AppDaCaiAsync("s", A("zalo.exe", Vng, "Zalo"), Vng, false, null), () => gio);
        Assert.False(lich.DenLuc(long.MaxValue));                                                    // chưa lỗi lần nào ⇒ không có gì phải báo lại
        Assert.Equal(404, (await Assert.ThrowsAsync<ApiException>(Bao)).StatusCode);
        Assert.False(lich.DenLuc(phut(59)));
        Assert.True(lich.DenLuc(phut(60)));
        gio = phut(60); lich.Xoa();
        await Assert.ThrowsAsync<ApiException>(Bao);                                                 // vẫn 404 ⇒ hẹn tiếp, không thôi hẳn
        Assert.False(lich.DenLuc(phut(119)));
        Assert.True(lich.DenLuc(phut(120)));
        gio = phut(120); lich.Xoa();
        await Assert.ThrowsAsync<ApiException>(Bao);                                                 // lỗi thường ⇒ 5 phút
        Assert.True(lich.DenLuc(phut(125)));
        gio = phut(125); lich.Xoa();
        Assert.True((await Bao()).Them);
        Assert.False(lich.DenLuc(long.MaxValue));
    }

    [Fact]
    public void AppChoTheoBam_TuCapNhat_BaoBanMoi()
    {
        AppThat z = T(Mo, "Zalo"), khac = T(@"C:\Users\Be\AppData\Local\Zz\X.exe", "X");
        string cu = DongYMotLan.DauTep(Mo, 10, DateTime.UnixEpoch), moi = DongYMotLan.DauTep(Mo, 11, DateTime.UnixEpoch);
        var m = new MocBoCai { Sha256 = "s", Xong = true };
        Assert.True(DongYMotLan.ChiTheoBam(KhopTenTep.KhongCoTen, true));
        Assert.False(DongYMotLan.ChiTheoBam(KhopTenTep.KhongCoTen, false));
        Assert.False(DongYMotLan.ChiTheoBam(KhopTenTep.Khop, true));
        Assert.False(DongYMotLan.LaBanMoi(z, m, Vng, moi));                                          // app được cho theo tên ⇒ không báo lẻ
        DongYMotLan.NhoBan(m, "zalo.exe", cu, "app1");
        Assert.Equal(new[] { "s", null }, DongYMotLan.BoApp(new[] { new TepBiChan { Sha256 = "s" }, new TepBiChan { Sha256 = "app1" }, new TepBiChan() }, new[] { m }).Select(t => t.Sha256));   // app không phải bộ cài
        Assert.False(DongYMotLan.LaBanMoi(z, m, Vng, cu));
        Assert.True(DongYMotLan.LaBanMoi(z, m, Vng, moi));
        Assert.False(DongYMotLan.LaBanMoi(khac, m, Vng, moi));
        Assert.False(DongYMotLan.LaBanMoi(z, m, "Microsoft Corporation", moi));
        for (var i = 0; i < 9; i++) DongYMotLan.NhoBan(m, "zalo.exe", "b" + i, "h" + i);
        Assert.Equal(5, m.BanDaBao!.Count);
        Assert.Equal("b8", m.BanDaBao[0]);
    }

    [Fact]
    public void MayPhatAnhEm_ChiDungDuongDanTep()
    {
        Assert.Equal("https://zcdn.vn/win/ZaloSetup.exe", DongYMotLan.MucTrinhDuyet("https://*.zcdn.vn/win/ZaloSetup.exe"));
        foreach (var u in new[] { "https://*.vn/x.exe", "https://*.zcdn.vn/", "https://*.zcdn.vn/*", "http://*.zcdn.vn/x.exe", "https://a.*.vn/x.exe" }) Assert.Null(DongYMotLan.MucTrinhDuyet(u));
        var p = WebPolicy.Parse("""{"windows":{"web":{"cheDo":"chi_cho_phep","cho":["zalo.me"],"tai":["https://*.zcdn.vn/win/ZaloSetup.exe","https://*.vn/x.exe"]}}}""")!;
        Assert.Equal(new[] { "https://*.zcdn.vn/win/ZaloSetup.exe" }, p.Tai);
    }

    [Fact]
    public void LuatWeb_ChiMoDungDiaChiTai()
    {
        const string json = """{"windows":{"web":{"cheDo":"chi_cho_phep","chan":[],"cho":["minecraft.net"],"tai":["https://aka.ms/minecraftClientWindows","http://a.example/x.exe","https://*/x","https://a.example/"]}}}""";
        var (chan, cho) = WebPolicyKeys.Lap(WebPolicy.Parse(json)!, "app.example.com");
        Assert.Contains("*", chan);
        Assert.Contains("https://.aka.ms/minecraftClientWindows", cho);
        Assert.DoesNotContain(cho, x => x.Contains("a.example") || x == "aka.ms");
        Assert.Empty(WebPolicy.Parse(json)!.HetSao(new[] { "minecraft.net" }).Tai);      // trang hết sao ⇒ địa chỉ tải cũng đóng
        Assert.Empty(WebPolicy.Parse("""{"windows":{"web":{"cheDo":"chi_cho_phep","cho":["a.vn"]}}}""")!.Tai);
    }

    [Fact]
    public void ChinhSach_MayChuCuKhongGuiTrangCai()
    {
        Assert.Empty(DongYMotLan.Chuan(null));
        var ds = DongYMotLan.Chuan(new TrangCaiChoPhep?[] { null, new() { Id = "a", Mien = "khong-phai-mien" }, new() { Id = "b", Mien = "Zalo.me", Url = new() { "https://x.example/a.exe", "file:///c:/a.exe" } } });
        Assert.Equal(("b", "zalo.me", 1), (ds.Single().Id, ds[0].Mien, ds[0].Url.Count));
    }
}
