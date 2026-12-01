using System.Diagnostics;

namespace AiiGrow.Core;

/// <summary>
/// #777: nhãn «AiiGrow bản X» ở app của bé. Khay chạy lâu: bộ cập nhật chép bản mới vào đĩa trong lúc khay cũ còn chạy ⇒ nhãn ghi ĐÚNG bản đang chạy,
/// kèm bản mới đã cài đang chờ khay chạy lại (khay tự chạy lại trong ít phút — ChayLaiKhay). Không ghi bản mới khi mã đang chạy vẫn là bản cũ:
/// nhãn sai làm người thử tưởng bản vá đã có hiệu lực.
/// </summary>
public static class NhanBan
{
    /// <summary>Chữ phiên bản trên nhãn: «0.2.43», hoặc «0.2.42 · đang chuyển sang 0.2.43» khi tệp đã cài mới hơn bản đang chạy.</summary>
    public static string Chon(Version dangChay, Version? tepDaCai) =>
        tepDaCai != null && tepDaCai > dangChay ? $"{dangChay.ToString(3)} · đang chuyển sang {tepDaCai.ToString(3)}" : dangChay.ToString(3);

    /// <summary>Bản của tệp exe đã cài (FileVersion, ba phần); tệp vắng / không đọc được ⇒ null.</summary>
    public static Version? DocTep(string? exe)
    {
        try
        {
            if (string.IsNullOrEmpty(exe) || !File.Exists(exe)) return null;
            return CapNhat.DocBan(FileVersionInfo.GetVersionInfo(exe).FileVersion);
        }
        catch { return null; }
    }

    /// <summary>Chữ trên nhãn: «AiiGrow bản 0.2.43». <paramref name="ngan"/> (cột app, chỗ hẹp): chỉ bản đang chạy.</summary>
    public static string Chu(bool ngan = false) =>
        "AiiGrow bản " + (ngan ? TuCapNhat.BanHienTai().ToString(3) : Chon(TuCapNhat.BanHienTai(), DocTep(Path.Combine(Paths.InstallDir, Paths.TrayExeName))));
}
