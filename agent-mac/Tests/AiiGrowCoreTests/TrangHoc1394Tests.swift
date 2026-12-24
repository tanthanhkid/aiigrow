// #1394: máy chủ gửi mục trang học một nhãn «edu» (mọi trang .edu) — bộ làm sạch tên miền nhận riêng mục này; app gửi kèm thể loại.
import XCTest
@testable import AiiGrowCore

final class TrangHoc1394Tests: XCTestCase {
  func testNhanMucEduMotNhan() {
    XCTAssertEqual(ChinhSachWeb.sach("EDU"), "edu")
    XCTAssertEqual(ChinhSachWeb.sach("*.edu"), "edu")
    XCTAssertNil(ChinhSachWeb.sach("com"), "nhãn trơn khác vẫn bỏ")
    XCTAssertEqual(ChinhSachWeb.sach("edu.vn"), "edu.vn")
  }

  /// #1395: «edu» tới URLAllowlist nguyên dạng một nhãn (Chromium so theo ranh giới nhãn, mục dài hơn thắng); trang con bị chặn vẫn ở URLBlocklist.
  func testEduVaoChinhSachTrinhDuyet() throws {
    let j = #"{"cheDo":"chi_cho_phep","chan":["vio.edu.vn","mit.edu"],"cho":["edu","edu.vn","com","vn"]}"#
    let w = try JSONDecoder().decode(ChinhSachWeb.self, from: Data(j.utf8))
    XCTAssertEqual(w.cho, ["edu", "edu.vn"])
    let kq = ChinhSachTrinhDuyet.lap(w, mayChuHost: "aiigrow.vn")
    XCTAssertEqual(kq.chan, ["*", "mit.edu", "vio.edu.vn"])
    XCTAssertTrue(kq.cho.contains("edu") && kq.cho.contains("edu.vn"))
    XCTAssertFalse(kq.cho.contains("*.edu") || kq.cho.contains(".edu"))
  }

  func testTheLoaiDiQuaChuan() {
    let a = AppMay(khoa: "org.khan", muc: "org.khan", ten: "Khan", nguon: "applications", theLoai: " public.app-category.education ")
    XCTAssertEqual(DanhSachApp.chuan([a]).ds.first?.theLoai, "public.app-category.education")
  }
}
