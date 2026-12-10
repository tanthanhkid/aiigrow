// Sinh bởi scripts/xuat-hinh-viec.py từ mobile/src/lib/kho-hinh.ts (#1166, #1180) — KHÔNG sửa tay, sửa kho-hinh.ts rồi chạy lại.
namespace AiiGrow.Core;

/// <summary>Kho 55 hình việc của Ba Mẹ (mã `tasks.hinh`, vd «dan_piano») → tên icon Phosphor (Assets/hinhviec, nhúng «icon3d.hv_&lt;ic&gt;.png»).
/// Luật như `icHinhViec` (mobile/src/lib/kho-hinh.ts): việc tự chấm và mã CŨ giữ icon cũ ⇒ null.</summary>
public static class HinhViecKho
{
    public static readonly IReadOnlyDictionary<string, string> Kho = new Dictionary<string, string>
    {
        ["sach"] = "sach",
        ["cay_but"] = "but",
        ["vo_ghi"] = "vo_ghi",
        ["may_tinh"] = "may_bo_tui",
        ["chu_abc"] = "chu_abc",
        ["ngoai_ngu"] = "ngoai_ngu",
        ["tu_duy"] = "tu_duy",
        ["thi_nghiem"] = "thi_nghiem",
        ["robot"] = "robot",
        ["lap_trinh"] = "lap_trinh",
        ["dan_piano"] = "dan_piano",
        ["dan_guitar"] = "dan_guitar",
        ["trong"] = "trong",
        ["hat"] = "hat",
        ["nhac"] = "nhac",
        ["ve_tranh"] = "ve_tranh",
        ["co_ve"] = "co_ve",
        ["thu_cong"] = "thu_cong",
        ["lego"] = "lego",
        ["may_anh"] = "camera",
        ["chay_bo"] = "chay",
        ["boi"] = "boi",
        ["bong_da"] = "bong_da",
        ["bong_ro"] = "bong_ro",
        ["da_cau_cau_long"] = "cau_long",
        ["bong_ban"] = "bong_ban",
        ["nhay_day"] = "nhay_day",
        ["dap_xe"] = "dap_xe",
        ["yoga"] = "yoga",
        ["hit_dat_tap_ta"] = "ta",
        ["quet_nha"] = "lau",
        ["lau_nha"] = "binh_xit",
        ["lau_ban"] = "lap_lanh_sach",
        ["do_rac"] = "thung_rac",
        ["may_giat"] = "may_giat",
        ["phoi_do"] = "moc_ao",
        ["gap_quan_ao"] = "ao_gap",
        ["rua_chen"] = "chen",
        ["nau_com"] = "noi",
        ["nhat_rau"] = "la",
        ["tuoi_cay"] = "giot_nuoc",
        ["chau_cay"] = "chau_cay",
        ["cho_thu_cung_an"] = "chan_thu",
        ["di_cho"] = "gio_hang",
        ["cham_ba_me"] = "tay_tim",
        ["danh_rang"] = "rang",
        ["tam_goi"] = "tam",
        ["day_dung_gio"] = "bao_thuc",
        ["di_ngu"] = "trang_ngu",
        ["uong_nuoc"] = "ly_nuoc",
        ["soan_cap"] = "ba_lo",
        ["don_giuong"] = "giuong",
        ["goi_ong_ba"] = "goi_dien",
        ["viet_thiep"] = "phong_bi",
        ["yeu_thuong"] = "tim",
    };

    /// <summary>Mã gần nghĩa → mã trong kho.</summary>
    public static readonly IReadOnlyDictionary<string, string> BiDanh = new Dictionary<string, string> { ["nau_an"] = "nau_com", ["giat_do"] = "may_giat", ["doc_sach"] = "sach", ["tap_dan"] = "dan_piano", ["the_thao"] = "bong_da" };

    /// <summary>Mã hình CŨ (bộ nhiệm vụ + form cũ) — giữ cách hiện trước #1166.</summary>
    public static readonly IReadOnlySet<string> MaCu = new HashSet<string> { "ao", "ban_an", "ban_chai", "ban_hoc", "bat", "but", "camera", "cap", "cay", "chay", "choi", "day", "lau", "ngu", "rac", "rau", "rob", "sach", "the_duc", "the_tu", "tim", "vo" };

    /// <summary>Icon kho của việc; null ⇒ dùng icon như trước (tự chấm, mã cũ, mã lạ, không có mã).</summary>
    public static string? Ic(string? hinh, string? bangChung)
    {
        if (string.IsNullOrEmpty(hinh) || bangChung == "tu_dong" || MaCu.Contains(hinh)) return null;
        if (Kho.TryGetValue(hinh, out var ic)) return ic;
        return BiDanh.TryGetValue(hinh, out var ma) && Kho.TryGetValue(ma, out ic) ? ic : null;
    }
}
