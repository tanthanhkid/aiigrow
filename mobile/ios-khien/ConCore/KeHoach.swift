// Logic THUẦN: nenTang (ios) ⇒ kế hoạch Screen Time.
//   • `lich`: các DeviceActivitySchedule cần theo dõi. Lịch chỉ là «chuông báo thức» ở mốc chuyển (mở khung, vào giờ ngủ, sang ngày,
//     hết thêm giờ) — mỗi lần chuông kêu, extension SUY LẠI trạng thái khiên từ kế hoạch + giờ hiện tại (TinhKhien.lucNay), không cộng dồn.
//   • `tranPhut` + sự kiện «dung.N» mỗi `buocPhut`: DeviceActivityEvent đo phút app giải trí, ghi phút đã dùng vào app group.
//   • web: webContent.blockedByFilter = .specific(WebDomain) — tối đa 50 tên miền (giới hạn Apple).
//   • phiên «Chơi bằng điểm» (chinhSach.phienDiem.phien): lịch không lặp «phiendiem» gỡ khiên giải trí đúng `conPhut` tính từ lần ĐẦU app thấy
//     phiên (không kéo dài khi đồng bộ lại) — app không chạy nền nên máy chủ là sổ điểm, iOS chỉ giữ cửa sổ mở.
//   • nhắc trước 5 phút: sự kiện «nhac5» ở mốc trần − 5 phút (DeviceActivityEvent) + `nhacTruocPhut` (warningTime) cho lịch thêm giờ / phiên điểm
//     ⇒ extension Monitor gửi thông báo cục bộ.
import Foundation

public struct SuKien: Codable, Equatable {
  public var ten: String; public var phut: Int
  public init(ten: String, phut: Int) { self.ten = ten; self.phut = phut }
}

/// Một DeviceActivitySchedule. Lặp: `batDau`/`ketThuc` = phút trong ngày (giờ máy), `thu` = weekday kiểu Apple (1 = CN … 7 = T7), nil = mọi ngày.
/// Không lặp (thêm giờ): `batDauLuc`/`ketThucLuc` tuyệt đối.
public struct MucLich: Codable, Equatable {
  public var ten: String
  public var batDau: Int
  public var ketThuc: Int
  public var thu: Int?
  public var lap: Bool
  public var batDauLuc: Date?
  public var ketThucLuc: Date?
  public var suKien: [SuKien]
  /// warningTime của DeviceActivitySchedule: báo trước khi lịch kết thúc (nil = không). Chỉ dùng cho lịch không lặp (thêm giờ, phiên điểm).
  public var nhacTruocPhut: Int? = nil
}

public struct KeHoach: Codable, Equatable {
  public var tz: String
  public var moNgayThuong: [Khung]
  public var moCuoiTuan: [Khung]
  public var ngu: Khung?
  /// Trần giải trí hôm nay = trần ngày + phút Ba Mẹ thêm hôm nay.
  public var tranPhut: Int
  public var buocPhut: Int
  public var webChan: [String]
  public var webGiaiTri: [String]
  public var khoaNgay: Bool
  public var khoaGiaiTri: Bool
  public var lyDoKhoa: [String]
  public var moDen: Date?
  public var chanCaiApp: Bool
  public var lich: [MucLich]
  public var canhBao: [String]
  public var serverTime: Date
  public var tenCon: String?
  public var dungChung: Bool
  /// Phiên điểm app đã thấy + hạn gỡ khiên của nó (neo từ lần đầu thấy). Kế hoạch cũ trong kho không có ⇒ nil.
  public var phienDiem: ChinhSach.PhienDang?
  public var phienDiemDen: Date?
  // ---- 05/11 (kế hoạch cũ trong kho không có ⇒ nil)
  /// Phút giải trí máy chủ đã tính hôm nay (mọi máy của Con) — phút còn = trần − max(đo tại chỗ, số này).
  public var daDungMayChu: Int? = nil
  public var ngayDaDung: String? = nil
  /// Phút đo tại chỗ (DeviceActivity) lúc đồng bộ — phút đo SAU mốc này cộng thêm vào `daDungMayChu` (DongBo đặt).
  public var dungTaiChoLucDongBo: Int? = nil
  /// «10 sao = X phút» (màn Dùng sao).
  public var phut10Sao: Int? = nil
  /// Quỹ NGÀY (không gồm phút cộng thêm) — mất mạng qua nửa đêm thì hôm nay chỉ có chừng này.
  public var quyNgayPhut: Int? = nil
  /// Giờ học (chỉ app Học) + thứ kiểu Apple (1 = CN … 7 = T7).
  public var hoc: Khung? = nil
  public var hocThu: [Int]? = nil
  /// Ngoại lệ cả máy Ba Mẹ mở tới lúc này — thắng giờ ngủ / Ba Mẹ khoá.
  public var ngoaiLeDen: Date? = nil
  // ---- 15/11 (kế hoạch cũ trong kho không có ⇒ nil ⇒ luật quỹ cũ)
  /// Chế độ app & web của bé: theo_danh_sach | mo_het.
  public var cheDo: String? = nil
  /// Sổ sao lúc đồng bộ. Có ⇒ 1 sao = 1 phút: trần hôm nay = phút đo tại chỗ lúc đồng bộ + `sao.phutCon` (không còn quỹ ngày).
  public var sao: ChinhSach.SaoCon? = nil
  /// Phút mở bằng mã đã đo lúc đồng bộ (mốc trừ ra khỏi phút chơi sau đồng bộ).
  public var boiMaLucDongBo: Int? = nil
  /// Phút tính sao đã chơi hôm nay TẠI MÁY mà máy chủ chưa trừ lúc đồng bộ (= phút tại máy − `quy.daDung` máy chủ báo) — trừ thêm khỏi `sao.phutCon`.
  public var phutChuaXacNhan: Int? = nil
  /// 16/11 (#302): giới hạn giờ chơi lúc đồng bộ — giữ lại để app/khiên hiện đúng chữ khi offline. Kế hoạch cũ: nil.
  public var gioiHan: ChinhSach.GioiHan? = nil
  /// Khoá vì giới hạn (đang nghỉ / hết giờ hôm nay) — chỉ để chọn chữ, khoá thật đã nằm trong `sao.phutCon`.
  public var gioiHanKhoa: ChinhSach.GioiHan? { moHet ? nil : gioiHan.flatMap { $0.dangKhoa ? $0 : nil } }

  /// «Mở hết»: không chặn, không đếm phút, không trừ sao.
  public var moHet: Bool { cheDo == "mo_het" }
  /// #262: web trong danh sách theo nhóm — dùng khi «Theo danh sách» (blockedByFilter = .all(except:)). Kế hoạch cũ trong kho không có ⇒ nil.
  public var webKhongTinhPhut: [String]? = nil
  public var webTinhPhut: [String]? = nil
  /// «Theo danh sách»: danh sách trắng — app / web ngoài danh sách không mở.
  public var theoDanhSach: Bool { cheDo == "theo_danh_sach" }
  // ---- 04/12 (#981 — kế hoạch cũ trong kho không có ⇒ nil ⇒ không ghi hạn khoá / tên máy)
  /// Tên máy Ba Mẹ đặt (chinhSach.may.ten) — mục «Thông tin máy».
  public var tenMay: String? = nil
  /// Hạn «Ba Mẹ khoá» (chinhSach.khoaHetLuc) — qua hạn máy tự mở (`dangKhoaNgay`); nil + `bietHanKhoa` = khoá tới khi Ba Mẹ mở.
  public var khoaHetLuc: Date? = nil
  /// Máy chủ có gửi `khoaHetLuc` (kể cả null). nil / false = máy chủ cũ ⇒ màn khoá không ghi hạn.
  public var bietHanKhoa: Bool? = nil

  // ---- 16/12 (#1071 — kế hoạch cũ trong kho không có ⇒ nil ⇒ không tính im lặng tới lượt đồng bộ kế)
  /// Lúc đồng bộ gần nhất theo giờ máy — mốc tính «máy chủ im lặng» (`imLang`).
  public var dongBoLuc: Date? = nil

  // ---- 17/12 (#1358 — kế hoạch cũ trong kho không có ⇒ nil ⇒ vẫn chặn xoá app)
  /// Hạn «Ba Mẹ mở khẩn cấp» (chinhSach.ngoaiLe.moKhanCapDen) — trong hạn thì cho xoá app (Ba Mẹ cần gỡ AiiGrow khỏi máy).
  public var moKhanCapDen: Date? = nil

  /// Ba Mẹ khoá máy còn hiệu lực lúc `moc`: hạn khoá (`khoaHetLuc`) qua rồi thì tự mở, không chờ lượt đồng bộ kế (máy có thể đang mất mạng).
  public func dangKhoaNgay(_ moc: Date) -> Bool { khoaNgay && !(khoaHetLuc.map { $0 <= moc } ?? false) }
  /// Khoá giải trí vì không tuân thủ. Máy chủ gộp cả «khoa_ngay» vào `lyDoKhoa` ⇒ hết hạn khoá thì chỉ tính các lý do còn lại.
  public func dangKhoaGiaiTri(_ moc: Date) -> Bool {
    guard khoaGiaiTri else { return false }
    return khoaNgay && !dangKhoaNgay(moc) ? lyDoKhoa.contains { $0 != "khoa_ngay" } : true
  }
  /// Không liên lạc được máy chủ quá `LapKeHoach.imLangToiDa`. Mốc nằm ở TƯƠNG LAI quá chừng đó (đồng bộ lúc giờ máy sai, sau đó giờ được chỉnh
  /// đúng) cũng là không còn tin được ⇒ coi như im lặng, không để khoá tới tận mốc sai.
  public func imLang(_ moc: Date) -> Bool { dongBoLuc.map { abs(moc.timeIntervalSince($0)) >= LapKeHoach.imLangToiDa } ?? false }

  /// Ghi mốc đồng bộ + chuông «imlang» để extension suy lại khiên đúng lúc đó dù app không chạy. Hạn làm tròn lên giờ: đồng bộ mỗi ~3 phút
  /// không phải đăng ký lại lịch.
  mutating func ghiLucDongBo(_ now: Date) {
    dongBoLuc = now
    let den = Date(timeIntervalSince1970: ((now.timeIntervalSince1970 + LapKeHoach.imLangToiDa) / 3600).rounded(.up) * 3600)
    var m = LapKeHoach.lichMotLan("imlang", den: den, now: now)
    m.nhacTruocPhut = nil
    lich = LapKeHoach.themLich(lich, m)
  }

  /// «Khoá tới 22:30» / «Khoá tới 06:30 sáng mai» / «Khoá tới khi Ba Mẹ mở» theo giờ gia đình; nil = không ghi (không biết hạn / hạn đã qua).
  public func chuKhoaToi(now: Date) -> String? {
    GioHienThi.khoaToi(het: khoaHetLuc, biet: bietHanKhoa == true, bayGio: now, mui: GioHienThi.mui(tz: tz))
  }

  public init(tz: String, moNgayThuong: [Khung], moCuoiTuan: [Khung], ngu: Khung?, tranPhut: Int, buocPhut: Int,
              webChan: [String], webGiaiTri: [String], khoaNgay: Bool, khoaGiaiTri: Bool, lyDoKhoa: [String], moDen: Date?,
              chanCaiApp: Bool, lich: [MucLich], canhBao: [String], serverTime: Date, tenCon: String?, dungChung: Bool,
              phienDiem: ChinhSach.PhienDang? = nil, phienDiemDen: Date? = nil) {
    self.tz = tz; self.moNgayThuong = moNgayThuong; self.moCuoiTuan = moCuoiTuan; self.ngu = ngu; self.tranPhut = tranPhut
    self.buocPhut = buocPhut; self.webChan = webChan; self.webGiaiTri = webGiaiTri; self.khoaNgay = khoaNgay
    self.khoaGiaiTri = khoaGiaiTri; self.lyDoKhoa = lyDoKhoa; self.moDen = moDen; self.chanCaiApp = chanCaiApp; self.lich = lich
    self.canhBao = canhBao; self.serverTime = serverTime; self.tenCon = tenCon; self.dungChung = dungChung
    self.phienDiem = phienDiem; self.phienDiemDen = phienDiemDen
  }
}

extension KeHoach {
  func voi(daDung: Int?, ngay: String?, hoc: Khung?, hocThu: [Int]?, ngoaiLeDen: Date?, phut10Sao: Int?, quyNgay: Int?) -> KeHoach {
    var k = self
    k.quyNgayPhut = quyNgay
    k.daDungMayChu = daDung; k.ngayDaDung = ngay; k.hoc = hoc; k.hocThu = hocThu; k.ngoaiLeDen = ngoaiLeDen; k.phut10Sao = phut10Sao
    return k
  }
}

public enum LapKeHoach {
  public static let dungSaiHetLich: TimeInterval = 60   // giây — intervalDidEnd có thể tới sớm hơn hạn
  public static let lichToiDa = 20          // DeviceActivityCenter giới hạn số activity theo dõi cùng lúc (~20)
  public static let webToiDa = 50           // WebContentSettings .specific tối đa 50 tên miền
  public static let khoangNganNhat = 15     // DeviceActivitySchedule tối thiểu 15 phút
  /// Máy chủ im lặng quá lâu ⇒ thôi khoá CẢ MÁY (còn giữ app «Tính phút» đóng) để điện thoại của bé không bị khoá chết.
  public static let imLangToiDa: TimeInterval = 24 * 3600
  static let lichDaiNhat: TimeInterval = 6 * 24 * 3600   // DeviceActivitySchedule tối đa một tuần
  public static let nhacTruoc = 5           // nhắc «còn 5 phút» (như khay Windows / Mac)

  /// Hạn gỡ khiên của phiên điểm (mốc NEO, có thể đã qua): lần đầu thấy phiên ⇒ now + conPhut; đồng bộ lại cùng phiên ⇒ không quá hạn cũ —
  /// kể cả khi hạn cũ đã hết (máy chủ chưa nhận nhịp nên conPhut không giảm: không được mở lại cửa sổ mới cho cùng phiên).
  public static func hanPhienDiem(_ p: ChinhSach.PhienDang?, truoc: KeHoach?, now: Date) -> Date? {
    guard let p, p.conPhut > 0 else { return nil }
    let moi = now.addingTimeInterval(Double(p.conPhut) * 60)
    return (truoc?.phienDiem?.id == p.id ? truoc?.phienDiemDen : nil).map { min($0, moi) } ?? moi
  }

  /// Lịch không lặp kết thúc ĐÚNG `den` (bắt đầu lùi lại cho đủ 15 phút — giới hạn DeviceActivity), nhắc trước 5 phút nếu còn đủ thời gian.
  public static func lichMotLan(_ ten: String, den: Date, now: Date) -> MucLich {
    MucLich(ten: ten, batDau: 0, ketThuc: 0, thu: nil, lap: false, batDauLuc: min(now, den.addingTimeInterval(-Double(khoangNganNhat * 60))),
            ketThucLuc: den, suKien: [], nhacTruocPhut: den.timeIntervalSince(now) > Double(nhacTruoc * 60) ? nhacTruoc : nil)
  }

  /// Thêm một lịch không lặp vào danh sách đã đầy (≤ lichToiDa): bỏ khung giờ chơi cuối cùng («mo.*», áp khi Con mở app) để chừa chỗ.
  public static func themLich(_ ds: [MucLich], _ m: MucLich) -> [MucLich] {
    var ds = ds.filter { $0.ten != m.ten }
    if ds.count >= lichToiDa, let i = ds.lastIndex(where: { $0.ten.hasPrefix("mo.") }) { ds.remove(at: i) }
    return ds + [m]
  }

  /// `truoc`: kế hoạch đã lưu (giữ hạn phiên điểm đã neo).
  /// `taiCho`: phút «Tính phút» đo tại chỗ hôm nay lúc đồng bộ (đã trừ phút lúc mở bằng mã) — mốc của trần sao.
  /// `boiMa`: phần trong `taiCho` đo lúc mở bằng mã (không trừ sao).
  public static func tu(_ n: NhipTraVe, now: Date = Date(), truoc: KeHoach? = nil, taiCho: Int = 0, boiMa: Int = 0) -> KeHoach {
    let cs = n.chinhSach, nt = n.nenTang
    var canhBao: [String] = []

    let kg = nt.cauHinh("khung_gio")
    let lm = kg["lichMo"]
    let moNT0 = lm?["ngayThuong"]?.dsKhung ?? cs.gioChoi.ngayThuong
    let moCT0 = lm?["cuoiTuan"]?.dsKhung ?? cs.gioChoi.cuoiTuan
    let tz = kg["tz"]?.chuoi ?? cs.tz
    let nguK = nt.cauHinh("gio_ngu")["ngu"]?.khung ?? cs.gioChoi.ngu
    let ngu: Khung? = nguK.tuPhut == nguK.denPhut ? nil : nguK

    let tranNgay = nt.cauHinh("tran_thoi_gian")["tranNgayPhut"]?.so.map { Int($0) } ?? cs.gioChoi.tranNgayPhut
    // 05/11: có quỹ ⇒ trần = quỹ ngày + phút cộng thêm hôm nay (đổi sao / Ba Mẹ cho / quà); khung giờ chơi không còn chặn
    let moHet = cs.ungDung.cheDo == "mo_het"
    // 15/11: có sổ sao ⇒ 1 sao = 1 phút: trần (theo phút đo tại chỗ) = đã đo lúc đồng bộ + phút còn chơi; bỏ quỹ ngày
    // phút tính sao chơi hôm nay tại máy mà máy chủ chưa trừ (quy.daDung = phút máy chủ đã tính hôm nay, mọi máy) ⇒ mang qua mốc đồng bộ
    let chuaXacNhan = cs.sao == nil ? 0 : max(0, max(0, taiCho - boiMa) - (cs.quy?.daDung ?? 0))
    let tran = cs.sao.map { max(0, taiCho) + max(0, $0.phutCon - chuaXacNhan) }
      ?? cs.quy.map { max(0, $0.ngayPhut + $0.themPhut) } ?? max(0, tranNgay + max(0, cs.ngoaiLe.phutThemHomNay))
    let caNgay = [Khung(tu: "00:00", den: "24:00")]
    let coQuy = cs.quy != nil || cs.sao != nil
    let moNT = coQuy ? caNgay : moNT0, moCT = coQuy ? caNgay : moCT0

    let cw = nt.cauHinh("chan_web")
    let webCs = { (ds: [MucChung]) in ds.filter { $0.kieu == "web" }.map(\.muc) }
    var webChan = chuanTenMien((cw["webDomainsChan"]?.dsChuoi ?? webCs(cs.ungDung.chan)))
    // #262 «Theo danh sách»: web được mở = web trong danh sách — nhóm «Không tính phút» (Học) + «Tính phút» (Giải trí); mọi web khác bị chặn (`.all(except:)`)
    let webHoc = Array(trangHocIOS(chuanTenMien(webCs(cs.ungDung.hoc)), chan: webChan, canhBao: &canhBao).prefix(webToiDa))
    let webTinhPhut = Array(chuanTenMien(webCs(cs.ungDung.giaiTri)).filter { !webHoc.contains($0) }.prefix(max(0, webToiDa - webHoc.count)))
    if chuanTenMien(webCs(cs.ungDung.hoc) + webCs(cs.ungDung.giaiTri)).count > webToiDa { canhBao.append("Chỉ cho mở được \(webToiDa) trang web đầu tiên trong danh sách (giới hạn của iOS)") }
    var webGT = chuanTenMien(cw["giaiTriCanPhien"]?.dsChuoi ?? webCs(cs.ungDung.giaiTri)).filter { !webChan.contains($0) }
    if webChan.count > webToiDa { canhBao.append("Chỉ chặn được \(webToiDa) trang web đầu tiên (giới hạn của iOS)"); webChan = Array(webChan.prefix(webToiDa)) }
    if webChan.count + webGT.count > webToiDa { webGT = Array(webGT.prefix(webToiDa - webChan.count)) }

    let khoaNgay = nt.cauHinh("khoa_ngay")["khoaNgay"]?.bool ?? cs.khoaNgay
    let kk = nt.cauHinh("khoa_khong_tuan_thu")
    let khoaGT = kk["khoaGiaiTri"]?.bool ?? !cs.hieuLuc.giaiTriDuocMo
    let lyDo = kk["lyDo"]?.dsChuoi ?? cs.hieuLuc.lyDo

    let moDen = [NgayISO.doc(n.grantEndsAt), NgayISO.doc(n.moDen), NgayISO.doc(cs.ngoaiLe.moKhanCapDen)]
      .compactMap { $0 }.filter { $0 > now }.max()
    // ngoại lệ CẢ MÁY cho nhóm iPhone/iPad (một app thì iOS không biết app nào — token mờ — bỏ qua)
    let ngoaiLeDen = (cs.ngoaiLeMo ?? []).filter { $0.muc == nil && ($0.nhom ?? "ios") == "ios" }.compactMap { NgayISO.doc($0.den) }.filter { $0 > now }.max()
    let hoc: Khung? = cs.gioHoc.map { Khung(tu: $0.tu, den: $0.den) }.flatMap { $0.tuPhut == $0.denPhut ? nil : $0 }
    let hocThu = cs.gioHoc.map { $0.thu.filter { (0...6).contains($0) }.map { $0 + 1 } }

    let buoc = buocDo(tran)
    var lich: [MucLich] = []
    // 1. giờ ngủ — lặp hằng ngày, có thể qua nửa đêm
    if let ngu, doDai(ngu.tuPhut, ngu.denPhut) >= khoangNganNhat {
      lich.append(MucLich(ten: "ngu", batDau: ngu.tuPhut, ketThuc: min(ngu.denPhut, 1439), thu: nil, lap: true, suKien: []))
    }
    // 2. cả ngày: đo phút giải trí + mốc sang ngày mới (xoá «hết giờ» hôm qua)
    var sk: [SuKien] = stride(from: buoc, to: tran, by: buoc).map { SuKien(ten: "dung.\($0)", phut: $0) }
    if tran > nhacTruoc { sk.append(SuKien(ten: "nhac5", phut: tran - nhacTruoc)) }
    if tran > 0 { sk.append(SuKien(ten: "tran", phut: tran)) }
    if moHet { sk = [] }      // «Mở hết»: không đếm phút
    lich.append(MucLich(ten: "ngay", batDau: 0, ketThuc: 1439, thu: nil, lap: true, suKien: sk))
    // 3. thêm giờ đã duyệt — một lịch không lặp kết thúc ĐÚNG lúc hết hạn (bắt đầu lùi lại cho đủ 15 phút)
    if let moDen { lich.append(lichMotLan("themgio", den: moDen, now: now)) }
    if let ngoaiLeDen { lich.append(lichMotLan("ngoaile", den: ngoaiLeDen, now: now)) }
    // hết hạn «Ba Mẹ khoá tới HH:MM» ⇒ chuông để extension tự mở (hạn xa hơn 6 ngày: chuông hằng ngày + lượt đồng bộ lo)
    if khoaNgay, case .den(let den) = cs.khoaHetLuc, den > now, den.timeIntervalSince(now) < lichDaiNhat {
      var m = lichMotLan("khoahet", den: den, now: now)
      m.nhacTruocPhut = nil
      lich.append(m)
    }
    // 3a. giờ học: chuông lúc vào / ra (cùng giờ mọi ngày có học ⇒ một lịch theo từng thứ)
    if let hoc, let hocThu, doDai(hoc.tuPhut, hoc.denPhut) >= khoangNganNhat {
      for thu in hocThu.sorted() { lich.append(MucLich(ten: "hoc.t\(thu)", batDau: hoc.tuPhut, ketThuc: min(hoc.denPhut, 1439), thu: thu, lap: true, suKien: [])) }
    }
    // 3b. phiên Chơi bằng điểm mở trên CHÍNH máy này (`may` = id máy; phiên mở ở máy / trình duyệt khác không gỡ khiên iPhone)
    //     — như thêm giờ: lịch không lặp đúng hạn phiên (đã neo; hết hạn rồi thì giữ mốc để không mở lại)
    let phien = cs.phienDiem?.phien.flatMap { p in p.may == cs.may.id ? p : nil }
    let phienDen = hanPhienDiem(phien, truoc: truoc, now: now)
    if let phienDen, phienDen > now { lich.append(lichMotLan("phiendiem", den: phienDen, now: now)) }
    // 4. khung giờ chơi — chung mọi ngày nếu ngày thường = cuối tuần, không thì theo từng thứ
    var mo: [MucLich] = []
    let them = { (k: Khung, thu: Int?, ten: String) in
      let a = k.tuPhut, b = min(k.denPhut, 1440)
      guard b - a >= khoangNganNhat else { return }
      mo.append(MucLich(ten: ten, batDau: a, ketThuc: min(b, 1439), thu: thu, lap: true, suKien: []))
    }
    if coQuy {
      // quỹ phút: không còn khung giờ chơi ⇒ không cần lịch «mo.*»
    } else if moNT == moCT {
      for (i, k) in moNT.enumerated() { them(k, nil, "mo.\(i)") }
    } else {
      for thu in [2, 3, 4, 5, 6] { for (i, k) in moNT.enumerated() { them(k, thu, "mo.t\(thu).\(i)") } }
      for thu in [7, 1] { for (i, k) in moCT.enumerated() { them(k, thu, "mo.t\(thu).\(i)") } }
    }
    let conCho = lichToiDa - lich.count
    if mo.count > conCho {
      canhBao.append("Lịch chơi có quá nhiều khung (\(mo.count)); iOS chỉ theo dõi được \(lichToiDa) lịch — các khung sau được áp khi Con mở app")
      mo = Array(mo.prefix(max(0, conCho)))
    }
    lich += mo

    var kh = KeHoach(tz: tz, moNgayThuong: moNT, moCuoiTuan: moCT, ngu: ngu, tranPhut: tran, buocPhut: buoc,
                   webChan: webChan, webGiaiTri: webGT, khoaNgay: khoaNgay, khoaGiaiTri: khoaGT || khoaNgay, lyDoKhoa: lyDo,
                   moDen: moDen, chanCaiApp: true, lich: lich, canhBao: canhBao,
                   serverTime: NgayISO.doc(n.serverTime) ?? now, tenCon: cs.con?.ten, dungChung: cs.may.dungChung,
                   phienDiem: phienDen == nil ? nil : phien, phienDiemDen: phienDen)
      .voi(daDung: cs.quy?.daDung, ngay: cs.quy == nil ? nil : TinhKhien.diaPhuong(now, tz: tz).ngay, hoc: hoc, hocThu: hocThu, ngoaiLeDen: ngoaiLeDen,
           phut10Sao: cs.quy?.tyLe.map { max(1, $0.phut * 10 / max(1, $0.sao)) }, quyNgay: cs.quy?.ngayPhut)
    kh.cheDo = cs.ungDung.cheDo
    kh.webKhongTinhPhut = webHoc; kh.webTinhPhut = webTinhPhut
    kh.gioiHan = cs.gioiHan
    kh.tenMay = cs.may.ten
    kh.moKhanCapDen = NgayISO.doc(cs.ngoaiLe.moKhanCapDen).flatMap { $0 > now ? $0 : nil }
    switch cs.khoaHetLuc {
    case .khongBiet: kh.bietHanKhoa = false
    case .khongHan: kh.bietHanKhoa = true
    case .den(let d): kh.bietHanKhoa = true; kh.khoaHetLuc = d
    }
    if let s = cs.sao {
      // sổ sao: phút còn = trần − phút đo tại chỗ (không dùng phút máy chủ cộng, không quỹ ngày)
      kh.sao = s; kh.daDungMayChu = nil; kh.quyNgayPhut = nil; kh.phut10Sao = nil
      kh.ngayDaDung = TinhKhien.diaPhuong(now, tz: tz).ngay; kh.dungTaiChoLucDongBo = max(0, taiCho)
      kh.boiMaLucDongBo = max(0, boiMa); kh.phutChuaXacNhan = chuaXacNhan
    }
    return kh
  }

  /// Bước đo phút: 5 phút, nới ra để không quá ~40 sự kiện.
  public static func buocDo(_ tran: Int) -> Int {
    guard tran > 0 else { return 5 }
    let b = Int((Double(tran) / 40).rounded(.up))
    return max(5, Int((Double(b) / 5).rounded(.up)) * 5)
  }

  static func doDai(_ a: Int, _ b: Int) -> Int { a < b ? b - a : 1440 - a + b }

  /// #1395: mục trang học tự động trên iOS. `.all(except:)` của ManagedSettings chỉ nhận danh sách WebDomain (tối đa 50), tài liệu Apple không có so theo
  /// đuôi hay ký tự đại diện, và không có danh sách chặn đi kèm để đè lên mục được mở. Vì vậy:
  ///   • «edu» (một nhãn) không đưa vào ManagedSettings — chuanTenMien bỏ mục không có dấu chấm; trang .edu phải có mục riêng (vd scratch.mit.edu);
  ///   • Ba Mẹ chặn một trang con của «edu.vn» ⇒ bỏ mục rộng «edu.vn» trên máy này, để trang bị chặn không mở theo; trang .edu.vn có mục riêng vẫn mở.
  static func trangHocIOS(_ hoc: [String], chan: [String], canhBao: inout [String]) -> [String] {
    guard hoc.contains("edu.vn"), chan.contains(where: { $0 == "edu.vn" || $0.hasSuffix(".edu.vn") }) else { return hoc }
    canhBao.append("Có trang .edu.vn bị chặn: iOS không chặn riêng được trang con, nên chỉ mở các trang .edu.vn có trong danh sách")
    return hoc.filter { $0 != "edu.vn" }
  }

  /// Tên miền chuẩn: bỏ scheme, đường dẫn, "www.", chữ hoa; bỏ trùng, giữ thứ tự.
  public static func chuanTenMien(_ ds: [String]) -> [String] {
    var thay = Set<String>(), ra: [String] = []
    for s in ds {
      var t = s.trimmingCharacters(in: .whitespaces).lowercased()
      if let r = t.range(of: "://") { t = String(t[r.upperBound...]) }
      t = String(t.split(separator: "/").first ?? "")
      t = String(t.split(separator: ":").first ?? "")
      if t.hasPrefix("www.") { t.removeFirst(4) }
      guard t.contains("."), !thay.contains(t) else { continue }
      thay.insert(t); ra.append(t)
    }
    return ra
  }
}
