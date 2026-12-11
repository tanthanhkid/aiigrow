using System.Runtime.InteropServices;

namespace AiiGrow.Tray;

/// <summary>
/// #1210: cửa sổ cấp cao của khay (app Con, màn khoá, màn chặn, các hộp) hiện và đổi màn KHÔNG chớp.
///   • Đổi mục / dựng lại nội dung lúc bé đang dùng app: lớp ảnh màn cũ (<see cref="GiuAnhCu"/>) che trong lúc dựng + vẽ hết màn mới, gỡ lớp ⇒ đổi một lần —
///     không còn cảnh từng thẻ hiện dần, màn cũ lẫn màn mới, mảng trắng / đen giữa chừng. Cuộn (KhungCuon): WS_EX_COMPOSITED tạm (<see cref="VeGopTam"/>).
///   • Lần hiện (Show / hiện lại sau khi ẩn): cửa sổ được che với DWM (DWMWA_CLOAK) trong lúc hiện + vẽ hết mọi control, rồi mới mở che ⇒ khung đầu tiên Con
///     thấy là màn đã vẽ đủ, không phải nền trống / ô đen của cửa sổ mới rồi từng mảng.
/// </summary>
internal class FormMuot : Form
{
    private const int WsExComposited = 0x02000000;
    private const int DwmwaCloak = 13;
    private const uint RdwInvalidate = 0x0001, RdwErase = 0x0004, RdwAllChildren = 0x0080, RdwUpdateNow = 0x0100, RdwFrame = 0x0400;

    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);
    [DllImport("user32.dll")] private static extern bool RedrawWindow(IntPtr hWnd, IntPtr rcUpdate, IntPtr hrgnUpdate, uint flags);

    /// <summary>Cửa sổ đang che chờ mở che — lần hiện ngoài cùng (vd hộp chặn) mở che MỌI cửa sổ hiện kèm trong lúc đó (lớp mờ ManPhu hiện trong Load của hộp)
    /// cùng một lúc: không còn khung lớp mờ đã hiện mà hộp chưa có.</summary>
    private static List<FormMuot>? _choMoChe;

    /// <summary>Luôn bật WS_EX_COMPOSITED (màn khoá — #1175). Cửa sổ khác chỉ bật cờ trong lúc dựng lại / cuộn (<see cref="VeGopTam"/>): để thường trực thì
    /// ô nhập chữ (Tin nhắn: «Con tự nhắn Ba Mẹ…») làm cả cửa sổ vẽ lại liên tục (CI: ~1900 lần vẽ control trong 2 giây, máy yếu treo hàng phút).</summary>
    protected virtual bool VeGopLuonLuon => false;

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            if (VeGopLuonLuon) cp.ExStyle |= WsExComposited;
            return cp;
        }
    }

    private const int GwlExStyle = -20;
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] private static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] private static extern IntPtr SetWindowLongPtr(IntPtr h, int i, IntPtr v);
    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr h, IntPtr sau, int x, int y, int cx, int cy, uint co);
    private const uint SwpNoSize = 0x1, SwpNoMove = 0x2, SwpNoZOrder = 0x4, SwpNoRedraw = 0x8, SwpNoActivate = 0x10, SwpFrameChanged = 0x20, SwpNoOwnerZOrder = 0x200;

    /// <summary>Đổi kiểu mở rộng của cửa sổ và báo Windows nạp lại (SWP_FRAMECHANGED — chỉ SetWindowLong thì cờ WS_EX_COMPOSITED chưa có tác dụng:
    /// CI 11/12 đổi mục vẫn 5–18 khung dở). Không vẽ lại ở đây (SWP_NOREDRAW) — người gọi tự vẽ một lượt.</summary>
    private static void DatKieuMoRong(IntPtr h, long kieu)
    {
        SetWindowLongPtr(h, GwlExStyle, (IntPtr)kieu);
        SetWindowPos(h, IntPtr.Zero, 0, 0, 0, 0, SwpNoSize | SwpNoMove | SwpNoZOrder | SwpNoOwnerZOrder | SwpNoActivate | SwpNoRedraw | SwpFrameChanged);
    }

    /// <summary>Bật WS_EX_COMPOSITED cho cửa sổ chứa <paramref name="c"/> trong lúc vẽ lại một lượt (dựng lại nội dung, cuộn) — cả cây control vẽ vào bộ đệm
    /// ngoài màn rồi đưa ra MỘT lần, Con không thấy từng thẻ hiện dần / màn cũ lẫn màn mới. Dispose ⇒ tắt cờ (cửa sổ không có cờ thường trực).</summary>
    public static IDisposable? VeGopTam(Control c)
    {
        if (c.FindForm() is not FormMuot f || f.VeGopLuonLuon || !f.IsHandleCreated || f.IsDisposed) return null;
        var cu = (long)GetWindowLongPtr(f.Handle, GwlExStyle);
        if ((cu & WsExComposited) != 0) return null;
        DatKieuMoRong(f.Handle, cu | WsExComposited);
        return new TatVeGop(f);
    }

    private sealed class TatVeGop(FormMuot f) : IDisposable
    {
        public void Dispose()
        {
            if (!f.IsHandleCreated || f.IsDisposed) return;
            var cu = (long)GetWindowLongPtr(f.Handle, GwlExStyle);
            DatKieuMoRong(f.Handle, cu & ~(long)WsExComposited);
        }
    }

    // ------------------------------------------------------------------ đổi mục: giữ ảnh màn cũ trong lúc dựng màn mới

    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool UpdateLayeredWindow(IntPtr h, IntPtr hdcDst, ref Point pos, ref Size sz, IntPtr hdcSrc, ref Point src, int key, ref TronMau blend, int co);
    [DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleDC(IntPtr hdc);
    [DllImport("gdi32.dll")] private static extern bool DeleteDC(IntPtr hdc);
    [DllImport("gdi32.dll")] private static extern IntPtr SelectObject(IntPtr hdc, IntPtr obj);
    [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr obj);
    [DllImport("dwmapi.dll")] private static extern int DwmFlush();
    [DllImport("gdi32.dll")] private static extern bool GdiFlush();

    [StructLayout(LayoutKind.Sequential)]
    private struct TronMau { public byte Op, Co, Alpha, KieuAlpha; }

    /// <summary>Cửa sổ đang là tiền cảnh (bé đang dùng chính nó).</summary>
    public static bool LaTienCanh(Form f) => f.IsHandleCreated && GetForegroundWindow() == f.Handle;

    /// <summary>#1210 (đổi mục Hôm nay / Nhiệm vụ / Sao &amp; quà / Tin nhắn): chụp phần khách của <paramref name="f"/> đang trên màn, phủ một lớp cửa sổ
    /// (layered, không nhận phím / chuột) đúng ảnh đó lên trên, rồi Dispose (sau khi dựng + vẽ hết màn mới bên dưới) mới gỡ lớp phủ ⇒ DWM đổi thẳng màn cũ sang
    /// màn mới trong một khung — không còn khung thẻ mới lẫn thẻ cũ, thanh bên đổi sau nội dung, mảng chưa vẽ. Không cần WS_EX_COMPOSITED thường trực (ô nhập
    /// Tin nhắn vẽ lại liên tục). Cửa sổ ẩn / thu nhỏ / lỗi ⇒ null (dựng như thường).</summary>
    public static IDisposable? GiuAnhCu(Form f)
    {
        if (!f.IsHandleCreated || f.IsDisposed || !f.Visible || f.WindowState == FormWindowState.Minimized) return null;
        LopAnhCu? lop = null;
        try
        {
            var r = f.RectangleToScreen(f.ClientRectangle);
            if (r.Width <= 0 || r.Height <= 0) return null;
            using var anh = new Bitmap(r.Width, r.Height, System.Drawing.Imaging.PixelFormat.Format32bppRgb);
            using (var g = Graphics.FromImage(anh)) g.CopyFromScreen(r.Location, Point.Empty, r.Size);   // đúng điểm ảnh Con đang thấy (kể cả cửa sổ khác đè lên)
            lop = new LopAnhCu(f);
            if (!lop.Hien(anh, r)) { LanPhuHong++; return Bo(lop); }
            LanPhu++;
            return lop;
        }
        catch { LanPhuHong++; if (lop != null) Bo(lop); return null; }

        static IDisposable? Bo(LopAnhCu l) { l.DestroyHandle(); return null; }
    }

    /// <summary>Số lần lớp ảnh màn cũ đã che / không che được (lỗi chụp / UpdateLayeredWindow) — bộ đo chớp (chup-man kiem-chop-1210) ghi kèm mỗi lần chuyển.</summary>
    internal static int LanPhu, LanPhuHong;

    /// <summary>Lớp phủ giữ ảnh màn cũ — cửa sổ popup layered thuộc cửa sổ app (luôn nằm trên nó), không kích hoạt, chuột / phím đi xuyên.</summary>
    private sealed class LopAnhCu : NativeWindow, IDisposable
    {
        private const int WsPopup = unchecked((int)0x80000000);
        private const int WsExLayered = 0x00080000, WsExTransparent = 0x20, WsExToolWindow = 0x80, WsExNoActivate = 0x08000000, WsExTopmost = 0x8;
        private const int UlwOpaque = 4;
        private const uint SwpShowWindow = 0x40;
        private static readonly IntPtr HwndTop = IntPtr.Zero, HwndTopMost = new(-1);
        private readonly Form _f;

        public LopAnhCu(Form f)
        {
            _f = f;
            var cp = new CreateParams
            {
                Caption = "", Style = WsPopup, Parent = f.Handle,   // popup có chủ = app ⇒ luôn trên app
                ExStyle = WsExLayered | WsExTransparent | WsExToolWindow | WsExNoActivate | (f.TopMost ? WsExTopmost : 0),
            };
            CreateHandle(cp);
        }

        public bool Hien(Bitmap anh, Rectangle r)
        {
            var hbmp = anh.GetHbitmap();
            var dc = CreateCompatibleDC(IntPtr.Zero);
            var cu = SelectObject(dc, hbmp);
            try
            {
                var pos = r.Location; var sz = r.Size; var goc = Point.Empty;
                var tron = new TronMau { Alpha = 255 };
                // nội dung đặt TRƯỚC khi hiện ⇒ khung đầu tiên của lớp phủ đã là ảnh đủ (không có khung trống)
                if (!UpdateLayeredWindow(Handle, IntPtr.Zero, ref pos, ref sz, dc, ref goc, 0, ref tron, UlwOpaque)) return false;
            }
            finally
            {
                SelectObject(dc, cu);
                DeleteDC(dc);
                DeleteObject(hbmp);
            }
            SetWindowPos(Handle, _f.TopMost ? HwndTopMost : HwndTop, 0, 0, 0, 0, SwpNoMove | SwpNoSize | SwpNoActivate | SwpShowWindow);
            // #1234: chờ DWM ghép xong một khung CÓ lớp phủ rồi mới trả về cho người gọi dựng màn mới. Không chờ thì lớp phủ (cửa sổ mới, DWM nhận
            // bất đồng bộ) có lúc lên màn chậm hơn điểm ảnh màn mới mà app vẽ ra giữa lúc dựng ⇒ một khung lẫn thẻ mới trên màn cũ
            // (CI 11/12 run 48704975808: chuyen-NhiemVu 100 %, 1 khung dở ở 115 ms — tiêu đề «Ba Mẹ nhờ làm lại» của Nhiệm vụ đè lên thẻ Hôm nay).
            GdiFlush();
            try { DwmFlush(); } catch { }
            return true;
        }

        public void Dispose()
        {
            if (Handle == IntPtr.Zero) return;
            try
            {
                // màn mới vẽ HẾT (cả thanh bên, ảnh linh vật, nút mục đang chọn) vào bề mặt của app trong lúc lớp phủ còn che, chờ DWM ghép xong một lượt
                if (_f.IsHandleCreated && !_f.IsDisposed)
                    RedrawWindow(_f.Handle, IntPtr.Zero, IntPtr.Zero, RdwAllChildren | RdwUpdateNow);
                GdiFlush();   // #1234: lệnh GDI còn trong bộ đệm của luồng đưa hết vào bề mặt cửa sổ trước khi chờ DWM ghép
                try { DwmFlush(); } catch { }
                ShowWindow(Handle, 0);   // SW_HIDE: gỡ lớp phủ ⇒ màn mới hiện nguyên trong một khung
            }
            finally { DestroyHandle(); }
        }
    }

    /// <summary>Che / mở che cửa sổ với DWM (Windows 8+). Lỗi (không có DWM) ⇒ false, cửa sổ hiện như thường.</summary>
    private static bool Che(IntPtr h, bool che)
    {
        try
        {
            int v = che ? 1 : 0;
            return DwmSetWindowAttribute(h, DwmwaCloak, ref v, sizeof(int)) == 0;
        }
        catch { return false; }
    }

    /// <summary>Vẽ ngay cả cửa sổ và mọi control con (đồng bộ) — dùng trong lúc đang che.</summary>
    protected void VeHetNgay()
    {
        if (IsHandleCreated && !IsDisposed)
            RedrawWindow(Handle, IntPtr.Zero, IntPtr.Zero, RdwInvalidate | RdwErase | RdwFrame | RdwAllChildren | RdwUpdateNow);
    }

    protected override void SetVisibleCore(bool value)
    {
        if (!value || Visible || IsDisposed || Disposing) { base.SetVisibleCore(value); return; }
        HienCoChe(() => base.SetVisibleCore(true));
    }

    /// <summary>Hiện cửa sổ và dựng nội dung (<paramref name="dung"/>, vd áp trạng thái màn khoá) TRƯỚC khi Con thấy: hiện + dựng + vẽ trong lúc che, rồi mở che một lần.
    /// Cửa sổ đang hiện ⇒ chỉ dựng (WS_EX_COMPOSITED lo phần đổi không chớp).</summary>
    public void HienSan(Action? dung)
    {
        if (Visible) { dung?.Invoke(); return; }
        HienCoChe(() => { Show(); dung?.Invoke(); });
    }

    private void HienCoChe(Action hien)
    {
        // hộp modal (ShowDialog) chạy vòng thông điệp riêng ngay sau khi hiện ⇒ tự mở che, không chờ cửa sổ ngoài (Con không thấy hộp đang chờ mình bấm)
        var cu = _choMoChe;
        var ngoaiCung = cu == null || Modal;
        var ds = ngoaiCung ? new List<FormMuot>() : cu!;
        if (ngoaiCung) _choMoChe = ds;
        try
        {
            if (!ds.Contains(this) && Che(Handle, true)) ds.Add(this);   // Handle: tạo cửa sổ (chưa hiện) nếu chưa có
            hien();
            if (ds.Contains(this)) VeHetNgay();
        }
        finally
        {
            if (ngoaiCung)
            {
                _choMoChe = cu;
                foreach (var f in ds)
                    if (f.IsHandleCreated && !f.IsDisposed) Che(f.Handle, false);
            }
        }
    }
}
