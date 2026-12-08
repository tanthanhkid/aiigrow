// Lớp vỏ module native `aiigrow-khien` (#1070): datMay / dongBo / layXinTuManChan / soApp với bản giả (như ApiVaDongBoTests).
import XCTest
@testable import ConCore

final class TokenGia: KhoToken {
  var t: String?
  init(_ t: String? = nil) { self.t = t }
  func doc() -> String? { t }
  func ghi(_ token: String?) { t = token }
}

/// Trả nhip, nhưng trong lúc «đang chờ mạng» thì máy bị rời gia đình (token xoá).
final class VanChuyenDatMayGiua: VanChuyen {
  let token: TokenGia; let tra: Data
  init(token: TokenGia, tra: Data) { self.token = token; self.tra = tra }
  func gui(_ req: URLRequest) async throws -> (Data, Int) {
    if req.url!.path == "/api/device/nhip" { token.t = nil; return (tra, 200) }
    throw URLError(.notConnectedToInternet)
  }
}

final class VoKhienTests: XCTestCase {
  var vc = VanChuyenGia(), kho = KhoBoNho(), khien = KhienGia(), lich = LichGia(), uq = UyQuyenGia(), token = TokenGia()

  func vo(phienBan: String = "app-ios-0.1.0") -> VoKhien {
    VoKhien(kho: kho, khien: khien, lich: lich, uyQuyen: uq, chon: ChonGia(), token: token, phienBan: phienBan, vanChuyen: vc)
  }

  func testPhienBanVaQuyen() {
    XCTAssertEqual(VoKhien.phienBanApp("0.1.0"), "app-ios-0.1.0")
    XCTAssertEqual(VoKhien.phienBanApp(nil), "app-ios-0")
    XCTAssertEqual(VoKhien.quyenTu("approved"), "duoc")
    XCTAssertEqual(VoKhien.quyenTu("denied"), "tu_choi")
    XCTAssertEqual(VoKhien.quyenTu("notDetermined"), "chua")
    XCTAssertEqual(VoKhien.quyenTu("khong_ho_tro"), "khong_ho_tro")
  }

  func testChuaCoTokenKhongGoiMang() async {
    let kq = await vo().dongBo(nguon: "tay", now: vn(26, 10))
    XCTAssertEqual(kq, KetQuaVo(ok: false, chuaGhep: true))
    XCTAssertTrue(vc.da.isEmpty)
  }

  func testDatMayRoiDongBoGuiPhienBanAppVaMayChu() async {
    vo().datMay(token: " tk1 ", mayChu: "https://thu.aiigrow.vn")
    XCTAssertEqual(token.t, "tk1")
    XCTAssertEqual(kho.doc(String.self, Khoa.mayChu), "https://thu.aiigrow.vn")
    vc.tra["POST /api/device/nhip"] = (nhipMau(), 200)
    let kq = await vo().dongBo(nguon: "tay", now: vn(26, 10))
    XCTAssertEqual(kq, KetQuaVo(ok: true, khienLyDo: "ngoai_gio"))
    XCTAssertEqual(kq.tuDien["ok"] as? Bool, true); XCTAssertNil(kq.tuDien["chuaGhep"])
    XCTAssertEqual(vc.da[0].url?.host, "thu.aiigrow.vn")
    XCTAssertEqual(vc.da[0].value(forHTTPHeaderField: "Authorization"), "Bearer tk1")
    XCTAssertEqual(vc.than(0)["phienBan"] as? String, "app-ios-0.1.0")
    XCTAssertEqual(vc.than(0)["nguon"] as? String, "tay")
    XCTAssertEqual(khien.lan.last?.lyDo, .ngoaiGio)
    XCTAssertNotNil(kho.doc(KeHoach.self, Khoa.keHoach))
  }

  func testMayChuSaiThiGiuMacDinh() {
    vo().datMay(token: "tk", mayChu: "khong phai url")
    XCTAssertNil(kho.data(Khoa.mayChu))
    vo().datMay(token: "tk", mayChu: "httpx://aiigrow.aiilab.vn")
    XCTAssertNil(kho.data(Khoa.mayChu))
  }

  func testSau401GhepGiaDinhKhacQuenTrangThaiCu() async {
    token.t = "a"
    vc.tra["POST /api/device/nhip"] = (nhipMau(), 200)
    _ = await vo().dongBo(nguon: "bat", now: vn(26, 10))
    kho.luu(vn(26, 9), Khoa.xinTuManChan)
    vc.tra["POST /api/device/nhip"] = (#"{"error":"token_sai","message":"x"}"#.data(using: .utf8)!, 401)
    _ = await vo().dongBo(nguon: "nen", now: vn(26, 11))
    XCTAssertNil(token.t); XCTAssertNotNil(kho.data(Khoa.keHoach))   // 401: giữ kế hoạch (khiên theo luật cũ)
    vo().datMay(token: "b", mayChu: "")
    XCTAssertEqual(token.t, "b")
    XCTAssertNil(kho.data(Khoa.keHoach)); XCTAssertNil(kho.data(Khoa.xinTuManChan))
  }

  func testDoiTokenXoaHangChoCoPin() {
    let cho = KhoBoNho(); cho.ghi(Data("x".utf8), Khoa.viecChoMang)
    token.t = "a"
    VoKhien(kho: kho, khien: khien, lich: lich, uyQuyen: uq, chon: ChonGia(), token: token, phienBan: "p", vanChuyen: vc, khoCho: cho)
      .datMay(token: "b", mayChu: "")
    XCTAssertNil(cho.data(Khoa.viecChoMang))
  }

  func testDatMayNullTrongLucDongBoThiGoLai() async {
    token.t = "tk"
    let vcCham = VanChuyenDatMayGiua(token: token, tra: nhipMau())
    let v = VoKhien(kho: kho, khien: khien, lich: lich, uyQuyen: uq, chon: ChonGia(), token: token, phienBan: "p", vanChuyen: vcCham)
    let kq = await v.dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertEqual(kq.chuaGhep, true); XCTAssertEqual(kq.ok, false)
    XCTAssertNil(kho.data(Khoa.keHoach)); XCTAssertNil(kho.data(Khoa.khienDangAp))
    XCTAssertGreaterThanOrEqual(khien.go, 1); XCTAssertGreaterThanOrEqual(lich.dung, 1)
  }

  func testDatMayNullGoKhienDungLichXoaKeHoach() async {
    token.t = "tk"
    vc.tra["POST /api/device/nhip"] = (nhipMau(), 200)
    _ = await vo().dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertNotNil(kho.data(Khoa.keHoach))
    vo().datMay(token: nil, mayChu: "https://aiigrow.aiilab.vn")
    XCTAssertNil(token.t)
    XCTAssertEqual(khien.go, 1); XCTAssertEqual(lich.dung, 1)
    XCTAssertNil(kho.data(Khoa.keHoach)); XCTAssertNil(kho.data(Khoa.khienDangAp)); XCTAssertNil(kho.data(Khoa.lanDongBo))
  }

  func testDoiTokenQuenLanGhepCu() async {
    token.t = "cu"
    vc.tra["POST /api/device/nhip"] = (nhipMau(), 200)
    _ = await vo().dongBo(nguon: "bat", now: vn(26, 10))
    vo().datMay(token: "cu", mayChu: "")            // cùng token ⇒ giữ nguyên
    XCTAssertNotNil(kho.data(Khoa.keHoach)); XCTAssertEqual(khien.go, 0)
    vo().datMay(token: "moi", mayChu: "")
    XCTAssertEqual(token.t, "moi"); XCTAssertNil(kho.data(Khoa.keHoach)); XCTAssertEqual(khien.go, 1)
  }

  func testMayBiGo401QuenToken() async {
    token.t = "tk"
    vc.tra["POST /api/device/nhip"] = (#"{"error":"token_sai","message":"Máy chưa ghép"}"#.data(using: .utf8)!, 401)
    let kq = await vo().dongBo(nguon: "nen", now: vn(26, 10))
    XCTAssertEqual(kq, KetQuaVo(ok: false, loi: "chua_ghep", chuaGhep: true))
    XCTAssertNil(token.t)
  }

  func testLenhGoTuXaBaoDaGo() async {
    token.t = "tk"
    vc.tra["POST /api/device/nhip"] = (nhipMau(lenh: #"[{"id":"L1","loai":"go"}]"#), 200)
    vc.tra["POST /api/device/lenh/L1/xong"] = ("{}".data(using: .utf8)!, 200)
    let kq = await vo().dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertEqual(kq, KetQuaVo(ok: true, chuaGhep: true, daGo: true))
    XCTAssertNil(token.t); XCTAssertEqual(khien.go, 1)
  }

  func testMatMangVanApTheoKeHoachDaNho() async {
    token.t = "tk"
    vc.tra["POST /api/device/nhip"] = (nhipMau(), 200)
    _ = await vo().dongBo(nguon: "bat", now: vn(26, 10))
    vc.tra = [:]
    let kq = await vo().dongBo(nguon: "nen", now: vn(26, 17, 30))
    XCTAssertEqual(kq.ok, false); XCTAssertEqual(kq.loi, "mang"); XCTAssertEqual(kq.khienLyDo, "khong")
    XCTAssertEqual(khien.lan.last?.muc, .khong)
    XCTAssertEqual(token.t, "tk")
  }

  func testXinTuManChanDocMotLan() {
    XCTAssertNil(vo().layXinTuManChan())
    let luc = vn(26, 9)
    kho.luu(luc, Khoa.xinTuManChan); kho.luu("vay", Khoa.xinTuManChanLoai)
    let x = vo().layXinTuManChan()
    XCTAssertEqual(x?.luc, luc); XCTAssertEqual(x?.loai, "vay")
    XCTAssertNil(vo().layXinTuManChan())
    XCTAssertNil(kho.data(Khoa.xinTuManChanLoai))
  }

  func testSoApp() {
    XCTAssertEqual(vo().soApp(), ["hoc": 3, "giaiTri": 5, "chan": 1])
  }
}
