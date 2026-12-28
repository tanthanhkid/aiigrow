using AiiGrow.ClayUi;
using AiiGrow.Core;
using AiiGrow.Tray;

namespace AiiGrow.ChupMan;

/// <summary>#1466: mọi màn của mục «Kế hoạch» trên control thật (dữ liệu mẫu, không gọi dịch vụ, nháp ghi vào thư mục tạm); 5 mục thanh bên không đè nhau
/// ở mỗi tỉ lệ, cả khi cửa sổ thấp; nút gửi mờ khi chưa có việc / chưa có hình; chưa tới ngày thì không có nút «Khoe Ba Mẹ».</summary>
internal static partial class ChupMain
{
    private const string Nay1466 = "2026-12-26";

    private static void Loi1466(string m) { _loi++; Log("LỖI #1466 " + m); }

    private static HvViecKh Viec1466(string id, string ten, int soLan, string cach, Action<HvViecKh>? sua = null)
    {
        var v = new HvViecKh { Id = id, Ten = ten, SoLan = soLan, Cach = cach, TaskId = "t-" + id };
        sua?.Invoke(v);
        return v;
    }

    private static HvKeHoach Kh1466(string id, string trangThai, string tu, string den, Action<HvKeHoach> sua, params HvViecKh[] viec)
    {
        var k = new HvKeHoach
        {
            Id = id, Loai = "tuan", TuNgay = tu, DenNgay = den, TrangThai = trangThai, Ban = 1, HomNay = Nay1466, Viec = viec.ToList(), TongLan = viec.Where(v => !v.BaMeBo).Sum(v => v.SoLan),
            Han = new DateTimeOffset(DateTime.Parse(den, System.Globalization.CultureInfo.InvariantCulture).AddDays(1), TimeSpan.FromHours(7)),
            GuiLuc = new DateTimeOffset(2026, 12, 26, 19, 30, 0, TimeSpan.FromHours(7)),
        };
        sua(k);
        return k;
    }

    private static HvDsKeHoach DsKeHoach1466() => new()
    {
        Moc = KhNgay.MocTu(Nay1466),
        Ds = new()
        {
            Kh1466("dang-lam", "dang_lam", "2026-12-21", "2026-12-27", k => { k.DaDuyet = true; k.ConNgay = 2; k.DaLam = 3; k.SaoDuoc = 20; k.SaoToiDa = 45; },
                Viec1466("a", "Tưới cây", 3, "anh", v => { v.Sao = 5; v.DaLam = 2; v.GuiDuoc = true; v.TinhTrang = "con_lan"; }),
                Viec1466("b", "Tập đàn 15 phút", 1, "ghi_am", v => { v.Sao = 10; v.GuiDuoc = true; v.TinhTrang = "lam_lai"; v.LamLai = new HvLamLaiKh { Luot = "l1", LoiNhan = "Con đàn chậm hơn chút nhé" }; }),
                Viec1466("c", "Vẽ một bức tranh", 1, "anh", v => { v.Sao = 10; v.TinhTrang = "cho_duyet"; v.LuotCho.Add("l2"); }),
                Viec1466("d", "Đọc sách", 1, "van_ban", v => { v.Sao = 10; v.DaLam = 1; v.SaoDuoc = 10; v.TinhTrang = "xong"; })),
            Kh1466("cho-duyet", "cho_duyet", "2026-12-28", "2027-01-03", k => { k.SuaDuoc = true; k.BatDauSau = 2; },
                Viec1466("e", "Gấp quần áo", 3, "anh"), Viec1466("f", "Tập đàn 15 phút", 2, "ghi_am")),
            Kh1466("nho-sua", "can_sua", "2027-01-04", "2027-01-10", k => { k.SuaDuoc = true; k.BatDauSau = 9; k.LoiNhan = "Con giảm còn 2 lần nhé"; k.NguoiXuLy = "Mẹ Lan"; k.XuLyLuc = k.GuiLuc!.Value.AddMinutes(12); },
                Viec1466("g", "Dọn tủ đồ chơi", 3, "anh", v => v.CanSua = true), Viec1466("h", "Đi bơi", 1, "anh")),
            Kh1466("da-duyet", "da_duyet", "2026-12-28", "2027-01-03", k => { k.DaDuyet = true; k.BatDauSau = 2; k.SaoToiDa = 15; },
                Viec1466("i", "Tưới cây", 3, "anh", v => { v.Sao = 5; v.TinhTrang = "chua_toi_ngay"; }), Viec1466("j", "Vẽ một bức tranh", 1, "anh", v => v.BaMeBo = true)),
            Kh1466("het-han", "het_han", "2026-12-14", "2026-12-20", k => { k.DaDuyet = true; k.DaLam = 3; k.SaoDuoc = 35; k.SaoToiDa = 45; },
                Viec1466("k", "Tưới cây", 3, "anh", v => { v.Sao = 10; v.DaLam = 2; v.SaoDuoc = 20; v.SoLanLo = 1; }), Viec1466("l", "Tập đàn 15 phút", 1, "ghi_am", v => { v.Sao = 15; v.DaLam = 1; v.SaoDuoc = 15; })),
        },
    };

    private static async Task ManKh1466(string ten, string tepNhap, Action<AppForm> dat, Action<AppForm>? kiem = null, bool coDuLieu = true, TrayState? s = null, Size? co = null)
    {
        var f = new AppForm();
        try
        {
            s ??= TrangThai();
            DatTruong(f, "_dangTai", true);   // không gọi dịch vụ
            DatTruong(f, "_khDangTai", true);
            DatTruong(f, "_kho", new KhKhoNhap(tepNhap));
            DatTruong(f, "_coMicro", (Func<bool>)(() => true));   // máy CI không có micro
            DatTruong(f, "_tq", TongQuan());
            DatTruong(f, "_ch", CuaHang());
            DatTruong(f, "_tin", Tin());
            f.TinMoi = 2;
            if (co is Size c) { f.MinimumSize = Size.Empty; DatCuaSo(f, c, laClient: false); }
            else DatCuaSo(f, new Size(UI.Px(1000), UI.Px(820)), laClient: true);
            f.Apply(s, DateTimeOffset.Now, KetNoiView.Chon(true, s));
            if (coDuLieu) DatTruong(f, "_khDl", DsKeHoach1466());
            f.ShowFront(MucApp.KeHoach);
            dat(f);
            await Cho(1200);
            Chup(f, ten);
            KiemThanhBen1466(ten, f);
            kiem?.Invoke(f);
        }
        finally { f.Dispose(); }
    }

    private static void Sang1466(AppForm f, ManKh man, string? mo = null)
    {
        DatTruong(f, "_khMo", mo);
        Goi(f, "SangKh", man, true);
    }

    private static HvKeHoach Tim1466(AppForm f, string id) => ((HvDsKeHoach)Lay(f, "_khDl")!).Ds.First(k => k.Id == id);
    private static List<string> Nut1466(AppForm f) => TatCa((Control)Lay(f, "_content")!).OfType<ClayButton>().Where(b => b.Enabled).Select(b => b.Text).ToList();

    /// <summary>5 mục đúng thứ tự, không đè nhau, không đè chân thanh bên; thiếu chỗ thì thanh bên phải cuộn được.</summary>
    private static void KiemThanhBen1466(string ten, AppForm f)
    {
        var nav = (Dictionary<MucApp, ClayButton>)Lay(f, "_nav")!;
        var thuTu = new[] { MucApp.HomNay, MucApp.NhiemVu, MucApp.KeHoach, MucApp.PhanQua, MucApp.TinNhan };
        if (nav.Count != thuTu.Length) Loi1466($"{ten}: thanh bên có {nav.Count} mục");
        for (int i = 1; i < thuTu.Length; i++)
            if (nav[thuTu[i]].Top < nav[thuTu[i - 1]].Bottom) Loi1466($"{ten}: «{nav[thuTu[i]].Text}» đè «{nav[thuTu[i - 1]].Text}»");
        var khung = (ScrollableControl)nav[MucApp.TinNhan].Parent!;
        if (nav[MucApp.TinNhan].Bottom > khung.ClientSize.Height && !khung.VerticalScroll.Visible) Loi1466($"{ten}: «Tin nhắn» lọt dưới thanh bên ({nav[MucApp.TinNhan].Bottom}/{khung.ClientSize.Height}) mà không cuộn được");
        // chữ trong vùng chính không rộng quá thẻ
        var noi = (FlowLayoutPanel)Lay(f, "_content")!;
        if (noi.HorizontalScroll.Visible) Loi1466($"{ten}: có thanh cuộn ngang");
    }

    private static async Task ChupKeHoach1466()
    {
        var goc = Path.Combine(Path.GetTempPath(), "aiigrow-chup-ke-hoach-" + Guid.NewGuid().ToString("N"));
        string trong = Path.Combine(goc, "trong"), coNhap = Path.Combine(goc, "co-nhap");
        var moc = KhNgay.MocTu(Nay1466);
        var nhap = KhNhapView.Moi("khoa-mau", "tuan", moc);
        nhap = KhNhapView.Them(KhNhapView.Them(nhap, "Tưới cây", 3, "anh"), "Tập đàn 15 phút", 2, "ghi_am");
        try
        {
            new KhKhoNhap(coNhap).Ghi("", KhKhoNhap.Moi, nhap);
            await Mot("app-ke-hoach", () => ManKh1466("app-ke-hoach", coNhap, _ => { }));
            await Mot("app-ke-hoach-thap", () => ManKh1466("app-ke-hoach-thap", trong, _ => { }, co: new Size(Math.Min(UI.Px(1000), _man.Width), Math.Min(UI.Px(680), _man.Height - 48))));
            await Mot("app-ke-hoach-trong", () => ManKh1466("app-ke-hoach-trong", trong, f => { DatTruong(f, "_khDl", new HvDsKeHoach { Moc = moc }); Sang1466(f, ManKh.Ds); }));
            await Mot("app-ke-hoach-mat-mang", () => ManKh1466("app-ke-hoach-mat-mang", coNhap, f => { DatTruong(f, "_khLoi", "Chưa có mạng"); Sang1466(f, ManKh.Ds); }, f =>
            {
                if (!Nut1466(f).Contains("Lập tiếp")) Loi1466("mất mạng: không lập tiếp được bản nháp");
            }, coDuLieu: false, s: TrangThai(s => { s.Offline = true; s.OfflineSince = DateTimeOffset.Now.AddMinutes(-5); })));
            await Mot("app-ke-hoach-lap-moi", () => ManKh1466("app-ke-hoach-lap-moi", trong, f => Goi(f, "LapKeHoach", "ngay"), f =>
            {
                if (Nut1466(f).Any(t => t.StartsWith("Gửi Ba Mẹ duyệt", StringComparison.Ordinal))) Loi1466("chưa có việc mà nút gửi vẫn bấm được");
            }));
            await Mot("app-ke-hoach-lap", () => ManKh1466("app-ke-hoach-lap", coNhap, f => Goi(f, "LapKeHoach", new object?[] { null }), f =>
            {
                if (!Nut1466(f).Contains("Gửi Ba Mẹ duyệt · 2 việc")) Loi1466("có 2 việc mà không gửi được");
            }));
            await Mot("app-ke-hoach-them-viec", () => ManKh1466("app-ke-hoach-them-viec", coNhap, f => { Goi(f, "LapKeHoach", new object?[] { null }); Goi(f, "MoViecKh", new object?[] { null }); }, f =>
            {
                if (Nut1466(f).Contains("Thêm vào kế hoạch")) Loi1466("chưa có tên việc mà vẫn thêm được");
                ((TextBox)Lay(f, "_vTen")!).Text = "Tưới cây";
                if (!Nut1466(f).Contains("Thêm vào kế hoạch")) Loi1466("có tên việc mà không thêm được");
                if (!Nut1466(f).Contains("Thu tiếng")) Loi1466("có micro mà không chọn được «Thu tiếng»");
                DatTruong(f, "_coMicro", (Func<bool>)(() => false));
                Goi(f, "MoViecKh", new object?[] { null });
                if (Nut1466(f).Contains("Thu tiếng")) Loi1466("không có micro mà vẫn chọn được «Thu tiếng»");
            }));
            await Mot("app-ke-hoach-lich", () => ManKh1466("app-ke-hoach-lich", trong, f =>
            {
                Goi(f, "LapKeHoach", "ngay");
                DatTruong(f, "_lichNgay", "2027-01-02");
                DatTruong(f, "_lichThang", "2027-01-02");
                Sang1466(f, ManKh.Lich);
            }));
            await Mot("app-ke-hoach-sua", () => ManKh1466("app-ke-hoach-sua", trong, f => Goi(f, "SuaKeHoach", Tim1466(f, "nho-sua"))));
            foreach (var (id, coKhoe) in new[] { ("dang-lam", true), ("cho-duyet", false), ("nho-sua", false), ("da-duyet", false), ("het-han", false) })
                await Mot("app-ke-hoach-" + id, () => ManKh1466("app-ke-hoach-" + id, trong, f => Sang1466(f, ManKh.Xem, id), f =>
                {
                    if (Nut1466(f).Contains(AppConView.NutKhoe) != coKhoe) Loi1466($"{id}: nút «{AppConView.NutKhoe}» {(coKhoe ? "thiếu" : "không được có")}");
                }));
            await Mot("app-ke-hoach-da-lap", () => ManKh1466("app-ke-hoach-da-lap", trong, f => Sang1466(f, ManKh.DaLap)));
            await Mot("hop-ke-hoach-xoa", () => ManHop("hop-ke-hoach-xoa", () => HoiKeHoach.Dung("Con xóa kế hoạch này nhé?", "Tuần trước · 14/12 – 20/12",
                "Xóa rồi thì không chọn lại được. 35 sao con đã được vẫn còn.", ("Giữ lại", true, false), ("Xóa kế hoạch", false, true))));
            await Mot("khoe-chua-co-hinh", () => ManHop("khoe-chua-co-hinh", () =>
            {
                var f = new NopBaiForm(LamKeHoach.ThanhNhiemVu(Viec1466("a", "Tưới cây", 3, "anh", v => v.Sao = 5), "l1"), keHoach: true);
                var gui = TatCa(f).OfType<ClayButton>().Last(b => b.LaChinh);
                if (gui.Text != AppConView.NutGui || gui.Enabled) Loi1466($"chưa có hình: nút «{gui.Text}» phải mờ");
                return f;
            }));
        }
        finally { try { Directory.Delete(goc, true); } catch { } }
    }
}
