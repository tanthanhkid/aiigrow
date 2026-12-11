// Các quyết định THUẦN của daemon: đóng app nào, lệnh IPC nào được nhận, đếm phút theo app.
import Foundation

/// Một tiến trình của tài khoản Con (HeThong liệt kê).
public struct TienTrinh: Equatable {
  public var pid: Int32
  public var uid: UInt32
  public var duongDan: String
  /// Gói .app NGOÀI CÙNG chứa tệp chạy (helper của Chrome nằm trong Chrome.app ⇒ tính là Chrome). nil = không thuộc .app nào.
  public var duongDanApp: String?
  public var bundleId: String?
  /// .app GẦN NHẤT chứa tệp thực thi (iPad: …/Wrapper/Game.app; launcher: …/LeagueClient.app) và bundle id của nó.
  public var duongDanAppGan: String?
  public var bundleIdGan: String?
  /// .app gần nhất thật sự là bộ gõ (Info.plist có InputMethodConnectionName / tsInputMethodCharacterRepertoireKey / ComponentInputModeDict).
  public var laBoGo = false
  public init(pid: Int32, uid: UInt32, duongDan: String, duongDanApp: String? = nil, bundleId: String? = nil, bundleIdGan: String? = nil) {
    self.pid = pid; self.uid = uid; self.duongDan = duongDan
    self.duongDanApp = duongDanApp ?? QuyetDinhApp.appNgoaiCung(duongDan); self.bundleId = bundleId
    self.duongDanAppGan = QuyetDinhApp.appGanNhat(duongDan); self.bundleIdGan = bundleIdGan
  }
}

public enum QuyetDinhApp {
  /// App hệ thống luôn được chạy (thiếu là phiên macOS hỏng / không mở được AiiGrow / Con không xin được).
  public static let heThong: Set<String> = [
    "com.apple.finder", "com.apple.dock", "com.apple.systemuiserver", "com.apple.loginwindow", "com.apple.controlcenter",
    "com.apple.notificationcenterui", "com.apple.spotlight", "com.apple.wallpaper.agent", "com.apple.windowmanager",
    "com.apple.textinputmenuagent", "com.apple.universalcontrol", "com.apple.accessibility.axvisualsupportagent",
    "com.apple.securityagent", "com.apple.coreservices.uiagent", "com.apple.screensaver.engine", "com.apple.screensaver",
    "vn.aiilab.aiigrow", "vn.aiilab.aiigrow.tray",
    // Cài đặt hệ thống + công cụ học tập cơ bản (khớp macOS trong ALLOWLIST_HE_THONG của server/lib/luat-app.ts)
    "com.apple.systempreferences", "com.apple.calculator", "com.apple.notes", "com.apple.preview", "com.apple.photos",
    "com.microsoft.word", "com.microsoft.excel", "com.microsoft.powerpoint",
    "com.apple.iwork.pages", "com.apple.iwork.numbers", "com.apple.iwork.keynote",
    // Bộ gõ tiếng Việt + công cụ hỗ trợ từ xa của Ba Mẹ (Windows: unikey.exe, tvnserver.exe, tailscale-ipn.exe)
    "io.tailscale.ipn.macsys", "io.tailscale.ipn.macos", "com.teamviewer.teamviewer", "com.teamviewer.teamviewer.agent",
  ]
  /// Thư mục GỐC do root sở hữu (Con không ghi được) của bộ gõ + công cụ hỗ trợ từ xa — chỉ miễn khi đường dẫn BẮT ĐẦU bằng chúng (so chữ thường: APFS không phân biệt hoa/thường).
  /// KHÔNG miễn «~/Library/Input Methods» (Con ghi được: chép app vào đó là thoát). Bộ gõ cài trong /Applications xét theo allowlist bundle id.
  public static let thuMucMienTru = ["/library/input methods/", "/library/application support/tailscale/", "/library/application support/teamviewer/"]
  /// Thư mục game đã biết, tính từ «~/» của Con: tệp thực thi KHÔNG thuộc .app mà nằm trong đó mới bị xét như app (Minecraft Java chạy `java` từ runtime của launcher).
  /// Luật HẸP có chủ đích: java/toolchain khác (VS Code, IntelliJ, Arduino15…) vẫn chạy như trước.
  static let thuMucGameNgoaiApp = ["library/application support/minecraft/", "library/application support/steam/steamapps/",
                                   "library/application support/curseforge/", "library/application support/prismlauncher/", "library/application support/multimc/"]
  /// Thư mục hệ thống (SIP bảo vệ, Con không tự đặt app vào được) — không bao giờ đóng.
  /// KHÔNG gồm /System/Applications và Cryptexes (Safari, Chess, Messages, FaceTime, App Store, News… là app Con tự mở) — những app đó xét theo allowlist bundle id như app thường.
  public static let thuMucHeThong = ["/System/Library/", "/usr/", "/bin/", "/sbin/", "/Library/Apple/", "/private/var/db/", "/Library/Application Support/AiiGrow/"]

  /// «/Applications/Google Chrome.app/Contents/Frameworks/…/Helper.app/Contents/MacOS/x» ⇒ «/Applications/Google Chrome.app».
  public static func appNgoaiCung(_ duongDan: String) -> String? {
    guard let r = duongDan.range(of: ".app/", options: .caseInsensitive) ?? (duongDan.lowercased().hasSuffix(".app") ? duongDan.range(of: ".app", options: [.caseInsensitive, .backwards]) : nil)
    else { return nil }
    return String(duongDan[..<r.upperBound]).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      .withLeadingSlash
  }

  /// .app GẦN NHẤT chứa tệp thực thi: «…/Game.app/Wrapper/Game.app/Game» ⇒ «…/Wrapper/Game.app».
  public static func appGanNhat(_ duongDan: String) -> String? {
    guard let r = duongDan.range(of: ".app/", options: [.caseInsensitive, .backwards]) else { return nil }
    return String(duongDan[..<r.upperBound]).trimmingCharacters(in: CharacterSet(charactersIn: "/")).withLeadingSlash
  }

  /// Info.plist của một .app có phải bộ gõ (input method) thật không.
  public static func plistLaBoGo(_ plist: [String: Any]?) -> Bool {
    guard let p = plist else { return false }
    return ["InputMethodConnectionName", "tsInputMethodCharacterRepertoireKey", "ComponentInputModeDict"].contains { p[$0] != nil }
  }

  /// «/users/<tên>/library/input methods/…» — thư mục Con ghi được: chỉ miễn khi .app trong đó thật là bộ gõ (`laBoGo`).
  static func trongBoGoCuaNguoiDung(_ duongThap: String) -> Bool {
    guard duongThap.hasPrefix("/users/") else { return false }
    return duongThap.dropFirst("/users/".count).drop { $0 != "/" }.dropFirst().hasPrefix("library/input methods/")
  }

  /// Tiến trình PHỤ chạy nền của một app (widget/extension, XPC, helper, login item) — không đóng riêng chúng; app chính bị đóng thì chúng tự chết.
  /// Mọi tiến trình khác thuộc .app (kể cả iPad Wrapper, launcher lồng nhau, Wine/CrossOver SharedSupport) xét theo bundle id.
  public static func laTienTrinhPhu(_ duongDan: String) -> Bool {
    let d = duongDan.lowercased()
    return [".appex/", "/plugins/", "/xpcservices/", "/library/loginitems/", "/helpers/", "helper.app/"].contains { d.contains($0) }
  }

  /// App có thuộc danh sách cho phép không — so cả bundle id lẫn tên .app (máy chủ gửi được cả hai), không phân biệt hoa/thường.
  public static func duocPhep(_ t: TienTrinh, choPhep: Set<String>) -> Bool {
    let duongThap = t.duongDan.lowercased()
    if thuMucMienTru.contains(where: { duongThap.hasPrefix($0) }) { return true }      // bộ gõ + công cụ hỗ trợ từ xa (thư mục gốc của root)
    if t.laBoGo, trongBoGoCuaNguoiDung(duongThap) { return true }                      // bộ gõ cài theo user (OpenKey/EVKey/GoTiengViet) — phải có khoá bộ gõ trong Info.plist
    guard let app = t.duongDanApp else { return khopNgoaiApp(t, choPhep: Set(choPhep.map { $0.lowercased() })) }
    if laTienTrinhPhu(t.duongDan) { return true }                           // phụ (.appex/PlugIns/XPCServices/Helpers/LoginItems): không đóng riêng
    let choPhep = Set(choPhep.map { $0.lowercased() })                                // máy chủ luôn lưu chữ thường (chuanMuc); bundle id thật có chữ hoa
    if thuMucHeThong.contains(where: { app.hasPrefix($0) || t.duongDan.hasPrefix($0) }) { return true }
    if app.lowercased() == DuongDan.app.lowercased() { return true }
    // Được phép nếu .app ngoài cùng HOẶC .app gần nhất (Wrapper/launcher lồng) nằm trong allowlist — theo bundle id hoặc tên .app.
    func khop(_ app: String?, _ bundle: String?) -> Bool {
      if let b = bundle?.lowercased(), heThong.contains(b) || choPhep.contains(b) { return true }
      guard let app else { return false }
      let ten = (app as NSString).lastPathComponent.lowercased()                       // «pages.app»
      return choPhep.contains(ten) || choPhep.contains((ten as NSString).deletingPathExtension)
    }
    return khop(app, t.bundleId) || khop(t.duongDanAppGan, t.bundleIdGan)
  }

  /// Tệp thực thi KHÔNG thuộc .app: chỉ khi nằm trong thư mục game đã biết dưới «/Users/<tên>/» mới bị xét như app (tên mục = tên tệp, vd «java»); còn lại không đụng.
  static func khopNgoaiApp(_ t: TienTrinh, choPhep: Set<String>) -> Bool {
    let d = t.duongDan.lowercased()
    guard d.hasPrefix("/users/") else { return true }
    let sauNha = d.dropFirst("/users/".count).drop { $0 != "/" }.dropFirst()          // bỏ «<tên>/»
    guard thuMucGameNgoaiApp.contains(where: { sauNha.hasPrefix($0) }), let ten = d.split(separator: "/").last.map(String.init) else { return true }
    return choPhep.contains(ten) || choPhep.contains((ten as NSString).deletingPathExtension)
  }

  /// «Chặn theo lọc» (Thanh 25/10): trình duyệt lọc web được (bundle id .app trong `trinhDuyet` — chỉ những trình duyệt plist chính sách đang đúng
  /// trên đĩa) được chạy, NẾU .app nằm thẳng trong /Applications (root:admin — tài khoản Con thường không ghi được ⇒ không giả bundle id được).
  /// Safari không bao giờ ở đây: không có chính sách URL ngoài MDM, hosts bị Private Relay / DoH / duyệt riêng tư vượt ⇒ vẫn chặn như app chưa xếp.
  public static func laTrinhDuyetLoc(_ t: TienTrinh, trinhDuyet: Set<String>, tinCay: ((String, String) -> Bool)? = nil) -> Bool {
    guard !trinhDuyet.isEmpty, let app = t.duongDanApp, let b = t.bundleId?.lowercased(), trinhDuyet.contains(b) else { return false }
    let goc = "/Applications/"
    guard app.lowercased().hasPrefix(goc.lowercased()), !app.contains("/../") else { return false }   // APFS không phân biệt hoa/thường
    guard !app.dropFirst(goc.count).contains("/") else { return false }             // «/Applications/Google Chrome.app», không thư mục con
    return tinCay?(app, b) ?? true
  }

  /// THUẦN: gói .app trình duyệt đáng tin ⇔ gói + Contents + Contents/MacOS KHÔNG thuộc tài khoản Con, không ai-cũng-ghi, nhóm ghi được thì nhóm phải là
  /// wheel (0) / admin (80) — Con thường không ghi được ⇒ không tráo tệp chạy; VÀ chữ ký hợp lệ đúng Team ID của hãng (nil ⇒ không tin).
  public static func appTrinhDuyetTinCay(thuocTinh: [ThuocTinhTep?], uidCon: UInt32, kyDung: Bool) -> Bool {
    guard kyDung, !thuocTinh.isEmpty else { return false }
    return thuocTinh.allSatisfy { a in
      guard let a, a.uid != uidCon, a.quyen & 0o002 == 0 else { return false }
      return a.quyen & 0o020 == 0 || a.gid == 0 || a.gid == 80
    }
  }

  /// Tiến trình cần đóng: chỉ khi «chỉ app học» và đang CHẶN THẬT; chỉ tiến trình của uid Con.
  public static func canDong(_ ds: [TienTrinh], uidCon: UInt32, chiAppHoc: Bool, choPhep: [String], trinhDuyet: Set<String> = [],
                             tinCay: ((String, String) -> Bool)? = nil) -> [TienTrinh] {
    guard chiAppHoc else { return [] }
    let cho = Set(choPhep.map { $0.lowercased() })
    let td = Set(trinhDuyet.map { $0.lowercased() })
    return ds.filter { $0.uid == uidCon && $0.pid > 1 && !duocPhep($0, choPhep: cho) && !laTrinhDuyetLoc($0, trinhDuyet: td, tinCay: tinCay) }
  }
}

private extension String {
  var withLeadingSlash: String { hasPrefix("/") ? self : "/" + self }
}

/// Ai được gọi lệnh IPC nào (THIET-KE.md mục 3) — kiểm bằng uid từ getpeereid.
public enum QuyenIPC {
  public enum KetQua: Equatable { case duoc, tuChoi(ma: String, chu: String) }

  /// Ba Mẹ = root hoặc admin, không phải tài khoản Con — quyền bấm «Kiểm tra cập nhật» và quyền xem trạng thái cập nhật dùng chung.
  public static func laBaMe(uidGoi: UInt32, uidCon: UInt32?, laAdmin: (UInt32) -> Bool) -> Bool {
    uidGoi != uidCon && (uidGoi == 0 || laAdmin(uidGoi))
  }

  public static func kiem(_ y: YeuCauTray, uidGoi: UInt32, uidCon: UInt32?, daGhep: Bool, laAdmin: (UInt32) -> Bool) -> KetQua {
    switch y {
    case .trangThai:
      return .duoc                                                                       // ai cũng hỏi được; phần riêng của Con chỉ trả cho uid Con
    case .ping, .appTienCanh, .xinThem, .xinVay, .xinMo, .hocVien, .choi, .choiThu, .maOffline,
         .hoSo, .dangNhapBe, .quenPin, .baMeMo, .dangXuat, .khoaLai, .tuDangXuat, .baoThoat, .traLoiNhiemVu:     // app của Con: chỉ uid Con (token máy không cho tài khoản khác dùng)
      guard daGhep, let c = uidCon, c == uidGoi else { return .tuChoi(ma: "khong_phai_con", chu: "Lệnh này chỉ nhận từ tài khoản của Con.") }
      return .duoc
    case .hoSoGhep:
      guard daGhep else { return .tuChoi(ma: "chua_ghep", chu: "Máy chưa ghép với Ba Mẹ.") }
      guard laBaMe(uidGoi: uidGoi, uidCon: uidCon, laAdmin: laAdmin) else { return .tuChoi(ma: "can_admin", chu: "Chỉ tài khoản quản trị (Ba Mẹ) mới xem được.") }
      return .duoc
    case .hoSoDns:
      guard daGhep else { return .tuChoi(ma: "chua_ghep", chu: "Máy chưa ghép với Ba Mẹ.") }
      guard laBaMe(uidGoi: uidGoi, uidCon: uidCon, laAdmin: laAdmin) else { return .tuChoi(ma: "can_admin", chu: "Chỉ tài khoản quản trị (Ba Mẹ) mới cài hồ sơ DNS.") }
      return .duoc
    case .capNhat:
      guard daGhep else { return .tuChoi(ma: "chua_ghep", chu: LuatCapNhat.chuChuaGhep) }
      guard laBaMe(uidGoi: uidGoi, uidCon: uidCon, laAdmin: laAdmin) else { return .tuChoi(ma: "can_admin", chu: "Chỉ tài khoản quản trị (Ba Mẹ) mới kiểm tra cập nhật được.") }
      return .duoc
    case .ghep:
      guard !daGhep else { return .tuChoi(ma: "da_ghep", chu: "Máy này đã được ghép rồi.") }
      guard uidGoi != 0, laAdmin(uidGoi) else { return .tuChoi(ma: "can_admin", chu: "Chỉ tài khoản quản trị (Ba Mẹ) mới ghép được máy.") }
      return .duoc
    }
  }
}

/// Đếm giây dùng theo (ngày, app) — lưu trong cấu hình; gửi TỔNG phút của ngày (máy chủ ghi greatest ⇒ gửi lại không cộng đôi).
public enum DemPhut {
  public static let khongRo = "khong-ro"         // tray tắt ⇒ vẫn tính giờ dưới tên «Không rõ» (không dừng được đồng hồ bằng cách tắt tray)

  /// «ngày|app» (máy riêng / chưa biết bé) hoặc «ngày|app|bé» (#267: máy dùng chung gửi `usage[].con` — phút là tổng CỦA BÉ đó).
  public static func khoa(ngay: String, app: String, con: String? = nil) -> String {
    ngay + "|" + app.lowercased() + ((con?.isEmpty ?? true) ? "" : "|" + con!)
  }

  public static func cong(_ d: inout [String: Double], ngay: String, app: String, giay: Double, con: String? = nil) {
    guard giay > 0, !app.isEmpty else { return }
    d[khoa(ngay: ngay, app: app, con: con), default: 0] += giay
  }

  /// Gộp dòng không-bé (bản trước #267 / trước khi biết bé) vào bé đang dùng — máy chủ không nhận song song hai dòng cho cùng (ngày, app).
  public static func gopVaoBe(_ d: inout [String: Double], con: String) {
    for (k, giay) in d {
      guard let t = tach(k), t.con == nil else { continue }
      d[k] = nil
      d[khoa(ngay: t.ngay, app: t.app, con: con), default: 0] += giay
    }
  }

  /// Tách khoá ⇒ (ngày, app, bé?).
  public static func tach(_ k: String) -> (ngay: String, app: String, con: String?)? {
    let p = k.split(separator: "|", omittingEmptySubsequences: false).map(String.init)
    guard p.count == 2 || p.count == 3, !p[0].isEmpty, !p[1].isEmpty else { return nil }
    return (p[0], p[1], p.count == 3 && !p[2].isEmpty ? p[2] : nil)
  }

  /// Giữ 3 ngày gần nhất.
  public static func don(_ d: inout [String: Double]) {
    let ngay = Set(d.keys.compactMap { $0.split(separator: "|").first.map(String.init) }).sorted(by: >).prefix(3)
    d = d.filter { k, _ in ngay.contains(where: { k.hasPrefix($0 + "|") }) }
  }

  public static func tong(_ d: [String: Double]) -> [MucDung] {
    d.compactMap { k, giay in
      let phut = Int(giay / 60)
      guard let t = tach(k), phut > 0 else { return nil }
      return MucDung(muc: t.app, phut: phut, day: t.ngay, con: t.con)
    }.sorted { ($0.day, $0.muc, $0.con ?? "") < ($1.day, $1.muc, $1.con ?? "") }
  }

  public static func ngay(_ d: Date, lich: Calendar = .current) -> String {
    let c = lich.dateComponents([.year, .month, .day], from: d)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
  }
}

/// Kiểm app tiền cảnh: daemon tự kiểm, không tin bundleId tray báo — Con nào cũng gửi được lệnh qua socket 0666 (khai «calculator» để né trần giờ).
public enum TienCanh {
  /// «ASN:0x0-0xeabcaae:» ⇒ «ASN:0x0-0xeabcaae:» (nil nếu không đúng dạng).
  public static func tachASN(_ ra: String) -> String? {
    for d in ra.split(whereSeparator: \.isNewline) {
      let t = d.trimmingCharacters(in: .whitespaces)
      if t.hasPrefix("ASN:") { return t }
    }
    return nil
  }

  /// `"CFBundleIdentifier"="com.Apple.Finder"` ⇒ com.apple.finder — LUÔN chữ thường (khớp luật app của máy chủ, usage gửi lên chữ thường); nil nếu «[ NULL ]» hay rỗng.
  public static func tachBundleId(_ ra: String) -> String? {
    guard let i = ra.range(of: "=") else { return nil }
    let v = ra[i.upperBound...].trimmingCharacters(in: CharacterSet(charactersIn: "\" \n\r\t"))
    return (v.isEmpty || v.contains(" ") || v.uppercased() == "NULL") ? nil : v.lowercased()
  }

  /// Tên app để đếm phút: có kết quả daemon tự kiểm thì LUÔN dùng (kill tray không đổi được gì); không kiểm được ⇒ «Không rõ» (vẫn trừ giờ).
  public static func chon(thatSu: String?) -> String {
    guard let that = thatSu, !that.isEmpty else { return DemPhut.khongRo }
    return that.lowercased()
  }
}

/// Bộ nhớ đệm app tiền cảnh THEO UID: việc kiểm (hai lần `launchctl asuser lsappinfo`) chạy NGOÀI actor trên hàng đợi riêng, có timeout.
/// `doc` KHÔNG BAO GIỜ chờ: chưa có đệm (hoặc của uid khác, hoặc quá `hanDem` giây) ⇒ trả nil (tính «Không rõ») và kích một lần kiểm nền.
/// Không spawn theo từng `trangThai` IPC: chỉ làm mới khi đệm đã ≥ `lamMoiSau` giây tính từ lúc kiểm XONG.
public final class DemTienCanh: @unchecked Sendable {
  private let khoa = NSLock()
  private var giaTri: String?
  private var uidDem: UInt32?
  private var luc: Double = -1_000_000           // lúc kiểm xong (đồng hồ của người gọi)
  private var dangChay = false
  private let kiem: (UInt32) -> String?
  private let lamMoiSau: Double
  private let hanDem: Double
  private let hangDoi = DispatchQueue(label: "vn.aiilab.aiigrow.tiencanh")
  /// Chỉ test: chạy kiểm ngay tại chỗ để kết quả có sẵn trong cùng lượt.
  private let dongBo: Bool

  public init(lamMoiSau: Double = 4, hanDem: Double = 12, dongBo: Bool = false, kiem: @escaping (UInt32) -> String?) {
    self.kiem = kiem; self.lamMoiSau = lamMoiSau; self.hanDem = hanDem; self.dongBo = dongBo
  }

  /// `gio`: đồng hồ đơn điệu (giây). Gọi mỗi vòng áp chính sách.
  public func doc(uid: UInt32, gio: Double) -> String? {
    khoa.lock()
    let canLam = !dangChay && (uidDem != uid || gio - luc >= lamMoiSau)
    if canLam { dangChay = true }
    khoa.unlock()
    if canLam {
      let viec = { [self] in
        let batDau = ProcessInfo.processInfo.systemUptime
        let kq = kiem(uid)
        let mat = ProcessInfo.processInfo.systemUptime - batDau      // thời gian kiểm tốn ⇒ `luc` ghi lúc XONG, không phải lúc bắt đầu
        khoa.lock(); giaTri = kq; uidDem = uid; luc = gio + mat; dangChay = false; khoa.unlock()
      }
      if dongBo { viec() } else { hangDoi.async(execute: viec) }
    }
    khoa.lock(); defer { khoa.unlock() }
    return (uidDem == uid && gio - luc <= hanDem) ? giaTri : nil
  }
}
