// #903: bản chép Swift (iOS) của tinhBoSo chạy HẾT bảng ca chung server/lib/test-fixtures/bo-so-ca.json (cùng bảng với server, mobile, Windows, Android).
import XCTest
@testable import ConCore

final class BoSoTests: XCTestCase {
  static func bangCa() throws -> [[String: Any]] {
    // …/mobile/ios-khien/Tests/BoSoTests.swift → gốc repo = lên 4 cấp
    var u = URL(fileURLWithPath: #filePath)
    for _ in 0..<4 { u.deleteLastPathComponent() }
    let f = u.appendingPathComponent("server/lib/test-fixtures/bo-so-ca.json")
    let d = try Data(contentsOf: f)
    return try XCTUnwrap(try JSONSerialization.jsonObject(with: d) as? [[String: Any]])
  }
  static func gh(_ v: Any?) -> GioiHanSo? {
    guard let o = v as? [String: Any] else { return nil }
    let d = { (k: String) in (o[k] as? NSNumber)?.doubleValue }
    return GioiHanSo(apDung: (o["apDung"] as? Bool) ?? false, phutToiDa: d("phutToiDa"), conNgay: d("conNgay"), conLuot: d("conLuot"), ngayPhut: d("ngayPhut"),
                     lyDoKhoa: o["lyDoKhoa"] as? String, nghiDenGio: o["nghiDenGio"] as? String)
  }

  func testBangCaChung() throws {
    let ca = try Self.bangCa()
    XCTAssertGreaterThanOrEqual(ca.count, 15)
    for c in ca {
      let ten = c["ten"] as? String ?? "?"
      let vao = try XCTUnwrap(c["vao"] as? [String: Any]), ra = try XCTUnwrap(c["ra"] as? [String: Any])
      let n = { (k: String) in (vao[k] as? NSNumber)?.doubleValue ?? 0 }
      let b = QuyDoiSao.tinhBoSo(tong: n("tong"), no: n("no"), daChoi: n("daChoi"), gioiHan: Self.gh(vao["gioiHan"]))
      let so = { (k: String) in (ra[k] as? NSNumber).map { Int($0.doubleValue) } }
      if let x = so("sao") { XCTAssertEqual(b.sao, x, ten) }
      if let x = so("no") { XCTAssertEqual(b.no, x, ten) }
      if let x = so("saoVayChuaTieu") { XCTAssertEqual(b.saoVayChuaTieu, x, ten) }
      if let x = so("daChoi") { XCTAssertEqual(b.daChoi, x, ten) }
      if let x = so("saoTru") { XCTAssertEqual(b.saoTru, x, ten) }
      if let x = so("phutChoiDuoc") { XCTAssertEqual(b.phutChoiDuoc, x, ten) }
      if let x = so("saoBiGiu") { XCTAssertEqual(b.saoBiGiu, x, ten) }
      if let x = so("gioiHanNgay") { XCTAssertEqual(b.gioiHanNgay, x, ten) }
      if ra.keys.contains("conNgay") { XCTAssertEqual(b.conNgay, so("conNgay"), ten) }
      if ra.keys.contains("lyDo") { XCTAssertEqual(b.lyDo, ra["lyDo"] as? String, ten) }
      if let x = ra["hetSao"] as? Bool { XCTAssertEqual(b.hetSao, x, ten) }
      if let x = ra["choiDuoc"] as? Bool { XCTAssertEqual(b.choiDuoc, x, ten) }
      if let x = ra["cauCon"] as? String { XCTAssertEqual(b.cau.con, x, ten) }
      if let x = ra["cauPhut"] as? String { XCTAssertEqual(b.cau.phut, x, ten) }
    }
  }

  /// Hai giới hạn bằng nhau ⇒ giới hạn NGÀY (máy chủ: theoLuot = conLuot < conNgay); hết cả hai ⇒ het_gio_ngay (không «đang nghỉ»).
  func testHaiGioiHanBangNhau() {
    let b = QuyDoiSao.tinhBoSo(tong: 50, no: 0, daChoi: 0, gioiHan: GioiHanSo(phutToiDa: 12, conNgay: 12, conLuot: 12, ngayPhut: 60))
    XCTAssertEqual(b.lyDo, "gioi_han_ngay")
    XCTAssertEqual(b.cau.con, "còn 50 sao · hôm nay chơi được 12 phút (theo giới hạn giờ chơi)")
    let l = QuyDoiSao.tinhBoSo(tong: 50, no: 0, daChoi: 0, gioiHan: GioiHanSo(phutToiDa: 11, conNgay: 12, conLuot: 11, ngayPhut: 60))
    XCTAssertEqual(l.lyDo, "gioi_han_luot")
    let g = ChinhSach.GioiHan(ngayPhut: 60, conNgay: 5, luotPhut: 30, conLuot: 5)
    let r = g.hieuLuc(saoThat: 20, daChoiSauDongBo: 5, now: Date(timeIntervalSince1970: 0), tz: "Asia/Ho_Chi_Minh", moc: nil)
    XCTAssertEqual(r?.gh.lyDoKhoa, "het_gio_ngay")
  }

  /// Đếm lùi offline: 49 sao, giới hạn ngày còn 38, chơi tại máy 5 phút ⇒ 44 sao · 33 phút; d = 0 ⇒ nguyên văn máy chủ.
  func testDemLuiOffline() {
    let goc = QuyDoiSao.tinhBoSo(tong: 49, no: 0, daChoi: 7, gioiHan: GioiHanSo(phutToiDa: 38, conNgay: 38, ngayPhut: 45))
    XCTAssertEqual(goc.demLui(daChoi: 0), goc)
    XCTAssertEqual(goc.demLui(daChoi: 0).cau.con, "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)")
    let gh = ChinhSach.GioiHan(ngayPhut: 45, conNgay: 38).gioiHanSo.truPhut(5)
    let sau = goc.demLui(daChoi: 5, gioiHan: gh)
    XCTAssertEqual(sau.cau.con, "còn 44 sao · hôm nay chơi được 33 phút (theo giới hạn giờ chơi)")
    XCTAssertEqual(sau.sao, 44); XCTAssertEqual(sau.phutChoiDuoc, 33); XCTAssertEqual(sau.daChoi, 12)
    XCTAssertEqual(goc.demLui(daChoi: 5).cau.con, sau.cau.con)
    XCTAssertEqual(QuyDoiSao.tinhBoSo(tong: 20, no: 0, daChoi: 0).demLui(daChoi: 5).cau.con, "còn 15 sao = 15 phút chơi")
    let luot = QuyDoiSao.tinhBoSo(tong: 34, no: 0, daChoi: 6, gioiHan: GioiHanSo(phutToiDa: 4, conNgay: nil, conLuot: 4)).demLui(daChoi: 1)
    XCTAssertEqual(luot.lyDo, "gioi_han_luot"); XCTAssertEqual(luot.phutChoiDuoc, 3); XCTAssertEqual(luot.sao, 33)
    let het = goc.demLui(daChoi: 38, gioiHan: ChinhSach.GioiHan(ngayPhut: 45, conNgay: 0, lyDoKhoa: "het_gio_ngay").gioiHanSo)
    XCTAssertEqual(het.sao, 11); XCTAssertEqual(het.phutChoiDuoc, 0); XCTAssertEqual(het.lyDo, "het_gio_ngay")
  }

  /// Máy chủ có `so` ⇒ đọc nguyên; máy chủ cũ ⇒ dựng bằng cùng công thức từ trường cũ; `so` thiếu trường không làm hỏng cả khối.
  func testDocSoVaMayChuCu() throws {
    let j = #"{"sao":49,"no":0,"phutCon":38,"saoTieuDuoc":49,"hetSao":false,"so":{"sao":49,"no":0,"saoVayChuaTieu":0,"daChoi":7,"saoTru":7,"phutChoiDuoc":38,"saoBiGiu":11,"lyDo":"gioi_han_ngay","gioiHanNgay":45,"conNgay":38,"hetSao":false,"choiDuoc":true,"cau":{"sao":"49 sao","phut":"hôm nay chơi được 38 phút (theo giới hạn giờ chơi)","con":"còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)","daChoi":"Hôm nay đã chơi 7 phút · −7 sao","no":null}}}"#
    let s = try JSONDecoder().decode(ChinhSach.SaoCon.self, from: Data(j.utf8))
    XCTAssertEqual(s.so?.phutChoiDuoc, 38)
    XCTAssertEqual(s.boSo.cau.con, "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)")
    XCTAssertEqual(s.saoThat, 49)
    let cu = try JSONDecoder().decode(ChinhSach.SaoCon.self, from: Data(#"{"sao":49,"phutCon":38,"saoTieuDuoc":49}"#.utf8))
    XCTAssertNil(cu.so)
    XCTAssertEqual(cu.boSo.sao, 49); XCTAssertEqual(cu.boSo.phutChoiDuoc, 38); XCTAssertEqual(cu.boSo.lyDo, "gioi_han_ngay")
    let rat = try JSONDecoder().decode(ChinhSach.SaoCon.self, from: Data(#"{"sao":18,"phutCon":18}"#.utf8))
    XCTAssertEqual(rat.boSo.cau.con, "còn 18 sao = 18 phút chơi")
    let thieu = try JSONDecoder().decode(ChinhSach.SaoCon.self, from: Data(#"{"sao":9,"phutCon":9,"so":{"sao":9}}"#.utf8))
    XCTAssertEqual(thieu.boSo.cau.con, "còn 9 sao = 9 phút chơi")
  }
}
