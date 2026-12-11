using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace AiiGrow.Core;

/// <summary>
/// #1214: «dấu» nhận diện NỘI DUNG một tệp cho các bộ nhớ đệm băm / chữ ký exe. Trước đây khoá chỉ là (đường dẫn, cỡ, giờ sửa): Con thay nội dung
/// exe giữ nguyên cỡ rồi đặt lại giờ sửa (SetFileTime — tài khoản thường làm được trên tệp của mình) là dùng lại kết quả «đã duyệt» của tệp cũ.
/// Dấu mới thêm: số sê-ri ổ + mã tệp NTFS (thay bằng tệp khác ⇒ đổi), giờ tạo, ChangeTime (SetFileTime không đặt được), và quan trọng nhất là
/// USN của tệp trong nhật ký thay đổi NTFS: MỌI lần ghi / đổi thuộc tính (kể cả đặt lại giờ sửa) và lúc đóng handle đã ghi đều sinh bản ghi USN mới,
/// tài khoản không phải quản trị không đặt lại / xoá nhật ký được. Đọc dấu = mở handle FILE_READ_ATTRIBUTES + 3 lời gọi hệ thống (micro giây) —
/// không đọc nội dung ⇒ vẫn giữ được bộ nhớ đệm trên máy yếu.
/// Ổ không có nhật ký USN (FAT/exFAT, USB, nhật ký bị tắt) ⇒ <see cref="Chac"/> = false: bộ đệm chỉ tin kết quả trong <see cref="HanKhongChacMs"/>
/// rồi băm / kiểm lại.
/// </summary>
public readonly record struct DauTep(long Dai, DateTime SuaUtc, long Tao, long Doi, uint SoSeriO, ulong MaTep, long Usn, bool Chac)
{
    /// <summary>Dấu không chắc (không có USN): kết quả đệm chỉ dùng lại trong khoảng này. Dấu vẫn gồm mã tệp + giờ tạo + ChangeTime (ghi nội dung
    /// làm đổi; SetFileTime không đặt lại được — chỉ API gốc đặt được) ⇒ hạn 30 phút: cân giữa băm lại mọi exe trên ổ D:/USB và cửa sổ tin dấu cũ.</summary>
    public const long HanKhongChacMs = 30 * 60 * 1000;

    /// <summary>Kết quả đệm (lưu lúc <paramref name="lucLuu"/> với dấu <paramref name="cu"/>) còn dùng được cho tệp có dấu hiện tại <paramref name="nay"/>?</summary>
    public static bool DungLai(DauTep cu, long lucLuu, DauTep nay, long bay, long hanKhongChac = HanKhongChacMs) =>
        cu == nay && (nay.Chac || bay - lucLuu < hanKhongChac);

    /// <summary>Đọc dấu thật từ đĩa; tệp không có / không đọc được ⇒ null.</summary>
    public static DauTep? Doc(string path)
    {
        try
        {
            if (OperatingSystem.IsWindows() && DocWindows(path) is { } d) return d;
            var fi = new FileInfo(path);
            return fi.Exists ? new DauTep(fi.Length, fi.LastWriteTimeUtc, 0, 0, 0, 0, 0, false) : null;
        }
        catch { return null; }
    }

    private static DauTep? DocWindows(string path)
    {
        using var h = CreateFileW(DuongDanDai(path), FILE_READ_ATTRIBUTES, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, IntPtr.Zero, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS, IntPtr.Zero);
        if (h.IsInvalid) return null;
        if (!GetFileInformationByHandle(h, out var bh)) return null;
        if ((bh.Attr & FILE_ATTRIBUTE_DIRECTORY) != 0) return null;
        if (!GetFileInformationByHandleEx(h, FileBasicInfo, out var bi, (uint)Marshal.SizeOf<FILE_BASIC_INFO>())) return null;
        var dai = ((long)bh.SizeHi << 32) | bh.SizeLo;
        var ma = ((ulong)bh.IdxHi << 32) | bh.IdxLo;
        var usn = DocUsn(h);
        return new DauTep(dai, DateTime.FromFileTimeUtc(bi.LastWriteTime), bi.CreationTime, bi.ChangeTime, bh.Vol, ma, usn ?? 0, usn != null);
    }

    /// <summary>Tiền tố \\?\ để CreateFileW mở được đường dẫn > 260 ký tự khi máy chưa bật LongPathsEnabled (không thì lùi về dấu yếu cỡ + giờ sửa).</summary>
    private static string DuongDanDai(string path)
    {
        var f = Path.GetFullPath(path);
        if (f.StartsWith(@"\\?\", StringComparison.Ordinal) || f.StartsWith(@"\\.\", StringComparison.Ordinal)) return f;
        return f.StartsWith(@"\\", StringComparison.Ordinal) ? @"\\?\UNC\" + f[2..] : @"\\?\" + f;
    }

    /// <summary>USN hiện tại của tệp (FSCTL_READ_FILE_USN_DATA). Ổ không có nhật ký thay đổi ⇒ null.</summary>
    private static long? DocUsn(SafeFileHandle h)
    {
        var buf = new byte[1024];
        if (!DeviceIoControl(h, FSCTL_READ_FILE_USN_DATA, IntPtr.Zero, 0, buf, (uint)buf.Length, out var n, IntPtr.Zero)) return null;
        if (n < 8) return null;
        var major = BitConverter.ToUInt16(buf, 4);
        // USN_RECORD_V2: mã tệp 64-bit ⇒ Usn ở byte 24; V3 (ReFS / mã 128-bit) ⇒ byte 40
        var off = major switch { 2 => 24, 3 => 40, _ => -1 };
        if (off < 0 || n < off + 8) return null;
        // Ổ NTFS chưa bật nhật ký thay đổi (thường gặp ở ổ dữ liệu D:) vẫn trả bản ghi với Usn = 0 và Usn KHÔNG đổi khi ghi ⇒ coi như không chắc
        var usn = BitConverter.ToInt64(buf, off);
        return usn > 0 ? usn : null;
    }

    private const uint FILE_READ_ATTRIBUTES = 0x80;
    private const uint FILE_SHARE_READ = 1, FILE_SHARE_WRITE = 2, FILE_SHARE_DELETE = 4;
    private const uint OPEN_EXISTING = 3;
    private const uint FILE_FLAG_BACKUP_SEMANTICS = 0x02000000;
    private const uint FILE_ATTRIBUTE_DIRECTORY = 0x10;
    private const uint FSCTL_READ_FILE_USN_DATA = 0x000900EB;
    private const int FileBasicInfo = 0;

    [StructLayout(LayoutKind.Sequential)]
    private struct BY_HANDLE_FILE_INFORMATION
    {
        public uint Attr, TaoLo, TaoHi, TruyLo, TruyHi, SuaLo, SuaHi, Vol, SizeHi, SizeLo, SoLienKet, IdxHi, IdxLo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct FILE_BASIC_INFO
    {
        public long CreationTime, LastAccessTime, LastWriteTime, ChangeTime;
        public uint FileAttributes;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern SafeFileHandle CreateFileW(string name, uint access, uint share, IntPtr sec, uint disp, uint flags, IntPtr tmpl);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetFileInformationByHandle(SafeFileHandle h, out BY_HANDLE_FILE_INFORMATION info);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetFileInformationByHandleEx(SafeFileHandle h, int cls, out FILE_BASIC_INFO info, uint size);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool DeviceIoControl(SafeFileHandle h, uint code, IntPtr inBuf, uint inSize, [Out] byte[] outBuf, uint outSize, out uint ret, IntPtr ov);
}
