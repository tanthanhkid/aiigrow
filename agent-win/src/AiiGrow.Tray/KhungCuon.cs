using System.Runtime.InteropServices;

namespace AiiGrow.Tray;

/// <summary>
/// #1175: cuộn KHÔNG chép điểm ảnh. AutoScroll của WinForms cuộn bằng ScrollWindowEx(SW_SCROLLCHILDREN): Windows chép khối điểm ảnh cũ rồi mới chờ từng
/// HWND con (thẻ, nút, icon) vẽ dải mới — cuộn nhanh (touchpad / bánh xe tốc độ cao gửi nhiều bước nhỏ) chép chồng lên vùng chưa vẽ ⇒ mép thẻ lặp, chữ
/// nhoè đôi, mảng đen. Ở đây: các bước bánh xe dồn trong một khung hình (~16 ms) gộp thành MỘT vị trí đích; đặt vị trí trong lúc tắt vẽ (WM_SETREDRAW)
/// nên ScrollWindowEx không chép gì ra màn, rồi vẽ lại cả khung một lượt từ nền đã nhớ (NenCache). Kéo thanh cuộn (WM_VSCROLL) cũng đi đường này.
/// </summary>
/// <remarks>#1295 (video máy Con 0.2.62, Nhiệm vụ của con: lướt «đứng hình rồi nhảy một đoạn», thẻ bị cắt ngang / bóng thành vệt lệch chỗ):
/// (1) Vị trí trước đây CHỈ áp trong WM_TIMER — Windows chỉ sinh WM_TIMER khi hàng đợi trống, nên lúc touchpad / bánh xe gửi bước liên tục timer bị bỏ
///     đói: danh sách đứng yên tới khi tay dừng rồi nhảy cả đoạn. Giờ bước bánh xe tự áp ngay nếu đã qua một khung hình kể từ lần áp trước; timer chỉ
///     áp nốt bước cuối còn chờ.
/// (2) Lượt vẽ sau mỗi bước trước đây bật / tắt WS_EX_COMPOSITED của CẢ cửa sổ (SWP_FRAMECHANGED) trong cùng một lời gọi — cờ tắt trước khi Windows kịp
///     vẽ gộp, các HWND con (thân thẻ, chữ, nút) vẽ lần lượt, DWM ghép giữa chừng ⇒ khung có thẻ vẽ dở. Giờ chính khung cuộn mang WS_EX_COMPOSITED suốt
///     lượt cuộn (tắt sau ~250 ms không cuộn): cả cây con vẽ vào một bộ đệm rồi đưa ra màn MỘT lần mỗi bước. Cửa sổ đã có cờ thường trực (màn khoá) hoặc
///     khung có ô nhập chữ đang hiện (cờ làm ô nhập vẽ lại liên tục — xem FormMuot.VeGopLuonLuon) ⇒ không bật.</remarks>
internal sealed class CuonGop : IDisposable
{
    private const int WmSetRedraw = 0x000B;
    private const uint RdwInvalidate = 0x0001, RdwErase = 0x0004, RdwAllChildren = 0x0080, RdwUpdateNow = 0x0100, RdwFrame = 0x0400;
    /// <summary>Một khung hình — các bước bánh xe đến sớm hơn thế sau lần áp trước được dồn.</summary>
    private const long KhungMs = 16;
    /// <summary>Không cuộn thêm chừng này thì bỏ WS_EX_COMPOSITED của khung cuộn.</summary>
    private const int NghiMs = 250;
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool RedrawWindow(IntPtr hWnd, IntPtr rcUpdate, IntPtr hrgnUpdate, uint flags);

    private readonly ScrollableControl _c;
    private readonly System.Windows.Forms.Timer _t = new() { Interval = (int)KhungMs };
    private readonly System.Windows.Forms.Timer _nghi = new() { Interval = NghiMs };
    private readonly System.Diagnostics.Stopwatch _dongHo = System.Diagnostics.Stopwatch.StartNew();
    private long _lanApMs = -KhungMs;
    private int? _dich;
    private bool _tat, _gop;

    public CuonGop(ScrollableControl c)
    {
        _c = c;
        _t.Tick += (_, _) => Ap();
        _nghi.Tick += (_, _) => TatGop();
    }

    private int ViTri => -_c.AutoScrollPosition.Y;
    private int ToiDa => Math.Max(0, _c.DisplayRectangle.Height - _c.ClientSize.Height);

    /// <summary>Số lần đã áp vị trí ngay trong bước bánh xe (không chờ timer) — bộ kiểm chup-man kiem-cuon-1175 (c) đọc.</summary>
    internal int LanApNgay { get; private set; }

    /// <summary>Bánh xe: true = đã nhận (không chuyển cho ScrollableControl). Cùng bước như WinForms: mỗi nấc (120) = 120 px.</summary>
    public bool BanhXe(MouseEventArgs e)
    {
        if (!_c.AutoScroll || !_c.VerticalScroll.Visible || !_c.IsHandleCreated) return false;
        _dich = Math.Clamp((_dich ?? ViTri) - e.Delta, 0, ToiDa);
        DoCuon.Nhan(_c, _dich.Value, _dich.Value != ViTri);   // #1315: chỉ ghi khi bật AIIGROW_DO_CUON (CI lướt máy yếu)
        if (e is HandledMouseEventArgs h) h.Handled = true;
        // #1295: đã qua một khung hình kể từ lần áp trước ⇒ áp ngay (không trông vào WM_TIMER — bị bỏ đói khi bước bánh xe đến liên tục)
        if (_dongHo.ElapsedMilliseconds - _lanApMs >= KhungMs) { LanApNgay++; Ap(); }
        else if (!_t.Enabled) _t.Start();
        return true;
    }

    /// <summary>Áp vị trí đích đang chờ — các bước dồn trong khung hình chỉ vẽ một lần.</summary>
    private void Ap()
    {
        _t.Stop();
        if (_dich is not int y || _c.IsDisposed) { _dich = null; return; }
        _dich = null;
        y = Math.Clamp(y, 0, ToiDa);
        if (y == ViTri) return;
        DoCuon.Ap(_c, y);   // #1315: chỉ ghi khi bật AIIGROW_DO_CUON
        BatGop();
        TatVe();
        try { _c.AutoScrollPosition = new Point(-_c.AutoScrollPosition.X, y); }
        finally { BatVe(); }
        // tính từ lúc vẽ xong: máy chậm vẽ mất hơn một khung thì bước kế tiếp dồn lại, không xếp hàng lượt vẽ
        _lanApMs = _dongHo.ElapsedMilliseconds;
    }

    /// <summary>Thanh cuộn kéo / bấm: bỏ bước bánh xe đang chờ (vị trí do thanh cuộn quyết).</summary>
    public void BoCho() { _dich = null; _t.Stop(); }

    /// <summary>Kéo / bấm thanh cuộn (WM_VSCROLL), gọi TRƯỚC khi chuyển thông điệp cho ScrollableControl (sau đó <see cref="BatVe"/>): bỏ bước bánh xe
    /// đang chờ, bật vẽ gộp, tắt vẽ trong lúc đặt vị trí.</summary>
    public void TruocThanhCuon()
    {
        BoCho();
        BatGop();
        TatVe();
    }

    public void TatVe()
    {
        if (_tat || !_c.IsHandleCreated || !_c.Visible) return;
        _tat = true;
        SendMessage(_c.Handle, WmSetRedraw, IntPtr.Zero, IntPtr.Zero);
    }

    public void BatVe()
    {
        if (!_tat) return;
        _tat = false;
        if (_c.IsDisposed || !_c.IsHandleCreated) return;
        SendMessage(_c.Handle, WmSetRedraw, (IntPtr)1, IntPtr.Zero);
        // Lúc tắt vẽ Windows coi khung là ẩn: control anh em nằm đè lên khung (đồng hồ, chip của màn khoá — xem KhongNhay) không được vẽ lại nếu chỉ vẽ khung
        // ⇒ có anh em đè lên thì vẽ lại cả cha; không thì chỉ khung (cuộn danh sách app Con không vẽ lại thanh bên).
        // #1295: khung mang WS_EX_COMPOSITED (BatGop) ⇒ RDW_UPDATENOW vẽ cả cây con vào bộ đệm của khung rồi đưa ra màn một lần.
        var ve = KhongNhay.CoAnhEmDe(_c) && _c.Parent is { IsHandleCreated: true, IsDisposed: false } cha ? (Control)cha : _c;
        RedrawWindow(ve.Handle, IntPtr.Zero, IntPtr.Zero, RdwErase | RdwFrame | RdwInvalidate | RdwAllChildren | RdwUpdateNow);
        DoCuon.Da(_c, ViTri);   // #1315: chỉ ghi khi bật AIIGROW_DO_CUON
    }

    /// <summary>#1295: bật WS_EX_COMPOSITED cho chính khung cuộn trong lượt cuộn (hẹn tắt sau <see cref="NghiMs"/> không cuộn).</summary>
    private void BatGop()
    {
        if (_gop) { _nghi.Stop(); _nghi.Start(); return; }
        if (!_c.IsHandleCreated || _c.IsDisposed || !_c.Visible) return;
        if (_c.FindForm() is { IsHandleCreated: true } f && (FormMuot.KieuMoRong(f.Handle) & FormMuot.WsExComposited) != 0) return;   // màn khoá: cả cửa sổ đã gộp
        // ô nhập chữ trong khung (Tin nhắn: «Con tự nhắn Ba Mẹ…»): cờ làm ô nhập vẽ lại liên tục (#1210, ~1900 lần / 2 s) — không chỉ lúc đang gõ.
        // Vòng vẽ lại đó lại bỏ đói luôn timer tắt cờ (WM_PAINT được lấy trước WM_TIMER) ⇒ cờ thành thường trực, treo như #1175. Có ô nhập đang hiện ⇒ không bật.
        if (CoONhap(_c)) return;
        var cu = FormMuot.KieuMoRong(_c.Handle);
        if ((cu & FormMuot.WsExComposited) != 0) return;
        FormMuot.DatKieuMoRong(_c.Handle, cu | FormMuot.WsExComposited);
        _gop = true;
        _nghi.Start();
    }

    private static bool CoONhap(Control cha)
    {
        foreach (Control x in cha.Controls)
            if (x.Visible && (x is TextBoxBase || CoONhap(x))) return true;
        return false;
    }

    private void TatGop()
    {
        _nghi.Stop();
        if (!_gop) return;
        _gop = false;
        if (_c.IsDisposed || !_c.IsHandleCreated) return;
        FormMuot.DatKieuMoRong(_c.Handle, FormMuot.KieuMoRong(_c.Handle) & ~(long)FormMuot.WsExComposited);
    }

    public void Dispose()
    {
        _t.Dispose();
        _nghi.Dispose();
    }
}

internal static class CuonGopMsg
{
    public const int WmVScroll = 0x0115;
}

/// <summary>FlowLayoutPanel cuộn không chép điểm ảnh (#1175) — vùng nội dung app Con, thanh bên khi thấp.</summary>
internal class KhungCuon : FlowLayoutPanel
{
    private readonly CuonGop _gop;

    public KhungCuon()
    {
        _gop = new CuonGop(this);
        DoubleBuffered = true;
    }

    protected override void OnMouseWheel(MouseEventArgs e)
    {
        if (!_gop.BanhXe(e)) base.OnMouseWheel(e);
    }

    /// <summary>Bỏ bước bánh xe đang chờ gộp — đổi màn rồi về đầu thì nhịp ~16 ms sau không kéo màn mới tới vị trí của màn cũ.</summary>
    public void BoCuonCho() => _gop.BoCho();

    /// <summary>Số lần bước bánh xe áp vị trí ngay (#1295) — bộ kiểm chup-man.</summary>
    internal int LanApNgay => _gop.LanApNgay;

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == CuonGopMsg.WmVScroll && AutoScroll)
        {
            _gop.TruocThanhCuon();
            try { base.WndProc(ref m); }
            finally { _gop.BatVe(); }
            return;
        }
        base.WndProc(ref m);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _gop.Dispose();
        base.Dispose(disposing);
    }
}

/// <summary>Panel cuộn không chép điểm ảnh (#1175) — khung giữa màn khoá (vị trí thẻ tự đặt), khung lưới «Xin thêm app».</summary>
internal class KhungCuonPanel : Panel
{
    private readonly CuonGop _gop;

    public KhungCuonPanel()
    {
        _gop = new CuonGop(this);
        DoubleBuffered = true;
    }

    protected override void OnMouseWheel(MouseEventArgs e)
    {
        if (!_gop.BanhXe(e)) base.OnMouseWheel(e);
    }

    /// <summary>Nội dung được dựng lại (gỡ khối cũ — màn khoá đổi chọn tên ⇒ thẻ PIN, lưới «Xin thêm app» dựng lại) ⇒ bỏ bước bánh xe đang chờ gộp,
    /// nhịp ~16 ms sau không kéo khối mới tới vị trí của khối cũ.</summary>
    protected override void OnControlRemoved(ControlEventArgs e)
    {
        _gop.BoCho();
        base.OnControlRemoved(e);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == CuonGopMsg.WmVScroll && AutoScroll)
        {
            _gop.TruocThanhCuon();
            try { base.WndProc(ref m); }
            finally { _gop.BatVe(); }
            return;
        }
        base.WndProc(ref m);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _gop.Dispose();
        base.Dispose(disposing);
    }
}
