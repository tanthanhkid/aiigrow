// #1136: «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi bé mở máy — CHỈ là nhắc nhở, không đổi luật khoá.
// Hợp đồng chung mọi máy Con: máy chủ gửi `hoiNhiemVu: Bool` ở gốc dong-bo (công tắc Ba Mẹ bật theo bé, mặc định tắt; máy chủ cũ không có ⇒ false);
// câu trả lời gửi `POST api/device/hoi-nhiem-vu {luaChon, noiDung, luc, ma, con?}` — mất mạng ⇒ hàng đợi trên máy, `ma` cố định, `luc` lúc trả lời.
// Phần thuần (đếm chữ, chữ giao diện, quyết định khi nào hỏi, thân gửi) ở đây để test; khay (HoiNhiemVuViews.swift) chỉ nối macOS.
import Foundation

public enum HoiNhiemVu {
  /// Khoá màn hình / ngủ ít nhất chừng này rồi mở lại = «mở máy» ⇒ hỏi lại. Một chỗ, dễ đổi.
  public static let nguongKhoaGiay: TimeInterval = 30 * 60
  /// Ít hơn 5 chữ coi như chưa trả lời ⇒ sang bước «Con chắc là…».
  public static let soChuToiThieu = 5
  /// Nội dung gửi tối đa (ký tự) — ô gõ cũng chặn ở mức này.
  public static let toiDaKyTu = 1000          // = NOI_DUNG_TOI_DA máy chủ

  // Chữ giao diện — ĐÚNG CHỮ theo hợp đồng #1136 (giống mọi máy Con).
  public static let tieu = "Con nghĩ còn nhiệm vụ nào con chưa làm không?"
  public static let phu = "Con ghi lại để Ba Mẹ cùng xem nhé."
  public static let goiY = "Ví dụ: Bài tập Toán trang 25, học thuộc bài Tiếng Việt"
  public static let nutXong = "Xong"
  public static let tieuChac = "Con chắc là không còn nhiệm vụ nào ở trường chứ?"
  public static let nutChac = "Có, con chắc"
  public static let nutLamTrenMay = "Có, con làm trên máy"
  public static let nutDeSau = "Thôi, để con hoàn thành trước đã"
  public static let nutQuayLai = "Quay lại ghi nhiệm vụ"

  public enum LuaChon: String, Codable, CaseIterable, Sendable {
    case coViec = "co_viec", chacKhong = "chac_khong", lamTrenMay = "lam_tren_may", deSau = "de_sau"
  }

  /// Số chữ = số dãy chữ cái / dấu / chữ số `[\p{L}\p{M}\p{N}]+` sau chuẩn hoá NFC — khớp máy chủ #1223 (dấu câu không phải chữ:
  /// «. . . . .» = 0 chữ). Rỗng ⇒ 0.
  public static func demChu(_ s: String) -> Int {
    let n = s.precomposedStringWithCanonicalMapping
    return demChuRe.numberOfMatches(in: n, range: NSRange(n.startIndex..., in: n))
  }
  private static let demChuRe = try! NSRegularExpression(pattern: "[\\p{L}\\p{M}\\p{N}]+")

  /// Đủ ≥ 5 chữ ⇒ «Xong» gửi `co_viec`; thiếu ⇒ bước 2.
  public static func duChu(_ s: String) -> Bool { demChu(s) >= soChuToiThieu }

  /// `hoiNhiemVu` ở gốc phản hồi dong-bo / nhip — thiếu / sai kiểu (máy chủ cũ) ⇒ false.
  public static func doc(_ o: [String: Any]) -> Bool { (o["hoiNhiemVu"] as? Bool) ?? false }
}

/// Một câu trả lời của bé (lưu hàng đợi khi mất mạng). `con` = bé đang dùng lúc trả lời (máy dùng chung) — luôn gửi kèm.
public struct TraLoiNhiemVu: Codable, Equatable, Sendable {
  public var ma: String
  public var luaChon: String
  public var noiDung: String
  public var luc: Date
  public var con: String?
  public init(ma: String = UUID().uuidString, luaChon: HoiNhiemVu.LuaChon, noiDung: String, luc: Date, con: String?) {
    self.ma = ma; self.luaChon = luaChon.rawValue; self.noiDung = noiDung; self.luc = luc; self.con = con
  }

  /// Dựng từ lời khay gửi (khay chạy dưới tài khoản Con — không tin): lựa chọn lạ / mã rỗng / `co_viec` thiếu chữ ⇒ nil. Nội dung cắt gọn.
  public static func tao(luaChon: String, noiDung: String, ma: String, luc: Date, con: String?) -> TraLoiNhiemVu? {
    guard let lc = HoiNhiemVu.LuaChon(rawValue: luaChon) else { return nil }
    let m = ma.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !m.isEmpty, m.count <= 100 else { return nil }
    let nd = String(noiDung.trimmingCharacters(in: .whitespacesAndNewlines).prefix(HoiNhiemVu.toiDaKyTu))
    if lc == .coViec, !HoiNhiemVu.duChu(nd) { return nil }
    return TraLoiNhiemVu(ma: m, luaChon: lc, noiDung: nd, luc: luc, con: (con?.isEmpty ?? true) ? nil : con)
  }

  /// Thân `POST api/device/hoi-nhiem-vu`. Luôn kèm `con` (bé đã trả lời) khi biết — gửi bù lúc bé khác đang dùng máy vẫn ghi đúng bé
  /// (máy riêng / máy chủ chưa có PIN theo bé ⇒ không có `con`, máy chủ lấy bé của máy).
  public func than() -> [String: Any] {
    var t: [String: Any] = ["luaChon": luaChon, "noiDung": noiDung, "luc": NgayGio.viet(luc), "ma": ma]
    if let con, !con.isEmpty { t["con"] = con }
    return t
  }
}

/// Khay quyết định KHI NÀO hiện màn hỏi (thuần, test được). Sự kiện «mở máy»: khay khởi động trong phiên đăng nhập, bé đăng nhập trên máy dùng chung
/// (bé đang dùng đổi sang một bé), mở khoá màn hình / máy thức sau khi khoá / ngủ ≥ 30 phút. Có sự kiện ⇒ chờ trạng thái daemon: bé (không phải Ba Mẹ,
/// không phải màn chọn tên) + `hoiNhiemVu == true` ⇒ hiện; `false` ⇒ bỏ; chưa biết (`nil`: daemon cũ / chưa đồng bộ cho bé này) ⇒ chờ tối đa `choToiDaGiay`.
public struct BoHenHoiNhiemVu: Equatable, Sendable {
  public static let choToiDaGiay: TimeInterval = 10 * 60
  /// Mốc sự kiện «mở máy» chưa xử lý.
  public private(set) var choTu: Date?
  /// Lúc màn hình bắt đầu khoá / máy bắt đầu ngủ.
  public private(set) var khoaTu: Date?
  private var daThay = false
  private var beTruoc: String?
  /// Lượt trước là Ba Mẹ đang dùng máy (`nguoiDung == "ba_me"`) — Ba Mẹ trả máy lại cho bé không phải «bé đăng nhập».
  private var baMeTruoc = false

  public init() {}

  public mutating func khoiDong(now: Date) { choTu = now }
  /// Ba Mẹ mở bảng nhập mã / đang dùng máy ⇒ bỏ lượt hỏi đang chờ (không gửi gì); Ba Mẹ trả máy lại cho bé cũng không hỏi lại lượt này.
  public mutating func baMeMo() { choTu = nil; baMeTruoc = true }
  public mutating func khoa(now: Date) { if khoaTu == nil { khoaTu = now } }
  /// Mở khoá màn hình / máy thức / quay lại phiên: khoá đủ lâu ⇒ coi như mở máy.
  public mutating func moKhoa(now: Date) {
    guard let k = khoaTu else { return }
    khoaTu = nil
    if now.timeIntervalSince(k) >= HoiNhiemVu.nguongKhoaGiay { choTu = now }
  }

  /// Khoá của bé đang dùng theo trạng thái daemon: "" = máy riêng / máy chủ chưa có PIN theo bé; nil = không phải bé (chưa ai vào, Ba Mẹ dùng, phiên khác).
  public static func khoaBe(_ t: TrangThai) -> String? {
    guard t.laPhienCon, t.daGhep else { return nil }
    switch t.nguoiDung {
    case nil: return ""
    case "con"?: return t.beId ?? ""
    default: return nil
    }
  }

  /// Mỗi lần khay nhận trạng thái (`nil` = mất kết nối daemon ⇒ giữ nguyên). true = hiện màn hỏi NGAY.
  public mutating func xet(_ t: TrangThai?, now: Date) -> Bool {
    guard let t else { return false }
    let be = BoHenHoiNhiemVu.khoaBe(t)
    let laBaMe = t.laPhienCon && t.nguoiDung == "ba_me"
    // bé vừa đăng nhập (từ màn chọn tên / bé khác); Ba Mẹ trả máy thẳng cho bé ⇒ không tính là mở máy
    if daThay, let be, be != beTruoc, !baMeTruoc { choTu = now }
    daThay = true; beTruoc = be
    if laBaMe { baMeMo(); return false }                      // Ba Mẹ đang dùng ⇒ bỏ lượt hỏi
    baMeTruoc = false
    guard let c = choTu else { return false }
    if now.timeIntervalSince(c) > BoHenHoiNhiemVu.choToiDaGiay { choTu = nil; return false }
    guard be != nil else { return false }                     // màn chọn tên / Ba Mẹ đang dùng ⇒ không hỏi (chờ bé vào)
    switch t.hoiNhiemVu {
    case nil: return false
    case false?: choTu = nil; return false
    case true?: choTu = nil; return true
    }
  }
}
