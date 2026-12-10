using System.Runtime.InteropServices;

namespace AiiGrow.Tray;

/// <summary>
/// #1175: cuộn KHÔNG chép điểm ảnh. AutoScroll của WinForms cuộn bằng ScrollWindowEx(SW_SCROLLCHILDREN): Windows chép khối điểm ảnh cũ rồi mới chờ từng
/// HWND con (thẻ, nút, icon) vẽ dải mới — cuộn nhanh (touchpad / bánh xe tốc độ cao gửi nhiều bước nhỏ) chép chồng lên vùng chưa vẽ ⇒ mép thẻ lặp, chữ
/// nhoè đôi, mảng đen. Ở đây: các bước bánh xe đang chờ gộp thành MỘT vị trí đích mỗi khung hình (~16 ms); đặt vị trí trong lúc tắt vẽ (WM_SETREDRAW)
/// nên ScrollWindowEx không chép gì ra màn, rồi vẽ lại cả khung một lượt từ nền đã nhớ (NenCache). Kéo thanh cuộn (WM_VSCROLL) cũng đi đường này.
/// </summary>
internal sealed class CuonGop : IDisposable
{
    private const int WmSetRedraw = 0x000B;
    private const uint RdwInvalidate = 0x0001, RdwErase = 0x0004, RdwAllChildren = 0x0080, RdwUpdateNow = 0x0100, RdwFrame = 0x0400;
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool RedrawWindow(IntPtr hWnd, IntPtr rcUpdate, IntPtr hrgnUpdate, uint flags);

    private readonly ScrollableControl _c;
    private readonly System.Windows.Forms.Timer _t = new() { Interval = 16 };
    private int? _dich;
    private bool _tat;

    public CuonGop(ScrollableControl c)
    {
        _c = c;
        _t.Tick += (_, _) => Ap();
    }

    private int ViTri => -_c.AutoScrollPosition.Y;
    private int ToiDa => Math.Max(0, _c.DisplayRectangle.Height - _c.ClientSize.Height);

    /// <summary>Bánh xe: true = đã nhận (không chuyển cho ScrollableControl). Cùng bước như WinForms: mỗi nấc (120) = 120 px.</summary>
    public bool BanhXe(MouseEventArgs e)
    {
        if (!_c.AutoScroll || !_c.VerticalScroll.Visible || !_c.IsHandleCreated) return false;
        _dich = Math.Clamp((_dich ?? ViTri) - e.Delta, 0, ToiDa);
        if (e is HandledMouseEventArgs h) h.Handled = true;
        if (!_t.Enabled) _t.Start();
        return true;
    }

    /// <summary>Áp vị trí đích đang chờ (mỗi nhịp timer — các bước dồn trong khung hình chỉ vẽ một lần).</summary>
    private void Ap()
    {
        _t.Stop();
        if (_dich is not int y || _c.IsDisposed) { _dich = null; return; }
        _dich = null;
        y = Math.Clamp(y, 0, ToiDa);
        if (y == ViTri) return;
        TatVe();
        try { _c.AutoScrollPosition = new Point(-_c.AutoScrollPosition.X, y); }
        finally { BatVe(); }
    }

    /// <summary>Thanh cuộn kéo / bấm: bỏ bước bánh xe đang chờ (vị trí do thanh cuộn quyết).</summary>
    public void BoCho() { _dich = null; _t.Stop(); }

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
        var ve = CoAnhEmDe() && _c.Parent is { IsHandleCreated: true, IsDisposed: false } cha ? (Control)cha : _c;
        using (FormMuot.VeGopTam(_c))   // #1210: khung sau khi cuộn đưa ra màn một lần
            RedrawWindow(ve.Handle, IntPtr.Zero, IntPtr.Zero, RdwErase | RdwFrame | RdwInvalidate | RdwAllChildren | RdwUpdateNow);
    }

    private bool CoAnhEmDe()
    {
        if (_c.Parent == null) return false;
        foreach (Control a in _c.Parent.Controls)
            if (!ReferenceEquals(a, _c) && a.Visible && a.Bounds.IntersectsWith(_c.Bounds)) return true;
        return false;
    }

    public void Dispose() => _t.Dispose();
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

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == CuonGopMsg.WmVScroll && AutoScroll)
        {
            _gop.BoCho();
            _gop.TatVe();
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
            _gop.BoCho();
            _gop.TatVe();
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
