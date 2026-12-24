using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1413: khay vắng tạm thời không phải mất bảo vệ; vắng thật vẫn báo; quyền đổi ⇒ đồng bộ sớm.</summary>
public class KhayCon1413Tests
{
    private static void Chay(KhayCon k, double giay, bool thay, int phien = 3, bool active = true, bool lanDau = false)
    {
        for (double t = 0; t < giay; t += 5) k.Nhip(5, phien, active, thay, lanDau);
    }

    [Fact]
    public void KhayDangKhoiDong_ChuaBaoThieu_QuaNguongThiBao()
    {
        var k = new KhayCon();
        Chay(k, 115, thay: false);
        Assert.False(k.Thieu);
        Assert.True(k.ChuaRo);
        Chay(k, 5, thay: false);
        Assert.True(k.Thieu);
        Assert.False(k.ChuaRo);
        Chay(k, 55, thay: true);   // vừa có lại, chưa ổn định
        Assert.True(k.Thieu);
        Chay(k, 5, thay: true);
        Assert.False(k.Thieu);
        Assert.True(k.ChuaRo);     // máy chủ còn giữ «thiếu»
        Chay(k, 60, thay: true);   // chạy ổn định ⇒ tự hết
        Assert.False(k.Thieu);
        Assert.False(k.ChuaRo);
    }

    [Theory]
    [InlineData(10, 20)]    // tắt ngay mỗi lần dịch vụ bật lại
    [InlineData(100, 30)]   // treo khay gần 2 phút rồi thả ra chốc lát
    [InlineData(110, 90)]
    public void TatMoNhipNhang_KhongXoaPhanDaDem_VanBao(double vang, double co)
    {
        var k = new KhayCon();
        Chay(k, 600, thay: true);
        var baoThieu = false;
        for (var i = 0; i < 20 && !baoThieu; i++) { Chay(k, vang, thay: false); baoThieu = k.Thieu; Chay(k, co, thay: true); }
        Assert.True(baoThieu);
    }

    [Fact]
    public void DangXuatVaoLaiLienTuc_VanBao_DungBinhThuongThiKhong()
    {
        var k = new KhayCon();
        for (var p = 3; p < 6; p++) Chay(k, 60, thay: false, phien: p);
        Assert.True(k.Thieu);

        k = new KhayCon();
        for (var p = 3; p < 20; p++) { Chay(k, 60, thay: false, phien: p); Assert.False(k.Thieu); Chay(k, 300, thay: true, phien: p); }
        Assert.False(k.ChuaRo);
    }

    [Fact]
    public void LanDangNhapDau_NguongDaiHon_KhayDaLenRoiMatThiNhuThuong()
    {
        var k = new KhayCon();
        Chay(k, 595, thay: false, lanDau: true);
        Assert.False(k.Thieu);
        Chay(k, 5, thay: false, lanDau: true);
        Assert.True(k.Thieu);

        k = new KhayCon();
        Chay(k, 60, thay: false, lanDau: true);
        Chay(k, 5, thay: true, lanDau: true);
        Chay(k, 120, thay: false, lanDau: true);
        Assert.True(k.Thieu);
    }

    [Fact]
    public void ConChuaDangNhapHoacBiNgat_KhongDem_CungKhongXoa()
    {
        var k = new KhayCon();
        Chay(k, 3600, thay: false, phien: -1, active: false);
        Assert.False(k.Thieu);
        Chay(k, 100, thay: false);
        Chay(k, 600, thay: false, active: false);   // đổi qua lại tài khoản không làm đếm lại từ đầu
        Assert.False(k.Thieu);
        Chay(k, 20, thay: false);
        Assert.True(k.Thieu);
        Chay(k, 5, thay: false, phien: 4);           // đăng xuất rồi vào lại không xoá cảnh báo
        Assert.True(k.Thieu);
    }

    private static AgentStatus St(bool khay, bool choCon = false) =>
        new() { Quyen = QuyenBaoVe.Tinh(CheDoAgent.Chan, false, Modes.Hoc, true, khay, true), ChoCon = choCon };

    [Fact]
    public void BaoSom_KhiHongVaKhiTroLai_CoGianCach()
    {
        var b = new BaoQuyenSom();
        Assert.False(b.Can(5, St(true)));      // chưa đồng bộ lần nào
        b.DaGui(St(true));
        Assert.False(b.Can(5, St(true)));
        Assert.True(b.Can(5, St(false)));
        Assert.False(b.Can(5, St(false)));     // vừa xin rồi
        b.DaGui(St(false));
        Assert.False(b.Can(20, St(true)));     // chưa đủ giãn cách
        Assert.True(b.Can(5, St(true)));
    }

    [Fact]
    public void BaoSom_KhiConDangNhapLanDau()
    {
        var b = new BaoQuyenSom();
        b.DaGui(St(true, choCon: true));
        Assert.True(b.Can(5, St(true)));
    }

    [Fact]
    public void Config_MayCapNhatTuBanCu_KhongChoCon()
    {
        Assert.False(JsonSerializer.Deserialize<AgentConfig>("{\"server\":\"https://x\",\"token\":\"t\"}", Json.Options)!.ChoConDangNhap);
        using var doc = JsonDocument.Parse(JsonSerializer.Serialize(new AgentStatus { ChoCon = true, KhayChuaRo = true }, Json.Options));
        Assert.True(doc.RootElement.GetProperty("choCon").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("khayChuaRo").GetBoolean());
    }
}
