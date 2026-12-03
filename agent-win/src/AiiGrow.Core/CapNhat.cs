using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace AiiGrow.Core;

// CẬP NHẬT ĐÈ + TỰ CẬP NHẬT (Thanh 22/10: «máy đã cài sẵn rồi thì tải lại phải tự động cập nhật đè vô … đừng bắt kết nối lại»;
// «từ phiên bản này trở đi, nó sẽ tự động download phiên bản mới»). Lớp thuần ở đây để test; thao tác thật trên Windows nằm ở
// AiiGrow.Setup (chép tệp, dịch vụ) và AiiGrow.Service (UpdateWorker tải bản mới).

public enum CheDoBoCai { CaiMoi, CapNhat, DaMoiNhat }

public sealed record PhatHienCai(CheDoBoCai CheDo, Version? BanDangCai, Version BanMoi);

public static class CapNhat
{
    /// <summary>Máy «đã cài» = dịch vụ AiiGrow tồn tại + cấu hình có Token và Server (đã ghép). Thiếu một trong hai ⇒ cài mới (ghép lại).</summary>
    public static bool DaCai(bool coDichVu, AgentConfig? cfg) =>
        coDichVu && cfg != null && !string.IsNullOrWhiteSpace(cfg.Token) && !string.IsNullOrWhiteSpace(cfg.Server);

    /// <summary>«0.2.0», «0.2.0.0», «v0.2», «0.2.0+abc» ⇒ Version ba phần (0.2.0). Không đọc được ⇒ null.</summary>
    public static Version? DocBan(string? s)
    {
        if (string.IsNullOrWhiteSpace(s)) return null;
        var t = s.Trim().TrimStart('v', 'V');
        var cat = t.IndexOfAny(new[] { '+', '-', ' ' });
        if (cat >= 0) t = t[..cat];
        if (!Version.TryParse(t.Contains('.') ? t : t + ".0", out var v)) return null;
        return new Version(v.Major, Math.Max(v.Minor, 0), Math.Max(v.Build, 0));
    }

    public static PhatHienCai PhatHien(bool coDichVu, AgentConfig? cfg, string? banDangCai, string banMoi)
    {
        var moi = DocBan(banMoi) ?? new Version(0, 0, 0);
        var cu = DocBan(banDangCai);
        if (!DaCai(coDichVu, cfg)) return new(CheDoBoCai.CaiMoi, cu, moi);
        // Bản rất cũ không ghi được số bản ⇒ coi là cũ hơn ⇒ cập nhật (không bắt ghép lại).
        return cu == null || cu < moi ? new(CheDoBoCai.CapNhat, cu, moi) : new(CheDoBoCai.DaMoiNhat, cu, moi);
    }

    public static string Hien(Version? v) => v == null ? "cũ" : v.ToString(3);
}

/// <summary>Thao tác thật khi cập nhật (Windows). Tách interface để test luồng sao lưu / khôi phục.</summary>
public interface ICapNhatOps
{
    void DungDichVuVaKhay();
    /// <summary>Chép Service/Tray/Setup bản mới vào <paramref name="thuMucCai"/>.</summary>
    void ChepTepMoi(string thuMucCai);
    void ChayDichVuVaKhay();
    bool DichVuDangChay();
    /// <summary>#854: chạy thử tệp dịch vụ vừa chép («AiiGrow.Service.exe --kiem-ban», thoát ngay) TRƯỚC khi nhờ SCM chạy dịch vụ. Lần đầu một exe
    /// một-tệp mới được chạy, phần mềm diệt virus quét cả tệp (vài chục MB) và .NET giải thư viện gốc ra thư mục tạm — trên máy ảo / ổ chậm việc này
    /// quá thời gian chờ của «Start-Service» ⇒ cập nhật bị coi là hỏng rồi khôi phục. Chạy thử trước thì lúc SCM chạy dịch vụ tệp đã được quét.</summary>
    void LamNong(string thuMucCai) { }
    void GhiPhienBan(string thuMucCai, string ban);
    /// <summary>Tắt «SCM tự khởi động lại dịch vụ khi lỗi» trong lúc chép/khôi phục (kẻo SCM bật exe giữa chừng, khoá tệp).</summary>
    void TatTuKhoiDong() { }
    /// <summary>Bật lại tự khởi động lại (restart/5000/restart/5000/restart/30000) — gọi ở MỌI đường ra.</summary>
    void BatTuKhoiDong() { }
}

public sealed record KetQuaCapNhat(bool Ok, bool DaKhoiPhuc, string Log);

/// <summary>
/// Cập nhật đè: dừng dịch vụ + khay → SAO LƯU thư mục cài → chép bản mới → chạy lại → kiểm dịch vụ chạy → ghi số bản (mục Ứng dụng).
/// KHÔNG đụng thư mục dữ liệu (config/token, tài khoản Con, luật AppLocker nằm ở ProgramData / chính sách Windows) ⇒ không ghép lại.
/// Lỗi giữa chừng ⇒ chép bản sao lưu trở lại + chạy lại dịch vụ cũ, để máy không mất bảo vệ.
/// </summary>
public static class CapNhatMay
{
    /// <summary>#854: tham số chạy thử của AiiGrow.Service.exe — in số bản rồi thoát, không dựng dịch vụ (Program.cs của dịch vụ).</summary>
    public const string ThamSoKiemBan = "--kiem-ban";
    /// <summary>Bản đầu tiên của dịch vụ hiểu <see cref="ThamSoKiemBan"/>. Bản cũ hơn bỏ qua tham số và chạy CẢ dịch vụ như ứng dụng dòng lệnh ⇒ không chạy thử
    /// (đường khôi phục chép lại exe bản cũ).</summary>
    public static readonly Version BanCoKiemBan = new(0, 2, 45);

    /// <summary>Exe dịch vụ bản <paramref name="ban"/> chạy thử được bằng <see cref="ThamSoKiemBan"/> không (bản không đọc được ⇒ không).</summary>
    public static bool ChayThuDuoc(Version? ban) => ban != null && ban >= BanCoKiemBan;

    /// <summary>#854: số lần nhờ SCM chạy dịch vụ bản mới (mỗi lần chờ tới khi Running hoặc hết hạn) trước khi coi là hỏng và khôi phục.</summary>
    public const int SoLanChayDichVu = 2;

    /// <summary>#854: chạy dịch vụ rồi chờ Running. Lệnh chạy báo lỗi / hết giờ (Start-Service bỏ cuộc trong khi SCM vẫn đang bật dịch vụ) KHÔNG
    /// kết luận gì — chỉ trạng thái Running mới tính; chưa Running thì thử chạy lại tối đa <see cref="SoLanChayDichVu"/> lần.</summary>
    public static bool ChayChoDenKhiChay(ICapNhatOps ops, Action<string> B, string ten, int soLan = SoLanChayDichVu)
    {
        for (var lan = 1; lan <= soLan; lan++)
        {
            var hau = lan == 1 ? "" : $" (lần {lan})";
            B("bước: chạy dịch vụ " + ten + hau);
            try { ops.ChayDichVuVaKhay(); }
            catch (Exception e) { B("lệnh chạy dịch vụ báo lỗi (" + e.Message + ") ⇒ vẫn chờ dịch vụ lên"); }
            B("bước: chờ dịch vụ " + ten + " chạy" + hau);
            if (ops.DichVuDangChay()) return true;
        }
        return false;
    }

    /// <summary>Bộ cài một tệp có exe nhúng ⇒ luôn dùng nhúng; tệp nằm cạnh bộ cài chỉ khi không nhúng (gói zip cũ).</summary>
    public static bool DungTepCanh(bool coNhung, bool coCanh) => !coNhung && coCanh;

    public static string ThuMucSaoLuu(string thuMucCai) => thuMucCai.TrimEnd('\\', '/') + ".sao-luu";

    /// <param name="chep">Chép một tệp (thử nghiệm thay được để giả tệp bị khoá); mặc định File.Copy đè.</param>
    /// <param name="buoc">#854: ghi NGAY từng bước vào install.log (trước đây chỉ ghi một dòng lúc xong — bộ cài tự cập nhật treo giữa chừng
    /// thì install.log trống, không biết kẹt ở bước nào).</param>
    public static KetQuaCapNhat Chay(string thuMucCai, string ban, ICapNhatOps ops, Action<string, string>? chep = null, Action<string>? buoc = null)
    {
        chep ??= (a, b) => File.Copy(a, b, true);
        var ghi = buoc ?? (_ => { });
        void B(string m) { try { ghi(m); } catch { } }
        B("bước: tắt tự chạy lại dịch vụ");
        try { ops.TatTuKhoiDong(); } catch { }
        try { return ChayTrong(thuMucCai, ban, ops, chep, B); }
        finally { B("bước: bật lại tự chạy lại dịch vụ"); try { ops.BatTuKhoiDong(); } catch { } }
    }

    private static KetQuaCapNhat ChayTrong(string thuMucCai, string ban, ICapNhatOps ops, Action<string, string> chep, Action<string> B)
    {
        var log = new List<string>();
        var saoLuu = ThuMucSaoLuu(thuMucCai);
        try
        {
            if (Directory.Exists(saoLuu)) Directory.Delete(saoLuu, true);
            B("bước: dừng dịch vụ");
            ops.DungDichVuVaKhay();
            B("bước: sao lưu bản đang cài");
            ChepThuMuc(thuMucCai, saoLuu, chep);
            log.Add("Đã sao lưu bản đang cài.");
        }
        catch (Exception e)
        {
            // Chưa đụng tệp nào ⇒ chỉ cần chạy lại bản cũ.
            B("lỗi trước khi chép (" + e.Message + ") ⇒ chạy lại bản cũ");
            try { ops.ChayDichVuVaKhay(); } catch { }
            return new(false, false, "Chưa cập nhật được (không sao lưu được bản cũ): " + e.Message);
        }

        try
        {
            B("bước: chép bản " + ban);
            ops.ChepTepMoi(thuMucCai);
            B("bước: chạy thử bản mới");
            try { ops.LamNong(thuMucCai); }
            catch (Exception e) { B("chạy thử bản mới lỗi (" + e.Message + ") ⇒ vẫn chạy dịch vụ"); }
            if (!ChayChoDenKhiChay(ops, B, "bản mới")) throw new InvalidOperationException("dịch vụ bản mới không chạy");
            ops.GhiPhienBan(thuMucCai, ban);
            try { Directory.Delete(saoLuu, true); } catch { }
            log.Add("Đã cập nhật lên bản " + ban + ".");
            return new(true, false, string.Join(" ", log));
        }
        catch (Exception e)
        {
            log.Add("Cập nhật lỗi: " + e.Message + ".");
            B("lỗi: " + e.Message + " ⇒ khôi phục bản cũ");
            try
            {
                try { ops.DungDichVuVaKhay(); } catch { }
                // khôi phục: bỏ qua tệp đích GIỐNG HỆT bản sao lưu (chưa bị đè — vd tệp đang bị phần mềm diệt virus giữ, chính là
                // tệp làm bước chép bản mới lỗi; CI e2e KB8 22/10) và chép tiếp các tệp khác thay vì dừng ở tệp lỗi đầu tiên
                ChepThuMuc(saoLuu, thuMucCai, chep, khoiPhuc: true);
                // exe bản cũ vừa được chép lại là tệp mới với diệt virus ⇒ chạy thử + hai lần như bản mới; không lên ⇒ KHÔNG báo «máy vẫn được bảo vệ»
                // (Ba Mẹ được bảo khởi động lại máy)
                try { ops.LamNong(thuMucCai); } catch (Exception e3) { B("chạy thử bản cũ lỗi (" + e3.Message + ")"); }
                if (!ChayChoDenKhiChay(ops, B, "bản cũ")) throw new InvalidOperationException("dịch vụ bản cũ không chạy lại");
                log.Add("Đã khôi phục bản cũ — máy vẫn được bảo vệ.");
                return new(false, true, string.Join(" ", log));
            }
            catch (Exception e2)
            {
                log.Add("KHÔNG khôi phục được bản cũ: " + e2.Message + ". Bản sao lưu ở " + saoLuu + ".");
                // vẫn cố chạy dịch vụ (bản nào đang nằm trong thư mục cài) — dịch vụ đứng là máy mất bảo vệ hẳn
                try { ops.ChayDichVuVaKhay(); } catch { }
                return new(false, false, string.Join(" ", log));
            }
        }
    }

    private static void ChepThuMuc(string tu, string toi, Action<string, string> chep, bool khoiPhuc = false)
    {
        Directory.CreateDirectory(toi);
        Exception? loiDau = null;
        foreach (var f in Directory.GetFiles(tu, "*", SearchOption.AllDirectories))
        {
            if (f.Contains(".cu-")) continue;               // tệp khay cũ đã đổi tên lần trước — không sao lưu/khôi phục
            var dich = Path.Combine(toi, Path.GetRelativePath(tu, f));
            Directory.CreateDirectory(Path.GetDirectoryName(dich)!);
            if (!khoiPhuc) { ChepDe(f, dich, chep); continue; }
            try { if (!GiongNhau(f, dich)) ChepDe(f, dich, chep); }
            catch (Exception e) { loiDau ??= e; }
        }
        if (loiDau != null) throw loiDau;
    }

    /// <summary>Cùng kích thước + cùng nội dung. Đọc chia sẻ ReadWrite|Delete: tệp đang chạy / bị giữ đọc vẫn so được.</summary>
    internal static bool GiongNhau(string a, string b)
    {
        if (!File.Exists(b)) return false;
        if (new FileInfo(a).Length != new FileInfo(b).Length) return false;
        try
        {
            using var fa = new FileStream(a, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            using var fb = new FileStream(b, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            return SHA256.HashData(fa).AsSpan().SequenceEqual(SHA256.HashData(fb));
        }
        catch (IOException) { return false; }
        catch (UnauthorizedAccessException) { return false; }
    }

    /// <summary>Đích đang bị khoá (khay đang chạy, exe SCM vừa bật) ⇒ Windows vẫn cho ĐỔI TÊN tệp đang chạy: đổi sang «.cu-…» rồi chép lại.</summary>
    public static void ChepDe(string tu, string dich, Action<string, string> chep)
    {
        try { chep(tu, dich); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            if (!File.Exists(dich)) throw;
            var cu = dich + ".cu-" + Guid.NewGuid().ToString("N")[..8];
            File.Move(dich, cu);
            try { chep(tu, dich); }
            catch
            {
                // chép lại vẫn lỗi (đầy đĩa…) ⇒ trả tên cũ, không để thư mục cài mất exe
                try { if (!File.Exists(dich)) File.Move(cu, dich); } catch { }
                throw;
            }
        }
    }

    /// <summary>Đối số sc.exe bật «tự chạy lại khi lỗi» cho dịch vụ — bộ cài bật lại sau cập nhật; dịch vụ tự bật lúc khởi động
    /// (bộ cài bị giết giữa chừng thì «finally» không chạy, cấu hình tắt còn nằm lại).</summary>
    public static readonly string[] DoiSoBatTuKhoiDong = { "reset=", "86400", "actions=", "restart/5000/restart/5000/restart/30000" };
}

/// <summary>GET /api/agent/ban-moi — bản bộ cài mới nhất máy chủ đang phát.</summary>
public sealed class BanMoi
{
    [JsonPropertyName("version")] public string Version { get; set; } = "";
    [JsonPropertyName("url")] public string Url { get; set; } = "";
    [JsonPropertyName("sha256")] public string Sha256 { get; set; } = "";
    /// <summary>0.2.12: chu kỳ hỏi bản mới (phút) do máy chủ đặt — <see cref="TuCapNhat.ChuKyKiem"/>.</summary>
    [JsonIgnore] public double? ChuKyKiemPhut { get; set; }
    /// <summary>Đọc dễ dãi (số, số thập phân, chuỗi số; giá trị lạ ⇒ bỏ qua): máy chủ ghi sai kiểu không được làm hỏng cả manifest —
    /// agent không đọc được manifest thì không bao giờ thấy bản sửa.</summary>
    [JsonPropertyName("chuKyKiemPhut")]
    public JsonElement? ChuKyKiemPhutTho
    {
        get => ChuKyKiemPhut is { } v ? JsonSerializer.SerializeToElement(v) : null;
        set => ChuKyKiemPhut = value is { } e ? e.ValueKind switch
        {
            JsonValueKind.Number when e.TryGetDouble(out var d) => d,
            JsonValueKind.String when double.TryParse(e.GetString(), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var d) => d,
            _ => null,
        } : null;
    }
}

public static class TuCapNhat
{
    public const string DuongManifest = "/api/agent/ban-moi";

    /// <summary>Chu kỳ mặc định khi máy chủ không gửi chuKyKiemPhut (hoặc không đọc được manifest).</summary>
    public static readonly TimeSpan ChuKyMacDinh = TimeSpan.FromHours(6);

    /// <summary>Chu kỳ hỏi bản mới: chuKyKiemPhut của máy chủ kẹp [5, 1440] phút; không có ⇒ 6 giờ.</summary>
    public static TimeSpan ChuKyKiem(double? phut) => phut is { } p && double.IsFinite(p) ? TimeSpan.FromMinutes(Math.Clamp(Math.Round(p, MidpointRounding.AwayFromZero), 5, 1440)) : ChuKyMacDinh;

    /// <summary>Lần kiểm kế tiếp theo GIỜ THẬT. Đồng hồ máy bị lùi (Con chỉnh giờ) ⇒ không để hẹn xa quá một chu kỳ tính từ bây giờ.</summary>
    public static DateTimeOffset KeTiep(DateTimeOffset hen, DateTimeOffset bayGio, TimeSpan chuKy) => hen > bayGio + chuKy ? bayGio + chuKy : hen;

    /// <summary>#854: mạng vừa có lại thì chờ ngần này (DHCP/DNS ổn định) rồi mới hỏi manifest.</summary>
    public static readonly TimeSpan ChoMangOn = TimeSpan.FromSeconds(15);
    /// <summary>#854: lượt tải bộ cài đứt vì mạng ⇒ mạng về cũng chỉ tải lại khi đã cách lần đứt ít nhất ngần này (Wi-Fi chập chờn không thành vòng tải 182 MB liên tục).</summary>
    public static readonly TimeSpan GianTaiLaiKhiMangVe = TimeSpan.FromMinutes(10);

    /// <summary>
    /// #854: lượt kiểm trước hỏng vì mạng (<paramref name="loiMangLuc"/>) và mạng vừa có lại ⇒ kéo lần kiểm kế về sớm (sau <see cref="ChoMangOn"/>),
    /// không đợi hết thời gian thử lại 15 phút / 1 giờ — trước đây phải khởi động lại dịch vụ mới kiểm ngay. Lỗi khi đang tải
    /// (<paramref name="loiKhiTai"/>) thì không sớm hơn lần đứt + <see cref="GianTaiLaiKhiMangVe"/>. Không có lỗi mạng ⇒ giữ nguyên hẹn; không bao giờ đẩy hẹn ra xa.
    /// </summary>
    public static DateTimeOffset HenKhiMangVe(DateTimeOffset hen, DateTimeOffset bayGio, DateTimeOffset? loiMangLuc, bool loiKhiTai)
    {
        if (loiMangLuc is not { } l) return hen;
        var som = bayGio + ChoMangOn;
        if (loiKhiTai && l + GianTaiLaiKhiMangVe > som) som = l + GianTaiLaiKhiMangVe;
        return som < hen ? som : hen;
    }

    /// <summary>#854: đọc manifest hỏng vì mạng lần thứ <paramref name="lan"/> liên tiếp ⇒ thử lại sau 1, 2, 4, 8 rồi 15 phút (trần <paramref name="tran"/>) —
    /// mạng về mà Windows không báo đổi địa chỉ (router mất Internet rồi có lại) cũng chỉ chậm vài phút. Một GET nhỏ, không tốn băng thông.</summary>
    public static TimeSpan ThuLaiKhiLoiMang(int lan, TimeSpan tran)
    {
        var phut = lan <= 1 ? 1 : lan >= 5 ? 16 : 1 << (lan - 1);
        var t = TimeSpan.FromMinutes(phut);
        return t < tran ? t : tran;
    }

    /// <summary>#854: lỗi này là do mạng (mất mạng, DNS, kết nối đứt, hết giờ chờ) — để biết mạng về thì nên kiểm lại sớm.</summary>
    /// Máy chủ trả mã lỗi HTTP (503, 404…) KHÔNG phải lỗi mạng (thử lại dày chỉ dồn tải lên máy chủ đang lỗi); IOException của đĩa (đầy, tệp bị khoá)
    /// cũng không — chỉ IOException của luồng HTTP (HttpIOException / bọc SocketException).
    public static bool LaLoiMang(Exception e) => e switch
    {
        HttpRequestException { StatusCode: not null } => false,
        HttpRequestException or System.Net.Sockets.SocketException or HttpIOException or TimeoutException => true,
        OperationCanceledException => true,                       // hết giờ CancelAfter / HttpClient (dừng dịch vụ đã lọc ở nơi gọi)
        _ => e.InnerException is { } i && LaLoiMang(i),
    };
    /// <summary>
    /// Có nên tải bản này không. Chỉ nhận: bản MỚI HƠN bản đang chạy, URL https thuộc máy chủ AiiGrow (cùng host với <paramref name="server"/>)
    /// sha256 đủ 64 ký tự hex. → null nếu nên tải, còn lại là lý do bỏ qua.
    /// </summary>
    public static string? KiemManifest(BanMoi? m, string server, Version hienTai)
    {
        if (m == null) return "không có manifest";
        var moi = CapNhat.DocBan(m.Version);
        if (moi == null) return "số bản không hợp lệ";
        if (moi <= hienTai) return "đã là bản mới nhất";
        if (!Uri.TryCreate(m.Url, UriKind.Absolute, out var u) || u.Scheme != Uri.UriSchemeHttps) return "URL không phải https";
        var host = Uri.TryCreate(server, UriKind.Absolute, out var s) ? s.Host : "";
        var hopLe = host.Length > 0 && u.Host.Equals(host, StringComparison.OrdinalIgnoreCase);
        if (!hopLe) return "URL không thuộc máy chủ AiiGrow";
        if (!LaSha256(m.Sha256)) return "sha256 không hợp lệ";
        return null;
    }

    public static bool LaSha256(string? s) => s is { Length: 64 } && s.All(Uri.IsHexDigit);

    /// <summary>Tệp tải về khớp sha256 của manifest (không phân biệt hoa/thường).</summary>
    public static bool KhopSha256(string tep, string sha256)
    {
        if (!LaSha256(sha256) || !File.Exists(tep)) return false;
        using var f = File.OpenRead(tep);
        var h = Convert.ToHexString(SHA256.HashData(f));
        return h.Equals(sha256, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>Khay có nên báo «đã cập nhật lên bản X» không (#639): khay đang chạy bản mới hơn bản đã báo ở HKCU, hoặc bộ cài vừa ghi bản này mà chưa báo. Trả số bản cần báo.</summary>
    public static string? CanBaoDaCapNhat(string? dangChay, string? daThay, string? vuaCapNhat, string? daBao)
    {
        var cur = CapNhat.DocBan(dangChay);
        if (cur == null) return null;
        var truoc = CapNhat.DocBan(daThay);
        if (truoc != null && cur > truoc) return cur.ToString(3);
        var vua = CapNhat.DocBan(vuaCapNhat);
        if (vua != null && vua == cur && CapNhat.DocBan(daBao) != vua) return vua.ToString(3);
        return null;
    }

    /// <summary>Bản đang chạy của tiến trình (AssemblyVersion ba phần).</summary>
    public static Version BanHienTai() =>
        CapNhat.DocBan(typeof(TuCapNhat).Assembly.GetName().Version?.ToString(3)) ?? new Version(0, 0, 0);
}
