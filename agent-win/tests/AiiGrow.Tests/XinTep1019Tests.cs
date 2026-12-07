using System.Security.Cryptography;
using System.Text;
using AiiGrow.Core;

namespace AiiGrow.Tests;

// #1019 (thuộc #1017): khay Windows xin mở tệp HTML trên máy — kiểm đầu vào thẻ tệp, đổi thẻ khi dán file:, parse windows.web.tep,
// Lap thêm / không thêm theo băm, và kẽ so TIỀN TỐ của bộ lọc URL Chrome / Edge.

/// <summary>Hệ tệp giả: đường dẫn Windows ⇒ nội dung; thư mục suy từ đường dẫn tệp (+ thư mục thêm tay).</summary>
internal sealed class FakeTepMay : ITepMay
{
    public readonly Dictionary<string, string> Tep = new(StringComparer.OrdinalIgnoreCase);
    public readonly HashSet<string> ThuMucThem = new(StringComparer.OrdinalIgnoreCase);   // thư mục con «C:\D\a.html_files»
    public readonly HashSet<string> KhongDocThuMuc = new(StringComparer.OrdinalIgnoreCase);
    public int SoLanBam;
    public string? Bam(string duongDan)
    {
        SoLanBam++;
        return Tep.TryGetValue(duongDan, out var nd) ? Sha(nd) : null;
    }
    public int SoLanDocThuMuc;
    public IReadOnlyList<string>? Ten(string thuMuc)
    {
        SoLanDocThuMuc++;
        if (KhongDocThuMuc.Contains(thuMuc)) return null;
        var goc = thuMuc.TrimEnd('\\') + "\\";
        // mọi khúc con trực tiếp (tệp + thư mục cha của tệp sâu hơn) — HoaThuongThat dò từng khúc từ ổ đĩa xuống
        return Tep.Keys.Concat(ThuMucThem).Where(p => p.StartsWith(goc, StringComparison.OrdinalIgnoreCase))
            .Select(p => p[goc.Length..].Split('\\')[0]).Distinct().ToList();
    }
    public static string Sha(string nd) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(nd))).ToLowerInvariant();
}

public class XinTep1019Tests
{
    private const string Dl = @"C:\Users\Bao Anh\Downloads";
    private const string UrlBai = "file:///C:/Users/Bao%20Anh/Downloads/gemini-code-1.html";

    // ---------------------------------------------------------------- đường dẫn ⇔ URL

    [Theory]
    [InlineData(@"C:\Users\Bao Anh\Downloads\gemini-code-1.html", UrlBai)]
    [InlineData(@"c:\Bai\a.HTM", "file:///C:/Bai/a.HTM")]
    [InlineData(@"D:\Học\bài 1.html", "file:///D:/H%E1%BB%8Dc/b%C3%A0i%201.html")]
    [InlineData(@"C:\a\x(1)&y'z.html", "file:///C:/a/x(1)&y'z.html")]
    [InlineData(@"C:\a\x#y.html", "file:///C:/a/x%23y.html")]   // «#» trong tên mã hoá — URL không có «#» thô (hợp đồng)
    [InlineData(@"C:\a\x%y.html", "file:///C:/a/x%25y.html")]
    // như Chrome (FilePathToFileURL + chuẩn hoá GURL): «;» mã hoá, «[ ] ^» để nguyên, «{ } `» mã hoá
    [InlineData(@"C:\a\bai [1];x.html", "file:///C:/a/bai%20[1]%3Bx.html")]
    [InlineData(@"C:\a\x^y{z}`.html", "file:///C:/a/x^y%7Bz%7D%60.html")]
    [InlineData(@"C:\a\Bài 1...html", "file:///C:/a/B%C3%A0i%201...html")]   // «...» trong tên không phải khúc «..»
    public void Url_GiongChrome(string p, string url) => Assert.Equal(url, XinTepView.Url(p));

    [Theory]
    [InlineData(@"C:\a\b.txt")]          // sai đuôi
    [InlineData(@"C:\a\b.html.exe")]
    [InlineData(@"\\may\chia\b.html")]   // UNC
    [InlineData(@"\\?\C:\a\b.html")]
    [InlineData(@"C:\a\..\b.html")]      // «..»
    [InlineData(@"C:\a\\b.html")]
    [InlineData(@"C:/a/b.html")]
    [InlineData(@"a\b.html")]
    [InlineData("")]
    [InlineData(null)]
    public void Url_SaiDang_Null(string? p) => Assert.Null(XinTepView.Url(p));

    [Fact]
    public void Url_QuaDai_Null()
    {
        var dai = @"C:\" + new string('a', 490) + ".html";
        Assert.Null(XinTepView.Url(dai));
        Assert.NotNull(XinTepView.Url(@"C:\" + new string('a', 480) + ".html"));
    }

    [Theory]
    [InlineData(UrlBai, @"C:\Users\Bao Anh\Downloads\gemini-code-1.html")]
    [InlineData("file:///c:/Bai/a.htm", @"c:\Bai\a.htm")]
    [InlineData("FILE:///C:/Bai/a.html", @"C:\Bai\a.html")]
    [InlineData("file://localhost/C:/Bai/a.html", @"C:\Bai\a.html")]
    [InlineData("file:/C:/Bai/a.html", @"C:\Bai\a.html")]
    [InlineData("file:///C|/Bai/a.html", @"C:\Bai\a.html")]
    [InlineData("  \"file:///C:/Bai/a.html#phan2\"  ", @"C:\Bai\a.html")]
    [InlineData(@"C:\Bai\a.html", @"C:\Bai\a.html")]
    [InlineData("file:///D:/H%E1%BB%8Dc/b%C3%A0i%201.html", @"D:\Học\bài 1.html")]
    public void DuongDan_TuUrl(string vao, string ra) => Assert.Equal(ra, XinTepView.DuongDan(vao));

    [Theory]
    [InlineData("file://may/chia/a.html")]   // UNC
    [InlineData("file:///C:/a/../b.html")]
    [InlineData("file:///C:/a/%2E%2E/b.html")]   // «..» mã hoá
    [InlineData("file:///etc/passwd")]
    [InlineData("scratch.mit.edu")]
    public void DuongDan_SaiDang_Null(string vao) => Assert.Null(XinTepView.DuongDan(vao));

    [Theory]
    [InlineData(UrlBai, true)]
    [InlineData("file:///C:/a/b.HTM", true)]
    [InlineData("file:///C:/a/b.txt", false)]
    [InlineData("file:///C:/a/b.html?x=1", false)]
    [InlineData("file:///C:/a/b.html#x", false)]
    [InlineData("file:///C:/a/../b.html", false)]
    [InlineData("file://may/a/b.html", false)]
    [InlineData("file:///C:/a/b c.html", false)]
    [InlineData("https://a.com/b.html", false)]
    [InlineData("file:///C:/a/Bai%201...html", true)]
    [InlineData("file:///C:/a/./b.html", false)]
    public void KiemUrl_TheoHopDong(string url, bool dung) => Assert.Equal(dung, XinTepView.KiemUrl(url));

    [Fact]
    public void RutGon_GiuTenTep()
    {
        Assert.Equal(@"C:\Bai\a.html", XinTepView.RutGon(@"C:\Bai\a.html"));
        var gon = XinTepView.RutGon(@"C:\Users\Bao Anh\AppData\Local\Temp\xyz\Downloads\gemini-code-1.html", 40);
        Assert.Equal(@"C:\…\Downloads\gemini-code-1.html", gon);
    }

    [Fact]
    public void Bam_Sha256ChuThuong_VaTran()
    {
        using var ms = new MemoryStream(Encoding.UTF8.GetBytes("<h1>bai</h1>"));
        Assert.Equal(FakeTepMay.Sha("<h1>bai</h1>"), XinTepView.Bam(ms));
        Assert.True(XinTepView.LaSha256(FakeTepMay.Sha("x")));
        Assert.False(XinTepView.LaSha256(FakeTepMay.Sha("x").ToUpperInvariant()));
        Assert.False(XinTepView.LaSha256("abc"));
        using var lon = new MemoryStream(new byte[XinTepView.TranByte + 1]);
        Assert.Null(XinTepView.Bam(lon));
    }

    [Fact]
    public void BamTep_TepThat_DocChiaSe()
    {
        var p = Path.Combine(Path.GetTempPath(), "aiigrow-1019-" + Guid.NewGuid().ToString("N") + ".html");
        File.WriteAllText(p, "<p>x</p>");
        try
        {
            using var dangMo = new FileStream(p, FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite);   // trình duyệt đang mở tệp
            Assert.Equal(FakeTepMay.Sha("<p>x</p>"), XinTepView.BamTep(p));
        }
        finally { File.Delete(p); }
        Assert.Null(XinTepView.BamTep(p));
    }

    // ---------------------------------------------------------------- thẻ «Trang web» nhận chuỗi file:

    [Theory]
    [InlineData("scratch.mit.edu", XinTepView.DoiThe.KhongPhai, null)]
    [InlineData("https://youtube.com", XinTepView.DoiThe.KhongPhai, null)]
    [InlineData(UrlBai, XinTepView.DoiThe.ChuyenTep, @"C:\Users\Bao Anh\Downloads\gemini-code-1.html")]
    [InlineData(@"C:\Bai\a.htm", XinTepView.DoiThe.ChuyenTep, @"C:\Bai\a.htm")]
    [InlineData("file:///C:/Bai/hinh.png", XinTepView.DoiThe.SaiDuoi, null)]
    [InlineData("file:///C:/Bai/de.pdf", XinTepView.DoiThe.SaiDuoi, null)]
    [InlineData("file://may/chia/a.html", XinTepView.DoiThe.ChuyenTep, null)]   // không đọc được đường dẫn ⇒ vẫn chuyển thẻ, không điền sẵn
    [InlineData("file:", XinTepView.DoiThe.ChuyenTep, null)]
    [InlineData(@"C:\U", XinTepView.DoiThe.KhongPhai, null)]            // đang gõ dở đường dẫn — chưa chuyển thẻ
    [InlineData(@"C:\Bai\de.pdf", XinTepView.DoiThe.KhongPhai, null)]
    public void TheWeb_DanFile_ChuyenTheTep(string vao, XinTepView.DoiThe kieu, string? duong)
    {
        var (k, p) = XinTepView.TuTheWeb(vao);
        Assert.Equal(kieu, k);
        Assert.Equal(duong, p);
    }

    [Fact]
    public void HoaThuongThat_TheoDia()
    {
        var fs = new FakeTepMay();
        fs.Tep[@"C:\Users\Bao Anh\Downloads\Bai.html"] = "x";
        Assert.Equal(@"C:\Users\Bao Anh\Downloads\Bai.html", XinTepView.HoaThuongThat(@"c:\users\bao anh\DOWNLOADS\bai.HTML", fs));
        Assert.Null(XinTepView.HoaThuongThat(@"C:\Users\Bao Anh\Downloads\khac.html", fs));
    }

    [Theory]
    [InlineData("bai.html", true)]
    [InlineData("gemini-code-1.HTM", true)]
    [InlineData(UrlBai, true)]
    [InlineData("scratch.mit.edu", false)]
    [InlineData("roblox.exe", false)]
    [InlineData("a.com/x.html", false)]
    public void LaTenTep(string s, bool la) => Assert.Equal(la, XinTepView.LaTenTep(s));

    [Fact]
    public void Chu_TheTep()
    {
        Assert.Equal("Tệp trên máy", XinTepView.TheTep);
        Assert.Equal("Chọn tệp bài học (.html) con đã tải về", XinTepView.HuongDan);
        Assert.Equal("Xin Ba Mẹ mở tệp này", XinTepView.NutGui);
        Assert.Equal("Chỉ xin được tệp trang web (.html)", XinTepView.SaiDuoi);
        Assert.Equal("Đây là tệp trên máy — con xin ở thẻ «Tệp trên máy» nhé", XinTepView.LaTep);
        Assert.Equal("Ba Mẹ đã cho mở «bai.html». Con mở lại tệp nhé!", XinMoView.ThongBao(TrayView.KetQuaXin.Duoc, "bai.html", tep: true));
        Assert.Equal("Ba Mẹ đã cho mở «YouTube». Con thử mở lại nhé!", XinMoView.ThongBao(TrayView.KetQuaXin.Duoc, "YouTube"));
        Assert.Equal("Ba Mẹ chưa đồng ý mở «bai.html» lần này.", XinMoView.ThongBao(TrayView.KetQuaXin.TuChoi, "bai.html", tep: true));
        Assert.Equal("Mẹ Lan đã cho mở tệp!", XinTepView.DaChoMo("Mẹ Lan"));
        Assert.Equal("tep", XinThemChonView.ChuanKieu("tep"));
    }

    [Fact]
    public void ChoMang_GiuSha256()
    {
        var bo = new XinBoDs();
        bo.Them(new[] { new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = UrlBai, Kieu = XinThemChonView.KieuTep, Sha256 = FakeTepMay.Sha("x") } }, DateTimeOffset.UnixEpoch);
        Assert.Equal(FakeTepMay.Sha("x"), bo.Items.Single().Sha256);
    }

    // ---------------------------------------------------------------- parse windows.web.tep

    private static string Json(string tep, string cheDo = "chi_cho_phep") =>
        "{\"windows\":{\"web\":{\"cheDo\":\"" + cheDo + "\",\"chan\":[],\"cho\":[\"scratch.mit.edu\"],\"tep\":" + tep + "}}}";

    [Fact]
    public void Parse_Tep()
    {
        var h = FakeTepMay.Sha("bai");
        var p = WebPolicy.Parse(Json("[{\"url\":\"" + UrlBai + "\",\"sha256\":\"" + h.ToUpperInvariant() + "\"},"
            + "{\"url\":\"" + UrlBai + "\",\"sha256\":\"" + h + "\"},"               // trùng URL
            + "{\"url\":\"file:///C:/a/b.txt\",\"sha256\":\"" + h + "\"},"           // sai đuôi
            + "{\"url\":\"file:///C:/a/../b.html\",\"sha256\":\"" + h + "\"},"       // «..»
            + "{\"url\":\"file:///C:/a/c.html\",\"sha256\":\"xyz\"},"                // băm sai dạng
            + "{\"url\":\"file:///C:/a/d.html\"},"                                   // thiếu băm
            + "\"file:///C:/a/e.html\"]"))!;
        Assert.Equal(new[] { new TepCho(UrlBai, h) }, p.Tep);
        Assert.Empty(p.TepMo);   // chưa kiểm thì chưa cho
    }

    [Fact]
    public void Parse_KhongCoTep_RongVaAgentCuBoQua()
    {
        Assert.Empty(WebPolicy.Parse("{\"windows\":{\"web\":{\"cheDo\":\"chi_cho_phep\",\"chan\":[],\"cho\":[]}}}")!.Tep);
        Assert.Empty(WebPolicy.Parse(Json("{\"url\":1}"))!.Tep);
    }

    [Fact]
    public void Parse_ToiDa100()
    {
        var h = FakeTepMay.Sha("x");
        var ds = string.Join(",", Enumerable.Range(0, 130).Select(i => "{\"url\":\"file:///C:/a/" + i + ".html\",\"sha256\":\"" + h + "\"}"));
        Assert.Equal(100, WebPolicy.Parse(Json("[" + ds + "]"))!.Tep.Count);
    }

    // ---------------------------------------------------------------- Lap thêm / không thêm theo băm

    private static (WebPolicy P, FakeTepMay Fs) Dung(params (string Ten, string NoiDung)[] tep)
    {
        var fs = new FakeTepMay();
        foreach (var (ten, nd) in tep) fs.Tep[Dl + "\\" + ten] = nd;
        var p = new WebPolicy { CheDo = WebPolicy.ChiChoPhep, Cho = new() { "scratch.mit.edu" } };
        return (p, fs);
    }

    [Fact]
    public void Lap_BamKhop_ThemDungUrl_KhongBaoGioFileSao()
    {
        var (p, fs) = Dung(("gemini-code-1.html", "<h1>bai</h1>"));
        p.Tep = new() { new TepCho(UrlBai, FakeTepMay.Sha("<h1>bai</h1>")) };
        p.KiemTep(fs);
        var (chan, cho) = WebPolicyKeys.Lap(p, "aiigrow.vn");
        Assert.Contains(UrlBai, cho);
        Assert.Contains("*", chan);
        Assert.DoesNotContain(cho, x => x.StartsWith("file:") && (x.Contains('*') || x.EndsWith('/') || x == "file://"));
        Assert.Equal(1, cho.Count(x => x.StartsWith("file:", StringComparison.OrdinalIgnoreCase)));
    }

    [Fact]
    public void Lap_BeSuaTep_KhongThem_SuaLaiDung_ThemLai()
    {
        var (p, fs) = Dung(("gemini-code-1.html", "<h1>bai</h1>"));
        p.Tep = new() { new TepCho(UrlBai, FakeTepMay.Sha("<h1>bai</h1>")) };
        var vt1 = WebPolicyApplier.VanTay(p.KiemTep(fs), "aiigrow.vn");
        fs.Tep[Dl + "\\gemini-code-1.html"] = "<h1>youtube</h1>";   // bé lưu trang khác đè cùng tên
        var bo = new List<string>();
        p.KiemTep(fs, bo);
        Assert.DoesNotContain(UrlBai, WebPolicyKeys.Lap(p, null).Cho);
        Assert.Contains(bo, x => x.Contains("băm không khớp"));
        Assert.NotEqual(vt1, WebPolicyApplier.VanTay(p, "aiigrow.vn"));   // vân tay đổi ⇒ registry ghi lại, trình duyệt đọc lại
        fs.Tep[Dl + "\\gemini-code-1.html"] = "<h1>bai</h1>";
        Assert.Contains(UrlBai, WebPolicyKeys.Lap(p.KiemTep(fs), null).Cho);
        Assert.Equal(vt1, WebPolicyApplier.VanTay(p, "aiigrow.vn"));
    }

    [Fact]
    public void Lap_MatTep_KhongThem()
    {
        var (p, fs) = Dung();
        p.Tep = new() { new TepCho(UrlBai, FakeTepMay.Sha("<h1>bai</h1>")) };
        Assert.DoesNotContain(UrlBai, WebPolicyKeys.Lap(p.KiemTep(fs), null).Cho);
    }

    [Fact]
    public void Lap_BamMoiLuot()
    {
        var (p, fs) = Dung(("gemini-code-1.html", "x"));
        p.Tep = new() { new TepCho(UrlBai, FakeTepMay.Sha("x")) };
        p.KiemTep(fs); p.KiemTep(fs);
        Assert.Equal(2, fs.SoLanBam);
    }

    [Fact]
    public void Lap_CheDoMo_KhongThemGi()
    {
        var (p, fs) = Dung(("gemini-code-1.html", "x"));
        p.CheDo = WebPolicy.Mo;
        p.Tep = new() { new TepCho(UrlBai, FakeTepMay.Sha("x")) };
        var (chan, cho) = WebPolicyKeys.Lap(p.KiemTep(fs), null);
        Assert.DoesNotContain(cho, x => x.StartsWith("file:"));
        Assert.DoesNotContain(chan, x => x.StartsWith("file:"));
    }

    [Fact]
    public void Lap_UrlKhongChuan_KhongThem()
    {
        // URL lệch dạng chuẩn (chữ thường ổ đĩa / mã hoá thừa) — bộ lọc trình duyệt so chuỗi ⇒ không tin
        var (p, fs) = Dung(("gemini-code-1.html", "x"));
        p.Tep = new() { new TepCho("file:///c:/Users/Bao%20Anh/Downloads/gemini-code-1.html", FakeTepMay.Sha("x")),
            new TepCho("file:///C:/Users/Bao%20Anh/Downloads/gemini%2Dcode-1.html", FakeTepMay.Sha("x")) };
        Assert.Empty(p.KiemTep(fs).TepMo);
    }

    // ---------------------------------------------------------------- KẼ TIỀN TỐ (Chrome / Edge so đường dẫn theo tiền tố)

    [Fact]
    public void KeTienTo_ChoAHtml_AHtmlHtmlKhongLot()
    {
        // cho a.html; bé lưu trang khác thành «a.html.html» cùng thư mục ⇒ bộ lọc «…/a.html» sẽ khớp cả nó ⇒ KHÔNG cho a.html lượt này
        var (p, fs) = Dung(("a.html", "bai"), ("a.html.html", "youtube"));
        var url = XinTepView.Url(Dl + @"\a.html")!;
        p.Tep = new() { new TepCho(url, FakeTepMay.Sha("bai")) };
        var bo = new List<string>();
        var (_, cho) = WebPolicyKeys.Lap(p.KiemTep(fs, bo), null);
        Assert.DoesNotContain(url, cho);
        Assert.Contains(bo, x => x.Contains("a.html.html") && x.Contains("tiền tố"));
        // bé xoá tệp lách ⇒ lượt sau cho lại
        fs.Tep.Remove(Dl + @"\a.html.html");
        Assert.Contains(url, WebPolicyKeys.Lap(p.KiemTep(fs), null).Cho);
    }

    [Theory]
    [InlineData("A.HTML.html")]          // hoa thường khác (Windows không phân biệt)
    [InlineData("a.html (2).html")]
    [InlineData("a.html - Copy.html")]
    [InlineData("a.htmlx.htm")]
    public void KeTienTo_CacBienThe(string lach)
    {
        var (p, fs) = Dung(("a.html", "bai"), (lach, "khac"));
        var url = XinTepView.Url(Dl + @"\a.html")!;
        p.Tep = new() { new TepCho(url, FakeTepMay.Sha("bai")) };
        Assert.Empty(p.KiemTep(fs).TepMo);
    }

    [Fact]
    public void KeTienTo_ThuMucCungTienTo()
    {
        // «Lưu trang» của trình duyệt tạo «a.html_files\…» — URL «…/a.html_files/x.html» cũng khớp tiền tố «…/a.html»
        var (p, fs) = Dung(("a.html", "bai"));
        fs.ThuMucThem.Add(Dl + @"\a.html_files");
        p.Tep = new() { new TepCho(XinTepView.Url(Dl + @"\a.html")!, FakeTepMay.Sha("bai")) };
        Assert.Empty(p.KiemTep(fs).TepMo);
    }

    [Fact]
    public void KeTienTo_ChoAHtm_AHtmlCungThuMucKhongLot()
    {
        var (p, fs) = Dung(("a.htm", "bai"), ("a.html", "youtube"));
        var url = XinTepView.Url(Dl + @"\a.htm")!;
        p.Tep = new() { new TepCho(url, FakeTepMay.Sha("bai")) };
        Assert.Empty(p.KiemTep(fs).TepMo);
    }

    [Fact]
    public void KeTienTo_TepKhacTenKhongTrungTienTo_VanCho()
    {
        var (p, fs) = Dung(("a.html", "bai"), ("a (1).html", "khac"), ("ba.html", "khac"), ("a.htm", "khac"));   // «a.htm» ngắn hơn — không bị «…/a.html» khớp
        var url = XinTepView.Url(Dl + @"\a.html")!;
        p.Tep = new() { new TepCho(url, FakeTepMay.Sha("bai")) };
        Assert.Equal(new[] { url }, p.KiemTep(fs).TepMo);
    }

    [Fact]
    public void KeTienTo_TepTrungTienToCungDuocCho_ChoCaHai()
    {
        var (p, fs) = Dung(("a.htm", "bai1"), ("a.html", "bai2"));
        var u1 = XinTepView.Url(Dl + @"\a.htm")!;
        var u2 = XinTepView.Url(Dl + @"\a.html")!;
        p.Tep = new() { new TepCho(u1, FakeTepMay.Sha("bai1")), new TepCho(u2, FakeTepMay.Sha("bai2")) };
        Assert.Equal(new[] { u1, u2 }, p.KiemTep(fs).TepMo);
        // nhưng tệp được cho mà băm KHÔNG khớp thì không miễn ⇒ a.htm không cho (a.html đã bị bé thay nội dung)
        fs.Tep[Dl + @"\a.html"] = "youtube";
        Assert.Empty(p.KiemTep(fs).TepMo);
    }

    [Fact]
    public void KeTienTo_KhongDocDuocThuMuc_KhongCho()
    {
        var (p, fs) = Dung(("a.html", "bai"));
        fs.KhongDocThuMuc.Add(Dl);
        p.Tep = new() { new TepCho(XinTepView.Url(Dl + @"\a.html")!, FakeTepMay.Sha("bai")) };
        Assert.Empty(p.KiemTep(fs).TepMo);
    }

    [Fact]
    public void KeTienTo_MauChanTrongBlocklist_ChoTepTaoGiuaHaiLuot()
    {
        // tệp «a.html.html» bé tạo SAU lượt kiểm: blocklist «…/a.html.» dài hơn allowlist «…/a.html» ⇒ Chrome / Edge chọn luật dài hơn = chặn
        var (p, fs) = Dung(("a.html", "bai"));
        var url = XinTepView.Url(Dl + @"\a.html")!;
        p.Tep = new() { new TepCho(url, FakeTepMay.Sha("bai")) };
        var (chan, cho) = WebPolicyKeys.Lap(p.KiemTep(fs), null);
        Assert.Contains(url, cho);
        foreach (var lach in new[] { "a.html.html", "a.html%20(2).html", "a.html-copy.html", "a.html_files/x.html", "a.html(1).html" })
        {
            var u = url[..^"a.html".Length] + lach;
            Assert.True(ChromeChan(u, chan, cho), lach + " phải bị chặn");
        }
        Assert.False(ChromeChan(url, chan, cho));
        Assert.False(ChromeChan(url + "#phan2", chan, cho));   // chính tệp, có neo — vẫn mở
    }

    [Fact]
    public void KeTienTo_MauChanHtm_CoChuL()
    {
        var url = XinTepView.Url(Dl + @"\a.htm")!;
        var (p, fs) = Dung(("a.htm", "bai"));
        p.Tep = new() { new TepCho(url, FakeTepMay.Sha("bai")) };
        var (chan, cho) = WebPolicyKeys.Lap(p.KiemTep(fs), null);
        Assert.True(ChromeChan(url + "l", chan, cho));
        Assert.True(ChromeChan(url + "L", chan, cho));
        Assert.False(ChromeChan(url, chan, cho));
    }

    [Fact]
    public void KeTienTo_LuongPhuNtfs_BiChan()
    {
        // «a.html:x.html» (luồng dữ liệu phụ NTFS): băm luồng chính vẫn khớp, thư mục không liệt kê ⇒ chỉ mẫu chặn «…/a.html:» đỡ được
        var (p, fs) = Dung(("a.html", "bai"));
        var url = XinTepView.Url(Dl + @"\a.html")!;
        p.Tep = new() { new TepCho(url, FakeTepMay.Sha("bai")) };
        var (chan, cho) = WebPolicyKeys.Lap(p.KiemTep(fs), null);
        Assert.True(ChromeChan(url + ":x.html", chan, cho));
        Assert.True(ChromeChan(url + "^x.html", chan, cho));
    }

    [Fact]
    public void KiemTep_HetCho_GhiLyDo_KhongDemLaMoDuoc()
    {
        var fs = new FakeTepMay();
        var p = new WebPolicy { CheDo = WebPolicy.ChiChoPhep };
        for (int i = 0; i < 60; i++) { fs.Tep[Dl + "\\b" + i + ".html"] = "n" + i; p.Tep.Add(new TepCho(XinTepView.Url(Dl + "\\b" + i + ".html")!, FakeTepMay.Sha("n" + i))); }
        var bo = new List<string>();
        p.KiemTep(fs, bo);
        Assert.InRange(p.TepMo.Count, 40, 59);
        Assert.Equal(60 - p.TepMo.Count, bo.Count(x => x.Contains("hết chỗ")));
        var (chan, cho) = WebPolicyKeys.Lap(p, null);
        Assert.Equal(p.TepMo, cho.Where(x => x.StartsWith("file:")).ToList());   // log nói đúng những tệp Lap thật sự cho
        Assert.True(chan.Count <= WebPolicyKeys.TranMuc);
    }

    [Fact]
    public void Kiem_DocThuMucMotLanMoiLuot()
    {
        var (p, fs) = Dung(("a.html", "1"), ("b.html", "2"), ("c.html", "3"));
        p.Tep = new() { new TepCho(XinTepView.Url(Dl + @"\a.html")!, FakeTepMay.Sha("1")), new TepCho(XinTepView.Url(Dl + @"\b.html")!, FakeTepMay.Sha("2")),
            new TepCho(XinTepView.Url(Dl + @"\c.html")!, FakeTepMay.Sha("3")) };
        Assert.Equal(3, p.KiemTep(fs).TepMo.Count);
        Assert.Equal(1, fs.SoLanDocThuMuc);
    }

    [Fact]
    public void Lap_HetChoMauChan_KhongChoTep()
    {
        // danh sách chặn gần đầy: không đủ chỗ cho mẫu chặn kẽ ⇒ không cho tệp (cho mà thiếu mẫu chặn là mở kẽ)
        var (p, fs) = Dung(("a.html", "bai"));
        p.Chan = Enumerable.Range(0, WebPolicyKeys.TranMuc - 5).Select(i => "web" + i + ".com").ToList();
        p.Tep = new() { new TepCho(XinTepView.Url(Dl + @"\a.html")!, FakeTepMay.Sha("bai")) };
        var (chan, cho) = WebPolicyKeys.Lap(p.KiemTep(fs), null);
        Assert.DoesNotContain(cho, x => x.StartsWith("file:"));
        Assert.True(chan.Count <= WebPolicyKeys.TranMuc);
    }

    /// <summary>Mô phỏng quyết định bộ lọc URL Chromium cho URL file:// (host rỗng): mẫu khớp khi đường dẫn URL bắt đầu bằng đường dẫn mẫu («*» khớp mọi URL,
    /// độ dài 0); mẫu khớp DÀI NHẤT thắng; bằng nhau thì cho phép thắng.</summary>
    private static bool ChromeChan(string url, List<string> chan, List<string> cho)
    {
        var u = url.Split('#')[0];
        int Dai(IEnumerable<string> ds) => ds.Where(m => m == "*" || (m.StartsWith("file:", StringComparison.Ordinal) && u.StartsWith(m, StringComparison.Ordinal)))
            .Select(m => m == "*" ? 0 : m.Length).DefaultIfEmpty(-1).Max();
        var c = Dai(chan);
        var o = Dai(cho);
        return c >= 0 && c > o;
    }
}
