using AiiGrow.ClayUi;
using AiiGrow.Core;

namespace AiiGrow.Tray;

// Thiết kế chốt 06/11 (L13 — docs/thiet-ke-chot/con-ngay-thuong 06–08): máy dùng chung, ai đang dùng máy.

/// <summary>«Đổi người / Đăng xuất» (con-ngay-thuong 08): viên chữ + tên bé + «● Đang dùng máy này», hai nút Đổi người · Đăng xuất, «Ở lại».
/// #1029: máy riêng (một bé) ⇒ «Máy riêng của …» + cách Ba Mẹ thêm bé + «Đã hiểu» (Chon luôn null — không đăng xuất).</summary>
internal sealed class DoiBeHop : HopKhayCoBan
{
    /// <summary>true = «Đổi người», false = «Đăng xuất» (cả hai ⇒ máy về «Ai đang dùng máy?»); null = Ở lại.</summary>
    public bool? Chon { get; private set; }

    /// <param name="sao">15/11 (them-7puhbc72): «● Đang dùng · còn 18 sao» — null = không ghi số.</param>
    public DoiBeHop(string tenBe, bool mayRieng, int? sao = null) : base("AiiGrow", UI.Px(400))
    {
        var v = new VienTen { Chu = DangNhapView.ChuDau(tenBe), Size = new Size(UI.Px(72), UI.Px(72)) };
        v.Margin = new Padding((W - v.Width) / 2, UI.Px(6), 0, 0);
        Flow.Controls.Add(v);
        Flow.Controls.Add(Giua(UI.Text(string.IsNullOrWhiteSpace(tenBe) ? "Con" : tenBe, 15f, true, UI.Ink, W), 8));
        Flow.Controls.Add(Giua(UI.Text(sao is int s0 ? "● Đang dùng · còn " + SaoView.SoDu(s0) : "● Đang dùng máy này", 10.5f, true, Clay.NgocInk, W), 2));
        if (mayRieng)
        {
            // #1029: máy riêng không có màn chọn tên — đăng xuất xong máy tự vào lại đúng bé này ⇒ không đưa nút «Đăng xuất»;
            // nói rõ máy riêng và cách Ba Mẹ thêm bé để thành máy dùng chung
            Flow.Controls.Add(Giua(UI.Text(DoiBeView.TieuMayRieng(tenBe), 12f, true, UI.Ink, W), 16));
            Flow.Controls.Add(Giua(UI.Text(DoiBeView.GhiMayRieng(tenBe), 10.5f, false, UI.Muted, W), 6));
            Flow.Controls.Add(Giua(UI.Text(DoiBeView.CachThemBe, 10.5f, false, UI.Muted, W), 8));
            var hieu = KhoiCon.Nut(DoiBeView.NutHieu, true, W, "nha", 48, 12f);
            hieu.Margin = new Padding(0, UI.Px(14), 0, 0);
            hieu.Click += (_, _) => Close();
            Flow.Controls.Add(hieu);
            Xong();
            return;
        }
        var hai = KhoiCon.Hang();
        hai.Margin = new Padding(0, UI.Px(18), 0, 0);
        var rong = (W - UI.Px(12)) / 2;
        var doi = KhoiCon.Nut("Đổi người", false, rong, "nguoi", 56, 12f);
        doi.Margin = new Padding(0, 0, UI.Px(12), 0);
        doi.Click += (_, _) => { Chon = true; Close(); };
        hai.Controls.Add(doi);
        var ra = KhoiCon.Nut("Đăng xuất", false, rong, "khoa", 56, 12f);
        ra.Margin = Padding.Empty;
        ra.Click += (_, _) => { Chon = false; Close(); };
        hai.Controls.Add(ra);
        Flow.Controls.Add(hai);
        Flow.Controls.Add(Giua(UI.Text(DoiBeView.GhiMayChung(tenBe), 10.5f, false, UI.Muted, W), 10));
        var o = KhoiCon.Nut("Ở lại", true, W, "nha", 48, 12f);
        o.Margin = new Padding(0, UI.Px(12), 0, 0);
        o.Click += (_, _) => Close();
        Flow.Controls.Add(o);
        Xong();
    }

    private Label Giua(Label l, int tren)
    {
        l.AutoSize = false; l.Width = W; l.TextAlign = ContentAlignment.TopCenter;
        l.Height = TextRenderer.MeasureText(l.Text, l.Font, new Size(W, 0), TextFormatFlags.WordBreak).Height + UI.Px(4);
        l.Margin = new Padding(0, UI.Px(tren), 0, 0);
        return l;
    }
}

/// <summary>«Ba Mẹ nhập mã» từ app của Con (con-ngay-thuong 06): #1095 Ba Mẹ gõ mã 6 số ⇒ chỉ «Đăng xuất» (phiên Con kết thúc, máy về màn chọn tên).</summary>
internal sealed class BaMeMaHop : HopKhayCoBan
{
    private readonly TextBox _o = new() { Font = UI.F(20f, FontStyle.Bold), MaxLength = 6, TextAlign = HorizontalAlignment.Center, ShortcutsEnabled = true };
    private readonly Label _loi;
    private readonly Button _mo;
    private bool _busy;

    /// <summary>Đã đăng xuất (dịch vụ trả trạng thái mới — khay áp ngay).</summary>
    public PipeResponse? KetQua { get; private set; }

    public BaMeMaHop() : base("AiiGrow · Ba Mẹ nhập mã", UI.Px(425))
    {
        Flow.Controls.Add(KhoiCon.Dau("khien", KhoiCon.Mau.Ngoc, ManChonTenView.TieuBaMe, ManChonTenView.PhuBaMe, W));
        Flow.Controls.Add(ONhapClay.Boc(_o, W, new Padding(0, 0, 0, UI.Px(8))));
        _loi = UI.Text(ManChonTenView.GhiMa, 10.5f, false, UI.Muted, W);
        Flow.Controls.Add(_loi);
        Flow.Controls.Add(KhoiCon.DongIcon("nguoi", ManChonTenView.GhiDangXuat, W, true, Clay.NgocInk));
        _mo = KhoiCon.Nut(ManChonTenView.NutDangXuat, true, W, "nguoi");
        _mo.Enabled = false;
        _mo.Click += async (_, _) => await GuiAsync();
        Flow.Controls.Add(_mo);
        var de = KhoiCon.Nut("Để sau", false, W, null);
        de.Click += (_, _) => Close();
        Flow.Controls.Add(de);
        _o.KeyPress += (_, e) => { if (!char.IsControl(e.KeyChar) && !char.IsDigit(e.KeyChar)) e.Handled = true; };
        _o.TextChanged += (_, _) => _mo.Enabled = !_busy && new string(_o.Text.Where(char.IsDigit).ToArray()).Length == MaOffline.SoChuSo;
        _o.KeyDown += async (_, e) => { if (e.KeyCode == Keys.Enter && _mo.Enabled) { e.SuppressKeyPress = true; await GuiAsync(); } };
        Shown += (_, _) => _o.Focus();
        Xong();
    }

    private async Task GuiAsync()
    {
        if (_busy) return;
        _busy = true; _mo.Enabled = false; _mo.Text = ManChonTenView.DangDangXuat;
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.BaMeDangXuat, Code = _o.Text });
        _busy = false;
        if (IsDisposed) return;
        if (r.Ok) { KetQua = r; Close(); return; }
        var st = new ManChonTenState { Buoc = BuocChonTen.BaMeMa };
        ManChonTenView.KetQuaMa(st, false, r.Status, r.ConLan, r.ChoGiay, r.Error ?? r.Message);
        _loi.Text = st.Loi;
        _loi.ForeColor = Clay.Canh;
        _loi.Font = UI.F(10.5f, FontStyle.Bold);
        _o.Text = "";
        _mo.Text = ManChonTenView.NutDangXuat;
        _o.Focus();
    }
}

/// <summary>«Ba Mẹ đang dùng máy» (con-ngay-thuong 07): hộp nổi góc phải dưới — «Không trừ giờ của con», «Khoá lại» ⇒ máy về màn chọn tên.
/// Thu nhỏ (×) thì còn viên trên đầu màn hình + mục khay «Khoá lại».</summary>
internal sealed class BaMeDungForm : HopKhayCoBan
{
    private readonly Label _con;
    public event Action? KhoaLai;

    public BaMeDungForm() : base("AiiGrow · Ba Mẹ đang dùng máy", UI.Px(340))
    {
        StartPosition = FormStartPosition.Manual;
        TopMost = true;
        Flow.Controls.Add(KhoiCon.Dau("nguoi", KhoiCon.Mau.Ngoc, "Ba Mẹ đang dùng máy", null, W));
        Flow.Controls.Add(KhoiCon.Chips(W, new ChipClay(ManChonTenView.KhongTru.Replace("Ba Mẹ dùng thì không", "Không"), Clay.NgocSoft, Clay.NgocInk, Anh3D.Icon("dong_ho_cat"))
            { Font = UI.F(10.5f, FontStyle.Bold), Height = UI.Px(30), Width = UI.Px(220) }));
        Flow.Controls.Add(UI.Text("Máy mở hết cho Ba Mẹ. Xong việc thì bấm «Khoá lại» — máy về màn chọn tên.", 10.5f, false, UI.Muted, W));
        _con = UI.Text("", 10f, true, Clay.NgocInk, W);
        Flow.Controls.Add(_con);
        var k = KhoiCon.Nut("Khoá lại", true, W, "khoa");
        k.Click += (_, _) => KhoaLai?.Invoke();
        Flow.Controls.Add(k);
        Xong();
        Load += (_, _) => KhoiCon.GocPhaiDuoi(this);
    }

    /// <summary>Không cướp phím của Ba Mẹ khi hộp hiện lại.</summary>
    protected override bool ShowWithoutActivation => true;

    public void Den(DateTimeOffset den) => _con.Text = DangNhapView.DangDungBaMe(den, DateTimeOffset.Now);
}

/// <summary>Viên trên đầu màn hình «Ba Mẹ đang dùng · không trừ giờ của con» (con-ngay-thuong 07) — không nhận chuột / phím.</summary>
internal sealed class BaMeVienForm : Form
{
    private const int WsExNoActivate = 0x08000000, WsExTransparent = 0x20, WsExToolWindow = 0x80;

    public BaMeVienForm()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        BackColor = Clay.Ngoc;
        var chu = "Ba Mẹ đang dùng · không trừ sao của con";
        var f = UI.F(12.75f, FontStyle.Bold);
        var w = TextRenderer.MeasureText(chu, f).Width + UI.Px(70);
        Size = new Size(w, UI.Px(44));
        var icon = new PictureBox { Image = Anh3D.Icon("nguoi"), SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(UI.Px(18), UI.Px(10), UI.Px(24), UI.Px(24)), BackColor = Color.Transparent };
        var l = new Label { Text = chu, Font = f, ForeColor = Clay.NenSang, BackColor = Color.Transparent, AutoSize = false, UseMnemonic = false,
            TextAlign = ContentAlignment.MiddleLeft, Bounds = new Rectangle(UI.Px(50), 0, w - UI.Px(56), Height) };
        Controls.Add(icon); Controls.Add(l);
        Region = Region.FromHrgn(TaoBo(Width, Height, Height));
        Load += (_, _) =>
        {
            var wa = Screen.PrimaryScreen!.WorkingArea;
            Location = new Point(wa.Left + (wa.Width - Width) / 2, wa.Top + UI.Px(24));
        };
    }

    protected override bool ShowWithoutActivation => true;

    protected override CreateParams CreateParams
    {
        get { var cp = base.CreateParams; cp.ExStyle |= WsExNoActivate | WsExTransparent | WsExToolWindow; return cp; }
    }

    [System.Runtime.InteropServices.DllImport("gdi32.dll")]
    private static extern IntPtr CreateRoundRectRgn(int l, int t, int r, int b, int w, int h);

    private static IntPtr TaoBo(int w, int h, int bo) => CreateRoundRectRgn(0, 0, w + 1, h + 1, bo, bo);
}

/// <summary>#863: thẻ nhắc góc phải dưới trong phiên tài khoản quản trị — «Tài khoản quản trị chưa có mật khẩu», tên tài khoản,
/// «Đặt mật khẩu» (mở Settings › Accounts › Sign-in options) · «Để sau». Không cướp phím.</summary>
internal sealed class NhacQuanTriForm : HopKhayCoBan
{
    /// <summary>Ba Mẹ bấm «Đặt mật khẩu» / «Để sau» / × (đều hoãn như nhau). Khay đóng bằng mã, đăng xuất / tắt máy thì không gọi.</summary>
    public event Action? BaMeDong;
    private bool _daBao;

    public IReadOnlyList<string> Ten { get; }

    public NhacQuanTriForm(IReadOnlyList<string> ten) : base("AiiGrow · nhắc Ba Mẹ", UI.Px(360))
    {
        Ten = ten;
        StartPosition = FormStartPosition.Manual;
        Flow.Controls.Add(KhoiCon.Dau("canh_bao", KhoiCon.Mau.Cam, NhacQuanTriView.Tieu, NhacQuanTriView.Phu, W));
        Flow.Controls.Add(KhoiCon.DongIcon("nguoi", NhacQuanTriView.DongTen(ten), W, true, Clay.Canh));
        var hd = UI.Text(NhacQuanTriView.HuongDan, 10f, false, UI.Muted, W);
        hd.Margin = new Padding(0, 0, 0, UI.Px(10));
        Flow.Controls.Add(hd);
        var dat = KhoiCon.Nut(NhacQuanTriView.NutDat, true, W, "khoa");
        dat.Click += (_, _) =>
        {
            try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(NhacQuanTriView.CaiDat) { UseShellExecute = true })?.Dispose(); }
            catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); return; }   // không mở được Settings ⇒ giữ thẻ (hướng dẫn trên thẻ), không hoãn
            Bao();
            Close();
        };
        Flow.Controls.Add(dat);
        var sau = KhoiCon.Nut(NhacQuanTriView.NutDeSau, false, W, null);
        sau.Click += (_, _) => { Bao(); Close(); };
        Flow.Controls.Add(sau);
        // × của hộp = «Để sau» (Close() bằng mã cũng báo UserClosing ⇒ khay đóng bằng DongLang()); đăng xuất / tắt máy không tính là hoãn
        FormClosing += (_, e) => { if (e.CloseReason == CloseReason.UserClosing) Bao(); };
        Xong();
        Load += (_, _) => KhoiCon.GocPhaiDuoi(this);
    }

    private void Bao()
    {
        if (_daBao) return;
        _daBao = true;
        BaMeDong?.Invoke();
    }

    /// <summary>Khay đóng thẻ (hết mật khẩu trống / phiên đổi) — không tính là Ba Mẹ bấm «Để sau».</summary>
    public void DongLang()
    {
        _daBao = true;
        Close();
    }

    protected override bool ShowWithoutActivation => true;
}
