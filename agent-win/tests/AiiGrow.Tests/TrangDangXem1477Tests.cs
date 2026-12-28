using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1477, #1478, #1479, #1480: trang con đang xem thuộc loại nào, khi nào chuyển tab, khi nào bật hộp. Mốc giờ truyền vào.</summary>
public class TrangDangXem1477Tests
{
    private static readonly DateTimeOffset T = new(2026, 12, 28, 16, 0, 0, TimeSpan.FromHours(7));
    private const string MayChu = "aiigrow.aiilab.vn";
    private static readonly string[] Cho = { "vioedu.vn", "google.com" };

    private static LuatTrang Luat(bool hetSao = false, bool gioiHan = false, bool khop = true, string[]? tinhPhut = null, string[]? chan = null, bool theoDanhSach = true)
    {
        var tinh = tinhPhut ?? new[] { "youtube.com" };
        // còn sao: trang «Tính phút» nằm trong danh sách cho; hết sao: bị rút ra
        return new(chan ?? Array.Empty<string>(), hetSao ? Cho : Cho.Concat(tinh).ToArray(), theoDanhSach, MayChu, tinh, hetSao, gioiHan, khop);
    }

    private static Func<string, HostTab> LichSu(params (string TieuDe, string[] Host)[] ds)
        => t => ds.FirstOrDefault(x => x.TieuDe == t).Host is { } h ? new HostTab(h, true) : HostTab.Khong;

    private static readonly Func<string, HostTab> Video = LichSu(("Phim hay - YouTube", new[] { "www.youtube.com" }), ("Bài 5 - VioEdu", new[] { "vioedu.vn" }));

    private static void La(TrangXet x, LoaiTrang loai, string? mien, NguonTrang nguon)
    {
        Assert.Equal(loai, x.Loai);
        Assert.Equal(mien, x.Mien);
        Assert.Equal(nguon, x.Nguon);
    }

    // ------------------------------------------------------------------ #1477: trang thật đang mở

    [Fact]
    public void DangXemYouTube_ConSao_LaTinhPhut()
    {
        var x = XetTrang.Xet("(3) Phim hay - YouTube - Microsoft Edge", Luat(), Video);
        La(x, LoaiTrang.TinhPhut, "youtube.com", NguonTrang.DangMo);
        Assert.True(x.DangChoiTinhPhut);
        Assert.False(x.ViPham);
        Assert.Equal("YouTube", XetTrang.Ten(x.Mien));
    }

    [Fact]
    public void DangXemYouTube_HetSao_PhaiChuyen_VioEduGiuNguyen()
    {
        var x = XetTrang.Xet("Phim hay - YouTube - Google Chrome", Luat(hetSao: true), Video);
        La(x, LoaiTrang.HetSao, "youtube.com", NguonTrang.DangMo);
        Assert.True(x.ViPham);
        La(XetTrang.Xet("Bài 5 - VioEdu - Google Chrome", Luat(hetSao: true), Video), LoaiTrang.Duoc, "vioedu.vn", NguonTrang.DangMo);
    }

    [Fact]
    public void DangXemYouTube_BaMeBoTrang_ChuaCo_ChiKhiTrinhDuyetDaTheoLuatMoi()
    {
        var bo = new[] { "poki.com" };
        La(XetTrang.Xet("Phim hay - YouTube", Luat(tinhPhut: bo), Video), LoaiTrang.ChuaCo, "youtube.com", NguonTrang.DangMo);
        // Ba Mẹ vừa đổi danh sách, luật đang áp còn là bản cũ ⇒ chưa đụng tab (có thể Ba Mẹ vừa mở lại trang)
        Assert.False(XetTrang.Xet("Phim hay - YouTube", Luat(tinhPhut: bo, khop: false), Video).ViPham);
    }

    [Fact]
    public void GioiHanGio_KhacHetSao()
        => La(XetTrang.Xet("Phim hay - YouTube", Luat(hetSao: true, gioiHan: true), Video), LoaiTrang.GioiHan, "youtube.com", NguonTrang.DangMo);

    [Fact]
    public void CungTieuDe_ONhieuTrang_KhongKetLuan()
    {
        var ls = LichSu(("Trang chủ", new[] { "www.youtube.com", "vioedu.vn" }), ("Đăng nhập", new[] { "poki.com", "y8.com" }));
        Assert.False(XetTrang.Xet("Trang chủ", Luat(hetSao: true), ls).ViPham);
        Assert.Equal(LoaiTrang.ChuaCo, XetTrang.Xet("Đăng nhập", Luat(), ls).Loai);
    }

    [Fact]
    public void KhongApLuatWeb_KhongTrangNaoViPham()
    {
        var l = new LuatTrang(null, null, false, MayChu, new[] { "youtube.com" }, HetSao: true);
        Assert.False(XetTrang.Xet("Phim hay - YouTube", l, Video).ViPham);
    }

    [Fact]
    public void ChuaCoTrongLichSu_KhongRo() => Assert.Equal(LoaiTrang.KhongRo, XetTrang.Xet("Trang lạ - Google Chrome", Luat(hetSao: true), Video).Loai);

    [Theory]
    [InlineData("music.youtube.com", LoaiTrang.ChuaCo, "music.youtube.com")]   // mục chặn cụ thể hơn thắng
    [InlineData("m.youtube.com", LoaiTrang.TinhPhut, "youtube.com")]
    [InlineData("youtu.be", LoaiTrang.TinhPhut, "youtube.com")]
    [InlineData("mail.google.com", LoaiTrang.Duoc, "mail.google.com")]
    [InlineData("www.tiktok.com", LoaiTrang.ChuaCo, "tiktok.com")]
    [InlineData("aiigrow.aiilab.vn", LoaiTrang.Duoc, "aiigrow.aiilab.vn")]
    public void PhanLoaiHost(string host, LoaiTrang loai, string muc)
        => Assert.Equal((loai, muc), XetTrang.PhanLoai(host, Luat(chan: new[] { "music.youtube.com" })));

    // ------------------------------------------------------------------ trang lỗi của trình duyệt, /trang-chan, tab mới

    [Fact]
    public void TrangLoi_HetSao_KhongPhaiChuaCoTrongDanhSach()
    {
        La(XetTrang.Xet("www.youtube.com - Hồ sơ 1 - Microsoft Edge", Luat(hetSao: true), Video), LoaiTrang.HetSao, "youtube.com", NguonTrang.TrangLoi);
        La(XetTrang.Xet("tiktok.com - Microsoft Edge", Luat(hetSao: true), Video), LoaiTrang.ChuaCo, "tiktok.com", NguonTrang.TrangLoi);
    }

    [Fact]
    public void TrangLoi_VuaCoSaoLai_KhongHoi()
    {
        // đã có sao nhưng trình duyệt chưa kịp gỡ chặn
        var l = new LuatTrang(Array.Empty<string>(), Cho, true, MayChu, new[] { "youtube.com" }, HetSao: false);
        Assert.False(XetTrang.Xet("youtube.com - Microsoft Edge", l, Video).ViPham);
    }

    [Theory]
    [InlineData("ntp.msn.com - Microsoft Edge")]
    [InlineData("ntp.msn.com - Hồ sơ 1 - Microsoft Edge")]
    [InlineData("https://ntp.msn.com/edge/ntp?locale=vi - Microsoft Edge")]
    [InlineData("edge://newtab - Microsoft Edge")]
    [InlineData("chrome://newtab - Google Chrome")]
    [InlineData("coccoc://newtab - Cốc Cốc")]
    public void TabMoi_KhongThanhLoiXin(string tieuDe)
    {
        var x = XetTrang.Xet(tieuDe, Luat(), Video);
        Assert.Equal(LoaiTrang.TabMoi, x.Loai);
        Assert.False(x.ViPham);
        Assert.Null(x.MaLoai);
    }

    [Fact]
    public void TrangChanAiiGrow_DocTenMienTrongTieuDe()
    {
        const string dau = "\u200b\u200c\u200c";
        La(XetTrang.Xet($"AiiGrow · Trang tiktok.com chưa được mở{dau} - Hồ sơ 1 - Microsoft Edge", Luat(), Video), LoaiTrang.ChuaCo, "tiktok.com", NguonTrang.TrangAiiGrow);
        La(XetTrang.Xet("AiiGrow · Trang youtube.com chưa được mở - Google Chrome", Luat(hetSao: true), Video), LoaiTrang.HetSao, "youtube.com", NguonTrang.TrangAiiGrow);
        // Ba Mẹ đã mở / đã có sao ⇒ không còn hộp
        Assert.False(XetTrang.Xet("AiiGrow · Trang youtube.com chưa được mở", Luat(), Video).ViPham);
        Assert.Null(XetTrang.MienTrangAiiGrow("AiiGrow · Trang này chưa được mở"));
        Assert.Null(XetTrang.MienTrangAiiGrow("Hôm nay · AiiGrow"));
    }

    [Fact]
    public void DiaChiTrangChan_KemLyDo()
    {
        Assert.EndsWith("/trang-chan?trang=youtube.com&ly=het_sao", TrangChanVi.Url("https://" + MayChu, "youtube.com", null, TrangXet.MaHetSao));
        Assert.EndsWith("/trang-chan?trang=youtube.com", TrangChanVi.Url("https://" + MayChu, "youtube.com", null, TrangXet.MaChuaCo));
    }

    [Theory]
    [InlineData("(4) Phim hay - YouTube - Google Chrome", "Phim hay - YouTube - Google Chrome", true)]
    [InlineData("Bài 5 - VioEdu - Google Chrome", "Phim hay - YouTube - Google Chrome", false)]
    [InlineData("", "", false)]
    public void CungTab_ConSangTabKhacThiKhongGo(string nay, string daXet, bool mong) => Assert.Equal(mong, TrangChanVi.CungTab(nay, daXet));

    // ------------------------------------------------------------------ tiêu đề ⇒ trang

    private static WebVisit Ghe(string url, string tieuDe, bool cuoi = true) => new(url, T, 0, tieuDe, cuoi);

    [Fact]
    public void NhanTrang_KhopDungTieuDe_BoChangChuyenHuong()
    {
        var n = new NhanTrang();
        n.Nap(new[] { Ghe("https://www.youtube.com/watch?v=1", "Phim hay - YouTube"), Ghe("https://t.co/abc", "Phim hay - YouTube", cuoi: false), Ghe("file:///C:/a.html", "Tệp") }, T);
        Assert.Equal(new[] { "www.youtube.com" }, n.Tim("Phim hay - YouTube", T).Host);
        Assert.Empty(n.Tim("Tệp", T).Host);
    }

    [Fact]
    public void NhanTrang_TieuDeMoi_XinDocLai_ToiDaHaiLan()
    {
        var n = new NhanTrang();
        n.Nap(Array.Empty<WebVisit>(), T);
        Assert.Empty(n.Tim("Mới", T).Host);
        Assert.False(n.CanDoc(T.AddSeconds(5)));   // trình duyệt chưa kịp ghi lịch sử
        Assert.True(n.CanDoc(T.AddSeconds(13)));
        n.Nap(Array.Empty<WebVisit>(), T.AddSeconds(13));
        Assert.False(n.CanDoc(T.AddSeconds(20)));
        Assert.True(n.CanDoc(T.AddSeconds(41)));
        n.Nap(Array.Empty<WebVisit>(), T.AddSeconds(41));
        Assert.False(n.CanDoc(T.AddSeconds(600)));
    }

    [Fact]
    public void NhanTrang_DuoiTenHoSo_ChiSauKhiDaDocLai()
    {
        var n = new NhanTrang();
        var ls = new[] { Ghe("https://www.youtube.com/watch?v=1", "Phim hay - YouTube") };
        n.Nap(ls, T);
        Assert.Empty(n.Tim("Phim hay - YouTube - Bé Na", T.AddSeconds(1)).Host);
        n.Nap(ls, T.AddSeconds(14));
        Assert.Equal(new[] { "www.youtube.com" }, n.Tim("Phim hay - YouTube - Bé Na", T.AddSeconds(15)).Host);
    }

    private static readonly WebVisit Roblox = Ghe("https://www.roblox.com/login", "Đăng nhập");
    private static readonly WebVisit Hoc = Ghe("https://vioedu.vn/login", "Đăng nhập");
    private static LuatTrang HetSaoRoblox() => Luat(hetSao: true, tinhPhut: new[] { "roblox.com" });
    private static TrangXet XetLuc(NhanTrang n, string tieuDe, int giay, LuatTrang? l = null) => XetTrang.Xet(tieuDe, l ?? HetSaoRoblox(), t => n.Tim(t, T.AddSeconds(giay)));

    [Fact]
    public void TrungTieuDeVoiTrangCu_ChuaDocLaiLichSu_ChuaViPham()
    {
        var n = new NhanTrang();
        n.Nap(new[] { Roblox }, T);
        Assert.False(XetLuc(n, "Đăng nhập", 5).ViPham);
        Assert.False(XetLuc(n, "Đăng nhập", 18).ViPham);
        Assert.True(n.CanDoc(T.AddSeconds(18)));
        n.Nap(new[] { Roblox, Hoc }, T.AddSeconds(18));
        Assert.False(XetLuc(n, "Đăng nhập", 20).ViPham);   // hai trang cùng tên ⇒ không kết luận
    }

    [Fact]
    public void TrungTieuDe_DocLaiVanChiMotTrang_ViPham()
    {
        var n = new NhanTrang();
        n.Nap(new[] { Roblox }, T);
        Assert.False(XetLuc(n, "Đăng nhập", 5).ViPham);
        n.Nap(new[] { Roblox }, T.AddSeconds(18));
        La(XetLuc(n, "Đăng nhập", 20), LoaiTrang.HetSao, "roblox.com", NguonTrang.DangMo);
        // khay đưa tab sang /trang-chan rồi con mở trang học cùng tên ⇒ xét lại từ đầu
        n.RoiTab();
        Assert.False(XetLuc(n, "Đăng nhập", 26).ViPham);
    }

    [Theory]
    [InlineData("Đăng nhập - Hồ sơ 1")]
    [InlineData("Đăng nhập - Bé Na")]
    public void TrungTieuDe_CoDuoiHoSo_DaNhoTenHoSo_VanXetLai(string tieuDe)
    {
        var n = new NhanTrang();
        n.Nap(new[] { Roblox }, T);
        Assert.False(XetLuc(n, tieuDe, 1).ViPham);
        n.Nap(new[] { Roblox }, T.AddSeconds(14));
        Assert.True(XetLuc(n, tieuDe, 15).ViPham);
        // sang trang khác, rồi mở trang học cùng tên: tên hồ sơ đã nhớ, trang thì không
        XetLuc(n, "Trang khác", 20);
        Assert.False(XetLuc(n, tieuDe, 23).ViPham);
        Assert.True(n.CanDoc(T.AddSeconds(36)));
        n.Nap(new[] { Roblox, Hoc }, T.AddSeconds(36));
        Assert.False(XetLuc(n, tieuDe, 38).ViPham);
        XetLuc(n, "Trang khác", 41);
        Assert.False(XetLuc(n, tieuDe, 44).ViPham);
    }

    [Fact]
    public void ChuaChac_VanTruSao_NhungKhongChac()
    {
        var n = new NhanTrang();
        n.Nap(new[] { Roblox }, T);
        var x = XetLuc(n, "Đăng nhập", 5, Luat(tinhPhut: new[] { "roblox.com" }));
        Assert.True(x.DangChoiTinhPhut);
        Assert.False(x.ChacChan);
    }

    private static WebVisit[] BaVideo() => Enumerable.Range(1, 3).Select(i => Ghe($"https://www.youtube.com/watch?v={i}", $"Phim {i} - YouTube")).ToArray();

    [Theory]
    [InlineData("")]
    [InlineData(" - Hồ sơ 1")]
    public void LuotVideoNgan_TieuDeMoiLienTuc_NhanTheoDuoi(string hoSo)
    {
        var n = new NhanTrang();
        n.Nap(BaVideo(), T);
        for (var i = 0; i < 5; i++)
            La(XetLuc(n, $"Clip {i} - YouTube{hoSo}", 6 * (i + 1), Luat(hetSao: true)), LoaiTrang.HetSao, "youtube.com", NguonTrang.DangMo);
        // lịch sử vừa có chính clip này ⇒ kết luận giữ nguyên, không lùi về «chưa chắc»
        n.Nap(BaVideo().Append(Ghe("https://www.youtube.com/shorts/4", "Clip 4 - YouTube")), T.AddSeconds(31));
        Assert.True(XetLuc(n, "Clip 4 - YouTube" + hoSo, 33, Luat(hetSao: true)).ViPham);
    }

    [Fact]
    public void Duoi_OWwwVaM_CungTrang_VanNhan()
    {
        var n = new NhanTrang();
        n.Nap(BaVideo().Append(Ghe("https://m.youtube.com/watch?v=9", "Phim 9 - YouTube")), T);
        var h = n.Tim("Clip mới - YouTube", T);
        Assert.True(h.Chac);
        Assert.Equal(new[] { "m.youtube.com", "www.youtube.com" }, h.Host.Order());
        La(XetLuc(n, "Clip mới - YouTube", 3, Luat(hetSao: true)), LoaiTrang.HetSao, "youtube.com", NguonTrang.DangMo);
        // Ba Mẹ chặn riêng m.youtube.com, còn sao: hai host khác phía ⇒ không kết luận
        Assert.False(XetLuc(n, "Clip mới - YouTube", 6, Luat(chan: new[] { "m.youtube.com" })).ViPham);
    }

    // ------------------------------------------------------------------ Cốc Cốc (#1476) và «browser.exe» không phải Cốc Cốc (dịch vụ không ghi giây tab)

    /// <summary>Lịch sử Chrome có roblox «Đăng nhập»; con mở trang học cùng tên trên <paramref name="exe"/>, mốc đọc đã qua đủ 12 giây.</summary>
    private static TrangXet DangNhapTren(string exe, bool duocDem, NhanTrang n)
    {
        n.Nap(new[] { Roblox }, T);
        XetTrang.XetTab(exe, duocDem, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(1));
        n.Nap(new[] { Roblox }, T.AddSeconds(15));
        return XetTrang.XetTab(exe, duocDem, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(16));
    }

    [Theory]
    [InlineData("chrome.exe", true)]
    [InlineData("browser.exe", true)]
    [InlineData("coccoc.exe", true)]
    [InlineData("firefox.exe", false)]
    public void XetTab_ChiTraLichSu_KhiLichSuTrinhDuyetDoDocDuoc(string exe, bool nhan)
    {
        var x = DangNhapTren(exe, true, new());
        Assert.Equal(nhan, x.ViPham);
        Assert.Equal(nhan, x.DangChoiTinhPhut);   // trừ sao tại máy cùng điều kiện
    }

    [Fact]
    public void CocCoc_ChiGhiGiayTab_KhiDungDuongDanCai()
    {
        bool duoc(string duong) => TabDangXem.LaTrinhDuyet("browser.exe") && CocCoc.DuocTinh("browser.exe", () => new[] { duong });   // điều kiện của AgentWorker.GhiTabTienCanh
        Assert.True(DangNhapTren("browser.exe", duoc(@"C:\Program Files\CocCoc\Browser\Application\browser.exe"), new()).DangChoiTinhPhut);
        Assert.Equal(TrangXet.Khong, DangNhapTren("browser.exe", duoc(@"C:\Users\na\AppData\Local\Yandex\YandexBrowser\Application\browser.exe"), new()));
    }

    [Theory]
    [InlineData("chrome.exe")]
    [InlineData("browser.exe")]
    public void XetTab_KhongGhiGiayTab_KhongTraLichSu_TrangLoiVanNhan(string exe)
    {
        var n = new NhanTrang();
        Assert.Equal(TrangXet.Khong, DangNhapTren(exe, false, n));
        Assert.False(n.CanDoc(T.AddSeconds(60)));
        La(XetTrang.XetTab(exe, false, "www.roblox.com - Cốc Cốc", HetSaoRoblox(), n, T), LoaiTrang.HetSao, "roblox.com", NguonTrang.TrangLoi);
        La(XetTrang.XetTab(exe, false, "AiiGrow · Trang roblox.com chưa được mở", HetSaoRoblox(), n, T), LoaiTrang.HetSao, "roblox.com", NguonTrang.TrangAiiGrow);
    }

    [Fact]
    public void XetTab_KhongTraLichSu_KhongHocNhamTenHoSo()
    {
        var n = new NhanTrang();
        var bai = Ghe("https://www.roblox.com/a", "Bài 5");
        n.Nap(new[] { bai }, T);
        XetTrang.XetTab("browser.exe", false, "Bài 5 - VioEdu", HetSaoRoblox(), n, T.AddSeconds(1));
        n.Nap(new[] { bai }, T.AddSeconds(15));
        Assert.Empty(n.Tim("Bài 5 - VioEdu", T.AddSeconds(16)).Host);
    }

    [Fact]
    public void XetTab_SangTrinhDuyetKhacTrungTieuDe_XetLai()
    {
        var n = new NhanTrang();
        Assert.True(DangNhapTren("chrome.exe", true, n).ViPham);
        Assert.False(XetTrang.XetTab("msedge.exe", true, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(19)).ViPham);
    }

    [Fact]
    public void DocHongMotTrinhDuyet_KhongDoiMoc_GiuBangCu()
    {
        var n = new NhanTrang();
        n.Nap(new[] { Roblox, Hoc }, T);
        Assert.False(XetLuc(n, "Đăng nhập", 1).ViPham);
        n.Nap(new[] { Roblox }, T.AddSeconds(15), du: false);
        Assert.Equal(2, n.Tim("Đăng nhập", T.AddSeconds(16)).Host.Count);

        var m = new NhanTrang();
        m.Nap(new[] { Roblox }, T);
        Assert.False(XetLuc(m, "Đăng nhập", 1).ViPham);
        m.Nap(new[] { Roblox }, T.AddSeconds(15), du: false);
        Assert.False(XetLuc(m, "Đăng nhập", 16).ViPham);
        Assert.True(m.CanDoc(T.AddSeconds(16)));
        m.Nap(new[] { Roblox }, T.AddSeconds(18));
        Assert.True(XetLuc(m, "Đăng nhập", 19).ViPham);
    }

    private const string ThuMucChrome = @"AppData\Local\Google\Chrome\User Data", ThuMucEdge = @"AppData\Local\Microsoft\Edge\User Data";

    [Fact]
    public void MotTepLichSuDocHong_KhongChanTepKhac()
    {
        var s = new SoTepHong();
        Assert.False(s.Hong("a", "x"));      // lượt đầu: có thể trình duyệt đang ghi ⇒ chưa đọc đủ
        Assert.False(s.KhoiDoc("a", "x"));
        Assert.True(s.Hong("a", "x"));       // đúng nội dung đó lại hỏng ⇒ bỏ, khỏi chép lại
        Assert.True(s.KhoiDoc("a", "x"));
        Assert.False(s.KhoiDoc("a", "y"));   // nội dung đổi ⇒ thử lại
        Assert.False(s.KhoiDoc("a", null));
        Assert.False(s.KhoiDoc("b", "x"));

        // tệp hỏng của Edge đã bỏ: tab Chrome vẫn được kết luận
        var n = new NhanTrang();
        n.Nap(new[] { Roblox }, T, true, new[] { ThuMucEdge });
        XetTrang.XetTab("chrome.exe", true, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(1));
        n.Nap(new[] { Roblox }, T.AddSeconds(15), true, new[] { ThuMucEdge });
        Assert.True(XetTrang.XetTab("chrome.exe", true, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(16)).ViPham);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void TepLichSuDocHongLienTiep_CoTran(bool moDuoc)
    {
        var s = new SoTepHong();
        for (var i = 1; i < SoTepHong.ToiDa; i++) Assert.False(s.Hong("a", moDuoc ? "x" + i : null));
        Assert.True(s.Hong("a", moDuoc ? "y" : null));
        Assert.True(s.Hong("a", moDuoc ? "z" : null));   // chưa đọc lại được thì vẫn bỏ
    }

    [Fact]
    public void TepLichSuDocHongMotLan_DocLaiDuoc_TinhLaiTuDau()
    {
        var s = new SoTepHong();
        Assert.False(s.Hong("a", "x"));
        s.DocDuoc("a");
        Assert.False(s.KhoiDoc("a", "x"));
        Assert.False(s.Hong("a", "x"));
    }

    [Fact]
    public void TepLichSuCuaTrinhDuyetDangMoBiBo_KhongKetLuanTheoTieuDeTrung()
    {
        var n = new NhanTrang();
        var thieu = new[] { ThuMucChrome };
        var ds = BaVideo().Append(Roblox).Append(Ghe("https://www.roblox.com/a", "Bài 5")).ToArray();
        n.Nap(ds, T, true, thieu);
        XetTrang.XetTab("chrome.exe", true, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(1));
        n.Nap(ds, T.AddSeconds(50), true, thieu);
        Assert.False(XetTrang.XetTab("chrome.exe", true, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(26)).ViPham);
        Assert.False(n.CanDoc(T.AddSeconds(51)));   // không đọc lại mãi
        // tiêu đề lạ: không học nhầm tên trang thành tên hồ sơ
        XetTrang.XetTab("chrome.exe", true, "Bài 5 - VioEdu", HetSaoRoblox(), n, T.AddSeconds(52));
        n.Nap(ds, T.AddSeconds(70), true, thieu);
        Assert.Empty(n.Tim("Bài 5 - VioEdu", T.AddSeconds(71), "chrome.exe").Host);
        // đuôi của một trang quen vẫn nhận
        Assert.True(XetTrang.XetTab("chrome.exe", true, "Clip mới - YouTube", Luat(hetSao: true), n, T.AddSeconds(72)).ViPham);
        // tệp đọc lại được ⇒ kết luận như thường
        n.Nap(ds, T.AddSeconds(73));
        XetTrang.XetTab("chrome.exe", true, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(74));
        n.Nap(ds, T.AddSeconds(90));
        Assert.True(XetTrang.XetTab("chrome.exe", true, "Đăng nhập", HetSaoRoblox(), n, T.AddSeconds(91)).ViPham);
    }

    [Theory]
    [InlineData(ThuMucChrome, "chrome.exe", true)]
    [InlineData(ThuMucEdge, "msedge.exe", true)]
    [InlineData(ThuMucEdge, "chrome.exe", false)]
    [InlineData(@"AppData\Local\CocCoc\Browser\User Data", "browser.exe", true)]
    [InlineData(ThuMucChrome, "browser.exe", false)]
    public void TepLichSu_CuaTrinhDuyetNao(string thuMuc, string exe, bool dung) => Assert.Equal(dung, SoTepHong.Cua(thuMuc, exe));

    [Fact]
    public void VanTayLichSu_DoiKhiNoiDungHoacWalDoi()
    {
        var tep = Path.Combine(Path.GetTempPath(), "aiigrow-vt-" + Guid.NewGuid().ToString("N"));
        try
        {
            Assert.Null(VanTayLichSu.Lay(tep));
            var b = new byte[4096];
            File.WriteAllBytes(tep, b);
            var cu = VanTayLichSu.Lay(tep);
            Assert.NotNull(cu);
            Assert.Equal(cu, VanTayLichSu.Lay(tep));
            b[3000]++;   // đầu tệp (có bộ đếm SQLite) giữ nguyên, chỉ nội dung đổi
            File.WriteAllBytes(tep, b);
            var moi = VanTayLichSu.Lay(tep);
            Assert.NotEqual(cu, moi);
            File.WriteAllBytes(tep + "-wal", new byte[] { 1 });
            var coWal = VanTayLichSu.Lay(tep);
            Assert.NotEqual(moi, coWal);
            File.WriteAllBytes(tep + "-wal", new byte[] { 2 });
            Assert.NotEqual(coWal, VanTayLichSu.Lay(tep));
        }
        finally { File.Delete(tep); File.Delete(tep + "-wal"); }
    }

    [Fact]
    public void Duoi_OHaiHost_HoacQuaIt_HoacLaTenHoSo_KhongNhan()
    {
        var n = new NhanTrang();
        n.Nap(BaVideo().Append(Ghe("https://vioedu.vn/a", "Bài giảng - YouTube")), T);
        Assert.Empty(n.Tim("Clip mới - YouTube", T).Host);
        n.Nap(BaVideo().Take(2), T);
        Assert.Empty(n.Tim("Clip mới - YouTube", T).Host);
        n.Nap(Enumerable.Range(1, 4).Select(i => Ghe("https://www.roblox.com/" + i, $"Trò {i} - Hồ sơ 1")), T);
        Assert.Empty(n.Tim("Bài mới - Hồ sơ 1", T).Host);
    }

    // ------------------------------------------------------------------ #1478: trừ sao web tại máy

    [Fact]
    public void SoWeb_DongBoKhongTraLaiPhanChuaTru()
    {
        var s = new SoWebTaiMay();
        s.Dem("na", 30);
        Assert.Equal(30, s.KhiNhanLuat("na", 10));    // chưa gửi
        s.DaGui(30);
        Assert.Equal(30, s.KhiNhanLuat("na", 10));    // đã gửi, chưa đủ một phút nên máy chủ chưa trừ
        s.Dem("na", 40);
        s.DaGui(70);
        Assert.Equal(0, s.KhiNhanLuat("na", 9));      // máy chủ vừa trừ
        Assert.Equal(0, s.KhiNhanLuat("bo", 9));      // bé khác
    }

    // ------------------------------------------------------------------ #1479 / #1480: nhịp hộp

    private const string Cc = TrangXet.MaChuaCo;

    [Fact]
    public void Hop_HienNgayLanDau_OYenKhongTuBat_TaiLaiThiHien()
    {
        var n = new NhipHopTrang();
        Assert.True(n.NenHien(Cc, "tiktok.com", "tiktok.com", false, false, T));
        n.DaChuyen("tiktok.com");
        // khay vừa đưa tab sang /trang-chan ⇒ không phải lần vào mới
        Assert.False(n.NenHien(Cc, "tiktok.com", "AiiGrow a", true, false, T.AddSeconds(6)));
        Assert.False(n.NenHien(Cc, "tiktok.com", "AiiGrow a", true, false, T.AddSeconds(60)));
        Assert.True(n.NenHien(Cc, "tiktok.com", "AiiGrow b", true, false, T.AddSeconds(63)));   // tải lại
        Assert.True(n.NenHien(Cc, "tiktok.com", "tiktok.com", false, false, T.AddSeconds(70)));   // gõ lại địa chỉ
    }

    [Fact]
    public void Hop_SangTrangKhacRoiQuayLai_HienNgay_SangTrangChanKhac_DoiTheo()
    {
        var n = new NhipHopTrang();
        Assert.True(n.NenHien(Cc, "tiktok.com", "tiktok.com", false, false, T));
        Assert.False(n.NenHien(Cc, "tiktok.com", "tiktok.com", false, false, T.AddSeconds(3)));
        Assert.True(n.NenHien(Cc, "y8.com", "y8.com", false, false, T.AddSeconds(6)));
        n.RoiTrang();
        Assert.True(n.NenHien(Cc, "y8.com", "y8.com", false, false, T.AddSeconds(9)));
    }

    [Fact]
    public void Hop_DangMo_KhongDungLai()
    {
        var n = new NhipHopTrang();
        Assert.False(n.NenHien(Cc, "y8.com", "y8.com", false, hopMo: true, T));
        Assert.False(n.NenHien(Cc, "y8.com", "y8.com", false, hopMo: false, T.AddSeconds(3)));
    }

    [Fact]
    public void ChuyenTab_ChuaAnThiGianDan()
    {
        var n = new NhipHopTrang();
        Assert.True(n.NenChuyen("Phim", T));
        Assert.False(n.NenChuyen("Phim", T.AddSeconds(3)));
        Assert.True(n.NenChuyen("Phim", T.AddSeconds(5)));
        Assert.False(n.NenChuyen("Phim", T.AddSeconds(12)));
        Assert.True(n.NenChuyen("Phim", T.AddSeconds(15)));
        // cửa sổ thứ hai cũng đang mở trang bị chặn
        Assert.True(n.NenChuyen("Phim khác", T.AddSeconds(21)));
    }

    [Fact]
    public void ChonHop()
    {
        Assert.Equal(HopTrang.Khong, HopTrangView.Chon(null, Cc));
        Assert.Equal(HopTrang.ChuaCo, HopTrangView.Chon("y8.com", null));
        Assert.Equal(HopTrang.HetSao, HopTrangView.Chon("youtube.com", TrangXet.MaHetSao));
        Assert.Equal(HopTrang.HetSao, HopTrangView.Chon("youtube.com", TrangXet.MaGioiHan));
    }

    [Fact]
    public void LoiXinDangCho_DungTrang_DungBe()
    {
        var ds = new[]
        {
            new XinAppWebDangCho("1", "y8.com", "y8.com", T, "na", XinThemChonView.KieuWeb),
            new XinAppWebDangCho("2", "Roblox", "roblox.exe", T, "na", XinThemChonView.KieuApp),
        };
        Assert.Equal("1", HopTrangView.LoiXinDangCho(ds, "y8.com", "na")?.Id);
        Assert.Null(HopTrangView.LoiXinDangCho(ds, "y8.com", "bo"));
        Assert.Null(HopTrangView.LoiXinDangCho(ds, "tiktok.com", "na"));
        Assert.Null(HopTrangView.LoiXinDangCho(ds, "roblox", "na"));
    }
}
