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
    private readonly ChoQuetLai _choQuet = new();
    private long _recordCuoi = -1;      // -1 = chưa đọc lần nào: bắt đầu từ sự kiện mới nhất (không dội lại lịch sử)
    private long _lanSau;
    private bool _daBaoLoi;
    private readonly Dictionary<string, long> _daBao = new(StringComparer.OrdinalIgnoreCase);
    private static readonly Dictionary<string, (DauTep Dau, long Luc, TrangThaiKy TrangThai, (string O, string Product, string? Goc)? Kq)> _ky = new(StringComparer.OrdinalIgnoreCase);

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
            try { XetMot(e, sidPhien, procs, allowed, winDir, bay, treoCu, ref dang, khongAppLocker: false, sha256: null); }
            catch (Exception ex) { _log.LogDebug("Xét sự kiện AppLocker {p} lỗi: {e}", e.DuongDan, ex.Message); }
        }
        BaoMot(allowed);
    }

    /// <summary>Xét một exe phụ bị chặn (sự kiện AppLocker 8004, hoặc #1114 bị đóng-app dự phòng đóng trên máy không có AppLocker — <paramref name="khongAppLocker"/>,
    /// <paramref name="sha256"/> = SHA-256 phẳng của tệp). Trả true khi nhận ra là exe phụ của một app được phép (đã ghi / báo theo luồng exe phụ).</summary>
    private bool XetMot(SuKienChanAppLocker e, string? sidPhien, Func<IReadOnlyList<RunningProc>> procs, ISet<string> allowed, string winDir, long bay,
        Dictionary<SuKienChanAppLocker, long>? treoCu, ref List<AppChaChay>? dang, bool khongAppLocker, string? sha256)
    {
        {
            if (sidPhien != null && !string.Equals(e.Sid, sidPhien, StringComparison.OrdinalIgnoreCase))
            {
                if (_treo.Count < 100) _treo.Add((e, treoCu != null && treoCu.TryGetValue(e, out var l) ? l : bay));
                return false;
            }
            // #1483: exe của app ký số đã thêm (cùng thư mục cài + cùng người ký) mà luật chưa có (app vừa cập nhật thêm exe mới) ⇒ quét lại, không bắt con xin
            // đã quét lại mà vẫn bị chặn (không viết được luật theo người ký cho exe này) ⇒ đi tiếp luồng exe phụ để con xin được
            if (!khongAppLocker && _rt.XetHoSo(e.DuongDan, allowed) == true && _choQuet.ConCho(e.DuongDan, bay, _rt.LuotQuet))
            {
                if (NenBao("hoso:" + e.DuongDan)) _log.LogInformation("AppLocker chặn {p}: cùng thư mục và người ký với app đã thêm — quét lại để thêm vào luật", e.DuongDan);
                _rt.XinQuetLai("chan:" + e.DuongDan);
                BaoDoi(e.DuongDan, allowed);
                return true;
            }
            dang ??= AppChaDangChay(procs(), allowed, winDir);
            var cha = ExePhuAppLocker.TimCha(e, dang, winDir);
            if (cha == null)
            {
                if (!khongAppLocker) BiChanKhongCoCha(e.DuongDan, allowed, winDir);
                if (!khongAppLocker && NenBao("le:" + e.DuongDan)) _log.LogInformation("AppLocker chặn {p} (tài khoản Con, không thấy app được phép nào là app mở nó)", e.DuongDan);
                return false;
            }
            var m = ExePhuAppLocker.TaoMuc(e, cha, DateTimeOffset.UtcNow);
            if (khongAppLocker)
            {
                m.Sha256 = sha256;
                // chưa băm được (tệp > 512 MB, đang bị khoá khi cập nhật…) mà ngoại lệ phải theo băm: không ghi mục rỗng (duyệt xong cũng không chạy được) —
                // để khay báo như app lạ, lần đóng sau thử lại
                if (sha256 == null && !ExePhuAppLocker.TheoChuKy(m)) return false;
            }
            // định danh ĐÚNG tệp: băm AppLocker (luật AppLocker so) hoặc — máy không có AppLocker — SHA-256 phẳng (đóng-app dự phòng so)
            string? Id(ExePhuMuc x) => khongAppLocker ? x.Sha256 : x.Bam;
            // #1184: sự kiện 8004 thiếu FileHash ⇒ lấy băm AppLocker của tệp TRƯỚC khi đối chiếu với mục đã duyệt (không ghi «khác tệp» oan vì thiếu băm)
            if (!khongAppLocker && m.Bam == null && ExePhuAppLocker.CanBam(m) && _locker.BamTep(m.DuongDan) is { } h0 && !string.IsNullOrEmpty(h0.Data)) { m.Bam = h0.Data; m.Dai = h0.Length; }
            var cu = _rt.Config?.ExePhu?.FirstOrDefault(x => string.Equals(x.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase));
            var banMoi = m.XinDuyet && allowed.Contains(m.Ten) ? ExePhuAppLocker.BanMoiCuaMucDaDuyet(m, _rt.Config?.ExePhu, allowed) : null;
            var cungTepCu = cu is { XinDuyet: true } && ExePhuAppLocker.CungId(Id(cu), Id(m));
            // #1114 (máy không có AppLocker) + #1184 (máy CÓ AppLocker): Ba Mẹ đã duyệt TÊN mà máy không có mục đúng tệp đang bị chặn (lời duyệt từ luồng app lạ,
            // bản agent cũ không ghi mục, hay tệp cùng chỗ đã bị thay khi OpenCode cài lại) ⇒ trước đây giữ chặn mãi («khác tệp Ba Mẹ đã duyệt»), bé xin lại tên
            // cũng không đổi gì. Nhận ĐÚNG tệp này (ghim theo băm từ đây) CHỈ khi tệp ký số HỢP LỆ cùng người ký (O=) với exe app cha đang chạy (opencode-cli.exe và
            // OpenCode.exe cùng Anomaly) — game đổi tên không có chữ ký đó; tệp phải nằm DƯỚI thư mục cài thật của app cha (review: bé tự tạo AppData\Local\teams chép exe cùng người ký) —
            // ExePhuAppLocker.NhanTheoNguoiKyCha. Exe phụ ở %APPDATA% (opencode-cli) không tự nhận: đi luồng xin → Ba Mẹ duyệt → mục ghim băm.
            // (theo chữ ký — tên gốc trùng tên tệp — thì ngoại lệ là FilePublisherCondition, không cần băm: sự kiện thiếu FileHash vẫn nhận được)
            var nhanLanDau = m.XinDuyet && allowed.Contains(m.Ten) && banMoi == null && !cungTepCu && (Id(m) != null || ExePhuAppLocker.TheoChuKy(m)) && cha.O != null
                && KyHopLe(m.DuongDan) is { } kTep
                && ExePhuAppLocker.NhanTheoNguoiKyCha(m, cha, _rt.Config?.ExePhu, allowed, kTep.O, winDir);
            // mục ghi lúc AppLocker còn gác (chỉ có băm AppLocker): AppLocker không gác (chưa áp / lỗi) ⇒ đối chiếu băm AppLocker của tệp, khớp thì bổ sung SHA-256
            var khopBamAl = false;
            if (khongAppLocker && !nhanLanDau && cu is { XinDuyet: true, Sha256: null, Bam: { } bamCu } && m.Sha256 != null)
            {
                if (_locker.BamTep(m.DuongDan) is { } hAl && !string.IsNullOrEmpty(hAl.Data)) khopBamAl = ExePhuAppLocker.CungId(hAl.Data, bamCu);
                else if (m.XinDuyet && allowed.Contains(m.Ten) && banMoi == null)
                {
                    // BamTep chạy nền: chưa có ⇒ chờ lần đóng sau (chỉ khi băm quyết nhánh «khác tệp» — không ghi «khác tệp» oan)
                    if (NenBao("choBamAl:" + m.DuongDan)) _log.LogInformation("Đóng exe phụ {p}: đang đối chiếu băm AppLocker với mục đã duyệt — thử lại ở lần đóng sau", m.DuongDan);
                    return true;
                }
            }
            // #1184: ngược lại — mục ghi lúc AppLocker CHƯA gác (Windows Home / luật chưa áp: chỉ có SHA-256 phẳng), nay AppLocker chặn mà BoSungBam chưa kịp lấy băm
            // AppLocker cho mục ⇒ đối chiếu SHA-256 phẳng của tệp, khớp thì đúng tệp Ba Mẹ đã duyệt (trước đây Id(cu) = null ⇒ «khác tệp» oan)
            var khopSha = false;
            if (!khongAppLocker && !nhanLanDau && cu is { XinDuyet: true, Bam: null, Sha256: { } shaDuyet } && m.Bam != null)
            {
                // tệp trên đĩa phải CHÍNH là tệp AppLocker vừa chặn (băm AppLocker hiện tại = băm của sự kiện) — không thì bé chạy game ở P (sự kiện mang băm game)
                // rồi chép lại tệp đã duyệt vào P trước khi đối chiếu, SHA-256 khớp mà ngoại lệ lại theo băm game
                var alNay = _locker.BamTep(m.DuongDan);
                var shaTep = alNay is { } a0 && !string.IsNullOrEmpty(a0.Data) ? BamTepCache.Chung.BamNen(m.DuongDan) : null;
                if (alNay is { } a1 && !string.IsNullOrEmpty(a1.Data) && !ExePhuAppLocker.CungId(a1.Data, m.Bam)) khopSha = false;
                else if (shaTep != null) { khopSha = ExePhuAppLocker.CungId(shaTep, shaDuyet); if (khopSha) m.Sha256 = shaDuyet; }
                else if (m.XinDuyet && allowed.Contains(m.Ten) && banMoi == null)
                {
                    if (NenBao("choSha:" + m.DuongDan)) _log.LogInformation("AppLocker chặn {p}: đang đối chiếu SHA-256 với mục đã duyệt — thử lại ở lần chặn sau", m.DuongDan);
                    return true;
                }
            }
            // giữ băm AppLocker đã đối chiếu (đúng tệp đó) khi thay mục — không để BoSungBam lấy băm của tệp khác sau này
            if (khopBamAl || (khongAppLocker && cu is { Bam: not null, Sha256: { } shaCu } && ExePhuAppLocker.CungId(shaCu, m.Sha256)))
            { m.Bam = cu!.Bam; m.Dai = cu.Dai; }
            if (!khongAppLocker && m.Bam == null && ExePhuAppLocker.CanBam(m) && m.XinDuyet && allowed.Contains(m.Ten) && banMoi == null)
            {
                // sự kiện thiếu FileHash, băm AppLocker còn đang lấy nền: chưa biết có phải tệp đã duyệt không — không báo «khác tệp» oan, thử lại lần chặn sau
                if (NenBao("choBam:" + m.DuongDan)) _log.LogInformation("AppLocker chặn {p}: đang lấy băm AppLocker để đối chiếu với mục đã duyệt — thử lại ở lần chặn sau", m.DuongDan);
                return true;
            }
            if (m.XinDuyet && allowed.Contains(m.Ten) && banMoi == null && !nhanLanDau && !khopBamAl && !khopSha && !cungTepCu)
            {
                // tên này đã được cho nhưng ĐÚNG tệp này chưa từng được Ba Mẹ duyệt và không ký cùng người ký với app cha (game đổi tên thành exe phụ đã cho, hoặc
                // exe phụ KHÔNG ký vừa cập nhật): không tự thêm ngoại lệ — Ba Mẹ duyệt lại tên đã cho cũng không đổi gì nên chỉ ghi nhật ký.
                // #1015 08/12: bản mới của đúng exe Ba Mẹ đã duyệt (cùng chữ ký + sản phẩm + tên gốc — OpenCode cập nhật sang CLI\<bản mới>) thì nhận ở trên.
                if (NenBao("khac:" + m.DuongDan)) _log.LogWarning("{nguon} {p} của {cha}: tên «{ten}» đã được cho nhưng tệp này khác tệp Ba Mẹ đã duyệt ({loai} {bam}) và không ký số cùng người ký với {cha2} — giữ chặn. Ba Mẹ bỏ «{ten2}» khỏi danh sách rồi duyệt lại lời xin mới nếu tin tệp này",
                    khongAppLocker ? "Đóng exe phụ" : "AppLocker chặn", m.DuongDan, m.TenCha, m.Ten, khongAppLocker ? "SHA-256" : "băm AppLocker", Id(m) ?? "?", m.TenCha, m.Ten);
                return true;
            }
            if (nhanLanDau && NenBao("lanDau:" + m.DuongDan))
                _log.LogWarning("{nguon} {p} của {cha}: «{ten}» Ba Mẹ đã cho mà máy chưa ghi đúng tệp này — tệp ký số hợp lệ cùng người ký với {cha2} nên nhận đúng tệp này ({loai} {bam}), mở lại {cha3} là dùng được",
                    khongAppLocker ? "Đóng exe phụ" : "AppLocker chặn", m.DuongDan, m.TenCha, m.Ten, m.TenCha, khongAppLocker ? "SHA-256" : "băm AppLocker", Id(m), m.TenCha);
            if (cu != null && (banMoi == null ? Id(m) == null || ExePhuAppLocker.CungId(Id(cu), Id(m)) : ExePhuAppLocker.CungId(Id(cu), Id(m))) && cu.Publisher == m.Publisher && cu.Cha == m.Cha && cu.TuDong == m.TuDong && cu.XinDuyet == m.XinDuyet
                && DateTimeOffset.UtcNow - cu.Luc < TimeSpan.FromHours(1))
                m = cu;   // không đổi gì: không ghi lại cấu hình mỗi sự kiện (app thử mở lại liên tục)
            else if (khongAppLocker) { if (m.Bam == null) { try { m.Dai = Math.Max(1, new FileInfo(m.DuongDan).Length); } catch { m.Dai = 1; } } }
            else if (m.Bam != null) { try { m.Dai = Math.Max(1, new FileInfo(m.DuongDan).Length); } catch { m.Dai = 1; } }
            else if (ExePhuAppLocker.CanBam(m) && _locker.BamTep(m.DuongDan) is { } h && !string.IsNullOrEmpty(h.Data)) { m.Bam = h.Data; m.Dai = h.Length; }   // sự kiện thiếu FileHash
            if (banMoi != null && Id(m) == null && !ExePhuAppLocker.TheoChuKy(m))
            {
                // bản mới mà chưa lấy được băm (tệp đang bị ghi khi cập nhật): không ghi mục rỗng (cập nhật tại chỗ sẽ mất băm cũ) — lần chặn sau thử lại
                if (NenBao("chuabam:" + m.DuongDan)) _log.LogWarning("{nguon} {p} của {cha}: bản mới của «{ten}» chưa lấy được băm — thử lại ở lần chặn sau", khongAppLocker ? "Đóng exe phụ" : "AppLocker chặn", m.DuongDan, m.TenCha, m.Ten);
                return true;
            }
            if (banMoi != null && !string.Equals(banMoi.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase) && NenBao("moi:" + m.DuongDan))
                _log.LogWarning("{nguon} {p} của {cha}: bản mới của «{ten}» Ba Mẹ đã cho ({cu}) — cùng chữ ký «{pub}», sản phẩm «{prod}», tên gốc «{bin}» ⇒ cho theo băm tệp mới",
                    khongAppLocker ? "Đóng exe phụ" : "AppLocker chặn", m.DuongDan, m.TenCha, m.Ten, banMoi.DuongDan, m.Publisher, m.Product, m.Binary);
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
                + (Id(m) != null ? ", SHA-256 " + Id(m) : "");
            var nguon = khongAppLocker ? "Đóng" : "AppLocker chặn";
            if (m.TuDong)
            {
                if (NenBao("tu:" + m.DuongDan)) _log.LogWarning("{nguon} exe phụ {p} của {cha} — cùng chữ ký số và sản phẩm với app cha nên tự cho chạy theo {cha2} ({ky}). Mở lại {cha3} là dùng được", nguon, m.DuongDan, m.TenCha, m.TenCha, ky, m.TenCha);
                return true;
            }
            if (ExePhuAppLocker.HieuLuc(m, allowed))
            {
                // đã cho tên này: ngoại lệ (băm đúng tệp này) có ở lần áp tới — gồm bản mới của exe đã duyệt (BanMoiCuaMucDaDuyet), không hỏi lại Ba Mẹ
                if (NenBao("cu:" + m.DuongDan)) _log.LogWarning("{nguon} {p} của {cha} — «{ten}» đã được Ba Mẹ cho ({ky}); thêm ngoại lệ đúng tệp này, mở lại {cha2} là dùng được", nguon, m.DuongDan, m.TenCha, m.Ten, ky, m.TenCha);
                return true;
            }
            if (!NenBao("xin:" + m.DuongDan)) return true;
            _log.LogWarning("{nguon} exe phụ {p} của {cha} ({ky}) — báo bé xin Ba Mẹ thêm «{ten}»", nguon, m.DuongDan, m.TenCha, ky, ExePhuAppLocker.TenHienThi(m));
            if (_choBao.Count < 20 && !_choBao.Any(x => string.Equals(x.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase))) _choBao.Enqueue(m);
            return true;
        }
    }

    /// <summary>#1114: máy KHÔNG có AppLocker (Windows Home, EditionID «Core») — không có sự kiện 8004, đóng-app dự phòng là lớp chặn duy nhất. Đóng-app vừa
    /// đóng <paramref name="path"/> trong phiên Con ⇒ xét như exe phụ bị chặn: app cha được phép có bằng chứng (TimCha) thì ghi mục theo SHA-256 phẳng của tệp
    /// (hoặc chữ ký số hợp lệ cùng app cha ⇒ tự cho), báo bé «opencode-cli của OpenCode» đúng một lần. Trả true khi đã nhận là exe phụ (khay không báo
    /// «… chưa được thêm» kiểu app lạ nữa — xin lại TÊN không đổi được gì).</summary>
    public bool DaDong(string path, Func<IReadOnlyList<RunningProc>> procs, ISet<string> allowed, string winDir)
    {
        if (string.IsNullOrWhiteSpace(path)) return false;
        try
        {
            var k = KyHopLe(path);
            // chữ ký HỢP LỆ (WinVerifyTrust) dựng như Fqbn: O= của người ký + sản phẩm + tên gốc (không có tên gốc ⇒ tên tệp)
            var e = new SuKienChanAppLocker(0, path, "", ExePhuAppLocker.LuatHoc, null,
                k is { } x ? "O=\"" + x.O.Replace("\"", "") + "\"" : null, k?.Product, k is { } y ? y.Goc ?? Path.GetFileName(path) : null);
            List<AppChaChay>? dang = AppChaDangChay(procs(), allowed, winDir);
            if (ExePhuAppLocker.TimCha(e, dang, winDir) == null) return false;
            // chỉ băm khi có app cha (exe game vài trăm MB bị đóng không bị băm mỗi lần)
            var sha = BamTepCache.Chung.Bam(path);
            var nhan = XetMot(e, null, procs, allowed, winDir, Environment.TickCount64, null, ref dang, khongAppLocker: true, sha256: sha);
            BaoMot(allowed);
            return nhan;
        }
        catch (Exception ex) { _log.LogDebug("Xét exe phụ bị đóng {p} lỗi: {e}", path, ex.Message); return false; }
    }

    private long _baoLuc;

    /// <summary>#1482: AppLocker chặn tệp không thuộc app nào — nhớ để lời xin kèm đúng băm; ở Downloads / Desktop thì hiện hộp xin (trước đây con chỉ thấy bảng xanh
    /// của Windows). #1483: mang tên app đã thêm (vừa cài, chưa quét) ⇒ quét lại ngay.</summary>
    private void BiChanKhongCoCha(string path, ISet<string> allowed, string winDir)
    {
        var ten = BoCaiDuyet.TenTep(path);
        if (allowed.Contains(ten)) _rt.XinQuetLai("chan:" + path);
        _rt.BoCai.GhiBiChan(path);
        var trongDs = allowed.Contains(ten);
        // mang tên app đã thêm mà không phải app đó ⇒ con xin riêng đúng tệp này, không báo «đợi một chút»
        var xinRieng = trongDs && _rt.PhaiXinRieng(path);
        // #1506: app đã cài mà Ba Mẹ đã bỏ khỏi danh sách (hoặc chưa cho) ⇒ hộp xin, không để con chỉ thấy bảng của Windows
        if (!trongDs && !BoCaiDuyet.NenBaoCon(path, winDir) && _rt.TenDaCai?.Contains(ten) == true && TrongThuMucApp(ten, path) && NenBao("daCai:" + path)) { _rt.RecordBlocked(ten, ten[..^4]); return; }
        if (trongDs && !xinRieng && TrongThuMucApp(ten, path)) { BaoDoi(path, allowed); return; }
        if (!xinRieng && !BoCaiDuyet.NenBaoCon(path, winDir)) return;
        var t = _rt.Config?.TepBiChan?.FirstOrDefault(x => string.Equals(x.DuongDan, path, StringComparison.OrdinalIgnoreCase));
        if (t != null && BoCaiDuyet.DaDuyet(t, _rt.BoCai.LuatNay.Sha))   // đã duyệt đúng tệp này, luật đang áp
        {
            if (NenBao("doi:" + path)) { _rt.RequestSyncSoon(); _rt.RecordBlocked(ten, ten[..^4], daDongY: true); }
            return;
        }
        if (xinRieng && !NenBao("xinRieng:" + path)) return;
        _rt.RecordBlocked(ten, ten[..^4]);
    }

    private bool TrongThuMucApp(string ten, string path) => (_rt.ThuMucTheoTen ?? Array.Empty<string>()).Select(x => x.Split('|', 2))
        .Any(x => x.Length == 2 && x[0].Equals(ten, StringComparison.OrdinalIgnoreCase) && DanhSachApp.Trong(path, x[1]));

    /// <summary>#1506: app chính Ba Mẹ đã cho, exe chưa vào luật (đang quét lại) ⇒ khay báo «Ba Mẹ đồng ý rồi, đợi một chút». Exe phụ chạy nền thì không báo.</summary>
    private void BaoDoi(string path, ISet<string> allowed)
    {
        var ten = BoCaiDuyet.TenTep(path);
        if (!allowed.Contains(ten) || !NenBao("doi:" + path)) return;
        _rt.BoCai.ChoQuet(ten);
        _rt.RecordBlocked(ten, ten[..^4], daDongY: true);
    }

    /// <summary>#1114: máy không có AppLocker — báo khay lời xin còn chờ (mỗi nhịp đóng-app; <see cref="Nhip"/> chỉ chạy khi AppLocker gác).</summary>
    public void BaoCho(ISet<string> allowed) => BaoMot(allowed);

    /// <summary>Báo khay một lời xin (cách nhau ≥15 giây để bé thấy từng cái); mục Ba Mẹ đã cho trong lúc chờ thì bỏ.</summary>
    private void BaoMot(ISet<string> allowed)
    {
        var bay = Environment.TickCount64;
        if (_choBao.Count == 0 || bay - _baoLuc < 15_000) return;
        while (_choBao.Count > 0)
        {
            var m = _choBao.Dequeue();
            if (ExePhuAppLocker.HieuLuc(m, allowed)) continue;
            _rt.BoCai.Quen(m.Ten);   // lời xin này theo luồng exe phụ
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
            // #1114: mục ghim SHA-256 (ghi khi không có AppLocker) ⇒ chỉ lấy băm AppLocker khi tệp hiện tại vẫn đúng SHA-256 đó (tệp bị thay ⇒ không thành ngoại lệ)
            if (m.Sha256 != null && !string.Equals(BamTepCache.Chung.BamNen(m.DuongDan), m.Sha256, StringComparison.OrdinalIgnoreCase)) continue;   // băm nền: chưa có ⇒ nhịp sau
            if (_locker.BamTep(m.DuongDan) is not { } h || string.IsNullOrEmpty(h.Data)) continue;
            try
            {
                var moiCfg = _rt.Store.Update(c =>
                {
                    var x = c.ExePhu?.FirstOrDefault(y => string.Equals(y.DuongDan, m.DuongDan, StringComparison.OrdinalIgnoreCase) && y.Bam == null
                        && string.Equals(y.Sha256, m.Sha256, StringComparison.OrdinalIgnoreCase));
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
            if (string.IsNullOrWhiteSpace(p.Path) || !ProcessGuard.DuocPhepTheoLuat(p.Path, allowed, winDir, _rt.TenDaCai, _rt.ThuMucDaCai) || _rt.XetHoSo(p.Path, allowed) == false) continue;
            var exe = Path.GetFileName(p.Path).ToLowerInvariant();
            var muc = allowed.Contains(exe) ? exe : ProcessGuard.TenGoiStore(p.Path) ?? exe;
            var k = KyHopLe(p.Path);
            kq.Add(new AppChaChay(p.Id, p.Path, muc, TrayView.FriendlyAppName(muc, null, tenMay), k?.O, k?.Product));
        }
        return kq;
    }

    /// <summary>O= của người ký + ProductName khi chữ ký Authenticode HỢP LỆ (WinVerifyTrust không mạng); không ký / hỏng ⇒ null. Nhớ theo <see cref="DauTep"/> (#1214: không chỉ cỡ + giờ sửa).</summary>
    public static (string O, string Product, string? Goc)? KyHopLe(string path) => XemKy(path).Kq;

    /// <summary>Quên các lần kiểm lỗi ⇒ lượt xét tới kiểm lại thật.</summary>
    public static void QuenKyLoi() { lock (_ky) foreach (var p in _ky.Where(x => x.Value.TrangThai == TrangThaiKy.Loi).Select(x => x.Key).ToList()) _ky.Remove(p); }

    private static bool DocDuoc(string p)
    {
        try { using var f = new FileStream(p, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete); return true; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return false; }
    }

    /// <summary>Chữ ký của tệp, kèm đã kiểm tới kết luận chưa (<see cref="Authenticode.XepMa"/>).</summary>
    public static (TrangThaiKy TrangThai, (string O, string Product, string? Goc)? Kq) XemKy(string path)
    {
        if (DauTep.Doc(path) is not { } dau) return (TrangThaiKy.Loi, null);
        lock (_ky)
            if (_ky.TryGetValue(path, out var c) && DauTep.DungLai(c.Dau, c.Luc, dau, Environment.TickCount64)) return (c.TrangThai, c.Kq);
        var trangThai = TrangThaiKy.Loi;
        (string O, string Product, string? Goc)? kq = null;
        try
        {
            var ma = Authenticode.MaWinTrust(path, coMang: false);
            using var cert = ma == 0 ? Authenticode.ChungChiNguoiKy(path) : null;
            trangThai = Authenticode.XepMa(ma, DocDuoc(path), cert != null);
            if (ma == 0)
            {
                var o = ExePhuAppLocker.GiaTriO(cert?.Subject);
                var vi = FileVersionInfo.GetVersionInfo(path);
                var prod = vi.ProductName?.Trim();
                if (o != null) kq = (o, prod ?? "",   // #1506: chữ ký hợp lệ mà không ghi tên sản phẩm (Zalo.exe) vẫn là đã ký; bên gọi tự xét sản phẩm trống
                    string.IsNullOrWhiteSpace(vi.OriginalFilename) ? null : vi.OriginalFilename.Trim());
            }
        }
        catch { kq = null; trangThai = TrangThaiKy.Loi; }
        lock (_ky)
        {
            if (_ky.Count > 500) _ky.Clear();
            _ky[path] = (dau, Environment.TickCount64, trangThai, kq);
        }
        return (trangThai, kq);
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
