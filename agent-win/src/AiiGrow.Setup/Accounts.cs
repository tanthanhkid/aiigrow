using System.Text.RegularExpressions;
using AiiGrow.Core;

namespace AiiGrow.Setup;

internal static class Accounts
{
    private static readonly Regex NameRegex = new(@"^[A-Za-z0-9._-]{1,20}$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));
    public static bool IsValidName(string? n) => !string.IsNullOrEmpty(n) && NameRegex.IsMatch(n) && !TenThietBi.LaTenCam(n);

    /// <summary>Tên đúng cú pháp nhưng Windows cấm làm tên thư mục (CON, PRN…) ⇒ không tạo được C:\Users\&lt;tên&gt;.</summary>
    public static bool LaTenThietBi(string? n) => TenThietBi.LaTenCam(n);

    public static List<LocalAccount> List() => TaiKhoanCon.DocMay();

    /// <summary>Tạo tài khoản Standard mới (mật khẩu truyền qua biến môi trường, không lên dòng lệnh). Trả SID.</summary>
    /// <param name="password">Rỗng ⇒ tài khoản KHÔNG mật khẩu (06/11 L13: tài khoản chung của các bé — AiiGrow nhận bé bằng tên + PIN trên màn khoá).</param>
    public static string CreateStandard(string name, string password)
    {
        if (TenThietBi.LaTenCam(name)) throw new LoiCai(CauLoiCai.TenCam(name));
        if (!IsValidName(name)) throw new ArgumentException("Tên tài khoản chỉ gồm chữ, số, dấu . _ - (tối đa 20 ký tự)");
        var q = Shell.PsQuote(name);
        var tao = string.IsNullOrEmpty(password)
            // -NoPassword có thể để cờ «phải đổi mật khẩu lần đầu» ⇒ tắt hẳn bằng net user (không yêu cầu mật khẩu, không bắt đổi lúc đăng nhập)
            ? $"New-LocalUser -Name {q} -NoPassword -AccountNeverExpires | Out-Null; " +
              // không để mật khẩu (rỗng) hết hạn sau 42 ngày; lỗi phần này không chặn cài (tài khoản đã tạo — chạy lại sẽ báo trùng tên)
              $"try {{ Set-LocalUser -Name {q} -PasswordNeverExpires $true }} catch {{}}; " +
              $"try {{ & net.exe user {q} /passwordreq:no /logonpasswordchg:no 2>&1 | Out-Null }} catch {{}}; "
            : "$pw = ConvertTo-SecureString $env:AIIG_PW -AsPlainText -Force; " +
              $"New-LocalUser -Name {q} -Password $pw -PasswordNeverExpires -AccountNeverExpires | Out-Null; ";
        var r = Shell.PowerShell(
            tao +
            $"try {{ Add-LocalGroupMember -SID S-1-5-32-545 -Member {q} }} catch {{}}; " +
            $"(Get-LocalUser -Name {q}).SID.Value",
            60000, new Dictionary<string, string> { ["AIIG_PW"] = password });
        if (!r.Ok) throw new LoiCai(CauLoiCai.TuLoiTaoTaiKhoan(name, r.Error), r.Error);   // #689: stderr PowerShell chỉ vào install.log
        var sid = r.Output.Trim();
        KiemHoSo(name, sid);
        return sid;
    }

    /// <summary>#739: dựng hồ sơ (C:\Users\&lt;tên&gt;) ngay lúc tạo tài khoản — không để tới lần đăng nhập đầu mới biết không tạo được (Windows báo
    /// «We can't sign in to your account», hồ sơ tạm, mất dữ liệu mỗi lần đăng xuất). Hồ sơ không dựng được ⇒ xoá tài khoản vừa tạo và báo rõ.</summary>
    private static void KiemHoSo(string name, string sid)
    {
        var loi = HoSoWindows.Dung(sid, name, out var duong);
        if (loi == null) return;
        bool daXoa = false;
        try { daXoa = Shell.PowerShell($"Remove-LocalUser -Name {Shell.PsQuote(name)}", 30000).Ok; } catch { }
        throw new LoiCai(daXoa ? CauLoiCai.HoSoLoi(name) : CauLoiCai.HoSoLoiChuaXoa(name), $"CreateProfile {name}: {loi} ({duong}); xoá tài khoản: {(daXoa ? "ok" : "lỗi")}");
    }

    /// <summary>Hạ tài khoản từ Administrators xuống Users (Standard).</summary>
    public static void Demote(string sid)
    {
        if (!AppLockerXml.IsValidSid(sid)) throw new ArgumentException("SID không hợp lệ");
        var q = Shell.PsQuote(sid);
        var r = Shell.PowerShell(
            $"try {{ Add-LocalGroupMember -SID S-1-5-32-545 -Member {q} }} catch {{}}; " +
            $"Remove-LocalGroupMember -SID S-1-5-32-544 -Member {q}");
        if (!r.Ok) throw new LoiCai(CauLoiCai.HaQuyen, r.Error);
    }
}
