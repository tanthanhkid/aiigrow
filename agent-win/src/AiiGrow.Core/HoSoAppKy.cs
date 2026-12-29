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

/// <summary>#1506: một exe cùng người ký mà chữ ký thiếu sản phẩm / tên gốc ⇒ AppLocker nhận đúng tệp này theo băm.</summary>
public sealed class ExeBam
{
    public string Data { get; set; } = "";
    public long Dai { get; set; }
    public string Ten { get; set; } = "";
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
    /// <summary>#1506: exe cùng người ký nhưng không viết được luật theo chữ ký (Zalo.exe không ghi tên sản phẩm) — app cập nhật thì lượt quét sau thêm băm mới.</summary>
    public List<ExeBam> Bam { get; set; } = new();
}

/// <summary>#1506: đọc người ký của app vừa thêm bị lỗi ⇒ app còn đóng, nên thử lại sớm: 5, 10, 20… giây, tối đa 5 phút một lần, tới khi xong.</summary>
public sealed class LichThuLaiKy
{
    public const long DauMs = 5_000, TranMs = 5 * 60_000;
    private int _lan;
    private long _luc = long.MinValue;
    public bool Den(long tick) => tick >= _luc;
    public void Loi(long tick) { _luc = tick + Math.Min(TranMs, DauMs << Math.Min(_lan, 10)); _lan++; }
    /// <summary>Còn bao lâu tới lượt thử lại (ms), 0 = tới rồi.</summary>
    public long ConLai(long tick) => Den(tick) ? 0 : _luc - tick;
    public void Xong() { _lan = 0; _luc = long.MinValue; }
}

/// <summary>
/// #1483: app cài trong hồ sơ con (AppData\Local\Programs\Zalo) — con chép được tệp vào thư mục đó. Trước đây luật mở CẢ thư mục («thư mục\*»): game chép vào hoặc
/// đổi tên thành Zalo.exe chạy được. Nay chỉ exe CÙNG THƯ MỤC CÀI và CÙNG NGƯỜI KÝ số hợp lệ với exe chính (ZaloCap, Update…), không phải xin riêng; bỏ app thì
/// chương trình phụ bị chặn theo. App không ký số hoặc cài ở Program Files (con không ghi được): giữ luật thư mục như cũ.
/// </summary>
public static class HoSoAppKy
{
    public const int ToiDaExe = 60;
    public const int ToiDaBam = 20;
    private static readonly StringComparison Oic = StringComparison.OrdinalIgnoreCase;

    /// <summary>Một người ký có nhiều app không liên quan nhau ⇒ cùng người ký chưa đủ, phải cùng sản phẩm.</summary>
    public static bool NguoiKyNhieuApp(string? o) => BoCaiDuyet.NguoiKyRong(o) || o!.Contains("GOOGLE", Oic);

    /// <summary>Exe này được nhận là của app người ký <paramref name="o"/>, sản phẩm <paramref name="product"/>. #1506: không ghi tên sản phẩm (Zalo.exe) vẫn nhận
    /// theo người ký; riêng người ký nhiều app thì không.</summary>
    private static bool CungKy((string O, string Product, string? Goc) k, HoSoThuMuc h) =>
        BoCaiDuyet.CungO(k.O, h.O) && (string.IsNullOrWhiteSpace(k.Product) || !ExePhuAppLocker.SanPhamQuaRong(k.Product))
        // người ký nhiều app (Microsoft, Google): thêm cùng sản phẩm — pwsh.exe chép vào thư mục VS Code không chạy
        && (!NguoiKyNhieuApp(h.O) || !ExePhuAppLocker.SanPhamQuaRong(k.Product) && string.Equals(k.Product.Trim(), h.Product.Trim(), Oic));

    /// <summary>Dựng hồ sơ từ kết quả quét. Đọc chữ ký AppLocker lỗi ⇒ giữ hồ sơ cũ; chưa có hồ sơ ⇒ chưa đổi luật (<paramref name="thieu"/> = true để thử lại).</summary>
    /// <param name="theoTen">«tên.exe|thư mục cài» (<see cref="DanhSachApp.TenThuMuc"/>).</param>
    /// <param name="tenDuyet">Mục Ba Mẹ đã thêm (cả «Tính phút» đang hết sao).</param>
    /// <param name="lietKe">Exe trong thư mục, nông trước.</param>
    /// <param name="ky">Chữ ký HỢP LỆ của tệp.</param>
    /// <param name="chuKyAppLocker">Chữ ký theo AppLocker, khoá = đường dẫn. Máy không có AppLocker ⇒ null.</param>
    /// <param name="bam">#1506: người ký hợp lệ + băm AppLocker, đọc từ CÙNG một bản chép riêng của dịch vụ.</param>
    /// <param name="docDuoc">Mở đọc được tệp không: «không có người ký» của tệp chưa đọc được không phải là «không ký».</param>
    /// <param name="daXet">Nhận thêm các cặp <see cref="KhoaXet"/> đã đọc xong mà không theo người ký được (app không ký) ⇒ theo luật thư mục.</param>
    public static List<HoSoThuMuc> Tao(IEnumerable<HoSoThuMuc>? cu, IEnumerable<string>? theoTen, ISet<string> tenDuyet, string? winDir,
        Func<string, IReadOnlyList<string>> lietKe, Func<string, (string O, string Product, string? Goc)?> ky,
        Func<IReadOnlyList<string>, IReadOnlyDictionary<string, ExeKy>>? chuKyAppLocker, out bool thieu,
        Func<string, (string O, string Product, string Data, long Dai)?>? bam = null, Func<string, bool>? docDuoc = null, ICollection<string>? daXet = null)
    {
        void Xet(IEnumerable<string> ten, string thuMuc) { foreach (var t in ten) daXet?.Add(KhoaXet(t, thuMuc)); }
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
                    if (ky(p) is { } k && CungKy(k, new HoSoThuMuc { O = k.O, Product = k.Product })) { biet[t] = (k.O, k.Product); break; }

        foreach (var g in nhom)
        {
            var coTep = g.Ten.Where(t => g.Tep.Any(p => BoCaiDuyet.TenTep(p) == t)).ToList();
            HoSoThuMuc h;
            if (ho.TryGetValue(g.ThuMuc, out var c)) h = new HoSoThuMuc { ThuMuc = c.ThuMuc, O = c.O, Product = c.Product, Ten = c.Ten.Union(g.Ten).Where(tenDuyet.Contains).ToList(), Exe = c.Exe, Bam = c.Bam };
            else
            {
                // có app KHÔNG ký cùng ở thư mục này (Ba Mẹ cũng đã thêm) ⇒ không siết theo người ký, app đó sẽ bị chặn oan
                if (docDuoc != null && g.Tep.Count == 0) continue;   // chưa đọc được thư mục / chưa có exe nào ⇒ chưa xét được
                var khongKy = coTep.Where(t => !biet.ContainsKey(t)).ToList();
                if (docDuoc != null && g.Tep.Any(p => khongKy.Contains(BoCaiDuyet.TenTep(p)) && !docDuoc(p))) { thieu = true; continue; }
                if (coTep.Count == 0 || khongKy.Count > 0) { Xet(g.Ten, g.ThuMuc); continue; }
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
                bool CoLuatKy(string p) => al.TryGetValue(p, out var e) && HopLe(e, h);
                // #1506: exe cùng người ký mà chữ ký thiếu sản phẩm / tên gốc ⇒ ngoại lệ đúng tệp theo băm; băm và người ký lấy từ một bản chép, con đổi tệp giữa chừng không lọt
                var tepBam = bam == null ? new List<string>() : tep.Where(p => !CoLuatKy(p)).Take(ToiDaBam).ToList();
                var dsBam = new List<ExeBam>();
                var bamDuoc = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var p in tepBam)
                {
                    if (bam!(p) is not { } b || string.IsNullOrEmpty(b.Data) || b.Dai <= 0) { docThieu = thieu = true; continue; }
                    if (!CungKy((b.O, b.Product, null), h)) continue;
                    bamDuoc.Add(p);
                    dsBam.Add(new ExeBam { Data = b.Data, Dai = b.Dai, Ten = BoCaiDuyet.TenTep(p) });
                }
                if (c == null && chinh.Count > 0 && !chinh.Any(p => CoLuatKy(p) || bamDuoc.Contains(p))) { if (!docThieu) Xet(g.Ten, g.ThuMuc); continue; }
                if (bam != null) h.Bam = (docThieu ? dsBam.Concat(h.Bam) : dsBam).DistinctBy(b => b.Data, StringComparer.OrdinalIgnoreCase).Take(ToiDaBam).ToList();
                if (exe.Count > 0) h.Exe = docThieu ? Gop(h.Exe.Concat(exe)) : exe;
                if (h.Exe.Count == 0 && h.Bam.Count == 0) { if (!docThieu) Xet(g.Ten, g.ThuMuc); continue; }
            }
            ho[g.ThuMuc] = h;
        }
        return ho.Values.OrderBy(h => h.ThuMuc, StringComparer.OrdinalIgnoreCase).ToList();
    }

    /// <summary>Một app («tên|thư mục cài») đã xét người ký.</summary>
    public static string KhoaXet(string ten, string thuMuc) => ten.Trim().ToLowerInvariant() + "|" + DanhSachApp.ChuanThuMuc(thuMuc).ToLowerInvariant();

    private static IEnumerable<(string Ten, string ThuMuc)> Cap(IEnumerable<string>? theoTen) =>
        (theoTen ?? Enumerable.Empty<string>()).Select(c => c.Split('|', 2)).Where(p => p.Length == 2).Select(p => (p[0], DanhSachApp.ChuanThuMuc(p[1])));

    /// <summary>#1506: thư mục (con ghi được) của app Ba Mẹ đã thêm mà CHƯA xét xong người ký ⇒ chưa mở cả thư mục (<see cref="ThuMucMo"/>).
    /// <paramref name="daXet"/> = null: vừa lên từ bản cũ, chưa có sổ ⇒ mọi app đang có coi như đã xét.</summary>
    public static List<string> ChuaXet(IEnumerable<string>? theoTen, IEnumerable<HoSoThuMuc>? hoSo, IReadOnlyCollection<string>? daXet, ISet<string> tenDuyet, string? winDir)
    {
        if (daXet == null) return new();
        var xong = daXet.ToHashSet(StringComparer.OrdinalIgnoreCase);
        // thư mục đã có app khác xét xong (app không ký đang dùng) ⇒ thư mục đã mở sẵn, không đóng app đó giữa chừng
        return Cap(theoTen).Where(x => tenDuyet.Contains(x.Ten) && x.ThuMuc.Length > 3).GroupBy(x => x.ThuMuc, StringComparer.OrdinalIgnoreCase)
            .Where(g => !g.Any(x => xong.Contains(KhoaXet(x.Ten, x.ThuMuc))) && !PhuThuMuc(hoSo, g.Key) && ExePhuAppLocker.NguoiDungGhiDuoc(g.Key + @"\x.exe", winDir))
            .Select(g => g.Key).ToList();
    }

    /// <summary>«tên|thư mục» cho luật thư mục: bỏ thư mục chưa xét xong, kể cả qua tên khác cùng thư mục (bí danh, unins000.exe).</summary>
    public static IReadOnlyList<string>? ThuMucMo(IReadOnlyList<string>? theoTen, IReadOnlyCollection<string> chuaXet) =>
        theoTen == null || chuaXet.Count == 0 ? theoTen : theoTen.Where(c => !(c.Split('|', 2) is { Length: 2 } p && TrongDs(DanhSachApp.ChuanThuMuc(p[1]) + "\\", chuaXet))).ToList();

    /// <summary>Tệp / thư mục nằm trong một thư mục của <paramref name="ds"/>.</summary>
    public static bool TrongDs(string duong, IEnumerable<string> ds) => ds.Any(d => DanhSachApp.Trong(duong.Replace('/', '\\'), d));

    /// <summary>Sổ «đã xét» sau một lượt: kết quả lượt này + app đang dùng từ trước (lượt này đọc lỗi cũng không đóng lại). Bỏ app ⇒ bỏ khỏi sổ, thêm lại thì xét lại.</summary>
    public static List<string> SoDaXet(IEnumerable<string>? cu, IEnumerable<string> luotNay, IEnumerable<string>? theoTen, ISet<string> tenDuyet)
    {
        var con = Cap(theoTen).Where(x => tenDuyet.Contains(x.Ten)).Select(x => KhoaXet(x.Ten, x.ThuMuc)).ToHashSet(StringComparer.Ordinal);
        return (cu ?? Enumerable.Empty<string>()).Concat(luotNay).Where(con.Contains).Distinct(StringComparer.Ordinal).OrderBy(x => x, StringComparer.Ordinal).ToList();
    }

    /// <summary>App Ba Mẹ đang cho lúc lên bản có sổ này ⇒ coi như đã xét, không chặn app đang dùng.</summary>
    public static List<string> SoLucNangCap(IEnumerable<string>? theoTen, ISet<string> tenDuyet) => SoDaXet(Cap(theoTen).Select(x => KhoaXet(x.Ten, x.ThuMuc)), Array.Empty<string>(), theoTen, tenDuyet);

    private static List<ExeKy> Gop(IEnumerable<ExeKy> ds) =>
        ds.GroupBy(e => e.Publisher + "|" + e.Product + "|" + e.Binary, StringComparer.OrdinalIgnoreCase).OrderBy(x => x.Key, StringComparer.OrdinalIgnoreCase).Select(x => x.First()).ToList();

    private static bool HopLe(ExeKy e, HoSoThuMuc h) =>
        !ExePhuAppLocker.SanPhamQuaRong(e.Product) && !string.IsNullOrWhiteSpace(e.Binary) && !e.Binary.Contains('*') && !e.Publisher.Contains('*') && ExePhuAppLocker.GiaTriO(e.Publisher) is { } o && CungKy((o, e.Product, e.Binary), h);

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
                new XElement("BinaryVersionRange", new XAttribute("LowSection", "*"), new XAttribute("HighSection", "*"))))
            .Concat(AppLockerXml.BoCaiNgoaiLe((ds ?? Enumerable.Empty<HoSoThuMuc>()).Where(h => h.Ten.Any(allowed.Contains)).SelectMany(h => h.Bam).Select(b => (b.Data, b.Dai, b.Ten)).ToList()));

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
