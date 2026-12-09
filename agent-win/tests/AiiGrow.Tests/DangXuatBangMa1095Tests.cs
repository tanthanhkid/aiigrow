using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1095: mã Ba Mẹ trên máy Con (Windows) chỉ còn «Đăng xuất» — không mở tạm 15/30/60, không «Ba Mẹ đang dùng máy».</summary>
public class DangXuatBangMa1095Tests
{
    private const string BiMat = "bi-mat-may-con-1095";
    private static readonly DateTimeOffset Moc = DateTimeOffset.FromUnixTimeMilliseconds(1_765_000_000_000);

    private static AgentConfig MayCoBe(DateTimeOffset now)
    {
        var c = new AgentConfig { MaOfflineBiMat = BiMat };
        DangNhapView.VaoCon(c.DangNhap, "be-1", "Bảo Anh", null, now.AddMinutes(-20));
        return c;
    }

    private static string MaSai(DateTimeOffset now)
    {
        var dung = new HashSet<string>();
        foreach (var p in MaOffline.PhutMo)
            for (int i = -2; i <= 2; i++) dung.Add(MaOffline.MaPhut(BiMat, p, now.AddSeconds(i * MaOffline.BuocGiay)));
        for (int i = 0; ; i++) { var m = i.ToString("D6"); if (!dung.Contains(m)) return m; }
    }

    private static List<string> LoaiSuKien(AgentConfig c)
        => c.Queue.Items.Select(x => JsonSerializer.Deserialize<SuKien>(x.Json, Json.Options)!.Loai).ToList();

    [Theory]
    [InlineData(60)]
    [InlineData(30)]
    [InlineData(15)]
    public void MaDung_MoiBienThe_DangXuat_KhongMoTam(int phut)
    {
        var c = MayCoBe(Moc);
        var (kq, cau) = DangXuatBangMa.Thu(c, MaOffline.MaPhut(BiMat, phut, Moc), Moc, "MAY-CON");

        Assert.Equal(KetQuaMoOffline.DaMo, kq);
        Assert.Equal(DangXuatBangMa.DaDangXuat, cau);
        // không mở tạm theo số phút của mã
        Assert.False(c.MoTamOffline.IsUnlocked(Moc));
        Assert.False(c.MoTamOffline.IsUnlocked(Moc.AddMinutes(1)));
        // phiên Con kết thúc tại máy, về màn chọn tên — còn phải báo máy chủ dang-xuat khi có mạng lại; không phải «Ba Mẹ đang dùng»
        Assert.Equal(LoaiNguoiDung.Chua, c.DangNhap.Loai);
        Assert.Null(c.DangNhap.ConId);
        Assert.Null(c.DangNhap.BaMeDen);
        Assert.True(c.DangNhap.CanBaoRoi);
        // sự kiện cho nhật ký Ba Mẹ — không còn mo_ma_offline
        Assert.Equal(new[] { DangXuatBangMa.LoaiSuKien }, LoaiSuKien(c));
    }

    [Fact]
    public void MaDaDung_KhongDangXuatLanHai()
    {
        var c = MayCoBe(Moc);
        var ma = MaOffline.Ma(BiMat, Moc);
        Assert.Equal(KetQuaMoOffline.DaMo, DangXuatBangMa.Thu(c, ma, Moc, "M").Kq);
        // bé vào lại; Con gõ lại đúng mã Ba Mẹ vừa dùng ⇒ không đăng xuất được nữa
        var sau = Moc.AddSeconds(40);
        DangNhapView.VaoCon(c.DangNhap, "be-1", "Bảo Anh", null, sau);
        var (kq, cau) = DangXuatBangMa.Thu(c, ma, sau.AddSeconds(5), "M");
        Assert.Equal(KetQuaMoOffline.DaDung, kq);
        Assert.StartsWith("Mã này dùng rồi", cau);
        Assert.Equal(LoaiNguoiDung.Con, c.DangNhap.Loai);
        Assert.Equal("be-1", c.DangNhap.ConId);
        // lùi đồng hồ về trước lúc dùng mã cũng không dùng lại được
        Assert.Equal(KetQuaMoOffline.DaDung, DangXuatBangMa.Thu(c, ma, Moc.AddSeconds(-20), "M").Kq);
    }

    [Fact]
    public void MaSai_GiuNguyenPhienCon_Sai5LanPhaiCho()
    {
        var c = MayCoBe(Moc);
        for (int i = 0; i < MoTamOffline.SaiToiDa; i++)
        {
            var (kq, _) = DangXuatBangMa.Thu(c, MaSai(Moc), Moc.AddSeconds(i), "M");
            Assert.Equal(KetQuaMoOffline.Sai, kq);
            Assert.Equal(LoaiNguoiDung.Con, c.DangNhap.Loai);
        }
        Assert.Equal(new[] { "sai_ma_offline" }, LoaiSuKien(c));
        // đang chờ: mã đúng cũng không nhận, phiên Con giữ nguyên
        var t = Moc.AddMinutes(2);
        Assert.Equal(KetQuaMoOffline.ChoThuLai, DangXuatBangMa.Thu(c, MaOffline.Ma(BiMat, t), t, "M").Kq);
        Assert.Equal("be-1", c.DangNhap.ConId);
        // hết cửa sổ 10 phút ⇒ mã đúng đăng xuất được
        var sau = Moc.AddMinutes(MoTamOffline.CuaSoSaiPhut).AddSeconds(1);
        Assert.Equal(KetQuaMoOffline.DaMo, DangXuatBangMa.Thu(c, MaOffline.Ma(BiMat, sau), sau, "M").Kq);
        Assert.Equal(LoaiNguoiDung.Chua, c.DangNhap.Loai);
    }

    [Fact]
    public void ChuaCoBiMat_GiuNguyen_KhongTinhSai()
    {
        var c = MayCoBe(Moc);
        c.MaOfflineBiMat = null;
        var (kq, _) = DangXuatBangMa.Thu(c, "123456", Moc, "M");
        Assert.Equal(KetQuaMoOffline.ChuaCoBiMat, kq);
        Assert.Equal(LoaiNguoiDung.Con, c.DangNhap.Loai);
        Assert.Empty(c.MoTamOffline.WrongAt);
        Assert.Empty(c.Queue.Items);
    }

    [Fact]
    public void MayDangMoTamBanCu_GoLaiMaCu_LaMaDaDung()
    {
        // máy cập nhật lúc đang mở dở bằng mã (bản trước #1095): gõ lại đúng mã đó không đăng xuất, lượt mở cũ tự hết hạn
        var c = MayCoBe(Moc);
        var ma = MaOffline.Ma(BiMat, Moc);
        Assert.Equal(KetQuaMoOffline.DaMo, c.MoTamOffline.TryUnlock(BiMat, ma, Moc));
        Assert.True(c.MoTamOffline.IsUnlocked(Moc.AddMinutes(1)));
        Assert.Equal(KetQuaMoOffline.DaDung, DangXuatBangMa.Thu(c, ma, Moc.AddMinutes(1), "M").Kq);
        Assert.Equal(LoaiNguoiDung.Con, c.DangNhap.Loai);
    }

    [Fact]
    public void LenhVaDuongMayChu()
    {
        Assert.Equal("ba-me-dang-xuat", PipeCmd.BaMeDangXuat);
        Assert.Equal("api/device/ba-me-dang-xuat", ApiClient.DuongBaMeDangXuat);
    }

    [Fact]
    public void ManNhapMa_ChiConNutDangXuat()
    {
        Assert.Equal("Đăng xuất", ManChonTenView.NutDangXuat);
        Assert.Equal("Đăng xuất", ManKhoaView.NutDangXuat);
        // màn khoá có mạng: nút mở bước nhập mã là «Ba Mẹ nhập mã», không «Ba Mẹ dùng máy»
        var k = ManKhoaView.For(LockReasons.Khoa, "Bảo Anh", offline: false);
        Assert.Contains(k.Nut, n => n.Ma == ManKhoaView.BaMeDungMay && n.Chu == "Ba Mẹ nhập mã");
        Assert.DoesNotContain(k.Nut, n => n.Chu.Contains("dùng máy") || n.Chu.Contains("Mở máy"));
        // mã đúng ⇒ màn về lưới tên
        var st = new ManChonTenState();
        ManChonTenView.MoBaMe(st, tuManKhoa: true);
        ManChonTenView.KetQuaMa(st, true, "ok", null, null, null);
        Assert.Equal(BuocChonTen.ChonTen, st.Buoc);
        Assert.Equal("Chưa đăng xuất được. Thử lại nhé.", ManChonTenView.CauLoiMa("loi", null, null, null));
    }
}
