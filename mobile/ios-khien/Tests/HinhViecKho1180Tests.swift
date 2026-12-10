// #1180: app Con iOS hiện đúng hình việc Ba Mẹ chọn trong kho 55 hình (#1166) — mã cũ và việc tự chấm giữ icon như trước.
import XCTest
@testable import ConCore

final class HinhViecKho1180Tests: XCTestCase {
  func testMaKhoRaIcon() {
    XCTAssertEqual(HinhViecKho.ic(hinh: "dan_piano", bangChung: "anh"), "dan_piano")
    XCTAssertEqual(HinhViecKho.ic(hinh: "ve_tranh", bangChung: "xong"), "ve_tranh")
    XCTAssertEqual(HinhViecKho.ic(hinh: "tuoi_cay", bangChung: "anh"), "giot_nuoc")
    XCTAssertEqual(HinhViecKho.ic(hinh: "cho_thu_cung_an", bangChung: nil), "chan_thu")
    XCTAssertEqual(HinhViecKho.ic(hinh: "tap_dan", bangChung: "anh"), "dan_piano")   // bí danh
  }

  func testMaCuTuChamVaMaLaGiuNhuTruoc() {
    // «sach» vừa mã cũ vừa mã kho ⇒ tính là mã kho (như icHinhViec trên main)
    XCTAssertEqual(HinhViecKho.ic(hinh: "sach", bangChung: "anh"), "sach")
    for m in ["ban_chai", "cay", "bat", "choi", "lau", "tim", "camera", "chay"] { XCTAssertNil(HinhViecKho.ic(hinh: m, bangChung: "anh"), m) }
    XCTAssertNil(HinhViecKho.ic(hinh: "dan_piano", bangChung: "tu_dong"))
    XCTAssertNil(HinhViecKho.ic(hinh: "ma_la", bangChung: "anh"))
    XCTAssertNil(HinhViecKho.ic(hinh: nil, bangChung: "anh"))
    XCTAssertNil(HinhViecKho.ic(hinh: "", bangChung: "anh"))
  }

  func testDu55HinhVaCoAnhTrongAppCon() throws {
    XCTAssertEqual(HinhViecKho.kho.count, 55)
    // …/mobile/ios-khien/Tests/HinhViecKho1180Tests.swift → gốc repo = lên 4 cấp
    var u = URL(fileURLWithPath: #filePath)
    for _ in 0..<4 { u.deleteLastPathComponent() }
    let kho = u.appendingPathComponent("agent-ios/TaiNguyen/Diu.xcassets")
    for ic in Set(HinhViecKho.kho.values) {
      XCTAssertTrue(FileManager.default.fileExists(atPath: kho.appendingPathComponent("hv_\(ic).imageset/hv_\(ic).png").path), "thiếu hv_\(ic)")
    }
  }

  func testNhiemVuConDocMaHinh() throws {
    let nv = try JSONDecoder().decode(NhiemVuCon.self, from: Data(#"{"id":"1","ten":"Tập đàn","bangChung":"anh","hinh":"dan_piano"}"#.utf8))
    XCTAssertEqual(HinhViecKho.ic(hinh: nv.hinh, bangChung: nv.bangChung), "dan_piano")
  }
}
