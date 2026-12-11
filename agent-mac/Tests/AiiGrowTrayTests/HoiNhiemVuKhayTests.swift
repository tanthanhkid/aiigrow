// #1136: màn hỏi nhiệm vụ khi mở máy — «Xong» đủ 5 chữ ⇒ co_viec; thiếu ⇒ bước «Con chắc là…» (giữ chữ đã gõ); ba nút + quay lại.
import XCTest
@testable import AiiGrowTray
import AiiGrowCore

@MainActor
final class HoiNhiemVuKhayTests: XCTestCase {
  func testXongDuChuGuiCoViec() {
    let m = HoiNhiemVuModel()
    var gui: [(HoiNhiemVu.LuaChon, String)] = []
    m.tra = { gui.append(($0, $1)) }
    m.noiDung = "Bài tập Toán trang 25"
    m.bamXong()
    XCTAssertEqual(gui.map(\.0), [.coViec])
    XCTAssertEqual(gui.first?.1, "Bài tập Toán trang 25")
    XCTAssertEqual(m.buoc, .ghi)
  }

  func testThieuChuSangBuocChacGiuChu() {
    let m = HoiNhiemVuModel()
    var gui: [(HoiNhiemVu.LuaChon, String)] = []
    m.tra = { gui.append(($0, $1)) }
    m.noiDung = "toán"
    m.bamXong()
    XCTAssertTrue(gui.isEmpty)
    XCTAssertEqual(m.buoc, .chac)
    m.quayLai()
    XCTAssertEqual(m.buoc, .ghi)
    XCTAssertEqual(m.noiDung, "toán", "quay lại vẫn giữ chữ")
    m.noiDung = ""
    m.bamXong()
    XCTAssertEqual(m.buoc, .chac, "để trống ⇒ hỏi lại")
    m.chon(.deSau)
    XCTAssertEqual(gui.map(\.0), [.deSau])
  }

  func testBaMeMoMayKhongGuiTraLoi() {
    let m = HoiNhiemVuModel()
    var gui: [HoiNhiemVu.LuaChon] = []
    var baMe = 0
    m.tra = { lc, _ in gui.append(lc) }
    m.baMe = { baMe += 1 }
    m.noiDung = "Bài tập Toán trang 25"
    m.baMeMo()
    XCTAssertEqual(baMe, 1)
    XCTAssertTrue(gui.isEmpty, "Ba Mẹ mở máy ⇒ không ghi câu trả lời thay bé")
  }
}
