// #1020 (thuộc #1017) «Tệp trên máy» trên Mac: kiểm `muc` theo hợp đồng, băm, lập URLAllowlist theo băm, chặn kẽ khớp TIỀN TỐ của Chromium
// (cho «a.html» thì «a.html.html» không được lọt), đọc `web.tep`, IPC → api/device/xin-duyet {kieu: "tep"}.
import XCTest
@testable import AiiGrowCore

final class TepTrenMayTests: XCTestCase {
  private let thuMuc = "/Users/be/Downloads"
  private let noiDung = Data("<html><body>Bài học</body></html>".utf8)
  private var bamDung: String { TepTrenMay.bam(noiDung) }
  private func url(_ ten: String) -> String { TepTrenMay.muc(duongDan: thuMuc + "/" + ten) }

  // MARK: muc theo hợp đồng

  func testMucChuanVaDoiNguoc() {
    let p = "/Users/Bao Anh/Downloads/gemini-code-1.html"
    let m = TepTrenMay.muc(duongDan: p)
    XCTAssertEqual(m, "file:///Users/Bao%20Anh/Downloads/gemini-code-1.html", "dạng URL.absoluteString: mã hoá phần trăm, giữ hoa thường")
    XCTAssertEqual(TepTrenMay.duongDan(muc: m), p)
    let viet = "/Users/be/Tải về/Bài học.HTM"
    XCTAssertEqual(TepTrenMay.duongDan(muc: TepTrenMay.muc(duongDan: viet)), viet, "tiếng Việt + đuôi hoa vẫn nhận")
  }

  func testMucSaiDangBiTuChoi() {
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/a.txt"), "chỉ .html / .htm")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/a.html.exe"))
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/a.html?x=1"), "không ?")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/a.html#p"), "không #")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/../root/a.html"), "không ..")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/%2E%2E/a.html"), "không .. mã hoá")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/x%2Fa.html"), "không %2F (tên chứa / làm lệch thư mục khi kiểm kẽ)")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/*.html"), "không ký tự đại diện")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file://may-khac/Users/be/a.html"), "phải file:///")
    XCTAssertNil(TepTrenMay.duongDan(muc: "https://a.vn/a.html"))
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/"), "thư mục không được")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/a b.html"), "khoảng trắng thô (không mã hoá)")
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///" + String(repeating: "a", count: 500) + ".html"), "> 500 ký tự")
    XCTAssertNotNil(TepTrenMay.duongDan(muc: "file:///Users/be/a.html"))
    XCTAssertNotNil(TepTrenMay.duongDan(muc: "file:///Users/be/bai..html"), "«..» trong tên vẫn nhận (như máy chủ) — chỉ cấm khúc đúng bằng ..")
    XCTAssertNotNil(TepTrenMay.duongDan(muc: TepTrenMay.muc(duongDan: "/Users/be/Toán... lớp 3/a.html")))
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/be/./a.html"))
    // Quy tắc Chrome như khay Windows: ; ⇒ %3B, [ ] ^ để nguyên — và đọc ngược đúng đường dẫn.
    let k = TepTrenMay.muc(duongDan: "/Users/be/Bai 1 [Toan]^;x.html")
    XCTAssertEqual(k, "file:///Users/be/Bai%201%20[Toan]^%3Bx.html")
    XCTAssertEqual(TepTrenMay.duongDan(muc: k), "/Users/be/Bai 1 [Toan]^;x.html")
  }

  func testChiOMayNayVaBienTheURL() {
    XCTAssertFalse(TepTrenMay.laOMayNay("/Volumes/NAS/bai.html")); XCTAssertFalse(TepTrenMay.laOMayNay("/Network/x/a.html"))
    XCTAssertTrue(TepTrenMay.laOMayNay("/Users/be/Downloads/a.html"))
    XCTAssertNil(XinThem.tepChon(duongDan: "/Volumes/USB/a.html", noiDung: noiDung), "ổ ngoài không xin được")
    var l: [String: String] = [:]
    XCTAssertEqual(TepTrenMay.urlDuocMo([TepChoPhep(url: "file:///Volumes/NAS/a.html", sha256: bamDung)], bamTep: { _ in XCTFail("không được đụng ổ mạng"); return nil },
                                        lietKe: { _ in [] }, lyDo: { l[$0] = $1 }), [])
    let p = "/Users/be/Downloads/bài;1.html"
    let ds = TepTrenMay.bienThe(TepTrenMay.muc(duongDan: p))
    XCTAssertTrue(ds.contains("file:///Users/be/Downloads/b%C3%A0i;1.html"), "dạng NFC (gõ tay bằng bàn phím tiếng Việt)")
    XCTAssertTrue(ds.contains("file:///Users/be/Downloads/ba%CC%80i;1.html"), "dạng NFD (Finder)")
    XCTAssertTrue(ds.contains("file:///Users/be/Downloads/b%C3%A0i%3B1.html"), "Chromium mã hoá ; thành %3B")
    XCTAssertTrue(ds.contains("file:///Users/be/Downloads/ba%CC%80i%3B1.html"))
    let ngoac = TepTrenMay.bienThe(TepTrenMay.muc(duongDan: "/Users/be/Bai [Toan].html"))
    XCTAssertTrue(ngoac.contains("file:///Users/be/Bai%20%5BToan%5D.html")); XCTAssertTrue(ngoac.contains("file:///Users/be/Bai%20[Toan].html"))
    let dai = "/Users/be/" + String(repeating: "thư mục bài học/", count: 14) + "bài.html"
    let mDai = TepTrenMay.muc(duongDan: dai.precomposedStringWithCanonicalMapping)
    XCTAssertTrue(TepTrenMay.bienThe(mDai).count >= 2, "dạng NFD dài hơn 500 ký tự vẫn được thêm")
    XCTAssertTrue(ds.allSatisfy { TepTrenMay.duongDan(muc: $0).map { $0.precomposedStringWithCanonicalMapping } == p.precomposedStringWithCanonicalMapping },
                  "mọi dạng đều là CÙNG một tệp")
    XCTAssertEqual(TepTrenMay.bienThe(url("a.html")), [url("a.html")])
  }

  func testRound3BackslashSymlinkFragmentChuaBamKip() {
    XCTAssertNil(TepTrenMay.duongDan(muc: "file:///Users/con/x\\..\\y.html"), "\\ thô: Chromium coi là phân cách ⇒ cấm")
    // symlink trỏ sang ổ mạng / ổ ngoài ⇒ không mở, không đụng ổ đích
    let lk = ["/Users/con/d": "/Volumes/NAS", "/Users/con/e": "../con/Downloads", "/Users/con/f": "../../Volumes/USB"]
    XCTAssertNil(TepTrenMay.duongThat("/Users/con/d/a.html", docLienKet: { p in
      XCTAssertFalse(p.hasPrefix("/Volumes"), "không readlink trong ổ ngoài"); return lk[p] }))
    XCTAssertNil(TepTrenMay.duongThat("/Users/con/f/a.html", docLienKet: { lk[$0] }))
    XCTAssertEqual(TepTrenMay.duongThat("/Users/con/e/a.html", docLienKet: { lk[$0] }), "/Users/con/Downloads/a.html")
    XCTAssertEqual(TepTrenMay.urlDuocMo([TepChoPhep(url: "file:///Users/con/d/a.html", sha256: bamDung)], bamTep: { _ in self.bamDung },
                                        lietKe: { _ in ["a.html"] }, duongThat: { TepTrenMay.duongThat($0, docLienKet: { lk[$0] }) }), [])
    // chưa băm kịp (trần đọc) ⇒ giữ quyết định lượt trước, không gỡ
    let u = url("a.html"), ds = [TepChoPhep(url: u, sha256: bamDung)]
    XCTAssertEqual(TepTrenMay.urlDuocMo(ds, bamTep: { _ in TepTrenMay.deVongSau }, lietKe: { _ in ["a.html"] }, truoc: [u]), [u])
    XCTAssertEqual(TepTrenMay.urlDuocMo(ds, bamTep: { _ in TepTrenMay.deVongSau }, lietKe: { _ in ["a.html"] }, truoc: []), [])
    // dán từ thanh địa chỉ có #phan / ?x
    XCTAssertEqual(XinThem.duongDanDan("file:///Users/con/Downloads/bai.html#phan2"), "/Users/con/Downloads/bai.html")
    XCTAssertEqual(XinThem.duongDanDan("file:///Users/con/Downloads/bai.html?x=1"), "/Users/con/Downloads/bai.html")
    // tên nhiều ký tự hai dạng: có dạng để nguyên từng ký tự
    let nhieu = TepTrenMay.bienThe(TepTrenMay.muc(duongDan: "/Users/con/a[1];^|{}.html"))
    XCTAssertTrue(nhieu.contains { $0.contains("|") }); XCTAssertTrue(nhieu.contains { $0.contains("%7C") })
    // trần 900: tệp vào trọn bộ dạng hoặc không vào; tên miền Ba Mẹ không bị cắt
    let mien = (0..<895).map { "m\($0).vn" }
    let w = ChinhSachWeb(cheDo: ChinhSachWeb.chiChoPhep, cho: mien)
    let (_, cho) = ChinhSachTrinhDuyet.lap(w, mayChuHost: nil, tepDuoc: TepTrenMay.bienThe(TepTrenMay.muc(duongDan: "/Users/con/bài;[x].html")))
    XCTAssertTrue(mien.allSatisfy(cho.contains), "không cắt tên miền Ba Mẹ")
    XCTAssertFalse(cho.contains { $0.hasPrefix("file://") }, "không đủ chỗ cho trọn bộ dạng ⇒ bỏ cả tệp")
  }

  func testLyDoTepSaiChoCon() {
    XCTAssertEqual(XinThem.lyDoTepSai(duongDan: "/Users/be/a.html", laTepThuong: true, coByte: 30_000_000), XinThem.cauTepLon)
    XCTAssertEqual(XinThem.lyDoTepSai(duongDan: "/Users/be/a.pdf", laTepThuong: true, coByte: 10), XinThem.cauTepSai)
    XCTAssertEqual(XinThem.lyDoTepSai(duongDan: "/Volumes/USB/a.html", laTepThuong: true, coByte: 10), XinThem.cauTepONgoai)
    XCTAssertEqual(XinThem.lyDoTepSai(duongDan: "/Users/be/a.html", laTepThuong: nil, coByte: nil), XinThem.cauTepKhongCo)
    XCTAssertEqual(XinThem.lyDoTepSai(duongDan: "/Users/be/a.html", laTepThuong: false, coByte: 0), XinThem.cauTepKhongDoc)
    XCTAssertNil(XinThem.lyDoTepSai(duongDan: "/Users/be/a.html", laTepThuong: true, coByte: 10))
  }

  func testBamChuan() {
    XCTAssertEqual(TepTrenMay.bam(Data("abc".utf8)), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    XCTAssertEqual(TepTrenMay.bamChuan(String(repeating: "A", count: 64)), String(repeating: "a", count: 64))
    XCTAssertNil(TepTrenMay.bamChuan(String(repeating: "g", count: 64)))
    XCTAssertNil(TepTrenMay.bamChuan("abc"))
    XCTAssertNil(TepTrenMay.bamChuan(nil))
  }

  // MARK: lập URLAllowlist theo băm + kẽ tiền tố

  private func duoc(_ ds: [TepChoPhep], tep: [String: Data], lyDo: inout [String: String]) -> [String] {
    var l: [String: String] = [:]
    let kq = TepTrenMay.urlDuocMo(ds, bamTep: { p in tep[p].map(TepTrenMay.bam) }, lietKe: { d in
      tep.keys.filter { ($0 as NSString).deletingLastPathComponent == d }.map { ($0 as NSString).lastPathComponent }
        + Set(tep.keys.compactMap { k -> String? in
          guard k.hasPrefix(d + "/") else { return nil }
          let con = k.dropFirst(d.count + 1).split(separator: "/")
          return con.count > 1 ? String(con[0]) : nil
        })
    }, lyDo: { l[$0] = $1 })
    lyDo = l
    return kq
  }

  func testBamKhopThiThemDungURL() {
    var l: [String: String] = [:]
    let ds = [TepChoPhep(url: url("a.html"), sha256: bamDung)]
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/b.html": noiDung], lyDo: &l), [url("a.html")])
    XCTAssertTrue(l.isEmpty)
  }

  func testTepDoiNoiDungHoacMatThiKhongThem() {
    var l: [String: String] = [:]
    let ds = [TepChoPhep(url: url("a.html"), sha256: bamDung)]
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": Data("trang khác cùng tên".utf8)], lyDo: &l), [], "bé thay tệp khác cùng tên ⇒ chặn lại")
    XCTAssertEqual(l[url("a.html")], "băm không khớp (tệp đã đổi)")
    XCTAssertEqual(duoc(ds, tep: [:], lyDo: &l), [], "tệp không còn ⇒ không thêm")
    XCTAssertEqual(duoc([TepChoPhep(url: url("a.html"), sha256: "xyz")], tep: [thuMuc + "/a.html": noiDung], lyDo: &l), [], "băm máy chủ sai dạng")
    XCTAssertEqual(duoc([TepChoPhep(url: "file:///*", sha256: bamDung)], tep: [:], lyDo: &l), [], "không bao giờ thêm file://*")
  }

  /// KẼ TIỀN TỐ CHROMIUM: cho «a.html» thì «a.html.html» (và mọi tên bắt đầu bằng «a.html») không được lọt ⇒ không thêm khi có mục như thế.
  func testKeTienToAHtmlHtmlKhongLot() {
    var l: [String: String] = [:]
    let ds = [TepChoPhep(url: url("a.html"), sha256: bamDung)]
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/a.html.html": Data("trang lách".utf8)], lyDo: &l), [],
                   "có a.html.html ⇒ thêm a.html sẽ mở được cả a.html.html ⇒ không thêm")
    XCTAssertEqual(l[url("a.html")], "có mục cùng tiền tố tên trong thư mục")
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/a.htmlx": Data()], lyDo: &l), [], "a.htmlx cũng lọt tiền tố")
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/a.html (1).html": Data()], lyDo: &l), [])
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/a.html.d/khac.html": Data()], lyDo: &l), [], "thư mục cùng tiền tố")
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/A.HTML.html": Data()], lyDo: &l), [],
                   "ổ không phân biệt hoa/thường: bé gõ a.html.html vẫn mở được A.HTML.html")
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/.a.html.swp": Data(), thuMuc + "/ba.html": Data()], lyDo: &l),
                   [url("a.html")], "tên không BẮT ĐẦU bằng a.html thì không phải kẽ")
    // Cả hai đều là tệp Ba Mẹ đã cho (băm khớp) ⇒ không phải kẽ, mở cả hai.
    let hai = [TepChoPhep(url: url("a.html"), sha256: bamDung), TepChoPhep(url: url("a.html.html"), sha256: bamDung)]
    XCTAssertEqual(Set(duoc(hai, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/a.html.html": noiDung], lyDo: &l)), [url("a.html"), url("a.html.html")])
    XCTAssertEqual(duoc(hai, tep: [thuMuc + "/a.html": noiDung, thuMuc + "/a.html.html": Data("bị thay".utf8)], lyDo: &l), [],
                   "a.html.html bị thay nội dung ⇒ thành kẽ ⇒ a.html cũng không thêm")
    // Mục kia mất đi ⇒ lượt sau thêm lại.
    XCTAssertEqual(duoc(ds, tep: [thuMuc + "/a.html": noiDung], lyDo: &l), [url("a.html")])
  }

  /// Chromium so tiền tố theo BYTE: «a.html» + U+FE0F / dấu kết hợp / ZWJ là ký tự Swift khác nhưng vẫn là tiền tố byte ⇒ phải là kẽ.
  func testKeTienToTheoByteKhongTheoKyTu() {
    for duoi in ["\u{FE0F}.html", "\u{301}.html", "\u{200D}x.html"] {
      XCTAssertTrue(TepTrenMay.coKeTienTo(ten: "a.html", dsTen: ["a.html", "a.html" + duoi]), "a.html\(duoi.unicodeScalars.map { String($0.value, radix: 16) })")
    }
    XCTAssertTrue(TepTrenMay.coKeTienTo(ten: "bài.html", dsTen: ["bài.html".decomposedStringWithCanonicalMapping + "\u{FE0F}"]))
  }

  func testKeTienToSoChuanHoaUnicode() {
    let nfc = "bài.html", nfd = "bài.html".decomposedStringWithCanonicalMapping
    XCTAssertTrue(TepTrenMay.coKeTienTo(ten: nfc, dsTen: [nfc, nfd + ".html"]), "NFC/NFD khác byte nhưng cùng tên trên APFS")
    XCTAssertFalse(TepTrenMay.coKeTienTo(ten: nfc, dsTen: [nfc, nfd]), "chính tệp (dạng Unicode khác) không phải kẽ")
  }

  func testThuMucKhongLietKeDuocThiKhongThem() {
    let ds = [TepChoPhep(url: url("a.html"), sha256: bamDung)]
    let kq = TepTrenMay.urlDuocMo(ds, bamTep: { _ in self.bamDung }, lietKe: { _ in [] })
    XCTAssertEqual(kq, [], "liệt kê lỗi (không thấy chính tệp) ⇒ không chắc không có kẽ ⇒ không thêm")
  }

  func testLapChiThemOChiChoPhep() {
    let u = url("a.html")
    let chi = ChinhSachWeb(cheDo: ChinhSachWeb.chiChoPhep, cho: ["hoc.vn"])
    let (chan, cho) = ChinhSachTrinhDuyet.lap(chi, mayChuHost: nil, tepDuoc: [u, "file:///*"])
    XCTAssertEqual(chan, ["*"]); XCTAssertTrue(cho.contains(u)); XCTAssertFalse(cho.contains("file:///*"))
    XCTAssertFalse(cho.contains { $0.hasPrefix("file://") && $0 != u }, "không thêm file://* hay thư mục")
    let mo = ChinhSachTrinhDuyet.lap(ChinhSachWeb(cheDo: ChinhSachWeb.mo), mayChuHost: nil, tepDuoc: [u])
    XCTAssertFalse(mo.cho.contains(u), "«mở» không chặn file:// nên không cần thêm")
  }

  // MARK: web.tep

  func testDocWebTepKhoanDung() throws {
    let j = #"{"cheDo":"chi_cho_phep","chan":[],"cho":[],"tep":[{"url":"file:///Users/be/a.html","sha256":"\#(bamDung)"},{"url":"x"},"rác",{"sha256":"y"}]}"#
    let w = try JSONDecoder().decode(ChinhSachWeb.self, from: Data(j.utf8))
    XCTAssertEqual(w.tep, [TepChoPhep(url: "file:///Users/be/a.html", sha256: bamDung)], "mục thiếu trường / sai kiểu bị bỏ, khối web vẫn đọc được")
    let lai = try JSONDecoder().decode(ChinhSachWeb.self, from: JSONEncoder().encode(w))
    XCTAssertEqual(lai.tep, w.tep, "Policy cuối lưu đĩa giữ tep (mất mạng vẫn mở được)")
    let cu = try JSONDecoder().decode(ChinhSachWeb.self, from: Data(#"{"cheDo":"mo","chan":["youtube.com"]}"#.utf8))
    XCTAssertEqual(cu.tep, [], "máy chủ cũ không gửi tep")
    var h = w; h.choKhiMo = ["hoc.vn"]; h.cho = ["hoc.vn"]
    XCTAssertEqual(h.hetMo(Date(), moDen: Date(timeIntervalSinceNow: -1)).tep, w.tep, "hết «mở» có hạn không bỏ tệp đã cho")
  }

  // MARK: daemon (BoMay) — áp mỗi vòng theo băm

  private func thuMucTam() throws -> String {
    let d = NSTemporaryDirectory() + "aiigrow-tep-\(UUID().uuidString)"
    try FileManager.default.createDirectory(atPath: d, withIntermediateDirectories: true)
    addTeardownBlock { try? FileManager.default.removeItem(atPath: d) }
    return d
  }

  private func dungBoMay(_ fake: HeThongGia, dongHo: DongHoGia, tm: String, api: MayChuApi? = nil) throws -> BoMay {
    let kho = ConfigStore(duongDan: tm + "/config.json")
    try kho.sua { $0.token = "t"; $0.deviceId = "d"; $0.uidCon = 501; $0.taiKhoanCon = "be" }
    fake.uidTheoTen = ["be": 501]
    fake.phien = PhienConsole(uid: 501, manKhoa: false)
    return BoMay(api: api ?? ApiClient(mayChu: "https://aiigrow.aiilab.vn", token: nil, session: HttpMock.session()), heThong: fake, kho: kho,
                 tuyChon: TuyChonBoMay(duongDanHosts: tm + "/hosts", thuMucChinhSach: tm + "/Managed", tienCanhDongBo: true, tuCapNhat: false),
                 dongHo: { dongHo.thuc }, donDieu: { dongHo.donDieu })
  }

  func testDaemonThemURLKhiBamKhopVaGoKhiTepDoiHoacCoKe() async throws {
    let tm = try thuMucTam()
    let fake = HeThongGia(), dongHo = DongHoGia()
    let b = try dungBoMay(fake, dongHo: dongHo, tm: tm)
    let u = url("a.html")
    fake.tep[thuMuc + "/a.html"] = noiDung
    HttpMock.dat { _, _ in HttpMock.json(200, ["mode": "hoc", "nextCheckSec": 30, "windows": ["mode": "hoc", "cheDo": "chan", "nextCheckSec": 30,
      "serverTime": NgayGio.viet(dongHo.thuc),
      "web": ["cheDo": "chi_cho_phep", "chan": [], "cho": ["hoc.vn"], "tep": [["url": u, "sha256": self.bamDung]]]]]) }
    defer { HttpMock.dat { _, _ in nil } }
    _ = await b.motVong()
    let chrome = ChinhSachTrinhDuyet.tatCa.first { $0.ten == "Chrome" }!
    let duong = ChinhSachTrinhDuyet.duongDan(chrome, taiKhoan: "be", thuMucGoc: tm + "/Managed")
    func cho() -> [String] { (ChinhSachTrinhDuyet.giaiMa(fake.tep[duong])?["URLAllowlist"] as? [String]) ?? [] }
    XCTAssertTrue(cho().contains(u), "băm khớp ⇒ thêm đúng URL vào URLAllowlist")
    XCTAssertEqual(ChinhSachTrinhDuyet.giaiMa(fake.tep[duong])?["URLBlocklist"] as? [String], ["*"])

    fake.tep[thuMuc + "/a.html.html"] = Data("trang lách".utf8)            // kẽ tiền tố
    dongHo.tien(5); _ = await b.apChinhSach()
    XCTAssertFalse(cho().contains(u), "có a.html.html ⇒ gỡ a.html khỏi URLAllowlist (không để a.html.html lọt)")
    XCTAssertTrue(fake.log.contains { $0.contains("cùng tiền tố") })

    fake.tep[thuMuc + "/a.html.html"] = nil
    dongHo.tien(5); _ = await b.apChinhSach()
    XCTAssertTrue(cho().contains(u), "mục kia mất ⇒ mở lại")

    fake.tep[thuMuc + "/a.html"] = Data("<html>bé sửa</html>".utf8)       // nội dung đổi
    dongHo.tien(5); _ = await b.apChinhSach()
    XCTAssertFalse(cho().contains(u), "tệp đổi nội dung ⇒ chặn lại")

    // macOS (TCC) chặn daemon đọc ⇒ không mở + khay được báo để nhắc Ba Mẹ bật quyền.
    fake.tep[thuMuc + "/a.html"] = nil; fake.chanQuyen = [thuMuc + "/a.html"]
    dongHo.tien(5); _ = await b.apChinhSach()
    XCTAssertFalse(cho().contains(u))
    guard case let .trangThai(s) = await b.xuLyIPC(.trangThai, uidGoi: 501) else { return XCTFail() }
    XCTAssertEqual(s.tepThieuQuyen, [u], "báo đúng tệp bị chặn")
    XCTAssertTrue(fake.log.contains { $0.contains("Truy cập toàn bộ ổ đĩa") })
  }

  func testIPCXinTepGuiKieuTepVaTheoDoi() async throws {
    let tm = try thuMucTam()
    let fake = HeThongGia(), dongHo = DongHoGia(), api = MayChuGia()
    api.dongBoTraVe = .tu(try PolicyParser.parse(#"{"mode":"hoc","nextCheckSec":30}"#), next: 600)
    let b = try dungBoMay(fake, dongHo: dongHo, tm: tm, api: api)
    _ = await b.motVong()
    let u = url("gemini-code-1.html")
    guard case .loi("tep_sai", _) = await b.xuLyIPC(.xinMo(muc: u, loai: "tep", loiNhan: nil, ten: nil, sha256: bamDung), uidGoi: 501) else {
      return XCTFail("daemon không đọc được mà không phải do TCC ⇒ không gửi băm khay")
    }
    fake.chanQuyen = [thuMuc + "/gemini-code-1.html"]              // TCC chặn ⇒ dùng băm khay
    guard case .ok = await b.xuLyIPC(.xinMo(muc: u, loai: "tep", loiNhan: " bài cô giao ", ten: "gemini-code-1.html", sha256: bamDung.uppercased()), uidGoi: 501)
    else { return XCTFail() }
    XCTAssertEqual(api.lanXinTep.first?.muc, u); XCTAssertEqual(api.lanXinTep.first?.ten, "gemini-code-1.html")
    XCTAssertEqual(api.lanXinTep.first?.sha256, bamDung, "băm chữ thường"); XCTAssertEqual(api.lanXinTep.first?.lyDo, "bài cô giao")
    XCTAssertTrue(api.lanYeuCau.isEmpty, "không đi đường cai_app / mo_web")
    guard case let .trangThai(s) = await b.xuLyIPC(.trangThai, uidGoi: 501) else { return XCTFail() }
    XCTAssertEqual(s.yeuCauCho.last?.loai, "mo_tep"); XCTAssertEqual(s.yeuCauCho.last?.ten, "gemini-code-1.html")
    // Sai hợp đồng ⇒ daemon từ chối, không gọi máy chủ.
    guard case .loi("tep_sai", _) = await b.xuLyIPC(.xinMo(muc: u, loai: "tep", loiNhan: nil, ten: "x", sha256: nil), uidGoi: 501) else { return XCTFail() }
    guard case .loi("tep_sai", _) = await b.xuLyIPC(.xinMo(muc: url("a.txt"), loai: "tep", loiNhan: nil, ten: "a.txt", sha256: bamDung), uidGoi: 501)
    else { return XCTFail() }
    XCTAssertEqual(api.lanXinTep.count, 1)
    // Daemon đọc được tệp ⇒ dùng băm tự tính, không tin băm khay.
    let that = Data("<html>nội dung thật</html>".utf8)
    fake.tep[thuMuc + "/gemini-code-1.html"] = that
    _ = await b.xuLyIPC(.xinMo(muc: u, loai: "tep", loiNhan: nil, ten: "khác.html", sha256: bamDung), uidGoi: 501)
    XCTAssertEqual(api.lanXinTep.last?.sha256, TepTrenMay.bam(that))
    XCTAssertEqual(api.lanXinTep.last?.ten, "gemini-code-1.html", "tên lấy từ đường dẫn, không tin khay")
  }

  func testThanXinTepTheoHopDong() async throws {
    HttpMock.dat { _, _ in HttpMock.json(200, ["id": "yc7", "trang_thai": "cho", "daCo": false, "loai": "mo_tep"]) }
    defer { HttpMock.dat { _, _ in nil } }
    let api = ApiClient(mayChu: "https://a.example", token: "t", session: HttpMock.session())
    let u = "file:///Users/Bao%20Anh/Downloads/gemini-code-1.html"
    let r = try await api.xinTep(muc: u, ten: "gemini-code-1.html", sha256: bamDung, lyDo: "bài học")
    XCTAssertEqual(r.id, "yc7")
    let b = try XCTUnwrap(HttpMock.lanGoiCuoi("api/device/xin-duyet"))
    XCTAssertEqual(b["kieu"] as? String, "tep"); XCTAssertEqual(b["muc"] as? String, u)
    XCTAssertEqual(b["ten"] as? String, "gemini-code-1.html"); XCTAssertEqual(b["sha256"] as? String, bamDung); XCTAssertEqual(b["lyDo"] as? String, "bài học")
  }

  func testIPCXinMoTepMaHoaGiaiMa() throws {
    let yc = YeuCauTray.xinMo(muc: url("a.html"), loai: "tep", loiNhan: nil, ten: "a.html", sha256: bamDung)
    XCTAssertEqual(try JSONDecoder().decode(YeuCauTray.self, from: JSONEncoder().encode(yc)), yc)
  }

  /// HeThongMac.bamTep trên đĩa thật: tệp thường băm được (đổi nội dung ⇒ băm mới dù nhớ đệm), symlink / FIFO / quá trần ⇒ nil (FIFO không treo).
  func testBamTepThatKhongTheoSymlinkKhongTreoFifo() throws {
    let tm = try thuMucTam(), he = HeThongMac()
    let a = tm + "/a.html"
    try noiDung.write(to: URL(fileURLWithPath: a))
    XCTAssertEqual(he.bamTep(a, toiDaByte: 1000), bamDung)
    try Data("<html>đã sửa</html>".utf8).write(to: URL(fileURLWithPath: a))
    XCTAssertEqual(he.bamTep(a, toiDaByte: 1000), TepTrenMay.bam(Data("<html>đã sửa</html>".utf8)), "đổi nội dung ⇒ băm lại")
    XCTAssertNil(he.bamTep(a, toiDaByte: 5), "quá trần")
    try FileManager.default.createSymbolicLink(atPath: tm + "/l.html", withDestinationPath: a)
    XCTAssertNil(he.bamTep(tm + "/l.html", toiDaByte: 1000), "không theo symlink")
    XCTAssertEqual(mkfifo(tm + "/f.html", 0o600), 0)
    XCTAssertNil(he.bamTep(tm + "/f.html", toiDaByte: 1000), "FIFO không phải tệp thường (và không treo)")
    XCTAssertNil(he.bamTep(tm + "/khong-co.html", toiDaByte: 1000))
  }

  // MARK: hộp xin (thuần)

  func testHopXinTheTep() {
    XCTAssertEqual(XinThem.kieuHopLe("tep"), "tep")
    let t = XinThem.tepChon(duongDan: thuMuc + "/a.html", noiDung: noiDung)
    XCTAssertEqual(t?.muc, url("a.html")); XCTAssertEqual(t?.ten, "a.html"); XCTAssertEqual(t?.sha256, bamDung)
    XCTAssertNil(XinThem.tepChon(duongDan: thuMuc + "/a.pdf", noiDung: noiDung), "chỉ .html/.htm")
    XCTAssertEqual(XinThem.loiXin(the: .tep, app: nil, web: "", tep: t), XinThem.LoiXin(muc: url("a.html"), ten: "a.html", kieu: "tep", sha256: bamDung))
    XCTAssertNil(XinThem.loiXin(the: .tep, app: nil, web: "", tep: nil), "chưa chọn tệp ⇒ nút tắt")
    XCTAssertEqual(XinThem.nut(the: .tep, tenApp: "a.html"), "Xin Ba Mẹ mở tệp này")
  }

  /// Dán file: vào thẻ «Trang web» ⇒ không gửi như trang web (chuyển sang thẻ tệp), lấy được đường dẫn để chọn sẵn.
  func testDanFileVaoTheWeb() {
    XCTAssertNil(XinThem.loiXin(the: .web, app: nil, web: "file:///C:/Users/be/Downloads/a.html"), "không gửi file: như trang web")
    XCTAssertNil(XinThem.loiXin(the: .web, app: nil, web: "  FILE:///Users/be/a.html"))
    XCTAssertEqual(XinThem.duongDanDan("file:///Users/Bao%20Anh/Downloads/a.html"), "/Users/Bao Anh/Downloads/a.html")
    XCTAssertEqual(XinThem.duongDanDan("file:///Users/Bao Anh/Downloads/bài.html"), "/Users/Bao Anh/Downloads/bài.html", "dán chưa mã hoá vẫn đọc được")
    XCTAssertNil(XinThem.duongDanDan("scratch.mit.edu"))
    XCTAssertTrue(TepTrenMay.laTep(" file:///x")); XCTAssertFalse(TepTrenMay.laTep("profile.vn"))
  }

  func testDuongDanGon() {
    XCTAssertEqual(XinThem.duongDanGon("/Users/be/Downloads/a.html", nha: "/Users/be"), "~/Downloads/a.html")
    let dai = XinThem.duongDanGon("/Volumes/USB/" + String(repeating: "thu-muc/", count: 20) + "a.html", nha: "/Users/be", toiDa: 40)
    XCTAssertEqual(dai.count, 40); XCTAssertTrue(dai.hasSuffix("a.html")); XCTAssertTrue(dai.contains("…"))
  }
}

/// #1105 (đồng bộ agent-win): tắt máy ngang làm config.json hỏng ⇒ đọc bản dự phòng, khôi phục, ghi lỗi; cả hai hỏng ⇒ cần ghép lại.
final class CauHinhHongTests: XCTestCase {
  private var tm = ""
  private var log: [String] = []

  override func setUp() {
    tm = NSTemporaryDirectory() + "aiig-hong-" + UUID().uuidString
    try? FileManager.default.createDirectory(atPath: tm, withIntermediateDirectories: true)
    log = []
    ConfigStore.baoLoi = { [weak self, tm] s in if s.contains(tm) { self?.log.append(s) } }
  }

  override func tearDown() { ConfigStore.baoLoi = nil; try? FileManager.default.removeItem(atPath: tm) }

  private func kho() -> ConfigStore { ConfigStore(duongDan: tm + "/config.json") }
  private func cfg(_ token: String) -> CauHinhMay { var c = CauHinhMay(); c.token = token; c.mayChu = "https://x.test"; return c }

  func testGhi_CoBanDuPhong() throws {
    let k = kho()
    try k.ghi(cfg("T-1"))
    XCTAssertEqual(FileManager.default.contents(atPath: k.duongDan), FileManager.default.contents(atPath: k.duongDanDuPhong))
  }

  func testToanByte0_CoBak_KhoiPhuc() throws {
    let k = kho()
    try k.ghi(cfg("T-1"))
    try Data(count: 10342).write(to: URL(fileURLWithPath: k.duongDan))
    XCTAssertEqual(kho().doc()?.token, "T-1")
    XCTAssertFalse(k.hong)
    XCTAssertEqual(kho().doc()?.token, "T-1")
    XCTAssertEqual(log.count, 1)
    XCTAssertTrue(log[0].contains("toàn số 0") && log[0].contains("khôi phục"))
    XCTAssertEqual(NhatKyMay.muc(log[0]), "loi")
    XCTAssertFalse(log[0].contains("T-1"))
  }

  func testJsonCut_KhongBak_CanGhepLai() throws {
    let k = kho()
    try Data("{\"token\":\"ab".utf8).write(to: URL(fileURLWithPath: k.duongDan))
    XCTAssertNil(k.doc())
    XCTAssertNil(k.doc())
    XCTAssertTrue(k.hong)
    XCTAssertEqual(log.count, 1)
    XCTAssertTrue(log[0].contains("cần ghép lại"))
    XCTAssertThrowsError(try k.sua { $0.token = "X" })              // không ghi cấu hình rỗng đè tệp hỏng
    XCTAssertTrue(k.hong)
    try k.sua(ghiDeKhiHong: true) { $0.token = "T-moi" }            // ghép lại thì được ghi
    XCTAssertEqual(kho().doc()?.token, "T-moi")
    XCTAssertFalse(k.hong)
  }

  /// #1107: cả tệp chính lẫn .bak hỏng ⇒ trạng thái daemon gửi khay có cauHinhHong; chưa có tệp (máy mới) thì không.
  func testTrangThaiDaemon_CauHinhHong() async throws {
    let k = kho()
    try k.ghi(cfg("T-1"))
    try Data(count: 10342).write(to: URL(fileURLWithPath: k.duongDan))
    try Data(count: 512).write(to: URL(fileURLWithPath: k.duongDanDuPhong))
    let dh = DongHoGia()
    let b = BoMay(api: ApiClient(mayChu: "https://x.test", token: nil, session: HttpMock.session()), heThong: HeThongGia(), kho: k,
                  tuyChon: TuyChonBoMay(duongDanHosts: tm + "/hosts", thuMucChinhSach: tm + "/Managed"), dongHo: { dh.thuc }, donDieu: { dh.donDieu })
    let t = await b.apChinhSach()
    XCTAssertFalse(t.daGhep)
    XCTAssertEqual(t.cauHinhHong, true)
    let bMoi = BoMay(api: ApiClient(mayChu: "https://x.test", token: nil, session: HttpMock.session()), heThong: HeThongGia(),
                     kho: ConfigStore(duongDan: tm + "/khac.json"), tuyChon: TuyChonBoMay(duongDanHosts: tm + "/hosts", thuMucChinhSach: tm + "/Managed"),
                     dongHo: { dh.thuc }, donDieu: { dh.donDieu })
    let tMoi = await bMoi.apChinhSach()
    XCTAssertNil(tMoi.cauHinhHong, "máy mới chưa ghép không phải «cần ghép lại»")
  }

  func testChuaCoTep_KhongHong() {
    XCTAssertNil(kho().doc())
    XCTAssertFalse(kho().hong)
    XCTAssertTrue(log.isEmpty)
  }
}
