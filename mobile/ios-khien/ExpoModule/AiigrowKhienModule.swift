// Module native Expo `aiigrow-khien` (#1070) — vỏ JS cho phần Screen Time dùng chung với 3 extension (ConCore + HeThong biên dịch
// chung nguồn trong pod này, xem AiigrowKhien.podspec). Hợp đồng JS: mobile/modules/aiigrow-khien/index.ts.
// Chỉ link khi prebuild với AIIGROW_KHIEN=1 (plugins/with-aiigrow-khien.js); tắt thì JS nhận giá trị trung tính.
import ExpoModulesCore
import FamilyControls
import SwiftUI
import UIKit
#if canImport(ConCore)
import ConCore
#endif

public final class AiigrowKhienModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AiigrowKhien")

    Function("trangThaiQuyen") { () -> String in
      KhienApp.quyenLucNay()
    }

    // { quyen, loi? } — JS bọc thành Promise<Quyen>; lỗi (Con huỷ, máy không trong gia đình…) ⇒ "tu_choi" + mã lỗi, không crash
    AsyncFunction("xinQuyen") { (conTrongGiaDinh: Bool) async -> [String: Any] in
      if KhienApp.laGiaLap { return ["quyen": "khong_ho_tro"] }
      do {
        try await KhienApp.xinQuyenTrenMain(conTrongGiaDinh)
        KhoUserDefaults().ghi(nil, Khoa.lichDangKy)      // cấp lại sau khi bị thu hồi ⇒ lượt đồng bộ kế đăng ký lại mọi lịch
        return ["quyen": KhienApp.quyenLucNay()]
      } catch {
        return ["quyen": "tu_choi", "loi": String(describing: error)]
      }
    }

    AsyncFunction("datMay") { (token: String?, mayChu: String) async in
      await KhienApp.noiTiep { KhienApp.vo().datMay(token: token, mayChu: mayChu) }
      KhienNen.lenLich()
    }

    AsyncFunction("dongBo") { (nguon: String) async -> [String: Any] in
      await KhienApp.noiTiep { await KhienApp.vo().dongBo(nguon: nguon) }.tuDien
    }

    // nối tiếp với datMay / dongBo: áp khiên không chen giữa lúc datMay(null) đang gỡ; chưa có token ⇒ không áp
    AsyncFunction("apLai") { () async in
      await KhienApp.noiTiep { if KhoBiMat.doc() != nil { ApLai.lucNay() } }
    }

    Function("soApp") { () -> [String: Int] in
      KhienApp.vo().soApp()
    }

    AsyncFunction("moChonApp") { (nhan: String, promise: Promise) in
      guard let n = NhanApp(rawValue: nhan), NhanApp.dangDung.contains(n) else {
        promise.reject("ERR_NHAN", "Nhãn không hợp lệ: \(nhan)")
        return
      }
      guard !KhienApp.laGiaLap, !KhienApp.dangChonApp, var tren = self.appContext?.utilities?.currentViewController() else {
        promise.resolve(false)
        return
      }
      while let p = tren.presentedViewController, !p.isBeingDismissed { tren = p }
      guard !tren.isBeingDismissed, !tren.isBeingPresented else { promise.resolve(false); return }
      KhienApp.dangChonApp = true
      let chon = LuaChonApp()
      var daXong = false
      weak var manRef: UIViewController?
      let man = ManChonAppHost(rootView: ManChonApp(ban: chon.doc(n), tieuDe: n.ten, moTa: n.moTa) { kq in
        guard !daXong else { return }
        daXong = true
        KhienApp.dangChonApp = false
        if let kq {
          chon.luu(kq, n)
          Task { await KhienApp.noiTiep { KhienApp.sauKhiChon() } }
        }
        manRef?.dismiss(animated: true)
        promise.resolve(kq != nil)
      })
      manRef = man
      man.khiDong = { [weak man] in man?.rootView.xong(nil) }   // bị đóng cách khác ⇒ Huỷ (đã Huỷ / Xong thì bỏ qua: daXong)
      man.isModalInPresentation = true     // không vuốt đóng
      tren.present(man, animated: true)
      if man.presentingViewController == nil, !daXong { daXong = true; KhienApp.dangChonApp = false; promise.resolve(false) }
    }.runOnQueue(.main)

    // #1096 mã Ba Mẹ khi mất mạng: { kq: dung|sai|daDung|choThuLai|chuaCoBiMat, conLan?, choGiay? } — chỉ kiểm, ghi vé 10 phút
    AsyncFunction("kiemMaBaMeOffline") { (ma: String) async -> [String: Any] in
      await KhienApp.noiTiep { KhienApp.vo().kiemMaBaMeOffline(ma).tuDien }
    }

    // «Mở máy cho Ba Mẹ» lúc mất mạng (cần vé): phút 1–720 | null = đến khi kết thúc ⇒ hạn ISO; null = chưa kiểm mã / vé hết hạn
    AsyncFunction("moChoBaMeOffline") { (phut: Int?) async -> String? in
      await KhienApp.noiTiep { KhienApp.vo().moChoBaMeOffline(phut: phut).map(NgayISO.viet) }
    }

    // «Kết thúc phiên» lúc mất mạng: máy về «Ai đang dùng máy?», khiên áp lại
    AsyncFunction("ketThucBaMeOffline") { (xepKhoaLai: Bool, chiPhienOffline: Bool) async in
      await KhienApp.noiTiep { KhienApp.vo().ketThucBaMeOffline(xepKhoaLai: xepKhoaLai, chiPhienOffline: chiPhienOffline) }
    }

    // việc phiên chờ mạng đã cũ (vừa làm qua máy chủ) ⇒ bỏ
    AsyncFunction("boViecPhienCho") { () async in
      await KhienApp.noiTiep { _ = KhienApp.vo().boViecPhien() }
    }

    // { den, denKhiKetThuc } | null — phiên Ba Mẹ mở lúc mất mạng còn hạn
    Function("phienBaMeOffline") { () -> [String: Any]? in
      guard let p = KhienApp.vo().phienBaMeOffline() else { return nil }
      return ["den": NgayISO.viet(p.den), "denKhiKetThuc": p.denKhiKetThuc]
    }

    // mã Ba Mẹ vừa dùng qua máy chủ ⇒ nhớ tại máy (mất mạng không nhận lại)
    AsyncFunction("ghiMaBaMeDaDung") { (ma: String) async in
      await KhienApp.noiTiep { KhienApp.vo().ghiMaBaMeDaDung(ma) }
    }

    // { luc, loai? } | null — đọc rồi xoá
    Function("layXinTuManChan") { () -> [String: Any]? in
      guard let x = KhienApp.vo().layXinTuManChan() else { return nil }
      var d: [String: Any] = ["luc": NgayISO.viet(x.luc)]
      if let l = x.loai { d["loai"] = l }
      return d
    }
  }
}

/// Bảng chọn app của Ba Mẹ (FamilyActivityPicker) cho một nhãn.
struct ManChonApp: View {
  @State var chon: FamilyActivitySelection
  let tieuDe: String
  let moTa: String
  let xong: (FamilyActivitySelection?) -> Void

  init(ban: FamilyActivitySelection, tieuDe: String, moTa: String, xong: @escaping (FamilyActivitySelection?) -> Void) {
    _chon = State(initialValue: ban); self.tieuDe = tieuDe; self.moTa = moTa; self.xong = xong
  }

  var body: some View {
    NavigationView {
      VStack(spacing: 0) {
        Text(moTa).font(.footnote).foregroundColor(.secondary).padding(.horizontal, 16).padding(.vertical, 8)
        FamilyActivityPicker(selection: $chon)
      }
      .navigationTitle(tieuDe)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Huỷ") { xong(nil) } }
        ToolbarItem(placement: .confirmationAction) { Button("Xong") { xong(chon) } }
      }
    }
    .navigationViewStyle(.stack)
  }
}

/// Bảng chọn bị đóng không qua Huỷ / Xong (màn React Native bên dưới đóng theo…) ⇒ vẫn trả kết quả cho promise.
final class ManChonAppHost: UIHostingController<ManChonApp> {
  var khiDong: (() -> Void)?
  override func viewDidDisappear(_ animated: Bool) {
    super.viewDidDisappear(animated)
    if isBeingDismissed || presentingViewController == nil { khiDong?() }
  }
}

/// Dựng VoKhien bằng bản thật.
enum KhienApp {
  static var laGiaLap: Bool {
    #if targetEnvironment(simulator)
    return true
    #else
    return false
    #endif
  }

  /// Mọi datMay / dongBo (JS lẫn BGAppRefreshTask) chạy nối tiếp từng việc một: không hai lượt nhip cùng lúc (gửi trùng hàng chờ),
  /// không datMay chen giữa một lượt đồng bộ.
  private static let khoaNoi = NSLock()
  private static var viecCuoi: Task<Void, Never>?

  static func noiTiep<T>(_ viec: @escaping () async -> T) async -> T {
    khoaNoi.lock()
    let truoc = viecCuoi
    let t = Task { () -> T in
      await truoc?.value
      return await viec()
    }
    viecCuoi = Task { _ = await t.value }
    khoaNoi.unlock()
    return await withTaskCancellationHandler { await t.value } onCancel: { t.cancel() }
  }

  /// Bảng chọn app đang mở (gọi moChonApp lần hai khi bảng còn đó ⇒ trả false ngay, không treo promise).
  static var dangChonApp = false

  /// Hộp xác nhận Thời gian sử dụng là giao diện hệ thống ⇒ gọi từ main thread như agent-ios (SwiftUI).
  @MainActor static func xinQuyenTrenMain(_ conTrongGiaDinh: Bool) async throws {
    try await UyQuyenThat().xin(conTrongGiaDinh: conTrongGiaDinh)
  }

  static func quyenLucNay() -> String { laGiaLap ? "khong_ho_tro" : VoKhien.quyenTu(UyQuyenThat().trangThai) }

  static func vo() -> VoKhien {
    let chon = LuaChonApp()
    let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
    return VoKhien(kho: KhoUserDefaults(), khien: KhienThat(chon: chon), lich: LichThat(chon: chon), uyQuyen: UyQuyenThat(), chon: chon,
                   token: TokenKeychain(), phienBan: VoKhien.phienBanApp(version),
                   docBiMatOffline: { KhoBiMat.docBiMatOffline() }, luuBiMatOffline: { KhoBiMat.ghiBiMatOffline($0) },
                   khoCho: KhoKeychain())
  }

  /// Chọn lại app ⇒ sự kiện ngưỡng phút của lịch theo app Giải trí mới, khiên tính lại ngay.
  static func sauKhiChon() {
    guard KhoBiMat.doc() != nil else { return }
    let kho = KhoUserDefaults()
    if let kh = kho.doc(KeHoach.self, Khoa.keHoach) { try? LichThat().theoDoi(kh.lich) }
    ApLai.lucNay(kho: kho)
  }
}

final class TokenKeychain: KhoToken {
  func doc() -> String? { KhoBiMat.doc() }
  func ghi(_ token: String?) { KhoBiMat.ghi(token) }
}
