namespace AiiGrow.Core;

/// <summary>
/// Nội dung màn chặn giải trí: tên app, lý do, và hai nút. Lớp THUẦN (không WinForms) để test được.
/// Nút chỉ GỬI yêu cầu lên máy chủ; mọi quyết định (cho chơi / cho thêm giờ) do máy chủ trả về.
/// </summary>
public sealed record BlockScreen(
    string AppName,
    string Reason,
    bool ShowUsePoints,
    bool ShowAskParent,
    string UsePointsLabel,
    string AskParentLabel);

public static class BlockScreenView
{
    public const string UsePointsLabel = "Dùng sao để chơi";
    public const string AskParentLabel = "Xin phép Ba Mẹ";

    /// <summary>Lý do hiển thị cho con, theo mã lý do từ dịch vụ.</summary>
    public static string ReasonText(string? reason) => reason switch
    {
        LockReasons.HetGio => "Ngoài giờ dùng máy hôm nay",
        LockReasons.Ngu => "Đang trong giờ nghỉ",
        LockReasons.HetDiem => "Hết sao chơi hôm nay",
        LockReasons.ChuaPhanLoai => "App này chưa được Ba Mẹ phân loại",
        LockReasons.Khoa => "Máy đang được Ba Mẹ khoá",
        _ => "Chưa được Ba Mẹ cho mở",
    };

    /// <summary>
    /// Nút «Dùng sao để chơi» luôn hiện khi máy chủ cho phép đổi sao (BUG-006) — trừ khi Ba Mẹ khoá máy.
    /// Ngoài giờ / giờ ngủ: máy chủ (phien/xet) quyết định và trả lời bằng lời; màn chặn chỉ hiển thị câu đó.
    /// </summary>
    /// <param name="appId">App vừa bị chặn: công cụ của Windows (cmd, taskmgr…) không bao giờ là app Giải trí ⇒ không mời «dùng sao» (phien/xet luôn từ chối).</param>
    /// <param name="offline">Mất mạng ⇒ phien/xet không gọi được ⇒ không mời.</param>
    public static bool CanUsePoints(string? reason, bool canExchangePoints, string? appId = null, bool offline = false)
        => canExchangePoints && reason != LockReasons.Khoa && !offline && !(appId != null && LaCongCuWindows(appId) && !AppXinDuocTrongWindows.Contains(TenExe(appId)));

    /// <summary>App là công cụ của Windows (cmd, taskmgr… — <see cref="ProcessGuard.UngDungTrongWindows"/>), so theo tên exe.</summary>
    private static bool LaCongCuWindows(string appId) => ProcessGuard.UngDungTrongWindows.Contains(TenExe(appId));

    private static string TenExe(string appId)
    {
        var t = appId.Trim();
        return t.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? t : t + ".exe";
    }

    /// <summary>#741 (thử 03/12, 0.2.47): app người dùng nằm ngay trong Windows (Paint, Notepad, WordPad) — Ba Mẹ thêm được (#780, máy chủ nhận lời xin;
    /// Máy tính / Snipping Tool vốn ở allowlist hệ thống của máy chủ nên không bị chặn) ⇒ hộp chặn có nút xin THẬT, Ba Mẹ đặt «Tính phút» thì bé dùng sao được. Trước đây cả <see cref="ProcessGuard.UngDungTrongWindows"/> bị coi là công cụ ⇒ «Xin Ba Mẹ mở Paint»
    /// chỉ mở Tin nhắn, Ba Mẹ không nhận lời xin nào.</summary>
    public static readonly HashSet<string> AppXinDuocTrongWindows = new(StringComparer.OrdinalIgnoreCase)
    {
        "notepad.exe", "mspaint.exe", "write.exe", "wordpad.exe",
    };

    /// <summary>Bé xin Ba Mẹ thêm được app này không: không phải công cụ hệ thống máy chủ bỏ qua (<see cref="CongCuHeThongView"/>, khớp bảng máy chủ #780),
    /// và nếu là exe nằm trong Windows (<see cref="ProcessGuard.UngDungTrongWindows"/>: cmd, mshta, taskkill…) thì chỉ khi là app người dùng ở <see cref="AppXinDuocTrongWindows"/>.</summary>
    private static bool XinDuocApp(string appId, string? ten)
    {
        var t = appId.Trim();
        if (CongCuHeThongView.La(t, ten)) return false;
        return !LaCongCuWindows(t) || AppXinDuocTrongWindows.Contains(TenExe(t));
    }

    /// <summary>Nút «Xin mở hẳn app này» trên màn chặn: chỉ khi app bị chặn vì LUẬT (chưa phân loại / Ba Mẹ chặn) — Ba Mẹ đồng ý thì máy chủ đổi luật cho app đó.
    /// Ngoài giờ, giờ ngủ, hết sao, máy đang khoá: đổi luật không mở được ⇒ không mời (Con xin thêm giờ / dùng sao). Không mời với công cụ máy chủ bỏ qua lời xin
    /// (bảng #780 <see cref="CongCuHeThongView"/>, theo mục + tên hiển thị <paramref name="ten"/>) và exe Windows ngoài <see cref="AppXinDuocTrongWindows"/> — các app đó có nút nhắn Ba Mẹ.</summary>
    public static bool CanAskOpen(string? appId, string? reason = null, string? ten = null)
    {
        var t = (appId ?? "").Trim();
        if (t.Length == 0 || t == UsageTracker.KhongRo || !XinDuocApp(t, ten)) return false;
        return reason is not (LockReasons.HetGio or LockReasons.Ngu or LockReasons.HetDiem or LockReasons.Khoa);
    }

    public const string OfflineCodeLabel = "Mất mạng? Nhập mã của Ba Mẹ";

    /// <summary>Ô nhập mã mở offline: chỉ hiện khi máy đang mất mạng. Màn khoá hiện khi lý do khoá mã gỡ được
    /// (<see cref="MoTamOffline.MoDuocKhoa"/>: hết giờ, giờ ngủ, «Khoá ngay») — mất mạng thì mã là đường duy nhất mở máy.</summary>
    public static bool ShowOfflineCode(bool offline, bool lockScreen = false, string? lockReason = null)
        => offline && (!lockScreen || MoTamOffline.MoDuocKhoa(lockReason));

    public static BlockScreen For(string? appId, string? appName, string? reason, bool canExchangePoints, bool offline = false)
    {
        var name = TrayView.FriendlyAppName(appId, appName);
        var usePoints = CanUsePoints(reason, canExchangePoints, appId, offline);
        return new BlockScreen(name, ReasonText(reason), usePoints, true, UsePointsLabel, AskParentLabel);
    }
}
