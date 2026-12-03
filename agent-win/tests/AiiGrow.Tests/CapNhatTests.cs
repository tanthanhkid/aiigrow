using System.Security.Cryptography;
using AiiGrow.Core;

namespace AiiGrow.Tests;

// Cập nhật đè (phát hiện máy đã cài, sao lưu/khôi phục, giữ config), tự cập nhật (manifest, sha256).

public class PhatHienCaiTests
{
    private static AgentConfig DaGhep() => new() { Server = "https://aiigrow.aiilab.vn", Token = "t", DeviceId = "d" };

    [Theory]
    [InlineData("0.2.0", "0.2.0")]
    [InlineData("v0.2", "0.2.0")]
    [InlineData("0.2.0.0", "0.2.0")]
    [InlineData("0.2.0+abc123", "0.2.0")]
    [InlineData("1", "1.0.0")]
    public void DocBan(string vao, string ra) => Assert.Equal(Version.Parse(ra), CapNhat.DocBan(vao));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("abc")]
    public void DocBan_Hong(string? vao) => Assert.Null(CapNhat.DocBan(vao));

    [Fact]
    public void ChuaCoDichVu_CaiMoi() => Assert.Equal(CheDoBoCai.CaiMoi, CapNhat.PhatHien(false, DaGhep(), "0.1.0", "0.2.0").CheDo);

    [Fact]
    public void ChuaGhep_CaiMoi()
    {
        Assert.Equal(CheDoBoCai.CaiMoi, CapNhat.PhatHien(true, null, "0.1.0", "0.2.0").CheDo);
        Assert.Equal(CheDoBoCai.CaiMoi, CapNhat.PhatHien(true, new AgentConfig { Server = "https://x" }, "0.1.0", "0.2.0").CheDo);
    }

    [Theory]
    [InlineData("0.1.0", CheDoBoCai.CapNhat)]
    [InlineData(null, CheDoBoCai.CapNhat)]       // bản rất cũ không có số bản ⇒ vẫn cập nhật, không bắt ghép lại
    [InlineData("0.2.0", CheDoBoCai.DaMoiNhat)]
    [InlineData("0.3.0", CheDoBoCai.DaMoiNhat)]  // bản đang cài mới hơn bộ cài ⇒ không hạ bản
    public void DaCai(string? dangCai, CheDoBoCai ra) => Assert.Equal(ra, CapNhat.PhatHien(true, DaGhep(), dangCai, "0.2.0").CheDo);

    // So SỐ chứ không so chuỗi: 0.2.10 > 0.2.9 (chuỗi thì "0.2.10" < "0.2.9").
    [Theory]
    [InlineData("0.2.9", "0.2.10", CheDoBoCai.CapNhat)]
    [InlineData("0.2.10", "0.2.9", CheDoBoCai.DaMoiNhat)]
    public void BanHaiChuSo_SoTheoSo(string dangCai, string banMoi, CheDoBoCai ra) =>
        Assert.Equal(ra, CapNhat.PhatHien(true, DaGhep(), dangCai, banMoi).CheDo);
}

public class CapNhatMayTests : IDisposable
{
    private readonly string _goc = Path.Combine(Path.GetTempPath(), "aiigrow-cn-" + Guid.NewGuid().ToString("N"));
    private string Cai => Path.Combine(_goc, "Program Files", "AiiGrow");
    private string DuLieu => Path.Combine(_goc, "ProgramData", "AiiGrow");

    public CapNhatMayTests()
    {
        Directory.CreateDirectory(Cai);
        Directory.CreateDirectory(DuLieu);
        File.WriteAllText(Path.Combine(Cai, "AiiGrow.Service.exe"), "cu-service");
        File.WriteAllText(Path.Combine(Cai, "AiiGrow.Tray.exe"), "cu-tray");
        File.WriteAllText(Path.Combine(DuLieu, "config.json"), """{"token":"bi-mat","childUser":"be"}""");
    }

    public void Dispose() { try { Directory.Delete(_goc, true); } catch { } }

    private sealed class Gia : ICapNhatOps
    {
        public bool LoiChep, DichVuChay = true;
        public string? BanGhi;
        public List<string> Buoc = new();
        /// <summary>Thứ tự bật/tắt tự khởi động lại xen giữa các bước (tách khỏi Buoc để test cũ giữ nguyên).</summary>
        public List<string> Khoi = new();
        public void TatTuKhoiDong() => Khoi.Add("tat");
        public void BatTuKhoiDong() => Khoi.Add("bat:" + Buoc.Count);
        public void DungDichVuVaKhay() => Buoc.Add("dung");
        public void ChepTepMoi(string dir)
        {
            File.WriteAllText(Path.Combine(dir, "AiiGrow.Service.exe"), "moi-service");
            if (LoiChep) throw new IOException("đĩa đầy");
            File.WriteAllText(Path.Combine(dir, "AiiGrow.Tray.exe"), "moi-tray");
        }
        /// <summary>#854: lệnh chạy dịch vụ báo lỗi / hết giờ (SCM vẫn đang bật dịch vụ).</summary>
        public bool LoiLenhChay;
        /// <summary>#854: kết quả lần lượt của DichVuDangChay (hết hàng ⇒ <see cref="DichVuChay"/>).</summary>
        public Queue<bool> DangChayLan = new();
        public List<string> LamNongLuc = new();
        public void ChayDichVuVaKhay() { Buoc.Add("chay"); if (LoiLenhChay) throw new InvalidOperationException("hết thời gian chờ"); }
        public bool DichVuDangChay() => DangChayLan.Count > 0 ? DangChayLan.Dequeue() : DichVuChay;
        public void LamNong(string dir) => LamNongLuc.Add(File.ReadAllText(Path.Combine(dir, "AiiGrow.Service.exe")) + "@" + Buoc.Count);
        public void GhiPhienBan(string dir, string ban) => BanGhi = ban;
    }

    [Fact]
    public void ThanhCong_ChepMoi_GiuConfig()
    {
        var cfg = File.ReadAllBytes(Path.Combine(DuLieu, "config.json"));
        var ops = new Gia();
        var kq = CapNhatMay.Chay(Cai, "0.2.0", ops);
        Assert.True(kq.Ok);
        Assert.Equal("moi-tray", File.ReadAllText(Path.Combine(Cai, "AiiGrow.Tray.exe")));
        Assert.Equal("0.2.0", ops.BanGhi);
        Assert.Equal(cfg, File.ReadAllBytes(Path.Combine(DuLieu, "config.json")));
        Assert.False(Directory.Exists(CapNhatMay.ThuMucSaoLuu(Cai)));
        Assert.Equal(new[] { "dung", "chay" }, ops.Buoc);
    }

    [Fact]
    public void LoiGiuaChung_KhoiPhucBanCu()
    {
        var ops = new Gia { LoiChep = true };
        var kq = CapNhatMay.Chay(Cai, "0.2.0", ops);
        Assert.False(kq.Ok);
        Assert.True(kq.DaKhoiPhuc);
        Assert.Equal("cu-service", File.ReadAllText(Path.Combine(Cai, "AiiGrow.Service.exe")));
        Assert.Null(ops.BanGhi);
        Assert.Equal("chay", ops.Buoc[^1]);   // dịch vụ cũ chạy lại ⇒ máy vẫn được bảo vệ
    }

    [Fact]
    public void GhiTungBuoc_NgayLucChay_854()
    {
        var buoc = new List<string>();
        CapNhatMay.Chay(Cai, "0.2.0", new Gia(), buoc: buoc.Add);
        Assert.Equal(new[] { "bước: tắt tự chạy lại dịch vụ", "bước: dừng dịch vụ", "bước: sao lưu bản đang cài", "bước: chép bản 0.2.0",
            "bước: chạy thử bản mới", "bước: chạy dịch vụ bản mới", "bước: chờ dịch vụ bản mới chạy", "bước: bật lại tự chạy lại dịch vụ" }, buoc);

        // lỗi giữa chừng: dòng cuối trước khi bật lại cho biết lỗi gì và đã khôi phục
        buoc.Clear();
        CapNhatMay.Chay(Cai, "0.2.0", new Gia { DichVuChay = false }, buoc: buoc.Add);
        Assert.Contains(buoc, b => b.StartsWith("lỗi: dịch vụ bản mới không chạy"));
        // ghi log lỗi không làm hỏng cập nhật
        Assert.True(CapNhatMay.Chay(Cai, "0.2.0", new Gia(), buoc: _ => throw new IOException("đĩa đầy")).Ok);
    }

    [Fact]
    public void LenhChayHetGio_DichVuVanLen_KhongKhoiPhuc_854()
    {
        // Nghi 01/12 (0.2.42 → 0.2.43): «Start-Service» hết 60 giây trong khi SCM vẫn đang bật dịch vụ mới ⇒ bị tính hỏng, khôi phục bản cũ 2 lần.
        // Nay lệnh chạy lỗi không kết luận gì — dịch vụ lên Running là cập nhật xong.
        var ops = new Gia { LoiLenhChay = true };
        var kq = CapNhatMay.Chay(Cai, "0.2.0", ops);
        Assert.True(kq.Ok, kq.Log);
        Assert.False(kq.DaKhoiPhuc);
        Assert.Equal("0.2.0", ops.BanGhi);
        Assert.Equal("moi-tray", File.ReadAllText(Path.Combine(Cai, "AiiGrow.Tray.exe")));
    }

    [Fact]
    public void DichVuChuaLenLanDau_ChayLaiMotLan_854()
    {
        var buoc = new List<string>();
        var ops = new Gia();
        ops.DangChayLan.Enqueue(false);   // lần đầu chưa Running trong hạn (máy ảo chậm), lần hai lên
        var kq = CapNhatMay.Chay(Cai, "0.2.0", ops, buoc: buoc.Add);
        Assert.True(kq.Ok, kq.Log);
        Assert.Equal(new[] { "dung", "chay", "chay" }, ops.Buoc);
        Assert.Contains("bước: chạy dịch vụ bản mới (lần 2)", buoc);
    }

    [Fact]
    public void ChayThuBanMoi_TruocKhiChayDichVu_LoiVanChay_854()
    {
        var ops = new Gia();
        Assert.True(CapNhatMay.Chay(Cai, "0.2.0", ops).Ok);
        Assert.Equal(new[] { "moi-service@1" }, ops.LamNongLuc);   // chạy thử tệp MỚI, sau «dung», trước «chay»

        // chạy thử lỗi (diệt virus chặn, hết giờ) không làm hỏng cập nhật — dịch vụ vẫn được chạy và kiểm Running
        var loi = new LoiLamNong();
        Assert.True(CapNhatMay.Chay(Cai, "0.2.0", loi).Ok);
        Assert.Contains("chay", loi.Buoc);
    }

    [Theory]
    [InlineData("0.2.44", false)]   // bản cũ không hiểu --kiem-ban: chạy thử là chạy cả dịch vụ như ứng dụng dòng lệnh
    [InlineData("0.2.45", true)]
    [InlineData("9.9.9", true)]
    [InlineData(null, false)]
    public void ChayThu_ChiBanHieuThamSo(string? ban, bool duoc) => Assert.Equal(duoc, CapNhatMay.ChayThuDuoc(ban == null ? null : Version.Parse(ban)));

    private sealed class LoiLamNong : ICapNhatOps
    {
        public List<string> Buoc = new();
        public void DungDichVuVaKhay() => Buoc.Add("dung");
        public void ChepTepMoi(string dir) { File.WriteAllText(Path.Combine(dir, "AiiGrow.Service.exe"), "moi-service"); File.WriteAllText(Path.Combine(dir, "AiiGrow.Tray.exe"), "moi-tray"); }
        public void ChayDichVuVaKhay() => Buoc.Add("chay");
        public bool DichVuDangChay() => true;
        public void GhiPhienBan(string dir, string ban) { }
        public void LamNong(string dir) => throw new TimeoutException("hết thời gian chờ");
    }

    [Fact]
    public void DichVuMoiKhongChay_KhoiPhuc()
    {
        // bản mới không lên cả hai lần, bản cũ lên ngay
        var ops = new Gia();
        ops.DangChayLan.Enqueue(false); ops.DangChayLan.Enqueue(false);
        var kq = CapNhatMay.Chay(Cai, "0.2.0", ops);
        Assert.True(kq.DaKhoiPhuc, kq.Log);
        Assert.Equal("cu-tray", File.ReadAllText(Path.Combine(Cai, "AiiGrow.Tray.exe")));
    }

    [Fact]
    public void BanCuCungKhongLen_KhongBaoDaKhoiPhuc_854()
    {
        // review #912: dịch vụ bản cũ cũng không lên ⇒ KHÔNG báo «máy vẫn được bảo vệ» (Ba Mẹ được bảo khởi động lại máy)
        var kq = CapNhatMay.Chay(Cai, "0.2.0", new Gia { DichVuChay = false });
        Assert.False(kq.Ok);
        Assert.False(kq.DaKhoiPhuc);
        Assert.Contains("KHÔNG khôi phục", kq.Log);
    }

    [Fact]
    public void TatTuKhoiDongTruoc_BatLaiSauCung_CaKhiLoi()
    {
        foreach (var ops in new[] { new Gia(), new Gia { LoiChep = true } })
        {
            CapNhatMay.Chay(Cai, "0.2.0", ops);
            Assert.Equal("tat", ops.Khoi[0]);                              // trước «dung» (Buoc còn rỗng lúc tắt)
            Assert.Equal("bat:" + ops.Buoc.Count, ops.Khoi[^1]);           // sau bước cuối cùng
            Assert.Equal(2, ops.Khoi.Count);
        }
    }

    [Fact]
    public void KhoiPhuc_TepBiKhoaLanDau_DoiTenRoiChepLai()
    {
        var khoaMotLan = true;
        void Chep(string tu, string dich)
        {
            // lúc khôi phục, exe dịch vụ trong thư mục cài đang bị khoá (SCM vừa bật lại bản mới) ⇒ lần chép đầu lỗi
            if (khoaMotLan && dich.StartsWith(Cai + Path.DirectorySeparatorChar) && dich.EndsWith("AiiGrow.Service.exe"))
            { khoaMotLan = false; throw new IOException("tệp đang được dùng"); }
            File.Copy(tu, dich, true);
        }
        var kq = CapNhatMay.Chay(Cai, "0.2.0", new Gia { LoiChep = true }, Chep);
        Assert.True(kq.DaKhoiPhuc, kq.Log);
        Assert.False(khoaMotLan);
        Assert.Equal("cu-service", File.ReadAllText(Path.Combine(Cai, "AiiGrow.Service.exe")));
        Assert.Single(Directory.GetFiles(Cai, "AiiGrow.Service.exe.cu-*"));  // bản bị khoá được đổi tên, dọn ở lần cập nhật sau
    }

    [Fact]
    public void KhoiPhuc_TepChuaBiDeDangBiGiu_BoQuaVaKhoiPhucDuoc()
    {
        // CI e2e KB8: khay bị giữ (diệt virus) ⇒ chép bản mới lỗi ở khay; khôi phục KHÔNG được chép lại khay (vẫn bị giữ) — nó còn là bản cũ
        void Chep(string tu, string dich)
        {
            if (dich.StartsWith(Cai + Path.DirectorySeparatorChar) && dich.Contains("AiiGrow.Tray.exe")) throw new IOException("tệp đang được dùng");
            File.Copy(tu, dich, true);
        }
        var ops = new Gia { LoiChep = true };
        var kq = CapNhatMay.Chay(Cai, "0.2.0", ops, Chep);
        Assert.True(kq.DaKhoiPhuc, kq.Log);
        Assert.Equal("cu-service", File.ReadAllText(Path.Combine(Cai, "AiiGrow.Service.exe")));
        Assert.Equal("cu-tray", File.ReadAllText(Path.Combine(Cai, "AiiGrow.Tray.exe")));
        Assert.Equal("chay", ops.Buoc[^1]);
    }

    [Fact]
    public void KhoiPhuc_Loi_VanChayLaiDichVu()
    {
        void Chep(string tu, string dich)
        {
            if (dich.StartsWith(Cai + Path.DirectorySeparatorChar) && dich.EndsWith("AiiGrow.Service.exe")) throw new IOException("tệp đang được dùng");
            File.Copy(tu, dich, true);
        }
        var ops = new Gia { LoiChep = true };
        var kq = CapNhatMay.Chay(Cai, "0.2.0", ops, Chep);
        Assert.False(kq.Ok); Assert.False(kq.DaKhoiPhuc);
        Assert.Contains("KHÔNG khôi phục", kq.Log);
        Assert.Equal("chay", ops.Buoc[^1]);   // dịch vụ không bị bỏ ở trạng thái dừng
    }

    [Fact]
    public void ChepDe_ChepLaiVanLoi_TraTenCu()
    {
        var thu = Path.Combine(_goc, "chep-de"); Directory.CreateDirectory(thu);
        var tu = Path.Combine(thu, "moi.exe"); var dich = Path.Combine(thu, "AiiGrow.Service.exe");
        File.WriteAllText(tu, "moi"); File.WriteAllText(dich, "cu");
        // lần 1: tệp đang dùng; lần 2 (sau khi đổi tên): đĩa đầy ⇒ exe cũ phải còn nguyên tên
        Assert.Throws<IOException>(() => CapNhatMay.ChepDe(tu, dich, (_, _) => throw new IOException("đĩa đầy")));
        Assert.Equal("cu", File.ReadAllText(dich));
        Assert.Empty(Directory.GetFiles(thu, "*.cu-*"));
    }

    [Theory]
    [InlineData(true, true, false)]    // bộ cài một tệp + exe cũ của gói zip nằm cạnh trong Downloads ⇒ vẫn dùng nhúng
    [InlineData(true, false, false)]
    [InlineData(false, true, true)]    // bộ cài dạng zip (không nhúng) ⇒ tệp cạnh
    [InlineData(false, false, false)]
    public void ChonNguonGoi(bool coNhung, bool coCanh, bool dungCanh) => Assert.Equal(dungCanh, CapNhatMay.DungTepCanh(coNhung, coCanh));
}

public class TuCapNhatTests
{
    private const string May = "https://aiigrow.aiilab.vn";
    private static readonly string Sha = new('a', 64);
    private static readonly Version Dang = new(0, 2, 0);
    private static BanMoi M(string ver, string url, string? sha = null) => new() { Version = ver, Url = url, Sha256 = sha ?? Sha };

    [Fact]
    public void HopLe()
    {
        Assert.Null(TuCapNhat.KiemManifest(M("0.3.0", May + "/tai/AiiGrow-Setup.exe"), May, Dang));
    }

    [Theory]
    [InlineData("0.2.0", "https://aiigrow.aiilab.vn/a.exe")]                 // cùng bản
    [InlineData("0.1.9", "https://aiigrow.aiilab.vn/a.exe")]                 // bản cũ hơn
    [InlineData("xyz", "https://aiigrow.aiilab.vn/a.exe")]
    [InlineData("0.3.0", "http://aiigrow.aiilab.vn/a.exe")]                  // không https
    [InlineData("0.3.0", "https://ke-xau.example.com/a.exe")]                // host lạ
    [InlineData("0.3.0", "https://aiigrow.aiilab.vn.ke-xau.com/a.exe")]      // giả đuôi tên miền
    [InlineData("0.3.0", "https://abc123.public.blob.vercel-storage.com/tai/AiiGrow-Setup.exe")]   // Blob không còn được nhận
    [InlineData("0.3.0", "file:///C:/a.exe")]
    public void TuChoi(string ver, string url) => Assert.NotNull(TuCapNhat.KiemManifest(M(ver, url), May, Dang));

    // Agent 0.2.9 đang chạy phải nhận 0.2.10 là MỚI HƠN (so số, không so chuỗi); 0.2.10 đang chạy thì bỏ qua 0.2.9.
    [Fact]
    public void BanHaiChuSo_TuCapNhat()
    {
        Assert.Null(TuCapNhat.KiemManifest(M("0.2.10", May + "/tai/AiiGrow-Setup-0.2.10.exe"), May, new Version(0, 2, 9)));
        Assert.NotNull(TuCapNhat.KiemManifest(M("0.2.9", May + "/tai/AiiGrow-Setup-0.2.9.exe"), May, new Version(0, 2, 10)));
    }

    [Theory]
    [InlineData("")]
    [InlineData("abc")]
    [InlineData("zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz")]
    public void TuChoi_ShaHong(string sha) => Assert.NotNull(TuCapNhat.KiemManifest(M("0.3.0", May + "/a.exe", sha), May, Dang));

    [Fact]
    public void TuChoi_KhongCoManifest() => Assert.NotNull(TuCapNhat.KiemManifest(null, May, Dang));

    [Fact]
    public void KhopSha256_DungSai()
    {
        var f = Path.GetTempFileName();
        try
        {
            File.WriteAllText(f, "bo-cai-that");
            var dung = Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(f)));
            Assert.True(TuCapNhat.KhopSha256(f, dung.ToLowerInvariant()));
            Assert.True(TuCapNhat.KhopSha256(f, dung));
            File.WriteAllText(f, "bo-cai-bi-sua");   // tệp bị tráo ⇒ từ chối
            Assert.False(TuCapNhat.KhopSha256(f, dung));
            Assert.False(TuCapNhat.KhopSha256(f, "abc"));
            Assert.False(TuCapNhat.KhopSha256(f + ".khong-co", dung));
        }
        finally { File.Delete(f); }
    }

    // 0.2.12: chu kỳ hỏi bản mới do máy chủ đặt (chuKyKiemPhut), kẹp [5, 1440]; không có trường ⇒ 6 giờ như cũ.
    [Theory]
    [InlineData(null, 360)]
    [InlineData(15.0, 15)]
    [InlineData(360.0, 360)]
    [InlineData(0.0, 5)]
    [InlineData(-3.0, 5)]
    [InlineData(4.0, 5)]
    [InlineData(7.6, 8)]
    [InlineData(6.5, 7)]
    [InlineData(1440.0, 1440)]
    [InlineData(100000.0, 1440)]
    [InlineData(double.NaN, 360)]
    public void ChuKyKiem_KepTrongKhoang(double? phut, int mongDoi) => Assert.Equal(TimeSpan.FromMinutes(mongDoi), TuCapNhat.ChuKyKiem(phut));

    [Fact]
    public void Manifest_DocChuKyKiemPhut()
    {
        var co = System.Text.Json.JsonSerializer.Deserialize<BanMoi>("""{"version":"0.2.12","url":"https://aiigrow.aiilab.vn/a.exe","sha256":"x","chuKyKiemPhut":15}""")!;
        Assert.Equal(15, co.ChuKyKiemPhut);
        var khong = System.Text.Json.JsonSerializer.Deserialize<BanMoi>("""{"version":"0.2.12","url":"https://aiigrow.aiilab.vn/a.exe","sha256":"x"}""")!;
        Assert.Null(khong.ChuKyKiemPhut);
        Assert.Equal(TimeSpan.FromHours(6), TuCapNhat.ChuKyKiem(khong.ChuKyKiemPhut));
    }

    // Máy chủ ghi sai kiểu (thập phân, chuỗi, rác) không được làm hỏng cả manifest — hỏng là agent không bao giờ thấy bản sửa.
    [Theory]
    [InlineData("7.5", 8)]
    [InlineData("\"15\"", 15)]
    [InlineData("\"abc\"", 360)]
    [InlineData("null", 360)]
    [InlineData("{}", 360)]
    [InlineData("true", 360)]
    public void Manifest_ChuKySaiKieu_VanDocDuoc(string giaTri, int mongDoi)
    {
        var m = System.Text.Json.JsonSerializer.Deserialize<BanMoi>("{\"version\":\"0.2.12\",\"url\":\"https://aiigrow.aiilab.vn/a.exe\",\"sha256\":\"x\",\"chuKyKiemPhut\":" + giaTri + "}")!;
        Assert.Equal("0.2.12", m.Version);
        Assert.Equal(TimeSpan.FromMinutes(mongDoi), TuCapNhat.ChuKyKiem(m.ChuKyKiemPhut));
    }

    // Hẹn theo giờ thật: máy ngủ qua giờ hẹn thì thức dậy là kiểm ngay; đồng hồ lùi (Con chỉnh giờ) không đẩy hẹn xa quá một chu kỳ.
    [Fact]
    public void KeTiep_GioThat()
    {
        var bayGio = new DateTimeOffset(2026, 10, 28, 8, 0, 0, TimeSpan.Zero);
        var chuKy = TimeSpan.FromMinutes(15);
        var henCu = bayGio.AddHours(-5);                                   // ngủ 5 giờ, đã quá hẹn
        Assert.True(bayGio >= TuCapNhat.KeTiep(henCu, bayGio, chuKy));
        var henGan = bayGio.AddMinutes(10);
        Assert.Equal(henGan, TuCapNhat.KeTiep(henGan, bayGio, chuKy));
        var henXa = bayGio.AddDays(3);                                     // đồng hồ bị lùi 3 ngày sau khi hẹn
        Assert.Equal(bayGio + chuKy, TuCapNhat.KeTiep(henXa, bayGio, chuKy));
    }
}

public class KyBoCaiTests
{
    private static readonly string Ghim = new('A', 64);
    private static readonly string[] DsGhim = { Ghim };
    private static KetQuaKyBoCai K(string[] ghim, int ma, string? bam) => KyBoCai.Kiem("x.exe", ghim, _ => ma, _ => bam);
    private const int KhongTinCay = unchecked((int)0x800B0109);   // CERT_E_UNTRUSTEDROOT
    private const int KhongCoChuKy = unchecked((int)0x800B0100);  // TRUST_E_NOSIGNATURE

    [Fact]
    public void DungNguoiKyGhim_HopLe() => Assert.Equal(KetQuaKyBoCai.HopLe, K(DsGhim, 0, Ghim.ToLowerInvariant()));

    [Fact]
    public void NhieuGhimKhiDoiChungChi_HopLe() => Assert.Equal(KetQuaKyBoCai.HopLe, K(new[] { new string('B', 64), Ghim }, 0, Ghim));

    [Fact]
    public void NguoiKyKhac_Sai() => Assert.Equal(KetQuaKyBoCai.SaiChuKy, K(DsGhim, 0, new string('B', 64)));

    [Fact]
    public void NguoiKyLaMaMaKhongTinCay_Sai() => Assert.Equal(KetQuaKyBoCai.SaiChuKy, K(DsGhim, KhongTinCay, new string('B', 64)));

    [Fact]   // đúng người ký ghim nhưng chuỗi/kho gốc chưa xác minh được (mạng chặn AIA, kho gốc cũ) ⇒ không xoá bộ cài thật
    public void DungGhimNhungChuoiChuaXacMinh_ChuaKiemDuoc() => Assert.Equal(KetQuaKyBoCai.ChuaKiemDuoc, K(DsGhim, KhongTinCay, Ghim));

    [Theory]
    [InlineData(unchecked((int)0x800B010C))]   // CERT_E_REVOKED
    [InlineData(unchecked((int)0x80096010))]   // TRUST_E_BAD_DIGEST
    [InlineData(unchecked((int)0x800B0111))]   // TRUST_E_EXPLICIT_DISTRUST
    public void DungGhimNhungPhanQuyetXau_Sai(int ma) => Assert.Equal(KetQuaKyBoCai.SaiChuKy, K(DsGhim, ma, Ghim));

    [Fact]
    public void KhongCoChuKy_Sai()
    {
        Assert.Equal(KetQuaKyBoCai.SaiChuKy, K(DsGhim, KhongCoChuKy, null));
        Assert.Equal(KetQuaKyBoCai.SaiChuKy, K(DsGhim, 0, null));
    }

    [Fact]
    public void KhongGoiDuocWinTrust_ChuaKiemDuoc() => Assert.Equal(KetQuaKyBoCai.ChuaKiemDuoc, K(DsGhim, Authenticode.LoiGoi, Ghim));

    [Fact]
    public void KiemNem_ChuaKiemDuoc()
    {
        Assert.Equal(KetQuaKyBoCai.ChuaKiemDuoc, KyBoCai.Kiem("x.exe", DsGhim, _ => throw new IOException("khoá"), _ => Ghim));
        Assert.Equal(KetQuaKyBoCai.ChuaKiemDuoc, KyBoCai.Kiem("x.exe", DsGhim, _ => 0, _ => throw new IOException("khoá")));
    }

    [Theory]
    [InlineData(unchecked((int)0x800B010E))]   // CERT_E_REVOCATION_FAILURE
    [InlineData(unchecked((int)0x80092013))]   // CRYPT_E_REVOCATION_OFFLINE
    public void KhongKiemDuocThuHoi_ChuaKiemDuoc(int ma) => Assert.Equal(KetQuaKyBoCai.ChuaKiemDuoc, K(DsGhim, ma, Ghim));

    [Fact]
    public void ChuaGhim_KhongChan() => Assert.Equal(KetQuaKyBoCai.ChuaGhim, K(Array.Empty<string>(), KhongCoChuKy, null));

    [Fact]
    public void GhimSaiDang_Chan()
    {
        // dán nhầm thumbprint SHA-1 (40 ký tự) ⇒ chặn, không lặng lẽ tắt kiểm
        Assert.Equal(KetQuaKyBoCai.GhimSaiDang, K(new[] { new string('A', 40) }, 0, new string('A', 40)));
        // một mục sai lẫn mục đúng cũng chặn (đổi chứng chỉ gõ nhầm băm mới)
        Assert.Equal(KetQuaKyBoCai.GhimSaiDang, K(new[] { Ghim, "khong-phai-bam" }, 0, Ghim));
        Assert.True(KyBoCai.GhimSaiDang(new[] { new string('A', 40) }));
        Assert.False(KyBoCai.GhimSaiDang(Array.Empty<string>()));
        Assert.False(KyBoCai.GhimSaiDang(DsGhim));
    }

    [Fact]
    public void DanhSachGhimTrongMa_LaBamSha256() => Assert.All(KyBoCai.ThumbprintGhim, g => Assert.True(TuCapNhat.LaSha256(g)));

    [Fact]
    public void TepKhongKy_KhongCoBamNguoiKy()
    {
        var tep = Path.GetTempFileName();
        try { File.WriteAllText(tep, "khong phai PE"); Assert.Null(KyBoCai.BamNguoiKy(tep)); }
        finally { File.Delete(tep); }
    }

    [Fact]
    public void TepKhongKy_WinTrustKhongHopLe()
    {
        var tep = Path.GetTempFileName();
        try { File.WriteAllText(tep, "khong phai PE"); Assert.NotEqual(0, Authenticode.MaWinTrust(tep, coMang: false)); }
        finally { File.Delete(tep); }
    }
}

public class ChanDoanCapNhatTests
{
    private static readonly DateTimeOffset Giao = new(2026, 11, 28, 8, 13, 12, TimeSpan.FromHours(7));

    [Fact]
    public void ChiLayDongTuLucGiao_854()
    {
        var dong = new[]
        {
            "2026-11-27T15:20:00.0000000+07:00  Cài xong (cũ, không lấy)",
            "2026-11-28T08:13:15.1000000+07:00  Bộ cài 0.2.42 bắt đầu: --capnhat --im-lang (tài khoản SYSTEM, pid 42)",
            "2026-11-28T08:13:16.0000000+07:00  Cập nhật im lặng 0.2.42: bước: dừng dịch vụ",
            "2026-11-28T08:14:30.0000000+07:00  Cập nhật im lặng 0.2.42: lỗi: không chạy được dịch vụ:",
            "dòng tiếp theo của lỗi",
            "",
        };
        var kq = ChanDoanCapNhat.DongSau(dong, Giao);
        Assert.DoesNotContain("cũ, không lấy", kq);
        Assert.Contains("bắt đầu: --capnhat", kq);
        Assert.Contains("không chạy được dịch vụ: dòng tiếp theo của lỗi", kq);   // dòng tiếp nối đi theo dòng có giờ
        Assert.Equal(3, kq.Split(" | ").Length);
    }

    [Fact]
    public void KhongCoDong_NoiRoBoCaiKhongChay_854()
    {
        Assert.Contains("không có dòng nào", ChanDoanCapNhat.DongSau(new[] { "2026-11-27T15:20:00.0000000+07:00  cũ" }, Giao));
        Assert.Contains("không có dòng nào", ChanDoanCapNhat.DongSau(Array.Empty<string>(), Giao));
    }

    [Fact]
    public void GiuDongCuoi_VaTranDoDai_854()
    {
        var dong = Enumerable.Range(0, 30).Select(i => Giao.AddSeconds(i).ToString("o") + "  bước " + i);
        var kq = ChanDoanCapNhat.DongSau(dong, Giao, toiDa: 5);
        Assert.Equal(5, kq.Split(" | ").Length);
        Assert.EndsWith("bước 29", kq);
        Assert.True(ChanDoanCapNhat.DongSau(dong, Giao, toiDa: 30, tran: 50).Length <= 51);
    }
    // #854 (03/12): mạng về sau lượt kiểm hỏng vì mạng ⇒ kiểm sớm, không phải khởi động lại dịch vụ. Mốc giờ truyền vào, không đồng hồ thật.
    [Fact]
    public void HenKhiMangVe_LoiManifest_KiemSau15Giay()
    {
        var bayGio = new DateTimeOffset(2026, 12, 3, 15, 30, 0, TimeSpan.Zero);
        var hen = bayGio.AddMinutes(14);                                         // hẹn thử lại 15 phút sau lượt hỏng
        Assert.Equal(bayGio + TuCapNhat.ChoMangOn, TuCapNhat.HenKhiMangVe(hen, bayGio, bayGio.AddMinutes(-1), loiKhiTai: false));
    }

    [Fact]
    public void HenKhiMangVe_KhongCoLoiMang_GiuNguyenHen()
    {
        var bayGio = new DateTimeOffset(2026, 12, 3, 15, 30, 0, TimeSpan.Zero);
        var hen = bayGio.AddHours(5);
        Assert.Equal(hen, TuCapNhat.HenKhiMangVe(hen, bayGio, null, loiKhiTai: false));
    }

    [Fact]
    public void HenKhiMangVe_KhongDayHenRaXa()
    {
        var bayGio = new DateTimeOffset(2026, 12, 3, 15, 30, 0, TimeSpan.Zero);
        var hen = bayGio.AddSeconds(5);                                          // sắp tới giờ kiểm rồi
        Assert.Equal(hen, TuCapNhat.HenKhiMangVe(hen, bayGio, bayGio.AddMinutes(-3), loiKhiTai: false));
    }

    [Fact]
    public void HenKhiMangVe_DutKhiTai_ChoDu10PhutSauLanDut()
    {
        var bayGio = new DateTimeOffset(2026, 12, 3, 15, 30, 0, TimeSpan.Zero);
        var hen = bayGio.AddMinutes(58);                                         // tải đứt ⇒ hẹn 1 giờ
        // mạng về 2 phút sau lần đứt ⇒ tải lại lúc lần đứt + 10 phút, không ngay (Wi-Fi chập chờn không thành vòng tải 182 MB)
        Assert.Equal(bayGio.AddMinutes(8), TuCapNhat.HenKhiMangVe(hen, bayGio, bayGio.AddMinutes(-2), loiKhiTai: true));
        // mạng về 30 phút sau lần đứt ⇒ tải lại sau 15 giây
        Assert.Equal(bayGio + TuCapNhat.ChoMangOn, TuCapNhat.HenKhiMangVe(hen, bayGio, bayGio.AddMinutes(-30), loiKhiTai: true));
    }

    [Theory]
    [InlineData(1, 1)]
    [InlineData(2, 2)]
    [InlineData(3, 4)]
    [InlineData(4, 8)]
    [InlineData(5, 15)]
    [InlineData(40, 15)]
    public void ThuLaiKhiLoiMang_DayLucDauTranChuKy(int lan, int phut) =>
        Assert.Equal(TimeSpan.FromMinutes(phut), TuCapNhat.ThuLaiKhiLoiMang(lan, TimeSpan.FromMinutes(15)));

    [Fact]
    public void ThuLaiKhiLoiMang_KhongQuaChuKyMayChu() =>
        Assert.Equal(TimeSpan.FromMinutes(5), TuCapNhat.ThuLaiKhiLoiMang(4, TimeSpan.FromMinutes(5)));

    [Fact]
    public void LaLoiMang_PhanBietLoiMangVoiLoiKhac()
    {
        Assert.True(TuCapNhat.LaLoiMang(new HttpRequestException("No such host is known")));
        Assert.True(TuCapNhat.LaLoiMang(new TaskCanceledException("timeout")));
        Assert.True(TuCapNhat.LaLoiMang(new InvalidOperationException("bọc", new System.Net.Sockets.SocketException())));
        Assert.False(TuCapNhat.LaLoiMang(new System.Text.Json.JsonException("thân lạ")));
        Assert.False(TuCapNhat.LaLoiMang(new UnauthorizedAccessException()));
        // máy chủ trả mã lỗi (503 / 404) không phải mất mạng — không thử lại dày dồn tải lên máy chủ
        Assert.False(TuCapNhat.LaLoiMang(new HttpRequestException("503", null, System.Net.HttpStatusCode.ServiceUnavailable)));
        Assert.False(TuCapNhat.LaLoiMang(new HttpRequestException("404", null, System.Net.HttpStatusCode.NotFound)));
        // lỗi đĩa (đầy, tệp bị khoá) không phải mất mạng; luồng HTTP đứt thì là
        Assert.False(TuCapNhat.LaLoiMang(new IOException("There is not enough space on the disk.")));
        Assert.True(TuCapNhat.LaLoiMang(new IOException("Unable to read data from the transport connection", new System.Net.Sockets.SocketException(10054))));
        Assert.True(TuCapNhat.LaLoiMang(new HttpIOException(HttpRequestError.ResponseEnded)));
    }
}
