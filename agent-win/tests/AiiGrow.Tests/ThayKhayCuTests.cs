using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#777: sau cập nhật, dịch vụ bản mới thay khay cũ (tệp exe đã bị đổi tên «.cu-») ở mọi phiên trong vài giây, không chờ khay cũ tự quyết.</summary>
public class ThayKhayCuTests
{
    private const string Khay = @"C:\Program Files\AiiGrow\AiiGrow.Tray.exe";
    private static readonly DateTimeOffset T0 = new(2026, 12, 1, 9, 0, 0, TimeSpan.FromHours(7));

    private static KhayDangChay Cu(int pid, int phien = 2) => new(pid, phien, @"C:\Program Files\AiiGrow\AiiGrow.Tray.exe.cu-623a59b6", "AiiGrow.Tray.exe.cu-623a59b6");
    private static KhayDangChay Moi(int pid, int phien = 2) => new(pid, phien, Khay, "AiiGrow.Tray");

    [Fact]
    public void LaCu_TheoDuongDanThat()
    {
        Assert.True(ThayKhayCu.LaCu(Cu(1), Khay));
        Assert.False(ThayKhayCu.LaCu(Moi(1), Khay));
        // ImagePath phản ánh tên mới «.cu-» kể cả khi tên tiến trình vẫn là tên lúc bật
        Assert.True(ThayKhayCu.LaCu(new KhayDangChay(1, 2, @"C:\Program Files\AiiGrow\AiiGrow.Tray.exe.cu-1", "AiiGrow.Tray"), Khay));
        // bản sao tên giống ở thư mục khác: không phải khay của ta
        Assert.False(ThayKhayCu.LaCu(new KhayDangChay(1, 2, @"C:\Users\con\Downloads\AiiGrow.Tray.exe.cu-1", "AiiGrow.Tray.exe.cu-1"), Khay));
        Assert.False(ThayKhayCu.LaCu(new KhayDangChay(1, 2, @"C:\Program Files\AiiGrow\AiiGrow.Service.exe", "AiiGrow.Service"), Khay));
        Assert.False(ThayKhayCu.LaCu(new KhayDangChay(1, 2, null, "AiiGrow.Tray.exe.cu-623a59b6"), Khay));   // không đọc được đường dẫn ⇒ không đụng
        Assert.False(ThayKhayCu.LaCu(new KhayDangChay(1, 2, null, "AiiGrow.Tray"), Khay));
    }

    [Fact]
    public void ChoKhayCuTuChayLai_RoiThayTrongMoiPhien()
    {
        var t = new ThayKhayCu();
        var ds = new[] { Cu(10, phien: 2), Cu(11, phien: 3), Moi(12, phien: 4) };
        Assert.Empty(t.CanThay(T0, ds, Khay));                                      // vừa thấy: cho khay cũ tự chạy lại
        Assert.Empty(t.CanThay(T0 + ThayKhayCu.ChoTuChayLai - TimeSpan.FromSeconds(1), ds, Khay));
        var thay = t.CanThay(T0 + ThayKhayCu.ChoTuChayLai, ds, Khay);
        Assert.Equal(new[] { (10, 2), (11, 3) }, thay.Select(k => (k.Pid, k.Phien)).ToArray());   // mọi phiên có khay cũ, khay mới để yên
        Assert.True(ThayKhayCu.ChoTuChayLai <= TimeSpan.FromSeconds(15), "khay mới phải lên trong ≤30 giây sau khi dịch vụ mới chạy");
    }

    [Fact]
    public void KhayCuTuThoat_KhongThay()
    {
        var t = new ThayKhayCu();
        Assert.Empty(t.CanThay(T0, new[] { Cu(10) }, Khay));
        Assert.Empty(t.CanThay(T0 + TimeSpan.FromSeconds(5), new[] { Moi(20) }, Khay));   // khay cũ tự chạy lại bằng bản mới
        Assert.Empty(t.CanThay(T0 + TimeSpan.FromMinutes(1), new[] { Moi(20) }, Khay));
    }

    [Fact]
    public void ThayKhongDuoc_ThuLaiSau30Giay_DangGoThiThoi()
    {
        var t = new ThayKhayCu();
        var ds = new[] { Cu(10) };
        t.CanThay(T0, ds, Khay);
        var lan1 = T0 + ThayKhayCu.ChoTuChayLai;
        Assert.Single(t.CanThay(lan1, ds, Khay));
        Assert.Empty(t.CanThay(lan1 + TimeSpan.FromSeconds(4), ds, Khay));           // không bật dồn dập
        Assert.Single(t.CanThay(lan1 + ThayKhayCu.ThuLaiSau, ds, Khay));
        Assert.Empty(t.CanThay(lan1 + TimeSpan.FromMinutes(5), ds, Khay, dangGo: true));
        Assert.Empty(t.CanThay(lan1 + TimeSpan.FromMinutes(6), ds, Khay, khoa: true));   // màn khoá do khay cũ vẽ ⇒ hoãn
        Assert.Single(t.CanThay(lan1 + TimeSpan.FromMinutes(7), ds, Khay));              // mở khoá ⇒ thay ngay (lần 3)
        Assert.Empty(t.CanThay(lan1 + TimeSpan.FromMinutes(8), ds, Khay));               // quá ToiDaLan ⇒ thưa lại
        Assert.Single(t.CanThay(lan1 + TimeSpan.FromMinutes(7) + ThayKhayCu.ThuLaiChamSau, ds, Khay));
    }

    [Fact]
    public void PhienDaCoKhayMoi_KhongBatThem()
    {
        var t = new ThayKhayCu();
        var ds = new[] { Cu(10, phien: 2), Moi(20, phien: 2), Cu(11, phien: 3) };
        t.CanThay(T0, ds, Khay);
        Assert.Equal(new[] { 11 }, t.CanThay(T0 + ThayKhayCu.ChoTuChayLai, ds, Khay).Select(k => k.Pid).ToArray());
    }
}
