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
    return true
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

  static func chay(_ t: BGTask) {
    guard KhoBiMat.doc() != nil else { t.setTaskCompleted(success: true); return }
    lenLich()
    let xong = BaoXongMotLan(t)
    var viec: Task<Void, Never>?
    t.expirationHandler = { viec?.cancel(); xong.bao(false) }   // hết giờ iOS cho ⇒ báo ngay, không để iOS dừng app
    viec = Task {
      let kq = await KhienApp.noiTiep { await KhienApp.vo().dongBo(nguon: "nen") }
      xong.bao(kq.ok || kq.loi == "mang")      // mất mạng vẫn là một lượt chạy trọn (đã áp khiên theo kế hoạch nhớ)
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
