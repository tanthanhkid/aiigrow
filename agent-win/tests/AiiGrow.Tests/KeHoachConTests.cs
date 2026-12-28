using System.Text.Json;
using AiiGrow.Core;
using Xunit;

namespace AiiGrow.Tests;

/// <summary>#1466 mục «Kế hoạch» trên Windows: khoảng ngày, nháp theo bé, gửi / gửi lại sau mất phản hồi, nút từng việc. «Hôm nay» cố định 26/12/2026 (thứ Bảy).</summary>
public class KeHoachConTests
{
    private const string Nay = "2026-12-26";
    private static readonly KhMoc Moc = KhNgay.MocTu(Nay);

    private static HvViecKh Viec(string id, string ten, int soLan = 1, string cach = "anh") => new() { Id = id, Ten = ten, SoLan = soLan, Cach = cach, TaskId = "t" + id };
    private static HvKeHoach Kh(string trangThai, int ban = 1, params HvViecKh[] viec) => new()
    {
        Id = "k1", Loai = "tuan", TuNgay = "2026-12-28", DenNgay = "2027-01-03", TrangThai = trangThai, Ban = ban, BatDauSau = 2, HomNay = Nay,
        DaDuyet = trangThai is "da_duyet" or "dang_lam", SuaDuoc = trangThai is "cho_duyet" or "can_sua", Viec = viec.ToList(), TongLan = viec.Sum(v => v.SoLan),
    };
    private static HvTraLoi Duoc(HvKeHoach kh) => new(JsonSerializer.Serialize(new HvMotKeHoach { KeHoach = kh }, Json.Options));
    private static HvTraLoi Loi(string ma, string? id = null) => new(null, "Câu của máy chủ", ma, id == null ? null : JsonSerializer.Serialize(new { error = ma, id }));

    // ------------------------------------------------------------ ngày

    [Fact]
    public void Khoang_VaMoc()
    {
        Assert.Equal(("2026-12-27", "2026-12-21", "2026-12-27"), (Moc.NgayMai, Moc.TuanNay.TuNgay, Moc.TuanNay.DenNgay));
        Assert.Equal(("2026-12-28", "2027-01-03"), (Moc.TuanToi.TuNgay, Moc.TuanToi.DenNgay));
        Assert.Equal(("2026-12-31", "2027-01-01", "2027-01-31"), (Moc.ThangNay.DenNgay, Moc.ThangToi.TuNgay, Moc.ThangToi.DenNgay));
        Assert.Equal("Hạn: hết Chủ Nhật 3/1", KhNgay.CauHan(Moc.TuanToi));
        Assert.Equal("Làm hôm nào cũng được, từ thứ Hai 28/12 tới hết Chủ Nhật 3/1.", KhNgay.CauLamLuc(Moc.TuanToi));
        Assert.Equal(new[] { "Tuần này", "Tuần tới", "Tuần sau nữa" }, KhNgay.ChonNhanh("tuan", Moc).Select(x => x.Chu));
        Assert.Equal("2026-12-28", KhNgay.MacDinh("tuan", Moc));
        Assert.Equal("Tuần tới · 28/12 – 3/1", KhNgay.Tieu(Kh("cho_duyet")));
    }

    [Fact]
    public void Lich_ChiChonTuHomNay()
    {
        var o = KhNgay.OLich(Nay);
        Assert.Null(o[0]);                              // 1/12/2026 là thứ Ba
        Assert.Equal("2026-12-01", o[1]);
        Assert.Equal("2026-12-31", o[^1]);
        Assert.False(KhNgay.ChonDuoc("2026-12-25", Nay));
        Assert.True(KhNgay.ChonDuoc(Nay, Nay));
        Assert.Null(KhNgay.ThangKe(Nay, -1, Nay));
        Assert.Equal("2027-01-01", KhNgay.ThangKe(Nay, 1, Nay));
    }

    // ------------------------------------------------------------ nháp

    [Fact]
    public void Nhap_TachTheoBe_DocLaiDung()
    {
        var dir = Path.Combine(Path.GetTempPath(), "aiigrow-ke-hoach-" + Guid.NewGuid().ToString("N"));
        try
        {
            var kho = new KhKhoNhap(dir);
            Assert.Null(kho.Doc("be1", KhKhoNhap.Moi));
            var n = KhNhapView.Them(KhNhapView.Moi("khoa1", "tuan", Moc), "Tưới cây", 3, "anh");
            Assert.True(kho.Ghi("be1", KhKhoNhap.Moi, n));
            Assert.Null(kho.Doc("be2", KhKhoNhap.Moi));
            var lai = new KhKhoNhap(dir).Doc("be1", KhKhoNhap.Moi)!;
            Assert.Equal(("khoa1", "2026-12-28", "Tưới cây", 3), (lai.Khoa, lai.Ngay, lai.Viec[0].Ten, lai.Viec[0].SoLan));
            File.WriteAllText(Path.Combine(dir, KhKhoNhap.TenTep("be1", KhKhoNhap.Moi)), "{hỏng");
            Assert.Null(kho.Doc("be1", KhKhoNhap.Moi));
            Assert.True(kho.Ghi("be1", KhKhoNhap.Moi, null));
            Assert.Empty(Directory.GetFiles(dir));
        }
        finally { try { Directory.Delete(dir, true); } catch { } }
    }

    [Fact]
    public void Nhap_SuaBanDaGui_NhanVaLayLai()
    {
        var kh = Kh("can_sua", 1, Viec("a", "Tưới cây", 3), Viec("b", "Vẽ tranh"));
        var n = KhNhapView.Tu(kh);
        Assert.False(KhNhapView.CoDoi(n.Viec, kh.Viec));
        n = KhNhapView.Sua(n, "a", "Tưới cây", 2, "anh");
        Assert.Equal("doi", KhNhapView.NhanViec(n.Viec[0], kh.Viec));
        Assert.Equal("2 lần, trước là 3 lần", KhNhapView.PhuViec(n.Viec[0], kh.Viec[0]));
        n = KhNhapView.Bo(n, "b");
        Assert.True(n.Viec[1].Bo);                      // đã gửi: còn lấy lại được
        Assert.False(KhNhapView.LayLai(n, "b").Viec[1].Bo);
        n = KhNhapView.Them(n, "Đọc sách", 1, "van_ban");
        Assert.Equal("Mới thêm", KhNhapView.ChuNhan(KhNhapView.NhanViec(n.Viec[2], kh.Viec)));
        // đang lập, chưa gửi: bỏ là xoá hẳn
        Assert.Empty(KhNhapView.Bo(KhNhapView.Them(KhNhapView.Moi("k", "ngay", Moc), "A", 1, "anh"), "m1").Viec);
    }

    [Fact]
    public void Nhap_QuaNgay_VeKhoangMoi_GiuViec()
    {
        var n = KhNhapView.Them(KhNhapView.Moi("k", "ngay", KhNgay.MocTu("2026-12-20")), "Tưới cây", 1, "anh");
        var m = KhNhapView.ChuanKhoang(n, Moc);
        Assert.Equal("2026-12-27", m.Ngay);
        Assert.Single(m.Viec);
        Assert.Same(m, KhNhapView.ChuanKhoang(m, Moc));
    }

    // ------------------------------------------------------------ gửi

    [Fact]
    public async Task Gui_LapMoi_DungDuongVaThan()
    {
        string? duong = null, than = null;
        var n = KhNhapView.Them(KhNhapView.Moi("khoa1", "tuan", Moc), "Tưới cây", 3, "anh");
        var kq = await KhGui.Gui((_, d, t) => { (duong, than) = (d, t); return Task.FromResult(Duoc(Kh("cho_duyet", 1, Viec("a", "Tưới cây", 3)))); }, n);
        Assert.Equal("k1", kq.KeHoach!.Id);
        Assert.Null(kq.Bao);
        Assert.Equal("ke-hoach", duong);
        using var d0 = JsonDocument.Parse(than!);
        Assert.Equal("khoa1", d0.RootElement.GetProperty("khoa").GetString());
        Assert.True(d0.RootElement.GetProperty("gui").GetBoolean());
        Assert.False(d0.RootElement.TryGetProperty("chonLaiTu", out _));
        Assert.False(d0.RootElement.GetProperty("viec")[0].TryGetProperty("id", out _));
    }

    [Fact]
    public async Task Gui_MatMang_GiuNguyenNhap()
    {
        var n = KhNhapView.Them(KhNhapView.Moi("khoa1", "tuan", Moc), "Tưới cây", 1, "anh");
        var kq = await KhGui.Gui((_, _, _) => Task.FromResult(new HvTraLoi(null, "Chưa có mạng", MatMang: true)), n);
        Assert.Null(kq.KeHoach);
        Assert.True(kq.Loi!.MatMang);
    }

    [Fact]
    public async Task Gui_BaMeVuaDuyet_KhongGuiDe()
    {
        var kh = Kh("cho_duyet", 1, Viec("a", "Tưới cây", 3));
        var n = KhNhapView.GhiLanGui(KhNhapView.Sua(KhNhapView.Tu(kh), "a", "Tưới cây", 2, "anh"));
        var goi = new List<string>();
        var kq = await KhGui.Gui((m, d, _) => { goi.Add(m + " " + d); return Task.FromResult(m == "GET" ? Duoc(Kh("da_duyet", 1, Viec("a", "Tưới cây", 3))) : Loi("da_duyet")); }, n);
        Assert.Equal(new[] { "POST ke-hoach/k1/gui", "GET ke-hoach/k1" }, goi);
        Assert.Equal("da_duyet", kq.Bao);
        Assert.Contains("Ba Mẹ vừa duyệt", KhGui.CauBao(kq.Bao));
    }

    [Fact]
    public async Task Gui_MatPhanHoiRoiSuaTiep_NoiVaoKeHoachCu()
    {
        // lần 1 đã tới máy chủ nhưng mất phản hồi; con thêm một việc rồi bấm gửi lại
        var n = KhNhapView.GhiLanGui(KhNhapView.Them(KhNhapView.Moi("khoa1", "tuan", Moc), "Tưới cây", 3, "anh"));
        n = KhNhapView.GhiLanGui(KhNhapView.Them(n, "Đọc sách", 1, "van_ban"));
        string? than = null;
        var kq = await KhGui.Gui((m, d, t) =>
        {
            if (m == "GET") return Task.FromResult(Duoc(Kh("cho_duyet", 1, Viec("a", "Tưới cây", 3))));
            if (d == "ke-hoach") return Task.FromResult(Loi("da_gui", "k1"));
            than = t;
            return Task.FromResult(Duoc(Kh("cho_duyet", 2, Viec("a", "Tưới cây", 3), Viec("b", "Đọc sách"))));
        }, n);
        Assert.Equal(2, kq.KeHoach!.Ban);
        using var d0 = JsonDocument.Parse(than!);
        Assert.Equal("a", d0.RootElement.GetProperty("viec")[0].GetProperty("id").GetString());
        Assert.False(d0.RootElement.GetProperty("viec")[1].TryGetProperty("id", out _));
    }

    [Fact]
    public async Task Gui_ChonLaiKeHoachConDangLam_GuiNhuLapMoi()
    {
        var bo = Viec("b", "Vẽ tranh");
        bo.BaMeBo = true;
        var n = KhNhapView.ChonLai(Kh("dang_lam", 1, Viec("a", "Tưới cây", 3), bo), "khoa2", Moc, true);
        Assert.Equal("Tưới cây", Assert.Single(n.Viec).Ten);
        var lan = 0;
        var kq = await KhGui.Gui((_, _, t) => Task.FromResult(++lan == 1 && t!.Contains("chonLaiTu") ? Loi("chua_het_han") : Duoc(Kh("cho_duyet", 1, Viec("c", "Tưới cây", 3)))), n);
        Assert.Equal(2, lan);
        Assert.NotNull(kq.KeHoach);
    }

    [Theory]
    [InlineData("can_sua")]
    [InlineData("duoc_nho_sua")]   // #1463: Ba Mẹ vừa nhờ sửa trong lúc con đang sửa bản chờ duyệt
    public async Task Gui_BaMeVuaNhoSua_GiuPhanConSua(string kieu)
    {
        var ma = kieu == "can_sua" ? "da_sua_ban_moi" : kieu;
        var kh = Kh("cho_duyet", 1, Viec("a", "Tưới cây", 3));
        var n = KhNhapView.GhiLanGui(KhNhapView.Sua(KhNhapView.Tu(kh), "a", "Tưới cây", 2, "anh"));
        var goi = new List<string>();
        var kq = await KhGui.Gui((m, d, _) => { goi.Add(m); return Task.FromResult(m == "GET" ? Duoc(Kh("can_sua", 1, Viec("a", "Tưới cây", 3))) : Loi(ma)); }, n);
        Assert.Equal(new[] { "POST", "GET" }, goi);   // không tự gửi đè lời Ba Mẹ
        Assert.Equal("can_sua", kq.Bao);
        Assert.Equal(("a", 2, "can_sua"), (kq.Giu!.Viec[0].Id, kq.Giu.Viec[0].SoLan, kq.Giu.TrangThai));
    }

    [Fact]
    public void KhongCoMicro_ThuTiengThanhChupHinh_GiuViecVonThuTieng()
    {
        Assert.Contains(KhNhapView.GoiY("tuan", true), g => g.Cach == "ghi_am");
        foreach (var loai in KhNgay.DsLoai) Assert.DoesNotContain(KhNhapView.GoiY(loai, false), g => g.Cach == "ghi_am");
        Assert.Equal(new[] { "anh", "ghi_am", "van_ban" }, KhNhapView.CachChon(true, null).Select(c => c.Gia));
        Assert.Equal(new[] { "anh", "van_ban" }, KhNhapView.CachChon(false, null).Select(c => c.Gia));
        Assert.Equal(new[] { "anh", "van_ban" }, KhNhapView.CachChon(false, "anh").Select(c => c.Gia));
        Assert.Equal(new[] { "anh", "ghi_am", "van_ban" }, KhNhapView.CachChon(false, "ghi_am").Select(c => c.Gia));
        var cu = Kh("het_han", 1, Viec("a", "Tập đàn", 1, "ghi_am"), Viec("b", "Đọc sách", 1, "van_ban"));
        Assert.Equal(new[] { "anh", "van_ban" }, KhNhapView.ChonLai(cu, "k2", Moc, false).Viec.Select(v => v.Cach));
        Assert.Equal(new[] { "ghi_am", "van_ban" }, KhNhapView.ChonLai(cu, "k2", Moc, true).Viec.Select(v => v.Cach));
    }

    // ------------------------------------------------------------ làm

    [Fact]
    public void Viec_NutTheoMayChu()
    {
        var v = Viec("a", "Tưới cây", 3);
        v.Sao = 5;
        Assert.Equal((LamKeHoach.Loai.Mo, "Chưa tới ngày"), Hang(Kh("da_duyet", 1, v), v));
        // máy chủ chưa cho gửi ⇒ không có nút, kể cả đang làm
        Assert.Equal((LamKeHoach.Loai.Cho, "Chờ Ba Mẹ xem"), Hang(Kh("dang_lam", 1, v), v));
        v.GuiDuoc = true;
        Assert.Equal((LamKeHoach.Loai.Khoe, "Khoe Ba Mẹ"), Hang(Kh("dang_lam", 1, v), v));
        Assert.Equal((LamKeHoach.Loai.Cho, "Chờ có mạng"), Hang(Kh("dang_lam", 1, v), v, choMang: true));
        v.GuiDuoc = false;
        v.TinhTrang = "xong";
        Assert.Equal((LamKeHoach.Loai.Xong, "Xong"), Hang(Kh("dang_lam", 1, v), v));
        v.SoLanLo = 2;
        Assert.Equal((LamKeHoach.Loai.Lo, "Lỡ 2 lần"), Hang(Kh("het_han", 1, v), v));

        static (LamKeHoach.Loai, string) Hang(HvKeHoach kh, HvViecKh v, bool choMang = false) { var h = LamKeHoach.HangViec(kh, v, choMang); return (h.Loai, h.Chu); }
    }

    [Fact]
    public void LamLai_DungLuotCu_PhaiCoBaiMoi()
    {
        var v = Viec("a", "Tập đàn", 1, "ghi_am");
        v.LamLai = new HvLamLaiKh { Luot = "l9", LoiNhan = "Con đàn chậm hơn nhé" };
        var nv = LamKeHoach.ThanhNhiemVu(v, "l9");
        Assert.Equal(("ta", "l9", "ghi_am", true, "Con đàn chậm hơn nhé"), (nv.Id, nv.Luot, nv.BangChung, nv.LamLai, nv.LoiNhan));
        Assert.False(LamKeHoach.ThanhNhiemVu(v, "l10").LamLai);
        Assert.NotNull(LamKeHoach.CauDongGui("qua_han"));
        Assert.Null(LamKeHoach.CauDongGui("thieu_anh"));
        Assert.NotNull(LamKeHoach.CauDongGui("da_nop"));   // lượt đã đóng ⇒ đóng cửa sổ, tải lại kế hoạch
    }

    [Fact]
    public void ChoTaiLai_TheoMocMayChu()
    {
        var bay = new DateTimeOffset(2026, 12, 26, 23, 58, 0, TimeSpan.FromHours(7));
        var kh = Kh("da_duyet");
        kh.BatDauLuc = bay.AddMinutes(2);
        Assert.Equal(TimeSpan.FromSeconds(121), LamKeHoach.ChoTaiLai(new[] { kh }, null, bay));
        Assert.Equal(TimeSpan.FromMinutes(1), LamKeHoach.ChoTaiLai(new[] { kh }, null, bay.AddMinutes(3)));
        Assert.Equal(TimeSpan.FromMinutes(5), LamKeHoach.ChoTaiLai(Array.Empty<HvKeHoach>(), null, bay));
        Assert.Equal(TimeSpan.FromSeconds(15), LamKeHoach.ChoTaiLai(Array.Empty<HvKeHoach>(), Kh("cho_duyet"), bay));
    }

    [Fact]
    public void DaLap_DangLamTruoc_CauXoa()
    {
        var het = Kh("het_han");
        het.SaoDuoc = 35;
        Assert.Equal(new[] { "dang_lam", "het_han" }, LamKeHoach.DaLap(new[] { het, Kh("cho_duyet"), Kh("dang_lam") }).Select(k => k.TrangThai));
        Assert.Equal("Xóa rồi thì không chọn lại được. 35 sao con đã được vẫn còn.", LamKeHoach.CauXoa(het));
    }
}
