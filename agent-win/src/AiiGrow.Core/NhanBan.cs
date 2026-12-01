using System.Diagnostics;

namespace AiiGrow.Core;

/// <summary>
/// #777: nhãn «AiiGrow bản X» ở app của bé. Khay chạy lâu: bộ cập nhật chép bản mới vào đĩa trong lúc khay cũ còn chạy (app đang mở, hoặc khay chưa kịp
/// chạy lại) ⇒ nhãn lấy theo bản ĐANG CHẠY của khay vẫn ghi bản cũ trong khi dịch vụ và tệp đã cài là bản mới. Nhãn theo bản mới hơn của (đang chạy, đã cài trên đĩa).
/// </summary>
public static class NhanBan
{
    /// <summary>Bản hiện trên nhãn: bản lớn hơn giữa bản đang chạy và bản tệp đã cài trên đĩa (null / không đọc được ⇒ bản đang chạy).</summary>
    public static string Chon(Version dangChay, Version? tepDaCai) =>
        (tepDaCai != null && tepDaCai > dangChay ? tepDaCai : dangChay).ToString(3);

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

    /// <summary>Chữ trên nhãn: «AiiGrow bản 0.2.43».</summary>
    public static string Chu() =>
        "AiiGrow bản " + Chon(TuCapNhat.BanHienTai(), DocTep(Path.Combine(Paths.InstallDir, Paths.TrayExeName)));
}
