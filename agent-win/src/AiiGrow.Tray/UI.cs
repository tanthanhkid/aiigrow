using System.Diagnostics;
using System.Runtime.InteropServices;
using AiiGrow.ClayUi;

namespace AiiGrow.Tray;

internal static class UI
{
    // Token màu phong cách E «Ánh kim» — lấy từ ClayUi.Clay; giữ tên cũ để chỗ gọi không đổi (Green = «chính» = navy; nút nền Green vẽ vàng kim, chữ navy).
    // Tương phản: Ink trên Paper 14,4:1; Muted trên Paper 5,8:1; PointInk trên PointSoft 5,6:1; Error trên ErrorSoft 5,9:1; navy trên vàng kim (điểm tối nhất) 6,9:1.
    public static readonly Color Green = Clay.Ngoc;          // chinh
    public static readonly Color GreenDark = Clay.NgocInk;   // chinhInk
    public static readonly Color GreenSoft = Clay.NgocSoft;  // chinhSoft
    public static readonly Color Success = Clay.Xanh;        // thành công / đã kết nối (xanh lục E; Green = navy «chính» không phân biệt được với Ink): 5,2:1 trên Paper, 4,6:1 trên GreenSoft
    public static readonly Color Paper = Clay.Nen;           // nền trang
    public static readonly Color Card = Clay.The;            // thẻ / khối
    public static readonly Color Muted = Clay.Chu3;          // chu3
    public static readonly Color Ink = Clay.Chu;             // chu
    public static readonly Color Border = Color.FromArgb(0xd9, 0xcc, 0xba);      // vien2 (kem sẫm)
    public static readonly Color PointInk = Clay.DiemInk;    // điểm: CHỈ dành cho điểm
    public static readonly Color PointSoft = Clay.DiemSoft;
    public static readonly Color Warn = Clay.Canh;           // canh
    public static readonly Color Error = Clay.Loi;           // loi
    public static readonly Color ErrorSoft = Clay.LoiSoft;

    /// <summary>Phông giao diện: Be Vietnam Pro / Be Vietnam Pro ExtraBold (tiêu đề) nhúng trong exe, thiếu thì Segoe UI — <see cref="PhongChu"/>.</summary>
    /// <remarks>#1210: phông DÙNG CHUNG theo (cỡ, kiểu) — trước đây mỗi lần dựng màn tạo vài chục Font mới (mỗi Font một HFONT khi gán cho control), không
    /// ai huỷ ⇒ GDI / bộ nhớ tăng theo số lần chuyển mục tới khi GC dọn. Phông trả về KHÔNG được Dispose.</remarks>
    public static Font F(float pt, FontStyle st = FontStyle.Regular)
    {
        var khoa = (MathF.Round(pt * 4f) / 4f, st);
        lock (PhongNho)
        {
            if (!PhongNho.TryGetValue(khoa, out var f)) PhongNho[khoa] = f = TaoPhong(khoa.Item1, st);
            return f;
        }
    }

    private static readonly Dictionary<(float, FontStyle), Font> PhongNho = new();

    private static Font TaoPhong(float pt, FontStyle st) => PhongChu.Tao(pt, st);

    /// <summary>Nút Clay (kẹo bọc đường khi <paramref name="primary"/>, đất sét sứ khi không). Cao = thân 44 (theo DPI) + lề bóng.</summary>
    public static Button Btn(string text, bool primary = true, int width = 260, string? icon = null)
    {
        var b = new ClayButton
        {
            Text = text,
            Width = width,
            Height = Clay.Si(44) + VeNut.LeBong.Vertical,   // thân 44 (theo DPI) + lề bóng — không cắt chữ ở 150–200%
            Font = F(11.5f, FontStyle.Bold),
            BackColor = primary ? Green : Card,
            ForeColor = primary ? Clay.Chu : Ink,   // chính: chữ navy trên thân vàng kim
            LaChinh = primary,
        };
        if (icon != null) b.Image = Fluent(icon);
        return b;
    }

    /// <param name="maxWidth">Bề rộng tối đa (px đã theo DPI); 0 = 380 theo DPI.</param>
    public static Label Text(string text, float pt = 11f, bool bold = false, Color? color = null, int maxWidth = 0)
        => new()
        {
            Text = text,
            AutoSize = true,
            UseMnemonic = false,
            MaximumSize = new Size(maxWidth > 0 ? maxWidth : Px(380), 0),
            Font = F(pt, bold ? FontStyle.Bold : FontStyle.Regular),
            ForeColor = color ?? Ink,
            BackColor = Color.Transparent,   // thấy men của thẻ Clay phía sau
            Margin = new Padding(0, 0, 0, 8),
        };

    // ---- Biểu tượng + ảnh mascot nhúng trong exe (Assets/…, LogicalName ở .csproj) ----
    private static readonly Dictionary<string, Icon> IconCache = new();
    private static readonly Dictionary<string, Image?> ImgCache = new();

    private static Stream? Res(string name) => typeof(UI).Assembly.GetManifestResourceStream(name);

    /// <summary>Biểu tượng khay: logo chuẩn «Grow tưới mầm» (scripts/xuat-logo.py) khi đã kết nối; xám + chấm đỏ khi mất kết nối / dịch vụ không chạy / chưa ghép.</summary>
    public static Icon TrayIcon(bool ketNoi)
        => LoadIcon(ketNoi ? "aiigrow-khay.ico" : "aiigrow-khay-mat-ket-noi.ico", SystemInformation.SmallIconSize);

    /// <summary>Biểu tượng cửa sổ app to (thanh tiêu đề + taskbar).</summary>
    public static Icon AppIcon() => LoadIcon("aiigrow-khay.ico", SystemInformation.IconSize);

    private static Icon LoadIcon(string name, Size size)
    {
        var key = name + size.Width;
        if (IconCache.TryGetValue(key, out var c)) return c;
        try
        {
            using var st = Res(name);
            if (st != null) return IconCache[key] = new Icon(st, size);
        }
        catch (Exception e) { Debug.WriteLine(e); }
        return IconCache[key] = SystemIcons.Application;
    }

    /// <summary>Ảnh mascot theo tên (rob-goc, so-tay, xong, qua, chi, trong-loi, sao); null nếu thiếu tài nguyên.</summary>
    public static Image? Mascot(string name)
    {
        if (ImgCache.TryGetValue(name, out var c)) return c;
        Image? img = null;
        try
        {
            using var st = Res("mascot." + name + ".png");
            if (st != null) { using var raw = Image.FromStream(st); img = new Bitmap(raw); }
        }
        catch (Exception e) { Debug.WriteLine(e); }
        return ImgCache[name] = img;
    }

    /// <summary>Ảnh mã QR <paramref name="co"/>×<paramref name="co"/> px: ô mực chữ trên nền trắng, lề trắng 4 ô đã nằm sẵn trong ma trận, không làm mờ (máy quét đọc được).</summary>
    public static Bitmap AnhQr(bool[,] m, int co)
    {
        var n = m.GetLength(0);
        var bmp = new Bitmap(co, co);
        using var g = Graphics.FromImage(bmp);
        g.Clear(Color.White);
        var o = Math.Max(1, co / n);
        var x0 = (co - o * n) / 2;
        using var b = new SolidBrush(Ink);
        for (int y = 0; y < n; y++)
            for (int x = 0; x < n; x++)
                if (m[y, x]) g.FillRectangle(b, x0 + x * o, x0 + y * o, o, o);
        return bmp;
    }

    /// <summary>Icon Fluent Emoji 3D (MIT, Assets/fluent/) theo tên tệp không đuôi (locked, alarm_clock…); null nếu thiếu.</summary>
    public static Image? Fluent(string name)
    {
        var key = "fluent:" + name;
        if (ImgCache.TryGetValue(key, out var c)) return c;
        Image? img = null;
        try
        {
            using var st = Res("fluent." + name + ".png");
            if (st != null) { using var raw = Image.FromStream(st); img = new Bitmap(raw); }
        }
        catch (Exception e) { Debug.WriteLine(e); }
        return ImgCache[key] = img;
    }

    /// <summary>Hệ số DPI của hệ thống (96 dpi = 1,0) — một nguồn duy nhất: <see cref="Clay.Scale"/>.</summary>
    public static float Scale => Clay.Scale;

    public static int Px(int v) => Clay.Si(v);

    [DllImport("user32.dll")] private static extern bool DestroyIcon(IntPtr h);
    [DllImport("user32.dll")] public static extern bool LockWorkStation();

    /// <summary>Báo trình duyệt đang mở (Chrome / Edge / Brave / Cốc Cốc) đọc lại chính sách của NGƯỜI DÙNG này ngay. Luật web nay nằm trong hive của Con (HKCU) —
    /// dịch vụ SYSTEM không làm mới được chính sách của người dùng khác, nên khay (chạy trong phiên Con) tự gọi RefreshPolicyEx(user, force).
    /// Chạy nền (có thể mất vài giây); lỗi thì thôi — khay vẫn nhắc Con «mở lại trình duyệt».</summary>
    public static void LamMoiChinhSachNguoiDung()
        => Task.Run(() => { try { AiiGrow.Core.WindowsWebPolicyRegistry.LamMoiChinhSach(may: false); } catch (Exception e) { Debug.WriteLine(e); } });

    /// <summary>«Ba Mẹ dùng máy» (#70 §1): chuyển người dùng — khoá phiên (Win+L), KHÔNG đăng xuất, phiên của Con giữ nguyên. Phiên chơi đang chạy tạm dừng,
    /// không trừ điểm: dịch vụ chỉ đếm khi phiên Con mở khoá và app chơi ở nền trước (TienCanhChoi).</summary>
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr hWnd, uint gaFlags);
    [DllImport("shell32.dll")] private static extern int SHQueryUserNotificationState(out int state);

    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint flags);
    private static readonly IntPtr HwndTopMost = new(-1);
    private const uint SwpNoSize = 0x0001, SwpNoMove = 0x0002, SwpNoActivate = 0x0010;

    /// <summary>#308: đưa cửa sổ lên đầu nhóm «luôn trên cùng» KHÔNG kích hoạt, không đổi cỡ / chỗ (không lấy tiêu điểm, không vẽ lại nội dung) —
    /// cửa sổ topmost khác (Task Manager, game, PiP) không đè được màn khoá.</summary>
    public static void KhangDinhTopMost(IntPtr hWnd)
    {
        if (hWnd == IntPtr.Zero) return;
        try { SetWindowPos(hWnd, HwndTopMost, 0, 0, 0, 0, SwpNoMove | SwpNoSize | SwpNoActivate); } catch { }
    }

    /// <summary>#308: cửa sổ tiền cảnh thuộc chính tiến trình khay (màn khoá / app to / hộp con) ⇒ màn khoá không cần kéo lên lại.</summary>
    public static bool ForegroundLaCuaMinh()
    {
        try
        {
            var h = GetForegroundWindow();
            if (h == IntPtr.Zero) return false;
            GetWindowThreadProcessId(h, out var pid);
            return pid == (uint)Environment.ProcessId;
        }
        catch { return false; }
    }

    /// <summary>#1016: gọi TRƯỚC khi gỡ control trong <paramref name="vung"/> của cửa sổ <paramref name="f"/>. Cửa sổ không giữ bàn phím (bé đang gõ ở Chrome / ở hộp
    /// khác của khay) mà ActiveControl nằm trong vùng ⇒ bỏ ActiveControl: WinForms không SetFocus khi đặt ActiveControl lúc cửa sổ không có phím, còn gỡ
    /// đúng ActiveControl thì nó SetFocus control kế tiếp bất kể ⇒ cửa sổ app tự lên trước, phím bé gõ rơi vào khay. Cửa sổ đang giữ phím ⇒
    /// <paramref name="giu"/> (vd nút mục đang chọn, nằm ngoài vùng) nhận phím, không để control bị gỡ kéo phím vào cửa sổ đỗ của WinForms.</summary>
    public static void NhaPhimTruocKhiGo(ContainerControl f, Control vung, Control? giu = null)
    {
        if (f.IsDisposed || !f.IsHandleCreated) return;
        var a = f.ActiveControl;
        var trongVung = a != null && (ReferenceEquals(a, vung) || vung.Contains(a));
        if (!trongVung) return;
        try
        {
            var coPhim = f.ContainsFocus;
            if (AiiGrow.Core.KhongGianhPhim.CanBoActive(coPhim, trongVung)) f.ActiveControl = null;
            else if (coPhim && giu is { IsDisposed: false, CanSelect: true } && !ReferenceEquals(giu, vung) && !vung.Contains(giu)) f.ActiveControl = giu;
        }
        catch { }
    }

    /// <summary>#1016: cửa sổ tự bật (không do bé bấm) mà tiền cảnh đang là app khác ⇒ chỉ đưa lên trên cùng nhóm thường, KHÔNG kích hoạt (phím bé đang gõ ở lại app đó).</summary>
    public static void DuaLenKhongKichHoat(IntPtr hWnd)
    {
        if (hWnd == IntPtr.Zero) return;
        try { SetWindowPos(hWnd, IntPtr.Zero /* HWND_TOP */, 0, 0, 0, 0, SwpNoMove | SwpNoSize | SwpNoActivate); } catch { }
    }

    /// <summary>#996: dựng lại control của <paramref name="f"/> mà không giành bàn phím của hộp khác đang mở — using (UI.GiuPhimHop(this)) { …gỡ / thêm control… }.
    /// Xem <see cref="AiiGrow.Core.GiuPhimHop"/>.</summary>
    public static IDisposable GiuPhimHop(Form f) => new GiuPhim(f);

    private sealed class GiuPhim : IDisposable
    {
        private readonly Form _f;
        private readonly Form? _hop;

        public GiuPhim(Form f)
        {
            _f = f;
            var a = Form.ActiveForm;
            if (a != null && !ReferenceEquals(a, f)) _hop = a;
        }

        public void Dispose()
        {
            var h = _hop;
            if (!AiiGrow.Core.GiuPhimHop.CanTraLai(h != null, h is { IsDisposed: false, Visible: true }, ReferenceEquals(Form.ActiveForm, _f))) return;
            try { h!.Activate(); } catch { }
        }
    }

    /// <summary>Con đang toàn màn hình / game D3D / trình chiếu / app đặt chế độ không làm phiền (Zoom, Teams…) ⇒ đừng bật cửa sổ đè lên.
    /// QUNS: 1 không có người, 2 bận (toàn màn hình), 3 D3D, 4 trình chiếu, 5 nhận thông báo, 6 giờ yên lặng sau cài, 7 app Store toàn màn hình.</summary>
    public static bool DangBanToanManHinh()
    {
        try { return SHQueryUserNotificationState(out var st) == 0 && st is 1 or 2 or 3 or 4 or 7; }
        catch { return false; }
    }
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    private delegate bool EnumChildProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr hWnd, EnumChildProc cb, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hWnd, System.Text.StringBuilder sb, int max);

    /// <summary>#622: app UWP chạy trong ApplicationFrameHost.exe — cửa sổ tiền cảnh thuộc host. Tìm cửa sổ con «Windows.UI.Core.CoreWindow»
    /// có pid khác host ⇒ pid của app thật (0 nếu không thấy, vd app đang treo/ngủ).</summary>
    private static uint PidUwpThat(IntPtr h, uint hostPid)
    {
        var ds = new List<(uint Pid, string Lop)>();
        try
        {
            EnumChildWindows(h, (c, _) =>
            {
                var sb = new System.Text.StringBuilder(64);
                GetClassName(c, sb, sb.Capacity);
                GetWindowThreadProcessId(c, out var cp);
                ds.Add((cp, sb.ToString()));
                return true;
            }, IntPtr.Zero);
        }
        catch { }
        var kq = AiiGrow.Core.UwpTienCanh.ChonPid(ds, hostPid);
        if (kq != 0) return kq;
        // #641: CoreWindow có khi là cửa sổ cấp cao (không nằm trong cửa sổ khung) ⇒ tìm cửa sổ CoreWindow cùng tiêu đề
        try
        {
            var tieuDe = TieuDe(h);
            if (tieuDe.Length > 0)
            {
                var top = new List<(uint Pid, string Lop)>();
                EnumWindows((w, _) =>
                {
                    var sb = new System.Text.StringBuilder(64);
                    GetClassName(w, sb, sb.Capacity);
                    if (sb.ToString() != AiiGrow.Core.UwpTienCanh.LopCoreWindow || TieuDe(w) != tieuDe) return true;
                    GetWindowThreadProcessId(w, out var wp);
                    top.Add((wp, sb.ToString()));
                    return true;
                }, IntPtr.Zero);
                kq = AiiGrow.Core.UwpTienCanh.ChonPid(top, hostPid);
            }
        }
        catch { }
        return kq;
    }

    private delegate bool EnumTopProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumTopProc cb, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder sb, int max);
    private static string TieuDe(IntPtr h)
    {
        var sb = new System.Text.StringBuilder(512);   // bằng TieuDeTrinhDuyet: hai bên so tiêu đề với nhau (#1477)
        return GetWindowText(h, sb, sb.Capacity) > 0 ? sb.ToString().Trim() : "";
    }

    [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool QueryFullProcessImageName(IntPtr h, int flags, System.Text.StringBuilder sb, ref int size);
    /// <summary>Đường dẫn exe — QueryFullProcessImageName (quyền hạn chế) vì <c>MainModule</c> hay bị từ chối với tiến trình AppContainer của app Store.</summary>
    private static string? DuongExe(Process p)
    {
        var hp = OpenProcess(0x1000, false, p.Id);   // PROCESS_QUERY_LIMITED_INFORMATION — app Store (AppContainer) mở được, MainModule thì không
        if (hp != IntPtr.Zero)
        {
            try
            {
                var sb = new System.Text.StringBuilder(1024);
                int n = sb.Capacity;
                if (QueryFullProcessImageName(hp, 0, sb, ref n)) return sb.ToString();
            }
            finally { CloseHandle(hp); }
        }
        try { return p.MainModule?.FileName; } catch { return null; }
    }

    // ------------------------------------------------------------------ #741: chuyển tab bị chặn sang trang chặn tiếng Việt
    [StructLayout(LayoutKind.Sequential)] private struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] private struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit)] private struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] private struct INPUT { public uint type; public InputUnion u; }
    [DllImport("user32.dll", SetLastError = true)] private static extern uint SendInput(uint n, INPUT[] inputs, int size);
    private const uint KEYEVENTF_KEYUP = 0x2, KEYEVENTF_UNICODE = 0x4;
    private const ushort VK_CONTROL = 0x11, VK_L = 0x4C, VK_DELETE = 0x2E, VK_RETURN = 0x0D, VK_ESCAPE = 0x1B, VK_F11 = 0x7A;

    [StructLayout(LayoutKind.Sequential)] private struct KhungCuaSo { public int Trai, Tren, Phai, Duoi; }
    [DllImport("user32.dll", EntryPoint = "GetWindowRect")] private static extern bool LayKhungCuaSo(IntPtr h, out KhungCuaSo r);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] private static extern int LayKieuCuaSo(IntPtr h, int i);

    /// <summary>Cửa sổ trình duyệt đang toàn màn hình (video phóng to / F11): phủ kín màn và không có thanh tiêu đề ⇒ không có thanh địa chỉ để gõ.</summary>
    private static bool ToanManHinh(IntPtr h)
    {
        const int GwlStyle = -16, WsCaption = 0x00C00000;
        if ((LayKieuCuaSo(h, GwlStyle) & WsCaption) == WsCaption || !LayKhungCuaSo(h, out var r)) return false;
        var m = Screen.FromHandle(h).Bounds;
        return r.Trai <= m.Left && r.Tren <= m.Top && r.Phai >= m.Right && r.Duoi >= m.Bottom;
    }

    private static INPUT Phim(ushort vk, bool len) => new() { type = 1, u = new InputUnion { ki = new KEYBDINPUT { wVk = vk, dwFlags = len ? KEYEVENTF_KEYUP : 0 } } };
    private static INPUT Chu(char c, bool len) => new() { type = 1, u = new InputUnion { ki = new KEYBDINPUT { wScan = c, dwFlags = KEYEVENTF_UNICODE | (len ? KEYEVENTF_KEYUP : 0) } } };
    private static bool Gui(params INPUT[] ds) => ds.Length == 0 || SendInput((uint)ds.Length, ds, Marshal.SizeOf<INPUT>()) == ds.Length;

    /// <summary>#741: tab tiền cảnh vẫn là trang lỗi chặn (tiếng Anh) của <paramref name="mien"/> ⇒ gõ <paramref name="url"/> (trang chặn tiếng Việt của AiiGrow)
    /// vào thanh địa chỉ: Ctrl+L (Edge / Chrome / Cốc Cốc / Brave / Firefox đều đưa con trỏ vào thanh địa chỉ), chữ unicode (không qua bộ gõ tiếng Việt,
    /// không đụng clipboard của bé), Delete bỏ phần gợi ý tự điền, Enter. Bé đã sang cửa sổ / tab khác ⇒ không làm gì, trả false. Gọi NGOÀI luồng giao diện.</summary>
    /// <param name="tieuDeDangMo">#1477: trang thật còn mở (video đang phát) ⇒ tiêu đề tab dịch vụ vừa xét; chỉ gõ khi cửa sổ vẫn ở đúng tab đó. null = trang lỗi chặn.</param>
    public static bool ChuyenTabChan(string mien, string url, string? tieuDeDangMo = null)
    {
        try
        {
            var h = GetForegroundWindow();
            if (h == IntPtr.Zero) return false;
            var (id, _) = Foreground();
            bool DungTab() => GetForegroundWindow() == h && (tieuDeDangMo == null
                ? AiiGrow.Core.TrangChanVi.VanLaTrangChan(TieuDe(h), mien) : AiiGrow.Core.TrangChanVi.CungTab(TieuDe(h), tieuDeDangMo));
            if (!AiiGrow.Core.TabDangXem.CoTrangChan(id) || !DungTab()) return false;
            // video phóng to: Esc thoát; trình duyệt tự phóng to (F11): F11 thoát
            foreach (var phim in new[] { VK_ESCAPE, VK_F11 })
            {
                if (!ToanManHinh(h)) break;
                if (!Gui(Phim(phim, false), Phim(phim, true))) return false;
                Thread.Sleep(500);
                if (!DungTab()) return false;
            }
            if (ToanManHinh(h)) return false;
            if (!Gui(Phim(VK_CONTROL, false), Phim(VK_L, false), Phim(VK_L, true), Phim(VK_CONTROL, true))) return false;
            Thread.Sleep(150);   // thanh địa chỉ nhận tiêu điểm trước khi chữ tới
            if (!DungTab()) return false;
            var chu = new List<INPUT>(url.Length * 2);
            foreach (var c in url) { chu.Add(Chu(c, false)); chu.Add(Chu(c, true)); }
            if (!Gui(chu.ToArray())) return false;
            Thread.Sleep(80);
            if (GetForegroundWindow() != h) return false;
            return Gui(Phim(VK_DELETE, false), Phim(VK_DELETE, true), Phim(VK_RETURN, false), Phim(VK_RETURN, true));
        }
        catch { return false; }
    }

    private sealed record FgNho(int Pid, DateTime Bat, string Id, string Name);
    private static volatile FgNho? _fgNho;   // bất biến, thay nguyên khối ⇒ luồng nào đọc cũng không thấy nửa này nửa kia

    /// <summary>#771: tiêu đề cửa sổ tiền cảnh khi nó là trình duyệt (tab đang xem) — trình duyệt hiện tên tab đang chọn ở tiêu đề cửa sổ; tab nền không lọt vào.
    /// Không phải trình duyệt ⇒ "" (không đưa tiêu đề app khác ra khỏi khay).</summary>
    public static string TieuDeTrinhDuyet(string appId)
    {
        if (!AiiGrow.Core.TabDangXem.CoTrangChan(appId)) return "";   // #741: cả Cốc Cốc
        try
        {
            var h = GetForegroundWindow();
            if (h == IntPtr.Zero) return "";
            // hộp con của trình duyệt (mời dịch trang, lưu mật khẩu…) đang giữ tiêu điểm ⇒ tên tab nằm ở cửa sổ chủ
            var chu = GetAncestor(h, 3 /* GA_ROOTOWNER */);
            if (chu != IntPtr.Zero) h = chu;
            var sb = new System.Text.StringBuilder(512);
            return GetWindowText(h, sb, sb.Capacity) > 0 ? sb.ToString() : "";
        }
        catch { return ""; }
    }

    /// <summary>App đang ở tiền cảnh của phiên này: (tên exe, tên hiển thị). Rỗng nếu không có cửa sổ (vd màn hình khoá).
    /// <c>MainModule.FileVersionInfo</c> mở tệp exe (chậm 10–100 ms, có khi hơn khi diệt virus quét) ⇒ nhớ theo pid, và khay gọi hàm này
    /// ngoài luồng giao diện (<c>Task.Run</c>) — trước đây chạy ngay trên luồng UI mỗi 3 giây làm app giật.</summary>
    public static (string Id, string Name) Foreground()
    {
        try
        {
            var h = GetForegroundWindow();
            if (h == IntPtr.Zero) return ("", "");
            GetWindowThreadProcessId(h, out var pid);
            if (pid == 0) return ("", "");
            {
                using var host = Process.GetProcessById((int)pid);
                if (host.ProcessName.Equals("ApplicationFrameHost", StringComparison.OrdinalIgnoreCase))
                {
                    var that = PidUwpThat(h, pid);
                    if (that != 0) pid = that;
                }
            }
            using var p = Process.GetProcessById((int)pid);
            DateTime? bat = null;
            try { bat = p.StartTime; } catch { }   // app chạy quyền cao: không đọc được ⇒ khỏi nhớ, vẫn trả tên tiến trình như trước
            var nho = _fgNho;
            if (bat != null && nho != null && nho.Pid == (int)pid && nho.Bat == bat) return (nho.Id, nho.Name);
            var id = p.ProcessName.ToLowerInvariant() + ".exe";
            var name = p.ProcessName;
            string? duongExe = null;
            try
            {
                // app Store: Id = tên gói (khớp DanhSachApp.Muc / luật chặn theo gói)
                duongExe = DuongExe(p);
                var goi = duongExe is { } duong ? AiiGrow.Core.ProcessGuard.TenGoiStore(duong) : null;
                if (goi != null) id = goi;
            }
            catch { }
            try
            {
                var d = duongExe is { } dx ? FileVersionInfo.GetVersionInfo(dx).FileDescription : null;
                if (!string.IsNullOrWhiteSpace(d)) name = d!;
            }
            catch { }
            if (bat != null) _fgNho = new FgNho((int)pid, bat.Value, id, name);
            return (id, name);
        }
        catch
        {
            return ("", "");
        }
    }
}
