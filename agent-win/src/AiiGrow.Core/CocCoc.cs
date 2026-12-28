namespace AiiGrow.Core;

/// <summary>#1476: Cốc Cốc chạy bằng tên tiến trình rất chung «browser.exe» (Yandex Browser và nhiều app khác cũng dùng tên đó) ⇒ chỉ coi là Cốc Cốc khi tệp
/// nằm trong thư mục cài «…\CocCoc\Browser\Application». Dùng để ĐẾM phút, không dùng để cho chạy (cho chạy: <see cref="TrinhDuyetLoc.ChoChay"/>).
/// Lớp THUẦN — đường dẫn tiến trình do dịch vụ đưa vào.</summary>
public static class CocCoc
{
    public const string Exe = "browser.exe";
    /// <summary>Tên riêng (không trùng app khác) đại diện cho Cốc Cốc trong danh sách trình duyệt.</summary>
    public const string TenRieng = "coccoc.exe";
    private const string DuoiCai = @"\CocCoc\Browser\Application\" + Exe;

    /// <summary>Thư mục dữ liệu (lịch sử duyệt web), tính từ hồ sơ Windows của Con.</summary>
    public const string ThuMucDuLieu = @"AppData\Local\CocCoc\Browser\User Data";

    /// <summary>Số giây ở trang lấy từ lịch sử (visit_duration). Cốc Cốc ⇒ luôn 0: ngày nâng bản, lịch sử trước đó (cả tab mở sẵn) sẽ bị trừ sao dồn một lần.
    /// Phút Cốc Cốc chỉ lấy từ tab đang xem (<see cref="TabDangXem"/>); lịch sử chỉ để đếm lượt mở và quy tiêu đề ra tên miền.</summary>
    public static double GiayLichSu(string thuMucTrinhDuyet, double giay) => thuMucTrinhDuyet == ThuMucDuLieu ? 0 : giay;

    /// <summary>Tệp chạy là Cốc Cốc thật (bản cài cả máy lẫn bản cài theo người dùng).</summary>
    public static bool LaThat(string? duongDan) =>
        duongDan != null && duongDan.Replace('/', '\\').EndsWith(DuoiCai, StringComparison.OrdinalIgnoreCase);

    /// <summary><paramref name="exe"/> có được đếm phút như trình duyệt không. Chỉ «browser.exe» mới phải hỏi đường dẫn (<paramref name="duongDan"/>: mọi tiến
    /// trình trong phiên Con). Không đọc được đường dẫn nào của «browser.exe» ⇒ vẫn đếm (như TienCanhChoi: không rõ thì tính).</summary>
    public static bool DuocTinh(string? exe, Func<IEnumerable<string>> duongDan)
    {
        if (!string.Equals(exe?.Trim(), Exe, StringComparison.OrdinalIgnoreCase)) return true;
        List<string> cungTen;
        try { cungTen = duongDan().Where(p => p.Replace('/', '\\').EndsWith("\\" + Exe, StringComparison.OrdinalIgnoreCase)).ToList(); }
        catch { return true; }
        return cungTen.Count == 0 || cungTen.Any(LaThat);
    }

    /// <summary>Cốc Cốc thật đang chạy ⇒ thêm <see cref="TenRieng"/> vào tập tên tiến trình để <see cref="TienCanhChoi"/> nhận ra.</summary>
    public static HashSet<string> ThemTen(HashSet<string> ten, Func<IEnumerable<string>> duongDan)
    {
        if (ten.Contains(Exe) && DuocTinh(Exe, duongDan)) ten.Add(TenRieng);
        return ten;
    }
}
