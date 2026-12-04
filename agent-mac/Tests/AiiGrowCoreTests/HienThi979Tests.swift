// #979: «Thông tin máy», «Khoá tới HH:MM», giờ tin nhắn có ngày — theo giờ gia đình, mốc giờ truyền vào (không đồng hồ thật). Cùng ca với agent-win HienThi978Tests.
import XCTest
@testable import AiiGrowCore

final class HienThi979Tests: XCTestCase {
  // múi gia đình UTC+7 cố định — kết quả không phụ thuộc múi của máy chạy test
  private let vn = TimeZone(secondsFromGMT: 7 * 3600)!
  private func vn7(_ y: Int, _ mo: Int, _ d: Int, _ h: Int, _ mi: Int) -> Date {
    var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(secondsFromGMT: 7 * 3600)!
    return c.date(from: DateComponents(year: y, month: mo, day: d, hour: h, minute: mi))!
  }
  private func utc(_ y: Int, _ mo: Int, _ d: Int, _ h: Int, _ mi: Int) -> Date {
    var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!
    return c.date(from: DateComponents(year: y, month: mo, day: d, hour: h, minute: mi))!
  }
  private var nay: Date { vn7(2026, 12, 4, 21, 0) }

  func testTin_HomNay_HomQua_CuHon_KhacNam() {
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 4, 20, 15), bayGio: nay, mui: vn), "20:15")
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 4, 0, 5), bayGio: nay, mui: vn), "00:05")
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 3, 20, 15), bayGio: nay, mui: vn), "Hôm qua 20:15")
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 2, 8, 30), bayGio: nay, mui: vn), "02/12 08:30")
    XCTAssertEqual(GioHienThi.tin(vn7(2025, 12, 30, 8, 30), bayGio: nay, mui: vn), "30/12/2025 08:30")
    // sang năm mới: hôm qua vẫn là «Hôm qua» dù khác năm; qua tháng cũng vậy
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 12, 31, 23, 50), bayGio: vn7(2027, 1, 1, 8, 0), mui: vn), "Hôm qua 23:50")
    XCTAssertEqual(GioHienThi.tin(vn7(2026, 11, 30, 7, 0), bayGio: vn7(2026, 12, 1, 8, 0), mui: vn), "Hôm qua 07:00")
  }

  func testTin_TheoGioGiaDinh() {
    // 17:30 UTC ngày 3/12 = 00:30 ngày 4/12 giờ gia đình ⇒ «hôm nay»
    XCTAssertEqual(GioHienThi.tin(utc(2026, 12, 3, 17, 30), bayGio: nay, mui: vn), "00:30")
    // tên IANA tra được; sai tên thì dùng độ lệch dự phòng; không có gì ⇒ nil (giờ máy)
    XCTAssertEqual(GioHienThi.mui(tz: "Asia/Ho_Chi_Minh", tzPhut: nil)?.identifier, "Asia/Ho_Chi_Minh")
    XCTAssertEqual(GioHienThi.mui(tz: "Khong/Co", tzPhut: 420)?.secondsFromGMT(), 7 * 3600)
    XCTAssertNil(GioHienThi.mui(tz: nil, tzPhut: nil))
    XCTAssertEqual(GioHienThi.tin(utc(2026, 12, 3, 17, 30), bayGio: nay, mui: GioHienThi.mui(tz: "Asia/Ho_Chi_Minh", tzPhut: nil)), "00:30")
  }

  func testKhoaToi_CungNgay_SangMai_NgayMai_XaHon_KhongHan() {
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2026, 12, 4, 22, 30), biet: true, bayGio: nay, mui: vn), "Khoá tới 22:30")
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2026, 12, 5, 6, 30), biet: true, bayGio: nay, mui: vn), "Khoá tới 06:30 sáng mai")
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2026, 12, 5, 14, 0), biet: true, bayGio: nay, mui: vn), "Khoá tới 14:00 ngày mai")
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2026, 12, 7, 6, 30), biet: true, bayGio: nay, mui: vn), "Khoá tới 07/12 06:30")
    XCTAssertEqual(GioHienThi.khoaToi(het: vn7(2027, 1, 2, 6, 30), biet: true, bayGio: nay, mui: vn), "Khoá tới 02/01/2027 06:30")
    XCTAssertEqual(GioHienThi.khoaToi(het: nil, biet: true, bayGio: nay, mui: vn), "Khoá tới khi Ba Mẹ mở")
    // 23:30 UTC 4/12 = 06:30 5/12 giờ gia đình ⇒ sáng mai
    XCTAssertEqual(GioHienThi.khoaToi(het: utc(2026, 12, 4, 23, 30), biet: true, bayGio: nay, mui: vn), "Khoá tới 06:30 sáng mai")
  }

  func testKhoaToi_KhongBietHan_HoacHanDaQua_KhongGhi() {
    XCTAssertNil(GioHienThi.khoaToi(het: nil, biet: false, bayGio: nay, mui: vn))                        // máy chủ cũ không gửi trường
    XCTAssertNil(GioHienThi.khoaToi(het: vn7(2026, 12, 5, 6, 30), biet: false, bayGio: nay, mui: vn))
    XCTAssertNil(GioHienThi.khoaToi(het: vn7(2026, 12, 4, 20, 0), biet: true, bayGio: nay, mui: vn))      // hạn đã qua (chưa đồng bộ lại)
  }

  func testDongBo_DocKhoaHetLucVaTz() throws {
    let coHan = #"{"khoaNgay":true,"khoaHetLuc":"2026-12-04T23:30:00.000Z","tz":"Asia/Ho_Chi_Minh","windows":{"mode":"khoa","locked":true,"lockReason":"khoa","tz":"Asia/Ho_Chi_Minh","tzPhut":420}}"#
    let p = try ApiClient.tachDongBo(Data(coHan.utf8)).policy
    XCTAssertTrue(p.bietHanKhoa)
    XCTAssertEqual(p.khoaHetLuc, utc(2026, 12, 4, 23, 30))
    XCTAssertEqual(p.tz, "Asia/Ho_Chi_Minh"); XCTAssertEqual(p.tzPhut, 420)

    let khongHan = try ApiClient.tachDongBo(Data(#"{"khoaHetLuc":null,"windows":{"mode":"khoa","locked":true}}"#.utf8)).policy
    XCTAssertTrue(khongHan.bietHanKhoa); XCTAssertNil(khongHan.khoaHetLuc)

    let cu = try ApiClient.tachDongBo(Data(#"{"windows":{"mode":"khoa","locked":true}}"#.utf8)).policy
    XCTAssertFalse(cu.bietHanKhoa); XCTAssertNil(cu.tz)

    // trong khối thắng gốc
    let w = try ApiClient.tachDongBo(Data(#"{"khoaHetLuc":null,"windows":{"mode":"khoa","khoaHetLuc":"2026-12-05T01:00:00Z"}}"#.utf8)).policy
    XCTAssertEqual(w.khoaHetLuc, utc(2026, 12, 5, 1, 0))

    let sai = try ApiClient.tachDongBo(Data(#"{"khoaHetLuc":"không phải ngày","windows":{"mode":"khoa"}}"#.utf8)).policy
    XCTAssertFalse(sai.bietHanKhoa)
  }

  func testPolicy_LuuLaiGiuHanKhoa() throws {
    // Policy nhớ trên đĩa (chạy khi mất mạng) giữ cả «không hạn» (null) lẫn hạn có giờ
    for raw in [#"{"mode":"khoa","khoaHetLuc":null,"tz":"Asia/Ho_Chi_Minh","tzPhut":420}"#, #"{"mode":"khoa","khoaHetLuc":"2026-12-05T01:00:00Z"}"#, #"{"mode":"khoa"}"#] {
      let p = try PolicyParser.parse(raw)
      let lai = try PolicyParser.parse(NgayGio.encoder.encode(p))
      XCTAssertEqual(lai.bietHanKhoa, p.bietHanKhoa, raw); XCTAssertEqual(lai.khoaHetLuc, p.khoaHetLuc, raw)
      XCTAssertEqual(lai.tz, p.tz, raw); XCTAssertEqual(lai.tzPhut, p.tzPhut, raw)
    }
  }

  func testThongTinMay_BaDong() {
    XCTAssertEqual(ThongTinMay.dong(ban: "0.1.18", tenMay: "Mac của Bảo Anh", tenBe: "Bảo Anh", nguoiDung: "con").map(\.chu),
                   ["Bản app: 0.1.18", "Tên máy: Mac của Bảo Anh", "Đang dùng: Bảo Anh"])
    XCTAssertEqual(ThongTinMay.dong(ban: "0.1.18", tenMay: "Mac", tenBe: "Bảo Anh", nguoiDung: "ba_me")[2].chu, "Đang dùng: Ba Mẹ")
    XCTAssertEqual(ThongTinMay.dong(ban: "0.1.18", tenMay: "Mac", tenBe: "Bảo Anh", nguoiDung: "chua")[2].chu, "Đang dùng: Chưa có bé nào")   // máy chung chưa ai đăng nhập
    XCTAssertEqual(ThongTinMay.dong(ban: " ", tenMay: nil, tenBe: "", nguoiDung: nil).map(\.chu),
                   ["Bản app: —", "Tên máy: Máy tính này", "Đang dùng: Chưa có bé nào"])
    XCTAssertEqual(ThongTinMay.tieu, "Thông tin máy")
  }
}
