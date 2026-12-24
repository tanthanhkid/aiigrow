using System.ComponentModel;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1412: nút «Mở …» / bóng «Ba Mẹ đã cho» chỉ hiện khi quyền vừa duyệt đã áp xong trên máy.</summary>
public class QuyenHieuLuc1412Tests
{
    private static readonly DateTimeOffset T0 = new(2026, 12, 24, 9, 0, 0, TimeSpan.FromHours(7));
    private const string Con = "S-1-5-21-1-2-3-1001", Khac = "S-1-5-21-1-2-3-1002";

    private static AnhLuatApp AnhApp(string[] daDuyet, bool daAp = true, bool chanThat = true, bool theoDs = true) => new(chanThat, theoDs, daAp, daDuyet);
    private static AnhLuatWeb AnhWeb(string[] cho, string[]? chan = null, string? cheDo = WebPolicy.ChiChoPhep, string[]? daAp = null, string[]? tep = null, bool loi = false) =>
        new(cheDo, chan ?? Array.Empty<string>(), cho, tep ?? Array.Empty<string>(), new[] { Con }, daAp ?? new[] { Con }, loi);

    [Fact]
    public void App_ChiCoHieuLuc_KhiLuatChuaMucDoDaApXong()
    {
        Assert.False(QuyenHieuLuc.App(null, "roblox.exe"));                                             // chưa áp lần nào
        Assert.False(QuyenHieuLuc.App(AnhApp(new[] { "zoom.exe" }), "roblox.exe"));                     // luật cũ
        Assert.False(QuyenHieuLuc.App(AnhApp(new[] { "roblox.exe" }, daAp: false), "roblox.exe"));      // luật mới nhưng AppLocker ghi lỗi
        Assert.True(QuyenHieuLuc.App(AnhApp(new[] { "roblox.exe" }), "Roblox.EXE"));
        Assert.False(QuyenHieuLuc.App(AnhApp(new[] { "roblox.exe" }), ""));
    }

    [Fact]
    public void App_KhongTheoDanhSach_CoNgay_LoiXinTheoTen_KhopTenHienThi()
    {
        Assert.True(QuyenHieuLuc.App(AnhApp(Array.Empty<string>(), chanThat: false), "roblox.exe"));
        Assert.True(QuyenHieuLuc.App(AnhApp(Array.Empty<string>(), theoDs: false), "roblox.exe"));
        var ten = new Dictionary<string, string> { ["robloxplayerbeta.exe"] = "Roblox" };
        Assert.True(QuyenHieuLuc.App(AnhApp(new[] { "robloxplayerbeta.exe" }), "Roblox", ten));
        Assert.False(QuyenHieuLuc.App(AnhApp(new[] { "robloxplayerbeta.exe" }), "Roblox"));
    }

    [Fact]
    public void Web_CanDungTaiKhoanDaAp()
    {
        Assert.False(QuyenHieuLuc.Web(null, "scratch.mit.edu", Con));
        Assert.False(QuyenHieuLuc.Web(AnhWeb(new[] { "khac.vn" }), "scratch.mit.edu", Con));
        Assert.True(QuyenHieuLuc.Web(AnhWeb(new[] { "mit.edu" }), "scratch.mit.edu", Con));
        Assert.False(QuyenHieuLuc.Web(AnhWeb(new[] { "mit.edu" }, daAp: Array.Empty<string>()), "mit.edu", Con));   // hive của Con ghi lỗi
        Assert.False(QuyenHieuLuc.Web(AnhWeb(new[] { "mit.edu" }, daAp: Array.Empty<string>()), "mit.edu", null));
        Assert.True(QuyenHieuLuc.Web(AnhWeb(new[] { "mit.edu" }), "mit.edu", null));
        Assert.True(QuyenHieuLuc.Web(AnhWeb(Array.Empty<string>()), "mit.edu", Khac));                               // không phải tài khoản bị lọc
    }

    [Fact]
    public void Web_ChoTrangCon_KhongTinhLaDaChoTrangCha()
    {
        Assert.False(QuyenHieuLuc.Web(AnhWeb(new[] { "accounts.google.com" }), "google.com", Con));
        Assert.False(QuyenHieuLuc.Web(AnhWeb(new[] { "google.com" }, chan: new[] { "mail.google.com" }), "mail.google.com", Con));
        Assert.True(QuyenHieuLuc.Web(AnhWeb(new[] { "mail.google.com" }, chan: new[] { "google.com" }), "mail.google.com", Con));
    }

    [Fact]
    public void Web_MoHet_VaTinhPhutHetSao_VaGoLuat()
    {
        Assert.True(QuyenHieuLuc.Web(AnhWeb(Array.Empty<string>(), cheDo: WebPolicy.Mo), "youtube.com", Con));
        var hetSao = AnhWeb(Array.Empty<string>(), chan: new[] { "youtube.com" });
        Assert.False(QuyenHieuLuc.Web(hetSao, "youtube.com", Con, AnhApp(new[] { "zoom.exe" })));   // chưa duyệt ⇒ vẫn chặn
        Assert.True(QuyenHieuLuc.Web(hetSao, "youtube.com", Con, AnhApp(new[] { "youtube.com" })));  // đã thêm «Tính phút», chỉ là hết sao
        Assert.True(QuyenHieuLuc.Web(AnhWeb(Array.Empty<string>(), cheDo: null), "youtube.com", Con));
        Assert.False(QuyenHieuLuc.Web(AnhWeb(Array.Empty<string>(), cheDo: null, loi: true), "youtube.com", Con));   // gỡ chưa xong
    }

    [Fact]
    public void Tep_TheoUrl_HoacTen()
    {
        var w = AnhWeb(Array.Empty<string>(), tep: new[] { "file:///C:/Users/be/Downloads/bai.html" });
        Assert.True(QuyenHieuLuc.Tep(w, "file:///C:/Users/be/Downloads/bai.html", Con));
        Assert.True(QuyenHieuLuc.Tep(w, "bai.html", Con));
        Assert.False(QuyenHieuLuc.Tep(w, "khac.html", Con));
        Assert.False(QuyenHieuLuc.Tep(null, "bai.html", Con));
    }

    [Theory]
    [InlineData("scratch.mit.edu", null, "web")]
    [InlineData("roblox.exe", null, "app")]
    [InlineData("Minecraft", null, "app")]
    [InlineData("microsoft.minecraftuwp", null, "app")]   // gói Store đã cài
    [InlineData("file:///C:/bai.html", null, "tep")]
    [InlineData("bai.html", "tep", "tep")]
    [InlineData("scratch.mit.edu", "web", "web")]
    public void Loai_DoanDung(string muc, string? kieu, string doi) =>
        Assert.Equal(doi, QuyenHieuLuc.Loai(muc, kieu, new Dictionary<string, string> { ["Microsoft.MinecraftUWP"] = "Minecraft" }));

    [Fact]
    public void Cho_KhongBaoGioCoiHetGioLaDaMo()
    {
        Assert.Equal(ChoQuyen.Buoc.Xong, ChoQuyen.Xet(TinhTrangQuyen.Co, T0, 0, T0));                             // có hiệu lực ⇒ hiện ngay, không chờ thêm
        Assert.Equal(ChoQuyen.Buoc.Cho, ChoQuyen.Xet(TinhTrangQuyen.ChuaAp, T0, 0, T0.AddSeconds(59)));
        Assert.Equal(ChoQuyen.Buoc.BaoCham, ChoQuyen.Xet(TinhTrangQuyen.ChuaAp, T0, 0, T0.AddSeconds(60)));
        Assert.Equal(ChoQuyen.Buoc.BaoCham, ChoQuyen.Xet(TinhTrangQuyen.ChoTrinhDuyet, T0, 0, T0.AddHours(2)));   // lâu mấy cũng không thành «Xong»
        Assert.Equal(ChoQuyen.Buoc.Xong, ChoQuyen.Xet(TinhTrangQuyen.Co, T0, 0, T0.AddHours(2)));                 // áp được muộn ⇒ vẫn báo
    }

    [Fact]
    public void Cho_MoTam_HetGioTruocKhiApDuoc()
    {
        Assert.Equal(ChoQuyen.Buoc.BaoCham, ChoQuyen.Xet(TinhTrangQuyen.ChuaAp, T0, 5, T0.AddMinutes(4)));
        Assert.Equal(ChoQuyen.Buoc.HetMo, ChoQuyen.Xet(TinhTrangQuyen.ChuaAp, T0, 5, T0.AddMinutes(5)));
    }

    [Fact]
    public void Loai_TenHienThiCoDauCham_LaApp_TruKhiDaBietLaWeb()
    {
        var ten = new Dictionary<string, string> { ["paintdotnet.exe"] = "Paint.NET" };
        Assert.Equal("app", QuyenHieuLuc.Loai("Paint.NET", null, ten));
        Assert.Equal("web", QuyenHieuLuc.Loai("Paint.NET", "web", ten));
    }

    [Fact]
    public void DaHetMoTam_TheoGioMayChu()
    {
        var s = new RequestStatus { Status = "dong_y", KetQua = "mo_tam", MoTam = new MoTamYc { Den = T0, Phut = 30 } };
        Assert.False(ChoQuyen.DaHetMoTam(s, T0.AddSeconds(-1)));
        Assert.True(ChoQuyen.DaHetMoTam(s, T0));
        Assert.False(ChoQuyen.DaHetMoTam(new RequestStatus { Status = "dong_y", KetQua = "da_them" }, T0));
        Assert.False(ChoQuyen.DaHetMoTam(null, T0));
    }

    [Fact]
    public void HoiThua_ChiGianNhipSauMuoiPhut()
    {
        Assert.False(ChoQuyen.HoiThua(T0, T0.AddMinutes(9), T0.AddMinutes(10)));    // 10 phút đầu: mỗi nhịp đều hỏi
        Assert.True(ChoQuyen.HoiThua(T0, T0.AddMinutes(10), T0.AddMinutes(11)));
        Assert.False(ChoQuyen.HoiThua(T0, T0.AddMinutes(10), T0.AddMinutes(15)));   // đủ 5 phút ⇒ hỏi lại, không bỏ hẳn
    }

    [Fact]
    public void DocTin_ChiTinDaCho()
    {
        static HvTin Tin(string loai, string tieu) => new() { Id = "1", Loai = loai, Tieu = tieu };
        Assert.Equal(("roblox.exe", false, 0), ChoQuyen.DocTin(Tin("dong_y_yeu_cau", "Mẹ Lan đã thêm roblox.exe")));
        Assert.Equal(("youtube.com", false, 30), ChoQuyen.DocTin(Tin("dong_y_yeu_cau", "Mẹ Lan cho mở youtube.com 30 phút")));
        Assert.Equal(("bai.html", true, 0), ChoQuyen.DocTin(Tin("dong_y_yeu_cau", "Ba Mẹ cho mở tệp bai.html")));
        Assert.Null(ChoQuyen.DocTin(Tin("bo_qua_yeu_cau", "Mẹ Lan chưa thêm Roblox lúc này")));
        Assert.Null(ChoQuyen.DocTin(Tin("dong_y_yeu_cau", "Tin khác")));
    }

    [Fact]
    public async Task MoThuLai_ChiThuLaiKhiBiChinhSachChan_CoTran()
    {
        int lan = 0, nghi = 0;
        Task Nghi(TimeSpan _) { nghi++; return Task.CompletedTask; }
        await MoThuLai.ChayAsync(() => { if (++lan < 3) throw new Win32Exception(MoThuLai.BiChinhSachChan); }, Nghi);
        Assert.Equal((3, 2), (lan, nghi));

        lan = nghi = 0;
        await Assert.ThrowsAsync<Win32Exception>(() => MoThuLai.ChayAsync(() => { lan++; throw new Win32Exception(2); }, Nghi));   // không tìm thấy tệp ⇒ không lặp
        Assert.Equal((1, 0), (lan, nghi));

        lan = nghi = 0;
        await Assert.ThrowsAsync<Win32Exception>(() => MoThuLai.ChayAsync(() => { lan++; throw new Win32Exception(MoThuLai.BiChinhSachChan); }, Nghi));
        Assert.Equal(MoThuLai.SoLan, lan);
    }
}
