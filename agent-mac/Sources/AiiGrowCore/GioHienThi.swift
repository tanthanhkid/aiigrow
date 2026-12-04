// #979 (thuộc #968): chữ giờ trên app Con theo GIỜ GIA ĐÌNH (`tz` của policy; không có ⇒ giờ máy) — cùng chữ với agent-win GioHienThi.cs.
// Thuần: mốc «bây giờ» và múi giờ truyền vào (test không dùng đồng hồ thật).
import Foundation

public enum GioHienThi {
  public static let khoaToiKhiBaMeMo = "Khoá tới khi Ba Mẹ mở"

  /// Múi gia đình: tên IANA, không tra được thì độ lệch dự phòng (phút); không có gì ⇒ nil (= giờ máy).
  public static func mui(tz: String?, tzPhut: Int?) -> TimeZone? {
    if let t = tz?.trimmingCharacters(in: .whitespaces), !t.isEmpty, let m = TimeZone(identifier: t) { return m }
    if let p = tzPhut, abs(p) <= 18 * 60 { return TimeZone(secondsFromGMT: p * 60) }
    return nil
  }

  /// Giờ tin nhắn: hôm nay «20:15» · hôm qua «Hôm qua 20:15» · cũ hơn «02/12 08:30» · khác năm «02/12/2025 08:30».
  public static func tin(_ luc: Date, bayGio: Date, mui: TimeZone?) -> String {
    let l = phan(luc, mui), n = phan(bayGio, mui)
    if l.ngay == n.ngay { return l.gio }
    if l.ngay == ngayLech(n.ngay, -1, mui) { return "Hôm qua " + l.gio }
    return ngayThang(l, n) + " " + l.gio
  }

  /// Dòng «Khoá tới …» trên màn khoá Ba Mẹ khoá, theo `khoaHetLuc` của policy:
  /// cùng ngày «Khoá tới 21:00» · sáng mai «Khoá tới 06:30 sáng mai» · chiều/tối mai «Khoá tới 14:00 ngày mai» · xa hơn «Khoá tới 05/12 06:30»;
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

/// #979: mục «Thông tin máy» ở app Con — số bản app, tên máy, ai đang dùng (Ba Mẹ / AiiLab hỗ trợ đọc được ngay). Cùng chữ với agent-win ThongTinMayView.
public enum ThongTinMay {
  public static let tieu = "Thông tin máy"

  public struct Dong: Equatable {
    public var nhan: String
    public var giaTri: String
    public init(_ nhan: String, _ giaTri: String) { self.nhan = nhan; self.giaTri = giaTri }
    /// «Bản app: 0.1.18» — menu khay / chỗ hẹp.
    public var chu: String { nhan + ": " + giaTri }
  }

  /// Ba dòng: «Bản app» · «Tên máy» · «Đang dùng».
  /// - nguoiDung: `TrangThai.nguoiDung` — «ba_me» ⇒ «Ba Mẹ»; «chua» (máy chung chưa ai đăng nhập — tên bé có thể còn của lượt trước) ⇒ «Chưa có bé nào».
  public static func dong(ban: String?, tenMay: String?, tenBe: String?, nguoiDung: String?) -> [Dong] {
    func sach(_ s: String?) -> String? { s.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.flatMap { $0.isEmpty ? nil : $0 } }
    let dung: String
    if nguoiDung == "ba_me" { dung = "Ba Mẹ" }
    else if nguoiDung == "chua" { dung = "Chưa có bé nào" }
    else { dung = sach(tenBe) ?? "Chưa có bé nào" }
    return [Dong("Bản app", sach(ban) ?? "—"), Dong("Tên máy", sach(tenMay) ?? "Máy tính này"), Dong("Đang dùng", dung)]
  }
}
