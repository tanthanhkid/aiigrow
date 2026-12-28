using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace AiiGrow.Core;

// #1466 «Kế hoạch» trong app Con trên Windows: kiểu dữ liệu, khoảng ngày + câu chữ, bản nháp, nhãn «Đã đổi» / «Mới thêm», gửi và gửi lại.
// Cùng luật với điện thoại (mobile/src/lib/ke-hoach-con.ts); hợp đồng máy chủ: docs/API-KE-HOACH.md. Thuần (không đọc đồng hồ, không đụng WinForms) ⇒ có test.
// «Hôm nay» luôn lấy từ máy chủ (moc.homNay, theo múi giờ gia đình), không dùng giờ máy của con.

public class KhKhoang
{
    /// <summary>ngay | tuan | thang.</summary>
    public string Loai { get; set; } = "";
    /// <summary>yyyy-MM-dd, ngày đầu.</summary>
    public string TuNgay { get; set; } = "";
    /// <summary>yyyy-MM-dd, ngày cuối.</summary>
    public string DenNgay { get; set; } = "";
}

public sealed class KhMoc
{
    public string HomNay { get; set; } = "";
    public string NgayMai { get; set; } = "";
    public KhKhoang TuanNay { get; set; } = new();
    public KhKhoang TuanToi { get; set; } = new();
    public KhKhoang ThangNay { get; set; } = new();
    public KhKhoang ThangToi { get; set; } = new();
}

public sealed class HvLamLaiKh
{
    public string Luot { get; set; } = "";
    public string? LoiNhan { get; set; }
    public string? LyDo { get; set; }
}

public sealed class HvTuChoiKh
{
    public string? LyDo { get; set; }
}

/// <summary>Phần con đặt ra của một việc: tên, số lần, cách khoe.</summary>
public interface IKhNoiDung
{
    string Ten { get; }
    int SoLan { get; }
    string Cach { get; }
}

public sealed class HvViecKh : IKhNoiDung
{
    public string Id { get; set; } = "";
    public string Ten { get; set; } = "";
    public int SoLan { get; set; } = 1;
    /// <summary>anh | ghi_am | van_ban.</summary>
    public string Cach { get; set; } = "anh";
    /// <summary>Sao mỗi lần làm — có sau khi Ba Mẹ duyệt.</summary>
    public int? Sao { get; set; }
    public bool BaMeBo { get; set; }
    public bool CanSua { get; set; }
    /// <summary>moi | doi | null — so với bản đã gửi trước.</summary>
    public string? Nhan { get; set; }
    public string? TaskId { get; set; }
    /// <summary>chua_toi_ngay | con_lan | lam_lai | cho_duyet | xong | het_han | null.</summary>
    public string? TinhTrang { get; set; }
    /// <summary>Nơi DUY NHẤT quyết định có nút «Khoe Ba Mẹ» (máy chủ tính).</summary>
    public bool GuiDuoc { get; set; }
    public int DaLam { get; set; }
    public int SaoDuoc { get; set; }
    public List<string> LuotCho { get; set; } = new();
    public HvLamLaiKh? LamLai { get; set; }
    public HvTuChoiKh? TuChoi { get; set; }
    public int SoLanLo { get; set; }
}

public sealed class HvKeHoach : KhKhoang
{
    public string Id { get; set; } = "";
    public DateTimeOffset? BatDauLuc { get; set; }
    /// <summary>0 giờ sau ngày cuối, theo giờ nhà.</summary>
    public DateTimeOffset? Han { get; set; }
    /// <summary>nhap | cho_duyet | can_sua | da_duyet | dang_lam | het_han.</summary>
    public string TrangThai { get; set; } = "";
    public bool DaDuyet { get; set; }
    public int Ban { get; set; }
    public bool SuaDuoc { get; set; }
    public int BatDauSau { get; set; }
    public int ConNgay { get; set; }
    public string? LoiNhan { get; set; }
    public string? NguoiXuLy { get; set; }
    public DateTimeOffset? XuLyLuc { get; set; }
    public DateTimeOffset? GuiLuc { get; set; }
    public int TongLan { get; set; }
    public int DaLam { get; set; }
    public int SaoDuoc { get; set; }
    public int? SaoToiDa { get; set; }
    public List<HvViecKh> Viec { get; set; } = new();
    /// <summary>«Hôm nay» của gia đình, app chép từ <see cref="KhMoc.HomNay"/> (máy chủ không gửi kèm từng kế hoạch) ⇒ kế hoạch hết hạn gọi được «Tuần trước».</summary>
    public string? HomNay { get; set; }
}

/// <summary>GET hoc-vien/ke-hoach.</summary>
public sealed class HvDsKeHoach
{
    public KhMoc Moc { get; set; } = new();
    public List<HvKeHoach> Ds { get; set; } = new();
}

/// <summary>GET hoc-vien/ke-hoach/:id và mọi POST (trừ xoa).</summary>
public sealed class HvMotKeHoach
{
    public HvKeHoach? KeHoach { get; set; }
}

/// <summary>Khoảng ngày và câu chữ. Ngày là chuỗi yyyy-MM-dd nên không lệ thuộc múi giờ máy.</summary>
public static class KhNgay
{
    public const string LoaiNgay = "ngay", LoaiTuan = "tuan", LoaiThang = "thang";
    public static readonly IReadOnlyList<string> DsLoai = new[] { LoaiNgay, LoaiTuan, LoaiThang };
    /// <summary>Máy chủ không nhận khoảng xa hơn chừng này ngày.</summary>
    private const int XaToiDa = 366;
    private const string Dang = "yyyy-MM-dd";
    private static readonly string[] TenThu = { "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy", "Chủ Nhật" };

    public static bool LaNgay(string? d) => DateOnly.TryParseExact(d, Dang, CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
    private static DateOnly Doc(string d) => DateOnly.ParseExact(d, Dang, CultureInfo.InvariantCulture);
    private static string Ghi(DateOnly d) => d.ToString(Dang, CultureInfo.InvariantCulture);

    public static string Cong(string d, int n) => Ghi(Doc(d).AddDays(n));
    /// <summary>0 = thứ Hai … 6 = Chủ Nhật.</summary>
    private static int Thu(DateOnly d) => ((int)d.DayOfWeek + 6) % 7;
    private static bool Truoc(string a, string b) => string.CompareOrdinal(a, b) < 0;

    public static string TenLoai(string loai) => loai == LoaiNgay ? "1 ngày" : loai == LoaiThang ? "1 tháng" : "1 tuần";
    public static string CauHoi(string loai) => loai == LoaiNgay ? "Con chọn ngày nào?" : loai == LoaiThang ? "Con chọn tháng nào?" : "Con chọn tuần nào?";

    /// <summary>«28/12».</summary>
    public static string NgayThang(string d) { var x = Doc(d); return $"{x.Day}/{x.Month}"; }
    /// <summary>«thứ Bảy 2/1».</summary>
    public static string ThuNgay(string d) => $"{TenThu[Thu(Doc(d))]} {NgayThang(d)}";
    public static string HoaDau(string s) => s.Length == 0 ? s : char.ToUpperInvariant(s[0]) + s[1..];
    private static string Dai(KhKhoang k) => $"{NgayThang(k.TuNgay)} – {NgayThang(k.DenNgay)}";

    /// <summary>Khoảng chứa <paramref name="ngay"/> (cùng luật máy chủ): đúng ngày đó · thứ Hai → Chủ Nhật · ngày đầu → ngày cuối tháng.</summary>
    public static KhKhoang KhoangCua(string loai, string ngay)
    {
        var d = Doc(ngay);
        if (loai == LoaiTuan)
        {
            var tu = d.AddDays(-Thu(d));
            return new KhKhoang { Loai = loai, TuNgay = Ghi(tu), DenNgay = Ghi(tu.AddDays(6)) };
        }
        if (loai == LoaiThang)
        {
            var dau = new DateOnly(d.Year, d.Month, 1);
            return new KhKhoang { Loai = loai, TuNgay = Ghi(dau), DenNgay = Ghi(dau.AddMonths(1).AddDays(-1)) };
        }
        return new KhKhoang { Loai = loai, TuNgay = ngay, DenNgay = ngay };
    }

    public static bool CungKhoang(string loai, string a, string b) => KhoangCua(loai, a).TuNgay == KhoangCua(loai, b).TuNgay;

    public static string CauHan(KhKhoang k) => "Hạn: hết " + (k.Loai == LoaiTuan ? ThuNgay(k.DenNgay) : "ngày " + NgayThang(k.DenNgay));

    /// <summary>«Làm hôm nào cũng được, từ thứ Hai 28/12 tới hết Chủ Nhật 3/1.»</summary>
    public static string CauLamLuc(KhKhoang k) => k.Loai == LoaiNgay ? $"Làm trong ngày {ThuNgay(k.TuNgay)}."
        : k.Loai == LoaiTuan ? $"Làm hôm nào cũng được, từ {ThuNgay(k.TuNgay)} tới hết {ThuNgay(k.DenNgay)}."
        : $"Làm hôm nào cũng được, từ ngày {NgayThang(k.TuNgay)} tới hết ngày {NgayThang(k.DenNgay)}.";

    public sealed record Nhanh(string Chu, string Phu, string Ngay);

    /// <summary>Các ô chọn nhanh («Ngày khác» do màn tự thêm).</summary>
    public static IReadOnlyList<Nhanh> ChonNhanh(string loai, KhMoc moc)
    {
        if (loai == LoaiNgay) return new[] { new Nhanh("Hôm nay", NgayThang(moc.HomNay), moc.HomNay), new Nhanh("Ngày mai", NgayThang(moc.NgayMai), moc.NgayMai) };
        if (loai == LoaiTuan)
        {
            var sauNua = KhoangCua(LoaiTuan, Cong(moc.TuanToi.DenNgay, 1));
            return new[] { new Nhanh("Tuần này", Dai(moc.TuanNay), moc.TuanNay.TuNgay), new Nhanh("Tuần tới", Dai(moc.TuanToi), moc.TuanToi.TuNgay), new Nhanh("Tuần sau nữa", Dai(sauNua), sauNua.TuNgay) };
        }
        return new[] { new Nhanh("Tháng này", "đến " + NgayThang(moc.ThangNay.DenNgay), moc.ThangNay.TuNgay), new Nhanh("Tháng sau", Dai(moc.ThangToi), moc.ThangToi.TuNgay) };
    }

    /// <summary>Các mốc tính từ một ngày (cùng luật máy chủ) — chỉ dùng khi chưa tải được mốc của máy chủ.</summary>
    public static KhMoc MocTu(string homNay)
    {
        KhKhoang tuan = KhoangCua(LoaiTuan, homNay), thang = KhoangCua(LoaiThang, homNay);
        return new KhMoc
        {
            HomNay = homNay, NgayMai = Cong(homNay, 1),
            TuanNay = tuan, TuanToi = KhoangCua(LoaiTuan, Cong(tuan.DenNgay, 1)), ThangNay = thang, ThangToi = KhoangCua(LoaiThang, Cong(thang.DenNgay, 1)),
        };
    }

    /// <summary>Mở màn lập: chọn sẵn khoảng kế tiếp — kế hoạch còn chờ Ba Mẹ duyệt.</summary>
    public static string MacDinh(string loai, KhMoc moc) => loai == LoaiNgay ? moc.NgayMai : loai == LoaiThang ? moc.ThangToi.TuNgay : moc.TuanToi.TuNgay;

    /// <summary>«Hôm nay» của gia đình: có sẵn thì dùng, không thì suy từ batDauSau / conNgay; đã hết hạn mà không có sẵn ⇒ null.</summary>
    private static string? HomNayCua(HvKeHoach k) => k.HomNay ?? (k.BatDauSau > 0 ? Cong(k.TuNgay, -k.BatDauSau) : k.ConNgay > 0 ? Cong(k.DenNgay, 1 - k.ConNgay) : null);

    /// <summary>Mốc giờ theo giờ nhà (không theo múi giờ máy con): «19:30», không phải hôm nay thì «19:30 ngày 25/12». Độ lệch suy từ <see cref="HvKeHoach.Han"/>.</summary>
    public static string LucNha(DateTimeOffset? luc, HvKeHoach k)
    {
        if (luc is not { } l || k.Han is not { } han || !LaNgay(k.DenNgay)) return "";
        var lech = Doc(k.DenNgay).AddDays(1).ToDateTime(TimeOnly.MinValue) - han.UtcDateTime;
        var t = l.UtcDateTime + lech;
        var gio = t.ToString("HH:mm", CultureInfo.InvariantCulture);
        var ngay = Ghi(DateOnly.FromDateTime(t));
        return ngay == HomNayCua(k) ? gio : $"{gio} ngày {NgayThang(ngay)}";
    }

    /// <summary>«Tuần tới · 28/12 – 3/1», «Tuần trước · 14/12 – 20/12», «Ngày mai · Chủ Nhật 27/12», «Tháng 3/2027».</summary>
    public static string Tieu(HvKeHoach k)
    {
        var nay = HomNayCua(k);
        if (k.Loai == LoaiNgay)
        {
            var ten = nay == k.TuNgay ? "Hôm nay" : nay != null && Cong(nay, 1) == k.TuNgay ? "Ngày mai" : null;
            return ten != null ? $"{ten} · {ThuNgay(k.TuNgay)}" : HoaDau(ThuNgay(k.TuNgay));
        }
        if (k.Loai == LoaiTuan)
        {
            if (nay != null)
            {
                var t0 = KhoangCua(LoaiTuan, nay).TuNgay;
                foreach (var (lech, ten) in new[] { (0, "Tuần này"), (7, "Tuần tới"), (14, "Tuần sau nữa"), (-7, "Tuần trước") })
                    if (Cong(t0, lech) == k.TuNgay) return $"{ten} · {Dai(k)}";
            }
            return "Tuần " + Dai(k);
        }
        var d = Doc(k.TuNgay);
        if (nay != null)
        {
            var t = KhoangCua(LoaiThang, nay);
            if (t.TuNgay == k.TuNgay) return "Tháng này · " + Dai(k);
            if (Cong(t.DenNgay, 1) == k.TuNgay) return "Tháng sau · " + Dai(k);
            if (Truoc(k.DenNgay, nay) && d.Year == Doc(nay).Year) return $"Tháng {d.Month} · {Dai(k)}";
        }
        return $"Tháng {d.Month}/{d.Year}";
    }

    /// <summary>Tên và khoảng ngày tách riêng cho đầu màn: «Tuần này» + «21/12 – 27/12»; tên đã có ngày thì Dai null.</summary>
    public static (string Ten, string? Dai) TachTieu(HvKeHoach k)
    {
        var p = Tieu(k).Split(" · ");
        return (p[0], p.Length > 1 ? p[1] : null);
    }

    // ---- lịch «Ngày khác»

    public static readonly IReadOnlyList<string> CotLich = new[] { "T2", "T3", "T4", "T5", "T6", "T7", "CN" };

    /// <summary>Các ô của tháng chứa <paramref name="ngay"/>: ô trống đầu tháng là null, cột đầu là thứ Hai.</summary>
    public static IReadOnlyList<string?> OLich(string ngay)
    {
        var k = KhoangCua(LoaiThang, ngay);
        var ra = new List<string?>();
        for (var i = 0; i < Thu(Doc(k.TuNgay)); i++) ra.Add(null);
        for (var d = k.TuNgay; !Truoc(k.DenNgay, d); d = Cong(d, 1)) ra.Add(d);
        return ra;
    }

    /// <summary>Ngày đã qua và ngày quá xa (máy chủ từ chối) không chọn được.</summary>
    public static bool ChonDuoc(string ngay, string homNay) => !Truoc(ngay, homNay) && !Truoc(Cong(homNay, XaToiDa), ngay);
    public static string TenThang(string ngay) { var d = Doc(ngay); return $"Tháng {d.Month} năm {d.Year}"; }
    public static int SoNgay(string ngay) => Doc(ngay).Day;

    /// <summary>Ngày đầu tháng trước / sau; null khi cả tháng đó không còn ngày nào chọn được.</summary>
    public static string? ThangKe(string ngay, int buoc, string homNay)
    {
        var k = KhoangCua(LoaiThang, ngay);
        var den = KhoangCua(LoaiThang, buoc > 0 ? Cong(k.DenNgay, 1) : Cong(k.TuNgay, -1));
        return Truoc(den.DenNgay, homNay) || Truoc(Cong(homNay, XaToiDa), den.TuNgay) ? null : den.TuNgay;
    }

    /// <summary>Khoảng đã qua hết (so với hôm nay của gia đình).</summary>
    public static bool DaQua(KhKhoang k, string homNay) => Truoc(k.DenNgay, homNay);
}

/// <summary>Một việc đang lập. K: khoá trên màn; Id: có khi máy chủ đã biết việc này; Bo: vừa bỏ, còn lấy lại được (chỉ khi sửa kế hoạch đã gửi).</summary>
public sealed record KhViecNhap : IKhNoiDung
{
    public string K { get; init; } = "";
    public string? Id { get; init; }
    public string Ten { get; init; } = "";
    public int SoLan { get; init; } = 1;
    public string Cach { get; init; } = "anh";
    public bool Bo { get; init; }
}

/// <summary>Bản con đang lập hoặc đang sửa (không đổi tại chỗ: mỗi lần sửa ra bản mới). Khoa: sinh một lần, máy chủ dùng để không tạo hai kế hoạch;
/// Id + Ban: đang sửa kế hoạch có sẵn; TrangThai: trạng thái con đang thấy lúc gửi; DaGui: nội dung các lần đã bấm gửi — mất phản hồi rồi sửa tiếp thì
/// đối chiếu để giữ đúng id từng việc; ChonLaiTu: lập từ kế hoạch cũ này.</summary>
public sealed record KhNhap
{
    public string Khoa { get; init; } = "";
    public string Loai { get; init; } = KhNgay.LoaiTuan;
    public string Ngay { get; init; } = "";
    public List<KhViecNhap> Viec { get; init; } = new();
    public string? Id { get; init; }
    public int? Ban { get; init; }
    public string? TrangThai { get; init; }
    public List<List<KhViecNhap>>? DaGui { get; init; }
    public string? ChonLaiTu { get; init; }
}

public static class KhNhapView
{
    public const int TenToiDa = 90, SoLanToiDa = 100, ViecToiDa = 30;
    private static readonly TimeSpan HanRegex = TimeSpan.FromSeconds(1);

    public static readonly IReadOnlyList<(string Gia, string Chu, string Phu)> CachKhoe = new[]
    {
        ("anh", "Chụp hình", "chụp hình"), ("ghi_am", "Thu tiếng", "thu tiếng"), ("van_ban", "Viết vài câu", "viết vài câu"),
    };

    private static readonly (string Chu, string Ten, string Cach)[] GoiYNgan =
    {
        ("Gấp quần áo", "Gấp quần áo", "anh"), ("Tưới cây", "Tưới cây", "anh"), ("Tập đàn", "Tập đàn 15 phút", "ghi_am"), ("Vẽ tranh", "Vẽ một bức tranh", "anh"),
    };
    private static readonly (string Chu, string Ten, string Cach)[] GoiYThang =
    {
        ("Đọc sách", "Đọc xong 1 cuốn sách", "van_ban"), ("Đi bơi", "Đi bơi", "anh"), ("Dọn tủ", "Dọn tủ đồ chơi", "anh"), ("Tập đàn", "Tập một bản đàn mới", "ghi_am"),
    };
    /// <summary>Gợi ý việc: bấm là điền tên + cách khoe hay dùng cho việc đó.</summary>
    public static IReadOnlyList<(string Chu, string Ten, string Cach)> GoiY(string loai, bool coMicro)
        => (loai == KhNgay.LoaiThang ? GoiYThang : GoiYNgan).Select(g => (g.Chu, g.Ten, CachTrenMay(g.Cach, coMicro))).ToList();

    /// <summary>Cách khoe dùng được trên máy này: không có micro thì «Thu tiếng» đổi thành «Chụp hình» (máy chủ đòi bản ghi thật, không gửi thay được).</summary>
    public static string CachTrenMay(string cach, bool coMicro) => cach == "ghi_am" && !coMicro ? "anh" : cach;

    /// <summary>Các cách con được chọn cho một việc; không có micro thì bỏ «Thu tiếng», trừ việc đang sửa vốn đã thu tiếng (<paramref name="von"/>).</summary>
    public static IReadOnlyList<(string Gia, string Chu, string Phu)> CachChon(bool coMicro, string? von)
        => CachKhoe.Where(c => c.Gia == von || CachTrenMay(c.Gia, coMicro) == c.Gia).ToList();

    /// <summary>Tên việc con gõ ⇒ gộp dấu cách, bỏ đầu đuôi, chuẩn NFC.</summary>
    public static string GonTen(string? s) => Regex.Replace(s ?? "", @"\s+", " ", RegexOptions.None, HanRegex).Trim().Normalize(NormalizationForm.FormC);

    public static KhNhap Moi(string khoa, string loai, KhMoc moc) => new() { Khoa = khoa, Loai = loai, Ngay = KhNgay.MacDinh(loai, moc) };

    public static KhNhap Tu(HvKeHoach kh) => new()
    {
        Khoa = kh.Id, Id = kh.Id, Ban = kh.Ban, Loai = kh.Loai, Ngay = kh.TuNgay,
        Viec = kh.Viec.Select(x => new KhViecNhap { K = x.Id, Id = x.Id, Ten = x.Ten, SoLan = x.SoLan, Cach = x.Cach }).ToList(),
    };

    /// <summary>«Chọn lại» kế hoạch cũ: việc Ba Mẹ giữ, bỏ id và sao; ngày cũ đã qua nên về khoảng mặc định, con chọn lại; máy không có micro thì thu tiếng đổi sang chụp hình.</summary>
    public static KhNhap ChonLai(HvKeHoach kh, string khoa, KhMoc moc, bool coMicro) => Moi(khoa, kh.Loai, moc) with
    {
        ChonLaiTu = kh.Id,
        Viec = kh.Viec.Where(x => !x.BaMeBo).Select((x, i) => new KhViecNhap { K = "m" + (i + 1), Ten = x.Ten, SoLan = x.SoLan, Cach = CachTrenMay(x.Cach, coMicro) }).ToList(),
    };

    /// <summary>Đổi 1 ngày / 1 tuần / 1 tháng: giữ nguyên các việc, về khoảng mặc định của loại mới.</summary>
    public static KhNhap DoiLoai(KhNhap n, string loai, KhMoc moc) => loai == n.Loai ? n : n with { Loai = loai, Ngay = KhNgay.MacDinh(loai, moc) };

    /// <summary>Nháp để qua ngày: khoảng cũ đã qua ⇒ về khoảng mặc định, các việc giữ nguyên.</summary>
    public static KhNhap ChuanKhoang(KhNhap n, KhMoc moc) => KhNgay.DaQua(KhNgay.KhoangCua(n.Loai, n.Ngay), moc.HomNay) ? n with { Ngay = KhNgay.MacDinh(n.Loai, moc) } : n;

    /// <summary>Đọc bản nháp đã lưu trên máy; hỏng / sai dạng ⇒ null.</summary>
    public static KhNhap? Doc(string? chu)
    {
        if (string.IsNullOrWhiteSpace(chu)) return null;
        try
        {
            var n = JsonSerializer.Deserialize<KhNhap>(chu, Json.Options);
            return n is { Khoa.Length: > 0, Viec: not null } && KhNgay.DsLoai.Contains(n.Loai) && KhNgay.LaNgay(n.Ngay)
                && n.Viec.All(DungViec) && (n.DaGui == null || n.DaGui.All(l => l != null && l.All(DungViec))) ? n : null;
        }
        catch (JsonException) { return null; }
    }
    private static bool DungViec(KhViecNhap? v) => v is { K.Length: > 0, Ten: not null, SoLan: >= 1 } && CachKhoe.Any(c => c.Gia == v.Cach);

    public static string Ghi(KhNhap n) => JsonSerializer.Serialize(n, Json.Options);

    public static List<KhViecNhap> Giu(IEnumerable<KhViecNhap> viec) => viec.Where(v => !v.Bo).ToList();

    public static KhNhap Them(KhNhap n, string ten, int soLan, string cach)
    {
        // không dùng lại khoá của việc đã bỏ (lần gửi trước có thể còn nhắc tới)
        var lon = n.Viec.Concat((n.DaGui ?? new()).SelectMany(x => x))
            .Select(x => Regex.Match(x.K, @"^m(\d{1,6})$", RegexOptions.None, HanRegex)).Where(m => m.Success).Select(m => int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture)).DefaultIfEmpty(0).Max();
        return n with { Viec = n.Viec.Append(new KhViecNhap { K = "m" + (lon + 1), Ten = ten, SoLan = soLan, Cach = cach }).ToList() };
    }

    public static KhNhap Sua(KhNhap n, string k, string ten, int soLan, string cach)
        => n with { Viec = n.Viec.Select(x => x.K == k ? x with { Ten = ten, SoLan = soLan, Cach = cach } : x).ToList() };

    /// <summary>Bỏ việc: kế hoạch đã gửi thì chỉ đánh dấu để lấy lại được; đang lập thì xoá hẳn.</summary>
    public static KhNhap Bo(KhNhap n, string k)
        => n with { Viec = n.Ban > 0 ? n.Viec.Select(x => x.K == k ? x with { Bo = true } : x).ToList() : n.Viec.Where(x => x.K != k).ToList() };

    public static KhNhap LayLai(KhNhap n, string k) => n with { Viec = n.Viec.Select(x => x.K == k ? x with { Bo = false } : x).ToList() };

    public static bool CungViec(IKhNoiDung a, IKhNoiDung b) => a.Ten == b.Ten && a.SoLan == b.SoLan && a.Cach == b.Cach;
    private static bool CungDs(IReadOnlyList<IKhNoiDung> a, IReadOnlyList<IKhNoiDung> b) => a.Count == b.Count && a.Zip(b).All(x => CungViec(x.First, x.Second));

    /// <summary>Nhãn so với bản đã gửi: moi | doi | null.</summary>
    public static string? NhanViec(KhViecNhap v, IReadOnlyList<HvViecKh> cu)
    {
        var t = cu.FirstOrDefault(x => x.Id == v.Id);
        return t == null ? "moi" : CungViec(t, v) ? null : "doi";
    }
    public static string? ChuNhan(string? nhan) => nhan == "moi" ? "Mới thêm" : nhan == "doi" ? "Đã đổi" : null;
    public static bool CoDoi(IEnumerable<KhViecNhap> viec, IReadOnlyList<HvViecKh> cu) => viec.Any(v => v.Bo ? cu.Any(x => x.Id == v.Id) : NhanViec(v, cu) != null);

    /// <summary>«3 lần · chụp hình»; chỉ đổi số lần ⇒ «2 lần, trước là 3 lần».</summary>
    public static string PhuViec(IKhNoiDung v, IKhNoiDung? truoc = null)
        => truoc != null && truoc.SoLan != v.SoLan && truoc.Ten == v.Ten && truoc.Cach == v.Cach ? $"{v.SoLan} lần, trước là {truoc.SoLan} lần"
            : $"{v.SoLan} lần · {CachKhoe.FirstOrDefault(c => c.Gia == v.Cach).Phu ?? "chụp hình"}";

    // ---- gửi

    /// <summary>Ghi lại nội dung sắp gửi (giữ 5 lần gần nhất). Lưu xuống máy TRƯỚC khi gọi <see cref="KhGui.Gui"/>.</summary>
    public static KhNhap GhiLanGui(KhNhap n)
    {
        var lan = Giu(n.Viec);
        var cu = n.DaGui ?? new();
        return cu.Count > 0 && CungDs(cu[^1], lan) ? n : n with { DaGui = cu.Append(lan).TakeLast(5).ToList() };
    }

    /// <summary>Gắn id của máy chủ vào việc trên màn, kẻo gửi lại thành «Mới thêm» hết. <paramref name="lan"/> = lần gửi đã tới máy chủ (cùng thứ tự);
    /// không có thì khớp theo nội dung rồi theo tên.</summary>
    private static List<KhViecNhap> GanId(List<KhViecNhap> viec, List<HvViecKh> mayChu, List<KhViecNhap>? lan)
    {
        var theoLan = new Dictionary<string, string>();
        if (lan != null) for (var i = 0; i < lan.Count; i++) theoLan[lan[i].K] = mayChu[i].Id;
        var coId = mayChu.Select(x => x.Id).ToHashSet();
        var ra = viec.Select(v => v with { Id = theoLan.TryGetValue(v.K, out var id) ? id : v.Id != null && coId.Contains(v.Id) ? v.Id : null }).ToList();
        if (lan != null) return ra;
        var daGan = ra.Where(v => v.Id != null).Select(v => v.Id!).ToHashSet();
        var con = mayChu.Where(x => !daGan.Contains(x.Id)).ToList();
        foreach (var khop in new Func<IKhNoiDung, IKhNoiDung, bool>[] { CungViec, (a, b) => a.Ten == b.Ten })
            for (var j = 0; j < ra.Count; j++)
            {
                if (ra[j].Id != null) continue;
                var i = con.FindIndex(x => khop(x, ra[j]));
                if (i < 0) continue;
                ra[j] = ra[j] with { Id = con[i].Id };
                con.RemoveAt(i);
            }
        return ra;
    }

    /// <summary>Lần gửi nào của máy này chính là bản máy chủ đang giữ (null = không phải do máy này gửi).</summary>
    public static List<KhViecNhap>? LanDaToi(KhNhap n, HvKeHoach kh) => n.DaGui?.FirstOrDefault(x => CungDs(x, kh.Viec));
    public static KhNhap NoiVao(KhNhap n, HvKeHoach kh) => n with { Id = kh.Id, Ban = kh.Ban, TrangThai = kh.TrangThai, Viec = GanId(n.Viec, kh.Viec, LanDaToi(n, kh)) };

    /// <summary>Mở lại bản sửa dở của kế hoạch. Khác số bản: do chính máy này gửi (mất phản hồi) ⇒ nối phần sửa vào bản mới; máy khác sửa ⇒ bỏ (Mat), màn phải báo con.</summary>
    public static (KhNhap Nhap, bool Mat) MoLai(KhNhap? cu, HvKeHoach kh)
    {
        if (cu == null || cu.Id != kh.Id) return (Tu(kh), false);
        if (cu.Ban == kh.Ban) return (cu, false);
        return LanDaToi(cu, kh) != null ? (NoiVao(cu, kh), false) : (Tu(kh), true);
    }

    /// <summary>Phần đang lập thành bản nháp của kế hoạch mới: khoá mới, quên kế hoạch cũ.</summary>
    public static KhNhap ThanhMoi(KhNhap n, string khoa) => new()
    {
        Khoa = khoa, Loai = n.Loai, Ngay = n.Ngay,
        Viec = Giu(n.Viec).Select(v => new KhViecNhap { K = v.K, Ten = v.Ten, SoLan = v.SoLan, Cach = v.Cach }).ToList(),
    };
}

/// <summary>Trả lời của một lần gọi máy chủ qua dịch vụ: Data khi được; không thì câu lỗi + mã + thân lỗi thô.</summary>
public sealed record HvTraLoi(string? Data, string? Loi = null, string? Ma = null, string? Than = null, bool MatMang = false)
{
    public bool Ok => Loi == null;

    /// <summary>Trường chữ trong thân lỗi (409 da_gui kèm id kế hoạch).</summary>
    public string? Truong(string ten)
    {
        if (string.IsNullOrWhiteSpace(Than)) return null;
        try
        {
            using var d = JsonDocument.Parse(Than);
            return d.RootElement.ValueKind == JsonValueKind.Object && d.RootElement.TryGetProperty(ten, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        }
        catch (JsonException) { return null; }
    }
}

/// <summary>KeHoach + Bao null: Ba Mẹ có đúng bản của con. Bao khác null: không gửi, mở kế hoạch đó và nói vì sao; Giu: phần con đang sửa, giữ lại để sửa tiếp;
/// LapLai: phần đang lập thành bản nháp của kế hoạch mới. Loi: chưa gửi được (nháp giữ nguyên).</summary>
public sealed record KhKetQuaGui(HvKeHoach? KeHoach, string? Bao = null, KhNhap? Giu = null, bool LapLai = false, HvTraLoi? Loi = null);

public static class KhGui
{
    private static readonly HashSet<string> CanXemLai = new() { "da_gui", "da_duyet", "da_sua_ban_moi", "het_han", "chua_doi", "duoc_nho_sua" };
    private static readonly HvTraLoi LoiDoc = new(null, CauLoi.LoiTrongMay);

    /// <summary>Gọi máy chủ: phương thức, đường sau «hoc-vien/», thân JSON.</summary>
    public delegate Task<HvTraLoi> Goi(string method, string duong, string? than);

    /// <summary>Gửi bản con đang lập / đang sửa. Máy chủ báo kế hoạch đã khác (409) ⇒ lấy lại kế hoạch rồi mới quyết: Ba Mẹ đã duyệt thì mở bản đã duyệt, không
    /// gửi đè; lần gửi trước đã tới mà mất phản hồi thì gửi tiếp phần con vừa sửa, giữ id từng việc. Lỗi khác (mất mạng, dữ liệu sai) trả ở <see cref="KhKetQuaGui.Loi"/>.</summary>
    public static async Task<KhKetQuaGui> Gui(Goi goi, KhNhap n)
    {
        var lapMoi = n.Id == null;
        for (var conThu = 2; ; conThu--)
        {
            var r = await GuiMotLan(goi, n);
            if (n.Id == null && n.ChonLaiTu != null && (r.Ma is "chua_het_han" or "khong_thay"))
            {
                // «Chọn lại» kế hoạch còn đang làm (máy chủ chỉ nhận kế hoạch hết hạn) hoặc vừa bị xoá ở máy khác ⇒ các việc đã nằm trong nháp, gửi như lập mới
                n = n with { ChonLaiTu = null };
                r = await GuiMotLan(goi, n);
            }
            if (r.Ok) return DocMot(r) is { } moi ? new KhKetQuaGui(moi) : new KhKetQuaGui(null, Loi: LoiDoc);

            var id = n.Id ?? r.Truong("id");
            if (string.IsNullOrEmpty(id) || r.Ma == null || !CanXemLai.Contains(r.Ma)) return new KhKetQuaGui(null, Loi: r);
            var lay = await goi("GET", "ke-hoach/" + Uri.EscapeDataString(id), null);
            if (!lay.Ok) return new KhKetQuaGui(null, Loi: lay);
            if (DocMot(lay) is not { } kh) return new KhKetQuaGui(null, Loi: LoiDoc);

            // con đang lập mới mà kế hoạch của lần gửi trước (mất phản hồi) đã xong chuyện ⇒ không bỏ việc con vừa ghi
            if (kh.DaDuyet) return lapMoi ? new KhKetQuaGui(kh, "da_duyet_giu", LapLai: true) : new KhKetQuaGui(kh, "da_duyet");
            if (kh.TrangThai == "het_han") return lapMoi ? new KhKetQuaGui(kh, "het_han_giu", LapLai: true) : new KhKetQuaGui(kh, "het_han");
            if (r.Ma == "chua_doi") return new KhKetQuaGui(kh);
            var tiep = KhNhapView.NoiVao(n, kh);
            // không phải bản con đang sửa, cũng không phải bản máy này từng gửi ⇒ máy khác vừa sửa, không đè
            if (KhNhapView.LanDaToi(n, kh) == null && n.Ban != kh.Ban) return lapMoi ? new KhKetQuaGui(kh, "ban_moi_giu", tiep) : new KhKetQuaGui(kh, "ban_moi");
            if (kh.TrangThai == "can_sua") return new KhKetQuaGui(kh, "can_sua", tiep);   // con phải thấy lời Ba Mẹ rồi tự bấm gửi lại
            if (conThu <= 0) return new KhKetQuaGui(null, Loi: r);
            n = tiep;
        }
    }

    private static Task<HvTraLoi> GuiMotLan(Goi goi, KhNhap n)
    {
        var viec = KhNhapView.Giu(n.Viec).Select(v => new { id = v.Id, ten = v.Ten, soLan = v.SoLan, cach = v.Cach }).ToList();
        // Json.Options bỏ trường null ⇒ việc mới không có id, lập thường không có chonLaiTu
        return n.Id != null
            ? goi("POST", $"ke-hoach/{Uri.EscapeDataString(n.Id)}/gui", JsonSerializer.Serialize(new { ban = n.Ban ?? 0, trangThai = n.TrangThai, loai = n.Loai, ngay = n.Ngay, viec }, Json.Options))
            : goi("POST", "ke-hoach", JsonSerializer.Serialize(new { khoa = n.Khoa, loai = n.Loai, ngay = n.Ngay, viec, gui = true, chonLaiTu = n.ChonLaiTu }, Json.Options));
    }

    private static HvKeHoach? DocMot(HvTraLoi r)
    {
        try { return r.Data == null ? null : JsonSerializer.Deserialize<HvMotKeHoach>(r.Data, Json.Options)?.KeHoach; }
        catch (JsonException) { return null; }
    }

    /// <summary>Câu báo khi không gửi được mà đưa con sang kế hoạch đang có.</summary>
    public static string? CauBao(string? bao) => bao switch
    {
        "da_duyet" => "Ba Mẹ vừa duyệt kế hoạch này rồi nên con không sửa được nữa. Đây là bản đã duyệt.",
        "can_sua" => "Ba Mẹ vừa nhờ con sửa. Phần con đang sửa vẫn còn, con bấm Sửa kế hoạch để làm tiếp nhé.",
        "da_duyet_giu" => "Kế hoạch con gửi lần trước đã được Ba Mẹ duyệt. Các việc con vừa ghi vẫn còn trong bản nháp ở mục Kế hoạch, con gửi thành kế hoạch mới được nhé.",
        "het_han_giu" => "Kế hoạch con gửi lần trước đã hết hạn. Các việc con vừa ghi vẫn còn trong bản nháp ở mục Kế hoạch, con gửi thành kế hoạch mới được nhé.",
        "ban_moi" => "Kế hoạch vừa được sửa ở máy khác nên phần con sửa dở không còn. Đây là bản mới nhất, con sửa trên bản này nhé.",
        "ban_moi_giu" => "Kế hoạch này vừa được sửa ở máy khác. Phần con đang sửa vẫn còn, con bấm Sửa kế hoạch để xem lại rồi gửi nhé.",
        "het_han" => "Kế hoạch này đã hết hạn nên không gửi được nữa.",
        _ => null,
    };
    public const string MatMang = "Chưa gửi được vì mất mạng. Các việc con nhập vẫn còn nguyên, có mạng thì bấm gửi lại nhé.";
}

/// <summary>Bản nháp kế hoạch lưu trên máy, mỗi bản một tệp, tách theo bé (máy dùng chung) và theo kế hoạch. Khoá «moi» = kế hoạch đang lập, chưa gửi.</summary>
public sealed class KhKhoNhap
{
    public const string Moi = "moi";
    private readonly string _dir;
    public KhKhoNhap(string dir) => _dir = dir;

    /// <summary>Mã bé / mã kế hoạch vào tên tệp: băm phần lạ để không bao giờ ra ngoài thư mục hay trùng nhau.</summary>
    public static string TenTep(string con, string khoa)
        => Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(con + "\n" + khoa)))[..32].ToLowerInvariant() + ".json";
    private string Duong(string con, string khoa) => Path.Combine(_dir, TenTep(con, khoa));

    public KhNhap? Doc(string con, string khoa)
    {
        try { var p = Duong(con, khoa); return File.Exists(p) ? KhNhapView.Doc(File.ReadAllText(p)) : null; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }

    /// <summary>null ⇒ xoá. false = không ghi được (đĩa đầy, bị khoá) — bản trên màn vẫn còn.</summary>
    public bool Ghi(string con, string khoa, KhNhap? n)
    {
        try
        {
            var p = Duong(con, khoa);
            if (n == null) { if (File.Exists(p)) File.Delete(p); return true; }
            Directory.CreateDirectory(_dir);
            var tam = p + ".tam";
            File.WriteAllText(tam, KhNhapView.Ghi(n));   // ghi tệp tạm rồi thay: tắt máy giữa chừng không làm hỏng bản cũ
            File.Move(tam, p, overwrite: true);
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return false; }
    }
}
