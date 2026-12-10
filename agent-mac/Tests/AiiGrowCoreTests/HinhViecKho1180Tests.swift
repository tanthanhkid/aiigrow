// #1180: app Con Mac hiện đúng hình việc Ba Mẹ chọn trong kho 55 hình (#1166) — mã cũ và việc tự chấm giữ như trước (thẻ không hình).
import XCTest
@testable import AiiGrowCore

final class HinhViecKho1180Tests: XCTestCase {
  func testDocMaHinhTuMayChu() {
    let v = HvNhiemVu(["id": "1", "ten": "Tập đàn", "bangChung": "anh", "hinh": "dan_piano"])
    XCTAssertEqual(v.hinh, "dan_piano")
    XCTAssertEqual(v.icHinh, "dan_piano")
    XCTAssertEqual(HvNhiemVu(["id": "2", "ten": "Tưới cây", "hinh": "tuoi_cay"]).icHinh, "giot_nuoc")
    XCTAssertEqual(HvNhiemVu(["id": "3", "ten": "Cho mèo ăn", "hinh": "cho_thu_cung_an"]).icHinh, "chan_thu")
    XCTAssertEqual(HvNhiemVu(["id": "4", "ten": "Tập đàn", "hinh": "tap_dan"]).icHinh, "dan_piano")   // bí danh
  }

  func testMaCuTuChamVaKhongMaGiuNhuTruoc() {
    // «sach» vừa mã cũ vừa mã kho ⇒ tính là mã kho (như icHinhViec trên main)
    XCTAssertEqual(HvNhiemVu(["hinh": "sach"]).icHinh, "sach")
    for m in ["ban_chai", "cay", "bat", "choi", "lau", "tim", "camera"] { XCTAssertNil(HvNhiemVu(["hinh": m]).icHinh, m) }
    XCTAssertNil(HvNhiemVu(["hinh": "dan_piano", "bangChung": "tu_dong"]).icHinh)
    XCTAssertNil(HvNhiemVu(["hinh": NSNull()]).icHinh)
    XCTAssertNil(HvNhiemVu([:]).icHinh)
    XCTAssertNil(HvNhiemVu(["hinh": "ma_la"]).icHinh)
  }

  func testDu55HinhVaCoAnh() {
    XCTAssertEqual(HinhViecKho.kho.count, 55)
    // …/agent-mac/Tests/AiiGrowCoreTests/HinhViecKho1180Tests.swift → agent-mac = lên 3 cấp
    var u = URL(fileURLWithPath: #filePath)
    for _ in 0..<3 { u.deleteLastPathComponent() }
    let thuMuc = u.appendingPathComponent("Sources/AiiGrowTray/HinhViec")
    for ic in Set(HinhViecKho.kho.values) {
      XCTAssertTrue(FileManager.default.fileExists(atPath: thuMuc.appendingPathComponent(ic + ".png").path), "thiếu HinhViec/\(ic).png")
    }
  }
}
