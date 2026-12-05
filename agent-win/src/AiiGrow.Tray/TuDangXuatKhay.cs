using System.Runtime.InteropServices;
using AiiGrow.Core;
using Microsoft.Win32;

namespace AiiGrow.Tray;

/// <summary>
/// #1006: máy DÙNG CHUNG tự đăng xuất bé. Khay chạy trong phiên người dùng nên đọc được số giây không thao tác (GetLastInputInfo — dịch vụ ở Session 0
/// không đọc được) và nghe khoá máy / ngủ (SystemEvents); quyết định đếm ở <see cref="BoDemTuDangXuat"/> (Core, có test); đăng xuất gửi dịch vụ qua pipe
/// (dang-xuat {lyDo}) — dịch vụ đưa máy về «Ai đang dùng máy?» ngay và báo máy chủ (mất mạng thì báo khi có mạng).
/// </summary>
internal sealed class TuDangXuatKhay : IDisposable
{
    private readonly Func<TrayState> _state;
    private readonly Func<string, Task<bool>> _dangXuat;
    private readonly BoDemTuDangXuat _bo = new();
    private readonly System.Windows.Forms.Timer _timer = new() { Interval = 1000 };
    private readonly SynchronizationContext? _ui;
    private ConConDungHop? _hop;
    private readonly ChoGuiTuDangXuat _cho = new();   // gửi dang-xuat lỗi (dịch vụ bận / chưa chạy) ⇒ gửi lại đúng lý do, giãn 10 giây → 5 phút
    private volatile bool _nguChuaBao;    // ngủ mà chưa đăng xuất được trước khi ngủ ⇒ đăng xuất khi thức
    private bool _dangGui;

    /// <param name="state">Trạng thái dịch vụ mới nhất của khay.</param>
    /// <param name="dangXuat">Gửi dang-xuat {lyDo} qua pipe — true = dịch vụ đã nhận.</param>
    public TuDangXuatKhay(Func<TrayState> state, Func<string, Task<bool>> dangXuat)
    {
        _state = state;
        _dangXuat = dangXuat;
        _ui = SynchronizationContext.Current;
        _timer.Tick += (_, _) => Buoc();
        _timer.Start();
        try
        {
            SystemEvents.SessionSwitch += KhiDoiPhien;
            SystemEvents.PowerModeChanged += KhiDoiNguon;
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    private bool ApDung() => TuDangXuatView.ApDung(_state());

    private void Buoc()
    {
        try
        {
            var now = DateTimeOffset.Now;
            var s = _state();
            var khong = GiayKhongThaoTac();
            if (_cho.DenHan(now, TuDangXuatView.ApDung(s), khong) is { } lai) _ = GuiAsync(lai);
            var (viec, con) = _bo.Buoc(now, khong, TuDangXuatView.ApDung(s), s.BeId, s.TuDangXuatPhut, s.TuDangXuatHoiGiay);
            switch (viec)
            {
                case ViecTuDangXuat.Hoi:
                    if (_hop is not { IsDisposed: false })
                    {
                        _hop = new ConConDungHop();
                        _hop.GiuLai += () => _bo.GiuLai(DateTimeOffset.Now);
                        var h = _hop;
                        h.FormClosed += (_, _) => { if (_hop == h) _hop = null; h.Dispose(); };
                        h.Show();
                    }
                    _hop.Dem(con);
                    break;
                case ViecTuDangXuat.AnHoi:
                    DongHop();
                    break;
                case ViecTuDangXuat.DangXuat:
                    DongHop();
                    _ = GuiAsync(LyDoTuDangXuat.KhongDung);
                    break;
            }
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    private async Task GuiAsync(string lyDo)
    {
        if (_dangGui) { _cho.Loi(lyDo, DateTimeOffset.Now); return; }   // đang gửi lệnh khác ⇒ giữ lý do mới, gửi sau
        _dangGui = true;
        try
        {
            if (await _dangXuat(lyDo)) _cho.Xong(); else _cho.Loi(lyDo, DateTimeOffset.Now);
        }
        finally { _dangGui = false; }
    }

    private void DongHop()
    {
        if (_hop is { IsDisposed: false } h) { _hop = null; h.Close(); }
    }

    private void TrenUi(Action a)
    {
        if (_ui != null) _ui.Post(_ => a(), null); else a();
    }

    /// <summary>Lúc AiiGrow tự khoá Windows (màn hết giờ — LockForm) — SessionLock ngay sau đó không phải bé bấm Win+L.</summary>
    public static DateTimeOffset? TuKhoaLuc;

    private void KhiDoiPhien(object? sender, SessionSwitchEventArgs e)
    {
        if (e.Reason != SessionSwitchReason.SessionLock) return;
        if (TuKhoaLuc is { } tk && (DateTimeOffset.Now - tk).Duration() < TimeSpan.FromSeconds(10)) return;
        TrenUi(() =>
        {
            if (!ApDung()) return;
            DongHop();
            _bo.DaRoi();
            _ = GuiAsync(LyDoTuDangXuat.KhoaMan);
        });
    }

    private void KhiDoiNguon(object? sender, PowerModeChangedEventArgs e)
    {
        if (e.Mode == PowerModes.Suspend)
        {
            if (!ApDung()) return;
            // Windows cho ~2 giây trước khi ngủ: đăng xuất tại máy ngay (dịch vụ báo máy chủ «ngu» ở lượt đồng bộ sau khi thức; mất mạng thì xếp hàng)
            _nguChuaBao = true;
            try
            {
                var t = Task.Run(() => _dangXuat(LyDoTuDangXuat.Ngu));
                if (t.Wait(TimeSpan.FromSeconds(2)) && t.Result) _nguChuaBao = false;   // chỉ khi dịch vụ NHẬN (Ok) — lỗi / quá giờ ⇒ gửi lại khi thức
            }
            catch (Exception ex) { System.Diagnostics.Debug.WriteLine(ex); }
            TrenUi(() => { DongHop(); _bo.DaRoi(); });
        }
        else if (e.Mode == PowerModes.Resume && _nguChuaBao)
        {
            _nguChuaBao = false;
            TrenUi(() => { if (ApDung()) _ = GuiAsync(LyDoTuDangXuat.Ngu); else _cho.Xong(); });
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }

    [DllImport("user32.dll")] private static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);

    /// <summary>Giây từ lần chạm chuột / phím / màn hình cuối của phiên này (0 khi không đọc được — không đăng xuất nhầm).</summary>
    private static double GiayKhongThaoTac()
    {
        var lii = new LASTINPUTINFO { cbSize = (uint)Marshal.SizeOf<LASTINPUTINFO>() };
        if (!GetLastInputInfo(ref lii)) return 0;
        return unchecked((uint)Environment.TickCount - lii.dwTime) / 1000.0;   // uint trừ vòng qua 49,7 ngày vẫn đúng
    }

    public void Dispose()
    {
        try
        {
            SystemEvents.SessionSwitch -= KhiDoiPhien;
            SystemEvents.PowerModeChanged -= KhiDoiNguon;
        }
        catch { }
        _timer.Dispose();
        DongHop();
    }
}

/// <summary>#1006: hộp «Con còn dùng không?» — trên cùng, nút «Con vẫn đang dùng», dòng đếm ngược «Tự đăng xuất sau 0:59».</summary>
internal sealed class ConConDungHop : HopKhayCoBan
{
    public event Action? GiuLai;
    private readonly Label _dem;

    public ConConDungHop() : base("AiiGrow", UI.Px(340))
    {
        Flow.Controls.Add(KhoiCon.Dau("dong_ho_cat", KhoiCon.Mau.Vang, TuDangXuatView.Tieu, TuDangXuatView.Phu, W));
        _dem = UI.Text(TuDangXuatView.DemNguoc(TuDangXuatView.HoiMacDinhGiay), 12f, true, UI.Muted, W);
        _dem.Margin = new Padding(0, UI.Px(4), 0, UI.Px(10));
        Flow.Controls.Add(_dem);
        var giu = KhoiCon.Nut(TuDangXuatView.NutGiu, true, W, "tick");
        giu.Click += (_, _) => { GiuLai?.Invoke(); Close(); };
        Flow.Controls.Add(giu);
        AcceptButton = giu;
        Shown += (_, _) => { try { Activate(); } catch { } };
    }

    public void Dem(int giay) => _dem.Text = TuDangXuatView.DemNguoc(giay);
}
