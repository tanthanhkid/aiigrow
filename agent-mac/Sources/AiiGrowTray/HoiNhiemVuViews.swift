// #1136: màn «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi bé mở máy — CHỈ là nhắc nhở: nổi trên cùng (kể cả màn khoá AiiGrow),
// KHÔNG đổi trạng thái khoá / mở, không đăng xuất. Logic thuần (đếm chữ, khi nào hỏi, thân gửi) ở AiiGrowCore/HoiNhiemVu.swift.
// Sự kiện «mở máy» (BoHenHoiNhiemVu): khay khởi động trong phiên đăng nhập; bé đăng nhập trên máy dùng chung; mở khoá màn hình
// (com.apple.screenIsUnlocked) / máy thức (NSWorkspace didWake) / quay lại phiên sau khi khoá / ngủ ≥ 30 phút.
import AppKit
import SwiftUI
import AiiGrowCore

@MainActor final class HoiNhiemVuModel: ObservableObject {
  enum Buoc: Equatable { case ghi, chac }
  @Published var buoc: Buoc = .ghi
  @Published var noiDung = ""
  /// Gửi lựa chọn (khay đóng màn ngay).
  var tra: (HoiNhiemVu.LuaChon, String) -> Void = { _, _ in }
  /// «Ba Mẹ mở máy»: cất màn hỏi KHÔNG gửi câu trả lời, mở bảng nhập mã Ba Mẹ (TrayApp.moBaMeMa).
  var baMe: () -> Void = {}

  /// «Xong»: ≥ 5 chữ ⇒ `co_viec`; để trống / < 5 chữ ⇒ bước 2 (giữ chữ đã gõ).
  func bamXong() {
    if HoiNhiemVu.duChu(noiDung) { tra(.coViec, noiDung) } else { buoc = .chac }
  }
  func chon(_ lc: HoiNhiemVu.LuaChon) { tra(lc, noiDung) }
  func quayLai() { buoc = .ghi }
  func baMeMo() { baMe() }
}

struct HoiNhiemVuView: View {
  @ObservedObject var m: HoiNhiemVuModel
  @FocusState private var oGo: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      switch m.buoc {
      case .ghi: buocGhi
      case .chac: buocChac
      }
      // Ba Mẹ không phải ghi câu trả lời giả cho bé để tới bảng nhập mã
      Button(action: { m.baMeMo() }) {
        Text("Ba Mẹ mở máy ›").font(.clay(size: 12, weight: .semibold)).foregroundColor(ClayMau.chu3.opacity(0.8))
      }
      .buttonStyle(.plain).frame(maxWidth: .infinity, alignment: .trailing)
    }
    .padding(22).clayThe(bo: 28).vaoLanLuot(0)
    .padding(22).padding(.bottom, 12).frame(width: 500).nenClay()
    .foregroundColor(ClayMau.chu)
  }

  @ViewBuilder private var buocGhi: some View {
    HStack(spacing: 14) {
      VienClay(ten: "memo", duPhong: "doc.text", nen: ClayMau.ngocSoft, co: 52)
      Chu(HoiNhiemVu.tieu, co: 21, dam: .bold, dong: 3, vai: .tieuDe)
    }
    Chu(HoiNhiemVu.phu, co: 14, mau: ClayMau.chu3)
    ZStack(alignment: .topLeading) {
      TextEditor(text: Binding(get: { m.noiDung }, set: { m.noiDung = String($0.prefix(HoiNhiemVu.toiDaKyTu)) }))
        .font(.clay(size: 15)).scrollContentBackground(.hidden).focused($oGo)
      if m.noiDung.isEmpty {
        Text(HoiNhiemVu.goiY).font(.clay(size: 15)).foregroundColor(ClayMau.chu3.opacity(0.75))
          .padding(.leading, 5).padding(.top, 1).allowsHitTesting(false)
      }
    }
    .padding(12).frame(height: 120).clayLom()
    .onAppear { oGo = true }
    Button(HoiNhiemVu.nutXong) { m.bamXong() }
      .buttonStyle(NutClayStyle(kieu: .ngoc)).frame(maxWidth: .infinity)
  }

  @ViewBuilder private var buocChac: some View {
    HStack(spacing: 14) {
      VienClay(ten: "seedling", duPhong: "leaf.fill", nen: ClayMau.ngocSoft, co: 52)
      Chu(HoiNhiemVu.tieuChac, co: 21, dam: .bold, dong: 3, vai: .tieuDe)
    }
    VStack(spacing: 10) {
      Button(HoiNhiemVu.nutChac) { m.chon(.chacKhong) }.buttonStyle(NutClayStyle(kieu: .ngoc))
      Button(HoiNhiemVu.nutLamTrenMay) { m.chon(.lamTrenMay) }.buttonStyle(NutClayStyle(kieu: .sang))
      Button(HoiNhiemVu.nutDeSau) { m.chon(.deSau) }.buttonStyle(NutClayStyle(kieu: .sang))
    }
    .frame(maxWidth: .infinity)
    Button(action: { m.quayLai() }) {
      Text("‹ " + HoiNhiemVu.nutQuayLai).font(.clay(size: 13, weight: .semibold)).foregroundColor(ClayMau.chu3).underline()
    }
    .buttonStyle(.plain).frame(maxWidth: .infinity)
  }
}

/// Cửa sổ màn hỏi: nhận phím (ô gõ), KHÔNG có nút đóng, Esc / ⌘W không bỏ qua được — phải bấm «Xong» (để trống ⇒ bước 2).
/// NSWindow (không phải NSPanel — panel tự đóng khi bấm Esc).
final class CuaSoHoiNhiemVu: NSWindow {
  override var canBecomeKey: Bool { true }
  override var canBecomeMain: Bool { true }
  override func performClose(_ sender: Any?) {}
}

@MainActor final class HoiNhiemVuKhay {
  private var boHen = BoHenHoiNhiemVu()
  private let m = HoiNhiemVuModel()
  private var cuaSo: CuaSoHoiNhiemVu?
  /// Trạng thái daemon mới nhất (nil = mất kết nối daemon ⇒ chưa quyết).
  private let layTrangThai: () -> TrangThai?
  /// Bảng nhập mã Ba Mẹ đang mở (TrayApp.epBaMeMa) ⇒ không hiện / không kéo màn hỏi lên, không cướp phím.
  private let baMeDangNhapMa: () -> Bool

  init(layTrangThai: @escaping () -> TrangThai?, baMeDangNhapMa: @escaping () -> Bool = { false }, moBaMe: @escaping () -> Void = {}) {
    self.layTrangThai = layTrangThai
    self.baMeDangNhapMa = baMeDangNhapMa
    m.tra = { [weak self] lc, nd in self?.traLoi(lc, nd) }
    m.baMe = moBaMe
    let dnc = DistributedNotificationCenter.default()
    dnc.addObserver(forName: Notification.Name("com.apple.screenIsLocked"), object: nil, queue: .main) { [weak self] _ in
      Task { @MainActor in self?.boHen.khoa(now: Date()) }
    }
    dnc.addObserver(forName: Notification.Name("com.apple.screenIsUnlocked"), object: nil, queue: .main) { [weak self] _ in
      Task { @MainActor in self?.moLai() }
    }
    let ws = NSWorkspace.shared.notificationCenter
    for ten in [NSWorkspace.willSleepNotification, NSWorkspace.sessionDidResignActiveNotification] {
      ws.addObserver(forName: ten, object: nil, queue: .main) { [weak self] _ in Task { @MainActor in self?.boHen.khoa(now: Date()) } }
    }
    for ten in [NSWorkspace.didWakeNotification, NSWorkspace.sessionDidBecomeActiveNotification] {
      ws.addObserver(forName: ten, object: nil, queue: .main) { [weak self] _ in Task { @MainActor in self?.moLai() } }
    }
  }

  /// Khay vừa chạy trong phiên đăng nhập (đăng nhập macOS / khởi động máy) = «mở máy».
  func khoiDong() { boHen.khoiDong(now: Date()) }

  private func moLai() {
    boHen.moKhoa(now: Date())
    xet(layTrangThai())
  }

  /// Mỗi lần khay nhận trạng thái daemon (TrayApp.hoiAsync).
  func xet(_ t: TrangThai?) {
    if baMeDangNhapMa() { baMeMo(); return }
    if let w = cuaSo {
      // bé rời máy (về màn chọn tên / Ba Mẹ dùng) ⇒ cất màn hỏi, không gửi gì
      if let t, BoHenHoiNhiemVu.khoaBe(t) == nil { w.orderOut(nil); cuaSo = nil }
      return
    }
    if boHen.xet(t, now: Date()) { hien() }
  }

  /// Màn khoá / chọn tên AiiGrow vừa dựng lại ⇒ màn hỏi giữ trên cùng và nhận phím.
  func duaLenTren() {
    guard let w = cuaSo, !baMeDangNhapMa() else { return }
    w.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }

  /// Ba Mẹ mở bảng nhập mã: cất màn hỏi, KHÔNG gửi gì, bỏ lượt hỏi này (BoHenHoiNhiemVu.baMeMo).
  func baMeMo() {
    cuaSo?.orderOut(nil); cuaSo = nil
    boHen.baMeMo()
  }

  private func hien() {
    m.buoc = .ghi; m.noiDung = ""
    let w = CuaSoHoiNhiemVu(contentViewController: NSHostingController(rootView: HoiNhiemVuView(m: m)))
    w.styleMask = [.titled, .fullSizeContentView]          // không có nút đóng / thu nhỏ
    w.titleVisibility = .hidden; w.titlebarAppearsTransparent = true; w.title = "AiiGrow"
    w.level = NSWindow.Level(rawValue: NSWindow.Level.screenSaver.rawValue + 1)   // trên cả màn khoá / chọn tên của AiiGrow
    w.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    w.isReleasedWhenClosed = false
    w.hidesOnDeactivate = false
    w.center()
    w.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    cuaSo = w
  }

  /// Đóng màn NGAY (nhắc nhở không chặn bé), gửi daemon nền; daemon không trả lời ⇒ thử lại vài lần cùng `ma` (không ghi đôi).
  private func traLoi(_ lc: HoiNhiemVu.LuaChon, _ noiDung: String) {
    cuaSo?.orderOut(nil); cuaSo = nil
    let ma = UUID().uuidString
    let nd = noiDung.trimmingCharacters(in: .whitespacesAndNewlines)
    Task {
      for lan in 0..<3 {
        if lan > 0 { try? await Task.sleep(nanoseconds: 5_000_000_000) }
        switch try? await IPCClient.guiAsync(.traLoiNhiemVu(luaChon: lc.rawValue, noiDung: nd, ma: ma), giay: 25) {
        case .ok?, .thongBao?, .loi?: return
        default: continue
        }
      }
    }
  }
}
