using System.Globalization;
using System.Text.Json;

namespace AiiGrow.Core;

// #903: BỘ SỐ «sao / phút chơi» — BẢN CHÉP sang C# của server/lib/quy-doi-sao.ts › tinhBoSo (cùng tên trường, cùng câu chữ). Máy chủ dựng bộ số ở MỘT chỗ
// và gửi dưới khoá `so` (Policy dong-bo › sao.so, hoc-vien/sao, hoc-vien/tong-quan); khay chỉ HIỂN THỊ `so`, không tự ghép «N sao = N phút».
// Chỉ ba chỗ tính lại bằng chính công thức này: máy chủ cũ (không có `so`) ⇒ <see cref="TuTruongCu"/>; đếm lùi tại máy ⇒ <see cref="TaiMay"/>;
// test chạy hết server/lib/test-fixtures/bo-so-ca.json (tests/AiiGrow.Tests/BoSoSaoTests.cs). Lớp THUẦN.

/// <summary>Các câu dựng sẵn của bộ số (màn ghép thêm lời riêng, KHÔNG ghép lại số).</summary>
public sealed class BoSoCau
{
    /// <summary>«49 sao».</summary>
    public string Sao { get; set; } = "";
    /// <summary>«= 49 phút chơi» / «hôm nay chơi được 38 phút (theo giới hạn giờ chơi)» / «đang nghỉ giữa hai lượt, chơi tiếp lúc 15:30».</summary>
    public string Phut { get; set; } = "";
    /// <summary>«còn 49 sao = 49 phút chơi» / «còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)».</summary>
    public string Con { get; set; } = "";
    /// <summary>«Hôm nay đã chơi 7 phút · −7 sao».</summary>
    public string DaChoi { get; set; } = "";
    /// <summary>«Đang nợ Ba Mẹ 20 sao» (không nợ ⇒ null).</summary>
    public string? No { get; set; }
}

/// <summary>Bộ số của một Con lúc này. <see cref="Sao"/> = sao khả dụng (số «N sao» ở MỌI màn); <see cref="PhutChoiDuoc"/> = phút chơi được lúc này
/// (đã kẹp theo giới hạn ngày / lượt) — hai số KHÁC NHAU khi giới hạn kẹp, và khi đó <see cref="LyDo"/> giải thích.</summary>
public sealed class BoSo
{
    public int Sao { get; set; }
    public int No { get; set; }
    public int SaoVayChuaTieu { get; set; }
    public int DaChoi { get; set; }
    public int SaoTru { get; set; }
    public int PhutChoiDuoc { get; set; }
    public int SaoBiGiu { get; set; }
    /// <summary>het_sao | het_gio_ngay | dang_nghi | gioi_han_ngay | gioi_han_luot | null.</summary>
    public string? LyDo { get; set; }
    public double? GioiHanNgay { get; set; }
    public int? ConNgay { get; set; }
    public bool HetSao { get; set; }
    public bool ChoiDuoc { get; set; }
    public BoSoCau Cau { get; set; } = new();
}

/// <summary>Phần giới hạn giờ chơi cần cho bộ số (khớp lib/quy-doi-sao.ts › GioiHanSo).</summary>
public sealed class GioiHanSo
{
    public bool ApDung { get; set; }
    public double? PhutToiDa { get; set; }
    public double? ConNgay { get; set; }
    public double? ConLuot { get; set; }
    public double? NgayPhut { get; set; }
    public string? LyDoKhoa { get; set; }
    public string? NghiDenGio { get; set; }
}

public static class BoSoSao
{
    public const string HetSao = "het_sao", HetGioNgay = "het_gio_ngay", DangNghi = "dang_nghi", GioiHanNgay = "gioi_han_ngay", GioiHanLuot = "gioi_han_luot";

    /// <summary>JS <c>Math.round</c> (làm tròn nửa lên) — KHÔNG dùng Math.Round của .NET (làm tròn nửa về chẵn).</summary>
    private static long Tron(double x) => (long)Math.Floor((double.IsFinite(x) ? x : 0) + 0.5);
    private static int Xuong(double? x) => (int)Math.Max(0, Math.Floor((x is double v && double.IsFinite(v) ? v : 0) + 1e-6));

    /// <summary>Số có dấu chấm hàng nghìn, dấu trừ thật (U+2212): 1020 ⇒ «1.020», −7 ⇒ «−7».</summary>
    public static string So(double n)
    {
        var x = Tron(n);
        return (x < 0 ? "−" : "") + Math.Abs(x).ToString("N0", CultureInfo.InvariantCulture).Replace(',', '.');
    }

    public static int SaoKhaDungTu(double tong) => (int)Math.Max(0, Tron(tong));

    /// <summary>«= 49 phút chơi» · bị giới hạn: «hôm nay chơi được 38 phút (theo giới hạn giờ chơi)».</summary>
    public static string CauPhutChoi(int sao, int phutChoi)
        => Math.Max(0, sao - Xuong(phutChoi)) > 0 ? $"hôm nay chơi được {So(Xuong(phutChoi))} phút (theo giới hạn giờ chơi)" : $"= {So(sao)} phút chơi";

    /// <summary>Công thức DUY NHẤT của bộ số (khớp tinhBoSo).</summary>
    public static BoSo Tinh(double tong, double no, double daChoi, GioiHanSo? gioiHan)
    {
        var sao = SaoKhaDungTu(tong);
        var noI = (int)Math.Max(0, Tron(no));
        var daChoiI = (int)Math.Max(0, Tron(daChoi));
        var gh = gioiHan is { ApDung: true } ? gioiHan : null;
        var phut = gh?.PhutToiDa is null ? sao : Math.Min(sao, Xuong(gh.PhutToiDa));
        var giu = sao - phut;
        var theoLuot = gh != null && gh.ConLuot != null && (gh.ConNgay == null || gh.ConLuot < gh.ConNgay);
        string? lyDo = sao <= 0 ? HetSao
            : giu <= 0 || gh == null ? null
            : gh.LyDoKhoa == HetGioNgay ? HetGioNgay
            : gh.LyDoKhoa == DangNghi ? DangNghi
            : theoLuot ? GioiHanLuot : GioiHanNgay;
        // câu trung tính — màn Ba Mẹ lẫn màn Con đều in được
        var cauPhut = lyDo == HetGioNgay ? (gh!.NgayPhut != null ? $"hôm nay đã chơi đủ {So(gh.NgayPhut.Value)} phút (theo giới hạn giờ chơi)" : "hôm nay đã hết giờ chơi (theo giới hạn giờ chơi)")
            : lyDo == DangNghi ? (!string.IsNullOrEmpty(gh!.NghiDenGio) ? $"đang nghỉ giữa hai lượt, chơi tiếp lúc {gh.NghiDenGio}" : "đang nghỉ giữa hai lượt chơi")
            : lyDo == GioiHanLuot ? $"lượt này chơi được {So(phut)} phút (theo giới hạn mỗi lượt)"
            : CauPhutChoi(sao, phut);
        return new BoSo
        {
            Sao = sao, No = noI, SaoVayChuaTieu = Math.Min(sao, noI), DaChoi = daChoiI, SaoTru = daChoiI, PhutChoiDuoc = phut, SaoBiGiu = giu, LyDo = lyDo,
            GioiHanNgay = gh?.NgayPhut, ConNgay = gh?.ConNgay != null ? Xuong(gh.ConNgay) : null,
            HetSao = sao <= 0, ChoiDuoc = phut > 0,
            Cau = new BoSoCau
            {
                Sao = $"{So(sao)} sao", Phut = cauPhut,
                Con = giu > 0 ? $"còn {So(sao)} sao · {cauPhut}" : $"còn {So(sao)} sao {cauPhut}",
                DaChoi = $"Hôm nay đã chơi {So(daChoiI)} phút · −{So(daChoiI)} sao",
                No = noI > 0 ? $"Đang nợ Ba Mẹ {So(noI)} sao" : null,
            },
        };
    }

    /// <summary>Đọc khối `so` của máy chủ; thiếu / sai dạng ⇒ null (người gọi dựng từ trường cũ).</summary>
    public static BoSo? Doc(JsonElement so)
    {
        if (so.ValueKind != JsonValueKind.Object) return null;
        try
        {
            var b = so.Deserialize<BoSo>(Json.Options);
            return b?.Cau != null && b.Cau.Con.Length > 0 && so.TryGetProperty("sao", out var s) && s.ValueKind == JsonValueKind.Number
                && so.TryGetProperty("phutChoiDuoc", out var p) && p.ValueKind == JsonValueKind.Number ? b : null;
        }
        catch (JsonException) { return null; }
    }

    /// <summary>Máy chủ cũ (chưa có `so`): dựng bằng CÙNG công thức từ phút còn đã gửi — sao khả dụng = số nguyên của phút (bản chưa kẹp); không biết gì ⇒ null.</summary>
    public static BoSo? TuPhut(double? phut) => phut is double p && double.IsFinite(p) ? Tinh(Math.Floor(p + 1e-9), 0, 0, null) : null;

    /// <summary>Máy chủ cũ có khối `sao` nhưng chưa có `so` (docBoSo): có <c>saoTieuDuoc</c> ⇒ đó là sao khả dụng và <c>phutCon</c> là phút đã kẹp;
    /// không có ⇒ sao khả dụng = lớn nhất của `sao` / `phutCon` (bản rất cũ: `phutCon` = tiêu được).</summary>
    public static BoSo TuTruongCu(SoSaoMay s, GioiHanMay? gh = null)
    {
        var tong = s.SaoTieuDuoc ?? Math.Max(s.Sao, s.PhutCon);
        var kep = s.SaoTieuDuoc != null ? s.PhutCon : (double?)null;
        GioiHanSo? g = null;
        if (kep is double k && k < SaoKhaDungTu(tong))
            // khối `gioiHan` của Policy (nếu có) cho lý do thật: lượt / hết ngày / đang nghỉ; không có ⇒ giới hạn ngày chung
            g = gh is { ApDung: true }
                ? new GioiHanSo { ApDung = true, PhutToiDa = k, ConNgay = gh.ConNgay, ConLuot = gh.ConLuot, NgayPhut = gh.NgayPhut, LyDoKhoa = gh.LyDoKhoa, NghiDenGio = gh.NghiDenGio }
                : new GioiHanSo { ApDung = true, PhutToiDa = k, ConNgay = k };
        return Tinh(tong, s.No, s.PhutChoiHomNay ?? 0, g);
    }

    /// <summary>Bộ số gốc của một Policy: `sao.so` của máy chủ; không có ⇒ dựng từ trường cũ; không có gì ⇒ từ <see cref="Policy.QuyConPhut"/>; không có nữa ⇒ null.</summary>
    public static BoSo? Goc(Policy p)
        => p.SoSao?.So ?? (p.SoSao != null ? TuTruongCu(p.SoSao, p.GioiHan) : TuPhut(p.QuyConPhut));

    /// <summary>Đếm lùi TẠI MÁY: chỉ từ số máy chủ đưa trừ <paramref name="daChoiTaiMay"/> phút «Tính phút» đã chơi tại máy sau lúc đồng bộ.
    /// d = 0 ⇒ nguyên văn bộ số máy chủ (câu `cau` của máy chủ). d &gt; 0 ⇒ gọi lại <see cref="Tinh"/> với sao − d và giới hạn tại chỗ
    /// (còn ngày / còn lượt / phút tối đa đều trừ d; <paramref name="lyDoKhoa"/> / <paramref name="nghiDenGio"/> là lý do khoá tại chỗ, kể cả đoán khi vừa hết).</summary>
    public static BoSo? TaiMay(BoSo? goc, int daChoiTaiMay, GioiHanMay? gh, string? lyDoKhoa = null, string? nghiDenGio = null)
    {
        if (goc == null || daChoiTaiMay <= 0) return goc;
        var d = daChoiTaiMay;
        double? Tru(double? x) => x is double v ? Math.Max(0, v - d) : null;
        GioiHanSo? g = gh is { ApDung: true }
            ? new GioiHanSo { ApDung = true, PhutToiDa = Tru(gh.PhutToiDa), ConNgay = Tru(gh.ConNgay), ConLuot = Tru(gh.ConLuot), NgayPhut = gh.NgayPhut,
                LyDoKhoa = lyDoKhoa ?? gh.LyDoKhoa, NghiDenGio = nghiDenGio ?? gh.NghiDenGio }
            : null;
        // máy chủ báo bị kẹp mà Policy không có khối giới hạn ⇒ giữ kẹp từ chính số máy chủ (không để phút nhảy lên sao − d)
        if (g == null && goc.SaoBiGiu > 0)
            g = new GioiHanSo { ApDung = true, PhutToiDa = Tru(goc.PhutChoiDuoc), ConNgay = Tru(goc.ConNgay), NgayPhut = goc.GioiHanNgay,
                ConLuot = goc.LyDo == GioiHanLuot ? Tru(goc.PhutChoiDuoc) : null,
                LyDoKhoa = lyDoKhoa ?? (goc.LyDo is HetGioNgay or DangNghi ? goc.LyDo : null), NghiDenGio = nghiDenGio };
        return Tinh(goc.Sao - d, goc.No, goc.DaChoi + d, g);
    }

    /// <summary>«49 sao · hôm nay chơi được 38 phút (…)» / «30 sao = 30 phút chơi» — câu `con` bỏ chữ «còn» (nút, chip không có «còn»).</summary>
    public static string SaoVaPhut(BoSo so) => so.SaoBiGiu > 0 ? $"{so.Cau.Sao} · {so.Cau.Phut}" : $"{so.Cau.Sao} {so.Cau.Phut}";

    /// <summary>Viết hoa chữ đầu («còn 18 sao…» ⇒ «Còn 18 sao…»).</summary>
    public static string Hoa(string s) => string.IsNullOrEmpty(s) ? s : char.ToUpperInvariant(s[0]) + s[1..];
}
