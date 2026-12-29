using System.Buffers.Binary;
using System.Net;
using System.Net.Http.Headers;
using System.Text.RegularExpressions;

namespace AiiGrow.Core;

/// <summary>#1506: trang Ba Mẹ đã cho «cài app từ trang này», lượt chưa dùng — `dong-bo.windows.trangCai`. Máy chủ cũ không gửi ⇒ rỗng.</summary>
public sealed class TrangCaiChoPhep
{
    public string Id { get; set; } = "";
    public string Mien { get; set; } = "";
    /// <summary>Địa chỉ tải ngoài tên miền của trang, máy chủ tìm được (đúng địa chỉ, không cả tên miền).</summary>
    public List<string> Url { get; set; } = new();
    /// <summary>Địa chỉ tải ghi trên trang; đích có thể đổi mỗi lần tải nên máy tự đi theo chuyển hướng từ đây (<see cref="DongYMotLan.TheoChuyenHuong"/>).</summary>
    public List<string> Goc { get; set; } = new();
}

/// <summary>#1506: app đã có trên máy lúc bộ cài được đồng ý; app mới xuất hiện sau đó mới xét là «app chính» của bộ cài.</summary>
public sealed class MocBoCai
{
    public string Sha256 { get; set; } = "";
    public DateTimeOffset Luc { get; set; }
    /// <summary>Khoá app (<see cref="DongYMotLan.Khoa"/>) và tên mục (<see cref="DongYMotLan.KhoaMuc"/>) đang có.</summary>
    public List<string> DaCo { get; set; } = new();
    public bool Xong { get; set; }
    /// <summary>Bé được đồng ý bộ cài (máy chung) — đổi bé giữa chừng thì app vẫn báo cho đúng bé này.</summary>
    public string? Be { get; set; }
    /// <summary>App của bộ cài chỉ được cho theo băm (tệp không ghi tên nào): tên mục, và các bản đã báo (<see cref="DongYMotLan.DauTep"/>) — app tự cập nhật thì báo bản mới.</summary>
    public string? MucTheoBam { get; set; }
    public List<string>? BanDaBao { get; set; }
    /// <summary>SHA-256 các bản đó: là app chứ không phải bộ cài ⇒ không mở cửa sổ «tệp cùng người ký», không cài ra app khác.</summary>
    public List<string>? BamApp { get; set; }
}

/// <summary>Báo máy chủ không được ⇒ hẹn báo lại: lỗi thường 5 phút; 404 (máy chủ chưa có đường này) 1 giờ. Không bao giờ thôi hẳn.</summary>
public sealed class LichBaoLai
{
    public static readonly TimeSpan SauLoi = TimeSpan.FromMinutes(5), SauMayChuCu = TimeSpan.FromHours(1);
    private long? _luc;
    public bool DenLuc(long tick) => _luc is { } l && tick >= l;
    public void Xoa() => _luc = null;
    public async Task<T> Goi<T>(Func<Task<T>> goi, Func<long> tick)
    {
        try { return await goi(); }
        catch (ApiException e) { _luc = tick() + (long)(e.StatusCode == 404 ? SauMayChuCu : SauLoi).TotalMilliseconds; throw; }
    }
}

/// <summary>Một app đã cài, kèm người ký + tên đọc từ bản chép đã kiểm chữ ký.</summary>
/// <param name="Khoa">Khoá app trong danh sách máy gửi.</param>
/// <param name="ShaRieng">Tệp không ghi tên nào để đối chiếu với tên tệp ⇒ chỉ được cho đúng tệp này theo băm; null = được cho theo tên mục.</param>
public sealed record AppKy(string Muc, string Ten, string O, IReadOnlyList<string> TenKy, string Khoa = "", string? ShaRieng = null);

/// <summary>Tên tệp trên đĩa so với tên ghi trong chữ ký.</summary>
public enum KhopTenTep { Khop, KhongCoTen, Sai }

/// <summary>#1506: Ba Mẹ đồng ý một lần. Lớp thuần: tệp, mạng, đồng hồ truyền vào.</summary>
public static class DongYMotLan
{
    // ---------------------------------------------------------------- app chính của bộ cài đã đồng ý

    /// <summary>App mới xuất hiện sau ngần này kể từ khi bộ cài được đồng ý thì không tính là do bộ cài đó.</summary>
    public static readonly TimeSpan HanApp = TimeSpan.FromDays(3);

    private static readonly HashSet<string> TuChung = new(StringComparer.Ordinal)
    {
        "setup", "installer", "install", "installation", "bootstrapper", "launcher", "app", "application", "desktop", "client", "for", "the", "and", "pc", "windows", "win", "win32", "win64",
        "x64", "x86", "amd64", "arm64", "bit", "exe", "msi", "update", "updater", "full", "online", "offline", "web", "software", "program", "version", "stub", "self", "extractor", "unknown",
        "inc", "llc", "ltd", "corp", "corporation", "company", "co", "gmbh", "limited", "fz", "jsc", "ab", "sa",
    };

    private static readonly TimeSpan Han = TimeSpan.FromSeconds(1);

    /// <summary>Các từ có nghĩa của một tên («MinecraftInstaller» ⇒ minecraft).</summary>
    public static HashSet<string> Tu(string? ten) =>
        Regex.Split(Regex.Replace(ten ?? "", @"(?<=[\p{Ll}\d])(?=(Setup|Installer|Bootstrapper|Launcher|Desktop)(?!\p{Ll}))", " ", RegexOptions.None, Han).ToLowerInvariant(), @"[^\p{L}\p{M}\p{N}]+", RegexOptions.None, Han)
            .Where(t => t.Length > 1 && !TuChung.Contains(t) && !t.All(char.IsDigit)).ToHashSet(StringComparer.Ordinal);

    private static HashSet<string> TuKy(IEnumerable<string> ten, string o)
    {
        var hang = Tu(o);
        foreach (var t in ten) { var tu = Tu(t); tu.ExceptWith(hang); if (tu.Count > 0) return tu; }
        return new();
    }

    /// <summary>App chính mà bộ cài (người ký <paramref name="o"/>, tên trong tệp đã ký <paramref name="tenBoCai"/>) vừa cài ra; null = không chắc ⇒ con xin riêng.
    /// Cùng người ký là bắt buộc. Tên khác hẳn ⇒ app đi kèm. Người ký có nhiều app (Microsoft, Google) ⇒ tên phải trùng hẳn. Không so được tên ⇒ chỉ khi có đúng một app mới.</summary>
    public static AppKy? Chon(string? o, IReadOnlyList<string> tenBoCai, IEnumerable<AppKy> moi)
    {
        if (string.IsNullOrWhiteSpace(o)) return null;
        var ds = moi.Where(a => BoCaiDuyet.CungO(a.O, o)).ToList();
        if (ds.Count == 0) return null;
        var bo = TuKy(tenBoCai, o);
        if (HoSoAppKy.NguoiKyNhieuApp(o))
        {
            var trung = ds.Where(a => bo.Count > 0 && TuKy(a.TenKy, o).SetEquals(bo)).ToList();
            return trung.Count == 1 ? trung[0] : null;
        }
        var diem = ds.Select(a => (App: a, Tu: TuKy(a.TenKy, o))).Select(x => (x.App, KhongRo: x.Tu.Count == 0 || bo.Count == 0, Diem: x.Tu.Count(bo.Contains))).ToList();
        var khop = diem.Where(x => x.Diem > 0).OrderByDescending(x => x.Diem).ToList();
        if (khop.Count > 0) return khop.Count == 1 || khop[0].Diem > khop[1].Diem ? khop[0].App : null;
        return ds.Count == 1 && diem[0].KhongRo ? ds[0] : null;
    }

    /// <summary>App có TỪ TRƯỚC lúc bộ cài được đồng ý (Ba Mẹ từng gỡ, con cài lại): chỉ nhận khi tên đã ký trùng hẳn tên bộ cài.</summary>
    public static AppKy? ChonCoSan(string? o, IReadOnlyList<string> tenBoCai, IEnumerable<AppKy> coSan)
    {
        if (string.IsNullOrWhiteSpace(o)) return null;
        var bo = TuKy(tenBoCai, o);
        var trung = bo.Count == 0 ? new List<AppKy>() : coSan.Where(a => BoCaiDuyet.CungO(a.O, o) && TuKy(a.TenKy, o).SetEquals(bo)).ToList();
        return trung.Count == 1 ? trung[0] : null;
    }

    /// <summary>Tên tệp trên đĩa đổi được, tên trong chữ ký thì không ⇒ mục được cấp quyền phải khớp tên gốc đã ký; tệp không ghi tên gốc thì khớp tên sản phẩm.</summary>
    public static KhopTenTep XetTenTep(string? tenTep, string? tenGoc, string? sanPham)
    {
        static string Bo(string? s, string duoi) { var t = (s ?? "").Trim(); return t.EndsWith(duoi, StringComparison.OrdinalIgnoreCase) ? t[..^duoi.Length] : t; }
        static string Lien(string s) => new(s.ToLowerInvariant().Where(char.IsLetterOrDigit).ToArray());
        var tep = Bo(tenTep, ".exe");
        if (tep.Length == 0) return KhopTenTep.Sai;
        if (Bo(Bo(tenGoc, ".mui"), ".exe") is { Length: > 0 } goc) return goc.Equals(tep, StringComparison.OrdinalIgnoreCase) ? KhopTenTep.Khop : KhopTenTep.Sai;
        if (string.IsNullOrWhiteSpace(sanPham)) return KhopTenTep.KhongCoTen;
        return Lien(tep) is { Length: > 0 } l && (l == Lien(sanPham) || Tu(tep) is { Count: > 0 } tu && tu.SetEquals(Tu(sanPham))) ? KhopTenTep.Khop : KhopTenTep.Sai;
    }

    /// <summary>Luật theo tên mở mọi thư mục cài của tên đó (<see cref="DanhSachApp.TenThuMuc"/>) ⇒ chỉ cấp khi tất cả đều là thư mục của chính app này.</summary>
    public static bool ChiMotCho(AppThat a, IEnumerable<string> theoTen)
    {
        var d = theoTen.Select(x => x.Split('|', 2)).Where(x => x.Length == 2 && x[0].Equals(a.Muc, StringComparison.OrdinalIgnoreCase)).Select(x => x[1]).ToList();
        return a.DuongDan is { Length: > 0 } p && d.Count > 0 && d.All(x => DanhSachApp.Trong(p.Replace('/', '\\'), x));
    }

    /// <summary>Các tên bộ cài tự xưng có dính tới tên app này không — chỉ để khỏi đọc chữ ký mọi app trên máy.</summary>
    public static bool CoThe(string? ten, IReadOnlyList<string> tenBoCai) => tenBoCai.Any(t => Tu(t).Overlaps(Tu(ten)));

    /// <summary>Lý do máy chủ trả mà hỏi lại cũng không đổi ⇒ thôi báo app của bộ cài này.</summary>
    public static bool ThoiHoi(string? lyDo) => lyDo is "da_dung" or "khac_nguoi_ky" or "khong_can" or "ba_me_da_bo" or "can_xac_nhan_tuoi";

    /// <summary>Khoá một app trong mốc; phiên bản không tính (app tự cập nhật không phải app mới).</summary>
    public static string Khoa(AppThat a) => a.Khoa.ToLowerInvariant();
    public static string KhoaMuc(AppThat a) => "muc:" + a.Muc.ToLowerInvariant();
    /// <summary>App mới: cả chỗ cài lẫn tên mục đều chưa có lúc bộ cài được đồng ý.</summary>
    public static bool LaMoi(AppThat a, MocBoCai m) => !m.DaCo.Contains(Khoa(a)) && !m.DaCo.Contains(KhoaMuc(a));
    /// <summary>Tệp không ghi tên nào: ở chỗ con ghi được thì tên tệp do con đặt được ⇒ chỉ cho đúng tệp theo băm; chỗ chỉ quản trị ghi được (Program Files) thì tên tệp tin được.</summary>
    public static bool ChiTheoBam(KhopTenTep khop, bool conGhiDuoc) => khop == KhopTenTep.KhongCoTen && conGhiDuoc;
    /// <summary>Đổi khi nội dung tệp đổi — khỏi chép + băm lại một tệp đã báo.</summary>
    public static string DauTep(string duong, long dai, DateTime suaUtc) => $"{dai}|{suaUtc.Ticks}|{duong.ToLowerInvariant()}";
    /// <summary>Bản mới của app chỉ được cho theo băm: cùng tên mục, chưa báo. Người ký nhiều app (Microsoft, Google) thì không theo bản mới.</summary>
    public static bool LaBanMoi(AppThat a, MocBoCai m, string? o, string dau) =>
        m.Xong && m.MucTheoBam != null && !HoSoAppKy.NguoiKyNhieuApp(o) && a.Muc.Equals(m.MucTheoBam, StringComparison.OrdinalIgnoreCase) && m.BanDaBao?.Contains(dau) != true;
    public static void NhoBan(MocBoCai m, string muc, string dau, string sha)
    {
        m.MucTheoBam = muc;
        m.BanDaBao = (m.BanDaBao ?? new()).Where(x => x != dau).Prepend(dau).Take(5).ToList();
        m.BamApp = (m.BamApp ?? new()).Where(x => x != sha).Prepend(sha).Take(5).ToList();
    }
    /// <summary>Các tệp bị chặn có thể là bộ cài (bỏ app đã được cho theo băm).</summary>
    public static List<TepBiChan> BoApp(IEnumerable<TepBiChan>? ds, IEnumerable<MocBoCai>? moc)
    {
        var app = (moc ?? Array.Empty<MocBoCai>()).SelectMany(m => m.BamApp ?? new()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        return (ds ?? Array.Empty<TepBiChan>()).Where(t => t.Sha256 == null || !app.Contains(t.Sha256)).ToList();
    }
    public static bool CoTuTruoc(AppThat a, MocBoCai m) => m.DaCo.Contains(Khoa(a));

    /// <summary>Mốc sau khi đọc luật của bé <paramref name="be"/>: mốc của bé khác giữ nguyên. Không đổi ⇒ null.</summary>
    public static List<MocBoCai>? CapNhatMoc(IReadOnlyList<MocBoCai>? cu, IReadOnlyCollection<string> can, string? be, IEnumerable<AppThat> ds, DateTimeOffset bay)
    {
        cu ??= Array.Empty<MocBoCai>();
        var cua = cu.Where(m => m.Be == be).ToList();
        if (cua.All(m => can.Contains(m.Sha256)) && can.All(s => cua.Any(m => m.Sha256 == s))) return null;
        var co = ds.SelectMany(a => new[] { Khoa(a), KhoaMuc(a) }).Distinct().ToList();
        return cu.Where(m => m.Be != be || can.Contains(m.Sha256))
            .Concat(can.Where(s => cua.All(m => m.Sha256 != s)).Select(s => new MocBoCai { Sha256 = s, Luc = bay, DaCo = co, Be = be }))
            .OrderByDescending(m => m.Luc).Take(20).ToList();
    }

    // ---------------------------------------------------------------- «cho cài app từ trang này»

    /// <summary>Địa chỉ máy chủ gửi: https, tên miền thật, cổng mặc định, không ký tự đại diện; sai ⇒ null.</summary>
    public static string? ChuanUrl(string? s) =>
        s is { Length: > 0 and <= 4000 } && !s.Any(c => c is '*' or ' ' or '"' or '\\' || char.IsControl(c)) && Uri.TryCreate(s, UriKind.Absolute, out var u) && u.Scheme == "https" && u.IsDefaultPort
        && u.UserInfo.Length == 0 && u.HostNameType == UriHostNameType.Dns && WebPolicy.Sach(u.Host) != null && u.AbsolutePath.Length > 1 ? s : null;

    /// <summary>Mục URLAllowlist đúng tên miền (không tên miền con) + đường dẫn: «https://.launcher.mojang.com/download/x.exe».</summary>
    /// <remarks>«https://*.cdn.example/win/x.exe» ⇒ đúng đường dẫn đó trên các máy phát của cdn.example.</remarks>
    public static string? MucTrinhDuyet(string url) =>
        url.StartsWith(MayPhat, StringComparison.Ordinal) ? ChuanMayPhat(url) is { } m && new Uri("https://" + m[MayPhat.Length..]) is var a ? "https://" + a.IdnHost + a.PathAndQuery : null
        : ChuanUrl(url) is { } s && new Uri(s) is var u ? "https://." + u.IdnHost + u.PathAndQuery : null;

    private const string MayPhat = "https://*.";
    /// <summary>Địa chỉ tệp trên các máy phát anh em; phải có tên miền từ hai khúc và đường dẫn tới tệp.</summary>
    public static string? ChuanMayPhat(string? s) =>
        s != null && s.StartsWith(MayPhat, StringComparison.Ordinal) && ChuanUrl("https://" + s[MayPhat.Length..]) is { } k && new Uri(k).Host.Contains('.') ? s : null;

    public static List<TrangCaiChoPhep> Chuan(IEnumerable<TrangCaiChoPhep?>? ds) =>
        (ds ?? Enumerable.Empty<TrangCaiChoPhep?>()).Where(x => x is { Id.Length: > 0 and <= 100 } && WebPolicy.Sach(x.Mien) != null).Take(20)
            .Select(x => new TrangCaiChoPhep { Id = x!.Id, Mien = WebPolicy.Sach(x.Mien)!, Url = (x.Url ?? new()).Select(ChuanUrl).OfType<string>().Distinct().Take(100).ToList(), Goc = (x.Goc ?? new()).Select(ChuanUrl).OfType<string>().Distinct().Take(12).ToList() }).ToList();

    /// <summary>«HostUrl» trong Zone.Identifier của tệp tải về. Con sửa được tệp này ⇒ chỉ là gợi ý, <see cref="CungTep"/> mới quyết.</summary>
    public static string? HostUrl(string? zone) =>
        (zone ?? "").Split('\n').Select(d => d.Trim()).Where(d => d.StartsWith("HostUrl=", StringComparison.OrdinalIgnoreCase)).Select(d => ChuanUrl(d[8..].Trim())).FirstOrDefault(u => u != null);

    /// <summary>Lượt «cho cài app» mà địa chỉ này thuộc về: trong tên miền của trang, hoặc đúng một địa chỉ tải của trang.</summary>
    public static TrangCaiChoPhep? CuaTrang(string? url, IEnumerable<TrangCaiChoPhep>? ds)
    {
        if (ChuanUrl(url) is not { } s) return null;
        var u = new Uri(s);
        var host = u.Host.ToLowerInvariant();
        bool Trung(string x) { var k = new Uri(x); return k.Host.Equals(host, StringComparison.OrdinalIgnoreCase) && k.AbsolutePath == u.AbsolutePath && (k.Query.Length == 0 || k.Query == u.Query); }
        return (ds ?? Enumerable.Empty<TrangCaiChoPhep>()).FirstOrDefault(t => host == t.Mien || host.EndsWith("." + t.Mien, StringComparison.Ordinal) || t.Url.Any(Trung));
    }

    /// <summary>Đi theo chuyển hướng từ địa chỉ ghi trên trang (máy chủ gửi, con không sửa được) tới tệp; mọi chặng gọi qua https + tên miền thật. Lỗi ⇒ null.</summary>
    public static async Task<string?> TheoChuyenHuong(HttpClient http, string goc, CancellationToken ct, TimeSpan? doi429 = null)
    {
        static string Https(string x) => x.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ? "https://" + x[7..] : x;   // như máy chủ lúc tìm địa chỉ tải
        var u = ChuanUrl(goc);
        var hoiLai = false;
        for (var i = 0; u != null && i <= 6; i++)
        {
            using var q = new HttpRequestMessage(HttpMethod.Get, u);
            q.Headers.Range = new RangeHeaderValue(0, 0);
            using var r = await http.SendAsync(q, HttpCompletionOption.ResponseHeadersRead, ct);
            if (r.StatusCode == System.Net.HttpStatusCode.TooManyRequests && !hoiLai) { hoiLai = true; i--; await Task.Delay(doi429 ?? TimeSpan.FromSeconds(2), ct); continue; }
            if ((int)r.StatusCode is < 300 or >= 400) return r.IsSuccessStatusCode ? u : null;
            u = r.Headers.Location is { } l ? ChuanUrl(Https(new Uri(new Uri(u), l).AbsoluteUri)) : null;
        }
        return null;
    }

    /// <summary>Lượt «cho cài app» mà tệp <paramref name="f"/> thuộc về. Địa chỉ ghi trong tệp tải (<paramref name="hostUrl"/>) chỉ để thử trước; quyết định là tệp ở địa chỉ
    /// của trang đúng bằng tệp này.</summary>
    public static async Task<TrangCaiChoPhep?> TrangCua(HttpClient http, string? hostUrl, IReadOnlyList<TrangCaiChoPhep> ds, Stream f, CancellationToken ct)
    {
        async Task<bool> Dung(string u) { try { return await CungTep(http, u, f, ct); } catch (Exception e) when (e is HttpRequestException or IOException) { return false; } }
        async Task<string?> Dich(string g)
        {
            using var han = CancellationTokenSource.CreateLinkedTokenSource(ct);
            han.CancelAfter(TimeSpan.FromSeconds(6));   // một địa chỉ chậm không giữ các địa chỉ khác
            try { return await TheoChuyenHuong(http, g, han.Token); }
            catch (Exception e) when (e is HttpRequestException or IOException || e is OperationCanceledException && !ct.IsCancellationRequested) { return null; }
        }
        var gan = CuaTrang(hostUrl, ds);
        if (gan != null && await Dung(hostUrl!)) return gan;
        var ten = hostUrl != null && Uri.TryCreate(hostUrl, UriKind.Absolute, out var h) ? h.AbsolutePath : null;
        foreach (var t in ds.OrderByDescending(t => ReferenceEquals(t, gan)))
        {
            var dich = (await Task.WhenAll(t.Goc.Select(Dich))).OfType<string>().Distinct().OrderByDescending(u => new Uri(u).AbsolutePath == ten).ToList();
            foreach (var u in dich) if (await Dung(u)) return t;
        }
        return null;
    }

    /// <summary>Chỗ khối chữ ký số trong tệp PE; không có ⇒ null.</summary>
    public static (long Dau, int Dai)? KhoiChuKy(Stream f)
    {
        try
        {
            var d = new byte[4096];
            f.Position = 0;
            var n = f.ReadAtLeast(d, d.Length, throwOnEndOfStream: false);
            if (n < 0x40 || d[0] != 'M' || d[1] != 'Z') return null;
            var pe = BinaryPrimitives.ReadInt32LittleEndian(d.AsSpan(0x3c));
            if (pe < 0 || pe + 24 + 176 > n || BinaryPrimitives.ReadUInt32LittleEndian(d.AsSpan(pe)) != 0x4550) return null;
            var thu = BinaryPrimitives.ReadUInt16LittleEndian(d.AsSpan(pe + 24)) switch { 0x10b => pe + 24 + 128, 0x20b => pe + 24 + 144, _ => -1 };
            if (thu < 0) return null;
            long dau = BinaryPrimitives.ReadUInt32LittleEndian(d.AsSpan(thu)); var dai = BinaryPrimitives.ReadUInt32LittleEndian(d.AsSpan(thu + 4));
            return dau > 0 && dai is > 8 and <= 4 * 1024 * 1024 && dau + dai <= f.Length ? (dau, (int)dai) : null;
        }
        catch (Exception e) when (e is IOException or ArgumentException) { return null; }
    }

    /// <summary>Địa chỉ <paramref name="url"/> đang phát đúng tệp <paramref name="f"/> (đã kiểm chữ ký hợp lệ): cùng cỡ + cùng khối chữ ký (khối này chứa băm của cả tệp);
    /// máy chủ không cho tải một đoạn ⇒ so cả tệp. Không theo chuyển hướng: địa chỉ do con đưa mà trang có đường chuyển hướng mở thì không nhận tệp ở nơi khác.</summary>
    public static async Task<bool> CungTep(HttpClient http, string url, Stream f, CancellationToken ct)
    {
        if (ChuanUrl(url) == null || KhoiChuKy(f) is not { } k) return false;
        using var q = new HttpRequestMessage(HttpMethod.Get, url);
        q.Headers.Range = new RangeHeaderValue(k.Dau, k.Dau + k.Dai - 1);
        using var r = await http.SendAsync(q, HttpCompletionOption.ResponseHeadersRead, ct);
        if (r.StatusCode == HttpStatusCode.PartialContent)
        {
            if (r.Content.Headers.ContentRange is not { } cr || cr.Length != f.Length || cr.From != k.Dau || cr.To != k.Dau + k.Dai - 1) return false;
            f.Position = k.Dau;
            return await Trung(await r.Content.ReadAsStreamAsync(ct), f, k.Dai, ct);
        }
        if (r.StatusCode != HttpStatusCode.OK || (r.Content.Headers.ContentLength is { } dai && dai != f.Length)) return false;
        f.Position = 0;
        return await Trung(await r.Content.ReadAsStreamAsync(ct), f, f.Length, ct);
    }

    /// <summary><paramref name="a"/> có đúng <paramref name="dai"/> byte, trùng đoạn đang đứng của <paramref name="b"/>.</summary>
    private static async Task<bool> Trung(Stream a, Stream b, long dai, CancellationToken ct)
    {
        byte[] x = new byte[1 << 16], y = new byte[1 << 16];
        for (long con = dai; ;)
        {
            var n = await a.ReadAsync(x, ct);
            if (n == 0) return con == 0;
            if (n > con) return false;
            await b.ReadExactlyAsync(y.AsMemory(0, n), ct);
            if (!x.AsSpan(0, n).SequenceEqual(y.AsSpan(0, n))) return false;
            con -= n;
        }
    }
}
