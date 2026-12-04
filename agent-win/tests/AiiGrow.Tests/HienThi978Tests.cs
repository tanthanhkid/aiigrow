using AiiGrow.Core;
using Xunit;

namespace AiiGrow.Tests;

/// <summary>#978: «Thông tin máy», «Khoá tới HH:MM», giờ tin nhắn có ngày — theo giờ gia đình, mốc giờ truyền vào (không đồng hồ thật).</summary>
public class HienThi978Tests
{
    // múi gia đình UTC+7 cố định — kết quả không phụ thuộc múi của máy chạy test
    private static readonly TimeZoneInfo Vn = TimeZoneInfo.CreateCustomTimeZone("test-vn", TimeSpan.FromHours(7), "VN", "VN");
    private static DateTimeOffset Vn7(int y, int mo, int d, int h, int mi) => new(y, mo, d, h, mi, 0, TimeSpan.FromHours(7));
    private static readonly DateTimeOffset Nay = Vn7(2026, 12, 4, 21, 0);

    [Fact]
    public void Tin_HomNay_HomQua_CuHon_KhacNam()
    {
        Assert.Equal("20:15", GioHienThi.Tin(Vn7(2026, 12, 4, 20, 15), Nay, Vn));
        Assert.Equal("00:05", GioHienThi.Tin(Vn7(2026, 12, 4, 0, 5), Nay, Vn));
        Assert.Equal("Hôm qua 20:15", GioHienThi.Tin(Vn7(2026, 12, 3, 20, 15), Nay, Vn));
        Assert.Equal("02/12 08:30", GioHienThi.Tin(Vn7(2026, 12, 2, 8, 30), Nay, Vn));
        Assert.Equal("30/12/2025 08:30", GioHienThi.Tin(Vn7(2025, 12, 30, 8, 30), Nay, Vn));
        // sang năm mới: hôm qua vẫn là «Hôm qua» dù khác năm
        Assert.Equal("Hôm qua 23:50", GioHienThi.Tin(Vn7(2026, 12, 31, 23, 50), Vn7(2027, 1, 1, 8, 0), Vn));
    }

    [Fact]
    public void Tin_TheoGioGiaDinh_KhongTheoMucUtcCuaMoc()
    {
        // 17:30 UTC ngày 3/12 = 00:30 ngày 4/12 giờ gia đình ⇒ «hôm nay»
        var luc = new DateTimeOffset(2026, 12, 3, 17, 30, 0, TimeSpan.Zero);
        Assert.Equal("00:30", GioHienThi.Tin(luc, Nay, Vn));
        // mốc «bây giờ» cũng đổi sang giờ gia đình: 14:00 UTC 4/12 = 21:00 4/12 giờ gia đình
        Assert.Equal("Hôm qua 20:15", GioHienThi.Tin(Vn7(2026, 12, 3, 20, 15), new DateTimeOffset(2026, 12, 4, 14, 0, 0, TimeSpan.Zero), Vn));
    }

    [Fact]
    public void KhoaToi_CungNgay_SangMai_NgayMai_XaHon_KhongHan()
    {
        Assert.Equal("Khoá tới 22:30", GioHienThi.KhoaToi(Vn7(2026, 12, 4, 22, 30), true, Nay, Vn));
        Assert.Equal("Khoá tới 06:30 sáng mai", GioHienThi.KhoaToi(Vn7(2026, 12, 5, 6, 30), true, Nay, Vn));
        Assert.Equal("Khoá tới 14:00 ngày mai", GioHienThi.KhoaToi(Vn7(2026, 12, 5, 14, 0), true, Nay, Vn));
        Assert.Equal("Khoá tới 07/12 06:30", GioHienThi.KhoaToi(Vn7(2026, 12, 7, 6, 30), true, Nay, Vn));
        Assert.Equal("Khoá tới 02/01/2027 06:30", GioHienThi.KhoaToi(Vn7(2027, 1, 2, 6, 30), true, Nay, Vn));
        Assert.Equal("Khoá tới khi Ba Mẹ mở", GioHienThi.KhoaToi(null, true, Nay, Vn));
    }

    [Fact]
    public void KhoaToi_KhongBietHan_HoacHanDaQua_KhongGhi()
    {
        Assert.Null(GioHienThi.KhoaToi(null, false, Nay, Vn));                       // máy chủ cũ không gửi trường
        Assert.Null(GioHienThi.KhoaToi(Vn7(2026, 12, 5, 6, 30), false, Nay, Vn));
        Assert.Null(GioHienThi.KhoaToi(Vn7(2026, 12, 4, 20, 0), true, Nay, Vn));     // hạn đã qua (chưa đồng bộ lại) — không đoán
    }

    [Fact]
    public void KhoaToi_HanTinhTheoGioGiaDinh()
    {
        // 23:30 UTC 4/12 = 06:30 5/12 giờ gia đình ⇒ sáng mai
        Assert.Equal("Khoá tới 06:30 sáng mai", GioHienThi.KhoaToi(new DateTimeOffset(2026, 12, 4, 23, 30, 0, TimeSpan.Zero), true, Nay, Vn));
    }

    [Fact]
    public void ManKhoa_BaMeKhoa_CoHan_GhiKhoaToi()
    {
        var m = ManKhoaView.For(LockReasons.Khoa, "Bảo Anh", offline: false, khoaLuc: "Ba Mẹ khoá lúc 19:30.", khoaToi: "Khoá tới 06:30 sáng mai");
        Assert.Equal("Ba Mẹ đang khoá máy", m.Tieu);
        Assert.Equal("Khoá tới 06:30 sáng mai", m.Phu);
        Assert.Equal("Ba Mẹ khoá lúc 19:30.", m.Phu2);

        var k = ManKhoaView.For(LockReasons.Khoa, "Bảo Anh", offline: false, khoaToi: GioHienThi.KhoaToiKhiBaMeMo);
        Assert.Equal("Khoá tới khi Ba Mẹ mở", k.Phu);
        Assert.Equal("Mở lại là máy báo con ngay", k.Phu2);

        var mm = ManKhoaView.For(LockReasons.Khoa, "Bảo Anh", offline: true, khoaToi: "Khoá tới 22:30");
        Assert.True(mm.MatMang);
        Assert.Equal("Khoá tới 22:30", mm.Phu);

        // không biết hạn ⇒ như cũ
        var cu = ManKhoaView.For(LockReasons.Khoa, "Bảo Anh", offline: false, khoaLuc: "Ba Mẹ khoá lúc 19:30.");
        Assert.Equal("Ba Mẹ khoá lúc 19:30.", cu.Phu);
        Assert.Equal("Mở lại là máy báo con ngay", cu.Phu2);
    }

    [Fact]
    public void Policy_DocKhoaHetLuc_GocPhanHoi()
    {
        const string coHan = """{"khoaNgay":true,"khoaHetLuc":"2026-12-04T23:30:00.000Z","windows":{"mode":"khoa","locked":true,"lockReason":"khoa"}}""";
        var p = PolicyParser.TuDongBo(coHan);
        Assert.True(p.BietHanKhoa);
        Assert.Equal(new DateTimeOffset(2026, 12, 4, 23, 30, 0, TimeSpan.Zero), p.KhoaHetLuc);

        var khongHan = PolicyParser.TuDongBo("""{"khoaHetLuc":null,"windows":{"mode":"khoa","locked":true}}""");
        Assert.True(khongHan.BietHanKhoa);
        Assert.Null(khongHan.KhoaHetLuc);

        var cu = PolicyParser.TuDongBo("""{"windows":{"mode":"khoa","locked":true}}""");
        Assert.False(cu.BietHanKhoa);

        // trong `windows` thắng gốc
        var w = PolicyParser.TuDongBo("""{"khoaHetLuc":null,"windows":{"mode":"khoa","khoaHetLuc":"2026-12-05T01:00:00Z"}}""");
        Assert.Equal(new DateTimeOffset(2026, 12, 5, 1, 0, 0, TimeSpan.Zero), w.KhoaHetLuc);

        var sai = PolicyParser.TuDongBo("""{"khoaHetLuc":"không phải ngày","windows":{"mode":"khoa"}}""");
        Assert.False(sai.BietHanKhoa);
    }

    [Fact]
    public void ThongTinMay_BaDong()
    {
        var d = ThongTinMayView.Dong("0.2.49", "DESKTOP-BAOANH", "Bảo Anh", LoaiNguoiDung.Con);
        Assert.Equal(new[] { "Bản app: 0.2.49", "Tên máy: DESKTOP-BAOANH", "Đang dùng: Bảo Anh" }, d.Select(ThongTinMayView.Chu));
        Assert.Equal("Đang dùng: Ba Mẹ", ThongTinMayView.Chu(ThongTinMayView.Dong("0.2.49", "PC", "Bảo Anh", LoaiNguoiDung.BaMe)[2]));
        Assert.Equal("Đang dùng: Chưa có bé nào", ThongTinMayView.Chu(ThongTinMayView.Dong("0.2.49", "PC", "Bảo Anh", LoaiNguoiDung.Chua)[2]));   // máy chung chưa ai đăng nhập
        var trong = ThongTinMayView.Dong(" ", null, "", LoaiNguoiDung.Con);
        Assert.Equal(new[] { "Bản app: —", "Tên máy: Máy tính này", "Đang dùng: Chưa có bé nào" }, trong.Select(ThongTinMayView.Chu));
        Assert.Equal("Thông tin máy", ThongTinMayView.Tieu);
    }
}
