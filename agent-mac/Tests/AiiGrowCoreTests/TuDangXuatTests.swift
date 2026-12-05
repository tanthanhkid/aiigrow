// #1007 (thuộc #1004): máy dùng chung tự đăng xuất bé — bộ đếm thuần, đọc cấu hình máy chủ, gửi lại lệnh, daemon nhận lệnh tray.
import XCTest
@testable import AiiGrowCore

final class TuDangXuatTests: XCTestCase {
  private let t0 = Date(timeIntervalSince1970: 1_800_000_000)

  // MARK: bộ đếm thuần

  func testHoiDungLucNTruMotPhutRoiDangXuat() {
    let b = BoDemTuDangXuat()
    // bé vào lúc t0, không thao tác gì (máy đếm idle từ trước đó rất lâu — chỉ tính từ lúc bé vào)
    XCTAssertEqual(b.buoc(now: t0, khongThaoTacGiay: 5000, apDung: true, beId: "c1", phut: 10, hoiGiay: 60).viec, .khongLam)
    XCTAssertEqual(b.buoc(now: t0 + 539, khongThaoTacGiay: 5539, apDung: true, beId: "c1", phut: 10, hoiGiay: 60).viec, .khongLam)
    let h = b.buoc(now: t0 + 540, khongThaoTacGiay: 5540, apDung: true, beId: "c1", phut: 10, hoiGiay: 60)
    XCTAssertEqual(h.viec, .hoi); XCTAssertEqual(h.conGiay, 60)
    XCTAssertEqual(TuDangXuatView.demNguoc(59), "Tự đăng xuất sau 0:59")
    XCTAssertEqual(b.buoc(now: t0 + 541, khongThaoTacGiay: 5541, apDung: true, beId: "c1", phut: 10, hoiGiay: 60).conGiay, 59)
    XCTAssertEqual(b.buoc(now: t0 + 600, khongThaoTacGiay: 5600, apDung: true, beId: "c1", phut: 10, hoiGiay: 60).viec, .dangXuat)
    XCTAssertEqual(b.buoc(now: t0 + 601, khongThaoTacGiay: 5601, apDung: true, beId: "c1", phut: 10, hoiGiay: 60).viec, .khongLam, "không báo lại")
  }

  func testGiuLaiThiDemLaiVaChamChuotDongHop() {
    let b = BoDemTuDangXuat()
    _ = b.buoc(now: t0, khongThaoTacGiay: 0, apDung: true, beId: "c1", phut: 5, hoiGiay: 60)
    XCTAssertEqual(b.buoc(now: t0 + 250, khongThaoTacGiay: 250, apDung: true, beId: "c1", phut: 5, hoiGiay: 60).viec, .hoi)
    b.giuLai(now: t0 + 255)                                  // «Con vẫn đang dùng»
    XCTAssertFalse(b.dangHoi)
    XCTAssertEqual(b.buoc(now: t0 + 300, khongThaoTacGiay: 300, apDung: true, beId: "c1", phut: 5, hoiGiay: 60).viec, .khongLam, "đếm lại từ lúc giữ")
    XCTAssertEqual(b.buoc(now: t0 + 255 + 240, khongThaoTacGiay: 600, apDung: true, beId: "c1", phut: 5, hoiGiay: 60).viec, .hoi)
    // bé chạm chuột ⇒ đóng hộp
    XCTAssertEqual(b.buoc(now: t0 + 500, khongThaoTacGiay: 1, apDung: true, beId: "c1", phut: 5, hoiGiay: 60).viec, .anHoi)
  }

  func testKhongApThiKhongDemVaDoiBeDemLai() {
    let b = BoDemTuDangXuat()
    XCTAssertEqual(b.buoc(now: t0 + 9999, khongThaoTacGiay: 9999, apDung: false, beId: "c1", phut: 10, hoiGiay: 60).viec, .khongLam)
    XCTAssertEqual(b.buoc(now: t0, khongThaoTacGiay: 9999, apDung: true, beId: nil, phut: 10, hoiGiay: 60).viec, .khongLam)
    _ = b.buoc(now: t0, khongThaoTacGiay: 0, apDung: true, beId: "c1", phut: 10, hoiGiay: 60)
    XCTAssertEqual(b.buoc(now: t0 + 560, khongThaoTacGiay: 560, apDung: true, beId: "c1", phut: 10, hoiGiay: 60).viec, .hoi)
    XCTAssertEqual(b.buoc(now: t0 + 561, khongThaoTacGiay: 561, apDung: true, beId: "c2", phut: 10, hoiGiay: 60).viec, .anHoi, "bé khác vào ⇒ đóng hộp bé trước, đếm lại")
    XCTAssertEqual(b.buoc(now: t0 + 600, khongThaoTacGiay: 600, apDung: true, beId: "c2", phut: 10, hoiGiay: 60).viec, .khongLam)
    // khoá màn / ngủ đã đăng xuất ⇒ không báo dangXuat nữa; lệnh không thành ⇒ mở lại đếm
    b.daRoi()
    XCTAssertEqual(b.buoc(now: t0 + 5000, khongThaoTacGiay: 5000, apDung: true, beId: "c2", phut: 10, hoiGiay: 60).viec, .khongLam)
    b.moLai(now: t0 + 5000)
    XCTAssertEqual(b.buoc(now: t0 + 5600, khongThaoTacGiay: 9000, apDung: true, beId: "c2", phut: 10, hoiGiay: 60).viec, .dangXuat)
  }

  // MARK: cấu hình máy chủ

  func testDocCauHinhVaMayChuCuMacDinhMuoi() throws {
    XCTAssertEqual(TuDangXuatCauHinh.doc([:]), .mayChuCu)
    XCTAssertEqual(TuDangXuatCauHinh.doc(["tuDangXuat": NSNull()]), TuDangXuatCauHinh(co: true))
    XCTAssertEqual(TuDangXuatCauHinh.doc(["tuDangXuat": ["phut": 15, "hoiTruocGiay": 60]]), TuDangXuatCauHinh(co: true, phut: 15, hoiTruocGiay: 60))
    XCTAssertEqual(TuDangXuatCauHinh.doc(["tuDangXuat": ["phut": true]]), TuDangXuatCauHinh(co: true), "bool không phải số")
    XCTAssertEqual(try ApiClient.tachDongBo(Data(#"{"windows":{"mode":"hoc"},"tuDangXuat":{"phut":5,"hoiTruocGiay":60}}"#.utf8)).tuDangXuat.phut, 5)
    XCTAssertEqual(try ApiClient.tachDongBo(Data(#"{"windows":{"mode":"hoc"}}"#.utf8)).tuDangXuat, .mayChuCu)

    XCTAssertEqual(TuDangXuatView.phutApDung(mayChung: true, .mayChuCu), 10, "máy chủ cũ ⇒ 10 phút")
    XCTAssertEqual(TuDangXuatView.phutApDung(mayChung: true, TuDangXuatCauHinh(co: true)), 0, "null ⇒ tắt")
    XCTAssertEqual(TuDangXuatView.phutApDung(mayChung: true, TuDangXuatCauHinh(co: true, phut: 0)), 0)
    XCTAssertEqual(TuDangXuatView.phutApDung(mayChung: true, TuDangXuatCauHinh(co: true, phut: 30)), 30)
    XCTAssertEqual(TuDangXuatView.phutApDung(mayChung: false, .mayChuCu), 0, "máy riêng không áp")
    XCTAssertEqual(TuDangXuatView.phutApDung(mayChung: true, nil), 0, "chưa đồng bộ lần nào")
    XCTAssertEqual(TuDangXuatView.hoiGiayApDung(phut: 10, nil), 60)
    XCTAssertEqual(TuDangXuatView.hoiGiayApDung(phut: 1, TuDangXuatCauHinh(co: true, phut: 1, hoiTruocGiay: 60)), 30)
  }

  func testApDungTheoTrangThaiTray() {
    var t = TrangThai(daGhep: true, laPhienCon: true, tenCon: "Bi", cheDo: .tuDo, lyDoKhoa: nil, conPhut: nil, moDen: nil, khoaDen: nil,
                      demNguocGiay: nil, yeuCauCho: [], duocDoiDiem: false, matMang: false, trangChan: [])
     t.nguoiDung = "con"; t.beId = "c1"; t.mayRieng = false; t.tuDangXuatPhut = 10
    XCTAssertTrue(TuDangXuatView.apDung(t))
    var r = t; r.mayRieng = true; XCTAssertFalse(TuDangXuatView.apDung(r))
    var bm = t; bm.nguoiDung = "ba_me"; XCTAssertFalse(TuDangXuatView.apDung(bm), "Ba Mẹ đang dùng máy không áp")
    var tat = t; tat.tuDangXuatPhut = 0; XCTAssertFalse(TuDangXuatView.apDung(tat))
    var cu = t; cu.tuDangXuatPhut = nil; XCTAssertFalse(TuDangXuatView.apDung(cu), "daemon cũ")
    XCTAssertFalse(TuDangXuatView.apDung(nil))
  }

  func testChoGuiGiuLyDoVaBoKhiBeQuayLai() {
    let c = ChoGuiTuDangXuat()
    c.loi(LyDoTuDangXuat.ngu, now: t0)
    XCTAssertNil(c.denHan(now: t0 + 5, apDung: true))
    XCTAssertEqual(c.denHan(now: t0 + 10, apDung: true), "ngu")
    c.loi(LyDoTuDangXuat.ngu, now: t0 + 10)
    XCTAssertNil(c.denHan(now: t0 + 29, apDung: true), "giãn gấp đôi")
    XCTAssertEqual(c.denHan(now: t0 + 30, apDung: true, khongThaoTacGiay: 100), "ngu")
    XCTAssertNil(c.denHan(now: t0 + 30, apDung: true, khongThaoTacGiay: 3), "bé thao tác sau sự việc ⇒ thôi gửi")
    XCTAssertNil(c.lyDo)
    c.loi(LyDoTuDangXuat.khoaMan, now: t0)
    XCTAssertNil(c.denHan(now: t0 + 100, apDung: false)); XCTAssertNil(c.lyDo)
  }

  // MARK: daemon

  private func dung(_ api: MayChuGia, _ kq: KetQuaDongBo, hoSo: String) throws -> (BoMay, ConfigStore, String, DongHoGia) {
    let tm = NSTemporaryDirectory() + "aiigrow-tdx-\(UUID().uuidString)"
    try FileManager.default.createDirectory(atPath: tm, withIntermediateDirectories: true)
    let fake = HeThongGia(), dh = DongHoGia()
    let kho = ConfigStore(duongDan: tm + "/config.json")
    try kho.sua { $0.token = "t"; $0.deviceId = "d"; $0.uidCon = 501; $0.taiKhoanCon = "be" }
    fake.uidTheoTen = ["be": 501]
    fake.phien = PhienConsole(uid: 501, manKhoa: false)
    api.dongBoTraVe = kq
    api.mayChungTra["GET ho-so"] = .success(Data(hoSo.utf8))
    api.mayChungTra["POST dang-xuat"] = .success(Data(#"{"ok":true}"#.utf8))
    let b = BoMay(api: api, heThong: fake, kho: kho,
                  tuyChon: TuyChonBoMay(duongDanHosts: tm + "/hosts", thuMucChinhSach: tm + "/Managed", tienCanhDongBo: true, tuCapNhat: false),
                  dongHo: { dh.thuc }, donDieu: { dh.donDieu })
    return (b, kho, tm, dh)
  }

  private let hoSoChung = #"{"con":[{"id":"c1","ten":"Bảo Anh","coPin":false},{"id":"c2","ten":"Bảo Minh","coPin":false}],"mayRieng":false}"#
  private let hoSoRieng = #"{"con":[{"id":"c1","ten":"Bảo Anh","coPin":false}],"mayRieng":true}"#

  private func trangThai(_ b: BoMay) async -> TrangThai? {
    if case let .trangThai(t) = await b.xuLyIPC(.trangThai, uidGoi: 501) { return t }
    return nil
  }

  private func kq(_ nd: NguoiDungMay, _ tdx: TuDangXuatCauHinh = .mayChuCu) -> KetQuaDongBo {
    var k = KetQuaDongBo.tu(policyMau(mode: "tu_do", now: t0), next: 600)
    k.nguoiDung = nd; k.tuDangXuat = tdx
    return k
  }

  func testDaemonMayChungMayChuCuDangXuatKemLyDo() async throws {
    let api = MayChuGia()
    let (b, kho, tm, _) = try dung(api, kq(.con(id: "c1", ten: "Bảo Anh")), hoSo: hoSoChung)
    defer { try? FileManager.default.removeItem(atPath: tm) }
    _ = await b.motVong()
    let t = await trangThai(b)
    XCTAssertEqual(t?.tuDangXuatPhut, 10, "máy chủ cũ (không có trường) ⇒ 10 phút")
    XCTAssertEqual(t?.tuDangXuatHoiGiay, 60)
    XCTAssertEqual(kho.doc()?.tuDangXuat, .mayChuCu, "nhớ qua khởi động lại")
    // bé khác ⇒ không đá ai
    let r0 = await b.xuLyIPC(.tuDangXuat(lyDo: LyDoTuDangXuat.khongDung, con: "c2"), uidGoi: 501)
    XCTAssertEqual(r0, .thongBao(chu: "khong_ap"))
    // lý do lạ ⇒ lỗi; tài khoản khác ⇒ từ chối
    if case .loi = await b.xuLyIPC(.tuDangXuat(lyDo: "abc", con: "c1"), uidGoi: 501) {} else { XCTFail() }
    if case .loi = await b.xuLyIPC(.tuDangXuat(lyDo: LyDoTuDangXuat.khoaMan, con: "c1"), uidGoi: 502) {} else { XCTFail("chỉ uid Con") }
    api.dongBoTraVe = kq(.chua)
    let r = await b.xuLyIPC(.tuDangXuat(lyDo: LyDoTuDangXuat.khoaMan, con: "c1"), uidGoi: 501)
    XCTAssertEqual(r, .ok(id: nil))
    let goi = api.lanMayChung.last { $0.0 == "POST dang-xuat" }
    XCTAssertEqual(goi?.1?["lyDo"] as? String, "khoa_man")
    let t2 = await trangThai(b)
    XCTAssertEqual(t2?.nguoiDung, "chua")
    XCTAssertNil(t2?.tuDangXuatPhut, "màn chọn tên không áp")
  }

  func testDaemonMatMangVanDangXuatVaGuiNguSau() async throws {
    let api = MayChuGia()
    let (b, _, tm, dh) = try dung(api, kq(.con(id: "c1", ten: "Bảo Anh"), TuDangXuatCauHinh(co: true, phut: 5, hoiTruocGiay: 60)), hoSo: hoSoChung)
    defer { try? FileManager.default.removeItem(atPath: tm) }
    _ = await b.motVong()
    let t0s = await trangThai(b)
    XCTAssertEqual(t0s?.tuDangXuatPhut, 5)
    api.matMang = true
    let r = await b.xuLyIPC(.tuDangXuat(lyDo: LyDoTuDangXuat.ngu, con: "c1"), uidGoi: 501)
    XCTAssertEqual(r, .ok(id: nil))
    let t1 = await trangThai(b)
    XCTAssertEqual(t1?.nguoiDung, "chua", "mất mạng vẫn về màn chọn tên tại máy")
    // còn mất mạng: long-poll không đi (lệnh {lyDo} phải tới trước cho-thay-doi)
    _ = await b.vongChoThayDoi()
    api.matMang = false
    api.dongBoTraVe = kq(.chua, TuDangXuatCauHinh(co: true, phut: 5, hoiTruocGiay: 60))
    let truocCho = api.lanMayChung.count
    _ = await b.vongChoThayDoi()
    XCTAssertEqual(api.lanMayChung.dropFirst(truocCho).first?.1?["lyDo"] as? String, "ngu", "có mạng lại ⇒ long-poll gửi dang-xuat {lyDo} trước")
    // dựng lại tình huống: bé vào lại rồi mất mạng lúc ngủ — lệnh chờ gửi ở lượt đồng bộ kế
    api.dongBoTraVe = kq(.con(id: "c1", ten: "Bảo Anh"), TuDangXuatCauHinh(co: true, phut: 5, hoiTruocGiay: 60))
    dh.tien(700); _ = await b.motVong()
    api.matMang = true
    let r2 = await b.xuLyIPC(.tuDangXuat(lyDo: LyDoTuDangXuat.ngu, con: "c1"), uidGoi: 501)
    XCTAssertEqual(r2, .ok(id: nil))
    api.matMang = false
    api.dongBoTraVe = kq(.chua, TuDangXuatCauHinh(co: true, phut: 5, hoiTruocGiay: 60))
    let truoc = api.lanMayChung.count
    dh.tien(700); _ = await b.motVong()
    let sau = api.lanMayChung.dropFirst(truoc).filter { $0.0 == "POST dang-xuat" }
    XCTAssertEqual(sau.first?.1?["lyDo"] as? String, "ngu", "có mạng lại ⇒ gửi đúng lý do")
  }

  func testDaemonMayRiengVaBaMeTatKhongAp() async throws {
    let api = MayChuGia()
    let (b, _, tm, _) = try dung(api, kq(.con(id: "c1", ten: "Bảo Anh")), hoSo: hoSoRieng)
    defer { try? FileManager.default.removeItem(atPath: tm) }
    _ = await b.motVong()
    let t = await trangThai(b)
    XCTAssertEqual(t?.tuDangXuatPhut ?? 0, 0, "máy riêng không áp")
    let r = await b.xuLyIPC(.tuDangXuat(lyDo: LyDoTuDangXuat.khongDung, con: "c1"), uidGoi: 501)
    XCTAssertEqual(r, .thongBao(chu: "khong_ap"))

    let api2 = MayChuGia()
    let (b2, _, tm2, _) = try dung(api2, kq(.con(id: "c1", ten: "Bảo Anh"), TuDangXuatCauHinh(co: true)), hoSo: hoSoChung)
    defer { try? FileManager.default.removeItem(atPath: tm2) }
    _ = await b2.motVong()
    let t2 = await trangThai(b2)
    XCTAssertEqual(t2?.tuDangXuatPhut ?? 0, 0, "Ba Mẹ đặt Tắt (null)")

    let api3 = MayChuGia()
    let (b3, _, tm3, _) = try dung(api3, kq(.baMe(den: Date().addingTimeInterval(3600))), hoSo: hoSoChung)
    defer { try? FileManager.default.removeItem(atPath: tm3) }
    _ = await b3.motVong()
    let r3 = await b3.xuLyIPC(.tuDangXuat(lyDo: LyDoTuDangXuat.khongDung, con: nil), uidGoi: 501)
    XCTAssertEqual(r3, .thongBao(chu: "khong_ap"), "Ba Mẹ đang dùng máy không áp")
  }
}
