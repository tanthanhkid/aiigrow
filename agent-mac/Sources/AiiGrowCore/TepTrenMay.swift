// #1020 (thuộc #1017) «Tệp trên máy»: Con xin mở ĐÚNG MỘT tệp HTML (đường dẫn + sha256), Ba Mẹ duyệt, trình duyệt chỉ mở khi băm còn khớp.
// Phần THUẦN (test được, không I/O): kiểm `muc` theo hợp đồng chung (#1018), đổi đường dẫn ⇄ URL file:///, băm, và lập danh sách URL được thêm
// vào URLAllowlist từ `dong-bo.<nền>.web.tep`.
//
// Kẽ khớp TIỀN TỐ của Chromium: đường dẫn trong URLAllowlist/URLBlocklist so theo tiền tố — cho «…/a.html» thì «…/a.html.html», «…/a.htmlx»,
// «…/a.html/khac.html» cũng lọt. Danh sách chặn không có ký tự đại diện cho đường dẫn và ổ APFS mặc định không phân biệt hoa/thường (bé gõ
// «A.HTML.html» vẫn mở tệp «a.html.html»), nên không thể chặn kẽ bằng URLBlocklist. Cách chặn: CHỈ thêm URL khi trong thư mục KHÔNG có mục nào
// (tệp / thư mục, kể cả ẩn) có tên bắt đầu bằng tên tệp đã cho (so không phân biệt hoa/thường, chuẩn hoá Unicode). Có ⇒ không thêm (tệp bị chặn tới
// khi mục kia không còn). Daemon kiểm lại mỗi vòng áp (5 giây).
import CryptoKit
import Foundation

/// Một mục `web.tep` máy chủ gửi: URL file:/// chuẩn + sha256 nội dung lúc Ba Mẹ cho.
public struct TepChoPhep: Codable, Equatable, Sendable {
  public var url: String
  public var sha256: String
  public init(url: String, sha256: String) { self.url = url; self.sha256 = sha256 }
}

public enum TepTrenMay {
  public static let duoiHopLe: Set<String> = ["html", "htm"]
  public static let toiDaKyTu = 500
  /// Trần độ dài cho các DẠNG URL suy ra từ một mục đã hợp lệ (NFD / mã hoá khác dài hơn chuỗi máy chủ gửi).
  public static let toiDaKyTuBienThe = 4000
  /// Tệp lớn hơn ⇒ không băm (không cho). Bài HTML tải về thường vài trăm KB.
  public static let toiDaByte = 20 * 1024 * 1024
  /// Máy chủ gửi tối đa 100 mục.
  public static let toiDaMuc = 100

  /// Chuỗi Con gõ / dán có phải địa chỉ tệp trên máy («file:…») không.
  public static func laTep(_ s: String) -> Bool {
    s.trimmingCharacters(in: .whitespacesAndNewlines).lowercased().hasPrefix("file:")
  }

  /// URL file:/// của một đường dẫn tuyệt đối theo quy tắc Chrome (như khay Windows #1019): mã hoá phần trăm UTF-8, `;` ⇒ `%3B`,
  /// `[ ] ^` để nguyên; giữ hoa thường + dạng Unicode như hệ thống trả về (đúng tên trên đĩa).
  public static func muc(duongDan: String) -> String {
    let p = (duongDan as NSString).standardizingPath
    return maHoa(p, deNguyen: ["[", "]", "^"]) ?? URL(fileURLWithPath: p, isDirectory: false).absoluteString
  }

  /// Kiểm `muc` theo hợp đồng ⇒ đường dẫn tuyệt đối (đã giải mã phần trăm); sai ⇒ nil.
  /// file:/// · ≤ 500 ký tự · không `..` · không `?` / `#` · không `*` (ký tự đại diện của bộ lọc) · không ký tự điều khiển / khoảng trắng thô ·
  /// không `%2F` / `%5C` / `%00` (một tên tệp chứa «/» làm lệch thư mục khi kiểm kẽ tiền tố) · đuôi .html / .htm (không phân biệt hoa thường).
  public static func duongDan(muc: String, toiDa: Int = toiDaKyTu) -> String? {
    guard !muc.isEmpty, muc.count <= toiDa, muc.hasPrefix("file:///") else { return nil }
    // `\` thô: Chromium coi là dấu phân cách và tự giải `..` ⇒ mục trỏ sang tệp khác ⇒ cấm (như %5C).
    guard !muc.contains("?"), !muc.contains("#"), !muc.contains("*"), !muc.contains("\\") else { return nil }
    guard !muc.unicodeScalars.contains(where: { CharacterSet.whitespacesAndNewlines.contains($0) || CharacterSet.controlCharacters.contains($0) }) else { return nil }
    let thuong = muc.lowercased()
    guard !thuong.contains("%2f"), !thuong.contains("%5c"), !thuong.contains("%00") else { return nil }
    // Tự giải mã (URL(string:) mã hoá lại cả chuỗi khi gặp `[ ] ^` để nguyên ⇒ ra đường dẫn sai).
    guard let p = String(muc.dropFirst("file://".count)).removingPercentEncoding else { return nil }
    // `..` / `.` chỉ cấm khi là CẢ một khúc đường dẫn (như máy chủ tep-may.ts) — «bai..html», «Toán... lớp 3» vẫn nhận.
    let tho = muc.dropFirst("file://".count).split(separator: "/", omittingEmptySubsequences: false).map(String.init)
    guard p.hasPrefix("/"), !p.hasSuffix("/"), !p.contains("//"),
          !(tho + p.split(separator: "/", omittingEmptySubsequences: false).map(String.init)).contains(where: { $0 == ".." || $0 == "." }) else { return nil }
    guard duoiHopLe.contains((p as NSString).pathExtension.lowercased()) else { return nil }
    let ten = (p as NSString).lastPathComponent
    guard !ten.isEmpty, ten != "." else { return nil }
    return p
  }

  /// Chỉ tệp trên ổ của máy này: ổ mạng / ổ gắn ngoài (/Volumes, /Network, /net, autofs) có thể treo open() / liệt kê thư mục hàng phút
  /// trong vòng áp của daemon ⇒ không nhận (Mac — chặt hơn hợp đồng chung).
  public static func laOMayNay(_ p: String) -> Bool {
    !["/Volumes/", "/Network/", "/net/", "/System/Volumes/Data/Volumes/"].contains { p.hasPrefix($0) }
  }

  /// Ký tự mà Foundation và Chromium có thể mã hoá khác nhau trong đường dẫn tệp (Foundation: `[ ] ^ | { } \``  ⇒ %XX, `;` để nguyên;
  /// Chromium FilePathToFileURL mã hoá `;`, GURL có thể để nguyên một số ký tự kia) ⇒ thêm cả dạng để nguyên lẫn dạng %XX.
  static let kyTuHaiDang: [Character] = [";", "[", "]", "^", "|", "{", "}", "`"]
  /// Mã hoá phần trăm một đường dẫn tuyệt đối (giữ NGUYÊN dạng Unicode của chuỗi — `URL(fileURLWithPath:)` đổi NFC sang NFD).
  static func maHoa(_ p: String, deNguyen: Set<Character>) -> String? {
    var cho = CharacterSet.urlPathAllowed
    cho.remove(charactersIn: "%?#;[]^|{}`")
    for c in deNguyen { cho.insert(charactersIn: String(c)) }
    return p.addingPercentEncoding(withAllowedCharacters: cho).map { "file://" + $0 }
  }

  /// Các dạng URL của CÙNG một tệp mà Chromium có thể dựng: chuỗi máy chủ gửi + đường dẫn dạng NFC / NFD (Finder / Launch Services đưa NFD,
  /// gõ tay thường NFC — APFS coi là một tệp) × ký tự hai dạng (để nguyên / %XX). Bộ lọc so theo byte nên thêm đủ; tối đa 32 dạng.
  public static func bienThe(_ url: String) -> [String] {
    guard let p = duongDan(muc: url, toiDa: toiDaKyTuBienThe) else { return [] }
    var kq: [String] = [url], thay: Set<String> = [url]
    let co = Array(Set(p.filter { kyTuHaiDang.contains($0) })).sorted()
    // ≤ 4 ký tự khác nhau ⇒ đủ mọi tổ hợp (16 × 2 dạng Unicode); nhiều hơn (hiếm) ⇒ tất cả để nguyên, tất cả %XX, từng ký tự một để nguyên.
    let toHop: [Set<Character>] = co.count <= 4
      ? (0..<(1 << co.count)).map { mask in Set(co.enumerated().filter { mask & (1 << $0.offset) != 0 }.map(\.element)) }
      : [Set(co), [], Set(co.filter { $0 != ";" })] + co.map { [$0] }
    for d in [p.precomposedStringWithCanonicalMapping, p.decomposedStringWithCanonicalMapping] {
      for nguyen in toHop {
        guard let v = maHoa(d, deNguyen: nguyen), duongDan(muc: v, toiDa: toiDaKyTuBienThe) != nil, thay.insert(v).inserted else { continue }
        kq.append(v)
      }
    }
    return kq
  }

  /// Giải symlink từng khúc của `p` bằng `docLienKet` (readlink — chỉ đọc liên kết, không stat đích), dừng ngay khi chạm ổ ngoài / ổ mạng
  /// (không đi tiếp vào ổ có thể treo). nil = quá 32 lần giải / đích ở ổ ngoài.
  public static func duongThat(_ p: String, docLienKet: (String) -> String?) -> String? {
    var cac = p.split(separator: "/").map(String.init), daGiai = "", i = 0, lan = 0
    while i < cac.count {
      if cac[i] == "." { i += 1; continue }
      if cac[i] == ".." { daGiai = (daGiai as NSString).deletingLastPathComponent; if daGiai == "/" { daGiai = "" }; i += 1; continue }
      let thu = daGiai + "/" + cac[i]
      guard laOMayNay(thu + "/") else { return nil }
      if let dich = docLienKet(thu) {
        lan += 1
        guard lan <= 32 else { return nil }
        let moi = dich.hasPrefix("/") ? dich : daGiai + "/" + dich
        cac = moi.split(separator: "/").map(String.init) + cac[(i + 1)...]
        daGiai = ""; i = 0
        continue
      }
      daGiai = thu; i += 1
    }
    let kq = (daGiai.isEmpty ? "/" : daGiai as NSString).standardizingPath
    return laOMayNay(kq) ? kq : nil
  }

  /// Băm sha256 hex chữ thường.
  public static func bam(_ d: Data) -> String { SHA256.hash(data: d).map { String(format: "%02x", $0) }.joined() }

  /// 64 ký tự hex (nhận cả hoa ⇒ trả chữ thường); sai ⇒ nil.
  public static func bamChuan(_ s: String?) -> String? {
    guard let t = s?.trimmingCharacters(in: .whitespaces).lowercased(), t.count == 64,
          t.unicodeScalars.allSatisfy({ ("0"..."9").contains($0) || ("a"..."f").contains($0) }) else { return nil }
    return t
  }

  /// Hai đường dẫn là cùng một tệp trên APFS (không phân biệt hoa/thường, dạng Unicode).
  public static func cungTep(_ a: String, _ b: String) -> Bool { khoaSo(a) == khoaSo(b) }

  /// Khoá «cùng một tên» trên APFS (không phân biệt hoa/thường, không phân biệt dạng Unicode): NFD + chữ thường.
  static func khoaSo(_ s: String) -> String { s.decomposedStringWithCanonicalMapping.lowercased() }

  /// Trong `dsTen` (các mục cùng thư mục) có mục nào KHÁC tệp `ten` mà tên bắt đầu bằng `ten` không — có ⇒ Chromium cho `ten` là lọt sang mục đó.
  /// So theo BYTE UTF-8 như Chromium (không theo ký tự Swift: «a.html» + dấu kết hợp / U+FE0F / ZWJ là một ký tự khác nhưng vẫn là tiền tố byte),
  /// ở cả dạng NFD lẫn NFC (URLAllowlist mang cả hai), chữ thường.
  public static func coKeTienTo(ten: String, dsTen: [String]) -> Bool {
    let k = khoaSo(ten)
    let tienTo = [ten.decomposedStringWithCanonicalMapping.lowercased(), ten.precomposedStringWithCanonicalMapping.lowercased()].map { Array($0.utf8) }
    return dsTen.contains { m in
      guard khoaSo(m) != k else { return false }
      let dang = [m.decomposedStringWithCanonicalMapping.lowercased(), m.precomposedStringWithCanonicalMapping.lowercased()].map { Array($0.utf8) }
      return dang.contains { d in tienTo.contains { d.starts(with: $0) } }
    }
  }

  public static let lyDoKhongDoc = "không đọc được tệp"

  /// URL được thêm vào URLAllowlist lượt này. Mỗi mục: `muc` hợp lệ + ổ máy này + băm hợp lệ + `bamTep` (đọc tệp thường, không theo symlink) khớp +
  /// thư mục liệt kê được và có chính tệp đó + không có mục nào trùng tiền tố (kẽ Chromium) — trừ mục cũng là tệp Ba Mẹ đã cho và băm khớp lượt
  /// này (mở lọt sang đó cũng là tệp được phép). Mỗi tệp đạt ⇒ mọi dạng URL của nó (bienThe). `lyDo` nhận câu vì sao một mục không được thêm.
  /// `bamTep` trả `deVongSau` ("") khi chưa băm kịp lượt này (trần đọc) ⇒ giữ nguyên quyết định lượt trước (`truoc`), không ghi lý do.
  /// `duongThat` (đường dẫn sau khi giải symlink, không đụng ổ đích; nil = không giải được) — đích ở ổ ngoài / ổ mạng ⇒ không mở.
  public static let deVongSau = ""
  public static func urlDuocMo(_ ds: [TepChoPhep], bamTep: (String) -> String?, lietKe: (String) -> [String],
                               duongThat: (String) -> String? = { $0 }, truoc: Set<String> = [],
                               lyDo: ((String, String) -> Void)? = nil) -> [String] {
    // Lượt 1: băm.
    var dat: [(url: String, p: String)] = [], thay = Set<String>()
    for t in ds.prefix(toiDaMuc) {
      guard let p = duongDan(muc: t.url), let can = bamChuan(t.sha256) else { lyDo?(t.url, "mục sai dạng"); continue }
      guard laOMayNay(p), let that = duongThat(p), laOMayNay(that) else { lyDo?(t.url, "tệp không ở ổ của máy này"); continue }
      guard thay.insert(t.url).inserted else { continue }
      guard let co = bamTep(p) else { lyDo?(t.url, lyDoKhongDoc); continue }
      if co == deVongSau { if truoc.contains(t.url) { dat.append((t.url, p)) }; continue }
      guard co == can else { lyDo?(t.url, "băm không khớp (tệp đã đổi)"); continue }
      dat.append((t.url, p))
    }
    // Lượt 2: kẽ tiền tố.
    let datTheoThuMuc = Dictionary(grouping: dat, by: { ($0.p as NSString).deletingLastPathComponent })
      .mapValues { Set($0.map { khoaSo(($0.p as NSString).lastPathComponent) }) }
    var dsThuMuc: [String: [String]] = [:], kq: [String] = [], daCo = Set<String>()
    for (url, p) in dat {
      let thuMuc = (p as NSString).deletingLastPathComponent, ten = (p as NSString).lastPathComponent
      let dsTen = dsThuMuc[thuMuc] ?? lietKe(thuMuc)
      dsThuMuc[thuMuc] = dsTen
      guard dsTen.contains(where: { khoaSo($0) == khoaSo(ten) }) else { lyDo?(url, "không liệt kê được thư mục"); continue }
      let duocCho = datTheoThuMuc[thuMuc] ?? []
      guard !coKeTienTo(ten: ten, dsTen: dsTen.filter { !duocCho.contains(khoaSo($0)) }) else { lyDo?(url, "có mục cùng tiền tố tên trong thư mục"); continue }
      for v in bienThe(url) where daCo.insert(v).inserted { kq.append(v) }
    }
    return kq
  }
}
