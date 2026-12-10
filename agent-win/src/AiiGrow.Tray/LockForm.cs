using System.Drawing.Drawing2D;
using AiiGrow.ClayUi;
using AiiGrow.Core;

namespace AiiGrow.Tray;

/// <summary>
/// Màn toàn màn hình theo bàn thiết kế (bản 15/11), khung 1920×1080: nền ngọc sâu, đồng hồ góc phải, MỘT thẻ đất sét ở giữa
/// (Grow 170 · tiêu đề 44px · câu phụ · [đếm ngược] · [chip sao] · 2 nút lớn · liên kết chữ), chân «AiiGrow · &lt;tên bé&gt; · máy do Ba Mẹ quản lý».
///   • Khoá máy (cmt-khoa-ba-me-khoa): «Ba Mẹ đang khoá máy» · Nhắn Ba Mẹ · Ba Mẹ dùng máy. 06/11: chưa ai đăng nhập ⇒ «Ai đang dùng máy?» (LockForm.ChonTen.cs).
///   • 15/11 «Sắp hết sao rồi» (đếm ngược, cmt-khoa-het-gio-dem-nguoc) → «Hết sao rồi» (them-uqukvnas): <see cref="ChiBao"/> — KHÔNG khoá máy (app «Không tính phút»
///     vẫn dùng được, Esc / «Làm nhiệm vụ» đóng màn): Làm nhiệm vụ · Xin Ba Mẹ cho vay sao · Nhắn Ba Mẹ · Đổi người · Ba Mẹ mở máy.
///   • Mất mạng (cmt-khoa-mat-mang): Grow ngủ bên trái «Mất mạng, luật vẫn vậy nhé!», thẻ trái-căn: lời xin lưu lại (có mạng tự gửi) + mã 6 số Ba Mẹ đọc + Win+L.
/// Không còn giờ ngủ, hết giờ chơi, «đổi sao lấy giờ», ngoại lệ. Nút chỉ báo ra ngoài (sự kiện) — khay mở hộp tương ứng; chữ / nút lấy từ <see cref="ManKhoaView"/> / <see cref="HetSaoView"/>.
/// </summary>
internal sealed partial class LockForm : Form, IVeNenRieng   // nền gradient: nền đã nhớ của con phụ thuộc vị trí
{
    private readonly Label _gio = new() { AutoSize = true, ForeColor = Clay.NenSang, BackColor = Color.Transparent, Font = UI.F(21f, FontStyle.Bold) };
    private readonly Label _chan = new() { AutoSize = true, ForeColor = Clay.Tron(Clay.NenSang, Clay.Ngoc, 0.15f), BackColor = Color.Transparent, Font = UI.F(12f) };
    private readonly Label _count = new() { AutoSize = true, ForeColor = UI.Green, BackColor = Color.Transparent, Font = UI.F(78f, FontStyle.Bold) };   // 104px — đọc được từ xa
    private readonly Panel _center = new KhungGiua { Dock = DockStyle.Fill, BackColor = Color.Transparent, AutoScroll = true };

    /// <summary>#324: khung giữa cuộn được (màn quá thấp) nhưng KHÔNG tự cuộn tới control vừa có tiêu điểm: thẻ dựng lại trong khối tắt vẽ (KhongNhay)
    /// mà khung tự cuộn ⇒ Windows chép khối điểm ảnh cũ sang chỗ mới (ảnh 5: mảng trắng / đen, phím 7·8 nằm cạnh phím 4).
    /// #1175: cuộn (bánh xe / thanh cuộn) không chép điểm ảnh — KhungCuonPanel.</summary>
    private sealed class KhungGiua : KhungCuonPanel
    {
        protected override Point ScrollToControl(Control activeControl) => DisplayRectangle.Location;
    }
    private readonly System.Windows.Forms.Timer _dongHo = new() { Interval = 1000 };
    private Control? _khoi;
    private string _khoa = "";
    private bool _allowClose;
    private bool _locking;
    private OfflineCodePanel? _code;
    private DateTimeOffset? _matMangTu;
    /// <summary>Màn thấp (1366×768 / 1024×768 ở 150%): thẻ thiết kế cao hơn chỗ trống ⇒ dựng bản gọn (Grow nhỏ, chữ / nút nhỏ hơn) thay vì cuộn.</summary>
    private bool _gon;
    private ManKhoa? _m;

    /// <summary>Con bấm một nút (mã <see cref="ManKhoaView"/> / <see cref="HetSaoView"/>: xin_vay, lam_nhiem_vu, nhan_ba_me, doi_be). «Ba Mẹ dùng máy» màn tự xử lý (nhập mã).</summary>
    public event Action<string>? Bam;

    /// <summary>15/11: màn «Hết sao» — chỉ báo, không khoá máy (đóng được bằng Esc; không gọi LockWorkStation).</summary>
    public bool ChiBao { get; }

    public LockForm(bool chiBao = false)
    {
        ChiBao = chiBao;
        AiiGrow.ClayUi.Clay.KhongMnemonic(this);
        FormBorderStyle = FormBorderStyle.None;
        WindowState = FormWindowState.Maximized;
        TopMost = true;
        ShowInTaskbar = false;
        BackColor = UI.GreenDark;
        DoubleBuffered = true;
        Text = "AiiGrow";

        _center.Resize += (_, _) => GiuaKhoi();
        Controls.Add(_center);
        _gio.Anchor = AnchorStyles.Top | AnchorStyles.Right;
        Controls.Add(_gio);
        _gio.BringToFront();
        Controls.Add(_chan);
        _chan.BringToFront();
        Resize += (_, _) => DatGocChu();
        _dongHo.Tick += (_, _) => { _gio.Text = DateTime.Now.ToString("HH:mm"); DatGocChu(); NhipChonTen(); };
        _dongHo.Start();
        _gio.Text = DateTime.Now.ToString("HH:mm");

        // Giữ cửa sổ ở trên cùng, nhưng con vẫn mở được hộp xin giờ / ngoại lệ / tin nhắn.
        var keep = new System.Windows.Forms.Timer { Interval = 2000 };
        // #308: mỗi nhịp tái khẳng định HWND_TOPMOST KHÔNG kích hoạt (cửa sổ topmost khác không đè được, không lấy tiêu điểm / không vẽ lại);
        // chỉ Activate khi tiêu điểm THẬT ở tiến trình khác (trước đây TopMost = true + Activate() mỗi 2 giây kéo tiêu điểm khỏi thanh tác vụ…)
        keep.Tick += (_, _) =>
        {
            if (!IsHandleCreated) return;
            if (GiuTrenCung.CanKhangDinhTopMost(_allowClose, OwnedForms.Length))
            {
                if (GiuTrenCung.CanDatTopMost(TopMost, true)) TopMost = true;
                UI.KhangDinhTopMost(Handle);
            }
            if (GiuTrenCung.CanKeoLen(_allowClose, OwnedForms.Length, Form.ActiveForm != null, UI.ForegroundLaCuaMinh())) Activate();
        };
        keep.Start();
        FormClosing += (_, e) => { if (!_allowClose && !ChiBao) e.Cancel = true; };
        if (chiBao) { KeyPreview = true; KeyDown += (_, e) => { if (e.KeyCode == Keys.Escape && !DangNhapMaTuManKhoa) CloseForReal(); }; }
        KhoiTaoChonTen();
        FormClosed += (_, _) => { keep.Dispose(); _dongHo.Dispose(); };
    }

    private void DatGocChu()
    {
        _gio.Location = new Point(ClientSize.Width - _gio.Width - UI.Px(40), UI.Px(28));
        _chan.Location = new Point(UI.Px(24), ClientSize.Height - _chan.Height - UI.Px(20));
        DatGocChonTen();
    }

    private void GiuaKhoi()
    {
        if (_khoi == null) return;
        var h = _khoi.Height;
        var y = Math.Max(UI.Px(60), (_center.Height - h) / 2 - UI.Px(10));
        // #324 (1366×768 ở 150%): thẻ cao không được đè dòng chân trang, — đẩy thẻ lên (tối đa sát đỉnh màn)
        var day = ClientSize.Height - _chan.Height - UI.Px(24);
        y = Math.Max(UI.Px(16), Math.Min(y, day - h));
        _khoi.Location = new Point(Math.Max(0, (_center.Width - _khoi.Width) / 2), y);
    }

    /// <summary>#1175: WS_EX_COMPOSITED — cả cây control (thẻ PIN ~25 nút / chấm / chữ) vẽ xong ngoài màn rồi mới hiện MỘT lượt, Con không thấy khung lưới
    /// phím rồi thẻ trắng ô đen trên máy chậm. Khung giữa không cuộn bằng chép điểm ảnh (KhungCuonPanel) nên hợp với cờ này.</summary>
    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.ExStyle |= 0x02000000;   // WS_EX_COMPOSITED
            return cp;
        }
    }

    /// <summary>Nền tối ngọc sâu: gradient dọc + quầng sáng mềm sau thẻ (thiết kế: radial rgba(95,201,178,.275) ở 960,459).</summary>
    protected override void OnPaintBackground(PaintEventArgs e) => VeNenRieng(e.Graphics, true);

    private Bitmap? _nenBmp;   // nền gradient + quầng sáng dựng MỘT lần theo cỡ màn hình, mỗi lần vẽ chỉ chép ra

    public void VeNenRieng(Graphics g, bool ngoaiCung)
    {
        var r = ClientRectangle;
        if (r.Width <= 0 || r.Height <= 0) return;
        if (_nenBmp == null || _nenBmp.Width != r.Width || _nenBmp.Height != r.Height)
        {
            _nenBmp?.Dispose();
            _nenBmp = new Bitmap(r.Width, r.Height, System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            using var bg = Graphics.FromImage(_nenBmp);
            using (var lg = new LinearGradientBrush(r, Clay.ThanChi, Color.FromArgb(0x07, 0x10, 0x1f), 90f))
                bg.FillRectangle(lg, r);
            bg.SmoothingMode = SmoothingMode.AntiAlias;
            var q = new RectangleF(r.Width * 0.2f, r.Height * 0.05f, r.Width * 0.6f, r.Height * 0.75f);
            using var qp = new GraphicsPath();
            qp.AddEllipse(q);
            using var pg = new PathGradientBrush(qp) { CenterColor = Clay.A(34, Clay.Kim), SurroundColors = new[] { Clay.A(0, Clay.ThanChi) } };
            bg.FillEllipse(pg, q);
        }
        if (ngoaiCung) g.Clear(Clay.ThanChi);   // #1175: nền nhớ của control nằm (một phần) ngoài vùng client vẫn kín — màu đỉnh gradient
        g.DrawImage(_nenBmp, new Rectangle(0, 0, r.Width, r.Height));   // theo ô pixel, không theo dpi của bitmap (màn 125–200%)
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { _nenBmp?.Dispose(); _nenBmp = null; }
        base.Dispose(disposing);
    }

    public void Apply(TrayState s)
    {
        bool dem = s.LockGraceLeftSec is > 0;
        _matMangTu = s.OfflineSince;
        // 06/11 (L13): chưa ai đăng nhập ⇒ «Ai đang dùng máy?» (chọn tên + PIN / Ba Mẹ nhập mã) — LockForm.ChonTen.cs
        if (ApChonTen(s)) return;
        var khoaToi = s.LockReason == LockReasons.Khoa ? GioHienThi.KhoaToi(s.KhoaHetLuc, s.BietHanKhoa, DateTimeOffset.Now, GioHienThi.Mui(s.Tz, s.TzPhut)) : null;   // #978
        var m = ManKhoaView.For(s.LockReason, s.ChildName, s.Offline && MoTamOffline.MoDuocKhoa(s.LockReason), ManKhoaView.KhoaLucCau(s.KhoaLuc), khoaToi: khoaToi);
        var khoa = string.Join("|", m.Tieu, m.Phu, m.Phu2, m.DemNguoc, m.SaoDong, m.MatMang, string.Join(",", m.Nut.Select(n => n.Ma + n.Chu + (n.Chinh ? "*" : ""))), s.ChildName);
        if (khoa != _khoa && !DangNhapMaTuManKhoa)
        {
            _khoa = khoa;
            _chan.Text = ManKhoaView.ChanTrang(s.ChildName, ManChonTenView.TenMayThat());
            Dung(m);
        }
        if (s.LockGraceLeftSec.HasValue) _count.Text = TrayView.FormatClock(s.LockGraceLeftSec.Value);
        if (s.LockGraceLeftSec == 0 && !_locking)
        {
            _locking = true;
            TuDangXuatKhay.TuKhoaLuc = DateTimeOffset.Now;   // #1006: khoá do AiiGrow (hết giờ) — không phải bé bấm Win+L, không tự đăng xuất
            UI.LockWorkStation();
        }
        else if (dem) _locking = false;
    }

    /// <summary>15/11 màn «Sắp hết sao» / «Hết sao» (<see cref="ChiBao"/>): khay dựng nội dung (<see cref="HetSaoView"/>), <paramref name="giayCon"/> = đếm ngược.</summary>
    /// <param name="dangDung">Máy dùng chung có bé đang dùng ⇒ chân «&lt;tên&gt; đang dùng» (them-uqukvnas).</param>
    public void ApHetSao(ManKhoa m, string tenCon, int? giayCon, DateTimeOffset? matMangTu, bool dangDung = false)
    {
        _matMangTu = matMangTu;
        var khoa = string.Join("|", m.Tieu, m.Phu, m.Phu2, m.DemNguoc, m.SaoDong, m.MatMang, string.Join(",", m.Nut.Select(n => n.Ma + n.Chu + (n.Chinh ? "*" : ""))), tenCon, dangDung);
        if (khoa != _khoa && !DangNhapMaTuManKhoa)
        {
            _khoa = khoa;
            _chan.Text = ManKhoaView.ChanTrang(tenCon, dangDung, ManChonTenView.TenMayThat());
            Dung(m);
        }
        if (giayCon is int g) _count.Text = TrayView.FormatClock(g);
    }

    // ------------------------------------------------------------------ dựng

    private void Dung(ManKhoa m)
    {
        string? giuMa;
        using (KhongNhay.DungVe(_center))   // #308: dựng lại thẻ không lộ nền trống giữa chừng
            giuMa = DungTrong(m);
        // đặt lại mã đang gõ (có Focus) SAU khi bật vẽ lại — trong khối tắt vẽ control chưa nhận tiêu điểm được
        if (_code != null && !string.IsNullOrEmpty(giuMa)) _code.MaDangGo = giuMa;
    }

    /// <summary>Dựng thẻ (gọi trong khối tắt vẽ). → mã Con đang gõ dở ở thẻ cũ.</summary>
    private string? DungTrong(ManKhoa m)
    {
        _center.SuspendLayout();
        if (_khoi != null) { _center.Controls.Remove(_khoi); if (_count.Parent != null) _count.Parent.Controls.Remove(_count); _khoi.Dispose(); }
        var giuMa = _code?.MaDangGo;   // Ba Mẹ đang đọc mã cho Con gõ mà thẻ dựng lại ⇒ không mất số đã gõ
        _code = null;
        _m = m;
        _gon = false;
        _khoi = m.MatMang ? DungMatMang(m) : DungThuong(m);
        _center.Controls.Add(_khoi);
        _center.ResumeLayout(true);
        if (!m.MatMang && _center.ClientSize.Height > 0 && _khoi.Height > _center.ClientSize.Height - UI.Px(16))
        {
            // không vừa ⇒ dựng lại bản gọn (cuộn trên màn khoá dễ lộ nền đen + giấu nút dưới cùng)
            _center.SuspendLayout();
            _center.Controls.Remove(_khoi);
            if (_count.Parent != null) _count.Parent.Controls.Remove(_count);
            _khoi.Dispose();
            _gon = true;
            _khoi = DungThuong(m);
            _center.Controls.Add(_khoi);
            _center.ResumeLayout(true);
        }
        GiuaKhoi();
        DatGocChu();
        return giuMa;
    }

    private ClayFlow TheMoi(int rong, bool giua)
    {
        var the = new ClayFlow
        {
            AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, BoGoc = UI.Px(36), WrapContents = false, FlowDirection = FlowDirection.TopDown,
            Padding = VeThe.Pad(UI.Px(giua ? 56 : 52), UI.Px(36), UI.Px(giua ? 56 : 52), UI.Px(32)),
        };
        var w = rong - the.Padding.Horizontal;
        the.MinimumSize = new Size(rong, 0);
        the.MaximumSize = new Size(rong, 0);
        the.Tag = w;
        return the;
    }

    private static Label Chu(string text, float pt, bool dam, Color mau, int rong, bool giua)
    {
        var l = UI.Text(text, pt, dam, mau, rong);
        if (giua) { l.AutoSize = false; l.Width = rong; l.TextAlign = ContentAlignment.TopCenter; l.Height = TextRenderer.MeasureText(text, l.Font, new Size(rong, 0), TextFormatFlags.WordBreak).Height + UI.Px(4); }
        return l;
    }

    /// <summary>Thẻ giữa 600 px (con-het-gio 06–10).</summary>
    private Control DungThuong(ManKhoa m)
    {
        var the = TheMoi(UI.Px(600) + VeThe.LeBong.Horizontal, true);
        if (_gon) the.Padding = VeThe.Pad(UI.Px(40), UI.Px(18), UI.Px(40), UI.Px(14));
        int w = (int)the.Tag!;
        if (_gon) w = UI.Px(600) + VeThe.LeBong.Horizontal - the.Padding.Horizontal;
        var rob = KhoiThietKe.Rob(m.Rob, _gon ? 80 : 170);
        rob.Margin = new Padding((w - rob.Width) / 2, 0, 0, 0);
        the.Controls.Add(rob);
        var td = Chu(m.Tieu, _gon ? 22f : 33f, true, UI.Ink, w, true); td.Margin = new Padding(0, UI.Px(_gon ? 4 : 14), 0, 0);
        the.Controls.Add(td);
        var ph = Chu(m.Phu, _gon ? 13f : 17f, false, UI.Muted, w, true); ph.Margin = new Padding(0, UI.Px(6), 0, 0);
        the.Controls.Add(ph);
        // dòng phụ 2 nhỏ (Bàn 19px) chỉ trên thẻ Ba Mẹ khoá; các thẻ khác giữ cỡ cũ (#302/#315)
        var baMeKhoa = m.Nut.Any(n => n.Chinh);
        if (m.Phu2 != null) { var p2 = Chu(m.Phu2, _gon ? (baMeKhoa ? 11.5f : 13f) : (baMeKhoa ? 14.25f : 17f), false, UI.Muted, w, true); p2.Margin = new Padding(0, UI.Px(2), 0, 0); the.Controls.Add(p2); }
        if (m.DemNguoc)
        {
            _count.Font = UI.F(_gon ? 44f : 78f, FontStyle.Bold);
            _count.AutoSize = false; _count.Width = w; _count.Height = UI.Px(_gon ? 64 : 112); _count.TextAlign = ContentAlignment.MiddleCenter;
            _count.Margin = new Padding(0, UI.Px(8), 0, 0);
            the.Controls.Add(_count);
        }
        if (m.SaoDong != null)
        {
            var sao = new ChipClay(m.SaoDong, Clay.DiemSoft, Clay.DiemInk, Anh3D.Icon("sao"), kim: true) { Font = UI.F(13.5f, FontStyle.Bold) };
            sao.Height = UI.Px(40);
            sao.Width = TextRenderer.MeasureText(m.SaoDong, sao.Font).Width + UI.Px(56);
            sao.Margin = new Padding((w - sao.Width) / 2, UI.Px(_gon ? 6 : 14), 0, 0);
            the.Controls.Add(sao);
        }
        // Hai nút lớn (cao 64, chữ 22px) rồi hàng liên kết chữ.
        // #307 (cmt-khoa-ba-me-khoa): nút đánh dấu Chinh («Nhắn Ba Mẹ» khi Ba Mẹ khoá) cũng là nút lớn xanh
        var lon = m.Nut.Where(n => n.Ma is HetSaoView.LamNhiemVu or HetSaoView.XinVay || n.Chinh).ToList();
        for (int i = 0; i < lon.Count; i++)
        {
            var n = lon[i];
            var b = KhoiCon.Nut(n.Chu, i == 0, w, n.Icon, _gon ? 48 : 64, _gon ? 13f : 16.5f);
            b.Margin = new Padding(0, UI.Px(_gon ? (i == 0 ? 10 : 6) : (i == 0 ? 28 : 16)), 0, 0);
            b.Click += (_, _) => Bam?.Invoke(n.Ma);
            the.Controls.Add(b);
        }
        var con = m.Nut.Where(n => !lon.Contains(n)).ToList();
        // hàng 2 (chữ xám): «Đổi người · Ba Mẹ mở máy» (con-het-gio 07) / «Ba Mẹ dùng máy»
        static bool HangHai(NutKhoa n) => n.Ma is ManKhoaView.BaMeDungMay or ManKhoaView.DoiBe;
        var xanh = con.Where(n => !HangHai(n)).ToList();
        if (xanh.Count > 0) the.Controls.Add(HangLienKet(xanh, w, UI.Px(14)));
        if (con.Any(HangHai)) the.Controls.Add(HangLienKet(con.Where(HangHai).ToList(), w, UI.Px(2)));
        return the;
    }

    private FlowLayoutPanel HangLienKet(List<NutKhoa> ds, int w, int tren)
    {
        var hang = KhoiCon.Hang();
        foreach (var n in ds)
        {
            var mau = n.Ma is ManKhoaView.BaMeDungMay or ManKhoaView.DoiBe ? Clay.Chu2 : Clay.KimInk;
            var lk = KhoiCon.LienKet(n.Chu, n.Icon, () => BamNut(n.Ma), _gon ? 11.5f : 15f, mau);
            lk.Margin = new Padding(UI.Px(20), 0, UI.Px(20), 0);
            hang.Controls.Add(lk);
        }
        var rong = hang.PreferredSize.Width;
        hang.Margin = new Padding(Math.Max(0, (w - rong) / 2), tren, 0, 0);
        return hang;
    }

    private void BamNut(string ma)
    {
        // 06/11 (L13): «Ba Mẹ dùng máy» ⇒ Ba Mẹ nhập mã mở máy ngay trên màn khoá (con-ngay-thuong 06) — không còn Win+L
        if (ma == ManKhoaView.BaMeDungMay) { MoBaMeNhapMa(tuManKhoa: true); return; }
        Bam?.Invoke(ma);
    }

    /// <summary>Mất mạng (con-mat-mang 02): Grow ngủ + bong bóng bên trái, thẻ 640 trái-căn bên phải.</summary>
    private Control DungMatMang(ManKhoa m)
    {
        var hang = KhoiCon.Hang();
        var trai = KhoiCon.Cot();
        var bong = new ClayFlow { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, BoGoc = UI.Px(24), Padding = VeThe.Pad(UI.Px(20), UI.Px(12), UI.Px(20), UI.Px(12)) };
        var cb = UI.Text(ManKhoaView.MatMangDau, 15f, true, UI.Ink, UI.Px(360)); cb.Margin = Padding.Empty;
        bong.Controls.Add(cb);
        bong.Margin = new Padding(UI.Px(10), UI.Px(150), 0, 0);
        trai.Controls.Add(bong);
        var rob = KhoiThietKe.Rob("ngu", 420);
        trai.Controls.Add(rob);
        trai.Margin = new Padding(0, 0, UI.Px(30), 0);
        hang.Controls.Add(trai);

        var the = TheMoi(UI.Px(640) + VeThe.LeBong.Horizontal, false);
        int w = (int)the.Tag!;
        var dau = KhoiCon.Hang();
        var dia = new ClayIcon { Size = new Size(UI.Px(96), UI.Px(96)), MauVien = Clay.The, Hinh = Anh3D.Icon("khoa"), Margin = Padding.Empty };
        dau.Controls.Add(dia);
        var chip = new ChipClay(ManKhoaView.MatMangChip((_matMangTu ?? DateTimeOffset.Now).ToLocalTime()), Clay.CanhSoft, Clay.Canh) { Font = UI.F(12f, FontStyle.Bold) };
        chip.Height = UI.Px(36);
        chip.Width = TextRenderer.MeasureText(chip.Text, chip.Font).Width + UI.Px(34);
        chip.Margin = new Padding(Math.Max(0, w - dia.Width - chip.Width), UI.Px(30), 0, 0);
        dau.Controls.Add(chip);
        the.Controls.Add(dau);
        var td = UI.Text(m.Tieu, 31.5f, true, UI.Ink, w); td.Margin = new Padding(0, UI.Px(16), 0, 0);
        the.Controls.Add(td);
        var ph = UI.Text(m.Phu, 15.75f, false, UI.Muted, w); ph.Margin = new Padding(0, UI.Px(4), 0, UI.Px(12));
        the.Controls.Add(ph);
        foreach (var n in m.Nut)
        {
            var b = KhoiCon.Nut(n.Chu, true, w, n.Icon, 56, 15f);
            b.Click += (_, _) => Bam?.Invoke(n.Ma);
            the.Controls.Add(b);
        }
        if (m.Phu2 != null) the.Controls.Add(UI.Text(m.Phu2, 12.75f, false, UI.Muted, w));
        the.Controls.Add(new Panel { Height = 1, Width = w, BackColor = UI.Border, Margin = new Padding(0, UI.Px(10), 0, UI.Px(16)) });
        _code = new OfflineCodePanel(w, UI.Ink, UI.Muted, ManKhoaView.BaMeOCanh, ManKhoaView.DocMa, ManKhoaView.NutDangXuat, 15f);   // #1095: mã ⇒ đăng xuất
        the.Controls.Add(_code);
        var winL = UI.Text(ManKhoaView.WinL, 12f, false, UI.Muted, w); winL.Margin = new Padding(0, UI.Px(12), 0, 0);
        the.Controls.Add(winL);
        _chan.Text = ManKhoaView.ChanMatMang;   // Bàn cmt-khoa-mat-mang: «AiiGrow · máy này do Ba Mẹ quản lý»
        hang.Controls.Add(the);
        return hang;
    }

    /// <summary>Dựng màn khoá, nối sự kiện (<paramref name="noi"/>), hiện và áp trạng thái — một chỗ cho khay và bộ đo chớp (chup-man kiem-chop-1210).</summary>
    public static LockForm Hien(TrayState s, Action<LockForm>? noi = null)
    {
        var f = new LockForm();
        noi?.Invoke(f);
        f.Show();
        f.Apply(s);
        return f;
    }

    public void CloseForReal()
    {
        _allowClose = true;
        Close();
    }
}
