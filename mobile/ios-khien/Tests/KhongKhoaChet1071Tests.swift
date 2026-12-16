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
}
