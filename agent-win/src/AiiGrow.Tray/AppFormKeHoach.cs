using AiiGrow.ClayUi;
using AiiGrow.Core;

namespace AiiGrow.Tray;

/// <summary>#1466 mục «Kế hoạch»: danh sách · lập / sửa · thêm việc · lịch · một kế hoạch · «Kế hoạch đã lập».</summary>
internal enum ManKh { Ds, Lap, Viec, Lich, Xem, DaLap }

/// <summary>#1466 mục «Kế hoạch» của app Con (Bàn them-alcuwext, them-hmo0fwow, them-6f5vknw8, them-sbozouc6, them-kbi97ahc, them-1eibkovg, them-llcayqim, them-kdjg1jdm):
/// con tự lập 1 ngày / 1 tuần / 1 tháng, gửi Ba Mẹ duyệt, khoe từng việc, chọn lại, xoá. Luật + câu chữ ở Core (KeHoachCon, LamKeHoach), máy chủ quyết trạng thái và quyền gửi.
/// Mỗi lần con đổi là ghi bản nháp xuống máy (tách theo bé) ⇒ mất mạng, đóng app, đổi bé đều không mất.</summary>
internal sealed partial class AppForm
{
    private ManKh _khMan = ManKh.Ds;
    private HvDsKeHoach? _khDl;
    /// <summary>Lần tải kế hoạch gần nhất lỗi (null = tải được / chưa tải).</summary>
    private string? _khLoi;
    private string? _khMo;            // id kế hoạch đang xem
    private bool _khTuDaLap;          // mở từ «Kế hoạch đã lập» ⇒ lùi về đó
    private string? _khBao;           // vì sao máy đưa con về kế hoạch này thay vì gửi

    // ---- đang lập / đang sửa
    private KhNhap? _nhap;
    private HvKeHoach? _khSua;        // kế hoạch có sẵn đang sửa (null = lập mới)
    private string? _nhapBao;
    private bool _khGui;              // đang gửi kế hoạch ⇒ khoá mọi chỗ sửa
    private readonly KhKhoNhap _kho = new(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AiiGrow", "ke-hoach-nhap"));

    // ---- thêm / sửa một việc
    private readonly TextBox _vTen = new() { Font = UI.F(12.5f), MaxLength = KhNhapView.TenToiDa, ForeColor = UI.Ink, PlaceholderText = "Gõ việc con muốn làm…", AccessibleName = "Con muốn làm gì?" };
    private string? _vK;              // khoá việc đang sửa (null = thêm mới)
    private int _vSo = 1;
    private string _vCach = "anh";
    private string? _vCachVon;        // cách khoe lúc mở việc ra sửa (null = thêm mới)
    private Func<bool> _coMicro = GhiAm.CoMicro;
    private Button? _vNut;
    private string _lichNgay = "";    // ngày đang chọn trên lịch
    private string _lichThang = "";   // một ngày thuộc tháng đang hiện

    // ---- khoe
    /// <summary>Việc → lượt đã bấm gửi mà chưa rõ máy chủ nhận chưa (kèm số lần đã làm, đã bị từ chối chưa lúc đó) ⇒ lần sau gửi lại ĐÚNG lượt này, không xin lượt mới.</summary>
    private readonly Dictionary<string, (string Luot, int DaLam, bool TuChoi)> _khLuot = new();
    /// <summary>Việc vừa xếp hàng chờ mạng, trạng thái dịch vụ (3 giây một lần) chưa kịp báo.</summary>
    private readonly Dictionary<string, DateTimeOffset> _vuaChoMang = new();
    private readonly HashSet<string> _daBiet = new();   // bài bị từ chối con đã bấm «Con biết rồi»

    private readonly System.Windows.Forms.Timer _khHen = new() { Interval = 300_000 };
    private bool _khDangTai, _khTaiLai;
    private int _khDoi;               // tăng mỗi khi màn nhận kế hoạch mới từ lần gửi / xoá ⇒ lượt tải cũ hơn về sau thì bỏ

    private string KhCon => _s.BeId ?? "";
    private string KhoaKho => _khSua?.Id ?? KhKhoNhap.Moi;
    private bool DangNhapKh => _khMan is ManKh.Lap or ManKh.Viec or ManKh.Lich;
    private KhMoc KhMocNay => _khDl?.Moc ?? KhNgay.MocTu(DateTime.Now.ToString("yyyy-MM-dd"));   // chưa tải được lần nào (mất mạng) ⇒ tạm theo ngày của máy để con vẫn lập được
    private HvKeHoach? KhDangMo => _khMan == ManKh.Xem ? _khDl?.Ds.FirstOrDefault(k => k.Id == _khMo) : null;
    private bool ChoMang(string? viec) => viec != null && (_s.ViecChoMang.Contains(viec) || (_vuaChoMang.TryGetValue(viec, out var luc) && DateTimeOffset.Now - luc < TimeSpan.FromSeconds(10)));
    private string DauChoMang() => string.Join(",", _s.ViecChoMang.Concat(_vuaChoMang.Keys.Where(ChoMang)).Distinct());

    /// <summary>Đang gõ / đang chọn thì dữ liệu tải nền không dựng lại màn (không ngắt bộ gõ tiếng Việt).</summary>
    private string DauKeHoach() => _muc != MucApp.KeHoach ? "" : ThayDoi.Bam(_khMan.ToString(), _khMo, _khLoi, _khDl);

    private void DatLaiKeHoach()
    {
        (_khMan, _khDl, _khLoi, _khMo, _khBao, _nhap, _khSua, _nhapBao) = (ManKh.Ds, null, null, null, null, null, null, null);
        _khLuot.Clear(); _vuaChoMang.Clear();
        _khDoi++;
    }

    // =========================================================== tải

    private async Task TaiKeHoachAsync()
    {
        if (_khDangTai) { _khTaiLai = true; return; }
        _khDangTai = true;
        try
        {
            var (con, doi) = (_s.BeId, _khDoi);
            var r = await HvApi.GoiAsync("GET", "ke-hoach", null, con);
            if (IsDisposed) return;
            if (con != _s.BeId || doi != _khDoi) { _khTaiLai = true; return; }   // vừa đổi bé, hoặc vừa gửi / xoá xong trong lúc tải: bản này đã cũ
            var d = r.Ok ? HocVienView.Parse<HvDsKeHoach>(r.Data) : null;
            if (d != null && DungMoc(d.Moc)) DatKeHoach(d);
            else _khLoi = r.Loi ?? "Chưa tải được kế hoạch. Con thử lại nhé.";
            if (_muc == MucApp.KeHoach && !DangNhapKh && DauDuLieu() != _dauDaVe) RenderMuot();
        }
        finally
        {
            _khDangTai = false;
            if (!IsDisposed)
            {
                HenTaiKeHoach();
                if (_khTaiLai) { _khTaiLai = false; _ = TaiKeHoachAsync(); }
            }
        }
    }

    private static bool DungMoc(KhMoc m) => KhNgay.LaNgay(m.HomNay) && KhNgay.LaNgay(m.NgayMai) && new[] { m.TuanNay, m.TuanToi, m.ThangNay, m.ThangToi }.All(DungKhoang);
    private static bool DungKhoang(KhKhoang k) => KhNgay.LaNgay(k.TuNgay) && KhNgay.LaNgay(k.DenNgay);

    private void DatKeHoach(HvDsKeHoach d)
    {
        _khLoi = null;
        d.Ds = d.Ds.Where(DungKhoang).ToList();
        foreach (var k in d.Ds) k.HomNay = d.Moc.HomNay;
        _khDl = d;
        // lượt «chưa rõ» mà máy chủ cho thấy đã nhận (đang chờ xem, đã duyệt, Ba Mẹ trả lại) ⇒ lần khoe sau là lượt mới
        foreach (var v in d.Ds.SelectMany(k => k.Viec))
            if (v.TaskId != null && _khLuot.TryGetValue(v.TaskId, out var l) && (v.LuotCho.Contains(l.Luot) || v.LamLai?.Luot == l.Luot || v.DaLam != l.DaLam || (v.TuChoi != null) != l.TuChoi))
                _khLuot.Remove(v.TaskId);
        if (_nhap is { } n && !_khGui && !(n.Ban > 0) && KhNhapView.ChuanKhoang(n, d.Moc) is var m && !ReferenceEquals(m, n))
        {
            _nhapBao = "Đã sang ngày mới, ngày con chọn trước đó đã qua. Con xem lại ngày rồi gửi nhé.";
            LuuNhap(m);
            if (_muc == MucApp.KeHoach && _khMan == ManKh.Lap) RenderMuot();
        }
    }

    /// <summary>Kế hoạch vừa nhận từ một lần gửi ⇒ vào danh sách ngay, không chờ tải lại.</summary>
    private void NhanKeHoach(HvKeHoach kh)
    {
        _khDl ??= new HvDsKeHoach { Moc = KhMocNay };
        kh.HomNay = _khDl.Moc.HomNay;
        var i = _khDl.Ds.FindIndex(x => x.Id == kh.Id);
        if (i >= 0) _khDl.Ds[i] = kh; else _khDl.Ds.Add(kh);
        _khDoi++;
    }

    /// <summary>Hẹn tải lại: qua 0 giờ ngày đầu / hết ngày cuối thì trạng thái tự đổi; đang chờ Ba Mẹ trả lời thì hỏi thường xuyên hơn.</summary>
    private void HenTaiKeHoach()
    {
        _khHen.Stop();
        if (_muc != MucApp.KeHoach) return;
        var cho = LamKeHoach.ChoTaiLai(_khDl?.Ds ?? new(), KhDangMo, DateTimeOffset.Now);
        _khHen.Interval = (int)Math.Clamp(cho.TotalMilliseconds, 1_000, 300_000);
        _khHen.Start();
    }

    private async Task DenHenKeHoach()
    {
        if (_muc != MucApp.KeHoach || _dangTai) return;
        if (Visible && WindowState != FormWindowState.Minimized) await TaiKeHoachAsync(); else HenTaiKeHoach();
    }

    // =========================================================== chuyển màn

    private void SangKh(ManKh man, bool xoaCau = true)
    {
        _khMan = man;
        if (xoaCau) Say("", false);
        using (GiuAnhCu(this)) Render();
        HenTaiKeHoach();
    }

    private void XemKeHoach(HvKeHoach kh, bool tuDaLap = false)
    {
        if (kh.TrangThai == "nhap") { SuaKeHoach(kh); return; }
        (_khMo, _khBao, _khTuDaLap) = (kh.Id, null, tuDaLap);
        SangKh(ManKh.Xem);
        _ = TaiKeHoachAsync();
    }

    private static string KhoaMoi() => Guid.NewGuid().ToString("N");

    /// <summary>Lập mới; đang có bản nháp thì lập tiếp bản đó (bấm loại khác ⇒ đổi khoảng, giữ các việc).</summary>
    private void LapKeHoach(string? loai)
    {
        if (_khGui) return;
        var moc = KhMocNay;
        var cu = _kho.Doc(KhCon, KhKhoNhap.Moi);
        (_khSua, _nhapBao) = (null, null);
        var n = cu == null ? KhNhapView.Moi(KhoaMoi(), loai ?? KhNgay.LoaiTuan, moc) : loai == null ? cu : KhNhapView.DoiLoai(cu, loai, moc);
        _nhap = KhNhapView.ChuanKhoang(n, moc);
        if (!ReferenceEquals(_nhap, n)) _nhapBao = "Đã sang ngày mới, ngày con chọn trước đó đã qua. Con xem lại ngày rồi gửi nhé.";
        SangKh(ManKh.Lap);
    }

    private void SuaKeHoach(HvKeHoach kh)
    {
        if (_khGui) return;
        var (n, mat) = KhNhapView.MoLai(_kho.Doc(KhCon, kh.Id), kh);
        (_khSua, _nhap, _nhapBao) = (kh, kh.Ban > 0 ? n : KhNhapView.ChuanKhoang(n, KhMocNay), mat ? KhGui.CauBao("ban_moi") : null);
        SangKh(ManKh.Lap);
    }

    /// <summary>«Chọn lại» kế hoạch cũ: các việc cũ vào bản lập mới, con chọn ngày rồi gửi. Máy chỉ giữ một bản đang lập ⇒ có bản khác thì hỏi trước.</summary>
    private void ChonLaiKeHoach(HvKeHoach kh)
    {
        if (_khGui) return;
        var cu = _kho.Doc(KhCon, KhKhoNhap.Moi);
        if (cu is { Viec.Count: > 0 })
        {
            if (cu.ChonLaiTu == kh.Id) { LapKeHoach(null); return; }
            var chon = HoiKeHoach.Hoi(this, "Con đang lập dở một kế hoạch khác", null, $"Chọn lại {KhNgay.Tieu(kh)} rồi sửa hoặc gửi thì bản đang lập dở sẽ mất.",
                ("Lập tiếp bản đang dở", true, false), ("Chọn lại kế hoạch này", false, false), ("Thôi", false, false));
            if (IsDisposed || _khGui) return;
            if (chon == 0) { LapKeHoach(null); return; }
            if (chon != 1) return;
        }
        (_khSua, _nhap, _nhapBao) = (null, KhNhapView.ChonLai(kh, KhoaMoi(), KhMocNay, _coMicro()), null);
        SangKh(ManKh.Lap);   // chưa ghi đè bản nháp cũ: chỉ khi con sửa hoặc gửi
    }

    private async Task XoaKeHoachAsync(HvKeHoach kh)
    {
        if (_busy || _khGui) return;
        if (HoiKeHoach.Hoi(this, "Con xóa kế hoạch này nhé?", KhNgay.Tieu(kh), LamKeHoach.CauXoa(kh), ("Giữ lại", true, false), ("Xóa kế hoạch", false, true)) != 1 || IsDisposed) return;
        var con = _s.BeId;
        _busy = true;
        var r = await HvApi.GoiAsync("POST", $"ke-hoach/{Uri.EscapeDataString(kh.Id)}/xoa", null, con);
        _busy = false;
        if (IsDisposed || con != _s.BeId) return;
        if (!r.Ok && r.Ma != "khong_thay")   // không thấy = máy khác đã xoá trước
        {
            Say(r.MatMang ? "Chưa xóa được vì mất mạng. Có mạng con bấm lại nhé." : r.Loi ?? "Chưa xóa được. Con thử lại nhé.", true);
            return;
        }
        _kho.Ghi(KhCon, kh.Id, null);
        _khDl?.Ds.RemoveAll(x => x.Id == kh.Id);
        _khDoi++;
        if (_muc == MucApp.KeHoach && !DangNhapKh) SangKh(_khMan != ManKh.Xem ? _khMan : _khTuDaLap ? ManKh.DaLap : ManKh.Ds);
        Say("Đã xóa kế hoạch.", false);
        _ = TaiKeHoachAsync();
    }

    // =========================================================== nháp + gửi

    private void LuuNhap(KhNhap n)
    {
        _nhap = n;
        if (!_kho.Ghi(KhCon, KhoaKho, n)) Say("Máy chưa lưu được bản nháp. Con đừng tắt AiiGrow trước khi gửi nhé.", true);
    }

    private void DoiNhap(KhNhap n)
    {
        if (_khGui) return;
        _nhapBao = null;
        Say("", false);
        LuuNhap(n);
        Render();
    }

    private async Task GuiKeHoachAsync()
    {
        if (_khGui || _nhap is not { } dau || KhNhapView.Giu(dau.Viec).Count == 0) return;
        var (con, beKho, khoa) = (_s.BeId, KhCon, KhoaKho);
        var n = KhNhapView.GhiLanGui(dau);
        if (_khSua != null) n = n with { TrangThai = _khSua.TrangThai };
        _nhapBao = null;
        Say("", false);
        _khGui = true;
        KhKetQuaGui kq;
        try
        {
            LuuNhap(n);   // lưu TRƯỚC khi gọi: mất phản hồi rồi tắt máy vẫn gửi lại đúng kế hoạch này
            Render();
            kq = await KhGui.Gui((m, d, t) => HvApi.GoiAsync(m, d, t, con), n);
        }
        finally { _khGui = false; }

        if (kq.KeHoach is { } kh)
        {
            // cả khi app vừa đóng / đổi bé: bản nháp của đúng bé đó phải dọn, không để gửi lại lần nữa
            _kho.Ghi(beKho, khoa, kq.LapLai ? KhNhapView.ThanhMoi(n, KhoaMoi()) : null);
            if (kq.Giu != null) _kho.Ghi(beKho, kh.Id, kq.Giu);
        }
        if (IsDisposed || con != _s.BeId) return;
        if (kq.KeHoach is not { } moi || !DungKhoang(moi))
        {
            var loi = kq.Loi;
            if (_muc == MucApp.KeHoach) Render();
            Say(loi is { MatMang: true } ? KhGui.MatMang : loi?.Loi ?? "Chưa gửi được. Con thử lại nhé.", true);
            if (loi?.Ma == "khoang_da_qua") _ = TaiKeHoachAsync();   // màn mở từ hôm trước: lấy lại «hôm nay» của máy chủ
            return;
        }
        NhanKeHoach(moi);
        var bao = KhGui.CauBao(kq.Bao);
        (_nhap, _khSua) = (null, null);
        if (_khMan == ManKh.Lap)
        {
            (_khMo, _khBao, _khTuDaLap) = (moi.Id, bao, false);
            if (_muc == MucApp.KeHoach) SangKh(ManKh.Xem); else _khMan = ManKh.Xem;
        }
        else if (_muc == MucApp.KeHoach)   // con đã sang màn khác lúc đang gửi ⇒ không giật con về
        {
            Render();
            Say(bao ?? "Đã gửi Ba Mẹ.", bao != null);
        }
        _ = TaiKeHoachAsync();
    }

    // =========================================================== khoe một việc

    private async Task KhoeViecAsync(HvViecKh v, Button b)
    {
        if (_busy || v.TaskId is not { Length: > 0 } viec) return;
        var con = _s.BeId;
        string luot;
        if (v.LamLai is { Luot.Length: > 0 } lai) luot = lai.Luot;
        else if (_khLuot.TryGetValue(viec, out var cu)) luot = cu.Luot;
        else
        {
            _busy = true;
            b.Enabled = false;
            var r = await HvApi.GoiAsync("POST", $"nhiem-vu/{Uri.EscapeDataString(viec)}/bat-dau", null, con);
            _busy = false;
            if (IsDisposed || con != _s.BeId) return;
            if (!b.IsDisposed) b.Enabled = true;
            var kq = r.Ok ? HocVienView.Parse<HvBatDauKq>(r.Data) : null;
            if (kq is not { Luot.Length: > 0 })
            {
                Say(r.MatMang ? "Mất mạng rồi. Có mạng con khoe Ba Mẹ nhé." : r.Loi ?? "Chưa mở được. Con thử lại nhé.", true);
                _ = TaiKeHoachAsync();
                return;
            }
            luot = kq.Luot;
        }
        Say("", false);
        using var f = new NopBaiForm(LamKeHoach.ThanhNhiemVu(v, luot), NoHienTai() > 0, keHoach: true, con: con);
        f.ShowDialog(this);
        if (IsDisposed || con != _s.BeId) return;
        if (f.ChuaRo) _khLuot[viec] = (luot, v.DaLam, v.TuChoi != null);
        else if (f.Ket != null || f.LyDoDong != null) _khLuot.Remove(viec);
        if (f.Ket?.TrangThai == "cho_mang") _vuaChoMang[viec] = DateTimeOffset.Now;
        if (_muc == MucApp.KeHoach && f.Ket != null) Render();
        if (f.LyDoDong != null) Say(f.LyDoDong, true);
        else if (f.Ket != null) Say(f.Ket.TrangThai == "cho_mang" ? LamKeHoach.ChoMang : LamKeHoach.DaGuiBai, false);
        await TaiKeHoachAsync();
    }

    // =========================================================== vẽ

    private void RenderKeHoach()
    {
        _vNut = null;
        _sub.Text = "";
        if (!_s.Paired && _khDl == null) { _title.Text = "Kế hoạch"; _content.Controls.Add(T("Máy chưa ghép với Ba Mẹ nên chưa lập kế hoạch được.", 12.5f, false, UI.Muted)); return; }
        if (DangNhapKh && _nhap == null) _khMan = ManKh.Ds;
        if (_khMan == ManKh.Xem && KhDangMo == null) _khMan = ManKh.Ds;   // máy khác vừa xoá
        switch (_khMan)
        {
            case ManKh.Lap: VeLapKh(_nhap!); break;
            case ManKh.Viec: VeViecKh(_nhap!); break;
            case ManKh.Lich: VeLichKh(); break;
            case ManKh.Xem: VeXemKh(KhDangMo!); break;
            case ManKh.DaLap: VeDaLapKh(); break;
            default: VeDsKh(); break;
        }
    }

    private static Button NutKh(string chu, bool chinh, int rong, string? icon, Action bam, bool bat = true)
    {
        var b = KhoiCon.Nut(chu, chinh, rong, icon, 46, 12f);
        b.Enabled = bat;
        b.Click += (_, _) => bam();
        return b;
    }
    private static Button NutNhoKh(string chu, bool chinh, string? icon, Action bam, string? nhanDoc = null, bool bat = true)
    {
        var b = KhoiApp.NutGon(chu, chinh, icon, 40, 10.5f);
        b.Enabled = bat;
        if (nhanDoc != null) b.AccessibleName = nhanDoc;
        b.Click += (_, _) => bam();
        return b;
    }
    private void LuiKh(string chu, Action bam) => _content.Controls.Add(KhoiCon.LienKet("‹ " + chu, null, bam, 11.5f));

    private Label CauNho(string chu, Color? mau = null)
    {
        var l = T(chu, 11f, false, mau ?? Clay.Chu2);
        l.Margin = new Padding(Px(4), Px(4), 0, Px(8));
        return l;
    }

    /// <summary>Thẻ báo màu cam: mất mạng, vì sao chưa gửi được…</summary>
    private void TheBao(string chu, string? nut = null, Action? bam = null, string? tieu = null)
    {
        var c = TheDay();
        c.BackColor = Clay.CanhSoft;
        var r = Trong(_cw);
        if (tieu != null) c.Controls.Add(T(tieu, 12.5f, true, Clay.Canh, r));
        c.Controls.Add(T(chu, 11.5f, tieu == null, Clay.Canh, r));
        if (nut != null && bam != null) c.Controls.Add(NutKh(nut, false, Math.Min(r, Px(240)), null, bam));
        _content.Controls.Add(c);
    }

    private ClayFlow TheNavy()
    {
        var c = TheDay();
        c.BackColor = Clay.Chu;
        return c;
    }

    /// <summary>Hàng hai đầu: chữ bên trái, chip / nút bên phải.</summary>
    private TableLayoutPanel HaiDau(int r, Control trai, Control phai)
    {
        var bang = new TableLayoutPanel { ColumnCount = 2, RowCount = 1, MinimumSize = new Size(r, 0), MaximumSize = new Size(r, 0), AutoSize = true, BackColor = Color.Transparent, Margin = new Padding(0, 0, 0, Px(6)) };
        bang.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        bang.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        bang.Controls.Add(trai, 0, 0);
        phai.Anchor = AnchorStyles.Top | AnchorStyles.Right;
        bang.Controls.Add(phai, 1, 0);
        return bang;
    }

    /// <summary>Bài khoe lúc mất mạng mà sau đó máy chủ không nhận: nói vì sao, giữ tới khi con bấm «Con biết rồi».</summary>
    private void TheBaiBiBo(HvKeHoach? kh)
    {
        foreach (var x in _s.XinBo)
        {
            if (x.Loai != LoaiXin.NopBai || x.Kieu != LoaiXin.KieuKeHoach || (x.BeId != null && x.BeId != _s.BeId) || _daBiet.Contains(x.Ma)) continue;
            if (kh != null && !kh.Viec.Any(v => v.TaskId == x.Muc)) continue;
            var ma = x.Ma;
            TheBao(XinBoView.Cau(x), "Con biết rồi", () => { _daBiet.Add(ma); Render(); }, XinBoView.TieuBai);
        }
    }

    private bool KhMatMang => _kn.Loai == KetNoi.MatKetNoi;
    private bool _khVeMatMang;        // màn lập đang hiện thẻ «Mất mạng» hay không
    /// <summary>Trạng thái khay đổi (phút chơi, sao, kết nối…) lúc con đang lập: không dựng lại màn (ngắt bộ gõ tiếng Việt), trừ khi thẻ «Mất mạng» của màn lập phải đổi.</summary>
    private bool KhHoanVe => _muc == MucApp.KeHoach && DangNhapKh && (_khMan != ManKh.Lap || _khVeMatMang == KhMatMang);

    // ---------------------------------------------------------------- danh sách

    private void VeDsKh()
    {
        _title.Text = "Kế hoạch";
        if (KhMatMang) TheBao("Mất mạng rồi. Con vẫn lập được, có mạng thì gửi nhé.");
        TheBaiBiBo(null);
        var r = Trong(_cw);
        var lap = TheNavy();
        lap.Controls.Add(T("Lập kế hoạch mới", 15f, true, Clay.NenSang, r));
        lap.Controls.Add(T("Con muốn lập cho bao lâu?", 11.5f, false, Clay.NenSang, r));
        var hang = HangNgang();
        var rn = (r - Px(16)) / 3;
        foreach (var l in KhNgay.DsLoai)
        {
            var loai = l;
            var b = NutKh(KhNgay.TenLoai(l), true, rn, null, () => LapKeHoach(loai), !_khGui);
            b.AccessibleName = "Lập kế hoạch " + KhNgay.TenLoai(l);
            b.Margin = new Padding(0, 0, l == KhNgay.LoaiThang ? 0 : Px(8), Px(6));
            hang.Controls.Add(b);
        }
        lap.Controls.Add(hang);
        _content.Controls.Add(lap);

        var nhap = _kho.Doc(KhCon, KhKhoNhap.Moi) is { Viec.Count: > 0 } n ? n : null;
        if (nhap != null)
        {
            var c = TheDay(vang: true);
            var nut = HangNgang();
            nut.Controls.Add(NutNhoKh("Bỏ bản nháp", false, null, BoNhap, bat: !_khGui));
            nut.Controls.Add(NutNhoKh("Lập tiếp", true, "but", () => LapKeHoach(null), bat: !_khGui));
            var cot = KhoiCon.Cot();
            var rc = Math.Max(Px(160), r - nut.PreferredSize.Width - Px(12));
            cot.Controls.Add(T("Con đang lập dở", 13f, true, UI.Ink, rc));
            cot.Controls.Add(T($"Kế hoạch {KhNgay.TenLoai(nhap.Loai)} · {nhap.Viec.Count} việc · chưa gửi Ba Mẹ", 10.5f, false, Clay.Chu2, rc));
            c.Controls.Add(HaiDau(r, cot, nut));
            _content.Controls.Add(c);
        }

        if (_khDl == null)
        {
            if (_khLoi == null) _content.Controls.Add(CauNho("Đang tải kế hoạch…"));
            else if (!KhMatMang) TheBao(_khLoi, "Tải lại", () => { _khLoi = null; Render(); _ = TaiKeHoachAsync(); });
            else _content.Controls.Add(CauNho("Có mạng thì con thấy các kế hoạch đã gửi."));
            return;
        }
        var dangLam = LamKeHoach.DangLam(_khDl.Ds);
        var sapToi = LamKeHoach.SapToi(_khDl.Ds);
        if (dangLam.Count > 0) _content.Controls.Add(KhoiApp.NhanMuc("Đang làm", _cw));
        foreach (var kh in dangLam) _content.Controls.Add(TheKh(kh, r));
        if (sapToi.Count > 0) _content.Controls.Add(KhoiApp.NhanMuc("Sắp tới", _cw));
        foreach (var kh in sapToi) _content.Controls.Add(TheKh(kh, r));
        if (dangLam.Count == 0 && sapToi.Count == 0 && nhap == null)
        {
            var c = TheDay();
            c.Controls.Add(KhoiCon.RobNoi("so-tay", _khDl.Ds.Count > 0 ? "Con chưa có kế hoạch mới" : "Con chưa có kế hoạch nào",
                "Con chọn 1 ngày, 1 tuần hoặc 1 tháng ở trên, ghi việc muốn làm rồi gửi Ba Mẹ duyệt nhé.", r));
            _content.Controls.Add(c);
        }
        var daLap = KhoiApp.Dong(_cw, "lich", "Kế hoạch đã lập", "Chọn lại để làm tiếp, hoặc xóa đi", null, NutNhoKh("Xem", false, null, () => SangKh(ManKh.DaLap), "Xem kế hoạch đã lập"));
        BamCaDong(daLap, () => SangKh(ManKh.DaLap));
        _content.Controls.Add(daLap);
    }

    private static ChipClay ChipKh(HvKeHoach kh)
    {
        var chu = LamKeHoach.Nhan(kh);
        return kh.TrangThai switch
        {
            "cho_duyet" => KhoiApp.ChipCho(chu),
            "can_sua" or "het_han" => new ChipClay(chu, Clay.LoiSoft, Clay.Loi),
            _ => new ChipClay(chu, Clay.NgocSoft, Clay.NgocInk),
        };
    }

    private Control TheKh(HvKeHoach kh, int r)
    {
        var (ten, phu) = (KhNgay.Tieu(kh), LamKeHoach.Phu(kh));
        void Mo() => XemKeHoach(kh);
        var nut = NutNhoKh(kh.TrangThai == "nhap" ? "Lập tiếp" : "Xem", kh.TrangThai is "dang_lam" or "can_sua", null, Mo, $"Xem {ten}. {phu}");
        if (kh.TrangThai != "dang_lam")
        {
            var dong = KhoiApp.DongTenDu(_cw, "lich", ten, phu, kh.TrangThai == "can_sua" ? Clay.Canh : null, ChipKh(kh), nut);
            BamCaDong(dong, Mo);
            return dong;
        }
        var the = TheDay();
        var phai = HangNgang();
        var chip = ChipKh(kh);
        chip.Margin = new Padding(0, Px(9), 0, 0);
        phai.Controls.Add(chip); phai.Controls.Add(nut);
        var cot = KhoiCon.Cot();
        var rc = Math.Max(Px(160), r - phai.PreferredSize.Width - Px(12));
        var a = T(ten, 13f, true, UI.Ink, rc); a.Margin = new Padding(0, Px(2), 0, Px(2));
        var b = T(phu, 10.5f, false, UI.Muted, rc); b.Margin = Padding.Empty;
        cot.Controls.Add(a); cot.Controls.Add(b);
        the.Controls.Add(HaiDau(r, cot, phai));
        the.Controls.Add(new ThanhTienDo { Width = r, TiLe = kh.TongLan > 0 ? (double)kh.DaLam / kh.TongLan : 0, Margin = new Padding(0, 0, 0, Px(8)) });
        BamCaDong(the, Mo);
        return the;
    }

    private void BoNhap()
    {
        if (_khGui || HoiKeHoach.Hoi(this, "Bỏ kế hoạch đang lập dở?", null, "Các việc con đã ghi trong bản nháp sẽ mất.", ("Giữ lại", true, false), ("Bỏ", false, true)) != 1 || IsDisposed || _khGui) return;
        if (!_kho.Ghi(KhCon, KhKhoNhap.Moi, null)) { Say("Chưa bỏ được bản nháp. Con thử lại nhé.", true); return; }
        _nhap = null;
        Render();
    }

    // ---------------------------------------------------------------- lập / sửa

    private static string IconCach(string cach) => cach switch { "ghi_am" => "tai", "van_ban" => "but", _ => "camera" };

    private void VeLapKh(KhNhap n)
    {
        _khVeMatMang = KhMatMang;
        var daGui = n.Ban > 0;   // sửa bản đã gửi: ngày giữ nguyên, việc có nhãn, bỏ rồi lấy lại được
        IReadOnlyList<HvViecKh> cu = daGui && _khSua != null ? _khSua.Viec : Array.Empty<HvViecKh>();
        var moc = KhMocNay;
        var khoang = KhNgay.KhoangCua(n.Loai, n.Ngay);
        var mo = !_khGui;
        _title.Text = daGui ? "Sửa kế hoạch" : "Lập kế hoạch";
        LuiKh("Kế hoạch", () => { if (_khSua is { Ban: > 0 } k && !_khGui) XemKeHoach(k); else SangKh(ManKh.Ds); });
        if (KhMatMang) TheBao("Mất mạng rồi. Con vẫn lập được, có mạng thì gửi nhé.");
        if (_nhapBao != null) TheBao(_nhapBao);

        if (daGui && _khSua != null) _content.Controls.Add(KhoiApp.NhanMuc($"{KhNgay.Tieu(_khSua)} · {KhNgay.CauHan(khoang)}", _cw));
        else
        {
            HangChon(KhNgay.DsLoai.Select(l => (l, KhNgay.TenLoai(l), l == n.Loai)).ToList(), 44, mo, l => DoiNhap(KhNhapView.DoiLoai(n, l, moc)));
            _content.Controls.Add(KhoiApp.NhanMuc($"{KhNgay.CauHoi(n.Loai)}   {KhNgay.CauHan(khoang)}", _cw));
            var nhanh = KhNgay.ChonNhanh(n.Loai, moc);
            var ds = nhanh.Select(x => (x.Ngay, $"{x.Chu}\n{x.Phu}", KhNgay.CungKhoang(n.Loai, x.Ngay, n.Ngay))).ToList();
            var coNhanh = ds.Any(x => x.Item3);
            if (n.Loai == KhNgay.LoaiNgay) ds.Add(("lich", "Ngày khác\n" + (coNhanh ? "Xem lịch" : KhNgay.ThuNgay(n.Ngay)), !coNhanh));
            HangChon(ds, 60, mo, g =>
            {
                if (g != "lich") { DoiNhap(n with { Ngay = g }); return; }
                (_lichNgay, _lichThang) = (n.Ngay, n.Ngay);
                SangKh(ManKh.Lich);
            }, "lich");
        }

        var giu = KhNhapView.Giu(n.Viec);
        foreach (var v in giu)
        {
            var truoc = daGui ? cu.FirstOrDefault(x => x.Id == v.Id) : null;
            var phai = new List<Control>();
            if (daGui && KhNhapView.ChuNhan(KhNhapView.NhanViec(v, cu)) is { } nhan) phai.Add(new ChipClay(nhan, Clay.NgocSoft, Clay.NgocInk));
            phai.Add(NutNhoKh("Sửa", false, null, () => MoViecKh(v), "Sửa " + v.Ten, mo));
            phai.Add(NutNhoKh("×", false, null, () => DoiNhap(KhNhapView.Bo(n, v.K)), "Bỏ " + v.Ten, mo));
            _content.Controls.Add(KhoiApp.DongTenDu(_cw, IconCach(v.Cach), v.Ten, KhNhapView.PhuViec(v, truoc), null, phai.ToArray()));
            if (truoc is { CanSua: true } && _khSua != null) LoiNhoSua(_khSua);
        }
        foreach (var v in n.Viec.Where(v => v.Bo))
            _content.Controls.Add(KhoiApp.DongTenDu(_cw, "x", v.Ten, "Con đã bỏ", null, NutNhoKh("Lấy lại", false, "tro_lai", () => DoiNhap(KhNhapView.LayLai(n, v.K)), "Lấy lại " + v.Ten, mo)));

        if (giu.Count >= KhNhapView.ViecToiDa) _content.Controls.Add(CauNho($"Một kế hoạch nhiều nhất {KhNhapView.ViecToiDa} việc."));
        else _content.Controls.Add(NutKh("Thêm việc", false, _cw, "cong", () => MoViecKh(null), mo));

        var chuaDoi = daGui && !KhNhapView.CoDoi(n.Viec, cu);
        var tren = giu.Count == 0 ? "Con thêm ít nhất một việc rồi gửi nhé." : !daGui ? null : chuaDoi ? "Con chưa đổi gì so với bản đã gửi." : "Ba Mẹ sẽ thấy con đã sửa những gì.";
        if (tren != null) _content.Controls.Add(CauNho(tren));
        var chuNut = (daGui ? "Gửi lại cho Ba Mẹ" : "Gửi Ba Mẹ duyệt") + (giu.Count > 0 ? $" · {giu.Count} việc" : "");
        var gui = KhoiCon.Nut(_khGui ? "Đang gửi…" : chuNut, true, _cw, "gui", 50, 13f);
        gui.Enabled = mo && giu.Count > 0 && !chuaDoi;
        gui.Click += async (_, _) => await GuiKeHoachAsync();
        _content.Controls.Add(gui);
        if (!daGui) _content.Controls.Add(CauNho("Ba Mẹ sẽ chọn số sao cho từng việc."));
    }

    /// <summary>Hàng ô chọn một (loại kế hoạch, tuần nào, cách khoe). <paramref name="moRieng"/>: ô luôn mở màn khác nên đang chọn vẫn bấm được.</summary>
    private void HangChon(IReadOnlyList<(string Gia, string Chu, bool Chon)> ds, int cao, bool bat, Action<string> chon, string? moRieng = null)
    {
        var hang = HangNgang();
        hang.Margin = new Padding(0, 0, 0, Px(8));
        var rong = (_cw - Px(8) * (ds.Count - 1)) / ds.Count;
        for (var i = 0; i < ds.Count; i++)
        {
            var (gia, chu, dang) = ds[i];
            var b = KhoiCon.Nut(chu, dang, rong, null, cao, 11.5f);
            b.Enabled = bat;
            b.AccessibleRole = AccessibleRole.RadioButton;
            b.AccessibleName = chu.Replace("\n", ", ") + (dang ? ", đang chọn" : "");
            b.Margin = new Padding(0, 0, i < ds.Count - 1 ? Px(8) : 0, 0);
            b.Click += (_, _) => { if (!dang || gia == moRieng) chon(gia); };
            hang.Controls.Add(b);
        }
        _content.Controls.Add(hang);
    }

    private void LoiNhoSua(HvKeHoach kh)
    {
        if (string.IsNullOrWhiteSpace(kh.LoiNhan)) return;
        TheLoi("«" + kh.LoiNhan.Trim() + "»", LamKeHoach.AiNhoSua(kh));
    }

    private void TheLoi(string chu, string? ai)
    {
        var c = KhoiApp.The(_cw - Px(24));
        c.BackColor = Clay.CanhSoft;
        c.Margin = new Padding(Px(24), 0, 0, Px(8));
        var r = Trong(_cw - Px(24));
        if (!string.IsNullOrEmpty(ai)) c.Controls.Add(T(ai, 10f, true, Clay.Canh, r));
        c.Controls.Add(T(chu, 11.5f, false, Clay.Chu2, r));
        _content.Controls.Add(c);
    }

    // ---------------------------------------------------------------- thêm / sửa việc

    private void MoViecKh(KhViecNhap? v)
    {
        if (_khGui) return;
        (_vK, _vSo, _vCach, _vCachVon) = (v?.K, v?.SoLan ?? 1, v?.Cach ?? "anh", v?.Cach);
        _vTen.Text = v?.Ten ?? "";
        SangKh(ManKh.Viec);
        if (_vTen.Parent != null && ContainsFocus) _vTen.Focus();
    }

    private void VeViecKh(KhNhap n)
    {
        _title.Text = _vK == null ? "Thêm việc" : "Sửa việc";
        LuiKh("Quay lại", () => SangKh(ManKh.Lap));
        var khoang = KhNgay.KhoangCua(n.Loai, n.Ngay);
        _content.Controls.Add(KhoiCon.Chips(_cw, new ChipClay($"Kế hoạch {KhNgay.TenLoai(n.Loai)}", Clay.NgocSoft, Clay.NgocInk)));
        _content.Controls.Add(KhoiApp.NhanMuc("Con muốn làm gì?", _cw));
        _content.Controls.Add(ONhapClay.Boc(_vTen, _cw - VeThe.LeBong.Horizontal, new Padding(0, 0, 0, Px(4))));
        var coMicro = _coMicro();   // cắm / rút tai nghe giữa chừng ⇒ lần vẽ sau theo đúng máy
        var goi = new List<Control>();
        foreach (var (chu, ten, cach) in KhNhapView.GoiY(n.Loai, coMicro))
        {
            var b = NutNhoKh(chu, false, IconCach(cach), () => { _vTen.Text = ten; _vCach = cach; Render(); }, "Gợi ý: " + ten);
            b.Margin = new Padding(0, 0, Px(6), Px(4));
            goi.Add(b);
        }
        _content.Controls.Add(KhoiCon.Chips(_cw, goi.ToArray()));

        _content.Controls.Add(KhoiApp.NhanMuc("Làm mấy lần?", _cw));
        var hang = HangNgang();
        var so = T($"{_vSo} lần", 16f, true, UI.Ink, Px(140));
        so.AutoSize = false;
        so.Size = new Size(Px(120), Clay.Si(44));
        so.TextAlign = ContentAlignment.MiddleCenter;
        Button? bot = null, them = null;
        void DoiSo(int d)
        {
            _vSo = Math.Clamp(_vSo + d, 1, KhNhapView.SoLanToiDa);
            so.Text = $"{_vSo} lần";
            CapNhatSoLan();
        }
        void CapNhatSoLan() { if (bot != null) bot.Enabled = _vSo > 1; if (them != null) them.Enabled = _vSo < KhNhapView.SoLanToiDa; }
        bot = NutNhoKh("−", false, null, () => DoiSo(-1), "Bớt một lần");
        them = NutNhoKh("+", false, null, () => DoiSo(1), "Thêm một lần");
        bot.Margin = Padding.Empty;
        CapNhatSoLan();
        hang.Controls.Add(bot); hang.Controls.Add(so); hang.Controls.Add(them);
        _content.Controls.Add(hang);
        _content.Controls.Add(CauNho(KhNgay.CauLamLuc(khoang)));

        _content.Controls.Add(KhoiApp.NhanMuc("Con khoe với Ba Mẹ bằng cách nào?", _cw));
        HangChon(KhNhapView.CachChon(coMicro, _vCachVon).Select(c => (c.Gia, c.Chu, c.Gia == _vCach)).ToList(), 46, true, c => { _vCach = c; Render(); });
        _vNut = NutKh(_vK == null ? "Thêm vào kế hoạch" : "Lưu việc này", true, _cw, "tick", XongViecKh, KhNhapView.GonTen(_vTen.Text).Length > 0);
        _content.Controls.Add(_vNut);
    }

    private void XongViecKh()
    {
        var ten = KhNhapView.GonTen(_vTen.Text);
        if (ten.Length == 0 || _nhap is not { } n || _khGui || _khMan != ManKh.Viec) return;
        _khMan = ManKh.Lap;
        DoiNhap(_vK == null ? KhNhapView.Them(n, ten, _vSo, _vCach) : KhNhapView.Sua(n, _vK, ten, _vSo, _vCach));
    }

    // ---------------------------------------------------------------- lịch «Ngày khác»

    private void VeLichKh()
    {
        _title.Text = "Chọn ngày";
        LuiKh("Quay lại", () => SangKh(ManKh.Lap));
        var nay = KhMocNay.HomNay;
        var r = Trong(_cw);
        var the = TheDay();
        var dau = HangNgang();
        var truoc = KhNgay.ThangKe(_lichThang, -1, nay);
        var sau = KhNgay.ThangKe(_lichThang, 1, nay);
        var bt = NutNhoKh("‹", false, null, () => { _lichThang = truoc!; Render(); }, "Tháng trước", truoc != null);
        bt.Margin = Padding.Empty;
        var tenThang = T(KhNgay.TenThang(_lichThang), 13f, true, UI.Ink, Px(260));
        tenThang.AutoSize = false;
        tenThang.Size = new Size(Px(220), Clay.Si(40));
        tenThang.TextAlign = ContentAlignment.MiddleCenter;
        dau.Controls.Add(bt); dau.Controls.Add(tenThang);
        dau.Controls.Add(NutNhoKh("›", false, null, () => { _lichThang = sau!; Render(); }, "Tháng sau", sau != null));
        the.Controls.Add(dau);
        var o = r / 7;
        var hang = HangNgang();
        foreach (var c in KhNgay.CotLich)
        {
            var l = T(c, 10f, true, UI.Muted, o);
            l.AutoSize = false; l.Size = new Size(o, Px(26)); l.TextAlign = ContentAlignment.MiddleCenter; l.Margin = Padding.Empty;
            hang.Controls.Add(l);
        }
        the.Controls.Add(hang);
        foreach (var tuan in KhNgay.OLich(_lichThang).Chunk(7))
        {
            var h = HangNgang();
            foreach (var d in tuan)
            {
                if (d == null) { h.Controls.Add(new Panel { Size = new Size(o, 1), Margin = Padding.Empty, BackColor = Color.Transparent }); continue; }
                var b = KhoiCon.Nut(KhNgay.SoNgay(d).ToString(), d == _lichNgay, o, null, 40, 11f);
                b.Margin = Padding.Empty;
                b.Enabled = KhNgay.ChonDuoc(d, nay);
                b.AccessibleName = KhNgay.ThuNgay(d) + (d == _lichNgay ? ", đang chọn" : "");
                b.Click += (_, _) => { _lichNgay = d; Render(); };
                h.Controls.Add(b);
            }
            the.Controls.Add(h);
        }
        _content.Controls.Add(the);
        _content.Controls.Add(NutKh("Chọn " + KhNgay.ThuNgay(_lichNgay), true, _cw, "lich", () =>
        {
            if (_nhap is not { } n) return;
            _khMan = ManKh.Lap;
            DoiNhap(n with { Ngay = _lichNgay });
        }, KhNgay.ChonDuoc(_lichNgay, nay)));
        _content.Controls.Add(CauNho("Hạn của kế hoạch là hết ngày con chọn."));
    }

    // ---------------------------------------------------------------- một kế hoạch

    private void VeXemKh(HvKeHoach kh)
    {
        LuiKh(_khTuDaLap ? "Kế hoạch đã lập" : "Kế hoạch", () => SangKh(_khTuDaLap ? ManKh.DaLap : ManKh.Ds));
        if (KhMatMang) TheBao(kh.DaDuyet ? "Mất mạng rồi. Có mạng thì con thấy phần mới nhất." : "Mất mạng rồi. Có mạng thì con thấy trả lời của Ba Mẹ.");
        TheBaiBiBo(kh);
        if (_khBao != null) TheBao(_khBao);
        if (kh.DaDuyet || kh.TrangThai == "het_han") VeKhDaDuyet(kh); else VeKhChoDuyet(kh);
    }

    private void VeKhChoDuyet(HvKeHoach kh)
    {
        var (tieu, rob, noi) = LamKeHoach.Dau(kh);
        _title.Text = tieu;
        var cho = kh.TrangThai == "cho_duyet";
        _content.Controls.Add(KhoiCon.RobNoi(rob, noi, null, _cw));
        _content.Controls.Add(HaiDau(_cw, KhoiApp.NhanMuc(KhNgay.Tieu(kh), _cw - Px(220)), ChipKh(kh)));
        foreach (var v in kh.Viec)
        {
            var phai = KhNhapView.ChuNhan(v.Nhan) is { } nhan ? new Control[] { new ChipClay(nhan, Clay.NgocSoft, Clay.NgocInk) } : Array.Empty<Control>();
            _content.Controls.Add(KhoiApp.DongTenDu(_cw, IconCach(v.Cach), v.Ten, KhNhapView.PhuViec(v), null, phai));
            if (v.CanSua) LoiNhoSua(kh);
        }
        if (cho && kh.Ban > 1 && KhNgay.LucNha(kh.GuiLuc, kh) is { Length: > 0 } luc) _content.Controls.Add(CauNho($"Con sửa lúc {luc}. Ba Mẹ sẽ duyệt bản mới này."));
        _content.Controls.Add(CauNho(cho ? "Ba Mẹ chưa duyệt thì con vẫn sửa được." : "Sửa xong, con gửi lại để Ba Mẹ duyệt."));
        var sua = NutKh("Sửa kế hoạch", !cho, cho ? (_cw - Px(8)) / 2 : _cw, "but", () => SuaKeHoach(kh), kh.SuaDuoc && !_khGui);
        if (!cho) { _content.Controls.Add(sua); return; }
        var hang = HangNgang();
        sua.Margin = new Padding(0, 0, Px(8), Px(6));
        hang.Controls.Add(sua);
        hang.Controls.Add(NutKh("Về Kế hoạch", true, (_cw - Px(8)) / 2, "lich", () => SangKh(ManKh.Ds)));
        _content.Controls.Add(hang);
    }

    private void VeKhDaDuyet(HvKeHoach kh)
    {
        var (ten, dai) = KhNgay.TachTieu(kh);
        _title.Text = ten;
        _sub.Text = kh.TrangThai == "het_han" ? $"{(dai != null ? dai + " · " : "")}{LamKeHoach.Nhan(kh)}" : dai ?? "";
        bool het = kh.TrangThai == "het_han", chuaToi = kh.TrangThai == "da_duyet";
        var r = Trong(_cw);
        if (het) _content.Controls.Add(KhoiCon.RobNoi(kh.DaLam > 0 ? "xong" : "nghi", LamKeHoach.CauKetQua(kh), null, _cw));
        if (chuaToi) _content.Controls.Add(KhoiCon.RobNoi("xong", "Ba Mẹ duyệt rồi!", LamKeHoach.CauBaMeBo(kh), _cw));
        if (kh.DaDuyet)
        {
            var (to, nho, ti) = LamKeHoach.TheDau(kh);
            var c = TheNavy();
            c.Controls.Add(T(to, 17f, true, Clay.KimSang, r));
            if (ti is { } t) c.Controls.Add(new ThanhTienDo { Width = r, TiLe = t, Margin = new Padding(0, 0, 0, Px(8)) });
            c.Controls.Add(T(nho, 11.5f, false, Clay.NenSang, r));
            _content.Controls.Add(c);
        }
        foreach (var v in kh.Viec) DongViecKh(kh, v);
        if (chuaToi && kh.SaoToiDa is > 0)
        {
            var c = TheDay(vang: true);
            c.Controls.Add(KhoiApp.DauThe("sao", KhNgay.CauHan(kh), $"Làm đủ {kh.TongLan} lần được {kh.SaoToiDa} sao", Clay.DiemInk, 13f, r, Clay.DiemInk, Clay.DiemSoft));
            _content.Controls.Add(c);
        }
        if (het)
        {
            var hang = HangNgang();
            var nua = (_cw - Px(8)) / 2;
            var chon = NutKh("Chọn lại kế hoạch này", true, nua, "lap", () => ChonLaiKeHoach(kh), !_khGui);
            chon.Margin = new Padding(0, Px(6), Px(8), Px(6));
            var xoa = NutXoaKh("Xóa", nua, kh);
            xoa.Margin = new Padding(0, Px(6), 0, Px(6));
            hang.Controls.Add(chon); hang.Controls.Add(xoa);
            _content.Controls.Add(hang);
        }
        else if (chuaToi)
        {
            _content.Controls.Add(CauNho("Kế hoạch duyệt rồi nên không sửa nữa."));
            _content.Controls.Add(NutKh("Về Kế hoạch", true, _cw, "lich", () => SangKh(ManKh.Ds)));
        }
        else _content.Controls.Add(CauNho(LamKeHoach.CauLamToi(kh)));
    }

    private Button NutXoaKh(string chu, int rong, HvKeHoach kh)
    {
        var b = KhoiCon.Nut(chu, false, rong, null, 46, 12f);
        b.ForeColor = Clay.Loi;
        b.AccessibleName = "Xóa " + KhNgay.Tieu(kh);
        b.Enabled = !_khGui;
        b.Click += async (_, _) => await XoaKeHoachAsync(kh);
        return b;
    }

    private void DongViecKh(HvKeHoach kh, HvViecKh v)
    {
        var icon = IconCach(v.Cach);
        if (v.BaMeBo) { _content.Controls.Add(KhoiApp.DongTenDu(_cw, icon, v.Ten, "Để hôm khác", null, new ChipClay("Ba Mẹ bỏ", Clay.NgocSoft, Clay.Chu2))); return; }
        if (!kh.DaDuyet) { _content.Controls.Add(KhoiApp.DongTenDu(_cw, icon, v.Ten, KhNhapView.PhuViec(v), null)); return; }
        var h = LamKeHoach.HangViec(kh, v, ChoMang(v.TaskId));
        Control phai;
        switch (h.Loai)
        {
            case LamKeHoach.Loai.Khoe:
                var b = KhoiApp.NutGon(h.Chu, true, icon, 40, 10.5f);
                b.AccessibleName = $"{h.Chu}: {v.Ten}";
                b.Click += async (_, _) => await KhoeViecAsync(v, b);
                phai = b;
                break;
            case LamKeHoach.Loai.Cho: phai = KhoiApp.ChipCho(h.Chu); break;
            case LamKeHoach.Loai.Xong: phai = KhoiApp.ChipNgoc(h.Chu); break;
            case LamKeHoach.Loai.Lo: phai = new ChipClay(h.Chu, Clay.LoiSoft, Clay.Loi); break;
            default: phai = new ChipClay(h.Chu, Clay.NgocSoft, Clay.Chu2); break;
        }
        _content.Controls.Add(KhoiApp.DongTenDu(_cw, icon, v.Ten, h.Phu, null, phai));
        if (h.Loi != null) TheLoi("«" + h.Loi + "»", h.AiNoi);
    }

    // ---------------------------------------------------------------- «Kế hoạch đã lập»

    private void VeDaLapKh()
    {
        _title.Text = "Kế hoạch đã lập";
        LuiKh("Kế hoạch", () => SangKh(ManKh.Ds));
        if (KhMatMang) TheBao("Mất mạng rồi. Có mạng thì con thấy phần mới nhất.");
        if (_khDl == null)
        {
            if (_khLoi == null) _content.Controls.Add(CauNho("Đang tải kế hoạch…"));
            else if (!KhMatMang) TheBao(_khLoi, "Tải lại", () => { _khLoi = null; Render(); _ = TaiKeHoachAsync(); });
            return;
        }
        var ds = LamKeHoach.DaLap(_khDl.Ds);
        if (ds.Count == 0)
        {
            var c = TheDay();
            c.Controls.Add(_khDl.Ds.Count > 0
                ? KhoiCon.RobNoi("so-tay", "Chưa có kế hoạch nào ở đây", "Kế hoạch con đang làm hoặc đã làm xong sẽ nằm ở đây để con chọn lại.", Trong(_cw))
                : KhoiCon.RobNoi("so-tay", "Con chưa lập kế hoạch nào", "Con ghi vài việc muốn làm rồi gửi Ba Mẹ duyệt nhé.", Trong(_cw)));
            c.Controls.Add(NutKh("Lập kế hoạch", true, Trong(_cw), "but", () => LapKeHoach(null), !_khGui));
            _content.Controls.Add(c);
            return;
        }
        _content.Controls.Add(CauNho("Chọn lại thì con đổi ngày, sửa việc rồi gửi Ba Mẹ duyệt."));
        foreach (var kh in ds)
        {
            var tieu = KhNgay.Tieu(kh);
            var phai = new List<Control>();
            if (kh.TrangThai == "dang_lam") phai.Add(new ChipClay("Đang làm", Clay.NgocSoft, Clay.NgocInk));
            phai.Add(NutNhoKh("Chọn lại", false, "lap", () => ChonLaiKeHoach(kh), "Chọn lại " + tieu, !_khGui));
            if (kh.TrangThai == "het_han")
            {
                var xoa = NutNhoKh("Xóa", false, null, () => _ = XoaKeHoachAsync(kh), "Xóa " + tieu, !_khGui);
                xoa.ForeColor = Clay.Loi;
                phai.Add(xoa);
            }
            var dong = KhoiApp.DongTenDu(_cw, "lich", tieu, LamKeHoach.PhuDaLap(kh), null, phai.ToArray());
            BamCaDong(dong, () => XemKeHoach(kh, tuDaLap: true));
            _content.Controls.Add(dong);
        }
    }
}

/// <summary>Hộp hỏi lại trước khi bỏ nháp / xoá / thay bản đang lập dở. Trả thứ tự nút con bấm, đóng hộp = -1.</summary>
internal sealed class HoiKeHoach : HopKhayCoBan
{
    private int _chon = -1;

    private HoiKeHoach(string tieu, string? dam, string cau, (string Chu, bool Chinh, bool Do)[] nut) : base("AiiGrow · Kế hoạch", UI.Px(400))
    {
        Flow.Controls.Add(UI.Text(tieu, 16f, true, UI.Ink, W));
        if (dam != null) Flow.Controls.Add(UI.Text(dam, 12f, true, UI.Ink, W));
        var c = UI.Text(cau, 11.5f, false, Clay.Chu2, W);
        c.Margin = new Padding(0, 0, 0, UI.Px(12));
        Flow.Controls.Add(c);
        for (var i = 0; i < nut.Length; i++)
        {
            var thu = i;
            var b = KhoiCon.Nut(nut[i].Chu, nut[i].Chinh, W, null, 46, 12f);
            if (nut[i].Do) b.ForeColor = Clay.Loi;
            b.Click += (_, _) => { _chon = thu; Close(); };
            Flow.Controls.Add(b);
        }
        KeyPreview = true;
        KeyDown += (_, e) => { if (e.KeyCode == Keys.Escape) Close(); };
    }

    public static HoiKeHoach Dung(string tieu, string? dam, string cau, params (string Chu, bool Chinh, bool Do)[] nut) => new(tieu, dam, cau, nut);

    public static int Hoi(Form chu, string tieu, string? dam, string cau, params (string Chu, bool Chinh, bool Do)[] nut)
    {
        using var f = Dung(tieu, dam, cau, nut);
        f.ShowDialog(chu);
        return f._chon;
    }
}
