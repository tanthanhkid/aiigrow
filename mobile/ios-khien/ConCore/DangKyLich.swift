// Logic THUẦN: lúc nào phải đăng ký lại lịch với DeviceActivity, và ngưỡng phút gửi đi là bao nhiêu (#1071).
//   • Từ iOS 17.4 sự kiện DeviceActivity chỉ đếm phút dùng SAU lúc đăng ký (`includesPastActivity` mặc định false). Kế hoạch lại ghi mốc theo
//     tổng phút trong ngày («dung.30» = phút thứ 30) ⇒ đăng ký lại giữa ngày mà giữ nguyên mốc thì Con được chơi lố đúng số phút đã chơi.
//     Nên gửi ngưỡng = mốc − phút đã đo lúc đăng ký (`moc`); tên sự kiện giữ mốc theo ngày.
//   • Đăng ký lại là mất phần phút lẻ chưa tới mốc (bước 5 phút) ⇒ kế hoạch không đổi thì KHÔNG đăng ký lại (mỗi lần mở app một lượt đồng bộ).
//   • Đổi người dùng máy (bé khác / Ba Mẹ) ⇒ đăng ký lại để phút của người trước không tính cho người sau.
import Foundation
import CryptoKit

/// Một lịch đã đăng ký với DeviceActivityCenter (lưu app group, khoá `Khoa.lichDangKy`, theo tên lịch).
public struct LichDaDangKy: Codable, Equatable {
  /// Dấu nội dung lịch (giờ, sự kiện, app được đếm, người đang dùng).
  public var dau: String
  /// Ngày đăng ký + phút đã đo lúc đó. Lịch lặp sang ngày mới iOS đếm lại từ 0 ⇒ ngưỡng đã trừ `moc` không còn đúng.
  public var ngay: String
  public var moc: Int
  public init(dau: String, ngay: String, moc: Int) { self.dau = dau; self.ngay = ngay; self.moc = moc }
}

public enum DangKyLich {
  /// Ngưỡng gửi DeviceActivity: bỏ mốc đã qua, trừ phút đã đo.
  public static func nguong(_ ds: [SuKien], moc: Int) -> [SuKien] {
    ds.filter { $0.phut > moc }.map { SuKien(ten: $0.ten, phut: $0.phut - moc) }
  }

  public static func dau(_ m: MucLich, demTren: String, nguoi: String) -> String {
    let gio = m.lap ? "\(m.batDau)-\(m.ketThuc)-\(m.thu ?? 0)" : "den \(Int(m.ketThucLuc?.timeIntervalSince1970 ?? 0)) nhac \(m.nhacTruocPhut ?? 0)"
    guard !m.suKien.isEmpty else { return gio }
    return "\(gio)|\(m.suKien.map { "\($0.ten)=\($0.phut)" }.joined(separator: ","))|\(demTren)|\(nguoi)"
  }

  public static func canDangKy(cu: LichDaDangKy?, dau: String, ngay: String) -> Bool {
    guard let cu else { return true }
    return cu.dau != dau || (cu.ngay != ngay && cu.moc > 0)
  }

  /// Ai đang dùng máy — nil (chưa biết) như bé duy nhất của máy. Không phải bé ⇒ không đếm phút.
  public static func nguoi(_ p: PhienMay?, now: Date) -> (dau: String, dem: Bool) {
    guard let p else { return ("", true) }
    switch p.loai {
    case .con: return (p.conId ?? "", true)
    case .baMe, .chua: return ("khong-phai-con", false)
    }
  }

  /// Dấu của một tập token (thứ tự trong Set không cố định ⇒ xếp trước khi băm).
  public static func dauTap(_ ds: [Data]) -> String {
    var h = SHA256()
    for d in ds.map({ $0.base64EncodedString() }).sorted() { h.update(data: Data(d.utf8)); h.update(data: Data([0])) }
    return h.finalize().prefix(8).map { String(format: "%02x", $0) }.joined()
  }
}
