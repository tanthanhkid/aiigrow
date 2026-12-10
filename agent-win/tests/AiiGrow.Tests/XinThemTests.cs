using AiiGrow.Core;
using Xunit;

namespace AiiGrow.Tests;

/// <summary>#307 «Xin thêm …» (Bàn con-xin them-bxw40sw9 → them-6tn8aozf → them-359v1pre / them-vkdikuo0).</summary>
public class XinThemTests
{
    [Fact]
    public void Chu_TheoBan()
    {
        Assert.Equal("Xin thêm YouTube", XinThemView.Tieu("YouTube"));
        Assert.Equal("YouTube chưa có trong danh sách của con", XinThemView.Phu("YouTube"));
        Assert.Equal("Xin Ba Mẹ thêm YouTube", XinThemView.Nut("YouTube"));
        Assert.Equal("Con xin thêm YouTube", XinThemView.ConXin("YouTube"));
        Assert.Equal("Xin thêm YouTube", XinThemView.DongDaLuu("YouTube"));
        Assert.Equal("Mẹ Lan đã thêm!", XinThemView.DaThem("Mẹ Lan"));
        Assert.Equal("Ba Mẹ đã thêm!", XinThemView.DaThem(null));
        Assert.Equal("Ba Mẹ chưa thêm YouTube", XinThemView.ChuaThem("YouTube"));
    }

    [Fact]
    public void ChoiTiep_VaNhom_TheoSoSao()
    {
        Assert.Equal("Chơi tiếp · còn 18 sao = 18 phút chơi", XinThemView.ChoiTiep(BoSoSao.TuPhut(18.4)));
        Assert.Equal("Về Hôm nay", XinThemView.ChoiTiep(BoSoSao.TuPhut(0)));
        Assert.Equal("Tính phút · 18 sao = 18 phút chơi", XinThemView.NhomDaThem(false, BoSoSao.TuPhut(18)));
        Assert.Equal("Không tính phút · không trừ sao", XinThemView.NhomDaThem(true, BoSoSao.TuPhut(18)));
        Assert.Equal("Con còn 0 sao = 0 phút chơi", XinThemView.ConPhut(BoSoSao.TuPhut(0)));
    }

    [Fact]
    public void LoiChuaThem_GhepLoiNhanBaMe()
    {
        Assert.Equal("Ba Mẹ chưa thêm YouTube lúc này. Con xin lại sau được nhé!", XinThemView.LoiChuaThem("YouTube", null));
        Assert.Equal("Ba Mẹ chưa thêm YouTube lúc này. Con xin lại sau được nhé! Con xem YouTube Kids trước nha.",
            XinThemView.LoiChuaThem("YouTube", "  Con xem YouTube Kids trước nha. "));
    }

    // ---- #422 «Xin thêm app / web» (them-vkqmcblk, them-1bpjmixa, them-c0sycsos, them-u94tbp3x)

    [Fact]
    public void Chon_ChuTheoBan()
    {
        Assert.Equal("Xin thêm app / web", XinThemChonView.NutHomNay);
        Assert.Equal("Xin thêm app / web…", XinThemChonView.MenuKhay);
        Assert.Equal("AiiGrow · Xin thêm app / web", XinThemChonView.TieuDeCuaSo);
        Assert.Equal("Chọn app, trang web hoặc tệp bài học trên máy", XinThemChonView.Phu);
        Assert.Equal("App trên máy", XinThemChonView.TheApp);
        Assert.Equal("Trang web", XinThemChonView.TheWeb);
        Assert.Equal("Gõ địa chỉ trang con muốn vào, ví dụ scratch.mit.edu", XinThemChonView.GoiYWeb);
        Assert.Equal("Xin Ba Mẹ mở trang này", XinThemChonView.NutWeb);
        Assert.Equal("Xin Ba Mẹ thêm Minecraft", XinThemChonView.NutApp(" Minecraft "));
        Assert.Equal("Chọn một app để xin", XinThemChonView.NutApp(null));
        Assert.Equal("Xin thêm app / web ›", XinVayView.XinThemApp);
    }

    [Theory]
    [InlineData("app", "app")]
    [InlineData("web", "web")]
    [InlineData("tep", "tep")]
    [InlineData("WEB", null)]
    [InlineData("mo_web", null)]
    [InlineData(null, null)]
    public void Chon_ChuanKieu(string? vao, string? ra) => Assert.Equal(ra, XinThemChonView.ChuanKieu(vao));

    [Theory]
    [InlineData("scratch.mit.edu", "scratch.mit.edu")]
    [InlineData("  Scratch.MIT.edu  ", "scratch.mit.edu")]
    [InlineData("https://www.youtube.com/watch?v=1", "www.youtube.com")]
    [InlineData("www.edu.vn", "www.edu.vn")]
    [InlineData("scratch.mit.edu?lang=vi", "scratch.mit.edu")]
    [InlineData("khanacademy.org:443/math", "khanacademy.org")]
    [InlineData("vnexpress.net.", "vnexpress.net")]
    [InlineData("www.com", "www.com")]
    [InlineData("minecraft", null)]
    [InlineData("paint.exe", null)]
    [InlineData("https://roblox.exe", null)]
    [InlineData("bánh.vn", null)]
    [InlineData("scratch mit edu", null)]
    [InlineData("scratch .mit.edu", null)]
    [InlineData("192.168.1.1", null)]
    [InlineData("-abc.com", null)]
    [InlineData("abc..com", null)]
    [InlineData("abc.c", null)]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void Chon_ChuanWeb_KiemCoBan(string? vao, string? ra) => Assert.Equal(ra, XinThemChonView.ChuanWeb(vao));

    [Fact]
    public void Chon_LocApp_BoTrungBoAiiGrowXepTheoTen()
    {
        var ds = XinThemChonView.Loc(new[]
        {
            new AppTrenMay { Muc = "zalo.exe", Ten = "Zalo" },
            new AppTrenMay { Muc = "minecraft.exe", Ten = "Minecraft" },
            new AppTrenMay { Muc = "MINECRAFT.EXE", Ten = "Minecraft (bản 2)" },
            new AppTrenMay { Muc = "aiigrow.tray.exe", Ten = "AiiGrow" },
            new AppTrenMay { Muc = " ", Ten = "Rỗng" },
            new AppTrenMay { Muc = "paint.exe", Ten = "" },
        });
        Assert.Equal(new[] { "Minecraft", "paint.exe", "Zalo" }, ds.Select(a => a.Ten));
        Assert.Equal("minecraft.exe", ds[0].Muc);
        Assert.Empty(XinThemChonView.Loc(null));
    }

    [Fact]
    public void LoiXinCho_GiuKieuQuaJson()
    {
        var x = new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = "scratch.mit.edu", Kieu = XinThemChonView.KieuWeb };
        var lai = System.Text.Json.JsonSerializer.Deserialize<LoiXinCho>(System.Text.Json.JsonSerializer.Serialize(x, Json.Options), Json.Options)!;
        Assert.Equal("web", lai.Kieu);
        var req = System.Text.Json.JsonSerializer.Serialize(new PipeRequest { Cmd = PipeCmd.XinDuyet, AppId = "minecraft.exe", Kieu = "app" }, Json.Options);
        Assert.Contains("\"kieu\":\"app\"", req);
    }
}

/// <summary>#780: lưới «App trên máy» của bé bỏ công cụ hệ thống, giữ Notepad / Paint.</summary>
public class CongCuHeThong780Tests
{
    [Fact]
    public void Loc_BoCongCuHeThong_GiuNotepadPaint()
    {
        var ds = new[]
        {
            new AppTrenMay { Muc = "cmd.exe", Ten = "Command Prompt" }, new AppTrenMay { Muc = "regedit.exe", Ten = "Registry Editor" },
            new AppTrenMay { Muc = "taskmgr.exe", Ten = "Task Manager" }, new AppTrenMay { Muc = "resmon.exe", Ten = "Resource Monitor" },
            new AppTrenMay { Muc = "mstsc.exe", Ten = "Remote Desktop Connection" }, new AppTrenMay { Muc = "iexplore.exe", Ten = "Internet Explorer" },
            new AppTrenMay { Muc = "notepad.exe", Ten = "Notepad" }, new AppTrenMay { Muc = "mspaint.exe", Ten = "Paint" }, new AppTrenMay { Muc = "msedge.exe", Ten = "Microsoft Edge" },
        };
        Assert.Equal(new[] { "Microsoft Edge", "Notepad", "Paint" }, XinThemChonView.Loc(ds).Select(a => a.Ten).ToArray());
    }

    [Fact]
    public void AppAiiGrow_TenThuongLaAiiGrow()
    {
        Assert.True(AppAiiGrow.La("aiigrow.tray.exe"));
        Assert.False(AppAiiGrow.La("roblox.exe"));
    }
    // ---- #1154: app Ba Mẹ đã cho phép không còn trong lưới xin thêm; thu hồi ⇒ hiện lại

    [Fact]
    public void MucDaDuyet_GopBonDanhSach_KhongPhanBietHoaThuong()
    {
        var p = new Policy
        {
            AllowedApps = new() { "opencode.exe" }, LearningApps = new() { "tudien.exe" },
            AppTinhGio = new() { "minecraft.exe" }, PlayChoices = new() { "roblox.exe", "youtube.com" },
        };
        var tap = XinThemChonView.MucDaDuyet(p);
        Assert.True(tap.Contains("OpenCode.exe"));
        Assert.True(tap.Contains("tudien.exe"));
        Assert.True(tap.Contains("minecraft.exe"));
        Assert.True(tap.Contains("roblox.exe"));
        Assert.False(tap.Contains("paint.exe"));
        Assert.Empty(XinThemChonView.MucDaDuyet(null));
    }

    [Fact]
    public void DanhDauDaDuyet_AnAppDaDuyet_ThuHoiThiHienLai()
    {
        var ds = new[]
        {
            new AppTrenMay { Muc = "OpenCode.exe", Ten = "OpenCode 2.5.0" }, new AppTrenMay { Muc = "mspaint.exe", Ten = "Paint" },
            new AppTrenMay { Muc = "Microsoft.MinecraftUWP", Ten = "Minecraft" }, new AppTrenMay { Muc = "minecraft.windows.exe", Ten = "Minecraft Launcher" },
        };
        var p = new Policy { AllowedApps = new() { "opencode.exe" } };
        // mục chính (gói Store) được duyệt ⇒ bí danh exe của gói cũng đã duyệt — đúng chiều thực thi (ChanAppThat.MoRongTen)
        var mucChinh = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) { ["minecraft.windows.exe"] = "Microsoft.MinecraftUWP" };
        p.AppTinhGio.Add("Microsoft.MinecraftUWP");
        var dd = XinThemChonView.DanhDauDaDuyet(ds, XinThemChonView.MucDaDuyet(p), mucChinh);
        Assert.Equal(new[] { true, false, true, true }, dd.Select(a => a.DaDuyet).ToArray());
        Assert.Equal(new[] { "Paint" }, XinThemChonView.ChoXin(dd).Select(a => a.Ten).ToArray());

        // chiều ngược: chỉ bí danh được duyệt ⇒ mục chính (gói) KHÔNG coi là đã duyệt — thực thi không thả gói, Con vẫn phải xin được
        var chiBiDanh = new Policy { AppTinhGio = new() { "minecraft.windows.exe" } };
        var dd2 = XinThemChonView.DanhDauDaDuyet(ds, XinThemChonView.MucDaDuyet(chiBiDanh), mucChinh);
        Assert.Equal(new[] { false, false, false, true }, dd2.Select(a => a.DaDuyet).ToArray());
        Assert.All(ds, a => Assert.False(a.DaDuyet));   // danh sách gốc không bị sửa

        // Ba Mẹ thu hồi (luật mới không còn) ⇒ lần hỏi sau app hiện lại
        var thuHoi = XinThemChonView.DanhDauDaDuyet(ds, XinThemChonView.MucDaDuyet(new Policy()), mucChinh);
        Assert.Equal(4, XinThemChonView.ChoXin(thuHoi).Count);
        Assert.Empty(XinThemChonView.DanhDauDaDuyet(null, new HashSet<string>()));
    }

    [Fact]
    public void Loc_GiuDauDaDuyet_QuaJson()
    {
        var json = System.Text.Json.JsonSerializer.Serialize(new[] { new AppTrenMay { Muc = "opencode.exe", Ten = "OpenCode", DaDuyet = true } }, Json.Options);
        Assert.Contains("\"daDuyet\":true", json);
        var doc = System.Text.Json.JsonSerializer.Deserialize<List<AppTrenMay>>(json, Json.Options);
        Assert.True(XinThemChonView.Loc(doc).Single().DaDuyet);
        // dịch vụ cũ không gửi trường ⇒ coi như chưa duyệt (lưới như trước)
        var cu = System.Text.Json.JsonSerializer.Deserialize<List<AppTrenMay>>("[{\"muc\":\"a.exe\",\"ten\":\"A\"}]", Json.Options);
        Assert.False(XinThemChonView.Loc(cu).Single().DaDuyet);
    }

    // ---- #1124: ô «Tìm app trên máy»

    [Fact]
    public void ChoXin_TimTheoTen_KhongPhanBietHoaThuongVaDau()
    {
        var ds = new[]
        {
            new AppTrenMay { Muc = "minecraft.exe", Ten = "Minecraft" }, new AppTrenMay { Muc = "tudien.exe", Ten = "Từ điển Lạc Việt" },
            new AppTrenMay { Muc = "mspaint.exe", Ten = "Paint" }, new AppTrenMay { Muc = "opencode.exe", Ten = "OpenCode", DaDuyet = true },
        };
        Assert.Equal(new[] { "Minecraft" }, XinThemChonView.ChoXin(ds, "  MINE ").Select(a => a.Ten).ToArray());
        Assert.Equal(new[] { "Từ điển Lạc Việt" }, XinThemChonView.ChoXin(ds, "tu dien").Select(a => a.Ten).ToArray());
        Assert.Equal(new[] { "Từ điển Lạc Việt" }, XinThemChonView.ChoXin(ds, "Lạc").Select(a => a.Ten).ToArray());
        Assert.Equal(new[] { "Paint" }, XinThemChonView.ChoXin(ds, "mspaint").Select(a => a.Ten).ToArray());   // theo mục
        Assert.Empty(XinThemChonView.ChoXin(ds, "opencode"));   // đã duyệt ⇒ không tìm ra để xin
        Assert.Equal(3, XinThemChonView.ChoXin(ds, "").Count);
        Assert.Equal("Không thấy app «abc» trên máy. Con thử gõ tên khác nhé.", XinThemChonView.KhongThayApp(" abc "));
        Assert.Equal("Tìm app trên máy", XinThemChonView.TimApp);
        Assert.Equal("Lời nhắn cho Ba Mẹ", XinThemChonView.LoiNhanChoBaMe);
    }

    [Theory]
    [InlineData("Đường Lên Đỉnh Olympia", "duong len dinh olympia")]
    [InlineData("  Từ   điển ", "tu dien")]
    [InlineData("La\u0323c Vie\u0302\u0323t", "lac viet")]   // dấu rời (NFD)
    [InlineData(null, "")]
    public void BoDau_ChuThuongKhongDau(string? vao, string ra) => Assert.Equal(ra, XinThemChonView.BoDau(vao));
}
