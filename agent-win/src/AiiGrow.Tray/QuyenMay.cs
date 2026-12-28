using AiiGrow.Core;

namespace AiiGrow.Tray;

/// <summary>#1412: mục Ba Mẹ vừa duyệt đã dùng được thật trên máy chưa. Hai nửa: dịch vụ áp xong luật (<see cref="PipeCmd.QuyenHieuLuc"/>), và với web —
/// Windows đã phát tín hiệu chính sách mà trình duyệt đang nghe (chỉ phiên của Con làm mới được chính sách của Con nên khay làm nửa này).</summary>
internal static class QuyenMay
{
    private static readonly TimeSpan HanTinHieu = TimeSpan.FromSeconds(10);
    private static readonly SemaphoreSlim MotLuot = new(1, 1);
    private static string? _mocDaDoc;   // mốc luật web (dịch vụ) mà trình duyệt đã được báo đọc lại

    private static long _tinHieuLuc;   // #1487: lần gần nhất Windows phát tín hiệu chính sách máy (tick UTC)
    /// <summary>#1487: gọi một lần lúc khay chạy. Tín hiệu của dịch vụ thường tới TRƯỚC khi khay hỏi; không nghe sẵn thì khay phải tự làm mới rồi chờ,
    /// có máy chờ mãi không thấy dù trình duyệt đã đọc luật mới.</summary>
    public static void Nghe()
    {
        try { WindowsWebPolicyRegistry.NgheTinHieuMay(() => Interlocked.Exchange(ref _tinHieuLuc, DateTime.UtcNow.Ticks)); }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    private static readonly HashSet<string> _theoTep = new();
    /// <summary>#1482: mục được duyệt theo đúng tệp con tải về (lần <see cref="XetAsync"/> gần nhất) ⇒ không có nút «Mở …»: khay không biết tệp nằm ở đâu.</summary>
    public static bool LaTheoTep(string? muc) { lock (_theoTep) return _theoTep.Contains(HopMotApp.Khoa(muc)); }

    public static async Task<TinhTrangQuyen> XetAsync(string muc, string? kieu)
    {
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.QuyenHieuLuc, AppId = muc, Kieu = kieu });
        if (!r.Ok || r.Status != QuyenHieuLuc.Co) return TinhTrangQuyen.ChuaAp;
        lock (_theoTep) { if (r.TheoTep) _theoTep.Add(HopMotApp.Khoa(muc)); else _theoTep.Remove(HopMotApp.Khoa(muc)); }
        if (string.IsNullOrEmpty(r.MocWeb) || r.MocWeb == _mocDaDoc) return TinhTrangQuyen.Co;
        if (QuyenHieuLuc.TinHieuDaGom(Interlocked.Read(ref _tinHieuLuc), r.MocWebLuc)) { _mocDaDoc = r.MocWeb; return TinhTrangQuyen.Co; }
        await MotLuot.WaitAsync();
        try
        {
            if (r.MocWeb == _mocDaDoc) return TinhTrangQuyen.Co;
            var xong = await Task.Run(() =>
            {
                try { return WindowsWebPolicyRegistry.LamMoiVaChoTinHieu(HanTinHieu); }
                catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); return false; }
            });
            if (!xong) return TinhTrangQuyen.ChoTrinhDuyet;
            _mocDaDoc = r.MocWeb;
            return TinhTrangQuyen.Co;
        }
        finally { MotLuot.Release(); }
    }
}
