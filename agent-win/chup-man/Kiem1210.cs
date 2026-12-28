using System.Diagnostics;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using AiiGrow.ClayUi;
using AiiGrow.Core;
using AiiGrow.Tray;

namespace AiiGrow.ChupMan;

/// <summary>
/// #1210 — bộ đo chớp khi chuyển màn / mở khoá / mở màn mới, và độ nặng (CPU, bộ nhớ, GDI) của app Con Windows.
///   kiem-chop-1210: mỗi lần chuyển, một luồng ưu tiên cao chụp liên tục vùng màn đang đổi (CopyFromScreen = đúng khung DWM đưa ra màn) từ lúc ra lệnh tới
///     khi yên. Khung nào KHÁC cả ảnh trước lẫn ảnh sau (lệch &gt; <see cref="NguongKhung"/>) là khung dở dang — Con thấy màn vẽ từng mảng, mảng trắng / đen,
///     màn cũ lẫn màn mới. Đạt = 0 khung dở ở mọi lần chuyển, cả lượt thường lẫn lượt «máy yếu» (1 lõi CPU, 2 luồng tranh CPU).
///     Ghi thêm: thời gian tới khung hoàn chỉnh, số lần vẽ control Clay (NenCache.Ve), số ảnh nền dựng (NenCache.Anh).
///   do-nhe-1210: CPU / working set / private / GDI / USER khi app rảnh 60 giây và màn khoá rảnh 30 giây; 40 lần chuyển mục liên tục (ms mỗi lần,
///     GDI / bộ nhớ tăng sau khi thu gom) — rò GDI sau 40 lần chuyển là lỗi.
/// </summary>
internal static partial class ChupMain
{
    /// <summary>Tỉ lệ điểm lệch rõ để coi hai khung là khác nhau (1 % — chữ giờ «HH:mm» đổi phút giữa chừng chỉ ~0,5 %).</summary>
    private const double NguongKhung = 0.01;

    [DllImport("user32.dll")] private static extern uint GetGuiResources(IntPtr hProcess, uint uiFlags);

    private sealed record KqChuyen(string Ten, bool Yeu, int SoKhung, int KhungDo, double MsLenh, double MsXong, int VeNen, int DungNen, double LechTruocSau);

    private static int _anhDo;

    private static async Task Kiem1210()
    {
        await Mot("kiem-chop-1210", KiemChop1210);
        await Mot("do-nhe-1210", DoNhe1210);
    }

    // ------------------------------------------------------------------ kiem-chop-1210

    private static async Task KiemChop1210()
    {
        var kq = new List<KqChuyen>();
        await ChuoiChuyen(kq, yeu: false);
        using (new MayYeu()) await ChuoiChuyen(kq, yeu: true);

        Log("kiem-chop-1210 — bảng (lượt · lần chuyển · khung chụp · khung dở · ms lệnh · ms tới khung hoàn chỉnh · vẽ Clay · nền dựng · lệch trước/sau):");
        foreach (var k in kq)
            Log($"  {(k.Yeu ? "yếu " : "thường")} · {k.Ten,-24} · {k.SoKhung,3} khung · {k.KhungDo,3} dở · {k.MsLenh,6:0} ms lệnh · {k.MsXong,6:0} ms hoàn chỉnh · {k.VeNen,4} vẽ · {k.DungNen,4} nền · {k.LechTruocSau:P1}");
        var tongDo = kq.Sum(k => k.KhungDo);
        Log($"kiem-chop-1210 TỔNG: {kq.Count} lần chuyển · {tongDo} khung dở (thường {kq.Where(k => !k.Yeu).Sum(k => k.KhungDo)}, yếu {kq.Where(k => k.Yeu).Sum(k => k.KhungDo)}) · " +
            $"ms hoàn chỉnh TB thường {TB(kq.Where(k => !k.Yeu))} / yếu {TB(kq.Where(k => k.Yeu))} · vẽ Clay {kq.Sum(k => k.VeNen)} · nền dựng {kq.Sum(k => k.DungNen)}");
        if (tongDo > 0) { _loi++; Log($"LỖI kiem-chop-1210: {tongDo} khung dở dang khi chuyển màn"); }
        else Log("ok kiem-chop-1210: mọi lần chuyển đổi thẳng từ màn cũ sang màn mới");
    }

    private static string TB(IEnumerable<KqChuyen> ds) => ds.Any() ? ds.Average(k => k.MsXong).ToString("0") + " ms" : "-";

    private static AppForm TaoAppMau()
    {
        var f = new AppForm();
        DatTruong(f, "_dangTai", true);   // không gọi dịch vụ
        var tq = TongQuan();
        // đủ dài để cuộn (chuyen-cuon-*)
        tq.NhiemVu = NhiemVuMoi().Concat(Enumerable.Range(1, 9).Select(i => new HvNhiemVu
        {
            Id = "c" + i, Ten = $"Nhiệm vụ mẫu số {i}", MoTa = i % 2 == 0 ? "Chụp ảnh gửi Ba Mẹ xem nhé" : "", Diem = 10, Sao = 10,
            BangChung = i % 2 == 0 ? "anh" : "xong", TrangThai = "san_sang", Hinh = "sach", Bo = "tu_lap",
        })).ToList();
        DatTruong(f, "_tq", tq);
        DatTruong(f, "_ch", CuaHang());
        DatTruong(f, "_tin", Tin());
        DatTruong(f, "_viQua", ViQuaMau());
        f.TinMoi = 0;
        DatCuaSo(f, new Size(UI.Px(1000), UI.Px(680)), laClient: true);
        var s = TrangThai();
        f.Apply(s, DateTimeOffset.Now, KetNoiView.Chon(true, s));
        return f;
    }

    private static void ChuotRaGoc()
    {
        try { Cursor.Position = new Point(SystemInformation.VirtualScreen.Right - 1, SystemInformation.VirtualScreen.Bottom - 1); } catch { }
    }

    private static async Task ChuoiChuyen(List<KqChuyen> kq, bool yeu)
    {
        var lt = yeu ? "yếu" : "thường";
        Log($"kiem-chop-1210 lượt {lt}: màn {Screen.PrimaryScreen!.Bounds.Size} · CPU {Environment.ProcessorCount} lõi · affinity 0x{Process.GetCurrentProcess().ProcessorAffinity:X}");
        ChuotRaGoc();
        var man = Screen.PrimaryScreen!.Bounds;
        var app = TaoAppMau();
        LockForm? khoa = null;
        try
        {
            app.TopMost = true;   // nằm trên cửa sổ khác của runner
            var vungApp = Rectangle.Intersect(app.Bounds, man);

            // 1) mở app lần đầu (khay: bấm biểu tượng / menu Start)
            kq.Add(DoChuyen("mo-app-lan-dau", yeu, vungApp, () => app.ShowFront(MucApp.HomNay)));
            await Cho(300);

            // 2) chuyển mục bằng thanh bên
            var nav = (Dictionary<MucApp, ClayButton>)Lay(app, "_nav")!;
            foreach (var m in new[] { MucApp.NhiemVu, MucApp.KeHoach, MucApp.PhanQua, MucApp.TinNhan, MucApp.HomNay, MucApp.NhiemVu })
                kq.Add(DoChuyen("chuyen-" + m, yeu, vungApp, () => nav[m].PerformClick()));

            // 3) đang cuộn giữa danh sách Nhiệm vụ ⇒ sang Tin nhắn (mục mới phải hiện từ đầu, không trượt)
            var c = (FlowLayoutPanel)Lay(app, "_content")!;
            int max = Math.Max(0, c.DisplayRectangle.Height - c.ClientSize.Height);
            c.AutoScrollPosition = new Point(0, max / 2);
            Bom(4);
            Log($"  cuộn Nhiệm vụ tới {-c.AutoScrollPosition.Y}/{max}");
            kq.Add(DoChuyen("chuyen-cuon-TinNhan", yeu, vungApp, () => nav[MucApp.TinNhan].PerformClick()));

            // 4) ẩn app (✕) rồi mở lại từ khay
            app.Hide();
            Bom(6);
            kq.Add(DoChuyen("mo-lai-app", yeu, vungApp, () => app.ShowFront(MucApp.HomNay, noiLen: true)));

            // 5) màn khoá hiện (Ba Mẹ khoá máy) — cả màn
            app.Hide();
            Bom(6);
            byte[] nenSauApp;   // phần nền sau cửa sổ app (app đã ẩn) — khung «lộ nền» giữa lúc màn khoá đóng và app hiện là trạng thái sạch, không vẽ dở
            using (var q = new MayQuay(vungApp)) nenSauApp = q.Chup();
            var sKhoa = TrangThai(s => { s.Locked = true; s.LockReason = LockReasons.Khoa; s.KhoaLuc = DateTimeOffset.Now.AddMinutes(-3); });
            kq.Add(DoChuyen("hien-man-khoa", yeu, man, () => khoa = LockForm.Hien(sKhoa), choMs: 2500));   // gồm hiệu ứng ổ khoá «đóng sập» 380 ms
            if (yeu == false) Log($"  màn khoá đang hiện: UI.DangBanToanManHinh() = {UI.DangBanToanManHinh()} (tiền cảnh là màn khoá)");
            await Cho(800);

            // 6) mở khoá ⇒ màn khoá đóng, app mở mục Nhiệm vụ (khay: HandleLock)
            var k = khoa!;
            kq.Add(DoChuyen("mo-khoa", yeu, vungApp, () => ChuyenMan.KhoaSangApp(k, () => true, () => app.ShowFront(MucApp.NhiemVu, noiLen: true)), sachThem: nenSauApp));
            khoa = null;
            Log($"  sau mở khoá: UI.DangBanToanManHinh() = {UI.DangBanToanManHinh()}");

            // 7) hộp mới: «Xin thêm app / web» (thẻ app trên máy)
            XinThemForm? hop = null;
            var appMau = new[]
            {
                new AppTrenMay { Muc = "youtube.exe", Ten = "YouTube" }, new AppTrenMay { Muc = "robloxplayerbeta.exe", Ten = "Roblox" },
                new AppTrenMay { Muc = "minecraft.exe", Ten = "Minecraft" }, new AppTrenMay { Muc = "scratch.exe", Ten = "Scratch" },
            };
            kq.Add(DoChuyen("mo-hop-xin-them", yeu, man, () =>
            {
                hop = new XinThemForm(18);
                hop.DatMau(appMau, "youtube.exe", "Con xem video vẽ tranh ạ");
                hop.Show();
            }));
            hop?.Dispose();
            Bom(6);
        }
        finally
        {
            if (khoa != null) { khoa.CloseForReal(); khoa.Dispose(); }
            app.TopMost = false;
            app.Dispose();
            Bom(4);
        }
    }

    /// <summary>Đo một lần chuyển: chụp ảnh trước, bật máy quay, chạy <paramref name="lam"/> trên luồng UI, bơm thông điệp <paramref name="choMs"/> ms, tắt máy quay,
    /// chụp ảnh sau; khung khác cả trước lẫn sau = dở dang.</summary>
    /// <param name="sachThem">Ảnh sạch thứ ba (vd nền lộ ra giữa lúc màn khoá đóng và app hiện) — khung giống ảnh này không tính là dở, ghi riêng số khung.</param>
    private static KqChuyen DoChuyen(string ten, bool yeu, Rectangle vung, Action lam, int choMs = 1500, byte[]? sachThem = null)
    {
        Bom(4);
        using var quay = new MayQuay(vung);
        var truoc = quay.Chup();
        DemVe.VeNen = 0; DemVe.DungNen = 0;
        int phu0 = FormMuot.LanPhu, phuHong0 = FormMuot.LanPhuHong;
        quay.BatDau();
        var sw = Stopwatch.StartNew();
        lam();
        var msLenh = sw.Elapsed.TotalMilliseconds;
        while (sw.ElapsedMilliseconds < msLenh + choMs) { Application.DoEvents(); Thread.Sleep(5); }
        quay.Dung();
        using var _tamDung = MayYeu.TamDung();   // so khung / lưu ảnh chạy hết tốc độ (không tính vào lượt đo)
        int veNen = DemVe.VeNen, dungNen = DemVe.DungNen;
        Bom(4);
        var sau = quay.Chup();
        var lechTS = MayQuay.Lech(truoc, sau);
        int doDang = 0, cuoiKhongPhaiSau = -1, khungNen = 0;
        var khung = quay.Khung;
        for (int i = 0; i < khung.Count; i++)
        {
            var (ms, px) = khung[i];
            var laSau = MayQuay.Lech(px, sau) <= NguongKhung;
            var laTruoc = MayQuay.Lech(px, truoc) <= NguongKhung;
            if (!laSau) cuoiKhongPhaiSau = i;
            if (laSau || laTruoc) continue;
            if (sachThem != null && MayQuay.Lech(px, sachThem) <= NguongKhung) { khungNen++; continue; }
            doDang++;
            if (_anhDo < 16)
            {
                _anhDo++;
                quay.Luu(px, Path.Combine(_ra, $"kiem-chop-1210-{(yeu ? "yeu" : "thuong")}-{ten}-do-{_anhDo}-{ms:0}ms.png"));
                if (doDang == 1)
                {
                    quay.Luu(truoc, Path.Combine(_ra, $"kiem-chop-1210-{(yeu ? "yeu" : "thuong")}-{ten}-truoc.png"));
                    quay.Luu(sau, Path.Combine(_ra, $"kiem-chop-1210-{(yeu ? "yeu" : "thuong")}-{ten}-sau.png"));
                }
            }
        }
        var msXong = khung.Count == 0 ? double.NaN : cuoiKhongPhaiSau + 1 < khung.Count ? khung[cuoiKhongPhaiSau + 1].Ms : khung[^1].Ms;
        if (lechTS <= NguongKhung) Log($"  CẢNH BÁO {ten}: ảnh trước và sau gần như nhau ({lechTS:P2}) — lần chuyển không đổi gì trên màn?");
        if (khung.Count < 5) Log($"  CẢNH BÁO {ten}: chỉ chụp được {khung.Count} khung");
        var k = new KqChuyen(ten, yeu, khung.Count, doDang, msLenh, msXong, veNen, dungNen, lechTS);
        if (sachThem != null) Log($"  {(yeu ? "yếu" : "thường")} {ten}: {khungNen} khung lộ nền (sạch) giữa màn cũ và màn mới");
        Log($"  {(yeu ? "yếu" : "thường")} {ten}: {khung.Count} khung · {doDang} dở · lệnh {msLenh:0} ms · hoàn chỉnh {msXong:0} ms · vẽ Clay {veNen} · nền dựng {dungNen}" +
            $" · lớp phủ {FormMuot.LanPhu - phu0} (hỏng {FormMuot.LanPhuHong - phuHong0})");
        return k;
    }

    /// <summary>Chụp liên tục một vùng màn (luồng ưu tiên cao), lưu ảnh lấy mẫu thưa (mỗi <see cref="_buoc"/> điểm) để so.</summary>
    private sealed class MayQuay : IDisposable
    {
        private readonly Rectangle _r;
        private readonly int _buoc, _w, _h;
        private readonly Bitmap _bmp;
        private readonly Stopwatch _sw = new();
        private Thread? _t;
        private volatile bool _dung;
        public readonly List<(double Ms, byte[] Px)> Khung = new();
        private const int ToiDa = 240;

        public MayQuay(Rectangle r)
        {
            _r = r;
            _buoc = r.Width * r.Height > 1_200_000 ? 4 : 3;
            _w = r.Width / _buoc; _h = r.Height / _buoc;
            _bmp = new Bitmap(r.Width, r.Height, PixelFormat.Format24bppRgb);
        }

        public byte[] Chup()
        {
            using (var g = Graphics.FromImage(_bmp)) g.CopyFromScreen(_r.Location, Point.Empty, _r.Size);
            var d = _bmp.LockBits(new Rectangle(Point.Empty, _bmp.Size), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
            try
            {
                var hang = new byte[d.Stride];
                var ra = new byte[_w * _h * 3];
                for (int y = 0; y < _h; y++)
                {
                    Marshal.Copy(d.Scan0 + y * _buoc * d.Stride, hang, 0, d.Stride);
                    for (int x = 0; x < _w; x++) Buffer.BlockCopy(hang, x * _buoc * 3, ra, (y * _w + x) * 3, 3);
                }
                return ra;
            }
            finally { _bmp.UnlockBits(d); }
        }

        public void BatDau()
        {
            _sw.Restart();
            _t = new Thread(() =>
            {
                while (!_dung && Khung.Count < ToiDa)
                {
                    try { var px = Chup(); lock (Khung) Khung.Add((_sw.Elapsed.TotalMilliseconds, px)); }
                    catch { }
                    Thread.Sleep(1);
                }
            }) { IsBackground = true, Priority = ThreadPriority.AboveNormal };
            _t.Start();
        }

        public void Dung() { _dung = true; _t?.Join(5000); }

        public static double Lech(byte[] a, byte[] b)
        {
            if (a.Length != b.Length) return 1;
            int lech = 0, n = a.Length / 3;
            for (int i = 0; i < a.Length; i += 3)
                if (Math.Abs(a[i] - b[i]) > 40 || Math.Abs(a[i + 1] - b[i + 1]) > 40 || Math.Abs(a[i + 2] - b[i + 2]) > 40) lech++;
            return (double)lech / n;
        }

        public void Luu(byte[] px, string tep)
        {
            using var b = new Bitmap(_w, _h, PixelFormat.Format24bppRgb);
            var d = b.LockBits(new Rectangle(0, 0, _w, _h), ImageLockMode.WriteOnly, PixelFormat.Format24bppRgb);
            try { for (int y = 0; y < _h; y++) Marshal.Copy(px, y * _w * 3, d.Scan0 + y * d.Stride, _w * 3); }
            finally { b.UnlockBits(d); }
            b.Save(tep, ImageFormat.Png);
        }

        public void Dispose() { Dung(); _bmp.Dispose(); }
    }

    /// <summary>Giả lập máy yếu: cả tiến trình chỉ chạy trên 1 lõi, 2 luồng quay vòng tranh CPU với luồng UI.</summary>
    private sealed class MayYeu : IDisposable
    {
        private static MayYeu? _dang;
        private readonly IntPtr _cu;
        private readonly Thread[] _t;
        private volatile bool _dung, _nghi;

        public MayYeu()
        {
            var p = Process.GetCurrentProcess();
            _cu = p.ProcessorAffinity;
            p.ProcessorAffinity = (IntPtr)1;
            _t = Enumerable.Range(0, 2).Select(_ => new Thread(() =>
            {
                // quay 8 ms rồi nhường 4 ms: UI còn ~1/3 lõi nhưng không bị bỏ đói (quay liền ⇒ đảo ưu tiên, một lần chuyển kéo hàng chục phút trên CI)
                var sw = new Stopwatch();
                while (!_dung)
                {
                    if (_nghi) { Thread.Sleep(5); continue; }
                    sw.Restart();
                    while (sw.ElapsedMilliseconds < 8) Thread.SpinWait(100);
                    Thread.Sleep(4);
                }
            }) { IsBackground = true, Priority = ThreadPriority.Normal }).ToArray();
            foreach (var t in _t) t.Start();
            _dang = this;
        }

        /// <summary>Tạm bỏ giả lập máy yếu (phân tích khung sau mỗi lần đo) — Dispose để bật lại.</summary>
        public static IDisposable? TamDung()
        {
            var m = _dang;
            if (m == null) return null;
            m._nghi = true;
            try { Process.GetCurrentProcess().ProcessorAffinity = m._cu; } catch { }
            return new Lai(m);
        }

        private sealed class Lai(MayYeu m) : IDisposable
        {
            public void Dispose()
            {
                try { Process.GetCurrentProcess().ProcessorAffinity = (IntPtr)1; } catch { }
                m._nghi = false;
            }
        }

        public void Dispose()
        {
            _dang = null;
            _dung = true;
            foreach (var t in _t) t.Join(2000);
            try { Process.GetCurrentProcess().ProcessorAffinity = _cu; } catch { }
        }
    }

    // ------------------------------------------------------------------ do-nhe-1210

    private sealed record SoDo(TimeSpan Cpu, long Ws, long Rieng, uint Gdi, uint User, int Gc0, long Heap);

    private static SoDo Do()
    {
        var p = Process.GetCurrentProcess();
        p.Refresh();
        return new SoDo(p.TotalProcessorTime, p.WorkingSet64, p.PrivateMemorySize64, GetGuiResources(p.Handle, 0), GetGuiResources(p.Handle, 1), GC.CollectionCount(0), GC.GetTotalMemory(false));
    }

    private static string Mb(long b) => (b / 1048576.0).ToString("0.0") + " MB";

    private static async Task Ranh(string ten, int giay)
    {
        Bom(6);
        GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();
        var a = Do();
        var sw = Stopwatch.StartNew();
        await Cho(giay * 1000);
        var b = Do();
        var cpu = (b.Cpu - a.Cpu).TotalMilliseconds;
        Log($"do-nhe-1210 {ten} rảnh {giay} s: CPU {cpu:0} ms ({cpu / sw.Elapsed.TotalMilliseconds * 100:0.00} % một lõi) · working set {Mb(b.Ws)} · private {Mb(b.Rieng)} · GDI {b.Gdi} · USER {b.User} · GC gen0 +{b.Gc0 - a.Gc0} · heap {Mb(b.Heap)}");
    }

    private static async Task DoNhe1210()
    {
        ChuotRaGoc();
        var app = TaoAppMau();
        try
        {
            app.TopMost = true;
            app.ShowFront(MucApp.HomNay);
            await Cho(1500);
            await Ranh("app Hôm nay", 60);

            // chuyển mục liên tục
            var nav = (Dictionary<MucApp, ClayButton>)Lay(app, "_nav")!;
            var vong = new[] { MucApp.NhiemVu, MucApp.PhanQua, MucApp.TinNhan, MucApp.HomNay };
            for (int i = 0; i < 4; i++) { nav[vong[i]].PerformClick(); Bom(2); }   // khởi động (JIT, ảnh, phông)
            GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();
            Bom(4);
            var a = Do();
            var ms = new List<double>();
            DemVe.VeNen = 0; DemVe.DungNen = 0;
            for (int i = 0; i < 40; i++)
            {
                var sw = Stopwatch.StartNew();
                nav[vong[i % 4]].PerformClick();
                Application.DoEvents();
                ms.Add(sw.Elapsed.TotalMilliseconds);
                Bom(1);
            }
            var b0 = Do();
            GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();
            Bom(4);
            var b = Do();
            Log($"do-nhe-1210 40 lần chuyển mục: TB {ms.Average():0.0} ms / lần (lớn nhất {ms.Max():0}) · CPU {(b0.Cpu - a.Cpu).TotalMilliseconds:0} ms · vẽ Clay {DemVe.VeNen} · nền dựng {DemVe.DungNen} · " +
                $"GC gen0 +{b0.Gc0 - a.Gc0} · GDI {a.Gdi}→{b0.Gdi} (sau thu gom {b.Gdi}) · USER {a.User}→{b.User} · private {Mb(a.Rieng)}→{Mb(b.Rieng)} · heap {Mb(a.Heap)}→{Mb(b.Heap)}");
            var roGdi = (int)b0.Gdi - (int)a.Gdi;
            if (roGdi > 60) { _loi++; Log($"LỖI do-nhe-1210: GDI tăng {roGdi} sau 40 lần chuyển mục (chưa thu gom) — tạo đối tượng GDI mỗi lần dựng màn"); }
            app.Hide();
        }
        finally { app.TopMost = false; app.Dispose(); }

        var khoa = LockForm.Hien(TrangThai(s => { s.Locked = true; s.LockReason = LockReasons.Khoa; s.KhoaLuc = DateTimeOffset.Now.AddMinutes(-3); }));
        try
        {
            await Cho(2500);
            await Ranh("màn khoá", 30);
        }
        finally { khoa.CloseForReal(); khoa.Dispose(); }
    }
}
