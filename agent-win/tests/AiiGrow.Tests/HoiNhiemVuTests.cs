using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1136: «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi mở máy — đếm chữ, đọc công tắc, khi nào hỏi, thân gửi, hàng đợi.</summary>
public class HoiNhiemVuTests
{
    private static readonly DateTimeOffset T0 = new(2026, 12, 11, 7, 0, 0, TimeSpan.FromHours(7));

    private static TrayState S(string nguoi = LoaiNguoiDung.Con, string? be = "b1", bool? hoi = true, bool paired = true)
        => new() { Paired = paired, NguoiDung = nguoi, BeId = nguoi == LoaiNguoiDung.Con ? be : null, HoiNhiemVu = hoi };

    [Theory]
    [InlineData(null, 0)]
    [InlineData("", 0)]
    [InlineData("   \n\t ", 0)]
    [InlineData("Toán", 1)]
    [InlineData("  Bài tập   Toán\ntrang 25 ", 5)]
    [InlineData("a b c d", 4)]
    [InlineData(". . . . .", 0)]                       // #1223: dấu câu không là chữ
    [InlineData("Toán,Văn,Anh,Sử,Địa", 5)]              // dính dấu phẩy vẫn 5 chữ
    [InlineData("To\u0061\u0301n trang 25 - bài 3", 5)]   // tổ hợp dấu (NFD) ⇒ NFC, dấu không tách chữ
    public void DemChuTheoKhoangTrang(string? s, int n) => Assert.Equal(n, HoiNhiemVuView.DemChu(s));

    [Fact]
    public void ItHon5ChuSangBuoc2()
    {
        Assert.Null(HoiNhiemVuView.KhiXong(""));
        Assert.Null(HoiNhiemVuView.KhiXong("con không có gì"));   // 4 chữ
        Assert.Equal(LuaChonNhiemVu.CoViec, HoiNhiemVuView.KhiXong("Bài tập Toán trang 25"));
    }

    [Fact]
    public void ChuGiaoDienDungHopDong()
    {
        Assert.Equal("Con nghĩ còn nhiệm vụ nào con chưa làm không?", HoiNhiemVuView.Tieu);
        Assert.Equal("Con ghi lại để Ba Mẹ cùng xem nhé.", HoiNhiemVuView.Phu);
        Assert.Equal("Ví dụ: Bài tập Toán trang 25, học thuộc bài Tiếng Việt", HoiNhiemVuView.GoiY);
        Assert.Equal("Xong", HoiNhiemVuView.NutXong);
        Assert.Equal("Con chắc là không còn nhiệm vụ nào ở trường chứ?", HoiNhiemVuView.TieuChac);
        Assert.Equal("Có, con chắc", HoiNhiemVuView.NutChac);
        Assert.Equal("Có, con làm trên máy", HoiNhiemVuView.NutTrenMay);
        Assert.Equal("Thôi, để con hoàn thành trước đã", HoiNhiemVuView.NutDeSau);
        Assert.Equal("Quay lại ghi nhiệm vụ", HoiNhiemVuView.NutQuayLai);
        Assert.Equal(30, HoiNhiemVuView.ChoKhoaPhut);
    }

    [Theory]
    [InlineData("{\"hoiNhiemVu\":true}", true)]
    [InlineData("{\"hoiNhiemVu\":false}", false)]
    [InlineData("{\"windows\":{}}", false)]          // máy chủ cũ
    [InlineData("{\"hoiNhiemVu\":\"true\"}", false)]
    [InlineData("hỏng", false)]
    [InlineData(null, false)]
    public void DocCongTac(string? raw, bool ky) => Assert.Equal(ky, HoiNhiemVuView.Doc(raw));

    [Fact]
    public void CongTacChoNguoiDung()
    {
        var theoBe = new Dictionary<string, bool> { ["b2"] = true };
        Assert.False(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.BaMe, null, "b1", true, theoBe, false));
        Assert.False(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.Chua, null, "b1", true, theoBe, false));
        Assert.True(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.Con, "b1", "b1", true, theoBe, false));
        Assert.True(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.Con, null, null, true, theoBe, false));   // máy riêng
        Assert.Null(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.Con, null, null, null, theoBe, false));   // chưa đồng bộ, có mạng ⇒ chờ
        Assert.False(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.Con, null, null, null, theoBe, true));   // chưa đồng bộ, mất mạng ⇒ không hỏi
        Assert.Null(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.Con, "b2", "b1", false, theoBe, false));  // vừa đổi bé, có mạng ⇒ chờ dong-bo của bé
        Assert.True(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.Con, "b2", "b1", false, theoBe, true));   // mất mạng ⇒ giá trị cuối của bé
        Assert.False(HoiNhiemVuView.ChoNguoiDung(LoaiNguoiDung.Con, "b3", "b1", true, theoBe, true));   // chưa biết bé ⇒ không hỏi
    }

    [Fact]
    public void KhoiDongPhienHoiKhiBat()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(), T0));
        Assert.True(bo.DangHoi);
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(), T0.AddSeconds(3)));   // không hiện lần hai
        bo.DaDong();
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(), T0.AddSeconds(6)));
    }

    [Fact]
    public void TatThiKhongHoi_KhongCoKichThiKhongHoi()
    {
        var bo = new BoHoiNhiemVu();
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(), T0));   // không có lần «mở máy» nào
        bo.Kich(T0);
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(hoi: false), T0));
        Assert.False(bo.DangCho);
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(hoi: true), T0.AddSeconds(3)));   // lượt đã bỏ
    }

    [Fact]
    public void ChuaBietThiChoToiDa2Phut()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(hoi: null), T0.AddSeconds(30)));
        Assert.True(bo.DangCho);
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(hoi: true), T0.AddSeconds(60)));

        var bo2 = new BoHoiNhiemVu();
        bo2.Kich(T0);
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo2.Xet(S(hoi: null), T0.AddMinutes(2)));
        Assert.False(bo2.DangCho);
    }

    [Fact]
    public void BaMeDungMayKhongHoi()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(LoaiNguoiDung.BaMe), T0));
        Assert.False(bo.DangCho);
    }

    [Fact]
    public void MayChungBeDangNhapThiHoi_MoiLan()
    {
        var bo = new BoHoiNhiemVu();
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(LoaiNguoiDung.Chua), T0));
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(be: "b1"), T0.AddSeconds(3)));
        bo.DaDong();
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(be: "b1"), T0.AddSeconds(6)));
        // bé đăng xuất rồi vào lại ⇒ hỏi lại
        bo.Xet(S(LoaiNguoiDung.Chua), T0.AddSeconds(9));
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(be: "b1"), T0.AddSeconds(12)));
        bo.DaDong();
        // đổi thẳng sang bé khác ⇒ hỏi
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(be: "b2"), T0.AddSeconds(15)));
    }

    [Fact]
    public void KhayChayLaiGiuaPhienKhongHoi_DichVuNapLuatKhongTinhLaVao()
    {
        var bo = new BoHoiNhiemVu();
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(be: "b1"), T0));          // lượt đầu: bé đã ở trong máy
        var bo2 = new BoHoiNhiemVu();
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo2.Xet(S(be: null), T0));
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo2.Xet(S(be: "b1"), T0.AddSeconds(3)));   // «con|» → «con|b1»
    }

    [Fact]
    public void ManChonTenThiChoBeVao()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(LoaiNguoiDung.Chua), T0.AddMinutes(10)));
        Assert.True(bo.DangCho);
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(be: "b1"), T0.AddMinutes(20)));
    }

    [Fact]
    public void BeRoiMayThiDongMan()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        bo.Xet(S(be: "b1"), T0);
        Assert.True(bo.DangHoi);
        Assert.Equal(ViecHoiNhiemVu.Dong, bo.Xet(S(LoaiNguoiDung.Chua), T0.AddMinutes(10)));
        Assert.False(bo.DangHoi);
    }

    [Fact]
    public void KhoaManItNhat30Phut()
    {
        var bo = new BoHoiNhiemVu();
        bo.KhoaMan(T0);
        bo.MoKhoaMan(T0.AddMinutes(29));
        Assert.False(bo.DangCho);
        bo.KhoaMan(T0.AddMinutes(30));
        bo.MoKhoaMan(T0.AddMinutes(60));
        Assert.True(bo.DangCho);
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(), T0.AddMinutes(60)));
    }

    [Fact]
    public void NguItNhat30Phut()
    {
        var bo = new BoHoiNhiemVu();
        bo.Ngu(T0);
        bo.Thuc(T0.AddMinutes(10));
        Assert.False(bo.DangCho);
        bo.Ngu(T0.AddHours(1));
        bo.Thuc(T0.AddHours(2));
        Assert.True(bo.DangCho);
    }

    [Fact]
    public void ChuaGhepHoacMoCoiKhongHoi()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(paired: false), T0));
        Assert.False(bo.DangCho);
        bo.Kich(T0);
        var s = S(); s.MoCoi = true;
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(s, T0));
        Assert.False(bo.DangCho);
    }

    [Fact]
    public void MayDangKhoaThiKhongHoi_MoKhoaRoiMoiHoi()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        var khoa = S(); khoa.Locked = true;
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(khoa, T0));
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(khoa, T0.AddMinutes(45)));   // khoá lâu: lượt chờ không hết hạn
        Assert.True(bo.DangCho);
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(), T0.AddMinutes(46)));
    }

    [Fact]
    public void DangHoiMaMayKhoaThiDong_MoKhoaHoiLaiMotLan()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(), T0));
        var khoa = S(); khoa.Locked = true;
        Assert.Equal(ViecHoiNhiemVu.Dong, bo.Xet(khoa, T0.AddMinutes(1)));     // không che màn khoá / ô PIN Ba Mẹ
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(khoa, T0.AddMinutes(2)));
        Assert.Equal(ViecHoiNhiemVu.Hien, bo.Xet(S(), T0.AddMinutes(3)));
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(), T0.AddMinutes(3).AddSeconds(5)));   // không hiện lặp theo nhịp
    }

    [Fact]
    public void LuotChoVinhKhoaCuaBeKhacThiBo()
    {
        var bo = new BoHoiNhiemVu();
        bo.Kich(T0);
        bo.Xet(S(be: "b1"), T0);
        var khoa = S(be: "b1"); khoa.Locked = true;
        Assert.Equal(ViecHoiNhiemVu.Dong, bo.Xet(khoa, T0.AddMinutes(1)));
        Assert.Equal(ViecHoiNhiemVu.KhongLam, bo.Xet(S(LoaiNguoiDung.BaMe), T0.AddMinutes(2)));
        Assert.False(bo.DangCho);
    }

    [Fact]
    public void TaoCauTraLoi()
    {
        Assert.Null(TraLoiNhiemVu.Tao("bay", "x", null, T0, null));
        Assert.Null(TraLoiNhiemVu.Tao(LuaChonNhiemVu.CoViec, "ít chữ", null, T0, null));
        var t = TraLoiNhiemVu.Tao(LuaChonNhiemVu.DeSau, "  ", "m1", T0, "b1")!;
        Assert.Equal("", t.NoiDung);
        Assert.Equal("m1", t.Ma);
        var dai = TraLoiNhiemVu.Tao(LuaChonNhiemVu.CoViec, string.Join(" ", Enumerable.Repeat("chữ", 600)), null, T0, null)!;
        Assert.Equal(HoiNhiemVuView.NoiDungToiDa, dai.NoiDung.Length);
        Assert.False(string.IsNullOrEmpty(dai.Ma));
    }

    [Fact]
    public void ThanGuiLuonKemConKhiBiet()
    {
        var t = TraLoiNhiemVu.Tao(LuaChonNhiemVu.LamTrenMay, "", "m1", T0, "b1")!;
        var cung = JsonDocument.Parse(JsonSerializer.Serialize(t.Body("b1"), Json.Options)).RootElement;
        Assert.Equal("lam_tren_may", cung.GetProperty("luaChon").GetString());
        Assert.Equal("", cung.GetProperty("noiDung").GetString());
        Assert.Equal("2026-12-11T00:00:00.000Z", cung.GetProperty("luc").GetString());
        Assert.Equal("m1", cung.GetProperty("ma").GetString());
        Assert.Equal("b1", cung.GetProperty("con").GetString());   // #1223: luôn kèm bé đã trả lời
        var roi = JsonDocument.Parse(JsonSerializer.Serialize(t.Body(null), Json.Options)).RootElement;
        Assert.Equal("b1", roi.GetProperty("con").GetString());
        var rieng = TraLoiNhiemVu.Tao(LuaChonNhiemVu.ChacKhong, "", "m2", T0, null)!;
        Assert.False(JsonDocument.Parse(JsonSerializer.Serialize(rieng.Body(null), Json.Options)).RootElement.TryGetProperty("con", out _));
    }

    [Fact]
    public void HangDoiKhongTrung_GioiHan_QuaHan()
    {
        var ds = new List<TraLoiNhiemVu>();
        var a = TraLoiNhiemVu.Tao(LuaChonNhiemVu.DeSau, "", "a", T0, null)!;
        HangNhiemVuCho.Them(ds, a);
        HangNhiemVuCho.Them(ds, a);
        Assert.Single(ds);
        for (var i = 0; i < 60; i++) HangNhiemVuCho.Them(ds, TraLoiNhiemVu.Tao(LuaChonNhiemVu.DeSau, "", "m" + i, T0, null)!);
        Assert.Equal(HangNhiemVuCho.ToiDa, ds.Count);
        Assert.DoesNotContain(ds, x => x.Ma == "a");
        Assert.False(HangNhiemVuCho.NenBo(a, T0.AddDays(6)));
        Assert.True(HangNhiemVuCho.NenBo(a, T0.AddDays(8)));
        a.LanLoi = HangNhiemVuCho.ThuToiDa;
        Assert.True(HangNhiemVuCho.NenBo(a, T0));
    }

    [Fact]
    public void PhanLoaiLoiGui()
    {
        Assert.Equal(KetQuaGuiXin.LoiMang, HangNhiemVuCho.PhanLoai(new ApiException("x", 503)));
        Assert.Equal(KetQuaGuiXin.LoiMang, HangNhiemVuCho.PhanLoai(new ApiException("x", 409, code: "chua_chon_con")));
        Assert.Equal(KetQuaGuiXin.LoiMang, HangNhiemVuCho.PhanLoai(new ApiException("x", 409, code: "khac_con")));   // bé khác đang dùng máy ⇒ gửi sau
        Assert.Equal(KetQuaGuiXin.LoiMang, HangNhiemVuCho.PhanLoai(new OperationCanceledException()));
        Assert.Equal(KetQuaGuiXin.Bo, HangNhiemVuCho.PhanLoai(new ApiException("x", 400, code: "noi_dung_ngan")));
    }

    [Fact]
    public void CauHinhCuThieuTruongVanDoc()
    {
        var c = JsonSerializer.Deserialize<AgentConfig>("{\"server\":\"https://a\",\"token\":\"t\"}", Json.Options)!;
        Assert.NotNull(c.NhiemVuCho);
        Assert.NotNull(c.HoiNhiemVuTheoBe);
    }
}
