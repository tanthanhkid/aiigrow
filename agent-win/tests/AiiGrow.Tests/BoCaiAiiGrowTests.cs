using System.Xml.Linq;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#777: bộ cài AiiGrow luôn chạy được ở tài khoản của bé, nhưng CHỈ khi đúng tên VÀ đúng băm / chữ ký ghim — không mở sang tệp khác.</summary>
public class BoCaiAiiGrowTests
{
    private static readonly string Tin = new('a', 64);
    private static readonly string[] Bam = { Tin };

    [Theory]
    [InlineData(@"C:\Users\con\Downloads\AiiGrow-Setup.exe")]
    [InlineData(@"C:\Users\con\Downloads\aiigrow-setup.exe")]
    [InlineData(@"C:\Program Files\AiiGrow\AiiGrow.Setup.exe")]
    [InlineData(@"C:\Users\con\Downloads\AiiGrow-Setup (1).exe")]       // trình duyệt tải lần hai
    [InlineData(@"C:\Users\con\Downloads\AiiGrow-Setup(2).exe")]
    [InlineData(@"C:\ProgramData\AiiGrow\cap-nhat\AiiGrow-Setup-0.2.44.exe")]   // bộ cập nhật đặt tên theo bản
    public void TenBoCai_DungBam_DuocChay(string duong) =>
        Assert.True(BoCaiAiiGrow.ChoChay(duong, Bam, _ => Tin.ToUpperInvariant()));

    [Fact] public void DungTenSaiBam_KhongDuocChay() =>
        Assert.False(BoCaiAiiGrow.ChoChay(@"C:\Users\con\Downloads\AiiGrow-Setup.exe", Bam, _ => new string('b', 64)));

    [Fact] public void DungBamSaiTen_KhongDuocChay() =>
        Assert.False(BoCaiAiiGrow.ChoChay(@"C:\Users\con\Downloads\game.exe", Bam, _ => Tin));

    [Theory]
    [InlineData(@"C:\Users\con\Downloads\AiiGrow-Setup-copy.exe")]
    [InlineData(@"C:\Users\con\Downloads\AiiGrow.Tray.exe")]
    [InlineData(@"C:\Users\con\Downloads\xAiiGrow-Setup.exe")]
    [InlineData(@"C:\Users\con\Downloads\AiiGrow-Setup (1).exe.exe")]
    [InlineData(@"C:\Users\con\Downloads\AiiGrow-Setup-game.exe")]
    [InlineData("")]
    public void TenGanGiong_KhongDuocChay(string duong) =>
        Assert.False(BoCaiAiiGrow.ChoChay(duong, Bam, _ => Tin));

    [Fact] public void KhongDocDuocBam_KhongDuocChay() =>
        Assert.False(BoCaiAiiGrow.ChoChay(@"C:\x\AiiGrow-Setup.exe", Bam, _ => null));

    [Fact] public void BamLoi_KhongDuocChay_KhongNem() =>
        Assert.False(BoCaiAiiGrow.ChoChay(@"C:\x\AiiGrow-Setup.exe", Bam, _ => throw new IOException()));

    [Fact] public void ChuKyGhimHopLe_DuocChayDuBamLa() =>
        Assert.True(BoCaiAiiGrow.ChoChay(@"C:\x\AiiGrow-Setup.exe", Bam, _ => "c", _ => true));

    [Fact] public void ChuKyKhongHopLe_KhongDuocChay() =>
        Assert.False(BoCaiAiiGrow.ChoChay(@"C:\x\AiiGrow-Setup.exe", Bam, _ => "c", _ => false));

    [Fact] public void TapBamTrong_ChiConChuKy() =>
        Assert.False(BoCaiAiiGrow.ChoChay(@"C:\x\AiiGrow-Setup.exe", Array.Empty<string>(), _ => Tin));

    [Fact] public void GhiNhanBam_ChiNhanSha256()
    {
        BoCaiAiiGrow.GhiNhanBam("khong-phai-bam");
        BoCaiAiiGrow.GhiNhanBam(null);
        var ok = new string('c', 64);
        BoCaiAiiGrow.GhiNhanBam(ok.ToUpperInvariant());
        Assert.Contains(ok, BoCaiAiiGrow.BamTinCay);
        Assert.DoesNotContain("khong-phai-bam", BoCaiAiiGrow.BamTinCay);
        Assert.True(BoCaiAiiGrow.ChoChay(@"C:\x\AiiGrow-Setup.exe", _ => ok));
    }

    // ----- AppLocker: ngoại lệ băm ở luật «Chỉ app học» -----
    private static readonly string Hex = "0x" + new string('A', 64);

    private static List<XElement> NgoaiLeHash(string xml) =>
        XDocument.Parse(xml).Descendants("FilePathRule").Single(r => (string?)r.Attribute("Action") == "Deny")
            .Element("Exceptions")!.Elements("FileHashCondition").ToList();

    [Fact] public void AppLocker_BoCaiBam_ThanhNgoaiLeCuaLuatChan()
    {
        var xml = AppLockerXml.Merge(null, new AppLockerOptions { ChildSid = "S-1-5-21-1-2-3-1001", BoCaiBam = new[] { (Hex, 1234L, "AiiGrow.Setup.exe") } });
        var h = Assert.Single(NgoaiLeHash(xml)).Element("FileHash")!;
        Assert.Equal(Hex, (string?)h.Attribute("Data"));
        Assert.Equal("1234", (string?)h.Attribute("SourceFileLength"));
    }

    [Fact] public void AppLocker_KhongBoCaiBam_KhongCoNgoaiLeBam()
    {
        var xml = AppLockerXml.Merge(null, new AppLockerOptions { ChildSid = "S-1-5-21-1-2-3-1001" });
        Assert.Empty(XDocument.Parse(xml).Descendants("FileHashCondition"));
    }

    [Theory]
    [InlineData("khong-phai-bam", 10L)]
    [InlineData("0xABC", 10L)]
    public void AppLocker_BamSaiDang_BoQua(string data, long len)
    {
        var xml = AppLockerXml.Merge(null, new AppLockerOptions { ChildSid = "S-1-5-21-1-2-3-1001", BoCaiBam = new[] { (data, len, "x.exe") } });
        Assert.Empty(XDocument.Parse(xml).Descendants("FileHashCondition"));
    }

    [Fact] public void AppLocker_DoDaiKhong_BoQua()
    {
        var xml = AppLockerXml.Merge(null, new AppLockerOptions { ChildSid = "S-1-5-21-1-2-3-1001", BoCaiBam = new[] { (Hex, 0L, "x.exe") } });
        Assert.Empty(XDocument.Parse(xml).Descendants("FileHashCondition"));
    }

    [Fact] public void AppLocker_MergeChanApp_GiuBoCaiBam()
    {
        var hoc = new AppLockerOptions { ChildSid = "S-1-5-21-1-2-3-1001", BoCaiBam = new[] { (Hex, 99L, "AiiGrow.Setup.exe") } };
        var xml = AppLockerXml.MergeChanApp(null, new[] { "S-1-5-21-1-2-3-1001" }, Array.Empty<LuatChanApp>(), hoc);
        Assert.Single(XDocument.Parse(xml).Descendants("FileHashCondition"));
    }
}

public class NhanBanTests
{
    [Fact] public void TepMoiHon_GhiBanDangChayVaBanSapChay() => Assert.Equal("0.2.42 · đang chuyển sang 0.2.43", NhanBan.Chon(new Version(0, 2, 42), new Version(0, 2, 43)));
    [Fact] public void TepBangHoacCu_NhanTheoDangChay()
    {
        Assert.Equal("0.2.42", NhanBan.Chon(new Version(0, 2, 42), new Version(0, 2, 42)));
        Assert.Equal("0.2.42", NhanBan.Chon(new Version(0, 2, 42), new Version(0, 2, 40)));
    }
    [Fact] public void KhongDocDuocTep_NhanTheoDangChay() => Assert.Equal("0.2.42", NhanBan.Chon(new Version(0, 2, 42), null));
    [Fact] public void DocTep_TepVang_Null() => Assert.Null(NhanBan.DocTep(@"Z:\khong-co\AiiGrow.Tray.exe"));
}
