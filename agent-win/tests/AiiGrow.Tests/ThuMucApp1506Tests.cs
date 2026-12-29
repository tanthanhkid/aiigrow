using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1506: tên trùng với app Ba Mẹ đã cho chưa đủ để mở một thư mục; app đang dùng vẫn mở sau khi lên bản và khởi động lại.</summary>
public class ThuMucApp1506Tests
{
    private const string Win = @"C:\Windows", Prog = @"C:\Users\Be\AppData\Local\Programs\";
    private const string A = Prog + "AppA", B = Prog + "AppB", Pf = @"C:\Program Files\AppA";
    private const string Hang = "Hang Mot", HangKhac = "Hang Hai";

    /// <summary>Một máy giả: quét app, xét người ký, giữ sổ như dịch vụ.</summary>
    private sealed class May
    {
        public readonly Dictionary<string, (string O, string Product, string? Goc)?> Tep = new(StringComparer.OrdinalIgnoreCase);
        public readonly HashSet<string> Loi = new(StringComparer.OrdinalIgnoreCase);
        public readonly Dictionary<string, string> TenGop = new(StringComparer.OrdinalIgnoreCase);
        public HashSet<string> Goc = new(StringComparer.OrdinalIgnoreCase) { "a.exe" };
        public List<string> TheoTen = new(), XinRieng = new();
        public List<HoSoThuMuc>? HoSo;
        public List<string>? So = new() { HoSoAppKy.DauSo };

        public HashSet<string> Duyet => ChanAppThat.MoRongTen(Goc, TenGop).ToHashSet(StringComparer.OrdinalIgnoreCase);
        private string? Chinh(string t) => !Goc.Contains(t) && TenGop.TryGetValue(t, out var c) ? c : null;
        public (string O, string Product, string? Goc)? Ky(string p) => !Loi.Contains(p) && Tep.TryGetValue(p, out var k) ? k : null;
        private IReadOnlyList<string> LietKe(string d) => Tep.Keys.Where(k => DanhSachApp.Trong(k, d)).ToList();
        private IReadOnlyDictionary<string, ExeKy> Al(IReadOnlyList<string> ds) => ds.ToDictionary(p => p, p => new ExeKy { Publisher = $"O={Ky(p)!.Value.O.ToUpperInvariant()}, C=VN", Product = Ky(p)!.Value.Product, Binary = Ky(p)!.Value.Goc ?? "" }, StringComparer.OrdinalIgnoreCase);
        public ThuMucApp Chup() => HoSoAppKy.Chup(TheoTen, HoSo, So, XinRieng, Duyet, Win);

        public May Them(string thuMuc, string ten, string? o, string sanPham = "App A")
        {
            Tep[thuMuc + @"\" + ten] = o == null ? null : (o, sanPham, ten);
            TheoTen = TheoTen.Append(ten + "|" + thuMuc).Distinct().ToList();
            return this;
        }
        public bool Quet()
        {
            var luot = new List<string>(); var xin = new List<string>();
            HoSo = HoSoAppKy.Tao(HoSo, TheoTen, Duyet, Win, LietKe, Ky, Al, out var thieu, p => Ky(p) is { } k ? (k.O, k.Product, "0x" + new string('A', 64), 9L) : null, p => !Loi.Contains(p), luot, So, Chinh, xin);
            So = HoSoAppKy.SoDaXet(So, luot, Duyet); XinRieng = xin;
            return thieu;
        }
        /// <summary>Dịch vụ khởi động lại: chỉ còn phần đã lưu.</summary>
        public void KhoiDongLai() => XinRieng = new();
        public void LenBan(IReadOnlyCollection<string>? soCu) { So = HoSoAppKy.SoLucNangCap(TheoTen, Duyet, soCu, Chinh, HoSo, Win); KhoiDongLai(); }
        public bool Mo(string thuMuc) => Chup().Mo!.Any(x => x.EndsWith("|" + thuMuc)) && !HoSoAppKy.PhuThuMuc(HoSo, thuMuc);
        public bool? Xet(string p) => HoSoAppKy.XetDuong(p, Chup(), Duyet, Win, Ky);
        public bool ChayDuoc(string thuMuc, string ten = "a.exe") => Mo(thuMuc) || Xet(thuMuc + @"\" + ten) == true;
    }

    [Fact]
    public void AppKhongKy_ChiMoThuMucLucDuyet_ThuMucMoiTrungTenPhaiXinRieng()
    {
        var m = new May().Them(A, "a.exe", null);
        Assert.False(m.Mo(A));                                          // vừa thêm, chưa xét
        Assert.False(m.Quet());
        Assert.True(m.Mo(A));
        m.Them(B, "a.exe", null);
        Assert.False(m.Mo(B));
        Assert.False(m.Quet());
        Assert.False(m.Mo(B));
        Assert.Equal(new[] { B }, m.XinRieng);
        Assert.Empty(m.Chup().Cho);                                     // đã kết luận: không báo «đợi», không thử lại mãi
        Assert.Equal(false, m.Xet(B + @"\a.exe"));
        Assert.True(m.Mo(A));
        m.KhoiDongLai(); m.Quet();
        Assert.True(m.Mo(A)); Assert.False(m.Mo(B));
    }

    [Fact]
    public void ThuMucCuMat_VanNhoChoDaDuyet()
    {
        var m = new May().Them(A, "a.exe", null);
        m.Quet();
        m.TheoTen.Clear(); m.Tep.Clear(); m.Them(B, "a.exe", null);
        m.Quet();
        Assert.False(m.Mo(B));
        m.Goc.Clear(); m.Quet(); m.Goc.Add("a.exe"); m.Quet();          // Ba Mẹ bỏ rồi thêm lại ⇒ duyệt chỗ đang có
        Assert.True(m.Mo(B));
    }

    [Fact]
    public void AppChuaCaiLucDuyet_CaiSau_VanMo()
    {
        var m = new May(); m.Quet();
        m.Them(A, "a.exe", null); m.Quet();
        Assert.True(m.Mo(A));
    }

    [Theory]
    [InlineData(HangKhac), InlineData(null)]
    public void BanOProgramFiles_LaNguoiKyChuan(string? kyLa)
    {
        var m = new May().Them(Pf, "a.exe", Hang).Them(A, "a.exe", kyLa).Them(B, "a.exe", Hang);
        m.Quet();
        Assert.False(m.ChayDuoc(A));
        Assert.True(m.ChayDuoc(B));                                     // bản cập nhật cùng hãng cài trong hồ sơ con
        Assert.Contains(A, m.XinRieng);
        Assert.True(m.Mo(Pf));
    }

    [Fact]
    public void BanOProgramFiles_KhongKy_ThuMucMoiVanPhaiXin()
    {
        var m = new May().Them(Pf, "a.exe", null); m.Quet();
        m.Them(A, "a.exe", HangKhac); m.Quet();
        Assert.False(m.ChayDuoc(A));
        m = new May().Them(Pf, "a.exe", Hang).Them(A, "a.exe", null);
        m.Loi.Add(Pf + @"\a.exe");
        Assert.True(m.Quet());
        Assert.False(m.ChayDuoc(A)); Assert.Contains(A, m.Chup().Cho);  // chưa đọc được bản chuẩn ⇒ chưa kết luận
    }

    [Fact]
    public void TenGop_QuaCungBuocXet()
    {
        var m = new May { Goc = new(StringComparer.OrdinalIgnoreCase) { "hang.goi" } };
        m.TenGop["phu.exe"] = "hang.goi";
        m.Them(A, "phu.exe", null);
        Assert.Contains(A, m.Chup().Cho); Assert.False(m.Mo(A));        // chưa xét
        m.Quet();
        Assert.True(m.Mo(A));                                           // có sẵn lúc duyệt
        foreach (var o in new[] { null, HangKhac })
        {
            m = new May { Goc = new(StringComparer.OrdinalIgnoreCase) { "hang.goi" } };
            m.Quet();
            m.TenGop["phu.exe"] = "hang.goi";
            m.Them(A, "phu.exe", o); m.Quet();
            Assert.False(m.ChayDuoc(A, "phu.exe"));                     // xuất hiện sau khi duyệt
            m.Goc.Add("phu.exe"); m.Quet();
            Assert.True(m.ChayDuoc(A, "phu.exe"));                      // Ba Mẹ duyệt thẳng mục này
        }
    }

    [Theory]
    [InlineData(true), InlineData(false)]
    public void LenBan_AppDangDungKhongBiDong(bool coSo)
    {
        var m = new May { HoSo = null };
        m.TenGop["phu.exe"] = "hang.goi"; m.Goc.Add("hang.goi"); m.Goc.Add("ky.exe");
        m.Them(Pf, "a.exe", Hang).Them(A, "a.exe", null).Them(B, "a.exe", HangKhac).Them(Prog + "Phu", "phu.exe", null).Them(Prog + "Ky", "ky.exe", Hang, "Ky");
        string[] dung = { A, B, Prog + "Phu", Prog + "Ky" };
        bool Chay() => m.ChayDuoc(A) && m.ChayDuoc(B) && m.ChayDuoc(Prog + "Phu", "phu.exe") && m.ChayDuoc(Prog + "Ky", "ky.exe");
        // sổ bản trước chỉ có thư mục con ghi được của mục Ba Mẹ thêm thẳng
        m.LenBan(coSo ? new[] { A, B }.Select(d => HoSoAppKy.KhoaXet("a.exe", d)).Append(HoSoAppKy.KhoaXet("ky.exe", Prog + "Ky")).ToList() : null);
        Assert.Empty(m.Chup().Dong);
        Assert.True(Chay());
        for (var i = 0; i < 2; i++) { m.Quet(); Assert.True(Chay()); m.KhoiDongLai(); Assert.True(Chay()); }
        foreach (var d in dung) m.Loi.UnionWith(m.Tep.Keys.Where(k => DanhSachApp.Trong(k, d) && !k.EndsWith("ky.exe")));
        m.Quet();
        Assert.True(m.Mo(A) && m.Mo(B) && m.Mo(Prog + "Phu"));          // đọc lỗi cũng không đóng lại
        m.Them(Prog + "Moi", "a.exe", null); m.Loi.Clear(); m.Quet();
        Assert.False(m.ChayDuoc(Prog + "Moi"));                         // thư mục mới sau khi lên bản
    }

    [Fact]
    public void LenBan_ThuMucBanTruocConDong_VanChoXet()
    {
        var m = new May().Them(A, "a.exe", null);
        m.LenBan(Array.Empty<string>());
        Assert.Equal(new[] { A }, m.Chup().Cho);
        m.Quet();
        Assert.True(m.Mo(A));
    }

    [Fact]
    public void MangTenAppTrongThuMucAppKhac_KhongNhanTheoTen()
    {
        var m = new May().Them(A, "a.exe", null).Them(B, "khac.exe", null);
        m.Quet();
        Assert.Equal(false, m.Xet(B + @"\a.exe"));
        Assert.Null(m.Xet(A + @"\a.exe"));
        Assert.Null(m.Xet(A + @"\ban-2\a.exe"));                        // app tự đổi thư mục phiên bản
        Assert.Null(m.Xet(B + @"\khac.exe"));                           // không mang tên app đã cho: theo luật thường
        m.Goc.Add("launcher.exe");
        Assert.Null(m.Xet(B + @"\launcher.exe"));                       // tên chung không vào danh sách theo thư mục ⇒ như trước
        m.Goc.Add("khac.exe"); m.Quet();
        Assert.Null(m.Xet(B + @"\a.exe"));                              // Ba Mẹ đã cho cả app kia: AppLocker cũng mở thư mục đó
    }

    [Fact]
    public void ThuMucConCuaAppDangMo_KhongDong_ThuMucMoTrongThuMucDong_VanMo()
    {
        var m = new May().Them(A, "a.exe", null); m.Quet();
        m.Goc.Add("b.exe"); m.Them(A + @"\B", "b.exe", null);
        Assert.Empty(m.Chup().Dong);
        m = new May { Goc = new(StringComparer.OrdinalIgnoreCase) { "b.exe" } }.Them(A + @"\B", "b.exe", null); m.Quet();
        m.Goc.Add("a.exe"); m.Them(A, "a.exe", null);
        Assert.True(m.Mo(A + @"\B")); Assert.False(m.Mo(A));
        Assert.Null(m.Xet(A + @"\B\b.exe"));
    }

    // ------------------------------------------------ kiểm chữ ký lỗi ≠ không ký

    [Theory]
    [InlineData(0, true, true, TrangThaiKy.DaKy)]
    [InlineData(Authenticode.KhongCoChuKy, true, false, TrangThaiKy.KhongKy)]
    [InlineData(Authenticode.KhongCoChuKy, false, false, TrangThaiKy.Loi)]
    [InlineData(0, true, false, TrangThaiKy.Loi)]
    [InlineData(Authenticode.SaiBam, true, false, TrangThaiKy.Loi)]
    [InlineData(Authenticode.LoiGoi, true, false, TrangThaiKy.Loi)]
    [InlineData(Authenticode.LoiThuHoiNgoaiMang, true, false, TrangThaiKy.Loi)]
    [InlineData(unchecked((int)0x800B0109), true, false, TrangThaiKy.Loi)]
    public void ChiMaKhongCoChuKyMoiLaKhongKy(int ma, bool doc, bool chungChi, TrangThaiKy mong) => Assert.Equal(mong, Authenticode.XepMa(ma, doc, chungChi));

    [Fact]
    public void KiemChuKyLoi_ChuaCoiLaDaXet_KiemDuocThiMo()
    {
        var m = new May().Them(A, "a.exe", null);
        m.Loi.Add(A + @"\a.exe");
        Assert.True(m.Quet());
        Assert.False(m.Mo(A)); Assert.Equal(new[] { A }, m.Chup().Cho);
        m.Loi.Clear(); m.Quet();
        Assert.True(m.Mo(A));
    }

    [Fact]
    public void XetLoiMai_BaoBaMeMotLan()
    {
        var h = new HanBaoLoiKy(); var da = new List<string>();
        var cho = new[] { "a.exe" };
        Assert.Empty(h.Xet(cho, da, 1_000));
        Assert.Empty(h.Xet(cho, da, HanBaoLoiKy.SauMs));
        Assert.Equal(cho, h.Xet(cho, da, 1_000 + HanBaoLoiKy.SauMs));
        da.AddRange(cho);
        Assert.Empty(h.Xet(cho, da, 9 * HanBaoLoiKy.SauMs));
        Assert.Empty(h.Xet(new[] { "a.exe", "b.exe" }, da, 9 * HanBaoLoiKy.SauMs));   // app khác: tính giờ riêng
        Assert.Empty(h.Xet(Array.Empty<string>(), da, 10 * HanBaoLoiKy.SauMs));       // xét xong ⇒ bắt đầu lại
        Assert.Empty(h.Xet(new[] { "b.exe" }, da, 11 * HanBaoLoiKy.SauMs));
        var m = new May().Them(A, "a.exe", null); m.Loi.Add(A + @"\a.exe"); m.Quet();
        Assert.Equal(cho, HoSoAppKy.TenTrong(m.TheoTen, m.Chup().Cho, m.Duyet));
    }

    [Theory]
    [InlineData("Google LLC", false), InlineData("Microsoft Corporation", false), InlineData("Hang Mot", true), InlineData(null, false)]
    public void BanMoiTheoBam_NguoiKyNhieuAppThiKhong(string? o, bool mong)
    {
        var moc = new MocBoCai { Sha256 = "s", Xong = true };
        DongYMotLan.NhoBan(moc, "a.exe", "dau-1", "b1");
        Assert.Equal(mong, DongYMotLan.LaBanMoi(new AppThat { Muc = "a.exe", Khoa = "exe:a" }, moc, o, "dau-2"));
    }

    [Fact]
    public void AppNgoai40MucDau_KhongRoiKhoiSo()
    {
        Assert.True(PolicyParser.TryParse("""{"mode":"hoc","allowedApps":[],"playChoices":["x.exe"],"appDaCho":["A.exe"]}""", out var p));
        var duyet = XinThemChonView.MucDaDuyet(p);
        Assert.Contains("a.exe", duyet);
        Assert.Contains(HoSoAppKy.KhoaXet("a.exe", A), HoSoAppKy.SoDaXet(new[] { HoSoAppKy.KhoaXet("a.exe", A) }, Array.Empty<string>(), duyet));
        Assert.True(PolicyParser.TryParse("""{"mode":"hoc","allowedApps":[]}""", out p));      // máy chủ cũ không gửi
        Assert.Empty(p!.AppDaCho);
    }

    [Fact]
    public void MotNhip_MoiPhanTuMotBanChup()
    {
        var m = new May().Them(A, "a.exe", null); m.Quet();
        var chup = m.Chup();
        m.Them(B, "a.exe", null);                                       // danh sách mới công bố giữa nhịp
        Assert.Equal(new[] { "a.exe|" + A }, chup.TheoTen);
        Assert.Equal(chup.TheoTen, chup.Mo);
        Assert.Equal(false, m.Xet(B + @"\a.exe"));
    }
}
