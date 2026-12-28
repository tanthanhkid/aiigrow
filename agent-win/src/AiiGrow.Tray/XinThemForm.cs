using System.Text.Json;
using AiiGrow.ClayUi;
using AiiGrow.Core;

namespace AiiGrow.Tray;

/// <summary>
/// «Xin thêm YouTube» theo Bàn con-xin (16/11, #307): them-bxw40sw9 (hai chip nhóm Ba Mẹ sẽ chọn + ô «Nhắn Ba Mẹ» + «Xin Ba Mẹ thêm YouTube»)
/// → them-6tn8aozf «Đã gửi Ba Mẹ! · Con xin thêm YouTube · Đang chờ Ba Mẹ» → them-359v1pre «Mẹ Lan đã thêm! · YouTube · Tính phút · 18 sao = 18 phút»
/// / them-vkdikuo0 «Ba Mẹ chưa thêm YouTube». Mở từ màn «… chưa được thêm» (them-vc4dmaei, nút «Xin Ba Mẹ thêm …»).
/// Gửi qua dịch vụ (PipeCmd.XinDuyet, như BlockedForm) — máy chủ xếp nhóm khi Ba Mẹ duyệt; mất mạng ⇒ lưu, có mạng tự gửi.
/// #422: chế độ CHỌN (chưa có mục — mở từ nút «Xin thêm app / web» ở Hôm nay / menu khay / «Xin lại»): hai thẻ «App trên máy» (lưới app đã cài, them-c0sycsos)
/// / «Trang web» (ô địa chỉ, them-u94tbp3x); gửi kèm kieu app | web, rồi dùng lại đúng các màn kết quả bên dưới.
/// </summary>
internal sealed class XinThemForm : HopKhayCoBan, IHopApp
{
    public const string SauNhan = "nhan", SauHomNay = "hom_nay";

    private string _muc;
    private string _ten;
    private bool _web;
    /// <summary>#741: hộp một mục mở từ «Xin lại» của khay — loại đã biết (app / web) gửi kèm lời xin; null = máy chủ tự đoán như màn chặn.</summary>
    private readonly string? _kieuBiet;
    private readonly BoSo? _so;   // #903: bộ số — mọi câu «còn N sao …» lấy từ đây
    private readonly TextBox _note = new() { Font = UI.F(11f), MaxLength = XinMoView.LoiNhanToiDa, ForeColor = UI.Ink, PlaceholderText = XinThemView.GoiYNhan };
    // ---- #422 chế độ chọn
    /// <summary>true = hộp «Xin thêm app / web» (Con tự chọn app / gõ web); false = hộp «Xin thêm YouTube» cho một mục có sẵn.</summary>
    private readonly bool _chon;
    private bool _theWeb;
    /// <summary>#1019: thẻ «Tệp trên máy» (khi true thì <see cref="_theWeb"/> = false).</summary>
    private bool _theTep;
    /// <summary>#1019: đường dẫn tệp .html bé đã chọn ở thẻ tệp.</summary>
    private string? _tepChon;
    /// <summary>#1019: lời xin đang hiện là tệp (màn kết quả nói «cho mở tệp», nút mở mở đúng tệp).</summary>
    private bool _tep;
    /// <summary>#1019: câu báo khi vừa chuyển từ thẻ web sang thẻ tệp (dán «file:…»).</summary>
    private string? _baoTep;
    private AppTrenMay? _appChon;
    /// <summary>Mục điền sẵn ở thẻ app («Xin lại» từ màn «Ba Mẹ chưa thêm …») — chọn khi danh sách app về.</summary>
    private string? _appDienSan;
    private bool _dangChon;
    private Button? _gui;
    private readonly TextBox _diaChi = new() { Font = UI.F(12f), MaxLength = XinMoView.MucToiDa, ForeColor = UI.Ink, PlaceholderText = "scratch.mit.edu" };
    /// <summary>#1124: ô «Tìm app trên máy» phía trên lưới — lọc lưới theo tên khi gõ (chờ một nhịp ngắn, máy có hàng trăm app).</summary>
    private readonly TextBox _timApp = new() { Font = UI.F(12f), MaxLength = 60, ForeColor = UI.Ink, PlaceholderText = XinThemChonView.GoiYTimApp };
    private readonly System.Windows.Forms.Timer _timTre = new() { Interval = 200 };
    /// <summary>Chuỗi tìm của lưới đang giữ trong <see cref="_khungLuoi"/>.</summary>
    private string _timDaVe = "";
    /// <summary>Control đang đứng chỗ lưới trong Flow (lưới thật hoặc nhãn «Đang đọc / Không thấy …») — ô tìm đổi thì thay đúng chỗ này.</summary>
    private Control? _choLuoi;
    /// <summary>#1124: đang hỏi máy chủ kết quả lời xin (poll) — tách khỏi <see cref="_busy"/> (đang gửi): trước đây poll đặt _busy ⇒ gõ địa chỉ đúng lúc poll
    /// thì nút «Xin Ba Mẹ mở trang này» tắt và không bật lại tới khi đổi thẻ.</summary>
    private bool _dangHoi;
    /// <summary>Tăng mỗi lần màn đổi (<see cref="Xoa"/>) hoặc bắt đầu gửi — poll đang bay mà thế hệ đổi thì bỏ kết quả (lượt tick sau hỏi lại theo màn mới).</summary>
    private int _theHe;
    /// <summary>Danh sách app lần đọc gần nhất (dùng lại khi mở hộp lần sau, trong lúc hỏi dịch vụ). null = chưa đọc được lần nào.</summary>
    private static List<AppTrenMay>? _dsApp;
    private bool _daTaiApp;
    /// <summary>Lưới app dựng một lần, giữ qua các lần vẽ lại (đổi thẻ, quay lại từ «Đã gửi») — máy có hàng trăm app; danh sách đổi thì dựng lại.</summary>
    private Control? _khungLuoi;
    /// <summary>Dịch vụ chưa quét xong (vừa khởi động / chưa ghép) ⇒ hỏi lại mỗi 10 giây khi hộp còn mở.</summary>
    private readonly System.Windows.Forms.Timer _taiLai = new() { Interval = 10_000 };
    private readonly System.Windows.Forms.Timer _poll = new() { Interval = 3000 };
    /// <summary>#686: máy chủ báo lời xin không còn 5 lần liền ⇒ thôi chờ (mất mạng / 5xx không tính).</summary>
    private readonly DemLoiHoi _pollLoi = new(5);
    private string? _id;
    /// <summary>Đã gửi lời xin (máy chủ nhận / đang chờ) — chặn gửi trùng kể cả khi máy chủ không trả id.</summary>
    private bool _daGui;
    private bool _busy;
    private Label? _msg;

    /// <summary>Tên app đang xin (đã giải) — khay chỉ chặn popup kết quả của đúng lời xin này.</summary>
    public string Ten => _ten;

    /// <summary>Mục đang xin (exe / tên miền) — khay không mở thêm màn chặn cho đúng mục này khi hộp đang mở.</summary>
    public string Muc => _muc;

    /// <summary>#422: hộp «Xin thêm app / web» (Con tự chọn) — khác hộp xin một mục có sẵn từ màn chặn.</summary>
    public bool LaHopChon => _chon;

    // #963: mỗi app một hộp — hộp chọn đang ở lưới chọn (bé đang chọn app / gõ trang) không gắn app nào
    private LoaiHopApp _loaiHop = LoaiHopApp.Chan;
    private DateTimeOffset _lucGanMuc = DateTimeOffset.Now;
    public string? MucHop => _dangChon || _muc.Length == 0 ? null : _muc;
    public bool WebHop => _web;
    public LoaiHopApp LoaiHop => _loaiHop;
    public DateTimeOffset LucGanMuc => _lucGanMuc;

    /// <summary>Con muốn đi đâu sau khi đóng hộp (null = về chỗ cũ): <see cref="SauNhan"/> | <see cref="SauHomNay"/>.</summary>
    public string? Sau { get; private set; }
    /// <summary>Đã gửi được lời xin (mục) — khay ghi nhớ để không tự gửi lặp.</summary>
    public event Action<string>? DaXin;

    public XinThemForm(string muc, string? ten, double? phutCon) : this(muc, ten, BoSoSao.TuPhut(phutCon)) { }

    /// <param name="web">#741: loại đã biết (null = đoán theo dạng mục) — «Xin lại» gửi lại đúng loại lời xin cũ (mã gói Store «microsoft.minecraftuwp» có dấu chấm nhưng là app).</param>
    public XinThemForm(string muc, string? ten, BoSo? so, bool? web = null) : base(XinThemView.TieuDeCuaSo, UI.Px(380))
    {
        _muc = muc.Trim();
        _ten = TrayView.FriendlyAppName(muc, ten);
        _web = web ?? BlockedForm.LaTrangWeb(_muc);
        if (web is { } w) _kieuBiet = w ? XinThemChonView.KieuWeb : XinThemChonView.KieuApp;
        _so = so;
        _poll.Tick += async (_, _) => await PollAsync();
        FormClosed += (_, _) => DonDep();
        VeXin();
    }

    /// <summary>#422 «Xin thêm app / web» (them-c0sycsos / them-u94tbp3x). <paramref name="web"/> + <paramref name="muc"/>: «Xin lại» điền sẵn trang / app vừa xin.</summary>
    public XinThemForm(double? phutCon, bool web = false, string? muc = null) : this(BoSoSao.TuPhut(phutCon), web, muc) { }

    public XinThemForm(BoSo? so, bool web = false, string? muc = null) : base(XinThemChonView.TieuDeCuaSo, UI.Px(420))
    {
        _chon = true;
        _muc = ""; _ten = "";
        _so = so;
        _theWeb = web;
        if (!string.IsNullOrWhiteSpace(muc)) { if (web) _diaChi.Text = muc.Trim(); else _appDienSan = muc.Trim(); }
        _diaChi.TextChanged += (_, _) => { if (!DoiSangTep()) CapNhatNut(); };
        _diaChi.KeyDown += async (_, e) => { if (e.KeyCode == Keys.Enter && _gui is { Enabled: true } g) { e.SuppressKeyPress = true; await GuiAsync(g); } };
        _timApp.TextChanged += (_, _) => { _timTre.Stop(); _timTre.Start(); };
        _timTre.Tick += (_, _) => { _timTre.Stop(); LocLuoi(); };
        _poll.Tick += async (_, _) => await PollAsync();
        FormClosed += (_, _) => DonDep();
        Shown += async (_, _) => await TaiAppAsync();
        _taiLai.Tick += async (_, _) => { _taiLai.Stop(); await TaiAppAsync(); };
        VeXin();
    }

    /// <summary>#996: Esc đóng hộp (như nút ✕) — lời xin đã gửi vẫn được khay theo dõi (<see cref="DonDep"/>).</summary>
    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    {
        if (keyData == Keys.Escape) { Close(); return true; }
        return base.ProcessCmdKey(ref msg, keyData);
    }

    /// <summary>#996: mở hộp là bàn phím vào hộp ngay — hộp mở từ menu khay / bóng báo / sau một lần app Con dựng lại có thể hiện mà chưa được kích hoạt.</summary>
    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        if (!ReferenceEquals(ActiveForm, this)) Activate();   // hộp chỉ mở khi Con bấm (nút / menu khay / hộp chặn)
        FocusHop.ChonLai(this, ManNhap);
    }

    /// <summary>#996: màn nhập lời xin (một mục / hộp chọn) — xem <see cref="HopKhayCoBan.ManNhap"/>.</summary>
    private bool _manNhap;
    protected override bool ManNhap => _manNhap;

    private void DonDep()
    {
        if (_idLuu != null) DangTheoDoi.Remove(_idLuu);   // đóng hộp khi còn chờ: tệp giữ, khay tự hỏi tiếp (#727)
        _poll.Dispose();
        _taiLai.Dispose();
        _timTre.Dispose();
        BoLuoi();
        if (_note.Parent == null) _note.Dispose();
        if (_diaChi.Parent == null) _diaChi.Dispose();
        if (_timApp.Parent == null) _timApp.Dispose();
    }

    private void Xoa()
    {
        NhaPhim();   // #1016
        _theHe++;
        _note.Parent?.Controls.Remove(_note);
        _diaChi.Parent?.Controls.Remove(_diaChi);
        _timApp.Parent?.Controls.Remove(_timApp);
        _khungLuoi?.Parent?.Controls.Remove(_khungLuoi);
        _choLuoi = null;
        _gui = null;
        _dangChon = false;
        _manNhap = false;
        XoaHet();
    }

    /// <summary>them-bxw40sw9 (một mục có sẵn) / #422 them-c0sycsos · them-u94tbp3x (chế độ chọn).</summary>
    internal void VeXin()
    {
        if (_chon) { VeChon(); return; }
        _poll.Stop();
        _loaiHop = _daGui ? LoaiHopApp.Cho : LoaiHopApp.Chan;
        Xoa();
        _manNhap = true;
        Text = XinThemView.TieuDeCuaSo;
        var dau = KhoiCon.Hang();
        dau.Margin = new Padding(0, 0, 0, UI.Px(10));
        var dong = KhoiXin.NutTron("✕", Close);   // Bàn: ✕ → Hôm nay (đóng hộp)
        dau.Controls.Add(dong);
        var v = KhoiApp.Vien(_web ? "web" : "game", 52);
        dau.Controls.Add(v);
        var cot = KhoiCon.Cot();
        var r = W - dong.Width - dong.Margin.Horizontal - v.Width - v.Margin.Horizontal;
        var t = UI.Text(XinThemView.Tieu(_ten), 15f, true, UI.Ink, r); t.Margin = new Padding(0, 0, 0, UI.Px(2));
        var p = UI.Text(XinThemView.Phu(_ten), 9.75f, false, UI.Muted, r); p.Margin = Padding.Empty;
        cot.Controls.Add(t); cot.Controls.Add(p);
        cot.Margin = new Padding(0, Math.Max(0, (v.Height - cot.PreferredSize.Height) / 2), 0, 0);
        dau.Controls.Add(cot);
        Flow.Controls.Add(dau);
        var nhan = UI.Text(XinThemView.BaMeChonNhom, 10.5f, true, Clay.Chu2, W); nhan.Margin = new Padding(0, 0, 0, UI.Px(6));
        Flow.Controls.Add(nhan);
        var thongTin = UI.Text(XinThemView.NhomThongTin, 9.75f, false, UI.Muted, W); thongTin.Margin = new Padding(0, 0, 0, UI.Px(8));
        Flow.Controls.Add(thongTin);
        Flow.Controls.Add(ONhapClay.Boc(_note, W));
        var gui = KhoiCon.Nut(XinThemView.Nut(_ten), true, W, "tin");
        gui.Click += async (_, _) => await GuiAsync(gui);
        _gui = gui;
        // quay lại từ «Đã gửi» khi lời xin còn chờ ⇒ không cho gửi trùng
        if (_daGui) { gui.Enabled = false; gui.Text = XinThemView.DangCho; }
        Flow.Controls.Add(gui);
        _msg = UI.Text("", 10f, true, UI.Error, W);
        Flow.Controls.Add(_msg);
        Xong();
    }

    /// <param name="mucVuaXin">#741 «Xin lại»: gửi lại đúng mục vừa được trả lời (<c>_muc</c> / <c>_web</c>), không đọc lại thẻ / lưới của hộp chọn.</param>
    private async Task GuiAsync(Button b, bool mucVuaXin = false)
    {
        if (_busy) return;
        string? kieu = null;
        var (mucCu, tenCu, webCu, tepCu) = (_muc, _ten, _web, _tep);
        if (_chon && mucVuaXin) kieu = _tep ? XinThemChonView.KieuTep : _web ? XinThemChonView.KieuWeb : XinThemChonView.KieuApp;
        else if (_chon)
        {
            // #422: lấy mục theo thẻ đang chọn; web kiểm cơ bản tại máy (có dấu chấm, không khoảng trắng) trước khi gửi
            if (_theTep)
            {
                // #1019: URL file:/// chuẩn của tệp đã chọn — dịch vụ tự băm + dựng lại URL từ đường dẫn
                if (_tepChon is not { } tp || XinTepView.Url(tp) is not { } url) { if (_msg != null) { _msg.ForeColor = UI.Error; _msg.Text = XinTepView.SaiDuoi; } return; }
                (_muc, _ten, _web, _tep, kieu) = (url, XinTepView.Ten(tp), false, true, XinThemChonView.KieuTep);
                if (!string.Equals(_muc, mucCu, StringComparison.Ordinal)) _lucGanMuc = DateTimeOffset.Now;
            }
            else if (_theWeb)
            {
                var web = XinThemChonView.ChuanWeb(_diaChi.Text);
                if (web == null) { if (_msg != null) { _msg.ForeColor = UI.Error; _msg.Text = XinThemChonView.WebSai; } return; }
                (_muc, _ten, _web, _tep, kieu) = (web, web, true, false, XinThemChonView.KieuWeb);
                if (!string.Equals(_muc, mucCu, StringComparison.OrdinalIgnoreCase)) _lucGanMuc = DateTimeOffset.Now;
            }
            else
            {
                if (_appChon is not { } a) return;
                (_muc, _ten, _web, _tep, kieu) = (a.Muc, a.Ten, false, false, XinThemChonView.KieuApp);
                if (!string.Equals(_muc, mucCu, StringComparison.OrdinalIgnoreCase)) _lucGanMuc = DateTimeOffset.Now;
            }
        }
        else kieu = _kieuBiet;
        if (_muc.Length == 0) return;
        _busy = true; _theHe++; b.Enabled = false;
        if (_msg != null) _msg.Text = "";
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.XinDuyet, AppId = _muc, AppName = _ten, Note = XinVayView.LyDo(_note.Text), Kieu = kieu });
        _busy = false;
        if (r.Ok) DaXin?.Invoke(_muc);   // Con đóng hộp lúc đang gửi: lời xin vẫn đã gửi ⇒ khay vẫn phải biết (không tự gửi lặp)
        if (IsDisposed) return;
        if (r.Ok) BoDuyet();   // #1412: lời xin mới — kết quả của lời xin trước (nếu còn chờ áp quyền) để khay theo dõi tiếp
        if (!r.Ok)
        {
            // web_sai / quá nhiều lời xin chờ: hiện đúng câu máy chủ (dịch vụ chuyển nguyên văn)
            if (_msg != null) { _msg.ForeColor = UI.Error; _msg.Text = r.Error ?? "Chưa gửi được. Con thử lại nhé."; }
            if (r.Status == XinMoView.BoQua && !_chon)
            {
                // #741: máy chủ bỏ qua lời xin app này (công cụ hệ thống) ⇒ thôi nút gửi (bấm lại cũng vậy), chỉ đường nhắn Ba Mẹ trong Tin nhắn
                b.Visible = false;
                var nhan = KhoiCon.Nut(ManChanView.NutNhanXin(_ten), true, W, "tin");
                nhan.Click += (_, _) => { Sau = SauNhan; Close(); };
                Flow.Controls.Add(nhan);
                Xong();
                return;
            }
            // hộp chọn: «Xin lại» trên màn «Chưa thêm» (_gui đã null sau Xoa, b là nút «Xin lại») ⇒ bấm lại được
            if (_chon) { (_muc, _ten, _web, _tep) = (mucCu, tenCu, webCu, tepCu); CapNhatNut(); if (b != _gui) b.Enabled = true; } else b.Enabled = true;   // chưa gửi được ⇒ hộp không «đang xin» mục này
            return;
        }
        if (r.Status == "cho_mang")
        {
            Xoa();
            HopDaLuu.Ve(Flow, W, ManChanView.DaLuuTieu, XinThemView.DongDaLuu(_ten), int.TryParse(r.Message, out var n) ? n : 1, Close, ManChanView.VeHomNay);
            Xong();
            return;
        }
        _id = string.IsNullOrEmpty(r.Id) ? null : r.Id;
        _pollLoi.DatLai();
        _daGui = true;
        if (_id != null) LuuTheoDoi(_id);
        var kq = KetQuaXinView.Doc(r.KetQua?.KetQua, r.Status);
        if (kq is KetQuaXinView.Loai.DaThem or KetQuaXinView.Loai.MoTam) { VeDaGui(); await NhanDuyetAsync(kq, r.KetQua); return; }
        if (kq != KetQuaXinView.Loai.Cho) { VeKetQua(kq, r.KetQua); return; }
        VeDaGui();
        if (!string.IsNullOrEmpty(_id)) _poll.Start();
    }

    /// <summary>#741: «Xin lại» trên hộp kết quả của khay (Ba Mẹ chưa thêm …) ⇒ gửi ngay lời xin mới cho mục của hộp, như Con bấm nút gửi.</summary>
    internal async Task GuiNgayAsync()
    {
        if (_chon || _busy) return;
        if (_gui is not { IsDisposed: false }) VeXin();   // đang ở màn kết quả ⇒ về màn gửi (lời xin còn chờ thì nút khoá «Đang chờ»)
        if (_gui is { Enabled: true } g) await GuiAsync(g);
    }

    /// <summary>#741: app trong lần quét gần nhất có mục này (không phân biệt hoa thường — máy chủ lưu chữ thường); chưa có danh sách thì hỏi dịch vụ một lần.</summary>
    internal static async Task<AppTrenMay?> TimAppAsync(string muc)
    {
        if (AppDaQuet(muc) is { } a) return a;
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.AppMay });
        if (r.Ok && !string.IsNullOrEmpty(r.Data))
            try { var ds = XinThemChonView.Loc(JsonSerializer.Deserialize<List<AppTrenMay>>(r.Data, Json.Options)); if (ds.Count > 0) _dsAppKhay = ds; } catch (JsonException) { }
        return AppDaQuet(muc);
    }

    /// <summary>Danh sách app khay đọc riêng cho hộp kết quả / «Xin lại» — không đụng <see cref="_dsApp"/> (lưới hộp chọn so danh sách cũ ⇔ mới để dựng lại).</summary>
    private static List<AppTrenMay>? _dsAppKhay;

    /// <summary>#741: app có mục này trong danh sách đã đọc (không hỏi dịch vụ) — null nếu chưa đọc / không có.</summary>
    internal static AppTrenMay? AppDaQuet(string muc)
        => _dsApp?.FirstOrDefault(a => Khop(a, muc)) ?? _dsAppKhay?.FirstOrDefault(a => Khop(a, muc));
    private static bool Khop(AppTrenMay a, string muc) => string.Equals(a.Muc, muc.Trim(), StringComparison.OrdinalIgnoreCase);

    // ---------------------------------------------------------------- #422 chế độ chọn

    /// <summary>them-c0sycsos (thẻ «App trên máy») / them-u94tbp3x (thẻ «Trang web»).</summary>
    private void VeChon()
    {
        _poll.Stop();
        Xoa();
        _dangChon = true;
        _manNhap = true;
        Text = XinThemChonView.TieuDeCuaSo;
        var dau = KhoiCon.Hang();
        dau.Margin = new Padding(0, 0, 0, UI.Px(10));
        var dong = KhoiXin.NutTron("✕", Close);   // Bàn: ✕ → Hôm nay (đóng hộp)
        dau.Controls.Add(dong);
        var v = KhoiApp.Vien("cong", 52);
        dau.Controls.Add(v);
        var cot = KhoiCon.Cot();
        var r = W - dong.Width - dong.Margin.Horizontal - v.Width - v.Margin.Horizontal;
        var t = UI.Text(XinThemChonView.Tieu, 15f, true, UI.Ink, r); t.Margin = new Padding(0, 0, 0, UI.Px(2));
        var p = UI.Text(XinThemChonView.Phu, 9.75f, false, UI.Muted, r); p.Margin = Padding.Empty;
        cot.Controls.Add(t); cot.Controls.Add(p);
        cot.Margin = new Padding(0, Math.Max(0, (v.Height - cot.PreferredSize.Height) / 2), 0, 0);
        dau.Controls.Add(cot);
        Flow.Controls.Add(dau);

        // ba thẻ — vùng bấm ≥ 44, cùng kiểu ô chọn của hộp xin vay (kem sẫm khi chọn). #1019: thêm «Tệp trên máy»
        var the = KhoiCon.Hang();
        the.Margin = new Padding(0, 0, 0, UI.Px(10));
        var dangThe = _theTep ? 2 : _theWeb ? 1 : 0;
        foreach (var (so, chu, icon) in new[] { (0, XinThemChonView.TheApp, "laptop"), (1, XinThemChonView.TheWeb, "web"), (2, XinTepView.TheTep, "sach") })
        {
            var o = new ClayRadio
            {
                Text = chu, TextAlign = ContentAlignment.MiddleCenter, Checked = so == dangThe, UseMnemonic = false, Image = Anh3D.Icon(icon), AutoEllipsis = true,
                Width = (W - UI.Px(8) * 2) / 3, Height = Clay.Si(44) + VeNut.LeBong.Vertical, Font = UI.F(10f, FontStyle.Bold),
                Margin = new Padding(0, 0, so == 2 ? 0 : UI.Px(8), 0),
            };
            o.BackColor = o.Checked ? Clay.NgocSoft : UI.Card;
            o.ForeColor = o.Checked ? Clay.NgocInk : UI.Ink;
            var s0 = so;
            // #996: đổi thẻ bằng bàn phím (mũi tên) ⇒ vẽ lại xong focus về đúng thẻ vừa chọn (thẻ web: ô địa chỉ nhận focus như cũ)
            o.CheckedChanged += (_, _) =>
            {
                if (!o.Checked || dangThe == s0) return;
                (_theWeb, _theTep, _baoTep) = (s0 == 1, s0 == 2, null);
                var coFocus = o.Focused && VienPhim.TuBanPhim();
                BeginInvoke(() => { VeChon(); if (coFocus && s0 != 1) _theDangChon?.Focus(); });
            };
            if (o.Checked) _theDangChon = o;
            the.Controls.Add(o);
        }
        Flow.Controls.Add(the);

        if (_theTep)
        {
            VeTheTep();
            return;
        }
        if (_theWeb)
        {
            Flow.Controls.Add(Nhan(XinThemChonView.DiaChiWeb));
            Flow.Controls.Add(ONhapClay.Boc(_diaChi, W));
            var goiY = UI.Text(XinThemChonView.GoiYWeb, 9.75f, false, UI.Muted, W); goiY.Margin = new Padding(0, UI.Px(2), 0, UI.Px(8));
            Flow.Controls.Add(goiY);
        }
        else
        {
            // #1124: ô «Tìm app trên máy» trên lưới; lời nhắn có nhãn riêng bên dưới như thẻ «Trang web»
            Flow.Controls.Add(Nhan(XinThemChonView.TimApp));
            var tim = ONhapClay.Boc(_timApp, W);
            tim.Margin = new Padding(0, 0, 0, UI.Px(8));
            Flow.Controls.Add(tim);
            Flow.Controls.Add(Nhan(XinThemChonView.AppDaCai));
            _choLuoi = VeLuoi();
            Flow.Controls.Add(_choLuoi);
        }
        Flow.Controls.Add(Nhan(XinThemChonView.LoiNhanChoBaMe));
        Flow.Controls.Add(ONhapClay.Boc(_note, W));
        var nhan = UI.Text(XinThemView.BaMeChonNhom, 10.5f, true, Clay.Chu2, W); nhan.Margin = new Padding(0, UI.Px(4), 0, UI.Px(6));
        Flow.Controls.Add(nhan);
        var thongTin = UI.Text(XinThemView.NhomThongTin, 9.75f, false, UI.Muted, W); thongTin.Margin = new Padding(0, 0, 0, UI.Px(8));
        Flow.Controls.Add(thongTin);
        var gui = KhoiCon.Nut(XinThemChonView.NutWeb, true, W, "tin");
        gui.Click += async (_, _) => await GuiAsync(gui);
        _gui = gui;
        Flow.Controls.Add(gui);
        _msg = UI.Text("", 10f, true, UI.Error, W);
        Flow.Controls.Add(_msg);
        CapNhatNut();
        Xong();
        if (_theWeb && IsHandleCreated) BeginInvoke(() => { if (!_diaChi.IsDisposed && _diaChi.Parent != null) _diaChi.Focus(); });
    }

    /// <summary>#1019 thẻ «Tệp trên máy»: hướng dẫn, «Chọn tệp…» (chỉ .html / .htm, mở sẵn Downloads), tên tệp + đường dẫn rút gọn, «Xin Ba Mẹ mở tệp này».
    /// Tệp không tính phút ⇒ không có dòng «Ba Mẹ sẽ chọn nhóm»; thay bằng «Chỉ mở đúng tệp này…».</summary>
    private void VeTheTep()
    {
        Flow.Controls.Add(Nhan(XinTepView.HuongDan));
        if (_tepChon is { } tp)
        {
            var ten = UI.Text(XinTepView.Ten(tp), 13f, true, UI.Ink, W); ten.Margin = new Padding(0, 0, 0, UI.Px(2));
            Flow.Controls.Add(ten);
            var duong = UI.Text(XinTepView.RutGon(tp), 9.75f, false, UI.Muted, W); duong.Margin = new Padding(0, 0, 0, UI.Px(8));
            Flow.Controls.Add(duong);
        }
        var chon = KhoiCon.Nut(_tepChon == null ? XinTepView.NutChon : XinTepView.NutChonLai, _tepChon == null, W, "sach");
        chon.Click += (_, _) => ChonTep();
        Flow.Controls.Add(chon);
        Flow.Controls.Add(Nhan(XinThemChonView.LoiNhanChoBaMe));
        Flow.Controls.Add(ONhapClay.Boc(_note, W));
        var luuY = UI.Text(XinTepView.ChiMoDung, 9.75f, false, UI.Muted, W); luuY.Margin = new Padding(0, UI.Px(4), 0, UI.Px(8));
        Flow.Controls.Add(luuY);
        var gui = KhoiCon.Nut(XinTepView.NutGui, true, W, "tin");
        gui.Click += async (_, _) => await GuiAsync(gui);
        _gui = gui;
        Flow.Controls.Add(gui);
        _msg = UI.Text(_baoTep ?? "", 10f, true, _baoTep != null ? UI.Warn : UI.Error, W);
        Flow.Controls.Add(_msg);
        CapNhatNut();
        Xong();
    }

    /// <summary>#1019: hộp chọn tệp của Windows — lọc *.html;*.htm, mở sẵn thư mục Downloads (hoặc thư mục tệp đang chọn).</summary>
    private void ChonTep()
    {
        var tai = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads");
        var dau = _tepChon != null ? XinTepView.ThuMuc(_tepChon) : tai;
        using var dlg = new OpenFileDialog
        {
            Title = XinTepView.TieuDeHopChon, Filter = XinTepView.BoLoc, Multiselect = false, CheckFileExists = true,
            InitialDirectory = Directory.Exists(dau) ? dau : Directory.Exists(tai) ? tai : Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
        };
        if (dlg.ShowDialog(this) != DialogResult.OK || IsDisposed) return;
        _baoTep = null;
        if (!XinTepView.DuoiHopLe(dlg.FileName) || XinTepView.Url(dlg.FileName) == null)
        {
            _tepChon = null; VeChon();
            if (_msg != null) _msg.Text = !XinTepView.DuoiHopLe(dlg.FileName) ? XinTepView.SaiDuoi : XinTepView.LaDuongDanO(dlg.FileName) ? XinTepView.DuongDai : XinTepView.KhongPhaiOMay;
            return;
        }
        _tepChon = XinTepView.HoaThuongThat(dlg.FileName, TepMayThat.Mot) ?? dlg.FileName;   // đúng hoa thường trên đĩa như URL Ba Mẹ duyệt
        VeChon();
    }

    /// <summary>#1019: mở thẳng thẻ «Tệp trên máy» («Xin lại» một tệp Ba Mẹ chưa cho — khay không giữ đường dẫn, bé chọn lại tệp).</summary>
    public void MoTheTep()
    {
        if (!_chon || _busy) return;
        (_theWeb, _theTep, _baoTep) = (false, true, null);
        VeChon();
        if (_id != null || _duyet != null) _poll.Start();
    }

    /// <summary>#1019: bé dán / gõ «file:…» (hoặc «C:\…») ở thẻ «Trang web» ⇒ không báo «không hợp lệ» mà chuyển sang thẻ «Tệp trên máy», điền sẵn tệp nếu có
    /// và đúng đuôi; sai đuôi ⇒ «Chỉ xin được tệp trang web (.html)». → true nếu đã chuyển thẻ.</summary>
    private bool DoiSangTep()
    {
        if (!_theWeb || !_dangChon) return false;
        var (kieu, duong) = XinTepView.TuTheWeb(_diaChi.Text);
        if (kieu == XinTepView.DoiThe.KhongPhai) return false;
        _tepChon = kieu == XinTepView.DoiThe.ChuyenTep && duong != null && File.Exists(duong) ? XinTepView.HoaThuongThat(duong, TepMayThat.Mot) ?? duong : null;   // đúng hoa thường trên đĩa như URL Ba Mẹ duyệt   // không còn giữ tệp chọn trước — tránh xin nhầm tệp cũ
        _baoTep = kieu == XinTepView.DoiThe.SaiDuoi ? XinTepView.SaiDuoi : XinTepView.LaTep;
        (_theWeb, _theTep) = (false, true);
        _diaChi.Text = "";   // chuỗi file: không phải địa chỉ trang — về thẻ web là ô trống
        BeginInvoke(() => { if (!IsDisposed) VeChon(); });
        return true;
    }

    /// <summary>#996: thẻ «App trên máy» / «Trang web» đang chọn của lần vẽ gần nhất.</summary>
    private ClayRadio? _theDangChon;

    private Label Nhan(string chu)
    {
        var l = UI.Text(chu, 10.5f, true, Clay.Chu2, W);
        l.Margin = new Padding(0, 0, 0, UI.Px(6));
        return l;
    }

    /// <summary>Lưới app đã cài (3 cột, cuộn khi quá 3 hàng); chọn một app ⇒ nút «Xin Ba Mẹ thêm &lt;Tên&gt;». Dựng một lần, giữ lại qua các lần vẽ lại.</summary>
    private Control VeLuoi()
    {
        var tim = _timApp.Text.Trim();
        if (_khungLuoi is { IsDisposed: false } cu)
        {
            if (string.Equals(tim, _timDaVe, StringComparison.Ordinal)) return cu;
            cu.Parent?.Controls.Remove(cu);   // chuỗi tìm đã đổi ⇒ dựng lại (không qua BoLuoi: không đụng phím của ô tìm đang gõ)
            cu.Dispose();
            _khungLuoi = null;
        }
        var ds0 = _dsApp;   // «Xin lại» chỉ chọn sẵn khi khớp một app trong lần quét (tên hiển thị không phải định danh — không tự tạo ô)
        if (ds0 == null || ds0.Count == 0)
        {
            var l = UI.Text(ds0 == null || !_daTaiApp ? XinThemChonView.DangDocApp : XinThemChonView.ChuaCoApp, 10.5f, false, UI.Muted, W);
            l.Margin = new Padding(0, 0, 0, UI.Px(10));
            return l;   // không giữ: lần tải sau vẽ lưới thật
        }
        // #1154: app Ba Mẹ đã cho phép (dịch vụ đánh dấu theo luật hiện tại) không còn trong lưới xin thêm
        var choXin = XinThemChonView.ChoXin(ds0);
        if (choXin.Count == 0)
        {
            _appChon = null;
            var l = UI.Text(XinThemChonView.DaDuyetHet, 10.5f, false, UI.Muted, W);
            l.Margin = new Padding(0, 0, 0, UI.Px(10));
            return l;
        }
        if (_appChon != null && !choXin.Any(a => string.Equals(a.Muc, _appChon.Muc, StringComparison.OrdinalIgnoreCase))) _appChon = null;
        if (_appChon == null && _appDienSan is { } dien2)
            _appChon = choXin.FirstOrDefault(a => string.Equals(a.Muc, dien2, StringComparison.OrdinalIgnoreCase) || string.Equals(a.Ten, dien2, StringComparison.OrdinalIgnoreCase));
        // #1124: lọc theo ô tìm — app đang chọn bị lọc khỏi lưới vẫn giữ (nút gửi vẫn ghi tên app đó)
        var ds = tim.Length == 0 ? choXin : XinThemChonView.ChoXin(ds0, tim);
        const int soCot = 3;
        var gap = UI.Px(8);
        var cao = Clay.Si(44) + VeNut.LeBong.Vertical;
        var soHang = (ds.Count + soCot - 1) / soCot;
        // khung cao theo danh sách ĐỦ (không theo kết quả lọc) ⇒ hộp không co giãn theo từng chữ gõ
        var cuonDoc = (choXin.Count + soCot - 1) / soCot > 3;
        var rongLuoi = cuonDoc ? W - SystemInformation.VerticalScrollBarWidth : W;
        var rongO = (rongLuoi - gap * (soCot - 1)) / soCot;
        var luoi = new FlowLayoutPanel
        {
            FlowDirection = FlowDirection.LeftToRight, WrapContents = true, BackColor = UI.Paper, Margin = Padding.Empty, Padding = Padding.Empty,
            Width = rongLuoi, Height = soHang * (cao + gap),
        };
        luoi.SuspendLayout();
        for (int i = 0; i < ds.Count; i++)
        {
            var app = ds[i];
            var o = new ClayRadio
            {
                Text = app.Ten, TextAlign = ContentAlignment.MiddleCenter, UseMnemonic = false, AutoEllipsis = true,
                Checked = _appChon != null && string.Equals(app.Muc, _appChon.Muc, StringComparison.OrdinalIgnoreCase), Width = rongO, Height = cao, Font = UI.F(10.5f, FontStyle.Bold),
                Margin = new Padding(0, 0, i % soCot == soCot - 1 ? 0 : gap, gap),   // cột cuối không lề phải ⇒ lưới vừa khít bề rộng
                MoiODungTab = true,   // #996: mỗi ô app nhận Tab, Enter / Space chọn (trước đây chỉ chọn được bằng chuột)
            };
            o.BackColor = o.Checked ? Clay.NgocSoft : UI.Card;
            o.ForeColor = o.Checked ? Clay.NgocInk : UI.Ink;
            o.CheckedChanged += (_, _) =>
            {
                o.BackColor = o.Checked ? Clay.NgocSoft : UI.Card;
                o.ForeColor = o.Checked ? Clay.NgocInk : UI.Ink;
                if (!o.Checked) return;
                _appChon = app;
                if (_msg != null) _msg.Text = "";
                CapNhatNut();
            };
            luoi.Controls.Add(o);
        }
        luoi.ResumeLayout(false);
        // cao tối đa ~3,5 hàng (hàng thứ tư lộ một nửa ⇒ Con biết còn cuộn được); chỉ cuộn dọc
        var khung = new KhungCuonPanel   // #1175: cuộn không chép điểm ảnh
        {
            Width = W, Height = cuonDoc ? 3 * (cao + gap) + cao / 2 : ((choXin.Count + soCot - 1) / soCot) * (cao + gap), BackColor = UI.Paper,
            Margin = new Padding(0, 0, 0, UI.Px(4)),
        };
        khung.AutoScroll = cuonDoc;   // lưới rộng đúng phần trong (trừ thanh cuộn dọc) ⇒ không có thanh cuộn ngang
        if (ds.Count == 0)
        {
            var kt = UI.Text(XinThemChonView.KhongThayApp(tim), 10.5f, false, UI.Muted, W);
            kt.Margin = Padding.Empty;
            khung.Controls.Add(kt);
        }
        else khung.Controls.Add(luoi);
        if (ds.Count == 0) luoi.Dispose();
        _khungLuoi = khung;
        _timDaVe = tim;
        return khung;
    }

    /// <summary>Bỏ lưới đã dựng (danh sách app đổi / hộp đóng).</summary>
    private void BoLuoi()
    {
        if (_khungLuoi == null) return;
        if (!IsDisposed) NhaPhim();   // #1016: danh sách app tải lại (10 giây) lúc bé ở app khác
        _khungLuoi.Parent?.Controls.Remove(_khungLuoi);
        _khungLuoi.Dispose();
        _khungLuoi = null;
    }

    /// <summary>#1124: ô tìm đổi ⇒ thay lưới tại chỗ (không vẽ lại cả hộp — ô tìm giữ phím, con trỏ gõ không nhảy).</summary>
    private void LocLuoi()
    {
        if (IsDisposed || !_dangChon || _theWeb || _theTep) return;
        if (_choLuoi is not { IsDisposed: false } dang || !ReferenceEquals(dang.Parent, Flow)) return;
        if (ReferenceEquals(dang, _khungLuoi) && string.Equals(_timApp.Text.Trim(), _timDaVe, StringComparison.Ordinal)) return;
        var i = Flow.Controls.GetChildIndex(dang);
        Flow.SuspendLayout();
        var moi = VeLuoi();   // lưới cũ (nếu là dang) được gỡ + huỷ trong VeLuoi
        if (!dang.IsDisposed && !ReferenceEquals(dang, moi)) { Flow.Controls.Remove(dang); dang.Dispose(); }
        Flow.Controls.Add(moi);
        Flow.Controls.SetChildIndex(moi, i);
        _choLuoi = moi;
        Flow.ResumeLayout(true);
        CapNhatNut();
    }

    /// <summary>Hộp đang mở mà Con bấm «Xin thêm app / web» / «Xin lại» lần nữa: về hộp chọn, chuyển thẻ + điền sẵn (đang gửi thì thôi).</summary>
    public void DienSan(bool web, string? muc)
    {
        if (!_chon || _busy) return;
        if (!string.IsNullOrWhiteSpace(muc))
        {
            _theWeb = web; _theTep = false;
            if (web) _diaChi.Text = muc.Trim();
            else
            {
                _appDienSan = muc.Trim();
                _appChon = null;
                BoLuoi();
            }
        }
        else if (_dangChon) return;   // đang ở hộp chọn, không có gì điền ⇒ giữ nguyên
        // đang ở màn kết quả (Đã gửi / Đã thêm / Chưa thêm) ⇒ về hộp chọn như nút ‹; lời xin còn chờ vẫn được theo dõi
        VeChon();
        if (_id != null || _duyet != null) _poll.Start();
    }

    /// <summary>Chữ + trạng thái nút gửi theo thẻ / app đang chọn; lời xin vừa gửi còn chờ cho đúng mục này ⇒ «Đang chờ Ba Mẹ», không gửi trùng.</summary>
    private void CapNhatNut()
    {
        if (_gui is not { IsDisposed: false } g || !_dangChon) return;
        string? muc;
        if (_theTep)
        {
            g.Text = XinTepView.NutGui;
            muc = _tepChon == null ? null : XinTepView.Url(_tepChon);
            g.Enabled = !_busy && muc != null;
        }
        else if (_theWeb)
        {
            g.Text = XinThemChonView.NutWeb;
            muc = XinThemChonView.ChuanWeb(_diaChi.Text);
            g.Enabled = !_busy && _diaChi.Text.Trim().Length > 0;
        }
        else
        {
            g.Text = XinThemChonView.NutApp(_appChon?.Ten);
            muc = _appChon?.Muc;
            g.Enabled = !_busy && _appChon != null;
        }
        if (_daGui && muc != null && string.Equals(muc, _muc, StringComparison.OrdinalIgnoreCase)) { g.Enabled = false; g.Text = XinThemView.DangCho; }
    }

    private bool _mau;
    private int _lanHoi;

    /// <summary>Công cụ chụp màn: lưới app mẫu (không hỏi dịch vụ), chọn sẵn <paramref name="chon"/>, điền lời nhắn / địa chỉ mẫu.</summary>
    internal void DatMau(IEnumerable<AppTrenMay> ds, string? chon, string? loiNhan = null, string? diaChi = null)
    {
        _mau = true;
        BoLuoi();
        _dsApp = XinThemChonView.Loc(ds);
        _daTaiApp = true;
        _appChon = chon == null ? null : _dsApp.FirstOrDefault(a => a.Muc == chon);
        if (loiNhan != null) _note.Text = loiNhan;
        if (diaChi != null) _diaChi.Text = diaChi;
        VeChon();
    }

    /// <summary>Hỏi dịch vụ danh sách app đã cài (lần quét gần nhất). Dịch vụ cũ / lỗi ⇒ giữ danh sách cũ (thẻ web vẫn dùng được);
    /// chưa quét xong / rỗng ⇒ hỏi lại sau 10 giây khi hộp còn mở.</summary>
    private async Task TaiAppAsync()
    {
        if (_mau || IsDisposed) return;
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.AppMay });
        if (_mau || IsDisposed) return;   // công cụ chụp màn đã đặt danh sách mẫu / hộp đã đóng
        List<AppTrenMay>? ds = null;
        if (r.Ok && !string.IsNullOrEmpty(r.Data))
            try { ds = JsonSerializer.Deserialize<List<AppTrenMay>>(r.Data, Json.Options); } catch (JsonException) { }
        var moi = XinThemChonView.Loc(ds);
        var cu = _dsApp;
        var dangQuet = r.Ok && r.Status == "chua_quet";
        if (r.Ok && (moi.Count > 0 || !dangQuet)) _dsApp = moi;
        // #1154: không có trả lời mới ⇒ giữ danh sách cũ nhưng BỎ dấu đã duyệt (danh sách tĩnh có thể từ bé khác / luật cũ — ẩn nhầm thì Con mất đường xin)
        else _dsApp = _dsApp == null ? moi : _dsApp.Select(a => a.DaDuyet ? new AppTrenMay { Muc = a.Muc, Ten = a.Ten } : a).ToList();
        // dịch vụ đang quét ⇒ «Đang đọc app…» và hỏi lại (tối đa ~5 phút); dịch vụ cũ / lỗi ⇒ thôi hỏi, hiện «Chưa đọc được…»
        var daTaiCu = _daTaiApp;
        var hoiTiep = dangQuet && _dsApp.Count == 0 && ++_lanHoi < 30;
        _daTaiApp = !hoiTiep;
        if (hoiTiep) _taiLai.Start();
        if (_busy) { if (!_taiLai.Enabled) _taiLai.Start(); return; }   // đang gửi ⇒ không bỏ lưới đang hiện, hỏi lại sau
        var doi = cu == null || cu.Count != _dsApp.Count || !cu.Select(a => a.Muc + "\u001f" + a.Ten + (a.DaDuyet ? "\u001f1" : "")).SequenceEqual(_dsApp.Select(a => a.Muc + "\u001f" + a.Ten + (a.DaDuyet ? "\u001f1" : "")));   // #1154: dấu đã duyệt đổi ⇒ dựng lại
        if (!doi && (daTaiCu == _daTaiApp || _dsApp.Count > 0)) return;   // nhãn «Đang đọc / Chưa đọc được» chỉ hiện khi danh sách rỗng
        BoLuoi();
        if (!_dangChon || _theWeb) return;
        VeChon();
    }

    /// <summary>them-6tn8aozf.</summary>
    internal void VeDaGui()
    {
        _loaiHop = LoaiHopApp.Cho;
        Xoa();
        Text = "AiiGrow · Đã gửi";
        Flow.Controls.Add(KhoiXin.DauRob("so-tay", W, () => { VeXin(); if (_id != null || _duyet != null) _poll.Start(); },
            KhoiXin.Chu(XinThemView.DaGui, 15f, true, UI.Ink),
            KhoiXin.Chu(XinThemView.ConXin(_ten), 10.5f, true, UI.Ink),
            KhoiXin.Chip(XinThemView.DangCho, Clay.DiemSoft, Clay.Canh, "dongho", kim: true)));
        Flow.Controls.Add(UI.Text(XinThemView.TraLoiBaoNgay, 10.5f, false, UI.Muted, W));
        var tiep = KhoiCon.Nut(XinThemView.ChoiTiep(_so), false, W, "dongho");
        tiep.Click += (_, _) => { if (_so is not { PhutChoiDuoc: > 0 }) Sau = SauHomNay; Close(); };
        Flow.Controls.Add(tiep);
        Xong();
    }

    /// <summary>#727 (#686): tệp lời xin app / web đang chờ — khay khởi động lại (hoặc hộp đóng khi còn chờ) vẫn hỏi tiếp và báo Con.</summary>
    internal static string TepXinCho => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AiiGrow", "xin-appweb-cho.json");
    /// <summary>Id lời xin đang được hộp mở theo dõi — khay không hỏi trùng.</summary>
    internal static readonly HashSet<string> DangTheoDoi = new();
    private string? _idLuu;
    /// <summary>Con bấm gửi: ghi tệp (kèm bé đang dùng máy — máy dùng chung).</summary>
    public static Func<string?>? BeIdHienTai;
    private void LuuTheoDoi(string id)
    {
        if (_idLuu != null) DangTheoDoi.Remove(_idLuu);   // hộp chuyển sang lời xin khác ⇒ khay theo dõi tiếp lời xin trước
        _idLuu = id; DangTheoDoi.Add(id);
        GhiTep(id, _ten, _muc, Kieu, BeIdHienTai?.Invoke());
    }
    /// <summary>Ghi lời xin vào tệp khay theo dõi (dùng chung với <see cref="BlockedForm"/>).</summary>
    internal static void GhiTep(string id, string ten, string muc, string? kieu, string? beId)
    {
        try { XinAppWebCho.Them(TepXinCho, new XinAppWebDangCho(id, ten, muc, DateTimeOffset.Now, beId, kieu), DateTimeOffset.Now); } catch { }
    }
    private string Kieu => _tep ? XinThemChonView.KieuTep : _web ? XinThemChonView.KieuWeb : XinThemChonView.KieuApp;
    private void BoTheoDoi()
    {
        if (_idLuu == null) return;
        var id = _idLuu; _idLuu = null; DangTheoDoi.Remove(id);
        try { XinAppWebCho.Xoa(TepXinCho, id, DateTimeOffset.Now); } catch { }
    }

    // ---- #1412: Ba Mẹ đã đồng ý nhưng máy chưa áp xong quyền ⇒ giữ nguyên màn «Đang chờ Ba Mẹ», chỉ hiện kết quả + nút «Mở …» khi dùng được thật
    private sealed record Duyet(KetQuaXinView.Loai Kq, RequestStatus? S, DateTimeOffset Luc);
    private Duyet? _duyet;
    private Label? _cham;

    private void BoDuyet() { _duyet = null; _poll.Interval = 3000; }

    private async Task NhanDuyetAsync(KetQuaXinView.Loai kq, RequestStatus? s)
    {
        _duyet = new Duyet(kq, s, DateTimeOffset.Now);
        _poll.Interval = ChoQuyen.NhipMs;
        _poll.Start();
        await XetQuyenAsync();
    }

    private async Task XetQuyenAsync()
    {
        if (_duyet is not { } d || _dangHoi) return;
        _dangHoi = true;
        TinhTrangQuyen t;
        try { t = await QuyenMay.XetAsync(_muc, Kieu); } finally { _dangHoi = false; }
        if (IsDisposed || _busy || !ReferenceEquals(_duyet, d)) return;
        switch (ChoQuyen.Xet(t, d.Luc, d.S?.MoTam?.Phut ?? 0, DateTimeOffset.Now))
        {
            case ChoQuyen.Buoc.Xong: VeKetQua(d.Kq, d.S); break;
            case ChoQuyen.Buoc.HetMo: VeKetQua(KetQuaXinView.Loai.HetHan, d.S); break;
            case ChoQuyen.Buoc.BaoCham: BaoCham(ChoQuyen.CauCham(t, _ten)); break;
        }
    }

    /// <summary>Áp quyền lỗi / quá lâu ⇒ một dòng nói thật dưới màn «Đã gửi»; đóng hộp thì khay thử tiếp và báo (tệp lời xin vẫn giữ).</summary>
    private void BaoCham(string chu)
    {
        if (_dangChon || _manNhap) return;
        if (_cham is { IsDisposed: false } cu) { if (cu.Text != chu) cu.Text = chu; return; }
        _cham = UI.Text(chu, 10f, true, UI.Warn, W);
        Flow.Controls.Add(_cham);
    }

    private async Task PollAsync()
    {
        if (_busy || _dangHoi) return;
        if (_duyet != null) { await XetQuyenAsync(); return; }
        if (_id is not { } id) return;
        _dangHoi = true;
        var theHe = _theHe;
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.Status, Id = id });
        _dangHoi = false;
        if (IsDisposed) return;
        if (_busy || _id != id || _theHe != theHe) return;   // #1124: Con gửi lời xin khác trong lúc hỏi ⇒ kết quả này đã cũ
        if (_pollLoi.Ghi(r))
        {
            // #686: máy chủ báo lời xin không còn vài lần liền (mất mạng không tính) ⇒ thôi chờ, mở lại nút gửi (máy chủ gộp lời xin trùng đang chờ);
            // Ba Mẹ trả lời sau đó thì tin «đã thêm / chưa thêm» của máy chủ vẫn báo Con
            _poll.Stop();
            BoTheoDoi();
            _id = null;
            _daGui = false;
            _pollLoi.DatLai();
            VeXin();
            if (_msg != null) { _msg.ForeColor = UI.Muted; _msg.Text = TheoDoiXinView.ThoiCho; }
            return;
        }
        if (!r.Ok) return;
        var kq = KetQuaXinView.Doc(r.KetQua?.KetQua, r.Status);
        if (kq == KetQuaXinView.Loai.Cho) return;
        if (kq is KetQuaXinView.Loai.DaThem or KetQuaXinView.Loai.MoTam) { await NhanDuyetAsync(kq, r.KetQua); return; }
        _poll.Stop();
        VeKetQua(kq, r.KetQua);
    }

    internal void VeKetQua(KetQuaXinView.Loai kq, RequestStatus? s)
    {
        _poll.Stop();
        BoDuyet();
        BoTheoDoi();
        _id = null;
        _daGui = false;
        switch (kq)
        {
            case KetQuaXinView.Loai.DaThem: VeDaThem(s, false); break;
            case KetQuaXinView.Loai.MoTam: VeDaThem(s, true); break;
            case KetQuaXinView.Loai.ChuaThem: VeChuaThem(s); break;
            default:
                VeXin();
                if (_msg != null) { _msg.ForeColor = UI.Warn; _msg.Text = XinMoView.ThongBao(TrayView.KetQuaXin.HetHan, _ten, _tep); }
                break;
        }
    }

    /// <summary>them-359v1pre (mở tạm: «Mẹ Lan cho mở 30 phút!»).</summary>
    /// <param name="moTam">Kết quả đã tính (<see cref="KetQuaXinView.Loai.MoTam"/>) — không đọc lại s.KetQua.</param>
    private void VeDaThem(RequestStatus? s, bool moTam)
    {
        // #1019: tệp không nằm trong danh sách app / web ⇒ hộp «đã cho mở tệp» không theo luật tự đóng của «đã thêm» (chờ thấy trong danh sách 60 giây)
        _loaiHop = _tep ? LoaiHopApp.Khac : moTam ? LoaiHopApp.MoTam : LoaiHopApp.DaThem;
        Xoa();
        Text = "AiiGrow · Ba Mẹ trả lời";
        var khong = s?.Nhom == "khong_tinh_phut";
        var biet = s?.Nhom is "khong_tinh_phut" or "tinh_phut";   // máy chủ không gửi nhóm ⇒ không đoán, không hiện chip nhóm
        if (_tep)
        {
            // #1019: tệp không tính phút / không mở tạm — «Mẹ Lan đã cho mở tệp!» · tên tệp · «Ba Mẹ đã cho mở «bai.html». Con mở lại tệp nhé!»
            Flow.Controls.Add(KhoiXin.DauRob("qua", W, null,
                KhoiXin.Chip(XinTepView.DaChoMo(s?.TenNguoiDuyet), Clay.NgocSoft, Clay.NgocInk, "tick"),
                KhoiXin.Chu(_ten, 18f, true, UI.GreenDark),
                KhoiXin.Chu(XinMoView.ThongBao(TrayView.KetQuaXin.Duoc, _ten, tep: true), 10f, true, Clay.Chu2)));
            if (!string.IsNullOrWhiteSpace(s?.LoiNhan)) Flow.Controls.Add(KhoiXin.BongLoi(XinVayView.TenBaMe(s?.TenNguoiDuyet), s!.LoiNhan!, W));
            var moTep = KhoiCon.Nut(XinTepView.MoTep(_ten), true, W, "sach");
            moTep.Click += (_, _) => { MoMuc(); Close(); };
            Flow.Controls.Add(moTep);
            Xong();
            return;
        }
        var cot = new List<Control>
        {
            KhoiXin.Chip(moTam ? XinThemView.MoTam(s?.TenNguoiDuyet, s?.MoTam?.Phut ?? 0) : XinThemView.DaThem(s?.TenNguoiDuyet), Clay.NgocSoft, Clay.NgocInk, "tick"),
            KhoiXin.Chu(_ten, 22f, true, UI.GreenDark),
        };
        if (moTam) cot.Add(KhoiXin.Chu(KetQuaXinView.MoTamPhu(_ten, s?.MoTam?.Den), 10f, true, Clay.Chu2));
        else if (biet) cot.Add(KhoiXin.Chip(XinThemView.NhomDaThem(khong, _so), khong ? Clay.NgocSoft : Clay.DiemSoft, khong ? Clay.NgocInk : Clay.DiemInk, khong ? "sach" : "sao", kim: !khong));
        Flow.Controls.Add(KhoiXin.DauRob("qua", W, null, cot.ToArray()));
        if (!string.IsNullOrWhiteSpace(s?.LoiNhan)) Flow.Controls.Add(KhoiXin.BongLoi(XinVayView.TenBaMe(s?.TenNguoiDuyet), s!.LoiNhan!, W));
        if (!_web && QuyenMay.LaTheoTep(_muc))   // #1482: duyệt theo đúng tệp con tải về ⇒ con tự mở lại tệp
        {
            Flow.Controls.Add(UI.Text(BoCaiDuyet.MoLaiTep, 11f, true, UI.Ink, W));
            var dong = KhoiCon.Nut("Đóng", true, W);
            dong.Click += (_, _) => Close();
            Flow.Controls.Add(dong);
            Xong();
            return;
        }
        var mo = KhoiCon.Nut(XinThemView.Mo(_ten), true, W, "dongho");
        mo.Click += (_, _) => { MoMuc(); Close(); };
        Flow.Controls.Add(mo);
        Xong();
    }

    /// <summary>them-vkdikuo0.</summary>
    private void VeChuaThem(RequestStatus? s)
    {
        _loaiHop = LoaiHopApp.ChuaThem;
        Xoa();
        Text = "AiiGrow · Ba Mẹ trả lời";
        if (_tep)
        {
            // #1019: «Ba Mẹ chưa đồng ý mở «bai.html» lần này.» (tệp không trừ sao ⇒ không có dòng số sao)
            Flow.Controls.Add(KhoiCon.Dau("tin", KhoiCon.Mau.Trang, XinMoView.ThongBao(TrayView.KetQuaXin.TuChoi, _ten, tep: true), XinTepView.ChiMoDung, W));
            if (!string.IsNullOrWhiteSpace(s?.LoiNhan)) Flow.Controls.Add(KhoiXin.BongLoi(XinVayView.TenBaMe(s?.TenNguoiDuyet), s!.LoiNhan!, W));
        }
        else
        {
            Flow.Controls.Add(KhoiCon.Dau("tin", KhoiCon.Mau.Trang, XinThemView.ChuaThem(_ten), XinThemView.ConPhut(_so), W));
            Flow.Controls.Add(KhoiXin.BongLoi(XinVayView.TenBaMe(s?.TenNguoiDuyet), XinThemView.LoiChuaThem(_ten, s?.LoiNhan), W, ngoac: false));
        }
        // #741 (Nghi 04/12): «Xin lại» GỬI LẠI lời xin cho đúng mục này (máy chủ tạo lời xin mới vì lời cũ đã được trả lời) ⇒ «Đã gửi Ba Mẹ!» / chờ như lần đầu;
        // trước đây chỉ mở Tin nhắn. «Về trang chính» → Hôm nay
        var lai = KhoiCon.Nut(XinThemView.XinLai, true, W, "gui");
        lai.Click += async (_, _) => { _note.Text = ""; await GuiAsync(lai, mucVuaXin: true); };   // lời nhắn cũ đã gửi lần trước — lần này không lặp lại
        Flow.Controls.Add(lai);
        var ve = KhoiCon.Nut(XinThemView.VeTrangChinh, false, W);
        ve.Click += (_, _) => { Sau = SauHomNay; Close(); };
        Flow.Controls.Add(ve);
        _msg = UI.Text("", 10f, true, UI.Error, W);   // chưa gửi lại được ⇒ câu lỗi hiện ngay dưới nút
        Flow.Controls.Add(_msg);
        Xong();
    }

    private void MoMuc()
    {
        if (_tep) { if (XinTepView.DuongDan(_muc) is { } p) BlockedForm.MoMuc(p, false); return; }   // #1019: mở tệp bằng trình duyệt mặc định
        BlockedForm.MoMuc(_muc, _web);
    }
}
