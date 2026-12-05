using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#996 (test 0.2.52): app Con dựng lại lúc hộp «Xin thêm app / web» đang mở không được giữ bàn phím của hộp.</summary>
public class GiuPhimHop996Tests
{
    [Fact]
    public void AppDungLaiGianhPhim_TraBanPhimVeHop()
        => Assert.True(GiuPhimHop.CanTraLai(coHopTruoc: true, hopConMo: true, cuaSoDungGianh: true));

    [Fact]
    public void HopVanGiuPhim_HoacConDaChuyenSangAppKhac_KhongKeoHopLen()
        => Assert.False(GiuPhimHop.CanTraLai(coHopTruoc: true, hopConMo: true, cuaSoDungGianh: false));   // hộp vẫn hoạt động / Alt-Tab sang game lúc app dựng

    [Fact]
    public void KhongCoHopNaoDangMo_HoacHopDaDong_DeYen()
    {
        Assert.False(GiuPhimHop.CanTraLai(coHopTruoc: false, hopConMo: false, cuaSoDungGianh: true));   // chính app đang hoạt động từ trước
        Assert.False(GiuPhimHop.CanTraLai(coHopTruoc: true, hopConMo: false, cuaSoDungGianh: true));    // hộp vừa đóng trong lúc dựng
    }
}
