// #981: chữ giờ «Khoá tới …», giờ tin nhắn, mục «Thông tin máy», đọc khoaHetLuc + may.ten từ nhịp — mốc giờ truyền vào (không dùng đồng hồ thật).
import XCTest
@testable import ConCore

final class HienThi981Tests: XCTestCase {
  let vnTz = TimeZone(identifier: "Asia/Ho_Chi_Minh")!

  /// Giờ Việt Nam (UTC+7) bất kỳ ngày.
  func vn7(_ nam: Int, _ thang: Int, _ ngay: Int, _ gio: Int, _ phut: Int = 0) -> Date {
    var c = DateComponents(year: nam, month: thang, day: ngay, hour: gio, minute: phut)
    c.timeZone = vnTz
    return Calendar(identifier: .gregorian).date(from: c)!
  }

  func testTinNhan() {
    let nay = vn7(2026, 12, 4, 21, 0)
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 4, 20, 15), bayGio: nay, mui: vnTz), "20:15")
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 4, 0, 5), bayGio: nay, mui: vnTz), "00:05")
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 3, 20, 15), bayGio: nay, mui: vnTz), "Hôm qua 20:15")
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 2, 8, 30), bayGio: nay, mui: vnTz), "02/12 08:30")
    XCTAssertEqual(GioHienThi.tin(vn7(2025, 12, 2, 8, 30), bayGio: nay, mui: vnTz), "02/12/2025 08:30")
    // qua năm: 01/01 nhìn lại 31/12 năm trước = hôm qua
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 31, 22, 0), bayGio: vn7(2027, 1, 1, 7, 0), mui: vnTz), "Hôm qua 22:00")
    // theo giờ gia đình, không theo UTC: 17:30 UTC ngày 03/12 = 00:30 ngày 04/12 giờ VN ⇒ hôm nay
    XCTAssertEqual(GioHienThi.tin(iso: "2026-12-03T17:30:00.000Z", bayGio: nay, mui: vnTz), "00:30")
    XCTAssertNil(GioHienThi.tin(iso: nil, bayGio: nay, mui: vnTz))
    XCTAssertNil(GioHienThi.tin(iso: "sai", bayGio: nay, mui: vnTz))
  }

  func testKhoaToi() {
    let nay = vn7(2026, 12, 4, 21, 0)
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2026, 12, 4, 22, 30), biet: true, bayGio: nay, mui: vnTz), "Khoá tới 22:30")
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2026, 12, 5, 6, 30), biet: true, bayGio: nay, mui: vnTz), "Khoá tới 06:30 sáng mai")
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2026, 12, 5, 14, 0), biet: true, bayGio: nay, mui: vnTz), "Khoá tới 14:00 ngày mai")
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2026, 12, 7, 6, 30), biet: true, bayGio: nay, mui: vnTz), "Khoá tới 07/12 06:30")
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2027, 1, 2, 6, 30), biet: true, bayGio: nay, mui: vnTz), "Khoá tới 02/01/2027 06:30")
    XCTAssertEqual(GioHienThi.khoaToi(het: nil, biet: true, bayGio: nay, mui: vnTz), "Khoá tới khi Ba Mẹ mở")
    XCTAssertNil(GioHienThi.khoaToi(het: nil, biet: false, bayGio: nay, mui: vnTz), "máy chủ cũ: không ghi")
    XCTAssertNil(GioHienThi.khoaToi(het: vn7(2026, 12, 4, 20, 0), biet: true, bayGio: nay, mui: vnTz), "hạn đã qua: không ghi")
    // múi gia đình khác giờ máy: 23:30 UTC = 06:30 sáng mai giờ VN
    let utc = TimeZone(identifier: "UTC")!
    var c = DateComponents(year: 2026, month: 12, day: 4, hour: 23, minute: 30); c.timeZone = utc
    XCTAssertEqual(GioHienThi.khoaToi(het: Calendar(identifier: .gregorian).date(from: c)!, biet: true, bayGio: nay, mui: vnTz), "Khoá tới 06:30 sáng mai")
    XCTAssertEqual(GioHienThi.mui(tz: "Asia/Ho_Chi_Minh"), vnTz)
    XCTAssertNil(GioHienThi.mui(tz: " "))
    XCTAssertNil(GioHienThi.mui(tz: "Khong/Co"))
  }

  func testThongTinMay() {
    XCTAssertEqual(MucThongTinMay.dong(ban: "0.2.0 (2)", tenMay: "iPad của Bin", tenBe: "Bin", nguoiDung: "con").map(\.chu),
                   ["Bản app: 0.2.0 (2)", "Tên máy: iPad của Bin", "Đang dùng: Bin"])
    XCTAssertEqual(MucThongTinMay.dong(ban: nil, tenMay: " ", tenBe: "Bin", nguoiDung: "ba_me").map(\.giaTri), ["—", "Máy này", "Ba Mẹ"])
    XCTAssertEqual(MucThongTinMay.dong(ban: "1", tenMay: nil, tenBe: "Bin", nguoiDung: "chua").last?.giaTri, "Chưa có bé nào")
    XCTAssertEqual(MucThongTinMay.dong(ban: "1", tenMay: nil, tenBe: nil, nguoiDung: nil).last?.giaTri, "Chưa có bé nào")
    XCTAssertEqual(MucThongTinMay.ban(info: ["CFBundleShortVersionString": "0.2.0", "CFBundleVersion": "7"]), "0.2.0 (7)")
    XCTAssertEqual(MucThongTinMay.ban(info: ["CFBundleShortVersionString": "0.2.0"]), "0.2.0")
    XCTAssertNil(MucThongTinMay.ban(info: nil))
  }

  /// Nhịp mẫu + `khoaHetLuc` (chèn vào chinhSach qua `them05`).
  func keHoach(_ them: String) throws -> KeHoach {
    LapKeHoach.tu(try doc(nhipMau(khoaNgay: true, them05: them)), now: vn(24, 10))
  }

  func testDocKhoaHetLuc() throws {
    let co = try keHoach(#""khoaHetLuc":"2026-10-24T23:30:00.000Z","#)
    XCTAssertEqual(co.bietHanKhoa, true)
    XCTAssertEqual(co.khoaHetLuc, NgayISO.doc("2026-10-24T23:30:00.000Z"))
    XCTAssertEqual(co.tenMay, "iPad của Bin")
    XCTAssertEqual(co.chuKhoaToi(now: vn(24, 21)), "Khoá tới 06:30 sáng mai")

    let khongHan = try keHoach(#""khoaHetLuc":null,"#)
    XCTAssertEqual(khongHan.bietHanKhoa, true)
    XCTAssertNil(khongHan.khoaHetLuc)
    XCTAssertEqual(khongHan.chuKhoaToi(now: vn(24, 21)), "Khoá tới khi Ba Mẹ mở")

    let cu = try keHoach("")
    XCTAssertEqual(cu.bietHanKhoa, false)
    XCTAssertNil(cu.chuKhoaToi(now: vn(24, 21)), "máy chủ cũ không gửi trường: không ghi")

    let sai = try keHoach(#""khoaHetLuc":"khong-phai-ngay","#)
    XCTAssertEqual(sai.bietHanKhoa, false)
  }

  func testKeHoachLuuKhoDocLai() throws {
    let kh = try keHoach(#""khoaHetLuc":"2026-10-24T23:30:00.000Z","#)
    let enc = JSONEncoder(); enc.dateEncodingStrategy = .secondsSince1970
    let dec = JSONDecoder(); dec.dateDecodingStrategy = .secondsSince1970
    let lai = try dec.decode(KeHoach.self, from: enc.encode(kh))
    XCTAssertEqual(lai.chuKhoaToi(now: vn(24, 21)), "Khoá tới 06:30 sáng mai")
    // kế hoạch cũ trong kho (không có trường mới) vẫn đọc được, không ghi hạn
    var cu = kh; cu.tenMay = nil; cu.khoaHetLuc = nil; cu.bietHanKhoa = nil
    XCTAssertNil(try dec.decode(KeHoach.self, from: enc.encode(cu)).chuKhoaToi(now: vn(24, 21)))
  }
}
