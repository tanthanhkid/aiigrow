using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#963: máy Con — mỗi app một hộp, hộp cũ tự đóng khi trạng thái đổi, tin kết quả cũ không bật lại hộp, hộp chờ quà theo đúng phiếu.</summary>
public class HopMotAppTests
{
    private static readonly DateTimeOffset Mo = new(2026, 12, 4, 15, 0, 0, TimeSpan.FromHours(7));

    [Fact]
    public void Khoa_ChuThuongBoExe()
    {
        Assert.Equal("mspaint", HopMotApp.Khoa(" MSPaint.EXE "));
        Assert.Equal(HopMotApp.Khoa("mspaint.exe"), HopMotApp.Khoa("mspaint"));
        Assert.Equal("y8.com", HopMotApp.Khoa("Y8.com"));
        Assert.Equal("", HopMotApp.Khoa(null));
    }

    [Fact]
    public void TrongDs_AppVaWeb()
    {
        var khong = new[] { "mspaint.exe" };
        var tinh = new[] { "RobloxPlayerBeta.exe" };
        Assert.True(HopMotApp.TrongDs("MSPaint.exe", false, khong, tinh));
        Assert.True(HopMotApp.TrongDs("robloxplayerbeta.exe", false, khong, tinh));
        Assert.False(HopMotApp.TrongDs("powershell.exe", false, khong, tinh));
        Assert.False(HopMotApp.TrongDs("", false, khong, tinh));
        Assert.True(HopMotApp.TrongDs("y8.com", true, null, null, new[] { "y8.com" }));
        Assert.False(HopMotApp.TrongDs("y8.com", true, null, null, new[] { "poki.com" }));
        Assert.False(HopMotApp.TrongDs("mail.google.com", true, null, null, new[] { "google.com" }, new[] { "mail.google.com" }), "mục chặn cụ thể hơn thắng");
    }

    [Fact]
    public void DaThem_BaMeBoApp_HopTuDong()
    {
        // Nghi 04/12: Ba Mẹ thêm Paint rồi bỏ ⇒ hộp «đã thêm · Mở Paint» không còn nút mở app đã bị bỏ
        var t = new TheoDoiHopApp(Mo);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.DaThem, t, trongDs: true, khongChan: false, Mo.AddSeconds(3)));
        Assert.False(HopMotApp.ConDung(LoaiHopApp.DaThem, t, trongDs: false, khongChan: false, Mo.AddSeconds(6)));
    }

    [Fact]
    public void DaThem_LuatChuaVe_ChoDongBoRoiMoiDong()
    {
        // kết quả về trước luật mới (đồng bộ vài giây sau) ⇒ không đóng vội; quá hạn chờ mà app vẫn không có trong danh sách ⇒ đóng
        var t = new TheoDoiHopApp(Mo);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.DaThem, t, false, false, Mo.AddSeconds(3)));
        Assert.True(HopMotApp.ConDung(LoaiHopApp.DaThem, t, false, false, Mo.AddSeconds(30)));
        Assert.False(HopMotApp.ConDung(LoaiHopApp.DaThem, t, false, false, Mo + HopMotApp.ChoDongBo));
        // «Mở hết» / về Giám sát: app mở được ⇒ hộp «đã thêm» vẫn đúng
        Assert.True(HopMotApp.ConDung(LoaiHopApp.DaThem, new TheoDoiHopApp(Mo), false, true, Mo.AddMinutes(5)));
    }

    [Fact]
    public void ChoRoiSangDaThem_ChoDongBoTinhTuLucDoiLoai()
    {
        // hộp mở lúc Mo đang chờ Ba Mẹ; 3 phút sau Ba Mẹ duyệt ⇒ hộp sang «đã thêm», luật mới chưa về: chưa được đóng ngay
        var t = HopMotApp.TheoDoi(null, LoaiHopApp.Cho, "mspaint.exe", Mo, Mo.AddSeconds(3));
        Assert.True(HopMotApp.ConDung(LoaiHopApp.Cho, t, false, false, Mo.AddSeconds(3)));
        var doi = Mo.AddMinutes(3);
        t = HopMotApp.TheoDoi(t, LoaiHopApp.DaThem, "mspaint.exe", Mo, doi);
        Assert.Equal(doi, t.Mo);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.DaThem, t, false, false, doi.AddSeconds(3)));
        Assert.True(HopMotApp.ConDung(LoaiHopApp.DaThem, t, false, false, doi.AddSeconds(30)));
        Assert.False(HopMotApp.ConDung(LoaiHopApp.DaThem, t, false, false, doi + HopMotApp.ChoDongBo));
    }

    [Fact]
    public void TheoDoi_CungLoaiCungApp_GiuBanCu_DoiAppThiBanMoi()
    {
        var t = HopMotApp.TheoDoi(null, LoaiHopApp.DaThem, "mspaint.exe", Mo, Mo);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.DaThem, t, true, false, Mo.AddSeconds(3)));
        Assert.Same(t, HopMotApp.TheoDoi(t, LoaiHopApp.DaThem, "MSPaint", Mo, Mo.AddSeconds(6)));
        // hộp chọn đổi sang app khác: cờ «đã thấy trong danh sách» của Paint không dính sang PowerShell
        var moi = HopMotApp.TheoDoi(t, LoaiHopApp.DaThem, "powershell.exe", Mo, Mo.AddSeconds(9));
        Assert.NotSame(t, moi);
        Assert.False(moi.DaThayTrongDs);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.DaThem, moi, false, false, Mo.AddSeconds(12)));
    }

    [Fact]
    public void ChanSangChuaThem_CungApp_GiuTrangThaiLucMo()
    {
        // hộp chặn mở khi Paint chưa có trong danh sách; Ba Mẹ từ chối rồi thêm ngay trước khi khay kịp thấy loại «chưa thêm» ⇒ hộp vẫn đóng
        var t = HopMotApp.TheoDoi(null, LoaiHopApp.Chan, "mspaint.exe", Mo, Mo);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.Chan, t, false, false, Mo.AddSeconds(3)));
        t = HopMotApp.TheoDoi(t, LoaiHopApp.ChuaThem, "mspaint.exe", Mo, Mo.AddSeconds(6));
        Assert.False(HopMotApp.ConDung(LoaiHopApp.ChuaThem, t, true, false, Mo.AddSeconds(6)));
    }

    [Fact]
    public void ChuaThem_BaMeThemSauDo_HopTuDong()
    {
        var t = new TheoDoiHopApp(Mo);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.ChuaThem, t, false, false, Mo));
        Assert.False(HopMotApp.ConDung(LoaiHopApp.ChuaThem, t, true, false, Mo.AddSeconds(3)));
        var c = new TheoDoiHopApp(Mo);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.Chan, c, false, false, Mo));
        Assert.False(HopMotApp.ConDung(LoaiHopApp.Chan, c, true, false, Mo.AddSeconds(3)));
    }

    [Fact]
    public void Chan_AppVonCoTrongDs_KhongDong()
    {
        // app đã có trong danh sách mà vẫn bị đóng (lý do khác) ⇒ hộp chặn không bị đóng ngang
        var t = new TheoDoiHopApp(Mo);
        Assert.True(HopMotApp.ConDung(LoaiHopApp.Chan, t, true, false, Mo));
        Assert.True(HopMotApp.ConDung(LoaiHopApp.Chan, t, true, false, Mo.AddSeconds(3)));
    }

    [Fact]
    public void KhongChan_HopChuaThemHetNghia()
    {
        Assert.False(HopMotApp.ConDung(LoaiHopApp.ChuaThem, new TheoDoiHopApp(Mo), false, true, Mo));
        Assert.False(HopMotApp.ConDung(LoaiHopApp.Chan, new TheoDoiHopApp(Mo), false, true, Mo));
    }

    [Fact]
    public void ChoVaMoTamVaKhac_Giu()
    {
        foreach (var l in new[] { LoaiHopApp.Cho, LoaiHopApp.MoTam, LoaiHopApp.Khac })
        {
            var t = new TheoDoiHopApp(Mo);
            Assert.True(HopMotApp.ConDung(l, t, true, false, Mo));
            Assert.True(HopMotApp.ConDung(l, t, false, false, Mo.AddMinutes(5)));
            Assert.True(HopMotApp.ConDung(l, t, false, true, Mo.AddMinutes(5)));
        }
    }

    [Fact]
    public void HopThua_MoiAppMotHop_GiuHopMoiNhat()
    {
        // Nghi 04/12: 3 hộp PowerShell + 2 hộp Paint chồng nhau ⇒ mỗi app còn 1 (hộp mới nhất)
        var ds = new (string Hop, string? Muc, DateTimeOffset Luc)[]
        {
            ("ps1", "powershell.exe", Mo),
            ("ps2", "PowerShell.exe", Mo.AddSeconds(5)),
            ("ps3", "powershell", Mo.AddSeconds(9)),
            ("paint1", "mspaint.exe", Mo.AddSeconds(1)),
            ("paint2", "mspaint.exe", Mo.AddSeconds(2)),
            ("chon", null, Mo.AddSeconds(20)),
            ("web", "y8.com", Mo),
        };
        var thua = HopMotApp.HopThua(ds);
        Assert.Equal(new[] { "paint1", "ps1", "ps2" }, thua.OrderBy(x => x).ToArray());
        Assert.Empty(HopMotApp.HopThua(new (string, string?, DateTimeOffset)[] { ("a", "", Mo), ("b", "", Mo) }));
    }

    [Fact]
    public void TinCu_KhongBatLaiHop()
    {
        var bay = Mo.AddHours(3);   // máy ngủ 3 tiếng, khay hỏi bù tin
        Assert.True(HopMotApp.TinCu(Mo, bay));
        Assert.False(HopMotApp.TinCu(bay.AddMinutes(-2), bay));
        Assert.False(HopMotApp.TinCu(null, bay));
    }

    [Fact]
    public void XongQuaCho_TheoPhieu_PhieuKhacCungTenKhongDong()
    {
        // Ba Mẹ huỷ một lần «Phát quà» (phiếu p1) trong lúc bé đang chờ trao phiếu p2 cùng tên quà ⇒ hộp chờ của p2 giữ nguyên
        var huyPhat = new HvTin { Id = "e1", Loai = "huy_qua", Tieu = "Ba Mẹ đã huỷ quà · đã hoàn 100 sao", Noi = "«Đi ăn kem»", Phieu = "p1" };
        var traoP1 = new HvTin { Id = "e2", Loai = "xac_nhan_qua", Tieu = "Ba Mẹ đã trao quà!", Noi = "Đi ăn kem", Phieu = "p1" };
        Assert.False(HocVienView.XongQuaCho(new[] { huyPhat }, "Đi ăn kem", "p2"));
        Assert.False(HocVienView.XongQuaCho(new[] { traoP1 }, "Đi ăn kem", "p2"));
        var tuChoiP2 = new HvTin { Id = "e3", Loai = "huy_qua", Tieu = "Ba Mẹ đã từ chối · đã hoàn 100 sao", Noi = "«Đi ăn kem»", Phieu = "p2" };
        Assert.True(HocVienView.XongQuaCho(new[] { huyPhat, tuChoiP2 }, "Đi ăn kem", "p2"));
        Assert.True(HocVienView.XongQuaCho(new[] { new HvTin { Id = "e4", Loai = "xac_nhan_qua", Noi = "Đi ăn kem", Phieu = "p2" } }, "Đi ăn kem", "p2"));
    }

    [Fact]
    public void XongQuaCho_MayChuCu_SoTenTruHuyPhat()
    {
        // máy chủ cũ (tin không có phiếu): so tên như trước — riêng «Ba Mẹ đã huỷ quà» (huỷ lần Phát quà, phiếu đã trao) không đóng hộp đang chờ
        var huyPhat = new HvTin { Id = "e1", Loai = "huy_qua", Tieu = "Ba Mẹ đã huỷ quà · đã hoàn 100 sao", Noi = "«Đi ăn kem»" };
        var tuChoi = new HvTin { Id = "e2", Loai = "huy_qua", Tieu = "Ba Mẹ đã từ chối · đã hoàn 100 sao", Noi = "«Đi ăn kem»" };
        Assert.False(HocVienView.XongQuaCho(new[] { huyPhat }, "Đi ăn kem", "p2"));
        Assert.False(HocVienView.XongQuaCho(new[] { huyPhat }, "Đi ăn kem"));
        Assert.True(HocVienView.XongQuaCho(new[] { tuChoi }, "Đi ăn kem", "p2"));
        // hộp chưa biết phiếu (đang gửi) mà tin có phiếu ⇒ so tên
        Assert.True(HocVienView.XongQuaCho(new[] { new HvTin { Id = "e3", Loai = "xac_nhan_qua", Noi = "Đi ăn kem", Phieu = "p9" } }, "Đi ăn kem"));
    }

    [Fact]
    public void HvTin_DocPhieuTuJson()
    {
        var ds = System.Text.Json.JsonSerializer.Deserialize<HvTinDs>(
            """{"ds":[{"id":"e1","loai":"huy_qua","tieu":"Ba Mẹ đã từ chối","noi":"«Kem»","phieu":"p1"},{"id":"e2","loai":"xac_nhan_qua","tieu":"x","noi":"Kem"}]}""",
            Json.Options)!;
        Assert.Equal("p1", ds.Ds[0].Phieu);
        Assert.Null(ds.Ds[1].Phieu);
    }
}
