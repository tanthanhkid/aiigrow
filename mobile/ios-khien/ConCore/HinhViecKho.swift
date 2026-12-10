// Sinh bởi scripts/xuat-hinh-viec.py từ mobile/src/lib/kho-hinh.ts (#1166, #1180) — KHÔNG sửa tay, sửa kho-hinh.ts rồi chạy lại.

/// Kho 55 hình việc của Ba Mẹ (mã `tasks.hinh`, vd «dan_piano») → tên icon Phosphor (ảnh «hv_<ic>» / HinhViec/<ic>.png).
/// Luật như `icHinhViec` (mobile/src/lib/kho-hinh.ts): việc tự chấm và mã CŨ giữ icon cũ ⇒ nil.
public enum HinhViecKho {
  public static let kho: [String: String] = [
    "sach": "sach",
    "cay_but": "but",
    "vo_ghi": "vo_ghi",
    "may_tinh": "may_bo_tui",
    "chu_abc": "chu_abc",
    "ngoai_ngu": "ngoai_ngu",
    "tu_duy": "tu_duy",
    "thi_nghiem": "thi_nghiem",
    "robot": "robot",
    "lap_trinh": "lap_trinh",
    "dan_piano": "dan_piano",
    "dan_guitar": "dan_guitar",
    "trong": "trong",
    "hat": "hat",
    "nhac": "nhac",
    "ve_tranh": "ve_tranh",
    "co_ve": "co_ve",
    "thu_cong": "thu_cong",
    "lego": "lego",
    "may_anh": "camera",
    "chay_bo": "chay",
    "boi": "boi",
    "bong_da": "bong_da",
    "bong_ro": "bong_ro",
    "da_cau_cau_long": "cau_long",
    "bong_ban": "bong_ban",
    "nhay_day": "nhay_day",
    "dap_xe": "dap_xe",
    "yoga": "yoga",
    "hit_dat_tap_ta": "ta",
    "quet_nha": "lau",
    "lau_nha": "binh_xit",
    "lau_ban": "lap_lanh_sach",
    "do_rac": "thung_rac",
    "may_giat": "may_giat",
    "phoi_do": "moc_ao",
    "gap_quan_ao": "ao_gap",
    "rua_chen": "chen",
    "nau_com": "noi",
    "nhat_rau": "la",
    "tuoi_cay": "giot_nuoc",
    "chau_cay": "chau_cay",
    "cho_thu_cung_an": "chan_thu",
    "di_cho": "gio_hang",
    "cham_ba_me": "tay_tim",
    "danh_rang": "rang",
    "tam_goi": "tam",
    "day_dung_gio": "bao_thuc",
    "di_ngu": "trang_ngu",
    "uong_nuoc": "ly_nuoc",
    "soan_cap": "ba_lo",
    "don_giuong": "giuong",
    "goi_ong_ba": "goi_dien",
    "viet_thiep": "phong_bi",
    "yeu_thuong": "tim",
  ]
  /// Mã gần nghĩa → mã trong kho.
  public static let biDanh: [String: String] = ["nau_an": "nau_com", "giat_do": "may_giat", "doc_sach": "sach", "tap_dan": "dan_piano", "the_thao": "bong_da"]
  /// Mã hình CŨ (bộ nhiệm vụ + form cũ) — giữ cách hiện trước #1166.
  public static let maCu: Set<String> = ["ao", "ban_an", "ban_chai", "ban_hoc", "bat", "but", "camera", "cap", "cay", "chay", "choi", "day", "lau", "ngu", "rac", "rau", "rob", "sach", "the_duc", "the_tu", "tim", "vo"]

  /// Icon kho của việc; nil ⇒ dùng icon như trước (tự chấm, mã cũ, mã lạ, không có mã).
  public static func ic(hinh: String?, bangChung: String?) -> String? {
    guard let h = hinh, !h.isEmpty, bangChung != "tu_dong", !maCu.contains(h) else { return nil }
    return kho[h] ?? biDanh[h].flatMap { kho[$0] }
  }
}
