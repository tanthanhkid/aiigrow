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
                             Khoa.xinChoMang, Khoa.mocNghiTaiMay, Khoa.conCuoi]

  /// JS `datMay({ token, mayChu })`: token ⇒ Keychain (+ địa chỉ máy chủ vào app group); null ⇒ gỡ khiên, dừng lịch, xoá kế hoạch.
  /// Token khác token đang giữ (ghép lại gia đình khác) ⇒ quên trạng thái của lần ghép cũ trước khi nhận token mới.
  public func datMay(token moi: String?, mayChu: String) {
    let cu = token.doc()
    let tk = moi?.trimmingCharacters(in: .whitespacesAndNewlines)
    if let tk, !tk.isEmpty {
      if let cu, cu != tk { quenLanGhep() }
      if let u = URL(string: mayChu.trimmingCharacters(in: .whitespaces)), u.scheme?.hasPrefix("http") == true, u.host != nil {
        kho.luu(u.absoluteString, Khoa.mayChu)
      }
      token.ghi(tk)
    } else {
      quenLanGhep()
      token.ghi(nil)
    }
  }

  func quenLanGhep() {
    khien.goHet()
    lich.dungHet()
    for k in Self.khoaTheoGhep { kho.ghi(nil, k) }
  }

  func dongBoCua(_ tk: String) -> DongBo {
    let goc = kho.doc(String.self, Khoa.mayChu).flatMap(URL.init(string:)) ?? ApiClient.mayChuMacDinh
    let t = token
    let db = DongBo(api: ApiClient(goc: goc, token: tk, vanChuyen: vanChuyen), kho: kho, khien: khien, lich: lich, uyQuyen: uyQuyen,
                    chon: chon, xoaToken: { t.ghi(nil) }, docBiMatOffline: docBiMatOffline, luuBiMatOffline: luuBiMatOffline,
                    phienBan: phienBan)
    db.khoCho = khoCho
    return db
  }

  /// JS `dongBo(nguon)` — một lượt DongBo.chay. Chưa có token ⇒ không gọi mạng, `chuaGhep`. Máy chủ trả 401 (máy bị gỡ) ⇒ quên token
  /// như agent-ios (giữ kế hoạch: khiên vẫn theo luật cũ tới khi ghép lại). Mất mạng / lỗi khác ⇒ áp khiên theo kế hoạch đã nhớ.
  public func dongBo(nguon: String, now: Date = Date()) async -> KetQuaVo {
    guard let tk = token.doc(), !tk.isEmpty else { return KetQuaVo(ok: false, chuaGhep: true) }
    let db = dongBoCua(tk)
    do {
      switch try await db.chay(now: now, nguon: nguon) {
      case .daGo:
        return KetQuaVo(ok: true, chuaGhep: true, daGo: true)
      case .xong:
        return KetQuaVo(ok: true, khienLyDo: kho.doc(KhienMuonCo.self, Khoa.khienDangAp)?.lyDo.rawValue)
      }
    } catch let e as LoiApi where e.chuaGhep {
      token.ghi(nil)
      for k in [Khoa.suKienCho, Khoa.moTamOffline, Khoa.phienMay, Khoa.hoSoMay, Khoa.viecChoMang, Khoa.xinChoMang] { kho.ghi(nil, k) }
      return KetQuaVo(ok: false, loi: "chua_ghep", chuaGhep: true)
    } catch {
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
