using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#996: hộp quà tới nhanh theo kênh chờ thay đổi, không chồng lên hộp «Xin thêm app / web», «Ba Mẹ đã huỷ quà» thành hộp ở lại.</summary>
public class BaoQua996Tests
{
    private static readonly DateTimeOffset Moc = new(2026, 12, 5, 9, 0, 0, TimeSpan.FromHours(7));

    private static HvTin Tin(string loai, string tieu, int phut = 0)
        => new() { Id = loai + phut, Loai = loai, Tieu = tieu, Noi = "«Gấu bông»", Luc = Moc.AddMinutes(phut) };

    [Fact]
    public void NhipBaMeDoi_LanDauChiGhiNho_SoTangThiHoiNgay()
    {
        var n = new NhipBaMeDoi();
        Assert.False(n.Thay(0));    // lượt trạng thái đầu: chỉ ghi nhớ, không hỏi thêm (khay vừa bật đã hỏi tin một lượt)
        Assert.False(n.Thay(0));
        Assert.True(n.Thay(1));     // Ba Mẹ vừa phát / huỷ quà ⇒ hỏi tin ngay
        Assert.False(n.Thay(1));
        Assert.True(n.Thay(3));     // hai lần đổi gộp trong một nhịp 3 giây ⇒ một lần hỏi
    }

    [Fact]
    public void NhipBaMeDoi_DichVuChayLai_DemLaiTu0_KhongHoiGia()
    {
        var n = new NhipBaMeDoi();
        n.Thay(7);
        Assert.True(n.Thay(1));     // dịch vụ chạy lại rồi Ba Mẹ đổi ngay (7 → 1) ⇒ vẫn hỏi
        Assert.False(n.Thay(1));
        Assert.True(n.Thay(0));     // số lùi về 0 (chạy lại): hỏi thừa một lượt, không lỡ tin
    }

    [Fact]
    public void TrayState_GuiQuaPipe_GiuBaMeDoiRev()
    {
        var raw = JsonSerializer.Serialize(new TrayState { BaMeDoiRev = 4 }, Json.Options);
        Assert.Equal(4, JsonSerializer.Deserialize<TrayState>(raw, Json.Options)!.BaMeDoiRev);
        // dịch vụ cũ không gửi ⇒ 0 (khay không hỏi thêm, vẫn nhịp 30 giây như trước)
        Assert.Equal(0, JsonSerializer.Deserialize<TrayState>("{\"paired\":true}", Json.Options)!.BaMeDoiRev);
    }

    [Fact]
    public void HangChoSauXin_GiuThuTuToi_LayHetThiRong()
    {
        var h = new HangChoSauXin<string>();
        h.Them("trao");
        h.Them("huy");
        Assert.Equal(2, h.SoMuc);
        Assert.Equal(new[] { "trao", "huy" }, h.LayHet());
        Assert.Equal(0, h.SoMuc);
        Assert.Empty(h.LayHet());
        h.Them("a"); h.Them("b");
        Assert.True(h.LayDau(out var a) && a == "a");   // hiện lần lượt, cũ trước
        Assert.True(h.LayDau(out var b) && b == "b");
        Assert.False(h.LayDau(out _));
    }

    [Fact]
    public void HangChoSauXin_QuaToiDa_BoMucCuNhat_DoiBeThiBoHet()
    {
        var h = new HangChoSauXin<int>();
        for (int i = 1; i <= HangChoSauXin<int>.ToiDa + 2; i++) h.Them(i);
        Assert.Equal(Enumerable.Range(3, HangChoSauXin<int>.ToiDa), h.LayHet());
        h.Them(1);
        h.Bo();
        Assert.Empty(h.LayHet());
    }

    [Fact]
    public void BaoHuyQua_LayTinHuyMoiNhat_BongBaoKhongLapLai()
    {
        var moi = new List<HvTin>
        {
            Tin("duyet_nhiem_vu", "Ba Mẹ duyệt rồi!", 0),
            Tin("huy_qua", "Ba Mẹ đã từ chối · đã hoàn 20 sao", 1),
            Tin("huy_qua", "Ba Mẹ đã huỷ quà · đã hoàn 50 sao", 2),
        };
        var huy = BaoHuyQua.Tat(moi);
        Assert.Equal(new[] { "Ba Mẹ đã huỷ quà · đã hoàn 50 sao", "Ba Mẹ đã từ chối · đã hoàn 20 sao" }, huy.Select(t => t.Tieu));
        var (tieu, phu) = BaoHuyQua.Chu(huy);
        Assert.Equal("Ba Mẹ đã huỷ / từ chối 2 quà", tieu);
        Assert.Contains("đã hoàn 50 sao", phu);
        Assert.Contains("đã hoàn 20 sao", phu);   // không mất khoản hoàn nào
        Assert.Equal(("Ba Mẹ đã từ chối · đã hoàn 20 sao", "«Gấu bông»"), BaoHuyQua.Chu(new[] { moi[1] }));
        Assert.Equal("duyet_nhiem_vu", Assert.Single(BaoHuyQua.ConLai(moi)).Loai);
        var nhieu = Enumerable.Range(0, 9).Select(i => Tin("huy_qua", $"Ba Mẹ đã từ chối · đã hoàn {i} sao", i)).ToList();
        var (t9, p9) = BaoHuyQua.Chu(nhieu);
        Assert.Equal("Ba Mẹ đã huỷ / từ chối 9 quà", t9);
        Assert.Equal(BaoHuyQua.DongToiDa + 1, p9.Split('\n').Length);   // hộp không cao quá màn hình
        Assert.EndsWith("… và 5 quà khác (xem ở Sao & quà)", p9);
        Assert.Empty(BaoHuyQua.Tat(new[] { Tin("xac_nhan_qua", "Ba Mẹ đã trao quà!") }));
        Assert.True(BaoHuyQua.ODuoc >= TimeSpan.FromMinutes(1));   // đủ lâu để đọc (bóng báo cũ chỉ vài giây)
    }
}
