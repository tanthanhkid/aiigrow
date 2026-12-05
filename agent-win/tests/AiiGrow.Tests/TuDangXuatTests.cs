using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1006: máy dùng chung tự đăng xuất bé — đồng hồ giả (mốc giờ + giây không thao tác truyền vào).</summary>
public class TuDangXuatTests
{
    private static readonly DateTimeOffset T0 = new(2026, 12, 5, 9, 0, 0, TimeSpan.FromHours(7));

    /// <summary>Đồng hồ giả: bé vào lúc T0, lần chạm cuối lúc <see cref="ChamCuoi"/>.</summary>
    private sealed class Dong
    {
        public DateTimeOffset Now = T0;
        public DateTimeOffset ChamCuoi = T0;
        public double KhongThaoTac => (Now - ChamCuoi).TotalSeconds;
        public void Toi(double giay) => Now = Now.AddSeconds(giay);
        public void Cham() => ChamCuoi = Now;
    }

    private static (ViecTuDangXuat, int) B(BoDemTuDangXuat bo, Dong d, bool apDung = true, string be = "b1", int phut = 10, int hoi = 60)
        => bo.Buoc(d.Now, d.KhongThaoTac, apDung, be, phut, hoi);

    [Fact]
    public void HoiDungLucNTru1_RoiDangXuatKhiHet()
    {
        var bo = new BoDemTuDangXuat(); var d = new Dong();
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d).Item1);
        d.Toi(8 * 60 + 59);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d).Item1);   // 8:59 — chưa hỏi
        d.Toi(1);
        var (v, con) = B(bo, d);                                   // 9:00 = N−1 phút
        Assert.Equal(ViecTuDangXuat.Hoi, v);
        Assert.Equal(60, con);
        Assert.True(bo.DangHoi);
        d.Toi(1);
        Assert.Equal((ViecTuDangXuat.Hoi, 59), B(bo, d));
        Assert.Equal("Tự đăng xuất sau 0:59", TuDangXuatView.DemNguoc(59));
        d.Toi(59);
        Assert.Equal(ViecTuDangXuat.DangXuat, B(bo, d).Item1);
        Assert.False(bo.DangHoi);
        d.Toi(5);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d).Item1);    // không báo lại cho cùng phiên
    }

    [Fact]
    public void GiuLai_DemLaiTuDau()
    {
        var bo = new BoDemTuDangXuat(); var d = new Dong();
        B(bo, d);
        d.Toi(9 * 60 + 30);
        Assert.Equal(ViecTuDangXuat.Hoi, B(bo, d).Item1);
        bo.GiuLai(d.Now);   // «Con vẫn đang dùng» (giả sử GetLastInputInfo chưa kịp đổi)
        Assert.False(bo.DangHoi);
        d.Toi(1);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d).Item1);
        d.Toi(8 * 60 + 58);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d).Item1);
        d.Toi(1);
        Assert.Equal(ViecTuDangXuat.Hoi, B(bo, d).Item1);          // đủ 9 phút kể từ lúc giữ lại
    }

    [Fact]
    public void ChamChuotLucDangHoi_AnHop()
    {
        var bo = new BoDemTuDangXuat(); var d = new Dong();
        B(bo, d);
        d.Toi(9 * 60 + 10);
        Assert.Equal(ViecTuDangXuat.Hoi, B(bo, d).Item1);
        d.Cham(); d.Toi(1);
        Assert.Equal(ViecTuDangXuat.AnHoi, B(bo, d).Item1);
        d.Toi(1);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d).Item1);
    }

    [Fact]
    public void DoiBe_DemLai_KhongTinhLucKhongThaoTacTruocKhiVao()
    {
        var bo = new BoDemTuDangXuat(); var d = new Dong();
        B(bo, d, be: "b1");
        d.Toi(10 * 60);
        Assert.Equal(ViecTuDangXuat.DangXuat, B(bo, d, be: "b1").Item1);
        // bé 2 vào (GetLastInputInfo có thể vẫn ghi lâu — tính từ lúc vào)
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d, be: "b2").Item1);
        d.Toi(8 * 60);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d, be: "b2").Item1);
    }

    [Fact]
    public void KhongApDung_KhongHoi_KhongDangXuat_VaDongHopDangMo()
    {
        var bo = new BoDemTuDangXuat(); var d = new Dong();
        d.Toi(3600);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d, apDung: false).Item1);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d, phut: 0).Item1);
        B(bo, d);
        d.Toi(9 * 60 + 5);
        Assert.Equal(ViecTuDangXuat.Hoi, B(bo, d).Item1);
        Assert.Equal(ViecTuDangXuat.AnHoi, B(bo, d, apDung: false).Item1);   // Ba Mẹ vừa mở máy bằng mã
    }

    [Fact]
    public void ThuLai_SauKhiGuiLoi()
    {
        var bo = new BoDemTuDangXuat(); var d = new Dong();
        B(bo, d);
        d.Toi(600);
        Assert.Equal(ViecTuDangXuat.DangXuat, B(bo, d).Item1);
        bo.ThuLai();
        d.Toi(10);
        Assert.Equal(ViecTuDangXuat.DangXuat, B(bo, d).Item1);
    }

    [Fact]
    public void KhoaMan_Ngu_DaRoi_KhongBaoThem()
    {
        var bo = new BoDemTuDangXuat(); var d = new Dong();
        B(bo, d);
        d.Toi(9 * 60 + 30);
        B(bo, d);
        bo.DaRoi();
        Assert.False(bo.DangHoi);
        d.Toi(60);
        Assert.Equal(ViecTuDangXuat.KhongLam, B(bo, d).Item1);
    }

    // ---------------------------------------------------------------- áp cho máy nào

    private static TrayState MayChung(int phut = 10) => new()
    {
        NguoiDung = LoaiNguoiDung.Con, BeId = "b1", BeTen = "An", MayRieng = false, TuDangXuatPhut = phut,
    };

    [Fact]
    public void ApDung_ChiMayChungCoBeDangDung()
    {
        Assert.True(TuDangXuatView.ApDung(MayChung()));
        var rieng = MayChung(); rieng.MayRieng = true;
        Assert.False(TuDangXuatView.ApDung(rieng));
        var baMe = MayChung(); baMe.NguoiDung = LoaiNguoiDung.BaMe; baMe.BeId = null;
        Assert.False(TuDangXuatView.ApDung(baMe));
        var chua = MayChung(); chua.NguoiDung = LoaiNguoiDung.Chua; chua.BeId = null;
        Assert.False(TuDangXuatView.ApDung(chua));
        Assert.False(TuDangXuatView.ApDung(MayChung(0)));
        Assert.False(TuDangXuatView.ApDung(new TrayState()));   // dịch vụ cũ: không có trường ⇒ 0
    }

    [Fact]
    public void Doc_MayChuCuMacDinh10_NullTat_MayRiengKhongAp()
    {
        var cu = TuDangXuatView.Doc("""{"windows":{}}""");
        Assert.False(cu.Co);
        Assert.Equal(10, TuDangXuatView.PhutApDung(false, cu.Co, cu.Gia));
        Assert.Equal(0, TuDangXuatView.PhutApDung(true, cu.Co, cu.Gia));

        var tat = TuDangXuatView.Doc("""{"tuDangXuat":null}""");
        Assert.True(tat.Co);
        Assert.Equal(0, TuDangXuatView.PhutApDung(false, tat.Co, tat.Gia));

        var m15 = TuDangXuatView.Doc("""{"tuDangXuat":{"phut":15,"hoiTruocGiay":60}}""");
        Assert.Equal(15, TuDangXuatView.PhutApDung(false, m15.Co, m15.Gia));
        Assert.Equal(60, TuDangXuatView.HoiGiayApDung(15, m15.Gia));
        Assert.Equal(0, TuDangXuatView.PhutApDung(true, m15.Co, m15.Gia));

        var khong = TuDangXuatView.Doc("""{"tuDangXuat":{"phut":0}}""");
        Assert.Equal(0, TuDangXuatView.PhutApDung(false, khong.Co, khong.Gia));

        Assert.False(TuDangXuatView.Doc(null).Co);
        Assert.False(TuDangXuatView.Doc("{hỏng").Co);
        Assert.Equal(30, TuDangXuatView.HoiGiayApDung(1, null));   // hạn 1 phút ⇒ hỏi nửa hạn
    }

    // ---------------------------------------------------------------- dịch vụ: đăng xuất tại máy + lyDo gửi máy chủ

    [Fact]
    public void Roi_GhiLyDo_GuiKemDangXuat_VaoLaiThiXoa()
    {
        var d = new DangNhapMay();
        DangNhapView.VaoCon(d, "b1", "An", null, T0);
        DangNhapView.Roi(d, T0.AddMinutes(10), baoMayChu: true, lyDo: LyDoTuDangXuat.KhongDung);
        Assert.Equal(LoaiNguoiDung.Chua, DangNhapView.HienTai(d, T0.AddMinutes(10)));
        Assert.True(d.CanBaoRoi);
        Assert.Equal(LyDoTuDangXuat.KhongDung, d.LyDoRoi);
        Assert.Equal("""{"lyDo":"khong_dung"}""", JsonSerializer.Serialize(ApiClient.BodyRoi(false, d.LyDoRoi)));
        DangNhapView.VaoCon(d, "b2", "Bình", null, T0.AddMinutes(11));
        Assert.Null(d.LyDoRoi);
    }

    [Fact]
    public void Roi_BeTuBam_KhongLyDo_LyDoLaBoQua()
    {
        var d = new DangNhapMay();
        DangNhapView.VaoCon(d, "b1", "An", null, T0);
        DangNhapView.Roi(d, T0, baoMayChu: true);
        Assert.Null(d.LyDoRoi);
        Assert.Equal("{}", JsonSerializer.Serialize(ApiClient.BodyRoi(false, null)));
        Assert.Equal("{}", JsonSerializer.Serialize(ApiClient.BodyRoi(true, LyDoTuDangXuat.Ngu)));   // khoa-lai không có lyDo

        DangNhapView.VaoCon(d, "b1", "An", null, T0);
        DangNhapView.Roi(d, T0, baoMayChu: true, lyDo: "linh_tinh");
        Assert.Null(d.LyDoRoi);
    }

    [Fact]
    public void Roi_MatMang_GiuLyDoToiKhiBaoDuoc_KhoaMan_Ngu()
    {
        foreach (var ly in new[] { LyDoTuDangXuat.KhoaMan, LyDoTuDangXuat.Ngu })
        {
            var d = new DangNhapMay();
            DangNhapView.VaoCon(d, "b1", "An", null, T0);
            DangNhapView.Roi(d, T0, baoMayChu: true, lyDo: ly);
            // lượt dong-bo (máy chủ còn ghi b1) ⇒ phải báo lại, lyDo vẫn còn
            var (_, viec) = DangNhapView.NhanTuMayChu(d, new NguoiDungMayChu { Loai = LoaiNguoiDung.Con, Con = new() { Id = "b1" } }, T0.AddSeconds(5), false, T0.AddSeconds(6));
            Assert.Equal(ViecSauDongBo.BaoRoi, viec);
            Assert.Equal(ly, d.LyDoRoi);
        }
    }

    [Fact]
    public void PipeRequest_LyDo_QuaJson()
    {
        var req = new PipeRequest { Cmd = PipeCmd.DangXuat, LyDo = LyDoTuDangXuat.KhoaMan };
        var lai = JsonSerializer.Deserialize<PipeRequest>(JsonSerializer.Serialize(req, Json.Options), Json.Options)!;
        Assert.Equal(LyDoTuDangXuat.KhoaMan, lai.LyDo);
        var st = JsonSerializer.Deserialize<TrayState>("""{"tuDangXuatPhut":10}""", Json.Options)!;
        Assert.Equal(10, st.TuDangXuatPhut);
        Assert.Equal(60, st.TuDangXuatHoiGiay);
    }
}
