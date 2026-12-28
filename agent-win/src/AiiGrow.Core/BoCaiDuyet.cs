using System.Xml.Linq;

namespace AiiGrow.Core;

/// <summary>#1482: một tệp .exe Ba Mẹ đã đồng ý — `dong-bo.windows.boCai`. Định danh là SHA-256 của nội dung; <see cref="Ten"/> chỉ để biết mục nào cho nó.</summary>
public sealed class BoCaiChoPhep
{
    public string Ten { get; set; } = "";
    public string Sha256 { get; set; } = "";
}

/// <summary>#1482: một tệp .exe ở chỗ con ghi được vừa bị chặn trên máy này. Băm / chữ ký do DỊCH VỤ đọc từ bản chép riêng của nó (con không sửa được).</summary>
public sealed class TepBiChan
{
    public string Ten { get; set; } = "";
    public string DuongDan { get; set; } = "";
    /// <summary>Cỡ + giờ sửa lúc bị chặn: tệp bị thay ⇒ bỏ định danh cũ, đọc lại.</summary>
    public long Dai { get; set; }
    public DateTime SuaUtc { get; set; }
    public DateTimeOffset Luc { get; set; }
    /// <summary>SHA-256 phẳng (thứ Ba Mẹ duyệt) và băm AppLocker («0x…») — hai băm của CÙNG một bản chép.</summary>
    public string? Sha256 { get; set; }
    public string? Bam { get; set; }
    /// <summary>Người ký (O=) khi chữ ký số hợp lệ + tên nhà phát hành dạng AppLocker; không ký ⇒ null.</summary>
    public string? O { get; set; }
    public string? Publisher { get; set; }
    /// <summary>Cửa sổ «tệp cùng người ký» gần nhất bắt đầu lúc nào; <see cref="DaChay"/>: bộ cài đã chạy lần nào từ khi được duyệt chưa.</summary>
    public DateTimeOffset? CuaSoTu { get; set; }
    public bool DaChay { get; set; }
}

/// <summary>Luật cho tệp đã duyệt ở một nhịp — AppLocker và đóng-app cùng đọc bản này.</summary>
/// <param name="Sha">SHA-256 đang được chạy.</param>
/// <param name="Bam">Ngoại lệ băm AppLocker của các tệp đó (đã biết trên máy này).</param>
/// <param name="NguoiKy">Tên nhà phát hành AppLocker đang trong cửa sổ cài.</param>
/// <param name="TenTheoBam">Tên exe chỉ được cho theo băm: không vào luật theo tên / thư mục.</param>
public sealed record LuatBoCai(IReadOnlySet<string> Sha, IReadOnlyList<(string Data, long Length, string SourceFile)> Bam, IReadOnlyList<string> NguoiKy, IReadOnlySet<string> TenTheoBam)
{
    public string VanTay => string.Join(",", Bam.Select(b => b.Data).OrderBy(x => x, StringComparer.Ordinal)) + "/" + string.Join(";", NguoiKy);
}

/// <summary>
/// #1482: Ba Mẹ đồng ý bộ cài .exe mà con mở vẫn bị chặn — duyệt theo TÊN không mở được tệp ở Downloads (đúng ý #693 / #727: tên đổi được). Nay mở đúng tệp
/// theo băm nội dung. Lớp thuần: đọc tệp, PowerShell, đồng hồ đều truyền vào.
/// </summary>
public static class BoCaiDuyet
{
    public const int ToiDa = 40;
    /// <summary>Bộ cài ký số hợp lệ bung ra tệp khác ⇒ tệp CÙNG NGƯỜI KÝ chạy được trong ngần này (kể từ khi quyền có hiệu lực, và từ lần chạy đầu).</summary>
    public static readonly TimeSpan CuaSo = TimeSpan.FromMinutes(30);
    /// <summary>Các lần chạy sau của cùng bộ cài: mỗi ngày tối đa một cửa sổ.</summary>
    public static readonly TimeSpan CuaSoCachNhau = TimeSpan.FromHours(24);
    /// <summary>Lời xin chỉ kèm băm của tệp vừa bị chặn trong khoảng này.</summary>
    public static readonly TimeSpan TepMoi = TimeSpan.FromMinutes(30);

    private static readonly System.Text.RegularExpressions.Regex Hex64 = new("^[0-9a-f]{64}$", System.Text.RegularExpressions.RegexOptions.Compiled, TimeSpan.FromSeconds(1));
    private static readonly System.Text.RegularExpressions.Regex HexAppLocker = new("^0x[0-9A-Fa-f]{64}$", System.Text.RegularExpressions.RegexOptions.Compiled, TimeSpan.FromSeconds(1));

    /// <summary>Danh sách máy chủ gửi: bỏ mục sai dạng, trùng.</summary>
    public static List<BoCaiChoPhep> Chuan(IEnumerable<BoCaiChoPhep?>? ds)
    {
        var kq = new List<BoCaiChoPhep>();
        foreach (var x in ds ?? Enumerable.Empty<BoCaiChoPhep?>())
        {
            var sha = x?.Sha256?.Trim().ToLowerInvariant() ?? "";
            if (AppLockerXml.NormalizeExe(x?.Ten) is not { } ten || !Hex64.IsMatch(sha) || kq.Any(k => k.Ten == ten && k.Sha256 == sha)) continue;
            kq.Add(new BoCaiChoPhep { Ten = ten, Sha256 = sha });
            if (kq.Count >= 100) break;
        }
        return kq;
    }

    public static string TenTep(string p) { var i = p.LastIndexOfAny(new[] { '\\', '/' }); return (i < 0 ? p : p[(i + 1)..]).ToLowerInvariant(); }

    /// <summary>Tệp đáng ghi để xin theo băm: .exe trên ổ của máy, ở chỗ con ghi được.</summary>
    public static bool NenGhi(string? path, string? winDir) =>
        !string.IsNullOrWhiteSpace(path) && DanhSachApp.LaDuongTuyetDoi(path) && !path.StartsWith(@"\\", StringComparison.Ordinal) && !path.Contains(@"\..\")
        && AppLockerXml.NormalizeExe(TenTep(path)) != null && ProcessGuard.TenGoiStore(path) == null && ExePhuAppLocker.NguoiDungGhiDuoc(path, winDir);

    /// <summary>Tệp vừa bị chặn ở chỗ con tự thả (Downloads, Desktop…) ⇒ hiện hộp xin. Temp / AppData là việc của app khác, không bật hộp.</summary>
    public static bool NenBaoCon(string path, string? winDir) =>
        NenGhi(path, winDir) && ProcessGuard.LaChoConThaTep(path, winDir) && !path.Replace('/', '\\').Contains(@"\Temp\", StringComparison.OrdinalIgnoreCase);

    /// <summary>Ghi / làm mới một tệp bị chặn. Cùng chỗ + cùng cỡ + cùng giờ sửa ⇒ giữ định danh đã đọc. <paramref name="sha"/>: mục đang được duyệt giữ trước.</summary>
    public static List<TepBiChan> Ghi(IEnumerable<TepBiChan>? cu, string path, long dai, DateTime suaUtc, DateTimeOffset luc, IReadOnlySet<string> sha)
    {
        var ds = (cu ?? Enumerable.Empty<TepBiChan>()).ToList();
        var x = ds.FirstOrDefault(t => string.Equals(t.DuongDan, path, StringComparison.OrdinalIgnoreCase));
        if (x == null || x.Dai != dai || x.SuaUtc != suaUtc)
        {
            if (x != null) ds.Remove(x);
            x = new TepBiChan { Ten = TenTep(path), DuongDan = path, Dai = dai, SuaUtc = suaUtc };
            ds.Add(x);
        }
        x.Luc = luc;
        return ds.OrderByDescending(t => ReferenceEquals(t, x)).ThenByDescending(t => DaDuyet(t, sha)).ThenByDescending(t => t.Luc).Take(ToiDa).OrderBy(t => t.Luc).ToList();
    }

    public static bool DaDuyet(TepBiChan t, IReadOnlySet<string> sha) => t.Sha256 != null && sha.Contains(t.Sha256);

    /// <summary>Tệp mà lời xin «<paramref name="muc"/>» đang nói tới: bản bị chặn gần nhất mang tên đó.</summary>
    public static TepBiChan? CuaLoiXin(IEnumerable<TepBiChan>? ds, string? muc, DateTimeOffset bay) =>
        AppLockerXml.NormalizeExe(muc) is not { } ten ? null
            : (ds ?? Enumerable.Empty<TepBiChan>()).Where(t => t.Ten == ten && bay - t.Luc <= TepMoi).OrderByDescending(t => t.Luc).FirstOrDefault();

    /// <summary>Người ký quá rộng (ký cả hệ điều hành) ⇒ không mở cửa sổ theo người ký.</summary>
    public static bool NguoiKyRong(string? o) => string.IsNullOrWhiteSpace(o) || o.Contains("MICROSOFT", StringComparison.OrdinalIgnoreCase);

    private static bool TrongCuaSo(TepBiChan t, DateTimeOffset bay) => t.CuaSoTu is { } tu && bay >= tu && bay - tu < CuaSo;

    /// <summary>Cập nhật cửa sổ cài của mọi tệp. Trả true khi có đổi (cần lưu). Mở khi tệp vừa mở được; lần chạy đầu sau khi duyệt luôn được trọn cửa sổ; sau đó
    /// tối đa một lần / <see cref="CuaSoCachNhau"/>. Hết được duyệt ⇒ xoá cửa sổ.</summary>
    /// <param name="dangChay">SHA-256 các bộ cài đã duyệt đang chạy.</param>
    public static bool CapNhatCuaSo(IEnumerable<TepBiChan> ds, IReadOnlySet<string> sha, IReadOnlySet<string> dangChay, bool coAppLocker, DateTimeOffset bay)
    {
        var doi = false;
        foreach (var t in ds)
        {
            if (!DaDuyet(t, sha))
            {
                if (t.CuaSoTu != null || t.DaChay) { t.CuaSoTu = null; t.DaChay = false; doi = true; }
                continue;
            }
            if (NguoiKyRong(t.O) || (coAppLocker && (t.Bam == null || t.Publisher == null))) continue;
            // đồng hồ máy bị chỉnh lùi ⇒ mốc ở tương lai: đặt lại, không để cửa sổ treo
            if (t.CuaSoTu == null || t.CuaSoTu > bay) { t.CuaSoTu = bay; doi = true; }
            if (!dangChay.Contains(t.Sha256!)) continue;
            if (!t.DaChay) { t.DaChay = true; t.CuaSoTu = bay; doi = true; }
            else if (bay - t.CuaSoTu >= CuaSoCachNhau) { t.CuaSoTu = bay; doi = true; }
        }
        return doi;
    }

    /// <summary>Luật của nhịp này. Chỉ băm có tên đang được phép (<paramref name="allowed"/>: app «Tính phút» hết sao ⇒ tệp của nó cũng dừng).</summary>
    public static LuatBoCai Luat(IReadOnlyList<BoCaiChoPhep>? cho, IEnumerable<TepBiChan>? ds, ISet<string> allowed, ISet<string>? tenDaCai, DateTimeOffset bay)
    {
        cho ??= Array.Empty<BoCaiChoPhep>();
        var sha = cho.Where(x => allowed.Contains(x.Ten)).Select(x => x.Sha256).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var may = (ds ?? Enumerable.Empty<TepBiChan>()).Where(t => DaDuyet(t, sha)).ToList();
        var bam = may.Where(t => t.Bam != null && HexAppLocker.IsMatch(t.Bam) && t.Dai > 0).GroupBy(t => t.Bam!, StringComparer.OrdinalIgnoreCase)
            .OrderBy(g => g.Key, StringComparer.Ordinal).Select(g => (g.Key, g.First().Dai, g.First().Ten)).ToList();
        var ky = may.Where(t => t.Publisher != null && !NguoiKyRong(t.O) && TrongCuaSo(t, bay) && CungO(ExePhuAppLocker.GiaTriO(t.Publisher), t.O))
            .Select(t => t.Publisher!).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x, StringComparer.OrdinalIgnoreCase).ToList();
        var ten = cho.Select(x => x.Ten).Where(t => tenDaCai?.Contains(t) != true).ToHashSet(StringComparer.OrdinalIgnoreCase);
        return new LuatBoCai(sha, bam, ky, ten);
    }

    internal static bool CungO(string? a, string? b) => a != null && b != null && string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);

    /// <summary>Đóng-app dự phòng: tệp ở <paramref name="path"/> đúng băm đã duyệt, hoặc cùng người ký trong cửa sổ cài. Băm chỉ khi cỡ trùng một tệp đã duyệt
    /// (không băm mọi app đang chạy mỗi nhịp).</summary>
    public static bool ChoChay(string path, IEnumerable<TepBiChan>? ds, LuatBoCai luat, Func<string, long?> coTep, Func<string, string?> bamTep,
        Func<string, (string O, string Product, string? Goc)?> kyHopLe, DateTimeOffset bay)
    {
        if (ds == null || luat.Sha.Count == 0 || string.IsNullOrWhiteSpace(path)) return false;
        var may = ds.Where(t => DaDuyet(t, luat.Sha)).ToList();
        if (may.Count == 0) return false;
        if (coTep(path) is { } dai && may.Any(t => t.Dai == dai) && bamTep(path) is { } h && luat.Sha.Contains(h)) return true;
        var mo = may.Where(t => !NguoiKyRong(t.O) && TrongCuaSo(t, bay)).ToList();
        return mo.Count > 0 && kyHopLe(path) is { } k && mo.Any(t => CungO(t.O, k.O));
    }

    /// <summary>Ngoại lệ AppLocker theo người ký trong cửa sổ cài (mọi sản phẩm: bộ cài hay đặt tên sản phẩm khác app).</summary>
    public static IEnumerable<XElement> NgoaiLeNguoiKy(IEnumerable<string>? publisher) =>
        (publisher ?? Enumerable.Empty<string>()).Where(p => ExePhuAppLocker.GiaTriO(p) is { } o && !NguoiKyRong(o) && !p.Contains('*'))
            .Select(p => new XElement("FilePublisherCondition", new XAttribute("PublisherName", p), new XAttribute("ProductName", "*"), new XAttribute("BinaryName", "*"),
                new XElement("BinaryVersionRange", new XAttribute("LowSection", "*"), new XAttribute("HighSection", "*"))));

    /// <summary>Mục Ba Mẹ đã cho mà tệp con vừa mở CHƯA chạy được (băm chưa duyệt, máy chưa có ngoại lệ băm, app vừa cài chưa quét) ⇒ khay chưa được báo «mở lại».</summary>
    public static HashSet<string> ChuaMo(IEnumerable<string> daDuyet, IEnumerable<TepBiChan>? ds, IReadOnlyList<BoCaiChoPhep>? cho, bool coAppLocker, IEnumerable<string>? theoTen, Func<string, bool> conTep)
    {
        var sha = (cho ?? Array.Empty<BoCaiChoPhep>()).Select(x => x.Sha256).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var thuMuc = (theoTen ?? Enumerable.Empty<string>()).Select(x => x.Split('|', 2)).Where(x => x.Length == 2).ToList();
        var kq = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var ten in daDuyet)
        {
            var t = (ds ?? Enumerable.Empty<TepBiChan>()).Where(x => string.Equals(x.Ten, ten, StringComparison.OrdinalIgnoreCase)).OrderByDescending(x => x.Luc).FirstOrDefault();
            if (t == null || !conTep(t.DuongDan)) continue;
            if (DaDuyet(t, sha) && (!coAppLocker || t.Bam != null)) continue;
            if (thuMuc.Any(x => x[0].Equals(ten, StringComparison.OrdinalIgnoreCase) && DanhSachApp.Trong(t.DuongDan, x[1]))) continue;
            kq.Add(ten);
        }
        return kq;
    }
}

/// <summary>#1483: xin quét lại danh sách app ngay (vừa thêm app, app vừa cài bị chặn, bộ cài chạy xong) mà không quét dồn dập: cùng một lý do cách nhau
/// ≥ 5 phút, hai lượt quét cách nhau ≥ 30 giây. Mốc ms truyền vào.</summary>
public sealed class LichQuetLai
{
    public const long CungKhoaMs = 5 * 60_000, GiuaHaiLuotMs = 30_000;
    private readonly Dictionary<string, long> _daXin = new(StringComparer.OrdinalIgnoreCase);
    private readonly object _k = new();
    private bool _cho;
    private long? _luotCuoi;

    /// <summary>true = đã nhận (có lượt quét chờ).</summary>
    public bool Xin(string khoa, long bay)
    {
        lock (_k)
        {
            if (_daXin.TryGetValue(khoa, out var l) && bay - l < CungKhoaMs) return false;
            if (_daXin.Count > 300) _daXin.Clear();
            _daXin[khoa] = bay;
            return _cho = true;
        }
    }

    /// <summary>Đến lượt quét chưa; true ⇒ coi như bắt đầu quét.</summary>
    public bool Lay(long bay)
    {
        lock (_k)
        {
            if (!_cho || (_luotCuoi is { } l && bay - l < GiuaHaiLuotMs)) return false;
            _cho = false; _luotCuoi = bay;
            return true;
        }
    }
}
