using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#996 (test 0.2.52): app Con dựng lại lúc hộp «Xin thêm app / web» đang mở không được giữ bàn phím của hộp.</summary>
public class GiuPhimHop996Tests
{
    [Fact]
    public void HopBiGianhLucDungLai_TraBanPhimVeHop()
        => Assert.True(GiuPhimHop.CanTraLai(coHopTruoc: true, hopConMo: true, hopVanHoatDong: false));

    [Fact]
    public void HopVanGiuPhim_KhongKichHoatLai()
        => Assert.False(GiuPhimHop.CanTraLai(coHopTruoc: true, hopConMo: true, hopVanHoatDong: true));

    [Fact]
    public void KhongCoHopNaoDangMo_HoacHopDaDong_DeYen()
    {
        Assert.False(GiuPhimHop.CanTraLai(coHopTruoc: false, hopConMo: false, hopVanHoatDong: false));   // chính app đang hoạt động / tiến trình khác giữ phím (game)
        Assert.False(GiuPhimHop.CanTraLai(coHopTruoc: true, hopConMo: false, hopVanHoatDong: false));    // hộp vừa đóng trong lúc dựng
    }
}
