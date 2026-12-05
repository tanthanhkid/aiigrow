// #1007 (thuộc #1004): máy DÙNG CHUNG tự đăng xuất bé khi không ai dùng — phòng máy nhiều bé thay nhau, bé quên đăng xuất thì bé sau bị tính cho bé trước.
// Cùng hành vi agent-win TuDangXuat.cs (#1006):
//   • Không thao tác N phút (Ba Mẹ chọn: Tắt · 5 · 10 · 15 · 30 · 60; máy chủ chưa có trường ⇒ 10) ⇒ trước hạn 60 giây hiện «Con còn dùng không?»
//     (nút «Con vẫn đang dùng», «Tự đăng xuất sau 0:59»); bé chạm chuột / phím cũng tính là còn dùng; hết giờ ⇒ về «Ai đang dùng máy?», lyDo khong_dung.
//   • Khoá màn hình (com.apple.screenIsLocked) ⇒ đăng xuất ngay (khoa_man). Máy ngủ ⇒ đăng xuất tại máy trước khi ngủ, báo «ngu» (mất mạng thì báo sau).
//   • Máy riêng một bé, «Ba Mẹ đang dùng máy», chưa ai đăng nhập, chế độ giám sát: không áp.
// Hợp đồng máy chủ: dong-bo có `tuDangXuat: {phut, hoiTruocGiay} | null` (null = máy riêng / Ba Mẹ đặt Tắt); dang-xuat nhận body {lyDo}.
// Kiểu THUẦN (test được, đồng hồ truyền vào): tray đọc số giây không thao tác (CGEventSource) rồi gọi BoDemTuDangXuat.buoc mỗi giây.
import Foundation

/// Lý do tự đăng xuất gửi máy chủ (POST dang-xuat {lyDo}).
public enum LyDoTuDangXuat {
  /// Không thao tác đủ N phút.
  public static let khongDung = "khong_dung"
  /// Khoá màn hình (Ctrl+Cmd+Q, gập máy có khoá…). Tắt màn hình mà macOS không khoá: bộ đếm không thao tác lo.
  public static let khoaMan = "khoa_man"
  /// Máy ngủ.
  public static let ngu = "ngu"

  public static func hopLe(_ s: String?) -> Bool { s == khongDung || s == khoaMan || s == ngu }
}

/// `tuDangXuat` đọc ở gốc phản hồi dong-bo. `co` = máy chủ có gửi trường (kể cả null); `phut` nil = máy chủ gửi null (tắt).
public struct TuDangXuatCauHinh: Codable, Equatable, Sendable {
  public var co: Bool
  public var phut: Int?
  public var hoiTruocGiay: Int?
  public init(co: Bool, phut: Int? = nil, hoiTruocGiay: Int? = nil) { self.co = co; self.phut = phut; self.hoiTruocGiay = hoiTruocGiay }

  /// Máy chủ cũ (không có trường) ⇒ máy chung dùng mặc định 10 phút.
  public static let mayChuCu = TuDangXuatCauHinh(co: false)

  /// Đọc từ object gốc dong-bo. Không có khoá ⇒ `mayChuCu`; null / sai định dạng / thiếu `phut` ⇒ tắt.
  public static func doc(_ o: [String: Any]) -> TuDangXuatCauHinh {
    guard o.keys.contains("tuDangXuat") else { return .mayChuCu }
    guard let t = o["tuDangXuat"] as? [String: Any], let phut = soNguyen(t["phut"]) else { return TuDangXuatCauHinh(co: true) }
    return TuDangXuatCauHinh(co: true, phut: phut, hoiTruocGiay: soNguyen(t["hoiTruocGiay"]))
  }

  private static func soNguyen(_ v: Any?) -> Int? {
    guard let n = v as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID() else { return nil }
    let d = n.doubleValue
    guard d.isFinite, d == d.rounded(), abs(d) < 1e9 else { return nil }
    return Int(d)
  }
}

public enum TuDangXuatView {
  public static let phutMacDinh = 10
  public static let hoiMacDinhGiay = 60

  public static let tieu = "Con còn dùng không?"
  public static let phu = "Máy này dùng chung. Không ai dùng thì máy tự đăng xuất để bạn khác vào."
  public static let nutGiu = "Con vẫn đang dùng"

  /// «Tự đăng xuất sau 0:59».
  public static func demNguoc(_ giay: Int) -> String {
    let g = max(0, giay)
    return "Tự đăng xuất sau \(g / 60):" + String(format: "%02d", g % 60)
  }

  /// Phút tự đăng xuất áp cho máy (0 = không áp): máy riêng ⇒ 0; chưa đồng bộ lần nào (nil) ⇒ 0 — không tự bật trái lựa chọn của Ba Mẹ;
  /// máy chủ cũ (không có trường) ⇒ 10; null / phut ≤ 0 ⇒ 0; tối đa 24 giờ.
  public static func phutApDung(mayChung: Bool, _ c: TuDangXuatCauHinh?) -> Int {
    guard mayChung, let c else { return 0 }
    if !c.co { return phutMacDinh }
    guard let p = c.phut, p > 0 else { return 0 }
    return min(p, 24 * 60)
  }

  /// Giây hỏi trước hạn: mặc định 60 (máy chủ gửi 0 ⇒ không hỏi trước), không quá nửa hạn (hạn 1 phút ⇒ hỏi 30 giây trước).
  public static func hoiGiayApDung(phut: Int, _ c: TuDangXuatCauHinh?) -> Int {
    let hoi = c?.hoiTruocGiay ?? hoiMacDinhGiay
    return min(max(hoi, 0), max(0, phut * 60 / 2))
  }

  /// Tray có áp tự đăng xuất cho trạng thái này: phiên Con, bé đăng nhập thật, máy chung, phút > 0 (daemon đã tính `tuDangXuatPhut` theo máy riêng /
  /// giám sát / Ba Mẹ đang dùng ⇒ 0 hoặc nil).
  public static func apDung(_ t: TrangThai?) -> Bool {
    guard let t, t.laPhienCon, t.daGhep, t.nguoiDung == "con", t.mayRieng != true, !(t.beId ?? "").isEmpty else { return false }
    return (t.tuDangXuatPhut ?? 0) > 0
  }
}

/// Việc tray cần làm sau mỗi bước đếm.
public enum ViecTuDangXuat: Equatable {
  case khongLam
  /// Hiện (hoặc cập nhật đếm ngược) hộp «Con còn dùng không?».
  case hoi
  /// Đóng hộp hỏi (bé đã thao tác lại / không còn áp).
  case anHoi
  /// Hết giờ ⇒ đăng xuất (lyDo khong_dung).
  case dangXuat
}

/// Bộ đếm không thao tác (THUẦN — mốc giờ + số giây không thao tác truyền vào). Một bản cho một tray.
public final class BoDemTuDangXuat {
  private var beId: String?
  private var moc: Date?          // lúc bé vào máy / bấm «Con vẫn đang dùng» — không thao tác tính từ sau mốc này
  private var daDangXuat = false  // đã báo dangXuat cho phiên này — không báo lại tới khi đổi bé
  /// Hộp hỏi đang hiện.
  public private(set) var dangHoi = false

  public init() {}

  /// - Parameters:
  ///   - now: giờ hiện tại.
  ///   - khongThaoTacGiay: giây từ lần chạm chuột / phím cuối (CGEventSource).
  ///   - apDung: `TuDangXuatView.apDung`.
  ///   - beId: bé đang dùng (đổi bé ⇒ đếm lại).
  ///   - phut: hạn (phút). - hoiGiay: giây hỏi trước hạn.
  /// - Returns: việc + giây còn lại tới hạn.
  public func buoc(now: Date, khongThaoTacGiay: Double, apDung: Bool, beId: String?, phut: Int, hoiGiay: Int) -> (viec: ViecTuDangXuat, conGiay: Int) {
    guard apDung, phut > 0, let beId, !beId.isEmpty else {
      self.beId = nil; moc = nil; daDangXuat = false
      return (dongHoi(), 0)
    }
    if beId != self.beId {
      let dangHoiTruoc = dangHoi
      self.beId = beId; moc = now; daDangXuat = false; dangHoi = false
      if dangHoiTruoc { return (.anHoi, phut * 60) }       // hộp của bé trước còn mở ⇒ đóng
    }
    if daDangXuat { return (.khongLam, 0) }
    var khong = max(0, khongThaoTacGiay)
    if let m = moc { khong = min(khong, max(0, now.timeIntervalSince(m))) }
    let con = Double(phut * 60) - khong
    if con <= 0 {
      daDangXuat = true; dangHoi = false
      return (.dangXuat, 0)
    }
    let conGiay = Int(con.rounded(.up))
    if con <= Double(hoiGiay) {
      dangHoi = true
      return (.hoi, conGiay)
    }
    return (dongHoi(), conGiay)
  }

  /// «Con vẫn đang dùng» ⇒ đếm lại từ đầu.
  public func giuLai(now: Date) { moc = now; dangHoi = false }

  /// Đã đăng xuất vì khoá màn / ngủ ⇒ không báo dangXuat lần nữa cho phiên này.
  public func daRoi() { daDangXuat = true; dangHoi = false }

  /// Lệnh đăng xuất không thành (bé đã quay lại dùng / daemon báo không áp) ⇒ đếm lại từ bây giờ, không tắt bộ đếm cả phiên.
  public func moLai(now: Date) { daDangXuat = false; moc = now; dangHoi = false }

  private func dongHoi() -> ViecTuDangXuat {
    guard dangHoi else { return .khongLam }
    dangHoi = false
    return .anHoi
  }
}

/// Lệnh tự đăng xuất gửi daemon chưa được nhận ⇒ giữ ĐÚNG lý do (khoa_man / ngu / khong_dung) và gửi lại, giãn dần 10 giây → 5 phút.
public final class ChoGuiTuDangXuat {
  public static let gianDau: TimeInterval = 10
  public static let gianToiDa: TimeInterval = 300

  private var gian = ChoGuiTuDangXuat.gianDau
  /// Lý do đang chờ gửi lại (nil = không có).
  public private(set) var lyDo: String?
  public private(set) var luc: Date?
  /// Lúc sự việc xảy ra (lần gửi lỗi đầu) — có thao tác sau lúc này thì bé đã quay lại dùng, thôi gửi.
  public private(set) var suKienLuc: Date?

  public init() {}

  /// Gửi lỗi ⇒ hẹn gửi lại (lần sau giãn gấp đôi).
  public func loi(_ ly: String, now: Date) {
    if lyDo != ly { gian = ChoGuiTuDangXuat.gianDau; suKienLuc = now }
    lyDo = ly
    luc = now.addingTimeInterval(gian)
    gian = min(gian * 2, ChoGuiTuDangXuat.gianToiDa)
  }

  /// Đến hạn gửi lại: trả lý do. Không còn áp (bé đã ra / Ba Mẹ dùng) hoặc bé đã chạm chuột / phím sau sự việc ⇒ bỏ (không đá bé đang dùng ra).
  public func denHan(now: Date, apDung: Bool, khongThaoTacGiay: Double = .greatestFiniteMagnitude) -> String? {
    guard let ly = lyDo else { return nil }
    if !apDung || (suKienLuc.map { khongThaoTacGiay < now.timeIntervalSince($0) } ?? false) { xong(); return nil }
    guard let l = luc, now >= l else { return nil }
    return ly
  }

  public func xong() { lyDo = nil; luc = nil; suKienLuc = nil; gian = ChoGuiTuDangXuat.gianDau }
}
