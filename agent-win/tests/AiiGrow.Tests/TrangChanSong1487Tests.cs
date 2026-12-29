using System.Net;
using System.Text;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1487: con xin Ba Mẹ ngay trên trang chặn — nhận ra trang có vé, mở app theo nút trên trang, khi nào xin vé, báo trang đã mở. Mốc giờ truyền vào.</summary>
public class TrangChanSong1487Tests
{
    private static readonly DateTimeOffset T = new(2026, 12, 28, 16, 0, 0, TimeSpan.FromHours(7));
    private const string Gio = "\u200b\u200c\u200b\u200b\u200c\u200c\u200b\u200b\u200c\u200b\u200b\u200c", Gio2 = "\u200b\u200c\u200b\u200b\u200c\u200c\u200b\u200b\u200c\u200b\u200c\u200b";
    private const string Song = TrangChanSong.Dau + Gio, Edge = " - Hồ sơ 1 - Microsoft\u200b Edge";
    private static readonly string Ve = new('a', 43);

    private static LuatTrang Luat() => new(Array.Empty<string>(), new[] { "vioedu.vn" }, true, "aiigrow.aiilab.vn", new[] { "youtube.com" }, HetSao: true);

    [Theory]
    [InlineData("AiiGrow · Trang youtube.com chưa được mở")]
    [InlineData("AiiGrow · Đang chờ Ba Mẹ trả lời")]
    [InlineData("AiiGrow · Ba Mẹ cho mở rồi")]
    [InlineData("AiiGrow · Ba Mẹ chưa cho mở")]
    [InlineData("AiiGrow · Con hết sao rồi")]
    [InlineData("AiiGrow · Ba Mẹ cho vay rồi")]
    [InlineData("AiiGrow · Nghỉ một chút nhé")]
    [InlineData("AiiGrow · Mở AiiGrow")]
    public void TrangCoVe_KhongConLaViPham_OMoiTrinhDuyet(string tieuDe)
    {
        foreach (var duoi in new[] { "", Edge, " và 3 trang khác - Cá nhân - Microsoft\u200b Edge", " - Google Chrome", " - Cốc Cốc" })
        {
            Assert.True(TrangChanSong.La(tieuDe + Song + duoi), duoi);
            Assert.False(XetTrang.Xet(tieuDe + Song + duoi, Luat(), _ => HostTab.Khong).ViPham, duoi);
        }
    }

    [Fact]
    public void TrangChu_VanLaViPham_DeKhayXinVeHoacHienHop()
    {
        const string chu = "AiiGrow · Trang youtube.com chưa được mở";
        foreach (var t in new[] { chu + Edge, chu + Gio + Edge })
        {
            Assert.False(TrangChanSong.La(t));
            var x = XetTrang.Xet(t, Luat(), _ => HostTab.Khong);
            Assert.True(x.ViPham);
            Assert.Equal(NguonTrang.TrangAiiGrow, x.Nguon);
        }
    }

    [Fact]
    public void TieuDeLa_KhongDuocCoiLaTrangCoVe()
    {
        Assert.False(TrangChanSong.La(null));
        Assert.False(TrangChanSong.La("Phim hay" + Song + " - YouTube" + Edge));
        Assert.False(TrangChanSong.La("AiiGrow · Phim hay" + Song + " - YouTube" + Edge));
        Assert.False(TrangChanSong.La("AiiGrow · Con hết sao rồi" + Song + "\u200b"));
        Assert.False(TrangChanSong.La("AiiGrow · Con hết sao rồi - YouTube" + Song));
    }

    // ------------------------------------------------------------------ ca 9: ba nút mở app

    [Theory]
    [InlineData("AiiGrow · Mở AiiGrow", LenhMoApp.App)]
    [InlineData("AiiGrow · Mở nhiệm vụ", LenhMoApp.NhiemVu)]
    [InlineData("AiiGrow · Mở tin nhắn", LenhMoApp.TinNhan)]
    [InlineData("AiiGrow · Đang chờ Ba Mẹ trả lời", LenhMoApp.Khong)]
    [InlineData("AiiGrow · Trang youtube.com chưa được mở", LenhMoApp.Khong)]
    public void NutMoApp_DungMuc(string tieuDe, LenhMoApp lenh) => Assert.Equal(lenh, new NhipMoApp().Nhan(tieuDe + Song + Edge));

    [Fact]
    public void NutMoApp_MotLanBamMoMotLan_KhongDauThiBoQua()
    {
        var n = new NhipMoApp();
        Assert.Equal(LenhMoApp.NhiemVu, n.Nhan("AiiGrow · Mở nhiệm vụ" + Song + Edge));
        Assert.Equal(LenhMoApp.Khong, n.Nhan("AiiGrow · Mở nhiệm vụ" + Song + Edge));
        Assert.Equal(LenhMoApp.Khong, n.Nhan("AiiGrow · Mở nhiệm vụ" + Song + " và 2 trang khác" + Edge));   // mở thêm tab, chưa bấm lại
        Assert.Equal(LenhMoApp.Khong, n.Nhan("AiiGrow · Con hết sao rồi" + Song + Edge));
        Assert.Equal(LenhMoApp.NhiemVu, n.Nhan("AiiGrow · Mở nhiệm vụ" + TrangChanSong.Dau + Gio2 + Edge));   // bấm lần nữa
        Assert.Equal(LenhMoApp.Khong, n.Nhan("AiiGrow · Mở tin nhắn - Google Search" + Edge));
    }

    // ------------------------------------------------------------------ địa chỉ kèm vé

    [Fact]
    public void Url_VeNamSauDauThang_VeSaiDangThiBo()
    {
        const string goc = "https://aiigrow.aiilab.vn/trang-chan?trang=youtube.com";
        Assert.Equal(goc + "#ve=" + Ve, TrangChanVi.Url("aiigrow.aiilab.vn", "youtube.com", ve: Ve));
        Assert.Equal(goc + "&ly=het_sao#ve=" + Ve, TrangChanVi.Url("aiigrow.aiilab.vn", "youtube.com", null, TrangXet.MaHetSao, Ve));
        foreach (var x in new[] { null, "", "ngan", Ve + "&x=1", Ve + "\n" }) Assert.Equal(goc, TrangChanVi.Url("aiigrow.aiilab.vn", "youtube.com", ve: x));
        Assert.Null(TrangChanVi.Url("aiigrow.aiilab.vn", "youtube.com", new[] { "aiilab.vn" }, null, Ve));
    }

    // ------------------------------------------------------------------ ca 1, 10: xin vé hay hộp nổi

    [Fact]
    public void XinVe_MatMang_HopDangMo_HetLuot_ThiKhong()
    {
        var n = new NhipVe();
        Assert.True(n.Nen("youtube.com", TrangXet.MaChuaCo, false, false, T));
        Assert.True(n.Nen("youtube.com", TrangXet.MaHetSao, false, false, T));
        Assert.False(n.Nen("youtube.com", TrangXet.MaGioiHan, false, false, T));
        Assert.False(n.Nen("youtube.com", TrangXet.MaChuaCo, matMang: true, false, T));
        Assert.False(n.Nen("youtube.com", TrangXet.MaChuaCo, false, hopMo: true, T));
    }

    [Fact]
    public void XinVe_KhongSong_GianDan_SongRoi_XinLaiNgay()
    {
        var n = new NhipVe();
        bool Nen(int giay) => n.Nen("youtube.com", TrangXet.MaChuaCo, false, false, T.AddSeconds(giay));
        n.DaXin("youtube.com", T);
        Assert.False(Nen(19)); Assert.True(Nen(20));
        Assert.True(n.Nen("y8.com", TrangXet.MaChuaCo, false, false, T));   // trang khác không bị giãn theo
        n.DaXin("youtube.com", T.AddSeconds(20));
        Assert.False(Nen(79)); Assert.True(Nen(80));
        n.DaXin("youtube.com", T.AddSeconds(80)); n.DaXin("youtube.com", T.AddSeconds(380));
        Assert.False(Nen(679)); Assert.True(Nen(680));
        n.Song("YouTube.com");
        Assert.True(Nen(381));
        n.DaXin("youtube.com", T); n.DatLai();   // đổi bé
        Assert.True(Nen(1));
    }

    [Fact]
    public void TrangSongVeTrangChu_LaMotLanVaoMoi()
    {
        var n = new NhipHopTrang();
        Assert.True(n.NenHien(TrangXet.MaChuaCo, "y8.com", "y8.com", false, false, T));
        n.DaChuyen("y8.com");
        n.TrangSong();
        Assert.True(n.NenHien(TrangXet.MaChuaCo, "y8.com", "AiiGrow a", true, false, T.AddSeconds(30)));   // mất mạng giữa chừng ⇒ hộp nổi hiện ngay
    }

    // ------------------------------------------------------------------ hết giờ chờ: có bật hộp nổi không, theo tab con đang xem lúc đó

    private const string UrlVe = "https://aiigrow.aiilab.vn/trang-chan?trang=youtube.com#ve=x";

    [Theory]
    [InlineData("AiiGrow · Trang youtube.com chưa được mở" + Gio + Edge, true)]     // trang chữ của đúng trang (vé bị từ chối)
    [InlineData("www.youtube.com" + Edge, true)]                                    // vẫn ở trang lỗi, chưa chuyển được
    [InlineData("aiigrow.aiilab.vn" + Edge, true)]                                  // mất mạng: trang lỗi mang tên máy chủ
    [InlineData("Bài tập Toán - Google Tài liệu" + Edge, false)]
    [InlineData("y8.com" + Edge, false)]
    [InlineData("AiiGrow · Trang y8.com chưa được mở" + Gio + Edge, false)]
    [InlineData("AiiGrow · Đang chờ Ba Mẹ trả lời" + Song + Edge, false)]           // vừa sống lên
    [InlineData("", false)]
    [InlineData(null, false)]
    public void HetGioCho_ChiBatHopKhiConOTrangDo(string? tieuDe, bool can) => Assert.Equal(can, TrangChanSong.CanHopNoi(tieuDe, "youtube.com", UrlVe));

    [Fact]
    public void HetGioCho_TrangThatConMo_HoacMucCoWww()
    {
        Assert.True(TrangChanSong.CanHopNoi("Phim hay - YouTube" + Edge, "youtube.com", null, "(3) Phim hay - YouTube" + Edge));
        Assert.False(TrangChanSong.CanHopNoi("Phim khác - YouTube" + Edge, "youtube.com", null, "Phim hay - YouTube" + Edge));
        Assert.True(TrangChanSong.CanHopNoi("AiiGrow · Trang vio.edu.vn chưa được mở" + Edge, "www.vio.edu.vn", UrlVe));
    }

    // ------------------------------------------------------------------ câu trả lời của Ba Mẹ: trang đã hiện hay cần hộp

    private static KetQuaTin Kq(string loai, string ten = "") => new(loai, ten, null, null, null);
    private static readonly string[] HaiVe = { "youtube.com", "y8.com" };
    private const string Cho = "AiiGrow · Đang chờ Ba Mẹ trả lời" + Song + Edge, HetSao = "AiiGrow · Con hết sao rồi" + Song + Edge;

    [Fact]
    public void TinVaySao_ChiBoHopKhiTrangDangOPhanSao()
    {
        var m = new ManTrangSong();
        m.Nhan("AiiGrow · Trang youtube.com chưa được mở" + Song + Edge); m.Nhan(Cho);   // đang chờ mở trang, lời xin vay gửi từ app
        Assert.False(m.DaHien(Kq("cho_vay"), HaiVe)); Assert.False(m.DaHien(Kq("chua_vay"), HaiVe));
        m.Nhan(HetSao); m.Nhan(Cho);
        Assert.True(m.DaHien(Kq("chua_vay"), HaiVe));
        m.Nhan("AiiGrow · Mở nhiệm vụ" + Song + Edge); m.Nhan("");                       // sang app rồi quay lại
        m.Nhan(Cho);
        Assert.True(m.DaHien(Kq("cho_vay"), HaiVe));
        m.Nhan("Bài tập Toán - Google Tài liệu" + Edge); m.Nhan(Cho);                    // sang trang khác ⇒ quên
        Assert.False(m.DaHien(Kq("cho_vay"), HaiVe));
        m.Mo("youtube.com", TrangXet.MaHetSao);
        Assert.True(m.DaHien(Kq("cho_vay"), HaiVe));
    }

    [Fact]
    public void TinMoTrang_ChiBoHopKhiDungTrangDangXem()
    {
        var m = new ManTrangSong();
        m.Mo("youtube.com", TrangXet.MaChuaCo); m.Nhan(Cho);
        Assert.True(m.DaHien(Kq("da_them", "YouTube"), HaiVe));
        Assert.True(m.DaHien(Kq("chua_them", "youtube.com"), HaiVe));
        Assert.False(m.DaHien(Kq("da_them", "y8.com"), HaiVe));    // trang kia còn vé nhưng con không xem
        Assert.False(m.DaHien(Kq("trao_qua", "youtube.com"), HaiVe));
        m.Nhan(HetSao);
        Assert.False(m.DaHien(Kq("da_them", "YouTube"), HaiVe));   // màn hết sao không nói Ba Mẹ đã cho mở
        m.Quen();                                                  // khay vừa chạy lại: chưa biết trang nào ⇒ theo các trang còn vé
        Assert.True(m.DaHien(Kq("da_them", "y8.com"), HaiVe));
        Assert.False(m.DaHien(Kq("da_them", "Paint"), HaiVe));
    }

    // ------------------------------------------------------------------ «Vào» giữ «www.»

    [Theory]
    [InlineData("www.youtube.com - Hồ sơ 1 - Microsoft Edge", "youtube.com", true)]
    [InlineData("https://www.vio.edu.vn/a?b=1 - Google Chrome", "www.vio.edu.vn", true)]
    [InlineData("youtube.com", "youtube.com", false)]
    [InlineData("m.youtube.com", "youtube.com", false)]
    [InlineData("www.y8.com", "youtube.com", false)]
    [InlineData("AiiGrow · Trang youtube.com chưa được mở", "youtube.com", false)]
    public void GiuWww_ChiKhiConVaoDungDiaChiDo(string tieuDe, string mien, bool co)
    {
        const string goc = "https://x.vn/trang-chan?trang=a.vn";
        Assert.Equal(goc + (co ? "&www=1" : "") + "#ve=" + Ve, TrangChanVi.GiuWww(goc + "#ve=" + Ve, tieuDe, mien));
        Assert.Equal(goc + (co ? "&www=1" : ""), TrangChanVi.GiuWww(goc, tieuDe, mien));
    }

    // ------------------------------------------------------------------ ca 3, 6: báo máy chủ trang đã mở

    private static Dictionary<string, string> Tt(params (string M, string T)[] ds) => ds.ToDictionary(x => x.M, x => x.T);

    [Fact]
    public void BaoTrang_KhiDoi_VaDinhKy()
    {
        var s = new SoVeTrang();
        s.Them("na", "youtube.com");
        Assert.Equal(new[] { "youtube.com" }, s.Ds("na"));
        Assert.Single(s.CanBao("na", Tt(("youtube.com", "het_sao")), T)!);
        Assert.Null(s.CanBao("na", Tt(("youtube.com", "het_sao")), T.AddSeconds(3)));
        Assert.Null(s.CanBao("na", Tt(), T.AddSeconds(4)));                                       // luật mở rồi, trình duyệt chưa nhận ⇒ chưa báo
        Assert.Equal("mo", s.CanBao("na", Tt(("youtube.com", "mo")), T.AddSeconds(6))![0].Value);
        Assert.Null(s.CanBao("na", Tt(("youtube.com", "mo")), T.AddSeconds(20)));
        Assert.Single(s.CanBao("na", Tt(("youtube.com", "mo")), T.AddSeconds(21))!);
    }

    [Fact]
    public void BaoTrang_GoiHong_LuotSauBaoLai()
    {
        var s = new SoVeTrang();
        s.Them("na", "youtube.com");
        var ds = s.CanBao("na", Tt(("youtube.com", "mo")), T)!;
        s.Hong(ds);
        Assert.Single(s.CanBao("na", Tt(("youtube.com", "mo")), T.AddSeconds(3))!);
    }

    [Fact]
    public void BaoTrang_DichVuVuaChayLai_HoiMayChu_TheoDanhSachTraVe()
    {
        var s = new SoVeTrang();
        Assert.Empty(s.CanBao("na", Tt(), T)!);
        Assert.Null(s.CanBao("na", Tt(), T.AddSeconds(3)));
        s.Nap("na", new[] { "youtube.com", "y8.com" });
        Assert.Equal(2, s.CanBao("na", Tt(("youtube.com", "mo"), ("y8.com", "chua_co")), T.AddSeconds(6))!.Count);
        s.Nap("na", new[] { "y8.com" });
        Assert.Equal(new[] { "y8.com" }, s.Ds("na"));
        Assert.Null(s.CanBao("na", Tt(("youtube.com", "chua_co")), T.AddSeconds(9)));
    }

    [Fact]
    public void BaoTrang_DoiBe_QuenTrangCuaBeTruoc()   // ca 12
    {
        var s = new SoVeTrang();
        s.Them("na", "youtube.com");
        Assert.Empty(s.Ds("bi"));
        Assert.Empty(s.CanBao("bi", Tt(("youtube.com", "mo")), T)!);
    }

    [Fact]
    public void TinHieuChinhSach_ChiTinhKhiPhatSauLucGhiLuat()
    {
        Assert.True(QuyenHieuLuc.TinHieuDaGom(tinHieuLuc: 200, mocLuc: 100));
        Assert.True(QuyenHieuLuc.TinHieuDaGom(100, 100));
        Assert.False(QuyenHieuLuc.TinHieuDaGom(99, 100));   // tín hiệu của lần áp trước
        Assert.False(QuyenHieuLuc.TinHieuDaGom(0, 100));
        Assert.False(QuyenHieuLuc.TinHieuDaGom(200, 0));    // dịch vụ bản cũ không gửi mốc
    }

    // ------------------------------------------------------------------ gọi máy chủ

    private sealed class Gia : HttpMessageHandler
    {
        private readonly HttpStatusCode _ma; private readonly string _tra;
        public string? Duong, Than, Quyen;
        public Gia(string tra, HttpStatusCode ma = HttpStatusCode.OK) { _tra = tra; _ma = ma; }
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct)
        {
            Duong = r.RequestUri!.AbsolutePath; Quyen = r.Headers.Authorization?.ToString(); Than = await r.Content!.ReadAsStringAsync(ct);
            return new(_ma) { Content = new StringContent(_tra, Encoding.UTF8, "application/json") };
        }
    }

    [Fact]
    public async Task XinVe_GuiTenMienVaLyDo_KhongGuiTenBe()
    {
        var g = new Gia($$"""{"ve":"{{Ve}}","hetHan":"2026-12-28T10:00:00Z"}""");
        using var api = new ApiClient("https://x.vn", "token-may", g);
        Assert.Equal(Ve, await api.VeTrangChanAsync("youtube.com", "het_sao"));
        Assert.Equal("/api/device/trang-chan/ve", g.Duong);
        Assert.Equal("Bearer token-may", g.Quyen);
        Assert.Equal("""{"trang":"youtube.com","ly":"het_sao"}""", g.Than);
    }

    [Fact]
    public async Task XinVe_MayChuCu_HoacVeLa_LaLoi()
    {
        using var cu = new ApiClient("https://x.vn", "t", new Gia("""{"error":"khong_co_duong"}""", HttpStatusCode.NotFound));
        await Assert.ThrowsAsync<ApiException>(() => cu.VeTrangChanAsync("youtube.com", null));
        using var la = new ApiClient("https://x.vn", "t", new Gia("""{"ve":"a b"}"""));
        await Assert.ThrowsAsync<ApiException>(() => la.VeTrangChanAsync("youtube.com", null));
    }

    [Fact]
    public async Task BaoTrang_DungThan_TraDanhSach()
    {
        var g = new Gia("""{"trang":["youtube.com"]}""");
        using var api = new ApiClient("https://x.vn", "t", g);
        Assert.Equal(new[] { "youtube.com" }, await api.BaoTrangChanAsync(Tt(("youtube.com", "mo"))));
        Assert.Equal("/api/device/trang-chan/may", g.Duong);
        Assert.Equal("""{"ds":[{"trang":"youtube.com","tinhTrang":"mo"}]}""", g.Than);
    }
}
