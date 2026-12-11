using System.Globalization;
using System.Text.Json;

namespace AiiGrow.Core;

// #1136: «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi bé MỞ MÁY — Ba Mẹ bật / tắt theo bé (mặc định tắt).
//   • CHỈ là nhắc nhở: không đổi trạng thái khoá / mở của máy, không đăng xuất, không chặn tắt máy.
//   • «Mở máy» trên Windows: đăng nhập phiên Windows (khay chạy lần đầu trong phiên) · mở khoá màn hình sau khi khoá ≥ 30 phút · máy thức sau ngủ ≥ 30 phút
//     · bé đăng nhập AiiGrow trên máy dùng chung (chọn tên + PIN) — lần nào cũng hỏi. Ba Mẹ đang dùng máy ⇒ không hỏi.
// Hợp đồng máy chủ: dong-bo trả `hoiNhiemVu: boolean` (thiếu ⇒ false) cho bé đang dùng máy; POST /api/device/hoi-nhiem-vu
//   {luaChon, noiDung, luc, ma, con?} → 200 {ok, id} (cùng `ma` ⇒ không ghi đôi) · 409 chua_chon_con · 400 noi_dung_ngan.
// Lớp THUẦN (test được, đồng hồ truyền vào). Khay: HoiNhiemVuKhay + HoiNhiemVuForm; dịch vụ: PipeServer (lệnh hoi-nhiem-vu) + AgentWorker (gửi bù).

/// <summary>Lựa chọn của bé gửi máy chủ (`luaChon`).</summary>
public static class LuaChonNhiemVu
{
    /// <summary>Bé gõ đủ chữ ở bước 1.</summary>
    public const string CoViec = "co_viec";
    /// <summary>«Có, con chắc».</summary>
    public const string ChacKhong = "chac_khong";
    /// <summary>«Có, con làm trên máy».</summary>
    public const string LamTrenMay = "lam_tren_may";
    /// <summary>«Thôi, để con hoàn thành trước đã» — chỉ đóng màn nhắc.</summary>
    public const string DeSau = "de_sau";

    public static bool HopLe(string? s) => s is CoViec or ChacKhong or LamTrenMay or DeSau;
}

/// <summary>Chữ giao diện + luật đếm chữ + đọc công tắc từ phản hồi dong-bo.</summary>
public static class HoiNhiemVuView
{
    /// <summary>Khoá màn hình / ngủ ít nhất chừng này mới tính là «mở máy» lại (một chỗ, dễ đổi).</summary>
    public const int ChoKhoaPhut = 30;
    public static readonly TimeSpan ChoKhoa = TimeSpan.FromMinutes(ChoKhoaPhut);
    /// <summary>Ít hơn chừng này chữ coi như chưa trả lời ⇒ sang bước hỏi lại.</summary>
    public const int ChuToiThieu = 5;
    /// <summary>Chặn độ dài nội dung gửi đi (ô gõ cũng giới hạn chừng này).</summary>
    public const int NoiDungToiDa = 1000;

    public const string Tieu = "Con nghĩ còn nhiệm vụ nào con chưa làm không?";
    public const string Phu = "Con ghi lại để Ba Mẹ cùng xem nhé.";
    public const string GoiY = "Ví dụ: Bài tập Toán trang 25, học thuộc bài Tiếng Việt";
    public const string NutXong = "Xong";
    public const string TieuChac = "Con chắc là không còn nhiệm vụ nào ở trường chứ?";
    public const string NutChac = "Có, con chắc";
    public const string NutTrenMay = "Có, con làm trên máy";
    public const string NutDeSau = "Thôi, để con hoàn thành trước đã";
    public const string NutQuayLai = "Quay lại ghi nhiệm vụ";

    /// <summary>Số chữ = số phần tách theo khoảng trắng (`noiDung.trim().split(/\s+/)`); rỗng ⇒ 0.</summary>
    public static int DemChu(string? noiDung)
    {
        if (string.IsNullOrWhiteSpace(noiDung)) return 0;
        return noiDung.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length;
    }

    /// <summary>Đủ chữ để tính là «con có việc» (≥ <see cref="ChuToiThieu"/>).</summary>
    public static bool DuChu(string? noiDung) => DemChu(noiDung) >= ChuToiThieu;

    /// <summary>Bấm «Xong» ở bước 1: đủ chữ ⇒ <see cref="LuaChonNhiemVu.CoViec"/>; null ⇒ sang bước 2 (hỏi lại).</summary>
    public static string? KhiXong(string? noiDung) => DuChu(noiDung) ? LuaChonNhiemVu.CoViec : null;

    /// <summary>Đọc `hoiNhiemVu` ở gốc phản hồi dong-bo: chỉ true khi máy chủ gửi đúng true (máy chủ cũ / thiếu / hỏng ⇒ false).</summary>
    public static bool Doc(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return false;
        try
        {
            using var doc = JsonDocument.Parse(raw);
            return doc.RootElement.ValueKind == JsonValueKind.Object && doc.RootElement.TryGetProperty("hoiNhiemVu", out var v) && v.ValueKind == JsonValueKind.True;
        }
        catch (JsonException) { return false; }
    }

    /// <summary>Công tắc cho người đang dùng máy (dịch vụ tính, gửi khay ở <see cref="TrayState.HoiNhiemVu"/>). null = chưa biết (khay chờ lượt đồng bộ).</summary>
    /// <param name="nguoiDung"><see cref="LoaiNguoiDung"/>.</param>
    /// <param name="be">Bé đang đăng nhập (null = máy riêng / chưa có phiên bé).</param>
    /// <param name="policyBe">Bé của phản hồi dong-bo cuối.</param>
    /// <param name="giaTri"><see cref="Doc"/> của phản hồi dong-bo cuối (null = chưa có phản hồi nào).</param>
    /// <param name="theoBe">Giá trị cuối đã biết của từng bé (dùng lúc mất mạng).</param>
    /// <param name="offline">Đang mất mạng.</param>
    public static bool? ChoNguoiDung(string nguoiDung, string? be, string? policyBe, bool? giaTri, IReadOnlyDictionary<string, bool>? theoBe, bool offline)
    {
        if (nguoiDung != LoaiNguoiDung.Con) return false;
        if (be == null || be == policyBe) return giaTri ?? (offline ? false : null);
        // bé khác bé của lượt dong-bo cuối (vừa đổi bé): có mạng ⇒ chờ lượt dong-bo ngay sau đăng nhập (giá trị mới nhất của Ba Mẹ);
        // mất mạng ⇒ giá trị cuối đã biết của bé đó (chưa biết ⇒ không hỏi)
        if (!offline) return null;
        return theoBe != null && theoBe.TryGetValue(be, out var v) && v;
    }
}

/// <summary>Một câu trả lời của bé (gửi ngay; mất mạng ⇒ hàng đợi trong cấu hình dịch vụ, gửi bù khi có mạng — giữ `luc`, `ma`).</summary>
public sealed class TraLoiNhiemVu
{
    /// <summary>Id ngẫu nhiên một lần — gửi lại cùng mã máy chủ không ghi đôi.</summary>
    public string Ma { get; set; } = "";
    public string LuaChon { get; set; } = "";
    public string NoiDung { get; set; } = "";
    /// <summary>Giờ bé trả lời.</summary>
    public DateTimeOffset Luc { get; set; }
    /// <summary>Bé trả lời (null = máy riêng — máy chủ tự suy ra chủ máy).</summary>
    public string? Con { get; set; }
    /// <summary>Số lần gửi bù lỗi.</summary>
    public int LanLoi { get; set; }

    /// <summary>Dựng câu trả lời hợp lệ; null khi lựa chọn sai hoặc «co_viec» mà chưa đủ chữ.</summary>
    public static TraLoiNhiemVu? Tao(string? luaChon, string? noiDung, string? ma, DateTimeOffset luc, string? con)
    {
        if (!LuaChonNhiemVu.HopLe(luaChon)) return null;
        var nd = (noiDung ?? "").Trim();
        if (nd.Length > HoiNhiemVuView.NoiDungToiDa) nd = nd[..HoiNhiemVuView.NoiDungToiDa];
        if (luaChon == LuaChonNhiemVu.CoViec && !HoiNhiemVuView.DuChu(nd)) return null;
        var m = string.IsNullOrWhiteSpace(ma) ? MaMoi() : ma.Trim();
        if (m.Length > 64) m = m[..64];
        return new TraLoiNhiemVu { Ma = m, LuaChon = luaChon!, NoiDung = nd, Luc = luc, Con = string.IsNullOrWhiteSpace(con) ? null : con };
    }

    public static string MaMoi() => Guid.NewGuid().ToString("N");

    /// <summary>Giờ ISO UTC («2026-12-11T01:30:00.000Z»).</summary>
    public static string Iso(DateTimeOffset t) => t.ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

    /// <summary>Thân POST hoi-nhiem-vu. `con` chỉ kèm khi bé trả lời KHÔNG còn là bé đang dùng máy (gửi bù sau khi bé đã đăng xuất / đổi bé).</summary>
    /// <param name="beHienTai">Bé đang đăng nhập trên máy lúc gửi (null = chưa ai / máy riêng).</param>
    public Dictionary<string, object> Body(string? beHienTai)
    {
        var d = new Dictionary<string, object> { ["luaChon"] = LuaChon, ["noiDung"] = NoiDung, ["luc"] = Iso(Luc), ["ma"] = Ma };
        if (Con != null && Con != beHienTai) d["con"] = Con;
        return d;
    }
}

/// <summary>Hàng đợi câu trả lời chưa gửi được (<see cref="AgentConfig.NhiemVuCho"/>).</summary>
public static class HangNhiemVuCho
{
    public const int ToiDa = 50;
    public static readonly TimeSpan Han = TimeSpan.FromDays(7);
    public const int ThuToiDa = 10;

    /// <summary>Thêm (trùng mã ⇒ bỏ qua); quá <see cref="ToiDa"/> ⇒ bỏ câu cũ nhất.</summary>
    public static void Them(List<TraLoiNhiemVu> ds, TraLoiNhiemVu t)
    {
        if (ds.Any(x => x.Ma == t.Ma)) return;
        ds.Add(t);
        while (ds.Count > ToiDa) ds.RemoveAt(0);
    }

    /// <summary>Câu quá hạn giữ (7 ngày) hoặc lỗi quá nhiều lần ⇒ bỏ.</summary>
    public static bool NenBo(TraLoiNhiemVu t, DateTimeOffset now) => now - t.Luc > Han || t.LanLoi >= ThuToiDa;

    /// <summary>Kết quả gửi một câu: máy chủ nhận (200) ⇒ xong; lỗi đường truyền / 408 / 429 / 401–403 ⇒ giữ, thử lại;
    /// 409 chua_chon_con mà chưa kèm bé ⇒ giữ (lần sau kèm `con`); 4xx khác (vd 400) ⇒ bỏ.</summary>
    public static KetQuaGuiXin PhanLoai(Exception e) => e switch
    {
        ApiException { StatusCode: 409, Code: "chua_chon_con" } => KetQuaGuiXin.LoiMang,
        OperationCanceledException => KetQuaGuiXin.LoiMang,   // hết hạn chờ gửi ngay (8 giây) ⇒ lưu chờ mạng
        _ => HangXinCho.PhanLoai(e) switch { KetQuaGuiXin.DaCoSan => KetQuaGuiXin.DaGui, var k => k },
    };
}

/// <summary>Việc khay cần làm sau mỗi lượt xét.</summary>
public enum ViecHoiNhiemVu
{
    KhongLam,
    /// <summary>Hiện màn hỏi.</summary>
    Hien,
    /// <summary>Đóng màn hỏi đang mở (bé đã rời máy / Ba Mẹ vào / bé khác vào).</summary>
    Dong,
}

/// <summary>Quyết định KHI NÀO hiện màn hỏi (THUẦN — mốc giờ truyền vào). Một bản cho một khay.
/// Sự kiện «mở máy» ⇒ <see cref="Kich"/> (giữ một lượt chờ); mỗi lượt trạng thái dịch vụ ⇒ <see cref="Xet"/>: công tắc của người đang dùng máy bật ⇒ hiện.</summary>
public sealed class BoHoiNhiemVu
{
    /// <summary>Chờ dịch vụ biết công tắc của bé (lượt dong-bo sau đăng nhập) tối đa chừng này; quá ⇒ bỏ lượt hỏi này.</summary>
    public static readonly TimeSpan ChoBiet = TimeSpan.FromMinutes(2);

    private DateTimeOffset? _kichLuc;
    private DateTimeOffset? _khoaLuc;
    private DateTimeOffset? _nguLuc;
    private string? _nguoiTruoc;   // null = chưa thấy trạng thái nào

    /// <summary>Màn hỏi đang hiện.</summary>
    public bool DangHoi { get; private set; }
    /// <summary>Bé của màn hỏi đang hiện (null = máy riêng).</summary>
    public string? BeDangHoi { get; private set; }
    /// <summary>Có lượt «mở máy» đang chờ xét.</summary>
    public bool DangCho => _kichLuc != null;

    /// <summary>Một lần «mở máy» (đăng nhập phiên Windows / bé đăng nhập / mở khoá sau ≥ 30 phút) — nhiều sự kiện gần nhau gộp làm một.</summary>
    public void Kich(DateTimeOffset now) => _kichLuc = now;

    /// <summary>Khoá màn hình (SessionLock).</summary>
    public void KhoaMan(DateTimeOffset now) => _khoaLuc ??= now;

    /// <summary>Mở khoá màn hình (SessionUnlock): khoá ≥ 30 phút ⇒ «mở máy».</summary>
    public void MoKhoaMan(DateTimeOffset now)
    {
        if (_khoaLuc is { } k && now - k >= HoiNhiemVuView.ChoKhoa) Kich(now);
        _khoaLuc = null;
    }

    /// <summary>Máy sắp ngủ (PowerModes.Suspend).</summary>
    public void Ngu(DateTimeOffset now) => _nguLuc ??= now;

    /// <summary>Máy thức (PowerModes.Resume): ngủ ≥ 30 phút ⇒ «mở máy».</summary>
    public void Thuc(DateTimeOffset now)
    {
        if (_nguLuc is { } n && now - n >= HoiNhiemVuView.ChoKhoa) Kich(now);
        _nguLuc = null;
    }

    /// <summary>Màn hỏi đã đóng (bé trả lời xong).</summary>
    public void DaDong()
    {
        DangHoi = false;
        BeDangHoi = null;
    }

    private static string Nguoi(TrayState s) => s.NguoiDung == LoaiNguoiDung.Con ? "con|" + (s.BeId ?? "") : s.NguoiDung;

    /// <summary>Bé VỪA vào máy: trước là «chưa ai» / Ba Mẹ, hoặc đổi từ bé này sang bé khác. «con|» → «con|x» (dịch vụ vừa nạp xong luật) không tính.</summary>
    private static bool VuaVao(string? truoc, TrayState s)
    {
        if (truoc == null || s.NguoiDung != LoaiNguoiDung.Con) return false;
        if (!truoc.StartsWith("con|", StringComparison.Ordinal)) return true;
        var beTruoc = truoc[4..];
        return beTruoc.Length > 0 && !string.IsNullOrEmpty(s.BeId) && beTruoc != s.BeId;
    }

    /// <summary>Xét một lượt trạng thái dịch vụ.</summary>
    public ViecHoiNhiemVu Xet(TrayState s, DateTimeOffset now)
    {
        var nguoi = Nguoi(s);
        if (VuaVao(_nguoiTruoc, s)) Kich(now);
        _nguoiTruoc = nguoi;

        if (DangHoi)
        {
            // bé rời máy (tự đăng xuất / đổi người) hoặc Ba Mẹ vào ⇒ đóng màn của bé đó
            if (s.NguoiDung != LoaiNguoiDung.Con || (BeDangHoi != null && s.BeId != BeDangHoi) || !s.Paired || s.MoCoi)
            {
                DaDong();
                return ViecHoiNhiemVu.Dong;
            }
            _kichLuc = null;   // đang hỏi rồi ⇒ lượt «mở máy» mới gộp vào màn đang hiện
            return ViecHoiNhiemVu.KhongLam;
        }
        if (_kichLuc is not { } k) return ViecHoiNhiemVu.KhongLam;
        if (!s.Paired || s.MoCoi || s.NguoiDung == LoaiNguoiDung.BaMe) { _kichLuc = null; return ViecHoiNhiemVu.KhongLam; }
        if (s.NguoiDung != LoaiNguoiDung.Con) return ViecHoiNhiemVu.KhongLam;   // «Ai đang dùng máy?» ⇒ chờ bé vào (bé vào cũng tự kích)
        if (s.HoiNhiemVu == true)
        {
            _kichLuc = null;
            DangHoi = true;
            BeDangHoi = string.IsNullOrEmpty(s.BeId) ? null : s.BeId;
            return ViecHoiNhiemVu.Hien;
        }
        if (s.HoiNhiemVu == false || now - k >= ChoBiet) _kichLuc = null;
        return ViecHoiNhiemVu.KhongLam;
    }
}
