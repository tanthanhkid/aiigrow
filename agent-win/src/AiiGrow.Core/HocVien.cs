using System.Text.Json;
using System.Text.Json.Serialization;

namespace AiiGrow.Core;

// Ứng dụng khay của HỌC VIÊN — hai chiều với Ba Mẹ (máy chủ: server/lib/hoc-vien.ts, /api/device/hoc-vien/*).
// Con nhận việc → làm → nộp → xem điểm / quà → nhận thông báo. Mọi luật (tần suất, thời gian tối thiểu, ảnh trùng, trừ điểm, tồn kho)
// do MÁY CHỦ quyết; khay chỉ hiện và gửi. Lớp này thuần (không WinForms) để test được.

/// <summary>Một nhiệm vụ trong «Việc của Con». <see cref="TrangThai"/>: san_sang | dang_lam | can_bo_sung | du_hom_nay | du_tuan.</summary>
public sealed class HvNhiemVu
{
    public string Id { get; set; } = "";
    public string Ten { get; set; } = "";
    public string MoTa { get; set; } = "";
    public string Nhom { get; set; } = "khac";
    public int Diem { get; set; }
    /// <summary>anh | video | ghi_am | van_ban | tu_dong.</summary>
    public string BangChung { get; set; } = "anh";
    public string Kieu { get; set; } = "thuong";
    public DateTimeOffset? Han { get; set; }
    public int PhutToiThieu { get; set; }
    public string TrangThai { get; set; } = "san_sang";
    /// <summary>Id lượt đang làm / cần bổ sung (null nếu chưa bắt đầu).</summary>
    public string? Luot { get; set; }
    public int DangCho { get; set; }
    public bool GiaoRieng { get; set; }
    /// <summary>Lý do Ba Mẹ nhờ bổ sung (chỉ khi <c>can_bo_sung</c>).</summary>
    public string? LyDo { get; set; }
    // ---- 05/11 (S1): sao = điểm; hình (mã icon), lặp lại, giờ nhắc; «Nhờ làm lại» (trangThai vẫn can_bo_sung cho khay cũ) + lời nhắn; bộ nhiệm vụ
    public int? Sao { get; set; }
    public string? Hinh { get; set; }
    public string? LapLai { get; set; }
    public string? GioNhac { get; set; }
    public bool LamLai { get; set; }
    public string? LoiNhan { get; set; }
    public string? Bo { get; set; }
    /// <summary>Số sao của việc (máy chủ mới gửi <c>sao</c>; cũ chỉ <c>diem</c>).</summary>
    public int SoSao => Sao ?? Diem;
}

public sealed class HvLuot
{
    public string Id { get; set; } = "";
    public string Ten { get; set; } = "";
    /// <summary>cho_duyet | duoc_duyet | tu_choi | can_bo_sung.</summary>
    public string TrangThai { get; set; } = "";
    public int? Diem { get; set; }
    public string? LyDo { get; set; }
    public string? LoiKhen { get; set; }
    public DateTimeOffset? Luc { get; set; }
}

public sealed class HvLoiKhen
{
    public string Id { get; set; } = "";
    public string NoiDung { get; set; } = "";
    public string? PhanHoi { get; set; }
    public DateTimeOffset? Luc { get; set; }
}

public sealed class HvPhieu
{
    public string Id { get; set; } = "";
    public string Ten { get; set; } = "";
    public int Diem { get; set; }
    /// <summary>Lúc Con đổi (05/11 — «Đã đổi hôm qua · chờ Ba Mẹ trao»).</summary>
    public DateTimeOffset? Luc { get; set; }
}

public sealed class HvCapDo
{
    public int Cap { get; set; } = 1;
    public int DiemCapSau { get; set; }
    public int ConThieu { get; set; }
}

public sealed class HvCon
{
    public string Id { get; set; } = "";
    public string Ten { get; set; } = "";
}

/// <summary>GET hoc-vien/tong-quan.</summary>
public sealed class HvTongQuan
{
    public HvCon Con { get; set; } = new();
    public int SoDu { get; set; }
    public int TongKiem { get; set; }
    public HvCapDo CapDo { get; set; } = new();
    public int DiemChoDuyet { get; set; }
    public List<HvNhiemVu> NhiemVu { get; set; } = new();
    public List<HvLuot> Gan { get; set; } = new();
    public List<HvLoiKhen> LoiKhen { get; set; } = new();
    public List<HvPhieu> PhieuCho { get; set; } = new();
    // ---- 05/11 (S1): sao; 15/11 sổ sao (số dư âm khi nợ)
    public int? Sao { get; set; }
    public int? SaoChoDuyet { get; set; }
    /// <summary>15/11: sổ sao (`soSao {sao, no, phutCon, hetSao…}`) — null = máy chủ cũ.</summary>
    [JsonPropertyName("soSao")] public HvSao? SoSaoCt { get; set; }
    /// <summary>15/11 (#262): «theo_danh_sach» | «mo_het» (null = máy chủ cũ).</summary>
    public string? CheDo { get; set; }
    [JsonIgnore] public int SoSao => Sao ?? SoDu;
    [JsonIgnore] public int SoSaoChoDuyet => SaoChoDuyet ?? DiemChoDuyet;
    /// <summary>14/11: chuỗi ngày + 7 ô ngày gần nhất (máy chủ cũ không gửi ⇒ null, khay không hiện màn chúc mừng chuỗi).</summary>
    public HvChuoi? Chuoi { get; set; }
}

public sealed class HvChuoi
{
    public int SoNgay { get; set; }
    /// <summary>7 ngày, cũ → hôm nay.</summary>
    public List<HvNgayChuoi> Tuan { get; set; } = new();
}

public sealed class HvNgayChuoi
{
    public string Ngay { get; set; } = "";
    /// <summary>0 = Chủ nhật … 6 = Thứ Bảy (giờ gia đình).</summary>
    public int Thu { get; set; }
    public bool Co { get; set; }
    public bool Bang { get; set; }
}

/// <summary>
/// 14/11 «Chuỗi 5 ngày · lên Cấp 3» (docs/thiet-ke-chot/con-ngay-thuong 25 them-jonn19rd — FR-03.06): đóng hộp «Ba Mẹ duyệt rồi!» (×) ⇒ hộp «Giỏi lắm!»:
/// «5 ngày liền!», 7 ô ngày (🔥 ngày có việc được duyệt, ô cuối «Nay»), cấp hiện tại (+ «Mới lên!» khi lần duyệt này vừa qua ngưỡng) → cấp sau, «+N» sao vừa nhận.
/// Chỉ hiện khi chuỗi ≥ 2 ngày và hôm nay đã có việc được duyệt; mỗi ngày một lần (khay nhớ ngày đã hiện).
/// </summary>
public static class ChuoiView
{
    private static readonly string[] TenThu = { "CN", "T2", "T3", "T4", "T5", "T6", "T7" };

    public static string Thu(HvNgayChuoi d, bool homNay) => homNay ? "Nay" : TenThu[((d.Thu % 7) + 7) % 7];

    public static bool NenHien(HvChuoi? c, string? daHienNgay)
    {
        if (c is not { SoNgay: >= 2 } || c.Tuan.Count == 0) return false;
        var nay = c.Tuan[^1];
        return nay.Co && nay.Ngay != daHienNgay;
    }

    public static string Phu(int soNgay)
    {
        var du = soNgay % 7;
        return du == 0 ? $"Làm đủ việc mỗi ngày · tròn {soNgay / 7} tuần rồi!" : $"Làm đủ việc mỗi ngày · thêm {7 - du} ngày nữa là tròn tuần";
    }

    /// <summary>Lần duyệt vừa rồi (+<paramref name="vuaCong"/> sao) đưa Con qua ngưỡng cấp hiện tại? Cấp c bắt đầu ở 100·(c−1)·c/2 sao kiếm được (server/lib/vi.ts › capDo).</summary>
    public static bool MoiLenCap(HvCapDo cap, int tongKiem, int vuaCong)
    {
        if (cap.Cap <= 1 || vuaCong <= 0) return false;
        var nguong = 100 * (cap.Cap - 1) * cap.Cap / 2;
        return tongKiem >= nguong && tongKiem - vuaCong < nguong;
    }
}

public sealed class HvQua
{
    public string Id { get; set; } = "";
    public string Ten { get; set; } = "";
    public string Loai { get; set; } = "qua";
    public int Diem { get; set; }
    public bool Du { get; set; }
    public int ConThieu { get; set; }
    public bool ChiCuoiTuan { get; set; }
    // ---- 05/11: sao, quà «Thêm N phút chơi» (loai phut), đang chờ Ba Mẹ trao từ lúc nào
    public int? Sao { get; set; }
    public int? Phut { get; set; }
    public DateTimeOffset? ChoTraoTu { get; set; }
    // ---- 06/11 (L14 — quà bảng giá): dòng phụ, hình, voucher AiiCafe (mệnh giá), điều kiện
    public int? MenhGia { get; set; }
    public string? MoTa { get; set; }
    public string? Hinh { get; set; }
    public int? ToiDaThang { get; set; }
    public int? TonKho { get; set; }
    public int SoSao => Sao ?? Diem;
}

/// <summary>GET hoc-vien/cua-hang.</summary>
public sealed class HvCuaHang
{
    public int SoDu { get; set; }
    public int? Sao { get; set; }
    /// <summary>06/11 (L14): sao đang giữ chờ Ba Mẹ trao.</summary>
    public int SaoGiu { get; set; }
    public List<HvQua> Qua { get; set; } = new();
}

public sealed class HvTin
{
    public string Id { get; set; } = "";
    public string Loai { get; set; } = "";
    public string Tieu { get; set; } = "";
    public string Noi { get; set; } = "";
    public DateTimeOffset? Luc { get; set; }
    /// <summary>#963: id phiếu quà của tin «đã trao» / «đã huỷ» (máy chủ cũ không gửi ⇒ null).</summary>
    public string? Phieu { get; set; }
    /// <summary>#947: tin «đã trao» của lần «Phát quà» — sao khả dụng trước / sau lần phát (máy chủ cũ / quà con tự đổi ⇒ null).</summary>
    public HvTinSao? Sao { get; set; }
    /// <summary>#947: phiếu của tin «đã trao» đã bị Ba Mẹ huỷ sau đó ⇒ không bật hộp «Ba Mẹ đã trao quà!».</summary>
    public bool Huy { get; set; }
}

/// <summary>#947: «Phát quà» — giá, sao trước → sau, phần Ba Mẹ ứng.</summary>
public sealed class HvTinSao
{
    public int Gia { get; set; }
    public int Truoc { get; set; }
    public int Sau { get; set; }
    public int Ung { get; set; }
}

/// <summary>#759: tin duyệt đã gửi Con rồi bị Ba Mẹ «Hoàn tác» — <see cref="Id"/> = id tin duyệt cũ (máy chủ cũ không gửi).</summary>
public sealed class HvThuHoi
{
    public string Id { get; set; } = "";
    public string Ten { get; set; } = "";
    public DateTimeOffset? Luc { get; set; }
}

/// <summary>GET hoc-vien/tin?sau=…</summary>
public sealed class HvTinDs
{
    public List<HvTin> Ds { get; set; } = new();
    /// <summary>#759: tin duyệt bị thu hồi (Ba Mẹ hoàn tác) — khay chỉ xử lý id đã thấy (<see cref="TinTracker.ThuHoi"/>).</summary>
    public List<HvThuHoi> ThuHoi { get; set; } = new();
    public DateTimeOffset? Bay { get; set; }
}

public sealed class HvNopKq
{
    /// <summary>cho_duyet | duoc_duyet (nhiệm vụ tự duyệt).</summary>
    public string TrangThai { get; set; } = "";
    public bool NghiTrung { get; set; }
}

public sealed class HvDoiKq
{
    public string Phieu { get; set; } = "";
    /// <summary>cho_trao | cho_xac_nhan | da_phat_hanh.</summary>
    public string TrangThai { get; set; } = "";
    public HvVoucher? Voucher { get; set; }
}

public sealed class HvVoucher
{
    public string Ma { get; set; } = "";
    public DateTimeOffset? HetHan { get; set; }
}

/// <summary>Phản hồi <c>{ok: true}</c> của máy chủ.</summary>
public sealed class HvDongY
{
    public bool Ok { get; set; }
}

public sealed class HvBatDauKq
{
    public string Luot { get; set; } = "";
}

/// <summary>Chữ hiển thị + quy tắc nhỏ của màn «Nhiệm vụ & quà».</summary>
/// <summary>App to: một mục chưa có dữ liệu thì đang ở ca nào — chưa ghép / đang tải / lỗi (hiện lý do + «Thử lại», không treo «Đang tải…»).</summary>
public enum TaiHocVien { ChuaGhep, DangTai, Loi, Xong }

public static class HocVienView
{
    public static TaiHocVien TrangThaiTai(bool paired, bool coDuLieu, string? loi) =>
        !paired ? TaiHocVien.ChuaGhep : coDuLieu ? TaiHocVien.Xong : string.IsNullOrWhiteSpace(loi) ? TaiHocVien.DangTai : TaiHocVien.Loi;

    public static T? Parse<T>(string? raw) where T : class
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        try { return JsonSerializer.Deserialize<T>(raw, Json.Options); }
        catch (JsonException) { return null; }
    }

    /// <summary>«Còn 2 giờ», «Hạn hôm nay 21:00», «Còn 3 ngày», «Đã hết hạn». Null ⇒ không có hạn.</summary>
    public static string? HanText(DateTimeOffset? han, DateTimeOffset now)
    {
        if (han == null) return null;
        var left = han.Value - now;
        if (left <= TimeSpan.Zero) return "Đã hết hạn";
        if (left.TotalMinutes < 60) return $"Còn {Math.Max(1, (int)Math.Ceiling(left.TotalMinutes))} phút";
        if (left.TotalHours < 24) return $"Còn {(int)Math.Floor(left.TotalHours)} giờ";
        return $"Còn {(int)Math.Floor(left.TotalDays)} ngày";
    }

    public static string TrangThaiText(string? trangThai) => trangThai switch
    {
        "dang_lam" => "Đang làm",
        "can_bo_sung" => "Ba Mẹ nhờ bổ sung",
        "du_hom_nay" => "Hôm nay đã đủ",
        "du_tuan" => "Tuần này đã đủ",
        "cho_duyet" => "Chờ Ba Mẹ duyệt",
        "duoc_duyet" => "Đã được duyệt",
        "tu_choi" => "Chưa được duyệt",
        _ => "Sẵn sàng",
    };

    /// <summary>Nhãn nút hành động của một nhiệm vụ; null ⇒ không có nút (hết lượt hôm nay/tuần này).</summary>
    public static string? NutText(HvNhiemVu v) => v.TrangThai switch
    {
        "dang_lam" => v.BangChung == "tu_dong" ? null : AppConView.NutKhoe,
        "can_bo_sung" => AppConView.NutKhoe,
        "san_sang" => v.BangChung == "tu_dong" ? null : "Nhận việc",
        _ => null,
    };

    /// <summary>Có cần Con viết vài câu / chụp ảnh khi nộp không (khớp luật máy chủ: lib/nhiem-vu.ts nop()).</summary>
    public static bool CanAnh(HvNhiemVu v) => v.BangChung == "anh";
    public static bool CanChu(HvNhiemVu v) => v.BangChung == "van_ban";

    /// <summary>Việc cần Con làm ngay xếp trước: cần bổ sung → đang làm → sẵn sàng (hạn gần trước) → đã đủ lượt.</summary>
    public static List<HvNhiemVu> SapXep(IEnumerable<HvNhiemVu> ds)
    {
        static int Hang(HvNhiemVu v) => v.TrangThai switch { "can_bo_sung" => 0, "dang_lam" => 1, "san_sang" => 2, _ => 3 };
        return ds.OrderBy(Hang).ThenBy(v => v.Han ?? DateTimeOffset.MaxValue).ThenByDescending(v => v.Diem).ToList();
    }

    /// <summary>Số việc Con còn có thể làm (sẵn sàng / đang làm / cần bổ sung).</summary>
    public static int SoViecMo(HvTongQuan t) => t.NhiemVu.Count(v => v.TrangThai is "san_sang" or "dang_lam" or "can_bo_sung");

    public static string CapText(HvCapDo c) => c.ConThieu > 0 ? $"Cấp {c.Cap} · còn {c.ConThieu} sao lên cấp" : $"Cấp {c.Cap}";

    public static string QuaTrangThai(HvQua q)
        => q.Du ? "Đủ sao" : $"Còn thiếu {q.ConThieu} sao";

    public static string DoiThongBao(HvDoiKq r, string tenQua) => r.TrangThai switch
    {
        "da_phat_hanh" => r.Voucher != null ? $"Đã đổi «{tenQua}». Mã phiếu: {r.Voucher.Ma}" : $"Đã đổi «{tenQua}».",
        "cho_xac_nhan" => $"Đã đổi «{tenQua}». Đang chờ Ba Mẹ xác nhận.",
        _ => $"Đã đổi «{tenQua}». Nhờ Ba Mẹ trao quà cho con nhé!",
    };

    /// <summary>#1466: máy chủ báo da_nop cho MỌI lượt không còn nộp được (cả hết hạn, bị từ chối). Chỉ khi thân lỗi nói lượt đang chờ xem / đã duyệt thì bài
    /// mới thật sự đã tới (lần gửi trước mất phản hồi, hoặc máy khác vừa gửi) ⇒ kết quả để báo «Đã gửi»; còn lại, kể cả máy chủ cũ không gửi trạng thái ⇒ null.</summary>
    public static HvNopKq? NopDaToi(string? ma, string? than)
        => ma == "da_nop" && TrangThaiLuot(than) is "cho_duyet" or "duoc_duyet" ? new HvNopKq { TrangThai = TrangThaiLuot(than)! } : null;
    /// <summary>#1466: câu báo khi nộp không được. da_nop mà máy chủ nói rõ lượt đã đóng (hết hạn, bị từ chối) ⇒ bài không lưu, không nói «đã nộp rồi»; còn lại giữ câu máy chủ.</summary>
    public static string CauNopLoi(string? ma, string? than, string? cauMayChu)
        => ma == "da_nop" && TrangThaiLuot(than) != null && NopDaToi(ma, than) == null ? "Bài này không gửi được. Con đóng lại rồi xem lại việc này nhé."
            : cauMayChu ?? "Chưa gửi được. Con thử lại nhé.";
    /// <summary>`trangThai` trong thân lỗi nộp bài; không có ⇒ null.</summary>
    public static string? TrangThaiLuot(string? than) => new HvTraLoi(null, Than: than).Truong("trangThai");

    /// <param name="dangNo">Con đang nợ Ba Mẹ: sao nhiệm vụ trả nợ trước (#263). Máy chủ không trả số nợ trong kết quả nộp ⇒ không ghi con số.</param>
    public static string NopThongBao(HvNopKq r, bool dangNo = false) => r.TrangThai switch
    {
        "duoc_duyet" => dangNo ? "Xong rồi! " + SaoView.TraNoTruocHoa + "." : "Xong rồi! Sao đã vào ví.",
        _ => r.NghiTrung ? "Đã gửi Ba Mẹ. Ảnh này giống ảnh con từng gửi, Ba Mẹ sẽ xem kỹ nhé." : "Đã gửi Ba Mẹ. Chờ Ba Mẹ xem nhé!",
    };

    /// <summary>Gộp nhiều tin mới thành MỘT toast: (tiêu đề, nội dung). Ít nhất một tin.</summary>
    /// <param name="dangNo">Con đang nợ Ba Mẹ: có tin duyệt nhiệm vụ (Ba Mẹ duyệt / tự cộng sao) ⇒ thêm «Sao nhiệm vụ trả nợ trước» (#263). Tin không mang số nợ ⇒ không ghi con số.</param>
    public static (string Tieu, string Noi) ToastText(IReadOnlyList<HvTin> moi, bool dangNo = false)
    {
        var them = dangNo && moi.Any(LaTinDuyet) ? " · " + SaoView.TraNoTruocHoa : "";
        if (moi.Count == 1) return (Cat(moi[0].Tieu, 60), Cat(moi[0].Noi, 180 - them.Length) + them);
        var dau = moi.Take(3).Select(t => t.Tieu).Distinct();
        return ($"Có {moi.Count} tin mới", Cat(string.Join(" · ", dau), 180 - them.Length) + them);
    }

    /// <summary>Tin Ba Mẹ duyệt nhiệm vụ hoặc nhiệm vụ tự cộng sao — sao cộng vào ví, đang nợ thì trả nợ trước.</summary>
    public static bool LaTinDuyet(HvTin t) => t.Loai is "duyet_nhiem_vu" or "tu_duyet_nhiem_vu";

    /// <summary>Bấm vào toast ⇒ mở app to đúng mục: tin về nhiệm vụ → Nhiệm vụ, kế hoạch → Kế hoạch, quà / huy hiệu → Phần quà, lời khen → Tin nhắn;
    /// nhiều loại lẫn nhau ⇒ Tin nhắn (hộp thư liệt kê hết).</summary>
    public static MucApp MucChoTin(IReadOnlyList<HvTin> moi)
    {
        static MucApp? Muc(string loai) => loai switch
        {
            "giao_nhiem_vu" or "nhiem_vu_moi" or "duyet_nhiem_vu" or "tu_duyet_nhiem_vu" or "tu_choi_nhiem_vu" or "can_bo_sung" => MucApp.NhiemVu,
            "duyet_ke_hoach" or "nho_sua_ke_hoach" => MucApp.KeHoach,   // #1466
            "xac_nhan_qua" or "huy_qua" or "huy_hieu" => MucApp.PhanQua,
            _ => MucApp.TinNhan,
        };
        var ds = moi.Select(t => Muc(t.Loai)!.Value).Distinct().ToList();
        return ds.Count == 1 ? ds[0] : MucApp.TinNhan;
    }

    /// <summary>Có nhiệm vụ mới (Ba Mẹ giao riêng cho Con hoặc nhiệm vụ cho cả nhà) ⇒ khay tự bật app to ở mục Nhiệm vụ, không chỉ bóng báo
    /// (bóng báo trên Windows 11 dễ bị chìm vào trung tâm thông báo, Con không thấy).</summary>
    public static bool CoNhiemVuMoi(IReadOnlyList<HvTin> moi) => moi.Any(t => t.Loai is "giao_nhiem_vu" or "nhiem_vu_moi");

    /// <summary>#759: Ba Mẹ hoàn tác lượt duyệt mà khay đã báo ⇒ bóng báo «Ba Mẹ đã hoàn tác» (sao chưa cộng, việc về Chờ Ba Mẹ duyệt).</summary>
    public static (string Tieu, string Noi) ThuHoiText(IReadOnlyList<HvThuHoi> ds)
        => ("Ba Mẹ đã hoàn tác", ds.Count == 1
            ? Cat($"«{ds[0].Ten}» · chưa cộng sao, việc về lại Chờ Ba Mẹ duyệt", 180)
            : Cat($"{ds.Count} việc chưa cộng sao, về lại Chờ Ba Mẹ duyệt", 180));

    /// <summary>#759: tin «Ba Mẹ đã hoàn tác» (chỉ để gộp chung bóng báo với tin mới cùng lượt — không phải tin máy chủ).</summary>
    public static HvTin TinThuHoi(IReadOnlyList<HvThuHoi> ds)
    {
        var (tieu, noi) = ThuHoiText(ds);
        return new HvTin { Id = "thu_hoi", Loai = "hoan_tac_duyet", Tieu = tieu, Noi = noi };
    }

    /// <summary>#947: Ba Mẹ huỷ lần «Phát quà» trong lúc hộp «Ba Mẹ đã trao quà!» của đúng phiếu đó còn mở ⇒ đóng hộp (số «43 → 0» không còn đúng);
    /// tin «Ba Mẹ đã huỷ quà · đã hoàn N sao» báo tiếp như thường.</summary>
    public static bool HuyPhieuDangMo(IEnumerable<HvTin> moi, string? phieu)
        => !string.IsNullOrEmpty(phieu) && moi.Any(t => t.Loai == "huy_qua" && t.Phieu == phieu);

    /// <summary>#757: tin Ba Mẹ trao / từ chối đúng quà <paramref name="tenQua"/> ⇒ hộp «Đã gửi Ba Mẹ · Chờ Ba Mẹ trao quà…» tự đóng.
    /// Tên quà = phần đầu của nội dung tin («Bộ Lego» / «Bộ Lego · +30 phút», bỏ ngoặc «»), so KHỚP ĐỦ (không đóng nhầm hộp của quà tên gần giống).
    /// #963: tin và hộp cùng biết id phiếu ⇒ so theo PHIẾU — Ba Mẹ huỷ / trao một phiếu khác cùng tên quà (lần «Phát quà», phiếu cũ) không đóng hộp
    /// của phiếu bé vừa đổi. Máy chủ cũ (tin không có phiếu) ⇒ so tên như trước, trừ tin «Ba Mẹ đã huỷ quà» (huỷ lần «Phát quà» — phiếu đã trao,
    /// không bao giờ là phiếu đang chờ).</summary>
    public static bool XongQuaCho(IReadOnlyList<HvTin> moi, string tenQua, string? phieu = null)
        => moi.Any(t => t.Loai is "huy_qua" or "xac_nhan_qua" && (!string.IsNullOrEmpty(t.Phieu) && !string.IsNullOrEmpty(phieu)
            ? string.Equals(t.Phieu, phieu, StringComparison.Ordinal)
            : !(t.Loai == "huy_qua" && (t.Tieu ?? "").StartsWith(TieuHuyPhat, StringComparison.Ordinal))
              && string.Equals(TenQuaTrongTin(t.Noi), tenQua.Trim(), StringComparison.OrdinalIgnoreCase)));

    /// <summary>Đầu tin máy chủ khi Ba Mẹ huỷ lần «Phát quà» (#947, ly_do huy_phat).</summary>
    public const string TieuHuyPhat = "Ba Mẹ đã huỷ quà";

    /// <summary>huy_qua: «Kem · socola» (cả chuỗi trong ngoặc) · xac_nhan_qua: «Kem · socola» / «Thêm 30 phút · +30 phút» (bỏ đuôi « · +N phút»).</summary>
    private static string TenQuaTrongTin(string? noi)
    {
        var n = (noi ?? "").Trim();
        if (n.StartsWith('«') && n.IndexOf('»') is var j and > 0) return n[1..j].Trim();
        var i = n.LastIndexOf(" · +", StringComparison.Ordinal);
        return (i >= 0 ? n[..i] : n).Trim();
    }

    private static string Cat(string s, int max) => s.Length <= max ? s : s[..(max - 1)] + "…";
}

/// <summary>Theo dõi tin đã báo để khay chỉ hiện toast cho tin MỚI. Lần hỏi đầu chỉ ghi nhớ (không bật toast cho tin cũ).
/// Máy chủ lùi mốc 5 phút nên cùng một tin có thể về nhiều lần ⇒ lọc theo <see cref="HvTin.Id"/>.</summary>
/// <summary>Khi nào khay tự bật app to vì nhiệm vụ mới (review PR #65). Lớp THUẦN, test được. Không bật khi: app đang hiện (chỉ tải lại,
/// không giật mục dưới tay Con), Con đang toàn màn hình / trình chiếu / họp (bật lên che mà phím vẫn vào cửa sổ dưới), vừa bật trong 5 phút.
/// Nhiệm vụ tới lúc máy khoá ⇒ giữ lại, bật khi máy mở khoá.</summary>
public sealed class BatNhiemVu
{
    public static readonly TimeSpan Gian = TimeSpan.FromMinutes(5);
    private DateTimeOffset _lan = DateTimeOffset.MinValue;

    /// <summary>Có nhiệm vụ mới tới lúc máy khoá, chưa bật.</summary>
    public bool ChoMoKhoa { get; private set; }

    /// <summary>Vừa nhận tin: <paramref name="coNvMoi"/> = có nhiệm vụ mới (<see cref="HocVienView.CoNhiemVuMoi"/>) ⇒ bật app không.</summary>
    public bool Nhan(bool coNvMoi, bool khoa, bool appDangHien, bool banRon, DateTimeOffset now)
    {
        if (!coNvMoi) return false;
        if (khoa) { ChoMoKhoa = true; return false; }
        return Thu(appDangHien, banRon, now);
    }

    /// <summary>Máy vừa mở khoá: có nhiệm vụ tới trong lúc khoá ⇒ bật app (một lần).</summary>
    public bool MoKhoa(bool appDangHien, bool banRon, DateTimeOffset now)
    {
        if (!ChoMoKhoa) return false;
        ChoMoKhoa = false;
        return Thu(appDangHien, banRon, now);
    }

    private bool Thu(bool appDangHien, bool banRon, DateTimeOffset now)
    {
        if (appDangHien || banRon || now - _lan < Gian) return false;
        _lan = now;
        return true;
    }
}

public sealed class TinTracker
{
    private readonly HashSet<string> _seen = new();
    private readonly Queue<string> _order = new();
    private const int Max = 300;

    public bool DaCoLanDau { get; private set; }
    /// <summary>Mốc <c>sau</c> cho lần hỏi kế (= <c>bay</c> máy chủ trả; null ⇒ hỏi 7 ngày gần nhất).</summary>
    public DateTimeOffset? Moc { get; private set; }

    /// <summary>06/11 (L13): đổi bé trên máy dùng chung ⇒ quên tin đã thấy của bé trước; lần hỏi kế là «lần đầu» của bé mới (không bật bóng báo tin cũ).</summary>
    public void DatLai()
    {
        _seen.Clear(); _order.Clear(); _daBao.Clear(); _daBaoOrder.Clear(); _thuHoi.Clear(); _thuHoiOrder.Clear(); Moc = null; DaCoLanDau = false;
    }

    /// <summary>#759: id tin khay ĐÃ BÁO Con (trả trong <see cref="Nhan"/>, không tính lần hỏi đầu nạp im) — giới hạn như <see cref="_seen"/>.</summary>
    private readonly HashSet<string> _daBao = new();
    private readonly Queue<string> _daBaoOrder = new();
    /// <summary>#759: id tin đã bị Ba Mẹ thu hồi (hoàn tác) — popup đang chờ tải không được mở nữa.</summary>
    private readonly HashSet<string> _thuHoi = new();
    private readonly Queue<string> _thuHoiOrder = new();

    /// <summary>#759: tin khay ĐÃ BÁO Con rồi bị Ba Mẹ hoàn tác ⇒ cần đóng popup + báo. Mỗi id một lần;
    /// tin chưa báo (hoàn tác trước khi khay hỏi tới, hoặc lần hỏi đầu chỉ nạp im) ⇒ bỏ qua — Con chưa từng thấy thì không cần báo.</summary>
    public List<HvThuHoi> ThuHoi(HvTinDs r)
    {
        var ra = new List<HvThuHoi>();
        foreach (var x in r.ThuHoi)
        {
            if (string.IsNullOrEmpty(x.Id)) continue;
            if (_thuHoi.Add(x.Id)) { _thuHoiOrder.Enqueue(x.Id); if (_thuHoiOrder.Count > Max) _thuHoi.Remove(_thuHoiOrder.Dequeue()); }
            if (_daBao.Remove(x.Id)) ra.Add(x);
        }
        return ra;
    }

    /// <summary>#759: tin này đã bị Ba Mẹ thu hồi (popup đang tải dở thì thôi không mở).</summary>
    public bool DaThuHoi(string? id) => id != null && _thuHoi.Contains(id);

    /// <summary>Nhận kết quả một lần hỏi → danh sách tin mới nên báo (rỗng ở lần đầu).</summary>
    public List<HvTin> Nhan(HvTinDs r)
    {
        var moi = new List<HvTin>();
        foreach (var t in r.Ds.OrderBy(x => x.Luc ?? DateTimeOffset.MinValue))
        {
            if (string.IsNullOrEmpty(t.Id) || !_seen.Add(t.Id)) continue;
            _order.Enqueue(t.Id);
            if (_order.Count > Max) _seen.Remove(_order.Dequeue());
            moi.Add(t);
        }
        if (r.Bay != null) Moc = r.Bay;
        var lanDau = !DaCoLanDau;
        DaCoLanDau = true;
        if (lanDau) return new List<HvTin>();
        foreach (var t in moi)
        {
            if (!_daBao.Add(t.Id)) continue;
            _daBaoOrder.Enqueue(t.Id);
            if (_daBaoOrder.Count > Max) _daBao.Remove(_daBaoOrder.Dequeue());
        }
        return moi;
    }
}

/// <summary>Đường được phép đi từ khay qua dịch vụ tới <c>api/device/…</c>. Khay là tiến trình của Con ⇒ chỉ cho đúng các đường học viên,
/// KHÔNG cho gọi đường tuỳ ý (khoá, gỡ, chính sách…) bằng token máy.</summary>
public static class HocVienPaths
{
    public const string Goc = "hoc-vien/";

    public static bool Allowed(string? method, string? path)
    {
        if (string.IsNullOrWhiteSpace(path)) return false;
        var m = (method ?? "").ToUpperInvariant();
        // 07/11 (V1): ví quà của bé đang đăng nhập — GET api/device/vi-qua (ngoài nhánh hoc-vien/), chỉ đọc, không tham số
        if (path == ViQuaMayView.Duong) return m == "GET";
        var q = path.IndexOf('?');
        var query = q >= 0 ? path[(q + 1)..] : "";
        var p = q >= 0 ? path[..q] : path;
        if ((m != "GET" && query.Length > 0) || !p.StartsWith(Goc, StringComparison.Ordinal) || query.Contains("..") || p.Contains("..")) return false;
        var s = p[Goc.Length..].Split('/');
        if (s.Any(x => x.Length == 0 || !x.All(c => char.IsLetterOrDigit(c) || c is '-' or '_'))) return false;
        return (m, s.Length) switch
        {
            // nhiem-vu?tuCham=1 (kèm việc AiiRob tự chấm) · 15/11: sao (sổ sao) — «xin vay» đi lệnh Request (mất mạng thì lưu chờ). Bỏ quy / doi-sao (quỹ ngày, đổi sao lấy giờ).
            ("GET", 1) => s[0] is "tong-quan" or "tin" or "cua-hang" or "nhiem-vu" or "sao" or "ke-hoach",
            // #1466 kế hoạch của con (docs/API-KE-HOACH.md): xem một bản · lập · lưu nháp · gửi · xoá
            ("GET", 2) => s[0] == "ke-hoach",
            ("POST", 1) => s[0] == "ke-hoach",
            ("POST", 2) => s[0] is "doi" or "ke-hoach",
            ("POST", 3) => (s[0] == "nhiem-vu" && s[2] == "bat-dau") || (s[0] == "luot" && s[2] == "nop") || (s[0] == "loi-khen" && s[2] == "phan-hoi")
                || (s[0] == "ke-hoach" && s[2] is ("gui" or "xoa")),
            _ => false,
        };
    }
}

/// <summary>Co ảnh bằng chứng cho vừa trần máy chủ (≤ 400 KB sau giải base64; khay nén về ≤ 300 KB).</summary>
public static class AnhBangChung
{
    public const int MaxCanh = 1280;
    public const int MaxByte = 300 * 1024;

    /// <summary>Kích thước mới giữ tỉ lệ, cạnh dài ≤ <paramref name="maxCanh"/>; không phóng to.</summary>
    public static (int W, int H) Fit(int w, int h, int maxCanh = MaxCanh)
    {
        if (w <= 0 || h <= 0) return (1, 1);
        var dai = Math.Max(w, h);
        if (dai <= maxCanh) return (w, h);
        var k = (double)maxCanh / dai;
        return (Math.Max(1, (int)Math.Round(w * k)), Math.Max(1, (int)Math.Round(h * k)));
    }
}
