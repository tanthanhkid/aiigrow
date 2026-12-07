// #422 «Xin thêm app / web» (thiết kế con-cai-mac 41–44, kết quả them-5ici9ysd): phần THUẦN của hộp xin hai thẻ — lọc lưới app đã cài,
// soạn lời xin gửi daemon (muc = bundle id khi chọn từ lưới, ten = tên app; thẻ web: địa chỉ Con gõ), chữ nút. Giao diện ở tray (XinMoView).
import Foundation

public enum XinThem {
  /// Ba thẻ của hộp xin: «App trên Mac» / «Trang web» / «Tệp trên máy» (#1020).
  public enum The: String, CaseIterable, Sendable { case app, web, tep }

  /// Tệp HTML Con đã chọn ở thẻ «Tệp trên máy» (tray băm lúc chọn).
  public struct TepChon: Equatable, Sendable {
    public var duongDan: String
    public var muc: String
    public var ten: String
    public var sha256: String
    public init(duongDan: String, muc: String, ten: String, sha256: String) { self.duongDan = duongDan; self.muc = muc; self.ten = ten; self.sha256 = sha256 }
  }

  /// Một lời xin sẵn sàng gửi (`kieu` = trường `kieu` của api/device/xin-duyet).
  public struct LoiXin: Equatable, Sendable {
    public var muc: String
    public var ten: String?
    public var kieu: String
    /// #1020: băm tệp (chỉ thẻ tệp).
    public var sha256: String?
    public init(muc: String, ten: String?, kieu: String, sha256: String? = nil) { self.muc = muc; self.ten = ten; self.kieu = kieu; self.sha256 = sha256 }
  }

  /// Chỉ «app» | «web» | «tep» đi lên máy chủ; giá trị lạ ⇒ nil (máy chủ tự xếp như trước #422).
  public static func kieuHopLe(_ k: String?) -> String? {
    guard let k = k?.trimmingCharacters(in: .whitespaces).lowercased(), ["app", "web", "tep"].contains(k) else { return nil }
    return k
  }

  /// #1020: một tệp Con chọn (NSOpenPanel / dán file:) ⇒ TepChon; đuôi khác .html/.htm, URL sai hợp đồng, ổ ngoài, quá lớn ⇒ nil. `noiDung` = nội dung đã đọc.
  public static func tepChon(duongDan: String, noiDung: Data) -> TepChon? {
    let muc = TepTrenMay.muc(duongDan: duongDan)
    guard let p = TepTrenMay.duongDan(muc: muc), TepTrenMay.laOMayNay(p), noiDung.count <= TepTrenMay.toiDaByte else { return nil }
    return TepChon(duongDan: p, muc: muc, ten: (p as NSString).lastPathComponent, sha256: TepTrenMay.bam(noiDung))
  }

  /// Vì sao một tệp chưa xin được (trước khi đọc nội dung) — câu cho Con; nil = đọc tiếp được.
  /// `laTepThuong` / `coByte`: thuộc tính tệp (nil = không đọc được thuộc tính / không có tệp).
  public static func lyDoTepSai(duongDan: String, laTepThuong: Bool?, coByte: Int?) -> String? {
    guard let thuong = laTepThuong, let co = coByte else { return cauTepKhongCo }
    guard TepTrenMay.duongDan(muc: TepTrenMay.muc(duongDan: duongDan)) != nil else { return cauTepSai }
    guard TepTrenMay.laOMayNay(duongDan) else { return cauTepONgoai }
    guard thuong else { return cauTepKhongDoc }
    guard co <= TepTrenMay.toiDaByte else { return cauTepLon }
    return nil
  }
  public static let cauTepKhongCo = "Không thấy tệp này trên máy. Con bấm «Chọn tệp…» để chọn lại nhé."
  public static let cauTepONgoai = "Tệp ở ổ ngoài hoặc ổ mạng. Con chép tệp vào máy (vd Tải về) rồi chọn lại nhé."
  public static let cauTepKhongDoc = "Không đọc được tệp này. Con chọn tệp khác nhé."
  public static let cauTepLon = "Tệp lớn quá (hơn 20 MB). Con nhờ Ba Mẹ mở giúp nhé."

  /// #1020: Con dán «file:…» vào thẻ «Trang web» ⇒ đường dẫn tệp (để chọn sẵn ở thẻ tệp); không phải file: ⇒ nil.
  /// Không kiểm đuôi ở đây — thẻ tệp nói rõ khi không phải .html/.htm.
  public static func duongDanDan(_ s: String) -> String? {
    let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
    guard TepTrenMay.laTep(t) else { return nil }
    var con = String(t.dropFirst("file:".count))
    if con.hasPrefix("//") { con.removeFirst(2) }
    if con.lowercased().hasPrefix("localhost/") { con.removeFirst("localhost".count) }
    if let cat = con.firstIndex(where: { $0 == "?" || $0 == "#" }) { con = String(con[..<cat]) }   // «bai.html#phan2» chép từ thanh địa chỉ
    let p = con.removingPercentEncoding ?? con                // dán chưa mã hoá («Bao Anh», «bài») vẫn đọc được
    guard p.hasPrefix("/"), !p.hasPrefix("//") else { return nil }
    return p
  }

  /// Câu khi Con dán file: vào thẻ «Trang web» (chuyển sang thẻ tệp, không báo «không hợp lệ»).
  public static let cauDanTep = "Đây là tệp trên máy. Con xin ở thẻ «Tệp trên máy» này để Ba Mẹ cho mở đúng tệp nhé."
  /// Câu khi tệp chọn không phải .html / .htm hoặc không đọc được.
  public static let cauTepSai = "Chỉ xin mở được tệp .html hoặc .htm. Con chọn tệp khác nhé."

  /// Đường dẫn rút gọn cho Con xem: thư mục nhà ⇒ «~», giữa quá dài ⇒ «…».
  public static func duongDanGon(_ p: String, nha: String = NSHomeDirectory(), toiDa: Int = 60) -> String {
    var s = p
    if !nha.isEmpty, s.hasPrefix(nha + "/") { s = "~" + s.dropFirst(nha.count) }
    guard s.count > toiDa, toiDa > 10 else { return s }
    let duoi = toiDa * 2 / 3, dau = toiDa - duoi - 1
    return String(s.prefix(dau)) + "…" + String(s.suffix(duoi))
  }

  /// Tên hiển thị đi qua IPC: bỏ ký tự điều khiển, cắt khoảng trắng, tối đa 100 ký tự; rỗng ⇒ nil.
  public static func tenGon(_ ten: String?) -> String? {
    guard let ten else { return nil }
    let t = String(ten.unicodeScalars.filter { !CharacterSet.controlCharacters.contains($0) }).trimmingCharacters(in: .whitespacesAndNewlines)
    return t.isEmpty ? nil : String(t.prefix(100))
  }

  /// Tên Con thấy cho một lời xin: tên app (nếu có) › muc.
  public static func tenHien(muc: String, ten: String?) -> String { tenGon(ten) ?? muc }

  /// Lưới «App đã cài trên Mac»: bỏ trùng bundle id (cùng app ở /Applications và ~/Applications), bỏ tên rỗng, xếp theo tên.
  public static func dsApp(_ ds: [AppMay]) -> [AppMay] {
    var thay = Set<String>()
    return ds.filter { a in
      let k = a.muc.lowercased()
      guard !k.isEmpty, !a.ten.trimmingCharacters(in: .whitespaces).isEmpty, !thay.contains(k) else { return false }
      thay.insert(k); return true
    }
    .sorted { $0.ten.localizedStandardCompare($1.ten) == .orderedAscending }
  }

  /// App điền sẵn khi mở hộp từ màn «… chưa có trong danh sách» (tên hoặc bundle id app vừa bị đóng).
  public static func appBanDau(_ ds: [AppMay], _ ten: String) -> AppMay? {
    let t = ten.trimmingCharacters(in: .whitespaces)
    guard !t.isEmpty else { return nil }
    return ds.first { $0.muc.caseInsensitiveCompare(t) == .orderedSame } ?? ds.first { $0.ten.caseInsensitiveCompare(t) == .orderedSame }
  }

  /// Lời xin của thẻ đang mở; nil = chưa đủ (chưa chọn app / chưa gõ địa chỉ) ⇒ nút gửi tắt.
  /// Thẻ app: `app` chọn từ lưới (muc = bundle id) hoặc `tenTran` (app vừa bị đóng mà không thấy trong lưới — máy chủ nhận tên trần).
  public static func loiXin(the: The, app: AppMay?, tenTran: String = "", web: String, tep: TepChon? = nil) -> LoiXin? {
    switch the {
    case .tep:
      guard let tep, TepTrenMay.duongDan(muc: tep.muc) != nil, let b = TepTrenMay.bamChuan(tep.sha256) else { return nil }
      return LoiXin(muc: tep.muc, ten: tep.ten, kieu: "tep", sha256: b)
    case .app:
      if let app { return LoiXin(muc: app.muc, ten: app.ten, kieu: "app") }
      let t = tenTran.trimmingCharacters(in: .whitespaces)
      return t.isEmpty ? nil : LoiXin(muc: t, ten: t, kieu: "app")
    case .web:
      let w = web.trimmingCharacters(in: .whitespacesAndNewlines)
      return w.isEmpty || TepTrenMay.laTep(w) ? nil : LoiXin(muc: w, ten: nil, kieu: "web")      // file: ⇒ thẻ tệp (#1020)
    }
  }

  /// Chữ nút gửi (thiết kế 43 / 44).
  public static func nut(the: The, tenApp: String?) -> String {
    switch the {
    case .app:
      let t = tenApp?.trimmingCharacters(in: .whitespaces) ?? ""
      return "Xin Ba Mẹ thêm " + (t.isEmpty ? "app" : t)
    case .web: return "Xin Ba Mẹ mở trang này"
    case .tep: return "Xin Ba Mẹ mở tệp này"
    }
  }
}
