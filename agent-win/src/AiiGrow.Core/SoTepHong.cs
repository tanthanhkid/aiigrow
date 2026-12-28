namespace AiiGrow.Core;

/// <summary>#1477: một tệp lịch sử đọc hỏng không chặn các tệp khác. Hỏng một hai lượt (trình duyệt đang ghi) ⇒ lượt đó coi như chưa đọc đủ; hỏng mãi ⇒ BỎ tệp
/// khỏi điều kiện «đọc đủ» cho tới khi đọc lại được. THUẦN: dịch vụ báo kết quả từng lượt đọc.</summary>
public sealed class SoTepHong
{
    /// <summary>Hỏng chừng này lượt liên tiếp ⇒ bỏ, dù nội dung vẫn đang đổi hay không mở được tệp.</summary>
    public const int ToiDa = 3;

    private readonly Dictionary<string, (int Lan, string? VanTay, bool CungNoiDung)> _so = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Đúng nội dung này đã hỏng hai lượt ⇒ khỏi chép và mở lại.</summary>
    public bool KhoiDoc(string tep, string? vanTay) => vanTay != null && _so.TryGetValue(tep, out var s) && s.CungNoiDung && s.VanTay == vanTay;

    /// <summary>Một lượt đọc hỏng.</summary>
    /// <param name="vanTay">Vân tay nội dung khi mở được tệp mà nội dung hỏng; null = không mở / không chép được.</param>
    /// <returns>true = bỏ tệp khỏi điều kiện «đọc đủ».</returns>
    public bool Hong(string tep, string? vanTay)
    {
        var cu = _so.TryGetValue(tep, out var s) ? s : default;
        var cung = vanTay != null && cu.VanTay == vanTay;
        _so[tep] = (Math.Min(ToiDa, cu.Lan + 1), vanTay, cung);
        return cung || cu.Lan + 1 >= ToiDa;
    }

    public void DocDuoc(string tep) => _so.Remove(tep);

    /// <summary>Thư mục dữ liệu <paramref name="thuMuc"/> là của trình duyệt <paramref name="exe"/>. Ngoài Chrome, Edge, Brave thì coi là Cốc Cốc.</summary>
    public static bool Cua(string thuMuc, string? exe) => thuMuc.Contains((exe ?? "").Trim().ToLowerInvariant() switch
    {
        "chrome.exe" => @"\Google\Chrome\",
        "msedge.exe" => @"\Microsoft\Edge\",
        "brave.exe" => @"\BraveSoftware\",
        _ => @"\CocCoc\",
    }, StringComparison.OrdinalIgnoreCase);
}
