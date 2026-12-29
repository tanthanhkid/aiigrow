using AiiGrow.ClayUi;
using AiiGrow.Core;

namespace AiiGrow.Tray;

internal sealed class TrayContext : ApplicationContext
{
    private readonly NotifyIcon _ni;
    private readonly ToolStripMenuItem _statusItem, _retryItem, _hoiItem, _doiBeItem, _khoaLaiItem, _thoatItem;
    private const string ChuDongBo = "Đồng bộ ngay";
    /// <summary>App lạ đã tự gửi lời xin duyệt trong phiên khay — Con mở lại liên tục không gửi lặp (máy chủ cũng gộp lời xin chờ).</summary>
    private readonly HashSet<string> _daXin = new(StringComparer.OrdinalIgnoreCase);
    private NhacSaoForm? _nhac;
    /// <summary>#822: trạng thái lượt trước để so — chỉ báo bé khi trạng thái ĐỔI (khoá / hết giờ chơi / Ba Mẹ thêm web).</summary>
    private TrangThaiBaoBe? _moc822;
    /// <summary>#822 / #823: cùng việc (khoá / Ba Mẹ mở) tới từ trạng thái dịch vụ và tin máy chủ ⇒ báo một lần.</summary>
    private ChongLapBao _chongLap = new();
    private HopThongBao? _hopBao;
    private string? _hopNhom;   // #822 / #823: nhóm của hộp đang mở (ba_me_khoa / ba_me_mo) — máy đổi trạng thái thì đóng hộp đã sai
    private bool _hopGop;
    private string? _nguoiHop;       // hộp đang mở gộp nhiều việc ⇒ tin máy chủ không thay (mất việc khác)
    /// <summary>15/11: màn «Sắp hết sao» / «Hết sao rồi» (LockForm.ChiBao — không khoá máy).</summary>
    private LockForm? _hetSao;
    private double? _phutTruoc;     // phút còn chơi ở lượt trạng thái trước (biết lúc VỪA hết sao trong khi đang chơi)
    private bool _daBaoHetSao;      // đã hiện «Hết sao rồi» cho lần hết sao này (Esc đóng thì không bật lại tới khi có sao)
    /// <summary>Lời xin vay Con đã gửi rồi đóng hộp khi còn chờ — khay tự hỏi kết quả và bật màn «cho vay rồi» / «chưa cho».</summary>
    private (string Id, int SoSao)? _vayChoF;
    private string? _vayBeId;
    /// <summary>Lời xin vay đang theo dõi; đặt / xoá là ghi / xoá tệp của người dùng (#686: khay khởi động lại vẫn theo dõi tiếp).</summary>
    private (string Id, int SoSao)? _vayCho
    {
        get => _vayChoF;
        set
        {
            _vayChoF = value;
            _vayBeId = _beId;
            _vayLoi.DatLai();
            try
            {
                if (value is { } v) { Directory.CreateDirectory(Path.GetDirectoryName(TepVayCho)!); File.WriteAllText(TepVayCho, new VayDangCho(v.Id, v.SoSao, DateTimeOffset.Now, _beId).Ghi()); }
                else if (File.Exists(TepVayCho)) File.Delete(TepVayCho);
            }
            catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        }
    }
    private static string TepVayCho => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AiiGrow", "vay-cho.json");
    /// <summary>Máy chủ trả «không còn» vài lần liền ⇒ thôi theo dõi (tin «cho vay / chưa cho vay» của máy chủ vẫn báo Con). Mất mạng không tính.</summary>
    private readonly DemLoiHoi _vayLoi = new(5);

    /// <summary>Khay mới chạy: đọc lại lời xin vay đang theo dõi của lần chạy trước (còn hạn 24 giờ).</summary>
    private void KhoiPhucVayCho()
    {
        try
        {
            var v = File.Exists(TepVayCho) ? VayDangCho.Doc(File.ReadAllText(TepVayCho)) : null;
            if (v != null && v.ConHan(DateTimeOffset.Now)) { _vayChoF = (v.Id, v.SoSao); _vayBeId = v.BeId; }
            else if (v != null) File.Delete(TepVayCho);
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }
    private DateTimeOffset _vayHoiLuc;
    private int _soTuGui;               // số app lạ khay đã TỰ gửi lời xin hôm nay (không tính lời xin Con tự bấm)
    private DateOnly _ngayTuGui;
    private readonly System.Windows.Forms.Timer _timer = new() { Interval = 3000 };
    private AppForm? _app;
    private LockForm? _lock;
    private BlockedForm? _blocked;
    private TrayState _state = new();
    private DateTimeOffset _at = DateTimeOffset.Now;
    private int _seenBlocked = -1;
    private bool _polling;
    private bool _warned5, _warnedMo5, _warnedMoCoi;
    private bool _daChao;          // biểu tượng + lời chào chỉ hiện sau khi dịch vụ xác nhận đây là phiên của Con (BUG-007)
    private int _webRev = -1;      // -1 = chưa thấy lần nào (lần đầu chỉ ghi nhớ, không báo)

    // Trạng thái kết nối: biểu tượng khay + tooltip + dòng trạng thái ở menu và thanh bên app. Dịch vụ không trả lời 2 lần liền (≥6 giây) mới báo «không chạy».
    private KetNoiInfo _kn = KetNoiView.Chon(true, new TrayState { Paired = true });
    private int _pipeFail;
    private bool? _iconKetNoi;
    private bool _retrying;

    // Khay học viên: nhiệm vụ / phần quà / thông báo hai chiều với Ba Mẹ (AppForm). Hỏi tin mới mỗi 30 giây.
    private readonly System.Windows.Forms.Timer _hvTimer = new() { Interval = 30_000 };
    private readonly TinTracker _tin = new();
    private int _tinMoi;
    private bool _hvPolling;
    /// <summary>#996: Ba Mẹ vừa đổi gì đó (kênh chờ thay đổi của dịch vụ) ⇒ hỏi tin ngay; đang hỏi dở thì hỏi thêm một lượt ngay sau.</summary>
    private readonly NhipBaMeDoi _baMeDoi = new();
    private bool _hvLai;
    /// <summary>#996: hộp báo tới lúc bé đang ở hộp «Xin thêm app / web» ⇒ chờ bé đóng hộp đó rồi mới hiện (không nằm chồng lên form).</summary>
    /// <summary>Hộp kết quả chờ (hiện lần lượt, mỗi lần một hộp, khi không còn hộp kết quả nào đang mở).</summary>
    private readonly HangChoSauXin<(KetQuaTin Kq, string? TinId, DateTimeOffset? Luc)> _kqChoXin = new();
    private bool DangXinThem => _xinThem is { IsDisposed: false, Visible: true };
    /// <summary>#996: hộp «Ba Mẹ đã huỷ quà» (ở lại tới khi bé bấm «Đã hiểu») — bóng báo vài giây bé không kịp thấy.</summary>
    private HopThongBao? _hopHuy;
    /// <summary>Tin huỷ quà của hộp đang mở (bé chưa bấm «Đã hiểu») — tin huỷ mới gộp thêm vào, không thay mất tin cũ.</summary>
    private readonly List<HvTin> _huyChuaDoc = new();
    /// <summary>Tin huỷ chưa hiện được thành hộp (bé đang ở hộp «Xin thêm», máy khoá, đang chơi toàn màn hình) — đã bóng báo lúc tới; giữ tới khi hiện được.</summary>
    private readonly List<HvTin> _huyChoXin = new();
    /// <summary>Đồng hồ máy chủ − đồng hồ máy (lượt hỏi tin gần nhất) — xét «tin cũ» của hộp chờ theo giờ máy chủ như #963.</summary>
    private TimeSpan _lechMayChu;
    // Bóng báo vừa hiện dẫn tới mục nào của app to (bấm vào bóng báo trong 20 giây ⇒ mở đúng mục).
    private MucApp _toastMuc = MucApp.HomNay;
    private DateTimeOffset _toastAt = DateTimeOffset.MinValue;
    private readonly BatNhiemVu _bat = new();
    private bool AppDangHien => _app is { IsDisposed: false, Visible: true } a && a.WindowState != FormWindowState.Minimized;
    // Tự chạy lại bằng bản mới sau cập nhật (TheoDoiExe): dấu tệp exe lúc khay bật; _moLai = mục app cần mở lại khi khay cũ vừa chạy lại lúc app đang mở.
    private readonly TheoDoiExe? _exe = string.IsNullOrEmpty(Environment.ProcessPath) ? null : new TheoDoiExe(Environment.ProcessPath, TheoDoiExe.DocDia);
    private MucApp? _moLai;
    private bool _dangChayLai;

    public TrayContext(MucApp? moLai = null)
    {
        _moLai = moLai;
        QuyenMay.Nghe();
        KhoiPhucVayCho();
        try { if (File.Exists(TepHoanQt)) _nhacQt.DocHoan(File.ReadAllText(TepHoanQt)); } catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }   // #863
        XinThemForm.BeIdHienTai = () => _beId;
        // Menu khay theo Clay: nền thẻ sáng, mục được trỏ là viên bo ngọc nhạt, icon Fluent 3D nhỏ.
        var menu = new ContextMenuStrip { Renderer = new AiiGrow.ClayUi.ClayMenuRenderer(), Font = UI.F(10.5f), ImageScalingSize = new Size(UI.Px(20), UI.Px(20)) };
        // Thiết kế chốt 15/11 (con-mat-mang 13 them-g4d1cfk1): ● trạng thái · Đồng bộ ngay · Mở AiiGrow · Xin Ba Mẹ cho vay sao… · Kiểm tra cập nhật
        // · Thoát AiiGrow… (⇒ «Cần mã của Ba Mẹ», con-ngay-thuong 24) · dòng chân.
        // «Hỏi AiiGrow…» chỉ hiện khi mất mạng / AiiGrow lỗi (con-mat-mang 08–10).
        // #307 them-g4d1cfk1: dòng trạng thái chữ ngọc đậm «● Đã kết nối · còn 18 sao = 18 phút» (bấm ⇒ mở Hôm nay)
        _statusItem = new ToolStripMenuItem("● " + _kn.Dong, null, (_, _) => OpenApp(MucApp.HomNay)) { ForeColor = AiiGrow.ClayUi.Clay.NgocInk, Font = UI.F(10.5f, FontStyle.Bold) };
        _retryItem = new ToolStripMenuItem(ChuDongBo, Anh3D.Icon("lap"), async (_, _) => await RetryAsync());
        _hoiItem = new ToolStripMenuItem("Hỏi AiiGrow…", Anh3D.Icon("dau_hoi"), (_, _) => OpenHoiAiiGrow()) { Visible = false };
        menu.Items.Add(_statusItem);
        menu.Items.Add(_retryItem);
        menu.Items.Add(new ToolStripMenuItem("Mở AiiGrow", Anh3D.Icon("nha"), (_, _) => OpenApp(MucApp.HomNay)));
        menu.Items.Add("Xin Ba Mẹ cho vay sao…", Anh3D.Icon("gui"), (_, _) => OpenXinVay());
        menu.Items.Add(XinThemChonView.MenuKhay, Anh3D.Icon("cong"), (_, _) => OpenXinMo());   // #422 them-1bpjmixa
        menu.Items.Add("Kiểm tra cập nhật", Anh3D.Icon("tai"), (_, _) => OpenCapNhat());
        _thoatItem = new ToolStripMenuItem(ThoatView.Menu, Anh3D.Icon("khien"), (_, _) => OpenThoat()) { Visible = false };   // ThoatView.HienMenu
        menu.Items.Add(_thoatItem);
        menu.Items.Add(_hoiItem);
        // 06/11 (L13): máy dùng chung — «Đổi người / Đăng xuất» khi bé đang dùng, «Khoá lại» khi Ba Mẹ đang dùng
        _doiBeItem = new ToolStripMenuItem("Đổi người / Đăng xuất…", Anh3D.Icon("nguoi"), (_, _) => MoDoiBe()) { Visible = false };
        _khoaLaiItem = new ToolStripMenuItem("Khoá lại (Ba Mẹ xong việc)", Anh3D.Icon("khoa"), async (_, _) => await RoiMayAsync(khoaLai: true)) { Visible = false };
        menu.Items.Add(_doiBeItem);
        menu.Items.Add(_khoaLaiItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(new ToolStripMenuItem("Máy này do Ba Mẹ quản lý bằng AiiGrow") { Enabled = false });
        var banItem = new ToolStripMenuItem(NhanBan.Chu(), null, (_, _) => { }) { Font = UI.F(10.5f, FontStyle.Bold) };
        menu.Items.Add(banItem);
        // #978: «Thông tin máy» — tên máy + ai đang dùng ngay dưới số bản (mục bật để đọc rõ, chỉ để xem)
        var mayItem = new ToolStripMenuItem("", null, (_, _) => { });
        var dungItem = new ToolStripMenuItem("", null, (_, _) => { });
        menu.Items.Add(mayItem);
        menu.Items.Add(dungItem);
        void DatThongTin()
        {
            var d = ThongTinMayView.Dong("", ManChonTenView.TenMayThat(), _state.ChildName, _state.NguoiDung);
            mayItem.Text = ThongTinMayView.Chu(d[1]);
            dungItem.Text = ThongTinMayView.Chu(d[2]);
        }
        DatThongTin();
        menu.Opening += (_, _) => DatThongTin();
        menu.Opening += (_, _) => banItem.Text = NhanBan.Chu();   // #777: khay chạy lâu, bộ cập nhật chép bản mới trong lúc đó ⇒ nhãn đọc lại mỗi lần mở menu   // #639/#670: mục bật (không xám) để đọc rõ, chỉ để xem

        _ni = new NotifyIcon
        {
            Icon = UI.TrayIcon(true),
            Text = "AiiGrow",
            Visible = false,   // hiện khi dịch vụ xác nhận phiên của Con (xem Chao) — phiên Ba Mẹ không thấy biểu tượng nháy lên rồi tắt
            ContextMenuStrip = menu,
        };
        _iconKetNoi = true;
        // Nhấn (đúp) biểu tượng ⇒ mở app to. Cả nhấn đơn lẫn đúp đều gọi OpenApp, cửa sổ chỉ có một bản nên lần hai chỉ đưa lên trước.
        _ni.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) OpenApp(MucApp.HomNay); };
        // Bấm vào bóng báo «nhiệm vụ mới / Ba Mẹ phản hồi / Còn 5 phút…» ⇒ mở app to đúng mục.
        _ni.BalloonTipClicked += (_, _) => { if ((DateTimeOffset.Now - _toastAt).TotalSeconds < 20) OpenApp(_toastMuc, true); };


        _timer.Tick += async (_, _) => await TickAsync();
        _timer.Start();
        _ = TickAsync();

        _hvTimer.Tick += async (_, _) => await HocVienTickAsync();
        _hvTimer.Start();
        _ = HocVienTickAsync();

        _uiCtx = SynchronizationContext.Current;
        _tuDangXuat = new TuDangXuatKhay(() => _state, TuDangXuatAsync);   // #1006: máy chung tự đăng xuất bé
        _hoiNhiemVu = new HoiNhiemVuKhay(() => _state, () => _lock);        // #1136: «Con còn nhiệm vụ nào chưa làm không?» khi mở máy
    }

    private readonly TuDangXuatKhay _tuDangXuat;
    private readonly HoiNhiemVuKhay _hoiNhiemVu;
    private readonly BoGoKhay _boGo = new();   // #1406: bộ gõ tiếng Việt bật sẵn khi con đăng nhập
    private SynchronizationContext? _uiCtx;

    /// <summary>Chạy trên luồng UI (lời gọi từ luồng khác — vd SystemEvents lúc máy sắp ngủ — chuyển về UI).</summary>
    private void TrenUi(Action a)
    {
        var ui = _uiCtx;
        if (ui == null || SynchronizationContext.Current == ui) a(); else ui.Post(_ => a(), null);
    }

    /// <summary>#1006: máy chung tự đăng xuất (không thao tác / khoá máy / ngủ) ⇒ dịch vụ về «Ai đang dùng máy?». true = dịch vụ đã nhận.</summary>
    /// <returns>Status dịch vụ («ok» | «khong_ap») — null = chưa nhận (gửi lại sau).</returns>
    private async Task<string?> TuDangXuatAsync(string lyDo, string? beId)
    {
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.DangXuat, LyDo = lyDo, Id = beId });
        if (r.State != null) TrenUi(() => ApDungTrangThai(r.State));
        return r.Ok ? r.Status ?? "ok" : null;
    }

    /// <summary>Lần đầu biết đây là phiên của Con (hoặc dịch vụ không chạy ⇒ Con cần thấy lỗi): hiện biểu tượng + lời chào.</summary>
    private bool _daLoiChao;      // lời chào + «đã cập nhật» chỉ khi dịch vụ đã trả lời — hiện biểu tượng sớm (dịch vụ chưa lên) không được nuốt lời chào

    private void Chao(bool coLoiChao)
    {
        _daChao = true;
        if (!_ni.Visible) _ni.Visible = true;
        if (!coLoiChao || _daLoiChao) return;
        _daLoiChao = true;
        Toast(5000, "AiiGrow đang bật", "1 sao = 1 phút chơi. Bấm vào AiiGrow cạnh đồng hồ để xem sao và nhiệm vụ của con.", ToolTipIcon.Info, MucApp.HomNay);
        BaoCapNhat.NeuVuaCapNhat(_ni);   // #33: «đã cập nhật lên bản X» (một lần mỗi tài khoản)
    }

    private bool _anPhienKhac;
    private DateTimeOffset _anPhienKhacTu;
    private bool _daBietPhien;   // dịch vụ đã trả lời ít nhất một lần (biết phiên này có phải của Con)

    /// <summary>Phiên KHÔNG phải của Con (Ba Mẹ / tài khoản quản trị): khay ẩn, đóng màn khoá / màn chặn, ngừng hỏi máy chủ, chỉ hỏi dịch vụ thưa (6 giây) — KHÔNG thoát hẳn:
    /// quyết định dựa trên danh sách tài khoản dịch vụ đọc 2 phút/lần, có thể cũ (cài một chạm: Con vừa bị gỡ quyền quản trị) ⇒ đúng lại thì hiện lại (BUG-007, review #75).</summary>
    private void AnVoiPhienKhac()
    {
        if (_anPhienKhac) { _ni.Visible = false; return; }
        _anPhienKhac = true;
        _anPhienKhacTu = DateTimeOffset.Now;
        _hvTimer.Stop();
        // hỏi dịch vụ (pipe cục bộ, rẻ) mỗi 6 giây: phân loại nhầm (danh sách tài khoản cũ) thì Con có lại màn khoá / màn chặn sớm
        _timer.Interval = 6000;
        _ni.Visible = false;
        if (_app is { IsDisposed: false }) _app.Hide();
        if (_lock is { IsDisposed: false }) { try { _lock.CloseForReal(); _lock.Dispose(); } catch { } }
        _lock = null;
        if (_blocked is { IsDisposed: false }) { try { _blocked.Close(); _blocked.Dispose(); } catch { } }
        _blocked = null;
    }

    private void HienLaiNeuDaAn()
    {
        if (!_anPhienKhac) return;
        _anPhienKhac = false;
        _timer.Interval = 3000;
        _hvTimer.Start();
        if (_daChao) _ni.Visible = true;
    }

    /// <summary>Bóng báo trên khay; nhớ mục để bấm vào thì mở đúng chỗ.</summary>
    private void Toast(int ms, string title, string text, ToolTipIcon icon, MucApp muc)
    {
        _toastMuc = muc;
        _toastAt = DateTimeOffset.Now;
        // E: bong bóng khay dùng icon AiiGrow (ToolTipIcon.None, không «i» xanh) thay «i» xanh / tam giác vàng của hệ thống
        _ni.ShowBalloonTip(ms, title, text, ToolTipIcon.None);
    }

    /// <summary>Mở app to (một bản duy nhất; đã mở thì đưa lên trước). <paramref name="tuToast"/> = bấm từ bóng báo ⇒ coi như đã xem tin mới.
    /// <paramref name="tuBat"/> = khay tự bật (nhiệm vụ mới), không do Con bấm ⇒ ép cửa sổ nổi lên trên cùng.</summary>
    /// <param name="tuManKhoa">Con bấm «Nhắn Ba Mẹ» trên màn khoá ⇒ mở app to NỔI TRÊN màn khoá (chỉ để nhắn tin).</param>
    /// <param name="tuDong">#1016: khay tự mở (không do bé bấm) ⇒ bé đang ở app khác thì app hiện mà không cướp phím.</param>
    private void OpenApp(MucApp? muc, bool tuToast = false, bool tuBat = false, bool tuManKhoa = false, bool tuDong = false)
    {
        if (_state.Locked && !tuManKhoa) { Toast(4000, "Máy đang khoá", "Khi máy mở lại, con xem nhiệm vụ và sao nhé.", ToolTipIcon.Info, MucApp.HomNay); return; }
        // 06/11 (L13): Ba Mẹ đang dùng máy ⇒ app của Con không có bé nào để hiện
        if (_state.NguoiDung == LoaiNguoiDung.BaMe) { Toast(5000, "Ba Mẹ đang dùng máy", "Không trừ sao của con. Xong việc Ba Mẹ bấm «Khoá lại».", ToolTipIcon.Info, MucApp.HomNay); return; }
        // exe đã bị bộ cập nhật thay mà khay này chưa kịp chạy lại ⇒ dựng app ở bản cũ sẽ nạp thư viện hỏng (lỗi máy 04) ⇒ chạy lại ngay, bản mới mở đúng mục này
        if ((_app == null || _app.IsDisposed) && _exe?.DaKhacGoc() == true && ChayLai(muc)) return;
        if (_app == null || _app.IsDisposed)
        {
            _app = new AppForm();
            _app.TinDaXem += () => _tinMoi = 0;
            _app.RetryClicked += () => _ = RetryAsync();
            _app.XinMoClicked += () => OpenXinMo();
            _app.HoiAiiGrowClicked += () => OpenHoiAiiGrow();
            _app.DoiBeClicked += () => MoDoiBe();
            _app.BaMeDungClicked += () => MoBaMeMa();
            _app.XinVayClicked += sd => OpenXinVay(_app, saoDung: sd);
        }
        if (tuToast) _tinMoi = 0;
        if (GiuTrenCung.CanDatTopMost(_app.TopMost, tuManKhoa)) _app.TopMost = tuManKhoa;
        PushApp();
        _app.ShowFront(muc, tuBat || tuManKhoa, tuDong && !tuManKhoa);
    }

    /// <summary>#308: Con bấm AiiGrow (menu Start / biểu tượng màn hình) khi khay đang chạy ⇒ bản mới báo về đây (Program.cs) ⇒ mở app to lên trước.
    /// Phiên không phải của Con ⇒ bỏ qua (khay đang ẩn ở phiên Ba Mẹ). Máy khoá / Ba Mẹ đang dùng ⇒ OpenApp báo bằng bóng báo như bấm biểu tượng khay.</summary>
    /// <remarks>Chưa biết phiên (dịch vụ chưa trả lời / chưa chào) ⇒ chỉ ghi nhớ, mở ở <see cref="MoNeuDangCho"/> sau lượt trạng thái đầu.
    /// Phiên Ba Mẹ / quản trị ⇒ bỏ. Máy khoá / Ba Mẹ đang dùng máy ⇒ không mở app Con (OpenApp chỉ hiện bóng báo). App đang mở ⇒ giữ nguyên mục, chỉ đưa lên trước.</remarks>
    internal void MoTuLanBamLai()
    {
        try
        {
            if (_anPhienKhac) { _choMo = false; return; }
            if (!_daChao) { _choMo = true; return; }
            _choMo = false;
            OpenApp(null, tuBat: true);
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    private bool _choMo;   // Con bấm mở lúc khay chưa biết phiên ⇒ mở sau lượt trạng thái đầu

    private void MoNeuDangCho()
    {
        if (_choMo) MoTuLanBamLai();
    }

    private void PushApp()
    {
        if (_app == null || _app.IsDisposed) return;
        _app.TinMoi = _tinMoi;
        _app.Apply(_state, _at, _kn);
    }

    private void SetKetNoi(KetNoiInfo info, bool stateFresh)
    {
        _kn = info;
        if (_iconKetNoi != info.DungIconKetNoi)
        {
            _iconKetNoi = info.DungIconKetNoi;
            _ni.Icon = UI.TrayIcon(info.DungIconKetNoi);
        }
        _ni.Text = KetNoiView.Tooltip(info, stateFresh ? _state : null, _at, DateTimeOffset.Now);
        _statusItem.Text = KetNoiView.DongMenu(info, stateFresh ? _state : null);
        _hoiItem.Visible = !info.DungIconKetNoi;
        _thoatItem.Visible = stateFresh && ThoatView.HienMenu(_state);   // dịch vụ không trả lời / Ba Mẹ đang dùng / chưa ai vào ⇒ ẩn
        PushApp();
    }

    /// <summary>«Thử kết nối lại»: bảo dịch vụ đồng bộ ngay, rồi hỏi lại trạng thái hai lần và báo kết quả.</summary>
    private async Task RetryAsync()
    {
        if (_retrying) return;
        _retrying = true;
        _retryItem.Enabled = false;
        _retryItem.Text = "Đang đồng bộ…";
        try
        {
            await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.SyncNow });
            await Task.Delay(2500);
            _pipeFail = 2;   // lần này kết quả thật quyết định ngay, không chờ thêm một lượt
            await TickAsync();
            if (!_kn.DungIconKetNoi) { await Task.Delay(4000); await TickAsync(); }
            Toast(6000, _kn.DungIconKetNoi ? "Đã kết nối" : "Chưa kết nối được", _kn.DungIconKetNoi ? _kn.Dong : _kn.Dong + ". " + _kn.Huong,
                _kn.DungIconKetNoi ? ToolTipIcon.Info : ToolTipIcon.Warning, MucApp.HomNay);
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        finally
        {
            _retrying = false;
            _retryItem.Enabled = true;
            _retryItem.Text = ChuDongBo;
            PushApp();
        }
    }

    /// <summary>Hỏi tin mới của Con (nhiệm vụ mới, Ba Mẹ duyệt / từ chối / nhắn, quà đã trao) → bóng báo trên khay. Lỗi mạng thì lặng lẽ thử lại lần sau.</summary>
    /// <param name="ngay">#996: gọi vì Ba Mẹ vừa đổi gì đó — đang hỏi dở thì hỏi lại ngay sau lượt đó (tin mới có thể chưa nằm trong lượt đang chạy).</param>
    private async Task HocVienTickAsync(bool ngay = false)
    {
        if (!_state.Paired || _state.MoCoi || _state.NguoiDung != LoaiNguoiDung.Con) return;   // 06/11: chưa có bé đăng nhập ⇒ không có tin của ai
        if (_hvPolling) { if (ngay) _hvLai = true; return; }
        _hvPolling = true;
        try
        {
            var path = "hoc-vien/tin" + (_tin.Moc is { } m ? "?sau=" + Uri.EscapeDataString(m.ToString("O")) : "");
            var (r, _) = await HvApi.GetAsync<HvTinDs>(path);
            if (r == null) return;
            if (r.Bay is { } bay0) _lechMayChu = bay0 - DateTimeOffset.Now;
            var moi = GiuTinChoQuyen(_tin.Nhan(r), r.Bay ?? DateTimeOffset.Now);
            // #759: Ba Mẹ hoàn tác lượt duyệt khay đã báo ⇒ đóng popup «Ba Mẹ duyệt rồi!» / «Giỏi lắm!» của ĐÚNG tin đó + báo «Ba Mẹ đã hoàn tác»
            var thuHoi = _tin.ThuHoi(r);
            if (thuHoi.Count > 0 && _ketQua is { IsDisposed: false } kh && _ketQuaTinId != null && thuHoi.Any(x => x.Id == _ketQuaTinId)) kh.DongLang();
            // #757: Ba Mẹ trao / từ chối quà vừa đổi ⇒ hộp «Đã gửi Ba Mẹ · Chờ Ba Mẹ trao quà…» tự đóng (bóng báo ghi kết quả)
            // #963: so theo id phiếu — Ba Mẹ huỷ / trao phiếu KHÁC cùng tên quà (lần «Phát quà») không đóng hộp của phiếu bé vừa đổi
            // #947: Ba Mẹ huỷ lần «Phát quà» khi hộp «Ba Mẹ đã trao quà!» của phiếu đó còn mở ⇒ đóng hộp (bóng báo «đã huỷ quà» báo tiếp)
            foreach (var t in moi) if (t.Loai == "huy_qua" && !string.IsNullOrEmpty(t.Phieu)) _phieuHuy.Add(t.Phieu);   // hộp đang tải dở cũng biết (HienKetQuaAsync)
            if (moi.Count > 0 && _ketQua is { IsDisposed: false } kq0 && HocVienView.HuyPhieuDangMo(moi, _ketQuaPhieu)) kq0.DongLang();
            if (moi.Count > 0 && DoiQuaHop.DangCho is { IsDisposed: false } dq && HocVienView.XongQuaCho(moi, dq.TenQua, dq.Phieu)) dq.Close();
            if (thuHoi.Count > 0 && moi.Count == 0)
            {
                var (tt, nt) = HocVienView.ThuHoiText(thuHoi);
                Toast(8000, tt, nt, ToolTipIcon.Info, MucApp.NhiemVu);
                if (_app is { Visible: true }) _ = _app.RefreshAsync();
            }
            if (moi.Count > 0)
            {
                _tinMoi += moi.Count;
                if (_app is { Visible: true }) _ = _app.RefreshAsync();       // app đang mở ⇒ cập nhật luôn, bóng báo vẫn hiện nhẹ
                // #822 / #823: Ba Mẹ khoá máy / mở khẩn cấp ⇒ hộp AiiGrow (không chỉ bóng báo), chỉ khi máy ĐÚNG đang khoá / đang mở (mở khẩn cấp không gỡ
                // giờ ngủ / khoá ngay; Ba Mẹ đang dùng máy thì khoá chưa áp) — chưa đúng thì để đường trạng thái báo khi máy đổi thật
                // Tin (có giờ) THAY hộp chung cùng việc còn đang mở; bé đã đóng hộp đó (trong 3 phút) thì thôi — một việc một hộp.
                // Không hiện được (máy chưa đúng trạng thái / hộp gộp nhiều việc đang mở) ⇒ tin vẫn đi bóng báo, không mất giờ Ba Mẹ đặt.
                var daHop = false;
                if (BaoTuTin.MoiNhat(moi) is { } bt)
                {
                    var bay = DateTimeOffset.Now;
                    var hopMo = _hopBao is { IsDisposed: false };
                    if (!BaoTuTin.KhopTrangThai(bt.Nhom, _state, bay) || (_hopGop && hopMo)) { }
                    else { daHop = true; if (_chongLap.NenHien(bt, bay, tuTin: hopMo && _hopNhom == bt.Nhom)) HienHopAiiGrow(bt.Icon, bt.Tieu, bt.Phu, bt.Nhom); }
                }
                // #947: tin «đã trao» của phiếu Ba Mẹ đã huỷ (cờ huy) không vào bóng báo — chỉ «Ba Mẹ đã huỷ quà» (không báo con vừa được trao)
                var thuong = (daHop ? BaoTuTin.ConLai(moi) : moi).Where(t => !(t.Loai == "xac_nhan_qua" && t.Huy)).ToList();
                // #996: «Ba Mẹ đã huỷ quà» ⇒ hộp ở lại tới khi bé bấm «Đã hiểu» (bóng báo vài giây bé không kịp thấy). Máy khoá / bé đang chơi toàn
                // màn hình ⇒ bóng báo như cũ (không đè game). Bé đang ở hộp «Xin thêm app / web» ⇒ bóng báo ngay + hộp chờ bé đóng hộp xin.
                if (!_state.Locked && !UI.DangBanToanManHinh() && BaoHuyQua.Tat(thuong) is { Count: > 0 } huy)
                {
                    if (!DangXinThem) thuong = BaoHuyQua.ConLai(thuong);
                    HienHopHuyQua(huy);
                }
                // cùng lượt có cả tin mới lẫn hoàn tác ⇒ MỘT bóng báo (bóng sau đè bóng trước): «Có N tin mới» gồm cả «Ba Mẹ đã hoàn tác»
                var bong = thuHoi.Count > 0 ? thuong.Append(HocVienView.TinThuHoi(thuHoi)).ToList() : thuong;
                if (bong.Count > 0)
                {
                    var (tieu, noi) = HocVienView.ToastText(bong, (_state.No ?? 0) > 0);
                    Toast(8000, tieu, noi, ToolTipIcon.Info, HocVienView.MucChoTin(thuong.Count > 0 ? thuong : moi));
                }
                // Nhiệm vụ mới ⇒ bật app to ngay mục Nhiệm vụ (đang khoá ⇒ chờ mở khoá; app đang hiện / Con đang toàn màn hình / vừa bật ⇒ chỉ bóng báo)
                if (_bat.Nhan(HocVienView.CoNhiemVuMoi(moi), _state.Locked, AppDangHien, UI.DangBanToanManHinh(), DateTimeOffset.Now))
                    OpenApp(MucApp.NhiemVu, tuBat: true, tuDong: true);
                // 05/11: Ba Mẹ duyệt / nhờ làm lại / trao quà / cho thêm giờ ⇒ màn kết quả (con-ngay-thuong 09/11/12/26) — không khi máy khoá / Con đang toàn màn hình
                // #963: kết quả lời xin app / web đã cũ (máy vừa thức / bật lại, khay hỏi bù tin) ⇒ chỉ bóng báo, không bật lại hộp cũ (giờ theo đồng hồ máy chủ)
                else if (AppConView.ChonTinKetQua(moi) is { } tk && tk.Kq is var kq && !_state.Locked && !UI.DangBanToanManHinh()
                    && !(kq.Loai is "da_them" or "chua_them" && HopMotApp.TinCu(tk.Tin.Luc, r.Bay ?? DateTimeOffset.Now)) && !(kq.Loai is "da_them" or "chua_them" && (_tinBoHop.Contains(tk.Tin.Id) || CoHopXin(kq.Ten))))
                    _ = HienKetQuaAsync(kq, tk.Tin.Id, tk.Tin.Luc);
            }
            PushApp();
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        finally
        {
            _hvPolling = false;
            if (_hvLai) { _hvLai = false; _ = HocVienTickAsync(); }
        }
    }

    // ---- #1412: tin «Ba Mẹ đã thêm / cho mở …» tới ngay khi Ba Mẹ bấm ⇒ giữ lại tới khi quyền có hiệu lực trên máy rồi mới báo / bật hộp có nút «Mở …»
    private readonly List<(HvTin Tin, DateTimeOffset Luc)> _tinChoQuyen = new();
    private readonly List<HvTin> _tinDaCoQuyen = new();
    /// <summary>Tin mà hộp xin của đúng mục đang mở lúc tin tới — hộp đó tự báo kết quả, tin chỉ còn bóng báo.</summary>
    private readonly HashSet<string> _tinBoHop = new();
    private bool _dangXetTin;
    /// <summary>Mục đã báo «được» → lúc báo: một lời xin có hai đường báo (tin của máy chủ, tệp lời xin) — đường tới sau thôi báo.</summary>
    private readonly Dictionary<string, DateTimeOffset> _daBaoCho = new();

    /// <summary>Tin của đúng mục này đang giữ / sắp báo ⇒ đường tệp nhường.</summary>
    private bool TinDangGiu(XinAppWebDangCho x) => _tinChoQuyen.Select(y => y.Tin).Concat(_tinDaCoQuyen)
        .Any(t => ChoQuyen.DocTin(t) is { } d && (HopMotApp.Khoa(d.Muc) == HopMotApp.Khoa(x.Muc) || HopMotApp.Khoa(d.Muc) == HopMotApp.Khoa(x.Ten)));

    private bool DaBaoCho(XinAppWebDangCho x) => new[] { x.Muc, x.Ten }.Any(m => _daBaoCho.TryGetValue(HopMotApp.Khoa(m), out var luc) && luc >= x.Luc);

    private bool CoHopXin(string ten) => _blocked is { IsDisposed: false }
        || (_xinThem is { IsDisposed: false } x && (string.Equals(x.Ten, ten, StringComparison.OrdinalIgnoreCase) || string.Equals(x.Muc, ten, StringComparison.OrdinalIgnoreCase)));

    /// <summary>Hộp xin của ĐÚNG mục đang mở (hộp chặn của app khác thì không nói thay được).</summary>
    private bool HopTuNoi(string muc) => (_blocked is { IsDisposed: false } b && b.LaHopCua(muc)) || (_blocked is not { IsDisposed: false } && CoHopXin(muc));

    private List<HvTin> GiuTinChoQuyen(IReadOnlyList<HvTin> moi, DateTimeOffset bayMayChu)
    {
        var ra = new List<HvTin>();
        foreach (var t in moi)
        {
            if (ChoQuyen.DocTin(t) is not { } d || HopMotApp.TinCu(t.Luc, bayMayChu)) { ra.Add(t); continue; }
            _tinChoQuyen.Add((t, DateTimeOffset.Now));
            if (CoHopXin(d.Muc)) _tinBoHop.Add(t.Id);
        }
        ra.AddRange(_tinDaCoQuyen);
        _tinDaCoQuyen.Clear();
        if (_tinChoQuyen.Count > 0) _ = XetTinChoQuyenAsync();
        return ra;
    }

    /// <summary>Xét lại các tin đang giữ (mỗi nhịp trạng thái 3 giây). Quá <see cref="HopMotApp.TinCuToiDa"/> hoặc hết giờ mở tạm ⇒ thôi, không báo sai (tin vẫn có trong hộp thư).</summary>
    private async Task XetTinChoQuyenAsync()
    {
        if (_dangXetTin || _tinChoQuyen.Count == 0) return;
        _dangXetTin = true;
        try
        {
            foreach (var (t, luc) in _tinChoQuyen.ToList())
            {
                if (ChoQuyen.DocTin(t) is not { } d) continue;
                var tt = await QuyenMay.XetAsync(d.Muc, d.Tep ? XinThemChonView.KieuTep : null);
                var bay = DateTimeOffset.Now;
                var buoc = ChoQuyen.Xet(tt, luc, d.PhutMoTam, bay);
                if (buoc == ChoQuyen.Buoc.BaoCham && tt == TinhTrangQuyen.ChoTrinhDuyet && bay - luc < HopMotApp.TinCuToiDa)
                {
                    // luật đã vào máy, chỉ trình duyệt chưa đọc lại ⇒ chỉ cách làm (không bật hộp có nút «Mở …»); hộp xin đang mở thì tự nói
                    if (_tinChoQuyen.RemoveAll(x => x.Tin.Id == t.Id) > 0 && !HopTuNoi(d.Muc))
                    {
                        _daBaoCho[HopMotApp.Khoa(d.Muc)] = bay;
                        Toast(10000, "Ba Mẹ trả lời", ChoQuyen.CauCham(tt, d.Muc), ToolTipIcon.Info, MucApp.HomNay);
                    }
                    continue;
                }
                if (buoc != ChoQuyen.Buoc.Xong && buoc != ChoQuyen.Buoc.HetMo && bay - luc < HopMotApp.TinCuToiDa) continue;
                if (_tinChoQuyen.RemoveAll(x => x.Tin.Id == t.Id) == 0) continue;   // đổi bé trong lúc hỏi ⇒ đã bỏ
                if (buoc != ChoQuyen.Buoc.Xong) continue;
                var k = HopMotApp.Khoa(d.Muc);
                if (t.Luc is { } duyetLuc && _daBaoCho.TryGetValue(k, out var daBao) && daBao + _lechMayChu >= duyetLuc) continue;   // đường tệp đã báo lượt duyệt này
                _daBaoCho[k] = bay;
                _tinDaCoQuyen.Add(t);
            }
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        finally { _dangXetTin = false; }
        if (_tinDaCoQuyen.Count > 0) await HocVienTickAsync(ngay: true);
    }

    /// <summary>#996: hộp «Ba Mẹ đã huỷ quà · đã hoàn N sao» — không giành phím, ở lại tới khi bé bấm «Đã hiểu» (tối đa 5 phút); bé đang ở hộp
    /// «Xin thêm app / web» thì chờ bé đóng hộp đó. Một hộp một lúc (tin huỷ mới thay hộp cũ).</summary>
    private void HienHopHuyQua(List<HvTin> moi)
    {
        if (_state.NguoiDung != LoaiNguoiDung.Con) return;
        // bé đang ở hộp xin / máy khoá / đang chơi toàn màn hình ⇒ giữ tin (đã bóng báo), ChayHangChoSauXin hiện khi được
        if (DangXinThem || _state.Locked || UI.DangBanToanManHinh())
        {
            _huyChoXin.InsertRange(0, moi.Where(t => !_huyChoXin.Any(c => c.Id == t.Id)));
            return;
        }
        // hộp cũ bé chưa đọc ⇒ gộp tin cũ vào hộp mới (mới trước), không thay mất khoản sao hoàn
        if (_hopHuy is not { IsDisposed: false }) _huyChuaDoc.Clear();
        _huyChuaDoc.InsertRange(0, moi.Where(t => !_huyChuaDoc.Any(c => c.Id == t.Id)));
        var (tieu, noi) = BaoHuyQua.Chu(_huyChuaDoc);
        try
        {
            if (_hopHuy is { IsDisposed: false } cu) { _hopHuy = null; cu.Close(); cu.Dispose(); }
            var h = new HopThongBao("qua", tieu, noi, BaoHuyQua.NutDong, khongCuopPhim: true, tuDongDong: BaoHuyQua.ODuoc);
            h.FormClosed += (_, _) => { if (_hopHuy == h) { _hopHuy = null; _huyChuaDoc.Clear(); } h.Dispose(); };
            _hopHuy = h;
            h.Show();
        }
        catch (Exception e)
        {
            System.Diagnostics.Debug.WriteLine(e);
            Toast(8000, tieu, noi, ToolTipIcon.Info, MucApp.PhanQua);
        }
    }

    /// <summary>#996: hiện các hộp đã chờ khi được (không ở hộp «Xin thêm», máy không khoá, không toàn màn hình): hộp huỷ quà (gộp mọi tin chờ), rồi
    /// MỘT hộp kết quả — hộp sau hiện ở lượt kế khi hộp trước đã đóng (gọi mỗi nhịp trạng thái 3 giây và khi hộp xin vừa đóng).
    /// Hộp kết quả lời xin app / web đã cũ (#963, giờ máy chủ) hoặc màn chặn đang mở ⇒ bỏ (bóng báo đã báo lúc tin tới).</summary>
    private void ChayHangChoSauXin()
    {
        if (DangXinThem || _state.Locked || UI.DangBanToanManHinh() || _state.NguoiDung != LoaiNguoiDung.Con) return;
        if (_huyChoXin.Count > 0) { var l = _huyChoXin.ToList(); _huyChoXin.Clear(); HienHopHuyQua(l); }
        if (_ketQua is { IsDisposed: false } || _dangMoKetQua) return;
        while (_kqChoXin.LayDau(out var c))
        {
            if (c.Kq.Loai is "da_them" or "chua_them" && (HopMotApp.TinCu(c.Luc, DateTimeOffset.Now + _lechMayChu) || _blocked is { IsDisposed: false })) continue;
            _ = HienKetQuaAsync(c.Kq, c.TinId, c.Luc);
            break;
        }
    }

    /// <summary>«Xin Ba Mẹ cho vay sao» / «Sao dùng thế nào?» (XinVayForm). Màn khoá / màn hết sao gọi với chủ là màn đó.</summary>
    private void OpenXinVay(IWin32Window? chu = null, bool saoDung = false, Action? quayLaiHetSao = null)
    {
        string? sau;
        XinVayForm.AppDs.AppTinh = TrayView.TenTinh(_state);
        XinVayForm.AppDs.AppKhong = TrayView.TenKhongTinh(_state);
        using (var f = new XinVayForm(saoDung, tuHetSao: quayLaiHetSao != null))
        {
            if (chu != null) f.ShowDialog(chu); else f.ShowDialog();
            sau = f.Sau;
            if (f.ChoId is { } id) { _vayCho = (id, f.SoDaXin); _vayHoiLuc = DateTimeOffset.MinValue; _vayDaBao = false; }
        }
        var tuKhoa = chu != null && (_state.Locked || chu == _hetSao);
        switch (sau)
        {
            case XinVayForm.SauXinMo: OpenXinMo(); break;
            case XinVayForm.SauHetSao: quayLaiHetSao?.Invoke(); break;
            case XinVayForm.SauNhan: OpenApp(MucApp.TinNhan, tuManKhoa: tuKhoa); break;
            case XinVayForm.SauNhiemVu: DongHetSao(); OpenApp(MucApp.NhiemVu, tuManKhoa: _state.Locked && chu != null); break;
        }
        _app?.RefreshSoon();
    }

    private HashSet<string>? _xinBoDaBao;
    private static string TepXinBoDaBao => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AiiGrow", "xin-bo-da-bao.txt");

    /// <summary>#684: lời xin lưu lúc mất mạng bị bỏ chưa tới Ba Mẹ (máy chủ từ chối, quá hạn, gửi lỗi nhiều lần) ⇒ bóng báo đúng bé đã xin —
    /// mỗi mục một lần (nhớ qua tệp: khay chạy lại không báo lại), một bóng mỗi lượt; vừa có bóng khác (cảnh báo còn 5 phút…) thì để lượt sau, không đè.</summary>
    private void HandleXinBo()
    {
        if (_state.Locked || _state.NguoiDung != LoaiNguoiDung.Con || _state.XinBo.Count == 0 || (DateTimeOffset.Now - _toastAt).TotalSeconds < 12) return;
        if (_xinBoDaBao == null)
        {
            _xinBoDaBao = new();
            try { if (File.Exists(TepXinBoDaBao)) _xinBoDaBao.UnionWith(File.ReadAllLines(TepXinBoDaBao)); }
            catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        }
        foreach (var x in _state.XinBo)
        {
            if (x.BeId != null && x.BeId != _state.BeId) continue;   // máy dùng chung: lời xin của bé khác
            if (!_xinBoDaBao.Add(x.Ma)) continue;
            Toast(10000, XinBoView.TieuCua(x), XinBoView.Cau(x), ToolTipIcon.Info,
                x.Loai != LoaiXin.NopBai ? MucApp.HomNay : x.Kieu == LoaiXin.KieuKeHoach ? MucApp.KeHoach : MucApp.NhiemVu);   // #1466: bài khoe lúc mất mạng bị từ chối
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(TepXinBoDaBao)!);
                File.WriteAllLines(TepXinBoDaBao, _xinBoDaBao.Where(m => _state.XinBo.Any(i => i.Ma == m)));   // chỉ giữ mục dịch vụ còn giữ (24 giờ)
            }
            catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
            break;
        }
    }

    private DateTimeOffset _xinAwHoiLuc;
    private int _xinAwDangHoi;
    private readonly Dictionary<string, DemLoiHoi> _xinAwLoi = new();
    /// <summary>#1412: lời xin đã được duyệt mà quyền chưa có hiệu lực → (lần đầu thấy, lần hỏi gần nhất).</summary>
    private readonly Dictionary<string, (DateTimeOffset Dau, DateTimeOffset Hoi)> _xinAwChuaAp = new();

    /// <summary>#727 (#686): lời xin app / web còn chờ (tệp, sống qua khởi động lại khay — hoặc Con đóng hộp khi còn chờ) ⇒ hỏi trạng thái, có trả lời thì bóng báo đúng bé đã xin.</summary>
    private async Task TheoDoiXinAppWebAsync()
    {
        if (_state.Locked || _state.NguoiDung != LoaiNguoiDung.Con || (DateTimeOffset.Now - _xinAwHoiLuc).TotalSeconds < 15 ) return;
        if (Interlocked.Exchange(ref _xinAwDangHoi, 1) == 1) return;
        try
        {
            _xinAwHoiLuc = DateTimeOffset.Now;
            var now = DateTimeOffset.Now;
            foreach (var x in XinAppWebCho.Doc(XinThemForm.TepXinCho, now))
            {
                if (x.BeId != null && x.BeId != _state.BeId) continue;   // máy dùng chung: lời xin của bé khác
                if (XinThemForm.DangTheoDoi.Contains(x.Id)) continue;   // hộp đang mở tự theo dõi id này
                if (_xinAwChuaAp.TryGetValue(x.Id, out var chuaAp) && ChoQuyen.HoiThua(chuaAp.Dau, chuaAp.Hoi, now)) continue;
                var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.Status, Id = x.Id });
                if (!_xinAwLoi.TryGetValue(x.Id, out var dem)) _xinAwLoi[x.Id] = dem = new DemLoiHoi(5);
                if (dem.Ghi(r)) { XinAppWebCho.Xoa(XinThemForm.TepXinCho, x.Id, now); _xinAwLoi.Remove(x.Id); continue; }
                if (!r.Ok) continue;
                var kq = TrayView.XinGio(r.Status);
                if (kq == TrayView.KetQuaXin.Cho) continue;
                if (kq == TrayView.KetQuaXin.Duoc && ChoQuyen.DaHetMoTam(r.KetQua, DateTimeOffset.Now + _lechMayChu)) kq = TrayView.KetQuaXin.HetHan;   // máy tắt / mất mạng suốt lượt mở tạm
                if (_state.Locked) return;
                var ten = string.IsNullOrWhiteSpace(x.Ten) ? x.Muc : x.Ten;
                var cau = XinMoView.ThongBao(kq, ten, tep: XinTepView.LaChuoiFile(x.Muc));
                if (kq == TrayView.KetQuaXin.Duoc)
                {
                    // #1412: chưa có hiệu lực ⇒ giữ lời xin trong tệp, lượt sau xét lại (dịch vụ tự đồng bộ / áp lại); trình duyệt chưa đọc lại ⇒ chỉ đường thật
                    if (DaBaoCho(x)) { XinAppWebCho.Xoa(XinThemForm.TepXinCho, x.Id, now); _xinAwLoi.Remove(x.Id); _xinAwChuaAp.Remove(x.Id); continue; }
                    if (TinDangGiu(x)) continue;
                    var tt = await QuyenMay.XetAsync(x.Muc, x.Kieu);
                    if (tt == TinhTrangQuyen.ChuaAp) { _xinAwChuaAp[x.Id] = (chuaAp.Dau == default ? now : chuaAp.Dau, now); continue; }
                    if (_state.Locked || TinDangGiu(x) || DaBaoCho(x)) continue;   // tin vừa tới trong lúc hỏi
                    if (tt == TinhTrangQuyen.ChoTrinhDuyet) cau = ChoQuyen.CauCham(tt, ten);
                    else _daBaoCho[HopMotApp.Khoa(x.Muc)] = _daBaoCho[HopMotApp.Khoa(ten)] = DateTimeOffset.Now;
                }
                _xinAwChuaAp.Remove(x.Id);
                XinAppWebCho.Xoa(XinThemForm.TepXinCho, x.Id, now);
                _xinAwLoi.Remove(x.Id);
                Toast(10000, "Ba Mẹ trả lời", cau, ToolTipIcon.Info, MucApp.HomNay);
                break;   // một bóng mỗi lượt
            }
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        finally { Interlocked.Exchange(ref _xinAwDangHoi, 0); }
    }

    /// <summary>Lời xin vay còn chờ sau khi Con đóng hộp: hỏi dịch vụ mỗi 15 giây, có kết quả thì bật màn (them-fsif1cbl / them-zo8kohea).</summary>
    private async Task TheoDoiVayAsync()
    {
        // máy đang khoá ⇒ chưa hỏi, giữ lời xin: mở khoá rồi mới báo kết quả
        if (_vayCho is not { } v || _state.Locked || (DateTimeOffset.Now - _vayHoiLuc).TotalSeconds < 15 || XinVayForm.DangMo > 0) return;
        if (_state.NguoiDung != LoaiNguoiDung.Con || _state.BeId != _vayBeId) return;   // chưa ai / Ba Mẹ đang dùng ⇒ chờ bé đã xin quay lại
        _vayHoiLuc = DateTimeOffset.Now;
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.Status, Id = v.Id });
        if (_vayCho?.Id != v.Id) return;
        if (_vayLoi.Ghi(r)) { _vayCho = null; return; }    // #686: máy chủ báo lời xin không còn ⇒ thôi, không treo vô hạn
        if (!r.Ok) return;
        var kq = TrayView.XinGio(r.Status);
        if (kq == TrayView.KetQuaXin.Cho) return;
        if (_state.Locked) return;   // vừa khoá trong lúc hỏi ⇒ giữ, lượt sau
        _vayCho = null;
        if (kq == TrayView.KetQuaXin.HetHan) return;
        var (sao, _) = await HvApi.GetAsync<HvSao>("hoc-vien/sao");
        if (kq == TrayView.KetQuaXin.Duoc) _ = PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.SyncNow });
        _vayDaBao = true;
        var f = new XinVayForm(taiNgay: false);
        if (kq == TrayView.KetQuaXin.Duoc) f.VeDuoc(r.KetQua?.TenNguoiDuyet, r.KetQua?.LoiNhan, v.SoSao, sao);
        else f.VeChuaCho(r.KetQua?.TenNguoiDuyet, r.KetQua?.LoiNhan, sao);
        f.FormClosed += (_, _) =>
        {
            var sau = f.Sau;
            f.Dispose();
            if (sau == XinVayForm.SauNhiemVu) OpenApp(MucApp.NhiemVu);
            else if (sau == XinVayForm.SauNhan) OpenApp(MucApp.TinNhan);
        };
        f.Show();
    }

    private KetQuaHop? _ketQua;
    /// <summary>Id tin của hộp đang hiện ở <see cref="_ketQua"/> (hộp «Giỏi lắm!» mang id tin duyệt mở ra nó) — #759: Ba Mẹ hoàn tác đúng tin đó ⇒ đóng hộp.</summary>
    private string? _ketQuaTinId;
    /// <summary>#947: id phiếu của hộp «Ba Mẹ đã trao quà!» đang mở (Ba Mẹ huỷ phiếu đó ⇒ đóng hộp).</summary>
    private string? _ketQuaPhieu;
    /// <summary>#947: phiếu Ba Mẹ đã huỷ (tin huy_qua đã nhận) — hộp «đã trao» đang tải dở của phiếu đó thì không mở.</summary>
    private readonly HashSet<string> _phieuHuy = new();
    private bool _dangMoKetQua;

    /// <summary>Màn kết quả Ba Mẹ trả lời (một hộp một lúc). Số sao trước / sau và lời khen đọc từ tổng quan mới nhất.</summary>
    private async Task HienKetQuaAsync(KetQuaTin kq, string? tinId = null, DateTimeOffset? lucTin = null)
    {
        // #996: bé đang ở hộp «Xin thêm app / web» ⇒ hộp kết quả (quà Ba Mẹ trao…) chờ bé đóng hộp đó, không nằm chồng lên form.
        // Lúc hiện lại xét lại như nơi gọi: kết quả lời xin app / web đã cũ (#963) hoặc màn chặn đang mở ⇒ thôi (bóng báo đã báo lúc tin tới).
        if (DangXinThem) { _kqChoXin.Them((kq, tinId, lucTin)); return; }
        // #1487: trang chặn con đang xem tự hiện câu trả lời này
        if (DangXemTrangSong && _manSong.DaHien(kq, _trangVe))
        {
            if (kq.Loai is "cho_vay" or "da_them") _ = PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.SyncNow });
            return;
        }
        if (_ketQua is { IsDisposed: false } || _dangMoKetQua) return;
        if (kq.Loai is "cho_vay" or "chua_vay") { await HienKetQuaVayAsync(kq); return; }
        _dangMoKetQua = true;   // giữ chỗ qua lượt await — hai lượt tin gần nhau không mở hai hộp
        HvTongQuan? tq;
        int? saoQua = null;   // them-dm6hkqqy: quà đã trao ⇒ «Đổi 30 sao · 30 → 0 sao» (giá quà lấy từ cửa hàng)
        try
        {
            (tq, _) = await HvApi.GetAsync<HvTongQuan>("hoc-vien/tong-quan");
            if (kq.Loai is "da_them" or "chua_them") await XinThemForm.TimAppAsync(kq.Ten);   // #741: tên app / loại (mã gói Store) cho hộp kết quả
            if (kq.Loai == "trao_qua" && kq.Phut == null && kq.SaoQua == null)
            {
                var (ch, _) = await HvApi.GetAsync<HvCuaHang>("hoc-vien/cua-hang");
                if (ch?.Qua.FirstOrDefault(q => string.Equals(q.Ten, kq.Ten, StringComparison.OrdinalIgnoreCase)) is { SoSao: > 0 } q0) saoQua = q0.SoSao;
            }
        }
        finally { _dangMoKetQua = false; }
        if (_state.Locked || _ketQua is { IsDisposed: false } || _tin.DaThuHoi(tinId)) return;   // #759: Ba Mẹ hoàn tác lúc đang tải ⇒ không mở
        if (kq.Loai == "trao_qua" && kq.Phieu != null && _phieuHuy.Contains(kq.Phieu)) return;     // #947: Ba Mẹ huỷ lần phát lúc đang tải ⇒ không mở
        var h = kq.Loai switch
        {
            "duyet" => HopDuyet(kq, tq),
            "lam_lai" => HopLamLai(kq, tq),
            "trao_qua" => HopTraoQua(kq, tq, saoQua),
            "da_them" => HopDaThem(kq, tq),
            _ => HopChuaThem(kq),
        };
        _ketQua = h; _ketQuaTinId = tinId; _ketQuaPhieu = kq.Loai == "trao_qua" ? kq.Phieu : null;
        h.FormClosed += (_, e) =>
        {
            // chỉ coi là «bấm ×» khi người dùng đóng (không phải tắt máy / thoát app / khay tự đóng lúc đổi bé — DongLang) và máy không khoá
            var dongX = !h.DaBam && e.CloseReason == CloseReason.UserClosing && !_state.Locked;
            h.Dispose();
            if (_ketQua == h) { _ketQua = null; _ketQuaTinId = null; _ketQuaPhieu = null; }
            // 14/11 (con-ngay-thuong 14 → 25): đóng «Ba Mẹ duyệt rồi!» bằng × ⇒ «Giỏi lắm! N ngày liền» (mỗi ngày một lần)
            if (dongX && kq.Loai == "duyet" && tq != null && ChuoiView.NenHien(tq.Chuoi, _mung.DaMung(_beId)) && !_state.Locked && !_tin.DaThuHoi(tinId)) HienChuoi(tq, kq.Sao ?? 0, tinId);
        };
        h.Show();
    }

    /// <summary>Tin «Mẹ Lan cho vay 15 sao» / «chưa cho vay sao» (máy chủ báo sau 60 giây Hoàn tác) ⇒ màn them-fsif1cbl / them-zo8kohea — trừ khi hộp xin vay
    /// đang mở hoặc khay đã tự báo qua lời xin đang theo dõi.</summary>
    private async Task HienKetQuaVayAsync(KetQuaTin kq)
    {
        if (XinVayForm.DangMo > 0 || _vayDaBao) { _vayDaBao = false; return; }
        _vayCho = null;
        var (sao, _) = await HvApi.GetAsync<HvSao>("hoc-vien/sao");
        if (_state.Locked) return;
        if (kq.Loai == "cho_vay") _ = PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.SyncNow });
        var f = new XinVayForm(taiNgay: false);
        if (kq.Loai == "cho_vay") f.VeDuoc(kq.Nguoi, null, kq.Sao ?? 0, sao); else f.VeChuaCho(kq.Nguoi, kq.LoiNhan, sao);
        f.FormClosed += (_, _) =>
        {
            var sau = f.Sau;
            f.Dispose();
            if (sau == XinVayForm.SauNhiemVu) OpenApp(MucApp.NhiemVu);
            else if (sau == XinVayForm.SauNhan) OpenApp(MucApp.TinNhan);
        };
        f.Show();
    }

    /// <summary>Khay vừa báo kết quả lời xin vay (theo dõi trạng thái) ⇒ tin cùng kết quả đến sau không bật thêm màn.</summary>
    private bool _vayDaBao;

    private readonly MungChuoi _mung = new();   // ngày (giờ gia đình) đã hiện «Giỏi lắm!» — mỗi ngày một lần, theo từng bé

    /// <summary>«Giỏi lắm!» (con-ngay-thuong 25 them-jonn19rd, 428×400): Rob sao · «5 ngày liền!» · 7 ô ngày · Cấp (Mới lên!) → cấp sau · +N · «Tuyệt! Nhận N sao».</summary>
    private void HienChuoi(HvTongQuan tq, int vuaCong, string? tinId = null)
    {
        var c = tq.Chuoi!;
        _mung.Ghi(_beId, c.Tuan[^1].Ngay);
        var h = new KetQuaHop("Giỏi lắm!")
            .Rob("sao", c.SoNgay.ToString(), "ngày liền!", ChuoiView.Phu(c.SoNgay))
            .Tuan(c.Tuan)
            .Cap(tq.CapDo.Cap, ChuoiView.MoiLenCap(tq.CapDo, tq.TongKiem, vuaCong), vuaCong);
        h.Nut(vuaCong > 0 ? $"Tuyệt! Nhận {vuaCong} sao" : "Tuyệt!", true, "sao", () => OpenApp(MucApp.NhiemVu));
        _ketQua = h; _ketQuaTinId = tinId; _ketQuaPhieu = null;
        h.FormClosed += (_, e) =>
        {
            // chỉ coi là «bấm ×» khi người dùng đóng (không phải tắt máy / thoát app / khay tự đóng lúc đổi bé — DongLang) và máy không khoá
            var dongX = !h.DaBam && e.CloseReason == CloseReason.UserClosing && !_state.Locked;
            h.Dispose();
            if (_ketQua == h) { _ketQua = null; _ketQuaTinId = null; _ketQuaPhieu = null; }
            if (dongX) OpenApp(MucApp.HomNay);   // người bấm × ⇒ Hôm nay (thiết kế .xa → cmt-hom-nay)
        };
        h.Show();
    }

    private KetQuaHop HopDuyet(KetQuaTin kq, HvTongQuan? tq)
    {
        var sao = tq?.SoSao;
        var them = kq.Sao ?? 0;
        var khen = tq?.Gan.FirstOrDefault(g => g.TrangThai == "duoc_duyet" && g.Ten == kq.Ten)?.LoiKhen;
        return new KetQuaHop("Nhiệm vụ")
            .Dau("phao_hoa", KhoiCon.Mau.Vang, "Ba Mẹ duyệt rồi!", kq.Ten)
            .Chip($"+{them} sao", true, sao is int s ? AppConView.TruocSau(s, them) : null)
            .Loi("Ba Mẹ", khen)
            .Nut("Xem sao & đổi quà", true, "sao", () => OpenApp(MucApp.PhanQua))
            .Nut("Làm việc tiếp theo", false, "tick", () => OpenApp(MucApp.NhiemVu));
    }

    private KetQuaHop HopLamLai(KetQuaTin kq, HvTongQuan? tq)
    {
        var nv = tq?.NhiemVu.FirstOrDefault(v => v.Ten == kq.Ten);
        var ghiAm = nv?.BangChung == "ghi_am";
        // #1466: việc của kế hoạch không nằm trong nhiệm vụ mỗi ngày ⇒ mở mục Kế hoạch, không đoán cách khoe / số sao
        if (tq != null && nv == null)
            return new KetQuaHop("Kế hoạch")
                .Dau("tro_lai", KhoiCon.Mau.Cam, "Ba Mẹ nhờ con làm lại", kq.Ten)
                .Loi("Ba Mẹ", kq.LoiNhan)
                .Nut("Mở Kế hoạch", true, "lich", () => OpenApp(MucApp.KeHoach))
                .LienKet("Để sau", null, null);
        var anh = nv == null || nv.BangChung is "anh" or "video";
        return new KetQuaHop("Nhiệm vụ")
            .Dau("tro_lai", KhoiCon.Mau.Cam, anh ? "Ba Mẹ nhờ chụp lại ảnh" : "Ba Mẹ nhờ con làm lại", kq.Ten)
            .Loi("Ba Mẹ", kq.LoiNhan ?? nv?.LoiNhan ?? nv?.LyDo)
            .Chip($"+{nv?.SoSao ?? 0} sao", true, anh ? "Chưa cộng sao · chụp lại để nhận" : ghiAm ? "Chưa cộng sao · ghi lại để nhận" : "Chưa cộng sao · làm lại để nhận")
            .Nut(AppConView.NutKhoe, true, anh ? "camera" : ghiAm ? "tai" : "tick", () => OpenApp(MucApp.NhiemVu))
            .LienKet("Để sau", null, null);
    }

    private KetQuaHop HopTraoQua(KetQuaTin kq, HvTongQuan? tq, int? saoQua = null)
    {
        var h = new KetQuaHop("Quà").Dau("qua", KhoiCon.Mau.Vang, "Ba Mẹ đã trao quà!", kq.Ten);
        if (kq.Phut is int p)
        {
            // 15/11: quà «Thêm N phút» đã trao = +N sao (1 sao = 1 phút) — tổng quan vừa tải SAU khi Ba Mẹ trao ⇒ số sao đã gồm phần thưởng
            var so = tq?.SoSaoCt?.SoHienThi;   // tổng quan tải SAU khi Ba Mẹ trao ⇒ đã gồm phần thưởng; không có thì không đoán (không cộng thêm)
            h.Chip($"+{p} sao", true, so?.Cau.Con);   // #903: câu của bộ số (sao khả dụng, phút chơi được; bị giới hạn kẹp thì ghi lý do)
            _ = PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.SyncNow });   // sao tăng ⇒ app «Tính phút» được thả ngay
        }
        else if (kq.SaoQua != null || (saoQua is int && tq != null))
        {
            // them-dm6hkqqy: khối «Đã nhận · Đổi 30 sao · 30 → 0 sao». #947: «Phát quà» lấy số trước / sau máy chủ ghi lúc phát (có phần ứng; ví đổi
            // sau lúc trao thì tổng quan không còn là ví lúc đó); quà con tự đổi giữ cách cũ (sao sau = tổng quan tải SAU khi trao).
            // Ba Mẹ huỷ phiếu: tin có cờ Huy ⇒ không mở; huỷ lúc đang tải ⇒ _phieuHuy; huỷ khi hộp đang mở ⇒ HuyPhieuDangMo đóng hộp
            h.TheNhan("Đã nhận", AppConView.TheNhanQua(kq.SaoQua, saoQua, tq?.SoSaoCt?.SoHienThi.Sao ?? tq?.SoSao));
        }
        // #903: số sao = sao khả dụng của BỘ SỐ (tổng quan vừa tải); dòng tự ghi lại khi số sao đổi lúc hộp còn mở (ApDungTrangThai › CapNhatSao)
        if (tq != null) h.DongSao(tq.SoSaoCt?.SoHienThi.Sao ?? tq.SoSao, AppConView.ConSao, Clay.DiemInk);
        // Bàn: «Làm nhiệm vụ kiếm sao» (nút chính, icon tick) + «Xem quà của con» (nút phụ); quà phút giữ «Chơi tiếp»
        if (kq.Phut is int) h.Nut("Chơi tiếp", true, "game", null);
        else h.Nut("Làm nhiệm vụ kiếm sao", true, "tick", () => OpenApp(MucApp.NhiemVu));
        return h.Nut("Xem quà của con", false, null, () => OpenApp(MucApp.PhanQua));
    }

    /// <summary>#258: «Mẹ Lan đã thêm Roblox · Nhóm «Tính phút» · còn 18 sao = 18 phút» (them-359v1pre / them-jj6fglkl / them-q9a3vr5r).</summary>
    private KetQuaHop HopDaThem(KetQuaTin kq, HvTongQuan? tq)
    {
        _ = PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.SyncNow });   // luật mới ⇒ app / trang mở được ngay
        // #1019: tệp trên máy — không nhóm phút, không tự đóng theo danh sách app / web; bé mở lại tệp từ chỗ đã lưu
        if (LaTepKetQua(kq.Ten))
            return new KetQuaHop("Ba Mẹ trả lời").GanApp(kq.Ten, false, LoaiHopApp.Khac)
                .Dau("phao_hoa", KhoiCon.Mau.Ngoc, XinTepView.DaChoMo(kq.Nguoi), kq.Ten)
                .Loi(XinVayView.TenBaMe(kq.Nguoi), XinMoView.ThongBao(TrayView.KetQuaXin.Duoc, kq.Ten, tep: true) + (string.IsNullOrWhiteSpace(kq.LoiNhan) ? "" : " " + kq.LoiNhan!.Trim()))
                .Nut("Đóng", true, "tick", null);
        var khong = kq.Nhom == "khong_tinh_phut";
        var web = XinThemForm.AppDaQuet(kq.Ten) == null && BlockedForm.LaTrangWeb(kq.Ten);   // #741: «mspaint.exe» / mã gói Store có dấu chấm nhưng là app
        var ten = TenKetQua(kq.Ten);
        var theoTep = !web && QuyenMay.LaTheoTep(kq.Ten);   // #1482
        return new KetQuaHop("Ba Mẹ trả lời").GanApp(kq.Ten, web, LoaiHopApp.DaThem)
            .Dau("phao_hoa", KhoiCon.Mau.Ngoc, $"{XinVayView.TenBaMe(kq.Nguoi)} đã thêm!", ten)
            .Chip(KetQuaXinView.Nhom(khong, web), !khong, KetQuaXinView.NhomPhu(khong, _state.SoHienThi))
            .Loi(XinVayView.TenBaMe(kq.Nguoi), theoTep ? (BoCaiDuyet.MoLaiTep + " " + kq.LoiNhan).Trim() : kq.LoiNhan)
            .Nut(theoTep ? "Đóng" : KetQuaXinView.Mo(ten), true, theoTep ? "tick" : "game", theoTep ? null : () => _ = BlockedForm.MoMuc(XinThemForm.AppDaQuet(kq.Ten)?.Muc ?? kq.Ten, web));   // #1412: trước đây nút chỉ đóng hộp
    }

    /// <summary>#258: «Ba Mẹ chưa thêm YouTube · Con còn 18 sao = 18 phút chơi · Xin lại / Về trang chính» (them-vkdikuo0).</summary>
    /// <remarks>#741: «Xin lại» gửi lại ngay lời xin cho đúng mục (<see cref="XinLai"/>), không bắt Con chọn lại app.</remarks>
    private KetQuaHop HopChuaThem(KetQuaTin kq)
        => LaTepKetQua(kq.Ten) ? HopChuaChoTep(kq) : new KetQuaHop("Ba Mẹ trả lời").GanApp(kq.Ten, XinThemForm.AppDaQuet(kq.Ten) == null && BlockedForm.LaTrangWeb(kq.Ten), LoaiHopApp.ChuaThem)
            .Dau("khoa", KhoiCon.Mau.Cam, KetQuaXinView.ChuaThemTieu(TenKetQua(kq.Ten)), _state.SoHienThi is { } so ? "Con " + so.Cau.Con : null)
            .Loi(XinVayView.TenBaMe(kq.Nguoi), KetQuaXinView.ChuaThemCau(TenKetQua(kq.Ten)) + " " + KetQuaXinView.XinLaiSau)
            .Nut(KetQuaXinView.XinLai, true, "gui", () => XinLai(kq.Ten))
            .LienKet(KetQuaXinView.VeTrangChinh, "nha", () => OpenApp(MucApp.HomNay));

    /// <summary>#1019: tin kết quả của lời xin tệp trên máy (máy chủ ghi tên tệp «bai.html») — không phải app / trang web.</summary>
    private static bool LaTepKetQua(string ten) => XinTepView.LaTenTep(ten) && XinThemForm.AppDaQuet(ten) == null;

    /// <summary>#1019: «Ba Mẹ chưa đồng ý mở «bai.html» lần này.» — không có dòng số sao (tệp không trừ sao); «Xin lại» mở thẻ «Tệp trên máy» để bé chọn lại tệp
    /// (khay không giữ đường dẫn — dịch vụ băm lại đúng tệp lúc gửi).</summary>
    private KetQuaHop HopChuaChoTep(KetQuaTin kq)
        => new KetQuaHop("Ba Mẹ trả lời").GanApp(kq.Ten, false, LoaiHopApp.ChuaThem)
            .Dau("khoa", KhoiCon.Mau.Cam, XinMoView.ThongBao(TrayView.KetQuaXin.TuChoi, kq.Ten, tep: true), XinTepView.ChiMoDung)
            .Loi(XinVayView.TenBaMe(kq.Nguoi), kq.LoiNhan)
            .Nut(KetQuaXinView.XinLai, true, "gui", () => XinLai(kq.Ten))
            .LienKet(KetQuaXinView.VeTrangChinh, "nha", () => OpenApp(MucApp.HomNay));

    /// <summary>#741: tên trong tin kết quả là mục máy chủ lưu («mspaint.exe») ⇒ tên bé đọc («Paint»); tên miền / tên app giữ nguyên.</summary>
    private static string TenKetQua(string muc)
        => XinThemForm.AppDaQuet(muc) is { } a ? TrayView.FriendlyAppName(a.Muc, a.Ten) : BlockedForm.LaTrangWeb(muc) ? muc : TrayView.FriendlyAppName(muc, null);

    /// <summary>#741 «Xin lại» trên hộp «Ba Mẹ chưa thêm …»: mở hộp «Xin thêm …» của đúng mục và gửi ngay lời xin mới (máy chủ tạo lời xin mới vì lời cũ
    /// đã được trả lời) ⇒ hộp hiện «Đã gửi Ba Mẹ!» rồi chờ kết quả như lần đầu; gửi không được thì hộp giữ nút gửi + câu lỗi.
    /// Loại lời xin: mục có trong danh sách app máy quét ⇒ app (kể cả mã gói Store có dấu chấm); không thì đoán theo dạng mục như trước.</summary>
    private async void XinLai(string muc)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(muc)) { OpenXinMo(); return; }
            var app = await XinThemForm.TimAppAsync(muc);
            // #1019: tệp trên máy ⇒ thẻ «Tệp trên máy» của hộp chọn (lời xin tệp cần đường dẫn thật + băm, không gửi lại theo tên như app / web)
            if (app == null && XinTepView.LaTenTep(muc)) { OpenXinMo(); _xinThem?.MoTheTep(); return; }
            if (_xinThem is { IsDisposed: false } cu)
            {
                // hộp chọn đang mở (Con có thể đang gõ dở) ⇒ giữ, chỉ điền sẵn mục như trước; hộp một mục (bất kỳ màn nào) ⇒ đóng rồi mở hộp mới gửi ngay
                // (lời xin cũ còn chờ thì máy chủ gộp, trả đúng lời xin đó)
                if (cu.LaHopChon) { cu.DienSan(app == null && BlockedForm.LaTrangWeb(muc), app?.Muc ?? muc); cu.Activate(); return; }
                cu.Close();
            }
            // không thấy trong danh sách app ⇒ không ép loại (web: null), máy chủ tự đoán như lời xin từ màn chặn
            var f = app != null ? new XinThemForm(app.Muc, app.Ten, _state.SoHienThi, web: false) : new XinThemForm(muc, null, _state.SoHienThi);
            GanXinThem(f);
            f.Show();
            await f.GuiNgayAsync();
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    private ThoatForm? _thoat;

    /// <summary>«Thoát AiiGrow…» (14/11, con-ngay-thuong 24): hộp «Cần mã của Ba Mẹ» — một hộp một lúc. Đúng mã ⇒ #1095 đăng xuất (về chọn tên).</summary>
    internal void OpenThoat()
    {
        if (_thoat is { IsDisposed: false }) { _thoat.Activate(); return; }
        _thoat = new ThoatForm();
        _thoat.DaMo += r =>
        {
            if (r.State != null) ApDungTrangThai(r.State);
            Toast(6000, ThoatView.DaDangXuat, ThoatView.DaDangXuatPhu, ToolTipIcon.Info, MucApp.HomNay);
        };
        _thoat.QuayLai += () => OpenApp(MucApp.HomNay);
        _thoat.FormClosed += (_, _) => { _thoat?.Dispose(); _thoat = null; };
        _thoat.Show();
    }

    private CapNhatKhayForm? _capNhat;

    /// <summary>«Kiểm tra cập nhật» (một cửa sổ một lúc).</summary>
    internal void OpenCapNhat()
    {
        if (_capNhat is { IsDisposed: false }) { _capNhat.Activate(); return; }
        _capNhat = new CapNhatKhayForm();
        _capNhat.VeHomNay += () => OpenApp(MucApp.HomNay);
        _capNhat.FormClosed += (_, _) => { _capNhat?.Dispose(); _capNhat = null; };
        _capNhat.Show();
    }

    /// <summary>«Hỏi AiiGrow» — tự tìm lỗi (con-mat-mang 10). Điểm nối cho app to (W1: nút «Hỏi AiiGrow cách sửa» ở Hôm nay khi AiiGrow lỗi).</summary>
    internal void OpenHoiAiiGrow()
    {
        var f = new HoiAiiGrowForm();
        f.Chon += ma =>
        {
            switch (ma)
            {
                case "thu_lai": case "bat_lai": _ = RetryAsync(); break;
                case "cap_nhat": OpenCapNhat(); break;
                case "ma_mo": Toast(10000, "Máy bị khoá?", HoiAiiGrowView.MaMoCau, ToolTipIcon.Info, MucApp.HomNay); break;
                default: OpenApp(MucApp.TinNhan, tuManKhoa: _state.Locked); break;
            }
        };
        f.FormClosed += (_, _) => f.Dispose();
        f.Show();
    }

    /// <summary>Nút trên màn khoá / màn hết sao: xin vay ⇒ hộp «Xin Ba Mẹ cho vay sao» (mất mạng ⇒ lưu, có mạng tự gửi); làm nhiệm vụ ⇒ đóng màn hết sao,
    /// mở app mục Nhiệm vụ; nhắn ⇒ app mục Tin nhắn nổi trên màn; đổi bé ⇒ về «Ai đang dùng máy?».</summary>
    private async void XuLyNutKhoa(string ma)
    {
        try
        {
            IWin32Window? chu = _lock is { IsDisposed: false } l ? l : _hetSao;
            switch (ma)
            {
                case ManKhoaView.XinVay when _state.Offline:
                {
                    var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.Request, Kind = LoaiXin.VaySao, Minutes = XinVayView.MacDinh });
                    if (r.Ok && r.Status == "cho_mang")
                    {
                        using var h = HopDaLuu.Hop(XinVayView.DaLuu, XinVayView.Nut(XinVayView.MacDinh), int.TryParse(r.Message, out var n) ? n : 1, ManKhoaView.VeManKhoa, iconNut: "khoa");
                        h.ShowDialog(chu);
                    }
                    else
                    {
                        // mạng vừa có lại ⇒ lời xin đã tới máy chủ: báo bằng hộp trên màn (bóng báo bị ẩn khi màn toàn màn hình), không thành hai lời xin
                        if (r.Ok && r.Id != null) { _vayCho = (r.Id, XinVayView.MacDinh); _vayHoiLuc = DateTimeOffset.MinValue; }
                        using var h = r.Ok ? new HopThongBao("gui", XinVayView.DaGui, XinVayView.ConXin(XinVayView.MacDinh) + ". " + XinVayView.TraLoiBaoNgay)
                            : new HopThongBao("canh_bao", "Chưa gửi được", r.Error ?? "Con thử lại sau nhé.");
                        h.ShowDialog(chu);
                    }
                    break;
                }
                case ManKhoaView.XinVay:
                    OpenXinVay(chu);
                    break;
                case HetSaoView.LamNhiemVu:
                    DongHetSao();
                    OpenApp(MucApp.NhiemVu, tuManKhoa: _state.Locked);
                    break;
                case ManKhoaView.NhanBaMe:
                    OpenApp(MucApp.TinNhan, tuManKhoa: true);
                    break;
                case ManKhoaView.DoiBe:
                    DongHetSao();
                    await RoiMayAsync(khoaLai: false);
                    break;
            }
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    private void DongHetSao()
    {
        if (_hetSao is { IsDisposed: false }) { try { _hetSao.CloseForReal(); _hetSao.Dispose(); } catch { } }
        _hetSao = null;
        // #1016 (BUG-03 máy test 05/12): hàm này chạy MỖI nhịp 3 giây khi không tính phút (Mở hết, mở bằng mã, chưa đặt quỹ phút…) — Form.TopMost
        // không so giá trị cũ, gán là gọi SetWindowPos KHÔNG kèm SWP_NOACTIVATE ⇒ app Con (kể cả đang ẩn) được kích hoạt mỗi 3 giây, phím bé gõ ở Chrome rơi
        // vào app / hộp «Nộp bài» đang mở. Chỉ gán khi thật sự đổi.
        if (_app is { IsDisposed: false } && !_state.Locked && GiuTrenCung.CanDatTopMost(_app.TopMost, false)) _app.TopMost = false;
    }

    /// <summary>#422 «Xin thêm app / web» (them-c0sycsos / them-u94tbp3x): MỘT hộp cho nút ở Hôm nay, «App khác? ›», menu khay, link trong hộp xin vay
    /// và «Xin lại» — dùng chung XinThemForm (chế độ chọn) với hộp «Xin thêm YouTube» của màn chặn, nên kết quả là cùng các màn Đã gửi / Đã thêm / Chưa thêm.
    /// Hộp đang mở ⇒ đưa lên (lời xin đang chờ không mất). <paramref name="loai"/> / <paramref name="muc"/>: «Xin lại» điền sẵn trang / app vừa xin.</summary>
    private void OpenXinMo(string loai = LoaiXin.CaiApp, string? muc = null)
    {
        if (_xinThem is { IsDisposed: false } cu)
        {
            // hộp chọn đang mở ⇒ đưa lên (+ điền sẵn khi «Xin lại»); hộp xin một mục của màn chặn ⇒ đóng (lời xin đã gửi vẫn được khay ghi nhớ,
            // kết quả về bằng popup) rồi mở hộp hai thẻ — nút «Xin thêm app / web» luôn tới đúng hộp này
            if (cu.LaHopChon) { cu.DienSan(loai == LoaiXin.MoWeb, muc); cu.Activate(); return; }   // màn kết quả ⇒ về hộp chọn
            cu.Close();
        }
        var f = new XinThemForm(_state.SoHienThi, loai == LoaiXin.MoWeb, muc);
        GanXinThem(f);
        f.Show();
    }

    /// <summary>Mỗi nhịp (3 giây): exe đã được thay bằng bản mới và chép xong ⇒ tự chạy lại ngay, không chờ khởi động lại máy.
    /// Chỉ hoãn khi Con đang ở một cửa sổ khác app to (màn khoá, màn chặn, đang nộp bài, đang xin giờ…) để không cắt ngang — đóng xong là chạy lại.
    /// App to đang mở thì vẫn chạy lại và mở lại đúng mục.</summary>
    private DateTimeOffset? _thayBanMoiLuc, _hopGiuLuc;

    private void KiemBanMoi()
    {
        if (_exe == null || _dangChayLai) return;
        if (!_exe.DaCoBanMoi()) { _thayBanMoiLuc = null; return; }   // cập nhật hỏng trả exe cũ ⇒ lần chép sau tính lại thời gian chờ từ đầu
        var bay = DateTimeOffset.UtcNow;
        _thayBanMoiLuc ??= bay;
        // #777: hộp chặn / lớp mờ / hộp báo không giữ khay cũ (trước đây hộp kẹt làm khay bản cũ chạy mãi, bản vá khay không có hiệu lực);
        // hộp bé đang nhập dở được chờ tối đa ChayLaiKhay.ChoToiDa
        // hộp chặn đang gửi / chờ lời xin của bé giữ khay như hộp đang nhập (chạy lại giữa chừng là mất lời xin)
        var hop = Application.OpenForms.Cast<Form>().Where(f => f.Visible && !ReferenceEquals(f, _app))
            .Select(f => f is BlockedForm { DangChoBaMe: true } ? "BlockedForm:cho" : f.GetType().Name).ToList();
        if (ChayLaiKhay.CoHopGiu(hop)) _hopGiuLuc ??= bay; else _hopGiuLuc = null;
        var moc = _hopGiuLuc is { } h && h > _thayBanMoiLuc.Value ? h : _thayBanMoiLuc.Value;   // hộp vừa mở vẫn được chờ đủ ChoToiDa
        if (!ChayLaiKhay.Duoc(hop, bay - moc, _state.Locked)) return;
        ChayLai(AppDangHien ? _app!.Muc : null);
    }

    /// <summary>Bật bản mới (chờ khay này nhả khoá — Program «--chay-lai») rồi thoát. Không bật được ⇒ giữ khay cũ, trả false.</summary>
    private bool ChayLai(MucApp? moLai)
    {
        if (_exe == null || _dangChayLai) return false;
        try
        {
            var psi = new System.Diagnostics.ProcessStartInfo(_exe.Duong) { UseShellExecute = false };
            psi.ArgumentList.Add(Program.ThamSoChayLai);
            if (moLai is { } m) psi.ArgumentList.Add(m.ToString());
            System.Diagnostics.Process.Start(psi)?.Dispose();
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); return false; }
        _dangChayLai = true;
        _timer.Stop();
        _hvTimer.Stop();
        _ni.Visible = false;
        _ni.Dispose();
        ExitThread();
        return true;
    }

    private async Task TickAsync()
    {
        if (_polling) return;
        _polling = true;
        try
        {
            var fg = await Task.Run(UI.Foreground);   // mở tệp exe lấy tên ⇒ không trên luồng UI
            var tieuDe = UI.TieuDeTrinhDuyet(fg.Id);   // #771: tab đang xem (chỉ trình duyệt)
            var res = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.Foreground, AppId = fg.Id, AppName = fg.Name, TieuDe = tieuDe });
            if (!res.Ok || res.State == null)
            {
                // Dịch vụ không trả lời: chờ 2 lần liền (~6 giây) cho chắc rồi mới đổi biểu tượng + báo «Dịch vụ AiiGrow không chạy».
                // phiên đã biết KHÔNG phải của Con ⇒ giữ ẩn (dịch vụ khởi động lại không làm biểu tượng hiện ở phiên Ba Mẹ — review #75)
                // CHƯA biết phiên này của ai (dịch vụ chưa trả lời lần nào — máy vừa khởi động, Ba Mẹ đăng nhập trước khi dịch vụ lên) ⇒ chờ ~2 phút
                // mới hiện biểu tượng lỗi, không nháy biểu tượng đỏ ở phiên Ba Mẹ (BUG-007, review #75)
                if (++_pipeFail >= (_daBietPhien ? 2 : 40) && !_anPhienKhac) { Chao(false); SetKetNoi(KetNoiView.Chon(false, null), false); MoNeuDangCho(); }
                return;
            }
            _pipeFail = 0;
            _daBietPhien = true;
            _tabBao = AiiGrow.Core.TabDangXem.CoTrangChan(fg.Id) ? tieuDe : null;
            try { ApDungTrangThai(res.State); } finally { _tabBao = null; }
            if (_moLai is { } mo) { _moLai = null; if (!_anPhienKhac) OpenApp(mo, tuManKhoa: _state.Locked, tuDong: true); }   // khay vừa chạy lại lúc app đang mở ⇒ mở lại đúng mục
        }
        catch (Exception e)
        {
            System.Diagnostics.Debug.WriteLine(e);
        }
        finally
        {
            _polling = false;
            KiemBanMoi();   // cả khi dịch vụ không trả lời (dịch vụ đang khởi động lại sau cập nhật)
        }
    }

    private string? _beId;
    private string _nguoiDung = LoaiNguoiDung.Con;

    /// <summary>Áp trạng thái dịch vụ (lượt hỏi 3 giây, hoặc kết quả ngay sau khi bé vào / Ba Mẹ mở / đăng xuất).</summary>
    private void ApDungTrangThai(TrayState st)
    {
        try
        {
            if (!st.PhienCon) { _choMo = false; AnVoiPhienKhac(); _ = KiemQuanTriTrongAsync(); return; }
            DongNhacQuanTri();
            HienLaiNeuDaAn();
            Chao(true);
            _boGo.Xet(st);   // #1406
            _state = st;
            _at = DateTimeOffset.Now;
            DoiNguoi();
            if (_baMeDoi.Thay(st.BaMeDoiRev)) _ = HocVienTickAsync(ngay: true);   // #996: Ba Mẹ vừa đổi gì đó ⇒ hộp quà / huỷ quà tới trong vài giây
            HandleBaMe();
            SetKetNoi(KetNoiView.Chon(true, _state), true);
            if (_state.MoCoi && !_warnedMoCoi)
            {
                _warnedMoCoi = true;
                Toast(10000, "AiiGrow không chặn nữa", MoCoi.CauKhay, ToolTipIcon.Info, MucApp.HomNay);
            }
            HandleWeb();
            HandleLock();
            _hoiNhiemVu.Xet(_state);   // #1136: sau màn khoá — màn hỏi nằm trên cùng (chỉ nhắc, không đổi khoá)
            if (_ketQua is { IsDisposed: false } hopKq && _state.So is { } soKhay) hopKq.CapNhatSao(soKhay.Sao);   // #903: «Còn N sao» của hộp đang mở theo bộ số mới
            DongHopKhiMoHet();
            GiuHopApp();
            HandleBlocked();
            HandleTrangChan();
            HandleWarnings();
            BaoBeDoiTrangThaiXet();
            ChayHangChoSauXin();   // #996: hộp đã chờ (sau hộp Xin thêm / máy khoá) hiện khi được
            _ = TheoDoiVayAsync();
            _ = TheoDoiXinAppWebAsync();
            _ = XetTinChoQuyenAsync();
            HandleXinBo();
            MoNeuDangCho();
        }
        catch (Exception e)
        {
            System.Diagnostics.Debug.WriteLine(e);
        }
    }

    /// <summary>06/11 (L13): bé khác vào máy / đăng xuất ⇒ tin, nhiệm vụ, sao của bé trước không còn hiện (app to tải lại cho bé mới).</summary>
    private void DoiNguoi()
    {
        var id = _state.NguoiDung == LoaiNguoiDung.Con ? _state.BeId : null;
        var doi = id != _beId || _state.NguoiDung != _nguoiDung;
        _doiBeItem.Visible = _state.NguoiDung == LoaiNguoiDung.Con && _state.Paired;
        _khoaLaiItem.Visible = _state.NguoiDung == LoaiNguoiDung.BaMe;
        if (!doi) return;
        var lanDau = _nguoiDung == LoaiNguoiDung.Con && _beId == null;
        _beId = id;
        _nguoiDung = _state.NguoiDung;
        if (lanDau && id == null && _state.NguoiDung == LoaiNguoiDung.Con) return;
        _tin.DatLai();
        _tinMoi = 0;
        if (_app is { IsDisposed: false }) { _app.Hide(); _app.Dispose(); }
        _app = null;
        if (_ketQua is { IsDisposed: false }) _ketQua.DongLang();
        _tinChoQuyen.Clear(); _tinDaCoQuyen.Clear(); _tinBoHop.Clear(); _daBaoCho.Clear();   // #1412: tin của bé trước
        _kqChoXin.Bo();   // #996: hộp báo đang chờ của bé trước không hiện cho bé sau
        if (_hopHuy is { IsDisposed: false } hh) { _hopHuy = null; hh.Close(); }
        _huyChuaDoc.Clear();
        _huyChoXin.Clear();
        _xinTrang.Clear();   // #1479: lời xin của bé trước
        _nhipTrang.RoiTrang();
        _nhipVe.DatLai(); _trangVe.Clear(); _manSong.Quen(); _songLuc = DateTimeOffset.MinValue;   // #1487: vé của bé trước hết tác dụng
        if (_thoat is { IsDisposed: false }) _thoat.Close();   // «Cần mã của Ba Mẹ» của bé trước
        if (_nhac is { IsDisposed: false }) _nhac.Close();
        DongHetSao();
        if (_vayCho != null && id != null && _vayBeId != id) _vayCho = null;   // #686: bé KHÁC vào máy ⇒ bỏ; chưa ai / Ba Mẹ ⇒ giữ (khay vừa chạy lại)
        _phutTruoc = null; _daBaoHetSao = false;
        _warned5 = false;
        if (id != null) _ = HocVienTickAsync();
    }

    // #863: thẻ nhắc tài khoản quản trị chưa có mật khẩu — chỉ trong phiên KHÔNG phải của bé, dịch vụ chỉ trả cho phiên tài khoản quản trị
    private readonly NhacQuanTri _nhacQt = new();
    private NhacQuanTriForm? _nhacQtForm;
    private DateTimeOffset _nhacQtHoiLuc = DateTimeOffset.MinValue;
    private bool _nhacQtDangHoi;

    private async Task KiemQuanTriTrongAsync()
    {
        var now = DateTimeOffset.Now;
        if (_nhacQtDangHoi || _dangChayLai || (now - _nhacQtHoiLuc).Duration() < NhacQuanTriView.NhipHoi) return;
        // phân loại phiên dựa trên danh sách tài khoản có thể cũ vài phút (cài một chạm: bé vừa bị gỡ quyền quản trị) ⇒ chỉ hỏi khi phiên đã «không phải của bé» đủ lâu
        if ((now - _anPhienKhacTu).Duration() < NhacQuanTriView.ChoPhienOn) return;
        _nhacQtDangHoi = true;
        _nhacQtHoiLuc = now;
        try
        {
            var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.QuanTriTrong });
            if (!_anPhienKhac || _dangChayLai) return;   // phiên vừa được nhận là của bé / khay đang chạy lại bản mới ⇒ không hiện
            var truoc = _nhacQt.GhiHoan();
            var hien = _nhacQt.Xet(NhacQuanTriView.Doc(r), DateTimeOffset.Now);
            if (_nhacQt.GhiHoan() != truoc) LuuHoanQt();
            if (!hien) { DongNhacQuanTri(); return; }
            if (_nhacQtForm is { IsDisposed: false } cu)
            {
                if (NhacQuanTri.CungDanhSach(cu.Ten, _nhacQt.Ten)) return;
                cu.DongLang();   // danh sách đổi ⇒ dựng lại thẻ với tên mới
            }
            var f = new NhacQuanTriForm(_nhacQt.Ten);
            f.BaMeDong += () => { _nhacQt.Hoan(DateTimeOffset.Now); LuuHoanQt(); };
            f.FormClosed += (_, _) => { if (_nhacQtForm == f) _nhacQtForm = null; f.Dispose(); };
            _nhacQtForm = f;
            f.Show();
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        finally { _nhacQtDangHoi = false; }
    }

    private static string TepHoanQt => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AiiGrow", "nhac-quan-tri.json");

    private void LuuHoanQt()
    {
        try
        {
            var j = _nhacQt.GhiHoan();
            if (j != null) { Directory.CreateDirectory(Path.GetDirectoryName(TepHoanQt)!); File.WriteAllText(TepHoanQt, j); }
            else if (File.Exists(TepHoanQt)) File.Delete(TepHoanQt);
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    private void DongNhacQuanTri()
    {
        if (_nhacQtForm is { IsDisposed: false } f) { _nhacQtForm = null; f.DongLang(); }
    }

    private BaMeDungForm? _baMeForm;
    private BaMeVienForm? _baMeVien;
    private bool _baMeAn;

    /// <summary>«Ba Mẹ đang dùng máy» (con-ngay-thuong 07): hộp nổi góc phải dưới + viên trên đầu màn hình; hết hạn / Khoá lại ⇒ đóng.</summary>
    private void HandleBaMe()
    {
        if (_state.NguoiDung == LoaiNguoiDung.BaMe && _state.BaMeDen is { } den && !_state.MoCoi)
        {
            if (_baMeVien is not { IsDisposed: false }) { _baMeVien = new BaMeVienForm(); _baMeVien.Show(); }
            if (!_baMeAn)
            {
                if (_baMeForm is not { IsDisposed: false })
                {
                    _baMeForm = new BaMeDungForm();
                    _baMeForm.KhoaLai += () => _ = RoiMayAsync(khoaLai: true);
                    _baMeForm.FormClosing += (_, e) => { if (e.CloseReason == CloseReason.UserClosing) _baMeAn = true; };
                    _baMeForm.Show();
                }
                _baMeForm.Den(den);
            }
            return;
        }
        // Close() bằng mã cũng báo UserClosing ⇒ đóng TRƯỚC rồi mới xoá cờ «Ba Mẹ đã thu nhỏ» (lần Ba Mẹ mở máy sau hộp hiện lại)
        if (_baMeForm is { IsDisposed: false }) { _baMeForm.Close(); _baMeForm.Dispose(); }
        _baMeForm = null;
        _baMeAn = false;
        if (_baMeVien is { IsDisposed: false }) { _baMeVien.Close(); _baMeVien.Dispose(); }
        _baMeVien = null;
    }

    /// <summary>«Đổi người / Đăng xuất» (thanh bên app, menu khay) — hộp xác nhận con-ngay-thuong 08.</summary>
    private async void MoDoiBe()
    {
        try
        {
            bool? chon;
            using (var h = new DoiBeHop(_state.BeTen ?? _state.ChildName, _state.MayRieng, _state.MoHet ? null : _state.Sao))
            {
                if (_app is { IsDisposed: false, Visible: true }) h.ShowDialog(_app); else h.ShowDialog();
                chon = h.Chon;
            }
            if (chon == null) return;
            await RoiMayAsync(khoaLai: false);
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    /// <summary>«Ba Mẹ nhập mã» từ app của Con (con-ngay-thuong 06) ⇒ #1095: mã đúng thì đăng xuất.</summary>
    private void MoBaMeMa()
    {
        using var h = new BaMeMaHop();
        if (_app is { IsDisposed: false, Visible: true }) h.ShowDialog(_app); else h.ShowDialog();
        if (h.KetQua?.State is { } st) ApDungTrangThai(st);
    }

    /// <summary>Đăng xuất (bé) / Khoá lại (Ba Mẹ) ⇒ máy về «Ai đang dùng máy?».</summary>
    private async Task RoiMayAsync(bool khoaLai)
    {
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = khoaLai ? PipeCmd.KhoaLai : PipeCmd.DangXuat });
        if (r.State != null) ApDungTrangThai(r.State);
        else if (!r.Ok) Toast(5000, "Chưa làm được", r.Error ?? "Con thử lại nhé.", ToolTipIcon.Warning, MucApp.HomNay);
    }

    /// <summary>Luật web trong hive của Con vừa đổi/gỡ (dịch vụ tăng WebRev): làm mới chính sách trình duyệt trong phiên này + nhắc mở lại trình duyệt nếu luật mới chưa áp.</summary>
    private void HandleWeb()
    {
        // dịch vụ khởi động lại ⇒ WebRev đếm lại từ 0: chỉ đồng bộ con số, không báo «luật đổi» giả (review #75)
        if (_webRev < 0 || _state.WebRev < _webRev) { _webRev = _state.WebRev; return; }
        if (_state.WebRev == _webRev) return;
        _webRev = _state.WebRev;
        UI.LamMoiChinhSachNguoiDung();
        // hết sao cũng làm luật web đổi: đã có màn «Hết sao rồi» ⇒ không báo thêm bóng này
        if (!_state.MoCoi && (_state.MoHet || _state.QuyConPhut is not <= 0))
            Toast(8000, "Luật web vừa đổi", "Nếu trang web chưa theo luật mới, con đóng rồi mở lại trình duyệt nhé.", ToolTipIcon.Info, MucApp.HomNay);
    }

    /// <summary>#822: hộp AiiGrow nhỏ báo bé một việc (dùng chung — #823 nối vào đây). Hộp cũ đóng trước (không chồng), không giành phím của game.</summary>
    /// <param name="nhom">#823: hộp việc Ba Mẹ vừa làm (<see cref="ChongLapBao.BaMeKhoa"/> / <see cref="ChongLapBao.BaMeMo"/>) ở 5 phút; hộp khác 30 giây.</param>
    internal void HienHopAiiGrow(string icon, string tieu, string phu, string? nhom = null, bool gop = false)
    {
        try
        {
            if (_hopBao is { IsDisposed: false } cu) { _hopBao = null; cu.Close(); cu.Dispose(); }
            var h = new HopThongBao(icon, tieu, phu, "Đã hiểu", khongCuopPhim: true, tuDongDong: nhom != null ? TimeSpan.FromMinutes(5) : null);
            h.FormClosed += (_, _) => { if (_hopBao == h) _hopBao = null; h.Dispose(); };
            _hopBao = h; _hopNhom = nhom; _hopGop = gop;
            h.Show();
        }
        catch (Exception e)
        {
            System.Diagnostics.Debug.WriteLine(e);
            Toast(6000, tieu, phu, ToolTipIcon.Info, MucApp.HomNay);
        }
    }

    private void BaoBeDoiTrangThaiXet()
    {
        // hộp «Ba Mẹ đã khoá / mở máy» còn mở mà máy đã đổi, hoặc người trên máy đã đổi (Ba Mẹ vào / bé khác) ⇒ đóng, không để chữ sai trên màn hình;
        // đổi người ⇒ chống lặp bắt đầu lại (việc của bé trước không chặn hộp của bé sau)
        var nguoi = _state.NguoiDung + "|" + _beId;
        var doiNguoi = nguoi != _nguoiHop;
        if (doiNguoi) { _nguoiHop = nguoi; _chongLap = new(); }
        if (_hopBao is { IsDisposed: false } hb && _hopNhom != null && (doiNguoi || _state.NguoiDung != LoaiNguoiDung.Con || BaoTuTin.HopDaSai(_hopNhom, _state, DateTimeOffset.Now)))
        { _hopBao = null; hb.Close(); hb.Dispose(); }
        if (_state.NguoiDung != LoaiNguoiDung.Con || _state.MoCoi) { _moc822 = null; return; }
        var nay = TrangThaiBaoBe.Tu(_state);
        // «hết giờ chơi» đã có màn «Hết sao / Nghỉ một chút» toàn màn hình ⇒ không chồng hộp thứ hai
        var bay = DateTimeOffset.Now;
        var baos = BaoBeDoiTrangThai.Xet(_moc822, nay).Where(b => !(_hetSao is { IsDisposed: false } && b.Icon == "dong_ho_cat")).Where(b => _chongLap.NenHien(b, bay)).ToList();
        _moc822 = BaoBeDoiTrangThai.GiuMoc(_moc822, nay);
        var nhom = baos.Select(b => b.Nhom).FirstOrDefault(n => n != null);   // #823: việc Ba Mẹ vừa làm ⇒ hộp ở lâu để bé kịp thấy
        if (baos.Count == 1) HienHopAiiGrow(baos[0].Icon, baos[0].Tieu, baos[0].Phu, nhom);
        else if (baos.Count > 1) HienHopAiiGrow(baos[0].Icon, baos[0].Tieu, baos[0].Phu + " " + string.Join(" ", baos.Skip(1).Select(b => b.Tieu + ": " + b.Phu)), nhom, gop: true);   // nhiều việc cùng lượt: một hộp, không bỏ việc nào
    }

    private void HandleLock()
    {
        if (_state.Locked)
        {
            DongHetSao();
            if (_lock == null || _lock.IsDisposed)
            {
                _lock = LockForm.Hien(_state, l =>
                {
                    _lock = l;   // gán TRƯỚC khi hiện (như cũ): Apply / hiện lỗi thì lượt mở khoá sau vẫn đóng được màn khoá này
                    l.Bam += XuLyNutKhoa;
                    l.DaVao += r =>
                    {
                        if (r.State != null) ApDungTrangThai(r.State);
                        if (r.Status == "can_dat_pin") Toast(8000, "Ba Mẹ chưa đặt PIN cho con", ManChonTenView.ChuaDatPin, ToolTipIcon.Info, MucApp.HomNay);
                    };
                });
            }
            else _lock.Apply(_state);
        }
        else if (_lock != null)
        {
            var khoa = _lock;
            _lock = null;
            _warned5 = false;
            // #1016: bé vừa ở màn khoá của khay (không gõ ở app nào) ⇒ mở như cũ. Thứ tự giữ nguyên: đóng màn khoá → bỏ TopMost app → xét MoKhoa → mở app.
            ChuyenMan.KhoaSangApp(khoa, () =>
            {
                if (_app is { IsDisposed: false } && GiuTrenCung.CanDatTopMost(_app.TopMost, false)) _app.TopMost = false;   // #1016: chỉ khi đổi (gán là kích hoạt)
                return _bat.MoKhoa(AppDangHien, UI.DangBanToanManHinh(), DateTimeOffset.Now);
            }, () => OpenApp(MucApp.NhiemVu, tuBat: true));
        }
    }

    private readonly HopChanLap _hopLap = new();
    private readonly NhipHopTrang _nhipTrang = new();
    /// <summary>Tiêu đề tab khay vừa báo dịch vụ, chỉ trong lượt hỏi 3 giây; null = tiền cảnh không phải trình duyệt / trạng thái tới từ lệnh khác.</summary>
    private string? _tabBao;
    private bool _dangChuyenTab;
    /// <summary>#1479: trang con đã xin lúc mất mạng (dịch vụ giữ, có mạng tự gửi). Lời xin đã tới Ba Mẹ nằm trong tệp <see cref="XinThemForm.TepXinCho"/>.</summary>
    private readonly HashSet<string> _xinTrang = new(StringComparer.OrdinalIgnoreCase);
    private DateTimeOffset _hetSaoDong = DateTimeOffset.MinValue;   // lúc màn «Hết sao rồi» vừa đóng

    /// <summary>#741, #1477–#1480: con đang ở trang không được mở ⇒ chuyển ĐÚNG tab đó sang trang chặn tiếng Việt và mở hộp đúng lý do.
    /// Loại trang do dịch vụ tính (<see cref="XetTrang"/>), nhịp hiện hộp / chuyển tab ở <see cref="NhipHopTrang"/>.</summary>
    private void HandleTrangChan()
    {
        if (!_state.Offline) _xinTrang.Clear();   // có mạng: dịch vụ đã gửi; bấm xin lại thì máy chủ gộp vào lời xin đang chờ
        if (_tabBao is not { Length: > 0 } tieuDe || _dangChuyenTab || _state.Locked || _state.MoCoi) return;
        _manSong.Nhan(tieuDe);
        if (TrangChanSong.La(tieuDe)) { TrangChanDangSong(tieuDe); return; }   // #1487
        if (_state.TrangChan is not { Length: > 0 } mien) { _nhipTrang.RoiTrang(); return; }
        var bay = DateTimeOffset.Now;
        var loai = _state.TrangChanLoai ?? TrangXet.MaChuaCo;
        var hetSao = HopTrangView.Chon(mien, loai) == HopTrang.HetSao;
        var hopApp = _blocked is { IsDisposed: false, LaHopWeb: false };   // hộp của app đang mở: không thay, để lượt sau
        var hopNay = _blocked is { IsDisposed: false, LaHopWeb: true } b && b.LaHopCua(mien) && b.LaHopHetSao == hetSao;
        var vuaHet = hetSao && _state.DangChoiTinhPhut && _phutTruoc is > 0 && _state.QuyConPhut is <= 0 && !_daBaoHetSao;
        var vuaBao = hetSao && (_hetSao is { IsDisposed: false } || (bay - _hetSaoDong).TotalSeconds < 30);   // vừa xem màn «Hết sao rồi» ⇒ chỉ chuyển tab, không báo lần hai
        var hien = !hopApp && _nhipTrang.NenHien(loai, mien, tieuDe, _state.TrangChanNguon == TrangXet.MaTrangAiiGrow, hopNay || vuaBao, bay);
        var url = _state.TrangChanUrl is { Length: > 0 } u && _nhipTrang.NenChuyen(tieuDe, bay) ? u : null;
        // #1487: trang chữ của AiiGrow (không vé / vé hết hạn / vừa đổi bé) cũng xin vé mới, không chỉ trang lỗi của trình duyệt
        var xinVe = !hopApp && (url != null || _state.TrangChanNguon == TrangXet.MaTrangAiiGrow) && _nhipVe.Nen(mien, loai, _state.Offline, hopNay, bay);
        if (!hien && !vuaHet && url == null && !xinVe) return;
        _dangChuyenTab = true;
        _ = ChuyenTabRoiHienAsync(mien, loai, url, xinVe, tieuDe, _state.TrangChanNguon == TrangXet.MaDangMo || !TrangChanVi.VanLaTrangChan(tieuDe, mien) ? tieuDe : null, vuaHet, hien);
    }

    /// <summary>Chuyển tab TRƯỚC, chờ phím tới trình duyệt rồi mới hiện hộp (hộp hiện trước thì nó nhận tiêu điểm, phím gõ địa chỉ rơi vào hộp).</summary>
    private async Task ChuyenTabRoiHienAsync(string mien, string loai, string? url, bool xinVe, string tieuDe, string? tieuDeDangMo, bool vuaHet, bool hien)
    {
        try
        {
            string? coVe = null;
            if (xinVe)
            {
                _nhipVe.DaXin(mien, DateTimeOffset.Now);
                var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.VeTrang, AppId = mien, Kind = loai });
                if (r.Ok && r.Data is { Length: > 0 } u) coVe = u;
            }
            var dich = (coVe ?? url) is { } d ? TrangChanVi.GiuWww(d, tieuDe, mien) : null;
            if (dich is { } toi && await Task.Run(() => UI.ChuyenTabChan(mien, toi, tieuDeDangMo)))
            {
                _nhipTrang.DaChuyen(mien);
                if (coVe != null && !vuaHet)   // vừa hết sao: màn «Hết sao rồi» hiện ngay, không chờ trang
                {
                    var song = await ChoTrangSongAsync(mien, toi, tieuDeDangMo);
                    if (song == true) { _nhipVe.Song(mien); _manSong.Mo(mien, loai); }
                    if (song == null) _nhipTrang.TrangSong();   // con quay lại mà trang chưa sống ⇒ tính là một lần vào mới
                    if (song != false) return;   // con xin ngay trên trang, hoặc đã sang cửa sổ khác ⇒ không hộp nổi
                    hien = true;
                }
                else await Task.Delay(500);
            }
            else if (xinVe && !vuaHet)   // xin vé mất tới 5 giây: con có thể đã sang trang khác nên tab không chuyển được
            {
                var td = await Task.Run(() => { var (id, _) = UI.Foreground(); return UI.TieuDeTrinhDuyet(id); });
                if (!TrangChanSong.CanHopNoi(td, mien, dich, tieuDeDangMo)) { _nhipTrang.TrangSong(); return; }
            }
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        finally { _dangChuyenTab = false; }
        try
        {
            if (_dangChayLai || _anPhienKhac || _state.Locked || _state.MoCoi || _state.MoHet) return;
            if (vuaHet) HandleSao(vuaHetWeb: true);   // màn «Hết sao rồi» toàn màn hình như app; không kèm hộp nhỏ
            else if (hien && _blocked is not { IsDisposed: false, LaHopWeb: false }) HienHopTrang(mien, loai);
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    // ------------------------------------------------------------------ #1487: con xin Ba Mẹ ngay trên trang chặn
    private readonly NhipVe _nhipVe = new();
    private readonly NhipMoApp _nhipMoApp = new();
    private readonly ManTrangSong _manSong = new();
    private bool _hopTrenTrang;   // có hộp nổi trang web lúc con đang xem trang có vé: gửi kèm để dịch vụ ghi nhật ký (nghiệm thu 1487.2c đọc)
    private readonly System.Windows.Forms.Timer _songTimer = new() { Interval = 500 };
    private bool _songDangDoc, _dangBaoTrang;
    private string? _choTrinhDuyet;   // trang luật đã mở mà trình duyệt chưa nhận: gửi kèm để dịch vụ ghi nhật ký
    private DateTimeOffset _songLuc = DateTimeOffset.MinValue;
    private HashSet<string> _trangVe = new(StringComparer.OrdinalIgnoreCase);   // các trang còn vé của bé đang dùng máy
    /// <summary>Con đang nhìn trang chặn có vé ⇒ câu trả lời của Ba Mẹ hiện ngay trên trang, khay không bật thêm hộp.</summary>
    private bool DangXemTrangSong => (DateTimeOffset.Now - _songLuc).Duration().TotalSeconds < 5;

    /// <summary>Tab vừa chuyển đã thành trang tự lo lời xin chưa: true = rồi; null = con đã sang app hoặc trang khác; false = 10 giây vẫn chưa mà con còn ở đó (mất mạng, vé bị từ chối…).</summary>
    private static async Task<bool?> ChoTrangSongAsync(string mien, string url, string? tieuDeDangMo)
    {
        string? td = null;
        for (var i = 0; i < 20; i++)
        {
            await Task.Delay(500);
            td = await Task.Run(() => { var (id, _) = UI.Foreground(); return TabDangXem.CoTrangChan(id) ? UI.TieuDeTrinhDuyet(id) : null; });
            if (td == null) return null;
            if (TrangChanSong.La(td)) return true;
        }
        return TrangChanSong.CanHopNoi(td, mien, url, tieuDeDangMo) ? false : null;
    }

    private void TrangChanDangSong(string tieuDe)
    {
        _songLuc = DateTimeOffset.Now;
        _nhipTrang.TrangSong();
        if (XetTrang.MienTrangAiiGrow(tieuDe) is { } mien) _nhipVe.Song(mien);
        foreach (var m in _trangVe) _nhipVe.Song(m);
        _hopTrenTrang |= Application.OpenForms.OfType<BlockedForm>().Any(f => f is { IsDisposed: false, Visible: true, LaHopWeb: true });
        // trang thay hộp nổi, kể cả hộp của trang trước (hộp theo trang con đang xem, #1480). Hộp này không có ô gõ chữ; hộp «Xin thêm …» có ô lý do thì không đụng
        if (_blocked is { IsDisposed: false, LaHopWeb: true } b) { try { b.Close(); } catch { } }
        MoAppTheoTrang(tieuDe);
        if (!_songTimer.Enabled) { _songTimer.Tick -= SongTick; _songTimer.Tick += SongTick; _songTimer.Start(); }
        _ = BaoTrangAsync();
    }

    /// <summary>Nút «Về AiiGrow», «Làm nhiệm vụ», «Nhắn Ba Mẹ» trên trang: đọc tiêu đề nửa giây một lần khi trang còn ở tiền cảnh, để bấm là app mở ngay.</summary>
    private async void SongTick(object? s, EventArgs e)
    {
        if (_songDangDoc) return;
        _songDangDoc = true;
        try
        {
            var td = await Task.Run(() => { var (id, _) = UI.Foreground(); return UI.TieuDeTrinhDuyet(id); });
            if (_dangChayLai || _anPhienKhac || !TrangChanSong.La(td)) { _songTimer.Stop(); return; }
            _songLuc = DateTimeOffset.Now;
            _manSong.Nhan(td);
            MoAppTheoTrang(td);
        }
        catch (Exception ex) { System.Diagnostics.Debug.WriteLine(ex); _songTimer.Stop(); }
        finally { _songDangDoc = false; }
    }

    private void MoAppTheoTrang(string tieuDe)
    {
        switch (_nhipMoApp.Nhan(tieuDe))
        {
            case LenhMoApp.App: OpenApp(MucApp.HomNay); break;
            case LenhMoApp.NhiemVu: OpenApp(MucApp.NhiemVu); break;
            case LenhMoApp.TinNhan: OpenApp(MucApp.TinNhan); break;
        }
    }

    /// <summary>Báo máy chủ trang nào trên máy đã mở, sau khi trình duyệt thật sự nhận luật mới (<see cref="QuyenMay"/>) ⇒ trang hiện nút «Vào».</summary>
    private async Task BaoTrangAsync()
    {
        if (_dangBaoTrang || _state.Offline) return;
        _dangBaoTrang = true;
        try
        {
            var be = _beId;
            var hop = _hopTrenTrang ? "co" : "khong";
            _hopTrenTrang = false;
            var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.MayTrang, TieuDe = _choTrinhDuyet, Kind = hop });
            if (r.Ok && r.Data is { Length: > 0 } cho)
            {
                var mo = new List<string>();
                _choTrinhDuyet = null;
                foreach (var m in cho.Split(','))
                {
                    var tt = await QuyenMay.XetAsync(m, XinThemChonView.KieuWeb);
                    if (tt == TinhTrangQuyen.Co) mo.Add(m); else _choTrinhDuyet = m + "=" + tt;
                }
                if (mo.Count > 0) r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.MayTrang, Note = string.Join(',', mo), Kind = hop });
            }
            if (r.Ok && be == _beId) _trangVe = new((r.Message ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries), StringComparer.OrdinalIgnoreCase);
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        finally { _dangBaoTrang = false; }
    }

    private void HienHopTrang(string mien, string loai)
    {
        var cho = LoiXinDangCho(mien);
        var hop = HopTrangView.Chon(mien, loai);
        if (hop == HopTrang.HetSao) { HienPopupHetSao(mien, XetTrang.Ten(mien), web: true); return; }
        if (ManChanView.WebDaCho(mien, _state.WebCho, _state.WebChan)) return;   // Ba Mẹ vừa cho trong lúc chuyển tab
        // con đang xin đúng trang này ở hộp «Xin thêm …» ⇒ đưa hộp đó lên, không mở hộp xin thứ hai
        if (_xinThem is { IsDisposed: false } dangXin && HopMotApp.Khoa(dangXin.Muc) == HopMotApp.Khoa(mien)) { dangXin.Activate(); return; }
        if (_blocked is { IsDisposed: false } cu) { try { cu.Close(); cu.Dispose(); } catch { } }   // con đã sang trang khác ⇒ hộp theo trang mới (#1480)
        var f = new BlockedForm(mien, mien, boiBaMe: true, _state.Offline, web: true, choId: cho?.Id, choLuc: cho?.Luc, daLuu: _state.Offline && _xinTrang.Contains(mien));
        _blocked = f;
        f.VeHomNay += () => OpenApp(MucApp.HomNay);
        f.NhanBaMe += () => OpenApp(MucApp.TinNhan);
        f.XinChoMang += () => _xinTrang.Add(mien);
        f.Show();
    }

    /// <summary>Lời xin mở <paramref name="mien"/> Ba Mẹ chưa trả lời: gửi từ hộp trang chặn, hoặc từ «Xin thêm app / web» (tệp khay theo dõi).</summary>
    private XinAppWebDangCho? LoiXinDangCho(string mien)
        => HopTrangView.LoiXinDangCho(XinAppWebCho.Doc(XinThemForm.TepXinCho, DateTimeOffset.Now), mien, _state.BeId);

    /// <summary>#777 / #741 / #857: mỗi lượt hỏi dịch vụ — hộp «chưa được thêm» (app / web) không còn đúng với trạng thái máy (Mở hết, tạm nghỉ chặn, khoá máy,
    /// về Giám sát, Ba Mẹ đã cho trang đó) ⇒ đóng cùng lớp mờ, không nằm lại trên màn hình (ManChanView.HopConHopLe).</summary>
    private void DongHopKhiMoHet()
    {
        if (_blocked is not { IsDisposed: false } b || !_state.Paired) return;   // dịch vụ chưa nạp cấu hình (vừa khởi động) ⇒ trạng thái mặc định, không xét
        if (b is { LaHopWeb: true, LaHopHetSao: true } && (_state.MoHet || _state.QuyConPhut is > 0)) { try { b.Close(); } catch { } return; }   // #1478: có sao lại ⇒ trang vào được
        if (ManChanView.HopConHopLe(b.LaHopDanhSach, b.LaHopWeb, b.Muc, b.DangChoBaMe, _state.Locked, _state.MoHet, _state.MoCoi, _state.CheDo, _state.WebCho, _state.WebChan)) return;
        try { b.Close(); } catch { }
    }

    private readonly Dictionary<IHopApp, TheoDoiHopApp> _theoDoiHop = new();

    /// <summary>#963 (Nghi 04/12): mỗi lượt hỏi dịch vụ — (1) mỗi app / trang chỉ MỘT hộp: hộp chặn, hộp «Xin thêm …» (kể cả hộp chọn của menu khay) và hộp
    /// kết quả của khay cùng app ⇒ giữ hộp mới nhất, đóng hộp cũ; (2) hộp đã sai trạng thái tự đóng: «đã thêm · Mở Paint» khi Ba Mẹ đã bỏ Paint,
    /// «chưa được thêm / chưa thêm» khi Ba Mẹ đã thêm app đó (luật ở <see cref="HopMotApp"/>).</summary>
    private void GiuHopApp()
    {
        if (!_state.Paired || _state.NguoiDung != LoaiNguoiDung.Con) return;   // dịch vụ chưa nạp cấu hình ⇒ danh sách rỗng mặc định, không xét
        var bay = DateTimeOffset.Now;
        var hop = Application.OpenForms.OfType<IHopApp>().Where(h => h is Form { IsDisposed: false, Visible: true } && h.MucHop != null).ToList();
        foreach (var cu in _theoDoiHop.Keys.Where(k => !hop.Contains(k)).ToList()) _theoDoiHop.Remove(cu);
        var khongChan = _state.MoHet || _state.MoCoi || !CheDoHieuLuc.LaChan(_state.CheDo);
        var dong = new List<IHopApp>();
        foreach (var h in hop)
        {
            TheoDoiHopApp t;
            _theoDoiHop[h] = t = HopMotApp.TheoDoi(_theoDoiHop.GetValueOrDefault(h), h.LoaiHop, h.MucHop, h.LucGanMuc, bay);
            var trong = HopMotApp.TrongDs(h.MucHop, h.WebHop, _state.AppDuocPhep, _state.AppTinhPhut, _state.WebCho, _state.WebChan);
            if (!HopMotApp.ConDung(h.LoaiHop, t, trong, khongChan, bay)) dong.Add(h);
        }
        dong.AddRange(HopMotApp.HopThua(hop.Where(h => !dong.Contains(h)).Select(h => (h, h.MucHop, h.LucGanMuc))));
        foreach (var h in dong)
        {
            _theoDoiHop.Remove(h);
            try { if (h is KetQuaHop k) k.DongLang(); else ((Form)h).Close(); } catch { }
        }
    }

    private void HandleBlocked()
    {
        if (_seenBlocked < 0) { _seenBlocked = _state.BlockedSeq; return; }
        if (_state.BlockedSeq == _seenBlocked || _state.Locked) return;
        _seenBlocked = _state.BlockedSeq;
        if (!ManChanView.CoHienBang(_state.BlockedAppId)) return;   // #642: tiến trình nền Windows / Xbox Game Bar — không bật bảng, không đóng bảng đang mở
        var id = _state.BlockedAppId;
        var homNay = DateOnly.FromDateTime(DateTime.Now);
        if (homNay != _ngayTuGui) { _ngayTuGui = homNay; _soTuGui = 0; }
        var daXin = id != null && !_state.BlockedDaDongY && (_daXin.Contains(id) || _soTuGui >= ManChanView.TuGuiToiDa);
        // 15/11: app «Tính phút» bị đóng vì HẾT SAO ⇒ popup «Hết sao rồi · Roblox sắp đóng» (them-zxuekzer), không phải «chưa có trong danh sách»;
        // màn «Hết sao rồi» toàn màn hình đang hiện (vừa hết sao lúc chơi) ⇒ không chồng thêm popup
        if (id != null && _state.QuyConPhut is <= 0 && _hetSao is { IsDisposed: false } && _state.AppTinhPhut.Contains(id, StringComparer.OrdinalIgnoreCase)) return;
        // #307: Con đang ở hộp «Xin thêm …» cho đúng app này ⇒ đưa hộp lên trước, không chồng màn chặn mới
        if (id != null && _xinThem is { IsDisposed: false } dangXin && string.Equals(dangXin.Muc, id.Trim(), StringComparison.OrdinalIgnoreCase)) { dangXin.Activate(); return; }
        // #741 (test 28/11): cùng app bị đóng lại mỗi nhịp ⇒ không dựng lại hộp / popup «Hết sao» đang mở hoặc vừa bị bé đóng (trước đây ✖ / Esc / Alt+F4 như không có tác dụng).
        if (id != null && !_hopLap.NenHien(id, _blocked is { IsDisposed: false } dang && dang.LaHopCua(id), DateTimeOffset.Now)) return;
        if (id != null && _state.QuyConPhut is <= 0 && !_state.MoHet && !MoCoHan.Dang(_state, DateTimeOffset.Now) && _state.AppTinhPhut.Contains(id, StringComparer.OrdinalIgnoreCase))
        {
            HienPopupHetSao(id, _state.BlockedAppName);
            return;
        }
        // một màn chặn tại một thời điểm: app bị đóng lặp lại (Con mở lại liên tục) không chồng nhiều cửa sổ
        if (_blocked is { IsDisposed: false }) { try { _blocked.Close(); _blocked.Dispose(); } catch { } }
        if (!_state.BlockedDaDongY && ManChanView.TuGui(id, _state.BlockedBoiBaMe, _state.Offline, daXin)) _soTuGui++;
        _blocked = new BlockedForm(id, _state.BlockedAppName, _state.BlockedBoiBaMe, _state.Offline, _state.AppDuocPhep, daXin: daXin, appTinhPhut: _state.AppTinhPhut, so: _state.SoHienThi,
            tenDuocPhep: TrayView.TenKhongTinh(_state), tenTinhPhut: TrayView.TenTinh(_state), daDongY: _state.BlockedDaDongY);
        _blocked.VeHomNay += () => OpenApp(MucApp.HomNay);
        _blocked.NhanBaMe += () => OpenApp(MucApp.TinNhan);
        _blocked.DaXin += x => _daXin.Add(x);
        // #307: mở hộp «Xin thêm …» SAU khi màn chặn đã đóng hẳn (không lồng trong Click của form vừa đóng)
        _blocked.XinThem += (m, t) => { var sc = SynchronizationContext.Current; if (sc != null) sc.Post(_ => OpenXinThem(m, t), null); else OpenXinThem(m, t); };
        _blocked.Show();
    }

    /// <summary>Popup «Hết sao rồi» / #302 «Nghỉ một chút» cho app «Tính phút» vừa bị đóng. Dựng theo trạng thái HIỆN TẠI; đóng popup cũ trước (không đè).
    /// #307 them-rgy15s87: hộp xin vay mở từ popup có «‹» quay lại — lúc đó xét lại: đã có sao / đang khoá / «Mở hết» ⇒ không hiện lại popup.</summary>
    private void HienPopupHetSao(string id, string? ten, bool web = false)
    {
        if (_state.Locked || _state.MoHet || _state.QuyConPhut is not <= 0) return;
        var gh = HetSaoView.PopGioiHan(_state.GioiHanLyDo, _state.GioiHanGio, _state.GioiHanCau, TrayView.FriendlyAppName(id, ten));
        if (_blocked is { IsDisposed: false } cu) { try { cu.Close(); cu.Dispose(); } catch { } }
        var f = gh is { } chu ? BlockedForm.GioiHan(id, ten, chu, web) : BlockedForm.HetSao(id, ten, web);
        _blocked = f;
        f.LamNhiemVu += () => OpenApp(MucApp.NhiemVu);
        f.XinVay += () => OpenXinVay(quayLaiHetSao: () => HienPopupHetSao(id, ten, web));
        f.Show();
    }

    /// <summary>16/11 (#307): «Xin thêm …» (them-bxw40sw9 → them-6tn8aozf → them-359v1pre / them-vkdikuo0).</summary>
    private XinThemForm? _xinThem;

    private void OpenXinThem(string muc, string ten)
    {
        if (_xinThem is { IsDisposed: false } cu)
        {
            // một hộp một lúc: cùng app ⇒ đưa lên; app khác ⇒ đóng hộp cũ (lời xin đã gửi vẫn được khay ghi nhớ) rồi mở cho app mới — không nuốt yêu cầu
            if (string.Equals(cu.Muc, muc.Trim(), StringComparison.OrdinalIgnoreCase)) { cu.Activate(); return; }
            cu.Close();
        }
        var f = new XinThemForm(muc, ten, _state.SoHienThi);
        GanXinThem(f);
        f.Show();
    }

    private void GanXinThem(XinThemForm f)
    {
        _xinThem = f;
        f.DaXin += x => _daXin.Add(x);
        f.FormClosed += (_, _) =>
        {
            var sau = f.Sau;
            if (_xinThem == f) _xinThem = null;
            f.Dispose();
            if (sau == XinThemForm.SauNhan) OpenApp(MucApp.TinNhan);
            else if (sau == XinThemForm.SauHomNay) OpenApp(MucApp.HomNay);
            ChayHangChoSauXin();   // #996
        };
    }

    private void HandleWarnings()
    {
        if (_state.Locked) return;
        // Lượt mở bằng mã offline sắp hết ⇒ báo trước 5 phút để Con lưu bài (hết lượt thì khoá cũ quay lại).
        if (_state.MoOfflineDen is { } den)
        {
            var con = (den - DateTimeOffset.Now).TotalSeconds;
            if (con > 330) _warnedMo5 = false;
            if (con <= 300 && con > 0 && !_warnedMo5)
            {
                _warnedMo5 = true;
                Toast(6000, "Còn 5 phút mở bằng mã", "Lưu bài đang làm nhé. Hết 5 phút máy khoá lại · sao của con vẫn giữ nguyên.", ToolTipIcon.Warning, MucApp.HomNay);
            }
        }
        if (!_dangChuyenTab) HandleSao();   // #1477: đang gõ địa chỉ vào tab hết sao ⇒ màn «Hết sao rồi» chờ xong mới hiện (hiện trước thì nó nhận phím)
    }

    /// <summary>15/11 sổ sao: nhắc «Còn 5 sao» (them-da3zy02w) → «Sắp hết sao rồi» đếm ngược khi còn ≤ 1 phút (cmt-khoa-het-gio-dem-nguoc) →
    /// «Hết sao rồi» (them-uqukvnas) khi vừa hết sao lúc đang chơi app «Tính phút». Không khoá máy; có sao lại / mở bằng mã / «Mở hết» ⇒ đóng màn.</summary>
    /// <param name="vuaHetWeb">#1478: vừa hết sao lúc đang xem web, tab đã được chuyển ⇒ hiện «Hết sao rồi».</param>
    private void HandleSao(bool vuaHetWeb = false)
    {
        var p = _state.MoHet || _state.MoOfflineDen != null || MoCoHan.Dang(_state, DateTimeOffset.Now) || _state.NguoiDung != LoaiNguoiDung.Con ? null : _state.QuyConPhut;
        var truoc = _phutTruoc;
        _phutTruoc = p;
        if (p is not double con) { DongHetSao(); return; }
        if (con > NhacSaoView.Moc + 0.5) _warned5 = false;
        if (con > 0) _daBaoHetSao = false;
        if (NhacSaoView.NenNhac(con, _state.DangChoiTinhPhut, _warned5))
        {
            _warned5 = true;
            try
            {
                if (_nhac is { IsDisposed: false }) _nhac.Close();
                _nhac = new NhacSaoForm(SaoView.Phut(con), _state.AppDangChoi, _state.So?.SaoBiGiu ?? 0);
                _nhac.LamNhiemVu += () => OpenApp(MucApp.NhiemVu);
                _nhac.XinVay += () => OpenXinVay();
                _nhac.FormClosed += (_, _) => { _nhac?.Dispose(); _nhac = null; };
                _nhac.Show();
            }
            catch { Toast(6000, NhacSaoView.Tieu(SaoView.Phut(con), _state.So?.SaoBiGiu ?? 0), NhacSaoView.Phu(_state.AppDangChoi, _state.So?.SaoBiGiu ?? 0), ToolTipIcon.Warning, MucApp.HomNay); }
        }
        var doiBe = TrayView.DangDungMayChung(_state);
        if (HetSaoView.DemNguoc(con, _state.DangChoiTinhPhut) && (_hetSao is { IsDisposed: false } || truoc is null or > 1))
        {
            var giay = (int)Math.Ceiling(con * 60);
            HienHetSao(_state.GioiHanChan ? HetSaoView.ForSapHetGio(giay, _state.AppDangChoi, _state.GioiHanChanLuot, TrayView.TenKhongTinh(_state), doiBe) : HetSaoView.For(giay, _state.AppDangChoi, TrayView.TenKhongTinh(_state), doiBe), giay);
            return;
        }
        var vuaHet = con <= 0 && !_daBaoHetSao && (_hetSao is { IsDisposed: false } || vuaHetWeb || (truoc is > 0 && _state.DangChoiTinhPhut));
        if (vuaHet)
        {
            _daBaoHetSao = true;
            // #302: khoá vì giới hạn ngày / đang nghỉ (còn sao) ⇒ «Nghỉ một chút · chơi tiếp lúc HH:MM» / «Hôm nay chơi đủ rồi», không «Hết sao rồi»
            var m = HetSaoView.ForGioiHan(_state.GioiHanLyDo, _state.GioiHanGio, _state.GioiHanCau, TrayView.TenKhongTinh(_state), doiBe)
                ?? (_state.Offline ? ManKhoaView.For(null, _state.ChildName, offline: true, hetSao: true) : HetSaoView.For(null, null, TrayView.TenKhongTinh(_state), doiBe));
            HienHetSao(m, null);
            return;
        }
        if (con > 0 && _hetSao is { IsDisposed: false }) DongHetSao();
    }

    private void HienHetSao(ManKhoa m, int? giay)
    {
        if (_lock is { IsDisposed: false }) return;
        if (_hetSao is not { IsDisposed: false })
        {
            var f = new LockForm(chiBao: true);
            f.Bam += XuLyNutKhoa;
            f.FormClosed += (_, _) => { if (_hetSao == f) _hetSao = null; _hetSaoDong = DateTimeOffset.Now; };   // Esc / «Làm nhiệm vụ» ⇒ không bật lại tới lần hết sao sau
            _hetSao = f;
            // #1210: dựng thẻ trong lúc màn còn che (FormMuot.HienSan) — không còn khung nền trống trước khi thẻ hiện
            f.HienSan(() => f.ApHetSao(m, _state.ChildName, giay, _state.OfflineSince, dangDung: TrayView.DangDungMayChung(_state)));
            return;
        }
        _hetSao.ApHetSao(m, _state.ChildName, giay, _state.OfflineSince, dangDung: TrayView.DangDungMayChung(_state));
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { _tuDangXuat?.Dispose(); _hoiNhiemVu?.Dispose(); _timer.Dispose(); _hvTimer.Dispose(); _app?.Dispose(); _baMeForm?.Dispose(); _baMeVien?.Dispose(); _nhacQtForm?.Dispose(); _ni.Visible = false; _ni.Dispose(); }
        base.Dispose(disposing);
    }
}
