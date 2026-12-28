using System.Security.Cryptography;

namespace AiiGrow.Core;

/// <summary>#1477: tệp «History» của trình duyệt có đổi từ lần đọc trước không ⇒ khỏi chép tệp và truy vấn lại khi chưa có gì mới.
/// Băm cả nội dung tệp chính lẫn «-wal». Không dùng giờ sửa tệp (Windows cập nhật chậm khi trình duyệt còn giữ tệp), không dùng bộ đếm ở đầu tệp SQLite
/// (trình duyệt khoá tệp độc quyền ⇒ SQLite chỉ tăng bộ đếm một lần): báo nhầm «chưa đổi» là kết luận trang theo lịch sử cũ.</summary>
public static class VanTayLichSu
{
    /// <summary>null = không đọc được ⇒ coi như đã đổi.</summary>
    public static string? Lay(string tep)
    {
        try
        {
            var wal = tep + "-wal";
            return Bam(tep) + "|" + (File.Exists(wal) ? Bam(wal) : "");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }

    private static string Bam(string tep)
    {
        using var f = new FileStream(tep, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        return Convert.ToHexString(SHA256.HashData(f));
    }
}
