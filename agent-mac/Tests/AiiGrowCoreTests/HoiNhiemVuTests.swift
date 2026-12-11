// #1136: «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi mở máy — đếm chữ, quyết định khi nào hỏi, giải mã `hoiNhiemVu`, hàng đợi gửi bù.
import XCTest
@testable import AiiGrowCore

final class HoiNhiemVuTests: XCTestCase {
  // MARK: đếm chữ (≥ 5 chữ mới coi là đã trả lời)

  func testDemChu() {
    XCTAssertEqual(HoiNhiemVu.demChu(""), 0)
    XCTAssertEqual(HoiNhiemVu.demChu("   \n\t "), 0)
    XCTAssertEqual(HoiNhiemVu.demChu("Toán"), 1)
    XCTAssertEqual(HoiNhiemVu.demChu("  bài   tập\nToán  trang\t25 "), 5)
    XCTAssertFalse(HoiNhiemVu.duChu("Bài tập Toán trang"))
    XCTAssertTrue(HoiNhiemVu.duChu("Bài tập Toán trang 25"))
    XCTAssertFalse(HoiNhiemVu.duChu("asdfghjkl"), "gõ liền không có nghĩa ⇒ 1 chữ")
    // khớp máy chủ #1223: dãy [\p{L}\p{M}\p{N}]+ sau NFC — dấu câu không phải chữ
    XCTAssertEqual(HoiNhiemVu.demChu(". . . . ."), 0)
    XCTAssertFalse(HoiNhiemVu.duChu("- - - - - -"))
    XCTAssertEqual(HoiNhiemVu.demChu("Toán,Văn.Anh!Sử?Địa"), 5, "dấu câu tách chữ")
    XCTAssertEqual(HoiNhiemVu.demChu("Ho\u{0323}c ba\u{0300}i"), 2, "tiếng Việt dựng sẵn hay tổ hợp (NFD) đều đếm như nhau")
    XCTAssertEqual(HoiNhiemVu.demChu("Học\u{00A0}bài trang 25 nhé"), 5)
  }

  func testChuGiaoDienDungHopDong() {
    XCTAssertEqual(HoiNhiemVu.tieu, "Con nghĩ còn nhiệm vụ nào con chưa làm không?")
    XCTAssertEqual(HoiNhiemVu.tieuChac, "Con chắc là không còn nhiệm vụ nào ở trường chứ?")
    XCTAssertEqual([HoiNhiemVu.nutChac, HoiNhiemVu.nutLamTrenMay, HoiNhiemVu.nutDeSau],
                   ["Có, con chắc", "Có, con làm trên máy", "Thôi, để con hoàn thành trước đã"])
    XCTAssertEqual(HoiNhiemVu.nutXong, "Xong")
    XCTAssertEqual(HoiNhiemVu.LuaChon.allCases.map(\.rawValue), ["co_viec", "chac_khong", "lam_tren_may", "de_sau"])
    XCTAssertEqual(HoiNhiemVu.nguongKhoaGiay, 1800)
  }

  // MARK: giải mã `hoiNhiemVu` ở gốc dong-bo

  func testGiaiMaDongBo() throws {
    XCTAssertTrue(try ApiClient.tachDongBo(Data(#"{"mode":"tu_do","hoiNhiemVu":true}"#.utf8)).hoiNhiemVu)
    XCTAssertFalse(try ApiClient.tachDongBo(Data(#"{"mode":"tu_do","hoiNhiemVu":false}"#.utf8)).hoiNhiemVu)
    XCTAssertFalse(try ApiClient.tachDongBo(Data(#"{"mode":"tu_do"}"#.utf8)).hoiNhiemVu, "máy chủ cũ ⇒ false")
    XCTAssertFalse(try ApiClient.tachDongBo(Data(#"{"mode":"tu_do","hoiNhiemVu":"co"}"#.utf8)).hoiNhiemVu, "sai kiểu ⇒ false")
  }

  func testTrangThaiCodableCoHoiNhiemVu() throws {
    var t = TrangThai(daGhep: true, laPhienCon: true, tenCon: nil, cheDo: .tuDo, lyDoKhoa: nil, conPhut: nil, moDen: nil, khoaDen: nil,
                      demNguocGiay: nil, yeuCauCho: [], duocDoiDiem: false, matMang: false, trangChan: [])
    t.hoiNhiemVu = true
    let d = try IPCMa.encoder.encode(TraLoi.trangThai(t))
    XCTAssertEqual(try IPCMa.decoder.decode(TraLoi.self, from: d), .trangThai(t))
    let yc = YeuCauTray.traLoiNhiemVu(luaChon: "co_viec", noiDung: "Bài tập Toán trang 25 nhé", ma: "m1")
    XCTAssertEqual(try IPCMa.decoder.decode(YeuCauTray.self, from: IPCMa.encoder.encode(yc)), yc)
  }

  // MARK: thân gửi + kiểm lời khay

  func testTaoVaThan() {
    let luc = Date(timeIntervalSince1970: 1_760_000_000)
    XCTAssertNil(TraLoiNhiemVu.tao(luaChon: "la", noiDung: "", ma: "m", luc: luc, con: nil))
    XCTAssertNil(TraLoiNhiemVu.tao(luaChon: "co_viec", noiDung: "ít chữ thôi", ma: "m", luc: luc, con: nil), "co_viec phải ≥ 5 chữ")
    XCTAssertNil(TraLoiNhiemVu.tao(luaChon: "de_sau", noiDung: "", ma: "  ", luc: luc, con: nil))
    let a = TraLoiNhiemVu.tao(luaChon: "chac_khong", noiDung: "  ít  ", ma: "m1", luc: luc, con: "c1")
    XCTAssertEqual(a?.noiDung, "ít")
    let t1 = a!.than()
    XCTAssertEqual(t1["luaChon"] as? String, "chac_khong")
    XCTAssertEqual(t1["ma"] as? String, "m1")
    XCTAssertEqual(t1["noiDung"] as? String, "ít")
    XCTAssertEqual(t1["luc"] as? String, NgayGio.viet(luc))
    XCTAssertEqual(t1["con"] as? String, "c1", "luôn kèm bé đã trả lời (gửi bù lúc bé khác đang dùng vẫn đúng bé)")
    XCTAssertNil(TraLoiNhiemVu.tao(luaChon: "de_sau", noiDung: "", ma: "m2", luc: luc, con: nil)!.than()["con"], "máy riêng ⇒ không có con")
    let dai = String(repeating: "chữ ", count: 1000)
    XCTAssertEqual(TraLoiNhiemVu.tao(luaChon: "co_viec", noiDung: dai, ma: "m", luc: luc, con: nil)?.noiDung.count, HoiNhiemVu.toiDaKyTu)
  }

  // MARK: khi nào hỏi

  private func tt(nguoiDung: String? = "con", beId: String? = "c1", hoi: Bool? = true, laCon: Bool = true) -> TrangThai {
    var t = TrangThai(daGhep: true, laPhienCon: laCon, tenCon: nil, cheDo: .tuDo, lyDoKhoa: nil, conPhut: nil, moDen: nil, khoaDen: nil,
                      demNguocGiay: nil, yeuCauCho: [], duocDoiDiem: false, matMang: false, trangChan: [])
    t.nguoiDung = nguoiDung; t.beId = beId; t.hoiNhiemVu = hoi
    return t
  }

  func testKhoiDongHoiMotLan() {
    let t0 = Date(timeIntervalSince1970: 1_760_000_000)
    var b = BoHenHoiNhiemVu()
    XCTAssertFalse(b.xet(tt(), now: t0), "chưa có sự kiện mở máy")
    b.khoiDong(now: t0)
    XCTAssertFalse(b.xet(nil, now: t0), "mất kết nối daemon ⇒ chờ")
    XCTAssertTrue(b.xet(tt(), now: t0.addingTimeInterval(5)))
    XCTAssertFalse(b.xet(tt(), now: t0.addingTimeInterval(10)), "đã hỏi ⇒ không hỏi lại tới lần mở máy sau")
  }

  func testCongTacTatKhongHoi() {
    let t0 = Date(timeIntervalSince1970: 1_760_000_000)
    var b = BoHenHoiNhiemVu(); b.khoiDong(now: t0)
    XCTAssertFalse(b.xet(tt(hoi: false), now: t0))
    XCTAssertFalse(b.xet(tt(hoi: true), now: t0.addingTimeInterval(5)), "sự kiện đã dùng (công tắc tắt lúc mở máy)")
  }

  func testChuaBietThiChoToiDa10Phut() {
    let t0 = Date(timeIntervalSince1970: 1_760_000_000)
    var b = BoHenHoiNhiemVu(); b.khoiDong(now: t0)
    XCTAssertFalse(b.xet(tt(hoi: nil), now: t0))
    XCTAssertTrue(b.xet(tt(hoi: true), now: t0.addingTimeInterval(30)), "đồng bộ xong mới biết ⇒ hỏi")
    var c = BoHenHoiNhiemVu(); c.khoiDong(now: t0)
    XCTAssertFalse(c.xet(tt(hoi: nil), now: t0))
    XCTAssertFalse(c.xet(tt(hoi: true), now: t0.addingTimeInterval(BoHenHoiNhiemVu.choToiDaGiay + 1)), "quá hạn chờ ⇒ bỏ")
  }

  func testMayChungHoiKhiBeDangNhap() {
    let t0 = Date(timeIntervalSince1970: 1_760_000_000)
    var b = BoHenHoiNhiemVu(); b.khoiDong(now: t0)
    XCTAssertFalse(b.xet(tt(nguoiDung: "chua", beId: nil, hoi: nil), now: t0), "màn chọn tên ⇒ không hỏi")
    XCTAssertTrue(b.xet(tt(beId: "c1"), now: t0.addingTimeInterval(60)), "bé vào ⇒ hỏi")
    XCTAssertFalse(b.xet(tt(beId: "c1"), now: t0.addingTimeInterval(65)))
    // Đổi người: c1 ra, c2 vào ⇒ hỏi lại; Ba Mẹ dùng máy ⇒ không hỏi
    XCTAssertFalse(b.xet(tt(nguoiDung: "chua", beId: nil, hoi: nil), now: t0.addingTimeInterval(100)))
    XCTAssertTrue(b.xet(tt(beId: "c2"), now: t0.addingTimeInterval(110)))
    XCTAssertFalse(b.xet(tt(nguoiDung: "ba_me", beId: nil, hoi: nil), now: t0.addingTimeInterval(120)))
    XCTAssertFalse(b.xet(tt(nguoiDung: "ba_me", beId: nil, hoi: nil), now: t0.addingTimeInterval(125)), "Ba Mẹ đang dùng ⇒ không hỏi")
    // Ba Mẹ trả máy thẳng cho bé (không qua màn chọn tên) ⇒ không phải bé đăng nhập ⇒ không hỏi lại
    XCTAssertFalse(b.xet(tt(beId: "c2"), now: t0.addingTimeInterval(130)))
    // bé ra màn chọn tên rồi vào lại ⇒ đăng nhập mới ⇒ hỏi
    XCTAssertFalse(b.xet(tt(nguoiDung: "chua", beId: nil, hoi: nil), now: t0.addingTimeInterval(140)))
    XCTAssertTrue(b.xet(tt(beId: "c2"), now: t0.addingTimeInterval(150)))
  }

  func testBaMeMoThiKhongHoiLaiLuotNay() {
    let t0 = Date(timeIntervalSince1970: 1_760_000_000)
    // Ba Mẹ mở bảng nhập mã trước khi màn hỏi hiện (vd. công tắc chưa biết) ⇒ bỏ lượt, kể cả khi đồng bộ xong
    var b = BoHenHoiNhiemVu(); b.khoiDong(now: t0)
    XCTAssertFalse(b.xet(tt(hoi: nil), now: t0))
    b.baMeMo()
    XCTAssertFalse(b.xet(tt(hoi: true), now: t0.addingTimeInterval(5)), "Ba Mẹ huỷ bảng mã, bé vẫn dùng ⇒ không hỏi lại")
    // Ba Mẹ vào máy (ba_me) rồi trả máy riêng lại cho bé ⇒ không hỏi
    var c = BoHenHoiNhiemVu(); c.khoiDong(now: t0)
    XCTAssertFalse(c.xet(tt(nguoiDung: "ba_me", beId: nil, hoi: nil), now: t0), "Ba Mẹ đang dùng ⇒ bỏ lượt")
    XCTAssertFalse(c.xet(tt(nguoiDung: nil, beId: nil, hoi: true), now: t0.addingTimeInterval(60)))
    XCTAssertFalse(c.xet(tt(nguoiDung: nil, beId: nil, hoi: true), now: t0.addingTimeInterval(65)))
    // lượt mở máy sau (khoá ≥ 30 phút) vẫn hỏi
    c.khoa(now: t0.addingTimeInterval(100))
    c.moKhoa(now: t0.addingTimeInterval(100 + HoiNhiemVu.nguongKhoaGiay))
    XCTAssertTrue(c.xet(tt(nguoiDung: nil, beId: nil, hoi: true), now: t0.addingTimeInterval(101 + HoiNhiemVu.nguongKhoaGiay)))
  }

  func testMayRiengVaMayChuCu() {
    let t0 = Date(timeIntervalSince1970: 1_760_000_000)
    var b = BoHenHoiNhiemVu(); b.khoiDong(now: t0)
    XCTAssertTrue(b.xet(tt(nguoiDung: nil, beId: nil, hoi: true), now: t0), "máy chủ chưa có PIN theo bé ⇒ khoá \"\"")
    XCTAssertEqual(BoHenHoiNhiemVu.khoaBe(tt(nguoiDung: nil, beId: nil)), "")
    XCTAssertNil(BoHenHoiNhiemVu.khoaBe(tt(laCon: false)), "phiên Ba Mẹ (admin) ⇒ không hỏi")
    var c = BoHenHoiNhiemVu(); c.khoiDong(now: t0)
    XCTAssertFalse(c.xet(tt(laCon: false), now: t0))
  }

  func testMoKhoaSau30Phut() {
    let t0 = Date(timeIntervalSince1970: 1_760_000_000)
    var b = BoHenHoiNhiemVu(); b.khoiDong(now: t0)
    XCTAssertTrue(b.xet(tt(), now: t0))
    // khoá 29 phút ⇒ không hỏi
    b.khoa(now: t0.addingTimeInterval(100)); b.moKhoa(now: t0.addingTimeInterval(100 + 29 * 60))
    XCTAssertFalse(b.xet(tt(), now: t0.addingTimeInterval(100 + 29 * 60 + 1)))
    // khoá rồi ngủ (mốc khoá giữ từ lúc khoá), thức sau 30 phút ⇒ hỏi; mở khoá ngay sau đó không hỏi đôi
    let k = t0.addingTimeInterval(4000)
    b.khoa(now: k); b.khoa(now: k.addingTimeInterval(600))
    b.moKhoa(now: k.addingTimeInterval(1800))
    b.moKhoa(now: k.addingTimeInterval(1830))
    XCTAssertTrue(b.xet(tt(), now: k.addingTimeInterval(1831)))
    XCTAssertFalse(b.xet(tt(), now: k.addingTimeInterval(1840)))
    // mở khoá không có mốc khoá (khay vừa chạy) ⇒ không làm gì
    b.moKhoa(now: k.addingTimeInterval(9000))
    XCTAssertFalse(b.xet(tt(), now: k.addingTimeInterval(9001)))
  }

  // MARK: daemon — nhớ công tắc theo bé, trả lời có mạng / mất mạng gửi bù

  private func dung(_ api: MayChuGia, _ p: Policy) throws -> (BoMay, ConfigStore, DongHoGia, String) {
    let tm = NSTemporaryDirectory() + "aiigrow-hnv-\(UUID().uuidString)"
    try FileManager.default.createDirectory(atPath: tm, withIntermediateDirectories: true)
    let fake = HeThongGia(), dh = DongHoGia()
    let kho = ConfigStore(duongDan: tm + "/config.json")
    try kho.sua { $0.token = "t"; $0.deviceId = "d"; $0.uidCon = 501; $0.taiKhoanCon = "be" }
    fake.uidTheoTen = ["be": 501]
    fake.phien = PhienConsole(uid: 501, manKhoa: false)
    let b = BoMay(api: api, heThong: fake, kho: kho,
                  tuyChon: TuyChonBoMay(duongDanHosts: tm + "/hosts", thuMucChinhSach: tm + "/Managed", tienCanhDongBo: true, tuCapNhat: false),
                  dongHo: { dh.thuc }, donDieu: { dh.donDieu })
    return (b, kho, dh, tm)
  }

  private func trangThai(_ b: BoMay) async -> TrangThai? {
    if case let .trangThai(t) = await b.xuLyIPC(.trangThai, uidGoi: 501) { return t }
    return nil
  }

  func testDaemonNhoCongTacVaGuiBu() async throws {
    let api = MayChuGia()
    let p = policyMau(mode: "tu_do", now: Date(timeIntervalSince1970: 1_760_000_000))
    var kq = KetQuaDongBo.tu(p, next: 600); kq.nguoiDung = .con(id: "c1", ten: "Bảo Anh"); kq.hoiNhiemVu = true
    api.dongBoTraVe = kq
    let (b, kho, dh, tm) = try dung(api, p)
    defer { try? FileManager.default.removeItem(atPath: tm) }
    _ = await b.motVong()
    do { let h = await trangThai(b)?.hoiNhiemVu; XCTAssertEqual(h, true) }
    XCTAssertEqual(kho.doc()?.hoiNhiemVu?["c1"], true, "nhớ qua khởi động lại / mất mạng")
    // phiên Ba Mẹ (uid khác) không gửi được câu trả lời
    if case let .loi(ma, _) = await b.xuLyIPC(.traLoiNhiemVu(luaChon: "chac_khong", noiDung: "", ma: "x"), uidGoi: 502) {
      XCTAssertEqual(ma, "khong_phai_con")
    } else { XCTFail() }
    // có mạng ⇒ gửi ngay, kèm con = bé đang dùng
    do { let r = await b.xuLyIPC(.traLoiNhiemVu(luaChon: "co_viec", noiDung: "Bài tập Toán trang 25 nhé", ma: "m1"), uidGoi: 501); XCTAssertEqual(r, .ok(id: nil)) }
    XCTAssertEqual(api.lanHoiNhiemVu.count, 1)
    XCTAssertEqual(api.lanHoiNhiemVu.first?["luaChon"] as? String, "co_viec")
    XCTAssertEqual(api.lanHoiNhiemVu.first?["con"] as? String, "c1")
    // co_viec thiếu chữ ⇒ từ chối
    if case let .loi(ma, _) = await b.xuLyIPC(.traLoiNhiemVu(luaChon: "co_viec", noiDung: "ít", ma: "m0"), uidGoi: 501) {
      XCTAssertEqual(ma, "tra_loi_sai")
    } else { XCTFail() }
    // mất mạng ⇒ hàng đợi, gửi bù sau lần đồng bộ được, giữ giờ trả lời + mã
    api.matMang = true
    let lucTraLoi = dh.thuc
    do { let r = await b.xuLyIPC(.traLoiNhiemVu(luaChon: "de_sau", noiDung: "", ma: "m2"), uidGoi: 501); XCTAssertEqual(r, .thongBao(chu: "cho_mang")) }
    XCTAssertEqual(kho.doc()?.traLoiNhiemVuCho.map(\.ma), ["m2"])
    api.matMang = false
    var kq2 = kq; kq2.hoiNhiemVu = false; api.dongBoTraVe = kq2
    dh.tien(700); _ = await b.motVong()
    XCTAssertEqual(api.lanHoiNhiemVu.count, 2)
    XCTAssertEqual(api.lanHoiNhiemVu.last?["ma"] as? String, "m2")
    XCTAssertEqual(api.lanHoiNhiemVu.last?["luc"] as? String, NgayGio.viet(lucTraLoi))
    XCTAssertEqual(kho.doc()?.traLoiNhiemVuCho ?? [], [])
    do { let h = await trangThai(b)?.hoiNhiemVu; XCTAssertEqual(h, false, "Ba Mẹ tắt công tắc") }
  }

  func testDaemonGuiBuSauKhiBeDangXuatKemCon() async throws {
    let api = MayChuGia()
    let p = policyMau(mode: "tu_do", now: Date(timeIntervalSince1970: 1_760_000_000))
    var kq = KetQuaDongBo.tu(p, next: 600); kq.nguoiDung = .con(id: "c1", ten: "Bảo Anh"); kq.hoiNhiemVu = true
    api.dongBoTraVe = kq
    let (b, _, dh, tm) = try dung(api, p)
    defer { try? FileManager.default.removeItem(atPath: tm) }
    _ = await b.motVong()
    api.matMang = true
    _ = await b.xuLyIPC(.traLoiNhiemVu(luaChon: "lam_tren_may", noiDung: "", ma: "m3"), uidGoi: 501)
    // có mạng lại, máy về «chưa ai vào» ⇒ gửi kèm con = c1; công tắc của c1 vẫn nhớ, trạng thái không trả cho «chua»
    api.matMang = false
    var kq2 = kq; kq2.nguoiDung = .chua; kq2.hoiNhiemVu = false; api.dongBoTraVe = kq2
    dh.tien(700); _ = await b.motVong()
    XCTAssertEqual(api.lanHoiNhiemVu.last?["con"] as? String, "c1")
    do { let h = await trangThai(b)?.hoiNhiemVu; XCTAssertNil(h) }
  }

  func testDaemonMayChuTuChoiThiBo() async throws {
    let api = MayChuGia()
    let p = policyMau(mode: "tu_do", now: Date(timeIntervalSince1970: 1_760_000_000))
    api.dongBoTraVe = .tu(p, next: 600)
    let (b, kho, _, tm) = try dung(api, p)
    defer { try? FileManager.default.removeItem(atPath: tm) }
    _ = await b.motVong()
    do { let h = await trangThai(b)?.hoiNhiemVu; XCTAssertEqual(h, false, "máy chủ cũ (không có nguoiDung, không có trường) ⇒ false") }
    api.hoiNhiemVuLoi = LoiApi(maHttp: 409, ma: "chua_chon_con", chu: "Chưa chọn bé")
    do { let r = await b.xuLyIPC(.traLoiNhiemVu(luaChon: "chac_khong", noiDung: "", ma: "m4"), uidGoi: 501); XCTAssertEqual(r, .ok(id: nil)) }
    XCTAssertEqual(kho.doc()?.traLoiNhiemVuCho ?? [], [], "4xx ⇒ bỏ, không gửi mãi")
  }
}
