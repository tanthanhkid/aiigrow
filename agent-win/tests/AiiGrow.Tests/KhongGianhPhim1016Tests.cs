using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>
/// #1016 (BUG-03 máy test 05/12, Windows 11 + UniKey): bé gõ trên Chrome thì AiiGrow.Tray lên tiền cảnh mỗi 2–5 giây («AiiGrow» / «AiiGrow · Nộp bài viết» /
/// «WindowsFormsParkingWindow»); dịch vụ áp lại AppLocker + dọn đệm mỗi lần khởi động, Widgets.exe sập lặp lại.
/// </summary>
public class KhongGianhPhim1016Tests
{
    // ------------------------------------------------------------------ khay: không giành phím

    [Fact]
    public void CuaSoKhongGiuPhim_ActiveSapBiGo_BoActiveTruoc()
        => Assert.True(KhongGianhPhim.CanBoActive(cuaSoGiuPhim: false, activeTrongVung: true));   // bé ở Chrome / ở hộp «Nộp bài» lúc app dựng lại

    [Fact]
    public void CuaSoDangGiuPhim_HoacActiveNgoaiVung_DeWinFormsXuLy()
    {
        Assert.False(KhongGianhPhim.CanBoActive(cuaSoGiuPhim: true, activeTrongVung: true));    // bé đang dùng app: phím chuyển trong chính app
        Assert.False(KhongGianhPhim.CanBoActive(cuaSoGiuPhim: false, activeTrongVung: false));  // nút mục (ngoài vùng nội dung) không bị gỡ
    }

    [Fact]
    public void KhayTuBat_ChiKichHoatKhiTienCanhLaCuaKhay()
    {
        Assert.False(KhongGianhPhim.DuocKichHoat(tuDong: true, foregroundLaCuaMinh: false));   // nhiệm vụ mới tới lúc bé gõ ở Chrome
        Assert.True(KhongGianhPhim.DuocKichHoat(tuDong: true, foregroundLaCuaMinh: true));     // app đang ở tiền cảnh sẵn
        Assert.True(KhongGianhPhim.DuocKichHoat(tuDong: false, foregroundLaCuaMinh: false));   // bé bấm AiiGrow ở menu Start / biểu tượng khay
    }

    [Fact]
    public void TopMostKhongDoi_KhongGanLai()
    {
        // Form.TopMost không so giá trị cũ: gán là SetWindowPos không kèm SWP_NOACTIVATE ⇒ kích hoạt cửa sổ (nhịp 3 giây của khay)
        Assert.False(GiuTrenCung.CanDatTopMost(dangTopMost: false, muon: false));
        Assert.True(GiuTrenCung.CanDatTopMost(dangTopMost: true, muon: false));
    }

    [Fact]
    public void NguonKhay_MoiLanGanTopMostCuaAppDeuQuaCanDatTopMost()
    {
        var tep = Path.Combine(ThuMucAgentWin(), "src", "AiiGrow.Tray", "TrayContext.cs");
        var sai = File.ReadAllLines(tep).Select((d, i) => (d, i + 1))
            .Where(x => x.d.Contains("_app.TopMost =", StringComparison.Ordinal) && !x.d.Contains("CanDatTopMost", StringComparison.Ordinal))
            .Select(x => $"TrayContext.cs:{x.Item2}: {x.d.Trim()}").ToList();
        Assert.True(sai.Count == 0, "Gán _app.TopMost không qua GiuTrenCung.CanDatTopMost (kích hoạt app mỗi lần gán):\n" + string.Join("\n", sai));
    }

    private static string ThuMucAgentWin()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
            if (File.Exists(Path.Combine(d.FullName, "AiiGrow.sln"))) return d.FullName;
        throw new DirectoryNotFoundException("Không thấy agent-win/AiiGrow.sln từ " + AppContext.BaseDirectory);
    }

    // ------------------------------------------------------------------ dịch vụ: không ghi lại chính sách giống hệt

    private const string Sid = "S-1-5-21-1111111111-2222222222-3333333333-1001";

    private static string ChinhSachAiiGrow() => AppLockerXml.Merge(null, new AppLockerOptions { ChildSid = Sid, AllowedApps = new[] { "notepad.exe", "chrome.exe" } });

    /// <summary>Giả bản Get-AppLockerPolicy đọc lại: đảo thứ tự luật và thuộc tính, thêm Description="" cho luật thiếu, thêm nhóm rỗng NotConfigured, thụt dòng khác.</summary>
    private static string NhuWindowsDocLai(string xml)
    {
        var d = System.Xml.Linq.XDocument.Parse(xml);
        foreach (var c in d.Root!.Elements("RuleCollection").ToList())
        {
            var luat = c.Elements().Reverse().ToList();
            foreach (var l in luat)
            {
                if (l.Attribute("Description") == null) l.SetAttributeValue("Description", "");
                var thuocTinh = l.Attributes().Reverse().ToList();
                l.RemoveAttributes();
                l.Add(thuocTinh);
            }
            c.RemoveNodes();
            c.Add(luat);
        }
        foreach (var t in new[] { "Dll", "Msi", "Script" })
            if (!d.Root.Elements("RuleCollection").Any(c => (string?)c.Attribute("Type") == t))
                d.Root.Add(new System.Xml.Linq.XElement("RuleCollection", new System.Xml.Linq.XAttribute("Type", t), new System.Xml.Linq.XAttribute("EnforcementMode", "NotConfigured")));
        return d.ToString(System.Xml.Linq.SaveOptions.DisableFormatting) + "\r\n";
    }

    [Fact]
    public void DichVuKhoiDongLai_ChinhSachDaDung_KhongGhiLai()
    {
        var daAp = ChinhSachAiiGrow();
        var docLai = NhuWindowsDocLai(daAp);
        // lần khởi động sau: Merge(chính sách đọc lại, cùng tuỳ chọn) ⇒ giống nghĩa với chính sách đang có ⇒ không Set-AppLockerPolicy
        var tinhLai = AppLockerXml.Merge(docLai, new AppLockerOptions { ChildSid = Sid, AllowedApps = new[] { "chrome.exe", "notepad.exe" } });
        Assert.True(AppLockerXml.CungChinhSach(docLai, tinhLai));
        Assert.True(AppLockerXml.CungChinhSach(daAp, docLai));
    }

    [Fact]
    public void LuatDoiThat_VanGhi()
    {
        var cu = NhuWindowsDocLai(ChinhSachAiiGrow());
        var moi = AppLockerXml.Merge(cu, new AppLockerOptions { ChildSid = Sid, AllowedApps = new[] { "notepad.exe", "chrome.exe", "mspaint.exe" } });
        Assert.False(AppLockerXml.CungChinhSach(cu, moi));                                          // thêm app
        Assert.False(AppLockerXml.CungChinhSach(cu, AppLockerXml.RemoveOurs(cu)));                  // về Giám sát: gỡ luật
        Assert.False(AppLockerXml.CungChinhSach(cu, cu.Replace("EnforcementMode=\"Enabled\"", "EnforcementMode=\"AuditOnly\"")));   // đổi chế độ nhóm
    }

    [Fact]
    public void KhongCoLuatAiiGrowDeGo_RemoveOursGiongHet()
    {
        const string rong = "<AppLockerPolicy Version=\"1\"><RuleCollection Type=\"Appx\" EnforcementMode=\"NotConfigured\" /><RuleCollection Type=\"Exe\" EnforcementMode=\"NotConfigured\" /></AppLockerPolicy>";
        Assert.True(AppLockerXml.CungChinhSach(rong, AppLockerXml.RemoveOurs(rong)));
    }

    [Fact]
    public void GiaTriChuaKyTuGhep_KhongTrungNhau()
    {
        const string a = "<AppLockerPolicy Version=\"1\"><RuleCollection Type=\"Exe\" EnforcementMode=\"Enabled\"><FilePathRule Id=\"1\" Name=\"a,Path=b\" /></RuleCollection></AppLockerPolicy>";
        const string b = "<AppLockerPolicy Version=\"1\"><RuleCollection Type=\"Exe\" EnforcementMode=\"Enabled\"><FilePathRule Id=\"1\" Name=\"a\" Path=\"b\" /></RuleCollection></AppLockerPolicy>";
        Assert.False(AppLockerXml.CungChinhSach(a, b));
    }

    [Fact]
    public void BomVaXuongDongDau_VanDocDuoc()
    {
        var x = ChinhSachAiiGrow();
        Assert.True(AppLockerXml.CungChinhSach("\uFEFF\r\n" + x, x));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("không phải xml")]
    [InlineData("<Khac />")]
    public void KhongDocDuoc_CoiLaKhac(string? xml)
    {
        Assert.False(AppLockerXml.CungChinhSach(xml, ChinhSachAiiGrow()));
        Assert.False(AppLockerXml.CungChinhSach(xml, xml));
    }

    // ------------------------------------------------------------------ dịch vụ: dọn đệm AppLocker không lặp

    private static readonly DateTimeOffset Bay = new(2026, 12, 5, 9, 0, 0, TimeSpan.FromHours(7));

    [Fact]
    public void ChuaDonBaoGio_DuocDon() => Assert.True(AppLockerDem.NenDon(null, Bay));

    [Fact]
    public void VuaDonTrong24Gio_KhongDonLai()
    {
        Assert.False(AppLockerDem.NenDon(Bay.AddMinutes(-3), Bay));     // dịch vụ khởi động lại vài phút sau
        Assert.False(AppLockerDem.NenDon(Bay.AddHours(-23), Bay));
    }

    [Fact]
    public void Qua24Gio_HoacDongHoBiChinh_DuocDonLai()
    {
        Assert.True(AppLockerDem.NenDon(Bay.AddHours(-24), Bay));
        Assert.True(AppLockerDem.NenDon(Bay.AddDays(3), Bay));          // đồng hồ máy bị chỉnh lùi xa
    }
}
