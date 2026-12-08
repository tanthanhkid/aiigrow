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
    let rongThanhNil = { (x: Set<ApplicationToken>) in x.isEmpty ? nil : x }
    // 15/11 «Theo danh sách» (danh sách trắng): app / web ngoài danh sách không mở. Danh sách = app Ba Mẹ chọn «Tính phút» (Giải trí) +
    // «Không tính phút» (Học); hết sao ⇒ chỉ còn «Không tính phút». Apple chỉ cho trừ app lẻ khỏi `.all(except:)` ⇒ Ba Mẹ chọn TỪNG app
    // (chọn cả nhóm danh mục thì nhóm đó vẫn bị khiên khi theo danh sách).
    if k.danhSach == true, k.muc != .moiApp {
      let duoc = k.muc == .giaiTri ? hoc : nil
      let apps = duoc?.applicationTokens ?? hoc.applicationTokens.union(gt.applicationTokens)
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
  public init(chon: LuaChonApp = LuaChonApp()) { self.chon = chon }

  static func gio(_ phut: Int, thu: Int?) -> DateComponents {
    var c = DateComponents(hour: min(phut, 1439) / 60, minute: min(phut, 1439) % 60)
    if phut >= 1439 { c.second = 59 }
    c.weekday = thu
    return c
  }

  public func theoDoi(_ lich: [MucLich]) throws {
    let center = DeviceActivityCenter()
    center.stopMonitoring()
    let gt = chon.doc(.giaiTri)
    let coGiaiTri = !(gt.applicationTokens.isEmpty && gt.categoryTokens.isEmpty && gt.webDomainTokens.isEmpty)
    var loiDau: Error?
    for m in lich {
      let lich: DeviceActivitySchedule
      if m.lap {
        lich = DeviceActivitySchedule(intervalStart: Self.gio(m.batDau, thu: m.thu), intervalEnd: Self.gio(m.ketThuc, thu: m.thu), repeats: true)
      } else {
        guard let a = m.batDauLuc, let b = m.ketThucLuc else { continue }
        let cal = Calendar.current, k: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
        lich = DeviceActivitySchedule(intervalStart: cal.dateComponents(k, from: a), intervalEnd: cal.dateComponents(k, from: b), repeats: false,
                                      warningTime: m.nhacTruocPhut.map { DateComponents(minute: $0) })
      }
      var ev: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
      if coGiaiTri {
        for s in m.suKien {
          ev[.init(s.ten)] = DeviceActivityEvent(applications: gt.applicationTokens, categories: gt.categoryTokens,
                                                 webDomains: gt.webDomainTokens, threshold: DateComponents(minute: s.phut))
        }
      }
      do { try center.startMonitoring(DeviceActivityName(m.ten), during: lich, events: ev) } catch { loiDau = loiDau ?? error }
    }
    if let loiDau { throw loiDau }
  }

  public func dungHet() { DeviceActivityCenter().stopMonitoring() }
}

public final class UyQuyenThat: HeThongUyQuyen {
  public init() {}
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
  }

  public func thuHoi() async {
    await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
      AuthorizationCenter.shared.revokeAuthorization { _ in c.resume() }
    }
  }
}

/// Dùng trong extension DeviceActivityMonitor (và app khi trở lại tiền cảnh): suy lại khiên từ kế hoạch đã lưu.
public enum ApLai {
  public static func lucNay(kho: KhoGiaTri = KhoUserDefaults(), now: Date = Date(), dungSai: TimeInterval = 0) {
    guard let kh = kho.doc(KeHoach.self, Khoa.keHoach) else { return }
    let k = TinhKhien.lucNay(kh, now: now, dung: kho.doc(NhatKyDung.self, Khoa.nhatKyDung), moOfflineDen: DongBo.hanMoOffline(kho, now),
                             phien: kho.doc(PhienMay.self, Khoa.phienMay), dungSai: dungSai)
    KhienThat().ap(k)
    kho.luu(k, Khoa.khienDangAp)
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
