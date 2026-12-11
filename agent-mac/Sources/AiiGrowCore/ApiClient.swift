// Client API máy Con (agent-win ApiClient.cs) — Bearer token của máy, cùng đường + cùng thân JSON với agent Windows:
//   POST api/device/ghep        {ma, nen: "mac", tenMay}           → {deviceId, token, childName}
//   POST api/device/dong-bo     {status, clientTime, usage[]}      → {...Policy chung, nextCheckSec, lenh[], mac|windows: Policy cho agent}
//   POST api/device/yeu-cau     {loai, phut, giaTri, lyDo}         → {id, trang_thai, status}
//   GET  api/device/yeu-cau/:id                                   → {status: duoc|cho|tu_choi, trangThai}
import Foundation

public struct LoiApi: Error, Equatable, CustomStringConvertible {
  public var maHttp: Int?
  /// Mã lỗi máy chủ (`error`), vd «token_sai», «ma_sai».
  public var ma: String?
  public var chu: String
  /// Trường phụ cạnh `{error, message}` (S3 06/11): «còn N lần thử», «chờ N giây».
  public var conLan: Int?
  public var choGiay: Int?
  public init(maHttp: Int? = nil, ma: String? = nil, chu: String, conLan: Int? = nil, choGiay: Int? = nil) {
    self.maHttp = maHttp; self.ma = ma; self.chu = chu; self.conLan = conLan; self.choGiay = choGiay
  }
  public var description: String { chu }
  /// Không tới được máy chủ / máy chủ lỗi ⇒ chạy offline theo Policy nhớ.
  public var laMang: Bool { maHttp == nil || maHttp! >= 500 }
  /// Mã lỗi của ghep-goi khi token gói cài hỏng hẳn (server/lib/lenh-may.ts › doiGoiCai) — daemon xoá token, tray quay về ô mã 6 số.
  public static let maTokenGoiHong: Set<String> = ["ma_sai", "ma_da_dung", "ma_het_han", "sai_nen_tang"]
  /// Máy chủ KHẲNG ĐỊNH máy đã bị gỡ khỏi gia đình.
  public var laTokenSai: Bool { maHttp == 401 && (ma == "token_sai" || ma == "device_unknown") }
}

/// Phần API daemon cần — tách protocol để test bằng bản giả.
public protocol MayChuApi: AnyObject {
  func ghep(ma: String, tenMay: String) async throws -> KetQuaGhep
  func dongBo(trangThai: TrangThaiAgent, dung: [MucDung], luc: Date) async throws -> KetQuaDongBo
  /// Như trên + `phutBoiMa` (sổ sao 15/11): phút «Tính phút» dùng lúc máy mở bằng mã offline kể từ lần đồng bộ trước — máy chủ không trừ sao phần này.
  func dongBo(trangThai: TrangThaiAgent, dung: [MucDung], luc: Date, phutBoiMa: Int) async throws -> KetQuaDongBo
  /// #263: Con «Xin Ba Mẹ cho vay sao» — POST api/device/yeu-cau {loai: vay_sao, soSao, mucDich: choi|qua, quaId?, lyDo?}.
  func xinVay(soSao: Int, mucDich: String?, quaId: String?, lyDo: String?) async throws -> KetQuaYeuCau
  /// GET api/device/yeu-cau/:id kèm kết quả (#258: ketQua, nhom, tenNguoiDuyet, loiNhan).
  func chiTietYeuCau(id: String) async throws -> KetQuaLoiXin
  func taoYeuCau(loai: String, phut: Int?, giaTri: String?, lyDo: String) async throws -> KetQuaYeuCau
  /// → «duoc» | «cho» | «tu_choi»
  func trangThaiYeuCau(id: String) async throws -> String
  /// Sau khi ghép máy: dùng token + máy chủ mới ngay (không cần khởi động lại daemon).
  func datPhien(mayChu: String, token: String)
  /// POST api/device/lenh/:id/xong — báo đã thực thi lệnh (vd «go») TRƯỚC khi xoá token.
  func baoXongLenh(id: String) async throws
  /// GET api/agent/ban-moi?platform=mac — nil nếu máy chủ không có manifest.
  func banMoi() async throws -> BanMoi?
  /// POST api/device/ung-dung — danh sách app thật (DanhSachApp.swift).
  func guiUngDung(_ than: ThanGuiApp) async throws -> KetQuaGuiApp
  /// App của Con: GET/POST api/device/<path> (path đã qua HocVienPaths), trả thân JSON nguyên văn.
  func hocVien(method: String, path: String, than: Data?) async throws -> Data
  /// POST api/device/phien/xet {muc} — máy chủ quyết cho chơi bằng sao hay không (+ số phút tối đa).
  func xetChoi(muc: String) async throws -> KetQuaXetChoi
  /// POST api/device/phien/mo {muc} — mở phiên chơi bằng sao (sau khi xét «được»).
  func moChoi(muc: String) async throws -> KetQuaMoChoi
  /// POST api/device/phien/nhip {id, dangDung} — nhịp phiên chơi (máy chủ trừ sao theo phút, hết thì «ket_thuc»). Trả trangThai.
  func nhipChoi(id: String, dangDung: Bool) async throws -> String
  /// POST api/device/phien/bu {ma, id, muc, phut, batDau, ketThuc} — gửi bù phút chơi lúc mất mạng (TRƯỚC dong-bo), `ma` một lần.
  func guiPhienBu(_ than: [String: Any]) async throws
  /// POST api/device/ghep-goi {token, nen, tenMay} — ghép một chạm bằng token trong tên gói cài.
  func ghepGoi(token: String, tenMay: String) async throws -> KetQuaGhep
  /// POST api/device/log · su-kien · web/lich-su — thân dựng sẵn (NhatKyMay / LichSuWeb).
  func guiNhatKy(_ duong: String, _ than: [String: Any]) async throws
  /// GET api/device/ho-so-dns — JSON nguyên văn.
  func hoSoDns() async throws -> Data
  /// POST api/device/xin-duyet {muc, ten?, lyDo?, kieu?} — Con «Xin Ba Mẹ duyệt» app / web lạ (05/11, lý do không bắt buộc).
  /// #422: `kieu` «app» | «web» (thẻ «App trên Mac» / «Trang web»); nil ⇒ máy chủ tự xếp. Máy chủ cũ bỏ qua trường lạ.
  /// kieu «web» mà không phải tên miền ⇒ 400 `web_sai` (message máy chủ hiện cho Con).
  func xinDuyet(muc: String, ten: String?, lyDo: String?, kieu: String?) async throws -> KetQuaYeuCau
  /// #1020: POST api/device/xin-duyet {kieu: "tep", muc: URL file:///, ten, sha256, lyDo?} — sai dạng ⇒ 400 `tep_sai` (message máy chủ hiện cho Con).
  func xinTep(muc: String, ten: String, sha256: String, lyDo: String?) async throws -> KetQuaYeuCau
  /// Máy dùng chung — PIN theo bé (L13, docs/API.md «S3»): `GET ho-so` · `POST dang-nhap-be {con, pin}` · `POST quen-pin {con}` ·
  /// `POST ba-me-dang-xuat {ma}` (#1094) · `POST dang-xuat` · `POST khoa-lai`. Chỉ các đường trong `DuongMayChung`.
  func mayChung(_ method: String, _ path: String, _ than: [String: Any]?) async throws -> Data
  /// P1 (07/11): long-poll `GET cho-thay-doi?ver=N` — máy chủ giữ ≤ ~25 giây, trả ngay khi Ba Mẹ đổi gì. `ver` nil ⇒ lấy mốc ngay.
  func choThayDoi(ver: Int?) async throws -> KetQuaCho
  /// #1136: POST api/device/hoi-nhiem-vu {luaChon, noiDung, luc, ma, con?} — câu trả lời của bé khi mở máy (`ma` một lần).
  func guiHoiNhiemVu(_ than: [String: Any]) async throws
}

/// Đường máy dùng chung daemon được gọi (không cho đi đường tuỳ ý).
public enum DuongMayChung {
  public static let ds: Set<String> = ["GET ho-so", "POST dang-nhap-be", "POST quen-pin", "POST ba-me-dang-xuat", "POST dang-xuat", "POST khoa-lai"]
  public static func duoc(_ method: String, _ path: String) -> Bool { ds.contains(method.uppercased() + " " + path) }
}

/// Kết quả phien/xet. KHÔNG mang số sao sang tray — chỉ «được / không», câu nhắc, số phút.
public struct KetQuaXetChoi: Equatable, Sendable {
  public var duoc: Bool
  public var lyDo: String?
  public var cau: String?
  /// Số phút tối đa (máy chủ cộng phút thưởng ⇒ có thể lẻ) — hiện làm tròn xuống.
  public var phutToiDa: Double?
  public init(duoc: Bool, lyDo: String? = nil, cau: String? = nil, phutToiDa: Double? = nil) { self.duoc = duoc; self.lyDo = lyDo; self.cau = cau; self.phutToiDa = phutToiDa }
  public var phutHienThi: Int? { phutToiDa.map { Int($0.rounded(.down)) } }
}

public struct KetQuaMoChoi: Equatable, Sendable {
  public var id: String?
  public var phutToiDa: Double?
  public init(id: String?, phutToiDa: Double? = nil) { self.id = id; self.phutToiDa = phutToiDa }
}

public extension MayChuApi {
  func datPhien(mayChu: String, token: String) {}
  func choThayDoi(ver: Int?) async throws -> KetQuaCho { throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa có chờ thay đổi") }
  func baoXongLenh(id: String) async throws {}
  func banMoi() async throws -> BanMoi? { nil }
  func guiUngDung(_ than: ThanGuiApp) async throws -> KetQuaGuiApp { throw LoiApi(maHttp: 404, ma: "not_found", chu: "Máy chủ chưa có danh sách app") }
  func hocVien(method: String, path: String, than: Data?) async throws -> Data { throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa có app của Con") }
  func xetChoi(muc: String) async throws -> KetQuaXetChoi { throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa hỗ trợ chơi bằng sao") }
  func moChoi(muc: String) async throws -> KetQuaMoChoi { throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa hỗ trợ chơi bằng sao") }
  func nhipChoi(id: String, dangDung: Bool) async throws -> String { throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa hỗ trợ nhịp phiên") }
  func guiPhienBu(_ than: [String: Any]) async throws {}
  func ghepGoi(token: String, tenMay: String) async throws -> KetQuaGhep { throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa hỗ trợ ghép một chạm") }
  func guiNhatKy(_ duong: String, _ than: [String: Any]) async throws {}
  func guiHoiNhiemVu(_ than: [String: Any]) async throws { throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa hỗ trợ hỏi nhiệm vụ") }
  func hoSoDns() async throws -> Data { throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa có hồ sơ DNS") }
  func xinDuyet(muc: String, ten: String?, lyDo: String?, kieu: String?) async throws -> KetQuaYeuCau {
    try await taoYeuCau(loai: kieu == "web" ? "mo_web" : "cai_app", phut: nil, giaTri: muc, lyDo: lyDo ?? "")
  }
  func dongBo(trangThai: TrangThaiAgent, dung: [MucDung], luc: Date, phutBoiMa: Int) async throws -> KetQuaDongBo {
    try await dongBo(trangThai: trangThai, dung: dung, luc: luc)
  }
  func xinTep(muc: String, ten: String, sha256: String, lyDo: String?) async throws -> KetQuaYeuCau {
    throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa hỗ trợ xin mở tệp trên máy")
  }
  func xinVay(soSao: Int, mucDich: String?, quaId: String?, lyDo: String?) async throws -> KetQuaYeuCau {
    try await taoYeuCau(loai: "vay_sao", phut: soSao, giaTri: quaId, lyDo: lyDo ?? "")
  }
  func chiTietYeuCau(id: String) async throws -> KetQuaLoiXin { KetQuaLoiXin(status: try await trangThaiYeuCau(id: id)) }
  func mayChung(_ method: String, _ path: String, _ than: [String: Any]?) async throws -> Data {
    throw LoiApi(maHttp: 404, ma: "khong_co_duong", chu: "Máy chủ chưa hỗ trợ PIN theo bé")
  }
}

public final class ApiClient: MayChuApi {
  public static let mayChuMacDinh = "https://aiigrow.aiilab.vn"

  /// mayChu + token đổi được (ghép máy qua IPC xong là dùng ngay): đọc/ghi dưới khoá.
  private let khoaPhien = NSLock()
  private var _mayChu: String
  private var _token: String?
  private let session: URLSession
  /// Phiên riêng cho long-poll (hạn đọc 40 giây > thời gian máy chủ giữ ~25 giây); test truyền `session` thì dùng chung.
  private let phienCho: URLSession
  public var mayChu: String { khoaPhien.lock(); defer { khoaPhien.unlock() }; return _mayChu }
  private var token: String? { khoaPhien.lock(); defer { khoaPhien.unlock() }; return _token }

  public func datPhien(mayChu: String, token: String) {
    khoaPhien.lock(); defer { khoaPhien.unlock() }
    _mayChu = ApiClient.chuanMayChu(mayChu)
    _token = token.isEmpty ? nil : token
  }

  public init(mayChu: String = ApiClient.mayChuMacDinh, token: String? = nil, session: URLSession? = nil) {
    self._mayChu = ApiClient.chuanMayChu(mayChu)
    self._token = (token?.isEmpty ?? true) ? nil : token
    if let session { self.session = session; self.phienCho = session } else {
      let c = URLSessionConfiguration.ephemeral
      c.timeoutIntervalForRequest = 20
      c.timeoutIntervalForResource = 30
      self.session = URLSession(configuration: c)
      let d = URLSessionConfiguration.ephemeral
      d.timeoutIntervalForRequest = 40
      d.timeoutIntervalForResource = 45
      self.phienCho = URLSession(configuration: d)
    }
  }

  public static func chuanMayChu(_ s: String) -> String {
    var t = s.trimmingCharacters(in: .whitespacesAndNewlines)
    if t.isEmpty { t = mayChuMacDinh }
    if !t.contains("://") { t = "https://" + t }
    while t.hasSuffix("/") { t.removeLast() }
    return t
  }

  public func ghepGoi(token: String, tenMay: String) async throws -> KetQuaGhep {
    try ApiClient.tachGhep(try await gui("POST", "api/device/ghep-goi", ["token": token, "nen": "mac", "tenMay": tenMay]), mayChu: mayChu)
  }

  public func guiNhatKy(_ duong: String, _ than: [String: Any]) async throws { _ = try await gui("POST", "api/device/" + duong, than) }

  public func guiHoiNhiemVu(_ than: [String: Any]) async throws { _ = try await gui("POST", "api/device/hoi-nhiem-vu", than) }

  public func choThayDoi(ver: Int?) async throws -> KetQuaCho {
    let d = try await guiTho("GET", ChoThayDoi.duong(ver: ver), nil, phien: phienCho)
    guard let kq = KetQuaCho.doc(d) else { throw LoiApi(chu: "Máy chủ trả «chờ thay đổi» không đúng định dạng") }
    return kq
  }

  public func hoSoDns() async throws -> Data { try await gui("GET", "api/device/ho-so-dns", nil) }

  public func mayChung(_ method: String, _ path: String, _ than: [String: Any]?) async throws -> Data {
    guard DuongMayChung.duoc(method, path) else { throw LoiApi(ma: "duong_sai", chu: "Đường không hỗ trợ.") }
    // #337: hồ sơ máy luôn xin kèm gói luật mất mạng của từng bé (GoiOffline.swift); máy chủ cũ bỏ qua tham số
    let duong = method.uppercased() == "GET" && path == "ho-so" ? GoiOffline.duongHoSo : path
    return try await gui(method.uppercased(), "api/device/" + duong, method.uppercased() == "POST" ? (than ?? [:]) : nil)
  }

  public func ghep(ma: String, tenMay: String) async throws -> KetQuaGhep {
    try ApiClient.tachGhep(try await gui("POST", "api/device/ghep", ["ma": ma.trimmingCharacters(in: .whitespaces), "nen": "mac", "tenMay": tenMay]), mayChu: mayChu)
  }

  static func tachGhep(_ d: Data, mayChu: String) throws -> KetQuaGhep {
    guard let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { throw LoiApi(chu: "Máy chủ trả dữ liệu không đúng định dạng") }
    let token = o["token"] as? String ?? ""
    guard !token.isEmpty else { throw LoiApi(chu: "Máy chủ không trả token") }
    let server = (o["server"] as? String).flatMap { $0.isEmpty ? nil : ApiClient.chuanMayChu($0) } ?? mayChu
    return KetQuaGhep(deviceId: ApiClient.chuoi(o["deviceId"]) ?? "", token: token, childName: o["childName"] as? String ?? "", server: server)
  }

  public func dongBo(trangThai: TrangThaiAgent, dung: [MucDung], luc: Date) async throws -> KetQuaDongBo {
    try await dongBo(trangThai: trangThai, dung: dung, luc: luc, phutBoiMa: 0)
  }

  public func dongBo(trangThai: TrangThaiAgent, dung: [MucDung], luc: Date, phutBoiMa: Int) async throws -> KetQuaDongBo {
    try ApiClient.tachDongBo(try await gui("POST", "api/device/dong-bo", try ApiClient.thanDongBo(trangThai: trangThai, dung: dung, luc: luc, phutBoiMa: phutBoiMa)))
  }

  /// Thân dong-bo (thuần, test được): `usage[].con` khi biết bé (#267), `phutBoiMa` khi > 0 (sổ sao 15/11).
  static func thanDongBo(trangThai: TrangThaiAgent, dung: [MucDung], luc: Date, phutBoiMa: Int) throws -> [String: Any] {
    let st = try JSONSerialization.jsonObject(with: NgayGio.encoder.encode(trangThai))
    var body: [String: Any] = [
      "status": st,
      "clientTime": NgayGio.viet(luc),
      "usage": dung.map { d -> [String: Any] in
        var m: [String: Any] = ["muc": d.muc, "phut": d.phut, "day": d.day]
        if let c = d.con, !c.isEmpty { m["con"] = c }
        return m
      },
    ]
    if phutBoiMa > 0 { body["phutBoiMa"] = phutBoiMa }
    return body
  }

  /// Tách phản hồi dong-bo (thuần, test được).
  public static func tachDongBo(_ raw: Data) throws -> KetQuaDongBo {
    var p = try PolicyParser.parse(PolicyParser.layKhoiPolicy(raw))
    var next = p.nextCheckSec
    var lenh: [LenhMay] = []
    var dsApp: TinHieuDanhSachApp?
    var nguoiDung: NguoiDungMay?
    if let o = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] {
      if let n = o["nextCheckSec"] as? Int, n > 0 { next = n }
      for l in o["lenh"] as? [[String: Any]] ?? [] {
        if let id = chuoi(l["id"]), let loai = l["loai"] as? String, !id.isEmpty, !loai.isEmpty { lenh.append(LenhMay(id: id, loai: loai)) }
      }
      dsApp = TinHieuDanhSachApp.tach(o)
      nguoiDung = NguoiDungMay.doc(o["nguoiDung"])
      // 15/11: sổ sao + chế độ app & web nằm ở GỐC (khối mac/windows giữ hình dạng cũ cho agent cũ)
      p.soSao = SoSao.doc(o["sao"])
      p.gioiHan = GioiHan.doc(o["gioiHan"])
      if (o["cheDo"] as? String) == CheDoApp.moHet { p.moHet = true }
      // #979: hạn khoá — khối mac/windows có trường thì đã đọc ở Policy; không thì lấy ở gốc (Policy chung, server/lib/may-con.ts)
      let khoi = (o["mac"] ?? o["windows"]) as? [String: Any]          // khối có trường (kể cả sai định dạng) ⇒ không lấy gốc — như agent-win
      if !p.bietHanKhoa, khoi?.keys.contains("khoaHetLuc") != true, o.keys.contains("khoaHetLuc"), let h = Policy.docHanKhoa(o["khoaHetLuc"]) { p.bietHanKhoa = true; p.khoaHetLuc = h }
      if p.tz == nil, let t = o["tz"] as? String, !t.trimmingCharacters(in: .whitespaces).isEmpty { p.tz = t }
    }
    var kq = KetQuaDongBo(policy: p, nextCheckSec: min(max(next, 10), 600), lenh: lenh, danhSachApp: dsApp)
    kq.nguoiDung = nguoiDung
    // #339: bé được gán máy — lệch danh sách đang nhớ ⇒ tải lại ho-so ngay / đẩy bé bị bỏ gán ra (nil = máy chủ cũ)
    if let o = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] {
      if let ds = o["dsCon"] as? [Any] { kq.dsCon = ds.compactMap { chuoi($0) } }
      kq.tuDangXuat = TuDangXuatCauHinh.doc(o)        // #1007: máy chung tự đăng xuất
      kq.hoiNhiemVu = HoiNhiemVu.doc(o)               // #1136: hỏi bé về nhiệm vụ khi mở máy
    }
    return kq
  }

  public func taoYeuCau(loai: String, phut: Int?, giaTri: String?, lyDo: String) async throws -> KetQuaYeuCau {
    var body: [String: Any] = ["loai": loai, "lyDo": lyDo]
    if let phut { body["phut"] = min(max(phut, 5), 240) }
    if let giaTri { body["giaTri"] = giaTri }
    let d = try await gui("POST", "api/device/yeu-cau", body)
    guard let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let id = ApiClient.chuoi(o["id"]) else {
      throw LoiApi(chu: "Máy chủ trả dữ liệu không đúng định dạng")
    }
    let st = (o["status"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? (o["trang_thai"] as? String ?? "cho")
    return KetQuaYeuCau(id: id, trangThai: st)
  }

  public func xinDuyet(muc: String, ten: String?, lyDo: String?, kieu: String?) async throws -> KetQuaYeuCau {
    var body: [String: Any] = ["muc": muc]
    if let ten, !ten.isEmpty { body["ten"] = ten }
    if let kieu = XinThem.kieuHopLe(kieu) { body["kieu"] = kieu }
    if let lyDo, !lyDo.isEmpty { body["lyDo"] = lyDo }
    return try ApiClient.tachYeuCau(try await gui("POST", "api/device/xin-duyet", body))
  }

  public func xinTep(muc: String, ten: String, sha256: String, lyDo: String?) async throws -> KetQuaYeuCau {
    var body: [String: Any] = ["kieu": "tep", "muc": muc, "ten": ten, "sha256": sha256]
    if let lyDo, !lyDo.isEmpty { body["lyDo"] = lyDo }
    return try ApiClient.tachYeuCau(try await gui("POST", "api/device/xin-duyet", body))
  }

  public func xinVay(soSao: Int, mucDich: String?, quaId: String?, lyDo: String?) async throws -> KetQuaYeuCau {
    let so = min(max(soSao, 1), 1000)
    var body: [String: Any] = ["loai": "vay_sao", "soSao": so, "mucDich": mucDich == "qua" ? "qua" : "choi"]
    if let quaId, !quaId.isEmpty { body["quaId"] = quaId }
    if let lyDo, !lyDo.isEmpty { body["lyDo"] = lyDo }
    do { return try ApiClient.tachYeuCau(try await gui("POST", "api/device/yeu-cau", body)) }
    catch let e as LoiApi where e.maHttp == 400 && e.ma == "loai_sai" {
      // máy chủ trước sổ sao chưa biết «vay_sao» ⇒ lời xin thêm giờ cũ (cùng số = số phút; máy chủ cũ chỉ nhận 5–240)
      guard (5...240).contains(so) else {
        throw LoiApi(maHttp: 400, ma: "so_sao_sai", chu: "Máy chủ chưa hỗ trợ vay sao. Con xin từ 5 đến 240 phút nhé.")
      }
      return try await taoYeuCau(loai: "them_gio", phut: so, giaTri: nil, lyDo: lyDo ?? "Con xin vay \(so) sao")
    }
  }

  public func chiTietYeuCau(id: String) async throws -> KetQuaLoiXin {
    let ma = id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed.subtracting(CharacterSet(charactersIn: "/"))) ?? id
    guard let kq = KetQuaLoiXin.doc(try await gui("GET", "api/device/yeu-cau/" + ma, nil)) else { throw LoiApi(chu: "Máy chủ trả dữ liệu không đúng định dạng") }
    return kq
  }

  static func tachYeuCau(_ d: Data) throws -> KetQuaYeuCau {
    guard let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let id = ApiClient.chuoi(o["id"]) else {
      throw LoiApi(chu: "Máy chủ trả dữ liệu không đúng định dạng")
    }
    let st = (o["status"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? (o["trang_thai"] as? String ?? "cho")
    return KetQuaYeuCau(id: id, trangThai: st)
  }

  /// Kiểm bản mới (GET api/agent/ban-moi?platform=mac) → {version, url, sha256}; `null` ⇒ nil (chưa phát hành). Công khai, không cần token.
  /// Thiếu trường / không phải JSON (proxy trả trang lạ…) ⇒ ném lỗi, KHÔNG coi là «đang là bản mới nhất».
  public func banMoi() async throws -> BanMoi? {
    let d = try await gui("GET", "api/agent/ban-moi?platform=mac", nil)
    let o = try? JSONSerialization.jsonObject(with: d, options: [.fragmentsAllowed])
    if o is NSNull { return nil }
    guard let o = o as? [String: Any], let v = o["version"] as? String, let u = o["url"] as? String, let s = o["sha256"] as? String else {
      throw LoiApi(chu: "Manifest bản mới không đúng định dạng")
    }
    return BanMoi(version: v, url: u, sha256: s, chuKyKiemPhut: LuatCapNhat.docChuKy(o["chuKyKiemPhut"]))
  }

  public func guiUngDung(_ than: ThanGuiApp) async throws -> KetQuaGuiApp {
    let d = try await gui("POST", "api/device/ung-dung", try than.json())
    let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    return KetQuaGuiApp(bam: o?["bam"] as? String, soApp: o?["soApp"] as? Int, thieuIcon: o?["thieuIcon"] as? [String])
  }

  public func baoXongLenh(id: String) async throws {
    let ma = id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed.subtracting(CharacterSet(charactersIn: "/"))) ?? id
    _ = try await gui("POST", "api/device/lenh/" + ma + "/xong", [:])
  }

  public func trangThaiYeuCau(id: String) async throws -> String {
    let ma = id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed.subtracting(CharacterSet(charactersIn: "/"))) ?? id
    let d = try await gui("GET", "api/device/yeu-cau/" + ma, nil)
    guard let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { throw LoiApi(chu: "Máy chủ trả dữ liệu không đúng định dạng") }
    return o["status"] as? String ?? "cho"
  }

  public func hocVien(method: String, path: String, than: Data?) async throws -> Data {
    try await guiTho(method.uppercased() == "POST" ? "POST" : "GET", "api/device/" + path, method.uppercased() == "POST" ? (than ?? Data("{}".utf8)) : nil)
  }

  public func xetChoi(muc: String) async throws -> KetQuaXetChoi {
    let d = try await gui("POST", "api/device/phien/xet", ["muc": muc])
    guard let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { throw LoiApi(chu: "Máy chủ trả dữ liệu không đúng định dạng") }
    return KetQuaXetChoi(duoc: (o["duoc"] as? Bool) ?? false, lyDo: o["lyDo"] as? String, cau: o["cau"] as? String,
                         phutToiDa: (o["phutToiDa"] as? NSNumber)?.doubleValue)
  }

  public func moChoi(muc: String) async throws -> KetQuaMoChoi {
    let d = try await gui("POST", "api/device/phien/mo", ["muc": muc])
    let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    return KetQuaMoChoi(id: ApiClient.chuoi(o?["id"]), phutToiDa: (o?["phutToiDa"] as? NSNumber)?.doubleValue)
  }

  public func guiPhienBu(_ than: [String: Any]) async throws { _ = try await gui("POST", "api/device/phien/bu", than) }

  public func nhipChoi(id: String, dangDung: Bool) async throws -> String {
    let d = try await gui("POST", "api/device/phien/nhip", ["id": id, "dangDung": dangDung])
    let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    return o?["trangThai"] as? String ?? ""
  }

  // MARK: gửi

  private func gui(_ method: String, _ path: String, _ body: [String: Any]?) async throws -> Data {
    try await guiTho(method, path, try body.map { try JSONSerialization.data(withJSONObject: $0) })
  }

  private func guiTho(_ method: String, _ path: String, _ body: Data?, phien: URLSession? = nil) async throws -> Data {
    let mayChu = self.mayChu, token = self.token
    guard let url = URL(string: mayChu + "/" + path) else { throw LoiApi(chu: "Địa chỉ máy chủ sai") }
    var req = URLRequest(url: url)
    req.httpMethod = method
    req.setValue("application/json", forHTTPHeaderField: "Accept")
    req.setValue(PhienBan.hienTai, forHTTPHeaderField: "X-AiiGrow-Ban")       // máy chủ ghi bản đang chạy
    if let token { req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
    if let body {
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
      req.httpBody = body
    }
    let data: Data, resp: URLResponse
    do { (data, resp) = try await (phien ?? session).data(for: req) } catch {
      throw LoiApi(chu: "Không kết nối được máy chủ: \(error.localizedDescription)")
    }
    let ma = (resp as? HTTPURLResponse)?.statusCode ?? 0
    guard (200..<300).contains(ma) else {
      let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
      let loi = o?["error"] as? String, cau = o?["message"] as? String
      throw LoiApi(maHttp: ma, ma: loi, chu: cau ?? loi ?? "Máy chủ báo lỗi \(ma)",
                   conLan: (o?["conLan"] as? NSNumber)?.intValue, choGiay: (o?["choGiay"] as? NSNumber)?.intValue)
    }
    return data
  }

  /// id là chuỗi hoặc số (FlexStringConverter).
  static func chuoi(_ v: Any?) -> String? { JsonMem.chuoi(v) }
}
