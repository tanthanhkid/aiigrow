// Kho chung giữa app và các extension: UserDefaults của app group đọc từ Info.plist (khoá `AiiGrowAppGroup`) —
// app AiiGrow và 3 extension đặt `group.vn.aiilab.aiigrow`; thiếu khoá (vd test) thì dùng chính giá trị đó.
// Token máy KHÔNG để ở đây (Keychain — xem HeThong/KhoBiMat.swift). Token mờ FamilyActivitySelection lưu ở đây dạng Data (chỉ trên máy).
import Foundation

public protocol KhoGiaTri: AnyObject {
  func data(_ khoa: String) -> Data?
  func ghi(_ d: Data?, _ khoa: String)
}

public final class KhoUserDefaults: KhoGiaTri {
  public static let appGroupMacDinh = "group.vn.aiilab.aiigrow"
  public static let appGroup = docAppGroup(Bundle.main.object(forInfoDictionaryKey: "AiiGrowAppGroup"))
  /// Giá trị Info.plist rỗng / không phải chuỗi ⇒ mặc định.
  static func docAppGroup(_ v: Any?) -> String {
    guard let s = (v as? String)?.trimmingCharacters(in: .whitespaces), !s.isEmpty, !s.hasPrefix("$(") else { return appGroupMacDinh }
    return s
  }
  let ud: UserDefaults
  public init(suite: String = KhoUserDefaults.appGroup) { ud = UserDefaults(suiteName: suite) ?? .standard }
  public func data(_ khoa: String) -> Data? { ud.data(forKey: khoa) }
  public func ghi(_ d: Data?, _ khoa: String) { if let d { ud.set(d, forKey: khoa) } else { ud.removeObject(forKey: khoa) } }
}

public final class KhoBoNho: KhoGiaTri {
  public var o: [String: Data] = [:]
  public init() {}
  public func data(_ khoa: String) -> Data? { o[khoa] }
  public func ghi(_ d: Data?, _ khoa: String) { o[khoa] = d }
}

public enum Khoa {
  public static let keHoach = "keHoach"
  /// Lịch đã đăng ký với DeviceActivityCenter: [tên lịch: LichDaDangKy] (DangKyLich.swift).
  public static let lichDangKy = "lichDangKy"
  public static let nhatKyDung = "nhatKyDung"
  /// 16/11 (#302): mốc bắt đầu nghỉ suy ra tại máy (ghim một lần cho mỗi kế hoạch).
  public static let mocNghiTaiMay = "mocNghiTaiMay"
  public static let khienDangAp = "khienDangAp"
  public static let mayChu = "mayChu"
  public static let thongTinMay = "thongTinMay"
  public static let yeuCauDangCho = "yeuCauDangCho"
  public static let xinTuManChan = "xinTuManChan"
  public static let lanDongBo = "lanDongBo"
  public static let chonHoc = "chon.hoc"
  public static let chonGiaiTri = "chon.giaiTri"
  public static let chonChan = "chon.chan"
  public static let moTamOffline = "moTamOffline"
  public static let suKienCho = "suKienCho"
  // 06/11 PIN theo bé (PinBe.swift)
  public static let phienMay = "phienMay"
  public static let hoSoMay = "hoSoMay"
  public static let demSai = "demSai"
  public static let viecChoMang = "viecChoMang"
  /// Bé đăng nhập gần nhất — đổi bé thì xoá nhật ký phút tại máy.
  public static let conCuoi = "conCuoi"
  /// Lời xin thêm giờ lưu lúc mất mạng — gửi khi có mạng (màn «Đã lưu lời xin»).
  public static let xinChoMang = "xinChoMang"
  /// 15/11: nút màn chặn dẫn tới đâu — "cai" (ngoài danh sách ⇒ Xin Ba Mẹ mở) | "vay" (hết sao ⇒ Xin Ba Mẹ cho vay sao).
  public static let xinTuManChanLoai = "xinTuManChanLoai"
  /// #1096: hạn «vé» sau khi máy tự kiểm mã Ba Mẹ lúc mất mạng (10 phút, một lượt) — chỉ khi còn vé mới mở được cho Ba Mẹ.
  public static let veBaMeOffline = "veBaMeOffline"
  /// #1360: kiểu uỷ quyền Screen Time đã xin thành công — "child" (Apple ID trẻ em, gỡ app cần Ba Mẹ) | "individual" (Face ID / mật mã, con tự gỡ được).
  public static let kieuUyQuyen = "kieuUyQuyen"
  /// #1359: token APNs của máy Con (hex) + môi trường ("production" | "sandbox") — gửi kèm nhịp để máy chủ «đánh thức» app bằng push im lặng
  /// khi máy lâu không báo về (con tắt quyền Thời gian sử dụng lúc app nằm nền ⇒ Ba Mẹ biết trong vài phút thay vì chờ iOS tự cho app chạy).
  public static let tokenNen = "tokenNen"
  public static let moiTruongNen = "moiTruongNen"
  /// #1359: trạng thái quyền Thời gian sử dụng đã báo máy chủ ở nhịp gần nhất — mở app mà khác ⇒ gửi nhịp ngay (không chờ đủ 10 phút).
  public static let uyQuyenDaGui = "uyQuyenDaGui"
}

/// Sự kiện agent (POST api/device/su-kien, server/lib/may-con.ts › SU_KIEN_MAY): `ma` một lần ⇒ gửi lại khi có mạng không ghi trùng.
public struct SuKienMay: Codable, Equatable {
  public var ma: String; public var loai: String; public var luc: String; public var chiTiet: [String: String]
  public init(ma: String = UUID().uuidString, loai: String, luc: Date, chiTiet: [String: String] = [:]) {
    self.ma = ma; self.loai = loai; self.luc = NgayISO.viet(luc); self.chiTiet = chiTiet
  }
}

public extension KhoGiaTri {
  /// Xếp một sự kiện vào hàng chờ (giữ tối đa 50 cái mới nhất).
  func xepSuKien(_ e: SuKienMay) {
    var ds = doc([SuKienMay].self, Khoa.suKienCho) ?? []
    ds.append(e)
    luu(Array(ds.suffix(50)), Khoa.suKienCho)
  }
}

public extension KhoGiaTri {
  func doc<T: Decodable>(_ kieu: T.Type, _ khoa: String) -> T? {
    guard let d = data(khoa) else { return nil }
    let dec = JSONDecoder(); dec.dateDecodingStrategy = .secondsSince1970
    return try? dec.decode(T.self, from: d)
  }
  func luu<T: Encodable>(_ v: T?, _ khoa: String) {
    guard let v else { ghi(nil, khoa); return }
    let enc = JSONEncoder(); enc.dateEncodingStrategy = .secondsSince1970
    ghi(try? enc.encode(v), khoa)
  }
}

public extension KhoGiaTri {
  /// Kế hoạch CÓ trong kho mà không giải mã được. Khác «không có»: trước lần mở khoá đầu sau khởi động lại, app group chưa đọc được (nil) —
  /// lúc đó extension phải giữ nguyên khiên.
  var keHoachHong: Bool { data(Khoa.keHoach) != nil && doc(KeHoach.self, Khoa.keHoach) == nil }
}

/// Thông tin máy đã ghép (không có token).
public struct ThongTinMay: Codable, Equatable {
  public var deviceId: String; public var tenCon: String?; public var dungChung: Bool
  public init(deviceId: String, tenCon: String?, dungChung: Bool) { self.deviceId = deviceId; self.tenCon = tenCon; self.dungChung = dungChung }
}

/// Lời xin Con đã gửi (15/11: vay sao `loai: vay_sao`, `phut` = số sao; xin mở app `loai: mo_app`, `ten` = tên app) — để màn chính theo dõi.
/// Lời xin cũ trong kho (thêm giờ) không có `loai` ⇒ coi là vay sao.
public struct YeuCauDangCho: Codable, Equatable {
  public var id: String; public var phut: Int; public var loiNhan: String; public var guiLuc: Date; public var trangThai: String
  public var loai: String? = nil
  public var ten: String? = nil
  public var ketQua: String? = nil
  public var nhom: String? = nil
  public var tenNguoiDuyet: String? = nil
  public var loiNhanBaMe: String? = nil
  /// #422: lời xin thêm app / web — "app" | "web" (nil = lời xin cũ).
  public var kieu: String? = nil
  public init(id: String, phut: Int, loiNhan: String, guiLuc: Date, trangThai: String, loai: String? = nil, ten: String? = nil, kieu: String? = nil) {
    self.id = id; self.phut = phut; self.loiNhan = loiNhan; self.guiLuc = guiLuc; self.trangThai = trangThai; self.loai = loai; self.ten = ten; self.kieu = kieu
  }
  public var laApp: Bool { loai == "mo_app" }
  public var soSao: Int { phut }
  public var duoc: Bool { ["duoc", "dong_y", "da_thuc_thi", "tu_duyet"].contains(trangThai) }
  /// Người trả lời («Mẹ Lan») — máy chủ cũ không gửi ⇒ «Ba Mẹ».
  public var nguoi: String { tenNguoiDuyet ?? "Ba Mẹ" }
  /// Câu cho Con theo trạng thái máy chủ (cho | duoc | tu_choi) / kết quả lời xin app.
  public var cau: String {
    if trangThai == "cho" { return "Đang chờ Ba Mẹ trả lời…" }
    if trangThai == "het_han" { return "Lời xin đã hết hạn — con gửi lại nhé." }
    if trangThai == "huy" { return "Lời xin đã huỷ." }
    if laApp {
      switch ketQua {
      case "da_them": return "\(nguoi) đã thêm \(ten ?? "app") vào danh sách!"
      case "mo_tam": return "\(nguoi) cho mở \(ten ?? "app") lần này."
      default: return duoc ? "\(nguoi) đã đồng ý!" : "Ba Mẹ chưa thêm \(ten ?? "app") lúc này. Con xin lại sau được nhé"
      }
    }
    return duoc ? "\(nguoi) cho vay \(soSao) sao!" : "\(nguoi) chưa cho vay sao lúc này."
  }
  public var xong: Bool { trangThai != "cho" }
  /// Tiêu đề lời xin: «Vay 20 sao» / «Mở Roblox».
  public var tieuDe: String { laApp ? "Mở \(ten ?? "app")" : "Vay \(soSao) sao" }
}
