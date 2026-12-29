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
        public readonly HashSet<string> Loi = new(StringComparer.OrdinalIgnoreCase), KhongTin = new(StringComparer.OrdinalIgnoreCase);
        public readonly HashSet<string> LuatLoi = new(StringComparer.OrdinalIgnoreCase);   // chữ ký hợp lệ mà chưa đọc được luật lẫn băm AppLocker
        public readonly HanLoiKy Han = new(), HanTep = new();
        public long Tick = 1_000;
        public List<string> BaoBaMe = new();
        public readonly Dictionary<string, string> TenGop = new(StringComparer.OrdinalIgnoreCase);
        public HashSet<string> Goc = new(StringComparer.OrdinalIgnoreCase) { "a.exe" };
        public List<string> TheoTen = new(), XinRieng = new();
        public List<HoSoThuMuc>? HoSo;
        public List<string>? So = new() { HoSoAppKy.DauSo };

        public HashSet<string> Duyet => ChanAppThat.MoRongTen(Goc, TenGop).ToHashSet(StringComparer.OrdinalIgnoreCase);
        private string? Chinh(string t) => !Goc.Contains(t) && TenGop.TryGetValue(t, out var c) ? c : null;
        public (string O, string Product, string? Goc)? Ky(string p) => !Loi.Contains(p) && !KhongTin.Contains(p) && Tep.TryGetValue(p, out var k) ? k : null;
        private IReadOnlyList<string> LietKe(string d) => Tep.Keys.Where(k => DanhSachApp.Trong(k, d)).ToList();
        private IReadOnlyDictionary<string, ExeKy> Al(IReadOnlyList<string> ds) => ds.Where(p => !LuatLoi.Contains(p)).ToDictionary(p => p, p => new ExeKy { Publisher = $"O={Ky(p)!.Value.O.ToUpperInvariant()}, C=VN", Product = Ky(p)!.Value.Product, Binary = Ky(p)!.Value.Goc ?? "" }, StringComparer.OrdinalIgnoreCase);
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
            HoSo = HoSoAppKy.Tao(HoSo, TheoTen, Duyet, Win, LietKe, Ky, Al, out var thieu, p => !LuatLoi.Contains(p) && Ky(p) is { } k ? (k.O, k.Product, "0x" + new string('A', 64), 9L) : null, p => !Loi.Contains(p), luot, So, Chinh, xin,
                KhongTin.Contains, d => XinRieng.Contains(d) || Han.Qua(d, Tick), BaoBaMe = new());
            Han.HetLuot();
            So = HoSoAppKy.SoDaXet(So, luot, Duyet); XinRieng = xin;
            return thieu;
        }
        /// <summary>Dịch vụ khởi động lại: chỉ còn phần đã lưu.</summary>
        public void KhoiDongLai() { }
        public TrangThaiKy TrangThai(string p) => Loi.Contains(p) ? TrangThaiKy.Loi : KhongTin.Contains(p) ? TrangThaiKy.KhongTin : Ky(p) == null ? TrangThaiKy.KhongKy : TrangThaiKy.DaKy;
        public bool PhaiXin(string p) => HoSoAppKy.PhaiXinRieng(p, Chup(), Duyet, Win, Ky, TrangThai, x => HanTep.Qua(x, Tick));
        public void LenBan(IReadOnlyCollection<string>? soCu) { So = HoSoAppKy.SoLucNangCap(TheoTen, Duyet, soCu, Chinh, HoSo, Win); KhoiDongLai(); }
        public bool Mo(string thuMuc) => Chup().Mo!.Any(x => x.EndsWith("|" + thuMuc)) && !HoSoAppKy.PhuThuMuc(HoSo, thuMuc);
        public bool? Xet(string p) => HoSoAppKy.XetDuong(p, Chup(), Duyet, Win, Ky);
        public bool ChayDuoc(string thuMuc, string ten = "a.exe") => Mo(thuMuc) ? Xet(thuMuc + @"\" + ten) != false : Xet(thuMuc + @"\" + ten) == true;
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

    [Theory]
    [InlineData(null), InlineData(HangKhac)]
    public void AppKhac_GiuKetLuanQuaMoiLuotVaKhoiDongLai_ConXinDuocNgay(string? o)
    {
        var m = new May().Them(A, "a.exe", Hang); m.Quet();
        m.Them(B, "a.exe", o); m.Quet();
        for (var i = 0; i < 3; i++)
        {
            Assert.True(m.ChayDuoc(A)); Assert.False(m.ChayDuoc(B));
            Assert.Empty(m.Chup().Cho); Assert.True(m.PhaiXin(B + @"\a.exe"));      // không báo «đợi», xin được ngay
            Assert.Equal(new[] { B }, m.XinRieng);
            m.KhoiDongLai(); m.Tick += HanLoiKy.SauMs; m.Quet();
        }
        m.Tep[B + @"\a.exe"] = (Hang, "App A", "a.exe"); m.Quet();                 // cài lại đúng app ⇒ mở
        Assert.True(m.ChayDuoc(B)); Assert.Empty(m.XinRieng);
    }

    [Fact]
    public void AppDungNguoiKy_LoiTamThoi_KhongThanhAppKhac()
    {
        var m = new May().Them(A, "a.exe", Hang); m.Quet();
        m.Loi.Add(A + @"\a.exe"); m.Quet();
        Assert.Empty(m.XinRieng);
        m.Loi.Clear(); m.Quet(); Assert.True(m.ChayDuoc(A));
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
    [InlineData(Authenticode.LoiGoi, true, false, TrangThaiKy.Loi)]
    [InlineData(Authenticode.LoiThuHoi, true, false, TrangThaiKy.Loi)]
    [InlineData(Authenticode.LoiThuHoiNgoaiMang, true, false, TrangThaiKy.Loi)]
    [InlineData(Authenticode.KhongKiemThuHoi, true, false, TrangThaiKy.Loi)]
    [InlineData(unchecked((int)0x80072EE7), true, false, TrangThaiKy.Loi)]          // không phân giải được tên máy chủ
    [InlineData(Authenticode.SaiBam, true, false, TrangThaiKy.KhongTin)]            // tệp bị sửa sau khi ký
    [InlineData(Authenticode.SaiBam, false, false, TrangThaiKy.Loi)]
    [InlineData(Authenticode.DaThuHoi, true, false, TrangThaiKy.KhongTin)]
    [InlineData(unchecked((int)0x800B0101), true, false, TrangThaiKy.KhongTin)]     // hết hạn
    [InlineData(unchecked((int)0x800B0109), true, false, TrangThaiKy.KhongTin)]     // tự ký
    public void XepMaChuKy(int ma, bool doc, bool chungChi, TrangThaiKy mong) => Assert.Equal(mong, Authenticode.XepMa(ma, doc, chungChi));

    [Fact]
    public void ChuKyKhongTin_KetLuanNgay_ConXinRiengDuoc_BaMeDuocBao()
    {
        var m = new May().Them(A, "a.exe", null);
        m.KhongTin.Add(A + @"\a.exe");
        Assert.False(m.Quet());                                         // không thử lại
        Assert.False(m.Mo(A)); Assert.Empty(m.Chup().Cho); Assert.Equal(new[] { A }, m.XinRieng);
        Assert.True(m.PhaiXin(A + @"\a.exe"));
        Assert.Equal(new[] { "a.exe" }, m.BaoBaMe);
        m.Quet();
        Assert.True(m.PhaiXin(A + @"\a.exe"));
        // app không ký Ba Mẹ cho ở cùng thư mục không bị đóng theo
        m = new May().Them(A, "a.exe", null).Them(A, "b.exe", null); m.Goc.Add("b.exe"); m.KhongTin.Add(A + @"\a.exe"); m.Quet();
        Assert.True(m.Mo(A));
        // app đang dùng từ bản trước: không đóng, không báo
        m = new May().Them(A, "a.exe", null); m.KhongTin.Add(A + @"\a.exe"); m.LenBan(null); m.Quet();
        Assert.True(m.ChayDuoc(A)); Assert.Empty(m.BaoBaMe);
        // tệp khác mang tên app đã có chỗ: con xin riêng, không báo Ba Mẹ
        m = new May().Them(A, "a.exe", null); m.Quet(); m.Them(B, "a.exe", null); m.KhongTin.Add(B + @"\a.exe"); m.Quet();
        Assert.False(m.ChayDuoc(B)); Assert.True(m.PhaiXin(B + @"\a.exe")); Assert.Empty(m.BaoBaMe);
    }

    [Fact]
    public void KiemLoiQuaNamPhut_ThoiCho_ConXinRiengDuoc_KiemDuocThiMo()
    {
        var m = new May().Them(A, "a.exe", null); var p = A + @"\a.exe";
        m.Loi.Add(p);
        Assert.True(m.Quet()); Assert.False(m.PhaiXin(p)); Assert.Empty(m.BaoBaMe);
        m.Tick += HanLoiKy.SauMs - 1; m.Quet();
        Assert.Equal(new[] { A }, m.Chup().Cho); Assert.False(m.PhaiXin(p));
        m.Tick += 1; m.Quet();
        Assert.Empty(m.Chup().Cho); Assert.False(m.Mo(A)); Assert.True(m.PhaiXin(p)); Assert.Equal(new[] { "a.exe" }, m.BaoBaMe);
        m.Tick = 5; m.Quet();                                           // khởi động lại, vẫn lỗi ⇒ không bắt con đợi lại từ đầu
        Assert.True(m.PhaiXin(p));
        m.Loi.Clear(); m.Quet();
        Assert.True(m.Mo(A)); Assert.False(m.PhaiXin(p)); Assert.Empty(m.BaoBaMe);
    }

    [Fact]
    public void TepLoiTrongThuMucAppKy_QuaHanThiXinRieng()
    {
        var m = new May().Them(A, "a.exe", Hang); m.Quet();
        var p = A + @"\cu\a.exe"; m.Tep[p] = null; m.Loi.Add(p);
        Assert.False(m.PhaiXin(p));
        m.Tick += HanLoiKy.SauMs;
        Assert.True(m.PhaiXin(p));
        m.Loi.Clear(); m.KhongTin.Add(p); m.Tick = 5;
        Assert.True(m.PhaiXin(p));
    }

    [Fact]
    public void BanCoKyHopLe_KhongPhaiChoTepLoiCungThuMuc()
    {
        var m = new May().Them(A, "a.exe", Hang); m.Tep[A + @"\cu\a.exe"] = null; m.Loi.Add(A + @"\cu\a.exe");
        m.Quet();
        Assert.True(m.ChayDuoc(A)); Assert.Empty(m.Chup().Dong);
    }

    [Fact]
    public void BanKhongKyDangDung_CoBanCungTenTheoNguoiKyOChoKhac_KhongBiDong()
    {
        var m = new May().Them(A, "a.exe", null).Them(B, "a.exe", Hang);
        m.HoSo = new() { new HoSoThuMuc { ThuMuc = B, O = Hang, Product = "App A", Ten = new() { "a.exe" }, Exe = new() { new ExeKy { Publisher = "O=HANG MOT, C=VN", Product = "APP A", Binary = "A.EXE" } } } };
        m.LenBan(null);
        for (var i = 0; i < 2; i++) { Assert.True(m.Mo(A)); Assert.True(m.ChayDuoc(A)); Assert.True(m.ChayDuoc(B)); Assert.False(m.PhaiXin(A + @"\a.exe")); m.Quet(); }
        m.Them(Prog + "Moi", "a.exe", null); m.Quet();
        Assert.False(m.ChayDuoc(Prog + "Moi"));
    }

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

    [Theory]
    [InlineData(null, false), InlineData(null, true), InlineData(HangKhac, false)]
    public void ChoDaDuyetKhongTinChuKy_ThuMucKhacTrungTen_PhaiXinRieng(string? o, bool xoaChoCu)
    {
        var m = new May().Them(A, "a.exe", null); m.KhongTin.Add(A + @"\a.exe"); m.Quet();
        if (xoaChoCu) { m.TheoTen.Clear(); m.Tep.Clear(); m.Quet(); }
        m.Them(B, "a.exe", o); m.Quet();
        Assert.False(m.ChayDuoc(B)); Assert.True(m.PhaiXin(B + @"\a.exe"));
        m.KhoiDongLai(); m.Quet();
        Assert.False(m.ChayDuoc(B));
        if (xoaChoCu) return;
        m.KhongTin.Clear(); m.Tep[A + @"\a.exe"] = (Hang, "App A", "a.exe"); m.Quet();    // chỗ cũ kiểm được ⇒ mở, chỗ kia vẫn xin riêng
        Assert.True(m.ChayDuoc(A)); Assert.False(m.ChayDuoc(B));
        m.Goc.Clear(); m.Quet(); m.Goc.Add("a.exe"); m.TheoTen.RemoveAll(x => x.EndsWith(A)); m.Quet();   // Ba Mẹ bỏ rồi thêm lại
        Assert.True(m.ChayDuoc(B));
    }

    [Theory]
    [InlineData(A, B), InlineData(B, A)]
    public void CungLuot_MotChoKhongTin_ChoKhongKyKhongDuocMo(string hong, string la)
    {
        var m = new May().Them(hong, "a.exe", null).Them(la, "a.exe", null); m.KhongTin.Add(hong + @"\a.exe"); m.Quet(); m.Quet();
        Assert.False(m.ChayDuoc(la)); Assert.False(m.ChayDuoc(hong));
    }

    [Fact]
    public void HaiChoCungKhongTin_CoGocRoi_CaHaiMo()
    {
        var m = new May().Them(A, "a.exe", null).Them(B, "a.exe", null); m.KhongTin.Add(A + @"\a.exe"); m.KhongTin.Add(B + @"\a.exe"); m.Quet(); m.Quet();
        m.KhongTin.Clear(); foreach (var d in new[] { A, B }) m.Tep[d + @"\a.exe"] = (Hang, "App A", "a.exe");
        m.Quet();
        Assert.True(m.ChayDuoc(A)); Assert.True(m.ChayDuoc(B));
    }

    private static May ChoADangLoi()
    {
        var m = new May().Them(A, "a.exe", null); m.Loi.Add(A + @"\a.exe"); m.Quet();
        m.Tick += 1_000; m.Them(B, "a.exe", null); Assert.True(m.Quet());
        return m;
    }

    [Theory]
    [InlineData("ky"), InlineData("khong tin"), InlineData("khong ky"), InlineData("bien mat"), InlineData("qua han")]
    public void ChoCoTruocDangLoi_BanKhongKyDoi_KetLuanRoiPhaiXinRieng(string ketQua)
    {
        var m = ChoADangLoi();
        Assert.False(m.ChayDuoc(B)); Assert.Contains(B, m.Chup().Cho); Assert.DoesNotContain(B, m.XinRieng);   // đợi: không mở, chưa loại
        m.KhoiDongLai(); m.Quet(); Assert.False(m.ChayDuoc(B)); Assert.DoesNotContain(B, m.XinRieng);
        if (ketQua == "qua han") m.Tick += HanLoiKy.SauMs - 1_000; /* chỉ chỗ có trước vừa hết hạn */ else m.Loi.Clear();
        if (ketQua == "ky") m.Tep[A + @"\a.exe"] = (Hang, "App A", "a.exe");
        if (ketQua == "khong tin") m.KhongTin.Add(A + @"\a.exe");
        if (ketQua == "bien mat") { m.TheoTen.RemoveAll(x => x.EndsWith("|" + A)); m.Tep.Remove(A + @"\a.exe"); }
        for (var i = 0; i < 2; i++)
        {
            m.Quet();
            Assert.False(m.ChayDuoc(B)); Assert.DoesNotContain(B, m.Chup().Cho); Assert.Contains(B, m.XinRieng); Assert.True(m.PhaiXin(B + @"\a.exe"));
            Assert.Equal(ketQua is "ky" or "khong ky", m.ChayDuoc(A));
        }
    }

    [Theory]
    [InlineData(Hang, "App A"), InlineData("Google LLC", "")]   // ký hợp lệ nhưng thiếu tên sản phẩm vẫn là có ký
    public void ChoCoTruocDangLoi_BanCoKyXetBinhThuong_ChoCuKhongDoi(string hang, string sanPham)
    {
        var m = new May().Them(A, "a.exe", null); m.Loi.Add(A + @"\a.exe"); m.Quet();
        m.Them(B, "a.exe", hang, sanPham); m.Quet();
        Assert.True(m.ChayDuoc(B));
        if (sanPham == "") return;
        m.Loi.Clear(); m.Tep[A + @"\a.exe"] = (Hang, "App A", "a.exe"); m.Quet();
        Assert.True(m.ChayDuoc(A)); Assert.True(m.ChayDuoc(B));
    }

    [Theory]
    [InlineData(false, false), InlineData(false, true), InlineData(true, false), InlineData(true, true)]
    public void ChoCoTruocKyHopLe_ChuaDocDuocLuat_BanKhongKyDoiRoiPhaiXinRieng(bool sauXetDau, bool quaHan)
    {
        const string truoc = A, sau = B;
        var m = new May().Them(truoc, "a.exe", Hang); m.LuatLoi.Add(truoc + @"\a.exe"); m.Quet();
        m.Tick += 1_000; m.Them(sau, "a.exe", null); if (sauXetDau) m.TheoTen.Reverse();
        for (var i = 0; i < 3; i++) { m.Quet(); Assert.False(m.ChayDuoc(sau)); if (sauXetDau) { Assert.Contains(sau, m.Chup().Cho); Assert.DoesNotContain(sau, m.XinRieng); } }
        if (quaHan) { m.Tick += HanLoiKy.SauMs; m.Quet(); m.Quet(); Assert.False(m.ChayDuoc(sau)); Assert.Empty(m.Chup().Cho); }
        m.LuatLoi.Clear(); m.Quet(); m.Quet();
        Assert.True(m.ChayDuoc(truoc)); Assert.False(m.ChayDuoc(sau)); Assert.Empty(m.Chup().Cho); Assert.True(m.PhaiXin(sau + @"\a.exe"));
    }

    [Theory]
    [InlineData(false), InlineData(true)]
    public void AppDangDung_ChoKhacKyHopLeChuaDocDuocLuat_KhongBiDong(bool dao)
    {
        const string dung = A, khac = B;
        var m = new May().Them(dung, "a.exe", null); m.Quet();
        m.Them(khac, "a.exe", Hang); if (dao) m.TheoTen.Reverse(); m.LuatLoi.Add(khac + @"\a.exe");
        for (var i = 0; i < 4; i++) { m.Quet(); Assert.True(m.ChayDuoc(dung)); m.Tick += HanLoiKy.SauMs; }
        m.LuatLoi.Clear(); m.Quet(); Assert.True(m.ChayDuoc(dung));
    }

    [Fact]
    public void ChoCoTruocKhongDoiChoSau_KeCaKhiChoSauCungLoi()
    {
        var m = new May().Them(A, "a.exe", null); m.Loi.Add(A + @"\a.exe"); m.Quet();
        m.Them(B, "a.exe", null); m.Loi.Add(B + @"\a.exe"); m.Quet();
        m.Loi.Remove(A + @"\a.exe"); m.Quet();
        Assert.True(m.ChayDuoc(A)); Assert.False(m.ChayDuoc(B));
        m.Loi.Clear(); m.Quet();
        Assert.True(m.ChayDuoc(A)); Assert.False(m.ChayDuoc(B));
    }

    [Fact]
    public void ChoSauLoiTruoc_HetLoiKhiChoCoTruocConLoi_VanDoi()
    {
        var m = new May().Them(A, "a.exe", null); m.Loi.Add(A + @"\a.exe"); m.Quet();
        m.Them(B, "a.exe", null); m.Loi.Add(B + @"\a.exe"); m.Quet();
        m.Loi.Remove(B + @"\a.exe"); m.Quet();
        Assert.False(m.ChayDuoc(B));
    }

    [Fact]
    public void AppDangDung_ChoKhacCungTenLoi_KhongBiDong()
    {
        var m = new May().Them(B, "a.exe", null); m.Quet();
        m.Them(A, "a.exe", null); m.Loi.Add(A + @"\a.exe");
        for (var i = 0; i < 4; i++) { m.Quet(); Assert.True(m.ChayDuoc(B)); m.Tick += HanLoiKy.SauMs; }
        m.Loi.Clear(); m.Quet(); Assert.True(m.ChayDuoc(B)); Assert.False(m.ChayDuoc(A));
    }

    [Fact]
    public void ChoLoiQuaHan_ThuMucKhacTrungTen_PhaiXinRieng()
    {
        var m = new May().Them(A, "a.exe", null); m.Loi.Add(A + @"\a.exe"); m.Quet(); m.Tick += HanLoiKy.SauMs; m.Quet();
        m.Them(B, "a.exe", null); m.Quet();
        Assert.False(m.ChayDuoc(B));
        m.Loi.Clear(); m.Quet();
        Assert.True(m.Mo(A)); Assert.False(m.ChayDuoc(B));
    }

    // ------------------------------------------------ thiếu chứng chỉ gốc ⇒ hỏi mạng một lần ở luồng nền

    private const int TuKy = unchecked((int)0x800B0109), ThieuTrungGian = unchecked((int)0x800B010A);
    private sealed class KyGia
    {
        public int Ma, MaMang, LanMang, Lan; public long Tick = 1; public long Sua;
        public readonly BoNhoKy K;
        public KyGia(int ma, int maMang) { (Ma, MaMang) = (ma, maMang); K = new(_ => new DauTep(1, new DateTime(1 + Sua), 0, 0, 0, 0, 1, true), _ => { Lan++; return Ma; }, _ => { LanMang++; return MaMang; }, _ => true, _ => (true, (Hang, "App A", "a.exe")), () => Tick); }
        public TrangThaiKy Nen() { Tick++; K.QuenLoi(); return K.Xem("a", choMang: true).TrangThai; }
        public TrangThaiKy Vong() { Tick++; return K.Xem("a").TrangThai; }
    }

    [Theory]
    [InlineData(TuKy), InlineData(ThieuTrungGian)]
    public void ThieuGoc_AppChinhHang_HoiMangMotLan_LaDaKy(int ma)
    {
        var k = new KyGia(ma, 0);
        Assert.Equal(TrangThaiKy.KhongTin, k.Vong()); Assert.Equal(0, k.LanMang);        // vòng đóng app không hỏi mạng
        Assert.Equal(TrangThaiKy.DaKy, k.Nen()); Assert.Equal(1, k.LanMang);
        Assert.Equal(TrangThaiKy.DaKy, k.Vong()); Assert.Equal(TrangThaiKy.DaKy, k.Nen()); Assert.Equal(1, k.LanMang);
        k.Sua++;                                                                       // app đổi bản, gốc đã có trên máy
        k.Ma = 0;
        Assert.Equal(TrangThaiKy.DaKy, k.Nen()); Assert.Equal(1, k.LanMang);
    }

    [Fact]
    public void ThieuGoc_TuKyThat_VanKhongTin_BaMuoiPhutMoiHoiLai()
    {
        var k = new KyGia(TuKy, TuKy);
        for (var i = 0; i < 5; i++) Assert.Equal(TrangThaiKy.KhongTin, k.Nen());
        Assert.Equal(1, k.LanMang); Assert.Equal(1, k.Lan);
        k.Tick += GianMang.CachMs; k.MaMang = 0;
        Assert.Equal(TrangThaiKy.KhongTin, k.Vong()); Assert.Equal(1, k.LanMang);
        Assert.Equal(TrangThaiKy.DaKy, k.Nen()); Assert.Equal(2, k.LanMang);
        foreach (var ma in new[] { Authenticode.SaiBam, Authenticode.DaThuHoi, Authenticode.KhongCoChuKy, unchecked((int)0x800B0101) })
        { k = new KyGia(ma, 0); k.Nen(); Assert.Equal(0, k.LanMang); }
    }

    [Fact]
    public void TaiDuocGoc_TepKhacCungThieuGoc_KiemLaiNgay()
    {
        var goc = false; long t = 1; var mang = 0;
        var k = new BoNhoKy(_ => new DauTep(1, default, 0, 0, 0, 0, 1, true), _ => goc ? 0 : TuKy, _ => { mang++; goc = true; return 0; }, _ => true, _ => (true, null), () => t++);
        Assert.Equal(TrangThaiKy.KhongTin, k.Xem("phu").TrangThai);
        Assert.Equal(TrangThaiKy.DaKy, k.Xem("chinh", choMang: true).TrangThai);
        Assert.Equal(TrangThaiKy.DaKy, k.Xem("phu").TrangThai); Assert.Equal(1, mang);
    }

    [Fact]
    public void SaiBam_DoiThemMotLuot_TepConDoiThiChuaKetLuan()
    {
        var k = new KyGia(Authenticode.SaiBam, 0);
        Assert.Equal(TrangThaiKy.Loi, k.Nen()); Assert.Equal(TrangThaiKy.Loi, k.Vong());
        k.Sua++;                                                                       // vẫn đang ghi
        Assert.Equal(TrangThaiKy.Loi, k.Nen());
        Assert.Equal(TrangThaiKy.KhongTin, k.Nen()); Assert.Equal(TrangThaiKy.KhongTin, k.Vong());
        k = new KyGia(Authenticode.SaiBam, 0); k.Nen(); k.Sua++; k.Ma = 0;               // ghi xong
        Assert.Equal(TrangThaiKy.DaKy, k.Nen());
    }

    [Fact]
    public void GoiCoHan_QuaHanThiThoi_KhongGoiChong()
    {
        Assert.Equal(-1, new GoiCoHan().Goi(() => { Thread.Sleep(1_500); return 0; }, 50, -1));
        var g = new GoiCoHan(); using var mo = new ManualResetEventSlim(); var chong = false;
        Assert.Equal(-1, g.Goi(() => { mo.Wait(); return 0; }, 50, -1));
        Assert.Equal(-1, g.Goi(() => { chong = true; return 0; }, 2_000, -1));
        Assert.False(chong);
        mo.Set();
        Assert.True(SpinWait.SpinUntil(() => g.Goi(() => 7, 2_000, -1) == 7, 5_000));
        Assert.Equal(-1, g.Goi(() => throw new InvalidOperationException(), 2_000, -1));
    }

    [Fact]
    public void GianMang_MoiTepMotLanTrongBaMuoiPhut()
    {
        var g = new GianMang();
        Assert.True(g.Lay("a", 0)); Assert.False(g.Lay("a", GianMang.CachMs - 1)); Assert.True(g.Lay("b", 1)); Assert.True(g.Lay("a", GianMang.CachMs));
    }

    [Fact]
    public void HanTep_HetLoiThiBoMoc_LanSauTinhLai()
    {
        var h = new HanLoiKy();
        h.Qua("a", 0); h.Qua("b", 0);
        h.Don(k => k == "b");
        Assert.False(h.Qua("a", 9 * HanLoiKy.SauMs)); Assert.True(h.Qua("b", 9 * HanLoiKy.SauMs));
    }

    [Fact]
    public void HanLoi_TinhRiengTungCho_HetLoiThiTinhLai()
    {
        var h = new HanLoiKy();
        Assert.False(h.Qua("a", 1_000)); h.HetLuot();
        Assert.False(h.Qua("a", HanLoiKy.SauMs)); Assert.False(h.Qua("b", HanLoiKy.SauMs)); h.HetLuot();
        Assert.True(h.Qua("a", 1_000 + HanLoiKy.SauMs)); Assert.False(h.Qua("b", 1_000 + HanLoiKy.SauMs)); h.HetLuot();
        h.HetLuot();                                                    // một lượt không lỗi
        Assert.False(h.Qua("a", 9 * HanLoiKy.SauMs));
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
