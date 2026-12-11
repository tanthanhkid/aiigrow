// Ứng dụng menu bar AiiGrow (LSUIElement): biểu tượng, menu, hỏi daemon mỗi 5 giây, màn khoá, nhắc giờ, ghép máy.
import AppKit
import SwiftUI
import UserNotifications
import AiiGrowCore

/// Cửa sổ không viền nhưng nhận được phím/chuột (cần cho nút trên màn khoá).
final class CuaSoKhongDong: NSWindow {
  override var canBecomeKey: Bool { true }
  override var canBecomeMain: Bool { true }
}

@MainActor
final class TrayApp: NSObject, NSApplicationDelegate, NSWindowDelegate {
  let model = TrayModel()
  let xin = XinModel()
  var item: NSStatusItem!
  var timerHoi: Timer?
  var timerGiao: Timer?
  var manKhoa: [CuaSoKhongDong] = []
  var ghepTT = TrayLogic.CuaSoGhep()
  var cuaSoXin: NSWindow?, cuaSoMo: NSWindow?, cuaSoGhep: NSWindow?, cuaSoHoi: NSWindow?
  var nhac = NhacGio()
  var cuaSoNhac: NSPanel?
  var laAdminCache: Bool?
  // App «AiiGrow của Con» (nhiệm vụ / phần quà / tin nhắn — ngang agent-win AppForm) + các cửa sổ con.
  let appCon = AppConModel()
  var cuaSoApp: NSWindow?, cuaSoChoi: NSWindow?, cuaSoNop: NSWindow?, cuaSoTraLoi: NSWindow?
  /// Lời xin đã hiện màn «Ba Mẹ trả lời» (không hiện lại).
  var daBaoTraLoi = Set<String>()
  var cuaSoChan: NSPanel?, cuaSoTin: NSPanel?
  var timerTin: Timer?
  var tinTheo = TinTracker()
  var batNv = BatNhiemVu()
  var dangHoiTin = false
  var luotTin = 0
  /// `chanSeq` daemon trả lần trước — tăng ⇒ vừa đóng một app MỚI ⇒ hiện màn «… chưa được mở». nil = chưa nhận lần nào (không báo app cũ).
  var chanSeqDaThay: Int?
  var dangKhoaTruoc = false
  // 06/11 PIN theo bé (L13): màn chọn tên che máy khi chưa bé nào vào; «Ba Mẹ nhập mã» mở được từ màn khoá / app.
  let chonTen = ChonTenModel()
  var epBaMeMa = false
  enum LoaiManToan: Equatable { case khong, chonTen, khoa }
  var loaiManHien: LoaiManToan = .khong
  var cuaSoBaMe: NSPanel?
  // 14/11: «Thoát AiiGrow…» ⇒ «Cần mã của Ba Mẹ» (con-cai-mac 60); «Giỏi lắm! N ngày liền» sau tin duyệt (con-ngay-thuong 25, mỗi ngày một lần).
  var cuaSoThoat: NSWindow?, cuaSoChuoi: NSWindow?
  /// Ngày đã hiện «Giỏi lắm!» theo bé (máy dùng chung: bé thứ hai vẫn được mừng).
  var mungChuoi: [String: String] = [:]
  var chuoiDaBam = false
  /// #1007: máy dùng chung tự đăng xuất bé (không thao tác / khoá màn hình / máy ngủ).
  lazy var tuDangXuat = TuDangXuatKhay(layTrangThai: { [weak self] in
    guard let self, !self.model.matKetNoi else { return nil }
    return self.model.tt
  }, xong: { [weak self] in self?.hoi() })
  /// #1136: «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi bé mở máy (Ba Mẹ bật theo bé).
  lazy var hoiNhiemVu = HoiNhiemVuKhay(layTrangThai: { [weak self] in
    guard let self, !self.model.matKetNoi else { return nil }
    return self.model.tt
  }, baMeDangNhapMa: { [weak self] in self?.epBaMeMa ?? false }, moBaMe: { [weak self] in self?.moBaMeMa() })

  func applicationDidFinishLaunching(_ n: Notification) {
    item = NSStatusItem.systemStatusItem
    item.button?.image = TrayApp.iconThanhMenu()
    item.button?.imagePosition = .imageLeading
    NotificationCenter.default.addObserver(self, selector: #selector(manHinhDoi),
      name: NSApplication.didChangeScreenParametersNotification, object: nil)
    chonTen.xong = { [weak self] in self?.epBaMeMa = false; self?.hoi() }
    chonTen.khiVeDau = { [weak self] in
      guard let self, self.epBaMeMa else { return }
      self.epBaMeMa = false; self.capNhatManKhoa()
    }
    veLai()
    hoi()
    timerHoi = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in Task { @MainActor in self?.hoi() } }
    timerGiao = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in Task { @MainActor in self?.nhip() } }
    // Tin mới của Con (Ba Mẹ giao việc / duyệt / nhắn) mỗi 30 giây; app đang mở thì tải lại mỗi 60 giây.
    timerTin = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in Task { @MainActor in self?.hoiTin() } }
    DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak self] in self?.hoiTin() }
    batThongBaoHeThong()
    _ = tuDangXuat                                  // đăng ký theo dõi khoá màn hình / ngủ ngay từ đầu
    hoiNhiemVu.khoiDong()                           // #1136: khay chạy trong phiên đăng nhập = mở máy ⇒ hỏi khi biết công tắc của bé
  }

  // MARK: thông báo hệ thống (UNUserNotification) cho tin mới — chỉ khi chạy trong AiiGrow.app (test / dev không có bundle ⇒ dùng bảng nhỏ)

  var thongBaoHeThong = false
  func batThongBaoHeThong() {
    guard Bundle.main.bundleIdentifier != nil, Bundle.main.bundleURL.pathExtension == "app" else { return }
    let c = UNUserNotificationCenter.current()
    c.delegate = ThongBaoDelegate.chung
    ThongBaoDelegate.chung.khiBam = { [weak self] muc in self?.moApp(muc) }
    c.requestAuthorization(options: [.alert, .sound, .badge]) { ok, _ in
      Task { @MainActor [weak self] in self?.thongBaoHeThong = ok }
    }
  }

  /// Báo tin mới: thông báo hệ thống nếu được phép (Trung tâm thông báo giữ lại cho Con xem sau), không thì bảng nhỏ góc phải.
  func baoTinMoi(_ tieu: String, _ noi: String, muc: MucApp) {
    guard thongBaoHeThong else { hienTinMoi(tieu, noi, muc: muc); return }
    // quyền có thể bị tắt sau lúc mở ⇒ hỏi lại mỗi lần, không được thì dùng bảng nhỏ
    UNUserNotificationCenter.current().getNotificationSettings { st in
      let duoc = st.authorizationStatus == .authorized && st.alertSetting == .enabled
      Task { @MainActor [weak self] in
        if duoc { self?.guiThongBao(tieu, noi, muc: muc) } else { self?.hienTinMoi(tieu, noi, muc: muc) }
      }
    }
  }

  func guiThongBao(_ tieu: String, _ noi: String, muc: MucApp) {
    let nd = UNMutableNotificationContent()
    nd.title = tieu; nd.body = noi; nd.sound = .default
    nd.userInfo = ["muc": muc.rawValue]
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: nd, trigger: nil))
  }

  /// Biểu tượng thanh menu = Grow (Mascot/rob-goc.png, 18pt); thiếu tệp ⇒ lá cây SF Symbol như trước.
  static func iconThanhMenu() -> NSImage? {
    guard let rob = FluentIcon.anh("rob-goc", thuMuc: "Mascot") else { return NSImage(systemSymbolName: "leaf.fill", accessibilityDescription: "AiiGrow") }
    let co = NSSize(width: 18, height: 18)
    let anh = NSImage(size: co, flipped: false) { r in rob.draw(in: r, from: .zero, operation: .sourceOver, fraction: 1); return true }
    anh.accessibilityDescription = "AiiGrow"
    return anh
  }

  /// Phiên này là của Con, đã ghép, daemon trả lời ⇒ app của Con dùng được.
  var laConDaGhep: Bool {
    !model.matKetNoi && model.tt?.laPhienCon == true && model.tt?.daGhep == true && !["chua", "ba_me"].contains(model.tt?.nguoiDung ?? "")
  }

  // MARK: hỏi daemon

  func hoi() { Task { await hoiAsync() } }

  /// Một lượt hỏi trạng thái + cập nhật mọi thứ phụ thuộc (đổi bé, menu, màn chặn, mở khoá, trả lời lời xin). «Hỏi AiiGrow» cũng gọi đúng hàm này.
  func hoiAsync() async {
    do {
      if case .trangThai(let t) = try await IPCClient.guiAsync(.trangThai) {
        if t.beId != model.tt?.beId { doiBeXong(moi: t) }
        model.capNhat(t)
      } else { model.matNoi() }
    } catch { model.matNoi() }
    veLai()
    hoiNhiemVu.xet(model.matKetNoi ? nil : model.tt)   // #1136 — trước các màn khác (nổi trên cùng)
    xetAppVuaChan()
    xetMoKhoa()
    xetTraLoi()
  }

  /// Mỗi giây: cập nhật chữ «Còn X phút» và nhắc giờ.
  func nhip() {
    tuDangXuat.nhip()
    guard let t = model.tt, !model.matKetNoi else { return }
    let g = TrayLogic.giaySao(t, nhanLuc: model.nhanLuc, bayGio: Date()) ?? TrayLogic.giayConLai(t, nhanLuc: model.nhanLuc, bayGio: Date())
    if t.laPhienCon, t.cheDo != .khoa, t.nguoiDung != "chua", t.nguoiDung != "ba_me", let m = nhac.xet(giayConLai: g) { hienNhac(m) }
    item.button?.title = " " + TrayLogic.tieuDeThanh(t, matKetNoi: false, nhanLuc: model.nhanLuc, bayGio: Date())
  }

  // MARK: vẽ lại

  func veLai() {
    let bay = Date()
    let t = model.tt
    let tieuDe = TrayLogic.tieuDeThanh(t, matKetNoi: model.matKetNoi, nhanLuc: model.nhanLuc, bayGio: bay)
    item.button?.title = tieuDe.isEmpty ? "" : " " + tieuDe
    item.button?.toolTip = [TrayLogic.dongCanhBaoAdmin(t), TrayLogic.dongTrangThai(t, matKetNoi: model.matKetNoi, nhanLuc: model.nhanLuc, bayGio: bay)].compactMap { $0 }.joined(separator: "\n")
    item.menu = dungMenu(bay: bay)
    capNhatManKhoa()
    capNhatBaMe()
    capNhatGhep()
  }

  func dungMenu(bay: Date) -> NSMenu {
    let m = NSMenu()
    let t = model.tt
    func muc(_ ten: String, _ sel: Selector) { let i = NSMenuItem(title: ten, action: sel, keyEquivalent: ""); i.target = self; m.addItem(i) }
    func dong(_ s: String) { let i = NSMenuItem(title: s, action: nil, keyEquivalent: ""); i.isEnabled = false; m.addItem(i) }
    dong(TrayLogic.dongDauMenu(t, matKetNoi: model.matKetNoi, nhanLuc: model.nhanLuc, bayGio: bay))
    if t?.daGhep == false, t?.cauHinhHong == true, !model.matKetNoi, !laAdmin() { dong(TrayLogic.dongGoiYGhepLai) }   // #1107: Ba Mẹ (admin) đã có «Ghép máy với Con…» ngay dưới
    if let c = TrayLogic.dongCanhBaoAdmin(t) { dong(c) }
    if let y = TrayLogic.dongYeuCau(t?.yeuCauCho ?? []) { dong(y) }
    if let t, t.matMang, !model.matKetNoi { dong("Đang chạy theo giờ đã lưu (mất mạng)") }
    m.addItem(.separator())
    if !model.matKetNoi, t?.laPhienCon == true, laConDaGhep || t?.daGhep != true {
      if t?.daGhep == true {
        muc("Đồng bộ ngay", #selector(dongBoNgay))
        muc(appCon.tinMoi > 0 ? "Mở AiiGrow (\(appCon.tinMoi) tin mới)" : "Mở AiiGrow", #selector(moAppCon))
      }
      // #1029: máy riêng cũng hiện mục — mở hộp nói rõ máy riêng + cách Ba Mẹ gán thêm bé (trước đây ẩn ⇒ không biết vì sao không đổi bé được)
      if DoiBeView.coMuc(nguoiDung: t?.nguoiDung) { muc("Đổi người / Đăng xuất", t?.mayRieng == true ? #selector(moMayRieng) : #selector(doiBe)) }
      if t?.moHet != true { muc("Xin Ba Mẹ cho vay sao…", #selector(moXin)) }
      muc(TrayLogic.mucXinThem, #selector(moXinMo))   // #422 (con-cai-mac 42): ngay dưới «Xin Ba Mẹ cho vay sao…», cả chế độ Mở hết
      m.addItem(.separator())
    }
    if t?.laPhienCon == true && t?.daGhep == true {
      muc("Hỏi AiiGrow…", #selector(moHoiAiiGrow))
      m.addItem(.separator())
    }
    if TrayLogic.canGhep(t, laAdmin: laAdmin()) {
      muc("Ghép máy với Con…", #selector(moGhep))
      m.addItem(.separator())
    }
    if TrayLogic.canKiemCapNhat(t, laAdmin: laAdmin()) {
      if let c = TrayLogic.dongCapNhat(t, bayGio: bay) { dong(c) }
      muc("Kiểm tra cập nhật", #selector(kiemCapNhat))
      muc("Cài hồ sơ DNS gia đình…", #selector(caiHoSoDns))
    }
    if ThoatMac.hienMenu(t), !model.matKetNoi {
      muc(ThoatMac.menu, #selector(moThoat))      // thiết kế 14/11 (con-mat-mang 13, con-cai-mac 60): cần mã của Ba Mẹ
      m.addItem(.separator())
    }
    dong(TrayLogic.dongBanDangChay(t))
    // #979: «Thông tin máy» — tên máy + ai đang dùng ngay dưới số bản (chỉ để đọc)
    if t?.daGhep == true {
      for d in ThongTinMay.dong(ban: nil, tenMay: AppConView.tenMay, tenBe: t?.beTen ?? t?.tenCon, nguoiDung: t?.nguoiDung).dropFirst() { dong(d.chu) }
    }
    dong(TrayLogic.dongDangBat)
    return m
  }

  // MARK: hành động menu

  /// «Xin Ba Mẹ cho vay sao» (them-zsf6b45n; từ màn hết sao: them-s9zxgltm).
  @objc func moXin() { moXinVay(tuHetSao: false) }
  func moXinVay(tuHetSao: Bool) {
    if tuHetSao { cuaSoXin?.close(); cuaSoXin = nil }
    hien(&cuaSoXin, "AiiGrow · Xin vay sao", XinVayCuaSo(tray: model, xin: xin, tuManKhoa: tuHetSao, soViecChuaLam: appCon.tq.map(HocVienView.soViecMo) ?? 0,
                                                         moThongTin: { [weak self] in self?.cuaSoXin?.close(); self?.moChoi() },
                                                         moXinApp: { [weak self] in self?.cuaSoXin?.close(); self?.moXinMo() },
                                                         xemNhiemVu: { [weak self] in self?.cuaSoXin?.close(); self?.moApp(.nhiemVu) },
                                                         dong: { [weak self] in self?.cuaSoXin?.close() }))
  }
  /// Bé đang dùng đổi (vào / ra): bỏ dữ liệu của bé trước (sao, nhiệm vụ, tin, lời xin) — không hiện số của bé khác.
  func doiBeXong(moi t: TrangThai) {
    if cuaSoChuoi != nil { chuoiDaBam = true; cuaSoChuoi?.close() }   // «Giỏi lắm!» của bé trước: đóng lặng, không mở app
    cuaSoThoat?.close()                                                  // «Cần mã của Ba Mẹ» của bé trước
    appCon.tq = nil; appCon.ch = nil; appCon.tin = nil; appCon.sao = nil; appCon.tinMoi = 0; appCon.phutChoi = nil
    cuaSoTraLoi?.close(); daBaoTraLoi = []
    appCon.viQua = nil; appCon.viQuaDaLuu = false; appCon.tenBe = t.beTen ?? t.tenCon ?? ""
    tinTheo = TinTracker(); xin.moi(); nhac = NhacGio()
    if t.nguoiDung == "con" { Task { await appCon.lamMoi(dsChoi: t.dsChoi ?? []) } }   // màn khoá / nhắc giờ cần số sao của bé mới
  }

  /// «Đổi người / Đăng xuất»: daemon bỏ bé đang dùng ⇒ máy về màn chọn tên.
  @objc func doiBe() {
    cuaSoApp?.close()
    Task { _ = try? await IPCClient.guiAsync(.dangXuat, giay: 25); hoi() }
  }
  /// #1029: máy riêng — «Đổi người / Đăng xuất» mở hộp giải thích (không đăng xuất: máy riêng không có màn chọn tên).
  @objc func moMayRieng() {
    let ten = model.tt?.beTen ?? appCon.tenBe   // cùng nguồn với hộp ở app Con (AppConViews › tenBeRieng)
    let a = NSAlert(); a.messageText = DoiBeView.tieuMayRieng(ten)
    a.informativeText = DoiBeView.ghiMayRieng(ten) + "\n\n" + DoiBeView.cachThemBe
    a.addButton(withTitle: DoiBeView.nutHieu); NSApp.activate(ignoringOtherApps: true); a.runModal()
  }
  /// «Ba Mẹ mở máy ›» (màn khoá, app Con): màn «Ba Mẹ nhập mã» toàn màn hình.
  func moBaMeMa() {
    hoiNhiemVu.baMeMo()                             // #1136: cất màn hỏi, không gửi câu trả lời, không hỏi lại lượt này
    cuaSoApp?.close()
    chonTen.cau = nil; chonTen.ma = ""; chonTen.buoc = .baMeMa
    epBaMeMa = true
    capNhatManKhoa()
  }
  /// «Khoá lại» của Ba Mẹ.
  func khoaLai() {
    cuaSoBaMe?.close(); cuaSoBaMe = nil
    Task { _ = try? await IPCClient.guiAsync(.khoaLai, giay: 25); hoi() }
  }
  func capNhatBaMe() {
    let can = !model.matKetNoi && ManMac.baMeDangDung(model.tt, bayGio: Date())
    if !can { cuaSoBaMe?.close(); cuaSoBaMe = nil; return }
    guard cuaSoBaMe == nil else { return }
    let p = NSPanel(contentViewController: NSHostingController(rootView: BaMeDangDungView(den: model.tt?.baMeDungDen, khoaLai: { [weak self] in self?.khoaLai() })))
    p.styleMask = [.titled, .nonactivatingPanel, .utilityWindow]; p.title = "AiiGrow · Ba Mẹ"
    p.level = .floating; p.isReleasedWhenClosed = false
    if let s = NSScreen.main { p.setFrameOrigin(NSPoint(x: s.visibleFrame.maxX - p.frame.width - 16, y: s.visibleFrame.maxY - p.frame.height - 16)) }
    p.orderFrontRegardless()
    cuaSoBaMe = p
  }
  /// «Thoát AiiGrow…» (14/11, con-cai-mac 60): một cửa sổ một lúc; mở là báo Ba Mẹ. Đúng mã ⇒ phiên Con đăng xuất (#1094), đóng + hỏi lại
  /// trạng thái (màn chọn tên); «Thôi, quay lại» ⇒ Hôm nay (thiết kế nối them-z86gsj81 = app Con · Hôm nay).
  @objc func moThoat() {
    if let w = cuaSoThoat { w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true); return }
    let m = ThoatModel()
    m.daMo = { [weak self] in self?.cuaSoThoat?.close(); self?.hoi() }
    hienCuaSo(&cuaSoThoat, "AiiGrow", ThoatMacView(m: m, quayLai: { [weak self] in self?.cuaSoThoat?.close(); self?.moApp(.homNay) }))
    Task { await m.bao() }
  }

  /// Tin «Ba Mẹ duyệt» vừa tới: chuỗi ≥ 2 ngày và hôm nay chưa chúc ⇒ «Giỏi lắm!» (thay bảng tin). true = đã hiện.
  func hienChuoi(vuaCong: Int) async -> Bool {
    guard cuaSoChuoi == nil, let d = await appCon.hoi("GET", "hoc-vien/tong-quan").0, let tq = HvTongQuan.doc(d),
          ChuoiView.nenHien(tq.chuoi, daHienNgay: mungChuoi[model.tt?.beId ?? ""]), let c = tq.chuoi else { return false }
    mungChuoi[model.tt?.beId ?? ""] = c.tuan.last?.ngay
    chuoiDaBam = false
    hienCuaSo(&cuaSoChuoi, "AiiGrow · Giỏi lắm!", GioiLamView(chuoi: c, cap: tq.capDo.cap,
      moiLen: ChuoiView.moiLenCap(tq.capDo, tongKiem: tq.tongKiem, vuaCong: vuaCong), sao: vuaCong,
      tuyet: { [weak self] in self?.chuoiDaBam = true; self?.cuaSoChuoi?.close(); self?.moApp(.nhiemVu) }))
    return true
  }

  /// «Xin thêm app / web» (#422, con-cai-mac 43/44): hộp xin hai thẻ, «‹ Quay lại» về Hôm nay.
  @objc func moXinMo() { moXinThem(app: "") }
  /// Một hộp xin cho mọi lối vào; `app` = app vừa bị đóng (màn «… chưa có trong danh sách») ⇒ chọn sẵn.
  func moXinThem(app: String) {
    if !app.isEmpty { cuaSoMo?.close(); cuaSoMo = nil }
    let ve: () -> Void = { [weak self] in self?.cuaSoMo?.close(); self?.moApp(.homNay) }
    hien(&cuaSoMo, TrayLogic.tieuDeXinThem, XinMoView(tray: model, xin: xin, appBanDau: app, quayLai: ve, veHomNay: ve))
  }
  @objc func moAppCon() { moApp(nil) }
  /// «Đồng bộ ngay» (them-hyj1eryo): hỏi lại daemon và tải lại nhiệm vụ, sao, tin của Con.
  @objc func dongBoNgay() {
    Task { await hoiAsync(); await appCon.lamMoi(dsChoi: model.tt?.dsChoi ?? []) }
  }
  /// «Hỏi AiiGrow…» (con-mat-mang 10) — tự tìm lỗi; chỉ phiên Con (đã ghép) có mục này; vẫn hiện khi dịch vụ không trả lời (Con hay bấm lúc đó).
  @objc func moHoiAiiGrow() {
    let admin = model.tt?.laPhienCon != true && laAdmin()
    hien(&cuaSoHoi, "AiiGrow · Hỏi AiiGrow", HoiAiiGrowView(tray: model, hoiLai: { [weak self] in
      await self?.hoiAsync()
    }, nhanBaMe: { [weak self] in self?.moApp(.tinNhan) },
    kiemCapNhat: admin ? { [weak self] in self?.kiemCapNhat() } : nil,
    dong: { [weak self] in self?.cuaSoHoi?.close() }))
  }
  /// «1 sao = 1 phút chơi ›» ⇒ «Sao là phút chơi» (them-0k1r3wsl — thay «Đổi sao lấy giờ», đã bỏ).
  @objc func moChoi() {
    let t = model.tt
    hienCuaSo(&cuaSoChoi, "AiiGrow · Sao là phút chơi", SaoLaPhutView(phutSao: t?.moHet == true ? (t?.soSao?.sao ?? appCon.tq?.saoThay ?? 0) : (t?.phutSao ?? t?.soSao?.phutCon ?? 0), bo: t?.soSao?.boSo,
      moHet: t?.moHet == true,
      hieuRoi: { [weak self] in self?.cuaSoChoi?.close() },
      xinVay: { [weak self] in self?.cuaSoChoi?.close(); self?.moXin() },
      lamNhiemVu: { [weak self] in self?.cuaSoChoi?.close(); self?.moApp(.nhiemVu) }))
  }

  /// Ba Mẹ vừa trả lời một lời xin máy này gửi ⇒ màn «Ba Mẹ cho vay 15 sao!» / «Mẹ Lan đã thêm YouTube!» / «… chưa cho» (một lần mỗi lời xin).
  func xetTraLoi() {
    guard laConDaGhep, let ds = model.tt?.yeuCauCho else { return }
    guard let y = ds.first(where: { ["duyet", "tu_choi"].contains($0.trangThai) && !daBaoTraLoi.contains($0.id) }) else { return }
    daBaoTraLoi.insert(y.id)
    cuaSoXin?.close(); cuaSoMo?.close()
    cuaSoTraLoi?.close(); cuaSoTraLoi = nil
    xin.moi()
    let t = model.tt
    let phut = t?.phutSao ?? t?.soSao?.phutCon ?? 0
    if y.loai == "vay_sao" || y.loai == "them_gio" {
      hienCuaSo(&cuaSoTraLoi, "AiiGrow · Ba Mẹ trả lời", VayKetQuaView(y: y, phutSao: phut, bo: t?.soSao?.boSo, no: t?.soSao?.no ?? 0,
        choiTiep: { [weak self] in self?.cuaSoTraLoi?.close(); if y.mucDich == "qua" { self?.moApp(.phanQua) } },
        lamNhiemVu: { [weak self] in self?.cuaSoTraLoi?.close(); self?.moApp(.nhiemVu) },
        nhanBaMe: { [weak self] in self?.cuaSoTraLoi?.close(); self?.moApp(.tinNhan) }))
    } else {
      hienCuaSo(&cuaSoTraLoi, "AiiGrow · Ba Mẹ trả lời", AppKetQuaView(y: y, phutSao: t?.moHet == true ? nil : phut, bo: t?.soSao?.boSo,
        mo: { [weak self] in
          self?.cuaSoTraLoi?.close()
          guard let m = y.muc else { return }
          if y.loai == "mo_tep" { TrayApp.moTep(m) } else { TrayApp.moMuc(m, laWeb: y.loai == "mo_web") }
        },
        nhanBaMe: { [weak self] in self?.cuaSoTraLoi?.close(); self?.moApp(.tinNhan) },
        veHomNay: { [weak self] in self?.cuaSoTraLoi?.close(); self?.moApp(.homNay) }, tray: model))
    }
  }

  /// Mở app / trang Ba Mẹ vừa thêm — theo loại lời xin (`mo_web` = trang, `cai_app` = app), không đoán theo chữ.
  /// App: thử bundle id rồi tên .app trong /Applications, ~/Applications; không thấy thì thôi (không mở nhầm thành trang web).
  static func moMuc(_ m: String, laWeb: Bool) {
    if laWeb {
      let dc = m.contains("://") ? m : "https://" + m
      if let u = URL(string: dc) { NSWorkspace.shared.open(u) }
      return
    }
    if let u = TrayApp.timApp(m) { NSWorkspace.shared.openApplication(at: u, configuration: .init()) }
  }

  /// #1020: mở tệp Ba Mẹ đã cho bằng trình duyệt có lọc (Chrome › Edge › Brave › Cốc Cốc — Safari không mở được tệp ở «Theo danh sách»);
  /// không có trình duyệt nào thì để hệ thống chọn.
  static func moTep(_ muc: String) {
    guard TepTrenMay.duongDan(muc: muc) != nil, let u = URL(string: muc) else { return }
    let ws = NSWorkspace.shared
    if let app = ChinhSachTrinhDuyet.tatCa.lazy.compactMap({ ws.urlForApplication(withBundleIdentifier: $0.bundleApp) }).first {
      ws.open([u], withApplicationAt: app, configuration: NSWorkspace.OpenConfiguration())
    } else { ws.open(u) }
  }

  static func timApp(_ m: String) -> URL? {
    if let u = NSWorkspace.shared.urlForApplication(withBundleIdentifier: m) { return u }
    let ten = m.hasSuffix(".app") ? m : m + ".app"
    let nha = FileManager.default.homeDirectoryForCurrentUser.path
    return ["/Applications", "/System/Applications", nha + "/Applications"].map { URL(fileURLWithPath: $0).appendingPathComponent(ten) }
      .first { FileManager.default.fileExists(atPath: $0.path) }
  }

  // MARK: app «AiiGrow của Con»

  /// Mở (hoặc đưa lên trước) cửa sổ app của Con; `muc` khác nil thì chuyển tới mục đó. Đóng cửa sổ = ẩn (tray vẫn chạy).
  func moApp(_ muc: MucApp?) {
    guard laConDaGhep else { return }
    if let muc { appCon.chon(muc) }
    if let w = cuaSoApp {
      w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
    } else {
      var v = AppConView(app: appCon, tray: model, moXin: { [weak self] in self?.moXin() }, moChoi: { [weak self] in self?.moChoi() },
                         moNop: { [weak self] nv in self?.moNop(nv) })
      v.doiBe = { [weak self] in self?.doiBe() }
      v.moXinThem = { [weak self] in self?.moXinMo() }
      v.hoiAiiGrow = { [weak self] in self?.moHoiAiiGrow() }
      if let id = model.tt?.beId, let h = chonTen.hoSo { v.chuCai = ManMac.chuCai(h.con)[id] }
      if model.tt?.nguoiDung != nil { v.nhuongMay = { [weak self] in self?.moBaMeMa() } }
      let w = NSWindow(contentViewController: NSHostingController(rootView: v))
      w.title = "AiiGrow"
      w.styleMask = [.titled, .closable, .miniaturizable, .resizable]
      w.isReleasedWhenClosed = false
      w.setContentSize(NSSize(width: 1000, height: 680))
      w.contentMinSize = NSSize(width: 880, height: 600)
      w.center(); w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
      cuaSoApp = w
    }
    if let t = model.tt { appCon.tenBe = t.beTen ?? t.tenCon ?? "" }
    Task { await appCon.lamMoi(dsChoi: model.tt?.dsChoi ?? []) }
  }

  var appDangHien: Bool { cuaSoApp?.isVisible == true && cuaSoApp?.isMiniaturized == false }

  func moNop(_ nv: HvNhiemVu) {
    cuaSoNop?.close(); cuaSoNop = nil
    let hop = HopCuaSo()
    let v = NopBaiView(nv: nv, app: appCon, xong: { [weak self] kq in
      guard let self else { return }
      if let w = hop.w, self.cuaSoNop === w { w.close() }        // chỉ đóng ĐÚNG cửa sổ vừa nộp (Con có thể đã mở bài khác)
      Task { await self.appCon.lamMoi(dsChoi: self.model.tt?.dsChoi ?? []); self.appCon.noi(HocVienView.nopThongBao(kq)) }
    })
    hienCuaSo(&cuaSoNop, "AiiGrow · Nộp bài", v)
    hop.w = cuaSoNop
  }

  /// Hỏi tin mới (hoc-vien/tin?sau=…) ⇒ bảng báo nhỏ góc phải; có nhiệm vụ mới ⇒ tự bật app ở mục Nhiệm vụ (BatNhiemVu).
  func hoiTin() {
    guard laConDaGhep, !dangHoiTin else { return }
    dangHoiTin = true
    luotTin += 1
    let lamMoiApp = appDangHien && luotTin % 2 == 0
    Task {
      defer { dangHoiTin = false }
      // đang nợ ⇒ tin «Ba Mẹ đã duyệt» thêm «Sao nhiệm vụ trả nợ trước» (không kèm số — tin không mang số nợ; như Windows). Đọc TRƯỚC khi làm mới.
      let dangNo = ManMac.dangNo(ManMac.soSao(tt: model.tt, tq: appCon.tq))
      if lamMoiApp { await appCon.lamMoi(dsChoi: model.tt?.dsChoi ?? []) }
      var path = "hoc-vien/tin"
      if let m = tinTheo.moc {
        let iso = NgayGio.viet(m)
        path += "?sau=" + (iso.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(CharacterSet(charactersIn: "-._"))) ?? iso)
      }
      guard let d = await appCon.hoi("GET", path).0, let r = HvTinDs.doc(d) else { return }
      let moi = tinTheo.nhan(r)
      guard !moi.isEmpty else { return }
      if !(appDangHien && appCon.muc == .tinNhan) { appCon.tinMoi += moi.count }   // đang xem Tin nhắn ⇒ đã thấy, không đếm là chưa đọc
      veLai()
      if appDangHien && !lamMoiApp { await appCon.lamMoi(dsChoi: model.tt?.dsChoi ?? []) }
      let khoa = model.tt?.cheDo == .khoa || !manKhoa.isEmpty
      if batNv.nhan(coNvMoi: HocVienView.coNhiemVuMoi(moi), khoa: khoa, appDangHien: appDangHien, bayGio: Date()) {
        moApp(.nhiemVu)
      } else if !khoa {
        // 14/11 (con-ngay-thuong 25): Ba Mẹ vừa duyệt + chuỗi ≥ 2 ngày ⇒ «Giỏi lắm! N ngày liền» thay bảng tin
        // chỉ bỏ báo của tin duyệt đó — tin khác trong cùng lô vẫn báo
        var conLai = moi
        // «Giỏi lắm!» thay tin duyệt; đang nợ thì VẪN giữ tin (có dòng trả nợ) bên cạnh
        let coDuyet = moi.contains { $0.loai == "duyet_nhiem_vu" }
        if let duyet = moi.last(where: { $0.loai == "duyet_nhiem_vu" }), await hienChuoi(vuaCong: ChuoiView.saoTrongTin(duyet.noi)), !dangNo {
          conLai.removeAll { $0.id == duyet.id }
        }
        guard !conLai.isEmpty else { return }
        var (tieu, noi) = HocVienView.thongBaoTin(conLai)
        if dangNo, coDuyet, conLai.contains(where: { $0.loai == "duyet_nhiem_vu" }) { noi += (noi.isEmpty ? "" : " · ") + ChuSao.traNoTruocHoa }
        baoTinMoi(tieu, noi, muc: HocVienView.mucChoTin(conLai))
      }
    }
  }

  /// Máy vừa hết khoá: nhiệm vụ mới tới trong lúc khoá ⇒ bật app một lần.
  func xetMoKhoa() {
    let khoa = model.tt?.cheDo == .khoa || !manKhoa.isEmpty
    defer { dangKhoaTruoc = khoa }
    if dangKhoaTruoc, !khoa, batNv.moKhoa(appDangHien: appDangHien, bayGio: Date()) { moApp(.nhiemVu) }
  }

  func hienTinMoi(_ tieu: String, _ noi: String, muc: MucApp) {
    cuaSoTin?.close()
    let p = NSPanel(contentViewController: NSHostingController(rootView: TinMoiView(tieu: tieu, noi: noi, xem: { [weak self] in
      self?.cuaSoTin?.close(); self?.moApp(muc)
    })))
    p.styleMask = [.titled, .closable, .nonactivatingPanel, .utilityWindow]; p.title = "AiiGrow"
    p.level = .floating; p.isReleasedWhenClosed = false
    if let s = NSScreen.main { p.setFrameOrigin(NSPoint(x: s.visibleFrame.maxX - p.frame.width - 16, y: s.visibleFrame.maxY - p.frame.height - 16)) }
    p.orderFrontRegardless()
    cuaSoTin = p
    DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self, weak p] in if self?.cuaSoTin === p { p?.close() } }
  }

  /// Daemon vừa đóng một app MỚI trong phiên Con ⇒ màn nhỏ góc phải: «Hết sao rồi» (app «Tính phút» hết sao) / «… chưa có trong danh sách»
  /// (them-sw37ub0p, + «Xin Ba Mẹ mở») / trình duyệt chưa lọc web được.
  func xetAppVuaChan() {
    guard let t = model.tt, !model.matKetNoi, t.laPhienCon, let seq = t.chanSeq else { return }
    defer { chanSeqDaThay = seq }
    guard let cu = chanSeqDaThay, seq != cu, seq > 0, manKhoa.isEmpty, let ten = t.chanTen else { return }   // != : daemon khởi động lại đếm từ 0
    cuaSoChan?.close()
    let dong: () -> Void = { [weak self] in self?.cuaSoChan?.close() }
    let v: AnyView
    switch t.chanLyDo {
    case SaoPhut.lyDoHetSao, "het_gio":
      v = AnyView(HetSaoView(tenApp: ten, gioiHan: ManMac.chuGioiHan(t), lamNhiemVu: { [weak self] in self?.cuaSoChan?.close(); self?.moApp(.nhiemVu) },
                             xinVay: { [weak self] in self?.cuaSoChan?.close(); self?.moXinVay(tuHetSao: true) }, dong: dong))
    case "ba_me_chan":                                 // máy chủ cũ còn gửi app «Chặn»
      v = AnyView(ChuaCoDanhSachView(ten: ten, tieu: "\(ten) chưa được mở", phu: "Ba Mẹ đã chặn app này trên máy.",
                                     xinMo: { [weak self] in self?.cuaSoChan?.close(); self?.moXinMoApp(ten) }, veHomNay: { [weak self] in self?.cuaSoChan?.close(); self?.moApp(.homNay) }))
    case "trinh_duyet":
      v = AnyView(ChuaCoDanhSachView(ten: ten, tieu: "\(ten) chưa mở được", phu: "Trình duyệt này chưa lọc web được. Con dùng trình duyệt Ba Mẹ cho phép nhé.",
                                     xinMo: { [weak self] in self?.cuaSoChan?.close(); self?.moXinMoApp(ten) }, veHomNay: { [weak self] in self?.cuaSoChan?.close(); self?.moApp(.homNay) }))
    default:
      v = AnyView(ChuaCoDanhSachView(ten: ten, ds: ManMac.dsCuaCon(t), xinMo: { [weak self] in self?.cuaSoChan?.close(); self?.moXinMoApp(ten) },
                                     veHomNay: { [weak self] in self?.cuaSoChan?.close(); self?.moApp(.homNay) }))
    }
    let p = NSPanel(contentViewController: NSHostingController(rootView: v))
    p.styleMask = [.titled, .closable, .utilityWindow]; p.title = "AiiGrow"
    p.level = .floating; p.isReleasedWhenClosed = false
    if let s = NSScreen.main { p.setFrameOrigin(NSPoint(x: s.visibleFrame.maxX - p.frame.width - 16, y: s.visibleFrame.minY + 16)) }
    p.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
    cuaSoChan = p
  }

  func moXinMoApp(_ app: String) {
    moXinThem(app: app)
  }

  /// Cửa sổ nhỏ dùng chung (chơi bằng sao, nộp bài): một bản, đóng ⇒ quên tham chiếu.
  func hienCuaSo<V: View>(_ giu: inout NSWindow?, _ tieuDe: String, _ v: V) {
    if let w = giu { w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true); return }
    let w = NSWindow(contentViewController: NSHostingController(rootView: v))
    w.title = tieuDe; w.styleMask = [.titled, .closable]; w.isReleasedWhenClosed = false
    w.center(); w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
    giu = w
    // một lần, giữ cửa sổ YẾU và gỡ người nghe khi đóng ⇒ cửa sổ + cây SwiftUI được giải phóng (tray chạy suốt phiên)
    var nghe: NSObjectProtocol?
    nghe = NotificationCenter.default.addObserver(forName: NSWindow.willCloseNotification, object: w, queue: .main) { [weak self, weak w] _ in
      if let nghe { NotificationCenter.default.removeObserver(nghe) }
      Task { @MainActor in
        if self?.cuaSoChoi === w { self?.cuaSoChoi = nil }
        if self?.cuaSoNop === w { self?.cuaSoNop = nil }
        if self?.cuaSoThoat === w { self?.cuaSoThoat = nil }
        if self?.cuaSoTraLoi === w { self?.cuaSoTraLoi = nil }
        if let self, self.cuaSoChuoi === w {
          self.cuaSoChuoi = nil
          if !self.chuoiDaBam { self.moApp(.homNay) }   // × ⇒ Hôm nay (thiết kế 25: .xa → cmt-hom-nay)
        }
      }
    }
  }
  @objc func kiemCapNhat() {
    Task {
      var chu: String
      do {
        chu = TrayLogic.chuKiemCapNhat(try await IPCClient.guiAsync(.capNhat))
      } catch { chu = "Không liên lạc được dịch vụ AiiGrow (đang khởi động lại hoặc không chạy). Thử lại sau vài giây; vẫn lỗi thì cài lại gói ở trang /tai." }
      let a = NSAlert(); a.messageText = "Kiểm tra cập nhật"; a.informativeText = chu
      a.addButton(withTitle: "Đã hiểu"); NSApp.activate(ignoringOtherApps: true); a.runModal()
    }
  }
  @objc func moGhep() { capNhatGhep(ep: true) }

  /// Ba Mẹ (admin): lấy hồ sơ DNS gia đình (.mobileconfig) qua daemon, lưu vào Tải về rồi mở — macOS hiện «Hồ sơ đã tải», Ba Mẹ cài trong
  /// Cài đặt hệ thống › Quyền riêng tư & Bảo mật › Hồ sơ (macOS không cho cài hồ sơ im lặng ngoài MDM).
  @objc func caiHoSoDns() {
    Task {
      var chu: String
      do {
        switch try await IPCClient.guiAsync(.hoSoDns, giay: 25) {
        case .duLieu(let j):
          if let (ten, noi) = TrayLogic.tachHoSoDns(Data(j.utf8)) {
            let tm = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory
            let u = tm.appendingPathComponent(ten)
            try noi.write(to: u, atomically: true, encoding: .utf8)
            NSWorkspace.shared.open(u)
            chu = "Đã lưu «\(ten)» vào Tải về và mở. Vào Cài đặt hệ thống › Quyền riêng tư & Bảo mật › Hồ sơ, chọn hồ sơ AiiGrow rồi bấm Cài đặt."
          } else { chu = "Máy chủ chưa trả hồ sơ cho Apple." }
        case .loi(_, let c): chu = c
        default: chu = "Chưa lấy được hồ sơ."
        }
      } catch { chu = "Không liên lạc được dịch vụ AiiGrow. Thử lại sau vài giây." }
      let a = NSAlert(); a.messageText = "Hồ sơ DNS gia đình"; a.informativeText = chu
      a.addButton(withTitle: "Đã hiểu"); NSApp.activate(ignoringOtherApps: true); a.runModal()
    }
  }

  func hien<V: View>(_ giu: inout NSWindow?, _ tieuDe: String, _ v: V) {
    if let w = giu { w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true); return }
    xin.moi()
    let w = NSWindow(contentViewController: NSHostingController(rootView: v))
    w.title = tieuDe; w.styleMask = [.titled, .closable]; w.isReleasedWhenClosed = false; w.delegate = self
    w.center(); w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
    giu = w
    var nghe: NSObjectProtocol?
    nghe = NotificationCenter.default.addObserver(forName: NSWindow.willCloseNotification, object: w, queue: .main) { [weak self, weak w] _ in
      if let nghe { NotificationCenter.default.removeObserver(nghe) }
      Task { @MainActor in
        if self?.cuaSoXin === w { self?.cuaSoXin = nil }
        if self?.cuaSoMo === w { self?.cuaSoMo = nil }
        if self?.cuaSoHoi === w { self?.cuaSoHoi = nil }
      }
    }
  }

  // MARK: ghép máy

  func laAdmin() -> Bool {
    if let c = laAdminCache { return c }
    let r = TrayLogic.laAdmin(dsclRa: chay("/usr/bin/dscl", [".", "-read", "/Groups/admin", "GroupMembership"]), ten: NSUserName())
    laAdminCache = r; return r
  }

  func chay(_ lenh: String, _ doi: [String]) -> String {
    let p = Process(); p.executableURL = URL(fileURLWithPath: lenh); p.arguments = doi
    let ong = Pipe(); p.standardOutput = ong; p.standardError = Pipe()
    do { try p.run() } catch { return "" }
    let du = ong.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
    return String(decoding: du, as: UTF8.self)
  }

  func capNhatGhep(ep: Bool = false) {
    let can = TrayLogic.canGhep(model.tt, laAdmin: laAdmin())
    if ghepTT.canDong(can: can, ep: ep) { cuaSoGhep?.close(); cuaSoGhep = nil; ghepTT.daDong(); return }
    if let w = cuaSoGhep {                           // đã có cửa sổ (kể cả đang giữ cảnh báo): chỉ đưa lên trước khi Ba Mẹ chọn menu
      if ghepTT.canDuaLenTruoc(ep: ep, coCuaSo: true) { w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
      return
    }
    guard can else { return }
    let ds = TrayLogic.taiKhoanThuong(dsclRa: chay("/usr/bin/dscl", [".", "-list", "/Users", "UniqueID"]), hienTai: NSUserName())
    let w = NSWindow(contentViewController: NSHostingController(rootView: GhepMayView(taiKhoan: ds, coGoiCai: model.tt?.coGoiCai == true, tray: model, khiGui: { [weak self] bat in if bat { self?.ghepTT.batDauGui() } else { self?.ghepTT.guiXong() } }, khiCanhBao: { [weak self] in self?.ghepTT.hienCanhBao() }, dongLai: { [weak self] in
      self?.cuaSoGhep?.close(); self?.hoi() })))
    w.title = "AiiGrow"; w.styleMask = [.titled, .closable]; w.isReleasedWhenClosed = false; w.delegate = self
    w.center(); w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
    cuaSoGhep = w
  }

  /// Nút X đỏ cũng reset: không để cờ giữ cảnh báo + cửa sổ đã đóng làm kẹt việc mở lại cửa sổ ghép.
  func windowWillClose(_ n: Notification) {
    guard let w = n.object as? NSWindow, w === cuaSoGhep else { return }
    cuaSoGhep = nil; ghepTT.daDong()
  }

  // MARK: màn khoá toàn màn hình

  @objc func manHinhDoi() { if !manKhoa.isEmpty, loaiManHien != .khong { datLaiManKhoa() } }

  func capNhatManKhoa() {
    let t = model.matKetNoi ? nil : model.tt
    let loai: LoaiManToan = (ManMac.canChonTen(t) || (epBaMeMa && t?.laPhienCon == true)) ? .chonTen
      : (TrayLogic.chonMan(t) != .khong && t?.nguoiDung != "ba_me" ? .khoa : .khong)
    if loai == .chonTen, loaiManHien != .chonTen, !epBaMeMa { chonTen.veDauLang() }
    if loai == .chonTen { chonTen.nhanHoSoSeq(t?.hoSoSeq) }     // #339: Ba Mẹ đổi gán máy ⇒ danh sách bé đang mở cập nhật ngay
    if loai != loaiManHien || (loai != .khong && manKhoa.isEmpty) {
      loaiManHien = loai
      if loai == .khong { goManKhoa() } else { datLaiManKhoa() }
    }
  }

  func datLaiManKhoa() {
    manKhoa.forEach { $0.orderOut(nil) }
    manKhoa = NSScreen.screens.enumerated().map { i, s in
      let w = CuaSoKhongDong(contentRect: s.frame, styleMask: [.borderless], backing: .buffered, defer: false, screen: s)
      w.level = .screenSaver
      w.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]
      w.isOpaque = true; w.backgroundColor = NSColor(ClayMau.nen); w.hasShadow = false; w.isReleasedWhenClosed = false
      if loaiManHien == .chonTen {
        // màn chọn tên chỉ cần trên màn chính; màn phụ để trống (không hai bàn phím PIN)
        w.contentView = i == 0 ? NSHostingView(rootView: ManChonTenView(m: chonTen)) : NSHostingView(rootView: NenManSang(chan: "") { EmptyView() })
      } else {
        w.contentView = NSHostingView(rootView: ManKhoaView(tray: model, xin: xin, app: appCon,
                                                           doiBe: { [weak self] in self?.doiBe() }, baMeMoMay: { [weak self] in self?.moBaMeMa() }))
      }
      w.setFrame(s.frame, display: true)
      w.makeKeyAndOrderFront(nil)
      return w
    }
    NSApp.presentationOptions = [.hideDock, .hideMenuBar, .disableProcessSwitching, .disableHideApplication]
    NSApp.activate(ignoringOtherApps: true)
    hoiNhiemVu.duaLenTren()                         // #1136: màn hỏi (nếu đang mở) giữ trên cùng + nhận phím
  }

  func goManKhoa() {
    manKhoa.forEach { $0.orderOut(nil) }
    manKhoa = []
    NSApp.presentationOptions = []
  }

  // MARK: nhắc giờ

  func hienNhac(_ phut: Int) {
    cuaSoNhac?.close()
    let ten = model.tt?.dangTinhPhut.map { HocVienView.tenMucChoi($0) }
    let p = NSPanel(contentViewController: NSHostingController(rootView: NhacView(phut: phut, biKep: (model.tt?.soSao?.boSo.saoBiGiu ?? 0) > 0, tenApp: ten,
      lamNhiemVu: { [weak self] in self?.cuaSoNhac?.close(); self?.moApp(.nhiemVu) },
      xinVay: { [weak self] in self?.cuaSoNhac?.close(); self?.moXin() })))
    p.styleMask = [.titled, .closable, .utilityWindow]; p.title = "AiiGrow"
    p.level = .floating; p.isReleasedWhenClosed = false
    if let s = NSScreen.main {
      p.setFrameOrigin(NSPoint(x: s.visibleFrame.maxX - p.frame.width - 16, y: s.visibleFrame.maxY - p.frame.height - 16))
    }
    p.orderFrontRegardless()
    cuaSoNhac = p
    DispatchQueue.main.asyncAfter(deadline: .now() + 10) { [weak self, weak p] in if self?.cuaSoNhac === p { p?.close() } }
  }
}

extension NSStatusItem {
  @MainActor static var systemStatusItem: NSStatusItem { NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength) }
}

/// Giữ YẾU một cửa sổ để closure tạo trước cửa sổ biết đúng cửa sổ của mình.
@MainActor final class HopCuaSo { weak var w: NSWindow? }
/// Bấm vào thông báo «tin mới» ⇒ mở app của Con đúng mục; app đang mở vẫn hiện thông báo dạng banner.
final class ThongBaoDelegate: NSObject, UNUserNotificationCenterDelegate, @unchecked Sendable {
  static let chung = ThongBaoDelegate()
  @MainActor var khiBam: ((MucApp) -> Void)?
  func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler xong: @escaping () -> Void) {
    let muc = (r.notification.request.content.userInfo["muc"] as? String).flatMap(MucApp.init(rawValue:)) ?? .tinNhan
    Task { @MainActor in ThongBaoDelegate.chung.khiBam?(muc); xong() }
  }
  func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification,
                              withCompletionHandler xong: @escaping (UNNotificationPresentationOptions) -> Void) {
    xong([.banner, .sound])
  }
}
