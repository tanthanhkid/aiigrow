using System.Security.Cryptography;
using AiiGrow.Core;

namespace AiiGrow.Service;

/// <summary>
/// #1482: nhớ các tệp .exe ở chỗ con ghi được vừa bị chặn, tự đọc băm + chữ ký, và dựng luật cho tệp Ba Mẹ đã đồng ý (<see cref="BoCaiDuyet"/>).
/// Mỗi lần đọc, dịch vụ CHÉP tệp vào thư mục dữ liệu của nó (chỉ SYSTEM / quản trị vào được) rồi lấy SHA-256, chữ ký, băm AppLocker từ bản chép: con đổi tệp giữa
/// chừng thì băm duyệt và băm ngoại lệ vẫn là của cùng một nội dung. Không dùng giá trị nào khay gửi lên.
/// </summary>
public sealed class GiamSatBoCai
{
    private readonly AgentRuntime _rt;
    private readonly object _k = new();
    private readonly SemaphoreSlim _mot = new(1, 1);   // một tệp một lúc: không chép nhiều bộ cài vài trăm MB cùng lúc
    private readonly Dictionary<string, Task> _dang = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, long> _thuLai = new(StringComparer.OrdinalIgnoreCase);
    private HashSet<string> _dangChay = new(StringComparer.OrdinalIgnoreCase);
    private bool _daDon;
    private IReadOnlyList<TepBiChan>? _anh;   // danh sách lúc dựng LuatNay — «mở lại được chưa» phải xét đúng bản đã đưa vào luật

    public GiamSatBoCai(AgentRuntime rt) => _rt = rt;

    /// <summary>Nhật ký — AgentWorker gắn lúc khởi động.</summary>
    public ILogger? Log { get; set; }
    /// <summary>Luật của nhịp gần nhất.</summary>
    public LuatBoCai LuatNay { get; private set; } = BoCaiDuyet.Luat(null, null, null, new HashSet<string>(), null, DateTimeOffset.UnixEpoch);
    /// <summary>Mọi băm Ba Mẹ đã đồng ý, kể cả lúc tạm chưa được mở (giờ ngủ, khoá) — mục của chúng không bị dọn khỏi danh sách.</summary>
    private volatile IReadOnlySet<string> _daDuyet = new HashSet<string>();

    private static string WinDir => Environment.GetFolderPath(Environment.SpecialFolder.Windows);
    private static string ThuMuc => Path.Combine(Paths.DataDir, "bo-cai");

    private void Luu(Func<AgentConfig, bool> doi)
    {
        try { if (_rt.Store.UpdateIf(doi) is { } c) _rt.NapLaiConfig(c); }
        catch (Exception e) { Log?.LogDebug("Lưu tệp bị chặn lỗi: {e}", e.Message); }
    }

    /// <summary>Tệp vừa bị chặn (sự kiện 8004, hoặc đóng-app vừa đóng).</summary>
    public void GhiBiChan(string path)
    {
        try
        {
            if (!BoCaiDuyet.NenGhi(path, WinDir) || !TrenOMay(path)) return;
            var fi = new FileInfo(path);
            if (!fi.Exists) return;
            var (dai, sua, bay) = (fi.Length, fi.LastWriteTimeUtc, DateTimeOffset.UtcNow);
            var cu = _rt.Config?.TepBiChan?.FirstOrDefault(t => string.Equals(t.DuongDan, path, StringComparison.OrdinalIgnoreCase));
            if (cu == null || cu.Dai != dai || cu.SuaUtc != sua || bay - cu.Luc > TimeSpan.FromMinutes(1))   // app thử mở lại liên tục: không ghi cấu hình mỗi lần
                Luu(c => { c.TepBiChan = BoCaiDuyet.Ghi(c.TepBiChan, path, dai, sua, bay, _daDuyet); return true; });
            if (cu?.Sha256 == null || cu.Dai != dai || cu.SuaUtc != sua) _ = NhanDang(path, sau: false);
        }
        catch (Exception e) { Log?.LogDebug("Ghi tệp bị chặn {p} lỗi: {e}", path, e.Message); }
    }

    /// <summary>Con xin mục này như chương trình phụ của một app ⇒ lời xin không được mang băm của tệp khác trùng tên bị chặn trước đó.</summary>
    public void Quen(string ten) => Luu(c => c.TepBiChan is { } ds && ds.RemoveAll(t => string.Equals(t.Ten, ten, StringComparison.OrdinalIgnoreCase) && !BoCaiDuyet.DaDuyet(t, _daDuyet)) > 0);

    /// <summary>SHA-256 + người ký đã kiểm («» = không có chữ ký hợp lệ) của tệp mà lời xin <paramref name="muc"/> nói tới. Cả ba null = lời xin theo tên như trước;
    /// có <c>Cau</c> = chưa xin theo tệp được, báo con câu đó.</summary>
    public async Task<(string? Sha256, string? KyBoi, string? Cau)> ChoLoiXin(string muc, CancellationToken ct)
    {
        var t = BoCaiDuyet.CuaLoiXin(_rt.Config?.TepBiChan, muc, DateTimeOffset.UtcNow);
        // app đã cài + đã quét: mở theo app, không ghim băm
        if (t != null && TrongAppDaQuet(t)) return default;
        if (t is { Sha256: null } && t.Dai <= BamTepCache.ToiDaByte)
            await Task.WhenAny(NhanDang(t.DuongDan, sau: false), Task.Delay(TimeSpan.FromSeconds(8), ct));
        var (kieu, tep) = BoCaiDuyet.XetLoiXin(_rt.Config?.TepBiChan, muc, DateTimeOffset.UtcNow, BamTepCache.ToiDaByte, _rt.TenDaCai, File.Exists,
            p => ProcessGuard.DuocPhepTheoLuat(p, new HashSet<string>(StringComparer.OrdinalIgnoreCase) { BoCaiDuyet.TenTep(p) }, WinDir, _rt.TenDaCai, _rt.ThuMucDaCai));
        if (tep != null && TrongAppDaQuet(tep)) return default;
        if (kieu != XinTheoTep.CoBam) return (null, null, BoCaiDuyet.CauXin(kieu));
        // lấy sẵn băm AppLocker để Ba Mẹ vừa đồng ý là mở được
        if (tep!.Bam == null) _ = NhanDang(tep.DuongDan, sau: true);
        return (tep.Sha256, tep.O ?? "", null);
    }

    private bool TrongAppDaQuet(TepBiChan t) => (_rt.ThuMucTheoTen ?? Array.Empty<string>()).Select(x => x.Split('|', 2))
        .Any(x => x.Length == 2 && x[0].Equals(t.Ten, StringComparison.OrdinalIgnoreCase) && DanhSachApp.Trong(t.DuongDan, x[1]));

    /// <summary>Mỗi nhịp, TRƯỚC khi áp AppLocker: cập nhật cửa sổ cài, dựng luật, đọc nốt băm còn thiếu của tệp đã duyệt.</summary>
    public LuatBoCai Nhip(Policy p, ISet<string> allowed, bool coAppLocker)
    {
        DonThuMuc();
        var bay = DateTimeOffset.UtcNow;
        var sha = p.BoCai.Where(x => allowed.Contains(x.Ten)).Select(x => x.Sha256).ToHashSet(StringComparer.OrdinalIgnoreCase);
        // tạm chưa được mở (giờ ngủ, khoá, hết sao, giờ học) khác với Ba Mẹ bỏ hẳn: chỉ bỏ hẳn mới xoá mốc cửa sổ cài
        var duyet = p.BoCai.Select(x => x.Sha256).ToHashSet(StringComparer.OrdinalIgnoreCase);
        _daDuyet = duyet;
        var ds = _rt.Config?.TepBiChan;
        HashSet<string> dangChay; lock (_k) dangChay = _dangChay;
        if (BoCaiDuyet.CapNhatCuaSo((_rt.Config?.CuaSoCai ?? new()).Select(Sao).ToList(), ds, duyet, sha, dangChay, coAppLocker, bay, p.ChildName))
            Luu(c => BoCaiDuyet.CapNhatCuaSo(c.CuaSoCai ??= new(), c.TepBiChan, duyet, sha, dangChay, coAppLocker, bay, p.ChildName));
        if (ds is { Count: > 0 })
        {
            var coBam = ds.Where(t => t.Bam != null && t.Sha256 != null).Select(t => t.Sha256!).ToHashSet(StringComparer.OrdinalIgnoreCase);
            // băm đã duyệt mà máy này chưa biết (duyệt ở máy khác của con, lần đọc trước lỗi) ⇒ đọc các tệp vừa bị chặn
            if (sha.Any(s => !coBam.Contains(s)))
                foreach (var t in ds.Where(t => t.Sha256 == null || (coAppLocker && t.Bam == null && sha.Contains(t.Sha256))).OrderByDescending(t => t.Luc).Take(3))
                {
                    var nay = Environment.TickCount64;
                    lock (_k) { if (_thuLai.TryGetValue(t.DuongDan, out var l) && nay - l < 60_000) continue; _thuLai[t.DuongDan] = nay; }
                    _ = NhanDang(t.DuongDan, sau: t.Sha256 != null);
                }
        }
        _anh = _rt.Config?.TepBiChan;
        return LuatNay = BoCaiDuyet.Luat(p.BoCai, _anh, _rt.Config?.CuaSoCai, allowed, _rt.TenDaCai, bay);
    }

    private static CuaSoCai Sao(CuaSoCai c) => new() { Sha256 = c.Sha256, Tu = c.Tu, DaChay = c.DaChay, Be = c.Be };

    private static long? CoTep(string p) { try { return new FileInfo(p).Length; } catch { return null; } }

    /// <summary>Đóng-app dự phòng: tệp này đúng tệp đã duyệt / cùng người ký trong cửa sổ cài.</summary>
    public bool ChoChay(string path, LuatBoCai luat) =>
        BoCaiDuyet.ChoChay(path, _rt.Config?.TepBiChan, _rt.Config?.CuaSoCai, luat, CoTep, BamTepCache.Chung.Bam, GiamSatExePhu.KyHopLe, DateTimeOffset.UtcNow);

    /// <summary>Các tiến trình đang chạy của con: bộ cài đã duyệt vừa chạy xong ⇒ quét lại app (app mới cài).</summary>
    public void ThayDangChay(IEnumerable<string> paths, LuatBoCai luat)
    {
        var ds = _rt.Config?.TepBiChan;
        var nay = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (ds is { Count: > 0 } && luat.Sha.Count > 0)
        {
            var co = ds.Where(t => BoCaiDuyet.DaDuyet(t, luat.Sha)).Select(t => t.Dai).ToHashSet();
            foreach (var p in paths.Distinct(StringComparer.OrdinalIgnoreCase))
                if (BoCaiDuyet.NenGhi(p, WinDir) && CoTep(p) is { } d && co.Contains(d) && BamTepCache.Chung.Bam(p) is { } h && luat.Sha.Contains(h)) nay.Add(h);
        }
        HashSet<string> cu; lock (_k) { cu = _dangChay; _dangChay = nay; }
        foreach (var h in cu.Where(h => !nay.Contains(h))) _rt.XinQuetLai("caixong:" + h);
    }

    public HashSet<string> ChuaMo(IEnumerable<string> daDuyet, Policy p, bool coAppLocker) =>
        BoCaiDuyet.ChuaMo(daDuyet, _anh, p.BoCai, coAppLocker, _rt.ThuMucTheoTen, File.Exists);

    private static bool TrenOMay(string path)
    {
        try { return new DriveInfo(path[..1]).DriveType is DriveType.Fixed or DriveType.Removable; } catch { return false; }
    }

    /// <summary>Bản chép còn sót khi dịch vụ dừng giữa chừng.</summary>
    private void DonThuMuc()
    {
        if (_daDon) return;
        _daDon = true;
        try { if (Directory.Exists(ThuMuc)) foreach (var f in Directory.GetFiles(ThuMuc)) File.Delete(f); } catch (Exception e) { Log?.LogDebug("Dọn bản chép bộ cài lỗi: {e}", e.Message); }
    }

    /// <summary>Đọc băm + chữ ký ở luồng nền. <paramref name="sau"/>: kèm băm / nhà phát hành AppLocker (PowerShell).</summary>
    private Task NhanDang(string path, bool sau)
    {
        var khoa = (sau ? "s|" : "n|") + path;
        lock (_k)
        {
            if (_dang.TryGetValue(khoa, out var t)) return t;
            return _dang[khoa] = Task.Run(async () =>
            {
                await _mot.WaitAsync();
                try { DocTep(path, sau); }
                catch (Exception e) { Log?.LogDebug("Đọc tệp bị chặn {p} lỗi: {e}", path, e.Message); }
                finally { _mot.Release(); lock (_k) _dang.Remove(khoa); }
            });
        }
    }

    private readonly Dictionary<string, (DauTep Dau, long Luc, (string O, string Product, string Data, long Dai) Kq)> _bamExe = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>#1506: người ký hợp lệ + băm AppLocker của một exe trong thư mục app đã thêm, đọc từ cùng một bản chép. Gọi ở luồng nền (lượt quét app). Lỗi ⇒ null.</summary>
    public (string O, string Product, string Data, long Dai)? BamExeCuaApp(string path)
    {
        if (DauTep.Doc(path) is not { } dau) return null;
        lock (_k) if (_bamExe.TryGetValue(path, out var c) && DauTep.DungLai(c.Dau, c.Luc, dau, Environment.TickCount64)) return c.Kq;
        _mot.Wait();
        var chep = Path.Combine(ThuMuc, Guid.NewGuid().ToString("N") + ".exe");
        try
        {
            Directory.CreateDirectory(ThuMuc);
            if (new FileInfo(path).Length > BamTepCache.ToiDaByte) return null;
            using (var vao = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 1 << 20))
            using (var ra = new FileStream(chep, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1 << 20)) vao.CopyTo(ra);
            if (GiamSatExePhu.KyHopLe(chep) is not { } k) return null;
            if (ChuKyAppLocker.Bam(chep, out var loi) is not { } b || string.IsNullOrEmpty(b.Data)) { Log?.LogWarning("Chưa đọc được băm AppLocker của {p}: {e} — thử lại sau", path, loi); return null; }
            var kq = (k.O, k.Product, b.Data, b.Length);
            lock (_k) { if (_bamExe.Count > 200) _bamExe.Clear(); _bamExe[path] = (dau, Environment.TickCount64, kq); }
            return kq;
        }
        catch (Exception e) { Log?.LogDebug("Đọc băm {p} lỗi: {e}", path, e.Message); return null; }
        finally { try { File.Delete(chep); } catch { /* DonThuMuc dọn lần sau */ } _mot.Release(); }
    }

    private void DocTep(string path, bool sau)
    {
        var t = _rt.Config?.TepBiChan?.FirstOrDefault(x => string.Equals(x.DuongDan, path, StringComparison.OrdinalIgnoreCase));
        if (t == null) return;
        Directory.CreateDirectory(ThuMuc);   // nằm trong DataDir: thừa quyền chỉ SYSTEM + quản trị
        var chep = Path.Combine(ThuMuc, Guid.NewGuid().ToString("N") + ".exe");
        try
        {
            string sha; long dai;
            using (var vao = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 1 << 20))
            using (var ra = new FileStream(chep, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1 << 20))
            using (var bam = IncrementalHash.CreateHash(HashAlgorithmName.SHA256))
            {
                if (vao.Length > BamTepCache.ToiDaByte) { Log?.LogInformation("Tệp {p} quá lớn để duyệt theo băm", path); return; }
                var dem = new byte[1 << 20];
                dai = 0;
                for (int n; (n = vao.Read(dem, 0, dem.Length)) > 0;)
                {
                    if ((dai += n) > BamTepCache.ToiDaByte) return;
                    bam.AppendData(dem, 0, n); ra.Write(dem, 0, n);
                }
                sha = Convert.ToHexString(bam.GetHashAndReset()).ToLowerInvariant();
            }
            string? o = null, al = null, pub = null;
            if (Authenticode.MaWinTrust(chep, coMang: false) == 0)
                using (var cert = Authenticode.ChungChiNguoiKy(chep)) o = ExePhuAppLocker.GiaTriO(cert?.Subject);
            if (sau)
            {
                al = ChuKyAppLocker.Bam(chep, out var loi)?.Data;
                if (al == null) Log?.LogWarning("Chưa đọc được băm AppLocker của {p}: {e} — thử lại sau", path, loi);
                if (o != null && ChuKyAppLocker.Doc(new[] { chep }).Values.FirstOrDefault() is { } k && string.Equals(ExePhuAppLocker.GiaTriO(k.Publisher), o, StringComparison.OrdinalIgnoreCase)) pub = k.Publisher;
            }
            Luu(c =>
            {
                if (c.TepBiChan?.FirstOrDefault(x => string.Equals(x.DuongDan, path, StringComparison.OrdinalIgnoreCase)) is not { } x) return false;
                if (x.Sha256 != sha) { x.Bam = null; x.Publisher = null; }
                (x.Sha256, x.Dai, x.O) = (sha, dai, o);
                x.Bam = al ?? x.Bam; x.Publisher = pub ?? x.Publisher;
                return true;
            });
        }
        finally { try { File.Delete(chep); } catch { /* DonThuMuc dọn lần sau */ } }
    }
}
