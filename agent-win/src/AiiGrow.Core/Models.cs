using System.Text.Json;
using System.Text.Json.Serialization;

namespace AiiGrow.Core;

/// <summary>Cấu hình JSON dùng chung (camelCase, chịu được chú thích và dấu phẩy thừa).</summary>
public static class Json
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };
}

/// <summary>Cho phép id là chuỗi hoặc số trong JSON của máy chủ.</summary>
public sealed class FlexStringConverter : JsonConverter<string>
{
    public override string? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        switch (reader.TokenType)
        {
            case JsonTokenType.String: return reader.GetString();
            case JsonTokenType.Number: return reader.GetInt64().ToString();
            case JsonTokenType.Null: return null;
            default: throw new JsonException("id phải là chuỗi hoặc số");
        }
    }

    public override void Write(Utf8JsonWriter writer, string value, JsonSerializerOptions options)
        => writer.WriteStringValue(value);
}

public static class Modes
{
    public const string Khoa = "khoa";
    public const string Hoc = "hoc";
    public const string TuDo = "tu_do";
}

public static class LockReasons
{
    public const string Khoa = "khoa";
    public const string Ngu = "ngu";
    public const string HetGio = "het_gio";
    /// <summary>Màn chặn giải trí: hết sao để mở phiên chơi.</summary>
    public const string HetDiem = "het_diem";
    /// <summary>Màn chặn giải trí: app chưa được Ba Mẹ phân loại nên chưa cho mở.</summary>
    public const string ChuaPhanLoai = "chua_phan_loai";
    /// <summary>06/11 (L13): máy chưa có ai đăng nhập ⇒ màn «Ai đang dùng máy?» (chọn tên + PIN). Không đếm ngược, không ngắt phiên Windows.</summary>
    public const string ChonTen = "chon_ten";
    /// <summary>#337: máy chung, bé vào lúc mất mạng mà máy chưa có luật của bé đó (<see cref="LuatTheoBe"/>) ⇒ khoá tới khi có mạng / Ba Mẹ nhập mã.
    /// Không đếm ngược, không ngắt phiên Windows (bé khác còn «Đổi người» được).</summary>
    public const string CanMang = "can_mang";
}

/// <summary>Policy do máy chủ tính sẵn (PLAN.md mục 3). Tác tử chỉ áp và nhớ bản cuối.</summary>
public sealed class Policy
{
    public DateTimeOffset? ServerTime { get; set; }
    /// <summary>#703: múi giờ gia đình (IANA, vd «Asia/Ho_Chi_Minh») — máy chủ chốt «hôm nay» theo múi này; tác tử ghi ngày dùng theo cùng múi.</summary>
    public string? Tz { get; set; }
    /// <summary>#703: độ lệch (phút) của múi gia đình so với UTC lúc máy chủ trả — dùng khi máy không tra được tên múi (InvariantGlobalization không có dữ liệu IANA).</summary>
    public int? TzPhut { get; set; }
    /// <summary>#978: hạn khoá hiện tại (`khoaHetLuc` của policy — gốc phản hồi dong-bo, hoặc trong `windows` nếu máy chủ gửi ở đó); null = khoá không hạn
    /// (khi <see cref="BietHanKhoa"/>). <see cref="PolicyParser.TuDongBo"/> gắn vào — chỉ để màn khoá ghi «Khoá tới HH:MM», không đổi luật khoá.</summary>
    [JsonIgnore] public DateTimeOffset? KhoaHetLuc { get; set; }
    /// <summary>#978: phản hồi có trường `khoaHetLuc` (kể cả null). false = máy chủ cũ / gói luật không mang ⇒ màn khoá không ghi hạn.</summary>
    [JsonIgnore] public bool BietHanKhoa { get; set; }
    public string ChildName { get; set; } = "";
    public string Mode { get; set; } = Modes.TuDo;
    public bool Locked { get; set; }
    public string? LockReason { get; set; }
    public List<string> AllowedApps { get; set; } = new();
    public List<string> LearningApps { get; set; } = new();
    /// <summary>#1482: tệp .exe con tải về mà Ba Mẹ đã đồng ý — chỉ mở đúng tệp có SHA-256 này. Máy chủ cũ không gửi ⇒ rỗng (bộ cài vẫn bị chặn như trước).</summary>
    public List<BoCaiChoPhep> BoCai { get; set; } = new();
    /// <summary>#1506: trang Ba Mẹ đã cho «cài app từ trang này» (<see cref="DongYMotLan"/>).</summary>
    public List<TrangCaiChoPhep> TrangCai { get; set; } = new();
    public int? MinutesLeft { get; set; }
    public DateTimeOffset? GrantEndsAt { get; set; }
    public int NextCheckSec { get; set; } = 30;
    public bool CanExchangePoints { get; set; }
    /// <summary>AiiGrow: bí mật mã mở offline (MaOffline.cs) — máy chủ cấp qua dong-bo.windows khi còn mạng; agent lưu để tự kiểm mã lúc mất mạng.</summary>
    public string? MaOfflineBiMat { get; set; }
    /// <summary>AiiGrow: chế độ Ba Mẹ chọn trên app (dong-bo.windows.cheDo) — «giam-sat» | «chan»; null = Ba Mẹ chưa chọn (giữ chế độ cục bộ).
    /// Có giá trị thì THẮNG <see cref="AgentConfig.CheDo"/> (xem <see cref="CheDoHieuLuc"/>). Đang có lệnh gỡ ⇒ máy chủ luôn gửi giam-sat.</summary>
    public string? CheDo { get; set; }
    /// <summary>AiiGrow 0.2.4: phiên chơi bằng sao đang chạy (dong-bo.windows.playSessionId) — chỉ có khi agent đang cho chạy app chơi.
    /// Dùng khi MẤT MẠNG (BRD 6.7, <see cref="PhienOffline"/>): đếm phút chơi, vượt <see cref="PlayOfflineMinutes"/> ⇒ tự bỏ app chơi.</summary>
    [JsonConverter(typeof(FlexStringConverter))]
    public string? PlaySessionId { get; set; }
    /// <summary>Mục của phiên, chữ thường: tên .exe, hoặc tên miền khi <see cref="PlayWeb"/>.</summary>
    public string? PlayApp { get; set; }
    /// <summary>Phiên web ⇒ app chơi là trình duyệt (<see cref="PhienOffline.TrinhDuyet"/>).</summary>
    public bool PlayWeb { get; set; }
    /// <summary>Số phút tối đa được chơi tiếp khi mất mạng (máy chủ tính từ phút còn lại của phiên, số dư, phút thưởng, giá phiên).</summary>
    public double? PlayOfflineMinutes { get; set; }
    /// <summary>0.2.6: app / trang Giải trí Ba Mẹ đã xếp (chữ thường: .exe hoặc tên miền) — Grow cho Con chọn khi bấm «Chơi bằng sao» (máy chủ: windows.playChoices).</summary>
    public List<string> PlayChoices { get; set; } = new();
    /// <summary>Mọi app «Tính phút» Ba Mẹ đã cho; máy chủ chỉ gửi khi <see cref="PlayChoices"/> không chứa hết (dong-bo.windows.appDaCho).</summary>
    public List<string> AppDaCho { get; set; } = new();
    /// <summary>25/10: app Ba Mẹ đặt «Chặn» kèm định danh thật của máy này (dong-bo.windows.blockedApps — ChanAppThat.cs). Áp khi «chan», mọi mode.</summary>
    public List<AppBiChan> BlockedApps { get; set; } = new();
    /// <summary>Số dư sao Con thấy (dong-bo.windows.sao) — 15/11: ÂM khi đang nợ Ba Mẹ; null = máy chủ cũ / máy chung chưa chọn bé.</summary>
    public int? Sao { get; set; }
    // ---- 15/11 sổ sao (#263–#266): 1 sao = 1 phút app / web «Tính phút». Máy chủ gửi phút còn chơi ở `quyConPhut` (= sao tiêu được, tên trường giữ
    //      cho agent cũ); agent đếm lùi TẠI MÁY khi app «Tính phút» ở tiền cảnh, kể cả lúc mất mạng (QuyTaiCho.cs). Không còn quỹ ngày / giờ ngủ / ngoại lệ.
    /// <summary>Phút «Tính phút» còn chơi lúc máy chủ tính = sao tiêu được (0 = hết sao); null = máy chủ cũ / máy chung chưa chọn bé.</summary>
    public double? QuyConPhut { get; set; }
    /// <summary>App «Tính phút» đang được thả nhờ còn sao (đã trong AllowedApps, chữ thường .exe) — ở tiền cảnh thì trừ sao.</summary>
    public List<string> AppTinhGio { get; set; } = new();
    /// <summary>15/11: khối `sao` ở GỐC phản hồi dong-bo (số dư, nợ, phút còn, hết sao) — <see cref="PolicyParser.TuDongBo"/> gắn vào. null = máy chủ cũ.</summary>
    [JsonIgnore] public SoSaoMay? SoSao { get; set; }
    /// <summary>15/11 (#262): chế độ app &amp; web của Con ở gốc phản hồi dong-bo — «theo_danh_sach» | «mo_het»; null = máy chủ cũ (xem <see cref="MoHet"/>).</summary>
    [JsonIgnore] public string? CheDoCon { get; set; }
    /// <summary>11/11 (dong-bo.windows.moHet): Con ở «Mở hết» ⇒ HostsWorker gỡ dòng chặn 0.0.0.0 / :: trong tệp hosts do phần mềm khác đặt.</summary>
    public bool MoHet { get; set; }
    /// <summary>16/11 (#302, dong-bo.windows.gioiHan): giới hạn tối đa mỗi ngày + mỗi lượt rồi nghỉ. <see cref="QuyConPhut"/> ĐÃ kẹp theo giới hạn
    /// (máy chủ tính) nên khoá app «Tính phút» như hết sao; khối này chỉ cho chữ màn khoá. null = máy chủ cũ / không có giới hạn.</summary>
    public GioiHanMay? GioiHan { get; set; }

    /// <summary>Bản sao nông (QuyTaiCho thay danh sách mới ở bản sao, không sửa Policy đang giữ).</summary>
    public Policy SaoNong() => (Policy)MemberwiseClone();
}

/// <summary>16/11 (#302): khối `gioiHan` (docs/API.md «Giới hạn giờ chơi 16/11»). LyDoKhoa: «het_gio_ngay» | «dang_nghi» | null.</summary>
public sealed class GioiHanMay
{
    public const string HetGioNgay = "het_gio_ngay", DangNghi = "dang_nghi";
    public bool ApDung { get; set; }
    public string? LyDoKhoa { get; set; }
    /// <summary>Hết nghỉ lúc (ISO, UTC) — máy chủ đặt nextCheckSec tới mốc này.</summary>
    public string? NghiDen { get; set; }
    /// <summary>«HH:MM» giờ gia đình của <see cref="NghiDen"/>.</summary>
    public string? NghiDenGio { get; set; }
    public double? NgayPhut { get; set; }
    public double? ConNgay { get; set; }
    public double? LuotPhut { get; set; }
    public double? ConLuot { get; set; }
    /// <summary>Phút chơi được tối đa theo giới hạn (null = không giới hạn).</summary>
    public double? PhutToiDa { get; set; }
    /// <summary>Câu sẵn: «Nghỉ một chút · chơi tiếp lúc 16:30» · «Hôm nay đã chơi đủ 60 phút — mai chơi tiếp nhé» · «Còn 25 phút hôm nay».</summary>
    public string? Cau { get; set; }

    /// <summary>Lượt (không phải ngày) là giới hạn chặn trước: còn lượt &lt; còn ngày. #903: hai giới hạn BẰNG NHAU ⇒ giới hạn NGÀY (khớp máy chủ
    /// `theoLuot = conLuot &lt; conNgay`, hết cùng lúc ⇒ het_gio_ngay; server/lib/quy-doi-sao.ts, gioi-han-choi.ts) — khay không còn đoán «đang nghỉ».</summary>
    public bool LuotChanTruoc => LuotPhut is double lp && lp > 0 && ConLuot is double cl && cl < (ConNgay ?? double.MaxValue);

    /// <summary>Phút đếm TẠI MÁY vừa chạm 0 mà giới hạn chặn trước số sao (máy chủ chưa kịp tính lý do ở lượt đồng bộ sau) ⇒ đoán lý do:
    /// lượt chặn trước ⇒ đang nghỉ tới <paramref name="hetLuc"/> + phút lượt (hetLuc = lúc hết, người gọi CHỐT MỘT LẦN — không truyền «bây giờ» mỗi
    /// lần dựng trạng thái, kẻo giờ chơi tiếp trôi mãi); ngày chặn trước ⇒ hết giờ hôm nay. → (lyDo, giờ nghỉ «HH:mm» giờ máy, câu) hoặc null.</summary>
    public (string LyDo, string? Gio, string? Cau)? DoanKhiHet(DateTimeOffset hetLuc)
    {
        if (!ApDung) return null;
        if (LuotChanTruoc)
            return (DangNghi, hetLuc.AddMinutes(LuotPhut!.Value).ToLocalTime().ToString("HH:mm"), null);
        if (ConNgay is not null) return (HetGioNgay, null, NgayPhut is double np ? $"Hôm nay đã chơi đủ {Math.Round(np)} phút — mai chơi tiếp nhé" : null);
        return null;
    }
}

/// <summary>Khối `sao` của dong-bo (docs/API.md «Sổ sao 15/11»): `sao` âm khi nợ, `no` ≥ 0, `phutCon` = sao tiêu được.
/// 16/11 (#302): `phutCon` / `hetSao` đã kẹp theo giới hạn ngày / lượt; <see cref="SaoTieuDuoc"/> = số sao thật (null = máy chủ cũ).</summary>
public sealed class SoSaoMay
{
    public double? SaoTieuDuoc { get; set; }
    public int Sao { get; set; }
    public int No { get; set; }
    public double PhutCon { get; set; }
    public bool HetSao { get; set; }
    /// <summary>#903: bộ số `sao.so` của máy chủ (một nguồn: sao khả dụng, phút chơi được, lý do, câu dựng sẵn) — null = máy chủ cũ (<see cref="BoSoSao.TuTruongCu"/>).</summary>
    [JsonIgnore] public BoSo? So { get; set; }
    public bool CanhBaoNo { get; set; }
    /// <summary>#699: phút «Tính phút» đã trừ sao HÔM NAY trên mọi máy của Con (cả web), giờ gia đình — số khay hiện ở «Hôm nay đã chơi N phút · −N sao».
    /// null = máy chủ cũ (khay đếm tại máy như trước).</summary>
    public int? PhutChoiHomNay { get; set; }
    /// <summary>#810: từng mục ĐÃ TRỪ SAO hôm nay theo sổ máy chủ (mọi máy của Con, cả web) — <see cref="DungApp.Phut"/> = số sao trừ (= phút đã chơi).
    /// Cùng tên + số với «Đã dùng gì» của Ba Mẹ; tổng = <see cref="PhutChoiHomNay"/>. null = máy chủ cũ (khay đếm tại máy như trước).</summary>
    public List<DungApp>? AppHomNay { get; set; }
}

/// <summary>Số giây Con đã chơi app «Tính phút» tại máy kể từ Policy nhận lúc <see cref="PolicyAt"/> (lưu để dịch vụ khởi động lại vẫn trừ đúng sao).
/// 15/11 (PR #277): máy chung đếm THEO BÉ — <see cref="Giay"/> là của bé mà Policy đang giữ (<see cref="PolicyBe"/>), bé khác vào lúc mất mạng
/// đếm riêng ở <see cref="GiayBe"/>; phút mở bằng mã chưa báo máy chủ theo bé ở <see cref="BoiMa"/> (khoá rỗng = không rõ bé).</summary>
public sealed class QuyDaDem
{
    public DateTimeOffset PolicyAt { get; set; }
    public double Giay { get; set; }
    public string? PolicyBe { get; set; }
    public Dictionary<string, double> GiayBe { get; set; } = new();
    public Dictionary<string, double> BoiMa { get; set; } = new();
    /// <summary>Giây mở bằng mã HÔM NAY theo bé (ngày <see cref="BoiMaNgay"/>, giờ máy) — «Hôm nay đã chơi N phút · −N sao» không tính phần không trừ sao.</summary>
    public Dictionary<string, double> BoiMaHomNay { get; set; } = new();
    public DateTime BoiMaNgay { get; set; }
}

/// <param name="Con">15/11 (#267): id bé của dòng (máy chung) — máy chủ ghi phút cho đúng bé; null = không biết (máy chủ coi là bé đang dùng).</param>
/// <param name="CuoiLuc">#433 A3: mốc CUỐI khung giờ chơi của phần phút tăng (giờ máy, lần cuối app được tính dùng) — máy chủ dùng để phân biệt báo TRỄ với báo TRÙNG
/// (cửa sổ chống trừ đôi là (CuoiLuc − phút, CuoiLuc]). Null = không biết (máy chủ cũ / dòng cũ: cửa sổ tính từ lúc nhận).</param>
public sealed record UsageEntry(string Day, string AppId, string AppName, int Minutes, string? Con = null, DateTimeOffset? CuoiLuc = null);

/// <summary>Trạng thái bảo vệ do tác tử gửi kèm mỗi lần sync (máy chủ lưu JSON này).</summary>
public sealed class AgentStatus
{
    public string Agent { get; set; } = "windows";
    /// <summary>Bản agent đang chạy (AssemblyVersion, Directory.Build.props) — máy chủ hiện ở app Ba Mẹ (server/lib/ban-agent.ts › banMayBao).</summary>
    public string Version { get; set; } = TuCapNhat.BanHienTai().ToString(3);
    public string Mode { get; set; } = Modes.TuDo;
    public bool AppLockerApplied { get; set; }
    public bool TrayAlive { get; set; }
    public bool ChildSessionActive { get; set; }
    public bool Offline { get; set; }
    /// <summary>AiiGrow: chế độ THẬT SỰ đang áp trên máy («giam-sat» | «chan») — máy chủ hiển thị đúng sự thật cho Ba Mẹ.</summary>
    public string CheDo { get; set; } = CheDoAgent.GiamSat;
    /// <summary>AiiGrow: token bị từ chối lâu ⇒ đã thôi chặn (fail-open). Máy chủ thường không nhận được trường này (token sai) — để ghi log.</summary>
    public bool MoCoi { get; set; }
    /// <summary>AiiGrow: các «quyền bảo vệ» agent đang có (true) / còn thiếu (false) — máy chủ tính «Mức bảo vệ» trên app Ba Mẹ từ đây (server/lib/gia-dinh.ts › chiTietBaoVe).
    /// Khoá: dichVu (dịch vụ chạy — luôn true khi đang gửi), khay (khay chạy khi Con đang đăng nhập), chanThat (Ba Mẹ/ cấu hình đã bật «chan»),
    /// appLocker (luật AppLocker đã áp — chỉ báo khi cần: chế độ chặn + mode «hoc»). Thiếu khoá = không áp dụng.</summary>
    public Dictionary<string, bool> Quyen { get; set; } = new();
    /// <summary>AiiGrow: người trước màn hình đang dùng tài khoản Windows KHÁC tài khoản Con (lúc đó không chặn, không đếm giờ).</summary>
    public bool PhienKhac { get; set; }
    /// <summary>AiiGrow 0.2.4: số giây Con chơi THẬT phiên <see cref="PlaySessionId"/> (app chơi — trình duyệt nếu phiên web — ở nền trước,
    /// màn hình mở; <see cref="TienCanhChoi"/>) kể từ lần đồng bộ thành công trước, đếm bằng đồng hồ đơn điệu. Máy chủ tính đúng chừng đó
    /// (server/lib/phien-windows.ts); 0 ⇒ tạm dừng. LUÔN gửi (kể cả 0) — vắng trường nghĩa là agent cũ (0.2.0–0.2.3).</summary>
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public double PlaySeconds { get; set; }
    /// <summary>Phiên mà <see cref="PlaySeconds"/> thuộc về (Policy.PlaySessionId đang giữ); null = Policy không có phiên.</summary>
    public string? PlaySessionId { get; set; }
    /// <summary>0.2.6 (BUG-005): ghi chú bảo vệ cho Ba Mẹ — vd «Win Home: chặn bằng cách đóng app». null = không có gì đặc biệt.</summary>
    public string? GhiChuBaoVe { get; set; }
    /// <summary>#1413: vừa cài xong, con CHƯA đăng nhập Windows lần nào ⇒ máy chủ hiện «Đã cài, chờ con đăng nhập» thay vì «chưa được bảo vệ».</summary>
    public bool ChoCon { get; set; }
    /// <summary>#1413: chưa kết luận được về khay (<see cref="KhayCon.ChuaRo"/>, hoặc con không ngồi máy: đăng xuất, màn đăng nhập sau khi khởi động lại) — máy chủ đang ghi thiếu khay thì giữ nguyên.</summary>
    public bool KhayChuaRo { get; set; }
    /// <summary>#860: tên hiển thị các tài khoản quản trị (Administrators) chưa có mật khẩu — bé vào thẳng / bấm «Có» ở UAC là vượt mọi lớp chặn.
    /// [] = đã ổn; null (không gửi) = dịch vụ chưa kiểm xong lượt đầu.</summary>
    public List<string>? QuanTriTrong { get; set; }
    /// <summary>#1406: bộ gõ tiếng Việt trong tài khoản con ở lần đăng nhập gần nhất (<see cref="KetQuaBoGo"/>); null = chưa biết ⇒ không gửi.</summary>
    public string? BoGo { get; set; }
}

/// <summary>Tính <see cref="AgentStatus.Quyen"/> từ trạng thái thật (thuần, test được).</summary>
public static class QuyenBaoVe
{
    /// <param name="phienKhac">Màn hình đang ở tài khoản Windows khác tài khoản Con ⇒ thêm khoá phienCon=false (máy chủ: «Máy đang dùng tài khoản khác»).</param>
    public static Dictionary<string, bool> Tinh(string cheDo, bool moCoi, string mode, bool appLockerApplied, bool trayAlive, bool childSessionActive, bool phienKhac = false, bool appLockerKhaDung = true)
    {
        bool chan = CheDoHieuLuc.LaChan(cheDo) && !moCoi;
        var q = new Dictionary<string, bool>
        {
            ["dichVu"] = true,
            // Khay chỉ chạy khi Con đang đăng nhập — Con chưa đăng nhập thì không tính là thiếu.
            ["khay"] = trayAlive || !childSessionActive,
            ["chanThat"] = chan,
        };
        // Win Home không có AppLocker: chặn bằng cách đóng app là cách bình thường của máy đó, không tính là «thiếu quyền» (BUG-005)
        if (chan && mode == Modes.Hoc && appLockerKhaDung) q["appLocker"] = appLockerApplied;
        if (phienKhac) q["phienCon"] = false;
        return q;
    }
}

public sealed class PairResult
{
    [JsonConverter(typeof(FlexStringConverter))]
    public string DeviceId { get; set; } = "";
    public string Token { get; set; } = "";
    public string ChildName { get; set; } = "";
    public string? Server { get; set; }
    /// <summary>AiiGrow (thêm): máy dùng chung (Con chọn hồ sơ + PIN). null = máy chủ không trả ⇒ KHÔNG coi là máy riêng.</summary>
    public bool? DungChung { get; set; }
}

public sealed class RequestResult
{
    [JsonConverter(typeof(FlexStringConverter))]
    public string Id { get; set; } = "";
    public string Status { get; set; } = "";
    /// <summary>Máy chủ cũ chỉ trả «trang_thai» (không «status») cho POST yeu-cau.</summary>
    [JsonPropertyName("trang_thai")] public string TrangThai { get; set; } = "";
    [JsonIgnore] public string KetQua => Status.Length > 0 ? Status : TrangThai;
}

/// <summary>#1506: trả lời POST app-da-cai.</summary>
public sealed class KetQuaAppDaCai
{
    public bool Them { get; set; }
    public string? LyDo { get; set; }
}

public sealed class RequestStatus
{
    public string Status { get; set; } = "";
    public DateTimeOffset? GrantEndsAt { get; set; }
    /// <summary>15/11 (#258, GET yeu-cau/:id): lời xin app / web — cho | da_them | mo_tam | chua_them | het_han | huy; null = lời xin khác / máy chủ cũ.</summary>
    public string? KetQua { get; set; }
    /// <summary>tinh_phut | khong_tinh_phut (khi da_them).</summary>
    public string? Nhom { get; set; }
    public string? TenNguoiDuyet { get; set; }
    public string? LoiNhan { get; set; }
    public DateTimeOffset? Luc { get; set; }
    /// <summary>Ba Mẹ cho mở tạm (ketQua mo_tam): tới lúc nào, bao nhiêu phút.</summary>
    public MoTamYc? MoTam { get; set; }
}

public sealed class MoTamYc
{
    public DateTimeOffset? Den { get; set; }
    public int Phut { get; set; }
}

/// <summary>Kết quả xét trước «Dùng sao để chơi?» (POST phien/xet). KHÔNG mang số sao/số dư sang khay — chỉ "được / không" + câu nhắc.</summary>
public sealed class PlayCheck
{
    public bool Duoc { get; set; }
    public string? LyDo { get; set; }
    /// <summary>Câu hiển thị cho con (do máy chủ soạn).</summary>
    public string? Cau { get; set; }
    /// <summary>Số phút tối đa mở được lúc này (phien/xet.phutToiDa) — Grow hiện «≈ X phút chơi». Số sao KHÔNG sang khay.
    /// Số THỰC: máy chủ cộng phút thưởng (real) nên có thể lẻ (22.5) — int? thì đọc JSON lỗi ⇒ cả «Dùng sao để chơi» hỏng (review #75).
    /// Hiển thị bằng <see cref="PhutHienThi"/>.</summary>
    public double? PhutToiDa { get; set; }
    /// <summary>Số phút làm tròn xuống để hiện cho Con (không hứa hơn máy chủ cho).</summary>
    public int? PhutHienThi => PhutToiDa is { } p ? (int)Math.Floor(p) : null;
}

/// <summary>Kết quả mở phiên chơi (POST phien/mo).</summary>
public sealed class PlayOpen
{
    [JsonConverter(typeof(FlexStringConverter))]
    public string? Id { get; set; }
    public string TrangThai { get; set; } = "";
    public int? ConPhut { get; set; }
}

/// <summary>Chế độ chạy agent trên máy con. Mặc định GIÁM SÁT để phụ huynh tự thử mà không bị khoá nhầm máy.</summary>
public static class CheDoAgent
{
    /// <summary>Chỉ ghi log việc SẼ chặn/khoá, không áp thật (mặc định).</summary>
    public const string GiamSat = "giam-sat";
    /// <summary>Áp thật: AppLocker + đóng app ngoài danh sách + khoá ngoài giờ.</summary>
    public const string Chan = "chan";
}

public sealed class AgentConfig
{
    public string Server { get; set; } = "";
    public string DeviceId { get; set; } = "";
    public string Token { get; set; } = "";
    public string ChildName { get; set; } = "";
    /// <summary>Tên tài khoản Windows của con (không kèm tên máy).</summary>
    public string ChildUser { get; set; } = "";
    public string ChildSid { get; set; } = "";
    public string? LastPolicyJson { get; set; }
    public DateTimeOffset? LastPolicyAt { get; set; }
    /// <summary>AiiGrow (thêm): máy dùng chung (Con chọn hồ sơ + PIN khi vào). null = chưa biết (không coi là máy riêng).</summary>
    public bool? DungChung { get; set; }
    /// <summary>AiiGrow (thêm): chế độ chạy của agent trên máy con.
    /// <see cref="CheDoAgent.GiamSat"/> (mặc định) = chỉ GHI LOG việc SẼ chặn/khoá, KHÔNG áp AppLocker, KHÔNG đóng app, KHÔNG ngắt phiên — để phụ huynh thử an toàn.
    /// <see cref="CheDoAgent.Chan"/> = áp thật (AppLocker + đóng app ngoài danh sách + khoá ngoài giờ).</summary>
    public string CheDo { get; set; } = CheDoAgent.GiamSat;
    /// <summary>AiiGrow (thêm): hàng đợi sự kiện gửi bù khi mất mạng.</summary>
    public OfflineQueue Queue { get; set; } = new();
    /// <summary>AiiGrow (thêm): bí mật mã mở offline, lưu lại từ Policy để còn dùng khi mất mạng (xem <see cref="Policy.MaOfflineBiMat"/>).</summary>
    public string? MaOfflineBiMat { get; set; }
    /// <summary>AiiGrow (thêm): trạng thái «mở tạm bằng mã offline» (hạn mở, mã đã dùng, lượt sai) — lưu để dịch vụ khởi động lại vẫn giữ.</summary>
    public MoTamOffline MoTamOffline { get; set; } = new();
    /// <summary>AiiGrow (thêm): lần ĐẦU máy chủ từ chối token (401 token_sai) trong chuỗi liên tục; null = đang ổn. Quá <see cref="MoCoi.Nguong"/> ⇒ fail-open.</summary>
    public DateTimeOffset? TuChoiTu { get; set; }
    /// <summary>AiiGrow (thêm): lần CUỐI đồng bộ thành công với máy chủ (ghi mốc ~1 giờ/lần). Không liên lạc được quá
    /// <see cref="MoCoi.NguongLienLac"/> (14 ngày, mọi loại lỗi) ⇒ fail-open dài hạn: về giám sát, gỡ luật. Đặt lúc cài, cập nhật mỗi lần sync được.</summary>
    public DateTimeOffset? LienLacCuoi { get; set; }
    /// <summary>AiiGrow (thêm): thời gian dịch vụ CHẠY kể từ lần liên lạc cuối, cộng dồn theo đồng hồ đơn điệu (Environment.TickCount64, có trần mỗi vòng).
    /// Fail-open 14 ngày cần cả mốc này lẫn <see cref="LienLacCuoi"/> — chỉnh giờ máy tới trước không mở được chặn. Về 0 mỗi lần đồng bộ được.</summary>
    public double MatLienLacChayGiay { get; set; }
    /// <summary>AiiGrow (thêm): các tài khoản Windows đã bị HẠ quyền lúc cài (để TRẢ LẠI khi gỡ — không để «dính» mất quyền admin).</summary>
    public List<QuyenDaHa> DaHaQuyen { get; set; } = new();
    /// <summary>AiiGrow 0.2.4: phút chơi khi mất mạng chưa gửi bù (<see cref="PhienOffline"/>) — lưu để dịch vụ khởi động lại vẫn giữ (vẫn chặn app
    /// chơi đã vượt ngưỡng, vẫn gửi bù khi có mạng lại). null = không có gì.</summary>
    public PhienOffline? PhienOffline { get; set; }
    /// <summary>#337: đoạn chơi offline của bé KHÁC (máy chung đổi bé lúc mất mạng) chờ gửi bù (<see cref="PhienOffline.DoiBe"/>).</summary>
    public List<PhienOffline> PhienOfflineCho { get; set; } = new();
    /// <summary>AiiGrow 0.2.4 (review PR #59, P2-5): số giây đã chơi phiên <see cref="Policy.PlaySessionId"/> tại máy kể từ khi nhận Policy đang
    /// giữ — về 0 khi có Policy mới. Ngưỡng đoạn offline mới = PlayOfflineMinutes − chừng này.</summary>
    public DaChoiTheoPolicy? DaChoi { get; set; }
    /// <summary>25/10: bam danh sách app thật đã gửi được + yêu cầu «Làm mới» đã xử lý (DanhSachApp.cs, DanhSachAppWorker).</summary>
    public DanhSachAppDaGui? DanhSachApp { get; set; }
    /// <summary>25/10: DNS gia đình trình cài đã đặt (IP resolver + mẫu DoH + DNS cũ của card) — gỡ cài trả lại (DnsGiaDinh.cs). null = chưa đặt.</summary>
    public DnsGiaDinhDaDat? DnsGiaDinh { get; set; }
    /// <summary>05/11 (L11): lời xin Con gửi lúc mất mạng — có mạng (đồng bộ được) dịch vụ tự gửi (<see cref="HangXinCho"/>).</summary>
    public HangXinCho XinCho { get; set; } = new();
    /// <summary>#684: lời xin chờ mạng đã bị bỏ (chưa tới Ba Mẹ) — khay báo Con.</summary>
    public XinBoDs XinBo { get; set; } = new();
    /// <summary>05/11: giây đã chơi app tính giờ từ Policy cuối (QuyTaiCho) — mất mạng + khởi động lại vẫn trừ đúng quỹ.</summary>
    public QuyDaDem? QuyDem { get; set; }
    /// <summary>06/11 (L13): ai đang dùng máy — bé (chọn tên + PIN) / Ba Mẹ (mã mở máy) / chưa ai (màn chọn tên). Thiếu (cấu hình cũ) ⇒ chưa ai.</summary>
    public DangNhapMay DangNhap { get; set; } = new();
    /// <summary>#337: luật của TỪNG bé máy chung (ho-so?offline=1 › con[].offline) — đổi bé lúc mất mạng dùng đúng luật bé đó (<see cref="LuatTheoBe"/>).</summary>
    public Dictionary<string, GoiLuatBe> GoiLuatBe { get; set; } = new();
    /// <summary>#690: nhóm muc cùng app đã gộp theo lần quét app gần nhất (muc đầu = muc máy chủ biết — <see cref="DanhSachApp.NhomMuc"/>).
    /// Lưu để dịch vụ khởi động lại áp bí danh ngay, không chờ lượt quét đầu (40 giây – 3 phút). null = chưa quét.</summary>
    public List<List<string>>? NhomMucApp { get; set; }
    /// <summary>#693: tên exe của app đã cài ở chỗ không phải Desktop / Downloads… (<see cref="DanhSachApp.TenExeDaCai"/>) — lưu như <see cref="NhomMucApp"/>.</summary>
    public List<string>? TenExeDaCai { get; set; }
    /// <summary>#727: thư mục cài của app đã quét (<see cref="DanhSachApp.ThuMucDaCai"/>) — Cho phép theo tên chỉ nhận exe ở đây / Program Files / WindowsApps.</summary>
    public List<string>? ThuMucDaCai { get; set; }
    /// <summary>#727: «tên.exe|thư mục cài» (<see cref="DanhSachApp.TenThuMuc"/>) cho luật AppLocker theo thư mục từng app.</summary>
    public List<string>? ThuMucTheoTen { get; set; }
    /// <summary>#695: gói Store cài ngoài «Program Files\WindowsApps» ([muc gói, thư mục cài, exe…] — <see cref="DanhSachApp.NhomGoiNgoai"/>), lưu như <see cref="NhomMucApp"/>.</summary>
    public List<List<string>>? GoiNgoaiApp { get; set; }
    /// <summary>#1015: exe phụ AppLocker đã chặn khi app được phép đang chạy (<see cref="ExePhuAppLocker"/>) — ngoại lệ chữ ký số / băm của luật «Chỉ app học».</summary>
    public List<ExePhuMuc>? ExePhu { get; set; }
    /// <summary>#1482: tệp .exe ở chỗ con ghi được vừa bị chặn, kèm băm dịch vụ tự đọc (<see cref="BoCaiDuyet"/>).</summary>
    public List<TepBiChan>? TepBiChan { get; set; }
    /// <summary>#1482: cửa sổ cài của các bộ cài đã duyệt, theo băm.</summary>
    public List<CuaSoCai>? CuaSoCai { get; set; }
    /// <summary>#1506: app đã có trên máy lúc từng bộ cài được đồng ý (<see cref="DongYMotLan.Chon"/>).</summary>
    public List<MocBoCai>? MocBoCai { get; set; }
    /// <summary>#1483: người ký + exe của các app đã thêm cài ở chỗ con ghi được (<see cref="HoSoAppKy"/>).</summary>
    public List<HoSoThuMuc>? HoSoAppKy { get; set; }
    /// <summary>#1506: app đã thêm đã xét xong người ký mà theo luật thư mục (<see cref="Core.HoSoAppKy.KhoaXet"/>); null = chưa có sổ (vừa lên từ bản cũ).</summary>
    public List<string>? AppDaXetKy { get; set; }
    /// <summary>App đã báo Ba Mẹ «chưa xét được người ký» (<see cref="HanLoiKy"/>) — mỗi app một lần.</summary>
    public List<string>? AppLoiKyDaBao { get; set; }
    /// <summary>Thư mục mang tên app đã thêm mà máy đã kết luận không mở cả thư mục (app khác, hoặc không tin được chữ ký) ⇒ con xin riêng theo tệp.</summary>
    public List<string>? ThuMucXinRieng { get; set; }
    /// <summary>#1136: câu trả lời «Con còn nhiệm vụ nào chưa làm không?» chưa gửi được (mất mạng) — gửi bù khi đồng bộ được (<see cref="HangNhiemVuCho"/>).</summary>
    public List<TraLoiNhiemVu> NhiemVuCho { get; set; } = new();
    /// <summary>#1136: `hoiNhiemVu` cuối đã biết của từng bé (theo lượt dong-bo của bé đó) — máy chung đổi bé lúc mất mạng vẫn biết có hỏi không.</summary>
    public Dictionary<string, bool> HoiNhiemVuTheoBe { get; set; } = new();
    /// <summary>#1413: bộ cài đặt true lúc cài mới; dịch vụ xoá khi con đăng nhập Windows lần đầu. Máy cập nhật từ bản cũ không có ⇒ false.</summary>
    public bool ChoConDangNhap { get; set; }

    [JsonIgnore]
    public bool Paired => !string.IsNullOrEmpty(Token) && !string.IsNullOrEmpty(Server);
}

/// <summary>Một tài khoản đã bị hạ quyền lúc cài: SID tài khoản + SID nhóm đã bị gỡ khỏi (để thêm lại khi gỡ AiiGrow).</summary>
public sealed class QuyenDaHa
{
    public string Sid { get; set; } = "";
    /// <summary>SID nhóm đã bị gỡ khỏi. Mặc định Administrators (S-1-5-32-544).</summary>
    public string Nhom { get; set; } = "S-1-5-32-544";
}

/// <summary>Số giây đã chơi một phiên tại máy kể từ Policy đang giữ (<see cref="AgentConfig.DaChoi"/>).</summary>
public sealed class DaChoiTheoPolicy
{
    public string PhienId { get; set; } = "";
    public double Giay { get; set; }
}
