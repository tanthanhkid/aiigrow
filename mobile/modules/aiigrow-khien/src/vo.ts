// Lớp bọc JS của module native `aiigrow-khien` (#1070) — logic thuần, không import gói native (test bằng node --test).
// Native chạy datMay / dongBo / apLai nối tiếp theo thứ tự tới lượt, KHÔNG theo thứ tự JS gọi ⇒ cần thứ tự thì `await datMay(...)`
// rồi mới `dongBo(...)`.
// Không có module native (Android, web, bản iOS prebuild không bật AIIGROW_KHIEN) ⇒ mọi hàm trả giá trị trung tính, không ném lỗi.

export type Quyen = "chua" | "duoc" | "tu_choi" | "khong_ho_tro";
export type NguonDongBo = "bat" | "nen" | "tay";
export type NhanChon = "hoc" | "giaiTri";
export type KetQuaDongBo = { ok: boolean; khienLyDo?: string; loi?: string; chuaGhep?: boolean; daGo?: boolean };
export type SoApp = { hoc: number; giaiTri: number; chan: number };
/** `loai`: "vay" (hết sao ⇒ xin vay sao) | "cai" (app ngoài danh sách ⇒ xin thêm app). iOS không cho biết tên app bị chặn ⇒ `app` để trống. */
export type XinTuManChan = { app?: string; loai?: string; luc: string };
/** #1096 máy tự kiểm mã Ba Mẹ lúc mất mạng. `khong_ho_tro` = không có module native (Android, web, bản không bật khiên). */
export type KiemBaMe = { kq: "dung" | "sai" | "daDung" | "choThuLai" | "chuaCoBiMat" | "khong_ho_tro"; conLan?: number; choGiay?: number };

/** Mặt native (Swift: mobile/ios-khien/ExpoModule/AiigrowKhienModule.swift). */
export interface BanNative {
  trangThaiQuyen(): string;
  xinQuyen(conTrongGiaDinh: boolean): Promise<{ quyen: string; loi?: string }>;
  datMay(token: string | null, mayChu: string): Promise<void>;
  dongBo(nguon: NguonDongBo): Promise<KetQuaDongBo>;
  apLai(): Promise<void> | void;
  soApp(): SoApp;
  moChonApp(nhan: NhanChon): Promise<boolean>;
  layXinTuManChan(): XinTuManChan | null;
  /** #1096 (bản native trước #1096 không có ⇒ coi như không hỗ trợ). */
  kiemMaBaMeOffline?(ma: string): Promise<{ kq: string; conLan?: number; choGiay?: number }>;
  moChoBaMeOffline?(phut: number | null): Promise<string | null>;
  ketThucBaMeOffline?(xepKhoaLai: boolean, chiPhienOffline: boolean): Promise<void>;
  ghiMaBaMeDaDung?(ma: string): Promise<void>;
  boViecPhienCho?(): Promise<void>;
  phienBaMeOffline?(): { den: string; denKhiKetThuc: boolean } | null;
}

const KQ_BA_ME: readonly KiemBaMe["kq"][] = ["dung", "sai", "daDung", "choThuLai", "chuaCoBiMat"];

const QUYEN: readonly Quyen[] = ["chua", "duoc", "tu_choi", "khong_ho_tro"];
const quyenTu = (s: unknown): Quyen => (QUYEN.includes(s as Quyen) ? (s as Quyen) : "chua");
const loiCua = (e: unknown) => (e instanceof Error ? e.message : String(e));
const SO_RONG: SoApp = { hoc: 0, giaiTri: 0, chan: 0 };

/** Các hàm trả về không dùng `this` — tách ra dùng riêng được (`const { dongBo } = taoKhien(...)`). */
export function taoKhien(ban: BanNative | null) {
  const xinQuyenChiTiet = async (conTrongGiaDinh: boolean): Promise<{ quyen: Quyen; loi?: string }> => {
    if (!ban) return { quyen: "khong_ho_tro" };
    try {
      const r = await ban.xinQuyen(conTrongGiaDinh);
      return r.loi ? { quyen: quyenTu(r.quyen), loi: r.loi } : { quyen: quyenTu(r.quyen) };
    } catch (e) {
      return { quyen: "tu_choi", loi: loiCua(e) };
    }
  };
  return {
    /** Có module native (iPhone/iPad, bản bật khiên). */
    coKhien: ban != null,

    trangThaiQuyen(): Quyen {
      if (!ban) return "khong_ho_tro";
      try { return quyenTu(ban.trangThaiQuyen()); } catch { return "khong_ho_tro"; }
    },

    /** Như `xinQuyen` nhưng trả cả mã lỗi khi hệ thống từ chối (Con huỷ, máy không trong Chia sẻ trong gia đình…). */
    xinQuyenChiTiet,

    async xinQuyen(conTrongGiaDinh: boolean): Promise<Quyen> {
      return (await xinQuyenChiTiet(conTrongGiaDinh)).quyen;
    },

    /** token ⇒ Keychain; null ⇒ gỡ khiên, dừng lịch, xoá kế hoạch (rời gia đình / đăng xuất máy Con). */
    async datMay(o: { token: string | null; mayChu: string }): Promise<void> {
      if (!ban) return;
      try { await ban.datMay(o.token, o.mayChu); } catch { /* Keychain / cầu nối lỗi: lượt dongBo sau báo chuaGhep nếu chưa lưu được */ }
    },

    async dongBo(nguon: NguonDongBo): Promise<KetQuaDongBo> {
      if (!ban) return { ok: false, loi: "khong_ho_tro" };
      try { return await ban.dongBo(nguon); } catch (e) { return { ok: false, loi: loiCua(e) }; }
    },

    /** Gọi khi app về tiền cảnh: suy lại khiên từ kế hoạch đã lưu (không gọi mạng). */
    apLai(): void {
      if (!ban) return;
      try { void Promise.resolve(ban.apLai()).catch(() => {}); } catch { /* không có kế hoạch / hệ thống từ chối: bỏ qua */ }
    },

    soApp(): SoApp {
      if (!ban) return { ...SO_RONG };
      try { return ban.soApp(); } catch { return { ...SO_RONG }; }
    },

    /** Mở FamilyActivityPicker cho một nhãn; true = Ba Mẹ bấm Xong (đã lưu), false = Huỷ / không hỗ trợ. */
    async moChonApp(nhan: NhanChon): Promise<boolean> {
      if (!ban) return false;
      try { return await ban.moChonApp(nhan); } catch { return false; }
    },

    /** #1096 mã Ba Mẹ khi mất mạng: máy tự kiểm bằng bí mật offline (mọi biến thể 60/30/15) — chưa đổi gì, chỉ ghi vé 10 phút. */
    async kiemMaBaMeOffline(ma: string): Promise<KiemBaMe> {
      if (!ban?.kiemMaBaMeOffline) return { kq: "khong_ho_tro" };
      try {
        const r = await ban.kiemMaBaMeOffline(ma);
        const kq = KQ_BA_ME.includes(r.kq as KiemBaMe["kq"]) ? (r.kq as KiemBaMe["kq"]) : "khong_ho_tro";
        return { kq, ...(typeof r.conLan === "number" ? { conLan: r.conLan } : {}), ...(typeof r.choGiay === "number" ? { choGiay: r.choGiay } : {}) };
      } catch { return { kq: "khong_ho_tro" }; }
    },

    /** «Mở máy cho Ba Mẹ» lúc mất mạng (cần vé của `kiemMaBaMeOffline`): phút 1–720 | null = đến khi kết thúc ⇒ hạn ISO; null = vé hết / lỗi. */
    async moChoBaMeOffline(phut: number | null): Promise<string | null> {
      if (!ban?.moChoBaMeOffline) return null;
      try { return (await ban.moChoBaMeOffline(phut)) ?? null; } catch { return null; }
    },

    /** Hết phiên Ba Mẹ tại máy (về «Ai đang dùng máy?», khiên áp lại). `xepKhoaLai`: «Kết thúc phiên» lúc mất mạng (native phát lại khoa-lai);
     *  `chiPhienOffline`: chỉ khi máy còn đúng phiên Ba Mẹ mở offline (máy chủ từ chối lượt mở). */
    async ketThucBaMeOffline(o: { xepKhoaLai?: boolean; chiPhienOffline?: boolean } = {}): Promise<void> {
      if (!ban?.ketThucBaMeOffline) return;
      try { await ban.ketThucBaMeOffline(o.xepKhoaLai ?? true, o.chiPhienOffline ?? false); } catch { /* lượt đồng bộ sau áp lại theo máy chủ */ }
    },

    /** Vừa đăng nhập bé / khoá lại / đăng xuất qua máy chủ ⇒ bỏ việc phiên chờ mạng cũ trong native. */
    async boViecPhienCho(): Promise<void> {
      if (!ban?.boViecPhienCho) return;
      try { await ban.boViecPhienCho(); } catch { /* bỏ qua */ }
    },

    /** Phiên Ba Mẹ mở lúc mất mạng còn hạn (app mở lại) ⇒ { den, denKhiKetThuc } | null. */
    phienBaMeOffline(): { den: string; denKhiKetThuc: boolean } | null {
      if (!ban?.phienBaMeOffline) return null;
      try { return ban.phienBaMeOffline() ?? null; } catch { return null; }
    },

    /** Mã Ba Mẹ vừa dùng qua máy chủ ⇒ nhớ tại máy để lúc mất mạng không nhận lại. */
    async ghiMaBaMeDaDung(ma: string): Promise<void> {
      if (!ban?.ghiMaBaMeDaDung) return;
      try { await ban.ghiMaBaMeDaDung(ma); } catch { /* bỏ qua */ }
    },

    /** Lời xin Con bấm trên màn chặn (ShieldAction) — đọc một lần rồi xoá. */
    layXinTuManChan(): XinTuManChan | null {
      if (!ban) return null;
      try { return ban.layXinTuManChan() ?? null; } catch { return null; }
    },
  };
}

export type Khien = ReturnType<typeof taoKhien>;
