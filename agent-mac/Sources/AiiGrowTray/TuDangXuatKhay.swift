// #1007 (thuộc #1004): khay tự đăng xuất bé trên máy DÙNG CHUNG — ngang agent-win TuDangXuatKhay.cs (#1006).
// Logic đếm ở AiiGrowCore/TuDangXuat.swift (thuần, có test); ở đây chỉ nối macOS: số giây không thao tác (CGEventSource), khoá màn hình
// (com.apple.screenIsLocked), máy ngủ / thức (NSWorkspace), hộp «Con còn dùng không?» nổi trên cùng, gửi lệnh IPC `.tuDangXuat`.
import AppKit
import SwiftUI
import CoreGraphics
import AiiGrowCore

@MainActor final class TuDangXuatModel: ObservableObject {
  @Published var conGiay = 60
}

struct TuDangXuatHoiView: View {
  @ObservedObject var m: TuDangXuatModel
  var giu: () -> Void
  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(spacing: 12) {
        VienClay(ten: "alarm_clock", duPhong: "clock.fill", nen: ClayMau.ngocSoft, co: 46)
        VStack(alignment: .leading, spacing: 2) {
          Text(TuDangXuatView.tieu).font(.clay(size: 17, weight: .bold))
          Text(TuDangXuatView.demNguoc(m.conGiay)).font(.clay(size: 13, weight: .semibold)).foregroundColor(ClayMau.ngocInk)
            .monospacedDigit()
        }
      }
      Text(TuDangXuatView.phu).font(.clay(size: 13)).foregroundColor(ClayMau.chu3).fixedSize(horizontal: false, vertical: true)
      Button(action: giu) { HStack(spacing: 8) { Text(TuDangXuatView.nutGiu) } }
        .buttonStyle(NutClayStyle(kieu: .thanChi))
        .keyboardShortcut(.defaultAction)
    }
    .padding(18).clayThe(bo: 26)
    .padding(14).padding(.bottom, 16).frame(width: 360).nenClay()
    .foregroundColor(ClayMau.chu)
  }
}

@MainActor final class TuDangXuatKhay {
  private let boDem = BoDemTuDangXuat()
  private let cho = ChoGuiTuDangXuat()
  private let m = TuDangXuatModel()
  private var cuaSo: NSPanel?
  private var dangGui = false
  /// Trạng thái daemon mới nhất (nil = mất kết nối daemon ⇒ không áp).
  private let layTrangThai: () -> TrangThai?
  /// Đăng xuất xong ⇒ tray hỏi lại daemon (về màn chọn tên).
  private let xong: () -> Void

  init(layTrangThai: @escaping () -> TrangThai?, xong: @escaping () -> Void) {
    self.layTrangThai = layTrangThai; self.xong = xong
    DistributedNotificationCenter.default().addObserver(forName: Notification.Name("com.apple.screenIsLocked"), object: nil, queue: .main) { [weak self] _ in
      Task { @MainActor in self?.roi(LyDoTuDangXuat.khoaMan) }
    }
    let ws = NSWorkspace.shared.notificationCenter
    ws.addObserver(forName: NSWorkspace.willSleepNotification, object: nil, queue: .main) { [weak self] _ in
      Task { @MainActor in self?.roi(LyDoTuDangXuat.ngu) }
    }
    ws.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [weak self] _ in
      Task { @MainActor in self?.thuc() }
    }
  }

  /// Giây từ lần chạm chuột / phím / trackpad cuối (cả phiên người dùng).
  static func khongThaoTacGiay() -> Double {
    CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!)
  }

  /// Gọi mỗi giây (TrayApp.nhip).
  func nhip(now: Date = Date()) {
    let t = layTrangThai()
    let ap = TuDangXuatView.apDung(t)
    let idle = TuDangXuatKhay.khongThaoTacGiay()
    // mất kết nối daemon (t nil) ⇒ chưa biết có áp không: giữ lệnh chờ, không bỏ
    if t != nil, !dangGui, cho.lyDo != nil {
      if let ly = cho.denHan(now: now, apDung: ap, khongThaoTacGiay: idle) { gui(ly, con: t?.beId); return }
      if cho.lyDo == nil { boDem.moLai(now: now) }          // bỏ lệnh vì bé đã quay lại dùng ⇒ đếm lại, không kẹt cả phiên
    }
    let phut = t?.tuDangXuatPhut ?? 0
    let (viec, con) = boDem.buoc(now: now, khongThaoTacGiay: idle, apDung: ap, beId: t?.beId, phut: phut,
                                 hoiGiay: t?.tuDangXuatHoiGiay ?? TuDangXuatView.hoiMacDinhGiay)
    switch viec {
    case .khongLam: break
    case .hoi: hienHoi(con)
    case .anHoi: dongHoi()
    case .dangXuat: dongHoi(); gui(LyDoTuDangXuat.khongDung, con: t?.beId)
    }
  }

  /// Khoá màn hình / máy sắp ngủ ⇒ đăng xuất ngay (daemon về màn chọn tên tại máy, máy chủ nhận ngay hoặc khi có mạng).
  private func roi(_ lyDo: String) {
    let t = layTrangThai()
    guard TuDangXuatView.apDung(t) else { return }
    boDem.daRoi(); dongHoi()
    gui(lyDo, con: t?.beId)
  }

  /// Máy thức: lệnh «ngu» chưa tới daemon (máy ngủ trước khi kịp gửi) ⇒ gửi lại ngay.
  private func thuc() {
    if let ly = cho.lyDo, !dangGui { gui(ly, con: layTrangThai()?.beId) }
    xong()
  }

  private func gui(_ lyDo: String, con: String?) {
    dangGui = true
    Task { @MainActor in
      defer { dangGui = false }
      let tra = try? await IPCClient.guiAsync(.tuDangXuat(lyDo: lyDo, con: con), giay: 25)
      switch tra {
      case .ok?:
        cho.xong(); xong()
      case .thongBao?:                                      // khong_ap: bé đã ra / bé khác vào / Ba Mẹ đặt Tắt ⇒ đếm lại, không đá ai
        cho.xong(); boDem.moLai(now: Date()); xong()
      default:                                              // daemon không trả lời ⇒ giữ đúng lý do, gửi lại sau
        cho.loi(lyDo, now: Date())
      }
    }
  }

  private func hienHoi(_ conGiay: Int) {
    m.conGiay = conGiay
    guard cuaSo == nil else { return }
    let p = NSPanel(contentViewController: NSHostingController(rootView: TuDangXuatHoiView(m: m, giu: { [weak self] in self?.giuLai() })))
    p.styleMask = [.titled, .nonactivatingPanel, .utilityWindow]; p.title = "AiiGrow"
    p.level = .screenSaver                                  // trên cả app toàn màn hình của bé
    p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    p.isReleasedWhenClosed = false
    p.center()
    p.orderFrontRegardless()
    cuaSo = p
  }

  private func dongHoi() { cuaSo?.close(); cuaSo = nil }

  /// «Con vẫn đang dùng» ⇒ đếm lại từ đầu.
  private func giuLai() { boDem.giuLai(now: Date()); dongHoi() }
}
