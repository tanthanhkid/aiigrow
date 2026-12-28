using System.ComponentModel;
using System.Text.RegularExpressions;

namespace AiiGrow.Core;

// #1412: máy chủ trả «đã duyệt» TRƯỚC khi máy Con áp xong quyền (đồng bộ → ghi AppLocker / luật web vào hive → trình duyệt đọc lại). Khay chỉ được hiện
// kết quả «đã thêm» + nút «Mở …» khi quyền có hiệu lực thật ⇒ hỏi dịch vụ (PipeCmd.QuyenHieuLuc) theo hai ẢNH CHỤP bên dưới: chúng chỉ được ghi SAU khi áp xong,
// nên không cần đoán bằng thời gian chờ. Lớp THUẦN (mốc giờ truyền vào) để test.

/// <summary>Phần app của luật vừa áp xong (AgentWorker ghi cuối mỗi nhịp).</summary>
/// <param name="ChanThat">Đang «Chặn thật» (Giám sát / mồ côi ⇒ không chặn gì).</param>
/// <param name="TheoDanhSach">Chỉ app trong danh sách được chạy (false = «Mở hết» / đang mở có hạn).</param>
/// <param name="LuatDaAp">AppLocker trên máy khớp luật này (ghi lỗi / chưa tới lượt thử lại ⇒ false; Windows Home không có AppLocker ⇒ true).</param>
/// <param name="DaDuyet">Mục Ba Mẹ đã cho phép theo luật này (<see cref="XinThemChonView.MucDaDuyet"/> + bí danh) — gồm cả mục «Tính phút» lúc hết sao.</param>
/// <param name="ChuaMo">#1482: mục đã duyệt mà tệp con vừa mở vẫn chưa chạy được (<see cref="BoCaiDuyet.ChuaMo"/>) ⇒ chưa báo «mở lại».</param>
public sealed record AnhLuatApp(bool ChanThat, bool TheoDanhSach, bool LuatDaAp, IReadOnlyCollection<string> DaDuyet, IReadOnlyCollection<string>? ChuaMo = null);

/// <summary>Phần web của luật vừa áp xong (WebGuardWorker ghi cuối mỗi vòng).</summary>
/// <param name="CheDo"><see cref="WebPolicy.Mo"/> | <see cref="WebPolicy.ChiChoPhep"/>; null = không áp luật web (đã gỡ).</param>
/// <param name="SidCon">Tài khoản Con lúc áp.</param>
/// <param name="SidDaAp">Tài khoản có đúng luật này trong hive.</param>
/// <param name="ConLoi">Còn hive ghi / gỡ lỗi ở vòng này.</param>
public sealed record AnhLuatWeb(string? CheDo, IReadOnlyCollection<string> Chan, IReadOnlyCollection<string> Cho, IReadOnlyCollection<string> TepMo,
    IReadOnlyCollection<string> SidCon, IReadOnlyCollection<string> SidDaAp, bool ConLoi);

/// <summary>Khay biết gì về quyền của một mục vừa được duyệt.</summary>
public enum TinhTrangQuyen
{
    /// <summary>Dịch vụ chưa áp xong (hoặc không trả lời).</summary>
    ChuaAp,
    /// <summary>Luật web đã ghi xong nhưng chưa thấy tín hiệu trình duyệt đọc lại chính sách.</summary>
    ChoTrinhDuyet,
    Co,
}

public static class QuyenHieuLuc
{
    /// <summary>#1487: tín hiệu chính sách gần nhất khay nghe được (0 = chưa có) đã gồm luật ghi lúc <paramref name="mocLuc"/> chưa.</summary>
    public static bool TinHieuDaGom(long tinHieuLuc, long mocLuc) => mocLuc > 0 && tinHieuLuc >= mocLuc;

    /// <summary><see cref="PipeResponse.Status"/> của lệnh <see cref="PipeCmd.QuyenHieuLuc"/>.</summary>
    public const string Co = "co", Chua = "chua";

    /// <summary>Loại thật của mục: tệp / app / web. App đã cài thắng dạng tên miền (gói Store «microsoft.minecraftuwp» có dấu chấm nhưng là app).</summary>
    public static string Loai(string muc, string? kieu, IReadOnlyDictionary<string, string>? tenApp)
    {
        if (kieu == XinThemChonView.KieuTep || XinTepView.LaChuoiFile(muc)) return XinThemChonView.KieuTep;
        if (kieu == XinThemChonView.KieuApp || (tenApp != null && tenApp.Any(a => HopMotApp.Khoa(a.Key) == HopMotApp.Khoa(muc) || (kieu == null && HopMotApp.Khoa(a.Value) == HopMotApp.Khoa(muc))))) return XinThemChonView.KieuApp;
        if (kieu == XinThemChonView.KieuWeb) return XinThemChonView.KieuWeb;
        return muc.Contains('.') && !muc.Trim().EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? XinThemChonView.KieuWeb : XinThemChonView.KieuApp;
    }

    /// <summary>App vừa được duyệt đã mở được chưa. <paramref name="tenApp"/>: mục → tên hiển thị (lời xin theo tên app).</summary>
    public static bool App(AnhLuatApp? a, string? muc, IReadOnlyDictionary<string, string>? tenApp = null)
    {
        if (a is not { LuatDaAp: true } || string.IsNullOrWhiteSpace(muc)) return false;
        return !a.ChanThat || !a.TheoDanhSach || DaDuyet(a, muc, tenApp);
    }

    private static bool DaDuyet(AnhLuatApp a, string muc, IReadOnlyDictionary<string, string>? tenApp)
    {
        var k = HopMotApp.Khoa(muc);
        if (a.ChuaMo?.Any(d => HopMotApp.Khoa(d) == k) == true) return false;
        return a.DaDuyet.Any(d => HopMotApp.Khoa(d) == k || (tenApp != null && tenApp.TryGetValue(d, out var ten) && HopMotApp.Khoa(ten) == k));
    }

    /// <summary>Trang web đã vào được chưa (phía máy; trình duyệt đọc lại chính sách là việc của khay).</summary>
    /// <param name="sid">Tài khoản của phiên đang hỏi; null = không biết ⇒ cần ít nhất một tài khoản đã áp.</param>
    /// <param name="app">Danh sách đã duyệt của cùng luật: trang «Tính phút» lúc hết sao vẫn nằm trong danh sách chặn dù Ba Mẹ đã thêm — kết quả vẫn được báo.</param>
    public static bool Web(AnhLuatWeb? w, string? muc, string? sid, AnhLuatApp? app = null)
    {
        if (string.IsNullOrWhiteSpace(muc) || !DaApChoPhien(w, sid, out var khongLoc)) return false;
        if (khongLoc) return true;
        var m = muc.Trim().ToLowerInvariant();
        int cho = ManChanView.DoKhop(m, w!.Cho), chan = ManChanView.DoKhop(m, w.Chan);
        if (chan > cho) return app != null && app.DaDuyet.Any(d => ManChanView.DoKhop(m, new[] { d }) >= 0);
        return w.CheDo != WebPolicy.ChiChoPhep || cho >= 0;
    }

    /// <summary>Tệp HTML trên máy đã mở được chưa: đúng URL, hoặc đúng tên tệp (tin của máy chủ chỉ có tên).</summary>
    public static bool Tep(AnhLuatWeb? w, string? muc, string? sid)
    {
        if (string.IsNullOrWhiteSpace(muc) || !DaApChoPhien(w, sid, out var khongLoc)) return false;
        if (khongLoc || w!.CheDo != WebPolicy.ChiChoPhep) return true;
        var m = muc.Trim();
        return w.TepMo.Any(u => string.Equals(u, m, StringComparison.OrdinalIgnoreCase)
            || (!XinTepView.LaChuoiFile(m) && XinTepView.DuongDan(u) is { } p && string.Equals(XinTepView.Ten(p), m, StringComparison.OrdinalIgnoreCase)));
    }

    /// <param name="khongLoc">true ⇒ phiên này không bị lọc web (không áp luật, hoặc không phải tài khoản Con).</param>
    private static bool DaApChoPhien(AnhLuatWeb? w, string? sid, out bool khongLoc)
    {
        khongLoc = false;
        if (w == null) return false;
        bool Co(IReadOnlyCollection<string> ds) => ds.Contains(sid!, StringComparer.OrdinalIgnoreCase);
        if (w.CheDo == null) { khongLoc = true; return !w.ConLoi; }
        if (sid != null && w.SidCon.Count > 0 && !Co(w.SidCon)) { khongLoc = true; return true; }
        return sid != null ? Co(w.SidDaAp) : w.SidDaAp.Count > 0;
    }
}

/// <summary>#1412: hộp xin đã có kết quả «được» nhưng còn giữ màn «Đang chờ Ba Mẹ» tới khi quyền có hiệu lực.</summary>
public static class ChoQuyen
{
    /// <summary>Quá chừng này vẫn chưa áp được ⇒ nói thật với Con (vẫn thử tiếp ở nền). KHÔNG phải mốc để coi là đã mở được.</summary>
    public static readonly TimeSpan BaoChamSau = TimeSpan.FromSeconds(60);
    public const int NhipMs = 1000;

    public enum Buoc { Cho, BaoCham, HetMo, Xong }

    /// <param name="phutMoTam">Số phút mở tạm (0 = không phải mở tạm). Tính từ <paramref name="duyetLuc"/> theo đồng hồ máy — không so giờ máy chủ với đồng hồ máy có thể lệch.</param>
    public static Buoc Xet(TinhTrangQuyen t, DateTimeOffset duyetLuc, int phutMoTam, DateTimeOffset bay)
    {
        if (t == TinhTrangQuyen.Co) return Buoc.Xong;
        if (phutMoTam > 0 && bay - duyetLuc >= TimeSpan.FromMinutes(phutMoTam)) return Buoc.HetMo;
        return bay - duyetLuc >= BaoChamSau ? Buoc.BaoCham : Buoc.Cho;
    }

    public static string CauCham(TinhTrangQuyen t, string ten) => t == TinhTrangQuyen.ChoTrinhDuyet
        ? $"Ba Mẹ đã đồng ý. Con đóng hết cửa sổ trình duyệt rồi mở lại để vào {ten} nhé."
        : $"Ba Mẹ đã đồng ý nhưng máy chưa mở được {ten}. AiiGrow đang thử tiếp, mở được sẽ báo con. Con đóng hộp này cũng được.";

    /// <summary>Lượt mở tạm đã qua theo giờ MÁY CHỦ — khay hỏi lại lời xin cũ (máy tắt / mất mạng suốt lượt đó) thì báo hết hạn, không chờ mãi.</summary>
    public static bool DaHetMoTam(RequestStatus? s, DateTimeOffset bayMayChu) => s?.MoTam?.Den is { } den && den <= bayMayChu;

    /// <summary>Đã duyệt mà quá <see cref="HopMotApp.TinCuToiDa"/> vẫn chưa có hiệu lực (Ba Mẹ có thể đã bỏ lại) ⇒ 5 phút mới hỏi một lần:
    /// mỗi lần hỏi là một lượt đồng bộ, mà lời xin nằm trong tệp tới 24 giờ.</summary>
    public static bool HoiThua(DateTimeOffset lanDau, DateTimeOffset hoiCuoi, DateTimeOffset bay) =>
        bay - lanDau > HopMotApp.TinCuToiDa && bay - hoiCuoi < TimeSpan.FromMinutes(5);

    private static readonly Regex DaThemRe = new(@"^.+? đã thêm (.+)$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));
    private static readonly Regex MoTepRe = new(@"^.+? cho mở tệp (.+)$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));
    private static readonly Regex MoTamRe = new(@"^.+? cho mở (.+) (\d+) phút$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));

    /// <summary>Tin «Ba Mẹ đã cho» một app / trang / tệp (server hoc-vien.ts › dong_y_yeu_cau) ⇒ mục cần kiểm trước khi báo Con; tin khác ⇒ null.</summary>
    public static (string Muc, bool Tep, int PhutMoTam)? DocTin(HvTin t)
    {
        if (t.Loai != "dong_y_yeu_cau") return null;
        var tieu = (t.Tieu ?? "").Trim();
        if (MoTepRe.Match(tieu) is { Success: true } a) return (a.Groups[1].Value.Trim(), true, 0);
        if (MoTamRe.Match(tieu) is { Success: true } b && int.TryParse(b.Groups[2].Value, out var p)) return (b.Groups[1].Value.Trim(), false, p);
        return DaThemRe.Match(tieu) is { Success: true } c ? (c.Groups[1].Value.Trim(), false, 0) : null;
    }
}

/// <summary>#1412: AppLocker nạp luật mới không đồng bộ — ngay sau khi ghi luật, Windows còn có thể từ chối app vừa được cho với đúng mã «bị chính sách chặn».
/// Chỉ mã đó mới thử lại (ngắn, có trần); lỗi khác ném ra như cũ.</summary>
public static class MoThuLai
{
    /// <summary>ERROR_ACCESS_DISABLED_BY_POLICY.</summary>
    public const int BiChinhSachChan = 1260;
    public const int SoLan = 20;
    public static readonly TimeSpan Nghi = TimeSpan.FromMilliseconds(500);

    public static async Task ChayAsync(Action mo, Func<TimeSpan, Task> nghi)
    {
        for (var i = 1; ; i++)
        {
            try { mo(); return; }
            catch (Win32Exception e) when (e.NativeErrorCode == BiChinhSachChan && i < SoLan) { }
            await nghi(Nghi);
        }
    }
}
