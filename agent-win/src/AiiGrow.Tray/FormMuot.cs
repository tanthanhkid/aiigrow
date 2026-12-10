using System.Runtime.InteropServices;

namespace AiiGrow.Tray;

/// <summary>
/// #1210: cửa sổ cấp cao của khay (app Con, màn khoá, màn chặn, các hộp) hiện và đổi màn KHÔNG chớp.
///   • WS_EX_COMPOSITED: cả cây control vẽ xong vào bộ đệm ngoài màn rồi Windows mới đưa ra MỘT lượt — đổi mục / dựng lại nội dung không còn cảnh từng thẻ
///     hiện dần, màn cũ lẫn màn mới, mảng trắng / đen giữa chừng (#1175 đã bật cho màn khoá; vùng cuộn đã không chép điểm ảnh — KhungCuon — nên hợp với cờ này).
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

    /// <summary>Cờ WS_EX_COMPOSITED (mặc định bật). Cửa sổ lớp (Opacity) một màu như ManPhu không cần.</summary>
    protected virtual bool VeGop => true;

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            if (VeGop) cp.ExStyle |= WsExComposited;
            return cp;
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
