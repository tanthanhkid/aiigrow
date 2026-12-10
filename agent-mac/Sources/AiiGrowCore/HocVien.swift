// App của HỌC VIÊN (Con) trên Mac — hai chiều với Ba Mẹ, cùng máy chủ với agent-win (server/lib/hoc-vien.ts, /api/device/hoc-vien/*).
// Bản dịch THUẦN của agent-win AiiGrow.Core/HocVien.cs: mô hình + chữ hiển thị + luật nhỏ, không AppKit/SwiftUI ⇒ test được.
// Mọi luật (tần suất, thời gian tối thiểu, ảnh trùng, trừ sao, tồn kho) do MÁY CHỦ quyết; app chỉ hiện và gửi.
// Số sao: như Windows (AppForm), app Con hiện số dư / giá quà lấy từ hoc-vien/* — TrangThai (menu, màn khoá) vẫn KHÔNG mang số sao.
import Foundation

// MARK: - Đọc JSON khoan dung (id số hay chuỗi, số nguyên hay thực, null)

enum JsonMem {
  static func chuoi(_ v: Any?) -> String? {
    if let s = v as? String { return s }
    if let n = v as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID() { return n.stringValue }
    return nil
  }
  static func so(_ v: Any?) -> Int? {
    if let n = v as? NSNumber { let d = n.doubleValue; return d.isFinite ? Int(d.rounded(.down)) : nil }
    if let s = v as? String { return Int(s) }
    return nil
  }
  static func thuc(_ v: Any?) -> Double? {
    if let n = v as? NSNumber { let d = n.doubleValue; return d.isFinite ? d : nil }
    if let s = v as? String { return Double(s) }
    return nil
  }
  static func dung(_ v: Any?) -> Bool { (v as? Bool) ?? ((v as? NSNumber)?.boolValue ?? false) }
  static func ngay(_ v: Any?) -> Date? { NgayGio.doc(v as? String) }
  static func ds(_ v: Any?) -> [[String: Any]] { v as? [[String: Any]] ?? [] }
  static func doc(_ raw: Data) -> [String: Any]? { (try? JSONSerialization.jsonObject(with: raw)) as? [String: Any] }
}

// MARK: - Mô hình

/// Một nhiệm vụ trong «Việc của Con». `trangThai`: san_sang | dang_lam | can_bo_sung | du_hom_nay | du_tuan.
public struct HvNhiemVu: Equatable, Identifiable {
  public var id = "", ten = "", moTa = "", nhom = "khac"
  public var diem = 0
  /// anh | video | ghi_am | van_ban | tu_dong.
  public var bangChung = "anh"
  public var kieu = "thuong"
  public var han: Date?
  public var phutToiThieu = 0
  public var trangThai = "san_sang"
  /// Id lượt đang làm / cần bổ sung (nil nếu chưa bắt đầu).
  public var luot: String?
  public var dangCho = 0
  public var giaoRieng = false
  /// Lý do Ba Mẹ nhờ bổ sung (chỉ khi can_bo_sung).
  public var lyDo: String?
  /// Mã hình Ba Mẹ chọn (`tasks.hinh`, vd «dan_piano» — kho 55 hình #1166); thẻ việc hiện hình qua `HinhViecKho` (#1180).
  public var hinh: String?
  public init() {}
  init(_ o: [String: Any]) {
    id = JsonMem.chuoi(o["id"]) ?? ""; ten = o["ten"] as? String ?? ""; moTa = o["moTa"] as? String ?? ""; nhom = o["nhom"] as? String ?? "khac"
    diem = JsonMem.so(o["diem"]) ?? 0; bangChung = o["bangChung"] as? String ?? "anh"; kieu = o["kieu"] as? String ?? "thuong"
    han = JsonMem.ngay(o["han"]); phutToiThieu = JsonMem.so(o["phutToiThieu"]) ?? 0; trangThai = o["trangThai"] as? String ?? "san_sang"
    luot = JsonMem.chuoi(o["luot"]).flatMap { $0.isEmpty ? nil : $0 }; dangCho = JsonMem.so(o["dangCho"]) ?? 0
    giaoRieng = JsonMem.dung(o["giaoRieng"]); lyDo = o["lyDo"] as? String; hinh = o["hinh"] as? String
  }
  /// Icon kho hình của việc (#1180) — nil: việc tự chấm, mã cũ, không có mã ⇒ thẻ giữ như trước (không hình).
  public var icHinh: String? { HinhViecKho.ic(hinh: hinh, bangChung: bangChung) }
}

public struct HvLuot: Equatable, Identifiable {
  public var id = "", ten = ""
  /// cho_duyet | duoc_duyet | tu_choi | can_bo_sung.
  public var trangThai = ""
  public var diem: Int?
  public var lyDo: String?, loiKhen: String?
  public var luc: Date?
  public init() {}
  init(_ o: [String: Any]) {
    id = JsonMem.chuoi(o["id"]) ?? ""; ten = o["ten"] as? String ?? ""; trangThai = o["trangThai"] as? String ?? ""
    diem = JsonMem.so(o["diem"]); lyDo = o["lyDo"] as? String; loiKhen = o["loiKhen"] as? String; luc = JsonMem.ngay(o["luc"])
  }
}

public struct HvLoiKhen: Equatable, Identifiable {
  public var id = "", noiDung = ""
  public var phanHoi: String?
  public var luc: Date?
  public init() {}
  init(_ o: [String: Any]) {
    id = JsonMem.chuoi(o["id"]) ?? ""; noiDung = o["noiDung"] as? String ?? ""; phanHoi = o["phanHoi"] as? String; luc = JsonMem.ngay(o["luc"])
  }
}

public struct HvPhieu: Equatable, Identifiable {
  public var id = "", ten = ""
  public var diem = 0
  public init() {}
  init(_ o: [String: Any]) { id = JsonMem.chuoi(o["id"]) ?? ""; ten = o["ten"] as? String ?? ""; diem = JsonMem.so(o["diem"]) ?? 0 }
}

public struct HvCapDo: Equatable {
  public var cap = 1, diemCapSau = 0, conThieu = 0
  public init() {}
  init(_ o: [String: Any]?) {
    guard let o else { return }
    cap = JsonMem.so(o["cap"]) ?? 1; diemCapSau = JsonMem.so(o["diemCapSau"]) ?? 0; conThieu = JsonMem.so(o["conThieu"]) ?? 0
  }
}

/// `quy` của hoc-vien/tong-quan: từ 15/11 `daDung` = phút «Tính phút» đã chơi hôm nay (mọi máy), `conPhut` = sao tiêu được.
public struct HvQuy: Equatable {
  public var conPhut = 0, tongPhut = 0, daDung = 0
  public init() {}
  init(_ o: [String: Any]) {
    conPhut = JsonMem.so(o["conPhut"]) ?? 0; tongPhut = JsonMem.so(o["tongPhut"]) ?? 0; daDung = JsonMem.so(o["daDung"]) ?? 0
  }
}

/// GET hoc-vien/sao (máy chủ bù app Con): sổ sao + `lichSu[]` (dòng sổ: «Ba Mẹ cho vay 15 sao», «Chơi Roblox 20 phút») + `appHomNay[]`.
/// Máy chủ chưa có hai mảng ⇒ rỗng (tray giữ cách hiện cũ).
public struct HvSao: Equatable {
  public struct Dong: Equatable, Identifiable {
    public var id = "", kieu = "", chuThich = ""
    public var sao = 0
    public var luc: Date?
  }
  public struct App: Equatable {
    public var ten = "", muc = "", nhom = ""
    public var phut = 0, sao = 0
  }
  public var soSao: SoSao?
  public var phutChoiHomNay: Int?
  public var lichSu: [Dong] = []
  public var appHomNay: [App] = []
  public init() {}
  public static func doc(_ raw: Data) -> HvSao? {
    guard let o = JsonMem.doc(raw), o["sao"] != nil else { return nil }
    var h = HvSao()
    h.soSao = SoSao.doc(o)
    h.phutChoiHomNay = JsonMem.so(o["phutChoiHomNay"])
    h.lichSu = JsonMem.ds(o["lichSu"]).compactMap { d in
      guard let c = d["chuThich"] as? String, !c.isEmpty else { return nil }
      var x = Dong(); x.id = JsonMem.chuoi(d["id"]) ?? UUID().uuidString; x.kieu = d["kieu"] as? String ?? ""; x.chuThich = c
      x.sao = JsonMem.so(d["sao"]) ?? 0; x.luc = NgayGio.doc(d["luc"] as? String); return x
    }
    h.appHomNay = JsonMem.ds(o["appHomNay"]).compactMap { d in
      guard let t = d["ten"] as? String, !t.isEmpty else { return nil }
      var a = App(); a.ten = t; a.muc = d["muc"] as? String ?? ""; a.nhom = d["nhom"] as? String ?? ""
      a.phut = JsonMem.so(d["phut"]) ?? 0; a.sao = JsonMem.so(d["sao"]) ?? 0; return a
    }
    return h
  }
  /// «Roblox 30 phút · −30 sao» / «Từ điển không tính phút».
  public static func dongApp(_ a: App) -> String {
    a.nhom == "khong_tinh_phut" ? "\(a.ten) không tính phút" : "\(a.ten) \(a.phut) phút" + (a.sao > 0 ? " · " + ChuSao.so(-a.sao) + " sao" : "")
  }
}

/// GET hoc-vien/tong-quan.
public struct HvTongQuan: Equatable {
  public var tenCon = ""
  public var soDu = 0, tongKiem = 0, diemChoDuyet = 0
  public var capDo = HvCapDo()
  public var nhiemVu: [HvNhiemVu] = []
  public var gan: [HvLuot] = []
  public var loiKhen: [HvLoiKhen] = []
  public var phieuCho: [HvPhieu] = []
  /// Quỹ cũ (05/11) — từ 15/11 chỉ còn `daDung` = phút «Tính phút» đã chơi hôm nay (mọi máy). nil = máy chủ cũ.
  public var quy: HvQuy?
  /// Sổ sao 15/11 (`soSao`, số dư âm khi nợ). nil = máy chủ cũ (dùng `soDu`).
  public var soSao: SoSao?
  /// 16/11: giới hạn giờ chơi. nil = máy chủ cũ.
  public var gioiHan: GioiHan?
  /// Số dư Con thấy (âm được) — `soSao.sao`, máy chủ cũ thì `soDu`.
  public var saoThay: Int { soSao?.sao ?? soDu }
  /// #315: sao TIÊU ĐƯỢC (`soDu` ≥ 0, gồm sao Ba Mẹ cho vay chưa tiêu) — đổi quà chặn / mở theo số này, không theo `saoThay`
  /// (Ba Mẹ cho vay N sao thì số dư đứng yên ⇒ hộp đổi quà báo «còn thiếu» mãi).
  public var saoDungDuoc: Int { max(0, soDu) }
  /// Nợ Ba Mẹ còn lại (0 khi máy chủ cũ).
  public var noBaMe: Int { max(0, soSao?.no ?? 0) }
  /// 14/11: chuỗi ngày + 7 ô ngày gần nhất (máy chủ cũ không gửi ⇒ nil, không hiện «Giỏi lắm!»).
  public var chuoi: HvChuoi?
  public init() {}
  public static func doc(_ raw: Data) -> HvTongQuan? {
    guard let o = JsonMem.doc(raw), o["nhiemVu"] != nil || o["soDu"] != nil else { return nil }
    var t = HvTongQuan()
    t.tenCon = (o["con"] as? [String: Any])?["ten"] as? String ?? ""
    t.soDu = JsonMem.so(o["soDu"]) ?? 0; t.tongKiem = JsonMem.so(o["tongKiem"]) ?? 0; t.diemChoDuyet = JsonMem.so(o["diemChoDuyet"]) ?? 0
    t.capDo = HvCapDo(o["capDo"] as? [String: Any])
    t.nhiemVu = JsonMem.ds(o["nhiemVu"]).map(HvNhiemVu.init)
    t.gan = JsonMem.ds(o["gan"]).map(HvLuot.init)
    t.loiKhen = JsonMem.ds(o["loiKhen"]).map(HvLoiKhen.init)
    t.phieuCho = JsonMem.ds(o["phieuCho"]).map(HvPhieu.init)
    if let q = o["quy"] as? [String: Any] { t.quy = HvQuy(q) }
    t.soSao = SoSao.doc(o["soSao"])
    t.gioiHan = GioiHan.doc(o["gioiHan"])
    if let c = o["chuoi"] as? [String: Any] { t.chuoi = HvChuoi(c) }
    return t
  }
}

/// 14/11 `tong-quan.chuoi` (server/lib/thanh-tich.ts › tuanChuoi): số ngày liền + 7 ô (cũ → hôm nay, giờ gia đình).
public struct HvChuoi: Equatable {
  public var soNgay = 0
  public var tuan: [HvNgayChuoi] = []
  public init(soNgay: Int = 0, tuan: [HvNgayChuoi] = []) { self.soNgay = soNgay; self.tuan = tuan }
  init(_ o: [String: Any]) {
    soNgay = JsonMem.so(o["soNgay"]) ?? 0
    tuan = JsonMem.ds(o["tuan"]).map { HvNgayChuoi(ngay: $0["ngay"] as? String ?? "", thu: JsonMem.so($0["thu"]) ?? 0, co: JsonMem.dung($0["co"]), bang: JsonMem.dung($0["bang"])) }
  }
}

/// Một ô ngày: `thu` 0 = CN … 6 = T7; `co` = có việc được duyệt; `bang` = Ba Mẹ đóng băng (không đứt chuỗi).
public struct HvNgayChuoi: Equatable {
  public var ngay: String, thu: Int, co: Bool, bang: Bool
  public init(ngay: String, thu: Int, co: Bool, bang: Bool = false) { self.ngay = ngay; self.thu = thu; self.co = co; self.bang = bang }
}

/// 14/11 «Giỏi lắm! N ngày liền» (con-ngay-thuong 25 them-jonn19rd — FR-03.06; bản Windows: agent-win ChuoiView): chữ + luật thuần.
/// Mac không có hộp «Ba Mẹ duyệt rồi!» riêng (tin mới là bảng nhỏ góc phải) ⇒ hiện «Giỏi lắm!» thay bảng tin khi tin duyệt tới.
public enum ChuoiView {
  static let tenThu = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]

  public static func thu(_ d: HvNgayChuoi, homNay: Bool) -> String { homNay ? "Nay" : tenThu[((d.thu % 7) + 7) % 7] }

  /// Chuỗi ≥ 2 ngày, hôm nay đã có việc được duyệt, chưa hiện hôm nay.
  public static func nenHien(_ c: HvChuoi?, daHienNgay: String?) -> Bool {
    guard let c, c.soNgay >= 2, let nay = c.tuan.last else { return false }
    return nay.co && nay.ngay != daHienNgay
  }

  public static func phu(_ soNgay: Int) -> String {
    let du = soNgay % 7
    return du == 0 ? "Làm đủ việc mỗi ngày · tròn \(soNgay / 7) tuần rồi!" : "Làm đủ việc mỗi ngày · thêm \(7 - du) ngày nữa là tròn tuần"
  }

  /// Lần duyệt vừa rồi (+`vuaCong` sao) đưa Con qua ngưỡng cấp hiện tại? Cấp c bắt đầu ở 100·(c−1)·c/2 sao kiếm được (server/lib/vi.ts › capDo).
  public static func moiLenCap(_ cap: HvCapDo, tongKiem: Int, vuaCong: Int) -> Bool {
    guard cap.cap > 1, vuaCong > 0 else { return false }
    let nguong = 100 * (cap.cap - 1) * cap.cap / 2
    return tongKiem >= nguong && tongKiem - vuaCong < nguong
  }

  /// «+N sao» trong lời tin duyệt («… +20 sao …») — như agent-win AppConView.DocTin.
  public static func saoTrongTin(_ noi: String) -> Int {
    guard let r = noi.range(of: #"\+(\d+)\s*sao"#, options: .regularExpression) else { return 0 }
    return Int(noi[r].filter(\.isNumber)) ?? 0
  }
}

public struct HvQua: Equatable, Identifiable {
  public var id = "", ten = "", loai = "qua"
  public var diem = 0
  public var du = false
  public var conThieu = 0
  public var chiCuoiTuan = false
  /// 06/11 (L14 bảng giá sao): dòng phụ («Voucher QR · 60 ngày»), mã hình, đang chờ trao từ lúc, tồn kho.
  public var moTa = "", hinh = ""
  public var choTraoTu: Date?
  public var tonKho: Int?
  /// 07/11 (`GET device/vi-qua`): điều kiện đổi do máy chủ tính — `conHopLe` (mặc định true), `lyDoKhong` (`chi_cuoi_tuan` | `du_thang`), `doiDuoc` (nil = chưa biết ⇒ lấy `du`).
  public var conHopLe = true
  public var lyDoKhong: String?
  public var doiDuoc: Bool?
  public init() {}
  init(_ o: [String: Any]) {
    // JSON null (NSNull) = chưa biết: conHopLe ⇒ true, doiDuoc ⇒ nil (lấy `du`)
    conHopLe = (o["conHopLe"] is NSNull || o["conHopLe"] == nil) ? true : JsonMem.dung(o["conHopLe"]); lyDoKhong = o["lyDoKhong"] as? String
    doiDuoc = (o["doiDuoc"] is NSNull || o["doiDuoc"] == nil) ? nil : JsonMem.dung(o["doiDuoc"])
    id = JsonMem.chuoi(o["id"]) ?? ""; ten = o["ten"] as? String ?? ""; loai = o["loai"] as? String ?? "qua"
    diem = JsonMem.so(o["sao"]) ?? JsonMem.so(o["diem"]) ?? 0; du = JsonMem.dung(o["du"]); conThieu = JsonMem.so(o["conThieu"]) ?? 0; chiCuoiTuan = JsonMem.dung(o["chiCuoiTuan"])
    moTa = o["moTa"] as? String ?? ""; hinh = o["hinh"] as? String ?? ""
    choTraoTu = NgayGio.doc(o["choTraoTu"] as? String); tonKho = JsonMem.so(o["tonKho"])
    if let dk = o["dieuKien"] as? [String: Any] {          // vi-qua: điều kiện nằm trong `dieuKien`
      if dk["chiCuoiTuan"] != nil { chiCuoiTuan = JsonMem.dung(dk["chiCuoiTuan"]) }
      if tonKho == nil { tonKho = JsonMem.so(dk["tonKho"]) }
    }
  }
}

/// Voucher AiiCafe trong ví quà: `qr` chỉ có khi còn dùng được (máy tự sinh ảnh QR từ chuỗi này).
public struct HvVoucher: Equatable {
  public var ten = "", ma = "", qr: String?, trangThai = ""
  public var menhGia: Int?
  public var hetHan: Date?
  public var conNgay: Int?
  public init() {}
  init(_ o: [String: Any]) {
    ten = o["ten"] as? String ?? ""; ma = o["ma"] as? String ?? ""; qr = (o["qr"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    trangThai = o["trangThai"] as? String ?? ""; menhGia = JsonMem.so(o["menhGia"]); hetHan = JsonMem.ngay(o["hetHan"]); conNgay = JsonMem.so(o["conNgay"])
  }
}

/// Một quà đã trao (30 gần nhất); quà voucher kèm `voucher`.
public struct HvQuaDaTrao: Equatable, Identifiable {
  public var id = "", ten = "", loai = ""
  public var sao = 0
  public var traoLuc: Date?
  public var voucher: HvVoucher?
  public init() {}
  init(_ o: [String: Any]) {
    id = JsonMem.chuoi(o["id"]) ?? ""; ten = o["ten"] as? String ?? ""; loai = o["loai"] as? String ?? ""
    sao = JsonMem.so(o["sao"]) ?? 0; traoLuc = JsonMem.ngay(o["traoLuc"])
    voucher = (o["voucher"] as? [String: Any]).map(HvVoucher.init)
  }
}

/// Phiếu đang chờ Ba Mẹ trao (sao đang giữ).
public struct HvPhieuCho: Equatable, Identifiable {
  public var id = "", ten = "", loai = ""
  public var sao = 0
  public var doiLuc: Date?
  public init() {}
  init(_ o: [String: Any]) {
    id = JsonMem.chuoi(o["id"]) ?? ""; ten = o["ten"] as? String ?? ""; loai = o["loai"] as? String ?? ""
    sao = JsonMem.so(o["sao"]) ?? 0; doiLuc = JsonMem.ngay(o["doiLuc"])
  }
}

public struct HvHuyHieu: Equatable, Identifiable {
  public var ma = "", ten = "", moTa = ""
  public var datLuc: Date?
  public var id: String { ma }
  public init() {}
  init(_ o: [String: Any]) {
    ma = o["ma"] as? String ?? ""; ten = o["ten"] as? String ?? ""; moTa = o["moTa"] as? String ?? ""; datLuc = JsonMem.ngay(o["datLuc"])
  }
}

/// GET device/vi-qua (V1, 07/11): ví quà của bé đang đăng nhập — quà áp cho bé kèm điều kiện, phiếu chờ trao, quà đã trao, voucher + QR, huy hiệu.
public struct HvViQua: Equatable {
  public var tenCon = ""
  public var sao = 0, saoGiu = 0
  public var qua: [HvQua] = []
  public var phieuCho: [HvPhieuCho] = []
  public var daTrao: [HvQuaDaTrao] = []
  public var voucher: [HvVoucher] = []
  public var huyHieu: [HvHuyHieu] = []
  public init() {}
  public static func doc(_ raw: Data) -> HvViQua? {
    guard let o = JsonMem.doc(raw), o["qua"] != nil, o["sao"] != nil else { return nil }
    var v = HvViQua()
    v.tenCon = (o["con"] as? [String: Any])?["ten"] as? String ?? ""
    v.sao = JsonMem.so(o["sao"]) ?? 0; v.saoGiu = JsonMem.so(o["saoGiu"]) ?? 0
    v.qua = JsonMem.ds(o["qua"]).map(HvQua.init)
    v.phieuCho = JsonMem.ds(o["phieuCho"]).map(HvPhieuCho.init)
    v.daTrao = JsonMem.ds(o["daTrao"]).map(HvQuaDaTrao.init)
    v.voucher = JsonMem.ds(o["voucher"]).map(HvVoucher.init)
    v.huyHieu = JsonMem.ds(o["huyHieu"]).map(HvHuyHieu.init)
    return v
  }
  public var coGi: Bool { !phieuCho.isEmpty || !daTrao.isEmpty || !voucher.isEmpty || !huyHieu.isEmpty }
}

/// GET hoc-vien/cua-hang.
public struct HvCuaHang: Equatable {
  public var soDu = 0
  public var qua: [HvQua] = []
  /// Sao đang bị giữ chờ Ba Mẹ trao (L14).
  public var saoGiu = 0
  public init() {}
  public static func doc(_ raw: Data) -> HvCuaHang? {
    guard let o = JsonMem.doc(raw), o["qua"] != nil else { return nil }
    var c = HvCuaHang(); c.soDu = JsonMem.so(o["soDu"]) ?? 0; c.qua = JsonMem.ds(o["qua"]).map(HvQua.init)
    c.saoGiu = JsonMem.so(o["saoGiu"]) ?? 0
    return c
  }
}

public struct HvTin: Equatable, Identifiable {
  public var id = "", loai = "", tieu = "", noi = ""
  public var luc: Date?
  public init() {}
  init(_ o: [String: Any]) {
    id = JsonMem.chuoi(o["id"]) ?? ""; loai = o["loai"] as? String ?? ""; tieu = o["tieu"] as? String ?? ""; noi = o["noi"] as? String ?? ""
    luc = JsonMem.ngay(o["luc"])
  }
}

/// GET hoc-vien/tin?sau=…
public struct HvTinDs: Equatable {
  public var ds: [HvTin] = []
  public var bay: Date?
  public init() {}
  public static func doc(_ raw: Data) -> HvTinDs? {
    guard let o = JsonMem.doc(raw), o["ds"] != nil else { return nil }
    var t = HvTinDs(); t.ds = JsonMem.ds(o["ds"]).map(HvTin.init); t.bay = JsonMem.ngay(o["bay"])
    return t
  }
}

public struct HvNopKq: Equatable {
  /// cho_duyet | duoc_duyet (nhiệm vụ tự duyệt).
  public var trangThai = ""
  public var nghiTrung = false
  public init(trangThai: String = "", nghiTrung: Bool = false) { self.trangThai = trangThai; self.nghiTrung = nghiTrung }
  public static func doc(_ raw: Data) -> HvNopKq? {
    guard let o = JsonMem.doc(raw), let t = o["trangThai"] as? String else { return nil }
    return HvNopKq(trangThai: t, nghiTrung: JsonMem.dung(o["nghiTrung"]))
  }
}

public struct HvDoiKq: Equatable {
  /// cho_trao | cho_xac_nhan | da_phat_hanh.
  public var trangThai = ""
  public var maPhieu: String?
  public init(trangThai: String = "", maPhieu: String? = nil) { self.trangThai = trangThai; self.maPhieu = maPhieu }
  public static func doc(_ raw: Data) -> HvDoiKq? {
    guard let o = JsonMem.doc(raw), let t = o["trangThai"] as? String else { return nil }
    return HvDoiKq(trangThai: t, maPhieu: (o["voucher"] as? [String: Any])?["ma"] as? String)
  }
}

/// POST nhiem-vu/:id/bat-dau → {luot}.
public enum HvBatDau {
  public static func doc(_ raw: Data) -> String? { JsonMem.doc(raw).flatMap { JsonMem.chuoi($0["luot"]) }.flatMap { $0.isEmpty ? nil : $0 } }
}

/// POST loi-khen/:id/phan-hoi → {ok: true}.
public enum HvDongY {
  public static func doc(_ raw: Data) -> Bool { JsonMem.doc(raw).map { JsonMem.dung($0["ok"]) } ?? false }
}

// MARK: - Mục của app, trạng thái tải

/// Bốn mục của app Con (agent-win MucApp).
public enum MucApp: String, CaseIterable, Sendable { case homNay, nhiemVu, phanQua, tinNhan }

/// Một mục chưa có dữ liệu thì đang ở ca nào — chưa ghép / đang tải / lỗi (hiện lý do + «Thử lại», không treo «Đang tải…»).
public enum TaiHocVien: Equatable { case chuaGhep, dangTai, loi, xong }

// MARK: - Chữ hiển thị + luật nhỏ (agent-win HocVienView)

public enum HocVienView {
  public static func trangThaiTai(daGhep: Bool, coDuLieu: Bool, loi: String?) -> TaiHocVien {
    !daGhep ? .chuaGhep : coDuLieu ? .xong : ((loi ?? "").trimmingCharacters(in: .whitespaces).isEmpty ? .dangTai : .loi)
  }

  /// «Còn 2 giờ», «Còn 3 ngày», «Đã hết hạn». nil ⇒ không có hạn.
  public static func hanText(_ han: Date?, bayGio: Date) -> String? {
    guard let han else { return nil }
    let con = han.timeIntervalSince(bayGio)
    if con <= 0 { return "Đã hết hạn" }
    if con < 3600 { return "Còn \(max(1, Int((con / 60).rounded(.up)))) phút" }
    if con < 86_400 { return "Còn \(Int((con / 3600).rounded(.down))) giờ" }
    return "Còn \(Int((con / 86_400).rounded(.down))) ngày"
  }

  public static func trangThaiText(_ t: String?) -> String {
    switch t {
    case "dang_lam": return "Đang làm"
    case "can_bo_sung": return "Ba Mẹ nhờ bổ sung"
    case "du_hom_nay": return "Hôm nay đã đủ"
    case "du_tuan": return "Tuần này đã đủ"
    case "cho_duyet": return "Chờ Ba Mẹ duyệt"
    case "duoc_duyet": return "Đã được duyệt"
    case "tu_choi": return "Chưa được duyệt"
    default: return "Sẵn sàng"
    }
  }

  /// Nhãn nút hành động của một nhiệm vụ; nil ⇒ không có nút (hết lượt / nhiệm vụ tự động).
  public static func nutText(_ v: HvNhiemVu) -> String? {
    switch v.trangThai {
    case "dang_lam": return v.bangChung == "tu_dong" ? nil : "Nộp bài"
    case "can_bo_sung": return "Nộp lại"
    case "san_sang": return v.bangChung == "tu_dong" ? nil : "Nhận việc"
    default: return nil
    }
  }

  /// Có cần ảnh / vài câu khi nộp không (khớp luật máy chủ lib/nhiem-vu.ts nop()).
  public static func canAnh(_ v: HvNhiemVu) -> Bool { v.bangChung == "anh" }
  public static func canChu(_ v: HvNhiemVu) -> Bool { v.bangChung == "van_ban" }

  /// Kiểm trước khi gửi bài: nil = gửi được, khác nil = câu nhắc Con.
  public static func kiemNop(_ v: HvNhiemVu, ghiChu: String, coAnh: Bool) -> String? {
    if canChu(v) && ghiChu.trimmingCharacters(in: .whitespacesAndNewlines).count < 3 { return "Con viết vài câu rồi nộp nhé." }
    if canAnh(v) && !coAnh && v.trangThai != "can_bo_sung" { return "Con chọn một ảnh bằng chứng rồi nộp nhé." }
    return nil
  }

  /// Việc cần Con làm ngay xếp trước: cần bổ sung → đang làm → sẵn sàng (hạn gần trước, sao cao trước) → đã đủ lượt.
  public static func sapXep(_ ds: [HvNhiemVu]) -> [HvNhiemVu] {
    func hang(_ v: HvNhiemVu) -> Int { ["can_bo_sung": 0, "dang_lam": 1, "san_sang": 2][v.trangThai] ?? 3 }
    return ds.enumerated().sorted { a, b in
      let (x, y) = (a.element, b.element)
      if hang(x) != hang(y) { return hang(x) < hang(y) }
      let hx = x.han ?? .distantFuture, hy = y.han ?? .distantFuture
      if hx != hy { return hx < hy }
      if x.diem != y.diem { return x.diem > y.diem }
      return a.offset < b.offset
    }.map(\.element)
  }

  /// Số việc Con còn làm được (sẵn sàng / đang làm / cần bổ sung).
  public static func soViecMo(_ t: HvTongQuan) -> Int { t.nhiemVu.filter { ["san_sang", "dang_lam", "can_bo_sung"].contains($0.trangThai) }.count }

  public static func capText(_ c: HvCapDo) -> String { c.conThieu > 0 ? "Cấp \(c.cap) · còn \(c.conThieu) sao lên cấp" : "Cấp \(c.cap)" }

  /// Đổi được ngay? Có `doiDuoc` từ máy chủ (vi-qua) thì theo nó; không thì chỉ cần đủ sao.
  public static func doiDuoc(_ q: HvQua) -> Bool { q.choTraoTu == nil && (q.doiDuoc ?? q.du) }

  /// Lý do chưa đổi được (điều kiện máy chủ): «Chỉ đổi vào cuối tuần» / «Tháng này con đã đổi đủ lượt»; nil = hợp lệ.
  public static func lyDoKhongDoi(_ q: HvQua) -> String? {
    guard !q.conHopLe else { return nil }
    switch q.lyDoKhong {
    case "chi_cuoi_tuan": return "Chỉ đổi vào cuối tuần"
    case "du_thang": return "Tháng này con đã đổi đủ lượt"
    default: return "Quà này chưa đổi được lúc này"
    }
  }

  /// «Còn 49 ngày» / «Hết hạn hôm nay» / «Đã hết hạn» cho voucher; nil = không rõ hạn.
  /// Tính theo `hetHan` và giờ hiện tại (bản lưu lúc mất mạng vẫn đúng); không có `hetHan` thì dùng `conNgay` của máy chủ.
  public static func hanVoucher(_ v: HvVoucher, bayGio: Date = Date()) -> String? {
    if v.trangThai == "da_dung" { return "Đã dùng" }
    if v.trangThai == "het_han" || voucherHetHan(v, bayGio: bayGio) { return "Đã hết hạn" }
    guard let n = v.hetHan.map({ h -> Int in let s = h.timeIntervalSince(bayGio); return s < 86_400 ? 0 : Int((s / 86_400).rounded(.up)) }) ?? v.conNgay else { return nil }
    return n <= 0 ? "Hết hạn hôm nay" : "Còn \(n) ngày"
  }

  /// Quá `hetHan` ⇒ không còn dùng được, dù bản lưu từng có `qr`.
  public static func voucherHetHan(_ v: HvVoucher, bayGio: Date = Date()) -> Bool { v.hetHan.map { $0 <= bayGio } ?? false }

  public static func doiThongBao(_ r: HvDoiKq, tenQua: String) -> String {
    switch r.trangThai {
    case "da_phat_hanh": return r.maPhieu.map { "Đã đổi «\(tenQua)». Mã phiếu: \($0)" } ?? "Đã đổi «\(tenQua)»."
    case "cho_xac_nhan": return "Đã đổi «\(tenQua)». Đang chờ Ba Mẹ xác nhận."
    default: return "Đã đổi «\(tenQua)». Nhờ Ba Mẹ trao quà cho con nhé!"
    }
  }

  public static func nopThongBao(_ r: HvNopKq) -> String {
    if r.trangThai == "duoc_duyet" { return "Xong rồi! Sao đã được cộng." }
    return r.nghiTrung ? "Đã nộp. Ảnh này giống ảnh con từng nộp, Ba Mẹ sẽ xem kỹ nhé." : "Đã nộp cho Ba Mẹ. Chờ Ba Mẹ duyệt nhé!"
  }

  /// Gộp nhiều tin mới thành MỘT thông báo: (tiêu đề, nội dung). Ít nhất một tin.
  public static func thongBaoTin(_ moi: [HvTin]) -> (tieu: String, noi: String) {
    if moi.count == 1 { return (cat(moi[0].tieu, 60), cat(moi[0].noi, 180)) }
    var thay = Set<String>(), dau: [String] = []
    for t in moi.prefix(3) where thay.insert(t.tieu).inserted { dau.append(t.tieu) }
    return ("Có \(moi.count) tin mới", cat(dau.joined(separator: " · "), 180))
  }

  /// Bấm vào thông báo ⇒ mở đúng mục: nhiệm vụ → Nhiệm vụ, quà / huy hiệu → Phần quà, còn lại → Tin nhắn; lẫn nhiều loại ⇒ Tin nhắn.
  public static func mucChoTin(_ moi: [HvTin]) -> MucApp {
    func muc(_ loai: String) -> MucApp {
      switch loai {
      case "giao_nhiem_vu", "nhiem_vu_moi", "duyet_nhiem_vu", "tu_duyet_nhiem_vu", "tu_choi_nhiem_vu", "can_bo_sung": return .nhiemVu
      case "xac_nhan_qua", "huy_qua", "huy_hieu": return .phanQua
      default: return .tinNhan
      }
    }
    let ds = Set(moi.map { muc($0.loai) })
    return ds.count == 1 ? ds.first! : .tinNhan
  }

  /// Có nhiệm vụ mới (Ba Mẹ giao riêng hoặc cho cả nhà) ⇒ tự bật app ở mục Nhiệm vụ, không chỉ bóng báo.
  public static func coNhiemVuMoi(_ moi: [HvTin]) -> Bool { moi.contains { $0.loai == "giao_nhiem_vu" || $0.loai == "nhiem_vu_moi" } }

  /// Tên dễ đọc của một mục chơi: bundle id «com.roblox.roblox» → «Roblox», tên .app bỏ đuôi, tên miền giữ nguyên.
  public static func tenMucChoi(_ muc: String?) -> String {
    let m = (muc ?? "").trimmingCharacters(in: .whitespaces)
    if m.isEmpty { return "App này" }
    if m.lowercased().hasSuffix(".app") { return String(m.dropLast(4)) }
    let phan = m.split(separator: ".")
    let laBundle = phan.count >= 3 && ["com", "org", "net", "io", "tv", "us", "vn", "jp", "de", "co"].contains(phan[0].lowercased())
    if laBundle, let cuoi = phan.last { return cuoi.prefix(1).uppercased() + cuoi.dropFirst() }
    return m
  }

  static func cat(_ s: String, _ toiDa: Int) -> String { s.count <= toiDa ? s : String(s.prefix(toiDa - 1)) + "…" }
}

/// Mascot Grow theo mục (agent-win MascotView): chưa nối được ⇒ «trong-loi» ở Hôm nay.
public enum MascotView {
  public static func chon(_ muc: MucApp, daNoi: Bool, xongHetViec: Bool) -> String {
    if !daNoi && muc == .homNay { return "trong-loi" }
    switch muc {
    case .nhiemVu: return xongHetViec ? "xong" : "so-tay"
    case .phanQua: return "qua"
    case .tinNhan: return "chi"
    case .homNay: return xongHetViec ? "xong" : "rob-goc"
    }
  }
  public static let tatCa = ["rob-goc", "so-tay", "xong", "qua", "chi", "trong-loi"]
}

/// Theo dõi tin đã báo để chỉ báo tin MỚI. Lần hỏi đầu chỉ ghi nhớ. Máy chủ lùi mốc 5 phút nên một tin có thể về nhiều lần ⇒ lọc theo id.
public struct TinTracker {
  private var thay = Set<String>()
  private var thuTu: [String] = []
  private let toiDa = 300
  public private(set) var daCoLanDau = false
  /// Mốc `sau` cho lần hỏi kế (= `bay` máy chủ trả; nil ⇒ máy chủ trả 7 ngày gần nhất).
  public private(set) var moc: Date?
  public init() {}

  public mutating func nhan(_ r: HvTinDs) -> [HvTin] {
    var moi: [HvTin] = []
    for t in r.ds.sorted(by: { ($0.luc ?? .distantPast) < ($1.luc ?? .distantPast) }) {
      guard !t.id.isEmpty, thay.insert(t.id).inserted else { continue }
      thuTu.append(t.id)
      if thuTu.count > toiDa { thay.remove(thuTu.removeFirst()) }
      moi.append(t)
    }
    if let b = r.bay { moc = b }
    let lanDau = !daCoLanDau
    daCoLanDau = true
    return lanDau ? [] : moi
  }
}

/// Khi nào tự bật app vì nhiệm vụ mới: không khi app đang hiện, máy đang khoá (giữ lại tới lúc mở), vừa bật trong 5 phút.
public struct BatNhiemVu {
  public static let gian: TimeInterval = 5 * 60
  private var lan = Date.distantPast
  public private(set) var choMoKhoa = false
  public init() {}

  public mutating func nhan(coNvMoi: Bool, khoa: Bool, appDangHien: Bool, bayGio: Date) -> Bool {
    guard coNvMoi else { return false }
    if khoa { choMoKhoa = true; return false }
    return thu(appDangHien: appDangHien, bayGio: bayGio)
  }

  public mutating func moKhoa(appDangHien: Bool, bayGio: Date) -> Bool {
    guard choMoKhoa else { return false }
    choMoKhoa = false
    return thu(appDangHien: appDangHien, bayGio: bayGio)
  }

  private mutating func thu(appDangHien: Bool, bayGio: Date) -> Bool {
    if appDangHien || bayGio.timeIntervalSince(lan) < BatNhiemVu.gian { return false }
    lan = bayGio
    return true
  }
}

/// Đường được phép đi từ tray qua daemon tới `api/device/…` (agent-win HocVienPaths). Tray chạy dưới tài khoản Con ⇒ CHỈ các đường
/// học viên, KHÔNG cho gọi đường tuỳ ý (khoá, gỡ, chính sách…) bằng token máy.
public enum HocVienPaths {
  public static let goc = "hoc-vien/"

  public static func duoc(method: String?, path: String?) -> Bool {
    guard let path, !path.trimmingCharacters(in: .whitespaces).isEmpty else { return false }
    let m = (method ?? "").uppercased()
    if m == "GET" && path == "vi-qua" { return true }      // 07/11 V1: `GET api/device/vi-qua` — ví quà của bé đang đăng nhập (chỉ đọc, không tham số)
    let tach = path.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
    let p = String(tach[0]), query = tach.count > 1 ? String(tach[1]) : ""
    if (m != "GET" && !query.isEmpty) || !p.hasPrefix(goc) || query.contains("..") || p.contains("..") { return false }
    if query.contains(where: { $0 == "#" || $0.isWhitespace || $0 == "/" }) { return false }
    let s = p.dropFirst(goc.count).split(separator: "/", omittingEmptySubsequences: false).map(String.init)
    if s.contains(where: { $0.isEmpty || !$0.allSatisfy { ($0.isASCII && ($0.isLetter || $0.isNumber)) || $0 == "-" || $0 == "_" } }) { return false }
    switch (m, s.count) {
    case ("GET", 1): return ["tong-quan", "tin", "cua-hang", "quy", "sao"].contains(s[0]) && (query.isEmpty || (s[0] == "tin" && query.hasPrefix("sau=")))
    case ("POST", 2): return s[0] == "doi"
    case ("POST", 3): return (s[0] == "nhiem-vu" && s[2] == "bat-dau") || (s[0] == "luot" && s[2] == "nop") || (s[0] == "loi-khen" && s[2] == "phan-hoi")
    default: return false
    }
  }

  /// Một đoạn đường (id) an toàn để ghép vào `hoc-vien/...`: chỉ chữ/số/-/_ ASCII.
  public static func doan(_ id: String) -> String? {
    guard !id.isEmpty, id.allSatisfy({ ($0.isASCII && ($0.isLetter || $0.isNumber)) || $0 == "-" || $0 == "_" }) else { return nil }
    return id
  }
}

/// Co ảnh bằng chứng cho vừa trần máy chủ (≤ 400 KB sau giải base64; app nén về ≤ 300 KB).
public enum AnhBangChung {
  public static let maxCanh = 1280
  public static let maxByte = 300 * 1024

  /// Kích thước mới giữ tỉ lệ, cạnh dài ≤ maxCanh; không phóng to.
  public static func vua(_ w: Int, _ h: Int, maxCanh: Int = AnhBangChung.maxCanh) -> (w: Int, h: Int) {
    guard w > 0, h > 0 else { return (1, 1) }
    let dai = max(w, h)
    if dai <= maxCanh { return (w, h) }
    let k = Double(maxCanh) / Double(dai)
    return (max(1, Int((Double(w) * k).rounded())), max(1, Int((Double(h) * k).rounded())))
  }
}

/// «Chơi bằng sao» (agent-win BlockScreenView.CanUsePoints + ChoiBangDiemForm): khi nào hiện nút, chữ kết quả.
public enum ChoiBangDiem {
  /// Nút hiện khi máy chủ cho chơi bằng sao, không bị Ba Mẹ khoá, không mất mạng (phien/xet không gọi được), và (nếu biết app) app nằm trong danh sách.
  public static func hienNut(duocDoiDiem: Bool, lyDoKhoa: String?, matMang: Bool, dsChoi: [String], muc: String? = nil) -> Bool {
    guard duocDoiDiem, !["ba_me_khoa", "khoa", "gio_ngu", "ngu"].contains(lyDoKhoa ?? ""), !matMang else { return false }   // giờ ngủ: máy chủ luôn từ chối
    guard let muc else { return true }
    return trongDs(muc, dsChoi)
  }

  public static func trongDs(_ muc: String, _ ds: [String]) -> Bool {
    let m = muc.trimmingCharacters(in: .whitespaces).lowercased()
    return !m.isEmpty && ds.contains { $0.lowercased() == m }
  }

  /// Câu hiện sau khi bấm «Chơi»: (câu, thành công?).
  public static func ketQua(_ t: TraLoi) -> (chu: String, duoc: Bool) {
    switch t {
    case let .choi(trangThai, _, chu) where trangThai == "tu_choi" || trangThai == "khong_co_muc":
      return (chu ?? "Chưa mở được bằng sao. Con xin Ba Mẹ nhé.", false)
    case let .choi(_, phut, chu):
      if let chu, !chu.isEmpty { return (chu, true) }
      return (phut.map { "Được rồi! Con chơi khoảng \($0) phút nhé." } ?? "Được rồi! Chơi vui nhé.", true)
    case let .loi(ma, chu): return (ma == "yeu_cau_sai" ? "Dịch vụ AiiGrow trên máy là bản cũ — nhờ Ba Mẹ cập nhật nhé." : chu, false)
    default: return ("Chưa mở được. Con thử lại nhé.", false)
    }
  }

  /// «Đang chơi thật» cho phien/nhip (như Windows 0.2.4 chỉ đếm giây app chơi ở tiền cảnh): app tiền cảnh là app của phiên, hoặc một trình
  /// duyệt khi phiên là trang web. false ⇒ máy chủ tạm dừng đếm (tạm lâu ⇒ đóng phiên). Chưa kiểm được tiền cảnh ⇒ coi là đang chơi.
  public static func dangChoi(tienCanh: String?, playApp: String?, playWeb: Bool) -> Bool {
    guard let tc = tienCanh?.lowercased(), !tc.isEmpty, tc != DemPhut.khongRo else { return true }
    if playWeb {
      return ChinhSachTrinhDuyet.bundleMoi.contains(tc)
    }
    guard let app = playApp?.lowercased(), !app.isEmpty else { return true }
    return tc == app || tc.hasPrefix(app + ".") || app.hasPrefix(tc + ".")
  }

  /// Nhãn nút một mục: «Chơi Roblox · ≈ 25 phút».
  public static func nhanNut(_ muc: String, phut: Int?) -> String {
    let ten = "Chơi " + HocVienView.tenMucChoi(muc)
    if let phut, phut > 0 { return "\(ten) · ≈ \(phut) phút" }
    return ten
  }
}
