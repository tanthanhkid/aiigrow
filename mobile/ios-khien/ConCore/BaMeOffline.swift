// #1096 — mã Ba Mẹ trên app AiiGrow phía Con (iPhone/iPad) khi MẤT MẠNG: máy tự kiểm mã bằng bí mật offline (MaOffline), rồi Ba Mẹ chọn
// «Mở máy cho Ba Mẹ» (phiên Ba Mẹ tại máy, khiên gỡ tới hạn) hoặc «Đăng xuất và gỡ máy» (JS: datMay(null) ⇒ quenLanGhep gỡ khiên + lịch).
// Có mạng lại: JS báo máy chủ (POST ba-me-mo-offline / ba-me-go-may {offline}); DongBo.ghiPhien giữ phiên Ba Mẹ offline tới hạn
// cho tới khi máy chủ biết. Hợp đồng JS: mobile/modules/aiigrow-khien/src/vo.ts.
import Foundation

/// Kết quả `kiemMaBaMeOffline` trả cho JS: `{ kq, conLan?, choGiay? }`.
public struct KetQuaKiemBaMe: Equatable {
  public var kq: KetQuaXacThucOffline
  public var conLan: Int? = nil
  public var choGiay: Int? = nil

  public var tuDien: [String: Any] {
    var d: [String: Any] = ["kq": kq.rawValue]
    if let conLan { d["conLan"] = conLan }
    if let choGiay { d["choGiay"] = choGiay }
    return d
  }
}

extension VoKhien {
  /// Vé sau khi kiểm mã: Ba Mẹ chọn trong 10 phút (như vé máy chủ `ba-me-xac-thuc`).
  static let veBaMeGiay: TimeInterval = 600
  /// «Đến khi kết thúc» = trần 24 giờ; «Đặt thời lượng» 1–720 phút — khớp máy chủ (server/lib/pin-be.ts).
  public static let phutDenKhiKetThuc = 24 * 60
  public static let phutBaMeToiDa = 720

  /// JS `kiemMaBaMeOffline(ma)` — chỉ gọi khi máy chủ không trả lời (mất mạng). Đúng ⇒ ghi vé; chưa đổi phiên / khiên.
  public func kiemMaBaMeOffline(_ ma: String, now: Date = Date()) -> KetQuaKiemBaMe {
    var mt = kho.doc(MoTamOffline.self, Khoa.moTamOffline) ?? MoTamOffline()
    var r = KetQuaKiemBaMe(kq: mt.xacThuc(biMat: docBiMatOffline?(), ma: ma, now: now))
    switch r.kq {
    case .dung: kho.luu(now.addingTimeInterval(Self.veBaMeGiay), Khoa.veBaMeOffline)
    case .sai:
      let con = max(0, MoTamOffline.saiToiDa - mt.saiLuc.count)
      r.conLan = con
      if con == 0 {
        r.choGiay = mt.giayCho(now)
        kho.xepSuKien(SuKienMay(loai: "sai_ma_offline", luc: now, chiTiet: ["lan": String(mt.saiLuc.count), "ba_me": "1"]))
      }
    case .choThuLai: r.choGiay = mt.giayCho(now)
    case .daDung, .chuaCoBiMat: break
    }
    kho.luu(mt, Khoa.moTamOffline)
    return r
  }

  /// JS `moChoBaMeOffline(phut | null)` — cần vé còn hạn (dùng một lần). Phiên Ba Mẹ tại máy tới hạn (không trừ giờ Con), khiên gỡ ngay,
  /// lịch «bame» khoá lại đúng hạn kể cả khi app đóng. → hạn; nil = chưa kiểm mã / vé hết hạn.
  public func moChoBaMeOffline(phut: Int?, now: Date = Date()) -> Date? {
    guard let han = kho.doc(Date.self, Khoa.veBaMeOffline) else { return nil }
    kho.ghi(nil, Khoa.veBaMeOffline)
    guard han > now, now >= han.addingTimeInterval(-Self.veBaMeGiay - 60) else { return nil }   // đồng hồ lùi trước lúc kiểm ⇒ vé không dùng được
    let p = phut.map { min(Self.phutBaMeToiDa, max(1, $0)) }
    let den = now.addingTimeInterval(TimeInterval((p ?? Self.phutDenKhiKetThuc) * 60))
    var mt = kho.doc(MoTamOffline.self, Khoa.moTamOffline) ?? MoTamOffline()
    mt.moChoBaMe(den: den, now: now)
    kho.luu(mt, Khoa.moTamOffline)
    boViecPhien()                      // khoa_lai của phiên offline trước (đã kết thúc) không được phát lại đè phiên mới
    var ph = PhienMay(loai: .baMe, baMeDen: den, luc: now); ph.offline = true
    VaoMay.luuPhien(ph, kho: kho)
    kho.xepSuKien(SuKienMay(loai: "mo_ma_offline", luc: now, chiTiet: ["den": NgayISO.viet(den), "phut": String(p ?? Self.phutDenKhiKetThuc), "ba_me": "1"]))
    if let kh = kho.doc(KeHoach.self, Khoa.keHoach) {
      try? lich.theoDoi(LapKeHoach.themLich(kh.lich, LapKeHoach.lichMotLan("bame", den: den, now: now)))
    }
    apKhienTaiMay(now)
    return den
  }

  /// JS `ketThucBaMeOffline({ xepKhoaLai, chiPhienOffline })` — hết phiên Ba Mẹ tại máy, máy về «Ai đang dùng máy?», khiên áp lại ngay.
  /// `xepKhoaLai` («Kết thúc phiên» lúc mất mạng): xếp `khoa_lai` vào hàng chờ native — DongBo phát lại TRƯỚC nhip và ghiPhien không lấy
  /// «ba_me» cũ của máy chủ đè lên khi còn việc chờ. `chiPhienOffline` (máy chủ từ chối lượt mở offline): chỉ làm khi máy còn đúng phiên
  /// Ba Mẹ mở offline — không đá bé / phiên Ba Mẹ máy chủ đã nhận.
  public func ketThucBaMeOffline(xepKhoaLai: Bool = true, chiPhienOffline: Bool = false, now: Date = Date()) {
    if chiPhienOffline {
      guard let p = kho.doc(PhienMay.self, Khoa.phienMay), p.loai == .baMe, p.offline == true else { return }
    }
    VaoMay.luuPhien(PhienMay(loai: .chua, luc: now), kho: kho)
    if var mt = kho.doc(MoTamOffline.self, Khoa.moTamOffline), mt.dangMo(now) { mt.moDen = now; kho.luu(mt, Khoa.moTamOffline) }
    if xepKhoaLai {
      var ds = boViecPhien()
      ds.append(ViecChoMang(loai: "khoa_lai", luc: now))
      (khoCho ?? kho).luu(ds, Khoa.viecChoMang)
    }
    apKhienTaiMay(now)
  }

  /// JS `boViecPhienCho()` — vừa đăng nhập bé / khoá lại / đăng xuất QUA MÁY CHỦ (có mạng): việc phiên làm lúc mất mạng đã cũ, bỏ
  /// (không phát lại `khoa_lai` cũ đá bé vừa vào). → hàng chờ còn lại.
  @discardableResult
  public func boViecPhien() -> [ViecChoMang] {
    let cho = khoCho ?? kho
    let ds = (cho.doc([ViecChoMang].self, Khoa.viecChoMang) ?? []).filter { !["dang_nhap", "dang_xuat", "khoa_lai"].contains($0.loai) }
    cho.luu(ds.isEmpty ? nil : ds, Khoa.viecChoMang)
    return ds
  }

  /// JS `phienBaMeOffline()` — phiên Ba Mẹ mở lúc mất mạng còn hạn (app bị tắt giữa chừng vẫn quay lại được màn «Ba Mẹ đang dùng»).
  public func phienBaMeOffline(now: Date = Date()) -> (den: Date, denKhiKetThuc: Bool)? {
    guard let p = kho.doc(PhienMay.self, Khoa.phienMay), p.loai == .baMe, p.offline == true, let den = p.baMeDen, den > now else { return nil }
    return (den, den.timeIntervalSince(p.luc) >= TimeInterval(Self.phutDenKhiKetThuc * 60 - 60))
  }

  /// JS `ghiMaBaMeDaDung(ma)` — mã Ba Mẹ vừa dùng QUA MÁY CHỦ (có mạng): nhớ tại máy để lúc mất mạng không nhận lại mã đó.
  public func ghiMaBaMeDaDung(_ ma: String, now: Date = Date()) {
    var mt = kho.doc(MoTamOffline.self, Khoa.moTamOffline) ?? MoTamOffline()
    mt.maCuoi = ma.filter(\.isNumber); mt.maCuoiLuc = now
    kho.luu(mt, Khoa.moTamOffline)
  }

  /// Áp khiên từ kế hoạch đã nhớ (không gọi mạng).
  func apKhienTaiMay(_ now: Date) { _ = dongBoCua(token.doc() ?? "").apLucNay(now: now) }
}
