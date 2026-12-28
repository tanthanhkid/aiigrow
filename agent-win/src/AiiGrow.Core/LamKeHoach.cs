namespace AiiGrow.Core;

/// <summary>#1466: con LÀM kế hoạch — mỗi việc hiện nút gì, câu tổng kết, khi nào tải lại, nói gì sau khi gửi bài. Cùng câu chữ với điện thoại (#1465).
/// Trạng thái và quyền gửi do máy chủ tính: ở đây chỉ đọc trangThai, tinhTrang, guiDuoc, không tự suy từ giờ máy.</summary>
public static class LamKeHoach
{
    public enum Loai { Khoe, Cho, Xong, Lo, Mo }

    /// <summary>Khoe là nút bấm được; còn lại chỉ báo trạng thái. Loi: lời Ba Mẹ hiện dưới việc.</summary>
    public sealed record Hang(Loai Loai, string Chu, string Phu, string? Loi = null, string? AiNoi = null);

    private static string DaGui(string cach) => cach == "ghi_am" ? "Con đã gửi bài thu tiếng" : cach == "van_ban" ? "Con đã gửi bài viết" : "Con đã gửi hình";
    private static string Noi(params string?[] x) => string.Join(" · ", x.Where(s => !string.IsNullOrEmpty(s)));
    private static string? Chu(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    /// <summary>Một việc trong kế hoạch đã duyệt. <paramref name="choMang"/>: bài của việc này còn nằm trên máy, chưa tới máy chủ.</summary>
    public static Hang HangViec(HvKeHoach kh, HvViecKh v, bool choMang = false)
    {
        var sao = v.Sao is > 0 ? (v.SoLan > 1 ? "mỗi lần " : "") + $"+{v.Sao} sao" : null;
        var cho = v.LuotCho.Count;
        var baiCho = cho > 0 ? $"Chờ Ba Mẹ xem {cho} bài" : null;
        if (choMang) return new Hang(Loai.Cho, "Chờ có mạng", "Bài còn trong máy, có mạng thì tự gửi");
        if (kh.TrangThai == "da_duyet") return new Hang(Loai.Mo, "Chưa tới ngày", Noi(KhNhapView.PhuViec(v), sao));
        if (kh.TrangThai == "het_han")
        {
            var phu = $"Đã làm {v.DaLam}/{v.SoLan} lần · được {v.SaoDuoc} sao";
            if (v.SoLanLo > 0) return new Hang(Loai.Lo, $"Lỡ {v.SoLanLo} lần", Noi(phu, baiCho));
            return cho > 0 ? new Hang(Loai.Cho, "Chờ Ba Mẹ xem", phu) : new Hang(Loai.Xong, "Xong", phu);
        }
        if (v.GuiDuoc)
        {
            var lam = v.LamLai != null && v.SoLan == 1 ? "Làm lại" : v.SoLan > 1 ? $"Đã làm {v.DaLam}/{v.SoLan} lần" : "Chưa làm";
            var (loi, ai) = v.LamLai is { } l ? (Chu(l.LoiNhan) ?? Chu(l.LyDo) ?? "Con làm lại việc này nhé.", "Ba Mẹ nhờ làm lại")
                : v.TuChoi is { } t ? (Chu(t.LyDo) ?? "Con làm lại rồi khoe nhé.", "Ba Mẹ chưa nhận bài trước")
                : ((string?)null, (string?)null);
            return new Hang(Loai.Khoe, "Khoe Ba Mẹ", Noi(lam, sao, baiCho), loi, ai);
        }
        if (v.TinhTrang == "xong") return new Hang(Loai.Xong, "Xong", $"{v.DaLam}/{v.SoLan} lần · được {v.SaoDuoc} sao");
        var gui = DaGui(v.Cach);
        return new Hang(Loai.Cho, "Chờ Ba Mẹ xem", v.SoLan > 1 ? $"Đã làm {v.DaLam}/{v.SoLan} lần · c{gui[1..]}" : gui);
    }

    /// <summary>Thẻ đầu màn; Ti = phần đã xong (0–1), chưa tới ngày thì không có thanh.</summary>
    public static (string To, string Nho, double? Ti) TheDau(HvKeHoach kh)
    {
        var ti = kh.TongLan > 0 ? Math.Clamp((double)kh.DaLam / kh.TongLan, 0, 1) : 0;
        if (kh.TrangThai == "da_duyet") return ($"Còn {kh.BatDauSau} ngày nữa bắt đầu", $"Từ {KhNgay.ThuNgay(kh.TuNgay)}, con mới khoe Ba Mẹ được.", null);
        if (kh.TrangThai == "het_han") return ($"Con được {kh.SaoDuoc} sao", "Kế hoạch hết hạn rồi nên không gửi thêm được.", ti);
        return ($"Còn {kh.ConNgay} ngày", $"Xong {kh.DaLam}/{kh.TongLan} lần · được {kh.SaoDuoc}/{kh.SaoToiDa ?? 0} sao", ti);
    }

    /// <summary>Grow nói gì khi kế hoạch đã hết hạn.</summary>
    public static string CauKetQua(HvKeHoach kh)
    {
        if (!kh.DaDuyet) return "Kế hoạch này hết hạn khi Ba Mẹ chưa duyệt. Con chọn lại rồi gửi nhé.";
        if (kh.DaLam >= kh.TongLan) return $"Con làm xong cả {kh.TongLan} lần. Giỏi lắm!";
        if (kh.DaLam > 0) return $"Con làm xong {kh.DaLam}/{kh.TongLan} lần. Giỏi lắm!";
        return kh.Viec.Any(v => v.LuotCho.Count > 0) ? "Ba Mẹ còn đang xem bài của con." : "Lần này con chưa làm xong việc nào. Mình thử lại nhé!";
    }

    public static string CauLamToi(HvKeHoach kh) => kh.Loai == KhNgay.LoaiNgay ? KhNgay.CauLamLuc(kh) : $"Làm hôm nào cũng được, miễn xong trước hết {KhNgay.ThuNgay(kh.DenNgay)}.";

    // ---- danh sách

    public static IReadOnlyList<HvKeHoach> DangLam(IEnumerable<HvKeHoach> ds) => ds.Where(x => x.TrangThai == "dang_lam").OrderBy(x => x.DenNgay, StringComparer.Ordinal).ToList();
    public static IReadOnlyList<HvKeHoach> SapToi(IEnumerable<HvKeHoach> ds)
        => ds.Where(x => x.TrangThai is "nhap" or "cho_duyet" or "can_sua" or "da_duyet").OrderBy(x => x.TuNgay, StringComparer.Ordinal).ToList();

    /// <summary>«Kế hoạch đã lập»: đang làm trước, rồi đã hết hạn, mới trước. Kế hoạch sắp tới nằm ở danh sách chính.</summary>
    public static IReadOnlyList<HvKeHoach> DaLap(IEnumerable<HvKeHoach> ds) => ds.Where(x => x.TrangThai is "dang_lam" or "het_han")
        .OrderBy(x => x.TrangThai == "dang_lam" ? 0 : 1).ThenByDescending(x => x.DenNgay, StringComparer.Ordinal).ToList();

    public static int SoViec(HvKeHoach kh) => kh.Viec.Count(v => !v.BaMeBo);
    public static int SoCanSua(HvKeHoach kh) => kh.Viec.Count(v => v.CanSua);

    /// <summary>Chữ trên viên trạng thái ở danh sách.</summary>
    public static string Nhan(HvKeHoach kh) => kh.TrangThai switch
    {
        "nhap" => "Bản nháp",
        "cho_duyet" => "Chờ duyệt",
        "can_sua" => $"Cần sửa {SoCanSua(kh)} việc",
        "dang_lam" => $"Còn {kh.ConNgay} ngày",
        "het_han" => $"Hết hạn {KhNgay.NgayThang(kh.DenNgay)}",
        _ => kh.BatDauSau == 1 ? "Mai bắt đầu" : $"Còn {kh.BatDauSau} ngày nữa",
    };

    public static string Phu(HvKeHoach kh)
    {
        var n = $"{SoViec(kh)} việc";
        return kh.TrangThai switch
        {
            "dang_lam" => $"Xong {kh.DaLam}/{kh.TongLan} lần",
            "cho_duyet" => KhNgay.LucNha(kh.GuiLuc, kh) is { Length: > 0 } luc ? $"{n} · gửi lúc {luc}" : n,
            "can_sua" => n + " · Ba Mẹ nhờ sửa",
            "nhap" => n + " · chưa gửi Ba Mẹ",
            _ => n + " · Ba Mẹ duyệt rồi",
        };
    }

    /// <summary>«1 tuần · 3 việc · được 35 sao».</summary>
    public static string PhuDaLap(HvKeHoach kh)
    {
        var chung = $"{KhNgay.TenLoai(kh.Loai)} · {SoViec(kh)} việc";
        return kh.TrangThai != "het_han" ? chung : chung + (kh.DaDuyet ? $" · được {kh.SaoDuoc} sao" : " · chưa được duyệt");
    }

    public static string CauXoa(HvKeHoach kh) => $"Xóa rồi thì không chọn lại được. {(kh.SaoDuoc > 0 ? $"{kh.SaoDuoc} sao" : "Sao")} con đã được vẫn còn.";

    // ---- màn một kế hoạch sau khi gửi

    /// <summary>Đầu màn khi kế hoạch chưa duyệt (chờ duyệt / nhờ sửa / hết hạn mà chưa duyệt): tiêu đề, linh vật, câu Grow nói.</summary>
    public static (string Tieu, string Rob, string Noi) Dau(HvKeHoach kh) => kh.TrangThai switch
    {
        "can_sua" => ("Ba Mẹ nhờ sửa", "chi", $"Ba Mẹ muốn con sửa {SoCanSua(kh)} việc."),
        "het_han" => (KhNgay.TachTieu(kh).Ten, "nghi", CauKetQua(kh)),
        _ => kh.Ban > 1 ? ("Đã gửi lại", "cho", "Ba Mẹ sẽ xem bản con vừa sửa!") : ("Đã gửi Ba Mẹ", "cho", "Ba Mẹ đang xem kế hoạch của con!"),
    };

    /// <summary>«Ba Mẹ để hôm khác: Vẽ một bức tranh.» — việc bị bỏ lúc duyệt; không có ⇒ null.</summary>
    public static string? CauBaMeBo(HvKeHoach kh)
    {
        var bo = kh.Viec.Where(v => v.BaMeBo).Select(v => v.Ten).ToList();
        return bo.Count == 0 ? null : $"Ba Mẹ để hôm khác: {string.Join(", ", bo)}.";
    }

    /// <summary>«Mẹ Lan · 19:42».</summary>
    public static string AiNhoSua(HvKeHoach kh) => Noi(Chu(kh.NguoiXuLy) ?? "Ba Mẹ", KhNgay.LucNha(kh.XuLyLuc, kh));

    // ---- tải lại lúc qua 0 giờ

    private static readonly TimeSpan ChoLau = TimeSpan.FromMinutes(5), ChoLai = TimeSpan.FromMinutes(1), ChoTraLoi = TimeSpan.FromSeconds(15);

    /// <summary>Bao lâu nữa thì tải lại để trạng thái tự đổi. <paramref name="bay"/> là giờ máy, có thể lệch giờ máy chủ ⇒ máy chạy chậm vẫn hỏi lại ít nhất
    /// 5 phút một lần; máy chạy nhanh, tới mốc mà máy chủ chưa đổi thì mỗi phút hỏi lại. Đang mở kế hoạch chờ Ba Mẹ duyệt, hoặc có bài chờ Ba Mẹ xem ⇒ 15 giây.</summary>
    public static TimeSpan ChoTaiLai(IEnumerable<HvKeHoach> ds, HvKeHoach? dangMo, DateTimeOffset bay)
    {
        if (dangMo?.TrangThai == "cho_duyet" || dangMo?.Viec.Any(v => v.LuotCho.Count > 0) == true) return ChoTraLoi;
        var gan = ds.Where(x => x.TrangThai is not ("het_han" or "nhap")).Select(x => (x.TrangThai == "da_duyet" ? x.BatDauLuc : x.Han) - bay).Where(x => x != null).DefaultIfEmpty(null).Min();
        if (gan is not { } g) return ChoLau;
        if (g <= TimeSpan.Zero) return ChoLai;
        var cho = g + TimeSpan.FromSeconds(1);
        return cho < ChoLau ? cho : ChoLau;
    }

    // ---- gửi bài

    /// <summary>Máy chủ trả lỗi <paramref name="ma"/> khi gửi bài. da_nop mà bài đã tới thì màn gọi <see cref="HocVienView.NopDaToi"/> trước; tới đây = lượt đã đóng (bị từ chối, hết hạn) ⇒ tải lại kế hoạch rồi khoe lượt mới.
    /// Bài không thể gửi được nữa ⇒ câu nói vì sao. Lỗi khác ⇒ null: ở lại cửa sổ gửi để con sửa hoặc bấm lại.</summary>
    public static string? CauDongGui(string? ma) => ma switch
    {
        "qua_han" => "Kế hoạch đã hết hạn nên không gửi thêm được nữa. Sao con đã được vẫn còn nhé.",
        "du_so_lan" => "Việc này con đã gửi đủ số lần rồi.",
        "chua_toi_ngay" => "Chưa tới ngày làm kế hoạch này. Tới ngày con khoe Ba Mẹ nhé.",
        "khong_thay" => "Việc này không còn trong kế hoạch nữa.",
        "da_nop" => "Bài này không gửi thêm được. Con xem lại việc này trong kế hoạch nhé.",
        _ => null,
    };
    public const string DaGuiBai = "Gửi rồi! Ba Mẹ sẽ xem bài của con.";
    public const string ChoMang = "Mất mạng rồi. Bài của con vẫn còn trong máy, có mạng thì tự gửi nhé.";

    /// <summary>Việc của kế hoạch dưới dạng «nhiệm vụ» để dùng lại cửa sổ gửi bài: đúng một cách khoe con đã chọn khi lập.</summary>
    public static HvNhiemVu ThanhNhiemVu(HvViecKh v, string luot)
    {
        var lai = v.LamLai?.Luot == luot ? v.LamLai : null;
        return new HvNhiemVu
        {
            Id = v.TaskId ?? v.Id, Ten = v.Ten, Diem = v.Sao ?? 0, Sao = v.Sao, BangChung = v.Cach, Luot = luot,
            TrangThai = lai != null ? "can_bo_sung" : "dang_lam", LamLai = lai != null, LoiNhan = lai?.LoiNhan, LyDo = lai?.LyDo,
        };
    }
}
