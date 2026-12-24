using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using AiiGrow.Core;
using Microsoft.Win32;

namespace AiiGrow.Tray;

/// <summary>
/// #1406: mỗi lần con đăng nhập Windows, bật sẵn bộ gõ tiếng Việt trong CHÍNH tài khoản của con. Chạy ở khay (quyền của con, HKCU của con); chỉ khi dịch vụ xác nhận
/// đây đúng là phiên của con (<see cref="TrayState.BoGoMay"/> khác null) ⇒ tài khoản Ba Mẹ không bị đụng. Chọn gì do <see cref="BoGo.Chon"/> (Core, có test).
/// Làm MỘT lần mỗi lần đăng nhập: sau đó con chuyển sang tiếng Anh thì giữ nguyên, kể cả khi khay chạy lại (dấu ở khoá registry volatile — mất khi đăng xuất).
/// </summary>
internal sealed class BoGoKhay
{
    private const string Khoa = @"Software\AiiGrow\BoGo", KhoaPhien = @"Software\AiiGrow\BoGoPhien";
    private const string KhoaHoSo = @"Control Panel\International\User Profile";
    private const string KhoaRun = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const int ChoTuKhoiDongMs = 20_000;       // UniKey / EVKey trong khoá Run lên chậm lúc đăng nhập
    private const int ChoMoXongMs = 5_000;            // mở bộ gõ rời xong còn chạy sau chừng này mới coi là được
    private const int TheoDoiMs = 2 * 60_000;         // bộ gõ rời tắt trong chừng này sau đăng nhập = hỏng / bị chặn; muộn hơn = con tự tắt
    private const int GuiLaiMs = 10 * 60_000;         // dịch vụ khởi động lại thì biết lại kết quả

    private readonly int _phien = Process.GetCurrentProcess().SessionId;
    private readonly long _batDau = Environment.TickCount64;
    private long _sau, _guiLuc = long.MinValue, _xongLuc = long.MinValue;
    private int _dang, _loi, _moHong;
    private bool _roiHong;
    private bool _thayRoi;        // lượt trước đã thấy bộ gõ rời chạy (bản bị dịch vụ đóng ngay thì không tính)
    private bool _daTat;          // đã thử tắt bộ gõ Windows của AiiGrow — tắt không được thì không thử lại mỗi lượt (đổi bàn phím mặc định của con liên tục)
    private bool _loiChuaCoTip;   // báo «loi» lúc tài khoản chưa có bộ gõ Windows nào ⇒ Ba Mẹ thêm tay thì thử lại ngay, không chờ đăng nhập lại

    /// <summary>Gọi mỗi lượt trạng thái (3 giây). Việc chạy ở luồng riêng, không giữ giao diện.</summary>
    public void Xet(TrayState st)
    {
        if (st.BoGoMay is not { } tinCay || Environment.TickCount64 < _sau || Interlocked.Exchange(ref _dang, 1) == 1) return;
        var t = new Thread(() =>
        {
            int nghi = 60_000;
            try { nghi = Luot(tinCay); }
            catch (Exception e) { Debug.WriteLine(e); }
            finally { _sau = Environment.TickCount64 + nghi; Volatile.Write(ref _dang, 0); }
        }) { IsBackground = true, Name = "BoGo" };
        t.SetApartmentState(ApartmentState.STA);
        t.Start();
    }

    /// <returns>Số mili giây nghỉ trước lượt sau.</returns>
    private int Luot(IReadOnlyList<string> tinCay)
    {
        var bay = Environment.TickCount64;
        var chay = RoiDangChay();
        var daXong = DocPhien();
        if (daXong != null)
        {
            // con mở UniKey sau khi AiiGrow đã bật bộ gõ Windows ⇒ tắt cái của AiiGrow
            if (chay && !_daTat && BoGo.CuaAiiGrow(TipDaDat(), TipDangCo()))
            {
                if (!_thayRoi) { _thayRoi = true; return 7_000; }
                _daTat = true;
                TatWindows(); daXong = KetQuaBoGo.Roi; GhiPhien(daXong); _guiLuc = long.MinValue;
            }
            else if (daXong == KetQuaBoGo.Loi && (chay || (_loiChuaCoTip && TipDangCo() != null))) daXong = null;
            else if (!chay && daXong == KetQuaBoGo.Roi && _xongLuc != long.MinValue && bay - _xongLuc < TheoDoiMs) { _roiHong = true; daXong = null; }
        }
        _thayRoi = chay;
        if (daXong == null)
        {
            if (!chay && !_roiHong && bay - _batDau < ChoTuKhoiDongMs && BoGo.CoTuKhoiDong(LenhRun())) return 2_000;
            var kq = ApDung(chay, tinCay);
            if (kq == null) return _roiHong ? 0 : 20_000;   // bộ gõ rời không chạy được ⇒ thử lại một lần (luật chặn có thể chưa kịp cập nhật), rồi chọn cái khác
            if (kq == KetQuaBoGo.Loi && ++_loi < 3) return 30_000;   // lúc vừa đăng nhập dịch vụ nhập liệu của Windows có thể chưa sẵn sàng
            _loi = 0;
            _daTat = false;
            _loiChuaCoTip = kq == KetQuaBoGo.Loi && TipDangCo() == null;
            GhiPhien(kq);
            _xongLuc = Environment.TickCount64;
            _guiLuc = long.MinValue;
            daXong = kq;
        }
        if (_guiLuc == long.MinValue || Environment.TickCount64 - _guiLuc > GuiLaiMs)
        {
            var r = PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.BoGo, Kind = daXong }).GetAwaiter().GetResult();
            if (r.Ok) _guiLuc = Environment.TickCount64;
        }
        return 15_000;
    }

    /// <returns><see cref="KetQuaBoGo"/>; null = bộ gõ rời không chạy được, chọn lại.</returns>
    private string? ApDung(bool chay, IReadOnlyList<string> tinCay)
    {
        string? daDat = TipDaDat(), dangCo = TipDangCo();
        var c = BoGo.Chon(chay, dangCo ?? daDat, BoGo.CuaAiiGrow(daDat, dangCo), tinCay, _roiHong);
        switch (c.Viec)
        {
            case ViecBoGo.Giu: return KetQuaBoGo.Roi;
            case ViecBoGo.TatWindows: TatWindows(); return KetQuaBoGo.Roi;
            case ViecBoGo.MoRoi:
                try
                {
                    Process.Start(new ProcessStartInfo(c.Duong!) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(c.Duong!)! })?.Dispose();
                    Thread.Sleep(ChoMoXongMs);
                    if (RoiDangChay()) return KetQuaBoGo.Roi;
                }
                catch (Exception e) { Debug.WriteLine(e); }   // bị chặn / đòi quyền quản trị
                _roiHong = ++_moHong >= 2;
                return null;
            default: return BatWindows(c.Tip!) ? KetQuaBoGo.Windows : KetQuaBoGo.Loi;
        }
    }

    private bool RoiDangChay()
    {
        bool co = false;
        foreach (var p in Process.GetProcesses())
        {
            try { if (p.SessionId == _phien && BoGo.LaTen(p.ProcessName + ".exe")) co = true; } catch { }
            p.Dispose();
        }
        return co;
    }

    // ---- registry của con

    private static string? TipDangCo()
    {
        using var goc = Registry.CurrentUser.OpenSubKey(KhoaHoSo);
        if (goc == null) return null;
        var ten = new List<string>();
        foreach (var n in goc.GetSubKeyNames())
            using (var k = goc.OpenSubKey(n))
                if (k != null) ten.AddRange(k.GetValueNames());
        return BoGo.TipTrongHoSo(ten, goc.GetValue("InputMethodOverride") as string);
    }

    private static string? TipDaDat()
    {
        using var k = Registry.CurrentUser.OpenSubKey(Khoa);
        return k?.GetValue("Tip") as string;
    }

    private static IEnumerable<string?> LenhRun()
    {
        var ds = new List<string?>();
        foreach (var (hive, view) in new[] { (RegistryHive.CurrentUser, RegistryView.Default), (RegistryHive.LocalMachine, RegistryView.Registry64), (RegistryHive.LocalMachine, RegistryView.Registry32) })
            try
            {
                using var b = RegistryKey.OpenBaseKey(hive, view);
                using var k = b.OpenSubKey(KhoaRun);
                if (k != null) ds.AddRange(k.GetValueNames().Select(n => k.GetValue(n) as string));
            }
            catch (Exception e) { Debug.WriteLine(e); }
        return ds;
    }

    /// <summary>Kết quả đã áp trong LẦN ĐĂNG NHẬP này (null = chưa áp).</summary>
    private string? DocPhien()
    {
        using var k = Registry.CurrentUser.OpenSubKey(KhoaPhien);
        return k?.GetValue("Phien") is int p && p == _phien && k.GetValue("KetQua") is string s && KetQuaBoGo.HopLe(s) ? s : null;
    }

    private void GhiPhien(string kq)
    {
        using var k = Registry.CurrentUser.CreateSubKey(KhoaPhien, RegistryKeyPermissionCheck.ReadWriteSubTree, RegistryOptions.Volatile);
        k.SetValue("KetQua", kq);
        k.SetValue("Phien", _phien, RegistryValueKind.DWord);
    }

    // ---- bộ gõ của Windows (input.dll không có thư viện nhập ⇒ lấy hàm lúc chạy, chỉ nạp từ System32)

    [UnmanagedFunctionPointer(CallingConvention.Winapi, CharSet = CharSet.Unicode)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private delegate bool HamLayout([MarshalAs(UnmanagedType.LPWStr)] string psz, uint co);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetKeyboardLayoutName(StringBuilder klid);

    [DllImport("user32.dll")]
    private static extern IntPtr GetKeyboardLayout(uint luong);

    private const uint IlotDisabled = 0x80;

    private static bool Goi(string ham, string psz, uint co)
    {
        if (!NativeLibrary.TryLoad(Path.Combine(Environment.SystemDirectory, "input.dll"), out var h)) return false;
        try { return NativeLibrary.TryGetExport(h, ham, out var p) && Marshal.GetDelegateForFunctionPointer<HamLayout>(p)(psz, co); }
        finally { NativeLibrary.Free(h); }
    }

    private static bool BatWindows(string tip)
    {
        if (TipDangCo() == null)
        {
            // AiiGrow thêm ⇒ nhớ để tắt đúng cái này khi con chuyển sang bộ gõ rời, và trả lại bàn phím mặc định trước đó
            if (TipDaDat() == null)
            {
                using var k = Registry.CurrentUser.CreateSubKey(Khoa);
                k.SetValue("Tip", tip);
                var klid = new StringBuilder(9);
                if (GetKeyboardLayoutName(klid)) k.SetValue("MacDinhTruoc", $"{(long)GetKeyboardLayout(0) & 0xFFFF:X4}:{klid}");
            }
            if (!Goi("InstallLayoutOrTip", tip, 0))
            {
                // chưa thêm được ⇒ bỏ dấu, để bộ gõ Ba Mẹ / con thêm tay sau này không bị coi là của AiiGrow rồi bị tắt
                if (TipDangCo() == null) Registry.CurrentUser.DeleteSubKeyTree(Khoa, throwOnMissingSubKey: false);
                return false;
            }
        }
        return Goi("SetDefaultLayoutOrTip", tip, 0);   // cờ 0: lưu và áp cho phiên đang chạy
    }

    private static void TatWindows()
    {
        if (TipDaDat() is not { } tip) return;
        using (var k = Registry.CurrentUser.OpenSubKey(Khoa))
            if (k?.GetValue("MacDinhTruoc") is string truoc) Goi("SetDefaultLayoutOrTip", truoc, 0);
        if (Goi("InstallLayoutOrTip", tip, IlotDisabled)) Registry.CurrentUser.DeleteSubKeyTree(Khoa, throwOnMissingSubKey: false);
    }
}
