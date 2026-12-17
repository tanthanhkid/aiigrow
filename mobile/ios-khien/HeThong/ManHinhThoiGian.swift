// Bản THẬT của các protocol trong ConCore/DongBo.swift — gọi Screen Time API (FamilyControls / ManagedSettings / DeviceActivity).
// Dùng chung cho app và extension DeviceActivityMonitor. Trên simulator các lệnh này không có tác dụng / báo lỗi — test logic ở ConCore.
import Foundation
import FamilyControls
import ManagedSettings
import DeviceActivity
#if canImport(ConCore)
import ConCore  // agent-ios: framework riêng; app AiiGrow: biên dịch chung nguồn trong từng target
#endif

public final class KhienThat: HeThongKhien {
  public static let tenKho = ManagedSettingsStore.Name("aiigrow")
  let chon: LuaChonApp
  public init(chon: LuaChonApp = LuaChonApp()) { self.chon = chon }

  public func ap(_ k: KhienMuonCo) {
    let s = ManagedSettingsStore(named: Self.tenKho)
    let gt = chon.doc(.giaiTri), chan0 = chon.doc(.chan), hoc = chon.doc(.hoc)
    // hạn khoá, giờ ngủ, mốc «máy chủ im lặng» đều tính theo giờ máy ⇒ giữ «Đặt tự động», Con không chỉnh giờ để mở khoá
    s.dateAndTime.requireAutomaticDateAndTime = true
    // #1358: máy đang được quản lý ⇒ Con không nhấn giữ xoá AiiGrow để thoát khoá (iOS chặn xoá MỌI app). Ba Mẹ mở khẩn cấp ⇒ cho xoá;
    // gỡ máy (lệnh «go» / quên lần ghép) ⇒ goHet() xoá hết cài đặt ⇒ xoá được.
    s.application.denyAppRemoval = k.chanXoaApp ? true : nil
    let rongThanhNil = { (x: Set<ApplicationToken>) in x.isEmpty ? nil : x }
    // 15/11 «Theo danh sách» (danh sách trắng): app / web ngoài danh sách không mở. Danh sách = app Ba Mẹ chọn «Tính phút» (Giải trí) +
    // «Không tính phút» (Học); hết sao ⇒ chỉ còn «Không tính phút». Apple chỉ cho trừ app lẻ khỏi `.all(except:)` ⇒ Ba Mẹ chọn TỪNG app
    // (chọn cả nhóm danh mục thì nhóm đó vẫn bị khiên khi theo danh sách).
    let duoc = k.muc == .giaiTri ? hoc : nil
    let apps = duoc?.applicationTokens ?? hoc.applicationTokens.union(gt.applicationTokens)
    if k.apDanhSach(soAppDuocMo: apps.count) {
      let web = duoc?.webDomainTokens ?? hoc.webDomainTokens.union(gt.webDomainTokens)
      s.shield.applications = nil
      s.shield.applicationCategories = .all(except: apps)
      s.shield.webDomainCategories = .all(except: web)
      s.shield.webDomains = nil
      // #262: chặn mọi web ngoài danh sách (cả khi Con dùng 4G); «Mở hết» không vào nhánh này ⇒ blockedByFilter = nil
      if let duoc = k.webDuocMo { s.webContent.blockedByFilter = .all(except: Set(duoc.map { WebDomain(domain: $0) })) }
      else { s.webContent.blockedByFilter = k.webChan.isEmpty ? nil : .specific(Set(k.webChan.map { WebDomain(domain: $0) })) }   // kế hoạch cũ chưa có danh sách web
      s.application.denyAppInstallation = k.chanCaiApp ? true : nil
      return
    }
    // «Mở hết»: không khiên gì (kể cả app nhãn cũ «Chặn» — 15/11 bỏ luật Chặn)
    let chan = k.dangMoHet == true ? FamilyActivitySelection() : chan0
    switch k.muc {
    case .moiApp:
      // Khoá ngay / giờ ngủ: khiên mọi danh mục. App hệ thống (Điện thoại, Tin nhắn, Cài đặt…) iOS không cho khiên.
      s.shield.applications = rongThanhNil(chan.applicationTokens)
      s.shield.applicationCategories = .all()
      s.shield.webDomainCategories = .all()
      s.shield.webDomains = nil
    case .giaiTri:
      s.shield.applications = rongThanhNil(gt.applicationTokens.union(chan.applicationTokens).subtracting(hoc.applicationTokens))
      s.shield.applicationCategories = gt.categoryTokens.isEmpty ? nil : .specific(gt.categoryTokens, except: hoc.applicationTokens)
      s.shield.webDomainCategories = gt.categoryTokens.isEmpty ? nil : .specific(gt.categoryTokens)
      let web = gt.webDomainTokens.union(chan.webDomainTokens)
      s.shield.webDomains = web.isEmpty ? nil : web
    case .khong:
      s.shield.applications = rongThanhNil(chan.applicationTokens)
      s.shield.applicationCategories = nil
      s.shield.webDomainCategories = nil
      s.shield.webDomains = chan.webDomainTokens.isEmpty ? nil : chan.webDomainTokens
    }
    s.webContent.blockedByFilter = k.webChan.isEmpty ? nil : .specific(Set(k.webChan.map { WebDomain(domain: $0) }))
    s.application.denyAppInstallation = k.chanCaiApp ? true : nil
  }

  public func goHet() { ManagedSettingsStore(named: Self.tenKho).clearAllSettings() }
}

public final class LichThat: HeThongLich {
  let chon: LuaChonApp
  let kho: KhoGiaTri
  public init(chon: LuaChonApp = LuaChonApp(), kho: KhoGiaTri = KhoUserDefaults()) { self.chon = chon; self.kho = kho }

  static func gio(_ phut: Int, thu: Int?) -> DateComponents {
    var c = DateComponents(hour: min(phut, 1439) / 60, minute: min(phut, 1439) % 60)
    if phut >= 1439 { c.second = 59 }
    c.weekday = thu
    return c
  }

  public func theoDoi(_ lich: [MucLich]) throws {
    let center = DeviceActivityCenter()
    let ten = Set(lich.map(\.ten))
    let thua = center.activities.filter { !ten.contains($0.rawValue) }
    if !thua.isEmpty { center.stopMonitoring(thua) }
    var so = (kho.doc([String: LichDaDangKy].self, Khoa.lichDangKy) ?? [:]).filter { ten.contains($0.key) }
    var loiDau: Error?
    for m in lich { do { try dangKy(m, center, &so) } catch { loiDau = loiDau ?? error } }
    kho.luu(so, Khoa.lichDangKy)
    if let loiDau { throw loiDau }
  }

  public func doiLaiDoPhut() {
    guard let m = kho.doc(KeHoach.self, Khoa.keHoach)?.lich.first(where: { $0.ten == "ngay" }) else { return }
    // chưa có bản ghi ⇒ để lượt đồng bộ đăng ký. Monitor gọi hàm này từ intervalDidStart, mà đăng ký lại lịch đang trong giờ thì iOS gọi
    // intervalDidStart lần nữa ⇒ không được đăng ký vô điều kiện.
    guard var so = kho.doc([String: LichDaDangKy].self, Khoa.lichDangKy), so[m.ten] != nil else { return }
    try? dangKy(m, DeviceActivityCenter(), &so)
    kho.luu(so, Khoa.lichDangKy)
  }

  /// Đăng ký một lịch — bỏ qua khi iOS đang theo dõi đúng lịch đó (DangKyLich.swift: đăng ký lại là mất phút lẻ đang đếm).
  private func dangKy(_ m: MucLich, _ center: DeviceActivityCenter, _ so: inout [String: LichDaDangKy]) throws {
    let now = Date()
    let gt = chon.doc(.giaiTri)
    let nguoi = DangKyLich.nguoi(kho.doc(PhienMay.self, Khoa.phienMay), now: now)
    let tz = kho.doc(KeHoach.self, Khoa.keHoach)?.tz ?? TimeZone.current.identifier
    let ngay = TinhKhien.diaPhuong(now, tz: tz).ngay
    let dau = DangKyLich.dau(m, demTren: LuaChonApp.dau(gt), nguoi: nguoi.dau)
    let ten = DeviceActivityName(m.ten)
    // Quyền đang bị tắt: bản ghi cũ không còn đáng tin (iOS đã ngừng chạy lịch) ⇒ không bỏ qua theo bản ghi.
    // Chỉ xét .denied: tiến trình vừa mở (extension) có lúc đọc ra .notDetermined dù đã được cấp.
    let biTat = AuthorizationCenter.shared.authorizationStatus == .denied
    if !biTat, !DangKyLich.canDangKy(cu: so[m.ten], dau: dau, ngay: ngay), center.activities.contains(ten) { return }

    let lich: DeviceActivitySchedule
    if m.lap {
      lich = DeviceActivitySchedule(intervalStart: Self.gio(m.batDau, thu: m.thu), intervalEnd: Self.gio(m.ketThuc, thu: m.thu), repeats: true)
    } else {
      guard let a = m.batDauLuc, let b = m.ketThucLuc else { return }
      let cal = Calendar.current, k: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
      lich = DeviceActivitySchedule(intervalStart: cal.dateComponents(k, from: a), intervalEnd: cal.dateComponents(k, from: b), repeats: false,
                                    warningTime: m.nhacTruocPhut.map { DateComponents(minute: $0) })
    }
    var moc = 0
    if #available(iOS 17.4, *) {       // trước 17.4 iOS đếm cả phút đã dùng trong ngày ⇒ giữ mốc theo ngày
      moc = kho.doc(NhatKyDung.self, Khoa.nhatKyDung).flatMap { $0.ngay == ngay ? $0.phut : nil } ?? 0
    }
    var ev: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
    if nguoi.dem, !(gt.applicationTokens.isEmpty && gt.categoryTokens.isEmpty && gt.webDomainTokens.isEmpty) {
      for s in DangKyLich.nguong(m.suKien, moc: moc) {
        ev[.init(s.ten)] = DeviceActivityEvent(applications: gt.applicationTokens, categories: gt.categoryTokens,
                                               webDomains: gt.webDomainTokens, threshold: DateComponents(minute: s.phut))
      }
    }
    // xoá bản ghi TRƯỚC khi đăng ký: iOS gọi intervalDidStart của extension ngay, lúc đó extension không được thấy bản ghi cũ mà đăng ký lại lần nữa
    so[m.ten] = nil
    kho.luu(so, Khoa.lichDangKy)
    try center.startMonitoring(ten, during: lich, events: ev)
    // quyền bị tắt: iOS có thể nhận lịch mà không chạy ⇒ không ghi là đã đăng ký, bật lại trong Cài đặt thì lượt sau đăng ký lại.
    guard !biTat else { return }
    so[m.ten] = LichDaDangKy(dau: dau, ngay: ngay, moc: m.suKien.isEmpty ? 0 : moc)
  }

  public func dungHet() {
    DeviceActivityCenter().stopMonitoring()
    kho.ghi(nil, Khoa.lichDangKy)
  }
}

public final class UyQuyenThat: HeThongUyQuyen {
  let kho: KhoGiaTri
  public init(kho: KhoGiaTri = KhoUserDefaults()) { self.kho = kho }
  public var trangThai: String {
    switch AuthorizationCenter.shared.authorizationStatus {
    case .approved: return "approved"
    case .denied: return "denied"
    default: return "notDetermined"
    }
  }

  /// `conTrongGiaDinh` = máy dùng Apple ID của Con trong Chia sẻ trong gia đình ⇒ `.child` (Ba Mẹ duyệt bằng Apple ID của Ba Mẹ,
  /// gỡ app phải có Ba Mẹ). Không thì `.individual` (người dùng máy tự xác nhận bằng Face ID / mật mã).
  public func xin(conTrongGiaDinh: Bool) async throws {
    try await AuthorizationCenter.shared.requestAuthorization(for: conTrongGiaDinh ? .child : .individual)
    kho.luu(conTrongGiaDinh ? "child" : "individual", Khoa.kieuUyQuyen)   // #1360: nhịp báo máy chủ ⇒ «individual» thì cảnh báo Ba Mẹ
  }

  /// #1360: kiểu đã xin thành công gần nhất; nil = xin từ bản cũ (chưa ghi) ⇒ máy chủ không đoán.
  public var kieu: String? { kho.doc(String.self, Khoa.kieuUyQuyen) }

  public func thuHoi() async {
    await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
      AuthorizationCenter.shared.revokeAuthorization { _ in c.resume() }
    }
    kho.ghi(nil, Khoa.kieuUyQuyen)
  }
}

/// Dùng trong extension DeviceActivityMonitor (và app khi trở lại tiền cảnh): suy lại khiên từ kế hoạch đã lưu.
public enum ApLai {
  public static func lucNay(kho: KhoGiaTri = KhoUserDefaults(), now: Date = Date(), dungSai: TimeInterval = 0) {
    guard let kh = kho.doc(KeHoach.self, Khoa.keHoach) else {
      if kho.keHoachHong { KhienThat().goHet(); kho.ghi(nil, Khoa.keHoach); kho.ghi(nil, Khoa.khienDangAp) }   // không biết lúc nào mở ⇒ không giữ khiên
      return
    }
    let k = TinhKhien.lucNay(kh, now: now, dung: kho.doc(NhatKyDung.self, Khoa.nhatKyDung), moOfflineDen: DongBo.hanMoOffline(kho, now),
                             phien: kho.doc(PhienMay.self, Khoa.phienMay), dungSai: dungSai)
    KhienThat().ap(k)
    kho.luu(k, Khoa.khienDangAp)
    // app vừa gỡ ghép trong lúc extension đang tính (quenLanGhep xoá kế hoạch trước, gỡ khiên sau) ⇒ bỏ khiên vừa áp, kẻo không còn ai gỡ
    if kho.data(Khoa.keHoach) == nil { KhienThat().goHet(); kho.ghi(nil, Khoa.khienDangAp) }
  }

  /// Lịch sắp hết (warningTime) có thật sự dẫn tới khoá không: `phut` phút nữa khiên có bật lại? (thêm giờ hết nhưng phiên điểm còn ⇒ không nhắc)
  public static func seKhoaSau(_ phut: Int, kho: KhoGiaTri = KhoUserDefaults(), now: Date = Date()) -> Bool {
    guard let kh = kho.doc(KeHoach.self, Khoa.keHoach) else { return false }
    let sau = now.addingTimeInterval(Double(phut) * 60)
    let off = kho.doc(MoTamOffline.self, Khoa.moTamOffline)?.hanMo(now)
    return TinhKhien.lucNay(kh, now: sau, dung: kho.doc(NhatKyDung.self, Khoa.nhatKyDung), moOfflineDen: off,
                            phien: kho.doc(PhienMay.self, Khoa.phienMay)).muc != .khong
  }

  public static func ghiSuKien(_ ten: String, kho: KhoGiaTri = KhoUserDefaults(), now: Date = Date()) {
    guard let kh = kho.doc(KeHoach.self, Khoa.keHoach) else { return }
    // Ba Mẹ đang dùng / chưa bé nào vào: không tính giờ con · «Mở hết»: không đếm
    if let p = kho.doc(PhienMay.self, Khoa.phienMay), p.loai != .con { return }
    if kh.moHet { return }
    // đang mở bằng mã offline Ba Mẹ đọc ⇒ phút này không trừ sao (gửi `phutBoiMa`)
    let boiMa = DongBo.hanMoOffline(kho, now) != nil
    kho.luu(TinhKhien.ghiSuKien(ten, cu: kho.doc(NhatKyDung.self, Khoa.nhatKyDung), kh: kh, now: now, boiMa: boiMa), Khoa.nhatKyDung)
  }
}
