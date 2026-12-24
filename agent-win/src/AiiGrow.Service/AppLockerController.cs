using AiiGrow.Core;

namespace AiiGrow.Service;

/// <summary>Áp / gỡ luật AppLocker của AiiGrow bằng PowerShell (Set-AppLockerPolicy), bật AppIDSvc.</summary>
public sealed class AppLockerController
{
    private readonly ILogger<AppLockerController> _log;
    private IReadOnlyList<string>? _boGo;
    private string? _lastKey;
    private DateTimeOffset _nextTry = DateTimeOffset.MinValue;
    private int _docLoi;      // số lần đọc chính sách lỗi liên tiếp khi gỡ
    private bool _daBaoKhongSid;   // cảnh báo «không có tài khoản Con» một lần, không mỗi nhịp

    public AppLockerController(ILogger<AppLockerController> log) { _log = log; }

    public bool Applied { get; private set; }

    /// <summary>#1412: luật AppLocker trên máy khớp lượt <see cref="Reconcile"/> gần nhất (false = ghi / gỡ lỗi, đang chờ thử lại).</summary>
    public bool KhopLuat { get; private set; }

    private bool? _khaDung;
    private bool? _khaDungTam;
    private long _khaDungTamDen;
    /// <summary>AppLocker dùng được trên máy này không (BUG-005: Windows Home không có). Đọc một lần, nhớ cả đời dịch vụ.</summary>
    public bool KhaDung
    {
        get
        {
            if (_khaDung is { } v) return v;
            // lần kiểm trước chưa chắc (PowerShell lỗi/chậm) ⇒ dùng tạm kết quả đó 10 phút, không chạy PowerShell (≤30 giây) hai lần mỗi nhịp (review #75)
            if (_khaDungTam is { } t && Environment.TickCount64 < _khaDungTamDen) return t;
            var ed = AppLockerKhaDung.DocEditionId();
            bool? cmdlet = null;
            if (!AppLockerKhaDung.LaBanHome(ed))
            {
                var r = Shell.PowerShell("if (Get-Command Get-AppLockerPolicy -ErrorAction SilentlyContinue) { 'co' } else { 'khong' }", 30000);
                if (r.Ok) cmdlet = !r.Output.Contains("khong");
            }
            var (kq, chac) = AppLockerKhaDung.Chot(ed, cmdlet);
            // chắc chắn (Home / có cmdlet) ⇒ nhớ suốt đời dịch vụ; chưa chắc ⇒ dùng tạm 10 phút, không chạy PowerShell (≤30 giây) hai lần mỗi nhịp;
            // «không thấy cmdlet» trên bản không phải Home ⇒ vẫn coi là dùng được để còn gỡ luật đã áp (review #75)
            if (chac) _khaDung = kq;
            else { _khaDungTam = kq; _khaDungTamDen = Environment.TickCount64 + 10 * 60 * 1000; }
            if (!kq) _log.LogWarning("Máy không có AppLocker (EditionID «{ed}») — tắt AppLocker, chặn bằng cách đóng app ngoài danh sách. {g}", ed ?? "?", AppLockerKhaDung.CauGhiChu);
            else if (!chac) _log.LogWarning("Chưa thấy cmdlet AppLocker (EditionID «{ed}», cmdlet {c}) — vẫn thử áp/gỡ, kiểm lại sau 10 phút", ed ?? "?", cmdlet);
            return kq;
        }
    }

    /// <summary>Đưa AppLocker về đúng trạng thái mong muốn. Trả true nếu luật AiiGrow đang có hiệu lực.</summary>
    /// <param name="trinhDuyet">«Chặn theo lọc»: SID → trình duyệt được chạy (TrinhDuyetLoc) — chỉ những SID luật web đang áp.</param>
    /// <param name="chan">25/10: app Ba Mẹ đặt «Chặn» (Policy.BlockedApps) — có ⇒ thêm luật Deny cho SID Con ở MỌI mode (kể cả khi không «chỉ app học»).</param>
    public bool Reconcile(bool wantApply, IReadOnlyList<string> sids, IEnumerable<string> apps, IReadOnlyDictionary<string, IReadOnlyList<string>>? trinhDuyet = null,
        IReadOnlyList<AppBiChan>? chan = null, IReadOnlyList<string>? thuMucCai = null, IReadOnlyList<ExePhuMuc>? exePhu = null, IEnumerable<string>? choPhepPhu = null, IReadOnlyList<string>? boGo = null)
    {
        if (!KhaDung) { Applied = false; KhopLuat = true; return false; }   // Win Home: không áp, không gỡ, không log mỗi nhịp
        // 28/10: lần đầu sau khi dịch vụ khởi động (vd ngay sau khi tự cập nhật) — chữa máy bản cũ để lại Exe bật + Appx rỗng (Start đơ), kể cả khi
        // nhịp này không áp/gỡ (Apply/Remove cũng tự sửa + báo khi thấy chính sách cũ hỏng). Đọc/ghi lỗi ⇒ thử lại sau 60 giây, tối đa 10 lần
        // (không chạy PowerShell mỗi nhịp 5 giây — review #170)
        if (!_daKiemAppx && Environment.TickCount64 >= _appxThuLaiLuc)
        {
            _daKiemAppx = KiemSuaAppx("khởi động") != null || ++_appxLoi >= 10;
            if (_daKiemAppx) KiemDonDem("khởi động", gioiHan: true);
            _appxThuLaiLuc = Environment.TickCount64 + 60_000;
        }
        var list = apps.Select(AppLockerXml.NormalizeExe).Where(a => a != null).Select(a => a!).OrderBy(a => a).ToList();
        var ds = sids.Where(AppLockerXml.IsValidSid).ToList();
        var luatChan = chan is { Count: > 0 } ? ChanAppThat.LuatAppLocker(chan, Environment.GetFolderPath(Environment.SpecialFolder.Windows), ProcessGuard.DefaultSafeDirs(), BamAppLocker) : new List<LuatChanApp>();
        var want = (wantApply || luatChan.Count > 0) && ds.Count > 0;
        if (ds.Count > 0) _daBaoKhongSid = false;
        if (wantApply && ds.Count == 0 && !_daBaoKhongSid)
        {
            _daBaoKhongSid = true;
            _log.LogWarning("Chặn thật: máy không có tài khoản Con nào (không có tài khoản không phải quản trị) — chưa áp được AppLocker");
        }
        var td = want && trinhDuyet != null
            ? ds.Where(trinhDuyet.ContainsKey).ToDictionary(s => s, s => (IReadOnlyList<string>)trinhDuyet[s].OrderBy(x => x, StringComparer.OrdinalIgnoreCase).ToList(), StringComparer.OrdinalIgnoreCase)
            : new Dictionary<string, IReadOnlyList<string>>(StringComparer.OrdinalIgnoreCase);
        var boCai = want && wantApply ? BoCaiBamAppLocker() : null;   // #777: băm AppLocker của bộ cài AiiGrow đã cài (chưa có ⇒ nhịp sau)
        var tapPhu = want && wantApply && exePhu is { Count: > 0 } ? AppLockerXml.TapChoPhep(choPhepPhu ?? apps) : null;   // #1015: cùng tập cho vân tay và lúc sinh luật
        var vtPhu = tapPhu != null ? ExePhuAppLocker.VanTay(exePhu, tapPhu) : "";
        var key = want ? (boCai == null ? "" : "bc=" + string.Join(",", boCai.Select(b => b.Data)) + "|") + string.Join(";", ds) + "|" + (wantApply ? string.Join(",", list) + "#" + (thuMucCai == null ? "-" : string.Join(",", thuMucCai)) : "-") + "|" + ChanAppThat.VanTay(luatChan) + "|" + string.Join(";", td.OrderBy(x => x.Key).Select(x => x.Key + "=" + string.Join(",", x.Value))) : "off";
        _boGo = boGo;   // #1406: Apply đọc khi sinh luật
        if (want && wantApply && boGo is { Count: > 0 }) key += "|bg=" + string.Join(",", boGo);
        if (vtPhu.Length > 0) key += "|phu=" + vtPhu;
        KhopLuat = key == _lastKey;
        if (KhopLuat) return Applied;
        if (DateTimeOffset.UtcNow < _nextTry) return Applied;

        bool ok = want ? Apply(ds, list, td, wantApply, luatChan, thuMucCai, boCai, wantApply ? exePhu : null, tapPhu) : Remove();
        if (ok) { _lastKey = key; Applied = want; KhopLuat = true; }
        else _nextTry = DateTimeOffset.UtcNow.AddSeconds(60);
        return Applied;
    }

    private bool _daKiemAppx;
    private int _appxLoi;
    private long _appxThuLaiLuc;

    /// <summary>Đọc chính sách AppLocker thật; Exe bật mà Appx rỗng ⇒ ghi lại chính sách đó + luật Appx mặc định (Set-AppLockerPolicy ghi đè cả chính sách cục bộ bằng bản vừa đọc + luật mới), khởi động lại tiến trình
    /// Start / Search để Windows nạp lại, ghi log «da-sua-appx» + sự kiện da_sua_appx lên máy chủ. Trả null khi đọc lỗi (thử lại ở nhịp sau),
    /// false khi chính sách ổn, true khi vừa sửa.</summary>
    private bool? KiemSuaAppx(string luc)
    {
        try
        {
            Directory.CreateDirectory(Paths.DataDir);
            var cu = ReadExisting(out var loi);
            if (loi) return null;
            if (!AppLockerXml.ThieuAppx(cu)) return false;
            var file = Path.Combine(Paths.DataDir, "applocker-appx.xml");
            File.WriteAllText(file, AppLockerXml.SuaAppx(cu!), new System.Text.UTF8Encoding(false));
            var set = Shell.PowerShell("Set-AppLockerPolicy -XmlPolicy " + Shell.PsQuote(file));
            if (!set.Ok) { _log.LogError("da-sua-appx LỖI: không ghi được luật Appx ({luc}): {e}", luc, set.Error); return null; }
            BaoDaSuaAppx(luc);
            return true;
        }
        catch (Exception e)
        {
            _log.LogError(e, "da-sua-appx LỖI ({luc})", luc);
            return null;
        }
    }

    /// <summary>Chính sách AppLocker rỗng hoàn toàn mà tệp đệm <c>System32\AppLocker\*.AppLocker</c> còn (máy cài lại bản cũ ⇒ Start/Search bị khoá dù chính sách rỗng): xoá đệm, nạp lại,
    /// khởi động lại Start/Search, log «da-don-dem-applocker» + sự kiện da_don_dem_applocker. Chính sách còn luật (của quản trị) ⇒ không đụng; đọc lỗi ⇒ không đụng.</summary>
    /// <param name="gioiHan">#1016: lượt lúc dịch vụ khởi động — tối đa một lần dọn THÀNH CÔNG mỗi 24 giờ (dịch vụ khởi động lại nhiều lần không dọn + kết thúc
    /// shell mỗi lần). Lượt sau khi gỡ luật (chính sách vừa thành rỗng) không giới hạn.</param>
    private bool KiemDonDem(string luc, bool gioiHan = false)
    {
        try
        {
            Directory.CreateDirectory(Paths.DataDir);
            if (AppLockerDem.SoTepDem() == 0) return false;   // máy khoẻ: không có tệp đệm chính sách ⇒ không chạy PowerShell, không đụng gì
            // #1016: đã dọn trong 24 giờ qua ⇒ thôi (Windows dựng lại đệm cho chính sách rỗng ⇒ trước đây mỗi lần khởi động / gỡ luật lại dọn + kết thúc shell của bé)
            if (gioiHan && !AppLockerDem.NenDon(DocLanDonDem(), DateTimeOffset.UtcNow)) return false;
            var cu = AppLockerDem.DocHieuLuc(out var loi);    // hiệu lực (cục bộ + GPO), không riêng chính sách cục bộ
            if (!AppLockerDem.CanDon(loi, cu)) return false;
            var n = AppLockerDem.DonTrenMay(out var conKet);
            if (n <= 0) return false;
            // đếm trước khi AppIDSvc chạy lại: còn tệp bị khoá ⇒ không ghi mốc (lần khởi động sau dọn nốt); tệp AppIDSvc tự dựng lại sau đó không chặn mốc
            if (conKet == 0) GhiLanDonDem();
            Thread.Sleep(3000);
            var shell = KhoiDongLaiShell();
            _log.LogWarning("da-don-dem-applocker: chính sách rỗng mà tệp đệm AppLocker cũ còn (Start/Search bị khoá) — đã xoá {n} tệp ({luc}), khởi động lại {s} tiến trình Start/Search", n, luc, shell);
            try
            {
                new ConfigStore().Update(c => c.Queue.Add(new SuKien
                {
                    Loai = "da_don_dem_applocker",
                    ChiTiet = new() { ["may"] = Environment.MachineName, ["luc"] = luc, ["tep"] = n.ToString(), ["ban"] = TuCapNhat.BanHienTai().ToString(3) },
                }));
            }
            catch (Exception e) { _log.LogDebug("Ghi sự kiện da_don_dem_applocker lỗi: {e}", e.Message); }
            return true;
        }
        catch (Exception e)
        {
            _log.LogError(e, "da-don-dem-applocker LỖI ({luc})", luc);
            return false;
        }
    }

    private static string TepLanDonDem => Path.Combine(Paths.DataDir, "lan-don-dem-applocker.txt");

    private static DateTimeOffset? DocLanDonDem()
    {
        // mốc kèm số bản dịch vụ: cài bản khác (cài lại bản cũ để lại đệm) ⇒ không giới hạn
        try
        {
            if (!File.Exists(TepLanDonDem)) return null;
            var p = File.ReadAllText(TepLanDonDem).Trim().Split(' ');
            if (p.Length != 2 || p[1] != TuCapNhat.BanHienTai().ToString(3)) return null;
            return DateTimeOffset.TryParse(p[0], System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.RoundtripKind, out var t) ? t : null;
        }
        catch { return null; }
    }

    private void GhiLanDonDem()
    {
        try { File.WriteAllText(TepLanDonDem, DateTimeOffset.UtcNow.ToString("o", System.Globalization.CultureInfo.InvariantCulture) + " " + TuCapNhat.BanHienTai().ToString(3)); }
        catch (Exception e) { _log.LogDebug("Ghi mốc dọn đệm AppLocker lỗi: {e}", e.Message); }
    }

    /// <summary>Máy vừa thoát trạng thái Exe bật + Appx rỗng: khởi động lại Start/Search (tiến trình cũ đã bị từ chối), log «da-sua-appx», sự kiện da_sua_appx.</summary>
    private void BaoDaSuaAppx(string luc)
    {
        Thread.Sleep(3000);   // chờ AppID nạp chính sách mới, kẻo Start mở lại ngay vẫn bị xét theo chính sách cũ (review #170)
        var n = KhoiDongLaiShell();
        _log.LogWarning("da-sua-appx: AppLocker chặn Exe mà thiếu luật Appx (Start/Search của Windows bị chặn) — đã sửa ({luc}), khởi động lại {n} tiến trình Start/Search", luc, n);
        try
        {
            new ConfigStore().Update(c => c.Queue.Add(new SuKien
            {
                Loai = "da_sua_appx",
                ChiTiet = new() { ["may"] = Environment.MachineName, ["luc"] = luc, ["ban"] = TuCapNhat.BanHienTai().ToString(3) },
            }));
        }
        catch (Exception e) { _log.LogDebug("Ghi sự kiện da_sua_appx lỗi: {e}", e.Message); }
    }

    /// <summary>#1016: KHÔNG có TextInputHost (bộ gõ / bàn phím ảo của Windows) — kết thúc nó lúc bé đang gõ (UniKey) là mất phím; tiến trình đang chạy được
    /// thì không bị chính sách chặn, không cần khởi động lại.</summary>
    internal static readonly string[] ShellKhoiDongLai = { "StartMenuExperienceHost", "SearchHost", "SearchApp", "ShellExperienceHost" };

    /// <summary>Đóng tiến trình shell dạng gói ở mọi phiên — Windows tự mở lại ngay, lần này qua luật Appx mới. Không đụng explorer.</summary>
    private static int KhoiDongLaiShell()
    {
        var n = 0;
        foreach (var ten in ShellKhoiDongLai)
            foreach (var p in System.Diagnostics.Process.GetProcessesByName(ten))
            {
                try { p.Kill(); n++; } catch { }
                finally { p.Dispose(); }
            }
        return n;
    }

    private string? ReadExisting() => ReadExisting(out _);

    /// <param name="loi">true = KHÔNG đọc được (PowerShell lỗi/hết giờ, không đọc được tệp) — khác với «đọc được, chưa có chính sách».</param>
    private string? ReadExisting(out bool loi)
    {
        loi = false;
        var tmp = Path.Combine(Paths.DataDir, "applocker-current.xml");
        var r = Shell.PowerShell("Get-AppLockerPolicy -Local -Xml | Out-File -Encoding utf8 -FilePath " + Shell.PsQuote(tmp));
        if (!r.Ok) { _log.LogWarning("Đọc AppLocker hiện tại lỗi: {e}", r.Error); loi = true; return null; }
        try { return File.ReadAllText(tmp); } catch { loi = true; return null; }
    }

    private bool Apply(List<string> sids, List<string> apps, IReadOnlyDictionary<string, IReadOnlyList<string>> trinhDuyet, bool hoc = true, List<LuatChanApp>? chan = null, IReadOnlyList<string>? thuMucCai = null, IReadOnlyList<(string Data, long Length, string SourceFile)>? boCai = null, IReadOnlyList<ExePhuMuc>? exePhu = null, ISet<string>? tapPhu = null)
    {
        try
        {
            Directory.CreateDirectory(Paths.DataDir);
            // Đọc lỗi ⇒ chưa ghi (Merge(null) đè mất luật AppLocker sẵn có của quản trị), Reconcile thử lại sau 60 giây;
            // lỗi DocLoiToiDa lần liền ⇒ coi như máy chưa có chính sách, ghi như trước
            var cu = ReadExisting(out var loiDoc);
            _docLoi = loiDoc ? _docLoi + 1 : 0;
            if (loiDoc && _docLoi < AppLockerXml.DocLoiToiDa) return false;
            var opt = new AppLockerOptions { ChildSids = sids, AllowedApps = apps, ThuMucCai = thuMucCai, TrinhDuyetTheoSid = trinhDuyet, BoCaiBam = boCai, ExePhu = exePhu, ChoPhepExePhu = tapPhu, BoGo = _boGo };
            var xml = chan is { Count: > 0 } ? AppLockerXml.MergeChanApp(cu, sids, chan, hoc ? opt : null) : AppLockerXml.Merge(cu, opt);
            // chỉ khi đệm đã biên dịch còn (AppID đang áp đúng chính sách này); đệm bị xoá ⇒ ghi lại để AppID dựng lại đệm
            if (!loiDoc && AppLockerXml.CungChinhSach(cu, xml) && (AppLockerDem.SoTepDem() > 0 || AppLockerDem.ChinhSachRong(xml)))
            {
                // #1016: chính sách trên máy đã đúng hệt (dịch vụ vừa khởi động lại, đọc lại cùng luật) ⇒ không ghi lại: Set-AppLockerPolicy làm AppID nạp lại
                // chính sách, app dạng gói đang chạy (Widgets…) có thể sập — Event Log máy test 05/12 «áp lại AppLocker» lặp lại
                EnsureAppIdSvc();
                _docLoi = 0;
                _log.LogInformation("AppLocker đã đúng ({soTk} tài khoản, {n} app) — không ghi lại", sids.Count, hoc ? apps.Count : 0);
                return true;
            }
            var file = Path.Combine(Paths.DataDir, "applocker-aii.xml");
            File.WriteAllText(file, xml, new System.Text.UTF8Encoding(false));
            var set = Shell.PowerShell("Set-AppLockerPolicy -XmlPolicy " + Shell.PsQuote(file));
            if (!set.Ok) { _log.LogError("Set-AppLockerPolicy lỗi: {e}", set.Error); return false; }
            // chính sách cũ (bản ≤0.2.10) chặn Start/Search, bản vừa ghi đã có luật Appx (GiuShellChay) ⇒ khởi động lại shell + báo
            if (AppLockerXml.ThieuAppx(cu) && !AppLockerXml.ExeChanShell(xml)) BaoDaSuaAppx("áp Chặn thật");
            EnsureAppIdSvc();
            _docLoi = 0;
            _log.LogInformation("Đã áp AppLocker cho {soTk} tài khoản với {n} app; trình duyệt (web lọc) cho {td} tài khoản{chan}", sids.Count, hoc ? apps.Count : 0, trinhDuyet.Count, chan is { Count: > 0 } ? $", {chan.Count} luật chặn app" : "");
            return true;
        }
        catch (Exception e)
        {
            _log.LogError(e, "Áp AppLocker lỗi");
            return false;
        }
    }

    private bool Remove()
    {
        try
        {
            Directory.CreateDirectory(Paths.DataDir);
            var existing = ReadExisting(out var loi);
            _docLoi = loi ? _docLoi + 1 : 0;
            switch (AppLockerXml.XetGo(loi, existing, _docLoi))
            {
                case AppLockerXml.BuocGo.ThuLai: return false;     // Reconcile hẹn thử lại sau 60 giây
                case AppLockerXml.BuocGo.Xong:
                    if (loi) _log.LogWarning("Đọc AppLocker lỗi {n} lần liền — coi như máy không có AppLocker, thôi gỡ", _docLoi);
                    _docLoi = 0;   // lần gỡ sau đếm lại từ đầu, không bỏ cuộc ngay ở lần đọc lỗi đầu tiên
                    return true;
            }
            var file = Path.Combine(Paths.DataDir, "applocker-aii.xml");
            var moi = AppLockerXml.RemoveOurs(existing!);
            if (AppLockerXml.CungChinhSach(existing, moi))
            {
                // #1016: không có luật AiiGrow nào để gỡ ⇒ không ghi lại; đệm cũ còn (máy cài lại bản cũ) thì vẫn dọn, theo giới hạn lượt khởi động
                _docLoi = 0;
                if (AppLockerDem.ChinhSachRong(moi)) KiemDonDem("gỡ luật", gioiHan: true);
                return true;
            }
            File.WriteAllText(file, moi, new System.Text.UTF8Encoding(false));
            var set = Shell.PowerShell("Set-AppLockerPolicy -XmlPolicy " + Shell.PsQuote(file));
            if (!set.Ok) { _log.LogError("Gỡ AppLocker lỗi: {e}", set.Error); return false; }
            if (AppLockerXml.ThieuAppx(existing) && !AppLockerXml.ExeChanShell(moi)) BaoDaSuaAppx("gỡ luật");
            _log.LogInformation("Đã gỡ luật AppLocker của AiiGrow");
            if (AppLockerDem.ChinhSachRong(moi)) KiemDonDem("gỡ luật");
            return true;
        }
        catch (Exception e)
        {
            _log.LogError(e, "Gỡ AppLocker lỗi");
            return false;
        }
    }

    private readonly Dictionary<string, (DauTep Dau, long Luc, (string, long, string)? Kq, long HetLuc)> _bamAl = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _dangBamAl = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>#777: băm AppLocker của AiiGrow.Setup.exe đã cài (bản chính thức máy này chạy). Chưa có / không có tệp ⇒ null.</summary>
    private IReadOnlyList<(string Data, long Length, string SourceFile)>? BoCaiBamAppLocker()
    {
        var ds = new List<(string Data, long Length, string SourceFile)>();
        void Them(string tep) { var h = BamAppLocker(tep); if (h != null && !string.IsNullOrEmpty(h.Value.Data)) ds.Add(h.Value); }
        Them(Path.Combine(Paths.InstallDir, Paths.SetupExeName));
        try
        {
            // bản mới máy chủ phát dịch vụ đã tin để tự cập nhật (chữ ký ghim / sha256 manifest khi chưa ghim) ⇒ bé chạy tay bản này cũng được
            if (Directory.Exists(UpdateWorker.ThuMuc))
                foreach (var f in Directory.GetFiles(UpdateWorker.ThuMuc, "AiiGrow-Setup-*.exe").OrderByDescending(x => File.GetLastWriteTimeUtc(x)).Take(1))
                    if (BamTepCache.Chung.Bam(f) is { } sha && BoCaiAiiGrow.BamTinCay.Contains(sha, StringComparer.OrdinalIgnoreCase)) Them(f);   // chỉ tệp đã được tin (chữ ký ghim hợp lệ, hoặc khi chưa ghim chứng chỉ: khớp sha256 manifest máy chủ — UpdateWorker) — không phải mọi tệp trong thư mục
        }
        catch { /* không đọc được thư mục cập nhật: chỉ còn bộ cài đã cài */ }
        return ds.Count > 0 ? ds : null;
    }

    /// <summary>#1015: băm AppLocker của exe phụ bị chặn (cùng bộ nhớ đệm / luồng nền với <see cref="BamAppLocker"/>): chưa có ⇒ null, hỏi lại nhịp sau.</summary>
    public (string Data, long Length, string SourceFile)? BamTep(string path) => BamAppLocker(path);

    /// <summary>Băm AppLocker của tệp (Get-AppLockerFileInformation ⇒ New-AppLockerPolicy -RuleType Hash: băm Authenticode SHA256 mà AppLocker so,
    /// KHÔNG phải SHA-256 phẳng của tệp). Chưa có ⇒ đọc ở luồng nền (PowerShell vài giây/tệp không chặn vòng thực thi — review #126), trả null lần này:
    /// luật đường dẫn áp ngay, luật băm thêm ở nhịp sau (vân tay luật đổi ⇒ ghi lại). Lỗi ⇒ thử lại sau 10 phút. Tệp không có ⇒ null.</summary>
    private (string Data, long Length, string SourceFile)? BamAppLocker(string path)
    {
        // #1214: khoá theo dấu nội dung (mã tệp NTFS + USN), không chỉ cỡ + giờ sửa. Thành công: giữ tới khi dấu đổi (ổ không có USN: tới DauTep.HanKhongChacMs). Lỗi: thử lại sau 10 phút.
        if (DauTep.Doc(path) is not { } dau) return null;
        (string, long, string)? cu = null;
        lock (_bamAl)
        {
            var bay = Environment.TickCount64;
            if (_bamAl.TryGetValue(path, out var c) && c.Dau == dau)
            {
                if (c.Kq != null ? DauTep.DungLai(c.Dau, c.Luc, dau, bay) : bay < c.HetLuc) return c.Kq;
                cu = c.Kq;   // ổ không có USN, quá hạn tin dấu: đọc lại ở nền, nhịp này giữ băm cũ (luật không biến mất rồi ghi lại policy)
            }
            if (!_dangBamAl.Add(path)) return cu;
        }
        Task.Run(() =>
        {
            (string, long, string)? kq = null;
            try
            {
                var r = Shell.PowerShell("Get-AppLockerFileInformation -Path " + Shell.PsQuote(path) + " | New-AppLockerPolicy -RuleType Hash -User Everyone -Xml", 60000);
                if (r.Ok)
                {
                    var fh = System.Xml.Linq.XDocument.Parse(r.Output.Trim()).Descendants("FileHash").FirstOrDefault();
                    if (fh != null && long.TryParse((string?)fh.Attribute("SourceFileLength"), out var len))
                        kq = ((string?)fh.Attribute("Data") ?? "", len, (string?)fh.Attribute("SourceFileName") ?? Path.GetFileName(path));
                }
                else _log.LogDebug("Đọc băm AppLocker của {p} lỗi: {e}", path, r.Error);
            }
            catch (Exception e) { _log.LogDebug("Đọc băm AppLocker của {p} lỗi: {e}", path, e.Message); }
            finally
            {
                lock (_bamAl)
                {
                    _bamAl[path] = (dau, Environment.TickCount64, kq, Environment.TickCount64 + 10 * 60 * 1000);
                    _dangBamAl.Remove(path);
                }
            }
        });
        return cu;
    }

    private static void EnsureAppIdSvc()
    {
        Shell.PowerShell("try { Set-Service -Name AppIDSvc -StartupType Automatic } catch {}; try { Start-Service -Name AppIDSvc } catch {}", 60000);
    }
}
