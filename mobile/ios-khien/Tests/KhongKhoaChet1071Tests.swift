// #1071: khiên luôn có đường gỡ (hết hạn khoá, máy chủ im lặng) + đăng ký lịch đo phút không cho chơi lố / không mất phút lẻ.
import XCTest
@testable import ConCore

final class KhongKhoaChet1071Tests: XCTestCase {
  /// 26/10 10:00 (ngoài giờ ngủ); máy chủ khoá máy — `den` nil = khoá tới khi Ba Mẹ mở.
  func keHoach(den: String? = nil, lyDo: String = #"["khoa_ngay"]"#, luc: Date = vn(26, 10)) throws -> KeHoach {
    var s = String(decoding: nhipMau(khoaNgay: true, giaiTriDuocMo: false, them05: #""khoaHetLuc":\#(den.map { "\"\($0)\"" } ?? "null"),"sao":{"sao":60,"no":0,"phutCon":60},"#), as: UTF8.self)
    s = s.replacingOccurrences(of: "\"serverTime\":\"2026-10-24T10:00:00.000Z\"", with: "\"serverTime\":\"\(NgayISO.viet(luc))\"")
    var kh = LapKeHoach.tu(try doc(Data(s.utf8)), now: luc)
    kh.lyDoKhoa = try JSONDecoder().decode([String].self, from: Data(lyDo.utf8))
    kh.ghiLucDongBo(luc)
    return kh
  }
  func muc(_ kh: KeHoach, _ now: Date, phien: PhienMay? = nil) -> KhienMuonCo { TinhKhien.lucNay(kh, now: now, dung: nil, phien: phien) }

  func testHetHanKhoaThiTuMoKhongChoDongBo() throws {
    let kh = try keHoach(den: NgayISO.viet(vn(26, 12)))
    XCTAssertEqual(muc(kh, vn(26, 11, 59)).muc, .moiApp)
    XCTAssertEqual(muc(kh, vn(26, 12)).muc, .khong, "qua hạn: «khoa_ngay» trong lyDoKhoa không giữ khoá giải trí")
    let m = try XCTUnwrap(kh.lich.first { $0.ten == "khoahet" })
    XCTAssertEqual(m.ketThucLuc, vn(26, 12)); XCTAssertNil(m.nhacTruocPhut)
  }

  func testHetHanKhoaVanGiuKhoaViKhongTuanThu() throws {
    let kh = try keHoach(den: NgayISO.viet(vn(26, 12)), lyDo: #"["khoa_ngay","khong_tuan_thu"]"#)
    let k = muc(kh, vn(26, 12, 1))
    XCTAssertEqual(k.muc, .giaiTri); XCTAssertEqual(k.lyDo, .khongTuanThu)
  }

  func testKhoaKhongHanKhongCoChuongHetHan() throws {
    let kh = try keHoach()
    XCTAssertNil(kh.lich.first { $0.ten == "khoahet" })
    XCTAssertEqual(muc(kh, vn(27, 9, 59)).muc, .moiApp, "chưa đủ 24 giờ im lặng")
  }

  func testMayChuImLangThiThoiKhoaCaMay() throws {
    let kh = try keHoach()
    let k = muc(kh, vn(27, 10))
    XCTAssertEqual(k.muc, .giaiTri); XCTAssertEqual(k.lyDo, .khoaNgay); XCTAssertEqual(k.imLang, true)
    XCTAssertEqual(muc(kh, vn(27, 22)).lyDo, .ngu, "giờ ngủ tự hết mỗi sáng ⇒ vẫn khoá cả máy")
    XCTAssertEqual(muc(kh, vn(27, 22)).muc, .moiApp)
    let chuong = try XCTUnwrap(kh.lich.first { $0.ten == "imlang" })
    XCTAssertGreaterThanOrEqual(try XCTUnwrap(chuong.ketThucLuc), vn(27, 10))
    XCTAssertEqual(muc(kh, try XCTUnwrap(chuong.ketThucLuc)).imLang, true, "chuông kêu là đã đủ im lặng")
  }

  func testImLangChuaAiVaoMayVanGiuAppTinhPhut() throws {
    let kh = try keHoach()
    let p = PhienMay(loai: .chua, luc: vn(26, 10))
    XCTAssertEqual(muc(kh, vn(26, 11), phien: p).muc, .moiApp)
    let k = muc(kh, vn(27, 10), phien: p)
    XCTAssertEqual(k.muc, .giaiTri); XCTAssertEqual(k.lyDo, .chuaVao)
  }

  func testDongBoLaiKeoDaiMocImLang() throws {
    var kh = try keHoach()
    kh.ghiLucDongBo(vn(27, 9))
    XCTAssertEqual(muc(kh, vn(27, 10)).muc, .moiApp)
    XCTAssertEqual(kh.lich.filter { $0.ten == "imlang" }.count, 1)
    let a = kh.lich.first { $0.ten == "imlang" }?.ketThucLuc
    kh.ghiLucDongBo(vn(27, 9).addingTimeInterval(-180))
    XCTAssertEqual(kh.lich.first { $0.ten == "imlang" }?.ketThucLuc, a, "làm tròn giờ: nhịp 3 phút không đổi lịch")
  }

  func testNguongTruPhutDaDo() {
    let ds = [SuKien(ten: "dung.5", phut: 5), SuKien(ten: "dung.30", phut: 30), SuKien(ten: "tran", phut: 40)]
    XCTAssertEqual(DangKyLich.nguong(ds, moc: 0), ds)
    XCTAssertEqual(DangKyLich.nguong(ds, moc: 30), [SuKien(ten: "tran", phut: 10)])
  }

  func testChiDangKyLaiKhiDoi() {
    let m = MucLich(ten: "ngay", batDau: 0, ketThuc: 1439, thu: nil, lap: true, suKien: [SuKien(ten: "tran", phut: 40)])
    let d = DangKyLich.dau(m, demTren: "a", nguoi: "c1")
    let cu = LichDaDangKy(dau: d, ngay: "2026-10-26", moc: 10)
    XCTAssertFalse(DangKyLich.canDangKy(cu: cu, dau: d, ngay: "2026-10-26"))
    XCTAssertTrue(DangKyLich.canDangKy(cu: cu, dau: d, ngay: "2026-10-27"), "sang ngày iOS đếm lại từ 0, ngưỡng đã trừ 10 phút là sai")
    XCTAssertFalse(DangKyLich.canDangKy(cu: LichDaDangKy(dau: d, ngay: "2026-10-26", moc: 0), dau: d, ngay: "2026-10-27"))
    XCTAssertTrue(DangKyLich.canDangKy(cu: nil, dau: d, ngay: "2026-10-26"))
    XCTAssertNotEqual(d, DangKyLich.dau(m, demTren: "a", nguoi: "c2")); XCTAssertNotEqual(d, DangKyLich.dau(m, demTren: "b", nguoi: "c1"))
    XCTAssertEqual(DangKyLich.dauTap([Data([1]), Data([2])]), DangKyLich.dauTap([Data([2]), Data([1])]))
  }

  func testDongBoHaiLuotKhongChoiGiuNguyenLichDo() throws {
    // chơi 10 phút, máy chủ trừ đủ 10 ⇒ mốc theo ngày không đổi ⇒ không đăng ký lại
    func lich(_ con: Int, _ daDung: Int) throws -> MucLich? {
      let n = try doc(nhipMau(them05: #""quy":{"ngayPhut":0,"themPhut":60,"daDung":\#(daDung),"conPhut":\#(con)},"sao":{"sao":\#(con),"no":0,"phutCon":\#(con)},"#))
      return LapKeHoach.tu(n, now: vn(26, 10), taiCho: daDung).lich.first { $0.ten == "ngay" }
    }
    XCTAssertEqual(try lich(60, 0), try lich(50, 10))
  }

  func testBaMeDungMayKhongDemPhut() {
    XCTAssertFalse(DangKyLich.nguoi(PhienMay(loai: .baMe, baMeDen: vn(26, 12), luc: vn(26, 10)), now: vn(26, 11)).dem)
    XCTAssertTrue(DangKyLich.nguoi(PhienMay(loai: .con, conId: "c1", luc: vn(26, 10)), now: vn(26, 11)).dem)
    XCTAssertTrue(DangKyLich.nguoi(nil, now: vn(26, 11)).dem)
  }

  // ---- đường gỡ khi có sự cố: thứ tự gỡ, kế hoạch hỏng, giờ máy từng sai, khiên sót không còn token

  func testGioMayTungSaiTuongLaiKhongGiuKhoaToiMocDo() throws {
    var kh = try keHoach()
    kh.ghiLucDongBo(vn(26, 10).addingTimeInterval(300 * 86400))      // đồng bộ lúc đồng hồ chạy trước 300 ngày, sau đó chỉnh đúng
    XCTAssertEqual(muc(kh, vn(26, 10)).muc, .giaiTri)
    kh.ghiLucDongBo(vn(26, 10))
    XCTAssertEqual(muc(kh, vn(26, 9, 50)).muc, .moiApp, "lệch vài phút không phải im lặng")
  }

  func testImLangMaDanhSachTrangRongThiKhongKhoaCaMay() throws {
    var kh = try keHoach(); kh.cheDo = "theo_danh_sach"
    let k = muc(kh, vn(27, 10))
    XCTAssertEqual(k.danhSach, true); XCTAssertEqual(k.imLang, true)
    XCTAssertFalse(k.apDanhSach(soAppDuocMo: 0), "trừ 0 app = khoá cả máy")
    XCTAssertTrue(k.apDanhSach(soAppDuocMo: 2))
    XCTAssertTrue(muc(kh, vn(26, 11), phien: PhienMay(loai: .con, conId: "c", luc: vn(26, 10))).muc == .moiApp)
    kh.khoaNgay = false; kh.khoaGiaiTri = true; kh.lyDoKhoa = ["khong_tuan_thu"]
    XCTAssertTrue(muc(kh, vn(26, 11)).apDanhSach(soAppDuocMo: 0), "còn liên lạc: giữ đúng danh sách Ba Mẹ đặt")
    XCTAssertFalse(muc(kh, vn(27, 10)).apDanhSach(soAppDuocMo: 0))
  }

  func testGoGhepXoaKeHoachTruocKhiDungLichVaGoKhien() async {
    let kho = KhoBoNho(), token = TokenGia("tk"), khien = KhienXemKho(kho), vc = VanChuyenGia()
    kho.ghi(Data("x".utf8), Khoa.keHoach)
    let v = VoKhien(kho: kho, khien: khien, lich: khien, uyQuyen: UyQuyenGia(), chon: ChonGia(), token: token, phienBan: "p", vanChuyen: vc)
    v.datMay(token: nil, mayChu: "")
    XCTAssertEqual(khien.nhat, ["lich:het", "khien:het"], "extension chạy lúc dừng lịch không còn kế hoạch cũ để áp lại")
    // lệnh gỡ từ xa: cùng thứ tự
    khien.nhat = []; token.t = "tk"; kho.ghi(Data("x".utf8), Khoa.keHoach)
    vc.tra["POST /api/device/nhip"] = (nhipMau(lenh: #"[{"id":"L1","loai":"go"}]"#), 200)
    _ = await v.dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertEqual(khien.nhat, ["lich:het", "khien:het"])
    XCTAssertNil(token.t)
  }

  func testKeHoachHongMaMatMangThiGoKhien() async {
    let kho = KhoBoNho(), khien = KhienGia()
    let v = VoKhien(kho: kho, khien: khien, lich: LichGia(), uyQuyen: UyQuyenGia(), chon: ChonGia(), token: TokenGia("tk"), phienBan: "p", vanChuyen: VanChuyenGia())
    XCTAssertFalse(kho.keHoachHong, "không có ≠ hỏng")
    kho.ghi(Data("{hong".utf8), Khoa.keHoach); kho.ghi(Data("x".utf8), Khoa.khienDangAp)
    XCTAssertTrue(kho.keHoachHong)
    let kq = await v.dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertEqual(kq.loi, "mang"); XCTAssertEqual(khien.go, 1); XCTAssertTrue(khien.lan.isEmpty)
    XCTAssertNil(kho.data(Khoa.keHoach)); XCTAssertNil(kho.data(Khoa.khienDangAp))
  }

  func testDonKhienSotChiKhiHetTokenMaConDauVet() {
    let kho = KhoBoNho(), khien = KhienGia(), token = TokenGia()
    let v = VoKhien(kho: kho, khien: khien, lich: LichGia(), uyQuyen: UyQuyenGia(), chon: ChonGia(), token: token, phienBan: "p", vanChuyen: VanChuyenGia())
    XCTAssertFalse(v.donKhienSot()); XCTAssertEqual(khien.go, 0, "máy Ba Mẹ: không đụng Screen Time")
    kho.ghi(Data("x".utf8), Khoa.khienDangAp); kho.ghi(Data("x".utf8), Khoa.chonHoc)
    token.t = "tk"
    XCTAssertFalse(v.donKhienSot(), "còn ghép ⇒ giữ khiên")
    token.t = nil
    XCTAssertTrue(v.donKhienSot()); XCTAssertEqual(khien.go, 1)
    XCTAssertNil(kho.data(Khoa.khienDangAp)); XCTAssertNotNil(kho.data(Khoa.chonHoc))
    XCTAssertFalse(v.donKhienSot())
  }

  func testLucMoAppHoiLaiMayChuKhiLauChuaDongBo() {
    let kho = KhoBoNho(), token = TokenGia()
    let v = VoKhien(kho: kho, khien: KhienGia(), lich: LichGia(), uyQuyen: UyQuyenGia(), chon: ChonGia(), token: token, phienBan: "p", vanChuyen: VanChuyenGia())
    XCTAssertFalse(v.canHoiLai(now: vn(26, 10)))
    token.t = "tk"
    XCTAssertTrue(v.canHoiLai(now: vn(26, 10)))
    kho.luu(vn(26, 10), Khoa.lanDongBo)
    XCTAssertFalse(v.canHoiLai(now: vn(26, 10, 5))); XCTAssertTrue(v.canHoiLai(now: vn(26, 10, 11)))
  }

  // #1359: con tắt quyền Thời gian sử dụng trong Cài đặt rồi quay lại app ⇒ hỏi lại máy chủ ngay (không chờ đủ 10 phút)
  func testLucMoAppQuyenVuaDoiThiHoiLaiNgay() {
    let kho = KhoBoNho(), token = TokenGia("tk"), uq = UyQuyenGia()
    let v = VoKhien(kho: kho, khien: KhienGia(), lich: LichGia(), uyQuyen: uq, chon: ChonGia(), token: token, phienBan: "p", vanChuyen: VanChuyenGia())
    kho.luu(vn(26, 10), Khoa.lanDongBo)
    XCTAssertFalse(v.canHoiLai(now: vn(26, 10, 2)), "chưa ghi quyền đã báo (bản cũ) ⇒ như trước")
    kho.luu("approved", Khoa.uyQuyenDaGui)
    XCTAssertFalse(v.canHoiLai(now: vn(26, 10, 2)), "quyền không đổi ⇒ chờ đủ 10 phút")
    uq.trangThai = "denied"
    XCTAssertTrue(v.canHoiLai(now: vn(26, 10, 2)), "quyền vừa tắt ⇒ báo ngay")
    token.t = nil
    XCTAssertFalse(v.canHoiLai(now: vn(26, 10, 2)), "không token ⇒ không hỏi")
  }

  func test401KhongPhaiTokenSaiThiGiuKhien() async {
    let kho = KhoBoNho(), khien = KhienGia(), token = TokenGia("tk"), vc = VanChuyenGia()
    let v = VoKhien(kho: kho, khien: khien, lich: LichGia(), uyQuyen: UyQuyenGia(), chon: ChonGia(), token: token, phienBan: "p", vanChuyen: vc)
    vc.tra["POST /api/device/nhip"] = (nhipMau(khoaNgay: true, giaiTriDuocMo: false), 200)
    _ = await v.dongBo(nguon: "bat", now: vn(26, 10))
    vc.tra["POST /api/device/nhip"] = (Data("<html>401</html>".utf8), 401)
    let kq = await v.dongBo(nguon: "bat", now: vn(26, 11))
    XCTAssertFalse(kq.chuaGhep); XCTAssertEqual(token.t, "tk"); XCTAssertEqual(khien.go, 0); XCTAssertEqual(khien.lan.last?.muc, .moiApp)
  }

  func testNhipDauSauKhiCapQuyenKhongBaoBiTat() async {
    let kho = KhoBoNho(), vc = VanChuyenGia(), uq = UyQuyenGia()
    let v = VoKhien(kho: kho, khien: KhienGia(), lich: LichGia(), uyQuyen: uq, chon: ChonGia(), token: TokenGia("tk"), phienBan: "p", vanChuyen: vc)
    _ = await v.dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertEqual((vc.than(0)["thanhPhan"] as? [String: Any])?["monitor"] as? Bool, true)
    uq.trangThai = "denied"
    _ = await v.dongBo(nguon: "bat", now: vn(26, 10))
    let tp = vc.than(vc.da.count - 1)["thanhPhan"] as? [String: Any]
    XCTAssertEqual(tp?["monitor"] as? Bool, false); XCTAssertEqual(tp?["quyenQuanLy"] as? Bool, false)
  }
}

/// Ghi lúc dừng lịch / gỡ khiên thì kế hoạch còn trong kho không.
final class KhienXemKho: HeThongKhien, HeThongLich {
  let kho: KhoGiaTri; var nhat: [String] = []
  init(_ k: KhoGiaTri) { kho = k }
  private func con() -> String { kho.data(Khoa.keHoach) == nil ? "het" : "con" }
  func ap(_ k: KhienMuonCo) {}
  func goHet() { nhat.append("khien:\(con())") }
  func theoDoi(_ lich: [MucLich]) throws {}
  func dungHet() { nhat.append("lich:\(con())") }
}
