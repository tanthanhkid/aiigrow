// Mô hình dữ liệu dùng chung của tác tử Mac — cùng hình dạng JSON với agent-win (AiiGrow.Core/Models.cs) để máy chủ đọc như một.
import Foundation

public enum PhienBan {
  /// Bản tác tử Mac — gửi lên máy chủ ở header X-AiiGrow-Ban và status.version (server/lib/ban-agent.ts).
  public static let hienTai = "0.1.25"
}

/// Chế độ chạy tác tử do Ba Mẹ chọn (dong-bo.<nền>.cheDo). Mặc định GIÁM SÁT: chỉ ghi việc SẼ làm, không đóng app, không khoá — như agent-win.
public enum CheDoAgent {
  public static let giamSat = "giam-sat"
  public static let chan = "chan"
  /// Chuẩn hoá: chỉ nhận đúng hai giá trị, còn lại ⇒ nil (Ba Mẹ chưa chọn).
  public static func chuan(_ s: String?) -> String? {
    switch (s ?? "").trimmingCharacters(in: .whitespaces).lowercased() {
    case giamSat: return giamSat
    case chan: return chan
    default: return nil
    }
  }
}

/// Lý do khoá máy chủ gửi (lockReason) — agent-win LockReasons.
public enum LyDoKhoa {
  public static let khoa = "khoa"
  public static let ngu = "ngu"
  public static let hetGio = "het_gio"

  /// Dịch sang từ của tray (IPC.swift › TrangThai.lyDoKhoa).
  public static func choTray(_ s: String?) -> String? {
    switch s {
    case nil: return nil
    case khoa, ngu: return "ba_me_khoa"          // giờ ngủ bỏ từ #258 — máy chủ cũ gửi «ngu» thì coi như Ba Mẹ khoá
    default: return s
    }
  }
}

/// Lọc web theo tên miền (server/lib/web.ts › ChinhSachWeb).
public struct ChinhSachWeb: Codable, Equatable {
  public static let mo = "mo"
  public static let chiChoPhep = "chi_cho_phep"
  public var cheDo: String
  public var chan: [String]
  public var cho: [String]
  /// Mục trong `cho` chỉ mở nhờ cửa sổ «mở» có hạn — hết hạn lúc mất mạng thì chặn lại.
  public var choKhiMo: [String]
  /// #1020: tệp HTML trên máy Ba Mẹ đã cho mở (`web.tep`: URL file:/// + sha256) — chỉ có nghĩa ở «chỉ cho phép»; daemon kiểm băm mỗi vòng
  /// (TepTrenMay.urlDuocMo) rồi mới thêm vào URLAllowlist. Máy chủ cũ không gửi ⇒ rỗng.
  public var tep: [TepChoPhep]

  public init(cheDo: String = ChinhSachWeb.mo, chan: [String] = [], cho: [String] = [], choKhiMo: [String] = [], tep: [TepChoPhep] = []) {
    self.cheDo = cheDo; self.chan = chan; self.cho = cho; self.choKhiMo = choKhiMo; self.tep = tep
  }

  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    let cd = (try? c.decodeIfPresent(String.self, forKey: .cheDo)) ?? nil
    cheDo = cd == ChinhSachWeb.chiChoPhep ? ChinhSachWeb.chiChoPhep : ChinhSachWeb.mo
    chan = ChinhSachWeb.sachDs((try? c.decodeIfPresent([String].self, forKey: .chan)) ?? nil)
    cho = ChinhSachWeb.sachDs((try? c.decodeIfPresent([String].self, forKey: .cho)) ?? nil)
    choKhiMo = ChinhSachWeb.sachDs((try? c.decodeIfPresent([String].self, forKey: .choKhiMo)) ?? nil)
    // `tep` khoan dung: mảng lạ / mục thiếu trường ⇒ bỏ mục đó, không làm hỏng cả khối web; tối đa 100 mục.
    let dsTep = ((try? c.decodeIfPresent([TepTho].self, forKey: .tep)) ?? nil) ?? []
    tep = Array(dsTep.compactMap { t in t.url.flatMap { u in t.sha256.map { TepChoPhep(url: u, sha256: $0) } } }.prefix(TepTrenMay.toiDaMuc))
  }
  private struct TepTho: Decodable {
    var url: String?, sha256: String?
    init(from d: Decoder) throws {
      let c = try? d.container(keyedBy: K.self)
      url = (try? c?.decodeIfPresent(String.self, forKey: .url)) ?? nil
      sha256 = (try? c?.decodeIfPresent(String.self, forKey: .sha256)) ?? nil
    }
    enum K: String, CodingKey { case url, sha256 }
  }

  /// Chuẩn hoá một tên miền: chữ thường, bỏ «*.» / «.» đầu, phải có dấu chấm và chỉ chữ-số-chấm-gạch. Sai ⇒ nil (như WebPolicy.Sach).
  public static func sach(_ s: String?) -> String? {
    var t = (s ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    while t.hasPrefix("*.") || t.hasPrefix(".") { t.removeFirst(t.hasPrefix("*.") ? 2 : 1) }
    if t == "edu" { return t }   // #1394: mọi trang .edu — máy chủ tự xếp «Không tính phút»; riêng mục một nhãn này được nhận
    guard t.count > 3, t.count <= 100, t.contains("."), !t.contains("..") else { return nil }
    let hopLe = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyz0123456789.-")
    guard t.unicodeScalars.allSatisfy({ hopLe.contains($0) }), let d = t.first, let c = t.last,
          d.isLetter || d.isNumber, c.isLetter || c.isNumber else { return nil }
    return t
  }

  static func sachDs(_ ds: [String]?) -> [String] {
    Array(Set((ds ?? []).compactMap(sach))).sorted()
  }

  /// Hết hạn «mở» mà chưa đồng bộ lại được ⇒ trang chỉ mở nhờ cửa sổ đó bị chặn lại (WebPolicy.HetMo).
  public func hetMo(_ now: Date, moDen: Date?) -> ChinhSachWeb {
    guard let den = moDen, now >= den, !choKhiMo.isEmpty else { return self }
    let bo = Set(choKhiMo)
    return ChinhSachWeb(cheDo: cheDo, chan: Array(Set(chan).union(bo)).sorted(), cho: cho.filter { !bo.contains($0) }, choKhiMo: [], tep: tep)
  }
}

/// Policy do máy chủ tính sẵn — tác tử chỉ áp và nhớ bản cuối (agent-win Policy). Mac đọc khối `mac` của dong-bo, máy chủ cũ thì khối `windows`.
public struct Policy: Codable, Equatable {
  public var serverTime: Date?
  public var childName: String = ""
  public var mode: String = CheDo.tuDo.rawValue
  public var locked: Bool = false
  public var lockReason: String?
  /// Mac: bundle id (chữ thường), vd «com.apple.textedit». Tên .app («pages.app») cũng nhận.
  public var allowedApps: [String] = []
  public var learningApps: [String] = []
  public var minutesLeft: Int?
  public var grantEndsAt: Date?
  public var nextCheckSec: Int = 30
  public var canExchangePoints: Bool = false
  /// Chế độ Ba Mẹ chọn trên app — «giam-sat» | «chan»; nil = chưa chọn (giữ chế độ cục bộ).
  public var cheDo: String?
  public var web: ChinhSachWeb?
  /// App Ba Mẹ đặt «Chặn» (DanhSachApp.swift). Máy chủ #262 luôn gửi rỗng (bỏ «Chặn»); khác rỗng (máy chủ cũ) thì vẫn đóng ở MỌI mode khi chặn thật.
  public var blockedApps: [AppBiChan] = []
  /// App / trang Giải trí Ba Mẹ đã xếp — cửa sổ «Chơi bằng sao» cho Con chọn (máy chủ: agent-windows.ts › playChoices; phien/xet vẫn quyết).
  public var playChoices: [String] = []
  /// Phiên chơi bằng sao đang mở TRÊN MÁY NÀY (máy chủ chỉ gửi cho máy sở hữu phiên) — daemon gửi phien/nhip cho phiên này.
  public var playSessionId: String?
  /// Phiên đang chơi: app (bundle id) / trang web (playWeb) — daemon đo «đang chơi thật» khi gửi phien/nhip.
  public var playApp: String?
  public var playWeb: Bool = false
  /// Phút phiên còn được chơi khi MẤT MẠNG (máy chủ tính sẵn: phút thưởng + phút mua được bằng số dư, không quá phiên) — hết thì khoá lại app chơi.
  public var playOfflineMinutes: Int?
  /// Bí mật chung của mã mở offline (server/lib/ma-offline.ts) — CHỈ nằm trong cấu hình root 0600, không bao giờ sang tray.
  public var maOfflineBiMat: String?
  // ---- quỹ cũ (05/11) — từ 15/11 máy chủ gửi quyConPhut = sao tiêu được (khi được chơi); chỉ dùng khi máy chủ chưa gửi `sao {…}`
  public var quyConPhut: Int?
  public var quyTongPhut: Int?
  public var quyDaDung: Int?
  /// App / trang «Tính phút» đang thả (đã nằm trong allowedApps) — đếm lùi sao khi ở tiền cảnh (cả lúc mất mạng), hết sao ⇒ đóng.
  public var appTinhGio: [String] = []
  // ---- 15/11 sổ sao (#263–#266) + app & web (#262)
  /// Sổ sao của Con đang dùng (gốc dong-bo `sao {…}`). nil = máy chủ cũ / máy dùng chung chưa chọn Con.
  public var soSao: SoSao?
  /// `windows.sao` — số dư Con thấy (âm được) khi máy chủ chưa gửi object `sao`.
  public var saoCon: Int?
  /// Con ở «Mở hết» (`windows.moHet` / gốc `cheDo: mo_het`): không chặn, không đếm phút, không trừ sao.
  public var moHet: Bool = false
  /// 16/11 giới hạn giờ chơi (#302 mục 4). nil = máy chủ cũ (chạy y như trước).
  public var gioiHan: GioiHan?
  /// #979: múi giờ gia đình (IANA, khối `windows.tz`) + độ lệch dự phòng (phút) — app Con ghi giờ tin nhắn / hạn khoá theo giờ gia đình. nil = máy chủ cũ (giờ máy).
  public var tz: String?
  public var tzPhut: Int?
  /// #979: hạn khoá hiện tại (`khoaHetLuc` — trong khối, không có thì ở gốc phản hồi dong-bo; ApiClient.tachDongBo gắn). nil = khoá không hạn (khi `bietHanKhoa`).
  /// Chỉ để màn khoá ghi «Khoá tới HH:MM», không đổi luật khoá.
  public var khoaHetLuc: Date?
  /// #979: phản hồi có trường `khoaHetLuc` (kể cả null). false = máy chủ cũ / sai định dạng ⇒ màn khoá không ghi hạn.
  public var bietHanKhoa: Bool = false

  public init() {}

  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    func s(_ k: CodingKeys) -> String? { (try? c.decodeIfPresent(String.self, forKey: k)) ?? nil }
    serverTime = NgayGio.doc(s(.serverTime))
    childName = s(.childName) ?? ""
    mode = s(.mode) ?? CheDo.tuDo.rawValue
    locked = ((try? c.decodeIfPresent(Bool.self, forKey: .locked)) ?? nil) ?? false
    lockReason = s(.lockReason)
    allowedApps = ((try? c.decodeIfPresent([String].self, forKey: .allowedApps)) ?? nil) ?? []
    learningApps = ((try? c.decodeIfPresent([String].self, forKey: .learningApps)) ?? nil) ?? []
    if let d = (try? c.decodeIfPresent(Double.self, forKey: .minutesLeft)) ?? nil, d.isFinite { minutesLeft = Int(d.rounded(.down)) }
    grantEndsAt = NgayGio.doc(s(.grantEndsAt))
    nextCheckSec = ((try? c.decodeIfPresent(Int.self, forKey: .nextCheckSec)) ?? nil) ?? 30
    canExchangePoints = ((try? c.decodeIfPresent(Bool.self, forKey: .canExchangePoints)) ?? nil) ?? false
    cheDo = s(.cheDo)
    web = (try? c.decodeIfPresent(ChinhSachWeb.self, forKey: .web)) ?? nil
    playChoices = (((try? c.decodeIfPresent([String].self, forKey: .playChoices)) ?? nil) ?? [])
      .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
    if let id = s(.playSessionId), !id.isEmpty { playSessionId = id }
    else if let n = (try? c.decodeIfPresent(Int.self, forKey: .playSessionId)) ?? nil { playSessionId = String(n) }
    playApp = s(.playApp).flatMap { $0.isEmpty ? nil : $0 }
    playWeb = ((try? c.decodeIfPresent(Bool.self, forKey: .playWeb)) ?? nil) ?? false
    if let d = (try? c.decodeIfPresent(Double.self, forKey: .playOfflineMinutes)) ?? nil, d.isFinite { playOfflineMinutes = max(0, Int(d.rounded(.down))) }
    maOfflineBiMat = s(.maOfflineBiMat).flatMap { $0.isEmpty ? nil : $0 }
    func so(_ k: CodingKeys) -> Int? {
      guard let d = (try? c.decodeIfPresent(Double.self, forKey: k)) ?? nil, d.isFinite else { return nil }
      return max(0, Int(d.rounded(.down)))
    }
    quyConPhut = so(.quyConPhut); quyTongPhut = so(.quyTongPhut); quyDaDung = so(.quyDaDung)
    appTinhGio = (((try? c.decodeIfPresent([String].self, forKey: .appTinhGio)) ?? nil) ?? [])
      .map { $0.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }.filter { !$0.isEmpty }
    blockedApps = AppBiChan.docDs(c, .blockedApps)
    soSao = (try? c.decodeIfPresent(SoSao.self, forKey: .soSao)) ?? nil
    if let d = (try? c.decodeIfPresent(Double.self, forKey: .sao)) ?? nil, d.isFinite { saoCon = Int(d.rounded(.down)) }
    else { saoCon = (try? c.decodeIfPresent(Int.self, forKey: .saoCon)) ?? nil }
    moHet = ((try? c.decodeIfPresent(Bool.self, forKey: .moHet)) ?? nil) ?? false
    gioiHan = (try? c.decodeIfPresent(GioiHan.self, forKey: .gioiHan)) ?? nil
    tz = s(.tz).flatMap { $0.trimmingCharacters(in: .whitespaces).isEmpty ? nil : $0 }
    if let d = (try? c.decodeIfPresent(Double.self, forKey: .tzPhut)) ?? nil, d.isFinite { tzPhut = Int(d.rounded()) }
    if c.contains(.khoaHetLuc) {
      let v: Any? = (try? c.decodeNil(forKey: .khoaHetLuc)) == true ? NSNull() : s(.khoaHetLuc)
      if let h = Policy.docHanKhoa(v) { bietHanKhoa = true; khoaHetLuc = h }
    }
  }

  /// #979: đọc một giá trị `khoaHetLuc` thô — `NSNull` ⇒ `.some(nil)` (biết, không hạn); chuỗi ISO ⇒ `.some(hạn)`; thiếu / sai định dạng ⇒ nil (không biết).
  public static func docHanKhoa(_ v: Any?) -> Date?? {
    if v is NSNull { return .some(nil) }
    if let s = v as? String, let d = NgayGio.doc(s) { return .some(d) }
    return nil
  }

  public func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: CodingKeys.self)
    try c.encodeIfPresent(serverTime.map(NgayGio.viet), forKey: .serverTime)
    try c.encode(childName, forKey: .childName)
    try c.encode(mode, forKey: .mode)
    try c.encode(locked, forKey: .locked)
    try c.encodeIfPresent(lockReason, forKey: .lockReason)
    try c.encode(allowedApps, forKey: .allowedApps)
    try c.encode(learningApps, forKey: .learningApps)
    try c.encodeIfPresent(minutesLeft, forKey: .minutesLeft)
    try c.encodeIfPresent(grantEndsAt.map(NgayGio.viet), forKey: .grantEndsAt)
    try c.encode(nextCheckSec, forKey: .nextCheckSec)
    try c.encode(canExchangePoints, forKey: .canExchangePoints)
    try c.encodeIfPresent(cheDo, forKey: .cheDo)
    try c.encodeIfPresent(web, forKey: .web)
    if !playChoices.isEmpty { try c.encode(playChoices, forKey: .playChoices) }
    try c.encodeIfPresent(playSessionId, forKey: .playSessionId)
    try c.encodeIfPresent(maOfflineBiMat, forKey: .maOfflineBiMat)
    try c.encodeIfPresent(playApp, forKey: .playApp)
    if playWeb { try c.encode(playWeb, forKey: .playWeb) }
    try c.encodeIfPresent(playOfflineMinutes, forKey: .playOfflineMinutes)
    try c.encodeIfPresent(quyConPhut, forKey: .quyConPhut)
    try c.encodeIfPresent(quyTongPhut, forKey: .quyTongPhut)
    try c.encodeIfPresent(quyDaDung, forKey: .quyDaDung)
    if !appTinhGio.isEmpty { try c.encode(appTinhGio, forKey: .appTinhGio) }
    if !blockedApps.isEmpty { try c.encode(blockedApps, forKey: .blockedApps) }
    try c.encodeIfPresent(soSao, forKey: .soSao)
    try c.encodeIfPresent(saoCon, forKey: .saoCon)
    if moHet { try c.encode(moHet, forKey: .moHet) }
    try c.encodeIfPresent(tz, forKey: .tz)
    try c.encodeIfPresent(tzPhut, forKey: .tzPhut)
    if bietHanKhoa { if let h = khoaHetLuc { try c.encode(NgayGio.viet(h), forKey: .khoaHetLuc) } else { try c.encodeNil(forKey: .khoaHetLuc) } }
    try c.encodeIfPresent(gioiHan, forKey: .gioiHan)
  }

  enum CodingKeys: String, CodingKey {
    case serverTime, childName, mode, locked, lockReason, allowedApps, learningApps, minutesLeft, grantEndsAt, nextCheckSec, canExchangePoints, cheDo, web, blockedApps, playChoices, playSessionId, playApp, playWeb, playOfflineMinutes, maOfflineBiMat
    case quyConPhut, quyTongPhut, quyDaDung, appTinhGio, soSao, saoCon, sao, moHet, gioiHan
    case tz, tzPhut, khoaHetLuc
  }
}

/// Ngày giờ ISO 8601 — máy chủ JS gửi có phần nghìn giây (toISOString), có khi không.
public enum NgayGio {
  private static let coPhanGiay: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f
  }()
  private static let khongPhanGiay = ISO8601DateFormatter()
  private static let khoa = NSLock()

  public static func doc(_ s: String?) -> Date? {
    guard let s, !s.isEmpty else { return nil }
    khoa.lock(); defer { khoa.unlock() }
    return coPhanGiay.date(from: s) ?? khongPhanGiay.date(from: s)
  }

  public static func viet(_ d: Date) -> String {
    khoa.lock(); defer { khoa.unlock() }
    return coPhanGiay.string(from: d)
  }

  /// Bộ mã JSON cho cấu hình + API: ngày giờ là chuỗi ISO, đọc được cả hai dạng.
  public static let encoder: JSONEncoder = {
    let e = JSONEncoder()
    e.dateEncodingStrategy = .custom { d, enc in var c = enc.singleValueContainer(); try c.encode(viet(d)) }
    e.outputFormatting = [.sortedKeys]
    return e
  }()
  public static let decoder: JSONDecoder = {
    let d = JSONDecoder()
    d.dateDecodingStrategy = .custom { dec in
      let c = try dec.singleValueContainer()
      let s = try c.decode(String.self)
      guard let v = doc(s) else { throw DecodingError.dataCorruptedError(in: c, debugDescription: "Ngày giờ sai: \(s)") }
      return v
    }
    return d
  }()
}

/// Kết quả ghép máy (POST api/device/ghep).
public struct KetQuaGhep: Codable, Equatable {
  public var deviceId: String
  public var token: String
  public var childName: String
  public var server: String?
  public init(deviceId: String, token: String, childName: String, server: String? = nil) {
    self.deviceId = deviceId; self.token = token; self.childName = childName; self.server = server
  }
}

/// Lệnh máy chủ gửi kèm dong-bo (vd «go» = gỡ máy khỏi gia đình).
public struct LenhMay: Equatable { public var id: String; public var loai: String }

/// Kết quả dong-bo đã tách.
public struct KetQuaDongBo {
  public var policy: Policy
  public var nextCheckSec: Int
  public var lenh: [LenhMay]
  /// Tín hiệu `danhSachApp` ở gốc phản hồi (nil = máy chủ cũ).
  public var danhSachApp: TinHieuDanhSachApp?
  /// L13 (06/11): ai đang dùng máy dùng chung (`nguoiDung` ở gốc). nil = máy chủ cũ.
  public var nguoiDung: NguoiDungMay?
  /// #339 (17/11): id các bé được gán máy (`dsCon` ở gốc dong-bo / nhip). nil = máy chủ cũ.
  public var dsCon: [String]?
  /// #1007: `tuDangXuat` ở gốc dong-bo (không có trường ⇒ máy chủ cũ).
  public var tuDangXuat = TuDangXuatCauHinh.mayChuCu
  /// #1136: `hoiNhiemVu` ở gốc dong-bo (bé đang dùng theo máy chủ); không có trường ⇒ false.
  public var hoiNhiemVu = false
  public init(policy: Policy, nextCheckSec: Int, lenh: [LenhMay], danhSachApp: TinHieuDanhSachApp? = nil) {
    self.policy = policy; self.nextCheckSec = nextCheckSec; self.lenh = lenh; self.danhSachApp = danhSachApp
  }
}

/// Kết quả tạo lời xin (POST api/device/yeu-cau) — `status` «cho» | «tu_duyet»; máy chủ cũ chỉ có `trang_thai`.
public struct KetQuaYeuCau: Equatable {
  public var id: String
  public var trangThai: String
  public init(id: String, trangThai: String) { self.id = id; self.trangThai = trangThai }
}

/// Trạng thái tác tử gửi kèm mỗi lần đồng bộ — cùng khoá với agent-win AgentStatus (máy chủ lưu JSON này).
public struct TrangThaiAgent: Codable, Equatable {
  public var agent = "mac"
  public var version = PhienBan.hienTai
  public var mode: String
  public var appLockerApplied = false            // macOS không có AppLocker — luôn false, giữ khoá cho máy chủ
  public var trayAlive: Bool
  public var childSessionActive: Bool
  public var offline: Bool
  public var cheDo: String
  public var moCoi = false
  public var quyen: [String: Bool]
  public var phienKhac: Bool
  public var conLaAdmin: Bool?                   // true khi tài khoản Con còn quyền admin (nil = ổn, bỏ khỏi JSON)
  public var playSeconds: Double?                // Mac chưa đo giây theo phiên chơi bằng sao ⇒ để nil (Codable bỏ hẳn khỏi JSON) — máy chủ coi như agent đời cũ, trang khay là nguồn nhịp. Gửi 0 sẽ làm phiên bị tạm rồi đóng sau 3 phút

  public init(mode: String, trayAlive: Bool, childSessionActive: Bool, offline: Bool, cheDo: String, phienKhac: Bool) {
    self.mode = mode; self.trayAlive = trayAlive; self.childSessionActive = childSessionActive; self.offline = offline
    self.cheDo = cheDo; self.phienKhac = phienKhac
    // Như QuyenBaoVe.Tinh: khay chỉ chạy khi Con đang đăng nhập — Con chưa đăng nhập thì không tính là thiếu.
    var q: [String: Bool] = ["dichVu": true, "khay": trayAlive || !childSessionActive, "chanThat": cheDo == CheDoAgent.chan]
    if phienKhac { q["phienCon"] = false }
    self.quyen = q
  }
}

/// Phút dùng theo (ngày, app) gửi lên dong-bo: {muc, phut, day}.
public struct MucDung: Codable, Equatable {
  public var muc: String
  public var phut: Int
  public var day: String
  /// #267 máy dùng chung: bé của dòng (`phut` = tổng của bé đó trong ngày). nil = máy cũ / chưa biết bé (máy chủ tính cho bé đang dùng).
  public var con: String?
  public init(muc: String, phut: Int, day: String, con: String? = nil) { self.muc = muc; self.phut = phut; self.day = day; self.con = con }
}
