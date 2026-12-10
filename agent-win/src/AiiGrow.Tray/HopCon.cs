using AiiGrow.ClayUi;
using AiiGrow.Core;

namespace AiiGrow.Tray;

/// <summary>
/// Hộp kết quả của app Con (thiết kế chốt 05/11: con-xin 04/06/08/25/27, con-ngay-thuong 07/09/11/12/26/28): đầu hộp (icon 3D + tiêu đề),
/// chip lớn (+10 sao / +20 phút), dòng chữ, lời nhắn của Ba Mẹ, các nút nói rõ kết quả. Dựng kiểu chuỗi: <c>new KetQuaHop(…).Dau(…).Chip(…).Nut(…)</c>.
/// </summary>
internal sealed class KetQuaHop : HopKhayCoBan, IHopApp
{
    public KetQuaHop(string tieuCuaSo) : base("AiiGrow · " + tieuCuaSo, UI.Px(425)) { }

    // #963: hộp «… đã thêm!» / «Ba Mẹ chưa thêm …» gắn với app của lời xin (GanApp) — các hộp kết quả khác không gắn (MucHop null)
    public string? MucHop { get; private set; }
    public bool WebHop { get; private set; }
    public LoaiHopApp LoaiHop { get; private set; } = LoaiHopApp.Khac;
    public DateTimeOffset LucGanMuc { get; } = DateTimeOffset.Now;

    /// <summary>#963: hộp kết quả lời xin của app <paramref name="muc"/>.</summary>
    public KetQuaHop GanApp(string muc, bool web, LoaiHopApp loai) { MucHop = muc; WebHop = web; LoaiHop = loai; return this; }

    /// <summary>Con đã bấm một nút / liên kết của hộp (false = đóng bằng × / Esc) — khay dùng để nối màn sau theo thiết kế (× ⇒ màn khác).</summary>
    public bool DaBam { get; private set; }

    /// <summary>Khay tự đóng hộp (đổi bé / máy khoá) — không coi là bấm ×, không nối màn sau (vd «Giỏi lắm!» của bé trước).</summary>
    public void DongLang() { DaBam = true; Close(); }

    /// <summary>14/11 (con-ngay-thuong 25): Rob + số lớn («5») + chữ đậm («ngày liền!») + dòng phụ, canh giữa.</summary>
    public KetQuaHop Rob(string rob, string so, string chu, string? phu)
    {
        var r = KhoiThietKe.Rob(rob, 96);
        r.Margin = new Padding(Math.Max(0, (W - r.Width) / 2), 0, 0, UI.Px(4));
        Flow.Controls.Add(r);
        var hang = KhoiCon.Hang();
        var a = UI.Text(so, 30f, true, Clay.Canh, UI.Px(120)); a.Margin = Padding.Empty;
        var b = UI.Text(chu, 16f, true, UI.Ink, W); b.Margin = new Padding(0, UI.Px(18), 0, 0);
        hang.Controls.Add(a); hang.Controls.Add(b);
        hang.PerformLayout();
        hang.Margin = new Padding(Math.Max(0, (W - hang.PreferredSize.Width) / 2), 0, 0, UI.Px(2));
        Flow.Controls.Add(hang);
        if (phu != null)
        {
            var p = UI.Text(phu, 10f, false, UI.Muted, W);
            p.Margin = new Padding(Math.Max(0, (W - p.PreferredSize.Width) / 2), 0, 0, UI.Px(10));
            Flow.Controls.Add(p);
        }
        return this;
    }

    /// <summary>14/11: 7 ô ngày (cũ → hôm nay): ô có việc được duyệt = 🔥 trên nền cam nhạt, ô cuối ghi «Nay».</summary>
    public KetQuaHop Tuan(IReadOnlyList<HvNgayChuoi> tuan)
    {
        var hang = KhoiCon.Hang();
        var o = (W - UI.Px(6) * 6) / 7;
        for (int i = 0; i < tuan.Count; i++)
        {
            var d = tuan[i];
            var cot = KhoiCon.Cot();
            cot.Margin = new Padding(0, 0, i < tuan.Count - 1 ? UI.Px(6) : 0, 0);
            var v = new ClayIcon
            {
                Size = new Size(o, o), MauVien = d.Co ? Clay.CanhSoft : Clay.Lom, Hinh = d.Co ? Anh3D.Icon("lua") : d.Bang ? Anh3D.Icon("khien") : null,
                Margin = Padding.Empty,
            };
            cot.Controls.Add(v);
            var t = UI.Text(ChuoiView.Thu(d, i == tuan.Count - 1), 9f, i == tuan.Count - 1, i == tuan.Count - 1 ? Clay.Canh : UI.Muted, o);
            t.AutoSize = false; t.Size = new Size(o, UI.Px(18)); t.TextAlign = ContentAlignment.MiddleCenter; t.Margin = new Padding(0, UI.Px(2), 0, 0);
            cot.Controls.Add(t);
            hang.Controls.Add(cot);
        }
        hang.Margin = new Padding(0, 0, 0, UI.Px(10));
        Flow.Controls.Add(hang);
        return this;
    }

    /// <summary>14/11: «Cấp 3 · Mới lên!» → «Cấp 4» + chip «+N» sao vừa nhận.</summary>
    public KetQuaHop Cap(int cap, bool moiLen, int sao)
    {
        var hang = KhoiCon.Hang();
        hang.Margin = new Padding(0, 0, 0, UI.Px(8));
        hang.Controls.Add(new ChipClay("Cấp " + cap, Clay.NgocSoft, Clay.NgocInk, Anh3D.Icon("mu")) { Font = UI.F(11f, FontStyle.Bold) });
        if (moiLen) hang.Controls.Add(new ChipClay("Mới lên!", Clay.CanhSoft, Clay.Canh, Anh3D.Icon("lap_lanh")) { Font = UI.F(10f, FontStyle.Bold) });
        var mui = UI.Text("→ Cấp " + (cap + 1), 11f, true, UI.Muted, UI.Px(110)); mui.Margin = new Padding(UI.Px(4), UI.Px(6), UI.Px(6), 0);
        hang.Controls.Add(mui);
        if (sao > 0) hang.Controls.Add(KhoiApp.ChipSao("+" + sao));
        Flow.Controls.Add(hang);
        return this;
    }

    public KetQuaHop Dau(string icon, KhoiCon.Mau mau, string tieu, string? phu = null)
    {
        Flow.Controls.Add(KhoiCon.Dau(icon, mau, tieu, phu, W));
        return this;
    }

    /// <summary>Chip lớn: «+10 sao» (vàng) / «+20 phút» (ngọc) + dòng bên cạnh («30 → 40 sao»).</summary>
    public KetQuaHop Chip(string chu, bool vang, string? canh = null)
    {
        var hang = KhoiCon.Hang();
        hang.Margin = new Padding(0, 0, 0, UI.Px(10));
        var c = vang ? KhoiApp.ChipSao(chu) : new ChipClay(chu, Clay.NgocSoft, Clay.NgocInk, Anh3D.Icon("dongho"));
        c.Font = UI.F(13f, FontStyle.Bold);
        // #741: đo lại theo cỡ chữ 13 (ChipClay chỉ đo khi đổi chữ — đo theo 9.75 rồi +16 làm «Nhóm «Không tính phút»» bị cắt); lề trái 12 + icon 24 + lề phải 16
        var rong = Math.Min(W, UI.Px(12) + UI.Px(24) + TextRenderer.MeasureText(chu, c.Font).Width + UI.Px(16));
        c.Size = new Size(rong, UI.Px(38));
        hang.Controls.Add(c);
        Flow.Controls.Add(hang);
        if (canh != null)
        {
            var mau = vang ? Clay.DiemInk : Clay.NgocInk;
            var conLai = W - c.Width - c.Margin.Horizontal - UI.Px(8);
            var f = UI.F(13f, FontStyle.Bold);   // phông dùng chung (#1210) — không Dispose
            if (TextRenderer.MeasureText(canh, f).Width <= conLai)
            {
                var l = UI.Text(canh, 13f, true, mau, conLai);
                l.Margin = new Padding(UI.Px(8), UI.Px(9), 0, 0);
                hang.Controls.Add(l);
            }
            else
            {
                // không đủ chỗ cạnh chip ⇒ xuống dòng dưới chip, đủ bề rộng (không cắt / không gãy chữ cạnh chip)
                hang.Margin = new Padding(0, 0, 0, UI.Px(4));
                var l = UI.Text(canh, 12f, true, mau, W);
                l.Margin = new Padding(0, 0, 0, UI.Px(10));
                Flow.Controls.Add(l);
            }
        }
        return this;
    }

    public KetQuaHop Dong(string chu, bool dam = false, Color? mau = null)
    {
        var l = UI.Text(chu, 11f, dam, mau ?? UI.Muted, W);
        l.Margin = new Padding(0, 0, 0, UI.Px(8));
        Flow.Controls.Add(l);
        return this;
    }

    private Label? _dongSao;
    private Func<int, string>? _cauSao;
    private SaoSong? _saoSong;

    /// <summary>#903: dòng «Còn N sao» SỐNG — <paramref name="sao"/> = sao khả dụng lúc mở (tổng quan vừa tải); hộp còn mở mà số sao đổi thì khay gọi
    /// <see cref="CapNhatSao"/> để ghi lại (trước đây dòng đứng yên ở số lúc mở: «Còn 0 sao» dù Con đã có sao).</summary>
    public KetQuaHop DongSao(int sao, Func<int, string> cau, Color? mau = null)
    {
        _cauSao = cau; _saoSong = new SaoSong(sao);
        var l = UI.Text(cau(sao), 11f, false, mau ?? UI.Muted, W);
        l.Margin = new Padding(0, 0, 0, UI.Px(8));
        Flow.Controls.Add(l);
        _dongSao = l;
        return this;
    }

    /// <summary>Khay gọi mỗi lượt trạng thái với sao khả dụng của bộ số (xem <see cref="SaoSong"/>).</summary>
    public void CapNhatSao(int saoKhay)
    {
        if (_dongSao is not { IsDisposed: false } l || _cauSao is not { } cau || _saoSong is not { } song) return;
        if (song.Doi(saoKhay) is int moi) l.Text = cau(moi);
    }

    public KetQuaHop DongIcon(string icon, string chu)
    {
        Flow.Controls.Add(KhoiCon.DongIcon(icon, chu, W));
        return this;
    }

    /// <summary>Lời nhắn của Ba Mẹ: thẻ «Mẹ Lan · «…»».</summary>
    public KetQuaHop Loi(string nguoi, string? cau)
    {
        if (string.IsNullOrWhiteSpace(cau)) return this;
        var the = KhoiApp.The(W + VeThe.LeBong.Horizontal, le: 14);
        the.Margin = new Padding(0, 0, 0, UI.Px(8));
        var r = KhoiApp.TrongThe(W + VeThe.LeBong.Horizontal, 14);
        var a = UI.Text(nguoi, 10.5f, true, Clay.NgocInk, r); a.Margin = new Padding(0, 0, 0, UI.Px(2));
        var b = UI.Text("«" + cau.Trim().Trim('«', '»') + "»", 11.5f, false, Clay.Chu2, r);
        the.Controls.Add(a); the.Controls.Add(b);
        Flow.Controls.Add(the);
        return this;
    }

    /// <summary>Thẻ ngọc nhạt «Đã nhận» + dòng «Đổi 30 sao · 30 → 0 sao» (con-ngay-thuong them-dm6hkqqy).</summary>
    public KetQuaHop TheNhan(string lon, string nho)
    {
        var the = KhoiApp.The(W + VeThe.LeBong.Horizontal, le: 18);
        the.BackColor = Clay.NgocSoft;
        the.Margin = new Padding(0, 0, 0, UI.Px(8));
        var r = KhoiApp.TrongThe(W + VeThe.LeBong.Horizontal, 18);
        var a = UI.Text(lon, 17f, true, Clay.NgocInk, r); a.Margin = new Padding(0, 0, 0, UI.Px(2));
        var b = UI.Text(nho, 11.5f, true, Clay.NgocInk, r);
        the.Controls.Add(a); the.Controls.Add(b);
        Flow.Controls.Add(the);
        return this;
    }

    public KetQuaHop Nut(string chu, bool chinh, string? icon, Action? bam)
    {
        var b = KhoiCon.Nut(chu, chinh, W, icon);
        b.Click += (_, _) => { DaBam = true; Close(); bam?.Invoke(); };
        Flow.Controls.Add(b);
        return this;
    }

    public KetQuaHop LienKet(string chu, string? icon, Action? bam)
    {
        Flow.Controls.Add(KhoiCon.LienKet(chu, icon, () => { DaBam = true; Close(); bam?.Invoke(); }));
        return this;
    }

    /// <summary>Dòng chữ nhỏ canh giữa ở cuối hộp.</summary>
    public KetQuaHop Chan(string chu)
    {
        var l = UI.Text(chu, 10f, false, UI.Muted, W);
        l.Margin = new Padding(0, UI.Px(4), 0, 0);
        Flow.Controls.Add(l);
        return this;
    }
}

/// <summary>«Đổi quà bằng sao» (con-ngay-thuong 30 → 28): xác nhận gửi Ba Mẹ → «Đã gửi Ba Mẹ · chờ Ba Mẹ trao quà».</summary>
internal sealed class DoiQuaHop : HopKhayCoBan
{
    private readonly HvQua _qua;
    /// <summary>Sao TIÊU ĐƯỢC (gồm sao vay chưa tiêu) — #315: không phải số dư «sao».</summary>
    private readonly int _sao;
    private readonly int _no;
    private readonly Label _loi;
    private bool _busy;

    /// <summary>Đổi xong (để app tải lại «Sao & quà»).</summary>
    public event Action? DaDoi;

    /// <summary>#757: hộp đang ở màn «Đã gửi Ba Mẹ · Chờ Ba Mẹ trao quà…» — khay đóng khi có tin Ba Mẹ trao / từ chối quà này.</summary>
    public static DoiQuaHop? DangCho { get; private set; }
    public string TenQua => _qua.Ten;
    /// <summary>#963: id phiếu máy chủ vừa tạo cho lần đổi này (null khi chưa gửi xong) — khay chỉ đóng hộp khi tin nói về ĐÚNG phiếu này.</summary>
    public string? Phieu { get; private set; }
    /// <summary>«Làm thêm sao» ⇒ mở mục Nhiệm vụ.</summary>
    public event Action? LamThemSao;

    public DoiQuaHop(HvQua qua, int dungDuoc, int no = 0) : base("AiiGrow · Đổi quà", UI.Px(425))
    {
        _qua = qua; _sao = dungDuoc; _no = no;
        FormClosed += (_, _) => { if (DangCho == this) DangCho = null; };
        _loi = UI.Text("", 10.5f, true, UI.Error, W);
        VeXacNhan();
    }

    private void VeXacNhan()
    {
        XoaHet();
        Flow.Controls.Add(KhoiCon.LienKet("‹ Sao & quà", null, Close));
        Flow.Controls.Add(KhoiCon.Dau(AppConView.IconQua(_qua), KhoiCon.Mau.Vang, _qua.Ten, null, W));
        var hang = KhoiCon.Hang();
        hang.Margin = new Padding(0, 0, 0, UI.Px(10));
        // 06/11 (con-ngay-thuong 38): chưa đủ sao ⇒ «Con có 30 sao · còn thiếu 20 sao», nút gửi khoá
        var thieu = AppConView.ThieuSao(_qua, _sao);
        hang.Controls.Add(KhoiApp.ChipSao(AppConView.Sao(_qua.SoSao)));
        if (thieu == null)
        {
            var mui = UI.Text("→", 14f, true, UI.Muted, UI.Px(40)); mui.Margin = new Padding(UI.Px(6), UI.Px(2), UI.Px(6), 0);
            hang.Controls.Add(mui);
            var con = UI.Text("còn " + AppConView.Sao(Math.Max(0, _sao - _qua.SoSao)), 12f, true, Clay.DiemInk, UI.Px(160)); con.Margin = new Padding(0, UI.Px(4), 0, 0);
            hang.Controls.Add(con);
        }
        Flow.Controls.Add(hang);
        // #315: «Con dùng được N sao» (gồm sao Ba Mẹ cho vay) + đang nợ thì thêm dòng nợ
        Flow.Controls.Add(UI.Text(thieu ?? AppConView.DungDuoc(_sao), 11f, true, thieu != null ? Clay.Canh : Clay.DiemInk, W));
        if (_no > 0) Flow.Controls.Add(UI.Text($"Đang nợ Ba Mẹ {_no} sao", 10.5f, true, Clay.Canh, W));
        if (AppConView.NhanQua(_qua) is { } nhan) Flow.Controls.Add(UI.Text(nhan + (_qua.MoTa is { Length: > 0 } mt ? " · " + mt : ""), 10.5f, true, Clay.NgocInk, W));
        // 15/11 (them-1zxa6ip0): chưa đủ sao ⇒ «Con sẽ nợ Ba Mẹ 20 sao · sao nhiệm vụ trả nợ trước» + «Xin Ba Mẹ cho vay 20 sao» (vay để đổi quà)
        var canVay = Math.Max(0, _qua.SoSao - Math.Max(0, _sao));
        Flow.Controls.Add(UI.Text(thieu != null ? $"Con sẽ nợ Ba Mẹ {canVay} sao · sao nhiệm vụ trả nợ trước" : AppConView.LuatDoiQua, 10.5f, thieu != null, thieu != null ? Clay.Canh : UI.Muted, W));
        if (thieu != null)
        {
            var vay = KhoiCon.Nut(XinVayView.Nut(canVay), true, W, "gui");
            vay.Click += async (_, _) => await VayAsync(vay, canVay);
            Flow.Controls.Add(vay);
        }
        else
        {
            var gui = KhoiCon.Nut($"Gửi Ba Mẹ: đổi {_qua.SoSao} sao", true, W, "gui");
            gui.Click += async (_, _) => await GuiAsync(gui);
            Flow.Controls.Add(gui);
        }
        // them-1zxa6ip0: «Chọn quà khác» và «Làm thêm sao» là hai nút phụ nhỏ cạnh nhau (không icon)
        Flow.Controls.Add(KhoiXin.HaiNut(W, ("Chọn quà khác", null, Close), ("Làm thêm sao", null, () => { Close(); LamThemSao?.Invoke(); })));
        Flow.Controls.Add(_loi);
        Xong();
    }

    /// <summary>Xin Ba Mẹ cho vay đúng số sao còn thiếu để đổi quà (yeu-cau vay_sao, mucDich qua, quaId) — mất mạng thì lưu, có mạng tự gửi.</summary>
    private async Task VayAsync(Button b, int soSao)
    {
        if (_busy) return;
        _busy = true; b.Enabled = false; _loi.Text = "";
        var r = await PipeClient.CallAsync(new PipeRequest { Cmd = PipeCmd.Request, Kind = LoaiXin.VaySao, Minutes = soSao, Id = _qua.Id, Note = "Con xin vay để đổi " + _qua.Ten });
        _busy = false;
        if (IsDisposed) return;
        if (!r.Ok) { _loi.Text = r.Error ?? "Chưa gửi được. Con thử lại nhé."; b.Enabled = true; return; }
        XoaHet();
        Flow.Controls.Add(KhoiCon.Dau("gui", KhoiCon.Mau.Ngoc, r.Status == "cho_mang" ? XinVayView.DaLuu : XinVayView.DaGui, XinVayView.ConXin(soSao) + " · " + _qua.Ten, W));
        Flow.Controls.Add(UI.Text(r.Status == "cho_mang" ? XinVayView.DaLuuPhu : XinVayView.TraLoiBaoNgay, 11f, false, UI.Muted, W));
        var ve = KhoiCon.Nut("Về Sao & quà", false, W, "sao");
        ve.Click += (_, _) => Close();
        Flow.Controls.Add(ve);
        Xong();
    }

    private async Task GuiAsync(Button b)
    {
        if (_busy) return;
        _busy = true; b.Enabled = false; _loi.Text = "";
        DangCho = this;   // đặt TRƯỚC khi gửi: tin Ba Mẹ trả lời tới ngay (lượt hỏi tin chạy xen) vẫn đóng được hộp
        var (kq, loi) = await HvApi.PostAsync<HvDoiKq>($"hoc-vien/doi/{_qua.Id}");
        _busy = false;
        if (IsDisposed) return;
        if (kq == null) { if (DangCho == this) DangCho = null; _loi.Text = loi ?? "Chưa gửi được. Con thử lại nhé."; b.Enabled = true; return; }
        Phieu = string.IsNullOrEmpty(kq.Phieu) ? null : kq.Phieu;
        DaDoi?.Invoke();
        XoaHet();
        Flow.Controls.Add(KhoiCon.Dau("gui", KhoiCon.Mau.Ngoc, "Đã gửi Ba Mẹ", "Chờ Ba Mẹ trao quà…", W));
        Flow.Controls.Add(KhoiApp.Dong(W + VeThe.LeBong.Horizontal, AppConView.IconQua(_qua), _qua.Ten, AppConView.DangGiu(_qua.SoSao), null, KhoiApp.ChipSao(AppConView.Sao(_qua.SoSao))));
        var ve = KhoiCon.Nut("Về Sao & quà", true, W, "sao");
        ve.Click += (_, _) => Close();
        Flow.Controls.Add(ve);
        Flow.Controls.Add(UI.Text(_qua.Phut is > 0 ? $"Ba Mẹ trao xong là con có thêm {_qua.Phut} phút" : "Ba Mẹ trao hay từ chối, máy báo con ngay", 10f, false, UI.Muted, W));
        Xong();
    }
}
