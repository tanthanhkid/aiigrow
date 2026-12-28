using System.Xml.Linq;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1015: exe phụ của app được phép bị AppLocker chặn (OpenCode → opencode-cli.exe ở %APPDATA%, 7-Zip → 7zG.exe).</summary>
public class ExePhuAppLockerTests
{
    private const string Sid = "S-1-5-21-1111111111-2222222222-3333333333-1001";
    private static readonly DateTimeOffset Moc = new(2026, 12, 5, 17, 10, 15, TimeSpan.FromHours(7));
    private const string CliPath = @"C:\USERS\BE\APPDATA\ROAMING\AI.OPENCODE.DESKTOP\CLI\2.4.5-X64\OPENCODE-CLI.EXE";
    private const string OpenCodeExe = @"C:\Users\Be\AppData\Local\Programs\OpenCode\OpenCode.exe";

    private static string SuKien(string filePath, string fqbn = "-", string rule = ExePhuAppLocker.LuatHoc, string sid = Sid, long rid = 42, int pid = 9999, string hash = "ABCDEF") => $@"
<Event xmlns=""http://schemas.microsoft.com/win/2004/08/events/event"">
  <System><Provider Name=""Microsoft-Windows-AppLocker""/><EventID>8004</EventID><EventRecordID>{rid}</EventRecordID><Security UserID=""{sid}""/></System>
  <UserData><RuleAndFileData xmlns=""http://schemas.microsoft.com/schemas/event/Microsoft.Windows/1.0.0.0"">
    <PolicyName>EXE</PolicyName><RuleName>{rule}</RuleName><TargetUser>{sid}</TargetUser><TargetProcessId>{pid}</TargetProcessId>
    <FilePath>{filePath}</FilePath><FileHash>{hash}</FileHash><Fqbn>{fqbn}</Fqbn>
  </RuleAndFileData></UserData>
</Event>";

    [Fact]
    public void Doc_SuKien8004_KhongKy_MoRongOsDrive()
    {
        var e = ExePhuAppLocker.Doc(SuKien(@"%OSDRIVE%\USERS\BE\APPDATA\ROAMING\AI.OPENCODE.DESKTOP\CLI\2.4.5-X64\OPENCODE-CLI.EXE"), "C:")!;
        Assert.Equal(CliPath, e.DuongDan);
        Assert.Equal(Sid, e.Sid);
        Assert.Equal(42, e.RecordId);
        Assert.Equal(ExePhuAppLocker.LuatHoc, e.RuleName);
        Assert.Null(e.Publisher);
    }

    [Fact]
    public void Doc_CoChuKy_TachNhaPhatHanhSanPhamTenTep()
    {
        var e = ExePhuAppLocker.Doc(SuKien(CliPath, @"O=""ANOMALY, INC."", L=SAN FRANCISCO, S=CALIFORNIA, C=US\OPENCODE\OPENCODE-CLI.EXE\2.4.5.0"))!;
        Assert.Equal(@"O=""ANOMALY, INC."", L=SAN FRANCISCO, S=CALIFORNIA, C=US", e.Publisher);
        Assert.Equal("OPENCODE", e.Product);
        Assert.Equal("OPENCODE-CLI.EXE", e.Binary);
        Assert.Equal("ANOMALY, INC.", ExePhuAppLocker.GiaTriO(e.Publisher));
    }

    [Fact]
    public void Doc_KhongPhai8004_Null()
    {
        Assert.Null(ExePhuAppLocker.Doc(SuKien(CliPath).Replace("<EventID>8004</EventID>", "<EventID>8002</EventID>")));
        Assert.Null(ExePhuAppLocker.Doc("khong phai xml"));
    }

    [Fact]
    public void GiaTriO_DocTuSubjectChungChi()
    {
        Assert.Equal("Anomaly, Inc.", ExePhuAppLocker.GiaTriO(@"CN=""Anomaly, Inc."", O=""Anomaly, Inc."", L=San Francisco, C=US"));
        Assert.Equal("Igor Pavlov", ExePhuAppLocker.GiaTriO("CN=Igor Pavlov, O=Igor Pavlov, C=RU"));
        Assert.Null(ExePhuAppLocker.GiaTriO("CN=Ai do"));
    }

    [Fact]
    public void SanPhamQuaRong_ChanCaWindows()
    {
        Assert.True(ExePhuAppLocker.SanPhamQuaRong("Microsoft® Windows® Operating System"));
        Assert.True(ExePhuAppLocker.SanPhamQuaRong("MICROSOFT WINDOWS OPERATING SYSTEM"));
        Assert.True(ExePhuAppLocker.SanPhamQuaRong(""));
        Assert.True(ExePhuAppLocker.SanPhamQuaRong("*"));
        Assert.False(ExePhuAppLocker.SanPhamQuaRong("OpenCode"));
    }

    private static AppChaChay OpenCode(string? o = null, string? prod = null, int pid = 100) => new(pid, OpenCodeExe, "opencode.exe", "OpenCode", o, prod);

    [Fact]
    public void TimCha_TheoTenTrongThuMuc_KhiKhongKy()
    {
        var e = ExePhuAppLocker.Doc(SuKien(CliPath))!;
        var cha = ExePhuAppLocker.TimCha(e, new[] { new AppChaChay(7, @"C:\Program Files\Google\Chrome\Application\chrome.exe", "chrome.exe", "Chrome", null, null), OpenCode() }, @"C:\Windows");
        Assert.Equal("opencode.exe", cha?.Muc);
    }

    [Fact]
    public void TimCha_KhongCoBangChung_KhongDoan()
    {
        // một app được phép đang chạy KHÔNG đủ để coi là app cha (bộ cập nhật OneDrive bị chặn không thành «của Chrome»)
        var e = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\MICROSOFT\ONEDRIVE\ONEDRIVESTANDALONEUPDATER.EXE"))!;
        Assert.Null(ExePhuAppLocker.TimCha(e, new[] { new AppChaChay(7, @"C:\Program Files\Google\Chrome\Application\chrome.exe", "chrome.exe", "Chrome", null, null) }, @"C:\Windows"));
    }

    [Fact]
    public void TimCha_CungThuMuc_7Zip()
    {
        var e = ExePhuAppLocker.Doc(SuKien(@"%PROGRAMFILES%\7-ZIP\7ZG.EXE"), "C:", _ => true)!;
        Assert.Equal(@"C:\Program Files\7-ZIP\7ZG.EXE", e.DuongDan);
        var cha = ExePhuAppLocker.TimCha(e, new[] { new AppChaChay(5, @"C:\Program Files\7-Zip\7zFM.exe", "7zfm.exe", "7-Zip", null, null) }, @"C:\Windows");
        Assert.Equal("7zfm.exe", cha?.Muc);
    }

    [Fact]
    public void TimCha_AppTrongWindows_KhongKeoTheo()
    {
        var e = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\DOWNLOADS\NOTEPADGAME\GAME.EXE"))!;
        Assert.Null(ExePhuAppLocker.TimCha(e, new[] { new AppChaChay(9999, @"C:\Windows\System32\notepad.exe", "notepad.exe", "Notepad", "Microsoft Corporation", "Microsoft® Windows® Operating System") }, @"C:\Windows"));
    }

    [Fact]
    public void TaoMuc_CungChuKySanPham_TuDong()
    {
        var e = ExePhuAppLocker.Doc(SuKien(CliPath, @"O=""ANOMALY, INC."", C=US\OPENCODE\OPENCODE-CLI.EXE\2.4.5.0"))!;
        var m = ExePhuAppLocker.TaoMuc(e, OpenCode("Anomaly, Inc.", "OpenCode"), Moc);
        Assert.True(m.TuDong);
        Assert.Equal("opencode-cli.exe", m.Ten);
        Assert.Equal("opencode.exe", m.Cha);
        // khác sản phẩm ⇒ không tự cho
        Assert.False(ExePhuAppLocker.TaoMuc(e, OpenCode("Anomaly, Inc.", "Other"), Moc).TuDong);
        // app cha không ký ⇒ không tự cho
        Assert.False(ExePhuAppLocker.TaoMuc(e, OpenCode(), Moc).TuDong);
    }

    private static ExePhuMuc MucKhongKy(string bam = "0x" + "AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12") => new()
    {
        Ten = "opencode-cli.exe", DuongDan = CliPath, Cha = "opencode.exe", TenCha = "OpenCode", XinDuyet = true, Bam = bam, Dai = 1234, Luc = Moc,
    };

    private static ExePhuMuc MucKyTuDong() => new()
    {
        Ten = "opencode-cli.exe", DuongDan = CliPath, Cha = "opencode.exe", TenCha = "OpenCode", TuDong = true,
        Publisher = @"O=""ANOMALY, INC."", C=US", Product = "OPENCODE", Binary = "OPENCODE-CLI.EXE", Luc = Moc,
    };

    private static ISet<string> Tap(params string[] a) => new HashSet<string>(a, StringComparer.OrdinalIgnoreCase);

    [Fact]
    public void NgoaiLe_KhongKy_ChiKhiBaMeChoTen_TheoBam()
    {
        Assert.Empty(ExePhuAppLocker.NgoaiLe(new[] { MucKhongKy() }, Tap("opencode.exe")));   // chưa duyệt exe phụ
        var x = Assert.Single(ExePhuAppLocker.NgoaiLe(new[] { MucKhongKy() }, Tap("opencode.exe", "opencode-cli.exe")));
        Assert.Equal("FileHashCondition", x.Name.LocalName);
        Assert.Equal("0xAB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12AB12", (string?)x.Element("FileHash")!.Attribute("Data"));
        // chưa có băm ⇒ chưa có ngoại lệ (không bao giờ mở thư mục)
        Assert.Empty(ExePhuAppLocker.NgoaiLe(new[] { MucKhongKy(bam: null!) }, Tap("opencode.exe", "opencode-cli.exe")));
    }

    [Fact]
    public void NgoaiLe_KyTuDong_TheoAppCha_DungTenGoc_MoiPhienBan()
    {
        var x = Assert.Single(ExePhuAppLocker.NgoaiLe(new[] { MucKyTuDong() }, Tap("opencode.exe")));
        Assert.Equal("FilePublisherCondition", x.Name.LocalName);
        Assert.Equal("OPENCODE", (string?)x.Attribute("ProductName"));
        Assert.Equal("OPENCODE-CLI.EXE", (string?)x.Attribute("BinaryName"));   // không mở «mọi tệp của sản phẩm»
        Assert.Equal("*", (string?)x.Element("BinaryVersionRange")!.Attribute("HighSection"));
        // Ba Mẹ bỏ app cha ⇒ ngoại lệ mất theo
        Assert.Empty(ExePhuAppLocker.NgoaiLe(new[] { MucKyTuDong() }, Tap("chrome.exe")));
    }

    [Fact]
    public void NgoaiLe_KyNhungKhongTuDong_ChiDungTenTep()
    {
        var m = MucKyTuDong(); m.TuDong = false; m.XinDuyet = true;
        var x = Assert.Single(ExePhuAppLocker.NgoaiLe(new[] { m }, Tap("opencode.exe", "opencode-cli.exe")));
        Assert.Equal("OPENCODE-CLI.EXE", (string?)x.Attribute("BinaryName"));
    }

    [Fact]
    public void Merge_ThemNgoaiLeVaoLuatChiAppHoc_KhongMoThuMucAppData()
    {
        var xml = AppLockerXml.Build(new AppLockerOptions { ChildSid = Sid, AllowedApps = new[] { "opencode.exe" }, ExePhu = new[] { MucKyTuDong() } });
        var deny = XDocument.Parse(xml).Descendants("FilePathRule").Single(r => (string?)r.Attribute("Action") == "Deny");
        Assert.Equal(ExePhuAppLocker.LuatHoc, (string?)deny.Attribute("Name"));
        var ex = deny.Element("Exceptions")!;
        Assert.Single(ex.Elements("FilePublisherCondition"));
        Assert.DoesNotContain(ex.Elements("FilePathCondition"), c => ((string?)c.Attribute("Path"))!.Contains("opencode", StringComparison.OrdinalIgnoreCase) && ((string?)c.Attribute("Path"))!.Contains("ROAMING", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void Gop_ThayCungDuongDan_GiuToiDa()
    {
        var ds = ExePhuAppLocker.Gop(null, MucKhongKy());
        var m2 = MucKyTuDong(); m2.Luc = Moc.AddMinutes(1);
        ds = ExePhuAppLocker.Gop(ds, m2);
        Assert.Single(ds);
        Assert.True(ds[0].TuDong);
        for (var i = 0; i < ExePhuAppLocker.ToiDa + 5; i++)
            ds = ExePhuAppLocker.Gop(ds, new ExePhuMuc { Ten = $"x{i}.exe", DuongDan = $@"C:\A\x{i}.exe", Luc = Moc.AddMinutes(2 + i) });
        Assert.Equal(ExePhuAppLocker.ToiDa, ds.Count);
        Assert.DoesNotContain(ds, m => m.DuongDan == CliPath);
    }

    [Fact]
    public void TenHienThi_CoTenAppCha()
    {
        Assert.Equal("Opencode-cli (của OpenCode)", ExePhuAppLocker.TenHienThi(MucKhongKy()));
        Assert.Equal("7zg", ExePhuAppLocker.TenHienThi(new ExePhuMuc { Ten = "7zg.exe" }));
    }

    [Fact]
    public void ChoChay_DongAppDuPhong_KhongDongExePhuDaCho()
    {
        (string O, string Product, string? Goc)? KyOpenCode(string p) => p.Contains("2.4.6", StringComparison.Ordinal) || p.EndsWith("updater.exe", StringComparison.OrdinalIgnoreCase) ? ("ANOMALY, INC.", "OpenCode", p[(p.LastIndexOf('\\') + 1)..].ToUpperInvariant()) : null;
        var ds = new[] { MucKhongKy() };
        Assert.True(ExePhuAppLocker.ChoChay(CliPath.ToLowerInvariant(), ds, Tap("opencode.exe", "opencode-cli.exe"), KyOpenCode));
        Assert.False(ExePhuAppLocker.ChoChay(CliPath, ds, Tap("opencode-cli.exe"), KyOpenCode));   // #1483: Ba Mẹ đã bỏ OpenCode
        Assert.False(ExePhuAppLocker.ChoChay(CliPath, ds, Tap("opencode.exe"), KyOpenCode));   // chưa duyệt
        var tu = new[] { MucKyTuDong() };
        // exe phụ cập nhật sang thư mục phiên bản mới: cùng chữ ký + sản phẩm + tên gốc ⇒ không đóng; exe khác cùng sản phẩm ⇒ đóng
        Assert.True(ExePhuAppLocker.ChoChay(@"C:\Users\Be\AppData\Roaming\ai.opencode.desktop\CLI\2.4.6-x64\opencode-cli.exe", tu, Tap("opencode.exe"), KyOpenCode));
        Assert.False(ExePhuAppLocker.ChoChay(@"C:\Users\Be\AppData\Roaming\ai.opencode.desktop\opencode-updater.exe", tu, Tap("opencode.exe"), KyOpenCode));
        Assert.False(ExePhuAppLocker.ChoChay(@"C:\Users\Be\Downloads\game.exe", tu, Tap("opencode.exe"), KyOpenCode));
    }
    private const string H64 = "CD34CD34CD34CD34CD34CD34CD34CD34CD34CD34CD34CD34CD34CD34CD34CD34";

    [Fact]
    public void Doc_LayBamCuaDungTepTuSuKien()
    {
        var e = ExePhuAppLocker.Doc(SuKien(CliPath, hash: H64.ToLowerInvariant()))!;
        Assert.Equal("0x" + H64, e.Bam);
        Assert.Null(ExePhuAppLocker.Doc(SuKien(CliPath))!.Bam);   // không đủ 64 hex ⇒ không dùng
        var m = ExePhuAppLocker.TaoMuc(e, OpenCode(), Moc);
        Assert.Equal("0x" + H64, m.Bam);
    }

    [Fact]
    public void TimCha_TuChungKhongLaBangChung_VsCodeVaRobloxStudio()
    {
        var vscode = new AppChaChay(3, @"C:\Users\Be\AppData\Local\Programs\Microsoft VS Code\Code.exe", "code.exe", "Visual Studio Code", null, null);
        var e = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\ROBLOX STUDIO\ROBLOXSTUDIOBETA.EXE"))!;
        Assert.Null(ExePhuAppLocker.TimCha(e, new[] { vscode }, @"C:\Windows"));
        // tên người dùng trong hồ sơ không thành bằng chứng
        var be = new AppChaChay(4, @"C:\Program Files\Opencode\Opencode.exe", "opencode.exe", "Opencode", null, null);
        var e2 = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\OPENCODE\APPDATA\LOCAL\GAMEX\GAME.EXE"))!;
        Assert.Null(ExePhuAppLocker.TimCha(e2, new[] { be }, @"C:\Windows"));
        // exe ở chỗ bé thả tệp (Downloads) không nhận theo tên
        var e3 = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\DOWNLOADS\OPENCODE\GAME.EXE"))!;
        Assert.Null(ExePhuAppLocker.TimCha(e3, new[] { OpenCode() }, @"C:\Windows"));
    }

    [Fact]
    public void TimCha_DuoiThuMucAppChaOChoThaTep_KhongNhan()
    {
        var cha = new AppChaChay(5, @"C:\Users\Be\Downloads\MyApp\app.exe", "app.exe", "MyApp", null, null);
        var e = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\DOWNLOADS\MYAPP\SUB\ROBLOX.EXE"))!;
        Assert.Null(ExePhuAppLocker.TimCha(e, new[] { cha }, @"C:\Windows"));
    }

    [Fact]
    public void NgoaiLe_KyMaTenGocKhacTenTep_ChiTheoBam()
    {
        // game ký số đổi tên thành opencode-cli2.exe: Ba Mẹ duyệt «opencode-cli2.exe» KHÔNG được thành «Roblox ở mọi nơi»
        var m = new ExePhuMuc { Ten = "opencode-cli2.exe", XinDuyet = true, DuongDan = @"C:\X\opencode-cli2.exe", Publisher = "O=ROBLOX CORPORATION, C=US", Product = "ROBLOX", Binary = "ROBLOXPLAYERBETA.EXE", Bam = "0x" + H64, Dai = 10, Luc = Moc };
        var x = Assert.Single(ExePhuAppLocker.NgoaiLe(new[] { m }, Tap("opencode-cli2.exe")));
        Assert.Equal("FileHashCondition", x.Name.LocalName);
        m.Bam = null;
        Assert.Empty(ExePhuAppLocker.NgoaiLe(new[] { m }, Tap("opencode-cli2.exe")));
    }

    /// <summary>#1015 08/12 (báo cáo Phúc): opencode-cli.exe ký «Anomaly Innovations, Inc.» nhưng tên gốc trong chữ ký là BUN.EXE, sản phẩm khác app cha
    /// ⇒ Ba Mẹ duyệt, ngoại lệ theo băm. OpenCode cập nhật sang CLI\2.4.6-x64 (băm mới): nhận là bản mới của đúng exe đã duyệt, không hỏi lại.</summary>
    private const string FqbnBun = @"O=""ANOMALY INNOVATIONS, INC."", L=SAN FRANCISCO, S=CALIFORNIA, C=US\BUN\BUN.EXE\1.3.0.0";
    private const string CliMoi = @"C:\Users\Be\AppData\Roaming\ai.opencode.desktop\cli\2.4.6-x64\opencode-cli.exe";

    [Fact]
    public void ExePhuTenGocKhac_AppCapNhat_NhanBanMoiCuaMucDaDuyet()
    {
        var cha = OpenCode("Anomaly Innovations, Inc.", "OpenCode");
        var e = ExePhuAppLocker.Doc(SuKien(CliPath, FqbnBun, hash: H64))!;
        Assert.Same(cha, ExePhuAppLocker.TimCha(e, new[] { cha }, @"C:\Windows"));
        var m = ExePhuAppLocker.TaoMuc(e, cha, Moc);
        Assert.False(m.TuDong);
        Assert.True(m.XinDuyet);
        Assert.False(ExePhuAppLocker.TheoChuKy(m));                  // tên gốc BUN.EXE ≠ tên tệp ⇒ theo băm
        m.Dai = 1234;
        var allowed = Tap("opencode.exe", "opencode-cli.exe");          // Ba Mẹ đã cho «opencode-cli của OpenCode»
        Assert.Equal("FileHashCondition", Assert.Single(ExePhuAppLocker.NgoaiLe(new[] { m }, allowed)).Name.LocalName);

        // bản mới: đường dẫn + băm khác, cùng người ký + sản phẩm + tên gốc ⇒ bản mới của mục đã duyệt
        var e2 = ExePhuAppLocker.Doc(SuKien(CliMoi.ToUpperInvariant(), FqbnBun.Replace("1.3.0.0", "1.3.1.0"), hash: H64.Replace('C', 'E')))!;
        var m2 = ExePhuAppLocker.TaoMuc(e2, cha, Moc.AddDays(3));
        Assert.Same(m, ExePhuAppLocker.BanMoiCuaMucDaDuyet(m2, new[] { m }, allowed));
        m2.Dai = 1300;
        var ds = ExePhuAppLocker.Gop(new List<ExePhuMuc> { m }, m2, allowed);
        Assert.Equal(2, ExePhuAppLocker.NgoaiLe(ds, allowed).Count(x => x.Name.LocalName == "FileHashCondition"));   // đúng hai tệp, không theo chữ ký / thư mục

        // tệp cùng chữ ký nhưng ở thư mục khác hẳn (không cùng thư mục / thư mục ông) ⇒ không nối
        var e3 = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\ROAMING\AI.OPENCODE.DESKTOP\GAME\X\Y\OPENCODE-CLI.EXE", FqbnBun, hash: H64.Replace('C', 'F')))!;
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(ExePhuAppLocker.TaoMuc(e3, cha, Moc.AddDays(4)), new[] { m }, allowed));
        // thư mục cha cũ không phải thư mục phiên bản (không có chữ số) ⇒ không xét thư mục ông
        var mNong = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\PROGRAMS\OPENCODE\OPENCODE-CLI.EXE", FqbnBun, hash: H64))!, cha, Moc);
        var eKhac = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\PROGRAMS\KHAC\OPENCODE-CLI.EXE", FqbnBun, hash: H64.Replace('C', 'F')))!;
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(ExePhuAppLocker.TaoMuc(eKhac, cha, Moc.AddDays(4)), new[] { mNong }, allowed));
        // Ba Mẹ chưa cho tên ⇒ không có mục đã duyệt để nối
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(m2, new[] { m }, Tap("opencode.exe")));
    }

    [Fact]
    public void BanMoi_KhacChuKySanPhamTenGoc_HayKhongKy_KhongNhan()
    {
        var cha = OpenCode("Anomaly Innovations, Inc.", "OpenCode");
        var allowed = Tap("opencode.exe", "opencode-cli.exe");
        var m = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliPath, FqbnBun, hash: H64))!, cha, Moc);
        ExePhuMuc Moi(string fqbn) => ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliMoi, fqbn, hash: H64.Replace('C', 'E')))!, cha, Moc.AddDays(1));
        // game ký số bé đổi tên thành opencode-cli.exe đặt vào thư mục OpenCode
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(Moi(@"O=ROBLOX CORPORATION, C=US\ROBLOX\ROBLOXPLAYERBETA.EXE\1.0.0.0"), new[] { m }, allowed));
        // cùng người ký, chương trình khác (tên gốc khác / sản phẩm khác)
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(Moi(FqbnBun.Replace("BUN.EXE", "OTHER.EXE")), new[] { m }, allowed));
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(Moi(FqbnBun.Replace(@"\BUN\", @"\GAMEX\")), new[] { m }, allowed));
        // không ký
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(Moi("-"), new[] { m }, allowed));
        // mục đã duyệt không ký ⇒ không có chữ ký để so
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(Moi(FqbnBun), new[] { MucKhongKy() }, allowed));
        // sản phẩm Windows quá rộng
        var w = @"O=MICROSOFT CORPORATION, L=REDMOND, S=WASHINGTON, C=US\MICROSOFT® WINDOWS® OPERATING SYSTEM\POWERSHELL.EXE\10.0.0.0";
        var mw = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliPath, w, hash: H64))!, cha, Moc);
        Assert.Null(ExePhuAppLocker.BanMoiCuaMucDaDuyet(Moi(w), new[] { mw }, allowed));
    }

    [Fact]
    public void ChoChay_TenGocKhacTenTep_CanTenGocTrungBinary()
    {
        var m = new ExePhuMuc { Ten = "opencode-cli.exe", DuongDan = CliPath, Cha = "opencode.exe", TenCha = "OpenCode", TuDong = true,
            Publisher = @"O=""ANOMALY INNOVATIONS, INC."", C=US", Product = "BUN", Binary = "BUN.EXE", Luc = Moc };
        var allowed = Tap("opencode.exe");
        Assert.True(ExePhuAppLocker.ChoChay(CliMoi, new[] { m }, allowed, _ => ("ANOMALY INNOVATIONS, INC.", "BUN", "bun.exe")));
        Assert.False(ExePhuAppLocker.ChoChay(CliMoi, new[] { m }, allowed, _ => ("ANOMALY INNOVATIONS, INC.", "BUN", "other.exe")));   // khác tên gốc (AppLocker cũng chặn)
        Assert.False(ExePhuAppLocker.ChoChay(CliMoi, new[] { m }, allowed, _ => ("ANOMALY INNOVATIONS, INC.", "BUN", null)));
        Assert.False(ExePhuAppLocker.ChoChay(CliMoi, new[] { m }, allowed, _ => null));   // không ký hợp lệ
    }

    private const string Sha = "5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e";

    [Fact]
    public void ChoChay_KhongAppLocker_MucTheoBamPhaiDungSha256CuaTepDangChay()
    {
        // #1114: Windows Home (không AppLocker) — mục ghi lúc đóng opencode-cli.exe theo SHA-256 phẳng; Ba Mẹ duyệt tên ⇒ chỉ đúng tệp đó chạy
        var m = new ExePhuMuc { Ten = "opencode-cli.exe", DuongDan = CliPath, Cha = "opencode.exe", TenCha = "OpenCode", XinDuyet = true, Sha256 = Sha, Dai = 1, Luc = Moc,
            Publisher = @"O=""Anomaly Innovations, Inc.""", Product = "BUN", Binary = "bun.exe" };
        var ds = new[] { m };
        var duyet = Tap("opencode.exe", "opencode-cli.exe");
        Assert.True(ExePhuAppLocker.ChoChay(CliPath.ToLowerInvariant(), ds, duyet, _ => null, _ => Sha.ToUpperInvariant()));
        Assert.False(ExePhuAppLocker.ChoChay(CliPath, ds, duyet, _ => null, _ => "ff" + Sha[2..]));   // tệp bị thay ở cùng đường dẫn
        Assert.False(ExePhuAppLocker.ChoChay(CliPath, ds, duyet, _ => null, _ => null));              // chưa băm được
        Assert.False(ExePhuAppLocker.ChoChay(CliPath, ds, Tap("opencode.exe"), _ => null, _ => Sha)); // Ba Mẹ chưa duyệt
        Assert.False(ExePhuAppLocker.ChoChay(CliMoi, ds, duyet, _ => null, _ => Sha));                // đường dẫn khác (bản mới đi luồng BanMoiCuaMucDaDuyet)
        // mục chỉ có băm AppLocker (ghi trên máy có AppLocker): AppLocker không gác ⇒ không xác minh được ⇒ đóng
        Assert.False(ExePhuAppLocker.ChoChay(CliPath, new[] { MucKhongKy() }, duyet, _ => null, _ => Sha));
        // mục chỉ có SHA-256 phẳng: AppLocker gác (bamPhang null) ⇒ không có ngoại lệ AppLocker nào cho nó ⇒ không nhận theo đường dẫn
        Assert.False(ExePhuAppLocker.ChoChay(CliPath, ds, duyet, _ => null));
        Assert.Empty(ExePhuAppLocker.NgoaiLe(ds, duyet));
    }

    [Fact]
    public void ChoChay_KhongAppLocker_MucTheoChuKyVanKiemChuKyTepDangChay()
    {
        var tu = new[] { MucKyTuDong() };
        (string O, string Product, string? Goc)? Ky(string p) => ("ANOMALY, INC.", "OpenCode", "OPENCODE-CLI.EXE");
        Assert.True(ExePhuAppLocker.ChoChay(CliPath, tu, Tap("opencode.exe"), Ky, _ => null));
        // cùng đường dẫn nhưng tệp không còn chữ ký hợp lệ (bị thay) ⇒ đóng — không nhận chỉ vì trùng đường dẫn
        Assert.False(ExePhuAppLocker.ChoChay(CliPath, tu, Tap("opencode.exe"), _ => null, _ => null));
    }

    [Fact]
    public void Gop_GiuMucDangHieuLucTruoc()
    {
        var ds = ExePhuAppLocker.Gop(null, MucKyTuDong());   // Luc cũ nhất, đang hiệu lực theo opencode.exe
        for (var i = 0; i < ExePhuAppLocker.ToiDa + 5; i++)
            ds = ExePhuAppLocker.Gop(ds, new ExePhuMuc { Ten = $"x{i}.exe", DuongDan = $@"C:\A\x{i}.exe", Luc = Moc.AddMinutes(2 + i) }, Tap("opencode.exe"));
        Assert.Equal(ExePhuAppLocker.ToiDa, ds.Count);
        Assert.Contains(ds, m => m.DuongDan == CliPath);
    }

    [Fact]
    public void Merge_AppChaLaGoiStore_VanCoNgoaiLe()
    {
        var m = MucKyTuDong(); m.Cha = "Foo.App_abc123";
        var xml = AppLockerXml.Build(new AppLockerOptions { ChildSid = Sid, AllowedApps = new[] { "foo.exe" }, ExePhu = new[] { m }, ChoPhepExePhu = AppLockerXml.TapChoPhep(new[] { "foo.exe", "Foo.App_abc123" }) });
        Assert.Single(XDocument.Parse(xml).Descendants("FilePublisherCondition"), c => (string?)c.Attribute("ProductName") == "OPENCODE");
        Assert.Contains("Foo.App_abc123", AppLockerXml.TapChoPhep(new[] { "Foo.App_abc123", "OpenCode.EXE" }));
        Assert.Contains("opencode.exe", AppLockerXml.TapChoPhep(new[] { "OpenCode.EXE" }));
    }
    [Fact]
    public void MoRongBien_CacBienAppLocker()
    {
        Assert.Equal(@"C:\Windows\System32\cmd.exe", ExePhuAppLocker.MoRongBien(@"%SYSTEM32%\cmd.exe", "C:"));
        Assert.Equal(@"D:\Windows\x.exe", ExePhuAppLocker.MoRongBien(@"%WINDIR%\x.exe", "D:"));
        // %PROGRAMFILES% phủ cả hai thư mục: chọn thư mục có thật
        Assert.Equal(@"C:\Program Files (x86)\Old\a.exe", ExePhuAppLocker.MoRongBien(@"%PROGRAMFILES%\Old\a.exe", "C:", d => d.Contains("(x86)")));
        Assert.Equal(@"C:\Program Files\New\a.exe", ExePhuAppLocker.MoRongBien(@"%PROGRAMFILES%\New\a.exe", "C:", _ => true));
        Assert.Equal(@"%REMOVABLE%\a.exe", ExePhuAppLocker.MoRongBien(@"%REMOVABLE%\a.exe", "C:"));
    }

    [Fact]
    public void TimCha_KhongDungPidSuKien()
    {
        // TargetProcessId chưa chắc là tiến trình cha (PID có thể đã được dùng lại) ⇒ không làm bằng chứng
        var e = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\GAMEX\GAME.EXE", pid: 7))!;
        Assert.Null(ExePhuAppLocker.TimCha(e, new[] { new AppChaChay(7, @"C:\Program Files\Google\Chrome\Application\chrome.exe", "chrome.exe", "Chrome", null, null) }, @"C:\Windows"));
    }

    [Fact]
    public void HieuLuc_TheoTen_ChiMucDaXinDuyet()
    {
        // game đổi tên thành exe phụ đã được cho: mục mới không phải mục bé đã xin ⇒ không hiệu lực theo tên
        var m = MucKhongKy(); m.XinDuyet = false;
        Assert.False(ExePhuAppLocker.HieuLuc(m, Tap("opencode.exe", "opencode-cli.exe")));
        Assert.Empty(ExePhuAppLocker.NgoaiLe(new[] { m }, Tap("opencode.exe", "opencode-cli.exe")));
        Assert.True(ExePhuAppLocker.HieuLuc(MucKhongKy(), Tap("opencode.exe", "opencode-cli.exe")));
        Assert.False(ExePhuAppLocker.HieuLuc(MucKhongKy(), Tap("opencode-cli.exe")));   // #1483: bỏ app thì chương trình phụ của nó cũng bị chặn
        var tu = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliPath, @"O=X, C=US\OPENCODE\OPENCODE-CLI.EXE\1.0"))!, OpenCode("X", "OpenCode"), Moc);
        Assert.True(tu.TuDong); Assert.False(tu.XinDuyet);
    }

    [Fact]
    public void TenChiLaExePhu_VaCanBam()
    {
        Assert.Equal(new[] { "opencode-cli.exe" }, ExePhuAppLocker.TenChiLaExePhu(new[] { MucKhongKy(), MucKyTuDong() }).ToArray());
        Assert.False(ExePhuAppLocker.CanBam(MucKyTuDong()));                 // chữ ký đủ, không cần băm
        Assert.False(ExePhuAppLocker.CanBam(MucKhongKy()));                  // đã có băm
        Assert.True(ExePhuAppLocker.CanBam(MucKhongKy(bam: null!)));
        var k = MucKyTuDong(); k.TuDong = false; k.Ten = "khac.exe";
        Assert.True(ExePhuAppLocker.CanBam(k));                              // tên gốc khác tên tệp ⇒ theo băm
    }
    [Fact]
    public void NgoaiLe_SanPhamWindows_KhongTheoChuKy()
    {
        var m = new ExePhuMuc { Ten = "powershell.exe", XinDuyet = true, DuongDan = @"C:\X\powershell.exe", Publisher = "O=MICROSOFT CORPORATION, C=US", Product = "MICROSOFT® WINDOWS® OPERATING SYSTEM", Binary = "POWERSHELL.EXE", Bam = "0x" + H64, Dai = 5, Luc = Moc };
        Assert.Equal("FileHashCondition", Assert.Single(ExePhuAppLocker.NgoaiLe(new[] { m }, Tap("powershell.exe"))).Name.LocalName);
    }

    [Fact]
    public void Gop_LuonGiuMucVuaChan()
    {
        List<ExePhuMuc>? ds = null;
        for (var i = 0; i < ExePhuAppLocker.ToiDa; i++)
            ds = ExePhuAppLocker.Gop(ds, new ExePhuMuc { Ten = $"x{i}.exe", DuongDan = $@"C:\A\x{i}.exe", XinDuyet = true, Luc = Moc.AddMinutes(10 + i) });
        var moi = new ExePhuMuc { Ten = "moi.exe", DuongDan = @"C:\A\moi.exe", XinDuyet = true, Luc = Moc };
        var allowed = Tap(Enumerable.Range(0, ExePhuAppLocker.ToiDa).Select(i => $"x{i}.exe").ToArray());
        ds = ExePhuAppLocker.Gop(ds, moi, allowed);
        Assert.Equal(ExePhuAppLocker.ToiDa, ds.Count);
        Assert.Contains(ds, m => m.Ten == "moi.exe");
    }

    [Fact]
    public void TenChiLaExePhu_GiuTenAppDaCai()
    {
        var m = MucKhongKy(); m.Ten = "python.exe";
        Assert.Empty(ExePhuAppLocker.TenChiLaExePhu(new[] { m }, Tap("python.exe")));
        Assert.Single(ExePhuAppLocker.TenChiLaExePhu(new[] { m }, Tap("chrome.exe")));
    }

    /// <summary>#1184: Fqbn thật của opencode-cli.exe (Event 8004, OpenCode 2.4.5) — AppLocker để O= trần dù có dấu phẩy; chứng chỉ để trong ngoặc kép.</summary>
    private const string FqbnThat1184 = @"O=ANOMALY INNOVATIONS, INC HTTPS://ANOMA.LY/, L=DOVER, S=DELAWARE, C=US\BUN\BUN.EXE\1.4.4.00";
    private const string OChungChi1184 = "Anomaly Innovations, Inc https://anoma.ly/";
    private const string H1184 = "C82429E45C3C2A839F4C843BF217385F5B8638E33D7A755464AC9DCB23875993";

    [Fact]
    public void GiaTriO_AppLockerKhongNgoacKep_CoDauPhay_KhopChungChi()
    {
        var e = ExePhuAppLocker.Doc(SuKien(CliPath, FqbnThat1184, hash: H1184))!;
        Assert.Equal("BUN", e.Product);
        Assert.Equal("BUN.EXE", e.Binary);
        Assert.Equal("0x" + H1184, e.Bam);
        Assert.Equal("ANOMALY INNOVATIONS, INC HTTPS://ANOMA.LY/", ExePhuAppLocker.GiaTriO(e.Publisher));
        var oCert = ExePhuAppLocker.GiaTriO(@"CN=""Anomaly Innovations, Inc https://anoma.ly/"", O=""Anomaly Innovations, Inc https://anoma.ly/"", L=Dover, S=Delaware, C=US");
        Assert.Equal(OChungChi1184, oCert);
        Assert.Equal(oCert, ExePhuAppLocker.GiaTriO(e.Publisher), StringComparer.OrdinalIgnoreCase);
        // không đổi các dạng cũ
        Assert.Equal("ANOMALY, INC.", ExePhuAppLocker.GiaTriO(@"O=""ANOMALY, INC."", L=SAN FRANCISCO, C=US"));
        Assert.Equal("ROBLOX CORPORATION", ExePhuAppLocker.GiaTriO("O=ROBLOX CORPORATION, C=US"));
        Assert.Equal("Z", ExePhuAppLocker.GiaTriO("CN=X, OU=Y, O=Z"));
        // «O=» nằm trong giá trị có ngoặc kép của CN không phải O= của người ký (CN do người xin chứng chỉ đặt)
        Assert.Equal("Evil", ExePhuAppLocker.GiaTriO(@"CN=""Evil, O=Anomaly Innovations, Inc https://anoma.ly/, X="", O=Evil, C=US"));
        Assert.Null(ExePhuAppLocker.GiaTriO(@"CN=""Evil, O=Anomaly Innovations, Inc https://anoma.ly/, X="", C=US"));
    }

    [Fact]
    public void CungId_KhongPhanBietHoaThuong_ThieuMotBenLaKhong()
    {
        Assert.True(ExePhuAppLocker.CungId("0x" + H1184, "0x" + H1184.ToLowerInvariant()));
        Assert.False(ExePhuAppLocker.CungId(null, null));
        Assert.False(ExePhuAppLocker.CungId("0x" + H1184, null));
        Assert.False(ExePhuAppLocker.CungId("0x" + H1184, "0x" + H64));
    }

    /// <summary>#1184 (máy có AppLocker) / #1114: Ba Mẹ đã cho tên opencode-cli.exe mà máy không có mục đúng tệp đang bị chặn ⇒ nhận tệp ký số hợp lệ cùng
    /// người ký với OpenCode.exe đang chạy; game đổi tên / không ký / chỗ bé thả tệp / Ba Mẹ đã duyệt chương trình khác cùng tên ⇒ không.</summary>
    [Fact]
    public void NhanTheoNguoiKyCha_TenDaChoMaChuaCoMucDungTep()
    {
        var cha = OpenCode(OChungChi1184, "OpenCode");
        var allowed = Tap("opencode.exe", "opencode-cli.exe");
        var e = ExePhuAppLocker.Doc(SuKien(CliPath, FqbnThat1184, hash: H1184))!;
        Assert.Same(cha, ExePhuAppLocker.TimCha(e, new[] { cha }, @"C:\Windows"));
        var m = ExePhuAppLocker.TaoMuc(e, cha, Moc);
        Assert.True(m.XinDuyet);                                       // sản phẩm BUN ≠ OpenCode ⇒ không tự cho, phải Ba Mẹ duyệt
        Assert.False(ExePhuAppLocker.TheoChuKy(m));                    // tên gốc BUN.EXE ≠ tên tệp ⇒ ngoại lệ theo băm đúng tệp

        // #1184 review: CLI ở %APPDATA% KHÔNG nằm dưới thư mục cài của OpenCode.exe ⇒ không tự nhận theo người ký (tên «opencode» trong đường dẫn bé tạo được)
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, cha, null, allowed, OChungChi1184, @"C:\Windows"));

        // app cha cài ở chỗ chỉ quản trị ghi được (Program Files), exe phụ nằm dưới thư mục cài của nó
        var chaPf = new AppChaChay(100, @"C:\Program Files\OpenCode\OpenCode.exe", "opencode.exe", "OpenCode", OChungChi1184, "OpenCode");
        const string cliPf = @"C:\PROGRAM FILES\OPENCODE\RESOURCES\BIN\OPENCODE-CLI.EXE";
        var mPf = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(cliPf, FqbnThat1184, hash: H1184))!, chaPf, Moc);
        Assert.True(mPf.XinDuyet);
        // chưa có mục nào (lời duyệt từ luồng app lạ / bản cũ không ghi mục)
        Assert.True(ExePhuAppLocker.NhanTheoNguoiKyCha(mPf, chaPf, null, allowed, OChungChi1184, @"C:\Windows"));
        // mục cùng chỗ là tệp cũ (cài lại, băm khác) ⇒ vẫn nhận tệp mới cùng người ký
        var cuCungCho = MucKhongKy("0x" + H64); cuCungCho.DuongDan = cliPf;
        Assert.True(ExePhuAppLocker.NhanTheoNguoiKyCha(mPf, chaPf, new[] { cuCungCho }, allowed, OChungChi1184, @"C:\Windows"));
        // nhận xong: ngoại lệ theo băm của đúng tệp bị chặn
        mPf.Dai = 1234;
        var ds = ExePhuAppLocker.Gop(new List<ExePhuMuc> { cuCungCho }, mPf, allowed);
        var fh = Assert.Single(ExePhuAppLocker.NgoaiLe(ds, allowed)).Descendants("FileHash").Single();
        Assert.Equal("0x" + H1184, (string?)fh.Attribute("Data"));
        // thư mục cài người dùng ghi được (AppData\Local\Programs\OpenCode): exe phụ khác sản phẩm dưới đó ⇒ không (bé chép exe cùng người ký vào được)
        var mProg = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\PROGRAMS\OPENCODE\RESOURCES\OPENCODE-CLI.EXE", FqbnThat1184, hash: H1184))!, cha, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(mProg, cha, null, allowed, OChungChi1184, @"C:\Windows"));
        m = mPf; cha = chaPf;

        // Ba Mẹ chưa cho tên ⇒ không (đi luồng xin)
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, cha, null, Tap("opencode.exe"), OChungChi1184, @"C:\Windows"));
        // chữ ký tệp không hợp lệ (WinVerifyTrust không qua) ⇒ không
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, cha, null, allowed, null, @"C:\Windows"));
        // app cha không ký / người ký khác ⇒ không
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, OpenCode(null, null), null, allowed, OChungChi1184, @"C:\Windows"));
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, OpenCode("Roblox Corporation", "Roblox"), null, allowed, "Roblox Corporation", @"C:\Windows"));
        // game ký số khác đổi tên thành opencode-cli.exe đặt vào thư mục OpenCode
        var game = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliPath, @"O=ROBLOX CORPORATION, C=US\ROBLOX\ROBLOXPLAYERBETA.EXE\1.0.0.0", hash: H64))!, cha, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(game, cha, null, allowed, "Roblox Corporation", @"C:\Windows"));
        // exe không ký
        var khongKy = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliPath, "-", hash: H64))!, cha, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(khongKy, cha, null, allowed, null, @"C:\Windows"));
        // tệp ký đúng nhưng ở chỗ bé thả tệp (Downloads)
        var tha = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\DOWNLOADS\OPENCODE-CLI.EXE", FqbnThat1184, hash: H1184))!, cha, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(tha, cha, null, allowed, OChungChi1184, @"C:\Windows"));
        // Ba Mẹ đã duyệt một opencode-cli.exe KHÁC chỗ mà không ký / người ký khác ⇒ không tự nhận
        var khacCho = MucKhongKy("0x" + H64); khacCho.DuongDan = @"C:\Tools\opencode-cli.exe";
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, cha, new[] { khacCho }, allowed, OChungChi1184, @"C:\Windows"));
        // … còn mục khác chỗ cùng người ký thì không cản
        var khacChoCungKy = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliMoi, FqbnThat1184, hash: H64))!, cha, Moc);
        Assert.True(ExePhuAppLocker.NhanTheoNguoiKyCha(m, cha, new[] { khacChoCungKy }, allowed, OChungChi1184, @"C:\Windows"));
        // mục đã duyệt cùng người ký nhưng KHÁC sản phẩm / tên gốc (chương trình khác của Anomaly) ⇒ không tự nhận
        var khacSp = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliPath, @"O=ANOMALY INNOVATIONS, INC HTTPS://ANOMA.LY/, L=DOVER, S=DELAWARE, C=US\KHAC\KHAC.EXE\1.0.0.0", hash: H64))!, cha, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, cha, new[] { khacSp }, allowed, OChungChi1184, @"C:\Windows"));
        // mục Ba Mẹ đã duyệt CÙNG chỗ mà người ký khác ⇒ không thay bằng tệp của người ký app cha
        var cungChoKyKhac = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(cliPf, @"O=ROBLOX CORPORATION, C=US\ROBLOX\OPENCODE-CLI.EXE\1.0.0.0", hash: H64))!, cha, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, cha, new[] { cungChoKyKhac }, allowed, OChungChi1184, @"C:\Windows"));
        // exe cùng người ký đổi tên thành chính app cha / sản phẩm «Windows» ⇒ không
        var tenCha = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\ROAMING\AI.OPENCODE.DESKTOP\CLI\OPENCODE.EXE", FqbnThat1184, hash: H1184))!, cha, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(tenCha, cha, null, allowed, OChungChi1184, @"C:\Windows"));
        var msCha = OpenCode("Microsoft Corporation", "Visual Studio Code");
        var cmd = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(CliPath, @"O=MICROSOFT CORPORATION, L=REDMOND, S=WASHINGTON, C=US\MICROSOFT® WINDOWS® OPERATING SYSTEM\CMD.EXE\10.0.0.0", hash: H64))!, msCha, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(cmd, msCha, null, allowed, "Microsoft Corporation", @"C:\Windows"));
        // người ký lớn: pwsh.exe (Microsoft, sản phẩm PowerShell) chép vào thư mục VS Code đổi tên thành exe phụ đã cho — không gắn tên / sản phẩm app cha ⇒ không
        var vsCode = new AppChaChay(1, @"C:\Users\Be\AppData\Local\Programs\Microsoft VS Code\Code.exe", "code.exe", "Visual Studio Code", "Microsoft Corporation", "Visual Studio Code");
        var pwsh = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\PROGRAMS\MICROSOFT VS CODE\CODE-TUNNEL.EXE", @"O=MICROSOFT CORPORATION, L=REDMOND, S=WASHINGTON, C=US\POWERSHELL\PWSH.DLL\7.4.0.0", hash: H64))!, vsCode, Moc);
        Assert.True(pwsh.XinDuyet);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(pwsh, vsCode, null, Tap("code.exe", "code-tunnel.exe"), "Microsoft Corporation", @"C:\Windows"));
    }

    /// <summary>#1184 review — ca tấn công: bé tự tạo AppData\Local\teams (tên riêng của app cha Teams) rồi chép một exe lạ cùng người ký Microsoft dưới tên exe phụ
    /// Ba Mẹ đã cho ⇒ TimCha vẫn nhận Teams là app cha (tên trong đường dẫn), nhưng tệp không nằm dưới thư mục cài thật của Teams ⇒ KHÔNG nhận.</summary>
    [Fact]
    public void NhanTheoNguoiKyCha_BeTaoThuMucTenAppCha_ChepExeCungNguoiKy_KhongNhan()
    {
        var teams = new AppChaChay(7, @"C:\Users\Be\AppData\Local\Microsoft\Teams\current\Teams.exe", "teams.exe", "Microsoft Teams", "Microsoft Corporation", "Microsoft Teams");
        var allowed = Tap("teams.exe", "teams-helper.exe");
        const string fqbnEdge = @"O=MICROSOFT CORPORATION, L=REDMOND, S=WASHINGTON, C=US\MICROSOFT EDGE\MSEDGE.EXE\120.0.0.0";
        var e = ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\TEAMS\TEAMS-HELPER.EXE", fqbnEdge, hash: H64))!;
        Assert.Same(teams, ExePhuAppLocker.TimCha(e, new[] { teams }, @"C:\Windows"));   // bằng chứng tên — chỉ đủ để báo xin, không đủ để tự nhận
        var m = ExePhuAppLocker.TaoMuc(e, teams, Moc);
        Assert.True(m.XinDuyet);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(m, teams, null, allowed, "Microsoft Corporation", @"C:\Windows"));
        // cùng thủ đoạn với thư mục %APPDATA%\ai.opencode.desktop bé tự tạo
        var oc = OpenCode(OChungChi1184, "OpenCode");
        var gia = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\ROAMING\AI.OPENCODE.DESKTOP\X\OPENCODE-CLI.EXE", FqbnThat1184, hash: H64))!, oc, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(gia, oc, null, Tap("opencode.exe", "opencode-cli.exe"), OChungChi1184, @"C:\Windows"));
        // dưới thư mục cài thật của Teams nhưng thư mục đó người dùng ghi được, khác sản phẩm ⇒ vẫn không
        var trong = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(@"C:\USERS\BE\APPDATA\LOCAL\MICROSOFT\TEAMS\CURRENT\TEAMS-HELPER.EXE", fqbnEdge, hash: H64))!, teams, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(trong, teams, null, allowed, "Microsoft Corporation", @"C:\Windows"));
    }

    [Fact]
    public void TrongThuMucCaiCha_VaNguoiDungGhiDuoc()
    {
        var cha = new AppChaChay(1, @"C:\Program Files\OpenCode\OpenCode.exe", "opencode.exe", "OpenCode", null, null);
        Assert.True(ExePhuAppLocker.TrongThuMucCaiCha(@"C:\PROGRAM FILES\OPENCODE\BIN\X.EXE", cha));
        Assert.False(ExePhuAppLocker.TrongThuMucCaiCha(@"C:\Program Files\OpenCode2\x.exe", cha));           // tiền tố tên thư mục không tính
        Assert.False(ExePhuAppLocker.TrongThuMucCaiCha(@"C:\Program Files\OpenCode\..\Game\x.exe", cha));   // «..» không tính
        Assert.False(ExePhuAppLocker.TrongThuMucCaiCha(@"C:\Program Files\x.exe", cha));
        Assert.False(ExePhuAppLocker.TrongThuMucCaiCha(@"C:\Users\Be\Downloads\Tool\x.exe", new AppChaChay(1, @"C:\Users\Be\Downloads\app.exe", "app.exe", "App", null, null)));
        Assert.True(ExePhuAppLocker.NguoiDungGhiDuoc(@"C:\Users\Be\AppData\Local\teams\x.exe"));
        Assert.True(ExePhuAppLocker.NguoiDungGhiDuoc(@"C:\ProgramData\x\y.exe"));
        Assert.True(ExePhuAppLocker.NguoiDungGhiDuoc(@"C:\x.exe"));
        Assert.False(ExePhuAppLocker.NguoiDungGhiDuoc(@"C:\Program Files\OpenCode\x.exe"));
        // danh sách cho phép: gốc ổ hệ thống (C:\Riot Games), ổ khác, thư mục Steam trong Program Files, tên 8.3 ⇒ ghi được
        Assert.True(ExePhuAppLocker.NguoiDungGhiDuoc(@"C:\Riot Games\x.exe"));
        Assert.True(ExePhuAppLocker.NguoiDungGhiDuoc(@"Z:\SteamLibrary\steamapps\common\Game\x.exe"));
        Assert.True(ExePhuAppLocker.NguoiDungGhiDuoc(@"C:\Program Files (x86)\Steam\steamapps\common\Game\x.exe"));
        Assert.True(ExePhuAppLocker.NguoiDungGhiDuoc(@"C:\PROGRA~1\OpenCode\x.exe"));
        Assert.False(ExePhuAppLocker.NguoiDungGhiDuoc(@"C:\Program Files (x86)\Microsoft Office\root\x.exe"));
        // app cha (người ký lớn) cài ở thư mục người dùng ghi được ngoài hồ sơ (ổ khác) ⇒ exe cùng người ký khác sản phẩm dưới đó KHÔNG nhận
        var chaD = new AppChaChay(1, @"Z:\SteamLibrary\steamapps\common\Game\Game.exe", "game.exe", "Game", "Microsoft Corporation", "Game");
        var pw = ExePhuAppLocker.TaoMuc(ExePhuAppLocker.Doc(SuKien(@"Z:\STEAMLIBRARY\STEAMAPPS\COMMON\GAME\HELPER.EXE", @"O=MICROSOFT CORPORATION, L=REDMOND, S=WASHINGTON, C=US\POWERSHELL\PWSH.DLL\7.4.0.0", hash: H64))!, chaD, Moc);
        Assert.False(ExePhuAppLocker.NhanTheoNguoiKyCha(pw, chaD, null, Tap("game.exe", "helper.exe"), "Microsoft Corporation", @"C:\Windows"));
    }
}
