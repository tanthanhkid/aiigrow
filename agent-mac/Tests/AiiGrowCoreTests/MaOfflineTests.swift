// Mã mở offline (MaOffline.swift) — cùng số với máy chủ (server/lib/ma-offline.ts), luật khoá dò, kết thúc khi có mạng; Hôm nay theo app; nhịp «đang chơi».
import XCTest
@testable import AiiGrowCore

final class MaOfflineTests: XCTestCase {
  let biMat = "bi-mat-thu_ABC"
  let t0 = Date(timeIntervalSince1970: 1_760_000_000)

  func testCungSoVoiMayChu() {
    // số lấy từ server/lib/ma-offline.ts › maOffline(…) (node) — đổi thuật toán bên nào cũng phải đổi bên kia
    XCTAssertEqual(MaOffline.ma(biMat, luc: t0), "957503")
    XCTAssertEqual(MaOffline.ma(biMat, luc: t0.addingTimeInterval(300)), "028621")
    XCTAssertTrue(MaOffline.kiem(biMat, "957 503", luc: t0.addingTimeInterval(300)), "dung sai ±1 bước, bỏ ký tự không phải số")
    XCTAssertFalse(MaOffline.kiem(biMat, "957503", luc: t0.addingTimeInterval(900)))
    XCTAssertFalse(MaOffline.kiem(nil, "957503", luc: t0)); XCTAssertFalse(MaOffline.kiem(biMat, "95750", luc: t0))
  }

  func testDungMaMotLuotKhoaDoKhongMoMay() {
    // #1094: mã Ba Mẹ lúc mất mạng chỉ để đăng xuất — đúng thì ghi đã dùng, KHÔNG mở máy theo số phút trong mã
    var st = MoTamOffline()
    XCTAssertEqual(st.dungMa(biMat: nil, ma: "1", now: t0), .chuaCoBiMat)
    XCTAssertEqual(st.dungMa(biMat: biMat, ma: "957503", now: t0), .daMo)
    XCTAssertNil(st.moDen, "không mở tạm"); XCTAssertFalse(st.dangMo(t0.addingTimeInterval(60)))
    XCTAssertEqual(st.dungMa(biMat: biMat, ma: "957503", now: t0.addingTimeInterval(10)), .daDung, "mỗi mã một lượt")
    for p in [30, 15] {                                   // mọi biến thể 60 / 30 / 15 vẫn nhận
      var v = MoTamOffline()
      XCTAssertEqual(v.dungMa(biMat: biMat, ma: MaOffline.ma(biMat, phut: p, luc: t0), now: t0), .daMo)
      XCTAssertNil(v.moDen)
    }
    var dò = MoTamOffline()
    for i in 0..<5 { XCTAssertEqual(dò.dungMa(biMat: biMat, ma: String(format: "%06d", i), now: t0), .sai) }
    XCTAssertEqual(dò.dungMa(biMat: biMat, ma: "957503", now: t0.addingTimeInterval(1)), .choThuLai, "sai 5 lần ⇒ chờ, kể cả mã đúng")
    XCTAssertEqual(dò.dungMa(biMat: biMat, ma: MaOffline.ma(biMat, luc: t0.addingTimeInterval(601)), now: t0.addingTimeInterval(601)), .daMo)
    // lượt mở tạm của bản cũ còn lưu: tự hết hạn, lùi đồng hồ không kéo dài được
    var cu = MoTamOffline(); cu.moTu = t0; cu.moDen = t0.addingTimeInterval(3600)
    XCTAssertTrue(cu.dangMo(t0.addingTimeInterval(59 * 60))); XCTAssertFalse(cu.dangMo(t0.addingTimeInterval(61 * 60)))
    XCTAssertFalse(cu.dangMo(t0.addingTimeInterval(-3600)))
    XCTAssertTrue(MoTamOffline.moDuocKhoa("het_gio")); XCTAssertFalse(MoTamOffline.moDuocKhoa(nil))
    let hl = PolicyHieuLuc(khoa: true, lyDoKhoa: "khoa", conPhut: nil, moDen: nil, chiAppHoc: true)
    let mo = MoTamOffline.apDung(hl, dangMo: true)
    XCTAssertFalse(mo.khoa); XCTAssertFalse(mo.chiAppHoc)
    XCTAssertEqual(MoTamOffline.apDung(hl, dangMo: false), hl)
  }

  func testDangChoiTheoTienCanh() {
    XCTAssertTrue(ChoiBangDiem.dangChoi(tienCanh: nil, playApp: "com.roblox.roblox", playWeb: false), "chưa kiểm được ⇒ tính")
    XCTAssertTrue(ChoiBangDiem.dangChoi(tienCanh: "com.Roblox.Roblox", playApp: "com.roblox.roblox", playWeb: false))
    XCTAssertTrue(ChoiBangDiem.dangChoi(tienCanh: "com.roblox.roblox.player", playApp: "com.roblox.roblox", playWeb: false))
    XCTAssertFalse(ChoiBangDiem.dangChoi(tienCanh: "com.apple.iwork.pages", playApp: "com.roblox.roblox", playWeb: false))
    XCTAssertTrue(ChoiBangDiem.dangChoi(tienCanh: "com.google.Chrome", playApp: nil, playWeb: true))
    XCTAssertFalse(ChoiBangDiem.dangChoi(tienCanh: "com.apple.iwork.pages", playApp: nil, playWeb: true))
  }

  // MARK: daemon

  private func dung(_ fake: HeThongGia, _ dh: DongHoGia, _ thuMuc: String, policy: String) throws -> (BoMay, ConfigStore) {
    let kho = ConfigStore(duongDan: thuMuc + "/config.json")
    let pol = try PolicyParser.parse(policy)
    try kho.sua { $0.token = "t"; $0.deviceId = "d"; $0.uidCon = 501; $0.taiKhoanCon = "be"; $0.policyCuoi = pol; $0.policyLuc = dh.thuc }
    fake.uidTheoTen = ["be": 501]
    fake.phien = PhienConsole(uid: 501, manKhoa: false)
    let api = ApiClient(mayChu: "https://aiigrow.aiilab.vn", token: "t", session: HttpMock.session())
    let b = BoMay(api: api, heThong: fake, kho: kho,
                  tuyChon: TuyChonBoMay(duongDanHosts: thuMuc + "/hosts", thuMucChinhSach: thuMuc + "/Managed", tienCanhDongBo: true, tuCapNhat: false),
                  dongHo: { dh.thuc }, donDieu: { dh.donDieu })
    return (b, kho)
  }

  func testMaOfflineKhongConMoTam() async throws {
    // #1094: màn khoá mất mạng không còn ô «Mở bằng mã» — mã (kể cả qua lệnh cũ maOffline) chỉ đăng xuất phiên Con, máy vẫn khoá
    let thuMuc = NSTemporaryDirectory() + "aiigrow-mo-\(UUID().uuidString)"
    try FileManager.default.createDirectory(atPath: thuMuc, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(atPath: thuMuc) }
    let fake = HeThongGia(), dh = DongHoGia()
    dh.thuc = t0
    let pj = #"{"mode":"khoa","locked":true,"lockReason":"khoa","maOfflineBiMat":"bi-mat-thu_ABC"}"#
    let (b, kho) = try dung(fake, dh, thuMuc, policy: pj)
    HttpMock.dat { _, _ in nil }                     // mất mạng
    await b.vongDongBo()
    guard case .trangThai(let t1) = await b.xuLyIPC(.trangThai, uidGoi: 501) else { return XCTFail() }
    XCTAssertEqual(t1.cheDo, .khoa); XCTAssertNotEqual(t1.nhapMaOffline, true); XCTAssertNotNil(t1.demNguocGiay)
    let ap = await b.vongAp(); XCTAssertNotEqual(ap.demNguocGiay, 300, "không nới đếm ngược để chờ mã")
    if case .duoc = QuyenIPC.kiem(.maOffline(ma: "1"), uidGoi: 502, uidCon: 501, daGhep: true, laAdmin: { _ in true }) { XCTFail("chỉ uid Con") }
    // ghi đĩa lỗi (thư mục chỉ đọc): mã đúng KHÔNG đăng xuất và chưa tính là đã dùng — gõ lại được khi lưu được
    chmod(thuMuc, 0o500)
    let loiLuu = await b.xuLyIPC(.maOffline(ma: "957503"), uidGoi: 501)
    chmod(thuMuc, 0o700)
    guard case .loi(let maLoi, _) = loiLuu else { return XCTFail("\(loiLuu)") }
    XCTAssertEqual(maLoi, "luu_loi")
    let dung = await b.xuLyIPC(.maOffline(ma: "957503"), uidGoi: 501)
    XCTAssertEqual(dung, .thongBao(chu: BoMay.cauDaDangXuat), "gõ lại đúng mã sau lần lưu lỗi vẫn nhận")
    XCTAssertNil(kho.doc()?.moTamOffline?.moDen, "không mở tạm")
    XCTAssertEqual(kho.doc()?.moTamOffline?.maCuoi, "957503", "mã đã dùng lưu đĩa")
    guard case .trangThai(let t2) = await b.xuLyIPC(.trangThai, uidGoi: 501) else { return XCTFail() }
    XCTAssertEqual(t2.cheDo, .khoa); XCTAssertNil(t2.moOfflineDen)
  }

  func testHomNayTheoAppChiHomNayVaNhieuTruoc() async throws {
    let thuMuc = NSTemporaryDirectory() + "aiigrow-hn-\(UUID().uuidString)"
    try FileManager.default.createDirectory(atPath: thuMuc, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(atPath: thuMuc) }
    let fake = HeThongGia(), dh = DongHoGia()
    let (b, kho) = try dung(fake, dh, thuMuc, policy: #"{"mode":"tu_do"}"#)
    let hn = DemPhut.ngay(dh.thuc)
    try kho.sua { $0.demPhut = [hn + "|com.a": 600, hn + "|com.b": 1800, hn + "|" + DemPhut.khongRo: 900, hn + "|com.c": 30, "2000-01-01|com.z": 9000] }
    let b2 = BoMay(api: ApiClient(mayChu: "https://x", token: "t", session: HttpMock.session()), heThong: fake, kho: kho,
                   tuyChon: TuyChonBoMay(duongDanHosts: thuMuc + "/hosts", thuMucChinhSach: thuMuc + "/Managed", tuCapNhat: false),
                   dongHo: { dh.thuc }, donDieu: { dh.donDieu })
    _ = b
    guard case .trangThai(let t) = await b2.xuLyIPC(.trangThai, uidGoi: 501) else { return XCTFail() }
    XCTAssertEqual(t.homNayTheoApp?.map(\.muc), ["com.b", "com.a"])
    XCTAssertEqual(t.homNayTheoApp?.first?.phut, 30)
  }
}
