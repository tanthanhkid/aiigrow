namespace AiiGrow.Core;

/// <summary>
/// «Xin thêm YouTube» (Bàn con-xin 16/11, #307: them-bxw40sw9 → them-6tn8aozf «Đã gửi» → them-359v1pre «Mẹ Lan đã thêm!» / them-vkdikuo0 «chưa thêm»).
/// Con tự xin Ba Mẹ thêm một app / trang chưa có trong danh sách (#258): Ba Mẹ chọn nhóm «Tính phút» / «Không tính phút» khi duyệt — chip trên hộp
/// chỉ cho Con biết hai nhóm, Con không chọn. Lời nhắn không bắt buộc (máy chủ cắt 100 ký tự). Lớp THUẦN để test.
/// </summary>
public static class XinThemView
{
    public const string TieuDeCuaSo = "AiiGrow · Xin thêm app";
    public static string Tieu(string ten) => "Xin thêm " + ten;
    public static string Phu(string ten) => ten + " chưa có trong danh sách của con";
    public const string BaMeChonNhom = "Ba Mẹ sẽ chọn nhóm";
    /// Mục «Ba Mẹ sẽ chọn nhóm» — một dòng chữ thông tin, không chip.
    public const string NhomThongTin = "Tính phút · 1 sao = 1 phút, hoặc Không tính phút";
    public const string GoiYNhan = "Nhắn Ba Mẹ: con cần dùng để làm gì ạ";
    public static string Nut(string ten) => "Xin Ba Mẹ thêm " + ten;

    // Đã gửi (them-6tn8aozf)
    public const string DaGui = "Đã gửi Ba Mẹ!";
    public static string ConXin(string ten) => "Con xin thêm " + ten;
    /// <summary>Dòng lời xin trong thẻ «Chờ có mạng» (mất mạng): «Xin thêm YouTube».</summary>
    public static string DongDaLuu(string ten) => "Xin thêm " + ten;
    public const string DangCho = "Đang chờ Ba Mẹ";
    public const string TraLoiBaoNgay = "Ba Mẹ trả lời là máy báo con ngay.";
    /// <summary>«Chơi tiếp · còn 18 sao = 18 phút chơi»; hết sao / chưa chơi được ⇒ «Về Hôm nay».</summary>
    public static string ChoiTiep(BoSo? so) => so is { PhutChoiDuoc: > 0 } ? "Chơi tiếp · " + so.Cau.Con : "Về Hôm nay";

    // Ba Mẹ đã thêm (them-359v1pre)
    public static string DaThem(string? nguoi) => XinVayView.TenBaMe(nguoi) + " đã thêm!";
    /// <summary>«Tính phút · 18 sao = 18 phút chơi» (câu của bộ số) / «Không tính phút · không trừ sao».</summary>
    public static string NhomDaThem(bool khongTinh, BoSo? so)
    {
        if (khongTinh) return "Không tính phút · không trừ sao";
        return so != null ? "Tính phút · " + BoSoSao.SaoVaPhut(so) : "Tính phút · 1 sao = 1 phút";
    }
    public static string Mo(string ten) => "Mở " + ten;
    public static string MoTam(string? nguoi, int phut) => $"{XinVayView.TenBaMe(nguoi)} cho mở {phut} phút!";

    // Ba Mẹ chưa thêm (them-vkdikuo0)
    public static string ChuaThem(string ten) => "Ba Mẹ chưa thêm " + ten;
    public static string ConPhut(BoSo? so) => "Con " + (so ?? BoSoSao.Tinh(0, 0, 0, null)).Cau.Con;
    /// <summary>Bong bóng: «Ba Mẹ chưa thêm YouTube lúc này. Con xin lại sau được nhé!» + lời nhắn của Ba Mẹ (nếu có).</summary>
    public static string LoiChuaThem(string ten, string? loiNhan)
        => $"Ba Mẹ chưa thêm {ten} lúc này. Con xin lại sau được nhé!" + (string.IsNullOrWhiteSpace(loiNhan) ? "" : " " + loiNhan!.Trim());
    public const string XinLai = "Xin lại";
    public const string VeTrangChinh = "Về trang chính";
}

/// <summary>#780: bảng công cụ hệ thống Windows — không hiện ở lưới «App trên máy» của bé xin thêm. BẢN SAO của server/lib/luat-app.ts › MUC_CONG_CU / TEN_CONG_CU
/// (Ba Mẹ «Thêm app»): sửa một nơi thì sửa nơi kia (server/lib/cong-cu-780.test.ts đối chiếu hai bảng).</summary>
public static class CongCuHeThongView
{
    private static readonly HashSet<string> Muc = new(StringComparer.OrdinalIgnoreCase) { "mstsc.exe", "iexplore.exe", "taskmgr.exe", "resmon.exe", "perfmon.exe", "eventvwr.exe", "taskschd.msc", "compmgmt.msc", "devmgmt.msc", "diskmgmt.msc", "services.msc",
        "cmd.exe", "powershell.exe", "pwsh.exe", "wt.exe", "conhost.exe", "regedit.exe", "mmc.exe", "msiexec.exe", "charmap.exe", "git-bash.exe", "git-cmd.exe",
        "storedesktopextension.exe", "windowspackagemanagerserver.exe", "gamebar.exe", "gamebarftserver.exe", "rstmwservice.exe", "msconfig.exe", "dxdiag.exe", "control.exe", "winver.exe", "wscript.exe", "cscript.exe" };
    private static readonly string[] Ten = { "command prompt", "task manager", "remote desktop", "remote desktop connection", "internet explorer", "resource monitor", "performance monitor",
        "registry editor", "device manager", "task scheduler", "event viewer", "disk cleanup", "system configuration", "character map", "windows powershell", "windows terminal" };

    public static bool La(string? muc, string? ten)
    {
        var m = (muc ?? "").Trim();
        if (m.Length > 0 && (Muc.Contains(m) || Muc.Contains(m + ".exe"))) return true;
        var t = (ten ?? "").Trim();
        if (t.Length == 0) t = m;   // như máy chủ: không có tên ⇒ so mục với bảng tên («Windows Terminal»)
        // «powershell» là TỪ trọn vẹn như máy chủ (/\bpowershell\b/) — «PowerShellStudio» không phải công cụ
        return t.Length > 0 && (Array.Exists(Ten, x => string.Equals(x, t, StringComparison.OrdinalIgnoreCase))
            || System.Text.RegularExpressions.Regex.IsMatch(t, @"\bpowershell\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase, TimeSpan.FromSeconds(1)));
    }
}

/// <summary>#422: một app đã cài trên máy cho lưới «App trên máy» (dịch vụ → khay qua <see cref="PipeCmd.AppMay"/>).
/// <see cref="Muc"/> = định danh thật gửi máy chủ (tên exe chữ thường / gói Store — như <see cref="AppThat.Muc"/>), <see cref="Ten"/> = tên hiển thị.</summary>
public sealed class AppTrenMay
{
    public string Muc { get; set; } = "";
    public string Ten { get; set; } = "";
    /// <summary>#1154: Ba Mẹ đã cho phép app này cho bé đang dùng máy (theo luật đã đồng bộ về máy) — dịch vụ đánh dấu lúc trả danh sách,
    /// lưới «App trên máy» ẩn đi; Ba Mẹ thu hồi ⇒ lần hỏi sau không còn dấu, app hiện lại. Vẫn trả cả app đã duyệt để khay tra tên app (hộp kết quả).</summary>
    public bool DaDuyet { get; set; }
}

/// <summary>
/// #422 «Xin thêm app / web» (Bàn con-xin them-vkqmcblk Hôm nay · them-1bpjmixa menu khay · them-c0sycsos hộp chọn app · them-u94tbp3x hộp gõ web).
/// Hộp hai thẻ «App trên máy» (lưới app đã cài) / «Trang web» (ô địa chỉ); gửi POST device/xin-duyet {muc, ten, lyDo, kieu}; kết quả dùng lại màn
/// «Đã gửi Ba Mẹ!» / «… đã thêm!» / «Ba Mẹ chưa thêm …» của <see cref="XinThemView"/>. Lớp THUẦN để test.
/// </summary>
public static class XinThemChonView
{
    public const string KieuApp = "app";
    public const string KieuWeb = "web";
    /// <summary>#1019: thẻ «Tệp trên máy» — xin mở một tệp .html (<see cref="XinTepView"/>).</summary>
    public const string KieuTep = "tep";

    /// <summary>Nút trên thẻ Sao ở Hôm nay (ngay dưới «Xin Ba Mẹ cho vay sao») — cả «Mở hết» lẫn «Theo danh sách».</summary>
    public const string NutHomNay = "Xin thêm app / web";
    /// <summary>Mục menu khay ngay dưới «Xin Ba Mẹ cho vay sao…».</summary>
    public const string MenuKhay = "Xin thêm app / web…";
    public const string TieuDeCuaSo = "AiiGrow · Xin thêm app / web";
    public const string Tieu = "Xin thêm app / web";
    public const string Phu = "Chọn app, trang web hoặc tệp bài học trên máy";
    public const string TheApp = "App trên máy";
    public const string TheWeb = "Trang web";
    public const string AppDaCai = "App đã cài trên máy";
    /// <summary>#1124: ô tìm phía trên lưới app — lọc theo tên (không phân biệt hoa thường / dấu).</summary>
    public const string TimApp = "Tìm app trên máy";
    public const string GoiYTimApp = "Gõ tên app, ví dụ Minecraft";
    public static string KhongThayApp(string tim) => "Không thấy app «" + tim.Trim() + "» trên máy. Con thử gõ tên khác nhé.";
    /// <summary>#1154: mọi app trên máy đều đã được Ba Mẹ cho phép.</summary>
    public const string DaDuyetHet = "Các app trên máy đều đã được Ba Mẹ cho phép. Con có thể xin trang web ở thẻ «Trang web».";
    public const string DangDocApp = "Đang đọc app trên máy…";
    public const string ChuaCoApp = "Chưa đọc được app trên máy. Con thử lại sau chút, hoặc gõ địa chỉ ở thẻ «Trang web».";
    public const string DiaChiWeb = "Địa chỉ trang web";
    public const string GoiYWeb = "Gõ địa chỉ trang con muốn vào, ví dụ scratch.mit.edu";
    public const string LoiNhanChoBaMe = "Lời nhắn cho Ba Mẹ";
    public const string NutWeb = "Xin Ba Mẹ mở trang này";
    /// <summary>Kiểm tại máy trước khi gửi (cùng câu máy chủ trả với lỗi web_sai).</summary>
    public const string WebSai = "Gõ địa chỉ trang web, ví dụ scratch.mit.edu";

    /// <summary>Nút gửi ở thẻ app: «Xin Ba Mẹ thêm Minecraft»; chưa chọn ⇒ «Chọn một app để xin» (nút tắt).</summary>
    public static string NutApp(string? ten) => string.IsNullOrWhiteSpace(ten) ? "Chọn một app để xin" : XinThemView.Nut(ten.Trim());

    /// <summary>Chỉ «app» / «web» / «tep» được gửi máy chủ; giá trị khác ⇒ null (không gửi trường kieu).</summary>
    public static string? ChuanKieu(string? kieu) => kieu is KieuApp or KieuWeb or KieuTep ? kieu : null;

    /// <summary>Kiểm cơ bản địa chỉ trang tại máy: bỏ «https://», đường dẫn / cổng (giữ «www.» — máy chủ tự chuẩn hoá, không tự nới thành «edu.vn»); phải là tên miền có dấu chấm, đuôi ≥ 2 chữ cái.
    /// Trả tên miền chữ thường (gửi máy chủ — máy chủ vẫn chuẩn hoá lại) hoặc null ⇒ hiện <see cref="WebSai"/>.</summary>
    public static string? ChuanWeb(string? diaChi)
    {
        var t = (diaChi ?? "").Trim().ToLowerInvariant();
        if (t.Length == 0 || t.Length > XinMoView.MucToiDa || t.Any(char.IsWhiteSpace)) return null;
        var i = t.IndexOf("://", StringComparison.Ordinal);
        if (i >= 0) t = t[(i + 3)..];
        var cat = t.IndexOfAny(new[] { '/', '?', '#' });
        if (cat >= 0) t = t[..cat];
        var at = t.LastIndexOf('@');
        if (at >= 0) t = t[(at + 1)..];
        var cong = t.IndexOf(':');
        if (cong >= 0) t = t[..cong];
        t = t.TrimEnd('.');
        var nhan = t.Split('.');
        if (nhan.Length < 2) return null;
        foreach (var n in nhan)
            if (n.Length is 0 or > 63 || n[0] == '-' || n[^1] == '-' || !n.All(c => char.IsLetterOrDigit(c) || c == '-')) return null;
        var duoi = nhan[^1];
        if (duoi.Length < 2 || !duoi.All(char.IsLetter) || DuoiTep.Contains(duoi)) return null;   // «paint.exe» là app, không phải trang
        return WebPolicy.Sach(t);   // cùng một định nghĩa tên miền với bộ áp luật web (chỉ a-z0-9.-) — duyệt xong là luật có hiệu lực
    }

    /// <summary>Đuôi tệp chạy được — gõ «roblox.exe» ở thẻ web là nhầm app.</summary>
    private static readonly HashSet<string> DuoiTep = new(StringComparer.Ordinal) { "exe", "msi", "bat", "cmd", "lnk", "appx", "msix" };

    /// <summary>Lưới app: bỏ mục trống / trùng (giữ bản đầu), bỏ chính AiiGrow + công cụ hệ thống (#780), xếp theo tên (không phân biệt hoa thường).</summary>
    public static List<AppTrenMay> Loc(IEnumerable<AppTrenMay>? ds)
    {
        var thay = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var ra = new List<AppTrenMay>();
        foreach (var a in ds ?? Enumerable.Empty<AppTrenMay>())
        {
            var muc = (a.Muc ?? "").Trim();
            if (muc.Length == 0 || muc.StartsWith("aiigrow", StringComparison.OrdinalIgnoreCase) || !thay.Add(muc)) continue;
            var ten = string.IsNullOrWhiteSpace(a.Ten) ? muc : a.Ten.Trim();
            if (CongCuHeThongView.La(muc, ten)) continue;   // #780: công cụ hệ thống không để bé xin
            ra.Add(new AppTrenMay { Muc = muc, Ten = ten, DaDuyet = a.DaDuyet });
        }
        ra.Sort((x, y) => string.Compare(x.Ten, y.Ten, StringComparison.OrdinalIgnoreCase));
        return ra;
    }

    /// <summary>#1154: mục Ba Mẹ đã cho phép theo luật trên máy — «Cho phép» (allowedApps), «Không tính phút» (learningApps), «Tính phút» (appTinhGio,
    /// playChoices: vẫn là app đã duyệt kể cả lúc hết sao). Dùng luật GỐC của bé (trước khi trừ app «Tính phút» vì hết sao).</summary>
    public static HashSet<string> MucDaDuyet(Policy? p)
    {
        var tap = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if (p == null) return tap;
        foreach (var m in p.AllowedApps.Concat(p.LearningApps).Concat(p.AppTinhGio).Concat(p.PlayChoices).Concat(p.AppDaCho))
            if (!string.IsNullOrWhiteSpace(m)) tap.Add(m.Trim());
        return tap;
    }

    /// <summary>#1154: bản sao danh sách có dấu <see cref="AppTrenMay.DaDuyet"/> — app có mục nằm trong <paramref name="daDuyet"/>, mở rộng MỘT chiều
    /// mục chính → bí danh đúng như lúc thực thi (<see cref="ChanAppThat.MoRongTen"/>; <paramref name="mucChinh"/>: bí danh → mục chính). Bí danh được
    /// duyệt KHÔNG kéo mục chính thành đã duyệt (thực thi không thả mục chính ⇒ ẩn đi thì Con mất đường xin). Không sửa danh sách gốc.</summary>
    public static List<AppTrenMay> DanhDauDaDuyet(IEnumerable<AppTrenMay>? ds, ISet<string> daDuyet, IReadOnlyDictionary<string, string>? mucChinh = null)
    {
        var tap = new HashSet<string>(ChanAppThat.MoRongTen(daDuyet, mucChinh), StringComparer.OrdinalIgnoreCase);
        return (ds ?? Enumerable.Empty<AppTrenMay>())
            .Select(a => new AppTrenMay { Muc = a.Muc, Ten = a.Ten, DaDuyet = tap.Contains((a.Muc ?? "").Trim()) })
            .ToList();
    }

    /// <summary>#1154 + #1124: app hiện ở lưới «App trên máy» — bỏ app đã được duyệt, lọc theo ô tìm (tên hoặc mục, không phân biệt hoa thường / dấu).</summary>
    public static List<AppTrenMay> ChoXin(IEnumerable<AppTrenMay>? ds, string? tim = null)
    {
        var t = BoDau(tim);
        return (ds ?? Enumerable.Empty<AppTrenMay>())
            .Where(a => !a.DaDuyet && (t.Length == 0 || BoDau(a.Ten).Contains(t, StringComparison.Ordinal) || BoDau(a.Muc).Contains(t, StringComparison.Ordinal)))
            .ToList();
    }

    private const string CoDau = "àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ";
    private const string KhongDau = "aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd";

    /// <summary>Chữ thường, bỏ dấu tiếng Việt, gộp khoảng trắng — bảng tay (dự án chạy InvariantGlobalization, không dựa vào Normalize).</summary>
    public static string BoDau(string? s)
    {
        var t = (s ?? "").Trim().ToLowerInvariant();
        var sb = new System.Text.StringBuilder(t.Length);
        var trang = false;
        foreach (var c in t)
        {
            if (char.IsWhiteSpace(c)) { if (!trang && sb.Length > 0) sb.Append(' '); trang = true; continue; }
            trang = false;
            // dấu rời (base + U+0300/0301/0303/0309/0323…: bàn phím / tên app dạng NFD) — CharUnicodeInfo không phụ thuộc ICU
            if (char.GetUnicodeCategory(c) == System.Globalization.UnicodeCategory.NonSpacingMark) continue;
            var i = CoDau.IndexOf(c);
            sb.Append(i >= 0 ? KhongDau[i] : c);
        }
        return sb.ToString().TrimEnd();
    }
}
