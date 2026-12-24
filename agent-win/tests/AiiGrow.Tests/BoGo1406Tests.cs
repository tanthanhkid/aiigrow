using System.Xml.Linq;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1406: chọn bộ gõ tiếng Việt cho tài khoản con, bộ gõ nào được tin, không tính phút, luật AppLocker theo đúng đường dẫn.</summary>
public class BoGo1406Tests
{
    private const string UniKey = @"C:\Program Files\UniKey\UniKeyNT.exe";
    private static readonly string[] Trong = Array.Empty<string>();

    // ---- chọn

    [Fact]
    public void KhongCoGi_BatTelexCuaWindows() =>
        Assert.Equal(new ChonBoGo(ViecBoGo.BatWindows, Tip: BoGo.Telex), BoGo.Chon(false, null, false, Trong, false));

    [Fact]
    public void BoGoRoiDangChay_GiuNguyen() =>
        Assert.Equal(ViecBoGo.Giu, BoGo.Chon(true, BoGo.PhimSo, false, new[] { UniKey }, false).Viec);

    [Fact]
    public void BoGoRoiDangChay_TatBoGoWindowsDoAiiGrowBat() =>
        Assert.Equal(ViecBoGo.TatWindows, BoGo.Chon(true, BoGo.Telex, true, Trong, false).Viec);

    [Theory]
    [InlineData(BoGo.Telex)]
    [InlineData(BoGo.PhimSo)]
    public void ConDungBoGoWindows_GiuKieuGo_KhongMoThemUniKey(string tip) =>
        Assert.Equal(new ChonBoGo(ViecBoGo.BatWindows, Tip: tip), BoGo.Chon(false, tip, false, new[] { UniKey }, false));

    [Fact]
    public void UniKeyDungChung_Mo_HongThiLuiVeWindows()
    {
        Assert.Equal(new ChonBoGo(ViecBoGo.MoRoi, Duong: UniKey), BoGo.Chon(false, null, false, new[] { UniKey }, false));
        Assert.Equal(new ChonBoGo(ViecBoGo.BatWindows, Tip: BoGo.Telex), BoGo.Chon(false, null, false, new[] { UniKey }, true));
    }

    [Fact]
    public void TipTrongHoSo_DocDungKieuGo()
    {
        Assert.Null(BoGo.TipTrongHoSo(new[] { "0409:00000409", "042A:0000042A", "CachedLanguageName" }, null));
        Assert.Equal(BoGo.PhimSo, BoGo.TipTrongHoSo(new[] { "0409:00000409", BoGo.PhimSo.ToLowerInvariant() }, null));
        Assert.Equal(BoGo.Telex, BoGo.TipTrongHoSo(new[] { BoGo.PhimSo, BoGo.Telex }, null));
        Assert.Equal(BoGo.PhimSo, BoGo.TipTrongHoSo(new[] { BoGo.PhimSo, BoGo.Telex }, BoGo.PhimSo));
    }

    [Theory]
    [InlineData(BoGo.Telex, BoGo.Telex, true)]
    [InlineData(BoGo.Telex, null, true)]
    [InlineData(BoGo.Telex, BoGo.PhimSo, false)]   // con đổi sang gõ bằng phím số ⇒ của con, UniKey chạy cũng không tắt
    [InlineData(null, BoGo.Telex, false)]
    public void CuaAiiGrow_ConDoiKieuGoThiLaCuaCon(string? daDat, string? dangCo, bool dung) => Assert.Equal(dung, BoGo.CuaAiiGrow(daDat, dangCo));

    [Fact]
    public void CoTuKhoiDong_NhanLenhRun()
    {
        Assert.True(BoGo.CoTuKhoiDong(new[] { null, "\"C:\\Users\\con\\AppData\\UniKeyNT.exe\" /s" }));
        Assert.False(BoGo.CoTuKhoiDong(new[] { null, "\"C:\\Program Files\\AiiGrow\\AiiGrow.Tray.exe\"" }));
    }

    // ---- phiên

    [Theory]
    [InlineData(3, 3, true)]
    [InlineData(2, 3, false)]
    [InlineData(2, -1, false)]   // con chưa đăng nhập: phiên Ba Mẹ không được coi là của con
    public void ChacLaPhienCon(int goi, int con, bool dung) => Assert.Equal(dung, QuyenPhien.ChacLaPhienCon(goi, con));

    // ---- tin cậy: theo quyền ghi, không theo tên

    private const string He = "S-1-5-18", QuanTri = "S-1-5-32-544", Users = "S-1-5-32-545", Con = "S-1-5-21-1-2-3-1001";
    private const int DocChay = 0x1200A9, SuaDuoc = 0x1301BF, ToanQuyen = 0x1F01FF;

    [Fact]
    public void ChiQuanTriGhi_ProgramFilesThuong_Tin() =>
        Assert.True(BoGoTinCay.ChiQuanTriGhi(QuanTri, new DongQuyen[] { new(He, true, ToanQuyen), new(QuanTri, true, ToanQuyen), new(Users, true, DocChay), new("S-1-3-0", true, 0x10000000, ChiKeThua: true) }));

    [Fact]
    public void ChiQuanTriGhi_ConHoacUsersGhiDuoc_KhongTin()
    {
        Assert.False(BoGoTinCay.ChiQuanTriGhi(QuanTri, new DongQuyen[] { new(QuanTri, true, ToanQuyen), new(Users, true, SuaDuoc) }));
        Assert.False(BoGoTinCay.ChiQuanTriGhi(QuanTri, new DongQuyen[] { new(Con, true, 0x40000000) }));            // GENERIC_WRITE
        Assert.False(BoGoTinCay.ChiQuanTriGhi(QuanTri, new DongQuyen[] { new(Con, true, 0x40000) }));               // tự đổi quyền
        Assert.False(BoGoTinCay.ChiQuanTriGhi(QuanTri, new DongQuyen[] { new(Con, false, ToanQuyen), new(Users, true, SuaDuoc) }));
        Assert.False(BoGoTinCay.ChiQuanTriGhi(Con, new DongQuyen[] { new(Users, true, DocChay) }));                 // con là chủ tệp ⇒ tự cấp quyền được
        Assert.False(BoGoTinCay.ChiQuanTriGhi(null, Array.Empty<DongQuyen>()));
    }

    [Fact]
    public void Tim_XetTepVaMoiThuMucTrenDuong()
    {
        var goc = Path.Combine(Path.GetTempPath(), "bogo-" + Guid.NewGuid().ToString("N"));
        try
        {
            string Tao(params string[] p) { var t = Path.Combine(new[] { goc }.Concat(p).ToArray()); Directory.CreateDirectory(Path.GetDirectoryName(t)!); File.WriteAllText(t, ""); return t; }
            var a = Tao("EVKey", "EVKey64.exe");
            var b = Tao("UniKey", "4.6", "UniKeyNT.exe");
            Tao("Game", "game.exe");
            Tao("Game", "sau", "UniKeyNT.exe");   // không quét sâu vào thư mục app khác
            Assert.Equal(new[] { a, b }, BoGoTinCay.Tim(new[] { goc }, _ => true));
            Assert.Equal(new[] { a }, BoGoTinCay.Tim(new[] { goc }, p => p != Path.GetDirectoryName(b)));   // thư mục chứa ghi được ⇒ bỏ
            Assert.Empty(BoGoTinCay.Tim(new[] { goc }, _ => false));
            Assert.Empty(BoGoTinCay.Tim(new[] { goc + "-khong-co" }, _ => true));
        }
        finally { try { Directory.Delete(goc, true); } catch { } }
    }

    // ---- không tính phút

    [Fact]
    public void KhongTinhGio_ChiBanTinCay()
    {
        Assert.True(BoGo.KhongTinhGio("unikeynt.exe", new[] { UniKey, @"C:\Windows\explorer.exe" }, new[] { UniKey }));
        Assert.False(BoGo.KhongTinhGio("unikeynt.exe", new[] { UniKey, @"C:\Users\con\Desktop\UniKeyNT.exe" }, new[] { UniKey }));   // game đổi tên chạy cùng lúc
        Assert.False(BoGo.KhongTinhGio("unikeynt.exe", new[] { @"D:\UniKeyNT.exe" }, new[] { UniKey }));
        Assert.False(BoGo.KhongTinhGio("game.exe", new[] { UniKey }, new[] { UniKey }));
    }

    // ---- AppLocker

    [Fact]
    public void AppLocker_NgoaiLeDungDuongDan_KhongTheoTen()
    {
        var xml = AppLockerXml.Build(new AppLockerOptions { ChildSid = Con, AllowedApps = Trong, BoGo = new[] { UniKey, @"C:\x\*", "UniKeyNT.exe" } });
        var ngoaiLe = XDocument.Parse(xml).Descendants("Exceptions").Elements("FilePathCondition").Select(e => (string?)e.Attribute("Path")).ToList();
        Assert.Contains(UniKey, ngoaiLe);
        Assert.DoesNotContain(@"C:\x\*", ngoaiLe);
        Assert.DoesNotContain(ngoaiLe, p => p!.EndsWith(@"*\unikeynt.exe", StringComparison.OrdinalIgnoreCase) || p == "UniKeyNT.exe");
    }

    [Theory]
    [InlineData("windows", true)]
    [InlineData("roi", true)]
    [InlineData("loi", true)]
    [InlineData("khac", false)]
    [InlineData(null, false)]
    public void KetQua_HopLe(string? v, bool dung) => Assert.Equal(dung, KetQuaBoGo.HopLe(v));
}
