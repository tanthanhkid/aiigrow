using AiiGrow.Core;
using Xunit;

namespace AiiGrow.Tests;

/// <summary>Màn Con Windows theo bàn thiết kế (bản 15/11 — con-bi-chan, con-het-gio, con-mat-mang).</summary>
public class ManConTests
{
    private static readonly DateTimeOffset Luc = new(2026, 11, 3, 19, 30, 0, TimeSpan.FromHours(7));

    [Theory]
    [InlineData("msedge.exe", "may_tinh")]
    [InlineData("Microsoft.MicrosoftSolitaireCollection_8wekyb3d8bbwe", "may_tinh")]
    [InlineData("Microsoft.MicrosoftSolitaireCollection_8wekyb3d8bbwe!App", "may_tinh")]
    [InlineData("y8.com", "web")]
    [InlineData("www.youtube.com", "web")]
    [InlineData("Microsoft.WindowsCalculator", "may_tinh")]
    [InlineData("setup.msi", "may_tinh")]
    [InlineData("m.y8.com", "web")]
    [InlineData("", "may_tinh")]
    public void IconMuc669_theoLoaiMuc_khongSuyTuPhanLoaiGame(string muc, string icon) => Assert.Equal(icon, ManChanView.IconMuc(muc));

    [Fact]
    public void ManChan_KhongBaoGioTuGui_ChiCoNut()
    {
        Assert.False(ManChanView.TuGui("capcut.exe", boiBaMe: false, offline: false));       // #621: app lạ cũng không tự gửi — chỉ khi Con bấm nút
        Assert.False(ManChanView.TuGui("youtube.exe", boiBaMe: true, offline: false));     // Ba Mẹ đã đặt Chặn ⇒ Con tự bấm xin
        Assert.True(ManChanView.CoNutXin("youtube.exe"));
        Assert.False(ManChanView.TuGui("capcut.exe", false, offline: true));               // mất mạng ⇒ không tự gửi
        Assert.False(ManChanView.TuGui("capcut.exe", false, false, daXin: true));          // đã xin trong phiên khay ⇒ không gửi lặp
        Assert.False(ManChanView.TuGui("cmd.exe", false, false));                          // công cụ Windows
        Assert.False(ManChanView.CoNutXin("taskmgr"));
    }

    [Fact]
    public void GoiVaExeNenCuaWindows_KhongBiDong_Issue621()
    {
        var safe = new[] { @"C:\Program Files\AiiGrow" };
        var none = new HashSet<string>();
        Assert.False(ProcessGuard.ShouldClose(@"C:\Program Files\WindowsApps\microsoft.windowscommunicationsapps_16005.14326.21594.0_x64__8wekyb3d8bbwe\HxTsr.exe", none, new HashSet<string>(), safe, @"C:\Windows"));
        Assert.False(ProcessGuard.ShouldClose(@"C:\Program Files\WindowsApps\Microsoft.Windows.Photos_2024.11.0.0_x64__8wekyb3d8bbwe\Microsoft.Photos.exe", none, new HashSet<string>(), safe, @"C:\Windows"));
        Assert.True(ProcessGuard.TienTrinhHeThongPhien.Contains("hxtsr.exe"));
    }

    [Theory]
    [InlineData("gamebarftserver.exe", false)]
    [InlineData("GameBarFTServer", false)]
    [InlineData("hxtsr.exe", false)]
    [InlineData("OneDrive.exe", false)]     // #668
    [InlineData("onedrive", false)]
    [InlineData("XboxIdp.exe", false)]
    [InlineData("WindowsPackageManagerServer.exe", false)]   // #1532
    [InlineData("Windowspackagemanagerserver", false)]
    [InlineData("StoreDesktopExtension.exe", false)]
    [InlineData("storedesktopextension", false)]
    [InlineData("winstore.app.exe", true)]   // con tự mở Microsoft Store
    [InlineData("powershell.exe", true)]
    [InlineData("regedit.exe", true)]
    [InlineData("capcut.exe", true)]
    [InlineData("taskmgr.exe", true)]
    [InlineData(null, true)]
    public void CoHienBang_TienTrinhNenKhongBatBang_Issue642(string? id, bool mong) => Assert.Equal(mong, ManChanView.CoHienBang(id));

    [Theory]
    [InlineData("windowspackagemanagerserver.exe")]
    [InlineData("storedesktopextension.exe")]
    public void TienTrinhCuaStore_ChiBoHop_KhongTuChoPhep_Issue1532(string exe)
    {
        var khong = new HashSet<string>();
        Assert.True(ProcessGuard.ShouldClose(@"C:\Users\be\AppData\Local\X\" + exe, khong, khong, new[] { @"C:\Program Files\AiiGrow" }, @"C:\Windows"));
        Assert.True(CongCuHeThongView.La(exe, null));
    }

    [Fact]
    public void OneDriveChayNgam_VanBiDongNhungKhongBatBang_Issue668()
    {
        var safe = new[] { @"C:\Program Files\AiiGrow" };
        // luật chặn giữ nguyên: OneDrive ở thư mục người dùng vẫn bị đóng khi chưa được thêm
        Assert.True(ProcessGuard.ShouldClose(@"C:\Users\be\AppData\Local\Microsoft\OneDrive\OneDrive.exe", new HashSet<string>(), new HashSet<string>(), safe, @"C:\Windows"));
        Assert.False(ManChanView.CoHienBang("OneDrive.exe"));
    }

    [Fact]
    public void LoiChan_ChuBeHieuKemMoTa_Issue668()
    {
        Assert.Equal("chỗ lưu file của Windows", ManChanView.MoTaApp("OneDrive.exe"));
        Assert.Null(ManChanView.MoTaApp("capcut.exe"));
        Assert.Equal("OneDrive", TrayView.FriendlyAppName("onedrive.exe", null));
        Assert.Equal("Con vừa mở OneDrive (chỗ lưu file của Windows). Ba Mẹ chưa cho mở app này. Con cần dùng thì bấm Xin Ba Mẹ nhé.",
            ManChanView.LoiChan("OneDrive", ManChanView.MoTaApp("onedrive")));
        Assert.Equal("Con vừa mở CapCut. Ba Mẹ chưa cho mở app này. Con cần dùng thì bấm Xin Ba Mẹ nhé.", ManChanView.LoiChan("CapCut", null));
    }

    [Fact]
    public void KetQuaGui_LoiThiKhongNoiDaGui_Issue642()
    {
        Assert.Equal((true, (string?)null), ManChanView.KetQuaGui(true, null));
        Assert.Equal((false, (string?)ManChanView.ChuaGuiDuoc), ManChanView.KetQuaGui(false, null));
        Assert.Equal((false, (string?)ManChanView.ChuaGuiDuoc), ManChanView.KetQuaGui(false, "  "));
        Assert.Equal((false, (string?)"Máy chủ từ chối"), ManChanView.KetQuaGui(false, "Máy chủ từ chối"));
    }

    [Fact]
    public void GameBar_KhongBiDong_Issue642()
    {
        var safe = new[] { @"C:\Program Files\AiiGrow" };
        Assert.False(ProcessGuard.ShouldClose(@"C:\Program Files\WindowsApps\Microsoft.XboxGamingOverlay_7.0.0.0_x64__8wekyb3d8bbwe\GameBarFTServer.exe", new HashSet<string>(), new HashSet<string>(), safe, @"C:\Windows"));
    }

    [Fact]
    public void ManChan_Chu_DungThietKe()
    {
        Assert.Equal("YouTube chưa được thêm", ManChanView.TieuDe("YouTube"));
        Assert.Equal("Chưa có trong danh sách của con", ManChanView.Phu);
        Assert.Equal("Xin Ba Mẹ thêm YouTube", ManChanView.NutXin("YouTube"));
        Assert.Equal("Danh sách · xanh: không tính phút · vàng: tính phút", ManChanView.ChuThichDs);
        Assert.Equal("Trang này chưa có trong danh sách", ManChanView.WebTieu);
        Assert.Equal(("Đã gửi Ba Mẹ duyệt CapCut", "App mới cài · gửi lúc 19:30"), ManChanView.DaGui("CapCut", false, true, Luc));
        Assert.Equal(("Đã gửi xin mở y8.com", "Trang mới · gửi lúc 19:30"), ManChanView.DaGui("y8.com", true, false, Luc));
        Assert.Equal("Ba Mẹ đã cho CapCut", ManChanView.Duoc("CapCut", false, Luc).Tieu);
        Assert.Equal("Ba Mẹ chưa mở y8.com", ManChanView.ChuaCho("y8.com", true, Luc).Tieu);
        Assert.Equal("Chờ có mạng (2)", ManChanView.ChoCoMang(2));
    }

    [Theory]
    [InlineData(LockReasons.Khoa)]
    [InlineData(LockReasons.Ngu)]       // máy chủ cũ còn gửi «ngu» / «het_gio» ⇒ hiện như Ba Mẹ khoá (không còn giờ ngủ)
    [InlineData(LockReasons.HetGio)]
    public void ManKhoa_ChiConBaMeKhoa_KhongNgoaiLe_KhongThemGio(string lyDo)
    {
        var m = ManKhoaView.For(lyDo, "Bảo Anh", offline: false);
        Assert.Equal("Ba Mẹ đang khoá máy", m.Tieu);
        Assert.Equal(new[] { ManKhoaView.NhanBaMe, ManKhoaView.BaMeDungMay }, m.Nut.Select(n => n.Ma));
        Assert.False(m.DemNguoc);
    }

    [Fact]
    public void ManKhoa_MatMang_HetSao_XinVayLuuLai()
    {
        var m = ManKhoaView.For(null, "Bảo Anh", offline: true, hetSao: true);
        Assert.True(m.MatMang);
        Assert.Equal("Hết sao rồi", m.Tieu);
        Assert.Equal("Con còn 0 sao · app «Tính phút» tạm khoá.", m.Phu);
        Assert.Equal(new[] { ManKhoaView.XinVay }, m.Nut.Select(n => n.Ma));
        Assert.Empty(ManKhoaView.For(LockReasons.Khoa, "Bảo Anh", offline: true).Nut);
    }

    [Fact]
    public void ChuCu_DaGo()
    {
        Assert.Equal("Mất mạng?", HoiAiiGrowView.The[0].Tieu);
        Assert.Equal("Máy vẫn trừ sao đúng luật", HoiAiiGrowView.The[0].Phu);
        Assert.DoesNotContain("giờ", CapNhatKhayView.GiuNguyen);
        Assert.DoesNotContain("giờ", CapNhatKhayView.NhuCu);
    }

    [Fact]
    public async Task HangXinCho_ThemTrung_Thay_GuiDungKhiMatMang()
    {
        var h = new HangXinCho();
        h.Them(new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = "capcut.exe", Luc = DateTimeOffset.Now });
        h.Them(new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = "CAPCUT.EXE", Luc = DateTimeOffset.Now });   // Con bấm lại ⇒ không thành hai lời xin
        h.Them(new LoiXinCho { Loai = LoaiXin.VaySao, Phut = 15 });
        h.Them(new LoiXinCho { Loai = LoaiXin.VaySao, Muc = "qua-1", Phut = 20 });
        Assert.Equal(3, h.Items.Count);

        foreach (var x in h.Items) x.Luc = DateTimeOffset.Now;
        int goi = 0;
        var (xong, loi) = await h.GuiAsync(x => Task.FromResult(++goi switch { 1 => KetQuaGuiXin.DaGui, 2 => KetQuaGuiXin.LoiMang, _ => KetQuaGuiXin.DaGui }), DateTimeOffset.Now);
        Assert.Single(xong);                    // lời xin thứ 2 lỗi mạng ⇒ dừng, giữ lại 2 lời xin sau
        Assert.Equal(2, h.Items.Count);
        Assert.Equal(LoaiXin.VaySao, h.Items[0].Loai);
        Assert.Equal(h.Items[0].Ma, loi);
        Assert.Equal(1, h.Items[0].LanLoi);

        (xong, _) = await h.GuiAsync(x => Task.FromResult(KetQuaGuiXin.Bo), DateTimeOffset.Now);   // máy chủ từ chối ⇒ bỏ hết, không gửi lại
        Assert.Equal(2, xong.Count);
        Assert.Empty(h.Items);
    }

    [Fact]
    public async Task HangXinCho_QuaHan_Bo_LoiMangQuaBaLan_Bo()
    {
        var h = new HangXinCho();
        var now = DateTimeOffset.Now;
        h.Them(new LoiXinCho { Loai = LoaiXin.VaySao, Phut = 15, Luc = now.AddDays(-3) });   // mất mạng 3 ngày ⇒ không gửi nữa
        h.Them(new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = "capcut.exe", Luc = now, LanLoi = HangXinCho.ThuToiDa - 1 });
        int goi = 0;
        var (xong, loi) = await h.GuiAsync(x => { goi++; return Task.FromResult(KetQuaGuiXin.LoiMang); }, now);
        Assert.Equal(1, goi);                    // lời xin quá hạn không gửi
        Assert.Equal(2, xong.Count);             // quá hạn + lỗi lần thứ 3 ⇒ bỏ
        Assert.Null(loi);
        Assert.Empty(h.Items);
    }

    [Fact]
    public void HangXinCho_GioiHan_VaPhanLoaiLoi()
    {
        var h = new HangXinCho();
        for (int i = 0; i < HangXinCho.ToiDa + 5; i++) h.Them(new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = $"app{i}.exe" });
        Assert.Equal(HangXinCho.ToiDa, h.Items.Count);
        Assert.Equal("app5.exe", h.Items[0].Muc);
        Assert.Equal(KetQuaGuiXin.LoiMang, HangXinCho.PhanLoai(new ApiException("mạng", null, new HttpRequestException("x"))));
        Assert.Equal(KetQuaGuiXin.LoiMang, HangXinCho.PhanLoai(new ApiException("hết giờ", null, new TimeoutException())));
        Assert.Equal(KetQuaGuiXin.Bo, HangXinCho.PhanLoai(new ApiException("Máy chủ trả dữ liệu rỗng")));          // lỗi của client: gửi lại cũng hỏng
        Assert.Equal(KetQuaGuiXin.LoiMang, HangXinCho.PhanLoai(new ApiException("5xx", 503)));
        Assert.Equal(KetQuaGuiXin.TamHoan, HangXinCho.PhanLoai(new ApiException("nhiều", 429, code: "bam_don")));    // #684: giữ, gửi lượt sau
        Assert.Equal(KetQuaGuiXin.LoiMang, HangXinCho.PhanLoai(new ApiException("khoá", 429, code: "tam_khoa")));    // 429 lạ: tính lần, không chặn hàng mãi
        Assert.Equal(KetQuaGuiXin.TamHoan, HangXinCho.PhanLoai(new ApiException("hết giờ", 408)));
        Assert.Equal(KetQuaGuiXin.LoiMang, HangXinCho.PhanLoai(new ApiException("cấm", 403)));
        Assert.Equal(KetQuaGuiXin.LoiMang, HangXinCho.PhanLoai(new ApiException("xoay token", 401)));
        Assert.Equal(KetQuaGuiXin.Bo, HangXinCho.PhanLoai(new ApiException("gỡ", 401, code: "token_sai")));
        Assert.Equal(KetQuaGuiXin.Bo, HangXinCho.PhanLoai(new ApiException("web cấm", 400, code: "web_cam")));
        Assert.Equal(KetQuaGuiXin.LoiMang, HangXinCho.PhanLoai(new TaskCanceledException()));
    }

    /// <summary>#684: 12 lời xin lúc mất mạng, máy chủ nhận 10 rồi trả 429 bam_don ⇒ 2 lời xin còn lại GIỮ (trước đây bị bỏ im lặng), lượt sau gửi nốt.</summary>
    [Fact]
    public async Task HangXinCho_429BamDon_GiuLai_GuiLuotSau()
    {
        var h = new HangXinCho();
        var now = new DateTimeOffset(2026, 11, 20, 9, 0, 0, TimeSpan.FromHours(7));
        for (int i = 0; i < 12; i++) h.Them(new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = $"app{i}.exe", Luc = now });
        int nhan = 0;
        Task<KetQuaGuiXin> MayChu(LoiXinCho x)
        {
            if (nhan < 10) { nhan++; return Task.FromResult(KetQuaGuiXin.DaGui); }
            return Task.FromResult(HangXinCho.PhanLoai(new ApiException("Con bấm nhanh quá", 429, code: "bam_don")));
        }
        var (xong, loi) = await h.GuiAsync(MayChu, now);
        Assert.Equal(10, xong.Count);
        Assert.Null(loi);
        Assert.Equal(2, h.Items.Count);
        Assert.All(h.Items, x => Assert.Equal(0, x.LanLoi));      // không tính lần lỗi
        Assert.Empty(h.BiBo);
        nhan = 0;
        (xong, _) = await h.GuiAsync(MayChu, now.AddMinutes(1));
        Assert.Equal(2, xong.Count);
        Assert.Empty(h.Items);
    }

    /// <summary>#684: lời xin bị bỏ (máy chủ từ chối / quá hạn / lỗi quá số lần) nằm trong BiBo ⇒ dịch vụ lưu XinBoDs ⇒ khay báo Con.</summary>
    [Fact]
    public async Task HangXinCho_BiBo_BaoCon()
    {
        var h = new HangXinCho();
        var now = new DateTimeOffset(2026, 11, 20, 9, 0, 0, TimeSpan.FromHours(7));
        h.Them(new LoiXinCho { Loai = LoaiXin.VaySao, Phut = 15, Luc = now.AddDays(-1) });                   // quá hạn
        h.Them(new LoiXinCho { Loai = "them_gio", Phut = 30, Luc = now });                                   // loại cũ: bỏ im lặng
        h.Them(new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = "roblox.exe", Ten = "Roblox", Luc = now });     // máy chủ từ chối
        h.Them(new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = "capcut.exe", Luc = now });                     // gửi được
        var (xong, _) = await h.GuiAsync(x => Task.FromResult(x.Muc == "roblox.exe" || x.Loai == "them_gio" ? KetQuaGuiXin.Bo : KetQuaGuiXin.DaGui), now);
        Assert.Equal(4, xong.Count);
        Assert.Equal(new[] { LoaiXin.VaySao, LoaiXin.XinDuyet }, h.BiBo.Select(x => x.Loai));
        var ds = new XinBoDs();
        ds.Them(h.BiBo, now);
        ds.Them(h.BiBo, now);                                    // gọi lại không nhân đôi
        Assert.Equal(2, ds.ConHan(now).Count);
        Assert.Empty(ds.ConHan(now.AddHours(25)));
        Assert.Contains("15 sao", XinBoView.Cau(ds.Items[0]));
        Assert.Contains("«Roblox»", XinBoView.Cau(ds.Items[1]));
        for (int i = 0; i < XinBoDs.ToiDa + 3; i++) ds.Them(new[] { new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = $"a{i}" } }, now);
        Assert.Equal(XinBoDs.ToiDa, ds.Items.Count);
    }

    [Fact]
    public void LopPhu777_GoKhiHopAnHoacQuaHan()
    {
        Assert.True(ManChanView.NenGiuLopPhu(true, TimeSpan.FromSeconds(5)));
        Assert.False(ManChanView.NenGiuLopPhu(false, TimeSpan.FromSeconds(5)));   // hộp đã ẩn ⇒ gỡ lớp mờ
        Assert.False(ManChanView.NenGiuLopPhu(true, ManChanView.PhuToiDa));       // quá hạn ⇒ gỡ, không giam màn hình
    }

    [Fact]
    public void HopChan777_MoHetThiDong()
    {
        Assert.True(ManChanView.HopConCan(moHet: false, moCoi: false));
        Assert.False(ManChanView.HopConCan(moHet: true, moCoi: false));
        Assert.False(ManChanView.HopConCan(moHet: false, moCoi: true));
    }

    // ----- #777 / #741 / #857: hộp chặn còn hợp lệ với trạng thái máy (mỗi lượt khay hỏi dịch vụ) -----
    private static bool HL(bool web = false, string? muc = "powershell", bool cho = false, bool khoa = false, bool moHet = false, bool moCoi = false,
        string? cheDo = CheDoAgent.Chan, string[]? webCho = null, bool danhSach = true, string[]? webChan = null)
        => ManChanView.HopConHopLe(danhSach, web, muc, cho, khoa, moHet, moCoi, cheDo, webCho, webChan);

    [Fact]
    public void HopChan_ConHopLe_KhiVanTheoDanhSach() => Assert.True(HL());

    [Fact]
    public void HopChan_DongKhiDoiCheDo_857()
    {
        // Nghi 01/12: hộp «Windows PowerShell chưa được thêm» còn sau khi Ba Mẹ đổi «Mở hết»
        Assert.False(HL(moHet: true));
        Assert.False(HL(moCoi: true));
        Assert.False(HL(khoa: true));                       // máy khoá: màn khoá thay hộp
        Assert.True(HL(khoa: true, cho: true));             // hộp đang chờ Ba Mẹ trả lời giữ lại để bé thấy kết quả
        Assert.False(HL(cheDo: CheDoAgent.GiamSat));        // về Giám sát: không chặn gì
    }

    [Fact]
    public void HopChan_MoHetRoiTheoDanhSach_HopCuKhongSongLai_777()
    {
        // «Mở hết» rồi «Theo danh sách»: lượt «Mở hết» đã đóng hộp; lượt sau hộp (nếu app bị chặn lại) là hộp mới — hàm chỉ xét trạng thái HIỆN TẠI
        Assert.False(HL(moHet: true));
        Assert.True(HL(moHet: false));
    }

    [Fact]
    public void HopWeb_DongKhiBaMeChoTrang_741()
    {
        Assert.False(HL(web: true, muc: "tiktok.com", webCho: new[] { "www.tiktok.com" }));
        Assert.False(HL(web: true, muc: "www.tiktok.com", webCho: new[] { "tiktok.com" }));
        Assert.True(HL(web: true, muc: "tiktok.com", webCho: new[] { "youtube.com", "nottiktok.com" }));
        // mục chặn cụ thể hơn dưới tên miền được cho (mail.google.com chặn, google.com cho) ⇒ trình duyệt vẫn chặn ⇒ hộp giữ
        Assert.True(HL(web: true, muc: "mail.google.com", webCho: new[] { "google.com" }, webChan: new[] { "mail.google.com" }));
        Assert.False(HL(web: true, muc: "docs.google.com", webCho: new[] { "google.com" }, webChan: new[] { "mail.google.com" }));
        // mục «www.youtube.com» chỉ phủ youtube.com, không nới sang m.youtube.com (cùng cách khớp với dịch vụ) ⇒ hộp m.youtube.com giữ
        Assert.True(HL(web: true, muc: "m.youtube.com", webCho: new[] { "www.youtube.com" }));
        Assert.False(HL(web: true, muc: "youtube.com", webCho: new[] { "www.youtube.com" }));
        // hộp mang mục chặn google.com, Ba Mẹ cho mail.google.com (trang bé đang xem) ⇒ đóng
        Assert.False(HL(web: true, muc: "google.com", webCho: new[] { "mail.google.com" }));
        // bé đã gửi lời xin: hộp tự báo «Ba Mẹ đã cho» — không đóng ngang
        Assert.True(HL(web: true, muc: "tiktok.com", cho: true, webCho: new[] { "tiktok.com" }));
    }

    [Fact]
    public void HopKhongPhaiDanhSach_KhongDong() => Assert.True(HL(danhSach: false, moHet: true, khoa: true));

    // ----- #777: khay cũ không bị hộp kẹt giữ lại sau cập nhật -----
    [Fact]
    public void ChayLaiKhay_HopChanVaLopMo_KhongGiuKhayCu()
    {
        Assert.True(ChayLaiKhay.Duoc(Array.Empty<string>(), TimeSpan.Zero));
        Assert.True(ChayLaiKhay.Duoc(new[] { "BlockedForm", "ManPhu" }, TimeSpan.Zero));   // tình huống Nghi 01/12: hộp + lớp mờ kẹt
        Assert.True(ChayLaiKhay.Duoc(new[] { "HopThongBao", "NhacQuanTriForm" }, TimeSpan.Zero));
    }

    [Fact]
    public void ChayLaiKhay_HopDangNhap_ChoToiDa()
    {
        Assert.False(ChayLaiKhay.Duoc(new[] { "XinVayForm" }, TimeSpan.FromMinutes(2)));
        Assert.False(ChayLaiKhay.Duoc(new[] { "LockForm", "BlockedForm" }, ChayLaiKhay.ChoToiDa - TimeSpan.FromSeconds(1)));
        Assert.True(ChayLaiKhay.Duoc(new[] { "XinVayForm" }, ChayLaiKhay.ChoToiDa));
    }

    [Fact]
    public void ChayLaiKhay_MayDangKhoa_KhongChayLai()
    {
        // review #912: khay mới cần vài giây mới dựng lại màn khoá ⇒ không chạy lại khi máy đang khoá, kể cả quá ChoToiDa
        Assert.False(ChayLaiKhay.Duoc(new[] { "LockForm" }, TimeSpan.FromHours(2), khoa: true));
        Assert.False(ChayLaiKhay.Duoc(Array.Empty<string>(), TimeSpan.FromHours(2), khoa: true));
        // màn «Hết sao» (LockForm chỉ báo, máy không khoá) không giữ khay cũ quá hạn
        Assert.False(ChayLaiKhay.Duoc(new[] { "LockForm" }, TimeSpan.FromMinutes(1)));
        Assert.True(ChayLaiKhay.Duoc(new[] { "LockForm" }, ChayLaiKhay.ChoToiDa));
        Assert.True(ChayLaiKhay.CoHopGiu(new[] { "BlockedForm", "XinVayForm" }));
        Assert.False(ChayLaiKhay.CoHopGiu(new[] { "BlockedForm", "ManPhu" }));
        Assert.True(ChayLaiKhay.CoHopGiu(new[] { "BlockedForm:cho" }));   // hộp chặn đang gửi / chờ lời xin
        Assert.False(ChayLaiKhay.Duoc(new[] { "BlockedForm:cho" }, TimeSpan.FromMinutes(1)));
    }
}
