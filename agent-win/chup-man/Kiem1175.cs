using System.Diagnostics;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using AiiGrow.ClayUi;
using AiiGrow.Core;
using AiiGrow.Tray;

namespace AiiGrow.ChupMan;

/// <summary>Đếm số lần thân thẻ Clay được dựng (VeThe.Ve) — chuan-bi-nguon.ps1 chèn «DemVe.The++» vào đầu VeThe.Ve của BẢN CHÉP (mã gốc không đổi).</summary>
internal static class DemVe
{
    public static int The;
    /// <summary>#1210: số lần control Clay vẽ (NenCache.Ve) và số ảnh nền dựng (NenCache.Anh) — chuan-bi-nguon.ps1 chèn vào bản chép.</summary>
    public static int VeNen, DungNen;
    /// <summary>Vết các lần dựng (control, cỡ, chỗ, chuỗi gọi) — ghi ra chup.log khi dựng quá số thẻ để biết vì sao dựng lại.</summary>
    public static readonly List<string> Vet = new();

    private static readonly HashSet<Control> DaDung = new();

    public static void Ghi(Control c)
    {
        The++;
        DaDung.Add(c);
        if (Vet.Count >= 16) return;
        var goi = new StackTrace(2, false).GetFrames().Take(7)
            .Select(f => f.GetMethod() is { } m ? $"{m.DeclaringType?.Name}.{m.Name}" : "?");
        Vet.Add($"{c.GetType().Name} {c.Size} @{c.Location} ← {string.Join(" ← ", goi)}");
    }

    public static void XoaVet() { Vet.Clear(); DaDung.Clear(); }

    /// <summary>Thẻ Clay bỏ nền nhớ (NenCache.Bo) — ghi vết để biết vì sao thân thẻ dựng lại.</summary>
    public static void GhiBo(Control c)
    {
        // chỉ thẻ ĐÃ dựng thân trong lượt này (bỏ ảnh có thật ⇒ sẽ dựng lại); bỏ lúc mới tạo / dựng bố cục không tính
        if (c is not IVeNenRieng || !DaDung.Contains(c) || Vet.Count >= 16) return;
        var goi = new StackTrace(2, false).GetFrames().Take(9)
            .Select(f => f.GetMethod() is { } m ? $"{m.DeclaringType?.Name}.{m.Name}" : "?");
        Vet.Add($"BỎ {c.GetType().Name} {c.Size} @{c.Location} ← {string.Join(" ← ", goi)}");
    }
}

/// <summary>
/// #1175 — bộ kiểm nhiễu khi cuộn (Nhiệm vụ / Tin nhắn) và lượt vẽ đầu màn PIN của app Con Windows.
///   kiem-cuon-1175-*: cuộn _content từng bước rồi dồn 40 lượt bánh xe; mỗi bước chụp vùng cuộn trên màn, dò điểm đen thuần và so với ảnh dựng lại sạch.
///   kiem-nen-cat-1175: thẻ Clay vắt mép trên / mép dưới khung cuộn — nền nhớ sẵn (NenCache) phải kín (alpha 255, đúng màu nền ở 4 góc lề bóng).
///   do-ve-pin-1175: số lần dựng thân thẻ (≤ số thẻ Clay) + thời gian lượt vẽ đầu của thẻ PIN (ghi chup.log).
/// </summary>
internal static partial class ChupMain
{
    private const int WmMouseWheel = 0x020A;
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr h, int msg, IntPtr w, IntPtr l);

    private static async Task Kiem1175()
    {
        await Mot("kiem-nen-cat-1175", KiemNenCat1175);
        await Mot("kiem-cuon-1175-nhiem-vu", () => KiemCuon1175("kiem-cuon-1175-nhiem-vu", MucApp.NhiemVu));
        await Mot("kiem-cuon-1175-tin-nhan", () => KiemCuon1175("kiem-cuon-1175-tin-nhan", MucApp.TinNhan));
        await Mot("do-ve-pin-1175", DoVePin1175);
    }

    private static void Bom(int lan = 6)
    {
        for (int i = 0; i < lan; i++) { Application.DoEvents(); Thread.Sleep(15); }
    }

    // ------------------------------------------------------------------ kiem-cuon-1175

    private static async Task KiemCuon1175(string ten, MucApp muc)
    {
        var f = new AppForm();
        try
        {
            DatTruong(f, "_dangTai", true);
            var tq = TongQuan();
            tq.NhiemVu = Enumerable.Range(1, 32).Select(i => new HvNhiemVu
            {
                Id = "k" + i, Ten = $"Nhiệm vụ mẫu số {i}", MoTa = i % 3 == 0 ? "Chụp ảnh gửi Ba Mẹ xem nhé" : "", Diem = 10, Sao = 10,
                BangChung = i % 2 == 0 ? "anh" : "xong", TrangThai = "san_sang", Hinh = "sach", Bo = "tu_lap",
            }).ToList();
            tq.LoiKhen = Enumerable.Range(1, 12)   // 12 tin + 15 thông báo đã đủ cuộn ~2 màn; 32 tin ⇒ một thẻ cao 5000 px dựng lại mỗi bước, quá 20 phút CI
                .Select(i => new HvLoiKhen
            {
                Id = "lk" + i, NoiDung = $"Tin nhắn số {i}: Ba Mẹ thương con, nhớ uống nước và nghỉ mắt nhé.", PhanHoi = i % 4 == 0 ? "Dạ con nhớ rồi ạ" : null,
                Luc = DateTimeOffset.Now.AddMinutes(-10 * (40 - i)),
            }).ToList();
            DatTruong(f, "_tq", tq);
            DatTruong(f, "_ch", CuaHang());
            DatTruong(f, "_tin", new HvTinDs { Ds = Enumerable.Range(1, 30).Select(i => new HvTin { Id = "t" + i, Loai = "nhiem_vu_moi", Tieu = $"Thông báo số {i}", Noi = "«Dọn góc học tập» · 15 sao", Luc = DateTimeOffset.Now.AddMinutes(-i * 7) }).ToList() });
            DatTruong(f, "_viQua", ViQuaMau());
            f.TinMoi = 0;
            DatCuaSo(f, new Size(UI.Px(1000), UI.Px(680)), laClient: true);
            var s = TrangThai();
            f.Apply(s, DateTimeOffset.Now, KetNoiView.Chon(true, s));
            f.ShowFront(muc);
            f.TopMost = true;
            try { Cursor.Position = new Point(SystemInformation.VirtualScreen.Right - 1, SystemInformation.VirtualScreen.Bottom - 1); } catch { }
            await Cho(1500);
            Bom();

            var c = (FlowLayoutPanel)Lay(f, "_content")!;
            int max = Math.Max(0, c.DisplayRectangle.Height - c.ClientSize.Height);
            Log($"{ten}: vùng cuộn {c.ClientSize} · nội dung cao {c.DisplayRectangle.Height} · cuộn tối đa {max}");
            if (max < UI.Px(300)) { _loi++; Log($"LỖI {ten}: danh sách không đủ dài để kiểm cuộn ({max} px)"); return; }

            // (a) từng bước 30 px (theo tỉ lệ) xuống hết rồi lên hết; mỗi bước để Windows vẽ xong rồi chụp
            int buoc = UI.Px(30);
            var vt = new List<int>();
            for (int y = buoc; y < max; y += buoc) vt.Add(y);
            vt.Add(max);
            for (int y = max - buoc; y > 0; y -= buoc) vt.Add(y);
            vt.Add(0);
            int hong = 0;
            foreach (var y in vt)
            {
                c.AutoScrollPosition = new Point(0, y);
                Bom();
                if (SoBuoc(c, ten, $"a y={y}", ref hong)) { }
            }
            Log($"{ten} (a) từng bước {buoc} px: {vt.Count} bước, {hong} bước hỏng");
            int hongA = hong;

            // (b) dồn 40 lượt bánh xe không bơm thông điệp giữa chừng (như touchpad / bánh xe nhanh), rồi mới cho vẽ — xuống rồi lên
            hong = 0;
            c.AutoScrollPosition = Point.Empty;
            Bom();
            foreach (var chieu in new[] { -120, 120 })
            {
                for (int i = 0; i < 40; i++) SendMessage(c.Handle, WmMouseWheel, (IntPtr)(chieu << 16), IntPtr.Zero);
                Bom();
                ChoCuonXong(c);
                SoBuoc(c, ten, $"b bánh xe {(chieu < 0 ? "xuống" : "lên")} → y={-c.AutoScrollPosition.Y}", ref hong);
                // giữa chừng: dồn 5 lượt rồi vẽ, lặp — mô phỏng cuộn đều tay
                for (int lap = 0; lap < 6; lap++)
                {
                    for (int i = 0; i < 5; i++) SendMessage(c.Handle, WmMouseWheel, (IntPtr)(-chieu << 16), IntPtr.Zero);
                    Bom(2);
                    ChoCuonXong(c);
                    SoBuoc(c, ten, $"b 5 lượt {(chieu < 0 ? "lên" : "xuống")} → y={-c.AutoScrollPosition.Y}", ref hong);
                }
            }
            Log($"{ten} (b) dồn bánh xe: {hong} lần chụp hỏng");

            // (c) #1295: bước bánh xe áp vị trí NGAY (không chờ WM_TIMER — Windows bỏ đói timer khi bước bánh xe đến liên tục ⇒ đứng hình rồi nhảy)
            c.AutoScrollPosition = Point.Empty;
            Bom();
            int truocC = -c.AutoScrollPosition.Y, lanC = ((KhungCuon)c).LanApNgay;
            SendMessage(c.Handle, WmMouseWheel, (IntPtr)(-120 << 16), IntPtr.Zero);   // không bơm thông điệp: timer không thể chạy
            int sauC = -c.AutoScrollPosition.Y;
            if (sauC <= truocC || ((KhungCuon)c).LanApNgay != lanC + 1) { _loi++; Log($"LỖI {ten} (c): bước bánh xe chưa áp ngay (y {truocC} → {sauC})"); }
            else Log($"ok {ten} (c): bước bánh xe áp ngay (y {truocC} → {sauC})");
            Bom();
            if (hongA + hong > 0) { _loi++; Log($"LỖI {ten}: {hongA + hong} lần chụp có nhiễu khi cuộn"); }
            else Log($"ok {ten}: cuộn sạch");
        }
        finally { f.TopMost = false; f.Dispose(); }
    }

    /// <summary>KhungCuon gộp các bước bánh xe và áp vị trí theo nhịp ~16 ms: chờ vị trí đứng yên rồi mới chụp. Trước lúc áp, màn vẫn là khung cũ
    /// (sạch, chỉ chưa dời) — chụp sớm thì «lệch so với dựng lại» chỉ vì ảnh dựng lại chụp sau khi vị trí đã áp, không phải nhiễu.</summary>
    private static void ChoCuonXong(ScrollableControl c)
    {
        int truoc = int.MinValue, yen = 0;
        for (int i = 0; i < 40 && yen < 3; i++)
        {
            Bom(1);
            int y = c.AutoScrollPosition.Y;
            yen = y == truoc ? yen + 1 : 0;
            truoc = y;
        }
    }

    private static int _anhHong;

    /// <summary>Chụp vùng cuộn như Con thấy, rồi dựng lại sạch (bỏ nền nhớ + vẽ lại) và chụp lần nữa: có khối đen thuần hoặc lệch quá ngưỡng ⇒ hỏng.</summary>
    private static bool SoBuoc(FlowLayoutPanel c, string ten, string nhan, ref int hong)
    {
        using var thay = ChupVung(c);
        if (thay == null) return false;
        NenCache.BoCaCay(c);
        c.Invalidate(true);
        c.Update();
        Bom(3);
        using var sach = ChupVung(c);
        if (sach == null) return false;
        var (den, denCum) = DemDen(thay);
        var lech = TiLeLech(thay, sach);
        var xau = denCum > 0 || lech > 0.002;
        if (xau)
        {
            hong++;
            if (_anhHong < 6)
            {
                _anhHong++;
                thay.Save(Path.Combine(_ra, $"{ten}-hong-{_anhHong}-thay.png"), ImageFormat.Png);
                sach.Save(Path.Combine(_ra, $"{ten}-hong-{_anhHong}-sach.png"), ImageFormat.Png);
            }
            Log($"  {ten} {nhan}: HỎNG · điểm đen thuần {den} (trong khối {denCum}) · lệch so với dựng lại {lech:P2}");
        }
        return xau;
    }

    /// <summary>Vùng client của <paramref name="c"/> trên màn (phần nằm trong màn), CopyFromScreen.</summary>
    private static Bitmap? ChupVung(Control c)
    {
        var r = c.RectangleToScreen(c.ClientRectangle);
        r.Intersect(SystemInformation.VirtualScreen);
        if (r.Width < 8 || r.Height < 8) return null;
        var b = new Bitmap(r.Width, r.Height, PixelFormat.Format24bppRgb);
        using var g = Graphics.FromImage(b);
        g.CopyFromScreen(r.Location, Point.Empty, r.Size);
        return b;
    }

    private static byte[] Diem(Bitmap b, out int stride)
    {
        var d = b.LockBits(new Rectangle(Point.Empty, b.Size), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
        try
        {
            stride = d.Stride;
            var a = new byte[d.Stride * b.Height];
            Marshal.Copy(d.Scan0, a, 0, a.Length);
            return a;
        }
        finally { b.UnlockBits(d); }
    }

    /// <summary>Số điểm đen thuần (R,G,B ≤ 8 — giao diện không có màu này) và số điểm thuộc cụm đen liền nhau ≥ 48 điểm (bỏ hạt lẻ).</summary>
    private static (int Tong, int TrongKhoi) DemDen(Bitmap b)
    {
        var a = Diem(b, out var st);
        int w = b.Width, h = b.Height;
        var den = new bool[w * h];
        int tong = 0;
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++)
            {
                int o = y * st + x * 3;
                if (a[o] <= 8 && a[o + 1] <= 8 && a[o + 2] <= 8) { den[y * w + x] = true; tong++; }
            }
        int khoi = 0;
        var ngan = new Stack<int>();
        for (int i = 0; i < den.Length; i++)
        {
            if (!den[i]) continue;
            int cum = 0;
            ngan.Push(i); den[i] = false;
            while (ngan.Count > 0)
            {
                int p = ngan.Pop(); cum++;
                int px = p % w, py = p / w;
                if (px > 0 && den[p - 1]) { den[p - 1] = false; ngan.Push(p - 1); }
                if (px < w - 1 && den[p + 1]) { den[p + 1] = false; ngan.Push(p + 1); }
                if (py > 0 && den[p - w]) { den[p - w] = false; ngan.Push(p - w); }
                if (py < h - 1 && den[p + w]) { den[p + w] = false; ngan.Push(p + w); }
            }
            if (cum >= 48) khoi += cum;
        }
        return (tong, khoi);
    }

    /// <summary>Tỉ lệ điểm lệch rõ (kênh nào lệch &gt; 48) giữa hai ảnh cùng cỡ.</summary>
    private static double TiLeLech(Bitmap a, Bitmap b)
    {
        if (a.Size != b.Size) return 1;
        var x = Diem(a, out var st);
        var y = Diem(b, out _);
        long lech = 0;
        for (int r = 0; r < a.Height; r++)
            for (int c = 0; c < a.Width; c++)
            {
                int o = r * st + c * 3;
                if (Math.Abs(x[o] - y[o]) > 48 || Math.Abs(x[o + 1] - y[o + 1]) > 48 || Math.Abs(x[o + 2] - y[o + 2]) > 48) lech++;
            }
        return (double)lech / (a.Width * a.Height);
    }

    // ------------------------------------------------------------------ kiem-nen-cat-1175

    private static async Task KiemNenCat1175()
    {
        using var f = new Form { StartPosition = FormStartPosition.Manual, Location = Point.Empty, FormBorderStyle = FormBorderStyle.FixedSingle, ShowInTaskbar = false };
        f.ClientSize = new Size(UI.Px(560), UI.Px(400));
        var p = new Panel { Dock = DockStyle.Fill, AutoScroll = true, BackColor = UI.Paper };
        f.Controls.Add(p);
        p.Controls.Add(new Panel { Location = Point.Empty, Size = new Size(UI.Px(20), UI.Px(2400)), BackColor = UI.Paper });   // nội dung cao ⇒ cuộn được
        int w = UI.Px(420), h = UI.Px(180), dy = UI.Px(900);
        var the = new ClayCard { Size = new Size(w, h), BackColor = UI.Card, BoGoc = UI.Px(28), Padding = VeThe.Pad(UI.Px(12), UI.Px(12), UI.Px(12), UI.Px(12)) };
        the.Controls.Add(new Label { Text = "Thẻ kiểm nền #1175", AutoSize = true, BackColor = Color.Transparent, ForeColor = UI.Ink, Location = new Point(UI.Px(24), UI.Px(24)) });
        p.Controls.Add(the);
        the.Location = new Point(UI.Px(40), dy);
        f.Show();
        f.TopMost = true;
        await Cho(300);
        Bom();

        int hong = 0;
        // đối chứng: thẻ nằm trọn trong khung — phải đạt (nếu không đạt thì bộ kiểm sai, không phải lỗi #1175)
        hong += KiemMotViTri(p, the, "đối chứng: trọn trong khung", dy - UI.Px(100), doiChung: true);
        hong += KiemMotViTri(p, the, "vắt mép trên", dy + h / 2, doiChung: false);
        hong += KiemMotViTri(p, the, "vắt mép dưới", dy + h / 2 - p.ClientSize.Height, doiChung: false);
        // thẻ đã dựng nền khi vắt mép rồi mới cuộn cho lộ hết (đúng chuỗi Con gặp): ảnh trên màn phải sạch
        p.AutoScrollPosition = new Point(0, dy + h / 2);
        NenCache.BoCaCay(the);
        the.Invalidate(true); the.Update(); Bom();
        p.AutoScrollPosition = new Point(0, dy - UI.Px(100));
        Bom();
        using (var anh = ChupVung(p))
        {
            if (anh != null)
            {
                var (den, khoi) = DemDen(anh);
                anh.Save(Path.Combine(_ra, "kiem-nen-cat-1175-cuon-lo-ra.png"), ImageFormat.Png);
                Log($"  kiem-nen-cat-1175 cuộn cho lộ hết thẻ đã dựng khi vắt mép: điểm đen thuần {den} (trong khối {khoi})");
                if (khoi > 0) hong++;
            }
        }
        if (hong > 0) { _loi++; Log($"LỖI kiem-nen-cat-1175: {hong} chỗ hỏng"); }
        else Log("ok kiem-nen-cat-1175");
        f.TopMost = false;
    }

    /// <summary>Đặt vị trí cuộn, bỏ nền nhớ của thẻ rồi cho thẻ vẽ (dựng nền ở đúng vị trí này), kiểm bitmap nền nhớ + DrawToBitmap ở 4 góc lề bóng.</summary>
    private static int KiemMotViTri(Panel p, ClayCard the, string nhan, int cuon, bool doiChung)
    {
        p.AutoScrollPosition = new Point(0, Math.Max(0, cuon));
        Bom();
        NenCache.BoCaCay(the);
        the.Invalidate(true);
        the.Update();
        Bom();
        int w = the.Width, h = the.Height;
        var goc = new[] { new Point(1, 1), new Point(w - 2, 1), new Point(1, h - 2), new Point(w - 2, h - 2) };
        var nen = UI.Paper;
        var loi = new List<string>();
        var nenObj = Lay(the, "_nen")!;
        var bmp = (Bitmap?)Lay(nenObj, "_bmp");
        if (bmp == null) loi.Add("nền nhớ chưa dựng (thẻ không được vẽ)");
        else
            foreach (var g in goc)
            {
                var px = bmp.GetPixel(g.X, g.Y);
                if (px.A != 255 || !Gan(px, nen, 24)) loi.Add($"nền nhớ ({g.X},{g.Y}) = A{px.A} R{px.R} G{px.G} B{px.B}");
            }
        using (var anh = new Bitmap(w, h, PixelFormat.Format32bppArgb))
        {
            the.DrawToBitmap(anh, new Rectangle(0, 0, w, h));
            foreach (var g in goc)
            {
                var px = anh.GetPixel(g.X, g.Y);
                if (!Gan(px, nen, 24)) loi.Add($"DrawToBitmap ({g.X},{g.Y}) = R{px.R} G{px.G} B{px.B}");
            }
            anh.Save(Path.Combine(_ra, $"kiem-nen-cat-1175-{(doiChung ? "doi-chung" : nhan.Contains("trên") ? "mep-tren" : "mep-duoi")}.png"), ImageFormat.Png);
        }
        Log($"  kiem-nen-cat-1175 {nhan} (thẻ Top={the.Top}, khung cao {p.ClientSize.Height}): {(loi.Count == 0 ? "sạch" : "HỎNG · " + string.Join(" · ", loi))}");
        if (doiChung && loi.Count > 0) Log("  (đối chứng hỏng ⇒ ngưỡng / cách kiểm sai, xem lại bộ kiểm)");
        return loi.Count == 0 ? 0 : 1;
    }

    private static bool Gan(Color a, Color b, int sai) => Math.Abs(a.R - b.R) <= sai && Math.Abs(a.G - b.G) <= sai && Math.Abs(a.B - b.B) <= sai;

    // ------------------------------------------------------------------ do-ve-pin-1175

    private static async Task DoVePin1175()
    {
        var f = new LockForm();
        f.WindowState = FormWindowState.Normal;
        DatCuaSo(f, _man, laClient: false);
        try
        {
            DatTruong(f, "_hs", HoSoMau(2));
            f.Show();
            f.Apply(TrangThai(s => { s.Locked = true; s.LockReason = LockReasons.ChonTen; s.NguoiDung = LoaiNguoiDung.Chua; s.MinutesLeft = null; }));
            await Cho(3500);
            DatTruong(f, "_hs", HoSoMau(2));
            Goi(f, "VeChonTen");
            Bom();
            for (int lan = 1; lan <= 3; lan++)
            {
                var st = (ManChonTenState)Lay(f, "_ct")!;
                DemVe.The = 0;
                DemVe.XoaVet();
                var sw = Stopwatch.StartNew();
                ManChonTenView.ChonBe(st, HoSoMau(2).Con[0], DateTimeOffset.Now);
                Goi(f, "VeChonTen");
                var dungVe = sw.Elapsed.TotalMilliseconds;
                Bom(4);
                sw.Stop();
                var khoi = (Control?)Lay(f, "_khoi");
                int soThe = khoi == null ? 0 : TatCa(khoi).Prepend(khoi).Count(x => x is IVeNenRieng);
                int soCon = khoi == null ? 0 : TatCa(khoi).Count();
                Log($"do-ve-pin-1175 lượt {lan}: VeThe.Ve {DemVe.The} lần · thẻ Clay trong khối {soThe} · control con {soCon} · VeChonTen (gồm vẽ lại đồng bộ) {dungVe:0} ms · tới khi hết thông điệp {sw.Elapsed.TotalMilliseconds:0} ms");
                // B4: mỗi thẻ Clay chỉ dựng thân MỘT lần cho lượt vẽ đầu (trước #1175: mỗi nút / chấm / chữ con dựng lại cả thân thẻ ⇒ ~25 lần)
                // Trần 2 lần / thẻ: chạy sau các ca khác ở 150 %, WinForms Control.WndProc gọi Invalidate(true) cả cửa sổ (form + khung giữa) giữa lượt vẽ
                // đầu (vết run 48539222782) ⇒ NenCache.ChaVeLai bỏ nền thẻ, dựng lại một lần; chạy riêng (chi=do-ve-) thì 1 lần / thẻ. Vẫn bắt hồi quy
                // kiểu cũ (mỗi nút / chấm / chữ dựng lại thân thẻ ⇒ ~25).
                int tran = 2 * Math.Max(1, soThe);
                if (DemVe.The > tran) { _loi++; Log($"LỖI do-ve-pin-1175 lượt {lan}: thân thẻ dựng {DemVe.The} lần > {tran} (2 × {Math.Max(1, soThe)} thẻ Clay)"); }
                if (DemVe.The > Math.Max(1, soThe)) foreach (var v in DemVe.Vet) Log($"    dựng: {v}");
                // về lưới tên để lượt sau dựng thẻ PIN từ đầu
                ManChonTenView.VeDau(st);
                Goi(f, "VeChonTen");
                Bom();
            }
            Chup(f, "do-ve-pin-1175");
        }
        finally { f.CloseForReal(); f.Dispose(); }
    }
}
