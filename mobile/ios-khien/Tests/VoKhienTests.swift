// Lớp vỏ module native `aiigrow-khien` (#1070): datMay / dongBo / layXinTuManChan / soApp với bản giả (như ApiVaDongBoTests).
import XCTest
@testable import ConCore

final class TokenGia: KhoToken {
  var t: String?
  init(_ t: String? = nil) { self.t = t }
  func doc() -> String? { t }
  func ghi(_ token: String?) { t = token }
}

/// Trả nhip, nhưng trong lúc «đang chờ mạng» máy được ghép token khác.
final class VanChuyenDoiToken: VanChuyen {
  let token: TokenGia; let moi: String; let tra: (Data, Int)
  init(token: TokenGia, moi: String, tra: (Data, Int)) { self.token = token; self.moi = moi; self.tra = tra }
  func gui(_ req: URLRequest) async throws -> (Data, Int) {
    if req.url!.path == "/api/device/nhip" { token.t = moi; return tra }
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
    XCTAssertNil(token.t); XCTAssertNil(kho.data(Khoa.keHoach))      // 401: máy đã rời gia đình ⇒ không còn luật nào áp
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

  func testDoiTokenTrongLucDongBoGiuTokenMoi() async {
    token.t = "cu"
    let v = VoKhien(kho: kho, khien: khien, lich: lich, uyQuyen: uq, chon: ChonGia(), token: token, phienBan: "p",
                    vanChuyen: VanChuyenDoiToken(token: token, moi: "moi", tra: (nhipMau(), 200)))
    let kq = await v.dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertEqual(kq, KetQuaVo(ok: false, loi: "da_doi_may"))
    XCTAssertEqual(token.t, "moi")
  }

  func testLoi401ChoTokenCuKhongXoaTokenMoi() async {
    token.t = "cu"
    let v = VoKhien(kho: kho, khien: khien, lich: lich, uyQuyen: uq, chon: ChonGia(), token: token, phienBan: "p",
                    vanChuyen: VanChuyenDoiToken(token: token, moi: "moi", tra: (#"{"error":"token_sai","message":"x"}"#.data(using: .utf8)!, 401)))
    let kq = await v.dongBo(nguon: "nen", now: vn(26, 10))
    XCTAssertEqual(kq, KetQuaVo(ok: false, loi: "da_doi_may"))
    XCTAssertEqual(token.t, "moi")
  }

  func testDatMayNullGoKhienDungLichXoaKeHoach() async {
    token.t = "tk"
    vc.tra["POST /api/device/nhip"] = (nhipMau(), 200)
    _ = await vo().dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertNotNil(kho.data(Khoa.keHoach))
    kho.ghi(Data("x".utf8), Khoa.chonGiaiTri)
    vo().datMay(token: nil, mayChu: "https://aiigrow.aiilab.vn")
    XCTAssertNil(token.t); XCTAssertNil(kho.data(Khoa.chonGiaiTri)); XCTAssertNil(kho.data(Khoa.mayChu))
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
    XCTAssertEqual(khien.go, 1, "không để máy khoá khi không còn ai mở được")
    XCTAssertEqual(lich.dung, 1)
  }

  func testMayBiGoTrongLucDangKhoaThiMoVaGiuAppDaChon() async {
    vo().datMay(token: "tk", mayChu: "")
    kho.ghi(Data("x".utf8), Khoa.chonGiaiTri)
    vc.tra["POST /api/device/nhip"] = (nhipMau(khoaNgay: true, giaiTriDuocMo: false), 200)
    _ = await vo().dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertEqual(khien.lan.last?.muc, .moiApp)
    let truoc = khien.go
    vc.tra["POST /api/device/nhip"] = (#"{"error":"token_sai","message":"x"}"#.data(using: .utf8)!, 401)
    _ = await vo().dongBo(nguon: "nen", now: vn(26, 11))
    XCTAssertEqual(khien.go, truoc + 1)
    XCTAssertNil(kho.data(Khoa.keHoach)); XCTAssertNotNil(kho.data(Khoa.chonGiaiTri))
  }

  func testMatMangDangKyLaiDoPhutChoNguoiMoi() async {
    vo().datMay(token: "tk", mayChu: "")
    _ = await vo().dongBo(nguon: "tay", now: vn(26, 10))      // không có phản hồi ⇒ mất mạng
    XCTAssertEqual(lich.doiLai, 1)
  }


  func testGhepLaiGiuAppDaChon() {
    kho.ghi(Data("x".utf8), Khoa.chonGiaiTri)
    vo().datMay(token: "moi", mayChu: "https://aiigrow.aiilab.vn")
    XCTAssertNotNil(kho.data(Khoa.chonGiaiTri))
  }

  func testDongBoDungBiMatOffline() async {
    token.t = "tk"
    vc.tra["POST /api/device/nhip"] = (nhipMau(), 200)
    var daDoc = false
    let v = VoKhien(kho: kho, khien: khien, lich: lich, uyQuyen: uq, chon: ChonGia(), token: token, phienBan: "p", vanChuyen: vc,
                    docBiMatOffline: { daDoc = true; return "bi-mat-thu" }, luuBiMatOffline: { _ in })
    _ = await v.dongBo(nguon: "bat", now: vn(26, 10))
    XCTAssertTrue(daDoc)
    XCTAssertNotNil(vc.da.first { $0.url!.path == "/api/device/nhip" }.flatMap { try? JSONSerialization.jsonObject(with: $0.httpBody ?? Data()) as? [String: Any] }?["maOfflineVan"])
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

  // #1096 mã Ba Mẹ khi mất mạng: chỉ kiểm (mọi biến thể, không theo số phút trong mã) ⇒ vé một lượt ⇒ Ba Mẹ chọn số phút / đến khi kết thúc
  func voBiMat(_ bm: String? = "bimat-thu") -> VoKhien {
    VoKhien(kho: kho, khien: khien, lich: lich, uyQuyen: uq, chon: ChonGia(), token: token, phienBan: "p", vanChuyen: vc, docBiMatOffline: { bm })
  }

  func testMaBaMeOfflineKiemRoiMoChoBaMe() {
    let t = vn(26, 10), v = voBiMat()
    token.t = "tk1"
    XCTAssertNil(v.moChoBaMeOffline(phut: 30, now: t), "chưa kiểm mã ⇒ không mở")
    XCTAssertEqual(v.kiemMaBaMeOffline("000000", now: t), KetQuaKiemBaMe(kq: .sai, conLan: 4))
    let ma = MaOffline.ma(MaOffline.biMatPhut("bimat-thu", 15), now: t)
    XCTAssertEqual(v.kiemMaBaMeOffline(ma, now: t).kq, .dung)
    XCTAssertEqual(v.kiemMaBaMeOffline(ma, now: t.addingTimeInterval(30)).kq, .daDung, "mỗi mã một lượt")
    XCTAssertNil(kho.doc(PhienMay.self, Khoa.phienMay), "kiểm xong chưa đổi gì trên máy")
    let den = v.moChoBaMeOffline(phut: 45, now: t.addingTimeInterval(60))
    XCTAssertEqual(den, t.addingTimeInterval(60 + 45 * 60), "theo số phút Ba Mẹ đặt, không theo 15 phút trong mã")
    XCTAssertNil(v.moChoBaMeOffline(phut: 45, now: t.addingTimeInterval(70)), "vé một lượt")
    let ph = kho.doc(PhienMay.self, Khoa.phienMay)
    XCTAssertEqual(ph?.loai, .baMe); XCTAssertEqual(ph?.offline, true); XCTAssertEqual(ph?.baMeDen, den)
    XCTAssertEqual(kho.doc(MoTamOffline.self, Khoa.moTamOffline)?.hanMo(t.addingTimeInterval(120)), den)
    XCTAssertTrue((kho.doc([SuKienMay].self, Khoa.suKienCho) ?? []).contains { $0.loai == "mo_ma_offline" && $0.chiTiet["ba_me"] == "1" })
    v.ketThucBaMeOffline(now: t.addingTimeInterval(600))
    XCTAssertEqual(kho.doc(PhienMay.self, Khoa.phienMay)?.loai, .chua, "Kết thúc phiên ⇒ Ai đang dùng máy?")
    XCTAssertEqual(kho.doc([ViecChoMang].self, Khoa.viecChoMang)?.map(\.loai), ["khoa_lai"], "có mạng lại phát khoa-lai trước nhip")
    v.boViecPhien()
    XCTAssertNil(kho.doc([ViecChoMang].self, Khoa.viecChoMang), "bé vào qua máy chủ ⇒ bỏ khoa_lai cũ")
    XCTAssertNil(kho.doc(MoTamOffline.self, Khoa.moTamOffline)?.hanMo(t.addingTimeInterval(601)))
    // đến khi kết thúc = 24 giờ
    let t2 = t.addingTimeInterval(3600)
    XCTAssertEqual(v.kiemMaBaMeOffline(MaOffline.ma("bimat-thu", now: t2), now: t2).kq, .dung)
    v.ketThucBaMeOffline(now: t2.addingTimeInterval(-60))      // phiên trước kết thúc offline ⇒ khoa_lai chờ
    XCTAssertEqual(v.moChoBaMeOffline(phut: nil, now: t2), t2.addingTimeInterval(24 * 3600))
    XCTAssertNil(kho.doc([ViecChoMang].self, Khoa.viecChoMang), "mở phiên mới ⇒ bỏ khoa_lai cũ")
    XCTAssertEqual(v.phienBaMeOffline(now: t2.addingTimeInterval(60))?.denKhiKetThuc, true, "app mở lại vẫn thấy phiên offline")
    // máy chủ từ chối: chỉ kết thúc khi máy còn đúng phiên offline, không xếp khoa_lai
    v.ketThucBaMeOffline(xepKhoaLai: false, chiPhienOffline: true, now: t2.addingTimeInterval(120))
    XCTAssertNil(v.phienBaMeOffline(now: t2.addingTimeInterval(121)))
    XCTAssertNil(kho.doc([ViecChoMang].self, Khoa.viecChoMang))
    VaoMay.luuPhien(PhienMay(loai: .con, conId: "c1", luc: t2.addingTimeInterval(130)), kho: kho)
    v.ketThucBaMeOffline(xepKhoaLai: false, chiPhienOffline: true, now: t2.addingTimeInterval(140))
    XCTAssertEqual(kho.doc(PhienMay.self, Khoa.phienMay)?.loai, .con, "bé đang dùng không bị đá")
    // vé quá 10 phút không dùng được
    let t3 = t.addingTimeInterval(7200)
    XCTAssertEqual(v.kiemMaBaMeOffline(MaOffline.ma(MaOffline.biMatPhut("bimat-thu", 30), now: t3), now: t3).kq, .dung)
    XCTAssertNil(v.moChoBaMeOffline(phut: 10, now: t3.addingTimeInterval(601)))
  }

  func testMaBaMeOfflineSaiNamLanChoVaChuaCoBiMat() {
    let t = vn(26, 10), v = voBiMat()
    for i in 1...4 { XCTAssertEqual(v.kiemMaBaMeOffline("00000\(i)", now: t).conLan, 5 - i) }
    let r = v.kiemMaBaMeOffline("000009", now: t)
    XCTAssertEqual(r.kq, .sai); XCTAssertEqual(r.conLan, 0); XCTAssertEqual(r.choGiay, 600)
    XCTAssertEqual(v.kiemMaBaMeOffline(MaOffline.ma("bimat-thu", now: t), now: t.addingTimeInterval(5)).kq, .choThuLai, "đang chờ ⇒ mã đúng cũng chưa nhận")
    XCTAssertEqual(voBiMat(nil).kiemMaBaMeOffline("123456", now: t).kq, .chuaCoBiMat)
    // mã đã dùng qua máy chủ ⇒ mất mạng không nhận lại
    let t4 = t.addingTimeInterval(3 * 3600), ma = MaOffline.ma("bimat-thu", now: t4)
    v.ghiMaBaMeDaDung(ma, now: t4)
    XCTAssertEqual(v.kiemMaBaMeOffline(ma, now: t4.addingTimeInterval(60)).kq, .daDung)
    XCTAssertEqual(KetQuaKiemBaMe(kq: .sai, conLan: 2).tuDien["kq"] as? String, "sai")
  }
}
