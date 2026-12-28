using System.Text.RegularExpressions;
using System.Xml.Linq;

namespace AiiGrow.Core;

/// <summary>#1015: một exe phụ AppLocker đã chặn khi app được phép đang chạy (OpenCode → opencode-cli.exe ở %APPDATA%, 7-Zip → 7zG.exe).
/// Lưu trong cấu hình để luật «Chỉ app học» có ngoại lệ ĐÚNG tệp đó (chữ ký số / băm) — không mở cả thư mục %APPDATA% bé ghi được.</summary>
public sealed class ExePhuMuc
{
    /// <summary>Tên exe chữ thường (opencode-cli.exe) — muc Ba Mẹ duyệt khi không tự cho được.</summary>
    public string Ten { get; set; } = "";
    /// <summary>Đường dẫn đầy đủ lúc bị chặn.</summary>
    public string DuongDan { get; set; } = "";
    /// <summary>Muc app cha được phép (opencode.exe) và tên hiển thị của nó.</summary>
    public string? Cha { get; set; }
    public string? TenCha { get; set; }
    /// <summary>Chữ ký số AppLocker đọc từ sự kiện 8004 (Fqbn): «O=…, L=…, C=…» / sản phẩm / tên tệp. null = exe không ký.</summary>
    public string? Publisher { get; set; }
    public string? Product { get; set; }
    public string? Binary { get; set; }
    /// <summary>Cùng chữ ký số + cùng sản phẩm với app cha đang chạy ⇒ tự cho theo app cha (Ba Mẹ không phải duyệt thêm).</summary>
    public bool TuDong { get; set; }
    /// <summary>Mục được báo bé xin Ba Mẹ (lúc bị chặn, tên exe CHƯA được cho). Chỉ mục này mới hiệu lực theo tên Ba Mẹ duyệt — exe khác (game đổi tên)
    /// mang tên đã được cho không tự thành ngoại lệ.</summary>
    public bool XinDuyet { get; set; }
    /// <summary>Băm AppLocker («0x» + 64 hex) của ĐÚNG tệp bị chặn — FileHash trong sự kiện 8004 (sự kiện thiếu thì lấy nền ngay sau đó) — + độ dài.
    /// Dùng cho exe không ký, hoặc exe ký mà tên gốc trong chữ ký khác tên tệp. Tệp bị thay sau đó thì băm khác, không lọt.</summary>
    public string? Bam { get; set; }
    public long Dai { get; set; }
    /// <summary>#1114: SHA-256 phẳng (64 hex chữ thường) của ĐÚNG tệp — máy KHÔNG có AppLocker (Windows Home): đóng-app dự phòng là lớp chặn duy nhất, mục
    /// ghi lúc đóng exe phụ, chỉ cho chạy khi tệp đang chạy có đúng băm này (<see cref="ChoChay"/> với <c>bamPhang</c>). Không dùng cho luật AppLocker.</summary>
    public string? Sha256 { get; set; }
    public DateTimeOffset Luc { get; set; }
}

/// <summary>Sự kiện AppLocker 8004 (Microsoft-Windows-AppLocker/EXE and DLL) đã đọc.</summary>
/// <param name="Pid">TargetProcessId của sự kiện — chỉ để ghi nhật ký (chưa chắc là tiến trình cha, không dùng làm bằng chứng).</param>
/// <param name="Bam">Băm AppLocker của ĐÚNG tệp bị chặn (FileHash trong sự kiện, «0x» + 64 hex) — null nếu sự kiện không có.</param>
public sealed record SuKienChanAppLocker(long RecordId, string DuongDan, string Sid, string RuleName, int? Pid, string? Publisher, string? Product, string? Binary, string? Bam = null);

/// <summary>Một app được phép đang chạy trong phiên Con — ứng viên «app cha» của exe phụ bị chặn. <paramref name="O"/> / <paramref name="Product"/>: chữ ký
/// số HỢP LỆ của exe (giá trị O= của người ký, ProductName trong thông tin phiên bản); không ký / chữ ký hỏng ⇒ null.</summary>
public sealed record AppChaChay(int Pid, string DuongDan, string Muc, string Ten, string? O, string? Product);

public static class ExePhuAppLocker
{
    public const string LogName = "Microsoft-Windows-AppLocker/EXE and DLL";
    public const int SuKienChan = 8004;
    /// <summary>Tên luật Deny «chỉ app học» của AiiGrow (AppLockerXml.OurRules). Chặn bởi luật «Chặn app …» là Ba Mẹ chủ ý chặn ⇒ không xét.</summary>
    public const string LuatHoc = AppLockerXml.Prefix + "Chỉ app học cho tài khoản của con";
    /// <summary>Số exe phụ giữ trong cấu hình (cũ nhất bỏ trước).</summary>
    public const int ToiDa = 40;

    /// <summary>Đọc XML một sự kiện 8004. Không phải 8004 / thiếu đường dẫn / thiếu SID ⇒ null. <paramref name="oDia"/> thay «%OSDRIVE%» (vd «C:»).</summary>
    public static SuKienChanAppLocker? Doc(string? xml, string oDia = "C:", Func<string, bool>? coThuMuc = null)
    {
        if (string.IsNullOrWhiteSpace(xml)) return null;
        XDocument d;
        try { d = XDocument.Parse(xml); } catch { return null; }
        string? V(string ten) => d.Descendants().FirstOrDefault(e => e.Name.LocalName == ten)?.Value?.Trim();
        if (V("EventID") != SuKienChan.ToString()) return null;
        var duong = V("FilePath");
        var sid = V("TargetUser");
        if (string.IsNullOrEmpty(sid))
            sid = d.Descendants().FirstOrDefault(e => e.Name.LocalName == "Security")?.Attribute("UserID")?.Value;
        if (string.IsNullOrEmpty(duong) || string.IsNullOrEmpty(sid)) return null;
        duong = MoRongBien(duong, oDia, coThuMuc);
        long.TryParse(V("EventRecordID"), out var rid);
        int? pid = int.TryParse(V("TargetProcessId"), out var p) && p > 0 ? p : null;
        var (pub, prod, bin) = DocFqbn(V("Fqbn"));
        var h = V("FileHash")?.Trim();
        if (h != null && h.StartsWith("0x", StringComparison.OrdinalIgnoreCase)) h = h[2..];
        var bam = h != null && Regex.IsMatch(h, "^[0-9A-Fa-f]{64}$", RegexOptions.None, TimeSpan.FromSeconds(1)) ? "0x" + h.ToUpperInvariant() : null;
        return new SuKienChanAppLocker(rid, duong, sid!, V("RuleName") ?? "", pid, pub, prod, bin, bam);
    }

    /// <summary>Biến đường dẫn AppLocker: %OSDRIVE%, %WINDIR%, %SYSTEM32%, %PROGRAMFILES% (cả Program Files lẫn Program Files (x86) — chọn thư mục có thật,
    /// <paramref name="coThuMuc"/>; không biết ⇒ Program Files). %REMOVABLE% / %HOT% giữ nguyên (không thành đường dẫn đĩa cứng).</summary>
    public static string MoRongBien(string duong, string oDia, Func<string, bool>? coThuMuc = null)
    {
        var o = string.IsNullOrEmpty(oDia) ? "C:" : oDia.TrimEnd('\\');
        string Thay(string s, string bien, string gt) => Regex.Replace(s, Regex.Escape(bien), gt.Replace("$", "$$"), RegexOptions.IgnoreCase, TimeSpan.FromSeconds(1));
        var d = Thay(duong, "%OSDRIVE%", o);
        d = Thay(d, "%WINDIR%", o + @"\Windows");
        d = Thay(d, "%SYSTEM32%", o + @"\Windows\System32");
        if (d.StartsWith("%PROGRAMFILES%", StringComparison.OrdinalIgnoreCase))
        {
            var sau = d["%PROGRAMFILES%".Length..];
            var pf = o + @"\Program Files" + sau;
            var x86 = o + @"\Program Files (x86)" + sau;
            var thu = sau.LastIndexOf('\\') is > 0 and var i ? sau[..i] : "";
            d = coThuMuc != null && !coThuMuc(o + @"\Program Files" + thu) && coThuMuc(o + @"\Program Files (x86)" + thu) ? x86 : pf;
        }
        return d;
    }

    /// <summary>Fqbn của AppLocker: «O=…, L=…, C=…\SẢN PHẨM\TÊN TỆP\PHIÊN BẢN»; exe không ký ⇒ «-». Thiếu nhà phát hành / sản phẩm ⇒ coi như không ký.</summary>
    public static (string? Publisher, string? Product, string? Binary) DocFqbn(string? fqbn)
    {
        if (string.IsNullOrWhiteSpace(fqbn) || fqbn.Trim() == "-") return (null, null, null);
        var p = fqbn.Trim().Split('\\');
        if (p.Length < 3) return (null, null, null);
        string? S(string x) => string.IsNullOrWhiteSpace(x) ? null : x.Trim();
        var pub = S(p[0]); var prod = S(p[1]); var bin = S(p[2]);
        if (pub == null || prod == null || GiaTriO(pub) == null) return (null, null, null);
        return (pub, prod, bin);
    }

    // #1184: AppLocker ghi O= KHÔNG có ngoặc kép dù giá trị có dấu phẩy («O=ANOMALY INNOVATIONS, INC HTTPS://ANOMA.LY/, L=DOVER, …») ⇒ giá trị kéo tới dấu phẩy
    // đứng trước khoá kế tiếp («, L=»), không cắt ở dấu phẩy đầu (trước đây ra «ANOMALY INNOVATIONS», lệch O= của chứng chỉ «Anomaly Innovations, Inc https://anoma.ly/»).
    // Tách theo dấu phẩy NGOÀI ngoặc kép: «O=» nằm trong giá trị có ngoặc của khoá khác (CN="Ai đó, O=Anomaly…, X=") không được coi là O=.
    private static readonly Regex KhoaRegex = new(@"^\s*(?<k>[A-Za-z][A-Za-z0-9.]*)\s*=(?<v>.*)$", RegexOptions.Compiled | RegexOptions.Singleline, TimeSpan.FromSeconds(1));

    /// <summary>Giá trị O= (tổ chức) trong tên nhà phát hành AppLocker hoặc Subject chứng chỉ («CN=…, O=…, L=…»). Giá trị có dấu phẩy: chứng chỉ để trong ngoặc
    /// kép, AppLocker để trần — cả hai ra cùng một chuỗi. Chỉ lấy O= đứng ở vị trí khoá (không lấy «O=» nằm trong giá trị có ngoặc kép của khoá khác).</summary>
    public static string? GiaTriO(string? ten)
    {
        if (string.IsNullOrWhiteSpace(ten)) return null;
        var phan = new List<string>();
        var cur = new System.Text.StringBuilder();
        var ngoac = false;
        foreach (var ch in ten)
        {
            if (ch == '"') ngoac = !ngoac;
            if (ch == ',' && !ngoac) { phan.Add(cur.ToString()); cur.Clear(); }
            else cur.Append(ch);
        }
        phan.Add(cur.ToString());
        string? o = null;
        foreach (var p in phan)
        {
            var k = KhoaRegex.Match(p);
            if (k.Success)
            {
                if (o != null) break;   // khoá kế tiếp ⇒ hết giá trị O= đầu tiên
                if (k.Groups["k"].Value.Equals("O", StringComparison.OrdinalIgnoreCase)) o = k.Groups["v"].Value;
            }
            else if (o != null) o += "," + p;   // AppLocker để trần giá trị có dấu phẩy: phần không mở đầu bằng «KHOÁ=» thuộc giá trị trước
        }
        if (o == null) return null;
        var v = o.Trim();
        if (v.Length >= 2 && v[0] == '"' && v[^1] == '"') v = v[1..^1].Replace("\"\"", "\"").Trim();
        return v.Length == 0 ? null : v;
    }

    /// <summary>Sản phẩm quá rộng để cho cả họ theo chữ ký: rỗng / «*» / chính Windows (Microsoft® Windows® Operating System — cho thì mở cả cmd, powershell…).</summary>
    public static bool SanPhamQuaRong(string? product)
    {
        if (string.IsNullOrWhiteSpace(product)) return true;
        var t = product.Trim();
        if (t.Contains('*') || t.Contains('?')) return true;
        var u = t.Replace("®", "").ToUpperInvariant();
        return u.Contains("WINDOWS") && u.Contains("OPERATING SYSTEM");
    }

    private static bool CungChuKy(SuKienChanAppLocker e, AppChaChay c) =>
        e.Publisher != null && c.O != null && c.Product != null && !SanPhamQuaRong(e.Product)
        && string.Equals(GiaTriO(e.Publisher), c.O.Trim(), StringComparison.OrdinalIgnoreCase)
        && string.Equals(e.Product!.Trim(), c.Product.Trim(), StringComparison.OrdinalIgnoreCase);

    private static string? Thu(string p) { var i = p.LastIndexOf('\\'); return i <= 0 ? null : p[..i]; }

    /// <summary>Từ chung chung không đủ làm bằng chứng «cùng app» (VS Code ≠ «Roblox Studio», «unicode-…»).</summary>
    private static readonly HashSet<string> TuChung = new(StringComparer.Ordinal)
    {
        "windows", "microsoft", "program", "programs", "files", "desktop", "launcher", "setup", "update", "updater", "code", "studio", "visual",
        "game", "games", "player", "client", "data", "local", "roaming", "locallow", "appdata", "users", "temp", "cache", "tools", "bin", "app", "apps",
        "helper", "service", "beta", "x64", "x86", "win64", "win32", "common", "shared", "software", "online", "free", "plus", "lite", "portable",
    };

    private static IEnumerable<string> Tu(string x) => Regex.Split(x.ToLowerInvariant(), "[^a-z0-9]+", RegexOptions.None, TimeSpan.FromSeconds(1)).Where(t => t.Length >= 4 && !TuChung.Contains(t));

    /// <summary>Từ RIÊNG (≥4 chữ, không chung chung) của tên app cha (OpenCode → «opencode») trùng NGUYÊN một từ trong thư mục của exe bị chặn
    /// («ai.opencode.desktop» → ai / opencode / desktop), bỏ phần hồ sơ «X:\Users\tên». Exe ở chỗ bé thả tệp (Desktop, Downloads…) không tính.</summary>
    private static bool CungTen(string duong, AppChaChay c)
    {
        if (ProcessGuard.LaChoConThaTep(duong)) return false;
        var thu = Thu(duong);
        if (thu == null) return false;
        var segs = thu.Split('\\', StringSplitOptions.RemoveEmptyEntries).Skip(1).ToList();
        if (segs.Count >= 2 && segs[0].Equals("Users", StringComparison.OrdinalIgnoreCase)) segs = segs.Skip(2).ToList();
        var tuThu = new HashSet<string>(segs.SelectMany(Tu), StringComparer.Ordinal);
        var tuCha = new[] { Path.GetFileNameWithoutExtension(c.DuongDan.Replace('\\', '/').Split('/').Last()), c.Ten }.SelectMany(Tu);
        return tuCha.Any(tuThu.Contains);
    }

    /// <summary>App cha của exe bị chặn trong các app được phép đang chạy — CHỈ khi có bằng chứng (không đoán theo «đang chạy một app»):
    /// cùng chữ ký số + sản phẩm; cùng thư mục / nằm dưới thư mục của app cha (thư mục cha không phải chỗ bé thả tệp);
    /// một từ riêng của tên app cha có trong thư mục exe bị chặn. App cha trong thư mục Windows không tính (notepad được phép không kéo theo gì).</summary>
    public static AppChaChay? TimCha(SuKienChanAppLocker e, IReadOnlyList<AppChaChay> dang, string? winDir)
    {
        var ds = dang.Where(c => !string.IsNullOrWhiteSpace(c.DuongDan) && (winDir == null || !ProcessGuard.TrongWindows(Thu(c.DuongDan) ?? "", winDir))).ToList();
        if (ds.Count == 0) return null;
        if (ds.FirstOrDefault(c => CungChuKy(e, c)) is { } ky) return ky;
        var thuE = Thu(e.DuongDan);
        if (thuE != null && ds.FirstOrDefault(c => !ProcessGuard.LaChoConThaTep(c.DuongDan, winDir) && Thu(c.DuongDan) is { } t
            && (thuE.Equals(t, StringComparison.OrdinalIgnoreCase) || thuE.StartsWith(t + "\\", StringComparison.OrdinalIgnoreCase))) is { } cung) return cung;
        return ds.FirstOrDefault(c => CungTen(e.DuongDan, c));
    }

    /// <summary>Exe phụ ghi vào cấu hình. Tự cho theo app cha khi cùng chữ ký số hợp lệ (O=) + cùng sản phẩm với exe app cha.</summary>
    public static ExePhuMuc TaoMuc(SuKienChanAppLocker e, AppChaChay cha, DateTimeOffset luc) => new()
    {
        Ten = TenTep(e.DuongDan).ToLowerInvariant(),
        DuongDan = e.DuongDan,
        Cha = cha.Muc,
        TenCha = cha.Ten,
        Publisher = e.Publisher,
        Product = e.Product,
        Binary = e.Binary,
        TuDong = CungChuKy(e, cha),
        XinDuyet = !CungChuKy(e, cha),
        Bam = e.Bam,
        Luc = luc,
    };

    private static string TenTep(string p) { var i = p.LastIndexOfAny(new[] { '\\', '/' }); return i < 0 ? p : p[(i + 1)..]; }

    /// <summary>Thêm / thay (cùng đường dẫn) một exe phụ; giữ <see cref="ToiDa"/> mục. <paramref name="allowed"/>: mục đang hiệu lực giữ trước (exe phụ đã chạy được
    /// không còn sự kiện làm mới <see cref="ExePhuMuc.Luc"/>), mục chưa duyệt bỏ trước.</summary>
    public static List<ExePhuMuc> Gop(IEnumerable<ExePhuMuc>? cu, ExePhuMuc moi, ISet<string>? allowed = null)
    {
        var ds = (cu ?? Enumerable.Empty<ExePhuMuc>()).Where(m => !string.Equals(m.DuongDan, moi.DuongDan, StringComparison.OrdinalIgnoreCase)).ToList();
        ds.Add(moi);
        // mục vừa bị chặn luôn được giữ (còn lời xin chờ Ba Mẹ duyệt cho nó)
        return ds.Where(m => !ReferenceEquals(m, moi)).OrderByDescending(m => allowed != null && HieuLuc(m, allowed)).ThenByDescending(m => m.Luc)
            .Take(ToiDa - 1).Append(moi).OrderBy(m => m.Luc).ToList();
    }

    /// <summary>Mục đang có hiệu lực: tự cho theo app cha mà app cha còn được phép, hoặc Ba Mẹ đã cho phép chính exe phụ (theo tên). #1483: cả hai đều cần app cha
    /// còn được phép — Ba Mẹ bỏ app thì chương trình phụ của nó cũng bị chặn.</summary>
    public static bool HieuLuc(ExePhuMuc m, ISet<string> allowed) =>
        m.Cha != null && allowed.Contains(m.Cha) ? m.TuDong || (m.XinDuyet && allowed.Contains(m.Ten)) : m.Cha == null && m.XinDuyet && allowed.Contains(m.Ten);

    /// <summary>Tên exe chỉ được cho VÌ là exe phụ Ba Mẹ duyệt (mục <see cref="ExePhuMuc.XinDuyet"/>): bỏ khỏi luật theo tên / thư mục («*\tên.exe» khi chưa quét,
    /// đóng-app theo tên) — exe đó chạy được nhờ ngoại lệ chữ ký / băm của đúng tệp, game đổi tên thành nó thì không. Tên của app ĐÃ CÀI quét được
    /// (<paramref name="tenDaCai"/>, vd python.exe ở Program Files) giữ luật thường: Ba Mẹ có thể cho chính app đó.</summary>
    public static HashSet<string> TenChiLaExePhu(IEnumerable<ExePhuMuc>? ds, ISet<string>? tenDaCai = null) =>
        new((ds ?? Enumerable.Empty<ExePhuMuc>()).Where(m => m.XinDuyet && !string.IsNullOrEmpty(m.Ten) && tenDaCai?.Contains(m.Ten) != true).Select(m => m.Ten), StringComparer.OrdinalIgnoreCase);

    /// <summary>Mục cần băm (lấy nền): chưa có băm mà ngoại lệ phải theo băm (không ký, hoặc chữ ký nhưng tên gốc khác tên tệp và không tự cho).</summary>
    public static bool CanBam(ExePhuMuc m) => m.Bam == null && !TheoChuKy(m);

    /// <summary>Ngoại lệ theo chữ ký số (nhà phát hành + sản phẩm + ĐÚNG tên gốc của tệp, mọi phiên bản): sản phẩm không quá rộng (không cả Windows), và tự cho
    /// theo app cha HOẶC tên gốc trong chữ ký trùng tên tệp Ba Mẹ duyệt (game ký số đổi tên thành «opencode-cli2.exe» không thành «Roblox ở mọi nơi»).
    /// Không bao giờ «mọi tệp của sản phẩm» (một bộ app cùng tên sản phẩm không mở cả họ). Còn lại ⇒ theo băm đúng tệp đã chặn.</summary>
    public static bool TheoChuKy(ExePhuMuc m) =>
        m.Publisher != null && m.Product != null && !SanPhamQuaRong(m.Product) && !string.IsNullOrWhiteSpace(m.Binary) && !m.Binary!.Contains('*')
        && (m.TuDong || string.Equals(m.Binary, m.Ten, StringComparison.OrdinalIgnoreCase));

    /// <summary>#1015 (08/12, OpenCode cập nhật): exe phụ <paramref name="moi"/> vừa bị chặn là BẢN MỚI của đúng chương trình Ba Mẹ đã duyệt — có mục
    /// <see cref="ExePhuMuc.XinDuyet"/> đang hiệu lực cùng tên tệp, cùng app cha, và chữ ký AppLocker (FQBN) cùng người ký O= + sản phẩm + tên gốc
    /// (opencode-cli.exe ký Anomaly, tên gốc «BUN.EXE»). Khi đó ghi mục mới theo băm của tệp mới mà không hỏi lại Ba Mẹ (tên đã cho, máy chủ không nhận
    /// lời xin lại). Tệp mới phải ở cùng thư mục với tệp đã duyệt, hoặc cùng thư mục ông (thư mục phiên bản đổi: cli\2.4.5-x64 → cli\2.4.6-x64) — chữ ký
    /// của runtime chung (Bun: sản phẩm BUN, tên gốc BUN.EXE) không đủ phân biệt chương trình. Exe không ký, sản phẩm quá rộng (Windows), hay khác bất kỳ
    /// phần nào của chữ ký ⇒ không (game ký số đổi tên vẫn bị giữ chặn).</summary>
    public static ExePhuMuc? BanMoiCuaMucDaDuyet(ExePhuMuc moi, IEnumerable<ExePhuMuc>? ds, ISet<string> allowed)
    {
        if (ds == null || !moi.XinDuyet || moi.Publisher == null || moi.Product == null || SanPhamQuaRong(moi.Product) || string.IsNullOrWhiteSpace(moi.Binary)
            || GiaTriO(moi.Publisher) is not { } o) return null;
        bool B(string? a, string? b) => a != null && b != null && string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);
        var thuMoi = Thu(moi.DuongDan);
        // thư mục ông chỉ khi thư mục cha cũ là thư mục phiên bản (có chữ số: 2.4.5-x64, app-1.2.3) và tệp mới không ở chỗ bé thả tệp
        bool CungCho(string cu) => Thu(cu) is { } t && thuMoi != null
            && (B(t, thuMoi) || Regex.IsMatch(TenTep(t), "[0-9]", RegexOptions.None, TimeSpan.FromSeconds(1)) && !ProcessGuard.LaChoConThaTep(moi.DuongDan)
                && Thu(t) is { } ong && Thu(thuMoi) is { } ongMoi && B(ong, ongMoi));
        return ds.FirstOrDefault(m => m.XinDuyet && HieuLuc(m, allowed) && B(m.Ten, moi.Ten) && B(m.Cha, moi.Cha)
            && B(GiaTriO(m.Publisher), o) && B(m.Product, moi.Product) && B(m.Binary, moi.Binary) && CungCho(m.DuongDan));
    }

    /// <summary>Hai định danh tệp (băm AppLocker «0x…» / SHA-256 phẳng) cùng một tệp — không phân biệt hoa thường; thiếu một bên ⇒ không.</summary>
    public static bool CungId(string? a, string? b) => !string.IsNullOrEmpty(a) && !string.IsNullOrEmpty(b) && string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);

    /// <summary>#1114 / #1184: Ba Mẹ đã cho TÊN exe phụ <paramref name="m"/> mà máy không có mục đúng tệp đang bị chặn — lời duyệt sinh từ luồng app lạ, bản agent cũ
    /// không ghi mục, hay tệp cùng chỗ đã được thay (OpenCode cài lại) — nên trước đây bị giữ chặn mãi với «tệp này khác tệp Ba Mẹ đã duyệt», bé xin lại tên
    /// cũng không đổi gì. Nhận ĐÚNG tệp này (ghim theo băm) khi: tệp ký số HỢP LỆ (<paramref name="oTepHopLe"/>: O= của chữ ký kiểm bằng WinVerifyTrust, cùng O= trong
    /// chữ ký của mục) cùng người ký với exe app cha đang chạy (opencode-cli.exe và OpenCode.exe cùng Anomaly — sản phẩm / tên gốc khác: BUN, BUN.EXE), không ở chỗ
    /// bé thả tệp, và không có mục Ba Mẹ đã duyệt cho tên này ở CHỖ KHÁC mà của người ký khác / không ký (Ba Mẹ đã duyệt chương trình khác mang tên đó).
    /// Game đổi tên thành exe phụ không mang chữ ký của người ký app cha ⇒ vẫn chặn. Review #1213: thêm điều kiện tệp nằm DƯỚI thư mục cài thật của app cha
    /// (<see cref="TrongThuMucCaiCha"/>) — thư mục đó người dùng ghi được thì còn phải cùng sản phẩm; ngoài thư mục cài chỉ khi cùng sản phẩm và không ở chỗ
    /// người dùng ghi được (<see cref="NguoiDungGhiDuoc"/>). Tên app cha trong đường dẫn (bé tự tạo được) không bao giờ đủ.</summary>
    public static bool NhanTheoNguoiKyCha(ExePhuMuc m, AppChaChay cha, IEnumerable<ExePhuMuc>? ds, ISet<string> allowed, string? oTepHopLe, string? winDir = null)
    {
        bool B(string? a, string? b) => a != null && b != null && string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);
        if (!m.XinDuyet || !allowed.Contains(m.Ten) || GiaTriO(m.Publisher) is not { } o) return false;
        if (!B(o, cha.O) || !B(oTepHopLe, cha.O)) return false;
        // người ký lớn ký cả hệ điều hành (Microsoft): exe «Windows» (cmd, powershell…) đổi tên thành exe phụ đã cho không được nhận; tên app cha cũng không
        // (exe cùng người ký đổi tên thành chính app cha); chữ ký phải có sản phẩm + tên gốc
        if (SanPhamQuaRong(m.Product) || string.IsNullOrWhiteSpace(m.Binary) || B(m.Ten, TenTep(cha.DuongDan)) || B(m.Ten, cha.Muc)) return false;
        if (string.IsNullOrWhiteSpace(m.DuongDan) || ProcessGuard.LaChoConThaTep(m.DuongDan, winDir)) return false;
        // tệp phải nằm DƯỚI thư mục cài thật của app cha (thư mục exe của tiến trình cha đang chạy) — tên riêng của app cha trong đường dẫn KHÔNG đủ: bé tự tạo
        // AppData\Local\teams rồi chép exe lạ cùng người ký (Microsoft) dưới tên exe phụ đã cho. Thư mục cài người dùng ghi được (AppData\Local\Programs\…)
        // thì còn phải cùng sản phẩm với app cha (bé chép pwsh.exe vào thư mục VS Code). Ngoài thư mục cài của app cha: chỉ khi cùng sản phẩm (chữ ký hợp lệ đã
        // kiểm cả chuỗi — oTepHopLe) và tệp KHÔNG ở chỗ người dùng ghi được.
        var cungSanPham = B(m.Product, cha.Product);
        if (TrongThuMucCaiCha(m.DuongDan, cha, winDir))
        {
            if (NguoiDungGhiDuoc(cha.DuongDan, winDir) && !cungSanPham) return false;
        }
        else if (!cungSanPham || NguoiDungGhiDuoc(m.DuongDan, winDir)) return false;
        // mục Ba Mẹ đã duyệt cùng tên (kể cả CÙNG chỗ): có chữ ký mà khác người ký / sản phẩm / tên gốc ⇒ Ba Mẹ duyệt chương trình khác; không ký mà ở chỗ
        // khác ⇒ cũng vậy — đều không tự nhận (không thay mục Ba Mẹ đã duyệt bằng tệp khác). Mục không ký CÙNG chỗ (bản cũ không ghi chữ ký) thì không cản.
        return !(ds ?? Enumerable.Empty<ExePhuMuc>()).Any(x => x.XinDuyet && B(x.Ten, m.Ten)
            && (GiaTriO(x.Publisher) is { } ox
                ? !B(ox, o) || !B(x.Product, m.Product) || !B(x.Binary, m.Binary)
                : !B(x.DuongDan, m.DuongDan)));
    }

    /// <summary>#1184: <paramref name="duong"/> nằm DƯỚI thư mục exe của tiến trình app cha đang chạy (thư mục cài thật), app cha không ở chỗ bé thả tệp.</summary>
    public static bool TrongThuMucCaiCha(string duong, AppChaChay cha, string? winDir = null)
    {
        if (string.IsNullOrWhiteSpace(duong) || string.IsNullOrWhiteSpace(cha.DuongDan) || ProcessGuard.LaChoConThaTep(cha.DuongDan, winDir)) return false;
        var t = Thu(cha.DuongDan.Replace('/', '\\'));
        var d = duong.Replace('/', '\\');
        return t != null && !d.Contains(@"\..\") && d.StartsWith(t.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>#1184: chỗ tài khoản thường tự tạo thư mục / chép tệp vào được. Danh sách CHO PHÉP (không phải danh sách chặn): chỉ coi là KHÔNG ghi được khi
    /// nằm ở chỗ chỉ quản trị ghi trên ổ hệ thống — Program Files / Program Files (x86) / WindowsApps, thư mục Windows chỉ-quản-trị
    /// (<see cref="ProcessGuard.LaChoTinCay"/>). Còn lại đều ghi được: hồ sơ người dùng, ProgramData, thư mục ở gốc ổ (C:\Riot Games — gốc C: cho Authenticated
    /// Users tạo thư mục con), ổ khác (D:\SteamLibrary), ổ subst; thư mục Steam trong Program Files (Steam cấp Users ghi); tên 8.3 («PROGRA~1») / «..» không
    /// so được ⇒ coi như ghi được.</summary>
    public static bool NguoiDungGhiDuoc(string duong, string? winDir = null)
    {
        if (string.IsNullOrWhiteSpace(duong) || ProcessGuard.LaChoConThaTep(duong, winDir)) return true;
        var p = duong.Replace('/', '\\');
        if (p.Length < 4 || p[1] != ':' || p[2] != '\\' || char.ToUpperInvariant(p[0]) != ProcessGuard.OSDrive) return true;
        if (p.Contains('~') || p.Contains(@"\..\") || p.Contains(@"\.\")) return true;
        if (p.Split('\\').Any(x => x.Equals("Steam", StringComparison.OrdinalIgnoreCase) || x.Equals("steamapps", StringComparison.OrdinalIgnoreCase))) return true;
        return !ProcessGuard.LaChoTinCay(p, winDir, null);
    }

    private static readonly Regex BamRegex = new("^0x[0-9A-Fa-f]{64}$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));

    /// <summary>Ngoại lệ thêm vào luật Deny «chỉ app học»: exe ký ⇒ FilePublisherCondition (nhà phát hành + sản phẩm + tên tệp; tự cho theo app cha ⇒ mọi tệp
    /// của sản phẩm), mọi phiên bản (cập nhật vẫn chạy). Không ký ⇒ FileHashCondition đúng băm lúc bị chặn. Không bao giờ ngoại lệ theo thư mục.</summary>
    public static IEnumerable<XElement> NgoaiLe(IEnumerable<ExePhuMuc>? ds, ISet<string> allowed)
    {
        if (ds == null) yield break;
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var m in ds.Where(m => HieuLuc(m, allowed)))
        {
            if (TheoChuKy(m))
            {
                if (seen.Add("p|" + m.Publisher + "|" + m.Product + "|" + m.Binary))
                    yield return new XElement("FilePublisherCondition",
                        new XAttribute("PublisherName", m.Publisher!), new XAttribute("ProductName", m.Product!), new XAttribute("BinaryName", m.Binary!),
                        new XElement("BinaryVersionRange", new XAttribute("LowSection", "*"), new XAttribute("HighSection", "*")));
                continue;
            }
            if (m.Bam != null && BamRegex.IsMatch(m.Bam) && m.Dai > 0 && seen.Add("h|" + m.Bam))
            {
                yield return new XElement("FileHashCondition",
                    new XElement("FileHash",
                        new XAttribute("Type", "SHA256"),
                        new XAttribute("Data", "0x" + m.Bam[2..].ToUpperInvariant()),
                        new XAttribute("SourceFileName", m.Ten),
                        new XAttribute("SourceFileLength", m.Dai)));
            }
        }
    }

    /// <summary>Vân tay các ngoại lệ đang hiệu lực — đổi thì ghi lại chính sách.</summary>
    public static string VanTay(IEnumerable<ExePhuMuc>? ds, ISet<string> allowed) =>
        string.Join(";", NgoaiLe(ds, allowed).Select(x => x.ToString(SaveOptions.DisableFormatting)));

    /// <summary>Tên cho khay / lời xin Ba Mẹ: «Update (của Zalo)» — Ba Mẹ biết chương trình phụ thuộc app nào.</summary>
    public static string TenHienThi(ExePhuMuc m)
    {
        var ten = m.Ten.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? m.Ten[..^4] : m.Ten;
        if (ten.Length > 0) ten = char.ToUpperInvariant(ten[0]) + ten[1..];
        return string.IsNullOrWhiteSpace(m.TenCha) ? ten : ten + " (của " + m.TenCha!.Trim() + ")";
    }

    /// <summary>Đóng-app dự phòng (ProcessEnforcer) không đóng exe phụ AppLocker đã cho chạy theo ngoại lệ ở trên: đúng đường dẫn của mục đang hiệu lực, hoặc
    /// (mục theo chữ ký) cùng chữ ký số hợp lệ + sản phẩm + tên gốc (OriginalFilename, như luật AppLocker) — exe phụ cập nhật sang thư mục phiên bản mới vẫn
    /// không bị đóng. <paramref name="kyHopLe"/>: O= + ProductName + OriginalFilename của chữ ký HỢP LỆ của tệp (null = không ký / hỏng).</summary>
    /// <param name="bamPhang">#1114: AppLocker KHÔNG gác (Windows Home / luật chưa áp) — không có gì bảo đảm tệp ở đường dẫn đó đúng tệp đã duyệt, nên mục theo
    /// băm chỉ được khi SHA-256 phẳng của tệp đang chạy trùng <see cref="ExePhuMuc.Sha256"/>; mục theo chữ ký đi nhánh kiểm chữ ký bên dưới. null = AppLocker
    /// đang gác (đường dẫn của mục có ngoại lệ là đủ).</param>
    public static bool ChoChay(string path, IEnumerable<ExePhuMuc>? ds, ISet<string> allowed, Func<string, (string O, string Product, string? Goc)?> kyHopLe,
        Func<string, string?>? bamPhang = null)
    {
        if (ds == null || string.IsNullOrWhiteSpace(path)) return false;
        var hl = ds.Where(m => HieuLuc(m, allowed)).ToList();
        if (hl.Count == 0) return false;
        if (bamPhang == null)
        {
            if (hl.Any(m => string.Equals(m.DuongDan, path, StringComparison.OrdinalIgnoreCase) && NgoaiLe(new[] { m }, allowed).Any())) return true;
        }
        else
        {
            var cungDuong = hl.Where(m => string.Equals(m.DuongDan, path, StringComparison.OrdinalIgnoreCase) && !TheoChuKy(m) && m.Sha256 != null).ToList();
            if (cungDuong.Count > 0 && bamPhang(path) is { Length: > 0 } h && cungDuong.Any(m => string.Equals(m.Sha256, h, StringComparison.OrdinalIgnoreCase))) return true;
        }
        // #1015 08/12: so tên gốc (OriginalFilename) với Binary như luật AppLocker — tên tệp có thể khác (opencode-cli.exe ↔ BUN.EXE); tệp không có tên gốc
        // trong thông tin phiên bản thì so theo tên tệp
        var ho = hl.Where(TheoChuKy).ToList();
        if (ho.Count == 0) return false;
        var k = kyHopLe(path);
        if (k is not { } x) return false;
        var goc = string.IsNullOrWhiteSpace(x.Goc) ? TenTep(path) : x.Goc!.Trim();
        return ho.Any(m => string.Equals(GiaTriO(m.Publisher), x.O, StringComparison.OrdinalIgnoreCase)
            && string.Equals(m.Product!.Trim(), x.Product.Trim(), StringComparison.OrdinalIgnoreCase)
            && string.Equals(m.Binary!.Trim(), goc, StringComparison.OrdinalIgnoreCase));
    }
}
