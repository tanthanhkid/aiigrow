using System.Security.Cryptography;
using System.Text;

namespace AiiGrow.Core;

/// <summary>
/// #1019 (thuộc #1017): «Xin mở tệp trên máy» — bé xin mở MỘT tệp bài học .html / .htm đã tải về. Hợp đồng chung #1017/#1018/#1019:
/// POST device/xin-duyet {kieu: "tep", muc: URL file:/// chuẩn, ten: tên tệp, sha256: băm nội dung (64 hex chữ thường)}; Ba Mẹ duyệt đúng tệp;
/// dong-bo › windows.web.tep = [{url, sha256}] ⇒ dịch vụ chỉ thêm đúng URL vào URLAllowlist khi tệp còn đó và băm còn khớp (<see cref="TepChoPhep"/>).
/// Lớp THUẦN (đổi đường dẫn ⇔ URL, kiểm đầu vào, băm luồng) để test ngoài Windows.
/// </summary>
public static class XinTepView
{
    public const string TheTep = "Tệp trên máy";
    public const string HuongDan = "Chọn tệp bài học (.html) con đã tải về";
    public const string NutChon = "Chọn tệp…";
    public const string NutChonLai = "Chọn tệp khác…";
    public const string NutGui = "Xin Ba Mẹ mở tệp này";
    public const string ChuaChon = "Chọn một tệp để xin";
    public const string ChiMoDung = "Chỉ mở đúng tệp này. Tệp bị sửa hoặc thay thì phải xin lại.";
    /// <summary>Dán / gõ chuỗi <c>file:</c> ở thẻ «Trang web» ⇒ chuyển sang thẻ tệp kèm câu này.</summary>
    public const string LaTep = "Đây là tệp trên máy — con xin ở thẻ «Tệp trên máy» nhé";
    public const string SaiDuoi = "Chỉ xin được tệp trang web (.html)";
    public const string KhongThay = "Không đọc được tệp này trên máy. Con bấm «Chọn tệp…» để chọn lại nhé.";
    public const string DuongDai = "Đường dẫn tệp dài quá. Con chép tệp vào thư mục Tải về rồi chọn lại nhé.";
    public const string QuaLon = "Tệp này lớn quá, Ba Mẹ chưa duyệt được.";
    /// <summary>Bộ lọc hộp chọn tệp (OpenFileDialog.Filter).</summary>
    public const string BoLoc = "Trang web (*.html;*.htm)|*.html;*.htm";
    public const string TieuDeHopChon = "Chọn tệp bài học";
    /// <summary>Hợp đồng: <c>muc</c> ≤ 500 ký tự.</summary>
    public const int UrlToiDa = 500;
    /// <summary>Không băm tệp lớn hơn chừng này (bài HTML vài trăm KB; trần chặn đọc mãi tệp khổng lồ mỗi lượt áp luật).</summary>
    public const long TranByte = 20L * 1024 * 1024;

    /// <summary>Nút mở tệp trên màn «Ba Mẹ đã cho mở»: «Mở bai.html».</summary>
    public static string MoTep(string ten) => "Mở " + ten;
    /// <summary>Chip màn kết quả: «Mẹ Lan đã cho mở tệp!».</summary>
    public static string DaChoMo(string? nguoi) => XinVayView.TenBaMe(nguoi) + " đã cho mở tệp!";

    /// <summary>Chuỗi bắt đầu bằng «file:» (không phân biệt hoa thường, bỏ khoảng trắng đầu).</summary>
    public static bool LaChuoiFile(string? s) => (s ?? "").TrimStart().StartsWith("file:", StringComparison.OrdinalIgnoreCase);

    /// <summary>Đuôi .html / .htm (không phân biệt hoa thường).</summary>
    public static bool DuoiHopLe(string? duongDan)
    {
        var t = (duongDan ?? "").TrimEnd();
        return t.EndsWith(".html", StringComparison.OrdinalIgnoreCase) || t.EndsWith(".htm", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Đường dẫn ổ đĩa Windows tuyệt đối «C:\…\tệp» (không UNC, không «\\?\», không «..» / «.» làm thành phần, không ký tự cấm).</summary>
    public static bool LaDuongDanO(string? p)
    {
        if (string.IsNullOrEmpty(p) || p.Length < 4 || !char.IsAsciiLetter(p[0]) || p[1] != ':' || p[2] != '\\') return false;
        var phan = p[3..].Split('\\');
        foreach (var x in phan)
            if (x.Length == 0 || x == "." || x == ".." || x.IndexOfAny(KyTuCam) >= 0 || x.Any(char.IsControl)) return false;
        return true;
    }

    private static readonly char[] KyTuCam = { '/', ':', '*', '?', '"', '<', '>', '|' };

    /// <summary>Đường dẫn ổ đĩa ⇒ URL <c>file:///C:/…</c> ĐÚNG như Chrome / Edge tự dựng khi mở tệp (net::FilePathToFileURL rồi chuẩn hoá đường dẫn GURL):
    /// bộ lọc URLAllowlist so CHUỖI nên URL lệch một ký tự là tệp được duyệt vẫn bị «*» chặn. Giữ nguyên chữ / số / <c>- . _ ~ ! $ &amp; ' ( ) * + , : = @ [ ] ^ |</c>;
    /// mã hoá phần trăm (UTF-8, chữ HOA) mọi ký tự khác — khoảng trắng, chữ có dấu, <c>% ; # ? " &lt; &gt; ` { }</c>. Với tên thường (chữ, số, có dấu, khoảng trắng,
    /// ngoặc tròn) trùng dạng <c>Uri.AbsoluteUri</c> của hợp đồng. Tự làm (không gọi <see cref="Uri"/>) để test ngoài Windows ra đúng chuỗi như trên máy Con. Sai dạng ⇒ null.</summary>
    public static string? Url(string? duongDan)
    {
        var p = (duongDan ?? "").Trim();
        if (!LaDuongDanO(p)) return null;
        var sb = new StringBuilder("file:///");
        sb.Append(char.ToUpperInvariant(p[0])).Append(':');
        foreach (var phan in p[3..].Split('\\'))
        {
            sb.Append('/');
            foreach (var b in Encoding.UTF8.GetBytes(phan))
            {
                var c = (char)b;
                if (b < 0x80 && (char.IsAsciiLetterOrDigit(c) || GiuNguyen.IndexOf(c) >= 0)) sb.Append(c);
                else sb.Append('%').Append(b.ToString("X2"));
            }
        }
        var url = sb.ToString();
        return KiemUrl(url) ? url : null;
    }

    /// <summary>Ký tự Chrome để nguyên trong đường dẫn URL tệp (ngoài chữ / số).</summary>
    private const string GiuNguyen = "-._~!$&'()*+,:=@[]^|";

    /// <summary>URL đúng hợp đồng: <c>file:///X:/…</c>, ≤ 500 ký tự, không khúc «..» / «.», không «?» / «#», đuôi .html / .htm («bai...html» vẫn nhận).</summary>
    public static bool KiemUrl(string? url)
    {
        if (string.IsNullOrEmpty(url) || url.Length > UrlToiDa || url.IndexOfAny(new[] { '?', '#', '\\' }) >= 0 || url.Any(c => char.IsWhiteSpace(c) || char.IsControl(c))) return false;
        if (url.Split('/').Any(k => k is ".." or ".")) return false;
        if (!url.StartsWith("file:///", StringComparison.OrdinalIgnoreCase) || url.Length < 13) return false;
        if (!char.IsAsciiLetter(url[8]) || url[9] != ':' || url[10] != '/') return false;
        return DuoiHopLe(url);
    }

    /// <summary>URL <c>file:///C:/…</c> (hoặc đường dẫn «C:\…» bé dán) ⇒ đường dẫn ổ đĩa Windows; sai dạng ⇒ null. Không kiểm đuôi (để báo «chỉ .html» đúng lý do).</summary>
    public static string? DuongDan(string? chuoi)
    {
        var s = (chuoi ?? "").Trim().Trim('"');
        if (s.Length == 0) return null;
        if (!LaChuoiFile(s)) return LaDuongDanO(s) ? s : null;
        s = s[5..];
        // file:///C:/…  |  file://localhost/C:/…  |  file:/C:/…  (trình duyệt / Explorer có thể cho các dạng này)
        if (s.StartsWith("//localhost/", StringComparison.OrdinalIgnoreCase)) s = s[11..];
        else if (s.StartsWith("///", StringComparison.Ordinal)) s = s[2..];
        else if (s.StartsWith("//", StringComparison.Ordinal)) return null;   // file://máy/chia-sẻ (UNC) — không nhận
        if (!s.StartsWith('/')) return null;
        s = s[1..];
        var cat = s.IndexOfAny(new[] { '?', '#' });
        if (cat >= 0) s = s[..cat];
        string giai;
        try { giai = Uri.UnescapeDataString(s); } catch { return null; }
        if (giai.Length >= 2 && giai[1] == '|') giai = giai[0] + ":" + giai[2..];   // file:///C|/… kiểu cũ
        var p = giai.Replace('/', '\\');
        return LaDuongDanO(p) ? p : null;
    }

    /// <summary>Tên tệp (phần sau dấu «\» cuối).</summary>
    public static string Ten(string duongDan)
    {
        var i = duongDan.LastIndexOf('\\');
        return i >= 0 ? duongDan[(i + 1)..] : duongDan;
    }

    /// <summary>Thư mục chứa tệp (không có «\» cuối; ổ gốc giữ «C:\»).</summary>
    public static string ThuMuc(string duongDan)
    {
        var i = duongDan.LastIndexOf('\\');
        return i <= 2 ? duongDan[..3] : duongDan[..i];
    }

    /// <summary>Đường dẫn rút gọn cho bé xem: «C:\…\Downloads\bai.html» khi dài quá <paramref name="toiDa"/> ký tự.</summary>
    public static string RutGon(string duongDan, int toiDa = 48)
    {
        if (duongDan.Length <= toiDa) return duongDan;
        var ten = Ten(duongDan);
        var cha = ThuMuc(duongDan);
        var tenCha = Ten(cha);
        var gon = duongDan[..3] + "…\\" + (tenCha.Length > 0 && tenCha != cha ? tenCha + "\\" : "") + ten;
        return gon.Length <= toiDa || ten.Length + 4 > toiDa ? gon : duongDan[..3] + "…\\" + ten;
    }

    /// <summary>sha256 (64 hex chữ thường) của luồng; dài quá <see cref="TranByte"/> ⇒ null.</summary>
    public static string? Bam(Stream s)
    {
        using var sha = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var buf = new byte[81920];
        long tong = 0;
        int n;
        while ((n = s.Read(buf, 0, buf.Length)) > 0)
        {
            tong += n;
            if (tong > TranByte) return null;
            sha.AppendData(buf, 0, n);
        }
        return Convert.ToHexString(sha.GetHashAndReset()).ToLowerInvariant();
    }

    /// <summary>Băm tệp thật (đọc chia sẻ — trình duyệt đang mở tệp vẫn đọc được). Không có / không đọc được / quá trần ⇒ null.</summary>
    public static string? BamTep(string duongDan)
    {
        try
        {
            var fi = new FileInfo(duongDan);
            if (!fi.Exists || fi.Length > TranByte || (fi.Attributes & (FileAttributes.Directory | FileAttributes.Device)) != 0) return null;
            using var f = new FileStream(duongDan, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 81920, FileOptions.SequentialScan);
            return Bam(f);
        }
        catch { return null; }
    }

    /// <summary>Tên / chuỗi trông như tệp trang web trên máy («bai.html», «file:///…») — không phải tên miền (không có đuôi tên miền .html / .htm).</summary>
    public static bool LaTenTep(string? s) => LaChuoiFile(s) || (DuoiHopLe(s) && !(s ?? "").Contains('/'));

    /// <summary>Thông báo khi đường dẫn đọc được nhưng không phải ổ đĩa của máy (UNC / ổ mạng / ổ chỉ có trong phiên của bé).</summary>
    public const string KhongPhaiOMay = "Con chỉ xin được tệp nằm trên ổ đĩa của máy này (ví dụ thư mục Tải về).";

    /// <summary>Đường dẫn theo ĐÚNG hoa thường trên đĩa (ổ đĩa viết HOA): bé dán «c:\users\…\bai.html» thì URL được duyệt phải là dạng Chrome dùng khi mở tệp
    /// từ Explorer / thanh tải về (bộ lọc URL so phân biệt hoa thường). Khúc nào không tìm thấy ⇒ null.</summary>
    public static string? HoaThuongThat(string duongDan, ITepMay fs)
    {
        if (!LaDuongDanO(duongDan)) return null;
        var cur = char.ToUpperInvariant(duongDan[0]) + ":\\";
        foreach (var phan in duongDan[3..].Split('\\'))
        {
            var ds = fs.Ten(cur);
            var that = ds?.FirstOrDefault(n => string.Equals(n, phan, StringComparison.Ordinal)) ?? ds?.FirstOrDefault(n => string.Equals(n, phan, StringComparison.OrdinalIgnoreCase));
            if (that == null) return null;
            cur = cur.EndsWith('\\') ? cur + that : cur + "\\" + that;
        }
        return cur;
    }

    public static bool LaSha256(string? s) => s is { Length: 64 } && s.All(c => c is >= '0' and <= '9' or >= 'a' and <= 'f');

    /// <summary>Thẻ «Trang web» nhận chuỗi bé gõ / dán: không phải tệp ⇒ <see cref="DoiThe.KhongPhai"/>; chuỗi «file:» (hoặc «C:\…») ⇒ chuyển thẻ tệp,
    /// kèm đường dẫn điền sẵn khi đúng đuôi (còn tồn tại hay không do khay kiểm); sai đuôi ⇒ <see cref="DoiThe.SaiDuoi"/>.</summary>
    public static (DoiThe Kieu, string? DuongDan) TuTheWeb(string? chuoi)
    {
        var s = (chuoi ?? "").Trim();
        // đường dẫn «C:\…» chỉ tính khi đã đủ đuôi .html / .htm (bé đang gõ dở «C:\U…» thì chưa chuyển thẻ); «file:» chuyển ngay
        if (!LaChuoiFile(s) && !(LaDuongDanO(s.Trim('"')) && DuoiHopLe(s.Trim('"')))) return (DoiThe.KhongPhai, null);
        var p = DuongDan(s);
        if (p == null) return (DoiThe.ChuyenTep, null);
        return DuoiHopLe(p) ? (DoiThe.ChuyenTep, p) : (DoiThe.SaiDuoi, null);
    }

    public enum DoiThe { KhongPhai, ChuyenTep, SaiDuoi }
}

/// <summary>Một tệp Ba Mẹ đã cho mở (dong-bo › windows.web.tep[i]).</summary>
public sealed record TepCho(string Url, string Sha256);

/// <summary>Cổng hệ tệp để kiểm tệp được cho (tách để test).</summary>
public interface ITepMay
{
    /// <summary>sha256 hex chữ thường của tệp; không có / không đọc được / quá trần ⇒ null.</summary>
    string? Bam(string duongDan);
    /// <summary>Tên mọi mục (tệp lẫn thư mục) trong <paramref name="thuMuc"/>; không đọc được ⇒ null.</summary>
    IReadOnlyList<string>? Ten(string thuMuc);
}

public sealed class TepMayThat : ITepMay
{
    public static readonly TepMayThat Mot = new();
    public string? Bam(string duongDan) => XinTepView.BamTep(duongDan);
    public IReadOnlyList<string>? Ten(string thuMuc)
    {
        try { return Directory.EnumerateFileSystemEntries(thuMuc).Select(Path.GetFileName).Where(x => !string.IsNullOrEmpty(x)).Select(x => x!).ToList(); }
        catch { return null; }
    }
}

/// <summary>
/// Kiểm các tệp Ba Mẹ đã cho ở mỗi lượt áp luật web: chỉ tệp CÒN ĐÓ và băm KHỚP mới được thêm URL vào URLAllowlist.
/// KẼ TIỀN TỐ của Chromium: bộ lọc URL so đường dẫn theo TIỀN TỐ — cho «…/a.html» thì «…/a.html.html», «…/a.html (2).html», thư mục «…/a.html_files/…»
/// cũng lọt; cho «a.htm» thì «a.html» lọt. Hai lớp chặn:
///   1. Trong cùng thư mục có mục nào KHÁC mà tên bắt đầu bằng tên tệp được cho (không phân biệt hoa thường) ⇒ KHÔNG thêm tệp đó lượt này
///      (trừ khi mục kia cũng là tệp được cho và khớp băm — đằng nào cũng mở được).
///   2. Thêm vào URLBlocklist «URL + ký tự nối» thường gặp (<see cref="NoiChan"/>; tệp .htm thêm «l» / «L») — bộ lọc dài hơn thắng bộ lọc cho phép
///      ngắn hơn ⇒ tệp bé tạo ra GIỮA hai lượt kiểm (30 giây) với tên kiểu «a.html.html» vẫn bị chặn ngay.
/// </summary>
public static class TepChoPhep
{
    /// <summary>Ký tự (dạng trong URL) hay nối sau tên tệp khi lưu / chép đè: «.html», «-copy», «_1», «%20(2)» (khoảng trắng / chữ có dấu ⇒ «%»), «(2)»…</summary>
    /// «:» — luồng dữ liệu phụ NTFS «a.html:x.html» (băm luồng chính vẫn khớp, quét thư mục không thấy).
    public static readonly string[] NoiChan = { ".", ":", "-", "_", "~", "%", "(", ")", "[", "]", "!", "+", ",", "=", "@", "$", "&", "'", "^" };

    /// <summary>Mẫu URLBlocklist chặn kẽ tiền tố cho một URL được cho.</summary>
    public static List<string> MauChan(string url)
    {
        var ds = NoiChan.Select(c => url + c).ToList();
        if (url.EndsWith(".htm", StringComparison.OrdinalIgnoreCase)) { ds.Add(url + "l"); ds.Add(url + "L"); }
        return ds;
    }

    /// <summary>URL các tệp được thêm vào URLAllowlist lượt này (giữ thứ tự <paramref name="ds"/>, bỏ trùng). Lý do bỏ từng tệp ở <paramref name="bo"/> (để log).</summary>
    public static List<string> Kiem(IEnumerable<TepCho>? ds, ITepMay fs, List<string>? bo = null)
    {
        var khop = new List<(string Url, string DuongDan)>();
        var daXet = new HashSet<string>(StringComparer.Ordinal);
        foreach (var t in ds ?? Enumerable.Empty<TepCho>())
        {
            if (!daXet.Add(t.Url)) continue;
            var p = XinTepView.DuongDan(t.Url);
            // URL phải đúng là dạng chuẩn của chính đường dẫn đó (không tin chuỗi lạ: mã hoá khác ⇒ bộ lọc trình duyệt so lệch)
            if (p == null || !XinTepView.DuoiHopLe(p) || XinTepView.Url(p) != t.Url) { bo?.Add(t.Url + ": sai dạng"); continue; }
            var bam = fs.Bam(p);
            if (bam == null) { bo?.Add(t.Url + ": không có tệp / không đọc được"); continue; }
            if (!string.Equals(bam, t.Sha256, StringComparison.OrdinalIgnoreCase)) { bo?.Add(t.Url + ": băm không khớp (tệp đã bị sửa / thay)"); continue; }
            khop.Add((t.Url, p));
        }
        var duocCho = new HashSet<string>(khop.Select(k => k.DuongDan), StringComparer.OrdinalIgnoreCase);
        var ra = new List<string>();
        var tenThuMuc = new Dictionary<string, IReadOnlyList<string>?>(StringComparer.OrdinalIgnoreCase);
        foreach (var (url, p) in khop)
        {
            var ten = XinTepView.Ten(p);
            var thuMuc = XinTepView.ThuMuc(p);
            if (!tenThuMuc.TryGetValue(thuMuc, out var cung)) tenThuMuc[thuMuc] = cung = fs.Ten(thuMuc);   // mỗi thư mục đọc MỘT lần mỗi lượt
            if (cung == null) { bo?.Add(url + ": không đọc được thư mục"); continue; }   // không chắc ⇒ không cho
            var ke = cung.FirstOrDefault(n => !string.Equals(n, ten, StringComparison.OrdinalIgnoreCase) && n.StartsWith(ten, StringComparison.OrdinalIgnoreCase)
                && !duocCho.Contains(thuMuc.TrimEnd('\\') + "\\" + n));
            if (ke != null) { bo?.Add(url + ": cùng thư mục có «" + ke + "» trùng tiền tố — trình duyệt sẽ mở lọt"); continue; }
            ra.Add(url);
        }
        return ra;
    }
}
