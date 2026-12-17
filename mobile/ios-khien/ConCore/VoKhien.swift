// Lớp vỏ của module native Expo `aiigrow-khien` (#1070) — phần logic thuần, test được bằng bản giả như DongBo.
// Module (ios-khien/ExpoModule/) chỉ dựng VoKhien bằng bản thật (KhienThat, LichThat, UyQuyenThat, LuaChonApp, Keychain) và đổi kết quả
// sang giá trị JS. Không gọi mạng gì ngoài những lời gọi DongBo.chay đã có.
import Foundation

/// Nơi giữ token máy (app: Keychain qua KhoBiMat; test: bộ nhớ).
public protocol KhoToken: AnyObject {
  func doc() -> String?
  func ghi(_ token: String?)
}

/// Kết quả `dongBo(nguon)` trả cho JS: `{ ok, khienLyDo?, loi?, chuaGhep?, daGo? }`.
public struct KetQuaVo: Equatable {
  public var ok: Bool
  public var khienLyDo: String? = nil
  public var loi: String? = nil
  public var chuaGhep: Bool = false
  public var daGo: Bool = false

  public var tuDien: [String: Any] {
    var d: [String: Any] = ["ok": ok]
    if let khienLyDo { d["khienLyDo"] = khienLyDo }
    if let loi { d["loi"] = loi }
    if chuaGhep { d["chuaGhep"] = true }
    if daGo { d["daGo"] = true }
    return d
  }
}

public final class VoKhien {
  let kho: KhoGiaTri
  let khien: HeThongKhien
  let lich: HeThongLich
  let uyQuyen: HeThongUyQuyen
  let chon: NguonLuaChon
  let token: KhoToken
  let vanChuyen: VanChuyen
  let phienBan: String
  let docBiMatOffline: (() -> String?)?
  let luuBiMatOffline: ((String) -> Void)?
  let khoCho: KhoGiaTri?

  public init(kho: KhoGiaTri, khien: HeThongKhien, lich: HeThongLich, uyQuyen: HeThongUyQuyen, chon: NguonLuaChon, token: KhoToken,
              phienBan: String, vanChuyen: VanChuyen = VanChuyenURLSession(),
              docBiMatOffline: (() -> String?)? = nil, luuBiMatOffline: ((String) -> Void)? = nil, khoCho: KhoGiaTri? = nil) {
    self.kho = kho; self.khien = khien; self.lich = lich; self.uyQuyen = uyQuyen; self.chon = chon; self.token = token
    self.phienBan = phienBan; self.vanChuyen = vanChuyen
    self.docBiMatOffline = docBiMatOffline; self.luuBiMatOffline = luuBiMatOffline; self.khoCho = khoCho
  }

  /// `phienBan` gửi trong nhip từ app AiiGrow: `app-ios-<version app>` (agent-ios gửi `ios-0.2.0`).
  public static func phienBanApp(_ version: String?) -> String {
    let v = version?.trimmingCharacters(in: .whitespaces) ?? ""
    return "app-ios-\(v.isEmpty ? "0" : v)"
  }

  /// Trạng thái uỷ quyền của HeThongUyQuyen ⇒ `Quyen` bên JS.
  public static func quyenTu(_ trangThai: String) -> String {
    switch trangThai {
    case "approved": return "duoc"
    case "denied": return "tu_choi"
    case "khong_ho_tro": return "khong_ho_tro"
    default: return "chua"
    }
  }

  /// Trạng thái tại máy thuộc về một lần ghép — rời gia đình / đổi token thì quên hết (khiên + lịch gỡ ở `datMay(nil)`).
  static let khoaTheoGhep = [Khoa.keHoach, Khoa.nhatKyDung, Khoa.khienDangAp, Khoa.lanDongBo, Khoa.thongTinMay, Khoa.yeuCauDangCho,
                             Khoa.moTamOffline, Khoa.suKienCho, Khoa.phienMay, Khoa.hoSoMay, Khoa.demSai, Khoa.viecChoMang,
                             Khoa.lichDangKy, Khoa.xinChoMang, Khoa.mocNghiTaiMay, Khoa.conCuoi, Khoa.xinTuManChan, Khoa.xinTuManChanLoai,
                             Khoa.veBaMeOffline]
  /// Thuộc về gia đình (rời gia đình mới quên): máy chủ, app Ba Mẹ chọn trên máy.
  static let khoaGiaDinh = [Khoa.mayChu, Khoa.chonHoc, Khoa.chonGiaiTri, Khoa.chonChan]

  /// JS `datMay({ token, mayChu })`: token ⇒ Keychain (+ địa chỉ máy chủ vào app group); null ⇒ gỡ khiên, dừng lịch, xoá kế hoạch.
  /// Token khác token đang giữ — kể cả lúc chưa giữ token nào (sau 401 / lệnh gỡ, trạng thái cũ còn nằm lại) — ⇒ quên trạng thái của
  /// lần ghép cũ (kế hoạch, phút đã dùng, bí mật mã offline, hàng chờ đăng nhập có PIN) trước khi nhận token mới. Cùng token ⇒ không đổi.
  public func datMay(token moi: String?, mayChu: String) {
    let tk = moi?.trimmingCharacters(in: .whitespacesAndNewlines)
    if let tk, !tk.isEmpty {
      if token.doc() != tk { quenLanGhep(roiGiaDinh: false) }
      if let u = Self.mayChuHopLe(mayChu) { kho.luu(u.absoluteString, Khoa.mayChu) }
      token.ghi(tk)
    } else {
      quenLanGhep(roiGiaDinh: true)
    }
  }

  /// Chỉ nhận https (bản DEBUG nhận thêm http để thử máy chủ cục bộ) — token máy không đi qua kết nối không mã hoá.
  static func mayChuHopLe(_ s: String) -> URL? {
    guard let u = URL(string: s.trimmingCharacters(in: .whitespaces)), let host = u.host, !host.isEmpty else { return nil }
    #if DEBUG
    return u.scheme == "https" || u.scheme == "http" ? u : nil
    #else
    return u.scheme == "https" ? u : nil
    #endif
  }

  /// Gỡ khiên + lịch, xoá trạng thái theo lần ghép; `token.ghi(nil)` (app: KhoBiMat) xoá luôn bí mật mã offline và hàng chờ có PIN.
  /// `roiGiaDinh` (datMay(null)) ⇒ quên cả máy chủ và app Ba Mẹ đã chọn; ghép token mới (cùng gia đình ghép lại sau 401…) thì giữ.
  func quenLanGhep(roiGiaDinh: Bool) {
    // Xoá kế hoạch TRƯỚC, gỡ khiên SAU CÙNG: dừng lịch có thể làm extension Monitor (tiến trình khác) chạy ngay; nó còn đọc được kế hoạch cũ thì
    // áp lại khiên sau khi đã gỡ ⇒ máy khoá mà không còn token / mã nào mở (ApLai.lucNay kiểm lại kế hoạch sau khi áp — vế còn lại của luật này).
    for k in Self.khoaTheoGhep { kho.ghi(nil, k) }
    if roiGiaDinh { for k in Self.khoaGiaDinh { kho.ghi(nil, k) } }
    lich.dungHet()
    khien.goHet()
    khoCho?.ghi(nil, Khoa.viecChoMang)
    token.ghi(nil)
  }

  /// App vừa lên tiền cảnh (máy đã mở khoá màn hình ⇒ Keychain đọc được): không còn token mà còn dấu vết khiên / kế hoạch ⇒ gỡ. → đã gỡ.
  /// Máy Ba Mẹ (chưa từng áp khiên) không có dấu vết ⇒ không đụng gì.
  @discardableResult
  public func donKhienSot() -> Bool {
    guard (token.doc() ?? "").isEmpty else { return false }
    guard [Khoa.keHoach, Khoa.khienDangAp, Khoa.lichDangKy].contains(where: { kho.data($0) != nil }) else { return false }
    quenLanGhep(roiGiaDinh: false)
    return true
  }

  /// Có token mà quá 10 phút chưa đồng bộ được (hoặc quyền Thời gian sử dụng vừa đổi) ⇒ hỏi lại máy chủ ngay lúc mở app, ở BẤT KỲ màn nào. JS chỉ giữ nhịp trong /tre và chỉ khi còn
  /// token JS: 401 làm JS quên token, lượt gỡ native ngay sau đó mà mất mạng thì không còn ai gọi nữa.
  public func canHoiLai(now: Date = Date()) -> Bool {
    guard let tk = token.doc(), !tk.isEmpty else { return false }
    // #1359: quyền Thời gian sử dụng đã đổi so với nhịp gần nhất (con vừa tắt trong Cài đặt rồi quay lại app) ⇒ báo ngay, không chờ 10 phút.
    if let daGui = kho.doc(String.self, Khoa.uyQuyenDaGui), daGui != uyQuyen.trangThai { return true }
    return kho.doc(Date.self, Khoa.lanDongBo).map { abs(now.timeIntervalSince($0)) > 600 } ?? true
  }

  func dongBoCua(_ tk: String) -> DongBo {
    let goc = kho.doc(String.self, Khoa.mayChu).flatMap(URL.init(string:)) ?? ApiClient.mayChuMacDinh
    let t = token
    let db = DongBo(api: ApiClient(goc: goc, token: tk, vanChuyen: vanChuyen), kho: kho, khien: khien, lich: lich, uyQuyen: uyQuyen,
                    chon: chon,
                    xoaToken: { if t.doc() == tk { t.ghi(nil) } },   // lệnh gỡ của token CŨ không xoá token mới
                    docBiMatOffline: docBiMatOffline, luuBiMatOffline: luuBiMatOffline, phienBan: phienBan)
    db.khoCho = khoCho
    return db
  }

  /// JS `dongBo(nguon)` — một lượt DongBo.chay. Chưa có token ⇒ không gọi mạng, `chuaGhep`. Máy chủ trả 401 (máy bị gỡ khỏi
  /// gia đình) ⇒ gỡ khiên + lịch, quên lần ghép (giữ app Ba Mẹ đã chọn để ghép lại): bí mật mã offline mất theo token nên không còn ai mở được. Mất mạng / lỗi khác ⇒ áp khiên theo kế hoạch đã nhớ.
  public func dongBo(nguon: String, now: Date = Date()) async -> KetQuaVo {
    guard let tk = token.doc(), !tk.isEmpty else { return KetQuaVo(ok: false, chuaGhep: true) }
    let db = dongBoCua(tk)
    do {
      let kq = try await db.chay(now: now, nguon: nguon)
      // Module gọi datMay / dongBo nối tiếp (KhienApp.noiTiep) nên token không đổi giữa chừng; phòng hờ: token đã đổi ⇒ không báo
      // kết quả của lần ghép cũ (lượt dongBo kế tiếp với token mới ghi đè kế hoạch / khiên).
      if let moi = token.doc(), moi != tk { return KetQuaVo(ok: false, loi: "da_doi_may") }   // (.daGo: token cũ đã tự xoá ⇒ nil)
      if case .xong = kq, token.doc() == nil { return KetQuaVo(ok: false, loi: "da_doi_may", chuaGhep: true) }
      switch kq {
      case .daGo:
        return KetQuaVo(ok: true, chuaGhep: true, daGo: true)
      case .xong:
        return KetQuaVo(ok: true, khienLyDo: kho.doc(KhienMuonCo.self, Khoa.khienDangAp)?.lyDo.rawValue)
      }
    } catch let e as LoiApi where e.chuaGhep {
      guard token.doc() == tk else { return KetQuaVo(ok: false, loi: "da_doi_may") }   // 401 cho token cũ: giữ token mới
      quenLanGhep(roiGiaDinh: false)
      return KetQuaVo(ok: false, loi: "chua_ghep", chuaGhep: true)
    } catch {
      lich.doiLaiDoPhut()                // bé khác vừa vào / Ba Mẹ vừa trả máy lúc mất mạng ⇒ đếm phút lại cho đúng người
      let k = db.apLucNay(now: now)
      let loi: String
      switch error as? LoiApi {
      case .mang?: loi = "mang"
      case let e?: loi = e.ma ?? (e.errorDescription ?? "loi")
      case nil: loi = error.localizedDescription
      }
      return KetQuaVo(ok: false, khienLyDo: k?.lyDo.rawValue, loi: loi)
    }
  }

  /// JS `layXinTuManChan()` — ShieldAction ghi lúc Con bấm nút trên màn chặn; đọc xong thì xoá (chỉ mở màn xin một lần).
  /// `loai`: "vay" (hết sao ⇒ xin vay sao) | "cai" (app ngoài danh sách ⇒ xin thêm app) | nil. iOS không cho biết tên app bị chặn.
  public func layXinTuManChan() -> (luc: Date, loai: String?)? {
    guard let luc = kho.doc(Date.self, Khoa.xinTuManChan) else { return nil }
    let loai = kho.doc(String.self, Khoa.xinTuManChanLoai)
    kho.ghi(nil, Khoa.xinTuManChan); kho.ghi(nil, Khoa.xinTuManChanLoai)
    return (luc, loai)
  }

  /// JS `soApp()`.
  public func soApp() -> [String: Int] {
    let s = chon.dem()
    return ["hoc": s.hoc, "giaiTri": s.giaiTri, "chan": s.chan]
  }
}
