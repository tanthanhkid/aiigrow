// Cấu hình + token máy ở DuongDan.cauHinh (root, 0600) — kèm Policy cuối để chạy khi mất mạng (agent-win ConfigStore.cs, thay DPAPI bằng quyền tệp).
// Ghi nguyên khối: tệp tạm cùng thư mục (0600) rồi rename — mất điện giữa chừng không để lại tệp nửa vời.
import Foundation

public struct CauHinhMay: Codable, Equatable {
  public var mayChu: String = ApiClient.mayChuMacDinh
  public var deviceId: String = ""
  /// Token thiết bị (Bearer). Rỗng = chưa ghép.
  public var token: String = ""
  public var tenCon: String = ""
  /// Tên ngắn tài khoản macOS của Con.
  public var taiKhoanCon: String = ""
  public var uidCon: UInt32?
  /// Chế độ cục bộ khi Ba Mẹ chưa chọn trên app (mặc định GIÁM SÁT — như agent-win).
  public var cheDo: String = CheDoAgent.giamSat
  public var policyCuoi: Policy?
  public var policyLuc: Date?
  /// Giây Con dùng máy kể từ lần đồng bộ được policyCuoi — lưu để daemon khởi động lại vẫn trừ đúng giờ còn lại khi mất mạng.
  public var daDungGiayTuSync: Double = 0
  /// Giây app «Tính phút» ở tiền cảnh kể từ lần đồng bộ được — đếm lùi sao tại chỗ (1 sao = 1 phút), cả lúc mất mạng (SaoPhut.swift).
  public var quyGiayTuSync: Double = 0
  /// Giây «Tính phút» lúc máy mở bằng mã offline kể từ lần đồng bộ được — gửi `phutBoiMa` (máy chủ không trừ sao phần này).
  public var boiMaGiayTuSync: Double = 0
  /// Bé của sổ sao trong policyCuoi (máy dùng chung): đổi bé ⇒ bộ đếm sao cục bộ không áp sang bé khác tới lần đồng bộ kế.
  public var saoCuaBe: String?
  /// Lời xin vay sao lưu lúc mất mạng — có mạng daemon tự gửi (màn «Đã lưu lời xin vay sao»).
  public var xinVayCho: [XinVayCho] = []
  /// Phút dùng theo app đã đếm (giữ ~3 ngày) — gửi TỔNG mỗi lần đồng bộ (máy chủ ghi greatest).
  public var demPhut: [String: Double] = [:]
  /// Tài khoản đã bị hạ khỏi nhóm admin lúc ghép (để trả lại khi gỡ).
  public var daHaQuyen: [String] = []
  public var lienLacCuoi: Date?
  /// Mốc đầu tiên máy chủ từ chối token liên tục (MoCoi.swift) — nil khi đồng bộ được.
  public var tuChoiTu: Date?
  /// Lần máy chủ từ chối token gần nhất.
  public var tuChoiCuoi: Date?
  /// Giây máy CHẠY (đồng hồ đơn điệu) kể từ lần đồng bộ được cuối — cùng lienLacCuoi quyết «mất liên lạc lâu» (MoCoi.swift).
  public var matLienLacChayGiay: Double = 0
  /// Danh sách app thật (DanhSachApp.swift): bam lần gửi được gần nhất + yeuCau «Làm mới» đã xử lý.
  public var bamAppDaGui: String?
  public var yeuCauAppDaXuLy: String?
  /// Phút chơi bằng sao lúc MẤT MẠNG chờ gửi bù (phien/bu) — lưu đĩa, gửi trước lần dong-bo kế tiếp có mạng.
  public var phienBu: PhienBu?
  /// Mở tạm bằng mã offline của Ba Mẹ (MaOffline.swift) — giữ qua khởi động lại daemon.
  public var moTamOffline: MoTamOffline?
  /// Sự kiện chờ gửi (NhatKyMay.swift) — lưu đĩa, xoá khi máy chủ nhận.
  public var hangDoiSuKien: [SuKienMay] = []
  /// L13 (06/11): «Ai đang dùng máy?» lần lấy được gần nhất (kèm vân PIN để kiểm PIN lúc mất mạng — KHÔNG gửi tray).
  public var hoSoMay: HoSoMay?
  /// Ai đang dùng máy (máy chủ + ghi đè cục bộ lúc mất mạng) — PinBe.swift.
  public var phienMay: PhienMay?
  /// Đếm sai PIN tại máy (chỉ dùng lúc mất mạng; có mạng máy chủ đếm).
  public var saiPin: BoDemSaiPin?
  /// #337: luật mất mạng theo từng bé của máy dùng chung (GoiOffline.swift) — đổi bé lúc mất mạng thì nạp đúng gói bé đó.
  public var goiOffline: [String: GoiOfflineBe]?
  /// #1007: `tuDangXuat` của lượt dong-bo được gần nhất (nil = chưa đồng bộ lần nào ⇒ không áp tự đăng xuất).
  public var tuDangXuat: TuDangXuatCauHinh?
  /// #1136: `hoiNhiemVu` dong-bo cuối theo bé (khoá = id bé; "" = máy riêng / máy chủ chưa có PIN theo bé) — mất mạng vẫn biết có hỏi không.
  public var hoiNhiemVu: [String: Bool]?
  /// #1136: câu trả lời «nhiệm vụ khi mở máy» chờ gửi (mất mạng) — gửi sau lần đồng bộ được kế tiếp.
  public var traLoiNhiemVuCho: [TraLoiNhiemVu] = []

  public init() {}
  public var daGhep: Bool { !token.isEmpty }

  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    func g<T: Decodable>(_ k: CodingKeys, _ m: T) -> T { ((try? c.decodeIfPresent(T.self, forKey: k)) ?? nil) ?? m }
    mayChu = g(.mayChu, ApiClient.mayChuMacDinh); deviceId = g(.deviceId, ""); token = g(.token, ""); tenCon = g(.tenCon, "")
    taiKhoanCon = g(.taiKhoanCon, ""); uidCon = (try? c.decodeIfPresent(UInt32.self, forKey: .uidCon)) ?? nil
    cheDo = CheDoAgent.chuan(g(.cheDo, "")) ?? CheDoAgent.giamSat
    policyCuoi = (try? c.decodeIfPresent(Policy.self, forKey: .policyCuoi)) ?? nil
    policyLuc = (try? c.decodeIfPresent(Date.self, forKey: .policyLuc)) ?? nil
    daDungGiayTuSync = g(.daDungGiayTuSync, 0); quyGiayTuSync = g(.quyGiayTuSync, 0); boiMaGiayTuSync = g(.boiMaGiayTuSync, 0); saoCuaBe = (try? c.decodeIfPresent(String.self, forKey: .saoCuaBe)) ?? nil; xinVayCho = g(.xinVayCho, []); demPhut = g(.demPhut, [:]); daHaQuyen = g(.daHaQuyen, [])
    lienLacCuoi = (try? c.decodeIfPresent(Date.self, forKey: .lienLacCuoi)) ?? nil
    tuChoiTu = (try? c.decodeIfPresent(Date.self, forKey: .tuChoiTu)) ?? nil
    tuChoiCuoi = (try? c.decodeIfPresent(Date.self, forKey: .tuChoiCuoi)) ?? nil
    matLienLacChayGiay = g(.matLienLacChayGiay, 0)
    bamAppDaGui = (try? c.decodeIfPresent(String.self, forKey: .bamAppDaGui)) ?? nil
    yeuCauAppDaXuLy = (try? c.decodeIfPresent(String.self, forKey: .yeuCauAppDaXuLy)) ?? nil
    moTamOffline = (try? c.decodeIfPresent(MoTamOffline.self, forKey: .moTamOffline)) ?? nil
    hangDoiSuKien = g(.hangDoiSuKien, [])
    phienBu = (try? c.decodeIfPresent(PhienBu.self, forKey: .phienBu)) ?? nil
    hoSoMay = (try? c.decodeIfPresent(HoSoMay.self, forKey: .hoSoMay)) ?? nil
    phienMay = (try? c.decodeIfPresent(PhienMay.self, forKey: .phienMay)) ?? nil
    saiPin = (try? c.decodeIfPresent(BoDemSaiPin.self, forKey: .saiPin)) ?? nil
    goiOffline = (try? c.decodeIfPresent([String: GoiOfflineBe].self, forKey: .goiOffline)) ?? nil
    tuDangXuat = (try? c.decodeIfPresent(TuDangXuatCauHinh.self, forKey: .tuDangXuat)) ?? nil
    hoiNhiemVu = (try? c.decodeIfPresent([String: Bool].self, forKey: .hoiNhiemVu)) ?? nil
    traLoiNhiemVuCho = g(.traLoiNhiemVuCho, [])
  }
}

/// Phiên chơi đang đếm bù khi mất mạng (agent-win PhienOffline): `ma` một lần ⇒ gửi lại không trừ đôi.
public struct PhienBu: Codable, Equatable {
  public var ma: String
  public var id: String
  public var muc: String
  public var giay: Double
  public var batDau: Date
  public var ketThuc: Date
  /// Phần của `giay` rơi vào lúc máy mở bằng mã offline (sổ sao 15/11) — gửi thành lượt bù riêng `{boiMa: true}` (máy chủ không trừ sao phần đó).
  public var giayBoiMa: Double?
  /// #337: bé đã chơi phiên này (máy dùng chung) — gửi `con` để máy chủ ghi đúng bé khi không thấy phiên `id` (mở lúc mất mạng). nil = không biết.
  public var con: String?
  public init(ma: String = UUID().uuidString, id: String, muc: String, giay: Double = 0, batDau: Date, ketThuc: Date, giayBoiMa: Double? = nil, con: String? = nil) {
    self.ma = ma; self.id = id; self.muc = muc; self.giay = giay; self.batDau = batDau; self.ketThuc = ketThuc; self.giayBoiMa = giayBoiMa; self.con = con
  }
  private func mot(_ m: String, _ g: Double) -> [String: Any] {
    var t: [String: Any] = ["ma": m, "id": id, "muc": muc, "phut": (g / 60 * 100).rounded() / 100, "batDau": NgayGio.viet(batDau), "ketThuc": NgayGio.viet(ketThuc)]
    if let con, !con.isEmpty { t["con"] = con }
    return t
  }
  /// Lượt thường (phần không mở bằng mã).
  public var than: [String: Any] { mot(ma, max(0, giay - (giayBoiMa ?? 0))) }
  /// Các lượt gửi: phần thường + phần mở bằng mã (`boiMa: true`, mã riêng ⇒ gửi lại không trừ đôi). Phần < 1 giây bỏ.
  public var thanDs: [[String: Any]] {
    let bm = min(giay, max(0, giayBoiMa ?? 0))
    var ds: [[String: Any]] = []
    if giay - bm >= 1 { ds.append(than) }
    if bm >= 1 { var t = mot(ma + "-bm", bm); t["boiMa"] = true; ds.append(t) }
    return ds
  }
}

/// Lời xin vay sao lưu lúc mất mạng (id tạm «cho-…»), gửi khi có mạng.
public struct XinVayCho: Codable, Equatable {
  public var id: String
  public var soSao: Int
  public var mucDich: String?
  public var quaId: String?
  public var loiNhan: String?
  public var luc: Date
  public init(id: String = "cho-" + UUID().uuidString, soSao: Int, mucDich: String?, quaId: String?, loiNhan: String?, luc: Date) {
    self.id = id; self.soSao = soSao; self.mucDich = mucDich; self.quaId = quaId; self.loiNhan = loiNhan; self.luc = luc
  }
}

public final class ConfigStore {
  public let duongDan: String
  private let khoa = NSRecursiveLock()   // sua() giữ khoá suốt đọc – sửa – ghi, gọi lại doc()/ghi()

  /// #1105 (đồng bộ agent-win): nơi ghi lỗi đọc cấu hình (daemon gắn vào heThong.ghiLog ⇒ log gửi máy chủ). nil = không ghi.
  public static var baoLoi: ((String) -> Void)?
  /// Lỗi đã báo theo đường dẫn — chỉ báo khi đổi (doc() chạy mỗi vài giây).
  private static var loiDaBao: [String: String] = [:]
  private static let khoaLoi = NSLock()

  /// `duongDan` đổi được để test / chạy thử (--cau-hinh).
  public init(duongDan: String = DuongDan.cauHinh) { self.duongDan = duongDan }

  /// Bản dự phòng: luôn là bản ghi tốt gần nhất (ghi sau tệp chính, cùng nội dung).
  public var duongDanDuPhong: String { duongDan + ".bak" }

  /// Tệp cấu hình CÓ mà cả tệp chính lẫn bản dự phòng đều không đọc được ⇒ máy cần ghép lại.
  public var hong: Bool {
    guard FileManager.default.fileExists(atPath: duongDan) else { return false }
    let (c, _, hongNd) = docTep(duongDan)
    guard c == nil && hongNd else { return false }
    guard FileManager.default.fileExists(atPath: duongDanDuPhong) else { return true }
    let (b, _, bHongNd) = docTep(duongDanDuPhong)
    return b == nil && bHongNd
  }

  /// nil nếu chưa có, hoặc tệp chính hỏng mà bản dự phòng cũng hỏng (daemon coi như chưa ghép, có ghi lỗi).
  /// Tệp chính hỏng (tắt máy ngang, JSON cụt, toàn byte 0) mà bản dự phòng tốt ⇒ khôi phục tệp chính từ bản dự phòng.
  public func doc() -> CauHinhMay? {
    khoa.lock(); defer { khoa.unlock() }
    guard FileManager.default.fileExists(atPath: duongDan) else { baoTrangThai(nil); return nil }
    let (c, loi, hongNoiDung) = docTep(duongDan)
    if let c { baoTrangThai(nil); return c }
    if !hongNoiDung {
      // chỉ chưa đọc được lúc này (quyền, bận) — không chép bản dự phòng (có thể cũ hơn) đè tệp chính
      baoTrangThai("Lỗi: chưa đọc được cấu hình \(duongDan) (\(loi ?? "?")).")
      return nil
    }
    let (bak, loiBak, bakHongNd) = FileManager.default.fileExists(atPath: duongDanDuPhong) ? docTep(duongDanDuPhong) : (nil, "không có bản dự phòng", true)
    if let bak, let d = try? Data(contentsOf: URL(fileURLWithPath: duongDanDuPhong)) {
      let khoiPhuc = (try? GhiTep.nguyenKhoi(d, vao: duongDan, quyen: 0o600)) != nil
        ? "đã khôi phục tệp chính từ bản dự phòng" : "dùng bản dự phòng, chưa ghi lại được tệp chính"
      baoTrangThai("Lỗi cấu hình \(duongDan) hỏng (\(loi ?? "?")) — \(khoiPhuc).")
      return bak
    }
    if !bakHongNd {   // bản dự phòng chỉ chưa đọc được lúc này ⇒ chưa kết luận, lần sau thử lại
      baoTrangThai("Lỗi cấu hình \(duongDan) hỏng (\(loi ?? "?")), chưa đọc được bản dự phòng (\(loiBak ?? "?")) — sẽ thử lại.")
      return nil
    }
    baoTrangThai("Lỗi cấu hình \(duongDan) hỏng (\(loi ?? "?")), bản dự phòng cũng không dùng được (\(loiBak ?? "?")) — máy cần ghép lại.")
    return nil
  }

  /// → (cấu hình, lý do lỗi, true = nội dung hỏng / false = chưa đọc được tệp: quyền, bận…).
  private func docTep(_ tep: String) -> (CauHinhMay?, String?, Bool) {
    let d: Data
    do { d = try Data(contentsOf: URL(fileURLWithPath: tep)) } catch { return (nil, "không đọc được tệp: \((error as NSError).code)", false) }
    if d.isEmpty { return (nil, "tệp rỗng", true) }
    if d.allSatisfy({ $0 == 0 }) { return (nil, "tệp \(d.count) byte toàn số 0, thường do tắt máy ngang lúc đang ghi", true) }
    do { return (try NgayGio.decoder.decode(CauHinhMay.self, from: d), nil, false) } catch { return (nil, "JSON lỗi", true) }
  }

  fileprivate func baoTrangThai(_ loi: String?) {
    ConfigStore.khoaLoi.lock()
    let cu = ConfigStore.loiDaBao[duongDan]
    ConfigStore.loiDaBao[duongDan] = loi
    ConfigStore.khoaLoi.unlock()
    if let loi, loi != cu { ConfigStore.baoLoi?(loi) }
  }

  public func ghi(_ c: CauHinhMay) throws {
    khoa.lock(); defer { khoa.unlock() }
    let d = try NgayGio.encoder.encode(c)
    try GhiTep.nguyenKhoi(d, vao: duongDan, quyen: 0o600)
    let bak = ConfigStore(duongDan: duongDanDuPhong)   // chỉ dùng khoá báo lỗi theo đường dẫn (ghi mỗi 5 giây — chỉ báo khi đổi)
    do { try GhiTep.nguyenKhoi(d, vao: duongDanDuPhong, quyen: 0o600); bak.baoTrangThai(nil) }
    catch { bak.baoTrangThai("Lỗi: không ghi được bản dự phòng \(duongDanDuPhong) (\(error))") }
  }

  /// Đọc – sửa – ghi. Tệp CÓ mà không đọc được (cả bản dự phòng) ⇒ ném lỗi, KHÔNG ghi cấu hình rỗng đè lên (mất dấu «cần ghép lại»);
  /// riêng lúc ghép máy truyền `ghiDeKhiHong: true`.
  @discardableResult
  public func sua(ghiDeKhiHong: Bool = false, _ f: (inout CauHinhMay) -> Void) throws -> CauHinhMay {
    khoa.lock(); defer { khoa.unlock() }
    var c: CauHinhMay
    if let d = doc() { c = d }
    else if !ghiDeKhiHong && FileManager.default.fileExists(atPath: duongDan) { throw LoiApi(chu: "Chưa đọc được cấu hình \(duongDan) — không ghi đè") }
    else { c = CauHinhMay() }
    f(&c)
    try ghi(c)
    return c
  }
}

public enum GhiTep {
  /// Ghi nguyên khối: tệp tạm cùng thư mục với quyền `quyen` ngay từ lúc tạo, fsync, rồi rename đè tệp chính.
  public static func nguyenKhoi(_ d: Data, vao duongDan: String, quyen: mode_t) throws {
    let thuMuc = (duongDan as NSString).deletingLastPathComponent
    try FileManager.default.createDirectory(atPath: thuMuc, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o755])
    let tam = duongDan + ".\(UUID().uuidString).tmp"
    let fd = open(tam, O_WRONLY | O_CREAT | O_EXCL, quyen)
    guard fd >= 0 else { throw LoiApi(chu: "Không tạo được \(tam): \(String(cString: strerror(errno)))") }
    var ok = true
    d.withUnsafeBytes { b in
      var da = 0
      while da < b.count {
        let n = write(fd, b.baseAddress! + da, b.count - da)
        if n <= 0 { ok = false; break }
        da += n
      }
    }
    fchmod(fd, quyen)               // umask không được nới quyền
    if fcntl(fd, F_FULLFSYNC) != 0 { fsync(fd) }   // #1105: fsync trên macOS không xả bộ đệm ổ — mất điện vẫn mất dữ liệu
    close(fd)
    guard ok, rename(tam, duongDan) == 0 else {
      unlink(tam)
      throw LoiApi(chu: "Không ghi được \(duongDan)")
    }
  }
}
