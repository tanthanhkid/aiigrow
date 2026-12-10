using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1180: app Con trên Windows hiện đúng hình việc Ba Mẹ chọn trong kho 55 hình (#1166) — mã cũ và việc tự chấm giữ như trước.</summary>
public class HinhViecKho1180Tests
{
    private static string ThuMuc(params string[] duong)
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
        {
            var f = Path.Combine(new[] { d.FullName }.Concat(duong).ToArray());
            if (Directory.Exists(f)) return f;
        }
        throw new DirectoryNotFoundException("Không thấy " + string.Join("/", duong) + " từ " + AppContext.BaseDirectory);
    }

    [Theory]
    [InlineData("dan_piano", "hv_dan_piano")]
    [InlineData("ve_tranh", "hv_ve_tranh")]
    [InlineData("tuoi_cay", "hv_giot_nuoc")]
    [InlineData("cho_thu_cung_an", "hv_chan_thu")]
    [InlineData("tap_dan", "hv_dan_piano")]     // bí danh
    [InlineData("may_anh", "camera")]           // icon có bản 3D ⇒ dùng 3D
    [InlineData("di_ngu", "trang_ngu")]
    public void MaKho_RaDungHinh(string hinh, string icon) =>
        Assert.Equal(icon, AppConView.IconViec(hinh, "anh", "Việc của con"));

    [Theory]
    [InlineData("sach", "Đọc truyện", "sach")]
    [InlineData("ban_chai", "Đánh răng", "tick")]
    [InlineData("cay", "Tưới cây", "nha")]
    [InlineData("bat", "Rửa chén", "coc")]
    [InlineData("choi", "Quét nhà", "lau")]
    [InlineData("lau", "Lau bàn", "lau")]
    [InlineData("tim", "Ôm Ba Mẹ", "tick")]
    [InlineData(null, "Dọn phòng", "lau")]
    [InlineData("ma_la", "Việc lạ", "tick")]
    public void MaCu_GiuNhuTruoc(string? hinh, string ten, string icon) =>
        Assert.Equal(icon, AppConView.IconViec(hinh, "anh", ten));

    [Fact]
    public void ViecTuCham_GiuIconMayTinh()
    {
        Assert.Equal("may_tinh", AppConView.IconViec("dan_piano", "tu_dong", "Luyện đàn"));
        Assert.Equal("may_tinh", AppConView.IconViec("dan_piano", "anh", "Luyện đàn", tuCham: true));
        Assert.Null(HinhViecKho.Ic("dan_piano", "tu_dong"));
    }

    [Fact]
    public void Kho55Hinh_MaCuKhongLanVaoKho()
    {
        Assert.Equal(55, HinhViecKho.Kho.Count);
        foreach (var m in HinhViecKho.MaCu) Assert.Null(HinhViecKho.Ic(m, "anh"));
    }

    [Fact]
    public void MoiIconKho_CoAnh()
    {
        var net = ThuMuc("agent-win", "src", "AiiGrow.Tray", "Assets", "hinhviec");
        var ba = ThuMuc("agent-win", "src", "AiiGrow.Tray", "Assets", "icon3d");
        foreach (var ic in HinhViecKho.Kho.Values.Distinct())
            Assert.True(File.Exists(Path.Combine(net, ic + ".png")), "thiếu Assets/hinhviec/" + ic + ".png");
        foreach (var ic in AppConView.Kho3D)
            Assert.True(File.Exists(Path.Combine(ba, ic + ".png")), "thiếu Assets/icon3d/" + ic + ".png");
    }
}
