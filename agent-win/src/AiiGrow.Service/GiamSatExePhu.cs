using System.Diagnostics;
using System.Diagnostics.Eventing.Reader;
using AiiGrow.Core;

namespace AiiGrow.Service;

/// <summary>
/// #1015: đọc sự kiện AppLocker 8004 (exe bị chặn) của tài khoản Con. Exe bị chặn trong lúc một app được phép đang chạy và có bằng chứng là của app đó
/// (<see cref="ExePhuAppLocker.TimCha"/>) ⇒ ghi vào cấu hình: cùng chữ ký số + sản phẩm với app cha thì tự cho (ngoại lệ Publisher), còn lại báo khay
/// («opencode-cli của OpenCode chưa được thêm» → bé xin, Ba Mẹ duyệt như app lạ) — thay cho lỗi khó hiểu của app («spawn UNKNOWN»).
/// Exe không ký: lấy băm AppLocker ngay để ngoại lệ đúng tệp đó (không mở thư mục %APPDATA% bé ghi được).
/// </summary>
public sealed class GiamSatExePhu
{
    private readonly ILogger _log;
    private readonly AgentRuntime _rt;
    private readonly AppLockerController _locker;
    private long _recordCuoi = -1;      // -1 = chưa đọc lần nào: bắt đầu từ sự kiện mới nhất (không dội lại lịch sử)
    private long _lanSau;
    private bool _daBaoLoi;
    private readonly Dictionary<string, long> _daBao = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, (long Len, DateTime Mtime, (string O, string Product)? Kq)> _ky = new(StringComparer.OrdinalIgnoreCase);

    public GiamSatExePhu(ILogger log, AgentRuntime rt, AppLockerController locker) { _log = log; _rt = rt; _locker = locker; }

    /// <summary>Gọi mỗi nhịp khi luật «Chỉ app học» đang áp thật; tự giãn 10 giây / lần đọc nhật ký.</summary>
    public void Nhip(IReadOnlyCollection<string> sids, Func<IReadOnlyList<RunningProc>> procs, ISet<string> allowed, string winDir)
    {
        BoSungBam();
        var bay = Environment.TickCount64;
        if (bay < _lanSau) return;
        _lanSau = bay + 10_000;
        List<SuKienChanAppLocker> moi;
        try { moi = DocMoi(); }
        catch (Exception e)
        {
            if (!_daBaoLoi) { _daBaoLoi = true; _log.LogWarning("Không đọc được nhật ký AppLocker ({log}): {e}", ExePhuAppLocker.LogName, e.Message); }
            return;
        }
        if (moi.Count == 0) return;
        var sidSet = new HashSet<string>(sids, StringComparer.OrdinalIgnoreCase);
        List<AppChaChay>? dang = null;
        foreach (var e in moi)
        {
            if (!sidSet.Contains(e.Sid) || !string.Equals(e.RuleName, ExePhuAppLocker.LuatHoc, StringComparison.Ordinal)) continue;
            dang ??= AppChaDangChay(procs(), allowed, winDir);
            var cha = ExePhuAppLocker.TimCha(e, dang, winDir);
            if (cha == null)
            {
                if (NenBao("le:" + e.DuongDan)) _log.LogInformation("AppLocker chặn {p} (tài khoản Con, không thấy app được phép nào là app mở nó)", e.DuongDan);
                continue;
            }
            var m = ExePhuAppLocker.TaoMuc(e, cha, DateTimeOffset.UtcNow);
            if (m.Publisher == null && _locker.BamTep(m.DuongDan) is { } h && !string.IsNullOrEmpty(h.Data)) { m.Bam = h.Data; m.Dai = h.Length; }
            var cu = _rt.Config?.ExePhu?.FirstOrDefault(x => string.Equals(x.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase));
            if (cu != null && cu.Bam != null && m.Bam == null && cu.Publisher == m.Publisher) { m.Bam = cu.Bam; m.Dai = cu.Dai; }
            try { if (_rt.Store.Update(c => c.ExePhu = ExePhuAppLocker.Gop(c.ExePhu, m)) is { } moiCfg) _rt.NapLaiConfig(moiCfg); }
            catch (Exception ex) { _log.LogDebug("Lưu exe phụ lỗi: {e}", ex.Message); }
            var ky = m.Publisher != null ? "chữ ký «" + m.Publisher + "», sản phẩm «" + m.Product + "»" : "không ký";
            if (m.TuDong)
            {
                if (NenBao("tu:" + m.DuongDan)) _log.LogWarning("AppLocker chặn exe phụ {p} của {cha} — cùng chữ ký số và sản phẩm với app cha nên tự cho chạy theo {cha} ({ky}). Mở lại {cha} là dùng được", m.DuongDan, m.TenCha, ky);
                continue;
            }
            if (ExePhuAppLocker.HieuLuc(m, allowed)) continue;   // đã cho tên này: ngoại lệ băm sẽ có ở lần áp tới
            if (!NenBao("xin:" + m.DuongDan)) continue;
            _log.LogWarning("AppLocker chặn exe phụ {p} của {cha} ({ky}) — báo bé xin Ba Mẹ thêm «{ten}»", m.DuongDan, m.TenCha, ky, ExePhuAppLocker.TenHienThi(m));
            _rt.RecordBlocked(m.Ten, ExePhuAppLocker.TenHienThi(m));
        }
    }

    /// <summary>Exe phụ không ký chưa lấy được băm lúc bị chặn (PowerShell chạy nền) ⇒ lấy ở nhịp sau.</summary>
    private void BoSungBam()
    {
        var ds = _rt.Config?.ExePhu;
        if (ds == null || !ds.Any(m => m.Publisher == null && m.Bam == null)) return;
        foreach (var m in ds.Where(m => m.Publisher == null && m.Bam == null).ToList())
        {
            if (_locker.BamTep(m.DuongDan) is not { } h || string.IsNullOrEmpty(h.Data)) continue;
            try
            {
                var moiCfg = _rt.Store.Update(c =>
                {
                    var x = c.ExePhu?.FirstOrDefault(y => string.Equals(y.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase) && y.Bam == null);
                    if (x != null) { x.Bam = h.Data; x.Dai = h.Length; }
                });
                if (moiCfg != null) _rt.NapLaiConfig(moiCfg);
            }
            catch (Exception e) { _log.LogDebug("Lưu băm exe phụ lỗi: {e}", e.Message); }
        }
    }

    private List<SuKienChanAppLocker> DocMoi()
    {
        var kq = new List<SuKienChanAppLocker>();
        var oDia = Environment.GetEnvironmentVariable("SystemDrive") is { Length: > 0 } sd ? sd : "C:";
        if (_recordCuoi < 0)
        {
            // lần đầu: chỉ lấy mốc sự kiện mới nhất
            using var r0 = new EventLogReader(new EventLogQuery(ExePhuAppLocker.LogName, PathType.LogName, "*[System[(EventID=" + ExePhuAppLocker.SuKienChan + ")]]") { ReverseDirection = true });
            using var e0 = r0.ReadEvent();
            _recordCuoi = e0?.RecordId ?? 0;
            return kq;
        }
        var q = new EventLogQuery(ExePhuAppLocker.LogName, PathType.LogName, "*[System[(EventID=" + ExePhuAppLocker.SuKienChan + ") and (EventRecordID > " + _recordCuoi + ")]]");
        using var r = new EventLogReader(q);
        for (var i = 0; i < 100; i++)
        {
            using var ev = r.ReadEvent();
            if (ev == null) break;
            if (ev.RecordId is { } id && id > _recordCuoi) _recordCuoi = id;
            string xml;
            try { xml = ev.ToXml(); } catch { continue; }
            if (ExePhuAppLocker.Doc(xml, oDia) is { } s) kq.Add(s);
        }
        return kq;
    }

    /// <summary>App được phép đang chạy trong phiên Con (cùng luật tên / thư mục với đóng-app dự phòng), kèm chữ ký số hợp lệ của exe.</summary>
    private List<AppChaChay> AppChaDangChay(IReadOnlyList<RunningProc> procs, ISet<string> allowed, string winDir)
    {
        var kq = new List<AppChaChay>();
        var tenMay = _rt.TenAppMay;
        foreach (var p in procs)
        {
            if (string.IsNullOrWhiteSpace(p.Path) || !ProcessGuard.DuocPhepTheoLuat(p.Path, allowed, winDir, _rt.TenDaCai, _rt.ThuMucDaCai)) continue;
            var exe = Path.GetFileName(p.Path).ToLowerInvariant();
            var muc = allowed.Contains(exe) ? exe : ProcessGuard.TenGoiStore(p.Path) ?? exe;
            var k = KyHopLe(p.Path);
            kq.Add(new AppChaChay(p.Id, p.Path, muc, TrayView.FriendlyAppName(muc, null, tenMay), k?.O, k?.Product));
        }
        return kq;
    }

    /// <summary>O= của người ký + ProductName khi chữ ký Authenticode HỢP LỆ (WinVerifyTrust không mạng); không ký / hỏng ⇒ null. Nhớ theo độ dài + giờ sửa.</summary>
    public (string O, string Product)? KyHopLe(string path)
    {
        FileInfo fi;
        try { fi = new FileInfo(path); if (!fi.Exists) return null; } catch { return null; }
        lock (_ky)
            if (_ky.TryGetValue(path, out var c) && c.Len == fi.Length && c.Mtime == fi.LastWriteTimeUtc) return c.Kq;
        (string O, string Product)? kq = null;
        try
        {
            if (Authenticode.MaWinTrust(path, coMang: false) == 0)
            {
                using var cert = Authenticode.ChungChiNguoiKy(path);
                var o = ExePhuAppLocker.GiaTriO(cert?.Subject);
                var prod = FileVersionInfo.GetVersionInfo(path).ProductName?.Trim();
                if (o != null && !string.IsNullOrEmpty(prod)) kq = (o, prod);
            }
        }
        catch { kq = null; }
        lock (_ky)
        {
            if (_ky.Count > 500) _ky.Clear();
            _ky[path] = (fi.Length, fi.LastWriteTimeUtc, kq);
        }
        return kq;
    }

    private bool NenBao(string khoa)
    {
        var bay = Environment.TickCount64;
        if (_daBao.Count > 300) _daBao.Clear();
        if (_daBao.TryGetValue(khoa, out var luc) && bay - luc < 10 * 60 * 1000) return false;
        _daBao[khoa] = bay;
        return true;
    }
}
