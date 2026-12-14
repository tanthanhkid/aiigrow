using System.Diagnostics;
using System.Runtime.InteropServices;

namespace AiiGrow.Tray;

/// <summary>
/// #1315: nhật ký đo cuộn cho CI «lướt máy yếu» (agent-win/chup-man --kiem-luot-may-yeu, workflow luot-may-yeu-win.yml). CHỈ bật khi biến môi trường
/// <c>AIIGROW_DO_CUON=1</c> (đọc một lần lúc nạp lớp) — mặc định tắt: mọi hàm trả về ngay, bản phát hành không ghi gì, không giữ gì.
/// Ghi ba loại mốc (đồng hồ Stopwatch, ms): «N» = khung cuộn nhận một bước bánh xe (CuonGop.BanhXe), «A» = app bắt đầu áp vị trí đích (CuonGop.Ap —
/// ngay khi nhận nếu đã qua một khung hình, hoặc ở nhịp timer), «D» = vị trí đã đổi và vẽ xong (CuonGop.BatVe) kèm cờ WS_EX_COMPOSITED của khung /
/// cửa sổ ngay lúc đó. Bộ kiểm tính trễ áp = mốc A đầu tiên sau mỗi N; trễ tới màn = mốc D.
/// </summary>
internal static class DoCuon
{
    private const int GwlExStyle = -20;
    private const long WsExComposited = 0x02000000;
    /// <summary>Trần số mốc giữ trong bộ nhớ (lỡ ai bật biến môi trường trên máy thật thì cũng không phình mãi).</summary>
    private const int Tran = 200_000;
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] private static extern IntPtr GetWindowLongPtr(IntPtr h, int i);

    internal static readonly bool Bat = Environment.GetEnvironmentVariable("AIIGROW_DO_CUON") == "1";

    /// <summary>Một mốc. <see cref="Doi"/>: (N) bước này sẽ dời vị trí (chưa chạm đầu / cuối). <see cref="Gop"/>: (D) khung cuộn hoặc cửa sổ chứa nó đang
    /// mang WS_EX_COMPOSITED.</summary>
    internal readonly record struct Moc(char Loai, double Ms, int Y, bool Doi, bool Gop);

    private static readonly Stopwatch _dongHo = Stopwatch.StartNew();
    private static readonly List<Moc> _ds = new();
    private static readonly object _khoa = new();

    internal static double BayGio => _dongHo.Elapsed.TotalMilliseconds;

    /// <summary>Khung cuộn nhận một bước bánh xe; <paramref name="seDoi"/> = đích khác vị trí hiện tại.</summary>
    internal static void Nhan(Control c, int y, bool seDoi)
    {
        if (!Bat) return;
        Them(new Moc('N', BayGio, y, seDoi, false));
    }

    /// <summary>App bắt đầu áp vị trí đích <paramref name="y"/> (trước lượt vẽ).</summary>
    internal static void Ap(Control c, int y)
    {
        if (!Bat) return;
        Them(new Moc('A', BayGio, y, true, false));
    }

    /// <summary>Vị trí cuộn đã áp và khung đã vẽ lại xong.</summary>
    internal static void Da(Control c, int y)
    {
        if (!Bat) return;
        Them(new Moc('D', BayGio, y, true, CoGop(c)));
    }

    /// <summary>Khung <paramref name="c"/> hoặc một cửa sổ cha của nó có WS_EX_COMPOSITED (vẽ gộp cả cây con vào một bộ đệm).</summary>
    internal static bool CoGop(Control c)
    {
        for (Control? x = c; x != null; x = x.Parent)
            if (x.IsHandleCreated && ((long)GetWindowLongPtr(x.Handle, GwlExStyle) & WsExComposited) != 0) return true;
        return false;
    }

    private static void Them(Moc m)
    {
        lock (_khoa) { if (_ds.Count < Tran) _ds.Add(m); }
    }

    internal static List<Moc> Lay()
    {
        lock (_khoa) return new List<Moc>(_ds);
    }

    internal static void Xoa()
    {
        lock (_khoa) _ds.Clear();
    }
}
