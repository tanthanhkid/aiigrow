using System.Diagnostics;
using System.Drawing.Imaging;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using AiiGrow.Core;
using AiiGrow.Tray;

namespace AiiGrow.ChupMan;

/// <summary>
/// #1315 (bắt lại #1295): lướt «Nhiệm vụ của con» trên máy yếu giả lập. Chạy riêng: <c>AiiGrow.ChupMan.exe --chup-man &lt;thư mục&gt; --kiem-luot-may-yeu</c>
/// với AIIGROW_DO_CUON=1, bên trong Job Object giới hạn CPU / nhân / RAM (chup-man/may-yeu.ps1 dựng — workflow luot-may-yeu-win.yml).
///   1. AppForm, mục Nhiệm vụ, 50 thẻ mẫu (không máy chủ).
///   2. Một luồng nền gửi lăn chuột thật (SendInput) vào giữa danh sách: 60 bước xuống rồi 60 bước lên, nhịp 16–30 ms (đồng hồ chờ độ phân giải cao —
///      không đổi độ phân giải timer của hệ thống, timer WinForms của app chạy như trên máy Con); sau đó kéo thanh cuộn.
///   3. Trễ áp mỗi bước = từ lúc khung nhận bước (DoCuon «N») tới lúc app bắt đầu dời vị trí (DoCuon «A» đầu tiên sau đó) — đúng chỗ #1295 hỏng: bản cũ
///      chỉ dời trong WM_TIMER (bị bỏ đói khi bước đến liên tục ⇒ đứng rồi nhảy). ĐẠT: p95 ≤ 50 ms, không bước nào chờ > 100 ms.
///      Trễ gửi→vẽ xong và thời gian mỗi lượt vẽ chỉ GHI (không chặn): runner Actions không GPU vẽ một khung danh sách mất 75–200 ms kể cả khi không giới
///      hạn gì (đo 14/12, cả bản cũ lẫn bản mới, PR #1316) ⇒ chặn theo đó thì đỏ mọi bản, không phân biệt được gì.
///   4. Mỗi lần vẽ xong một bước, khung cuộn (hoặc cửa sổ) phải còn WS_EX_COMPOSITED (≥ 95 % số lần, lăn và kéo); nghỉ cuộn thì cờ phải tắt.
///   5. Chụp màn trong lúc lăn (lượt phụ sau phần đo): khối đen thuần / lệch so với dựng lại sạch — CHỈ báo (::warning), không làm đỏ job.
/// </summary>
internal static partial class ChupMain
{
    private static bool _kiemLuot;

    private const double NguongP95Ms = 50, NguongDungMs = 100, NguongGop = 0.95;

    [StructLayout(LayoutKind.Sequential)]
    private struct MouseInput { public int Dx, Dy; public uint MouseData, Flags, Time; public IntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Input { public uint Type; public MouseInput Mi; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    private struct ScrollBarInfo
    {
        public int CbSize; public Rect RcScrollBar; public int DxyLineButton, XyThumbTop, XyThumbBottom, Reserved;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 6)] public int[] RgState;
    }
    private const uint InputMouse = 0, MeWheel = 0x0800, MeLeftDown = 0x0002, MeLeftUp = 0x0004;
    private const int ObjIdVScroll = unchecked((int)0xFFFFFFFB);
    [DllImport("user32.dll", SetLastError = true)] private static extern uint SendInput(uint n, Input[] inputs, int cb);
    [DllImport("user32.dll")] private static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] private static extern bool GetScrollBarInfo(IntPtr h, int idObject, ref ScrollBarInfo sbi);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr CreateWaitableTimerExW(IntPtr attr, string? name, uint flags, uint access);
    [DllImport("kernel32.dll")] private static extern bool SetWaitableTimer(IntPtr h, ref long due, int period, IntPtr cb, IntPtr arg, bool resume);
    [DllImport("kernel32.dll")] private static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] private static extern bool IsProcessInJob(IntPtr process, IntPtr job, out bool result);

    /// <summary>Chờ <paramref name="ms"/> bằng waitable timer độ phân giải cao (Win10 1803+); không có thì Sleep(1) + đồng hồ.</summary>
    private sealed class ChoChinhXac : IDisposable
    {
        private readonly IntPtr _h = CreateWaitableTimerExW(IntPtr.Zero, null, 0x2 /* HIGH_RESOLUTION */, 0x1F0003);
        public bool CaoPhanGiai => _h != IntPtr.Zero;
        public void Cho(double ms)
        {
            if (_h != IntPtr.Zero)
            {
                long due = -(long)(ms * 10_000);
                SetWaitableTimer(_h, ref due, 0, IntPtr.Zero, IntPtr.Zero, false);
                WaitForSingleObject(_h, 0xFFFFFFFF);
                return;
            }
            var sw = Stopwatch.StartNew();
            while (sw.Elapsed.TotalMilliseconds < ms) Thread.Sleep(1);
        }
        public void Dispose() { if (_h != IntPtr.Zero) CloseHandle(_h); }
    }

    private static void GuiChuot(uint co, int data = 0)
    {
        var a = new[] { new Input { Type = InputMouse, Mi = new MouseInput { Flags = co, MouseData = unchecked((uint)data) } } };
        SendInput(1, a, Marshal.SizeOf<Input>());
    }

    private static async Task KiemLuotMayYeu()
    {
        const string ten = "kiem-luot-may-yeu";
        var p = Process.GetCurrentProcess();
        IsProcessInJob(p.Handle, IntPtr.Zero, out var trongJob);
        Log($"{ten}: máy {Environment.ProcessorCount} nhân logic · affinity tiến trình 0x{(long)p.ProcessorAffinity:X} · trong Job Object: {trongJob} · màn {Screen.PrimaryScreen!.Bounds.Size} · vùng làm việc {Screen.PrimaryScreen.WorkingArea.Size} · DoCuon.Bat={DoCuon.Bat}");
        if (!DoCuon.Bat) { _loi++; Log($"LỖI {ten}: chưa bật AIIGROW_DO_CUON=1 — app không ghi mốc cuộn"); return; }

        var f = new AppForm();
        try
        {
            DatTruong(f, "_dangTai", true);
            var tq = TongQuan();
            // ~50 thẻ như Con có nhiều nhiệm vụ (ảnh / xong / mô tả xen kẽ — thẻ cao thấp khác nhau)
            tq.NhiemVu = Enumerable.Range(1, 50).Select(i => new HvNhiemVu
            {
                Id = "m" + i, Ten = $"Nhiệm vụ mẫu số {i}", MoTa = i % 3 == 0 ? "Chụp ảnh gửi Ba Mẹ xem nhé" : "", Diem = 10, Sao = 10,
                BangChung = i % 2 == 0 ? "anh" : "xong", TrangThai = i % 7 == 0 ? "dang_lam" : "san_sang", Luot = i % 7 == 0 ? "l" + i : null,
                Hinh = i % 4 == 0 ? "cay" : "sach", Bo = "tu_lap",
            }).ToList();
            DatTruong(f, "_tq", tq);
            DatTruong(f, "_ch", CuaHang());
            DatTruong(f, "_viQua", ViQuaMau());
            f.TinMoi = 0;
            var wa = Screen.PrimaryScreen.WorkingArea;
            DatCuaSo(f, new Size(Math.Min(UI.Px(1000), wa.Width), Math.Min(UI.Px(720), wa.Height)), laClient: false);
            var s = TrangThai();
            f.Apply(s, DateTimeOffset.Now, KetNoiView.Chon(true, s));
            f.ShowFront(MucApp.NhiemVu);
            f.TopMost = true;
            f.Activate();
            SetForegroundWindow(f.Handle);
            await Cho(2500);
            Bom();

            var c = (FlowLayoutPanel)Lay(f, "_content")!;
            int max = Math.Max(0, c.DisplayRectangle.Height - c.ClientSize.Height);
            var vung = c.RectangleToScreen(c.ClientRectangle);
            Log($"{ten}: cửa sổ {f.Bounds} · vùng cuộn {vung} · nội dung cao {c.DisplayRectangle.Height} · cuộn tối đa {max} px");
            if (max < 1500) { _loi++; Log($"LỖI {ten}: danh sách không đủ dài ({max} px)"); return; }

            // bước lăn: 60 bước không chạm đáy (chuột thật 120 / nấc; touchpad gửi bước nhỏ hơn)
            int buoc = Math.Clamp(max / 65 / 10 * 10, 30, 120);
            var tam = new Point(vung.Left + vung.Width / 2, vung.Top + vung.Height / 2);
            SetCursorPos(tam.X, tam.Y);
            Bom();

            var rnd = new Random(1315);
            var nhip = Enumerable.Range(0, 120).Select(_ => 16 + rnd.NextDouble() * 14).ToArray();
            bool caoPhanGiai = false;
            DoCuon.Xoa();
            double batDau = DoCuon.BayGio;
            // mốc gửi từng bước (cùng đồng hồ DoCuon) — Windows GỘP các WM_MOUSEWHEEL còn trong hàng đợi thành một (cộng delta) khi app bận, nên số lần app
            // «nhận» ít hơn số bước gửi; trễ thật của một bước tính từ lúc gửi tới lúc vị trí vẽ xong đã tới đích của bước đó
            var gui = new double[2, 60];
            var moc = new (string Luot, double Tu, double Den)[2];
            await Task.Run(() =>
            {
                using var cho = new ChoChinhXac();
                caoPhanGiai = cho.CaoPhanGiai;
                for (int luot = 0; luot < 2; luot++)
                {
                    double tu = DoCuon.BayGio;
                    for (int i = 0; i < 60; i++)
                    {
                        gui[luot, i] = DoCuon.BayGio;
                        GuiChuot(MeWheel, luot == 0 ? -buoc : buoc);
                        cho.Cho(nhip[luot * 60 + i]);
                    }
                    moc[luot] = (luot == 0 ? "lăn xuống" : "lăn lên", tu, DoCuon.BayGio);
                    // chờ app vẽ nốt các bước còn dồn (máy yếu vẽ chậm hơn nhịp tay) — tối đa 6 s — rồi nghỉ như tay dừng
                    int dich = Math.Clamp(luot == 0 ? 60 * buoc : 0, 0, max);
                    var sw = Stopwatch.StartNew();
                    while (sw.ElapsedMilliseconds < 6000 && DoCuon.Lay().LastOrDefault(m => m.Loai == 'D') is var d && (d.Loai != 'D' || d.Y != dich)) cho.Cho(50);
                    cho.Cho(500);
                }
            });
            // cho app vẽ nốt bước cuối, rồi kiểm cờ đã tắt khi nghỉ cuộn
            for (int i = 0; i < 20; i++) { Bom(1); await Cho(40); }
            var mocLan = DoCuon.Lay();
            bool gopKhiNghi = DoCuon.CoGop(c);
            Log($"{ten}: bước lăn {buoc} px · nhịp 16–30 ms (chờ {(caoPhanGiai ? "waitable timer độ phân giải cao" : "Sleep(1)")}) · gửi 2×60 bước · app nhận {mocLan.Count(m => m.Loai == 'N')} lần (Windows gộp bước khi app bận) · {mocLan.Count(m => m.Loai == 'D')} lần vị trí đổi");

            int loiTruoc = _loi;
            var tatCaTre = new List<double>();
            int tongDung = 0;
            int yDau = 0;
            for (int luot = 0; luot < 2; luot++)
            {
                var (tenLuot, tu, den) = moc[luot];
                int chieu = luot == 0 ? 1 : -1;
                var den2 = luot == 0 ? moc[1].Tu : mocLan.Count > 0 ? mocLan[^1].Ms + 1 : den;
                var r = PhanTich(mocLan, Enumerable.Range(0, 60).Select(i => gui[luot, i]).ToArray(), yDau, chieu, buoc, max, tu, den2);
                tatCaTre.AddRange(r.TreAp);
                tongDung += r.Dung;
                Log($"KQ {tenLuot}: trễ áp (nhận→bắt đầu dời) p50 {PhanVi(r.TreAp, 50):0.0} · p95 {PhanVi(r.TreAp, 95):0.0} · max {Max(r.TreAp):0.0} ms · chờ > {NguongDungMs:0} ms: {r.Dung} · app nhận {r.Nhan} lần, dời {r.SoAp} lần · "
                    + $"[ghi, không chặn] trễ gửi→vẽ xong p50 {PhanVi(r.Tre, 50):0.0} · p95 {PhanVi(r.Tre, 95):0.0} ms · một lượt vẽ p50 {PhanVi(r.VeMat, 50):0.0} · max {Max(r.VeMat):0.0} ms · "
                    + $"có WS_EX_COMPOSITED {r.CoGop}/{r.SoVe} lần vẽ · y {yDau} → {r.YCuoi} (đích {r.Dich})");
                if (r.YCuoi != r.Dich) { _loi++; Log($"LỖI {ten} {tenLuot}: vị trí cuối {r.YCuoi} ≠ đích {r.Dich} (bước lăn không tới khung cuộn?)"); }
                if (r.SoVe == 0 || (double)r.CoGop / r.SoVe < NguongGop)
                { _loi++; Log($"LỖI {ten} {tenLuot}: khung cuộn không giữ WS_EX_COMPOSITED suốt lượt cuộn ({r.CoGop}/{r.SoVe} lần vẽ, cần ≥ {NguongGop:P0}) — thẻ có thể vẽ dở (#1295)"); }
                yDau = r.YCuoi;
            }
            double p95 = PhanVi(tatCaTre, 95);
            Log($"KQ lăn (cả hai lượt): {tatCaTre.Count} lần nhận · trễ áp p50 {PhanVi(tatCaTre, 50):0.0} · p90 {PhanVi(tatCaTre, 90):0.0} · p95 {p95:0.0} · p99 {PhanVi(tatCaTre, 99):0.0} · max {Max(tatCaTre):0.0} ms · đứng > {NguongDungMs:0} ms: {tongDung}");
            if (tatCaTre.Count > 0 && p95 > NguongP95Ms) { _loi++; Log($"LỖI {ten}: trễ áp bước cuộn p95 {p95:0.0} ms > {NguongP95Ms:0} ms (#1295: danh sách theo tay chậm)"); }
            if (tongDung > 0) { _loi++; Log($"LỖI {ten}: {tongDung} bước chờ > {NguongDungMs:0} ms mới được dời — đứng hình rồi nhảy (#1295)"); }
            if (gopKhiNghi) { _loi++; Log($"LỖI {ten}: nghỉ cuộn ~800 ms mà khung vẫn mang WS_EX_COMPOSITED (cờ thường trực làm ô nhập / khung vẽ lại liên tục — #1175)"); }
            else Log($"ok {ten}: nghỉ cuộn thì WS_EX_COMPOSITED đã tắt");

            // kéo thanh cuộn (WM_VSCROLL qua vòng kéo của Windows)
            c.AutoScrollPosition = Point.Empty;
            for (int i = 0; i < 10; i++) { Bom(1); await Cho(40); }
            var sbi = new ScrollBarInfo { CbSize = Marshal.SizeOf<ScrollBarInfo>() };
            if (!GetScrollBarInfo(c.Handle, ObjIdVScroll, ref sbi)) Log($"{ten}: không đọc được thanh cuộn — bỏ phần kéo");
            else
            {
                var x = (sbi.RcScrollBar.Left + sbi.RcScrollBar.Right) / 2;
                var y0 = sbi.RcScrollBar.Top + (sbi.XyThumbTop + sbi.XyThumbBottom) / 2;
                int duong = Math.Max(60, (sbi.RcScrollBar.Bottom - sbi.RcScrollBar.Top - (sbi.XyThumbBottom - sbi.XyThumbTop)) * 2 / 3);
                DoCuon.Xoa();
                double tu = DoCuon.BayGio;
                await Task.Run(() =>
                {
                    using var cho = new ChoChinhXac();
                    SetCursorPos(x, y0);
                    cho.Cho(80);
                    GuiChuot(MeLeftDown);
                    cho.Cho(80);
                    for (int i = 1; i <= 40; i++) { SetCursorPos(x, y0 + duong * i / 40); cho.Cho(nhip[i]); }
                    cho.Cho(80);
                    GuiChuot(MeLeftUp);
                });
                for (int i = 0; i < 10; i++) { Bom(1); await Cho(30); }
                var mk = DoCuon.Lay().Where(m => m.Loai == 'D').ToList();
                int coGop = mk.Count(m => m.Gop);
                double hoMax = 0;
                for (int i = 1; i < mk.Count; i++) hoMax = Math.Max(hoMax, mk[i].Ms - mk[i - 1].Ms);
                Log($"KQ kéo thanh cuộn: {mk.Count} lần vị trí đổi ({(mk.Count > 0 ? mk[0].Y : 0)} → {(mk.Count > 0 ? mk[^1].Y : 0)} px) · khoảng lớn nhất giữa hai lần {hoMax:0.0} ms (chỉ báo) · lần vẽ có WS_EX_COMPOSITED {coGop}/{mk.Count}");
                if (mk.Count < 5) Log($"::warning::{ten}: kéo thanh cuộn chỉ đổi vị trí {mk.Count} lần (runner không nhận kéo chuột?) — không tính");
                else if ((double)coGop / mk.Count < NguongGop)
                { _loi++; Log($"LỖI {ten} kéo thanh cuộn: khung không giữ WS_EX_COMPOSITED ({coGop}/{mk.Count} lần vẽ, cần ≥ {NguongGop:P0})"); }
            }

            GhiMoc(Path.Combine(_ra, "do-cuon.csv"), mocLan, batDau);
            SetCursorPos(tam.X, tam.Y);
            await ChupKhiLan(c, buoc, ten);
            Log(_loi == loiTruoc ? $"ĐẠT {ten}" : $"KHÔNG ĐẠT {ten}");
        }
        finally { f.TopMost = false; f.Dispose(); }
    }

    private sealed record KetQua(List<double> TreAp, int Dung, int Nhan, int SoAp, List<double> Tre, List<double> VeMat, int SoVe, int CoGop, int YCuoi, int Dich);

    private static double Max(List<double> a) => a.Count > 0 ? a.Max() : 0;

    /// <summary>Một lượt lăn trong [tu, den). Trễ áp: mỗi lần app nhận bước có dời (N) → mốc A đầu tiên sau đó (không có ⇒ chờ tới hết cửa sổ, tính đứng).
    /// Ghi thêm: trễ gửi→vẽ xong của từng bước gửi (đích y0 + chiều·(k+1)·bước, mốc D đầu tiên đã tới đích) và thời gian mỗi lượt vẽ (A → D).</summary>
    private static KetQua PhanTich(List<DoCuon.Moc> ds, double[] gui, int y0, int chieu, int buoc, int max, double tu, double den)
    {
        var trong = ds.Where(m => m.Ms >= tu && m.Ms < den).ToList();
        var ve = trong.Where(m => m.Loai == 'D').ToList();
        var treAp = new List<double>();
        var veMat = new List<double>();
        var cho = new List<double>();
        int nhan = 0, soAp = 0, dung = 0;
        double? batDauVe = null;
        foreach (var m in trong)
        {
            switch (m.Loai)
            {
                case 'N': nhan++; if (m.Doi) cho.Add(m.Ms); break;
                case 'A':
                    soAp++;
                    foreach (var t in cho) { treAp.Add(m.Ms - t); if (m.Ms - t > NguongDungMs) dung++; }
                    cho.Clear();
                    batDauVe = m.Ms;
                    break;
                case 'D':
                    if (batDauVe is double b0) { veMat.Add(m.Ms - b0); batDauVe = null; }
                    break;
            }
        }
        foreach (var t in cho) { treAp.Add(den - t); dung++; }
        var tre = new List<double>();
        for (int k = 0; k < gui.Length; k++)
        {
            int dich = Math.Clamp(y0 + chieu * (k + 1) * buoc, 0, max);
            var d = ve.FirstOrDefault(m => m.Ms >= gui[k] && (chieu > 0 ? m.Y >= dich : m.Y <= dich));
            tre.Add(d.Loai == 'D' ? d.Ms - gui[k] : den - gui[k]);
        }
        int dichCuoi = Math.Clamp(y0 + chieu * gui.Length * buoc, 0, max);
        return new KetQua(treAp, dung, nhan, soAp, tre, veMat, ve.Count, ve.Count(m => m.Gop), ve.Count > 0 ? ve[^1].Y : y0, dichCuoi);
    }

    private static double PhanVi(List<double> a, double p)
    {
        if (a.Count == 0) return 0;
        var s = a.OrderBy(x => x).ToList();
        return s[Math.Clamp((int)Math.Ceiling(p / 100 * s.Count) - 1, 0, s.Count - 1)];
    }

    private static void GhiMoc(string duong, List<DoCuon.Moc> ds, double goc)
    {
        var sb = new StringBuilder("loai,ms,y,doi,gop\n");
        foreach (var m in ds)
            sb.Append(m.Loai).Append(',').Append((m.Ms - goc).ToString("0.00", CultureInfo.InvariantCulture)).Append(',').Append(m.Y)
              .Append(',').Append(m.Doi ? 1 : 0).Append(',').Append(m.Gop ? 1 : 0).Append('\n');
        File.WriteAllText(duong, sb.ToString(), new UTF8Encoding(false));
    }

    /// <summary>Lượt phụ (sau phần đo, không tính vào trễ): lăn 30 bước, luồng nền chụp vùng cuộn mỗi ~60 ms; ảnh có khối đen thuần ⇒ báo. Đứng yên
    /// cuối lượt: so ảnh trên màn với dựng lại sạch. Chỉ ::warning — không làm đỏ job.</summary>
    private static async Task ChupKhiLan(FlowLayoutPanel c, int buoc, string ten)
    {
        c.AutoScrollPosition = Point.Empty;
        for (int i = 0; i < 10; i++) { Bom(1); await Cho(30); }
        var r = c.RectangleToScreen(c.ClientRectangle);
        r.Intersect(SystemInformation.VirtualScreen);
        int soAnh = 0, anhDen = 0, luu = 0;
        await Task.Run(() =>
        {
            using var cho = new ChoChinhXac();
            var sw = Stopwatch.StartNew();
            double lanChup = 0;
            for (int i = 0; i < 30; i++)
            {
                GuiChuot(MeWheel, -buoc);
                cho.Cho(22);
                if (sw.Elapsed.TotalMilliseconds - lanChup < 60) continue;
                lanChup = sw.Elapsed.TotalMilliseconds;
                using var b = new Bitmap(r.Width, r.Height, PixelFormat.Format24bppRgb);
                using (var g = Graphics.FromImage(b)) g.CopyFromScreen(r.Location, Point.Empty, r.Size);
                soAnh++;
                if (DemDen(b).TrongKhoi > 0)
                {
                    anhDen++;
                    if (luu++ < 3) b.Save(Path.Combine(_ra, $"{ten}-den-{luu}.png"), ImageFormat.Png);
                }
            }
        });
        for (int i = 0; i < 15; i++) { Bom(1); await Cho(40); }
        int hong = 0;
        SoBuoc(c, ten, "đứng yên sau lượt chụp", ref hong);
        Log($"KQ chụp khi lăn (chỉ báo): {soAnh} ảnh trong lúc lăn, {anhDen} ảnh có khối đen thuần · đứng yên so với dựng lại sạch: {(hong == 0 ? "khớp" : "LỆCH")}");
        if (anhDen > 0 || hong > 0) Log($"::warning::{ten}: chụp màn khi lăn thấy {anhDen} ảnh có khối đen / {hong} lần lệch khi đứng yên (chỉ báo, xem artifact)");
    }
}
