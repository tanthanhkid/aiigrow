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
    /// <summary>#1506: tên sản phẩm / mô tả ghi trong tệp, chỉ khi chữ ký số hợp lệ — tên app cho thẻ xin của Ba Mẹ, và để nhận app chính mà bộ cài cài ra.</summary>
    public List<string>? TenKy { get; set; }
}

/// <summary>#1482: cửa sổ «tệp cùng người ký» của một bộ cài đã duyệt. Khoá là băm, không phải đường dẫn: chép / tải lại cùng bộ cài không có cửa sổ mới.</summary>
public sealed class CuaSoCai
{
    public string Sha256 { get; set; } = "";
    /// <summary>Lần mở gần nhất; <see cref="DaChay"/>: bộ cài đã chạy lần nào từ khi được duyệt chưa.</summary>
    public DateTimeOffset Tu { get; set; }
    public bool DaChay { get; set; }
    /// <summary>Bé đang dùng máy lúc mở — máy chung đổi bé thì luật của bé khác không xoá mốc này.</summary>
    public string? Be { get; set; }
}

/// <summary>Lời xin một tệp .exe: đi theo tên như trước, kèm băm, hay chưa gửi được theo tệp.</summary>
public enum XinTheoTep { TheoTen, CoBam, ChuaBam, QuaCu, QuaLon }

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
        NenGhi(path, winDir) && ProcessGuard.LaChoConThaTep(path, winDir) && !path.Split('\\', '/').Contains("Temp", StringComparer.OrdinalIgnoreCase);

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

    private static CuaSoCai? CuaSoCua(TepBiChan t, IEnumerable<CuaSoCai>? cs) => cs?.FirstOrDefault(c => string.Equals(c.Sha256, t.Sha256, StringComparison.OrdinalIgnoreCase));
    private static bool TrongCuaSo(TepBiChan t, IEnumerable<CuaSoCai>? cs, DateTimeOffset bay) => CuaSoCua(t, cs) is { } c && bay >= c.Tu && bay - c.Tu < CuaSo;

    /// <summary>Cập nhật cửa sổ cài. Trả true khi có đổi (cần lưu). Mở khi tệp vừa mở được; lần chạy đầu sau khi duyệt luôn được trọn cửa sổ; sau đó
    /// tối đa một lần / <see cref="CuaSoCachNhau"/>. Mốc chỉ xoá khi Ba Mẹ bỏ hẳn tệp (<paramref name="duyet"/>), không xoá khi tạm chưa được mở
    /// (<paramref name="duoc"/>: giờ ngủ, khoá máy, hết sao, giờ học) — được mở lại không có thêm cửa sổ.</summary>
    /// <param name="duyet">SHA-256 mọi tệp Ba Mẹ đã đồng ý cho bé này.</param>
    /// <param name="duoc">Phần của <paramref name="duyet"/> đang được chạy.</param>
    /// <param name="dangChay">SHA-256 các bộ cài đã duyệt đang chạy.</param>
    /// <param name="be">Bé đang dùng máy.</param>
    public static bool CapNhatCuaSo(List<CuaSoCai> cs, IEnumerable<TepBiChan>? ds, IReadOnlySet<string> duyet, IReadOnlySet<string> duoc, IReadOnlySet<string> dangChay,
        bool coAppLocker, DateTimeOffset bay, string? be = null)
    {
        var doi = cs.RemoveAll(c => c.Be == be && !duyet.Contains(c.Sha256)) > 0;
        foreach (var t in ds ?? Enumerable.Empty<TepBiChan>())
        {
            if (!DaDuyet(t, duyet) || !DaDuyet(t, duoc)) continue;
            if (NguoiKyRong(t.O) || (coAppLocker && (t.Bam == null || t.Publisher == null))) continue;
            var c = CuaSoCua(t, cs);
            if (c == null)
            {
                cs.Add(c = new CuaSoCai { Sha256 = t.Sha256!, Tu = bay, Be = be }); doi = true;
                if (cs.Count > 200) cs.Remove(cs.OrderBy(x => x.Tu).First());
            }
            // đồng hồ máy bị chỉnh lùi ⇒ mốc ở tương lai: đặt lại, không để cửa sổ treo
            if (c.Tu > bay) { c.Tu = bay; doi = true; }
            if (!dangChay.Contains(t.Sha256!)) continue;
            if (!c.DaChay) { c.DaChay = true; c.Tu = bay; doi = true; }
            else if (bay - c.Tu >= CuaSoCachNhau) { c.Tu = bay; doi = true; }
        }
        return doi;
    }

    /// <summary>Lời xin «<paramref name="muc"/>» gửi theo tên hay theo tệp. Tệp không mở được theo tên (<paramref name="theoTenDuoc"/> = false) mà chưa có băm
    /// ⇒ báo con thay vì gửi lời xin Ba Mẹ đồng ý xong cũng không mở được. App đã cài (<paramref name="tenDaCai"/>) ⇒ lần chặn cũ của tệp trùng tên không tính.</summary>
    public static (XinTheoTep Kieu, TepBiChan? Tep) XetLoiXin(IEnumerable<TepBiChan>? ds, string? muc, DateTimeOffset bay, long toiDaByte, ISet<string>? tenDaCai, Func<string, bool> conTep, Func<string, bool> theoTenDuoc)
    {
        if (CuaLoiXin(ds, muc, bay) is { } moi)
            return moi.Sha256 != null ? (XinTheoTep.CoBam, moi) : theoTenDuoc(moi.DuongDan) ? (XinTheoTep.TheoTen, null) : (moi.Dai > toiDaByte ? XinTheoTep.QuaLon : XinTheoTep.ChuaBam, moi);
        var ten = AppLockerXml.NormalizeExe(muc);
        var cu = ten == null || tenDaCai?.Contains(ten) == true ? null : (ds ?? Enumerable.Empty<TepBiChan>()).Where(t => t.Ten == ten && conTep(t.DuongDan)).OrderByDescending(t => t.Luc).FirstOrDefault();
        return cu == null || theoTenDuoc(cu.DuongDan) ? (XinTheoTep.TheoTen, null) : (cu.Dai > toiDaByte ? XinTheoTep.QuaLon : XinTheoTep.QuaCu, cu);
    }

    /// <summary>Câu cho con khi chưa gửi được lời xin theo tệp; null = gửi được.</summary>
    public static string? CauXin(XinTheoTep k) => k switch
    {
        XinTheoTep.ChuaBam => "Máy chưa đọc xong tệp này. Con mở lại tệp rồi xin lại nhé.",
        XinTheoTep.QuaCu => "Con mở lại tệp vừa tải rồi xin lại nhé.",
        XinTheoTep.QuaLon => "Tệp này lớn quá nên Ba Mẹ không duyệt từ xa được. Con nhờ Ba Mẹ cài giúp trên máy nhé.",
        _ => null,
    };

    public const string MoLaiTep = "Con mở lại tệp vừa tải nhé.";

    /// <summary>Luật của nhịp này. Chỉ băm có tên đang được phép (<paramref name="allowed"/>: app «Tính phút» hết sao ⇒ tệp của nó cũng dừng).</summary>
    public static LuatBoCai Luat(IReadOnlyList<BoCaiChoPhep>? cho, IEnumerable<TepBiChan>? ds, IEnumerable<CuaSoCai>? cs, ISet<string> allowed, ISet<string>? tenDaCai, DateTimeOffset bay)
    {
        cho ??= Array.Empty<BoCaiChoPhep>();
        var sha = cho.Where(x => allowed.Contains(x.Ten)).Select(x => x.Sha256).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var may = (ds ?? Enumerable.Empty<TepBiChan>()).Where(t => DaDuyet(t, sha)).ToList();
        var bam = may.Where(t => t.Bam != null && HexAppLocker.IsMatch(t.Bam) && t.Dai > 0).GroupBy(t => t.Bam!, StringComparer.OrdinalIgnoreCase)
            .OrderBy(g => g.Key, StringComparer.Ordinal).Select(g => (g.Key, g.First().Dai, g.First().Ten)).ToList();
        var ky = may.Where(t => t.Publisher != null && !NguoiKyRong(t.O) && TrongCuaSo(t, cs, bay) && CungO(ExePhuAppLocker.GiaTriO(t.Publisher), t.O))
            .Select(t => t.Publisher!).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(x => x, StringComparer.OrdinalIgnoreCase).ToList();
        var ten = cho.Select(x => x.Ten).Where(t => tenDaCai?.Contains(t) != true).ToHashSet(StringComparer.OrdinalIgnoreCase);
        return new LuatBoCai(sha, bam, ky, ten);
    }

    internal static bool CungO(string? a, string? b) => a != null && b != null && string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);

    /// <summary>Đóng-app dự phòng: tệp ở <paramref name="path"/> đúng băm đã duyệt, hoặc cùng người ký trong cửa sổ cài. Băm chỉ khi cỡ trùng một tệp đã duyệt
    /// (không băm mọi app đang chạy mỗi nhịp).</summary>
    public static bool ChoChay(string path, IEnumerable<TepBiChan>? ds, IEnumerable<CuaSoCai>? cs, LuatBoCai luat, Func<string, long?> coTep, Func<string, string?> bamTep,
        Func<string, (string O, string Product, string? Goc)?> kyHopLe, DateTimeOffset bay)
    {
        if (ds == null || luat.Sha.Count == 0 || string.IsNullOrWhiteSpace(path)) return false;
        var may = ds.Where(t => DaDuyet(t, luat.Sha)).ToList();
        if (may.Count == 0) return false;
        if (coTep(path) is { } dai && may.Any(t => t.Dai == dai) && bamTep(path) is { } h && luat.Sha.Contains(h)) return true;
        var mo = may.Where(t => !NguoiKyRong(t.O) && TrongCuaSo(t, cs, bay)).ToList();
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

/// <summary>#1483: exe của app đã thêm mà luật chưa có ⇒ chờ một lượt quét lại. Lượt quét bắt đầu sau lần chặn đầu đã xong mà exe vẫn bị chặn (thiếu tên gốc trong
/// chữ ký, vượt <see cref="HoSoAppKy.ToiDaExe"/>) ⇒ thôi chờ, đi tiếp luồng xin riêng. Mốc ms truyền vào.</summary>
public sealed class ChoQuetLai
{
    /// <summary>Quét xong còn phải áp luật + đọc nhật ký (10 giây một lần): sự kiện sớm hơn mốc này có thể là của luật cũ.</summary>
    public const long SauQuetMs = 60_000;
    /// <summary>Không có lượt quét nào xong (quét lỗi) ⇒ không chờ mãi.</summary>
    public const long ToiDaMs = 15 * 60_000;
    private readonly Dictionary<string, long> _dau = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>true = còn chờ quét; false = đã quét mà vẫn chặn.</summary>
    public bool ConCho(string path, long bay, (long BatDau, long Xong)? quet)
    {
        if (_dau.Count > 300) _dau.Clear();
        if (!_dau.TryGetValue(path, out var dau)) { _dau[path] = bay; return true; }
        return bay - dau < ToiDaMs && !(quet is { } q && q.BatDau >= dau && bay - q.Xong >= SauQuetMs);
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
