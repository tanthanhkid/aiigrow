using System.Text.Json;

namespace AiiGrow.Core;

// #1006 (thuộc #1004): máy DÙNG CHUNG tự đăng xuất bé khi không ai dùng — phòng máy nhiều bé thay nhau, bé quên đăng xuất thì bé sau bị tính cho bé trước.
//   • Không thao tác N phút (Ba Mẹ chọn: Tắt · 5 · 10 · 15 · 30 · 60; máy chủ chưa có trường ⇒ 10) ⇒ trước hạn 60 giây hiện «Con còn dùng không?»
//     (nút «Con vẫn đang dùng», «Tự đăng xuất sau 0:59»); bé chạm chuột / phím cũng tính là còn dùng; hết giờ ⇒ về «Ai đang dùng máy?», lyDo khong_dung.
//   • Khoá màn hình (Win+L) ⇒ đăng xuất ngay (khoa_man). Máy ngủ ⇒ đăng xuất tại máy trước khi ngủ, báo «ngu» khi thức (mất mạng thì báo sau).
//   • Máy riêng một bé, «Ba Mẹ đang dùng máy», chưa ai đăng nhập: không áp.
// Hợp đồng máy chủ: dong-bo / ho-so có `tuDangXuat: {phut, hoiTruocGiay} | null` (null = máy riêng / Ba Mẹ đặt Tắt); dang-xuat nhận body {lyDo}.
// Lớp THUẦN (test được, đồng hồ truyền vào): khay đọc số giây không thao tác (GetLastInputInfo) rồi gọi BoDemTuDangXuat.Buoc mỗi giây.

/// <summary>Lý do tự đăng xuất gửi máy chủ (POST dang-xuat {lyDo}).</summary>
public static class LyDoTuDangXuat
{
    /// <summary>Không thao tác đủ N phút.</summary>
    public const string KhongDung = "khong_dung";
    /// <summary>Khoá màn hình (Win+L, SessionLock). Tắt màn hình mà Windows không khoá: bộ đếm không thao tác lo.</summary>
    public const string KhoaMan = "khoa_man";
    /// <summary>Máy ngủ (gửi khi thức dậy).</summary>
    public const string Ngu = "ngu";

    public static bool HopLe(string? s) => s is KhongDung or KhoaMan or Ngu;
}

/// <summary>`tuDangXuat` của máy chủ: {phut, hoiTruocGiay}.</summary>
public sealed class TuDangXuatCauHinh
{
    public int Phut { get; set; }
    public int HoiTruocGiay { get; set; } = TuDangXuatView.HoiMacDinhGiay;
}

public static class TuDangXuatView
{
    public const int PhutMacDinh = 10;
    public const int HoiMacDinhGiay = 60;

    public const string Tieu = "Con còn dùng không?";
    public const string Phu = "Máy này dùng chung. Không ai dùng thì máy tự đăng xuất để bạn khác vào.";
    public const string NutGiu = "Con vẫn đang dùng";

    /// <summary>«Tự đăng xuất sau 0:59».</summary>
    public static string DemNguoc(int giay)
    {
        giay = Math.Max(0, giay);
        return $"Tự đăng xuất sau {giay / 60}:{giay % 60:00}";
    }

    /// <summary>Đọc `tuDangXuat` ở gốc phản hồi dong-bo / ho-so. <c>Co</c> = máy chủ có gửi trường (kể cả null); <c>Gia</c> = null khi máy chủ gửi null (tắt).</summary>
    public static (bool Co, TuDangXuatCauHinh? Gia) Doc(string? raw)
    {
        // chưa có phản hồi dong-bo nào (máy mới / mồ côi đã xoá Policy) ⇒ coi như TẮT — không tự bật 10 phút trái lựa chọn của Ba Mẹ
        if (string.IsNullOrWhiteSpace(raw)) return (true, null);
        try
        {
            using var doc = JsonDocument.Parse(raw);
            if (doc.RootElement.ValueKind != JsonValueKind.Object || !doc.RootElement.TryGetProperty("tuDangXuat", out var t)) return (false, null);
            if (t.ValueKind != JsonValueKind.Object) return (true, null);
            var cfg = new TuDangXuatCauHinh();
            if (t.TryGetProperty("phut", out var p) && p.ValueKind == JsonValueKind.Number && p.TryGetInt32(out var phut)) cfg.Phut = phut;
            else return (true, null);
            if (t.TryGetProperty("hoiTruocGiay", out var h) && h.ValueKind == JsonValueKind.Number && h.TryGetInt32(out var hoi)) cfg.HoiTruocGiay = hoi;
            return (true, cfg);
        }
        catch (JsonException) { return (true, null); }   // phản hồi hỏng ⇒ tắt (không tự bật trái lựa chọn của Ba Mẹ)
    }

    /// <summary>Phút tự đăng xuất áp cho máy (0 = không áp): máy riêng ⇒ 0; máy chủ cũ (không có trường) ⇒ 10; null / phut ≤ 0 ⇒ 0; tối đa 24 giờ.</summary>
    public static int PhutApDung(bool mayRieng, bool coTruong, TuDangXuatCauHinh? gia)
    {
        if (mayRieng) return 0;
        if (!coTruong) return PhutMacDinh;
        if (gia == null || gia.Phut <= 0) return 0;
        return Math.Min(gia.Phut, 24 * 60);
    }

    /// <summary>Giây hỏi trước hạn: mặc định 60, không quá nửa hạn (hạn 1 phút ⇒ hỏi 30 giây trước).</summary>
    public static int HoiGiayApDung(int phut, TuDangXuatCauHinh? gia)
    {
        var hoi = gia?.HoiTruocGiay ?? HoiMacDinhGiay;   // máy chủ gửi 0 ⇒ không hỏi trước
        return Math.Clamp(hoi, 0, Math.Max(0, phut * 60 / 2));
    }

    /// <summary>Có áp tự đăng xuất cho trạng thái này: bé đăng nhập thật trên máy dùng chung + phút &gt; 0 (Ba Mẹ đang dùng / chưa ai / máy riêng ⇒ không).</summary>
    public static bool ApDung(TrayState s) => TrayView.DangDungMayChung(s) && s.TuDangXuatPhut > 0;
}

/// <summary>Việc khay cần làm sau mỗi bước đếm.</summary>
public enum ViecTuDangXuat
{
    KhongLam,
    /// <summary>Hiện (hoặc cập nhật đếm ngược) hộp «Con còn dùng không?».</summary>
    Hoi,
    /// <summary>Đóng hộp hỏi (bé đã thao tác lại / không còn áp).</summary>
    AnHoi,
    /// <summary>Hết giờ ⇒ đăng xuất (lyDo khong_dung).</summary>
    DangXuat,
}

/// <summary>Bộ đếm không thao tác (THUẦN — mốc giờ + số giây không thao tác truyền vào). Một bản cho một khay.</summary>
public sealed class BoDemTuDangXuat
{
    private string? _beId;
    private DateTimeOffset? _moc;   // lúc bé vào máy / bấm «Con vẫn đang dùng» — không thao tác tính từ sau mốc này
    private bool _daDangXuat;       // đã báo DangXuat cho phiên này — không báo lại tới khi đổi bé

    /// <summary>Hộp hỏi đang hiện.</summary>
    public bool DangHoi { get; private set; }

    /// <param name="now">Giờ hiện tại.</param>
    /// <param name="khongThaoTacGiay">Giây từ lần chạm chuột / phím cuối (GetLastInputInfo).</param>
    /// <param name="apDung"><see cref="TuDangXuatView.ApDung"/>.</param>
    /// <param name="beId">Bé đang dùng (đổi bé ⇒ đếm lại).</param>
    /// <param name="phut">Hạn (phút).</param>
    /// <param name="hoiGiay">Giây hỏi trước hạn.</param>
    /// <returns>Việc + giây còn lại tới hạn.</returns>
    public (ViecTuDangXuat Viec, int ConGiay) Buoc(DateTimeOffset now, double khongThaoTacGiay, bool apDung, string? beId, int phut, int hoiGiay)
    {
        if (!apDung || phut <= 0 || string.IsNullOrEmpty(beId))
        {
            _beId = null; _moc = null; _daDangXuat = false;
            return (DongHoi(), 0);
        }
        if (beId != _beId)
        {
            var dangHoi = DangHoi;
            _beId = beId; _moc = now; _daDangXuat = false; DangHoi = false;
            if (dangHoi) return (ViecTuDangXuat.AnHoi, phut * 60);   // hộp của bé trước còn mở ⇒ đóng
        }
        if (_daDangXuat) return (ViecTuDangXuat.KhongLam, 0);
        var khong = Math.Max(0, khongThaoTacGiay);
        if (_moc is { } m) khong = Math.Min(khong, Math.Max(0, (now - m).TotalSeconds));
        var han = phut * 60.0;
        var con = han - khong;
        if (con <= 0)
        {
            _daDangXuat = true;
            DangHoi = false;
            return (ViecTuDangXuat.DangXuat, 0);
        }
        var conGiay = (int)Math.Ceiling(con);
        if (con <= hoiGiay)
        {
            DangHoi = true;
            return (ViecTuDangXuat.Hoi, conGiay);
        }
        return (DongHoi(), conGiay);
    }

    /// <summary>«Con vẫn đang dùng» ⇒ đếm lại từ đầu.</summary>
    public void GiuLai(DateTimeOffset now)
    {
        _moc = now;
        DangHoi = false;
    }

    /// <summary>Đã đăng xuất vì khoá màn / ngủ ⇒ không báo DangXuat lần nữa cho phiên này.</summary>
    public void DaRoi()
    {
        _daDangXuat = true;
        DangHoi = false;
    }

    /// <summary>Lệnh đăng xuất không thành (bé đã quay lại dùng / dịch vụ báo không áp) ⇒ đếm lại từ bây giờ, không tắt bộ đếm cả phiên.</summary>
    public void MoLai(DateTimeOffset now)
    {
        _daDangXuat = false;
        _moc = now;
        DangHoi = false;
    }

    private ViecTuDangXuat DongHoi()
    {
        if (!DangHoi) return ViecTuDangXuat.KhongLam;
        DangHoi = false;
        return ViecTuDangXuat.AnHoi;
    }
}

/// <summary>#1006: lệnh tự đăng xuất gửi dịch vụ chưa được nhận ⇒ giữ ĐÚNG lý do (khoa_man / ngu / khong_dung) và gửi lại, giãn dần 10 giây → 5 phút.</summary>
public sealed class ChoGuiTuDangXuat
{
    public static readonly TimeSpan GianDau = TimeSpan.FromSeconds(10);
    public static readonly TimeSpan GianToiDa = TimeSpan.FromMinutes(5);

    private TimeSpan _gian = GianDau;

    /// <summary>Lý do đang chờ gửi lại (null = không có).</summary>
    public string? LyDo { get; private set; }
    public DateTimeOffset? Luc { get; private set; }
    /// <summary>Lúc sự việc xảy ra (lần gửi lỗi đầu) — có thao tác sau lúc này thì bé đã quay lại dùng, thôi gửi.</summary>
    public DateTimeOffset? SuKienLuc { get; private set; }

    /// <summary>Gửi lỗi ⇒ hẹn gửi lại (lần sau giãn gấp đôi).</summary>
    public void Loi(string lyDo, DateTimeOffset now)
    {
        if (LyDo != lyDo) { _gian = GianDau; SuKienLuc = now; }
        LyDo = lyDo;
        Luc = now + _gian;
        _gian = TimeSpan.FromTicks(Math.Min(_gian.Ticks * 2, GianToiDa.Ticks));
    }

    /// <summary>Đến hạn gửi lại: trả lý do (còn áp cho bé). Không còn áp (bé đã ra / Ba Mẹ dùng) ⇒ bỏ.</summary>
    /// <param name="khongThaoTacGiay">Giây không thao tác hiện tại — bé đã chạm chuột / phím sau sự việc ⇒ bỏ (không đá bé đang dùng ra).</param>
    public string? DenHan(DateTimeOffset now, bool apDung, double khongThaoTacGiay = double.MaxValue)
    {
        if (LyDo == null) return null;
        if (!apDung || SuKienLuc is { } sk && khongThaoTacGiay < (now - sk).TotalSeconds) { Xong(); return null; }
        return Luc is { } l && now >= l ? LyDo : null;
    }

    public void Xong() { LyDo = null; Luc = null; SuKienLuc = null; _gian = GianDau; }
}
