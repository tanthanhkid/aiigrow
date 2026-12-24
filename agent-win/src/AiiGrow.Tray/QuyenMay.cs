using AiiGrow.Core;

namespace AiiGrow.Tray;

/// <summary>#1412: mục Ba Mẹ vừa duyệt đã dùng được thật trên máy chưa. Hai nửa: dịch vụ áp xong luật (<see cref="PipeCmd.QuyenHieuLuc"/>), và với web —
/// Windows đã phát tín hiệu chính sách mà trình duyệt đang nghe (chỉ phiên của Con làm mới được chính sách của Con nên khay làm nửa này).</summary>
internal static class QuyenMay
{
    private static readonly TimeSpan HanTinHieu = TimeSpan.FromSeconds(10);
    private static readonly SemaphoreSlim MotLuot = new(1, 1);
    private static string? _mocDaDoc;   // mốc luật web (dịch vụ) mà trình duyệt đã được báo đọc lại

    public static async Task<TinhTrangQuyen> XetAsync(string muc, string? kieu)
    {
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.QuyenHieuLuc, AppId = muc, Kieu = kieu });
        if (!r.Ok || r.Status != QuyenHieuLuc.Co) return TinhTrangQuyen.ChuaAp;
        if (string.IsNullOrEmpty(r.MocWeb) || r.MocWeb == _mocDaDoc) return TinhTrangQuyen.Co;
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
