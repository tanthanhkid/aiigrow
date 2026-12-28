using System.ComponentModel;
using System.Diagnostics;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Runtime.InteropServices;

namespace AiiGrow.ClayUi;

// Ngôn ngữ thiết kế «Clay gương» (docs/THIET-KE-CLAY.md, mẫu docs/clay/clay-a-goc-guong.css) dịch sang GDI+ cho WinForms.
// Tệp này KHÔNG phụ thuộc lớp nào của Tray ⇒ bộ cài (AiiGrow.Setup) link dùng chung (<Compile Include … Link>).
//   Chất liệu: khối bo lớn, bóng kép (bóng ngoài mềm lệch xuống + viền sáng trong ở mép trên + tối nhẹ mép dưới), men bóng:
//   nút tối/ngọc có mảng men trắng nửa trên cắt sắc ở ~26%, khối sáng có dải sáng cong sát mép trên.
//   Chuyển động «vui» + «ánh men»: nhấn = bẹp (scale .96/.92, 110ms), thả = lò xo (k 420, c 14, m 1 ≈ 420ms, vượt ~8%),
//   kèm vệt men lướt chéo 105° 420ms. Tắt hiệu ứng động của Windows (SPI_GETCLIENTAREAANIMATION) ⇒ không scale, không vệt.

/// <summary>Token màu + hàm vẽ dùng chung.</summary>
internal static class Clay
{
    private static Color H(int rgb) => Color.FromArgb(255, (rgb >> 16) & 0xff, (rgb >> 8) & 0xff, rgb & 0xff);

    // Phong cách E «Ánh kim» (17/11): neumorphism mỏng trên nền kem — mặt thẻ CÙNG màu nền, nổi bằng bóng đôi (tối lệch xuống-phải, sáng lệch lên-trái);
    // ô lõm / đang chọn dùng bóng trong; nút chính + số sao đúc vàng kim loại (gradient 135°) chữ navy; khối nổi bật nền navy.
    // Tên token giữ như cũ (Ngoc = màu «chính», nay là navy) để chỗ gọi không đổi. Tương phản WCAG (đo bằng script, chữ thường ≥ 4,5:1):
    //   Chu/Nen 14,4 · Chu3/Nen 5,8 · Chu3/Lom 5,4 · Chu3/NgocSoft 5,1 · NgocInk/NgocSoft 12,6 · KimInk/Nen 5,0 · DiemInk/Nen 6,4 · DiemInk/DiemSoft 5,6
    //   Chu trên KimDam (điểm tối nhất của gradient nút) 6,9 · Kim/navy 11,4 · NenSang/navy 15,3 · Canh/Nen 6,1 · Loi/Nen 5,2 · Xanh/Nen 5,2 · Xanh/NgocSoft 4,6.
    public static readonly Color Nen = H(0xece4d9);        // nền kem
    public static readonly Color NenSang = H(0xf2ebe3);    // kem sáng (chữ trên navy)
    public static readonly Color The = H(0xece4d9);        // mặt thẻ = nền, nổi bằng bóng đôi
    public static readonly Color Lom = H(0xe5dccf);        // ô lõm (bóng trong)
    public static readonly Color Chu = H(0x0a1629);        // navy
    public static readonly Color Chu2 = H(0x3b352e);
    public static readonly Color Chu3 = H(0x5f554b);       // chữ phụ: 5,8:1 trên Nen (mẫu #7c7166 chỉ 3,8:1)
    // Token TRÙNG GIÁ TRỊ là alias tường minh (đổi một chỗ, không so màu để nhận kiểu — dùng cờ/kiểu: ClayButton.LaChinh, ChipClay.Kim):
    public static Color Ngoc => Chu;                       // «chính» = navy (chữ/viền/chấm); nút «chính» vàng kim do cờ ClayButton.LaChinh, không do màu này
    public static readonly Color NgocDam = H(0x050c18);
    public static Color NgocInk => Chu;                    // chữ nhấn trên nền sáng = navy
    public static readonly Color NgocSoft = H(0xe2d6c4);   // ô chọn / chip nhấn: kem sẫm
    public static readonly Color ThanChi = H(0x1d2f52);
    public static Color Diem => Kim;                       // vàng «điểm» = vàng kim
    public static readonly Color DiemInk = H(0x6b4a12);     // vàng sẫm: 6,4:1 trên Nen, 5,6:1 trên DiemSoft
    public static Color DiemSoft => KimNhat;               // nền chip sao = vàng kim nhạt (vẽ gradient nhạt, ChipClay.Kim)
    public static readonly Color Canh = H(0x8a3c0c);
    public static readonly Color CanhSoft = H(0xf9e7d2);
    public static readonly Color Loi = H(0xb42318);
    public static readonly Color LoiSoft = H(0xfef0ee);
    public static readonly Color Bong = H(0x786246);        // bóng tối rgba(120,98,70,.28)
    public static readonly Color BongSang = H(0xfffbf5);    // bóng sáng lệch lên-trái
    // vàng kim loại: linear-gradient(135deg, KimSang 0, Kim 38%, KimDam 72%, KimNhat 100%)
    public static readonly Color KimSang = H(0xfbe7b0);
    public static readonly Color Kim = H(0xf4c76a);
    public static readonly Color KimDam = H(0xc9973b);
    public static readonly Color KimNhat = H(0xf2d48c);
    public static readonly Color KimVien = H(0xd9ae57);
    public static readonly Color KimInk = H(0x7a5a1f);      // liên kết vàng sẫm: 5,0:1 trên Nen
    public static readonly Color Xanh = H(0x2d6a14);        // xanh lục «thành công / đã kết nối» tông E: 5,2:1 trên Nen, 4,6:1 trên NgocSoft (≥4,5 chữ thường)
    public static readonly Color Cam = H(0xe8890c);         // chấm «đang chờ», vành đếm giây

    // ---------------------------------------------------------------- DPI, chuyển động

    private static float? _scale;
    /// <summary>Hệ số DPI hệ thống (96 dpi = 1). App khai SystemAware.</summary>
    public static float Scale
    {
        get
        {
            if (_scale is { } v) return v;
            try { using var g = Graphics.FromHwnd(IntPtr.Zero); _scale = g.DpiX / 96f; }
            catch { _scale = 1f; }
            return _scale.Value;
        }
    }

    public static float S(float v) => v * Scale;
    public static int Si(int v) => (int)Math.Round(v * Scale);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SystemParametersInfo(uint uiAction, uint uiParam, out bool pvParam, uint fWinIni);
    private const uint SPI_GETCLIENTAREAANIMATION = 0x1042;

    private static bool? _giam;
    private static bool _ngheDoi;

    /// <summary>Windows «Hiệu ứng hoạt hình» tắt (Cài đặt › Trợ năng › Hiệu ứng hình ảnh) ⇒ giảm chuyển động: chỉ đổi sáng/tối, không scale, không vệt.
    /// Đọc SPI một lần rồi nhớ; đọc lại khi Windows báo đổi tuỳ chọn (UserPreferenceChanged) — không gọi SPI mỗi khung hình.</summary>
    public static bool GiamChuyenDong()
    {
        if (_giam is { } v) return v;
        if (!_ngheDoi)
        {
            _ngheDoi = true;
            try { Microsoft.Win32.SystemEvents.UserPreferenceChanged += (_, _) => _giam = null; } catch { }
        }
        bool giam = false;
        try { if (SystemParametersInfo(SPI_GETCLIENTAREAANIMATION, 0, out var bat, 0)) giam = !bat; }
        catch { }
        _giam = giam;
        return giam;
    }

    /// <summary>Lò xo dưới tắt (giống withSpring / loXo trong docs/clay/M-vui.js): vị trí chuẩn hoá 0→1 tại t giây, vận tốc đầu 0.</summary>
    public static double LoXo(double k, double c, double m, double t)
    {
        var w = Math.Sqrt(k / m);
        var z = c / (2 * Math.Sqrt(k * m));
        if (z >= 1) return 1 - Math.Exp(-w * t) * (1 + w * t);
        var wd = w * Math.Sqrt(1 - z * z);
        return 1 - Math.Exp(-z * w * t) * (Math.Cos(wd * t) + z * w / wd * Math.Sin(wd * t));
    }

    public static float EaseOut(float p) => 1 - (1 - p) * (1 - p) * (1 - p);

    // ---------------------------------------------------------------- màu

    public static float DoSang(Color c) => (0.299f * c.R + 0.587f * c.G + 0.114f * c.B) / 255f;
    public static bool LaToi(Color c) => c.A > 0 && DoSang(c) < 0.55f;

    public static Color Tron(Color a, Color b, float t)
    {
        t = Math.Clamp(t, 0f, 1f);
        return Color.FromArgb(
            (int)Math.Round(a.A + (b.A - a.A) * t), (int)Math.Round(a.R + (b.R - a.R) * t),
            (int)Math.Round(a.G + (b.G - a.G) * t), (int)Math.Round(a.B + (b.B - a.B) * t));
    }

    public static Color A(int alpha, Color c) => Color.FromArgb(Math.Clamp(alpha, 0, 255), c.R, c.G, c.B);

    // ---------------------------------------------------------------- hình

    public static GraphicsPath Bo(RectangleF r, float k)
    {
        var p = new GraphicsPath();
        k = Math.Max(0.5f, Math.Min(k, Math.Min(r.Width, r.Height) / 2f));
        var d = k * 2;
        p.AddArc(r.X, r.Y, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }

    /// <summary>Bóng mềm: nhiều lớp alpha nở dần (giả blur) lệch xuống <paramref name="lechY"/> (và sang phải <paramref name="lechX"/>).</summary>
    public static void BongMem(Graphics g, RectangleF r, float k, float lechY, float mo, float co, int alpha, Color? mau = null, float lechX = 0)
    {
        const int n = 7;
        var c = mau ?? Bong;
        var lop = Math.Max(1, alpha / n);
        for (int i = 0; i < n; i++)
        {
            var no = co + mo * (i + 1) / n;
            var rr = RectangleF.Inflate(r, no, no);
            rr.Offset(lechX, lechY);
            if (rr.Width <= 1 || rr.Height <= 1) continue;
            using var p = Bo(rr, k + no);
            using var b = new SolidBrush(A(lop, c));
            g.FillPath(b, p);
        }
    }

    /// <summary>Bóng đôi cỡ nút (lề bóng VeNut.LeBong: trái/phải 3, trên 1, dưới 6 — mọi lớp bóng nằm TRỌN trong lề, không bị cắt cạnh thẳng):
    /// tối lệch xuống-phải, sáng lệch lên-trái (bóng sáng thu nhỏ vì lề trên chỉ 1).
    /// <paramref name="mau"/> ≠ null (nút tối) hoặc <paramref name="nenToi"/> (nút nằm trên nền navy) ⇒ chỉ bóng tối, không bóng sáng.</summary>
    public static void BongNut(Graphics g, RectangleF r, float k, Color? mau = null, bool nenToi = false)
    {
        if (mau == null && !nenToi) BongMem(g, r, k, S(-0.2f), S(1.5f), S(-0.7f), 230, BongSang, S(-1.8f));   // ra trên 1,0 · trái 2,6
        var toi = nenToi ? Color.Black : mau ?? Bong;
        BongMem(g, r, k, S(3f), S(4f), S(-1.5f), nenToi ? 120 : 110, toi, S(0.4f));   // ra phải 2,9 · dưới 5,5
        BongMem(g, r, k, S(1.2f), S(1.5f), S(-0.5f), nenToi ? 50 : 40, toi, S(0.6f));
    }

    /// <summary>Bóng đôi cỡ thẻ (lề bóng VeThe.LeBong: trái/phải 6, trên 3, dưới 12; mọi lớp nằm TRỌN trong lề) — thu nhỏ «8px 8px 16px tối · −8px −8px 16px sáng» cho vừa lề.
    /// <paramref name="nenToi"/> = thẻ nằm trên nền navy ⇒ bỏ bóng sáng, bóng tối đen hơn.</summary>
    public static void BongThe(Graphics g, RectangleF r, float k, bool nenToi = false)
    {
        if (!nenToi) BongMem(g, r, k, S(-1f), S(3f), S(-1f), 255, BongSang, S(-2f));   // ra trên 3,0 · trái 4,0
        var toi = nenToi ? Color.Black : Bong;
        BongMem(g, r, k, S(5.5f), S(8f), S(-4f), nenToi ? 130 : 120, toi, S(1.8f));   // ra phải 5,8 · dưới 9,5
        BongMem(g, r, k, S(2f), S(3f), S(-1.5f), nenToi ? 60 : 45, toi, S(1f));
    }

    /// <summary>Mặt nổi (neumorphism mỏng): nền phẳng, ánh sáng rất nhẹ ở góc trên-trái, tối nhẹ góc dưới-phải, viền sáng mảnh mép trên.
    /// </summary>
    public static void KhoiSang(Graphics g, RectangleF r, float k, Color nen)
    {
        using var p = Bo(r, k);
        using (var b = new SolidBrush(nen)) g.FillPath(b, p);
        var st = g.Save();
        g.SetClip(p, CombineMode.Intersect);
        using (var lg = new LinearGradientBrush(RectangleF.Inflate(r, 1, 1), Color.White, Color.White, 45f, true))
        {
            lg.InterpolationColors = new ColorBlend
            {
                Colors = new[] { A(90, BongSang), A(0, BongSang), A(0, Bong), A(18, Bong) },
                Positions = new[] { 0f, 0.4f, 0.65f, 1f },
            };
            g.FillRectangle(lg, RectangleF.Inflate(r, 1, 1));
        }
        VienTrong(g, r, k, A(200, BongSang), A(22, Bong));
        g.Restore(st);
    }

    /// <summary>Khối tối (navy «hộp trang sức»): gradient sáng nhẹ trên-trái → nền, viền trong vàng mảnh.</summary>
    public static void KhoiBong(Graphics g, RectangleF r, float k, Color nen)
    {
        using var p = Bo(r, k);
        var tren = Tron(nen, H(0x1d2f52), 0.85f);
        if (DoSang(tren) < DoSang(nen)) tren = Tron(nen, Color.White, 0.1f);
        using (var lg = new LinearGradientBrush(RectangleF.Inflate(r, 1, 1), tren, nen, 45f, true))
            g.FillPath(lg, p);
        var st = g.Save();
        g.SetClip(p, CombineMode.Intersect);
        using (var pen = new Pen(A(90, Kim), S(1.2f)))
        using (var pp = Bo(RectangleF.Inflate(r, -S(1f), -S(1f)), Math.Max(1, k - S(1f))))
            g.DrawPath(pen, pp);
        g.Restore(st);
    }

    /// <summary>Vàng kim loại (nút chính, số sao): gradient 135° KimSang → Kim → KimDam → KimNhat, gờ sáng trắng mảnh mép trên.</summary>
    public static void KhoiKim(Graphics g, RectangleF r, float k, bool tat = false)
    {
        using var p = Bo(r, k);
        ToKim(g, p, r, tat: tat);
        if (tat) return;   // nút tắt: thân vàng nhạt khử bão hoà, không gờ sáng
        var st = g.Save();
        g.SetClip(p, CombineMode.Intersect);
        VienTrong(g, r, k, A(155, Color.White), A(40, KimDam));
        g.Restore(st);
    }

    /// <summary>Tô <paramref name="p"/> bằng gradient vàng kim 135° theo khung <paramref name="r"/>. <paramref name="nhat"/> = bản nhạt (chip có chữ vàng sẫm: bỏ điểm KimDam).</summary>
    public static void ToKim(Graphics g, GraphicsPath p, RectangleF r, bool nhat = false, bool tat = false)
    {
        Color M(Color c) => tat ? Tron(c, Nen, 0.55f) : c;   // tắt: trộn 55% với nền kem ⇒ vàng nhạt, nhìn ra ngay là không bấm được
        var rr = RectangleF.Inflate(r, 1, 1);
        using var lg = new LinearGradientBrush(rr, M(KimSang), M(KimNhat), 45f, true)
        {
            InterpolationColors = new ColorBlend
            {
                Colors = nhat ? new[] { M(KimSang), M(Kim), M(KimNhat) } : new[] { M(KimSang), M(Kim), M(KimDam), M(KimNhat) },
                Positions = nhat ? new[] { 0f, 0.55f, 1f } : new[] { 0f, 0.38f, 0.72f, 1f },
            },
        };
        g.FillPath(lg, p);
    }

    /// <summary>Ô lõm (bóng trong): tối ở mép trên + mép trái, sáng ở mép dưới.</summary>
    public static void KhoiLom(Graphics g, RectangleF r, float k, Color nen)
    {
        using var p = Bo(r, k);
        using (var b = new SolidBrush(nen)) g.FillPath(b, p);
        var st = g.Save();
        g.SetClip(p, CombineMode.Intersect);
        var cao = Math.Min(S(9), r.Height / 2);
        using (var lg = new LinearGradientBrush(new RectangleF(r.X, r.Y - 1, r.Width, cao + 2), A(70, Bong), A(0, Bong), 90f))
            g.FillRectangle(lg, r.X, r.Y, r.Width, cao);
        var rong = Math.Min(S(7), r.Width / 2);
        using (var lg = new LinearGradientBrush(new RectangleF(r.X - 1, r.Y, rong + 2, r.Height), A(45, Bong), A(0, Bong), 0f))
            g.FillRectangle(lg, r.X, r.Y, rong, r.Height);
        using (var pen = new Pen(A(240, BongSang), S(1.6f)))
        {
            var rr = r; rr.Offset(0, -S(1.2f));
            using var pp = Bo(rr, k);
            g.SetClip(new RectangleF(r.X, r.Y + r.Height * 0.55f, r.Width, r.Height), CombineMode.Intersect);
            g.DrawPath(pen, pp);
        }
        g.Restore(st);
    }

    /// <summary>Viền sáng trong ở nửa trên (inset 0 1.5px trắng) + tối nhẹ nửa dưới. Gọi khi đã clip theo khối.</summary>
    private static void VienTrong(Graphics g, RectangleF r, float k, Color sang, Color toi)
    {
        var st = g.Save();
        using (var pen = new Pen(sang, S(1.4f)))
        {
            var rr = r; rr.Offset(0, S(1f));
            using var pp = Bo(rr, k);
            g.SetClip(new RectangleF(r.X, r.Y, r.Width, r.Height * 0.45f), CombineMode.Intersect);
            g.DrawPath(pen, pp);
        }
        g.Restore(st);
        st = g.Save();
        using (var pen = new Pen(toi, S(1.6f)))
        {
            var rr = r; rr.Offset(0, -S(1.2f));
            using var pp = Bo(rr, k);
            g.SetClip(new RectangleF(r.X, r.Y + r.Height * 0.6f, r.Width, r.Height), CombineMode.Intersect);
            g.DrawPath(pen, pp);
        }
        g.Restore(st);
    }

    /// <summary>Vệt men lướt chéo 105° (tiến độ 0→1) trong khối.</summary>
    public static void VetMen(Graphics g, RectangleF r, float k, float tien, bool toi)
    {
        if (tien < 0 || tien >= 1) return;
        using var p = Bo(r, k);
        var st = g.Save();
        g.SetClip(p, CombineMode.Intersect);
        var rong = Math.Max(S(24), r.Width * 0.28f);
        var nghieng = r.Height * 0.27f;     // tan(15°)
        var x0 = r.X - rong - nghieng + (r.Width + 2 * rong + 2 * nghieng) * tien;
        var poly = new[]
        {
            new PointF(x0 + nghieng, r.Y), new PointF(x0 + nghieng + rong, r.Y),
            new PointF(x0 + rong, r.Bottom), new PointF(x0, r.Bottom),
        };
        using var lg = new LinearGradientBrush(new RectangleF(x0, r.Y, rong + nghieng, r.Height), Color.White, Color.White, 0f)
        {
            InterpolationColors = new ColorBlend
            {
                Colors = new[] { A(0, Color.White), A(toi ? 30 : 25, Color.White), A(toi ? 150 : 235, Color.White), A(toi ? 40 : 110, Color.White), A(0, Color.White) },
                Positions = new[] { 0f, 0.3f, 0.5f, 0.62f, 1f },
            },
        };
        g.FillPolygon(lg, poly);
        g.Restore(st);
    }

    /// <summary>Viên tròn chứa icon: mặt kem nổi bằng bóng đôi, ánh sáng nhẹ trên-trái.</summary>
    public static void VienTron(Graphics g, RectangleF r, Color nen, Image? hinh, float tiLeHinh = 0.62f, bool bong = true)
    {
        if (bong) BongNut(g, r, r.Width / 2);
        using (var b = new SolidBrush(nen)) g.FillEllipse(b, r);
        using (var lg = new LinearGradientBrush(RectangleF.Inflate(r, 1, 1), Color.White, Color.White, 45f, true)
        {
            InterpolationColors = new ColorBlend
            {
                Colors = new[] { A(110, BongSang), A(0, BongSang), A(0, Bong), A(22, Bong) },
                Positions = new[] { 0f, 0.45f, 0.6f, 1f },
            },
        })
            g.FillEllipse(lg, r);
        if (hinh != null) VeHinh(g, r, hinh, tiLeHinh);
    }

    public static void VeHinh(Graphics g, RectangleF khung, Image hinh, float tiLe)
    {
        var w = khung.Width * tiLe;
        var h = khung.Height * tiLe;
        var im = g.InterpolationMode;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.DrawImage(hinh, khung.X + (khung.Width - w) / 2, khung.Y + (khung.Height - h) / 2, w, h);
        g.InterpolationMode = im;
    }

    /// <summary>Tắt UseMnemonic cho mọi Label / nút của <paramref name="c"/> và con cháu, kể cả con thêm sau (ControlAdded): WinForms mặc định coi «&»
    /// là phím tắt ⇒ «Phần quà & điểm» mất dấu «&». Gọi MỘT lần đầu hàm dựng của mỗi Form.</summary>
    public static void KhongMnemonic(Control c)
    {
        switch (c)
        {
            case Label l: l.UseMnemonic = false; break;
            case ButtonBase b: b.UseMnemonic = false; break;
        }
        c.ControlAdded += (_, e) => { if (e.Control != null) KhongMnemonic(e.Control); };
        foreach (Control con in c.Controls) KhongMnemonic(con);
    }

    public static void ChatLuong(Graphics g)
    {
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        g.CompositingQuality = CompositingQuality.HighQuality;
        g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
    }

    /// <summary>Vẽ nền THẬT phía sau <paramref name="c"/> (như BackColor trong suốt) — để góc bo và bóng nằm trên nền thật.
    /// TỰ dựng từ chuỗi tổ tiên, không qua InvokePaintBackground/InvokePaint của WinForms: với cha trong suốt (FlowLayoutPanel Transparent…) WinForms vẽ
    /// nền trong suốt qua HDC của bộ đệm đôi DÙNG CHUNG, không vào bitmap của mình ⇒ bitmap giữ ảnh cũ (100%: chữ ma của nút khác chồng lên) hoặc
    /// đen (150%). Ở đây: tổ tiên đặc ngoài cùng (Form / panel màu đặc) tô màu (hoặc tự vẽ nếu <see cref="IVeNenRieng"/>), rồi từng thẻ Clay bên trong
    /// vẽ thân của nó lên trên, tổ tiên trong suốt không vẽ gì.</summary>
    /// <remarks>#1175: (1) tổ tiên đặc ngoài cùng tô KÍN cả bitmap (trước đây chỉ tô theo ClientRectangle = khung nhìn của panel cuộn ⇒ thẻ dựng nền lúc
    /// đang vắt mép khung cuộn có phần ngoài khung trong suốt, cuộn tới thì lộ đen / chữ ma). (2) Gặp thẻ Clay (tổ tiên tự vẽ có nền nhớ) thì CHÉP đúng ô
    /// từ ảnh nền đã nhớ của thẻ đó, không dựng lại cả chuỗi (gradient + thân thẻ nhiều lớp bóng) cho từng nút / chữ / icon con.</remarks>
    public static void VeNenCha(Control c, PaintEventArgs e, Action<Control, PaintEventArgs>? paintBg = null, Action<Control, PaintEventArgs>? paint = null)
    {
        var g = e.Graphics;
        var chuoi = new List<(Control P, int X, int Y)>();
        int x = 0, y = 0;
        for (Control? con = c, p = c.Parent; p != null; con = p, p = p.Parent)
        {
            x += con.Left; y += con.Top;
            // thẻ Clay gần nhất đã có (hoặc dựng được) nền nhớ ⇒ nền phía sau c = đúng ô đó của ảnh thẻ (ảnh thẻ đã gồm mọi lớp phía sau thẻ)
            if (p is IVeNenRieng && NenCache.Cua(p) is { LaThe: true } nenThe && nenThe.Anh() is { } anh)
            {
                g.Clear(p.BackColor.A == 255 ? p.BackColor : Nen);   // phần con nằm lòi ngoài thẻ (bị thẻ cắt, không thấy) vẫn kín
                var cm = g.CompositingMode;
                g.CompositingMode = CompositingMode.SourceCopy;
                g.DrawImage(anh, new Rectangle(-x, -y, anh.Width, anh.Height));
                g.CompositingMode = cm;
                return;
            }
            chuoi.Add((p, x, y));
            if (p is Form || (p.BackColor.A == 255 && p is not IVeNenRieng)) break;   // nền đặc: không cần nhìn xa hơn
        }
        if (chuoi.Count == 0 || chuoi[^1].P is not Form && chuoi[^1].P.BackColor.A != 255)
            g.Clear(c.BackColor.A == 255 ? c.BackColor : SystemColors.Control);
        for (int i = chuoi.Count - 1; i >= 0; i--)
        {
            var (p, ox, oy) = chuoi[i];
            var st = g.Save();
            g.TranslateTransform(-ox, -oy);
            if (p is IVeNenRieng r) r.VeNenRieng(g, i == chuoi.Count - 1);
            else if (p.BackColor.A == 255) g.Clear(p.BackColor);   // #1175: tổ tiên đặc luôn là ngoài cùng ⇒ tô kín, không theo khung nhìn
            g.Restore(st);
        }
    }

    /// <summary>Nền đặc gần nhất phía sau <paramref name="c"/> là màu tối (màn khoá navy) ⇒ bóng đôi bỏ lớp sáng, bóng tối đen hơn.</summary>
    public static bool NenSauToi(Control c)
    {
        for (var p = c.Parent; p != null; p = p.Parent)
            if (p is Form || p.BackColor.A == 255) return LaToi(p.BackColor);
        return false;
    }
}

/// <summary>
/// Ảnh nền của cha (và nền riêng của control, vd thân thẻ) vẽ MỘT lần vào bitmap rồi chỉ chép ra mỗi lần vẽ — khung hình chuyển động, chữ trong suốt,
/// di chuột không phải vẽ lại cả chuỗi tổ tiên với hàng chục lớp bóng. Bỏ ảnh khi control đổi cỡ/chỗ/cha/màu, hoặc khi cha bị vẽ lại đúng vùng đó.
/// </summary>
internal sealed class NenCache : IDisposable
{
    private readonly Control _c;
    private readonly Action<Control, PaintEventArgs> _bg, _fg;
    private readonly Action<Graphics>? _rieng;
    private Control? _cha;
    private Bitmap? _bmp;
    private static readonly System.Runtime.CompilerServices.ConditionalWeakTable<Control, NenCache> DangKy = new();

    /// <summary>Bỏ ảnh nền đã nhớ của <paramref name="goc"/> và MỌI con cháu (thẻ đổi cỡ ⇒ thân thẻ vẽ lại ⇒ nền dưới nút/chữ đổi theo).</summary>
    public static void BoCaCay(Control goc)
    {
        if (DangKy.TryGetValue(goc, out var n)) n.BoAnh();
        foreach (Control con in goc.Controls) BoCaCay(con);
    }

    /// <summary>Nền nhớ đã đăng ký của <paramref name="c"/> (null nếu không có).</summary>
    public static NenCache? Cua(Control c) => DangKy.TryGetValue(c, out var n) ? n : null;

    /// <summary>Nền của thẻ Clay (có thân tự vẽ): con cháu chép nền từ ảnh này (#1175).</summary>
    public bool LaThe => _rieng != null;

    /// <summary>Nền cha phụ thuộc vị trí (tổ tiên đặc gần nhất tự vẽ: thẻ Clay, gradient)? Không ⇒ dời chỗ (cuộn) không phải vẽ lại.</summary>
    private bool NenTheoViTri()
    {
        for (var p = _c.Parent; p != null; p = p.Parent)
        {
            if (p is IVeNenRieng) return true;
            if (p.BackColor.A == 255 && p.BackgroundImage == null) return false;
        }
        return true;
    }

    public NenCache(Control c, Action<Control, PaintEventArgs> paintBg, Action<Control, PaintEventArgs> paint, Action<Graphics>? rieng = null)
    {
        _c = c; _bg = paintBg; _fg = paint; _rieng = rieng;
        DangKy.AddOrUpdate(c, this);
        c.Resize += Bo;
        c.Move += (_, _) => { if (NenTheoViTri()) Bo(null, EventArgs.Empty); };   // thân thẻ (_rieng) không phụ thuộc vị trí ⇒ cuộn trên nền đặc không dựng lại
        c.BackColorChanged += Bo;
        c.ParentChanged += (_, _) => { NoiCha(); Bo(null, EventArgs.Empty); };
        NoiCha();
    }

    private void NoiCha()
    {
        if (_cha != null) _cha.Invalidated -= ChaVeLai;
        _cha = _c.Parent;
        if (_cha != null) _cha.Invalidated += ChaVeLai;
    }

    private void ChaVeLai(object? s, InvalidateEventArgs e)
    {
        if (e.InvalidRect.IntersectsWith(_c.Bounds)) Bo(null, EventArgs.Empty);
    }

    /// <summary>Bỏ ảnh đã nhớ (vd control đổi trạng thái làm đổi nền riêng). Thẻ Clay: con cháu chép nền từ ảnh thẻ ⇒ bỏ theo (#1175 — kể cả khi thẻ
    /// dời chỗ trên nền gradient, trước đây con cháu giữ mảng gradient ở chỗ cũ).</summary>
    public void Bo(object? s, EventArgs e)
    {
        BoAnh();
        if (_rieng != null) foreach (Control con in _c.Controls) BoCaCay(con);
    }

    private void BoAnh() { _bmp?.Dispose(); _bmp = null; }

    /// <summary>Ảnh nền đã nhớ (dựng nếu chưa có / sai cỡ) — luôn kín, không còn điểm trong suốt (chup-man kiem-nen-cat-1175 kiểm).</summary>
    public Bitmap? Anh()
    {
        int w = _c.Width, h = _c.Height;
        if (w <= 0 || h <= 0) return null;
        if (_bmp == null || _bmp.Width != w || _bmp.Height != h)
        {
            _bmp?.Dispose();
            _bmp = null;
            var bmp = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            using (var g = Graphics.FromImage(bmp))
            {
                var pe = new PaintEventArgs(g, new Rectangle(0, 0, w, h));
                Clay.VeNenCha(_c, pe, _bg, _fg);
                _rieng?.Invoke(g);
            }
            _bmp = bmp;
        }
        return _bmp;
    }

    public void Ve(PaintEventArgs e)
    {
        var anh = Anh();
        if (anh == null) return;
        // #1175: chép đè (không trộn alpha) — một điểm trong suốt lọt lưới cũng không để lộ bộ đệm đôi cũ (đen / chữ ma) phía dưới
        var g = e.Graphics;
        var cm = g.CompositingMode;
        g.CompositingMode = CompositingMode.SourceCopy;
        g.DrawImage(anh, new Rectangle(0, 0, anh.Width, anh.Height));
        g.CompositingMode = cm;
    }

    public void Dispose()
    {
        DangKy.Remove(_c);
        if (_cha != null) _cha.Invalidated -= ChaVeLai;
        _cha = null;
        _bmp?.Dispose();
        _bmp = null;
    }
}

/// <summary>Bộ đếm chuyển động nhấn: bẹp → nảy lò xo + vệt men. Timer ~60 fps chỉ chạy khi đang có chuyển động.</summary>
internal sealed class NhanNay : IDisposable
{
    private readonly Control _c;
    private System.Windows.Forms.Timer? _t;
    private readonly Stopwatch _sw = Stopwatch.StartNew();
    private int _pha;                 // 0 đứng, 1 ép, 2 thả
    private double _bd, _quet0 = -1;
    private float _tuX = 1, _tuY = 1;

    public float X { get; private set; } = 1;
    public float Y { get; private set; } = 1;
    /// <summary>Tiến độ vệt men 0→1; −1 = không có.</summary>
    public float Quet { get; private set; } = -1;
    public bool DangNhan { get; private set; }

    public NhanNay(Control c) => _c = c;

    public void Ep()
    {
        DangNhan = true;
        if (Clay.GiamChuyenDong()) { _c.Invalidate(); return; }
        _tuX = X; _tuY = Y; _pha = 1; _bd = _sw.Elapsed.TotalMilliseconds;
        Chay();
    }

    public void Tha(bool quet = true)
    {
        if (!DangNhan && _pha == 0 && !quet) return;
        DangNhan = false;
        if (Clay.GiamChuyenDong()) { X = Y = 1; Quet = -1; _pha = 0; _c.Invalidate(); return; }
        _tuX = X; _tuY = Y; _pha = 2; _bd = _sw.Elapsed.TotalMilliseconds;
        if (quet) _quet0 = _bd;
        Chay();
    }

    /// <summary>Chỉ chạy vệt men (vd khối vừa hiện, bấm bằng phím).</summary>
    public void LuotMen()
    {
        if (Clay.GiamChuyenDong()) return;
        _quet0 = _sw.Elapsed.TotalMilliseconds;
        Chay();
    }

    private void Chay()
    {
        if (_c.IsDisposed) return;
        if (_t == null)
        {
            _t = new System.Windows.Forms.Timer { Interval = 16 };
            _t.Tick += (_, _) => Nhip();
        }
        if (!_t.Enabled) _t.Start();
        Nhip();
    }

    private void Nhip()
    {
        if (_c.IsDisposed) { _t?.Stop(); return; }
        var bay = _sw.Elapsed.TotalMilliseconds;
        bool con = false;
        if (_pha == 1)
        {
            var p = (float)Math.Min(1, (bay - _bd) / 110.0);
            var e = Clay.EaseOut(p);
            X = _tuX + (0.96f - _tuX) * e;
            Y = _tuY + (0.92f - _tuY) * e;
            con = p < 1;
        }
        else if (_pha == 2)
        {
            var t = bay - _bd;
            if (t >= 420) { X = Y = 1; _pha = 0; }
            else
            {
                var p = (float)Clay.LoXo(420, 14, 1, t / 1000.0);
                X = _tuX + (1 - _tuX) * p;
                Y = _tuY + (1 - _tuY) * p;
                con = true;
            }
        }
        if (_quet0 >= 0)
        {
            var q = (bay - _quet0) / 420.0;
            if (q >= 1) { Quet = -1; _quet0 = -1; }
            else { Quet = Clay.EaseOut((float)q); con = true; }
        }
        _c.Invalidate();
        if (!con) _t?.Stop();
    }

    public void Dispose()
    {
        _t?.Stop();
        _t?.Dispose();
        _t = null;
    }
}

/// <summary>Kiểu khối của nút.</summary>
internal enum KieuClay
{
    /// <summary>Theo BackColor: tối ⇒ kẹo bọc đường, sáng ⇒ đất sét sứ.</summary>
    TuDong,
    /// <summary>Không có khối khi đứng yên (mục điều hướng chưa chọn); di chuột thì hiện khối sáng mờ.</summary>
    Phang,
    /// <summary>Lòng chảo ấn lõm (mục điều hướng đang chọn).</summary>
    Lom,
}

/// <summary>#996: focus tới bằng bàn phím (Tab / mũi tên đang được nhấn) ⇒ nút / ô chọn vẽ viền focus kể cả khi Windows đang ẩn dấu focus
/// (hộp mở bằng chuột: ShowFocusCues = false tới khi bé bấm Alt) — bé bấm Tab thấy ngay mình đang ở nút nào. Focus đặt sẵn lúc mở hộp không vẽ.</summary>
internal static class VienPhim
{
    [DllImport("user32.dll")] private static extern short GetKeyState(int vk);

    public static bool TuBanPhim()
    {
        try
        {
            foreach (var k in new[] { Keys.Tab, Keys.Left, Keys.Right, Keys.Up, Keys.Down })
                if (GetKeyState((int)k) < 0) return true;
        }
        catch (DllNotFoundException) { }
        catch (EntryPointNotFoundException) { }
        return false;
    }
}

/// <summary>Phần vẽ chung cho ClayButton / ClayRadio.</summary>
internal static class VeNut
{
    public static Padding LeBong => new(Clay.Si(3), Clay.Si(1), Clay.Si(3), Clay.Si(6));

    public static void Ve(ButtonBase b, PaintEventArgs e, NhanNay nn, bool hover, KieuClay kieu, float bo, bool focusCue, bool laChinh = false)
    {
        var g = e.Graphics;
        Clay.ChatLuong(g);
        var le = LeBong;
        var than = new RectangleF(le.Left, le.Top, b.Width - le.Horizontal, b.Height - le.Vertical);
        if (than.Width < 4 || than.Height < 4) return;
        var k = bo > 0 ? bo : Math.Min(Clay.S(20), than.Height / 2);
        var nen = b.BackColor.A == 0 ? Clay.The : b.BackColor;
        // E «Ánh kim»: nút «chính» (cờ ClayButton.LaChinh, UI.Btn kiểu chính đặt) đúc vàng kim, chữ navy — CHỈ khi thật sự vẽ thân vàng (kiểu TuDong);
        // nút navy tối bình thường (không cờ) vẫn là khối navy, Phang/Lom giữ ForeColor của chỗ gọi.
        var kim = laChinh && kieu == KieuClay.TuDong;
        var toi = !kim && Clay.LaToi(nen);
        var nenToi = Clay.NenSauToi(b);

        var st = g.Save();
        var cx = than.X + than.Width / 2; var cy = than.Y + than.Height / 2;
        g.TranslateTransform(cx, cy);
        g.ScaleTransform(nn.X, nn.Y);
        g.TranslateTransform(-cx, -cy);

        if (kieu == KieuClay.Phang)
        {
            if (hover || nn.DangNhan)
                using (var p = Clay.Bo(than, k))
                using (var br = new SolidBrush(Clay.A(nn.DangNhan ? 140 : 100, Clay.BongSang)))
                    g.FillPath(br, p);
        }
        else if (kieu == KieuClay.Lom)
            Clay.KhoiLom(g, than, k, nen);
        else
        {
            Clay.BongNut(g, than, k, toi ? Clay.Tron(nen, Color.Black, 0.5f) : null, nenToi);
            if (kim) Clay.KhoiKim(g, than, k, !b.Enabled);
            else if (toi) Clay.KhoiBong(g, than, k, nen);
            else Clay.KhoiSang(g, than, k, nen);
            if (hover && b.Enabled)
                using (var p = Clay.Bo(than, k))
                using (var br = new SolidBrush(Clay.A(toi ? 22 : kim ? 45 : 60, Color.White)))
                    g.FillPath(br, p);
            if (nn.DangNhan && Clay.GiamChuyenDong())
                using (var p = Clay.Bo(than, k))
                using (var br = new SolidBrush(Clay.A(28, Color.Black)))
                    g.FillPath(br, p);
            Clay.VetMen(g, than, k, nn.Quet, toi);
        }

        // chữ + icon
        var mauChu = kim ? Clay.Chu : b.ForeColor;
        if (!b.Enabled)
            mauChu = kim ? Clay.Tron(Clay.Chu, Clay.Tron(Clay.Kim, Clay.Nen, 0.55f), 0.5f)   // chữ navy mờ trên thân vàng nhạt
                         : Clay.Tron(mauChu, nen, 0.45f);
        var noi = new RectangleF(than.X + b.Padding.Left + Clay.S(8), than.Y, than.Width - b.Padding.Horizontal - Clay.S(16), than.Height);
        var hinh = b.Image;
        var coHinh = Math.Min(Clay.S(24), than.Height * 0.56f);
        using var sf = new StringFormat(StringFormatFlags.LineLimit)
        {
            LineAlignment = StringAlignment.Center,
            Trimming = StringTrimming.EllipsisCharacter,
            HotkeyPrefix = b.UseMnemonic ? System.Drawing.Text.HotkeyPrefix.Hide : System.Drawing.Text.HotkeyPrefix.None,
        };
        var trai = b.TextAlign is ContentAlignment.MiddleLeft or ContentAlignment.TopLeft or ContentAlignment.BottomLeft;
        var phai = b.TextAlign is ContentAlignment.MiddleRight or ContentAlignment.TopRight or ContentAlignment.BottomRight;
        // nhãn giữa: các dòng (chữ dài rớt dòng) căn giữa nhau, không lệch trái trong khối
        var giua = !trai && !phai && hinh == null;
        if (giua) sf.Alignment = StringAlignment.Center;
        var co = g.MeasureString(b.Text, b.Font, (int)Math.Max(1, noi.Width - (hinh != null ? coHinh + Clay.S(8) : 0)), sf);
        var tong = co.Width + (hinh != null ? coHinh + Clay.S(8) : 0);
        var x = trai ? noi.X : phai ? noi.Right - tong : noi.X + (noi.Width - tong) / 2;
        if (hinh != null)
        {
            var hr = new RectangleF(x, noi.Y + (noi.Height - coHinh) / 2, coHinh, coHinh);
            if (b.Enabled) Clay.VeHinh(g, hr, hinh, 1f);
            else
            {
                using var ia = new System.Drawing.Imaging.ImageAttributes();
                ia.SetColorMatrix(new System.Drawing.Imaging.ColorMatrix { Matrix33 = 0.45f });
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.DrawImage(hinh, Rectangle.Round(hr), 0, 0, hinh.Width, hinh.Height, GraphicsUnit.Pixel, ia);
            }
            x += coHinh + Clay.S(8);
        }
        using (var br = new SolidBrush(mauChu))
            g.DrawString(b.Text, b.Font, br, giua ? noi : new RectangleF(x, noi.Y, Math.Max(1, noi.Right - x), noi.Height), sf);

        // vòng tiêu điểm bàn phím (không dựa vào màu riêng)
        if (b.Focused && focusCue && b.Enabled)
        {
            var fr = RectangleF.Inflate(than, -Clay.S(3), -Clay.S(3));
            using var p = Clay.Bo(fr, Math.Max(2, k - Clay.S(3)));
            using var pen = new Pen(toi ? Clay.A(230, Color.White) : Clay.Ngoc, Clay.S(2f)) { DashStyle = DashStyle.Solid };
            g.DrawPath(pen, p);
        }
        g.Restore(st);
    }
}

/// <summary>Nút Clay: vẽ thay hoàn toàn Button (giữ Click, Enabled, Text, Image, BackColor/ForeColor của chỗ gọi).</summary>
internal class ClayButton : Button
{
    private readonly NhanNay _nn;
    private readonly NenCache _nen;
    private bool _hover;
    private KieuClay _kieu = KieuClay.TuDong;

    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public KieuClay Kieu { get => _kieu; set { _kieu = value; Invalidate(); } }

    /// <summary>Nút «chính» (UI.Btn kiểu chính): thân vàng kim, chữ navy. Cờ tường minh — không suy từ BackColor (navy trùng nhiều token).</summary>
    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public bool LaChinh { get => _laChinh; set { _laChinh = value; Invalidate(); } }
    private bool _laChinh;

    /// <summary>Bán kính bo (px); 0 = tự (≈20, tối đa nửa chiều cao).</summary>
    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public float BoGoc { get; set; }

    public ClayButton()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer
                 | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
        FlatStyle = FlatStyle.Flat;
        FlatAppearance.BorderSize = 0;
        UseVisualStyleBackColor = false;
        Cursor = Cursors.Hand;
        _nn = new NhanNay(this);
        _nen = new NenCache(this, InvokePaintBackground, InvokePaint);
    }

    protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { _hover = false; if (_nn.DangNhan) _nn.Tha(false); Invalidate(); base.OnMouseLeave(e); }
    protected override void OnMouseDown(MouseEventArgs e) { if (e.Button == MouseButtons.Left && Enabled) _nn.Ep(); base.OnMouseDown(e); }
    protected override void OnMouseUp(MouseEventArgs e) { if (e.Button == MouseButtons.Left && _nn.DangNhan) _nn.Tha(); base.OnMouseUp(e); }
    protected override void OnKeyUp(KeyEventArgs e) { if (e.KeyCode is Keys.Space or Keys.Enter) _nn.LuotMen(); base.OnKeyUp(e); }
    protected override void OnEnabledChanged(EventArgs e) { Invalidate(); base.OnEnabledChanged(e); }
    protected override void OnGotFocus(EventArgs e) { _phim = VienPhim.TuBanPhim(); Invalidate(); base.OnGotFocus(e); }
    protected override void OnLostFocus(EventArgs e) { _phim = false; Invalidate(); base.OnLostFocus(e); }
    private bool _phim;

    protected override void OnPaintBackground(PaintEventArgs e) => _nen.Ve(e);

    protected override void OnPaint(PaintEventArgs e)
    {
        // ButtonBase đặt ControlStyles.Opaque ⇒ WinForms KHÔNG gọi OnPaintBackground; bộ đệm đôi dùng chung còn ảnh của control vẽ trước
        // (100%: chữ ma của nút khác quanh góc bo; 150%: đen). Gốc lỗi 25/10 ⇒ tự vẽ nền ngay đầu OnPaint.
        _nen.Ve(e);
        VeNut.Ve(this, e, _nn, _hover, _kieu, BoGoc, ShowFocusCues || _phim, _laChinh);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { _nn.Dispose(); _nen.Dispose(); }
        base.Dispose(disposing);
    }
}

/// <summary>Nút chọn (RadioButton dạng nút) theo Clay: đang chọn thì BackColor đậm (chỗ gọi đặt) ⇒ kẹo bọc đường.</summary>
internal class ClayRadio : RadioButton
{
    private readonly NhanNay _nn;
    private readonly NenCache _nen;
    private bool _hover;

    public ClayRadio()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer
                 | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
        Appearance = Appearance.Button;
        FlatStyle = FlatStyle.Flat;
        FlatAppearance.BorderSize = 0;
        UseVisualStyleBackColor = false;
        Cursor = Cursors.Hand;
        _nn = new NhanNay(this);
        _nen = new NenCache(this, InvokePaintBackground, InvokePaint);
    }

    protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
    protected override void OnMouseLeave(EventArgs e) { _hover = false; if (_nn.DangNhan) _nn.Tha(false); Invalidate(); base.OnMouseLeave(e); }
    protected override void OnMouseDown(MouseEventArgs e) { if (e.Button == MouseButtons.Left && Enabled) _nn.Ep(); base.OnMouseDown(e); }
    protected override void OnMouseUp(MouseEventArgs e) { if (e.Button == MouseButtons.Left && _nn.DangNhan) _nn.Tha(); base.OnMouseUp(e); }
    protected override void OnCheckedChanged(EventArgs e) { Invalidate(); base.OnCheckedChanged(e); }
    protected override void OnGotFocus(EventArgs e) { _phim = VienPhim.TuBanPhim(); Invalidate(); base.OnGotFocus(e); }
    protected override void OnLostFocus(EventArgs e) { _phim = false; Invalidate(); base.OnLostFocus(e); }
    private bool _phim;

    /// <summary>#996: lưới chọn (app trên máy): MỌI ô là một điểm dừng Tab (RadioButton của WinForms chỉ để ô đang chọn nhận Tab — bé không biết
    /// dùng phím mũi tên) và Enter / Space chọn ô đang có focus.</summary>
    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public bool MoiODungTab
    {
        get => _moiO;
        set { _moiO = value; if (value) TabStop = true; }
    }
    private bool _moiO;

    protected override void OnTabStopChanged(EventArgs e)
    {
        // RadioButton tự tắt TabStop của các ô chưa chọn (PerformAutoUpdates / WipeTabStops) ⇒ lưới chọn bật lại
        if (_moiO && !TabStop) { TabStop = true; return; }
        base.OnTabStopChanged(e);
    }

    protected override bool IsInputKey(Keys keyData) => (_moiO && (keyData & Keys.KeyCode) == Keys.Enter && (keyData & Keys.Modifiers) == Keys.None) || base.IsInputKey(keyData);

    protected override void OnKeyDown(KeyEventArgs e)
    {
        if (_moiO && e.KeyCode == Keys.Enter && e.Modifiers == Keys.None && Enabled)
        {
            e.Handled = true;
            if (AutoCheck) Checked = true; else PerformClick();
            return;
        }
        base.OnKeyDown(e);
    }

    protected override void OnPaintBackground(PaintEventArgs e) => _nen.Ve(e);

    protected override void OnPaint(PaintEventArgs e)
    {
        _nen.Ve(e);   // RadioButton cũng là ButtonBase (Opaque) — xem ClayButton.OnPaint
        VeNut.Ve(this, e, _nn, _hover, KieuClay.TuDong, 0, ShowFocusCues || _phim);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { _nn.Dispose(); _nen.Dispose(); }
        base.Dispose(disposing);
    }
}

/// <summary>Vẽ thẻ Clay cho Panel / FlowLayoutPanel: góc bo lớn, bóng kép, dải sáng cong mép trên.</summary>
internal static class VeThe
{
    /// <summary>Lề dành cho bóng quanh thân thẻ (đã tính DPI). Padding của thẻ phải cộng lề này (<see cref="Pad"/>).</summary>
    public static Padding LeBong => new(Clay.Si(6), Clay.Si(3), Clay.Si(6), Clay.Si(12));

    /// <summary>Padding nội dung (px ở 96 dpi, đã nhân DPI ở chỗ gọi nếu cần) cộng lề bóng.</summary>
    public static Padding Pad(int trai, int tren, int phai, int duoi)
    {
        var l = LeBong;
        return new Padding(trai + l.Left, tren + l.Top, phai + l.Right, duoi + l.Bottom);
    }

    public static void Ve(Control c, Graphics g, float bo, bool lom)
    {
        Clay.ChatLuong(g);
        var l = LeBong;
        var than = new RectangleF(l.Left, l.Top, c.Width - l.Horizontal, c.Height - l.Vertical);
        if (than.Width < 4 || than.Height < 4) return;
        var k = Math.Min(bo > 0 ? bo : Clay.S(28), Math.Min(than.Width, than.Height) / 2);
        var nen = c.BackColor.A == 0 ? Clay.The : c.BackColor;
        if (lom) { Clay.KhoiLom(g, than, k, nen); return; }
        Clay.BongThe(g, than, k, Clay.NenSauToi(c));
        if (Clay.LaToi(nen)) Clay.KhoiBong(g, than, k, nen); else Clay.KhoiSang(g, than, k, nen);
    }
}

/// <summary>Control tự vẽ nền phụ thuộc vị trí (thẻ Clay, nền gradient) — con dời chỗ trong nó thì phải vẽ lại nền đã nhớ.</summary>
internal interface IVeNenRieng
{
    /// <summary>Vẽ lớp nền CỦA RIÊNG control này (thân thẻ, gradient) theo toạ độ của nó, lên trên phần nền phía sau đã vẽ sẵn.
    /// <paramref name="ngoaiCung"/> = không còn gì phía sau (tổ tiên ngoài cùng) ⇒ tự tô nền đặc trước.</summary>
    void VeNenRieng(Graphics g, bool ngoaiCung);
}

/// <summary>Thẻ Clay (Panel). Con bên trong nên để BackColor trong suốt để thấy men.</summary>
internal class ClayCard : Panel, IVeNenRieng
{
    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public float BoGoc { get; set; }
    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public bool Lom { get; set; }

    private readonly NenCache _nen;

    public ClayCard()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        BackColor = Clay.The;
        _nen = new NenCache(this, InvokePaintBackground, InvokePaint, g => VeThe.Ve(this, g, BoGoc, Lom));
    }

    public void VeNenRieng(Graphics g, bool ngoaiCung)
    {
        if (ngoaiCung) g.Clear(Parent?.BackColor.A == 255 ? Parent.BackColor : Clay.Nen);
        VeThe.Ve(this, g, BoGoc, Lom);
    }

    /// <summary>Nền (cha + thân thẻ) nhớ trong bitmap: chữ trong suốt bên trong không vẽ lại bóng mỗi lần.</summary>
    protected override void OnPaintBackground(PaintEventArgs e) => _nen.Ve(e);

    /// <summary>Thẻ đổi cỡ/màu ⇒ thân thẻ đổi ⇒ bỏ nền đã nhớ của mọi con cháu (nút, icon trong thẻ).</summary>
    protected override void OnSizeChanged(EventArgs e) { NenCache.BoCaCay(this); base.OnSizeChanged(e); }
    protected override void OnBackColorChanged(EventArgs e) { NenCache.BoCaCay(this); base.OnBackColorChanged(e); }

    /// <summary>Đổi thứ ảnh hưởng tới thân thẻ (bo, lõm, trạng thái chọn…) ⇒ gọi để vẽ lại nền.</summary>
    public void VeLaiNen() { _nen.Bo(null, EventArgs.Empty); Invalidate(true); }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _nen.Dispose();
        base.Dispose(disposing);
    }
}

/// <summary>Thẻ Clay xếp dọc/ngang (FlowLayoutPanel).</summary>
internal class ClayFlow : FlowLayoutPanel, IVeNenRieng
{
    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public float BoGoc { get; set; }

    private readonly NenCache _nen;

    public ClayFlow()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        BackColor = Clay.The;
        _nen = new NenCache(this, InvokePaintBackground, InvokePaint, g => VeThe.Ve(this, g, BoGoc, false));
    }

    public void VeNenRieng(Graphics g, bool ngoaiCung)
    {
        if (ngoaiCung) g.Clear(Parent?.BackColor.A == 255 ? Parent.BackColor : Clay.Nen);
        VeThe.Ve(this, g, BoGoc, false);
    }

    protected override void OnPaintBackground(PaintEventArgs e) => _nen.Ve(e);

    /// <summary>Thẻ đổi cỡ/màu ⇒ thân thẻ đổi ⇒ bỏ nền đã nhớ của mọi con cháu (nút, icon trong thẻ).</summary>
    protected override void OnSizeChanged(EventArgs e) { NenCache.BoCaCay(this); base.OnSizeChanged(e); }
    protected override void OnBackColorChanged(EventArgs e) { NenCache.BoCaCay(this); base.OnBackColorChanged(e); }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _nen.Dispose();
        base.Dispose(disposing);
    }
}

/// <summary>Viên clay tròn chứa icon Fluent 3D. <see cref="DongSap"/> = ổ khoá «đóng sập» (M-vui: KHOÁ MÁY 380ms).</summary>
internal sealed class ClayIcon : Control
{
    private readonly NenCache _nen;
    private Image? _hinh, _dich;   // _dich = ảnh đích của lượt đóng sập đang chạy (null = không chạy)
    private System.Windows.Forms.Timer? _t;
    private readonly Stopwatch _sw = new();
    private float _dy, _sx = 1, _sy = 1;

    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public Image? Hinh { get => _dich ?? _hinh; set { if (_dich != null) _dich = value; else _hinh = value; Invalidate(); } }

    /// <summary>Màu viên (soft); trong suốt ⇒ chỉ vẽ hình, không có viên.</summary>
    [Browsable(false), DesignerSerializationVisibility(DesignerSerializationVisibility.Hidden)]
    public Color MauVien { get; set; } = Clay.The;

    public ClayIcon()
    {
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer
                 | ControlStyles.ResizeRedraw | ControlStyles.SupportsTransparentBackColor, true);
        BackColor = Color.Transparent;
        TabStop = false;
        _nen = new NenCache(this, InvokePaintBackground, InvokePaint);
    }

    /// <summary>Nhấc lên (hình <paramref name="truoc"/>), đập xuống đổi sang hình hiện tại, nảy nhẹ rồi yên. Giảm chuyển động ⇒ hiện luôn hình cuối.</summary>
    public void DongSap(Image? truoc)
    {
        if (Clay.GiamChuyenDong() || IsDisposed) return;
        _t?.Stop();
        _dich ??= _hinh;            // gọi lại giữa chừng: giữ ảnh đích cũ, không lấy nhầm ảnh tạm
        if (truoc != null) _hinh = truoc;
        _sw.Restart();
        if (_t == null)
        {
            _t = new System.Windows.Forms.Timer { Interval = 16 };
            _t.Tick += (_, _) => Nhip();
        }
        _t.Start();
        Nhip();
    }

    private void Nhip()
    {
        if (IsDisposed) { _t?.Stop(); return; }
        var t = (float)_sw.Elapsed.TotalMilliseconds;
        // keyframes: 0 nhấc −9px scale 1.3 → 200ms đập +2px scale .85/1.1 → 290ms 1.08/.94 → 380ms 1
        static float L(float a, float b, float p) => a + (b - a) * p;
        var h = Height / 64f;
        if (t < 200)
        {
            var p = t / 200f; var e = p * p;   // rơi nhanh dần
            _dy = L(-9 * h, 2 * h, e); _sx = L(1.3f, 0.85f, e); _sy = L(1.3f, 1.1f, e);
        }
        else if (t < 290)
        {
            if (_dich != null) _hinh = _dich;
            var p = Clay.EaseOut((t - 200) / 90f);
            _dy = L(2 * h, 0, p); _sx = L(0.85f, 1.08f, p); _sy = L(1.1f, 0.94f, p);
        }
        else if (t < 380)
        {
            var p = Clay.EaseOut((t - 290) / 90f);
            _dy = 0; _sx = L(1.08f, 1, p); _sy = L(0.94f, 1, p);
        }
        else
        {
            _dy = 0; _sx = _sy = 1;
            if (_dich != null) { _hinh = _dich; _dich = null; }
            _t?.Stop();
        }
        Invalidate();
    }

    protected override void OnPaintBackground(PaintEventArgs e) => _nen.Ve(e);

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        Clay.ChatLuong(g);
        var le = Clay.S(4);
        var d = Math.Min(Width, Height) - le * 2 - Clay.S(4);
        var r = new RectangleF((Width - d) / 2f, le, d, d);
        var coVien = MauVien.A > 0;
        if (coVien) Clay.VienTron(g, r, MauVien, null);
        if (_hinh == null) return;
        var st = g.Save();
        var cx = r.X + r.Width / 2; var cy = r.Y + r.Height / 2;
        g.TranslateTransform(cx, cy + _dy);
        g.ScaleTransform(_sx, _sy);
        g.TranslateTransform(-cx, -cy);
        Clay.VeHinh(g, r, _hinh, coVien ? 0.62f : 1f);
        g.Restore(st);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { _t?.Stop(); _t?.Dispose(); _t = null; _nen.Dispose(); }
        base.Dispose(disposing);
    }
}

/// <summary>Menu khay theo Clay: nền thẻ sáng, mục được trỏ là viên bo tròn ngọc nhạt.</summary>
internal sealed class ClayMenuRenderer : ToolStripProfessionalRenderer
{
    public ClayMenuRenderer() : base(new MauMenu()) { RoundedEdges = true; }

    protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e)
    {
        if (!e.Item.Selected || !e.Item.Enabled) return;
        Clay.ChatLuong(e.Graphics);
        var r = new RectangleF(Clay.S(4), Clay.S(1), e.Item.Width - Clay.S(8), e.Item.Height - Clay.S(2));
        using var p = Clay.Bo(r, Clay.S(9));
        using var b = new SolidBrush(Clay.NgocSoft);
        e.Graphics.FillPath(b, p);
    }

    protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e)
    {
        e.TextColor = e.Item.Enabled ? (e.Item.Selected ? Clay.NgocInk : Clay.Chu) : Clay.Chu3;
        base.OnRenderItemText(e);
    }

    private sealed class MauMenu : ProfessionalColorTable
    {
        public override Color ToolStripDropDownBackground => Clay.The;
        public override Color ImageMarginGradientBegin => Clay.The;
        public override Color ImageMarginGradientMiddle => Clay.The;
        public override Color ImageMarginGradientEnd => Clay.The;
        public override Color MenuBorder => Clay.Tron(Clay.Lom, Clay.Bong, 0.12f);
        public override Color SeparatorDark => Clay.Lom;
        public override Color SeparatorLight => Clay.BongSang;
        public override Color MenuItemSelected => Clay.NgocSoft;
        public override Color MenuItemBorder => Clay.NgocSoft;
    }
}

/// <summary>Ô nhập Clay: TextBox không viền đặt trong lòng chảo ấn lõm (ClayCard Lom), thân cao ≥ 44 (theo DPI) — vùng bấm đủ,
/// chữ cách mép ngang 14, nằm dưới dải bóng trong (10) của lòng chảo. Đang gõ ⇒ lòng chảo ngả ngọc nhạt (thấy rõ ô đang focus).
/// Bấm vào lòng chảo ngoài chữ cũng vào ô. Dùng chung cho khay và bộ cài. ClayCard luôn chừa lề bóng (VeThe.LeBong, theo DPI) quanh thân
/// như mọi thẻ Clay khác ⇒ <paramref name="le"/> là Margin cộng THÊM ngoài lề đó (thường để trống: lề bóng dưới ~12 đã là khoảng cách dòng).</summary>
internal static class ONhapClay
{
    /// <summary>Chiều cao thân lòng chảo cho một TextBox (đã bỏ viền) — tính theo chiều cao phông (không theo viền / Height hiện tại)
    /// ⇒ gọi trước hay sau <see cref="Boc"/> đều như nhau.</summary>
    public static int Than(TextBox o) => Math.Max(Clay.Si(44), o.Font.Height + Clay.Si(22));

    /// <summary>#425: ô một dòng không viền cao đúng chiều cao phông ⇒ Be Vietnam Pro bị cắt phần dưới (dấu nặng «ạ», chân «g»). Chừa thêm
    /// khoảng dưới (TextBox một dòng vẽ chữ sát mép trên).</summary>
    private static int CaoO(TextBox o) => o.Font.Height + Clay.Si(6);

    /// <summary>Lòng chảo đang bọc từng ô: màn dựng lại thì bọc lại cùng ô đó ⇒ chỉ gắn sự kiện MỘT lần cho mỗi ô, không dồn thêm sau mỗi lần vẽ (#1466).</summary>
    private sealed class DangBoc { public ClayCard? Vo; }
    private static readonly System.Runtime.CompilerServices.ConditionalWeakTable<TextBox, DangBoc> _boc = new();

    private static void GanSuKien(TextBox o, DangBoc b)
    {
        // Màu suy từ (Enabled, Focused) mỗi lần — không phụ thuộc thứ tự Enter/Leave/EnabledChanged.
        // Đang gõ ⇒ ngọc nhạt; bị khoá (đang kiểm mã…) ⇒ sứ, không còn con trỏ gõ chữ; còn lại ⇒ lòng chảo.
        void Ve()
        {
            if (b.Vo is not { IsDisposed: false } vo) return;
            var mau = !o.Enabled ? Clay.The : o.Focused ? Clay.NgocSoft : Clay.Lom;
            vo.Cursor = o.Enabled ? Cursors.IBeam : Cursors.Default;
            if (vo.BackColor != mau) { vo.BackColor = mau; o.BackColor = mau; }
        }
        o.FontChanged += (_, _) => { if (!o.Multiline) o.Height = CaoO(o); };   // đổi phông sau khi bọc vẫn đủ chỗ chân chữ
        o.Enter += (_, _) => Ve();
        o.Leave += (_, _) => Ve();
        o.EnabledChanged += (_, _) => Ve();
    }

    public static ClayCard Boc(TextBox o, int rong, Padding? le = null)
    {
        var lb = VeThe.LeBong;
        o.BorderStyle = BorderStyle.None;
        o.BackColor = Clay.Lom;
        o.Margin = Padding.Empty;
        var ngang = Clay.Si(14);
        o.Width = Math.Max(Clay.Si(40), rong - 2 * ngang);
        if (!o.Multiline)
        {
            o.AutoSize = false;
            o.Height = CaoO(o);
        }
        var than = Than(o);
        var m = le ?? Padding.Empty;
        var vo = new ClayCard
        {
            Lom = true, BoGoc = Clay.S(16), BackColor = Clay.Lom, Cursor = Cursors.IBeam,
            Width = rong + lb.Horizontal, Height = than + lb.Vertical,
            Margin = m,
        };
        o.Location = new Point(lb.Left + ngang, lb.Top + Math.Max(Clay.Si(10), (than - o.Height) / 2));
        vo.Controls.Add(o);
        vo.Click += (_, _) => o.Focus();
        if (_boc.TryGetValue(o, out var b)) b.Vo = vo;
        else { b = new DangBoc { Vo = vo }; _boc.Add(o, b); GanSuKien(o, b); }
        return vo;
    }
}

/// <summary>
/// Phông chữ phong cách E «Ánh kim»: Be Vietnam Pro (chữ thường + đậm) và Be Vietnam Pro ExtraBold (tiêu đề, số to — #417: bộ thương hiệu chốt,
/// Fraunces chỉ cho chữ logo) — OFL, nhúng trong exe
/// (Assets/fonts, LogicalName «font.&lt;tệp&gt;»). Nạp MỘT lần cho cả GDI+ (PrivateFontCollection: DrawString của nút Clay) lẫn GDI
/// (AddFontMemResourceEx: Label / TextRenderer tìm phông theo tên). Thiếu tài nguyên (bộ cài không nhúng) hoặc lỗi ⇒ Segoe UI như trước.
/// Cỡ chữ nhân hệ số để bề ngang dòng chữ xấp xỉ Segoe UI cùng cỡ (đo bằng fontTools trên câu tiếng Việt mẫu) — bố cục, chỗ rớt dòng giữ như cũ.
/// </summary>
internal static class PhongChu
{
    /// <summary>Chữ từ cỡ này trở lên (tiêu đề, số to, chữ cái avatar — mọi kiểu Regular/Bold) dùng Be Vietnam Pro ExtraBold.</summary>
    public const float NguongTieuDe = 15f;
    /// <summary>Kiểu Regular chỉ thành chữ tiêu đề từ cỡ này (tiêu đề to xin Regular); chữ phụ 15–19pt vẫn là Be Vietnam Pro.</summary>
    public const float NguongTieuDeThuong = 20f;
    // HeSoTieuDe: ExtraBold rộng hơn Fraunces ~5% (đo hmtx câu tiếng Việt mẫu) ⇒ 0,90 để bề ngang tiêu đề như bản Fraunces 0,95 — chỗ rớt dòng giữ như cũ
    private const float HeSoThan = 0.92f, HeSoTieuDe = 0.90f;

    private static readonly object _khoa = new();
    private static bool _daNap;
    private static readonly List<PrivateFontCollection> _boPhu = new();   // bộ nạp lại phông tiêu đề — giữ sống cùng _bo
    private static PrivateFontCollection? _bo;   // giữ sống suốt tiến trình (Font tham chiếu FontFamily của nó)
    private static FontFamily? _than, _tieuDe;
    private static FontStyle _kieuTieuDe = FontStyle.Regular;
    private static readonly System.Text.StringBuilder _moTa = new();

    /// <summary>Phông đã nạp (họ · kiểu có) và lỗi nếu có — để công cụ chụp màn ghi log.</summary>
    public static string MoTa { get { Nap(); return _moTa.Length == 0 ? "không nạp phông nào (dùng Segoe UI)" : _moTa.ToString(); } }

    [DllImport("gdi32.dll")]
    private static extern IntPtr AddFontMemResourceEx(IntPtr pbFont, uint cbFont, IntPtr pdv, out uint pcFonts);

    private static void Nap()
    {
        if (Volatile.Read(ref _daNap)) return;
        lock (_khoa)
        {
            if (_daNap) return;
            NapKhoa();
            Volatile.Write(ref _daNap, true);   // chỉ báo «đã nạp» SAU khi _than/_tieuDe/_moTa đã đủ: luồng khác không thấy trạng thái nửa vời
        }
    }

    private static void NapKhoa()
    {
        try
        {
            var bo = new PrivateFontCollection();
            var asm = typeof(PhongChu).Assembly;
            foreach (var tep in new[] { "BeVietnamPro-Regular.ttf", "BeVietnamPro-Bold.ttf", "BeVietnamPro-ExtraBold.ttf" })
            {
                using var st = asm.GetManifestResourceStream("font." + tep);
                if (st == null) continue;
                var data = new byte[st.Length];
                st.ReadExactly(data);
                // vùng nhớ KHÔNG giải phóng: PrivateFontCollection.AddMemoryFont đọc nó suốt đời phông
                var p = Marshal.AllocCoTaskMem(data.Length);
                Marshal.Copy(data, 0, p, data.Length);
                try { bo.AddMemoryFont(p, data.Length); }
                catch (Exception e) { _moTa.Append($"[{tep}: AddMemoryFont lỗi {e.Message}] "); }
                var h = AddFontMemResourceEx(p, (uint)data.Length, IntPtr.Zero, out var soPhong);
                if (h == IntPtr.Zero) _moTa.Append($"[{tep}: AddFontMemResourceEx lỗi] ");
            }
            foreach (var f in bo.Families)
            {
                var co = string.Join("/", new[] { FontStyle.Regular, FontStyle.Bold }.Where(f.IsStyleAvailable));
                _moTa.Append($"«{f.Name}» {co}; ");
                // tệp ExtraBold mang họ «Be Vietnam Pro ExtraBold» (nameID 1) kiểu Regular ⇒ nhận theo chữ «ExtraBold» TRƯỚC khi xét họ chữ thân
                if (f.Name.IndexOf("ExtraBold", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    // lấy kiểu nào họ có (thường là Regular), không bỏ sót họ chỉ có kiểu lạ
                    foreach (var k in new[] { FontStyle.Regular, FontStyle.Bold, FontStyle.Italic, FontStyle.Bold | FontStyle.Italic })
                        if (f.IsStyleAvailable(k)) { _tieuDe = f; _kieuTieuDe = k; break; }
                }
                else if (f.Name.StartsWith("Be Vietnam Pro", StringComparison.OrdinalIgnoreCase) && f.IsStyleAvailable(FontStyle.Regular) && f.IsStyleAvailable(FontStyle.Bold)) _than = f;
            }
            _bo = bo;
            // Nạp phông tiêu đề chập chờn (chup-man: ~1 trong 2 lần chạy GDI+ không liệt kê họ dù AddMemoryFont không lỗi) ⇒ thử lại
            // bằng bộ sưu tập mới + nạp từ tệp tạm; vẫn không được thì ghi log rồi dùng Be Vietnam Pro đậm như trước
            for (int lan = 1; _tieuDe == null && lan <= 3; lan++)
            {
                try
                {
                    var tep = Path.Combine(Path.GetTempPath(), $"AiiGrow-BeVietnamPro-ExtraBold-{lan}.ttf");
                    using (var st = asm.GetManifestResourceStream("font.BeVietnamPro-ExtraBold.ttf"))
                    {
                        if (st == null) break;
                        if (!File.Exists(tep) || new FileInfo(tep).Length != st.Length)
                        {
                            using var o = File.Create(tep);
                            st.CopyTo(o);
                        }
                    }
                    var b2 = new PrivateFontCollection();
                    b2.AddFontFile(tep);
                    _boPhu.Add(b2);
                    foreach (var f in b2.Families)
                    {
                        // b2 chỉ chứa tệp ExtraBold ⇒ họ nào cũng là phông tiêu đề, dù GDI+ báo tên «Be Vietnam Pro ExtraBold» (nameID 1) hay «Be Vietnam Pro» (nameID 16)
                        if (_tieuDe != null) break;
                        foreach (var k in new[] { FontStyle.Regular, FontStyle.Bold, FontStyle.Italic, FontStyle.Bold | FontStyle.Italic })
                            if (f.IsStyleAvailable(k)) { _tieuDe = f; _kieuTieuDe = k; break; }
                    }
                    _moTa.Append($"[ExtraBold: nạp lại lần {lan} {(_tieuDe != null ? "được" : "chưa được")}] ");
                }
                catch (Exception e) { _moTa.Append($"[ExtraBold: nạp lại lần {lan} lỗi {e.Message}] "); }
            }
        }
        catch (Exception e) { Debug.WriteLine(e); _moTa.Append("lỗi nạp: " + e.Message); _than = _tieuDe = null; }
    }

    /// <summary>Phông theo cỡ (pt) và kiểu như <c>new Font("Segoe UI", pt, st)</c>.</summary>
    public static Font Tao(float pt, FontStyle st = FontStyle.Regular)
    {
        Nap();
        try
        {
            // G1: tiêu đề/số to là Be Vietnam Pro ExtraBold DÙ xin kiểu Regular hay Bold (trước chỉ Bold ⇒ tiêu đề Regular rơi về chữ thân/Arial)
            if (_tieuDe != null && ((st & FontStyle.Bold) != 0 ? pt >= NguongTieuDe : pt >= NguongTieuDeThuong))
            {
                var kieu = (st & ~(FontStyle.Bold | FontStyle.Italic)) | _kieuTieuDe;   // tệp đã là ExtraBold 800: xin đúng kiểu GDI+ ghi cho nó, không đậm giả
                if (_tieuDe.IsStyleAvailable(kieu)) return new Font(_tieuDe, pt * HeSoTieuDe, kieu);
            }
            if (_than != null && _than.IsStyleAvailable(st)) return new Font(_than, pt * HeSoThan, st);
        }
        catch (Exception e) { Debug.WriteLine(e); }
        return new Font("Segoe UI", pt, st);
    }
}

/// <summary>
/// Hộp thoại phong cách E thay <c>MessageBox</c> hệ thống (nền trắng, nút xám, icon Windows): nền kem, tiêu đề Be Vietnam Pro ExtraBold, chữ navy,
/// nút vàng kim (chính) / nút nổi kem. Một dòng gọi như MessageBox: <c>HopThoai.Hien(nội dung, tiêu đề, hoi: true)</c> ⇒ Yes/No; không ⇒ OK.
/// </summary>
internal static class HopThoai
{
    public static DialogResult Hien(string noiDung, string tieuDe, bool hoi = false, bool loi = false)
    {
        using var f = new Form
        {
            Text = tieuDe, FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false,
            ShowInTaskbar = true, StartPosition = FormStartPosition.CenterScreen, BackColor = Clay.Nen, ForeColor = Clay.Chu,
            Font = PhongChu.Tao(11f),
        };
        try { f.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { /* không có icon ⇒ icon mặc định */ }
        var le = VeNut.LeBong;
        int lề = Clay.Si(28), rong = Clay.Si(420);
        var tieu = new Label
        {
            Text = tieuDe, AutoSize = false, UseMnemonic = false, BackColor = Color.Transparent, ForeColor = loi ? Clay.Loi : Clay.Chu,
            Font = PhongChu.Tao(16f, FontStyle.Bold), Location = new Point(lề, Clay.Si(24)), Size = new Size(rong, Clay.Si(34)),
            AutoEllipsis = true, TextAlign = ContentAlignment.MiddleLeft,
        };
        var fn = PhongChu.Tao(11f);
        var cao = TextRenderer.MeasureText(noiDung, fn, new Size(rong, 0), TextFormatFlags.WordBreak | TextFormatFlags.NoPadding).Height + Clay.Si(6);
        var nd = new Label
        {
            Text = noiDung, AutoSize = false, UseMnemonic = false, BackColor = Color.Transparent, ForeColor = Clay.Chu2, Font = fn,
            Location = new Point(lề, tieu.Bottom + Clay.Si(8)), Size = new Size(rong, cao),
        };
        int yNut = nd.Bottom + Clay.Si(20) - le.Top;
        ClayButton Nut(string t, bool chinh, int x, DialogResult kq)
        {
            var b = new ClayButton
            {
                Text = t, Size = new Size(Clay.Si(120) + le.Horizontal, Clay.Si(44) + le.Vertical), Font = PhongChu.Tao(11f, FontStyle.Bold),
                BackColor = chinh ? Clay.Ngoc : Clay.The, ForeColor = Clay.Chu, LaChinh = chinh, DialogResult = kq,
                Location = new Point(x - le.Left, yNut),
            };
            return b;
        }
        int xPhai = lề + rong;
        var chinhBtn = Nut(hoi ? "Có" : "Đã hiểu", true, xPhai - Clay.Si(120), hoi ? DialogResult.Yes : DialogResult.OK);
        f.Controls.AddRange(new Control[] { tieu, nd, chinhBtn });
        f.AcceptButton = chinhBtn;
        if (hoi)
        {
            var khong = Nut("Không", false, xPhai - Clay.Si(120) * 2 - Clay.Si(12), DialogResult.No);
            f.Controls.Add(khong);
            f.CancelButton = khong;
        }
        else f.CancelButton = chinhBtn;
        f.ClientSize = new Size(lề * 2 + rong, chinhBtn.Bottom + Clay.Si(24));
        Clay.KhongMnemonic(f);
        return f.ShowDialog();
    }
}
