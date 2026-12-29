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
}

/// <summary>#1506: app đã có trên máy lúc bộ cài được đồng ý; app mới xuất hiện sau đó mới xét là «app chính» của bộ cài.</summary>
public sealed class MocBoCai
{
    public string Sha256 { get; set; } = "";
    public DateTimeOffset Luc { get; set; }
    public List<string> DaCo { get; set; } = new();
    public bool Xong { get; set; }
}

/// <summary>Một app đã cài, kèm người ký + tên đọc từ bản chép đã kiểm chữ ký.</summary>
public sealed record AppKy(string Muc, string Ten, string O, IReadOnlyList<string> TenKy);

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

    /// <summary>Lý do máy chủ trả mà hỏi lại cũng không đổi ⇒ thôi báo app của bộ cài này.</summary>
    public static bool ThoiHoi(string? lyDo) => lyDo is "da_dung" or "khac_nguoi_ky" or "khong_can" or "ba_me_da_bo" or "can_xac_nhan_tuoi";

    /// <summary>Khoá một app trong mốc; phiên bản không tính (app tự cập nhật không phải app mới).</summary>
    public static string Khoa(AppThat a) => a.Khoa.ToLowerInvariant();

    // ---------------------------------------------------------------- «cho cài app từ trang này»

    /// <summary>Địa chỉ máy chủ gửi: https, tên miền thật, cổng mặc định, không ký tự đại diện; sai ⇒ null.</summary>
    public static string? ChuanUrl(string? s) =>
        s is { Length: > 0 and <= 1000 } && !s.Any(c => c is '*' or ' ' or '"' or '\\' || char.IsControl(c)) && Uri.TryCreate(s, UriKind.Absolute, out var u) && u.Scheme == "https" && u.IsDefaultPort
        && u.UserInfo.Length == 0 && u.HostNameType == UriHostNameType.Dns && WebPolicy.Sach(u.Host) != null && u.AbsolutePath.Length > 1 ? s : null;

    /// <summary>Mục URLAllowlist đúng tên miền (không tên miền con) + đường dẫn: «https://.launcher.mojang.com/download/x.exe».</summary>
    public static string? MucTrinhDuyet(string url) => ChuanUrl(url) is { } s && new Uri(s) is var u ? "https://." + u.IdnHost + u.PathAndQuery : null;

    public static List<TrangCaiChoPhep> Chuan(IEnumerable<TrangCaiChoPhep?>? ds) =>
        (ds ?? Enumerable.Empty<TrangCaiChoPhep?>()).Where(x => x is { Id.Length: > 0 and <= 100 } && WebPolicy.Sach(x.Mien) != null).Take(20)
            .Select(x => new TrangCaiChoPhep { Id = x!.Id, Mien = WebPolicy.Sach(x.Mien)!, Url = (x.Url ?? new()).Select(ChuanUrl).OfType<string>().Distinct().Take(100).ToList() }).ToList();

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
    /// máy chủ không cho tải một đoạn ⇒ so cả tệp. Không theo chuyển hướng (trang có đường chuyển hướng mở thì không nhận tệp ở nơi khác).</summary>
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
