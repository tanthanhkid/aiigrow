// #981 (thuộc #968): chữ giờ trên app Con iOS theo GIỜ GIA ĐÌNH (`tz` của chính sách; tên sai / trống ⇒ giờ máy) — cùng chữ với
// agent-win GioHienThi.cs, agent-mac GioHienThi.swift, agent-android logic/GioHienThi.kt.
// Thuần: mốc «bây giờ» và múi giờ truyền vào (test không dùng đồng hồ thật).
import Foundation

public enum GioHienThi {
  public static let khoaToiKhiBaMeMo = "Khoá tới khi Ba Mẹ mở"

  /// Múi gia đình: tên IANA của chính sách; trống / tra không được ⇒ nil (= giờ máy).
  public static func mui(tz: String?) -> TimeZone? {
    guard let t = tz?.trimmingCharacters(in: .whitespaces), !t.isEmpty else { return nil }
    return TimeZone(identifier: t)
  }

  /// Giờ tin nhắn: hôm nay «20:15» · hôm qua «Hôm qua 20:15» · cũ hơn «02/12 08:30» · khác năm «02/12/2025 08:30».
  public static func tin(_ luc: Date, bayGio: Date, mui: TimeZone?) -> String {
    let l = phan(luc, mui), n = phan(bayGio, mui)
    if l.ngay == n.ngay { return l.gio }
    if l.ngay == ngayLech(n.ngay, -1, mui) { return "Hôm qua " + l.gio }
    return ngayThang(l, n) + " " + l.gio
  }

  /// Như `tin(_:bayGio:mui:)` nhưng đọc chuỗi ISO của máy chủ; trống / sai định dạng ⇒ nil (không ghi giờ).
  public static func tin(iso: String?, bayGio: Date, mui: TimeZone?) -> String? {
    NgayISO.doc(iso).map { tin($0, bayGio: bayGio, mui: mui) }
  }

  /// Dòng «Khoá tới …» trên màn Ba Mẹ khoá, theo `khoaHetLuc` của chính sách:
  /// cùng ngày «Khoá tới 21:00» · sáng mai «Khoá tới 06:30 sáng mai» · chiều / tối mai «Khoá tới 14:00 ngày mai» · xa hơn «Khoá tới 05/12 06:30»;
  /// `khoaHetLuc` rỗng ⇒ «Khoá tới khi Ba Mẹ mở».
  /// → nil khi KHÔNG biết hạn (máy chủ cũ không gửi trường) hoặc hạn đã qua (máy chưa đồng bộ lại) — không đoán.
  public static func khoaToi(het: Date?, biet: Bool, bayGio: Date, mui: TimeZone?) -> String? {
    guard biet else { return nil }
    guard let h = het else { return khoaToiKhiBaMeMo }
    guard h > bayGio else { return nil }
    let l = phan(h, mui), n = phan(bayGio, mui)
    if l.ngay == n.ngay { return "Khoá tới " + l.gio }
    if l.ngay == ngayLech(n.ngay, 1, mui) { return "Khoá tới " + l.gio + (l.gioSo < 12 ? " sáng mai" : " ngày mai") }
    return "Khoá tới " + ngayThang(l, n) + " " + l.gio
  }

  // MARK: nội bộ

  private struct Phan { var ngay: DateComponents; var gio: String; var gioSo: Int }

  private static func lich(_ mui: TimeZone?) -> Calendar {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = mui ?? .current
    return c
  }

  private static func phan(_ d: Date, _ mui: TimeZone?) -> Phan {
    let c = lich(mui).dateComponents([.year, .month, .day, .hour, .minute], from: d)
    return Phan(ngay: DateComponents(year: c.year, month: c.month, day: c.day),
                gio: String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0), gioSo: c.hour ?? 0)
  }

  /// Ngày lệch `n` ngày theo lịch của múi (qua tháng / năm đúng).
  private static func ngayLech(_ ngay: DateComponents, _ n: Int, _ mui: TimeZone?) -> DateComponents {
    let c = lich(mui)
    var g = ngay; g.hour = 12
    guard let d = c.date(from: g), let k = c.date(byAdding: .day, value: n, to: d) else { return ngay }
    let r = c.dateComponents([.year, .month, .day], from: k)
    return DateComponents(year: r.year, month: r.month, day: r.day)
  }

  /// «02/12», khác năm với bây giờ thì «02/12/2025».
  private static func ngayThang(_ l: Phan, _ n: Phan) -> String {
    let dm = String(format: "%02d/%02d", l.ngay.day ?? 0, l.ngay.month ?? 0)
    return l.ngay.year == n.ngay.year ? dm : dm + "/" + String(l.ngay.year ?? 0)
  }
}

/// #981: mục «Thông tin máy» ở app Con — số bản app, tên máy, ai đang dùng (Ba Mẹ / AiiLab hỗ trợ đọc được ngay).
/// Cùng chữ với agent-win / agent-mac / agent-android. (Tên `ThongTinMay` đã dùng cho bản ghi ghép máy trong KhoChung.)
public enum MucThongTinMay {
  public static let tieu = "Thông tin máy"

  public struct Dong: Equatable {
    public var nhan: String
    public var giaTri: String
    public init(_ nhan: String, _ giaTri: String) { self.nhan = nhan; self.giaTri = giaTri }
    /// «Bản app: 0.2.0 (2)».
    public var chu: String { nhan + ": " + giaTri }
  }

  /// Ba dòng: «Bản app» · «Tên máy» · «Đang dùng».
  /// - nguoiDung: «ba_me» ⇒ «Ba Mẹ»; «chua» (máy chung chưa ai vào — tên bé có thể còn của lượt trước) ⇒ «Chưa có bé nào»; khác ⇒ tên bé.
  public static func dong(ban: String?, tenMay: String?, tenBe: String?, nguoiDung: String?) -> [Dong] {
    func sach(_ s: String?) -> String? { s.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.flatMap { $0.isEmpty || $0 == "null" ? nil : $0 } }
    let dung: String
    if nguoiDung == "ba_me" { dung = "Ba Mẹ" }
    else if nguoiDung == "chua" { dung = "Chưa có bé nào" }
    else { dung = sach(tenBe) ?? "Chưa có bé nào" }
    return [Dong("Bản app", sach(ban) ?? "—"), Dong("Tên máy", sach(tenMay) ?? "Máy này"), Dong("Đang dùng", dung)]
  }

  /// Số bản từ Info.plist: «0.2.0 (2)» (bản build trong ngoặc); thiếu build thì chỉ số bản.
  public static func ban(info: [String: Any]?) -> String? {
    let v = (info?["CFBundleShortVersionString"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    let b = (info?["CFBundleVersion"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    guard let v else { return b }
    return b.map { "\(v) (\($0))" } ?? v
  }
}

/// #981: `chinhSach.khoaHetLuc` của máy chủ — phân biệt THIẾU trường (máy chủ cũ ⇒ không ghi hạn) với `null` (khoá không hạn).
public enum HanKhoa: Codable, Equatable {
  case khongBiet
  case khongHan
  case den(Date)

  public init(from decoder: Decoder) throws {
    let c = try decoder.singleValueContainer()
    if c.decodeNil() { self = .khongHan; return }
    self = (try? c.decode(String.self)).flatMap(NgayISO.doc).map(HanKhoa.den) ?? .khongBiet
  }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.singleValueContainer()
    switch self {
    case .khongBiet: try c.encode("")
    case .khongHan: try c.encodeNil()
    case .den(let d): try c.encode(NgayISO.viet(d))
    }
  }
}

extension KeyedDecodingContainer {
  /// Decodable tự sinh gọi hàm này cho thuộc tính kiểu `HanKhoa`: thiếu khoá ⇒ `.khongBiet` (không ném lỗi như `decode` thường).
  public func decode(_ type: HanKhoa.Type, forKey key: Key) throws -> HanKhoa {
    guard contains(key) else { return .khongBiet }
    if (try? decodeNil(forKey: key)) == true { return .khongHan }
    return (try? decode(String.self, forKey: key)).flatMap(NgayISO.doc).map(HanKhoa.den) ?? .khongBiet
  }
}
