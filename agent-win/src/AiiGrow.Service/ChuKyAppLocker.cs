using AiiGrow.Core;

namespace AiiGrow.Service;

/// <summary>Đọc băm / chữ ký của tệp đúng như AppLocker thấy (Get-AppLockerFileInformation). Chạy PowerShell vài giây — chỉ gọi ở luồng nền.</summary>
internal static class ChuKyAppLocker
{
    /// <summary>Băm AppLocker (Authenticode SHA256, KHÔNG phải SHA-256 phẳng), độ dài, tên tệp. Lỗi ⇒ null.</summary>
    public static (string Data, long Length, string SourceFile)? Bam(string path, out string? loi)
    {
        var r = Shell.PowerShell("Get-AppLockerFileInformation -Path " + Shell.PsQuote(path) + " | New-AppLockerPolicy -RuleType Hash -User Everyone -Xml", 60000);
        loi = r.Ok ? null : r.Error;
        if (!r.Ok) return null;
        var fh = System.Xml.Linq.XDocument.Parse(r.Output.Trim()).Descendants("FileHash").FirstOrDefault();
        return fh != null && long.TryParse((string?)fh.Attribute("SourceFileLength"), out var len)
            ? ((string?)fh.Attribute("Data") ?? "", len, (string?)fh.Attribute("SourceFileName") ?? Path.GetFileName(path)) : null;
    }

    /// <summary>Nhà phát hành / sản phẩm / tên gốc của từng tệp (tệp không ký hoặc thiếu phần nào ⇒ không có trong kết quả).</summary>
    public static IReadOnlyDictionary<string, ExeKy> Doc(IReadOnlyList<string> paths)
    {
        var kq = new Dictionary<string, ExeKy>(StringComparer.OrdinalIgnoreCase);
        foreach (var lo in paths.Chunk(20))
        {
            var r = Shell.PowerShell("foreach ($p in @(" + string.Join(",", lo.Select(Shell.PsQuote)) + ")) { try { $u = (Get-AppLockerFileInformation -Path $p).Publisher; if ($u) { "
                + "[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((@($p, $u.PublisherName, $u.ProductName, $u.BinaryName) -join \"`n\"))) } } catch {} }", 90000);
            if (r.Ok) foreach (var (p, e) in HoSoAppKy.DocChuKy(r.Output)) kq[p] = e;
        }
        return kq;
    }
}
