using System.Text;
using System.Xml.Linq;

namespace AiiGrow.Core;

/// <summary>Chữ ký một exe theo cách AppLocker đọc (nhà phát hành / sản phẩm / tên gốc).</summary>
public sealed class ExeKy
{
    public string Publisher { get; set; } = "";
    public string Product { get; set; } = "";
    public string Binary { get; set; } = "";
}

/// <summary>#1483: thư mục cài (con ghi được) của một app ký số Ba Mẹ đã thêm.</summary>
public sealed class HoSoThuMuc
{
    public string ThuMuc { get; set; } = "";
    /// <summary>Mục Ba Mẹ đã thêm nằm ở thư mục này.</summary>
    public List<string> Ten { get; set; } = new();
    /// <summary>Người ký + sản phẩm của exe chính LẦN ĐẦU nhận — giữ nguyên tới khi Ba Mẹ bỏ app (exe chính bị thay bằng game không đổi được).</summary>
    public string O { get; set; } = "";
    public string Product { get; set; } = "";
    /// <summary>Exe trong thư mục có chữ ký hợp lệ cùng người ký — ngoại lệ AppLocker.</summary>
    public List<ExeKy> Exe { get; set; } = new();
}

/// <summary>
/// #1483: app cài trong hồ sơ con (AppData\Local\Programs\Zalo) — con chép được tệp vào thư mục đó. Trước đây luật mở CẢ thư mục («thư mục\*»): game chép vào hoặc
/// đổi tên thành Zalo.exe chạy được. Nay chỉ exe CÙNG THƯ MỤC CÀI và CÙNG NGƯỜI KÝ số hợp lệ với exe chính (ZaloCap, Update…), không phải xin riêng; bỏ app thì
/// chương trình phụ bị chặn theo. App không ký số hoặc cài ở Program Files (con không ghi được): giữ luật thư mục như cũ.
/// </summary>
public static class HoSoAppKy
{
    public const int ToiDaExe = 60;
    private static readonly StringComparison Oic = StringComparison.OrdinalIgnoreCase;

    private static bool CungKy((string O, string Product, string? Goc) k, HoSoThuMuc h) =>
        BoCaiDuyet.CungO(k.O, h.O) && !ExePhuAppLocker.SanPhamQuaRong(k.Product)
        // người ký cả hệ điều hành (Microsoft): thêm cùng sản phẩm — pwsh.exe chép vào thư mục VS Code không chạy
        && (!BoCaiDuyet.NguoiKyRong(h.O) || string.Equals(k.Product.Trim(), h.Product.Trim(), Oic));

    /// <summary>Dựng hồ sơ từ kết quả quét. Đọc chữ ký AppLocker lỗi ⇒ giữ hồ sơ cũ; chưa có hồ sơ ⇒ chưa đổi luật (<paramref name="thieu"/> = true để thử lại).</summary>
    /// <param name="theoTen">«tên.exe|thư mục cài» (<see cref="DanhSachApp.TenThuMuc"/>).</param>
    /// <param name="tenDuyet">Mục Ba Mẹ đã thêm (cả «Tính phút» đang hết sao).</param>
    /// <param name="lietKe">Exe trong thư mục, nông trước.</param>
    /// <param name="ky">Chữ ký HỢP LỆ của tệp.</param>
    /// <param name="chuKyAppLocker">Chữ ký theo AppLocker, khoá = đường dẫn. Máy không có AppLocker ⇒ null.</param>
    public static List<HoSoThuMuc> Tao(IEnumerable<HoSoThuMuc>? cu, IEnumerable<string>? theoTen, ISet<string> tenDuyet, string? winDir,
        Func<string, IReadOnlyList<string>> lietKe, Func<string, (string O, string Product, string? Goc)?> ky,
        Func<IReadOnlyList<string>, IReadOnlyDictionary<string, ExeKy>>? chuKyAppLocker, out bool thieu)
    {
        thieu = false;
        var ho = (cu ?? Enumerable.Empty<HoSoThuMuc>()).Where(h => h.O.Length > 0 && h.Ten.Any(tenDuyet.Contains))
            .ToDictionary(h => h.ThuMuc, h => h, StringComparer.OrdinalIgnoreCase);
        var nhom = (theoTen ?? Enumerable.Empty<string>()).Select(c => c.Split('|', 2)).Where(p => p.Length == 2 && tenDuyet.Contains(p[0]))
            .GroupBy(p => DanhSachApp.ChuanThuMuc(p[1]), StringComparer.OrdinalIgnoreCase)
            .Where(g => g.Key.Length > 3 && ExePhuAppLocker.NguoiDungGhiDuoc(g.Key.TrimEnd('\\') + @"\x.exe", winDir))
            .Select(g => (ThuMuc: g.Key, Ten: g.Select(p => p[0].ToLowerInvariant()).Distinct().ToList(), Tep: lietKe(g.Key))).ToList();

        // người ký của từng tên: đã biết trước ⇒ giữ; chưa ⇒ exe chính nông nhất có chữ ký hợp lệ
        var biet = new Dictionary<string, (string O, string Product)>(StringComparer.OrdinalIgnoreCase);
        foreach (var h in ho.Values) foreach (var t in h.Ten) biet.TryAdd(t, (h.O, h.Product));
        foreach (var g in nhom)
            foreach (var t in g.Ten.Where(t => !biet.ContainsKey(t)))
                foreach (var p in g.Tep.Where(p => BoCaiDuyet.TenTep(p) == t))
                    if (ky(p) is { } k && !ExePhuAppLocker.SanPhamQuaRong(k.Product)) { biet[t] = (k.O, k.Product); break; }

        foreach (var g in nhom)
        {
            var coTep = g.Ten.Where(t => g.Tep.Any(p => BoCaiDuyet.TenTep(p) == t)).ToList();
            HoSoThuMuc h;
            if (ho.TryGetValue(g.ThuMuc, out var c)) h = new HoSoThuMuc { ThuMuc = c.ThuMuc, O = c.O, Product = c.Product, Ten = c.Ten.Union(g.Ten).Where(tenDuyet.Contains).ToList(), Exe = c.Exe };
            else
            {
                // có app KHÔNG ký cùng ở thư mục này (Ba Mẹ cũng đã thêm) ⇒ không siết theo người ký, app đó sẽ bị chặn oan
                if (coTep.Count == 0 || coTep.Any(t => !biet.ContainsKey(t))) continue;
                var b = biet[coTep[0]];
                h = new HoSoThuMuc { ThuMuc = g.ThuMuc, O = b.O, Product = b.Product, Ten = g.Ten };
            }
            // exe chính của mục Ba Mẹ đã thêm trước, để không bị trần ToiDaExe cắt mất
            var tep = g.Tep.Where(p => ky(p) is { } k && CungKy(k, h)).OrderByDescending(p => g.Ten.Contains(BoCaiDuyet.TenTep(p))).Take(ToiDaExe).ToList();
            if (chuKyAppLocker != null && tep.Count > 0)
            {
                var al = chuKyAppLocker(tep);
                var exe = tep.Select(p => al.TryGetValue(p, out var e) ? e : null).Where(e => e != null && HopLe(e, h)).Select(e => e!).ToList();
                exe = Gop(exe);
                var docThieu = tep.Any(p => !al.ContainsKey(p));   // tệp ký hợp lệ mà không có dòng nào ⇒ lô PowerShell lỗi, thử lại
                thieu |= docThieu;
                // exe chính thiếu tên gốc trong chữ ký, hoặc chưa đọc được ⇒ không viết được luật theo người ký cho nó: app mới giữ luật cũ, không để app Ba Mẹ đã thêm bị chặn
                var chinh = tep.Where(p => g.Ten.Contains(BoCaiDuyet.TenTep(p))).ToList();
                if (c == null && chinh.Count > 0 && !chinh.Any(p => al.TryGetValue(p, out var e) && HopLe(e, h))) continue;
                if (exe.Count > 0) h.Exe = docThieu ? Gop(h.Exe.Concat(exe)) : exe;
                if (h.Exe.Count == 0) continue;
            }
            ho[g.ThuMuc] = h;
        }
        return ho.Values.OrderBy(h => h.ThuMuc, StringComparer.OrdinalIgnoreCase).ToList();
    }

    private static List<ExeKy> Gop(IEnumerable<ExeKy> ds) =>
        ds.GroupBy(e => e.Publisher + "|" + e.Product + "|" + e.Binary, StringComparer.OrdinalIgnoreCase).OrderBy(x => x.Key, StringComparer.OrdinalIgnoreCase).Select(x => x.First()).ToList();

    private static bool HopLe(ExeKy e, HoSoThuMuc h) =>
        !string.IsNullOrWhiteSpace(e.Binary) && !e.Binary.Contains('*') && !e.Publisher.Contains('*') && ExePhuAppLocker.GiaTriO(e.Publisher) is { } o && CungKy((o, e.Product, e.Binary), h);

    /// <summary>true = exe của app đã thêm (cùng thư mục, cùng người ký); false = KHÔNG được nhận theo tên / thư mục (tệp lạ trong thư mục app, hoặc mang tên app mà
    /// khác người ký ở chỗ con ghi được); null = không thuộc app ký số nào, theo luật cũ.</summary>
    public static bool? Xet(string path, IEnumerable<HoSoThuMuc>? ds, ISet<string> allowed, string? winDir, Func<string, (string O, string Product, string? Goc)?> ky)
    {
        if (ds == null || string.IsNullOrWhiteSpace(path)) return null;
        var hl = ds.Where(h => h.Ten.Any(allowed.Contains)).ToList();
        if (hl.Count == 0) return null;
        var p = path.Replace('/', '\\');
        if (hl.Where(h => DanhSachApp.Trong(p, h.ThuMuc)).OrderByDescending(h => h.ThuMuc.Length).FirstOrDefault() is { } trong)
            return !p.Contains(@"\..\") && ky(path) is { } k && CungKy(k, trong);
        var ten = BoCaiDuyet.TenTep(p);
        var cungTen = hl.Where(h => h.Ten.Contains(ten, StringComparer.OrdinalIgnoreCase)).ToList();
        if (cungTen.Count == 0 || !ExePhuAppLocker.NguoiDungGhiDuoc(p, winDir)) return null;
        return ky(path) is { } k2 && cungTen.Any(h => CungKy(k2, h)) ? null : false;
    }

    /// <summary>Thư mục đã theo người ký ⇒ không còn luật «thư mục\*» cho nó, kể cả qua tên khác cùng thư mục (unins000.exe).</summary>
    public static bool PhuThuMuc(IEnumerable<HoSoThuMuc>? ds, string thuMuc) =>
        ds != null && ds.Any(h => string.Equals(h.ThuMuc.TrimEnd('\\'), thuMuc.TrimEnd('\\'), Oic) || DanhSachApp.Trong(thuMuc, h.ThuMuc));

    /// <summary>Ngoại lệ AppLocker: đúng nhà phát hành + sản phẩm + tên gốc của từng exe, mọi phiên bản (app cập nhật vẫn chạy).</summary>
    public static IEnumerable<XElement> NgoaiLe(IEnumerable<HoSoThuMuc>? ds, ISet<string> allowed) =>
        (ds ?? Enumerable.Empty<HoSoThuMuc>()).Where(h => h.Ten.Any(allowed.Contains)).SelectMany(h => h.Exe.Where(e => HopLe(e, h)))
            .GroupBy(e => e.Publisher + "|" + e.Product + "|" + e.Binary, StringComparer.OrdinalIgnoreCase).Select(g => g.First())
            .Select(e => new XElement("FilePublisherCondition", new XAttribute("PublisherName", e.Publisher), new XAttribute("ProductName", e.Product), new XAttribute("BinaryName", e.Binary),
                new XElement("BinaryVersionRange", new XAttribute("LowSection", "*"), new XAttribute("HighSection", "*"))));

    public static string VanTay(IEnumerable<HoSoThuMuc>? ds, ISet<string> allowed) =>
        string.Join(";", (ds ?? Enumerable.Empty<HoSoThuMuc>()).Select(h => h.ThuMuc)) + "#" + string.Join(";", NgoaiLe(ds, allowed).Select(x => x.ToString(SaveOptions.DisableFormatting)));

    /// <summary>Đọc kết quả PowerShell: mỗi dòng base64 của «đường dẫn⏎nhà phát hành⏎sản phẩm⏎tên gốc». Chỉ bắt buộc hai phần đầu; ngoại lệ của app
    /// đòi đủ (<see cref="HopLe"/>).</summary>
    public static Dictionary<string, ExeKy> DocChuKy(string? output)
    {
        var kq = new Dictionary<string, ExeKy>(StringComparer.OrdinalIgnoreCase);
        foreach (var dong in (output ?? "").Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            string[] p;
            try { p = Encoding.UTF8.GetString(Convert.FromBase64String(dong)).Split('\n'); } catch (FormatException) { continue; }
            if (p.Length == 4 && p.Take(2).All(x => !string.IsNullOrWhiteSpace(x))) kq[p[0]] = new ExeKy { Publisher = p[1].Trim(), Product = p[2].Trim(), Binary = p[3].Trim() };
        }
        return kq;
    }
}
