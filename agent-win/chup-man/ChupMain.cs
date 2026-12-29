using System.Diagnostics;
using System.Drawing.Imaging;
using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using AiiGrow.Core;
using AiiGrow.Setup;
using AiiGrow.Tray;

namespace AiiGrow.ChupMan;

/// <summary>
/// Công cụ chụp MỌI màn của agent Windows (khay + bộ cài) với dữ liệu mẫu tiếng Việt — KHÔNG nói chuyện với dịch vụ, máy chủ, tài khoản Windows thật:
/// mỗi Form được dựng trực tiếp, dữ liệu học viên đặt vào trường riêng của Form, các lệnh gửi dịch vụ bị chặn (AppForm._busy) hoặc tự hết giờ (named pipe không có).
/// Bộ cài: chỉ gọi các bước dựng giao diện; bước «Cài» trỏ tới một máy chủ giả trên 127.0.0.1 trả lỗi «mã hết hạn» ⇒ dừng TRƯỚC mọi thay đổi trên máy.
/// Dùng:  AiiGrow.ChupMan.exe --chup-man &lt;thư mục&gt; [--ti-le 1.5] [--rong 1920 --cao 1080]
///        AiiGrow.ChupMan.exe --chup-man &lt;thư mục&gt; --kiem-luot-may-yeu   (chỉ bộ kiểm lướt máy yếu #1315 — cần AIIGROW_DO_CUON=1, xem may-yeu.ps1)
/// </summary>
internal static partial class ChupMain
{
    private const BindingFlags Moi = BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic;
    private static string _ra = ".";
    private static StreamWriter _log = StreamWriter.Null;
    private static int _loi;
    /// <summary>«Màn hình» giả định cho màn toàn màn hình (khoá) và cỡ cửa sổ app: mặc định 1920×1080.</summary>
    private static Size _man = new(1920, 1080);
    /// <summary>--chi a,b,…: chỉ chụp các màn có tên bắt đầu bằng một trong các tiền tố (lượt chụp phụ ở màn nhỏ 1366×768, #324).</summary>
    private static string[]? _chi;
    /// <summary>--bo a,b,…: bỏ các màn có tên bắt đầu bằng một trong các tiền tố — phần bù đúng của --chi, để CI chia một lượt ra hai máy mà không sót màn.</summary>
    private static string[]? _bo;

    [STAThread]
    private static int Main(string[] args)
    {
        VanHoa.GhimBatBien();   // như Main của khay và bộ cài (#1475)
        string? ra = null;
        float k = 1f;
        for (int i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--chup-man" when i + 1 < args.Length: ra = args[++i]; break;
                case "--ti-le" when i + 1 < args.Length: k = float.Parse(args[++i], CultureInfo.InvariantCulture); break;
                case "--rong" when i + 1 < args.Length: _man.Width = int.Parse(args[++i], CultureInfo.InvariantCulture); break;
                case "--cao" when i + 1 < args.Length: _man.Height = int.Parse(args[++i], CultureInfo.InvariantCulture); break;
                case "--chi" when i + 1 < args.Length: _chi = args[++i].Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries); break;
                case "--bo" when i + 1 < args.Length: _bo = args[++i].Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries); break;
                case "--kiem-luot-may-yeu": _kiemLuot = true; break;   // #1315: chỉ chạy bộ kiểm lướt máy yếu (KiemLuotMayYeu.cs)
            }
        }
        if (ra == null)
        {
            Console.Error.WriteLine("Dùng: AiiGrow.ChupMan.exe --chup-man <thư mục> [--ti-le 1.5]");
            return 2;
        }
        _ra = Path.GetFullPath(ra);
        Directory.CreateDirectory(_ra);
        _log = new StreamWriter(Path.Combine(_ra, "chup.log"), false, new UTF8Encoding(false)) { AutoFlush = true };
        ChupDpi.K = k;

        Application.SetHighDpiMode(HighDpiMode.SystemAware);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.SetDefaultFont(new Font("Segoe UI", 9f * k));   // phông mặc định của control không đặt Font — cũng theo hệ số
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) => { _loi++; Log("LỖI (ThreadException): " + e.Exception); };

        Log($"tỉ lệ giả lập {k:0.##} · Clay.Scale {AiiGrow.ClayUi.Clay.Scale:0.##} · màn thật {Screen.PrimaryScreen!.Bounds.Size} · màn giả định {_man} · DPI hệ thống {DpiHeThong()}");

        Log("phông: " + AiiGrow.ClayUi.PhongChu.MoTa);

        var t = new System.Windows.Forms.Timer { Interval = 100 };
        t.Tick += async (_, _) =>
        {
            t.Stop();
            try { if (_kiemLuot) await KiemLuotMayYeu(); else await ChayHet(); }
            catch (Exception e) { _loi++; Log("LỖI: " + e); }
            Log($"xong · {_loi} lỗi");
            Application.ExitThread();
        };
        t.Start();
        Application.Run();
        _log.Dispose();
        return _loi == 0 ? 0 : 1;
    }

    private static async Task ChayHet()
    {
        // #1175: bộ kiểm cuộn / nền cắt / đo vẽ PIN — chạy TRƯỚC để log và ảnh hỏng không bị ảnh khác làm nhiễu
        await Kiem1175();
        // #1210: chớp khi chuyển màn / mở khoá / mở màn mới + độ nặng
        await Kiem1210();
        // #1415: tên nhiệm vụ dài hiện đủ ở danh sách và cửa sổ nộp bài
        await KiemTenDai1415();
        // #1466: mục Kế hoạch — mọi màn + 5 mục thanh bên không đè nhau (cả cửa sổ thấp)
        await ChupKeHoach1466();
        await Mot("app-hom-nay", () => ManApp("app-hom-nay", MucApp.HomNay, TrangThai(), true));
        await Mot("app-hom-nay-mat-mang", () => ManApp("app-hom-nay-mat-mang", MucApp.HomNay,
            TrangThai(s => { s.Offline = true; s.OfflineSince = DateTimeOffset.Now.AddMinutes(-25); s.BaiChoMang = 1; }), true));
        await Mot("app-hom-nay-dich-vu-tat", () => ManApp("app-hom-nay-dich-vu-tat", MucApp.HomNay, TrangThai(), true, kn: KetNoiView.Chon(false, null)));
        await Mot("app-hom-nay-mo-bang-ma", () => ManApp("app-hom-nay-mo-bang-ma", MucApp.HomNay,
            TrangThai(s => { s.MinutesLeft = null; s.MoOfflineDen = DateTimeOffset.Now.AddMinutes(30); s.MoOfflineTu = DateTimeOffset.Now; s.Offline = true; s.OfflineSince = DateTimeOffset.Now.AddHours(-2); s.BaiChoMang = 1; }), true));
        // 15/11 (bàn thiết kế them-er4nxw6z / them-upgropiw): Hôm nay đang nợ Ba Mẹ (hết sao) · chế độ «Mở hết»
        await Mot("app-hom-nay-dang-no", () => ManApp("app-hom-nay-dang-no", MucApp.HomNay, TrangThai(s => { s.Sao = -15; s.No = 15; s.QuyConPhut = 0; }), true));
        await Mot("app-hom-nay-mo-het", () => ManApp("app-hom-nay-mo-het", MucApp.HomNay, TrangThai(s => { s.MoHet = true; s.QuyConPhut = null; s.Sao = 18; }), true));
        // #324 (ảnh 7): cửa sổ app thấp như laptop 1366×768 (vùng làm việc trừ thanh tác vụ 48 px) — thanh bên phải còn đủ «Tin nhắn» + chân «Đổi người / Ba Mẹ dùng máy»
        await Mot("app-thanh-ben-thap", () => ManApp("app-thanh-ben-thap", MucApp.HomNay, TrangThai(), true, co: new Size(Math.Min(UI.Px(1000), _man.Width), Math.Min(UI.Px(680), _man.Height - 48))));
        await Mot("app-nhiem-vu", () => ManApp("app-nhiem-vu", MucApp.NhiemVu, TrangThai(), true));
        await Mot("app-phan-qua", () => ManApp("app-phan-qua", MucApp.PhanQua, TrangThai(), true));
        await Mot("app-qua-cua-con", () => ManApp("app-qua-cua-con", MucApp.PhanQua, TrangThai(), true, quaCuaCon: true));
        await Mot("app-tin-nhan", () => ManApp("app-tin-nhan", MucApp.TinNhan, TrangThai(), true));
        await Mot("app-nhiem-vu-loi-tai", () => ManApp("app-nhiem-vu-loi-tai", MucApp.NhiemVu, TrangThai(), false,
            loiTai: "Không kết nối được máy chủ. Con kiểm tra Wi-Fi rồi bấm Thử lại nhé."));

        // Thiết kế chốt 05/11 (docs/thiet-ke-chot/con-bi-chan, con-mat-mang 12/14): app Ba Mẹ chặn → nút xin; app lạ → tự gửi → chờ → kết quả.
        await Mot("chan-app", () => ManChan("chan-app", "youtube.exe", "YouTube", null));
        await Mot("chan-da-gui", () => ManChan("chan-da-gui", "capcut.exe", "CapCut", "DaGui", tuGui: true));
        await Mot("chan-ba-me-cho", () => ManChan("chan-ba-me-cho", "capcut.exe", "CapCut", "Duoc", kq: new RequestStatus { KetQua = "da_them", Nhom = "tinh_phut", TenNguoiDuyet = "Mẹ Lan" }));
        await Mot("chan-ba-me-cho-khong-tinh", () => ManChan("chan-ba-me-cho-khong-tinh", "y8.com", "y8.com", "Duoc", web: true,
            kq: new RequestStatus { KetQua = "da_them", Nhom = "khong_tinh_phut", TenNguoiDuyet = "Mẹ Lan" }));
        await Mot("chan-ba-me-mo-tam", () => ManChan("chan-ba-me-mo-tam", "capcut.exe", "CapCut", "MoTam",
            kq: new RequestStatus { KetQua = "mo_tam", TenNguoiDuyet = "Mẹ Lan", MoTam = new MoTamYc { Phut = 30, Den = DateTimeOffset.Now.AddMinutes(30) } }));
        await Mot("chan-ba-me-chua-cho", () => ManChan("chan-ba-me-chua-cho", "capcut.exe", "CapCut", "ChuaCho",
            kq: new RequestStatus { KetQua = "chua_them", TenNguoiDuyet = "Mẹ Lan", LoiNhan = "Cuối tuần Mẹ làm video cùng con nhé." }));
        await Mot("chan-web", () => ManChan("chan-web", "y8.com", "y8.com", null, web: true));
        // #307 con-bi-chan: Ba Mẹ mở trang «Tính phút» (them-0uw5wpyr) / chưa mở (them-nle7pkdv)
        await Mot("chan-web-ba-me-cho", () => ManChan("chan-web-ba-me-cho", "y8.com", "y8.com", "Duoc", web: true,
            kq: new RequestStatus { KetQua = "da_them", Nhom = "tinh_phut", TenNguoiDuyet = "Mẹ Lan" }));
        await Mot("chan-web-chua-cho", () => ManChan("chan-web-chua-cho", "y8.com", "y8.com", "ChuaCho", web: true,
            kq: new RequestStatus { KetQua = "chua_them", TenNguoiDuyet = "Mẹ Lan", LoiNhan = "Trang này nhiều quảng cáo, con chơi Roblox nhé." }));
        await Mot("het-sao-popup", () => ManChan("het-sao-popup", "robloxplayerbeta.exe", "Roblox", "HetSao"));
        await Mot("chan-web-da-gui", () => ManChan("chan-web-da-gui", "y8.com", "y8.com", "DaGui", web: true));
        await Mot("chan-app-mat-mang", () => ManChan("chan-app-mat-mang", "capcut.exe", "CapCut", "MatMang"));
        await Mot("chan-da-luu-cho-mang", () => ManChan("chan-da-luu-cho-mang", "capcut.exe", "CapCut", "DaLuu"));

        // #307 cmt-khoa-ba-me-khoa: «Ba Mẹ khoá lúc HH:mm.» + «Nhắn Ba Mẹ» nút chính
        await Mot("khoa-ba-me-khoa", () => ManKhoa("khoa-ba-me-khoa", TrangThai(s => { s.Locked = true; s.LockReason = LockReasons.Khoa; s.KhoaLuc = DateTimeOffset.Now.AddMinutes(-3); s.BietHanKhoa = true; s.KhoaHetLuc = DateTimeOffset.Now.Date.AddDays(1).AddHours(6.5); })));   // #978: «Khoá tới 06:30 sáng mai»
        await Mot("khoa-mat-mang", () => ManKhoa("khoa-mat-mang", TrangThai(s => { s.Locked = true; s.LockReason = LockReasons.Khoa; s.Offline = true; })));
        // 15/11 «Sắp hết sao» (đếm ngược) → «Hết sao rồi» (không khoá máy) · mất mạng hết sao (cmt-khoa-mat-mang) · nhắc «Còn 5 sao»
        await Mot("het-sao-dem-nguoc", () => ManHetSao("het-sao-dem-nguoc", HetSaoView.For(45, "Roblox", TrayView.TenKhongTinh(TrangThai()), false), 45));
        await Mot("het-sao", () => ManHetSao("het-sao", HetSaoView.For(null, null, new[] { "Từ điển", "Học với AiiRob" }, false), null));
        await Mot("het-sao-doi-be", () => ManHetSao("het-sao-doi-be", HetSaoView.For(null, null, new[] { "Từ điển", "Học với AiiRob" }, true), null, "Bảo Anh",
            // cùng tín hiệu với khay: bé đăng nhập thật trên máy dùng chung
            dangDung: TrayView.DangDungMayChung(TrangThai(s => { s.BeId = "c1"; s.MayRieng = false; }))));
        await Mot("het-sao-mat-mang", () => ManHetSao("het-sao-mat-mang", ManKhoaView.For(null, "Bảo Anh", offline: true, hetSao: true), null));
        // #307 con-mat-mang: mã sai (them-y4zv21p3) · đã lưu lời xin vay từ màn khoá (them-dsrf5ift) · từ app (them-a86wn24i)
        await Mot("het-sao-mat-mang-ma-sai", () => ManHetSao("het-sao-mat-mang-ma-sai", ManKhoaView.For(null, "Bảo Anh", offline: true, hetSao: true), null, sau: f =>
        {
            var o = (OfflineCodePanel)Lay(f, "_code")!;
            ((TextBox)Lay(o, "_box")!).Text = "123456";
            o.DatSai();
        }));
        await Mot("khoa-mat-mang-da-luu", () => ManHop("khoa-mat-mang-da-luu", () => HopDaLuu.Hop(XinVayView.DaLuu, XinVayView.Nut(15), 1, ManKhoaView.VeManKhoa)));
        await Mot("xin-vay-da-luu", () => ManHop("xin-vay-da-luu", () => HopXinVay(false, f => { DatTruong(f, "_soDaXin", 15); Goi(f, "VeDaLuu", 1); })));
        await Mot("nhac-5-sao", () => ManHop("nhac-5-sao", () => new NhacSaoForm(5, "Roblox")));
        // #1136: «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi mở máy — bước 1 (đã gõ) · bước 2 «Con chắc là không còn nhiệm vụ nào ở trường chứ?»
        await Mot("hoi-nhiem-vu", () => ManHop("hoi-nhiem-vu", () => { var f = new HoiNhiemVuForm(); ((TextBox)Lay(f, "_o")!).Text = "Bài tập Toán trang 25, học thuộc bài Tiếng Việt"; return f; }));
        await Mot("hoi-nhiem-vu-trong", () => ManHop("hoi-nhiem-vu-trong", () => new HoiNhiemVuForm()));
        await Mot("hoi-nhiem-vu-chac", () => ManHop("hoi-nhiem-vu-chac", () => { var f = new HoiNhiemVuForm(); Goi(f, "VeBuoc2"); return f; }));
        await Mot("bao-be-khoa-may", () => ManHop("bao-be-khoa-may", () => { var b = BaoBeDoiTrangThai.KhoaMay(LockReasons.Khoa); return new HopThongBao(b.Icon, b.Tieu, b.Phu, "Đã hiểu", true); }));
        await Mot("bao-be-het-gio", () => ManHop("bao-be-het-gio", () => { var b = BaoBeDoiTrangThai.HetGioChoi(GioiHanMay.HetGioNgay, null); return new HopThongBao(b.Icon, b.Tieu, b.Phu, "Đã hiểu", true); }));
        await Mot("bao-be-them-web", () => ManHop("bao-be-them-web", () => { var b = BaoTuTin.Tu(new HvTin { Loai = "them_web", Tieu = "Ba Mẹ vừa cho phép thêm web", Noi = "youtube.com. Con mở lại trình duyệt nếu trang chưa vào được nhé." })!;   /* #902: tin máy chủ phát (lib/hoc-vien.ts tinWeb), khay không tự đoán */ return new HopThongBao(b.Icon, b.Tieu, b.Phu, "Đã hiểu", true); }));
        await Mot("hoi-aiigrow", () => ManHop("hoi-aiigrow", () => new HoiAiiGrowForm()));
        await Mot("cap-nhat-khay-co-ban-moi", () => ManHop("cap-nhat-khay-co-ban-moi", () => { var f = new CapNhatKhayForm(kiemNgay: false); DatXong(f, "VeCoBanMoi", "0.2.10"); return f; }));
        await Mot("cap-nhat-khay-moi-nhat", () => ManHop("cap-nhat-khay-moi-nhat", () => { var f = new CapNhatKhayForm(kiemNgay: false); DatXong(f, "VeMoiNhat", "0.2.10"); return f; }));

        // 15/11 «Xin Ba Mẹ cho vay sao» (them-xsmcu9jj → them-luui7gvq → them-fsif1cbl / them-zo8kohea) + «Sao dùng thế nào?» (them-a7sh10qs)
        await Mot("xin-vay", () => ManHop("xin-vay", () => HopXinVay(false, f => ((TextBox)Lay(f, "_note")!).Text = "Con làm nốt bài với bạn ạ")));
        await Mot("xin-vay-da-gui", () => ManHop("xin-vay-da-gui", () => HopXinVay(false, f => { DatTruong(f, "_soDaXin", 15); f.VeDaGui(); })));
        await Mot("xin-vay-ba-me-cho", () => ManHop("xin-vay-ba-me-cho", () => HopXinVay(false, f => f.VeDuoc("Mẹ Lan", "Chơi xong nhớ làm việc nhà trả nợ nhé!", 15, new HvSao { Sao = 0, No = 15, PhutCon = 15 }))));
        await Mot("xin-vay-chua-cho", () => ManHop("xin-vay-chua-cho", () => HopXinVay(false, f => f.VeChuaCho("Mẹ Lan", "Hôm nay đủ rồi con, mai chơi tiếp nhé.", new HvSao()))));
        await Mot("sao-dung-the-nao", () => ManHop("sao-dung-the-nao", () => HopXinVay(true, null)));
        // #307 them-rgy15s87: xin vay mở từ popup «Hết sao rồi»
        await Mot("xin-vay-tu-het-sao", () => ManHop("xin-vay-tu-het-sao", () =>
        {
            XinVayForm.AppDs.AppTinh = TrayView.TenTinh(TrangThai());
            XinVayForm.AppDs.AppKhong = TrayView.TenKhongTinh(TrangThai());
            var f = new XinVayForm(taiNgay: false, tuHetSao: true);
            f.DatMau(new HvSao());
            ((TextBox)Lay(f, "_note")!).Text = "Con đang xây dở nhà với bạn";
            return f;
        }));
        // #307 con-xin: «Xin thêm YouTube» (them-bxw40sw9) → Đã gửi (them-6tn8aozf) → Mẹ Lan đã thêm (them-359v1pre) / chưa thêm (them-vkdikuo0)
        await Mot("xin-them", () => ManHop("xin-them", () => new XinThemForm("youtube.exe", null, 18)));
        await Mot("xin-them-da-gui", () => ManHop("xin-them-da-gui", () => { var f = new XinThemForm("youtube.exe", null, 18); f.VeDaGui(); return f; }));
        await Mot("xin-them-ba-me-them", () => ManHop("xin-them-ba-me-them", () =>
        {
            var f = new XinThemForm("youtube.exe", null, 18);
            f.VeKetQua(KetQuaXinView.Loai.DaThem, new RequestStatus { KetQua = "da_them", Nhom = "tinh_phut", TenNguoiDuyet = "Mẹ Lan", LoiNhan = "Xem xong thì nghỉ mắt nhé con." });
            return f;
        }));
        await Mot("xin-them-chua-them", () => ManHop("xin-them-chua-them", () =>
        {
            var f = new XinThemForm("youtube.exe", null, 18);
            f.VeKetQua(KetQuaXinView.Loai.ChuaThem, new RequestStatus { KetQua = "chua_them", TenNguoiDuyet = "Mẹ Lan", LoiNhan = "Con xem YouTube Kids trước nha." });
            return f;
        }));
        // #422 con-xin: «Xin thêm app / web» — thẻ App trên máy (them-c0sycsos) / Trang web (them-u94tbp3x)
        var appMau = new[]
        {
            new AppTrenMay { Muc = "youtube.exe", Ten = "YouTube" }, new AppTrenMay { Muc = "robloxplayerbeta.exe", Ten = "Roblox" },
            new AppTrenMay { Muc = "minecraft.exe", Ten = "Minecraft" }, new AppTrenMay { Muc = "scratch.exe", Ten = "Scratch" },
            new AppTrenMay { Muc = "zalo.exe", Ten = "Zalo" }, new AppTrenMay { Muc = "microsoft.mspaint", Ten = "Paint 3D" },
        };
        await Mot("xin-them-chon-app", () => ManHop("xin-them-chon-app", () =>
        {
            var f = new XinThemForm(18);
            f.DatMau(appMau, "youtube.exe", "Con xem video vẽ tranh ạ");
            return f;
        }));
        await Mot("xin-them-chon-web", () => ManHop("xin-them-chon-web", () =>
        {
            var f = new XinThemForm(18, web: true);
            f.DatMau(appMau, null, "Con học làm game trên Scratch ạ", "scratch.mit.edu");
            return f;
        }));
        // #996: bàn phím trên hộp chặn («Xin lại» tới được bằng Tab) + lưới chọn app (mỗi ô nhận Tab, Enter chọn) — kiểm, không chụp
        await Mot("kiem-phim-996", () => KiemPhim996(appMau));
        // #996 (test 0.2.52): mở hộp «Xin thêm app / web» từ app Con bằng chuột thật rồi gõ phím thật (SendInput) — phím phải vào hộp, kể cả khi app dựng lại
        await Mot("kiem-focus-996", () => KiemFocusThat996(appMau));
        // Nộp bài (con-ngay-thuong 05 / 07 / 14)
        await Mot("nop-anh", () => ManHop("nop-anh", () => new NopBaiForm(NhiemVuMoi()[3])));
        await Mot("nop-ghi-am", () => ManHop("nop-ghi-am", () => new NopBaiForm(NhiemVuMoi()[1])));
        await Mot("nop-viet", () => ManHop("nop-viet", () =>
        {
            var f = new NopBaiForm(NhiemVuMoi()[1]);
            DatTruong(f, "_theViet", true);
            Goi(f, "Ve");
            ((TextBox)Lay(f, "_note")!).Text = "Con thích nhất Dế Mèn vì bạn ấy dũng cảm";
            return f;
        }));
        await Mot("nop-da-nop", () => ManHop("nop-da-nop", () => { var f = new NopBaiForm(NhiemVuMoi()[3]); Goi(f, "VeDaNop", new HvNopKq { TrangThai = "cho_duyet" }); return f; }));
        // Màn kết quả Ba Mẹ trả lời (con-ngay-thuong 09 / 11 / 26) + đổi quà (30 → 28) + Ba Mẹ dùng máy (18)
        await Mot("ket-qua-duyet", () => ManHop("ket-qua-duyet", () => new KetQuaHop("Nhiệm vụ").Dau("phao_hoa", KhoiCon.Mau.Vang, "Ba Mẹ duyệt rồi!", "Dọn phòng")
            .Chip("+10 sao", true, "30 → 40 sao").Loi("Ba Mẹ", "Phòng gọn quá, giỏi lắm con!").Nut("Xem sao & đổi quà", true, "sao", null).Nut("Làm việc tiếp theo", false, "tick", null)));
        await Mot("ket-qua-lam-lai", () => ManHop("ket-qua-lam-lai", () => new KetQuaHop("Nhiệm vụ").Dau("tro_lai", KhoiCon.Mau.Cam, "Ba Mẹ nhờ con làm lại", "Đọc sách 20 phút")
            .Loi("Ba Mẹ", "Con đọc to hơn chút nhé, Mẹ nghe chưa rõ.").Chip("+10 sao", true, "Chưa cộng sao · ghi lại để nhận").Nut(AppConView.NutKhoe, true, "tai", null).LienKet("Để sau", null, null)));
        await Mot("ket-qua-trao-qua", () => ManHop("ket-qua-trao-qua", () => new KetQuaHop("Quà").Dau("qua", KhoiCon.Mau.Vang, "Ba Mẹ đã trao quà!", "Đọc truyện cùng Ba")
            .TheNhan("Đã nhận", "Đổi 30 sao · 30 → 0 sao")
            .Dong("Còn 0 sao · làm nhiệm vụ để có thêm", false, AiiGrow.ClayUi.Clay.DiemInk).Nut("Làm nhiệm vụ kiếm sao", true, "tick", null).Nut("Xem quà của con", false, null, null)));
        await Mot("doi-qua", () => ManHop("doi-qua", () => new DoiQuaHop(CuaHang().Qua[0], 60)));
        await Mot("doi-qua-chua-du", () => ManHop("doi-qua-chua-du", () => new DoiQuaHop(CuaHang().Qua[0], 30)));
        // 06/11 (L13 — con-ngay-thuong 01–08): máy dùng chung, chọn tên + PIN, Ba Mẹ nhập mã, Ba Mẹ đang dùng máy, Đổi người / Đăng xuất
        await Mot("chon-ten", () => ManChonTen("chon-ten", null));
        // lưới tên theo số bé (1 / 3 / 5): một hàng, thẻ vừa màn, không đè nút «Ba Mẹ dùng máy»; 150% là cỡ CI thứ hai (125% chưa có trong workflow)
        await Mot("chon-ten-1-be", () => ManChonTen("chon-ten-1-be", null, 1));
        await Mot("chon-ten-3-be", () => ManChonTen("chon-ten-3-be", null, 3));
        await Mot("chon-ten-5-be", () => ManChonTen("chon-ten-5-be", null, 5));
        await Mot("chon-ten-nhap-pin", () => ManChonTen("chon-ten-nhap-pin", st => { ManChonTenView.ChonBe(st, HoSoMau().Con[0], DateTimeOffset.Now); st.So = "48"; }));
        // #324: dựng lại thẻ (PIN → «‹» về lưới tên) trong khối tắt vẽ — ảnh chụp từ màn thật phải sạch, không còn mảng thẻ PIN cũ
        await Mot("chon-ten-pin-roi-lui", () => ManChonTen("chon-ten-pin-roi-lui", st => ManChonTenView.ChonBe(st, HoSoMau(1).Con[0], DateTimeOffset.Now), 1,
            sau: async f => { await Cho(800); Goi(f, "Lui"); }));
        await Mot("chon-ten-pin-sai", () => ManChonTen("chon-ten-pin-sai", st => { ManChonTenView.ChonBe(st, HoSoMau().Con[0], DateTimeOffset.Now); st.ConLan = 3; }));
        await Mot("chon-ten-tam-khoa", () => ManChonTen("chon-ten-tam-khoa", st => { ManChonTenView.ChonBe(st, HoSoMau().Con[0], DateTimeOffset.Now); st.Buoc = BuocChonTen.TamKhoa; st.ChoDen = DateTimeOffset.Now.AddSeconds(15); }));
        await Mot("chon-ten-quen-pin", () => ManChonTen("chon-ten-quen-pin", st => { ManChonTenView.ChonBe(st, HoSoMau().Con[0], DateTimeOffset.Now); ManChonTenView.MoQuen(st); }));
        await Mot("chon-ten-ba-me-ma", () => ManChonTen("chon-ten-ba-me-ma", st => { ManChonTenView.MoBaMe(st, false); st.So = "48"; }));
        await Mot("ba-me-dung-may", () => ManHop("ba-me-dung-may", () => { var f = new BaMeDungForm(); f.Den(DateTimeOffset.Now.AddMinutes(28)); return f; }));
        await Mot("nhac-quan-tri-trong", () => ManHop("nhac-quan-tri-trong", () => new NhacQuanTriForm(new[] { "Ba Mẹ" })));   // #863
        await Mot("nhac-quan-tri-trong-2", () => ManHop("nhac-quan-tri-trong-2", () => new NhacQuanTriForm(new[] { "Ba Mẹ", "Administrator" })));
        await Mot("ba-me-nhap-ma-app", () => ManHop("ba-me-nhap-ma-app", () => new BaMeMaHop()));
        await Mot("doi-be", () => ManHop("doi-be", () => new DoiBeHop("Bảo Anh", false, 18)));
        await Mot("doi-be-may-rieng", () => ManHop("doi-be-may-rieng", () => new DoiBeHop("Bảo Anh", true, 18)));   // #1029
        // 14/11 (docs/thiet-ke-chot/DOI-1411.md): con-ngay-thuong 24 «Cần mã của Ba Mẹ» (menu khay «Thoát AiiGrow…») + 25 «Giỏi lắm! 5 ngày liền»
        await Mot("thoat-can-ma", () => ManHop("thoat-can-ma", () =>
        {
            var f = new ThoatForm(false);
            DatTruong(f, "_baoOk", (bool?)true);
            DatTruong(f, "_baoStatus", "da_bao");
            Goi(f, "Ve");
            return f;
        }));
        await Mot("gioi-lam-chuoi", () => ManHop("gioi-lam-chuoi", () =>
        {
            // 5 ngày liền T6 → hôm nay (Thứ Ba 03/11), vừa lên Cấp 3 nhờ +10 sao
            var tuan = Enumerable.Range(0, 7).Select(i => new HvNgayChuoi
            {
                Ngay = new DateOnly(2026, 11, 3).AddDays(i - 6).ToString("yyyy-MM-dd"), Thu = (2 + 7 + i - 6) % 7, Co = i >= 2,
            }).ToList();
            return new KetQuaHop("Giỏi lắm!").Rob("sao", "5", "ngày liền!", ChuoiView.Phu(5)).Tuan(tuan).Cap(3, true, 10)
                .Nut("Tuyệt! Nhận 10 sao", true, "sao", null);
        }));

        await Mot("khay-menu", ManMenuKhay);
        // Bóng báo khay («Còn 5 phút»…): runner Windows Server không hiện thông báo (đã thử, ảnh chỉ có màn nền) ⇒ không chụp được ở đây.

        // Bộ cài theo thiết kế chốt 05/11 (docs/thiet-ke-chot/con-cai-win): mỗi màn gọi thẳng hàm dựng màn (không đụng máy thật).
        await Mot("cai-1-chao", () => ManCai("cai-1-chao", _ => { }));
        await Mot("cai-2-dieu-khoan", () => ManCai("cai-2-dieu-khoan", f =>
        {
            Goi(f, "BuocDieuKhoan");
            foreach (var c in TatCa(f).OfType<SetupForm.OTichDongY>()) c.Checked = true;
        }));
        await Mot("cai-3-chon-tai-khoan", () => ManCai("cai-3-chon-tai-khoan", f =>
        {
            DatTruong(f, "_accounts", TaiKhoanMau());
            DatTruong(f, "_child", ConMau());
            Goi(f, "HienTaiKhoan", 1);
        }));
        await Mot("cai-3-tao-tai-khoan", () => ManCai("cai-3-tao-tai-khoan", f =>
        {
            DatTruong(f, "_accounts", TaiKhoanMau());
            Goi(f, "HienTaiKhoan", 2);
            var o = TatCa(f).OfType<TextBox>().ToList();
            if (o.Count > 0) o[0].Text = "minhkhoi";
            if (o.Count > 1) o[1].Text = "khoi2016";
        }));
        await Mot("cai-3-chi-mot-tai-khoan-quan-tri", () => ManCai("cai-3-chi-mot-tai-khoan-quan-tri", f =>
        {
            var toi = new LocalAccount("Minh Khoi", SidToi(), true);
            DatTruong(f, "_accounts", new List<LocalAccount> { toi });
            Goi(f, "KiemTaiKhoan", toi);
        }));
        await Mot("cai-4-ma-ghep", () => ManCai("cai-4-ma-ghep", f =>
        {
            DatTruong(f, "_child", ConMau());
            Goi(f, "BuocGhep");
            TatCa(f).OfType<TextBox>().First().Text = "482915";   // ô đầu nhận 6 số ⇒ tự dàn đủ 6 ô
        }));
        await Mot("cai-4-ma-ghep-thieu-so", () => ManCai("cai-4-ma-ghep-thieu-so", f =>
        {
            DatTruong(f, "_child", ConMau());
            Goi(f, "BuocGhep");
            TatCa(f).OfType<TextBox>().First().Text = "48291";
            TatCa(f).OfType<Button>().First(b => b.Text == "Ghép vào nhà").PerformClick();
        }));
        await Mot("cai-4-ma-sai-may-chu", () => ManCai("cai-4-ma-sai-may-chu", f =>
        {
            DatTruong(f, "_child", ConMau());
            Goi(f, "ManMaSai", new InstallOptions { Server = "http://127.0.0.1:9", Code = "482916", Child = ConMau() });
        }));
        await Mot("cai-4-link-tu-ghep", () => ManCai("cai-4-link-tu-ghep", f =>
        {
            DatTruong(f, "_child", ConMau());
            Goi(f, "BuocGhep");
        }, () => new SetupForm(new EnrollmentPackage { Server = "http://127.0.0.1:9", Token = "goi-mau" })));
        await Mot("cai-5-dang-cai", ManDangCai);
        await Mot("cai-5-mat-mang", () => ManCai("cai-5-mat-mang", f =>
            Goi(f, "ManMatMang", new InstallOptions
            {
                Server = "http://127.0.0.1:9", Code = "482915", Child = ConMau(),
                Pair = new PairResult { DeviceId = "may1", Token = "t", ChildName = "Minh Khôi" },
            })));
        // #862: tài khoản quản trị chưa có mật khẩu ⇒ màn đặt mật khẩu (dữ liệu mẫu — không đọc / đổi tài khoản thật)
        await Mot("cai-5b-mat-khau-qt", () => ManCai("cai-5b-mat-khau-qt", f => Goi(f, "ManMatKhauQuanTri", QuanTriMau(1), (Action)(() => { }), true, new List<string>(), null)));
        await Mot("cai-5b-mat-khau-qt-nhieu", () => ManCai("cai-5b-mat-khau-qt-nhieu", f => Goi(f, "ManMatKhauQuanTri", QuanTriMau(2), (Action)(() => { }), true, new List<string>(), null)));
        await Mot("cai-5b-mat-khau-qt-tung-cai", () => ManCai("cai-5b-mat-khau-qt-tung-cai", f =>
        {
            Goi(f, "ManMatKhauQuanTri", QuanTriMau(2), (Action)(() => { }), false, new List<string>(), null);
            var o = TatCa(f).OfType<TextBox>().ToList();
            o[0].Text = "HoaXanh2026"; o[1].Text = "HoaXanh2026";
        }));
        await Mot("cai-5b-mat-khau-qt-loi", () => ManCai("cai-5b-mat-khau-qt-loi", f =>
        {
            Goi(f, "ManMatKhauQuanTri", QuanTriMau(1), (Action)(() => { }), true, new List<string>(), null);
            var o = TatCa(f).OfType<TextBox>().ToList();
            o[0].Text = "abc1"; o[1].Text = "abc2";
            TatCa(f).OfType<Button>().First(b => b.Text.StartsWith("Đặt mật khẩu")).PerformClick();
        }));
        await Mot("cai-5b-tu-dat-sau", () => ManCai("cai-5b-tu-dat-sau", f => Goi(f, "ManTuDatSau", QuanTriMau(2), (Action)(() => { }), true, new List<string>())));
        await Mot("cai-5b-da-dat", () => ManCai("cai-5b-da-dat", f => Goi(f, "ManDaDatMatKhau", new List<string> { "Ba Mẹ (BaMe)", "admin" }, (Action)(() => { }))));
        await Mot("cai-6-xong", () => ManCai("cai-6-xong", f => Goi(f, "BuocXong", ConMau(), "Minh Khôi", false)));
        await Mot("cai-6-xong-may-rieng", () => ManCai("cai-6-xong-may-rieng", f => Goi(f, "BuocXong", ConMau(), "Minh Khôi", true)));
        await Mot("cap-nhat", () => ManHop("cap-nhat", () => new CapNhatForm(new PhatHienCai(CheDoBoCai.CapNhat, new Version(0, 2, 9), new Version(0, 2, 10)))));
        await Mot("cap-nhat-da-moi-nhat", () => ManHop("cap-nhat-da-moi-nhat", () => new CapNhatForm(new PhatHienCai(CheDoBoCai.DaMoiNhat, new Version(0, 2, 10), new Version(0, 2, 10)))));
    }

    // =========================================================== các màn

    /// <summary>Ví quà mẫu (con-ngay-thuong 23/24/38): quà có điều kiện, phiếu chờ trao, voucher còn dùng + đã dùng, huy hiệu.</summary>
    private static ViQuaMay ViQuaMau() => new()
    {
        Con = new() { Id = "c1", Ten = "Bảo Anh" }, Sao = 450, SaoGiu = 50,
        Qua = new()
        {
            new() { Id = "q1", Ten = "Chọn món bữa tối", Loai = "dac_quyen", Sao = 50, Du = true, ChoTraoTu = DateTimeOffset.Now.AddHours(-2), ConHopLe = true },
            new() { Id = "q2", Ten = "Đi xem phim", Loai = "dac_quyen", Sao = 300, Du = true, DieuKien = new() { ChiCuoiTuan = true }, ConHopLe = false, LyDoKhong = "chi_cuoi_tuan" },
            new() { Id = "q3", Ten = "AiiCafe 20k", Loai = "voucher", Sao = 200, MenhGia = 20000, LaVoucher = true, Du = true, ConHopLe = true, DoiDuoc = true },
            new() { Id = "q4", Ten = "AiiCafe 50k", Loai = "voucher", Sao = 500, MenhGia = 50000, LaVoucher = true, Du = false, ConThieu = 50, ConHopLe = true },
        },
        PhieuCho = new() { new() { Id = "p1", Ten = "Chọn món bữa tối", Loai = "dac_quyen", Sao = 50, DoiLuc = DateTimeOffset.Now.AddHours(-2) } },
        DaTrao = new() { new() { Id = "p2", Ten = "Thêm 30 phút chơi", Loai = "phut", Sao = 60, TraoLuc = DateTimeOffset.Now.AddDays(-3) } },
        Voucher = new()
        {
            new() { Ten = "AiiCafe 50k", Ma = "AG7K3M9PQR2X", Qr = "AG7K3M9PQR2X", MenhGia = 50000, TrangThai = "da_phat_hanh", HetHan = DateTimeOffset.Now.AddDays(49), ConNgay = 49 },
            new() { Ten = "AiiCafe 20k", Ma = "AG2P8Q4WZ6TN", MenhGia = 20000, TrangThai = "da_dung", HetHan = DateTimeOffset.Now.AddDays(10), DungLuc = DateTimeOffset.Now.AddDays(-5) },
        },
        HuyHieu = new()
        {
            new() { Ma = "sieng_doc", Ten = "Siêng đọc sách", MoTa = "Đọc sách 5 ngày liền", DatLuc = DateTimeOffset.Now.AddDays(-2) },
            new() { Ma = "tu_lap", Ten = "Bé tự lập", MoTa = "Làm đủ 5 việc trong 1 ngày", DatLuc = DateTimeOffset.Now.AddDays(-9) },
        },
    };

    private static async Task ManApp(string ten, MucApp muc, TrayState s, bool coDuLieu, KetNoiInfo? kn = null, string? loiTai = null, bool quaCuaCon = false, Size? co = null)
    {
        var f = new AppForm();
        DatTruong(f, "_dangTai", true);   // chặn RefreshAsync (gọi dịch vụ qua named pipe) — dữ liệu mẫu đặt thẳng vào trường
        if (coDuLieu)
        {
            DatTruong(f, "_tq", TongQuan());
            DatTruong(f, "_ch", CuaHang());
            DatTruong(f, "_tin", Tin());
            DatTruong(f, "_tuCham", new List<HvNvDong> { new() { Id = "t9", Ten = "Học 1 bài với AiiRob", Diem = 20, Sao = 20, TuCham = true, Bo = "tu_lap" } });
            DatTruong(f, "_viQua", ViQuaMau());
        }
        if (quaCuaCon) DatTruong(f, "_xemQuaCuaCon", true);
        DatTruong(f, "_loiTai", loiTai);
        f.TinMoi = muc == MucApp.TinNhan ? 0 : 2;
        if (co is Size c) { f.MinimumSize = Size.Empty; DatCuaSo(f, c, laClient: false); }   // cỡ cả cửa sổ (gồm thanh tiêu đề) như máy thật
        else DatCuaSo(f, new Size(UI.Px(1000), UI.Px(680)), laClient: true);
        f.Apply(s, DateTimeOffset.Now, kn ?? KetNoiView.Chon(true, s));
        f.ShowFront(muc);
        await Cho(1500);
        Chup(f, ten);
        f.Dispose();
    }

    /// <summary>Hộp chặn ở một bước (tên enum BlockedForm.Buoc; null = bước đầu của app Ba Mẹ chặn). Không gửi gì: dựng thẳng bước bằng phản chiếu.</summary>
    private static async Task ManChan(string ten, string appId, string appName, string? buoc, bool tuGui = false, bool web = false, RequestStatus? kq = null)
    {
        var st = TrangThai();
        var f = new BlockedForm(appId, appName, boiBaMe: true, offline: buoc == "MatMang", st.AppDuocPhep, web, appTinhPhut: st.AppTinhPhut, phutCon: st.QuyConPhut,
            tenDuocPhep: st.TenAppDuocPhep, tenTinhPhut: st.TenAppTinhPhut);
        if (kq != null) { kq.Luc ??= DateTimeOffset.Now; DatTruong(f, "_kq", kq); }
        if (tuGui) DatTruong(f, "_tuGui", true);
        DatTruong(f, "_choMang", 2);
        if (buoc != null && buoc != "MatMang")
        {
            var kieu = typeof(BlockedForm).GetNestedType("Buoc", Moi)!;
            Goi(f, "Ve", Enum.Parse(kieu, buoc));
        }
        try
        {
            // #307: hộp chặn nằm giữa màn — con trỏ chuột của runner ở giữa màn làm nút chính «hover» (trông như xám/mờ) ⇒ dời con trỏ ra góc
            try { Cursor.Position = new Point(0, 0); } catch { }
            f.Show();
            await Cho(1200);
            Chup(f, ten);
        }
        finally { f.Dispose(); }
    }

    /// <summary>#996 (test 05/12): Tab trên hộp chặn tới được nút «Xin lại» (kể cả khi kết quả Ba Mẹ tới lúc hộp đang mở — focus cũ bị bỏ);
    /// chip danh sách không nhận focus; lưới «Xin thêm app»: mọi ô app là điểm dừng Tab, Enter chọn ô đang có focus. Sai ⇒ dòng LỖI (CI đỏ).</summary>
    private static async Task KiemPhim996(AppTrenMay[] appMau)
    {
        var st = TrangThai();
        var f = new BlockedForm("capcut.exe", "CapCut", boiBaMe: true, offline: false, st.AppDuocPhep, appTinhPhut: st.AppTinhPhut, phutCon: st.QuyConPhut,
            tenDuocPhep: st.TenAppDuocPhep, tenTinhPhut: st.TenAppTinhPhut);
        try
        {
            try { Cursor.Position = new Point(0, 0); } catch { }
            f.Show();   // bước đầu: «CapCut chưa được thêm» + chip danh sách của con + nút xin
            await Cho(600);
            KiemTab(f, "chan-app", null);
            DatTruong(f, "_kq", new RequestStatus { KetQua = "chua_them", TenNguoiDuyet = "Mẹ Lan", Luc = new DateTimeOffset(2026, 12, 5, 19, 32, 0, TimeSpan.FromHours(7)) });
            Goi(f, "Ve", Enum.Parse(typeof(BlockedForm).GetNestedType("Buoc", Moi)!, "ChuaCho"));   // Ba Mẹ trả lời lúc hộp đang mở
            await Cho(300);
            if (f.ActiveControl is not Button { } b || b.Text != KetQuaXinView.XinLai)
                Loi996($"chan-chua-cho: focus sau khi vẽ lại không ở «{KetQuaXinView.XinLai}» ({f.ActiveControl?.GetType().Name} «{f.ActiveControl?.Text}»)");
            KiemTab(f, "chan-chua-cho", KetQuaXinView.XinLai);
        }
        finally { f.Dispose(); }

        var x = new XinThemForm(18);
        x.DatMau(appMau, null);
        x.StartPosition = FormStartPosition.Manual;
        x.Location = new Point(40, 40);
        try
        {
            x.Show();
            await Cho(500);
            var o = TatCa(x).OfType<AiiGrow.ClayUi.ClayRadio>().Where(r => r.MoiODungTab).ToList();
            if (o.Count != appMau.Length) Loi996($"xin-them-chon-app: {o.Count} ô app có MoiODungTab, cần {appMau.Length}");
            var tab = KiemTab(x, "xin-them-chon-app", null);
            foreach (var r in o) if (!tab.Contains(r)) Loi996($"xin-them-chon-app: ô «{r.Text}» không nhận Tab");
            if (o.Count > 2)
            {
                // không Focus() trước: RadioButton tự chọn khi nhận focus không qua Tab ⇒ kiểm sẽ luôn đạt; gửi thẳng phím Enter cho ô
                if (o[2].Checked) Loi996($"xin-them-chon-app: ô «{o[2].Text}» đã chọn trước khi bấm Enter");
                Goi(o[2], "OnKeyDown", new KeyEventArgs(Keys.Enter));
                await Cho(100);
                if (!o[2].Checked) Loi996($"xin-them-chon-app: Enter không chọn ô «{o[2].Text}»");
                if (o.Any(r => !r.TabStop)) Loi996("xin-them-chon-app: chọn một ô xong các ô khác mất điểm dừng Tab");
                if (KiemTab(x, "xin-them-chon-app (đã chọn)", null).Count(c => c is AiiGrow.ClayUi.ClayRadio { MoiODungTab: true }) != o.Count) Loi996("xin-them-chon-app: sau khi chọn, Tab không còn qua mọi ô");
            }
        }
        finally { x.Dispose(); }

        // đổi sang thẻ «Trang web» khi chưa gõ địa chỉ, chưa chọn app (nút gửi tắt): thẻ web phải ở lại (focus đặt lại không được tự chọn thẻ app)
        var w = new XinThemForm(18);
        w.DatMau(appMau, null);
        w.StartPosition = FormStartPosition.Manual;
        w.Location = new Point(40, 40);
        try
        {
            w.Show();
            await Cho(400);
            var theWeb = TatCa(w).OfType<AiiGrow.ClayUi.ClayRadio>().FirstOrDefault(r => !r.MoiODungTab && r.Text == XinThemChonView.TheWeb);
            if (theWeb == null) Loi996("xin-them-doi-the: không thấy thẻ «Trang web»");
            else
            {
                theWeb.PerformClick();
                await Cho(600);
                if (Lay(w, "_theWeb") is not true) Loi996("xin-them-doi-the: bấm «Trang web» xong hộp quay lại thẻ app");
                else Log($"xin-them-doi-the: ở thẻ web, focus {w.ActiveControl?.GetType().Name}");
            }
        }
        finally { w.Dispose(); }
    }

    /// <summary>#996 (test 0.2.52 «form Xin thêm app / web: bàn phím vẫn vào cửa sổ chính phía sau»): app Con (Hôm nay) hiện + được bấm bằng chuột thật vào
    /// nút «Xin thêm app / web» (như máy Con: nút đó thành ActiveControl của app), hộp mở ⇒ hộp phải là cửa sổ tiền cảnh; app dựng lại nội dung (số phút đổi /
    /// tải lại) lúc hộp mở ⇒ hộp vẫn giữ bàn phím; gõ chữ thật vào ô nhập đầu tiên (ô tìm app, #1124) rồi xoá; Tab thật tới ô app, Space chọn; Esc đóng hộp.
    /// Mọi phím / chuột đi qua SendInput (hàng đợi nhập của Windows như bàn phím thật), không gọi thẳng OnKeyDown.</summary>
    private static async Task KiemFocusThat996(AppTrenMay[] appMau)
    {
        if (IntPtr.Size != 8) { Log("kiem-focus-996: BỎ (chỉ dựng INPUT cho tiến trình 64-bit)"); return; }
        if (Math.Abs(ChupDpi.K - 1f) > 0.01f) { Log("kiem-focus-996: chỉ chạy ở lượt 100% (tỉ lệ giả lập làm cửa sổ to hơn màn runner — chuột thật bấm trượt)"); return; }
        var app = new AppForm();
        DatTruong(app, "_dangTai", true);   // không gọi dịch vụ
        DatTruong(app, "_tq", TongQuan());
        DatTruong(app, "_ch", CuaHang());
        DatTruong(app, "_tin", Tin());
        DatTruong(app, "_viQua", ViQuaMau());
        DatCuaSo(app, new Size(UI.Px(1000), UI.Px(680)), laClient: true);
        app.Apply(TrangThai(), new DateTimeOffset(2026, 12, 5, 19, 30, 0, TimeSpan.FromHours(7)), KetNoiView.Chon(true, TrangThai()));   // mốc giờ cố định
        var chuotCu = Cursor.Position;
        XinThemForm? x = null;
        app.XinMoClicked += () =>
        {
            // như TrayContext.OpenXinMo: hộp chọn mới, Show() không chủ
            x = new XinThemForm(18);
            x.DatMau(appMau, null);
            x.StartPosition = FormStartPosition.Manual;
            x.Location = new Point(UI.Px(260), UI.Px(60));
            x.Show();
        };
        try
        {
            app.ShowFront(MucApp.HomNay);
            await Cho(1200);
            var nut = TatCa(app).OfType<Button>().FirstOrDefault(b => b.Text == XinThemChonView.NutHomNay && b.Visible);
            if (nut == null) { Loi996($"focus-that: không thấy nút «{XinThemChonView.NutHomNay}» trên Hôm nay"); return; }
            BamChuot(nut.PointToScreen(new Point(nut.Width / 2, nut.Height / 2)));
            await ChoDen(() => x is { Visible: true } && GetForegroundWindow() == x.Handle, 3000);
            if (x == null) { Loi996("focus-that: bấm chuột thật vào nút mà hộp không mở (runner không nhận input?)"); return; }
            if (!ReferenceEquals(app.ActiveControl, nut)) Log($"focus-that: (ghi chú) ActiveControl app sau khi bấm: {app.ActiveControl?.GetType().Name} «{app.ActiveControl?.Text}»");
            Log($"focus-that: sau khi mở — tiền cảnh {TenCuaSo(GetForegroundWindow())}, ActiveForm «{Form.ActiveForm?.Text}», focus hộp {x.ActiveControl?.GetType().Name}");
            if (GetForegroundWindow() != x.Handle) { Loi996($"focus-that: mở hộp xong cửa sổ tiền cảnh là {TenCuaSo(GetForegroundWindow())}, không phải hộp"); return; }   // không gõ phím thật vào cửa sổ khác

            // app Con dựng lại lúc hộp đang mở (số phút / tải lại 60 giây / tin mới) — trước bản sửa: WinForms SetFocus control kế của app ⇒ app giành bàn phím
            Goi(app, "Render");
            await Cho(400);
            Log($"focus-that: sau khi app dựng lại — tiền cảnh {TenCuaSo(GetForegroundWindow())}");
            if (GetForegroundWindow() != x.Handle) { Loi996($"focus-that: app Con dựng lại ⇒ tiền cảnh {TenCuaSo(GetForegroundWindow())}, hộp mất bàn phím"); return; }

            // chữ thật: focus mở hộp ở ô nhập đầu tiên — thẻ «App trên máy» từ #1124 là ô «Tìm app trên máy» (trên lưới; lời nhắn nằm dưới lưới)
            // ⇒ «abc» phải vào ô tìm, app phía sau không nhận; xoá bằng Backspace thật để lưới hiện lại đủ app cho bước Tab
            var tim = (TextBox)Lay(x, "_timApp")!;
            var timTruoc = tim.Text;
            GoPhim(Keys.A, Keys.B, Keys.C);
            await ChoDen(() => tim.Text == timTruoc + "abc", 2000);
            if (tim.Text != timTruoc + "abc") Loi996($"focus-that: gõ «abc» bằng bàn phím thật — ô tìm app «{tim.Text}», ô lời nhắn «{((TextBox)Lay(x, "_note")!).Text}» (focus {x.ActiveControl?.GetType().Name}, tiền cảnh {TenCuaSo(GetForegroundWindow())})");
            else
            {
                GoPhim(Keys.Back, Keys.Back, Keys.Back);
                await ChoDen(() => tim.Text == timTruoc, 2000);
                await Cho(500);   // bộ lọc lưới chờ 200 ms sau phím cuối
                if (tim.Text != timTruoc) Loi996($"focus-that: Backspace thật không xoá ô tìm app («{tim.Text}»)");
            }

            // Tab thật tới ô app đầu tiên, Space chọn
            AiiGrow.ClayUi.ClayRadio? toi = null;
            for (int i = 0; i < 20 && toi == null; i++)
            {
                GoPhim(Keys.Tab);
                await Cho(120);
                if (x.ActiveControl is AiiGrow.ClayUi.ClayRadio { MoiODungTab: true } r) toi = r;
            }
            if (toi == null) Loi996($"focus-that: 20 lần Tab thật không tới ô app nào (focus {x.ActiveControl?.GetType().Name} «{x.ActiveControl?.Text}»)");
            else
            {
                Log($"focus-that: Tab thật tới ô «{toi.Text}» (đã chọn trước Space: {toi.Checked})");
                GoPhim(Keys.Tab);   // sang ô kế (chưa chọn) rồi Space
                await Cho(150);
                if (x.ActiveControl is not AiiGrow.ClayUi.ClayRadio { MoiODungTab: true } ke)
                    Loi996($"focus-that: Tab từ ô «{toi.Text}» không sang ô app kế (focus {x.ActiveControl?.GetType().Name} «{x.ActiveControl?.Text}»)");   // không bấm Space vào chỗ khác (nút gửi)
                else
                {
                    var daChon = ke.Checked;
                    GoPhim(Keys.Space);
                    await Cho(300);
                    if (!ke.Checked) Loi996($"focus-that: Space thật không chọn ô «{ke.Text}»");
                    else Log($"focus-that: Space chọn ô «{ke.Text}» (trước đó {(daChon ? "đã" : "chưa")} chọn) — nút gửi «{((Button?)Lay(x, "_gui"))?.Text}»");
                }
            }

            // dựng lại lần nữa khi đang ở lưới ⇒ focus vẫn ở hộp
            Goi(app, "Render");
            await Cho(300);
            if (GetForegroundWindow() != x.Handle) { Loi996($"focus-that: app dựng lại lần hai ⇒ tiền cảnh {TenCuaSo(GetForegroundWindow())}"); return; }

            GoPhim(Keys.Escape);
            await ChoDen(() => x.IsDisposed || !x.Visible, 2000);
            if (!x.IsDisposed && x.Visible) Loi996("focus-that: Esc thật không đóng hộp");
            else Log("focus-that: Esc đóng hộp");
        }
        finally
        {
            if (x is { IsDisposed: false }) x.Dispose();
            app.Dispose();
            try { Cursor.Position = chuotCu; } catch { }   // các màn chụp sau không dính trạng thái hover
        }

        // hộp một mục («Xin thêm YouTube» của màn chặn): nút gửi bấm được ngay ⇒ mở hộp focus vẫn ở ô lời nhắn, không ở nút gửi / ✕
        var m = new XinThemForm("youtube.exe", null, 18) { StartPosition = FormStartPosition.Manual, Location = new Point(40, 40) };
        try
        {
            m.Show();
            await ChoDen(() => m.ActiveControl is TextBox, 1500);
            if (m.ActiveControl is not TextBox) Loi996($"focus-mot-muc: mở hộp focus ở {m.ActiveControl?.GetType().Name} «{m.ActiveControl?.Text}», không ở ô lời nhắn");
            else Log("focus-mot-muc: mở hộp focus ở ô lời nhắn");
        }
        finally { m.Dispose(); }
    }

    /// <summary>Chờ tới khi điều kiện đúng (tối đa <paramref name="hanMs"/>) — runner chậm không báo sai vì chờ cứng.</summary>
    private static async Task ChoDen(Func<bool> dk, int hanMs)
    {
        var sw = Stopwatch.StartNew();
        while (!dk() && sw.ElapsedMilliseconds < hanMs) await Cho(50);
    }

    private static string TenCuaSo(IntPtr h)
    {
        if (h == IntPtr.Zero) return "(không có)";
        var c = Control.FromHandle(h);
        return c != null ? $"{c.GetType().Name} «{c.Text}»" : $"cửa sổ ngoài 0x{h.ToInt64():X}";
    }

    private static void BamChuot(Point p)
    {
        Cursor.Position = p;
        var a = new INPUT[]
        {
            new() { type = 0, u = new INPUTU { mi = new MOUSEINPUT { dwFlags = 0x0002 } } },   // LEFTDOWN
            new() { type = 0, u = new INPUTU { mi = new MOUSEINPUT { dwFlags = 0x0004 } } },   // LEFTUP
        };
        var n = SendInput((uint)a.Length, a, Marshal.SizeOf<INPUT>());
        if (n != a.Length) Log($"SendInput chuột: gửi {n}/{a.Length} (lỗi {Marshal.GetLastWin32Error()})");
    }

    private static void GoPhim(params Keys[] ds)
    {
        var a = new List<INPUT>();
        foreach (var k in ds)
        {
            a.Add(new INPUT { type = 1, u = new INPUTU { ki = new KEYBDINPUT { wVk = (ushort)k } } });
            a.Add(new INPUT { type = 1, u = new INPUTU { ki = new KEYBDINPUT { wVk = (ushort)k, dwFlags = 0x0002 } } });   // KEYUP
        }
        var n = SendInput((uint)a.Count, a.ToArray(), Marshal.SizeOf<INPUT>());
        if (n != a.Count) Log($"SendInput phím: gửi {n}/{a.Count} (lỗi {Marshal.GetLastWin32Error()})");
    }

    [StructLayout(LayoutKind.Sequential)] private struct INPUT { public uint type; public INPUTU u; }
    [StructLayout(LayoutKind.Explicit)] private struct INPUTU { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] private struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] private struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
    [DllImport("user32.dll", SetLastError = true)] private static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();

    /// <summary>Thứ tự Tab của cửa sổ (control nhận được focus bằng Tab). Có chip / thanh tiến độ trong đó ⇒ LỖI (Tab dừng ở chỗ vô hình);
    /// <paramref name="canToi"/> ≠ null mà không có nút đó ⇒ LỖI.</summary>
    private static List<Control> KiemTab(Form f, string ten, string? canToi)
    {
        var ds = new List<Control>();
        Control? c = null;
        for (int i = 0; i < 2000 && (c = f.GetNextControl(c, true)) != null; i++)
            if (c.CanSelect && c.TabStop) ds.Add(c);
        foreach (var v in ds.Where(v => v is ChipClay or ThanhTienDo)) Loi996($"{ten}: Tab dừng ở {v.GetType().Name} «{v.Text}»");
        if (canToi != null && !ds.Any(v => v is ButtonBase && v.Text == canToi)) Loi996($"{ten}: Tab không tới nút «{canToi}»");
        Log($"{ten}: Tab qua {ds.Count} chỗ — " + string.Join(" · ", ds.Select(v => $"{v.GetType().Name} «{v.Text}»")));
        return ds;
    }

    private static void Loi996(string m) { _loi++; Log("LỖI " + m); }

    /// <summary>«Ai đang dùng máy?» với 2 bé mẫu; <paramref name="buoc"/> đặt bước (PIN, sai, chờ 15 giây, quên PIN, Ba Mẹ nhập mã) rồi vẽ lại.</summary>
    private static async Task ManChonTen(string ten, Action<ManChonTenState>? buoc, int soBe = 2, Func<LockForm, Task>? sau = null)
    {
        var f = new LockForm();
        f.WindowState = FormWindowState.Normal;
        DatCuaSo(f, _man, laClient: false);
        try
        {
            DatTruong(f, "_hs", HoSoMau(soBe));
            f.Show();
            f.Apply(TrangThai(s => { s.Locked = true; s.LockReason = LockReasons.ChonTen; s.NguoiDung = LoaiNguoiDung.Chua; s.MinutesLeft = null; }));
            await Cho(3500);   // lượt hỏi ho-so (không có dịch vụ) hết giờ trước khi đặt bước
            DatTruong(f, "_hs", HoSoMau(soBe));
            if (buoc != null) buoc((ManChonTenState)Lay(f, "_ct")!);
            Goi(f, "VeChonTen");
            if (sau != null) await sau(f);
            await Cho(1200);
            Chup(f, ten);
        }
        finally { f.CloseForReal(); f.Dispose(); }
    }

    private static HoSoMay HoSoMau(int soBe = 2)
    {
        var ten = new[] { "Bảo Anh", "Bảo Minh", "Gia Hân", "Minh Khôi", "Thảo Nhi", "Quốc Bảo" };
        var sao = new[] { 18, -20, 1250, 7, -1250, 64 };
        var hs = new HoSoMay { Con = new() };
        for (int i = 0; i < Math.Clamp(soBe, 1, 6); i++) hs.Con.Add(new() { Id = "c" + (i + 1), Ten = ten[i], CoPin = true, Sao = sao[i] });
        return hs;
    }

    private static async Task ManKhoa(string ten, TrayState s)
    {
        var f = new LockForm();
        f.WindowState = FormWindowState.Normal;   // phóng to theo «màn giả định», không theo màn runner
        DatCuaSo(f, _man, laClient: false);
        try
        {
            f.Show();          // đúng thứ tự TrayContext.HandleLock: Show rồi mới Apply
            f.Apply(s);
            await Cho(2200);   // chờ hiệu ứng ổ khoá «đóng sập»
            Chup(f, ten);
        }
        finally { f.CloseForReal(); f.Dispose(); }   // lỗi giữa chừng: màn khoá TopMost không được ở lại che các ảnh sau
    }

    /// <summary>Hộp cập nhật: bỏ lượt hỏi dịch vụ (không có ở máy chụp), dựng thẳng một bước.</summary>
    private static void DatXong(Form f, string buoc, string ban)
    {
        Goi(f, "XoaHet");
        Goi(f, buoc, ban);
        Goi(f, "Xong");
    }

    private static async Task ManHop(string ten, Func<Form> tao)
    {
        var f = tao();
        f.StartPosition = FormStartPosition.Manual;
        f.Location = new Point(40, 40);
        try
        {
            f.Show();
            await Cho(1000);
            Chup(f, ten);
        }
        finally { f.Dispose(); }
    }

    /// <summary>Hộp «Xin Ba Mẹ cho vay sao» với dữ liệu mẫu (0 sao) — không chờ lượt tải từ dịch vụ.</summary>
    private static XinVayForm HopXinVay(bool saoDung, Action<XinVayForm>? buoc)
    {
        XinVayForm.AppDs.AppTinh = TrayView.TenTinh(TrangThai());
        XinVayForm.AppDs.AppKhong = TrayView.TenKhongTinh(TrangThai());
        var f = new XinVayForm(saoDung, taiNgay: false);
        f.DatMau(saoDung ? new HvSao { Sao = 18, PhutCon = 18 } : new HvSao());
        buoc?.Invoke(f);
        return f;
    }

    /// <summary>Màn «Sắp hết sao» / «Hết sao» (LockForm chỉ báo — không khoá máy) với nội dung dựng sẵn.</summary>
    private static async Task ManHetSao(string ten, ManKhoa m, int? giay, string tenCon = "Bảo Anh", bool dangDung = false, Action<LockForm>? sau = null)
    {
        var f = new LockForm(chiBao: true);
        f.WindowState = FormWindowState.Normal;
        DatCuaSo(f, _man, laClient: false);
        try
        {
            f.Show();
            f.ApHetSao(m, tenCon, giay, DateTimeOffset.Now.AddMinutes(-20), dangDung: dangDung);
            sau?.Invoke(f);
            await Cho(1500);
            Chup(f, ten);
        }
        finally { f.CloseForReal(); f.Dispose(); }
    }

    private static async Task ManMenuKhay()
    {
        var ctx = new TrayContext();
        ((System.Windows.Forms.Timer)Lay(ctx, "_timer")!).Stop();
        ((System.Windows.Forms.Timer)Lay(ctx, "_hvTimer")!).Stop();
        ((ToolStripMenuItem)Lay(ctx, "_statusItem")!).Text = KetNoiView.DongMenu(KetNoiView.Chon(true, TrangThai()), TrangThai());
        ((ToolStripMenuItem)Lay(ctx, "_thoatItem")!).Visible = true;   // #307 them-g4d1cfk1 có «Thoát AiiGrow…» (khay thật hiện khi có trạng thái dịch vụ)
        var ni = (NotifyIcon)Lay(ctx, "_ni")!;
        var menu = ni.ContextMenuStrip!;
        var wa = Screen.PrimaryScreen!.WorkingArea;
        menu.Show(new Point(wa.Right - 40, wa.Bottom - 10), ToolStripDropDownDirection.AboveLeft);
        await Cho(800);
        Chup(menu, "khay-menu");
        menu.Close();
        await Cho(3500);   // lượt hỏi dịch vụ đầu tiên của TrayContext hết giờ rồi mới huỷ
        ctx.Dispose();
    }

    private static async Task ManCai(string ten, Action<SetupForm> buoc, Func<SetupForm>? tao = null)
    {
        var f = tao?.Invoke() ?? new SetupForm();
        f.StartPosition = FormStartPosition.Manual;
        f.Location = new Point(40, 40);
        try
        {
            f.Show();
            await Cho(300);
            buoc(f);
            await Cho(1000);
            Chup(f, ten);
        }
        finally { f.Dispose(); }
    }

    /// <summary>Bước «Cài»: máy chủ giả trên 127.0.0.1 nhận lời ghép nhưng chưa trả lời (chụp «Đang cài…»), rồi trả lỗi 410 «mã hết hạn» như máy chủ thật (màn «Mã ghép đã hết hạn»)
    /// (server/lib/gia-dinh.ts) ⇒ Installer.RunAsync dừng ở bước ghép, TRƯỚC khi ghi cấu hình / hạ quyền / cài dịch vụ.</summary>
    private static async Task ManDangCai()
    {
        var nghe = new TcpListener(IPAddress.Loopback, 0);
        nghe.Start();
        try
        {
            var port = ((IPEndPoint)nghe.LocalEndpoint).Port;
            var ketNoi = nghe.AcceptTcpClientAsync();
            using var f = new SetupForm();   // lỗi / hết giờ chờ ⇒ cửa sổ «Đang cài…» TopMost không ở lại che ảnh sau
            f.StartPosition = FormStartPosition.Manual;
            f.Location = new Point(40, 40);
            f.Show();
            await Cho(300);
            var con = ConMau();
            DatTruong(f, "_child", con);
            Goi(f, "BuocCai", new InstallOptions { Server = $"http://127.0.0.1:{port}", Code = "482915", Child = con });
            await Cho(1500);
            Chup(f, "cai-5-dang-cai");

            var c = await ketNoi.WaitAsync(TimeSpan.FromSeconds(10));
            using (c)
            {
                var st = c.GetStream();
                var buf = new byte[16384];
                st.ReadTimeout = 500;
                try { while (st.Read(buf, 0, buf.Length) > 0 && c.Available > 0) { } } catch (IOException) { }
                var than = Encoding.UTF8.GetBytes("{\"error\":\"ma_het_han\",\"message\":\"Mã đã hết hạn — xin Ba Mẹ mã mới\"}");
                var dau = Encoding.ASCII.GetBytes($"HTTP/1.1 410 Gone\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {than.Length}\r\nConnection: close\r\n\r\n");
                await st.WriteAsync(dau);
                await st.WriteAsync(than);
                await st.FlushAsync();
                await Cho(1500);
            }
            Chup(f, "cai-5-ma-het-han");   // 410 ma_het_han ⇒ màn «Mã ghép đã hết hạn»
        }
        finally { nghe.Stop(); }
    }

    // =========================================================== dữ liệu mẫu

    private static TrayState TrangThai(Action<TrayState>? sua = null)
    {
        var s = new TrayState
        {
            Paired = true, ChildName = "Bảo Anh", Mode = Modes.Hoc, CanExchangePoints = true,
            QuyConPhut = 18, No = 0,
            DungTheoApp = new List<DungApp> { new() { AppId = "robloxplayerbeta.exe", Ten = "Roblox", Phut = 30 }, new() { AppId = "youtubekids.exe", Ten = "YouTube Kids", Phut = 12 }, new() { AppId = "tudien.exe", Ten = "Từ điển", Phut = 8 } },
            LastSyncAt = DateTimeOffset.Now.AddMinutes(-1), CheDo = CheDoAgent.Chan,
            PlayChoices = new List<string> { "robloxplayerbeta.exe", "minecraft.exe", "youtube.com" },
            // bàn thiết kế 15/11: Bảo Anh còn 18 sao = 18 phút; «Không tính phút»: Học với AiiRob, Từ điển · «Tính phút»: Roblox, YouTube Kids
            Sao = 18,
            AppDuocPhep = new List<string> { "hocvoiairob.exe", "tudien.exe" },
            AppTinhPhut = new List<string> { "robloxplayerbeta.exe", "youtubekids.exe" },
            // #307: tên hiển thị theo danh sách app máy (không tên tiến trình «Tudien», «Youtubekids»)
            TenAppDuocPhep = new List<string> { "Học với AiiRob", "Từ điển" },
            TenAppTinhPhut = new List<string> { "Roblox", "YouTube Kids" },
        };
        sua?.Invoke(s);
        return s;
    }

    private static List<HvNhiemVu> NhiemVu() => new()
    {
        new() { Id = "nv1", Ten = "Đọc 20 trang «Dế Mèn phiêu lưu ký»", MoTa = "Đọc xong kể lại cho Ba Mẹ nghe nhân vật con thích nhất và vì sao.",
            Diem = 30, BangChung = "van_ban", TrangThai = "dang_lam", Luot = "l1", Han = DateTimeOffset.Now.AddHours(5), PhutToiThieu = 20 },
        new() { Id = "nv2", Ten = "Dọn góc học tập", MoTa = "Xếp sách vở gọn gàng, lau bàn, chụp một tấm ảnh gửi Ba Mẹ.",
            Diem = 15, BangChung = "anh", TrangThai = "san_sang", Han = DateTimeOffset.Now.AddDays(1) },
        new() { Id = "nv3", Ten = "Luyện 30 phút tiếng Anh trên Duolingo", Diem = 25, BangChung = "tu_dong", TrangThai = "san_sang", GiaoRieng = true },
        new() { Id = "nv4", Ten = "Tưới cây ngoài ban công", MoTa = "Tưới đủ năm chậu, nhớ tưới cả chậu hoa giấy ở góc.", Diem = 10, BangChung = "anh",
            TrangThai = "can_bo_sung", Luot = "l2", LyDo = "Ảnh hơi mờ, con chụp lại giúp Ba Mẹ nhé — chụp cả năm chậu cây." },
        new() { Id = "nv5", Ten = "Làm bài tập Toán trang 45–46", Diem = 20, BangChung = "anh", TrangThai = "du_hom_nay", DangCho = 1 },
    };

    /// <summary>Nhiệm vụ bộ Tự lập của thiết kế chốt (con-ngay-thuong 03).</summary>
    private static List<HvNhiemVu> NhiemVuMoi() => new()
    {
        new() { Id = "a1", Ten = "Dọn phòng", MoTa = "Chụp cả căn phòng cho Ba Mẹ xem", Diem = 10, Sao = 10, BangChung = "anh", TrangThai = "du_hom_nay", DangCho = 1, Hinh = "choi", Bo = "tu_lap" },
        new() { Id = "a2", Ten = "Đọc sách 20 phút", MoTa = "Đọc to cho Ba Mẹ nghe nhé", Diem = 10, Sao = 10, BangChung = "ghi_am", TrangThai = "dang_lam", Luot = "l2", Hinh = "sach", Bo = "tu_lap" },
        new() { Id = "a3", Ten = "Tự đánh răng", Diem = 10, Sao = 10, BangChung = "xong", TrangThai = "san_sang", LapLai = "hang_ngay", Hinh = "ban_chai", Bo = "tu_lap" },
        new() { Id = "a4", Ten = "Tự xếp cặp", MoTa = "Chụp cặp sách đã soạn", Diem = 10, Sao = 10, BangChung = "anh", TrangThai = "dang_lam", Luot = "l4", GioNhac = "21:00", Hinh = "cap", Bo = "tu_lap" },
        new() { Id = "a5", Ten = "Tưới cây", Diem = 10, Sao = 10, BangChung = "anh", TrangThai = "can_bo_sung", Luot = "l5", LamLai = true, LoiNhan = "Ảnh hơi tối, con chụp lại giúp Mẹ nhé", Hinh = "cay", Bo = "tu_lap" },
    };

    private static HvTongQuan TongQuan() => new()
    {
        Con = new HvCon { Id = "con1", Ten = "Bảo Anh" },
        SoDu = 18, Sao = 18, SaoChoDuyet = 20, TongKiem = 1280, DiemChoDuyet = 20, SoSaoCt = new HvSao { Sao = 18, PhutCon = 18 }, CheDo = CheDoCon.TheoDanhSach,
        CapDo = new HvCapDo { Cap = 3, DiemCapSau = 400, ConThieu = 60 },
        NhiemVu = NhiemVuMoi(),
        Gan = new()
        {
            new() { Id = "g0", Ten = "Dọn phòng", TrangThai = "cho_duyet", Luc = DateTimeOffset.Now.AddMinutes(-50) },
            new() { Id = "g1", Ten = "Gấp quần áo", TrangThai = "duoc_duyet", Diem = 15, LoiKhen = "Gấp gọn lắm, cảm ơn con!", Luc = DateTimeOffset.Now.AddHours(-2) },
            new() { Id = "g2", Ten = "Rửa bát sau bữa tối", TrangThai = "cho_duyet", Luc = DateTimeOffset.Now.AddMinutes(-30) },
            new() { Id = "g3", Ten = "Đánh răng trước khi ngủ", TrangThai = "tu_choi", LyDo = "Ba Mẹ chưa thấy ảnh, con nộp lại tối nay nhé", Luc = DateTimeOffset.Now.AddDays(-1) },
        },
        LoiKhen = new()
        {
            new() { Id = "k1", NoiDung = "Phòng con gọn ghê! Mẹ xem ảnh rồi nhé.", Luc = DateTimeOffset.Now.AddMinutes(-45) },
            new() { Id = "k2", NoiDung = "Cuối tuần này cả nhà mình đi công viên Tao Đàn nhé.", PhanHoi = "Con yêu Ba Mẹ", Luc = DateTimeOffset.Now.AddDays(-1) },
        },
        PhieuCho = new() { new() { Id = "p1", Ten = "Chọn món bữa tối", Diem = 50, Luc = DateTimeOffset.Now.AddHours(-2) } },
    };

    private static HvCuaHang CuaHang() => new()
    {
        SoDu = 30, Sao = 30,
        Qua = new()
        {
            // 06/11 (L14): 7 quà mặc định = bảng giá sao (con-ngay-thuong 23)
            new() { Id = "q1", Ten = "Chọn món bữa tối", Loai = "dac_quyen", Diem = 50, ConThieu = 20, ChoTraoTu = DateTimeOffset.Now.AddHours(-2) },
            new() { Id = "q2", Ten = "Đi ăn kem", Loai = "dac_quyen", Diem = 100, ConThieu = 70 },
            new() { Id = "q3", Ten = "AiiCafe 20k", Loai = "voucher", MenhGia = 20000, Diem = 200, ConThieu = 170, MoTa = "Voucher QR · 60 ngày" },
            new() { Id = "q4", Ten = "Đồ chơi nhỏ", Diem = 200, ConThieu = 170 },
            new() { Id = "q5", Ten = "Đi xem phim", Loai = "dac_quyen", Diem = 300, ConThieu = 270, ChiCuoiTuan = true },
            new() { Id = "q6", Ten = "AiiCafe 50k", Loai = "voucher", MenhGia = 50000, Diem = 500, ConThieu = 470 },
            new() { Id = "q7", Ten = "Bộ Lego", Diem = 800, ConThieu = 770, TonKho = 1 },
        },
    };

    private static HvTinDs Tin() => new()
    {
        Ds = new()
        {
            new() { Id = "t1", Loai = "nhiem_vu_moi", Tieu = "Nhiệm vụ mới: Dọn góc học tập", Noi = "«Dọn góc học tập» · 15 sao", Luc = DateTimeOffset.Now.AddMinutes(-10) },
            new() { Id = "t2", Loai = "duyet_nhiem_vu", Tieu = "Ba Mẹ đã duyệt «Gấp quần áo»", Noi = "«Gấp quần áo» · +15 sao", Luc = DateTimeOffset.Now.AddHours(-2) },
            new() { Id = "t3", Loai = "can_bo_sung", Tieu = "Ba Mẹ nhờ bổ sung «Tưới cây ngoài ban công»", Noi = "Ảnh hơi mờ, con chụp lại giúp Ba Mẹ nhé — chụp cả năm chậu cây.", Luc = DateTimeOffset.Now.AddHours(-3) },
        },
    };

    private static string SidToi()
    {
        try { using var id = System.Security.Principal.WindowsIdentity.GetCurrent(); return id.User?.Value ?? "S-1-5-21-0-0-0-1000"; }
        catch { return "S-1-5-21-0-0-0-1000"; }
    }

    private static List<LocalAccount> TaiKhoanMau() => new()
    {
        new("BaMe", SidToi(), true),
        new("minhkhoi", "S-1-5-21-1111111111-2222222222-3333333333-1002", false),
        new("Khach", "S-1-5-21-1111111111-2222222222-3333333333-1003", false),
    };

    private static List<TaiKhoanQuanTri> QuanTriMau(int n) => new List<TaiKhoanQuanTri>
    {
        new("BaMe", "Ba Mẹ", 1001, true, true, NguonTaiKhoan.CucBo),
        new("admin", "", 1003, true, true, NguonTaiKhoan.CucBo),
    }.Take(n).ToList();

    private static LocalAccount ConMau() => new("minhkhoi", "S-1-5-21-1111111111-2222222222-3333333333-1002", false);

    // =========================================================== chụp

    private static async Task Mot(string ten, Func<Task> lam)
    {
        if (_chi != null && !_chi.Any(p => ten.StartsWith(p, StringComparison.Ordinal))) return;
        if (_bo != null && _bo.Any(p => ten.StartsWith(p, StringComparison.Ordinal))) return;
        try { await lam(); }
        catch (Exception e) { _loi++; Log($"LỖI {ten}: {e}"); }
    }

    private static Task Cho(int ms) => Task.Delay(ms);

    /// <summary>Đặt cửa sổ ở góc trái trên và cỡ theo «màn giả định» (cho phép to hơn màn runner — PrintWindow chụp cả phần ngoài màn).</summary>
    private static void DatCuaSo(Form f, Size co, bool laClient)
    {
        f.StartPosition = FormStartPosition.Manual;
        f.MaximumSize = new Size(10000, 10000);
        f.Location = Point.Empty;
        if (laClient) f.ClientSize = co; else f.Size = co;
    }

    /// <summary>Chụp đúng những gì Windows hiện trên màn (CopyFromScreen theo khung DWM, cửa sổ nổi trên cùng) khi cửa sổ nằm trọn trong màn;
    /// to hơn màn ⇒ PrintWindow(PW_RENDERFULLCONTENT) vào bitmap 24 bit. (PrintWindow vẽ sai nền đã nhớ của nút Clay — chỉ dùng khi bắt buộc.)</summary>
    private static void Chup(Control c, string ten)
    {
        // Không gọi Refresh/Invalidate: ảnh phải giống hệt lúc Con thấy (vẽ lại cưỡng bức làm đổi nền đã nhớ của nút Clay).
        if (c is Form f && !f.TopMost) { f.TopMost = true; }
        for (int i = 0; i < 6; i++) { Application.DoEvents(); Thread.Sleep(50); }
        var khung = KhungManHinh(c.Handle);
        var man = SystemInformation.VirtualScreen;
        Bitmap? bmp = null;
        var cach = "CopyFromScreen";
        try
        {
            if (man.Contains(khung))
            {
                bmp = new Bitmap(khung.Width, khung.Height, PixelFormat.Format24bppRgb);
                using var g = Graphics.FromImage(bmp);
                g.CopyFromScreen(khung.Location, Point.Empty, khung.Size);
            }
            else
            {
                cach = "PrintWindow (cửa sổ to hơn màn)";
                bmp = ChupPrintWindow(c.Handle);
            }
            if (bmp == null || DonSac(bmp))
            {
                bmp?.Dispose();
                cach = "DrawToBitmap";
                bmp = new Bitmap(Math.Max(1, c.Width), Math.Max(1, c.Height));
                c.DrawToBitmap(bmp, new Rectangle(Point.Empty, c.Size));
            }
            Luu(bmp, ten, cach);
        }
        finally { bmp?.Dispose(); }
    }

    /// <summary>Khung cửa sổ trên màn (toạ độ màn), bỏ viền trong suốt Windows 10/11.</summary>
    private static Rectangle KhungManHinh(IntPtr h)
    {
        if (DwmGetWindowAttribute(h, 9, out var e, Marshal.SizeOf<RECT>()) == 0 && e.Right > e.Left)
            return Rectangle.FromLTRB(e.Left, e.Top, e.Right, e.Bottom);
        GetWindowRect(h, out var w);
        return Rectangle.FromLTRB(w.Left, w.Top, w.Right, w.Bottom);
    }

    private static void Luu(Bitmap bmp, string ten, string cach)
    {
        var duong = Path.Combine(_ra, ten + ".png");
        bmp.Save(duong, ImageFormat.Png);
        var trang = DonSac(bmp);
        var den = TiLeDen(bmp);
        // Nền Clay vẽ hỏng (bitmap nền chưa khởi tạo) ra KHỐI ĐEN THUẦN quanh nút — giao diện AiiGrow không có màu đen thuần (chữ đậm nhất #0f1312).
        var khoiDen = den > NguongDen;
        if (trang || khoiDen) _loi++;
        Log($"{(trang ? "LỖI ảnh một màu" : khoiDen ? $"LỖI khối đen {den:P1}" : "ok")} {ten}.png {bmp.Width}x{bmp.Height} ({cach}) đen {den:P2}");
    }

    /// <summary>Ngưỡng tỉ lệ điểm ảnh đen thuần (R,G,B ≤ 8) — quá ngưỡng là có khối đen (nền nút / thẻ vẽ hỏng).</summary>
    private const double NguongDen = 0.005;

    /// <summary>Khối đen thật (nền nút / thẻ vẽ hỏng) rộng cỡ ≥ 1/36 chiều rộng ảnh mỗi cạnh (20 px ở 100 %, theo tỉ lệ hiển thị nên không phụ
    /// thuộc DPI), tính bằng ô lấy mẫu liền nhau, tối thiểu 40 ô. Chấm tròn ô mật khẩu (đen thuần theo
    /// thiết kế, đường kính ~14 px ≈ 17 ô) và nét chữ đậm là cụm đen nhỏ hơn — không tính (#883: bước 5b có 22 chấm ⇒ 0,5 % ở 100 %).</summary>
    private const int CumDenToiThieu = 40;

    /// <summary>Tỉ lệ điểm ảnh nằm trong KHỐI đen thuần (R,G,B ≤ 8), lấy mẫu mỗi 3 px (bỏ 1 px viền cửa sổ); cụm liền nhau nhỏ hơn
    /// <see cref="CumDenToiThieu"/> ô bị bỏ.</summary>
    private static double TiLeDen(Bitmap b)
    {
        int cols = (b.Width - 3) / 3 + 1, rows = (b.Height - 3) / 3 + 1;
        if (cols <= 0 || rows <= 0) return 0;
        var den = new bool[rows, cols];
        long n = 0, khoi = 0;
        for (int j = 0; j < rows; j++)
            for (int i = 0; i < cols; i++)
            {
                int x = 1 + i * 3, y = 1 + j * 3;
                if (x >= b.Width - 1 || y >= b.Height - 1) continue;
                n++;
                var c = b.GetPixel(x, y);
                den[j, i] = c.R <= 8 && c.G <= 8 && c.B <= 8;
            }
        // Ngưỡng cụm theo tỉ lệ ảnh: chấm mật khẩu và khối đen cùng lớn lên theo DPI.
        int canh = Math.Max(1, b.Width / 36 / 3);
        int cumToiThieu = Math.Max(CumDenToiThieu, canh * canh);
        var ngan = new System.Collections.Generic.Stack<(int, int)>();
        var huong = new[] { (-1, 0), (1, 0), (0, -1), (0, 1) };
        for (int j = 0; j < rows; j++)
            for (int i = 0; i < cols; i++)
            {
                if (!den[j, i]) continue;
                int cum = 0;
                ngan.Push((j, i)); den[j, i] = false;
                while (ngan.Count > 0)
                {
                    var (cj, ci) = ngan.Pop(); cum++;
                    foreach (var (dj, di) in huong)
                    {
                        int nj = cj + dj, ni = ci + di;
                        if (nj < 0 || ni < 0 || nj >= rows || ni >= cols || !den[nj, ni]) continue;
                        den[nj, ni] = false; ngan.Push((nj, ni));
                    }
                }
                if (cum >= cumToiThieu) khoi += cum;
            }
        return n == 0 ? 0 : (double)khoi / n;
    }

    /// <summary>Ảnh gần như một màu (trắng/đen/vỡ) — lấy mẫu lưới 24×24.</summary>
    private static bool DonSac(Bitmap b)
    {
        var mau = new HashSet<int>();
        for (int y = 0; y < 24; y++)
            for (int x = 0; x < 24; x++)
                mau.Add(b.GetPixel(Math.Min(b.Width - 1, x * b.Width / 24 + 1), Math.Min(b.Height - 1, y * b.Height / 24 + 1)).ToArgb());
        return mau.Count < 3;
    }

    [StructLayout(LayoutKind.Sequential)] private struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] private static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
    [DllImport("user32.dll")] private static extern IntPtr GetDC(IntPtr h);
    [DllImport("user32.dll")] private static extern int ReleaseDC(IntPtr h, IntPtr dc);
    [DllImport("gdi32.dll")] private static extern int GetDeviceCaps(IntPtr dc, int i);

    private static string DpiHeThong()
    {
        var dc = GetDC(IntPtr.Zero);
        try { return GetDeviceCaps(dc, 88).ToString(CultureInfo.InvariantCulture); }   // LOGPIXELSX
        finally { ReleaseDC(IntPtr.Zero, dc); }
    }

    /// <summary>PrintWindow(PW_RENDERFULLCONTENT) cả cửa sổ (kể cả phần nằm ngoài màn), cắt bỏ viền trong suốt Windows 10/11 theo DWMWA_EXTENDED_FRAME_BOUNDS.</summary>
    private static Bitmap? ChupPrintWindow(IntPtr h)
    {
        if (!GetWindowRect(h, out var w)) return null;
        int rw = w.Right - w.Left, rh = w.Bottom - w.Top;
        if (rw < 4 || rh < 4) return null;
        using var full = new Bitmap(rw, rh, PixelFormat.Format24bppRgb);
        using (var g = Graphics.FromImage(full))
        {
            var dc = g.GetHdc();
            try { if (!PrintWindow(h, dc, 2)) return null; }
            finally { g.ReleaseHdc(dc); }
        }
        var cat = new Rectangle(0, 0, rw, rh);
        if (DwmGetWindowAttribute(h, 9, out var e, Marshal.SizeOf<RECT>()) == 0)
        {
            var r = Rectangle.FromLTRB(e.Left - w.Left, e.Top - w.Top, e.Right - w.Left, e.Bottom - w.Top);
            r.Intersect(cat);
            if (r.Width > 4 && r.Height > 4) cat = r;
        }
        return full.Clone(cat, PixelFormat.Format24bppRgb);
    }

    // =========================================================== phản chiếu (trường / bước riêng của Form)

    private static object? Lay(object o, string ten) => TimTruong(o.GetType(), ten).GetValue(o);

    private static void DatTruong(object o, string ten, object? v) => TimTruong(o.GetType(), ten).SetValue(o, v);

    private static FieldInfo TimTruong(Type t, string ten)
        => t.GetField(ten, Moi) ?? throw new MissingFieldException(t.Name, ten);

    private static object? Goi(object o, string ten, params object?[] a)
    {
        var m = o.GetType().GetMethods(Moi).FirstOrDefault(x => x.Name == ten && x.GetParameters().Length == a.Length)
                ?? throw new MissingMethodException(o.GetType().Name, ten);
        return m.Invoke(o, a);
    }

    private static IEnumerable<Control> TatCa(Control goc)
    {
        foreach (Control c in goc.Controls)
        {
            yield return c;
            foreach (var con in TatCa(c)) yield return con;
        }
    }

    private static void Log(string m)
    {
        var dong = $"[{DateTime.Now:HH:mm:ss}] {m}";
        Console.WriteLine(dong);
        try { _log.WriteLine(dong); } catch { }
        Debug.WriteLine(dong);
    }
}
