using System.Runtime.InteropServices;

namespace AiiGrow.Tray;

/// <summary>
/// #308 (video máy Con 16/11, khung 28–31): app to dựng lại nội dung (gỡ hết control rồi tạo mới) ⇒ vùng nội dung trắng xoá rồi hiện lại từng thẻ.
/// <see cref="DungVe"/> tắt vẽ (WM_SETREDRAW) cả cây control trong lúc dựng, xong bật lại và vẽ MỘT lượt ⇒ Con chỉ thấy màn cũ đổi thẳng sang màn mới.
/// Chỉ dùng trên control CON (panel), không trên cửa sổ cấp cao (WM_SETREDRAW tắt WS_VISIBLE của cửa sổ đó).
/// </summary>
internal static class KhongNhay
{
    private const int WmSetRedraw = 0x000B;
    private const uint RdwInvalidate = 0x0001, RdwErase = 0x0004, RdwAllChildren = 0x0080, RdwUpdateNow = 0x0100, RdwFrame = 0x0400;

    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool RedrawWindow(IntPtr hWnd, IntPtr rcUpdate, IntPtr hrgnUpdate, uint flags);

    /// <summary>Control anh em đang hiện nằm đè lên <paramref name="c"/>.</summary>
    internal static bool CoAnhEmDe(Control c)
    {
        if (c.Parent == null) return false;
        foreach (Control a in c.Parent.Controls)
            if (!ReferenceEquals(a, c) && a.Visible && a.Bounds.IntersectsWith(c.Bounds)) return true;
        return false;
    }

    /// <summary>using (KhongNhay.DungVe(panel)) { …gỡ / thêm control… } — control chưa có handle / đang ẩn thì không làm gì.</summary>
    public static IDisposable DungVe(Control c) => new Khoa(c);

    private sealed class Khoa : IDisposable
    {
        private Control? _c;

        public Khoa(Control c)
        {
            if (!c.IsHandleCreated || !c.Visible) return;
            _c = c;
            SendMessage(c.Handle, WmSetRedraw, IntPtr.Zero, IntPtr.Zero);
        }

        public void Dispose()
        {
            var c = _c;
            _c = null;
            if (c == null || c.IsDisposed || !c.IsHandleCreated) return;
            SendMessage(c.Handle, WmSetRedraw, (IntPtr)1, IntPtr.Zero);
            // #324 (video Đăng xuất, ảnh 5–6): lúc tắt vẽ Windows coi control là ẩn (bỏ WS_VISIBLE) — control ANH EM nằm đè lên nó (đồng hồ, chip
            // «Máy đang khoá», nút «Ba Mẹ dùng máy» của màn khoá) và phần cha phía sau không được vẽ lại khi chỉ RedrawWindow chính control ⇒ còn
            // mảng điểm ảnh cũ (thẻ «Ai đang dùng máy?» một nửa, ô trắng trên đầu). Vẽ lại cả CHA (gồm mọi con) một lượt.
            // #1210: chỉ khi có anh em đè lên thật (màn khoá: đồng hồ, chip) — vùng nội dung app Con thì chỉ vẽ lại chính vùng đó, không vẽ lại cả thanh bên
            // (cửa sổ WS_EX_COMPOSITED — FormMuot — đưa ra màn một lượt).
            var ve = CoAnhEmDe(c) && c.Parent is { IsHandleCreated: true, IsDisposed: false } cha ? cha : c;
            RedrawWindow(ve.Handle, IntPtr.Zero, IntPtr.Zero, RdwErase | RdwFrame | RdwInvalidate | RdwAllChildren | RdwUpdateNow);
        }
    }
}

/// <summary>#1210: chuyển giữa các màn cấp cao (màn khoá → app) — một chỗ cho khay và bộ đo chớp (chup-man kiem-chop-1210).</summary>
internal static class ChuyenMan
{
    /// <summary>Mở khoá: <paramref name="nenMo"/> đúng ⇒ <paramref name="moApp"/>, rồi mới đóng màn khoá.</summary>
    /// <remarks>#1210: trước đây đóng màn khoá RỒI mới mở app ⇒ Con thấy màn khoá biến mất, nền / app cũ lộ ra, rồi app vẽ dần từng mảng (CI máy yếu:
    /// 6–40 khung dở). Giờ app hiện (đã vẽ đủ — FormMuot) ngay dưới màn khoá trước, đóng màn khoá là lộ thẳng app. Xét <paramref name="nenMo"/> lúc màn khoá
    /// còn hiện vẫn đúng: màn khoá của khay không bị Windows coi là app toàn màn hình (SHQueryUserNotificationState — chup-man kiem-chop-1210 ghi lại).</remarks>
    public static void KhoaSangApp(LockForm khoa, Func<bool> nenMo, Action moApp)
    {
        if (nenMo()) moApp();
        khoa.CloseForReal();
        khoa.Dispose();
    }
}
