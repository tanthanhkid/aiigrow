using AiiGrow.Core;
using AiiGrow.Tray;

namespace AiiGrow.ChupMan;

/// <summary>
/// #1415: tên nhiệm vụ dài phải hiện đủ ở danh sách «Nhiệm vụ của con» và cửa sổ nộp bài (4 kiểu nộp), tên ngắn giữ nguyên cỡ. Kiểm trên control thật ở
/// mỗi tỉ lệ (100 / 125 / 150%): chữ đủ chỗ trong nhãn, nhãn không bị khung nào xén, không đè dòng dưới / nút / chip; cửa sổ dài quá màn thì cuộn tới được nút nộp.
/// </summary>
internal static partial class ChupMain
{
    private const string TenDai90 = "Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has";
    private static readonly string TenDinhLien = string.Concat(Enumerable.Repeat("Abcdefghij", 9));
    private const string TenViet2 = "Dọn phòng ngủ, gấp chăn màn rồi quét nhà giúp Ba Mẹ trước giờ ăn tối nhé con";
    private const string TenViet3 = "Đọc truyện «Dế Mèn phiêu lưu ký» rồi kể lại những đoạn con thích nhất cho cả nhà nghe nhé";
    private const string TenNgan = "Tập code Scratch 20 phút";

    private static void Loi1415(string m) { _loi++; Log("LỖI #1415 " + m); }

    private static async Task KiemTenDai1415()
    {
        await Mot("kiem-ten-dai-1415-dong", () => { KiemDong1415(); return Task.CompletedTask; });
        await Mot("kiem-ten-dai-1415-danh-sach", KiemDanhSach1415);
        foreach (var (kieu, bc) in new[] { ("anh", "anh"), ("ghi-am", "ghi_am"), ("viet", "van_ban"), ("xong", "xong") })
        {
            await Mot("kiem-ten-dai-1415-nop-" + kieu, async () =>
            {
                foreach (var (nhan, ten) in new[] { ("lorem", TenDai90), ("lien", TenDinhLien), ("viet2", TenViet2), ("viet3", TenViet3), ("ngan", TenNgan) })
                    await KiemNop1415($"kiem-ten-dai-1415-nop-{kieu}-{nhan}", Viec1415(ten, bc), chup: nhan is "lorem" or "ngan" || kieu == "anh");
            });
        }
        await Mot("kiem-ten-dai-1415-lam-lai", () =>
        {
            var v = Viec1415(TenDai90, "anh");
            v.TrangThai = "can_bo_sung"; v.LamLai = true; v.LoiNhan = "Ảnh hơi tối, con chụp lại giúp Mẹ nhé, nhớ bật đèn và chụp cả góc bàn học";
            return KiemNop1415("kiem-ten-dai-1415-lam-lai", v, chup: true, soAnh: 3);
        });
        // mô tả rất dài ⇒ chắc chắn cao hơn mọi màn: phải cuộn được, nút nộp trong tầm nhìn
        await Mot("kiem-ten-dai-1415-cuon", () =>
        {
            var v = Viec1415(TenDai90, "anh");
            v.MoTa = string.Join(" ", Enumerable.Repeat("Con xếp sách vở gọn gàng, lau bàn sạch sẽ rồi chụp ảnh gửi Ba Mẹ xem.", 40));
            return KiemNop1415("kiem-ten-dai-1415-cuon", v, chup: true, soAnh: 3, phaiCuon: true);
        });
        // cửa sổ đang mở, vừa màn ⇄ nội dung vẽ lại cao quá màn (đổi Ghi âm / Viết, chọn ảnh): thanh cuộn phải hiện ngay, hai lượt liền
        await Mot("kiem-ten-dai-1415-cao-len", async () =>
        {
            var v = Viec1415(TenNgan, "ghi_am");
            using var f = new NopBaiForm(v);
            f.Show();
            await Cho(400);
            var khung = (Panel)Lay(f, "_khung")!;
            for (int i = 0; i < 2; i++)
            {
                v.MoTa = string.Join(" ", Enumerable.Repeat("Con đọc to rõ từng đoạn cho Ba Mẹ nghe nhé.", 80));
                Goi(f, "Ve");
                await Cho(200);
                if (!khung.VerticalScroll.Visible || khung.HorizontalScroll.Visible) Loi1415($"cao-len lượt {i}: cuộn dọc {khung.VerticalScroll.Visible}, ngang {khung.HorizontalScroll.Visible}");
                var nut = TatCa(f).OfType<AiiGrow.ClayUi.ClayButton>().Last(b => b.LaChinh);
                khung.ScrollControlIntoView(nut);
                if (!f.RectangleToScreen(f.ClientRectangle).Contains(nut.RectangleToScreen(nut.ClientRectangle))) Loi1415($"cao-len lượt {i}: không cuộn tới được nút nộp");
                var wa = Screen.FromControl(f).WorkingArea;
                if (f.Top < wa.Top || f.Bottom > wa.Bottom) Loi1415($"cao-len lượt {i}: cửa sổ {f.Bounds} lọt ngoài {wa}");
                Log($"#1415 cao-len lượt {i}: cửa sổ {f.Bounds}, cuộn {khung.VerticalScroll.Visible}");
                v.MoTa = "";
                Goi(f, "Ve");
                await Cho(200);
                var flow = (Control)Lay(f, "Flow")!;
                if (khung.VerticalScroll.Visible || flow.Top != 0 || khung.Height != flow.Height) Loi1415($"cao-len lượt {i}: ngắn lại mà còn cuộn / lệch (Top {flow.Top}, {khung.Height}/{flow.Height})");
            }
        });
        await Mot("kiem-ten-dai-1415-da-nop", async () =>
        {
            using var f = new NopBaiForm(Viec1415(TenDai90, "anh"));
            Goi(f, "VeDaNop", new HvNopKq { TrangThai = "cho_duyet" });
            f.Show();
            await Cho(800);
            Chup(f, "kiem-ten-dai-1415-da-nop");
            KiemNhan1415("da-nop", f, TenDai90);
        });
    }

    private static HvNhiemVu Viec1415(string ten, string bangChung) => new()
    {
        Id = "d1", Ten = ten, Diem = 10, Sao = 10, BangChung = bangChung, TrangThai = "dang_lam", Luot = "l1", Hinh = "cap", Bo = "tu_lap",
    };

    /// <summary>Tên ngắn: DongTenDu giống hệt Dong (mọi control cùng khung); tên dài: Dong giữ cao cũ, DongTenDu cao lên.</summary>
    private static void KiemDong1415()
    {
        // thẻ hẹp: tên phải vừa một dòng cả khi trừ nút + chip (tên không vừa thì Dong() vốn đã cắt «…», DongTenDu xuống dòng là đúng)
        foreach (var (rong, tenNgan) in new[] { (UI.Px(560), "Dọn phòng"), (UI.Px(700), TenNgan) })
        {
            Control[] Phai() => new Control[] { KhoiApp.NutGon(AppConView.NutKhoe, true, "camera", 40, 10.5f), KhoiApp.ChipSao("+10 sao") };
            using var cu = KhoiApp.Dong(rong, "tick", tenNgan, "Chưa làm", null, Phai());
            using var moi = KhoiApp.DongTenDu(rong, "tick", tenNgan, "Chưa làm", null, Phai());
            string Khung(Control c) => string.Join("|", TatCa(c).Prepend(c).Select(x => $"{x.GetType().Name}{x.Bounds}"));
            cu.PerformLayout(); moi.PerformLayout();
            if (Khung(cu) != Khung(moi)) Loi1415($"rộng {rong}: tên ngắn đổi bố cục\n  cũ  {Khung(cu)}\n  mới {Khung(moi)}");
            using var cuDai = KhoiApp.Dong(rong, "tick", TenDai90, "Chưa làm", null, Phai());
            using var moiDai = KhoiApp.DongTenDu(rong, "tick", TenDai90, "Chưa làm", null, Phai());
            if (cuDai.Height != cu.Height) Loi1415($"rộng {rong}: Dong() (quà / ví) đổi chiều cao {cu.Height} → {cuDai.Height}");
            Log($"#1415 rộng {rong}: tên ngắn cao {moi.Height} (cũ {cu.Height}), tên 90 ký tự cao {moiDai.Height}");
            if (moiDai.Height <= cu.Height) Loi1415($"rộng {rong}: tên 90 ký tự mà thẻ không cao lên ({moiDai.Height})");
        }
    }

    private static async Task KiemDanhSach1415()
    {
        var f = new AppForm();
        DatTruong(f, "_dangTai", true);
        var tq = TongQuan();
        var ds = new[] { TenNgan, TenDai90, TenDinhLien, TenViet2, TenViet3 };
        tq.NhiemVu = ds.Select((t, i) => { var v = Viec1415(t, i == 3 ? "ghi_am" : "anh"); v.Id = "d" + i; return v; }).ToList();
        var lai = Viec1415(TenDai90 + ".", "anh");
        lai.Id = "d9"; lai.TrangThai = "can_bo_sung"; lai.LamLai = true; lai.LoiNhan = "Ảnh hơi tối, con chụp lại giúp Mẹ nhé";
        tq.NhiemVu.Insert(0, lai);
        DatTruong(f, "_tq", tq);
        DatTruong(f, "_ch", CuaHang());
        DatTruong(f, "_tin", Tin());
        DatTruong(f, "_viQua", ViQuaMau());
        DatCuaSo(f, new Size(UI.Px(1000), UI.Px(960)), laClient: true);
        f.Apply(TrangThai(), DateTimeOffset.Now, KetNoiView.Chon(true, TrangThai()));
        try
        {
            f.ShowFront(MucApp.NhiemVu);
            await Cho(1500);
            Chup(f, "kiem-ten-dai-1415-danh-sach");
            foreach (var t in ds.Append(lai.Ten)) KiemNhan1415("danh-sach", f, t, trongMan: false);
        }
        finally { f.Dispose(); }
    }

    private static async Task KiemNop1415(string ten, HvNhiemVu v, bool chup, int soAnh = 0, bool phaiCuon = false)
    {
        using var f = new NopBaiForm(v);
        if (soAnh > 0)
        {
            using var bmp = new Bitmap(320, 240);
            using (var g = Graphics.FromImage(bmp)) g.Clear(Color.SteelBlue);
            using var ms = new MemoryStream();
            bmp.Save(ms, System.Drawing.Imaging.ImageFormat.Jpeg);
            for (int i = 0; i < soAnh; i++) ((List<byte[]>)Lay(f, "_anh")!).Add(ms.ToArray());
            Goi(f, "Ve");
        }
        f.Show();   // CenterScreen như máy thật
        await Cho(chup ? 800 : 300);
        if (chup) Chup(f, ten);
        KiemNhan1415(ten, f, v.Ten);
        KiemNhan1415(ten, f, (string)Goi(f, "GoiY")!);
        if (v.LoiNhan is { Length: > 0 } loi) KiemNhan1415(ten, f, "Ba Mẹ nhắn: «" + loi + "»");
        var wa = Screen.FromControl(f).WorkingArea;
        if (f.Top < wa.Top || f.Bottom > wa.Bottom) Loi1415($"{ten}: cửa sổ {f.Bounds} lọt ngoài vùng làm việc {wa}");
        var khung = (Panel)Lay(f, "_khung")!;
        if (khung.HorizontalScroll.Visible) Loi1415($"{ten}: có thanh cuộn ngang");
        if (phaiCuon && !khung.VerticalScroll.Visible) Loi1415($"{ten}: cao quá màn mà không cuộn được");
        if (khung.AutoScrollPosition.Y != 0) Loi1415($"{ten}: mở ra đã cuộn xuống {-khung.AutoScrollPosition.Y}px, che mất tên việc");
        var nut = TatCa(f).OfType<AiiGrow.ClayUi.ClayButton>().Last(b => b.LaChinh);
        if (khung.VerticalScroll.Visible) khung.ScrollControlIntoView(nut);
        await Cho(100);
        var rn = nut.RectangleToScreen(nut.ClientRectangle);
        if (!f.RectangleToScreen(f.ClientRectangle).Contains(rn)) Loi1415($"{ten}: nút «{nut.Text}» {rn} không nằm trọn trong cửa sổ");
        if (phaiCuon && chup)
        {
            Chup(f, ten + "-cuoi");
            Goi(f, "Bao", "Con chụp hoặc chọn ít nhất một ảnh rồi gửi nhé.", true);
            var m = (Label)Lay(f, "_msg")!;
            if (!f.RectangleToScreen(f.ClientRectangle).Contains(m.RectangleToScreen(m.ClientRectangle))) Loi1415($"{ten}: câu báo dưới nút nộp không thấy được");
            // nộp xong nội dung ngắn lại ⇒ hết cuộn, nội dung về đầu
            Goi(f, "VeDaNop", new HvNopKq { TrangThai = "cho_duyet" });
            await Cho(300);
            var flow = (Control)Lay(f, "Flow")!;
            if (khung.AutoScroll || flow.Top != 0 || khung.Height != flow.Height) Loi1415($"{ten}: nộp xong vẫn cuộn / lệch (AutoScroll {khung.AutoScroll}, Top {flow.Top}, cao {khung.Height}/{flow.Height})");
            Chup(f, ten + "-da-nop");
        }
        Log($"#1415 {ten}: cửa sổ {f.Width}x{f.Height}, cuộn {khung.VerticalScroll.Visible}");
    }

    /// <summary>Nhãn mang đúng chữ <paramref name="chu"/>: đủ chỗ cho mọi dòng, không «…», không bị khung cha xén, không đè control anh em.</summary>
    private static void KiemNhan1415(string noi, Form f, string chu, bool trongMan = true)
    {
        var ds = TatCa(f).OfType<Label>().Where(l => l.Text == chu).ToList();
        if (ds.Count == 0) { Loi1415($"{noi}: không thấy nhãn «{chu}»"); return; }
        foreach (var l in ds)
        {
            var can = TextRenderer.MeasureText(chu, l.Font, new Size(l.Width, int.MaxValue), TextFormatFlags.WordBreak | TextFormatFlags.TextBoxControl | TextFormatFlags.NoPrefix);
            if (can.Height > l.Height + 1 || can.Width > l.Width + 1) Loi1415($"{noi}: «{chu}» cần {can}, nhãn chỉ {l.Size}");
            var r = l.RectangleToScreen(l.ClientRectangle);
            for (var c = l.Parent; c != null; c = c.Parent)
            {
                if (c is ScrollableControl { AutoScroll: true }) break;   // phần khuất cuộn tới được
                if (!trongMan && c is Form) break;
                var k = c.RectangleToScreen(c.ClientRectangle);
                if (!k.Contains(r)) { Loi1415($"{noi}: «{chu}» {r} bị {c.GetType().Name} {k} xén"); break; }
            }
            foreach (Control a in l.Parent!.Controls)
                if (!ReferenceEquals(a, l) && a.Visible && a.Bounds.IntersectsWith(l.Bounds)) Loi1415($"{noi}: «{chu}» đè {a.GetType().Name} «{a.Text}»");
        }
    }
}
