using System.Runtime.InteropServices;

namespace AiiGrow.Tray;

/// <summary>
/// #1210: cửa sổ cấp cao của khay (app Con, màn khoá, màn chặn, các hộp) hiện và đổi màn KHÔNG chớp.
///   • WS_EX_COMPOSITED trong lúc dựng lại / cuộn (<see cref="VeGopTam"/>, KhongNhay, KhungCuon): cả cây control vẽ xong vào bộ đệm ngoài màn rồi Windows mới
///     đưa ra MỘT lượt — đổi mục / dựng lại nội dung không còn cảnh từng thẻ hiện dần, màn cũ lẫn màn mới, mảng trắng / đen giữa chừng.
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
