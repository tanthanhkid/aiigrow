using AiiGrow.ClayUi;
using AiiGrow.Core;
using Microsoft.Win32;

namespace AiiGrow.Tray;

/// <summary>
/// #1136: «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi bé mở máy. Khay nghe các lần «mở máy» — khay chạy lần đầu trong phiên Windows (đăng nhập /
/// khởi động), mở khoá màn hình sau khi khoá ≥ 30 phút, máy thức sau ngủ ≥ 30 phút, bé đăng nhập trên máy dùng chung (đổi người trong trạng thái dịch vụ) —
/// quyết định ở <see cref="BoHoiNhiemVu"/> (Core, có test). Công tắc của Ba Mẹ đến từ dịch vụ (<see cref="TrayState.HoiNhiemVu"/>).
/// CHỈ là nhắc nhở: màn hỏi nằm trên cùng nhưng không đổi khoá / phiên; trả lời gửi dịch vụ qua pipe (mất mạng ⇒ dịch vụ lưu, gửi bù).
/// </summary>
internal sealed class HoiNhiemVuKhay : IDisposable
{
    private readonly Func<TrayState> _state;
    private readonly Func<Form?> _manKhoa;
    private readonly BoHoiNhiemVu _bo = new();
    private readonly SynchronizationContext? _ui;
    private HoiNhiemVuForm? _form;
    /// <summary>Câu trả lời dịch vụ chưa nhận (dịch vụ đang khởi động lại…) ⇒ gửi lại vài lần.</summary>
    private readonly List<PipeRequest> _choGui = new();
    private readonly System.Windows.Forms.Timer _guiLai = new() { Interval = 30_000 };
    private int _lanGuiLai;

    /// <param name="state">Trạng thái dịch vụ mới nhất của khay.</param>
    /// <param name="manKhoa">Màn khoá đang mở (null = không) — màn hỏi nằm trên màn khoá.</param>
    public HoiNhiemVuKhay(Func<TrayState> state, Func<Form?> manKhoa)
    {
        _state = state;
        _manKhoa = manKhoa;
        _ui = SynchronizationContext.Current;
        // khay chạy lần ĐẦU trong phiên Windows này = bé vừa đăng nhập / khởi động máy (khay chạy lại sau cập nhật thì không hỏi lại)
        if (PhienMoi()) _bo.Kich(DateTimeOffset.Now);
        _guiLai.Tick += async (_, _) => await GuiLaiAsync();
        try
        {
            SystemEvents.SessionSwitch += KhiDoiPhien;
            SystemEvents.PowerModeChanged += KhiDoiNguon;
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    /// <summary>Gọi mỗi lượt trạng thái dịch vụ (sau khi khay đã áp màn khoá).</summary>
    public void Xet(TrayState s)
    {
        try
        {
            switch (_bo.Xet(s, DateTimeOffset.Now))
            {
                case ViecHoiNhiemVu.Hien: Hien(s.BeId); break;
                case ViecHoiNhiemVu.Dong: DongForm(); break;
            }
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
    }

    private void Hien(string? beId)
    {
        if (_form is { IsDisposed: false }) return;
        var f = new HoiNhiemVuForm();
        f.TraLoi += (luaChon, noiDung) => _ = GuiAsync(new PipeRequest
        {
            Cmd = PipeCmd.HoiNhiemVu, Kind = luaChon, Note = noiDung, Id = TraLoiNhiemVu.MaMoi(), Luc = DateTimeOffset.Now, Con = beId,
        });
        f.FormClosed += (_, _) => { if (_form == f) { _form = null; _bo.DaDong(); } f.Dispose(); };
        _form = f;
        var khoa = _manKhoa();
        // màn khoá đang mở ⇒ màn hỏi là cửa sổ con của màn khoá (màn khoá thôi giành trên cùng tới khi màn hỏi đóng)
        if (khoa is { IsDisposed: false, Visible: true }) f.Show(khoa); else f.Show();
    }

    private void DongForm()
    {
        if (_form is { IsDisposed: false } f) { _form = null; f.DongThat(); }
    }

    private async Task GuiAsync(PipeRequest req)
    {
        var r = await PipeClient.CallAsync(req);
        if (r.Ok) return;
        if (r.Status == "sai") return;   // câu trả lời không hợp lệ — gửi lại cũng vậy
        _choGui.Add(req);
        _lanGuiLai = 0;
        _guiLai.Start();
    }

    /// <summary>Dịch vụ chưa nhận câu trả lời (đang chạy lại sau cập nhật…) ⇒ thử lại mỗi 30 giây, tối đa 20 lần (dịch vụ nhận rồi thì nó lo gửi bù khi mất mạng).</summary>
    private async Task GuiLaiAsync()
    {
        if (_choGui.Count == 0 || ++_lanGuiLai > 20) { _choGui.Clear(); _guiLai.Stop(); return; }
        foreach (var req in _choGui.ToList())
        {
            var r = await PipeClient.CallAsync(req);
            if (r.Ok || r.Status == "sai") _choGui.Remove(req);
            else break;
        }
        if (_choGui.Count == 0) _guiLai.Stop();
    }

    private void TrenUi(Action a)
    {
        if (_ui != null) _ui.Post(_ => a(), null); else a();
    }

    private void KhiDoiPhien(object? sender, SessionSwitchEventArgs e)
    {
        var now = DateTimeOffset.Now;
        if (e.Reason == SessionSwitchReason.SessionLock) TrenUi(() => _bo.KhoaMan(now));
        else if (e.Reason == SessionSwitchReason.SessionUnlock) TrenUi(() => { _bo.MoKhoaMan(now); Xet(_state()); });
    }

    private void KhiDoiNguon(object? sender, PowerModeChangedEventArgs e)
    {
        var now = DateTimeOffset.Now;
        if (e.Mode == PowerModes.Suspend) TrenUi(() => _bo.Ngu(now));
        else if (e.Mode == PowerModes.Resume) TrenUi(() => { _bo.Thuc(now); Xet(_state()); });
    }

    // Dấu «đã thấy phiên Windows này»: giá trị trong HKCU\Volatile Environment — khoá này Windows dựng lại MỖI lần đăng nhập và xoá khi đăng xuất,
    // nên khay chạy lại trong cùng phiên (cập nhật, bé mở lại) thấy dấu cũ ⇒ không hỏi; đăng nhập mới ⇒ không có dấu ⇒ hỏi.
    private const string KhoaPhien = "Volatile Environment";
    private const string TenDau = "AiiGrowPhienDaThay";

    private static bool PhienMoi()
    {
        try
        {
            using var k = Registry.CurrentUser.OpenSubKey(KhoaPhien, writable: true);
            if (k == null) return true;
            if (k.GetValue(TenDau) != null) return false;
            k.SetValue(TenDau, "1", RegistryValueKind.String);
            return true;
        }
        catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); return true; }
    }

    public void Dispose()
    {
        try
        {
            SystemEvents.SessionSwitch -= KhiDoiPhien;
            SystemEvents.PowerModeChanged -= KhiDoiNguon;
        }
        catch { }
        _guiLai.Dispose();
        DongForm();
    }
}

/// <summary>
/// #1136: màn hỏi (theo ngôn ngữ hộp Con Clay — HopKhayCoBan, KhoiCon): lớp mờ phủ màn hình + hộp trên cùng.
/// Bước 1 «Con nghĩ còn nhiệm vụ nào con chưa làm không?» + ô gõ + «Xong»; ít hơn 5 chữ ⇒ bước 2 «Con chắc là không còn nhiệm vụ nào ở trường chứ?»
/// + 3 nút + «Quay lại ghi nhiệm vụ». Không có ✕ / Esc bỏ qua; tắt máy / đăng xuất Windows vẫn đóng được.
/// </summary>
internal sealed class HoiNhiemVuForm : HopKhayCoBan
{
    /// <summary>Có màn hỏi đang mở — màn khoá thôi giành trên cùng.</summary>
    public static bool DangMo => _soMo > 0;
    private static int _soMo;

    /// <summary>(luaChon, noiDung) — bắn một lần rồi màn tự đóng.</summary>
    public event Action<string, string>? TraLoi;

    private readonly TextBox _o = new()
    {
        Font = UI.F(11.5f), Multiline = true, AcceptsReturn = true, WordWrap = true, ScrollBars = ScrollBars.Vertical,
        MaxLength = HoiNhiemVuView.NoiDungToiDa, ForeColor = UI.Ink, PlaceholderText = HoiNhiemVuView.GoiY,
    };
    private readonly System.Windows.Forms.Timer _giu = new() { Interval = 1000 };
    private ManPhu? _phu;
    private bool _xong;
    private bool _buoc2;

    public HoiNhiemVuForm() : base("AiiGrow", UI.Px(440))
    {
        ControlBox = false;   // không ✕: phải trả lời (để trống ⇒ bước 2)
        _o.Height = UI.Px(96);
        _soMo++;
        FormClosing += (_, e) =>
        {
            // chỉ giữ khi BÉ đóng tay (Alt+F4) lúc chưa trả lời; Windows tắt máy / đăng xuất / khay thoát ⇒ cho đóng
            if (!_xong && e.CloseReason == CloseReason.UserClosing) e.Cancel = true;
        };
        FormClosed += (_, _) => { _soMo = Math.Max(0, _soMo - 1); _giu.Stop(); _giu.Dispose(); BoPhu(); if (_o.Parent == null) _o.Dispose(); };
        HandleDestroyed += (_, _) => BoPhu();   // huỷ không qua Close (khay thoát) — lớp mờ không sống lâu hơn hộp
        // lớp mờ phủ màn hình (bấm nền / Esc không bỏ qua câu hỏi), hộp luôn nằm trên lớp mờ và trên màn khoá
        Load += (_, _) => { try { _phu = new ManPhu(); _phu.Show(); BringToFront(); Activate(); _phu.DatSauHop(Handle); } catch { _phu = null; } };
        Shown += (_, _) => { GiuaManHinh(); BringToFront(); Activate(); _phu?.DatSauHop(Handle); if (!_buoc2) _o.Focus(); };
        _giu.Tick += (_, _) =>
        {
            if (!IsHandleCreated || _xong) return;
            UI.KhangDinhTopMost(Handle);
            _phu?.DatSauHop(Handle);
        };
        _giu.Start();
        VeBuoc1();
    }

    protected override bool ManNhap => !_buoc2;

    /// <summary>Gỡ ô gõ khỏi lòng chảo cũ trước khi xoá hộp (XoaHet huỷ control — ô gõ phải sống để giữ chữ bé đã gõ khi «Quay lại»).</summary>
    private void XoaGiuO()
    {
        NhaPhim();
        _o.Parent?.Controls.Remove(_o);
        XoaHet();
    }

    private void VeBuoc1()
    {
        _buoc2 = false;
        XoaGiuO();
        Flow.Controls.Add(KhoiCon.Dau("sach", KhoiCon.Mau.Vang, HoiNhiemVuView.Tieu, HoiNhiemVuView.Phu, W));
        Flow.Controls.Add(DatCao(ONhapClay.Boc(_o, W, new Padding(0, 0, 0, UI.Px(8)))));
        var xong = KhoiCon.Nut(HoiNhiemVuView.NutXong, true, W, "tick");
        xong.Click += (_, _) => BamXong();
        Flow.Controls.Add(xong);
        Xong();
        GiuaManHinh();
        if (IsHandleCreated) _o.Focus();
    }

    private Control DatCao(Control vo)
    {
        vo.Height = Math.Max(vo.Height, _o.Height + UI.Px(22) + VeThe.LeBong.Vertical);   // ô nhiều dòng: lòng chảo cao theo ô (như NopBaiForm)
        return vo;
    }

    private void VeBuoc2()
    {
        _buoc2 = true;
        XoaGiuO();
        Flow.Controls.Add(KhoiCon.Dau("dau_hoi", KhoiCon.Mau.Cam, HoiNhiemVuView.TieuChac, null, W));
        var chac = KhoiCon.Nut(HoiNhiemVuView.NutChac, true, W, "tick");
        chac.Click += (_, _) => Chon(LuaChonNhiemVu.ChacKhong);
        Flow.Controls.Add(chac);
        var trenMay = KhoiCon.Nut(HoiNhiemVuView.NutTrenMay, false, W, "laptop");
        trenMay.Click += (_, _) => Chon(LuaChonNhiemVu.LamTrenMay);
        Flow.Controls.Add(trenMay);
        var deSau = KhoiCon.Nut(HoiNhiemVuView.NutDeSau, false, W, "sach");
        deSau.Click += (_, _) => Chon(LuaChonNhiemVu.DeSau);
        Flow.Controls.Add(deSau);
        var lai = KhoiCon.LienKet(HoiNhiemVuView.NutQuayLai, "tro_lai", VeBuoc1);
        lai.Margin = new Padding(0, UI.Px(4), 0, 0);
        Flow.Controls.Add(lai);
        Xong();
        GiuaManHinh();
    }

    private void BamXong()
    {
        if (HoiNhiemVuView.KhiXong(_o.Text) is { } lc) Chon(lc);
        else VeBuoc2();   // để trống / ít hơn 5 chữ ⇒ hỏi lại (giữ chữ đã gõ, gửi kèm)
    }

    private void Chon(string luaChon)
    {
        if (_xong) return;
        _xong = true;
        try { TraLoi?.Invoke(luaChon, _o.Text.Trim()); } catch (Exception e) { System.Diagnostics.Debug.WriteLine(e); }
        Close();   // gửi lỗi / mất mạng vẫn đóng — nhắc nhở không chặn bé
    }

    /// <summary>Khay đóng màn (bé rời máy / Ba Mẹ vào) — không gửi câu trả lời.</summary>
    public void DongThat()
    {
        _xong = true;
        Close();
    }

    private void GiuaManHinh()
    {
        var wa = Screen.PrimaryScreen!.WorkingArea;
        Location = new Point(wa.Left + Math.Max(0, (wa.Width - Width) / 2), wa.Top + Math.Max(0, (wa.Height - Height) / 2));
    }

    private void BoPhu()
    {
        if (_phu is { IsDisposed: false } p) { _phu = null; try { p.Close(); p.Dispose(); } catch { } }
    }
}
