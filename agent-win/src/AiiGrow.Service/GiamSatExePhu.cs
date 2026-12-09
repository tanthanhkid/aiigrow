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
    private readonly Dictionary<string, (long Len, DateTime Mtime, (string O, string Product, string? Goc)? Kq)> _ky = new(StringComparer.OrdinalIgnoreCase);

    public GiamSatExePhu(ILogger log, AgentRuntime rt, AppLockerController locker) { _log = log; _rt = rt; _locker = locker; }

    /// <summary>Sự kiện của tài khoản Con KHÁC phiên đang xét (chuyển người dùng nhanh): giữ lại tới khi phiên đó được xét, tối đa 10 phút.</summary>
    private readonly List<(SuKienChanAppLocker E, long Luc)> _treo = new();
    /// <summary>Lời xin chờ báo khay: khay chỉ có MỘT ô «app vừa bị chặn» ⇒ mỗi nhịp báo một, không ghi đè nhau.</summary>
    private readonly Queue<ExePhuMuc> _choBao = new();

    /// <summary>Gọi mỗi nhịp khi luật «Chỉ app học» đang áp thật; tự giãn 10 giây / lần đọc nhật ký. <paramref name="sidPhien"/>: SID tài khoản của phiên
    /// có <paramref name="procs"/> (null = không rõ ⇒ xét mọi SID Con).</summary>
    public void Nhip(IReadOnlyCollection<string> sids, string? sidPhien, Func<IReadOnlyList<RunningProc>> procs, ISet<string> allowed, string winDir)
    {
        BaoMot(allowed);
        var bay = Environment.TickCount64;
        if (bay < _lanSau) return;
        _lanSau = bay + 10_000;
        BoSungBam();
        List<SuKienChanAppLocker> moi;
        try { moi = DocMoi(); }
        catch (Exception e)
        {
            if (!_daBaoLoi) { _daBaoLoi = true; _log.LogWarning("Không đọc được nhật ký AppLocker ({log}): {e}", ExePhuAppLocker.LogName, e.Message); }
            return;
        }
        var sidSet = new HashSet<string>(sids, StringComparer.OrdinalIgnoreCase);
        var xet = new List<SuKienChanAppLocker>();
        foreach (var e in _treo.Where(t => bay - t.Luc < 10 * 60 * 1000).Select(t => t.E).Concat(moi))
        {
            if (!sidSet.Contains(e.Sid) || !string.Equals(e.RuleName, ExePhuAppLocker.LuatHoc, StringComparison.Ordinal)) continue;
            xet.Add(e);
        }
        var treoCu = _treo.ToDictionary(t => t.E, t => t.Luc);
        _treo.Clear();
        if (xet.Count == 0) return;
        List<AppChaChay>? dang = null;
        foreach (var e in xet)
        {
            try { XetMot(e, sidPhien, procs, allowed, winDir, bay, treoCu, ref dang); }
            catch (Exception ex) { _log.LogDebug("Xét sự kiện AppLocker {p} lỗi: {e}", e.DuongDan, ex.Message); }
        }
        BaoMot(allowed);
    }

    private void XetMot(SuKienChanAppLocker e, string? sidPhien, Func<IReadOnlyList<RunningProc>> procs, ISet<string> allowed, string winDir, long bay,
        Dictionary<SuKienChanAppLocker, long> treoCu, ref List<AppChaChay>? dang)
    {
        {
            if (sidPhien != null && !string.Equals(e.Sid, sidPhien, StringComparison.OrdinalIgnoreCase))
            {
                if (_treo.Count < 100) _treo.Add((e, treoCu.TryGetValue(e, out var l) ? l : bay));
                return;
            }
            dang ??= AppChaDangChay(procs(), allowed, winDir);
            var cha = ExePhuAppLocker.TimCha(e, dang, winDir);
            if (cha == null)
            {
                if (NenBao("le:" + e.DuongDan)) _log.LogInformation("AppLocker chặn {p} (tài khoản Con, không thấy app được phép nào là app mở nó)", e.DuongDan);
                return;
            }
            var m = ExePhuAppLocker.TaoMuc(e, cha, DateTimeOffset.UtcNow);
            var cu = _rt.Config?.ExePhu?.FirstOrDefault(x => string.Equals(x.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase));
            var banMoi = m.XinDuyet && allowed.Contains(m.Ten) ? ExePhuAppLocker.BanMoiCuaMucDaDuyet(m, _rt.Config?.ExePhu, allowed) : null;
            if (m.XinDuyet && allowed.Contains(m.Ten) && banMoi == null && !(cu is { XinDuyet: true } && cu.Bam != null && cu.Bam == m.Bam))
            {
                // tên này đã được cho nhưng ĐÚNG tệp này chưa từng được Ba Mẹ duyệt (game đổi tên thành exe phụ đã cho, hoặc exe phụ KHÔNG ký vừa cập nhật):
                // không tự thêm ngoại lệ — Ba Mẹ duyệt lại tên đã cho cũng không đổi gì nên chỉ ghi nhật ký.
                // #1015 08/12: bản mới của đúng exe Ba Mẹ đã duyệt (cùng chữ ký + sản phẩm + tên gốc — OpenCode cập nhật sang CLI\<bản mới>) thì nhận ở trên.
                if (NenBao("khac:" + m.DuongDan)) _log.LogWarning("AppLocker chặn {p} của {cha}: tên «{ten}» đã được cho nhưng tệp này khác tệp Ba Mẹ đã duyệt (SHA-256 {bam}) — giữ chặn", m.DuongDan, m.TenCha, m.Ten, m.Bam ?? "?");
                return;
            }
            if (cu != null && (banMoi == null ? cu.Bam == (m.Bam ?? cu.Bam) : m.Bam != null && cu.Bam == m.Bam) && cu.Publisher == m.Publisher && cu.Cha == m.Cha && cu.TuDong == m.TuDong && cu.XinDuyet == m.XinDuyet
                && DateTimeOffset.UtcNow - cu.Luc < TimeSpan.FromHours(1))
                m = cu;   // không đổi gì: không ghi lại cấu hình mỗi sự kiện (app thử mở lại liên tục)
            else if (m.Bam != null) { try { m.Dai = Math.Max(1, new FileInfo(m.DuongDan).Length); } catch { m.Dai = 1; } }
            else if (ExePhuAppLocker.CanBam(m) && _locker.BamTep(m.DuongDan) is { } h && !string.IsNullOrEmpty(h.Data)) { m.Bam = h.Data; m.Dai = h.Length; }   // sự kiện thiếu FileHash
            if (banMoi != null && m.Bam == null && !ExePhuAppLocker.TheoChuKy(m))
            {
                // bản mới mà chưa lấy được băm (tệp đang bị ghi khi cập nhật): không ghi mục rỗng (cập nhật tại chỗ sẽ mất băm cũ) — lần chặn sau thử lại
                if (NenBao("chuabam:" + m.DuongDan)) _log.LogWarning("AppLocker chặn {p} của {cha}: bản mới của «{ten}» chưa lấy được băm — thử lại ở lần chặn sau", m.DuongDan, m.TenCha, m.Ten);
                return;
            }
            if (banMoi != null && !string.Equals(banMoi.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase) && NenBao("moi:" + m.DuongDan))
                _log.LogWarning("AppLocker chặn {p} của {cha}: bản mới của «{ten}» Ba Mẹ đã cho ({cu}) — cùng chữ ký «{pub}», sản phẩm «{prod}», tên gốc «{bin}» ⇒ cho theo băm tệp mới",
                    m.DuongDan, m.TenCha, m.Ten, banMoi.DuongDan, m.Publisher, m.Product, m.Binary);
            if (!ReferenceEquals(m, cu))
            {
                var luu = m;
                // bản mới của exe đã duyệt ở thư mục khác ⇒ thay mục cũ (không dồn mỗi bản một mục, đẩy mục của app khác ra khỏi giới hạn ToiDa)
                // (tệp cũ còn trên máy thì giữ — có thể cả hai bản cùng được dùng)
                var thay = banMoi != null && !string.Equals(banMoi.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase) && !File.Exists(banMoi.DuongDan) ? banMoi.DuongDan : null;
                try
                {
                    if (_rt.Store.Update(c => c.ExePhu = ExePhuAppLocker.Gop(thay == null ? c.ExePhu : c.ExePhu?.Where(x => !string.Equals(x.DuongDan, thay, StringComparison.OrdinalIgnoreCase)), luu, allowed)) is { } moiCfg)
                        _rt.NapLaiConfig(moiCfg);
                }
                catch (Exception ex) { _log.LogDebug("Lưu exe phụ lỗi: {e}", ex.Message); }
            }
            var ky = (m.Publisher != null ? "chữ ký «" + m.Publisher + "», sản phẩm «" + m.Product + "», tên gốc «" + m.Binary + "»" : "không ký")
                + (m.Bam != null ? ", SHA-256 " + m.Bam : "");
            if (m.TuDong)
            {
                if (NenBao("tu:" + m.DuongDan)) _log.LogWarning("AppLocker chặn exe phụ {p} của {cha} — cùng chữ ký số và sản phẩm với app cha nên tự cho chạy theo {cha} ({ky}). Mở lại {cha} là dùng được", m.DuongDan, m.TenCha, ky);
                return;
            }
            if (ExePhuAppLocker.HieuLuc(m, allowed))
            {
                // đã cho tên này: ngoại lệ (băm đúng tệp này) có ở lần áp tới — gồm bản mới của exe đã duyệt (BanMoiCuaMucDaDuyet), không hỏi lại Ba Mẹ
                if (NenBao("cu:" + m.DuongDan)) _log.LogWarning("AppLocker chặn {p} của {cha} — «{ten}» đã được Ba Mẹ cho ({ky}); thêm ngoại lệ đúng tệp này, mở lại {cha} là dùng được", m.DuongDan, m.TenCha, m.Ten, ky);
                return;
            }
            if (!NenBao("xin:" + m.DuongDan)) return;
            _log.LogWarning("AppLocker chặn exe phụ {p} của {cha} ({ky}) — báo bé xin Ba Mẹ thêm «{ten}»", m.DuongDan, m.TenCha, ky, ExePhuAppLocker.TenHienThi(m));
            if (_choBao.Count < 20 && !_choBao.Any(x => string.Equals(x.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase))) _choBao.Enqueue(m);
        }
    }

    private long _baoLuc;

    /// <summary>Báo khay một lời xin (cách nhau ≥15 giây để bé thấy từng cái); mục Ba Mẹ đã cho trong lúc chờ thì bỏ.</summary>
    private void BaoMot(ISet<string> allowed)
    {
        var bay = Environment.TickCount64;
        if (_choBao.Count == 0 || bay - _baoLuc < 15_000) return;
        while (_choBao.Count > 0)
        {
            var m = _choBao.Dequeue();
            if (ExePhuAppLocker.HieuLuc(m, allowed)) continue;
            _rt.RecordBlocked(m.Ten, ExePhuAppLocker.TenHienThi(m));
            _baoLuc = bay;
            return;
        }
    }

    /// <summary>Exe phụ chưa có băm (sự kiện thiếu FileHash; PowerShell lấy băm chạy nền) ⇒ lấy ở nhịp sau.</summary>
    private void BoSungBam()
    {
        var ds = _rt.Config?.ExePhu;
        if (ds == null || !ds.Any(ExePhuAppLocker.CanBam)) return;
        foreach (var m in ds.Where(m => ExePhuAppLocker.CanBam(m) && File.Exists(m.DuongDan)).ToList())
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

    private static string OsDrive => Environment.GetEnvironmentVariable("SystemDrive") is { Length: > 0 } sd ? sd : "C:";

    private List<SuKienChanAppLocker> DocMoi()
    {
        var kq = new List<SuKienChanAppLocker>();
        var oDia = OsDrive;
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
            if (ExePhuAppLocker.Doc(xml, oDia, Directory.Exists) is { } s) kq.Add(s);
        }
        if (kq.Count == 0)
        {
            // nhật ký bị xoá ⇒ số bản ghi đếm lại từ 1: mốc cũ cao hơn mọi bản ghi mới ⇒ đặt lại theo bản ghi mới nhất
            using var rn = new EventLogReader(new EventLogQuery(ExePhuAppLocker.LogName, PathType.LogName, "*[System[(EventID=" + ExePhuAppLocker.SuKienChan + ")]]") { ReverseDirection = true });
            using var en = rn.ReadEvent();
            var moiNhat = en?.RecordId ?? 0;
            if (moiNhat < _recordCuoi) _recordCuoi = moiNhat;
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
    public (string O, string Product, string? Goc)? KyHopLe(string path)
    {
        FileInfo fi;
        try { fi = new FileInfo(path); if (!fi.Exists) return null; } catch { return null; }
        lock (_ky)
            if (_ky.TryGetValue(path, out var c) && c.Len == fi.Length && c.Mtime == fi.LastWriteTimeUtc) return c.Kq;
        (string O, string Product, string? Goc)? kq = null;
        try
        {
            if (Authenticode.MaWinTrust(path, coMang: false) == 0)
            {
                using var cert = Authenticode.ChungChiNguoiKy(path);
                var o = ExePhuAppLocker.GiaTriO(cert?.Subject);
                var vi = FileVersionInfo.GetVersionInfo(path);
                var prod = vi.ProductName?.Trim();
                if (o != null && !string.IsNullOrEmpty(prod)) kq = (o, prod, string.IsNullOrWhiteSpace(vi.OriginalFilename) ? null : vi.OriginalFilename.Trim());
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
