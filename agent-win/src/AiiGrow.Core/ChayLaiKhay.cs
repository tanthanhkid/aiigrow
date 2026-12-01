namespace AiiGrow.Core;

/// <summary>
/// #777 / #741 / #902: khay của bé chạy lại bằng bản mới sau khi bộ cập nhật chép tệp mới (TheoDoiExe). Trước đây khay HOÃN chạy lại tới khi không còn
/// hộp nào hiện — nhưng chính hộp chặn / lớp mờ bị kẹt (lỗi cần bản mới sửa) giữ khay cũ chạy mãi: dịch vụ đã lên bản mới, khay của bé vẫn chạy mã
/// bản cũ (nhãn «AiiGrow bản 0.2.42» trong khi dịch vụ 0.2.43), các bản vá phía khay không có hiệu lực tới lần đăng nhập sau.
/// Luật: hộp chỉ để báo / chặn (khay dựng lại từ trạng thái dịch vụ, đóng giữa chừng không mất gì) không giữ khay cũ; hộp bé đang nhập dở
/// (xin vay, nộp bài, PIN…) được chờ tối đa <see cref="ChoToiDa"/> rồi vẫn chạy lại. Thuần, mốc thời gian truyền vào.
/// </summary>
public static class ChayLaiKhay
{
    public static readonly TimeSpan ChoToiDa = TimeSpan.FromMinutes(10);

    /// <summary>Tên lớp các hộp không giữ khay cũ: hộp chặn app/web, lớp mờ, hộp báo, thẻ nhắc, hộp «đã cập nhật».</summary>
    public static readonly IReadOnlySet<string> HopKhongGiu = new HashSet<string>(StringComparer.Ordinal)
    {
        "BlockedForm", "ManPhu", "HopThongBao", "NhacQuanTriForm", "CapNhatKhayForm", "KetQuaHop", "NhacSaoForm",
    };

    /// <param name="hopDangHien">Tên lớp các cửa sổ đang hiện (trừ app chính của khay — app chính được mở lại đúng mục sau khi chạy lại).</param>
    /// <param name="daCho">Đã thấy bản mới bao lâu.</param>
    /// <param name="daCho">Đã chờ bao lâu — tính từ mốc MUỘN hơn giữa lúc thấy bản mới và lúc hộp giữ khay đầu tiên hiện (hộp vừa mở luôn có đủ thời gian).</param>
    /// <param name="khoa">Máy đang khoá: KHÔNG chạy lại (khay mới cần vài giây mới dựng lại màn khoá — bé dùng được màn hình trong lúc đó); chờ mở khoá.
    /// Màn «Hết sao / Nghỉ một chút» (LockForm chỉ báo, máy không khoá) đi theo hạn ChoToiDa như hộp khác.</param>
    public static bool Duoc(IEnumerable<string> hopDangHien, TimeSpan daCho, bool khoa = false) =>
        !khoa && (daCho >= ChoToiDa || hopDangHien.All(HopKhongGiu.Contains));

    /// <summary>Có hộp nào giữ khay cũ (không thuộc <see cref="HopKhongGiu"/>) không — khay ghi mốc hộp đầu tiên hiện.</summary>
    public static bool CoHopGiu(IEnumerable<string> hopDangHien) => hopDangHien.Any(h => !HopKhongGiu.Contains(h));
}
