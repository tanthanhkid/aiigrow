using AiiGrow.Core;

namespace AiiGrow.Service;

/// <summary>Quét app đã cài THẬT (QuetAppWindows) và gửi POST /api/device/ung-dung (DanhSachApp.cs): lúc khởi động / vừa ghép xong, mỗi 30 phút,
/// và khi phản hồi dong-bo có `danhSachApp` đổi (Ba Mẹ bấm «Làm mới» ⇒ yeuCau mới ⇒ quét + gửi ĐỦ; bam máy chủ lệch bam đã gửi ⇒ gửi ĐỦ).
/// Chạy nền, không chặn vòng đồng bộ chính: tín hiệu đọc từ phản hồi dong-bo đã lưu (AgentConfig.LastPolicyJson). Lỗi mạng ⇒ thử lại sau 5 phút;
/// 404 (máy chủ chưa có route) ⇒ thôi gửi tới lần khởi động sau.</summary>
public sealed class DanhSachAppWorker : BackgroundService
{
    private readonly ILogger<DanhSachAppWorker> _log;
    private readonly AgentRuntime _rt;
    private readonly ThongTinTepWindows _tep = new();
    private List<AppThat>? _dsCuoi;
    private DateTimeOffset _quetLuc = DateTimeOffset.MinValue;
    private DateTimeOffset _thuLaiLuc = DateTimeOffset.MinValue;
    private TinHieuDanhSachApp? _tinHieuDaXuLy;
    private bool _tinHieuDaXem;
    private bool _thoi;   // 404 ⇒ máy chủ chưa có /ung-dung
    private string? _sidDaQuet;
    private bool _conIcon;   // còn icon máy chủ chưa có (vượt ngân sách / thieuIcon) ⇒ gửi tiếp ở nhịp sau
    private int _luotIcon;   // số lượt gửi tiếp icon liền nhau — máy chủ cứ báo thiếu mãi thì thôi tới chu kỳ 30 phút (không lặp 15 giây/lần)

    public DanhSachAppWorker(ILogger<DanhSachAppWorker> log, AgentRuntime rt) { _log = log; _rt = rt; }

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        // để AgentWorker đọc tài khoản Con trước (ChildSids) — tối đa 3 phút, rồi quét cả khi chưa biết tài khoản Con
        // #1506: trong lúc đó app vừa thêm vẫn được xét người ký (5 giây một nhịp)
        for (int i = 0; i < 36 && (i < 8 || _rt.ChildSids == null) && !ct.IsCancellationRequested; i++)
            try { await Task.Delay(TimeSpan.FromSeconds(5), ct); await XetAppVuaThem(ct); } catch (OperationCanceledException) { return; }
        while (!ct.IsCancellationRequested && !_thoi)
        {
            try { await MotLuot(DateTimeOffset.UtcNow, ct); }
            catch (Exception e) when (e is not OperationCanceledException) { _log.LogWarning("Gửi danh sách app lỗi (thử lại sau): {m}", e.Message); _thuLaiLuc = DateTimeOffset.UtcNow + LichDanhSachApp.ThuLaiSau; }
            // còn app chờ xét người ký ⇒ dậy đúng lúc thử lại (LichThuLaiKy), không đợi đủ nhịp
            var cho = _lichKy.ConLai(Environment.TickCount64);
            try { await _rt.ChoQuetLai(TimeSpan.FromMilliseconds(cho > 0 ? Math.Min(15_000, cho + 50) : 15_000), ct); } catch (OperationCanceledException) { break; }
        }
    }

    private static bool CungNhom(List<List<string>>? a, List<List<string>> b) =>
        a != null && a.Count == b.Count && a.Zip(b).All(x => x.First.SequenceEqual(x.Second, StringComparer.Ordinal));

    private DateTimeOffset? _hoSoThuLai;
    private int _hoSoLoi;

    /// <summary>#1483: người ký + các exe cùng người ký trong thư mục cài của app đã thêm (<see cref="HoSoAppKy"/>).</summary>
    private void LapHoSo(IReadOnlyList<string> theoTen)
    {
        try
        {
            var (duyet, chinhCua) = _rt.TenXetKy();
            var so = _rt.AppDaXetKy ?? _rt.SoNangCap(_rt.ThuMucTheoTen);
            if (duyet.Count == 0)   // chưa có luật ⇒ giữ hồ sơ đang có; máy mới thì lưu sổ trống để lần khởi động sau không nhầm với máy lên từ bản cũ
            {
                if (_rt.AppDaXetKy != null && _rt.Config?.AppDaXetKy == null) _rt.Store.Update(c => c.AppDaXetKy = so.ToList());
                return;
            }
            var coAl = !AppLockerKhaDung.LaBanHome(AppLockerKhaDung.DocEditionId());
            var winDir = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            var luotNay = new HashSet<string>(StringComparer.Ordinal);
            var xinRieng = new List<string>();
            var loiKy = new List<string>();
            GiamSatExePhu.QuenKyLoi();
            _rt.DonHanTep();
            // luồng nền: exe của app Ba Mẹ đã cho mà máy thiếu chứng chỉ gốc ⇒ được hỏi mạng một lần
            (TrangThaiKy TrangThai, (string O, string Product, string? Goc)? Kq) Ky(string p) => GiamSatExePhu.XemKy(p, choMang: duyet.Contains(BoCaiDuyet.TenTep(p)));
            var hoSo = HoSoAppKy.Tao(_rt.HoSoAppKy, theoTen, duyet, winDir, d => LietKeExe(d, duyet), p => Ky(p).Kq,
                coAl ? ChuKyAppLocker.Doc : null, out var thieu, coAl ? _rt.BoCai.BamExeCuaApp : null, p => Ky(p).TrangThai != TrangThaiKy.Loi, luotNay, so, chinhCua, xinRieng,
                p => Ky(p).TrangThai == TrangThaiKy.KhongTin, d => _rt.ThuMucXinRieng.Contains(d, StringComparer.OrdinalIgnoreCase) || _hanLoi.Qua(d, Environment.TickCount64), loiKy);
            _hanLoi.HetLuot();
            var daXet = HoSoAppKy.SoDaXet(so, luotNay, duyet);
            // #1506: app vừa thêm còn đóng vì chưa đọc được người ký ⇒ thử lại sau vài giây; chỉ thiếu ở app đang dùng ⇒ như trước
            var chup = HoSoAppKy.Chup(theoTen, hoSo, daXet, xinRieng, duyet, winDir);
            var conDong = chup.Cho.Count > 0;
            if (conDong) _lichKy.Loi(Environment.TickCount64); else _lichKy.Xong();
            BaoLoiKy(loiKy, duyet);
            _hoSoLoi = thieu ? _hoSoLoi + 1 : 0;
            _hoSoThuLai = thieu && !conDong && _hoSoLoi <= 3 ? DateTimeOffset.UtcNow.AddMinutes(5) : null;
            if (thieu) _log.LogWarning("Chưa đọc đủ chữ ký AppLocker của app đã thêm (lần {n})", _hoSoLoi);
            var doiHoSo = System.Text.Json.JsonSerializer.Serialize(hoSo) != System.Text.Json.JsonSerializer.Serialize(_rt.HoSoAppKy ?? Array.Empty<HoSoThuMuc>());
            var doiSo = !daXet.SequenceEqual(_rt.Config?.AppDaXetKy ?? new(), StringComparer.Ordinal) || _rt.Config?.AppDaXetKy == null;
            if (doiHoSo) _log.LogInformation("App ký số ở chỗ con ghi được, cho theo người ký: {ds}", string.Join("; ", hoSo.Select(h => string.Join(",", h.Ten) + " ← " + h.O + " (" + h.Exe.Count + " exe)")));
            if (doiHoSo) _rt.HoSoAppKy = hoSo;
            if (xinRieng.Except(_rt.ThuMucXinRieng, StringComparer.OrdinalIgnoreCase).Any()) _log.LogInformation("Thư mục mang tên app đã thêm mà không nhận được là app đó, con xin riêng theo tệp: {ds}", string.Join("; ", xinRieng));
            _rt.ThuMucXinRieng = xinRieng;
            _rt.AppDaXetKy = daXet;
            var doiXin = !xinRieng.ToHashSet(StringComparer.OrdinalIgnoreCase).SetEquals(_rt.Config?.ThuMucXinRieng ?? new());
            if (!doiHoSo && !doiSo && !doiXin) return;
            _rt.Store.Update(c => { c.HoSoAppKy = hoSo; c.AppDaXetKy = daXet; c.ThuMucXinRieng = xinRieng; });
            _rt.ApLuatNgay();
        }
        catch (Exception e) { _lichKy.Loi(Environment.TickCount64); _log.LogWarning("Đọc người ký app đã thêm lỗi: {m}", e.Message); }
    }

    private readonly LichThuLaiKy _lichKy = new();
    private IReadOnlyList<string> _choKyTruoc = Array.Empty<string>();

    /// <summary>#1506: app vừa thêm đã có trong lượt quét trước ⇒ xét người ký ngay, không đợi quét lại cả máy.</summary>
    private async Task XetAppVuaThem(CancellationToken ct)
    {
        if (_rt.Config is not { Paired: true } || _rt.DangGo || _rt.TokenInvalid) return;
        var a = _rt.XetThuMucApp();
        if (a.TheoTen is not { } theoTen) return;
        var cho = a.Cho;
        if (cho.Except(_choKyTruoc, StringComparer.OrdinalIgnoreCase).Any()) _lichKy.Xong();   // app khác vừa thêm ⇒ không chịu hạn chờ của app đọc lỗi trước đó
        _choKyTruoc = cho;
        if (cho.Count == 0 || !_lichKy.Den(Environment.TickCount64)) return;
        await Task.Run(() => LapHoSo(theoTen), ct);
    }

    private readonly HanLoiKy _hanLoi = new();

    /// <summary>App Ba Mẹ đã cho mà máy không xác nhận được chữ ký ⇒ báo Ba Mẹ một lần, không để app đóng im lặng.</summary>
    private void BaoLoiKy(IReadOnlyList<string> ten, ISet<string> duyet)
    {
        var cu = _rt.Config?.AppLoiKyDaBao ?? new();
        var bao = ten.Except(cu, StringComparer.OrdinalIgnoreCase).ToList();
        var giu = cu.Where(duyet.Contains).Concat(bao).ToList();   // Ba Mẹ bỏ app rồi thêm lại ⇒ được báo lại
        if (bao.Count == 0 && giu.Count == cu.Count) return;
        _rt.Store.Update(c =>
        {
            c.AppLoiKyDaBao = giu;
            foreach (var t in bao) c.Queue.Add(new SuKien { Loai = HanLoiKy.LoaiSuKien, ChiTiet = new() { ["app"] = t } });
        });
        foreach (var t in bao) _log.LogWarning("App {t} Ba Mẹ đã cho mà không xác nhận được chữ ký — đã báo Ba Mẹ", t);
    }

    /// <summary>Exe trong thư mục cài, nông trước; không đi qua liên kết thư mục (con trỏ được sang chỗ khác).</summary>
    private static IReadOnlyList<string> LietKeExe(string thuMuc, ISet<string> uuTien)
    {
        try
        {
            return Directory.EnumerateFiles(thuMuc, "*.exe", new EnumerationOptions { RecurseSubdirectories = true, MaxRecursionDepth = 6, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint })
                .Take(3000).OrderByDescending(p => uuTien.Contains(Path.GetFileName(p))).ThenBy(p => p.Count(ch => ch == '\\')).ThenBy(p => p, StringComparer.OrdinalIgnoreCase).Take(200).ToList();
        }
        catch { return Array.Empty<string>(); }
    }

    private async Task MotLuot(DateTimeOffset now, CancellationToken ct)
    {
        var cfg = _rt.Config;
        if (cfg is not { Paired: true } || _rt.DangGo || _rt.TokenInvalid) return;
        await XetAppVuaThem(ct);
        _rt.BoCai.GhiMoc(_dsCuoi);   // #1506: trước lượt quét — app bộ cài sắp cài ra chưa có trong danh sách này
        var tin = TinHieuDanhSachApp.Doc(cfg.LastPolicyJson);
        var daGui = cfg.DanhSachApp;
        var vic = LichDanhSachApp.Xet(now, _quetLuc, _thuLaiLuc, tin, _tinHieuDaXem ? _tinHieuDaXuLy : null, _tinHieuDaXem, daGui);
        var sidNay = string.Join(",", _rt.ChildSids ?? Array.Empty<string>());
        // tài khoản Con vừa đọc được / đổi ⇒ quét lại (app Store, HKU, lối tắt trong hồ sơ Con)
        if (vic == null && _dsCuoi != null && sidNay != _sidDaQuet && now >= _thuLaiLuc) vic = (true, false);
        // #1483: vừa thêm app / app vừa cài bị chặn / bộ cài chạy xong ⇒ quét ngay (LichQuetLai chặn dồn dập)
        if (_hoSoThuLai is { } tl && now >= tl) { _hoSoThuLai = null; _rt.XinQuetLai("ho-so"); }
        if (_rt.QuetLai.Lay(Environment.TickCount64)) vic = (true, vic?.EpDu ?? false);
        if (vic == null && _dsCuoi != null && _conIcon && _luotIcon < 20 && now >= _thuLaiLuc) { vic = (false, false); _luotIcon++; }
        else if (vic != null) _luotIcon = 0;
        if (vic == null)
        {
            // #1506: lần báo trước lỗi mạng / máy chủ chưa hỗ trợ ⇒ báo lại, không đợi lượt quét sau
            if (_dsCuoi != null && _rt.BoCai.DenLucBaoLai()) try { using var may = new ApiClient(cfg.Server, cfg.Token); await _rt.BoCai.BaoAppDaCai(_dsCuoi, may, ct); } catch (ApiException e) { _log.LogDebug("Báo lại app vừa cài lỗi: {m}", e.Message); }
            return;
        }
        var (quetLai, epDu) = vic.Value;
        if (quetLai || _dsCuoi == null)
        {
            var sids = _rt.ChildSids ?? Array.Empty<string>();
            var t0 = Environment.TickCount64;
            var ds = await Task.Run(() => QuetAppWindows.Quet(sids, _tep, m => _log.LogDebug("Quét app: {m}", m)), ct);
            _dsCuoi = ds;
            // #307: tên hiển thị cho khay (mục .exe / gói Store → tên trong danh sách app) — cùng nguồn danh sách gửi máy chủ
            var ten = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var a in ds)
                foreach (var m in a.CacMuc is { Count: > 0 } c ? c : new List<string> { a.Muc })   // #645: cả mục đã gộp (launcher/game cùng hãng) cùng một tên
                    if (!string.IsNullOrWhiteSpace(m) && !string.IsNullOrWhiteSpace(a.Ten)) ten.TryAdd(m.Trim(), a.Ten.Trim());
            var goiNgoai = DanhSachApp.NhomGoiNgoai(ds);
            // Get-AppxPackage lỗi (không có app Store nào) ⇒ giữ gói ngoài WindowsApps của lượt trước, không xoá trắng
            if (goiNgoai.Count == 0 && !ds.Any(a => a.Nguon == "store") && _rt.Config?.GoiNgoaiApp is { Count: > 0 } cu) goiNgoai = cu;
            foreach (var a in ds)   // #695: exe của gói ngoài WindowsApps mang tên app ở khay
                foreach (var g in a.GoiNgoai ?? new())
                    foreach (var e in g.Skip(2)) if (!string.IsNullOrWhiteSpace(a.Ten)) ten.TryAdd(e, a.Ten.Trim());
            _rt.TenAppMay = ten;
            _rt.DatGoiNgoai(goiNgoai);
            // #690: bí danh dùng cho cả Chặn, Cho phép, Tính phút; lưu vào cấu hình khi đổi (khởi động lại có ngay)
            var nhom = DanhSachApp.NhomMuc(ds);
            _rt.DatNhomMuc(nhom);
            var tenDaCai = DanhSachApp.TenExeDaCai(ds, Environment.GetFolderPath(Environment.SpecialFolder.Windows));
            _rt.TenDaCai = new HashSet<string>(tenDaCai, StringComparer.OrdinalIgnoreCase);
            var thuMucDaCai = DanhSachApp.ThuMucDaCai(ds, Environment.GetFolderPath(Environment.SpecialFolder.Windows));
            var theoTen = DanhSachApp.TenThuMuc(ds, Environment.GetFolderPath(Environment.SpecialFolder.Windows));
            if (theoTen.Count > 0) await Task.Run(() => LapHoSo(theoTen), ct);   // trước khi công bố thư mục mới
            if (thuMucDaCai.Count > 0) { _rt.ThuMucDaCai = thuMucDaCai; if (theoTen.Count > 0) _rt.ThuMucTheoTen = theoTen; }   // quét rỗng / lỗi ⇒ giữ lần trước (không khoá hết app per-user)
            if (!CungNhom(_rt.Config?.NhomMucApp, nhom) || (thuMucDaCai.Count > 0 && (!(_rt.Config?.ThuMucDaCai ?? new()).SequenceEqual(thuMucDaCai, StringComparer.Ordinal) || !(_rt.Config?.ThuMucTheoTen ?? new()).SequenceEqual(theoTen, StringComparer.Ordinal))) || !(_rt.Config?.TenExeDaCai ?? new()).SequenceEqual(tenDaCai, StringComparer.Ordinal)
                || !CungNhom(_rt.Config?.GoiNgoaiApp, goiNgoai))
                try { _rt.Store.Update(c => { c.NhomMucApp = nhom; c.TenExeDaCai = tenDaCai; if (thuMucDaCai.Count > 0) { c.ThuMucDaCai = thuMucDaCai; if (theoTen.Count > 0) c.ThuMucTheoTen = theoTen; } c.GoiNgoaiApp = goiNgoai; }); } catch (Exception e) { _log.LogDebug("Lưu bí danh app lỗi: {m}", e.Message); }
            _rt.AppMay = XinThemChonView.Loc(ds.Select(x => new AppTrenMay { Muc = x.Muc, Ten = x.Ten }));
            _sidDaQuet = string.Join(",", sids);
            _quetLuc = now;
            _rt.GhiLuotQuet(t0, Environment.TickCount64);
            _log.LogDebug("Đã quét {n} app ({ms} ms, {s} tài khoản Con)", ds.Count, Environment.TickCount64 - t0, sids.Count);
        }
        try
        {
            using var api = new UngDungClient(cfg.Server, cfg.Token);
            var dong = new DongBoDanhSachApp(api, new KhoDanhSachApp(_rt.Store));
            var (kieu, _) = await dong.GuiAsync(_dsCuoi!, epDu, ct);
            _conIcon = dong.ConIconChoGui;
            if (kieu != KieuGuiApp.KhongDoi) _log.LogInformation("Đã gửi danh sách app ({kieu}): {n} app", kieu == KieuGuiApp.Du ? "đủ" : "phần đổi", _dsCuoi!.Count);
            _tinHieuDaXuLy = tin; _tinHieuDaXem = true;
            // #1506: máy chủ đã có danh sách app mới ⇒ báo app chính của bộ cài Ba Mẹ đã đồng ý
            if (quetLai) try { using var may = new ApiClient(cfg.Server, cfg.Token); await _rt.BoCai.BaoAppDaCai(_dsCuoi!, may, ct); } catch (ApiException e) { _log.LogDebug("Báo app vừa cài lỗi: {m}", e.Message); }
            // yêu cầu «Làm mới» đã xử lý ⇒ lưu (khởi động lại không quét/gửi đủ lại vì cùng một yêu cầu)
            if (tin?.YeuCau != null && tin.YeuCau != daGui?.YeuCau)
                try { _rt.Store.Update(c => (c.DanhSachApp ??= new()).YeuCau = tin.YeuCau); } catch { }
        }
        catch (ApiException e) when (e.StatusCode == 404)
        {
            _thoi = true;
            _log.LogInformation("Máy chủ chưa có /api/device/ung-dung (404) — thôi gửi danh sách app tới lần khởi động sau");
        }
    }
}
