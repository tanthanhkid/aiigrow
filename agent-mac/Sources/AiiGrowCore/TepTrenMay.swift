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
  /// Tệp lớn hơn ⇒ không băm (không cho). Bài HTML tải về thường vài trăm KB.
  public static let toiDaByte = 20 * 1024 * 1024
  /// Máy chủ gửi tối đa 100 mục.
  public static let toiDaMuc = 100

  /// Chuỗi Con gõ / dán có phải địa chỉ tệp trên máy («file:…») không.
  public static func laTep(_ s: String) -> Bool {
    s.trimmingCharacters(in: .whitespacesAndNewlines).lowercased().hasPrefix("file:")
  }

  /// URL file:/// chuẩn (dạng `URL.absoluteString`: mã hoá phần trăm, giữ hoa thường) của một đường dẫn tuyệt đối.
  public static func muc(duongDan: String) -> String { URL(fileURLWithPath: duongDan, isDirectory: false).standardizedFileURL.absoluteString }

  /// Kiểm `muc` theo hợp đồng ⇒ đường dẫn tuyệt đối (đã giải mã phần trăm); sai ⇒ nil.
  /// file:/// · ≤ 500 ký tự · không `..` · không `?` / `#` · không `*` (ký tự đại diện của bộ lọc) · không ký tự điều khiển / khoảng trắng thô ·
  /// không `%2F` / `%5C` / `%00` (một tên tệp chứa «/» làm lệch thư mục khi kiểm kẽ tiền tố) · đuôi .html / .htm (không phân biệt hoa thường).
  public static func duongDan(muc: String) -> String? {
    guard !muc.isEmpty, muc.count <= toiDaKyTu, muc.hasPrefix("file:///") else { return nil }
    guard !muc.contains("?"), !muc.contains("#"), !muc.contains("*") else { return nil }
    guard !muc.unicodeScalars.contains(where: { CharacterSet.whitespacesAndNewlines.contains($0) || CharacterSet.controlCharacters.contains($0) }) else { return nil }
    let thuong = muc.lowercased()
    guard !thuong.contains("%2f"), !thuong.contains("%5c"), !thuong.contains("%00") else { return nil }
    guard let u = URL(string: muc), u.isFileURL, u.host == nil || u.host == "" else { return nil }
    let p = u.path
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

  /// Các dạng URL của CÙNG một tệp mà Chromium có thể dựng: chuỗi máy chủ gửi + đường dẫn dạng NFC / NFD (Finder / Launch Services đưa NFD,
  /// gõ tay thường NFC — APFS coi là một tệp) × `;` để nguyên / `%3B` (Chromium FilePathToFileURL mã hoá `;`). Bộ lọc so theo byte nên thêm đủ.
  public static func bienThe(_ url: String) -> [String] {
    guard let p = duongDan(muc: url) else { return [] }
    var kq: [String] = [url], thay: Set<String> = [url]
    for d in [p.precomposedStringWithCanonicalMapping, p.decomposedStringWithCanonicalMapping] {
      let m = muc(duongDan: d)
      for v in [m, m.replacingOccurrences(of: ";", with: "%3B")] where duongDan(muc: v) != nil && thay.insert(v).inserted { kq.append(v) }
    }
    return kq
  }

  /// Băm sha256 hex chữ thường.
  public static func bam(_ d: Data) -> String { SHA256.hash(data: d).map { String(format: "%02x", $0) }.joined() }

  /// 64 ký tự hex (nhận cả hoa ⇒ trả chữ thường); sai ⇒ nil.
  public static func bamChuan(_ s: String?) -> String? {
    guard let t = s?.trimmingCharacters(in: .whitespaces).lowercased(), t.count == 64,
          t.unicodeScalars.allSatisfy({ ("0"..."9").contains($0) || ("a"..."f").contains($0) }) else { return nil }
    return t
  }

  /// Tên đem so kẽ tiền tố: chuẩn hoá Unicode (NFC) + chữ thường — ổ APFS mặc định không phân biệt hoa/thường và chuẩn hoá Unicode.
  static func khoaSo(_ s: String) -> String { s.precomposedStringWithCanonicalMapping.lowercased() }

  /// Trong `dsTen` (các mục cùng thư mục) có mục nào KHÁC tệp `ten` mà tên bắt đầu bằng `ten` không — có ⇒ Chromium cho `ten` là lọt sang mục đó.
  public static func coKeTienTo(ten: String, dsTen: [String]) -> Bool {
    let k = khoaSo(ten)
    return dsTen.contains { let m = khoaSo($0); return m != k && m.hasPrefix(k) }
  }

  public static let lyDoKhongDoc = "không đọc được tệp"

  /// URL được thêm vào URLAllowlist lượt này. Mỗi mục: `muc` hợp lệ + ổ máy này + băm hợp lệ + `bamTep` (đọc tệp thường, không theo symlink) khớp +
  /// thư mục liệt kê được và có chính tệp đó + không có mục nào trùng tiền tố (kẽ Chromium) — trừ mục cũng là tệp Ba Mẹ đã cho và băm khớp lượt
  /// này (mở lọt sang đó cũng là tệp được phép). Mỗi tệp đạt ⇒ mọi dạng URL của nó (bienThe). `lyDo` nhận câu vì sao một mục không được thêm.
  public static func urlDuocMo(_ ds: [TepChoPhep], bamTep: (String) -> String?, lietKe: (String) -> [String],
                               lyDo: ((String, String) -> Void)? = nil) -> [String] {
    // Lượt 1: băm.
    var dat: [(url: String, p: String)] = [], thay = Set<String>()
    for t in ds.prefix(toiDaMuc) {
      guard let p = duongDan(muc: t.url), let can = bamChuan(t.sha256) else { lyDo?(t.url, "mục sai dạng"); continue }
      guard laOMayNay(p) else { lyDo?(t.url, "tệp không ở ổ của máy này"); continue }
      guard thay.insert(t.url).inserted else { continue }
      guard let co = bamTep(p) else { lyDo?(t.url, lyDoKhongDoc); continue }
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
