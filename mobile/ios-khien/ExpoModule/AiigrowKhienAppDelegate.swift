// Đồng bộ nền của app AiiGrow trên iOS (#1070): BGAppRefreshTask `vn.aiilab.aiigrow.nhip` — iOS quyết lúc chạy (thường vài chục phút
// – vài giờ). Đăng ký lúc app khởi động qua AppDelegateSubscriber của Expo Modules; mỗi lần chạy lên lịch lần sau; chỉ chạy khi có token.
import BackgroundTasks
import ExpoModulesCore
import UIKit
#if canImport(ConCore)
import ConCore
#endif

public final class AiigrowKhienAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    KhienNen.dangKy()
    DanhThuc.dangKy(application)
    return true
  }

  // #1359: token APNs của máy Con ⇒ lưu, nhịp kế tiếp gửi lên máy chủ (DongBo.nhipGui › ios.tokenNen).
  public func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    DanhThuc.luuToken(deviceToken)
  }

  // #1359: push im lặng «aiigrow: nhip» của máy chủ (server/lib/danh-thuc-ios.ts) ⇒ gửi nhịp ngay (báo quyền Thời gian sử dụng còn / mất).
  // Push khác (thông báo Ba Mẹ của expo-notifications) ⇒ .noData, để module kia xử lý.
  public func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                          fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
    DanhThuc.nhan(userInfo, xong: completionHandler)
  }

  public func applicationDidBecomeActive(_ application: UIApplication) {
    DanhThuc.dangKy(application)                 // vừa ghép xong (token máy mới có) ⇒ lấy token APNs ngay, không chờ lần mở sau
    KhienNen.kiemLucMo()
  }

  public func applicationDidEnterBackground(_ application: UIApplication) {
    KhienNen.lenLich()
  }
}

enum KhienNen {
  static let id = "vn.aiilab.aiigrow.nhip"
  private static var daDangKy = false

  /// Đăng ký id không có trong BGTaskSchedulerPermittedIdentifiers thì iOS dừng app ⇒ kiểm Info.plist trước (plugin khiên thêm id).
  static var duocPhep: Bool {
    (Bundle.main.object(forInfoDictionaryKey: "BGTaskSchedulerPermittedIdentifiers") as? [String])?.contains(id) == true
  }

  static func dangKy() {
    guard !daDangKy, duocPhep else { return }
    daDangKy = BGTaskScheduler.shared.register(forTaskWithIdentifier: id, using: nil) { t in chay(t) }
    lenLich()
  }

  /// Có token ⇒ xin iOS chạy lần sau (sớm nhất 15 phút); không token (chưa ghép / rời gia đình) ⇒ huỷ lịch đã xin.
  static func lenLich() {
    guard daDangKy else { return }
    guard KhoBiMat.doc() != nil else { BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: id); return }
    let r = BGAppRefreshTaskRequest(identifier: id)
    r.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
    try? BGTaskScheduler.shared.submit(r)
  }

  /// App lên tiền cảnh ở bất kỳ màn nào (kể cả màn Ba Mẹ): dọn khiên sót không còn token; lâu chưa đồng bộ ⇒ hỏi lại máy chủ (401 ⇒ gỡ).
  static func kiemLucMo() {
    Task {
      await KhienApp.noiTiep {
        let v = KhienApp.vo()
        if v.donKhienSot() || !v.canHoiLai() { return }
        ApLai.lucNay()                          // không chờ mạng
        _ = await v.dongBo(nguon: "bat")
      }
    }
  }

  static func chay(_ t: BGTask) {
    guard KhoBiMat.doc() != nil else { t.setTaskCompleted(success: true); return }
    lenLich()
    let xong = BaoXongMotLan(t)
    let viec = Task {
      let kq = await KhienApp.noiTiep { await KhienApp.vo().dongBo(nguon: "nen") }
      xong.bao(kq.ok || kq.loi == "mang")      // mất mạng vẫn là một lượt chạy trọn (đã áp khiên theo kế hoạch nhớ)
    }
    t.expirationHandler = { viec.cancel(); xong.bao(false) }   // hết giờ iOS cho ⇒ báo ngay; huỷ lan vào lượt đang chạy (noiTiep)
  }
}

/// #1359: máy chủ «đánh thức» app máy Con bằng push im lặng khi máy lâu không báo về. iOS cho app chạy nền ~30 giây ⇒ một lượt đồng bộ
/// (nhịp mang trạng thái quyền) ⇒ con tắt quyền Thời gian sử dụng lúc app nằm nền thì Ba Mẹ biết sau vài phút, không phải chờ BGAppRefresh
/// (iOS quyết, có khi vài giờ). Không cần quyền thông báo (push im lặng không hiện gì). Máy Ba Mẹ (không token máy) không đăng ký.
enum DanhThuc {
  static let khoaPush = "aiigrow"

  static func dangKy(_ app: UIApplication) {
    guard KhoBiMat.doc() != nil else { return }
    DispatchQueue.main.async { app.registerForRemoteNotifications() }
  }

  static func luuToken(_ d: Data) {
    guard KhoBiMat.doc() != nil else { return }
    let kho = KhoUserDefaults()
    kho.luu(d.map { String(format: "%02x", $0) }.joined(), Khoa.tokenNen)
    #if DEBUG
    kho.luu("sandbox", Khoa.moiTruongNen)
    #else
    kho.luu("production", Khoa.moiTruongNen)        // TestFlight / App Store
    #endif
  }

  static func nhan(_ userInfo: [AnyHashable: Any], xong: @escaping (UIBackgroundFetchResult) -> Void) {
    guard userInfo[khoaPush] as? String == "nhip", KhoBiMat.doc() != nil else { xong(.noData); return }
    Task {
      let kq = await KhienApp.noiTiep { await KhienApp.vo().dongBo(nguon: "nen") }
      xong(kq.ok ? .newData : .failed)
    }
  }
}

/// setTaskCompleted chỉ được gọi một lần (hết giờ và xong việc có thể tới cùng lúc).
final class BaoXongMotLan {
  private let t: BGTask
  private let khoa = NSLock()
  private var da = false
  init(_ t: BGTask) { self.t = t }
  func bao(_ ok: Bool) {
    khoa.lock(); defer { khoa.unlock() }
    guard !da else { return }
    da = true
    t.setTaskCompleted(success: ok)
  }
}
