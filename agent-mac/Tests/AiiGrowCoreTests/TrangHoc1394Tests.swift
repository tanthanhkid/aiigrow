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

  func testTheLoaiDiQuaChuan() {
    let a = AppMay(khoa: "org.khan", muc: "org.khan", ten: "Khan", nguon: "applications", theLoai: " public.app-category.education ")
    XCTAssertEqual(DanhSachApp.chuan([a]).ds.first?.theLoai, "public.app-category.education")
  }
}
