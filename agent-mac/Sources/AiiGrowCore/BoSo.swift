// #903: MỘT bộ số «sao / phút chơi» cho mọi màn — BẢN CHÉP Swift của server/lib/quy-doi-sao.ts › tinhBoSo / docBoSo (cùng tên trường, cùng câu chữ).
// Bản chép thứ hai: mobile/ios-khien/ConCore/BoSo.swift (giống y nguyên). Cả hai chạy HẾT bảng ca server/lib/test-fixtures/bo-so-ca.json (BoSoTests).
// Máy chủ gắn bộ số vào khối `sao` của dong-bo dưới khoá `so`; màn chỉ đọc `so` (hoặc dựng từ trường cũ khi máy chủ cũ), KHÔNG tự ghép «N sao = N phút».
//   • 1 sao = 1 phút «Tính phút». «N sao» luôn là sao KHẢ DỤNG; phút chơi được lúc này (`phutChoiDuoc`) = min(sao, phần còn giới hạn ngày / lượt) — hai số khác nhau khi giới hạn kẹp.
import Foundation

/// Phần giới hạn giờ chơi cần cho bộ số (server/lib/gioi-han-choi.ts › GioiHanChoi).
public struct GioiHanSo: Equatable, Sendable {
  public var apDung: Bool
  public var phutToiDa: Double?
  public var conNgay: Double?
  public var conLuot: Double?
  public var ngayPhut: Double?
  public var lyDoKhoa: String?
  public var nghiDenGio: String?
  public init(apDung: Bool = true, phutToiDa: Double? = nil, conNgay: Double? = nil, conLuot: Double? = nil, ngayPhut: Double? = nil,
              lyDoKhoa: String? = nil, nghiDenGio: String? = nil) {
    self.apDung = apDung; self.phutToiDa = phutToiDa; self.conNgay = conNgay; self.conLuot = conLuot; self.ngayPhut = ngayPhut
    self.lyDoKhoa = lyDoKhoa; self.nghiDenGio = nghiDenGio
  }

  /// Trừ `d` phút chơi tại máy khỏi phần còn của ngày / lượt (không âm); `phutToiDa` = nhỏ nhất của hai phần còn (không có ⇒ trừ thẳng).
  public func truPhut(_ d: Int) -> GioiHanSo {
    guard d > 0 else { return self }
    let x = Double(d)
    var g = self
    g.conNgay = conNgay.map { max(0, $0 - x) }
    g.conLuot = conLuot.map { max(0, $0 - x) }
    let con = [g.conNgay, g.conLuot].compactMap { $0 }
    g.phutToiDa = con.min() ?? phutToiDa.map { max(0, $0 - x) }
    return g
  }
}

/// BỘ SỐ của một Con lúc này (khối `so` của máy chủ).
public struct BoSo: Codable, Equatable, Sendable {
  public struct Cau: Codable, Equatable, Sendable {
    /// «49 sao»
    public var sao: String
    /// «= 49 phút chơi» / «hôm nay chơi được 38 phút (theo giới hạn giờ chơi)» / «đang nghỉ giữa hai lượt, chơi tiếp lúc 15:30»
    public var phut: String
    /// «còn 49 sao = 49 phút chơi» / «còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)»
    public var con: String
    /// «Hôm nay đã chơi 7 phút · −7 sao»
    public var daChoi: String
    /// «Đang nợ Ba Mẹ 20 sao» (không nợ ⇒ nil)
    public var no: String?
    public init(sao: String, phut: String, con: String, daChoi: String, no: String?) {
      self.sao = sao; self.phut = phut; self.con = con; self.daChoi = daChoi; self.no = no
    }
  }
  public var sao: Int
  public var no: Int
  public var saoVayChuaTieu: Int
  public var daChoi: Int
  public var saoTru: Int
  public var phutChoiDuoc: Int
  public var saoBiGiu: Int
  /// het_sao | het_gio_ngay | dang_nghi | gioi_han_ngay | gioi_han_luot | nil
  public var lyDo: String?
  public var gioiHanNgay: Int?
  public var conNgay: Int?
  public var hetSao: Bool
  public var choiDuoc: Bool
  public var cau: Cau

  public init(sao: Int, no: Int, saoVayChuaTieu: Int, daChoi: Int, saoTru: Int, phutChoiDuoc: Int, saoBiGiu: Int, lyDo: String?, gioiHanNgay: Int?,
              conNgay: Int?, hetSao: Bool, choiDuoc: Bool, cau: Cau) {
    self.sao = sao; self.no = no; self.saoVayChuaTieu = saoVayChuaTieu; self.daChoi = daChoi; self.saoTru = saoTru; self.phutChoiDuoc = phutChoiDuoc
    self.saoBiGiu = saoBiGiu; self.lyDo = lyDo; self.gioiHanNgay = gioiHanNgay; self.conNgay = conNgay; self.hetSao = hetSao; self.choiDuoc = choiDuoc; self.cau = cau
  }

  /// Giải mã KHOAN DUNG (Codable): thiếu trường nào dùng mặc định, thiếu `cau` ⇒ dựng lại bằng `tinhBoSo` — một khối `so` lạ không được làm hỏng cả Policy / kế hoạch.
  private enum CodingKeys: String, CodingKey {
    case sao, no, saoVayChuaTieu, daChoi, saoTru, phutChoiDuoc, saoBiGiu, lyDo, gioiHanNgay, conNgay, hetSao, choiDuoc, cau
  }
  public init(from d: Decoder) throws {
    let c = try d.container(keyedBy: CodingKeys.self)
    let n = { (k: CodingKeys) -> Int? in
      if let i = try? c.decodeIfPresent(Int.self, forKey: k) { return i }
      return (try? c.decodeIfPresent(Double.self, forKey: k)).flatMap { $0 }.map { Int($0.rounded(.down)) }
    }
    let sao = n(.sao) ?? 0, phut = n(.phutChoiDuoc) ?? sao
    let da = n(.daChoi) ?? 0
    self.sao = sao; self.no = n(.no) ?? 0; self.saoVayChuaTieu = n(.saoVayChuaTieu) ?? 0; self.daChoi = da; self.saoTru = n(.saoTru) ?? da
    self.phutChoiDuoc = phut; self.saoBiGiu = n(.saoBiGiu) ?? max(0, sao - phut)
    self.lyDo = (try? c.decodeIfPresent(String.self, forKey: .lyDo)).flatMap { $0 }.flatMap { $0.isEmpty ? nil : $0 }
    self.gioiHanNgay = n(.gioiHanNgay); self.conNgay = n(.conNgay)
    self.hetSao = (try? c.decodeIfPresent(Bool.self, forKey: .hetSao)).flatMap { $0 } ?? (sao <= 0)
    self.choiDuoc = (try? c.decodeIfPresent(Bool.self, forKey: .choiDuoc)).flatMap { $0 } ?? (phut > 0)
    if let cau = try? c.decodeIfPresent(Cau.self, forKey: .cau) { self.cau = cau }
    else { self.cau = QuyDoiSao.tinhBoSo(tong: Double(sao), no: Double(self.no), daChoi: Double(da),
                                         gioiHan: sao > phut ? GioiHanSo(phutToiDa: Double(phut), conNgay: Double(phut)) : nil).cau }
  }

  /// Đọc khoan dung từ JSON máy chủ (`sao.so`). Thiếu `sao` / `phutChoiDuoc` / `cau` ⇒ nil (máy chủ cũ).
  public static func doc(_ v: Any?) -> BoSo? {
    guard let o = v as? [String: Any], let c = o["cau"] as? [String: Any] else { return nil }
    let n = { (k: String) -> Int? in (o[k] as? NSNumber).flatMap { $0.doubleValue.isFinite ? Int($0.doubleValue.rounded(.down)) : nil } }
    let s = { (k: String) in c[k] as? String }
    guard let sao = n("sao"), let phut = n("phutChoiDuoc"), let cs = s("sao"), let cp = s("phut"), let cc = s("con") else { return nil }
    return BoSo(sao: sao, no: n("no") ?? 0, saoVayChuaTieu: n("saoVayChuaTieu") ?? 0, daChoi: n("daChoi") ?? 0, saoTru: n("saoTru") ?? n("daChoi") ?? 0,
                phutChoiDuoc: phut, saoBiGiu: n("saoBiGiu") ?? max(0, sao - phut), lyDo: (o["lyDo"] as? String).flatMap { $0.isEmpty ? nil : $0 },
                gioiHanNgay: n("gioiHanNgay"), conNgay: n("conNgay"), hetSao: (o["hetSao"] as? Bool) ?? (sao <= 0), choiDuoc: (o["choiDuoc"] as? Bool) ?? (phut > 0),
                cau: Cau(sao: cs, phut: cp, con: cc, daChoi: s("daChoi") ?? "", no: s("no")))
  }

  /// «49 sao = 49 phút chơi» · bị kẹp: «49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)» (màn không có chữ «còn»).
  public var cauSaoPhut: String { saoBiGiu > 0 ? "\(cau.sao) · \(cau.phut)" : "\(cau.sao) \(cau.phut)" }

  /// «Còn 49 sao = 49 phút chơi» (hoa chữ đầu — tiêu đề / dòng riêng).
  public var cauConHoa: String { cau.con.prefix(1).uppercased() + cau.con.dropFirst() }

  /// Giới hạn suy ngược từ bộ số (khi chưa có khối `gioiHan` riêng): bị kẹp ⇒ trần = phút chơi được.
  public var gioiHanTuSo: GioiHanSo? {
    guard saoBiGiu > 0 else { return nil }
    let khoa = (lyDo == "het_gio_ngay" || lyDo == "dang_nghi") ? lyDo : nil
    return GioiHanSo(apDung: true, phutToiDa: Double(phutChoiDuoc), conNgay: Double(lyDo == "gioi_han_luot" ? max(conNgay ?? phutChoiDuoc, phutChoiDuoc + 1) : (conNgay ?? phutChoiDuoc)),
                     conLuot: lyDo == "gioi_han_luot" ? Double(phutChoiDuoc) : nil,
                     ngayPhut: gioiHanNgay.map(Double.init), lyDoKhoa: khoa, nghiDenGio: nil)
  }

  /// ĐẾM LÙI offline: chỉ từ SỐ MÁY CHỦ ĐƯA (self) trừ `d` phút «Tính phút» đã chơi tại máy sau lúc đồng bộ.
  /// `gioiHan` = giới hạn tại chỗ ĐÃ trừ d (conNgay − d, conLuot − d, lyDoKhoa tại chỗ); nil ⇒ suy từ chính bộ số rồi trừ d.
  /// d = 0 ⇒ nguyên văn bộ số của máy chủ (`cau.con` / `cau.phut` không đổi).
  public func demLui(daChoi d: Int, gioiHan: GioiHanSo? = nil) -> BoSo {
    guard d > 0 else { return self }
    let gh = gioiHan ?? gioiHanTuSo?.truPhut(d)
    return QuyDoiSao.tinhBoSo(tong: Double(sao - d), no: Double(no), daChoi: Double(daChoi + d), gioiHan: gh)
  }
}

public enum QuyDoiSao {
  public static let saoMoiPhut = 1

  private static func lamTron(_ x: Double) -> Int { x.isFinite ? Int((x + 0.5).rounded(.down)) : 0 }
  /// Số sao khả dụng (≥ 0, nguyên) từ tổng sổ cái.
  public static func saoKhaDungTu(_ tong: Double) -> Int { max(0, lamTron(tong)) }
  /// Sao → phút chơi theo tỉ lệ (chưa tính giới hạn).
  public static func phutTuSao(_ sao: Int) -> Int { lamTron(Double(saoKhaDungTu(Double(sao))) / Double(saoMoiPhut)) }
  static func xuong(_ x: Double) -> Int { x.isFinite ? max(0, Int((x + 1e-6).rounded(.down))) : 0 }
  /// Phút chơi được: sao quy ra phút, kẹp theo phần còn của giới hạn (nil = không giới hạn; làm tròn xuống).
  public static func phutChoiDuoc(sao: Int, conGioiHan: Double?) -> Int {
    let tuSao = phutTuSao(sao)
    return conGioiHan.map { min(tuSao, xuong($0)) } ?? tuSao
  }
  public static func saoBiGiu(sao: Int, phutChoi: Int) -> Int { max(0, phutTuSao(sao) - max(0, phutChoi)) }

  /// 1020 ⇒ «1.020», −20 ⇒ «−20» (dấu trừ U+2212).
  public static func so(_ n: Int) -> String {
    let a = String(abs(n))
    var ra = ""
    for (i, c) in a.reversed().enumerated() { if i > 0 && i % 3 == 0 { ra.append(".") }; ra.append(c) }
    return (n < 0 ? "\u{2212}" : "") + String(ra.reversed())
  }
  /// «= 49 phút chơi» · bị giới hạn: «hôm nay chơi được 38 phút (theo giới hạn giờ chơi)».
  public static func cauPhutChoi(sao: Int, phutChoi: Int) -> String {
    saoBiGiu(sao: sao, phutChoi: phutChoi) > 0 ? "hôm nay chơi được \(so(phutChoi)) phút (theo giới hạn giờ chơi)" : "= \(so(phutTuSao(sao))) phút chơi"
  }
  /// «còn 49 sao = 49 phút chơi» · bị giới hạn: «còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)».
  public static func cauConSao(sao: Int, phutChoi: Int) -> String {
    let s = saoKhaDungTu(Double(sao))
    return saoBiGiu(sao: s, phutChoi: phutChoi) > 0 ? "còn \(so(s)) sao · \(cauPhutChoi(sao: s, phutChoi: phutChoi))" : "còn \(so(s)) sao \(cauPhutChoi(sao: s, phutChoi: phutChoi))"
  }

  /// Công thức DUY NHẤT của bộ số. `tong` = tổng sổ cái · `no` = tổng (vay + trả nợ) · `daChoi` = sao đã trừ vì chơi hôm nay · `gioiHan` = trạng thái giới hạn lúc này.
  public static func tinhBoSo(tong: Double, no: Double, daChoi: Double, gioiHan: GioiHanSo? = nil) -> BoSo {
    let sao = saoKhaDungTu(tong), noI = max(0, lamTron(no)), da = max(0, lamTron(daChoi))
    let gh = (gioiHan?.apDung ?? false) ? gioiHan : nil
    let phut = phutChoiDuoc(sao: sao, conGioiHan: gh?.phutToiDa), giu = sao - phut
    let theoLuot: Bool = { guard let gh, let l = gh.conLuot else { return false }; return gh.conNgay == nil || l < gh.conNgay! }()
    let lyDo: String? = sao <= 0 ? "het_sao" : (giu <= 0 || gh == nil) ? nil
      : gh!.lyDoKhoa == "het_gio_ngay" ? "het_gio_ngay" : gh!.lyDoKhoa == "dang_nghi" ? "dang_nghi" : theoLuot ? "gioi_han_luot" : "gioi_han_ngay"
    let cauPhut: String
    switch lyDo {
    case "het_gio_ngay": cauPhut = gh!.ngayPhut.map { "hôm nay đã chơi đủ \(so(lamTron($0))) phút (theo giới hạn giờ chơi)" } ?? "hôm nay đã hết giờ chơi (theo giới hạn giờ chơi)"
    case "dang_nghi": cauPhut = (gh!.nghiDenGio.flatMap { $0.isEmpty ? nil : $0 }).map { "đang nghỉ giữa hai lượt, chơi tiếp lúc \($0)" } ?? "đang nghỉ giữa hai lượt chơi"
    case "gioi_han_luot": cauPhut = "lượt này chơi được \(so(phut)) phút (theo giới hạn mỗi lượt)"
    default: cauPhut = cauPhutChoi(sao: sao, phutChoi: phut)
    }
    return BoSo(sao: sao, no: noI, saoVayChuaTieu: min(sao, noI), daChoi: da, saoTru: da, phutChoiDuoc: phut, saoBiGiu: giu, lyDo: lyDo,
                gioiHanNgay: gh?.ngayPhut.map { lamTron($0) }, conNgay: gh?.conNgay.map { xuong($0) }, hetSao: sao <= 0, choiDuoc: phut > 0,
                cau: BoSo.Cau(sao: "\(so(sao)) sao", phut: cauPhut,
                              con: giu > 0 ? "còn \(so(sao)) sao · \(cauPhut)" : "còn \(so(sao)) sao \(cauPhut)",
                              daChoi: "Hôm nay đã chơi \(so(da)) phút · \u{2212}\(so(da)) sao", no: noI > 0 ? "Đang nợ Ba Mẹ \(so(noI)) sao" : nil))
  }

  /// Máy chủ cũ (chưa có `so`) ⇒ dựng từ trường cũ bằng CÙNG công thức: `saoTieuDuoc` (nếu có) = sao khả dụng; `phutChoiDuoc` = phút đã kẹp
  /// (`phutCon`); không có `saoTieuDuoc` ⇒ sao khả dụng = lớn nhất của `sao` / `phutCon` (bản rất cũ: phutCon = tiêu được).
  public static func docBoSo(sao: Int?, phutCon: Int?, saoTieuDuoc: Int?, no: Int, daChoi: Int) -> BoSo {
    let tong = saoTieuDuoc ?? max(sao ?? 0, phutCon ?? 0)
    let kep = phutCon
    let gh: GioiHanSo? = (saoTieuDuoc != nil && kep != nil && kep! < saoKhaDungTu(Double(tong)))
      ? GioiHanSo(apDung: true, phutToiDa: Double(kep!), conNgay: Double(kep!), ngayPhut: nil) : nil
    return tinhBoSo(tong: Double(tong), no: Double(no), daChoi: Double(daChoi), gioiHan: gh)
  }
}
