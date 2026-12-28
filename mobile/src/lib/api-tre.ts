// Client màn Con: /api/kid/* (phiên Con, dùng `kid` của api.ts) + vài lệnh thiết bị /api/device/* (ghép máy, chọn tên trên máy dùng chung).
// 05/11 (thiết kế chốt): «sao» thay «điểm» (số vẫn là cột diem), không PIN. 15/11 (#262–#267): 1 sao = 1 phút «Tính phút», vay sao (số dư âm),
// bỏ quỹ ngày / đổi sao lấy giờ / ngoại lệ / giờ ngủ; «Mở hết» / «Theo danh sách» (GET kid/sao, POST kid/xin-vay, kid/toi › cheDo).
// Hàng chờ nộp bằng chứng khi mất mạng: ghi bền trên máy (#1077), gắn bé đã nộp, tự gửi lại khi có mạng (con-cho-duyet «mất mạng»).
import { cauLoiMa } from "./cau-loi-ma";
import * as SecureStore from "expo-secure-store";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { GOC, LoiApi, kid } from "./api";
import { saoTuMayChu, type SaoCon, type SaoMayChu } from "./con-diu";
import type { GioiHanTre } from "./gioi-han";
import { daToiRoi, idViec, taoHang, type GuiBai, type KhoHang, type TepNop, type ViecCho } from "./hang-cho-nop";

export { kid };

const KHOA_MAY = "aiig_may";
// đọc khoá máy lỗi ⇒ coi như trống + xoá mục hỏng (không treo màn trắng lúc nạp phiên)
const docKho = (k: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null)
  : SecureStore.getItemAsync(k).catch(() => { SecureStore.deleteItemAsync(k).catch(() => {}); return null; }));
const ghiKho = (k: string, v: string | null) =>
  Platform.OS === "web" ? Promise.resolve(v === null ? globalThis.localStorage?.removeItem(k) : globalThis.localStorage?.setItem(k, v))
    : v === null ? SecureStore.deleteItemAsync(k) : SecureStore.setItemAsync(k, v);

let tokenMay: string | null = null;
// #1071: phần khoá máy iOS (khien-app.ts) nghe token máy — ghép / nạp lúc mở app (bản cũ chưa có token native) ⇒ datMay(token);
// huỷ ghép (401 token_sai, máy bị gỡ) ⇒ datMay(null) gỡ khiên. Nạp ra trống (đọc SecureStore lỗi) KHÔNG báo — không gỡ khiên vì lỗi đọc.
const ngheToken = new Set<(t: string | null) => void>();
const baoToken = (t: string | null) => ngheToken.forEach((f) => { try { f(t); } catch { /* bên nghe lỗi không chặn ghép */ } });
// #1096: lời gọi máy thành công (đăng nhập bé / khoá lại / đăng xuất…) ⇒ khien-app bỏ việc phiên chờ mạng cũ trong native
const ngheXong = new Set<(duong: string) => void>();
// #1071: lời gọi nào đó của máy nhận 401 (máy bị gỡ khỏi gia đình) ⇒ JS hết token nên không còn nhịp; khiên native phải được gỡ ngay
const ngheMat = new Set<() => void>();
export const may = {
  nap: async () => { tokenMay = await docKho(KHOA_MAY); if (tokenMay) baoToken(tokenMay); return tokenMay; },
  /** `chiMay`: chỉ xoá token JS (máy chủ trả 401) — khiên native nghe `ngheMat`, tự hỏi lại máy chủ rồi gỡ khiên, GIỮ app Ba Mẹ chọn tới khi ghép lại. */
  dat: async (t: string | null, o?: { chiMay?: boolean }) => { tokenMay = t; try { await ghiKho(KHOA_MAY, t); } finally { if (!o?.chiMay) baoToken(t); else if (t === null) ngheMat.forEach((f) => { try { f(); } catch { /* bỏ qua */ } }); } },
  co: () => !!tokenMay,
  lay: () => tokenMay,
  /** Nghe token máy đổi (dat) / nạp được (nap). Trả hàm gỡ. */
  nghe: (f: (t: string | null) => void) => { ngheToken.add(f); return () => { ngheToken.delete(f); }; },
  /** Nghe máy mất ghép (401). Trả hàm gỡ. */
  ngheMat: (f: () => void) => { ngheMat.add(f); return () => { ngheMat.delete(f); }; },
  /** Nghe lời gọi `/api/device/<duong>` thành công. Trả hàm gỡ. */
  ngheXong: (f: (duong: string) => void) => { ngheXong.add(f); return () => { ngheXong.delete(f); }; },
  async goi<T = any>(duong: string, body: unknown = {}): Promise<T> {
    let r: Response;
    try {
      r = await fetch(`${GOC}/api/device/${duong}`, {
        method: "POST", body: JSON.stringify(body),
        headers: { "content-type": "application/json", ...(tokenMay ? { authorization: `Bearer ${tokenMay}` } : {}) },
      });
    } catch {
      throw new LoiApi("mat_mang", "Mất kết nối mạng — kiểm tra Wi‑Fi rồi thử lại nhé.", 0);
    }
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && j.error === "token_sai") await may.dat(null, { chiMay: true });
    if (!r.ok) throw new LoiApi(j.error ?? "loi", j.message ?? cauLoiMa(r.status, true), r.status, j);
    ngheXong.forEach((f) => { try { f(duong); } catch { /* bỏ qua */ } });
    return j as T;
  },
};

/** Nền tảng để ghép máy: app native theo hệ điều hành; web đoán theo trình duyệt (laptop Windows / Mac, máy tính bảng). */
export function nenMay(): "windows" | "mac" | "ios" | "android" {
  if (Platform.OS === "ios") return "ios";
  if (Platform.OS === "android") return "android";
  const ua = String(globalThis.navigator?.userAgent ?? "");
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad/i.test(ua)) return "ios";
  if (/mac os/i.test(ua)) return "mac";
  return "windows";
}

/** #1138: tên máy gửi lúc ghép — iPhone / iPad tách theo máy thật (máy chủ thêm « của <bé>»); nền khác giữ «AiiGrow Con». */
export function tenMayNay(): string {
  if (Platform.OS === "ios") return Platform.isPad ? "iPad" : "iPhone";
  if (Platform.OS === "web") {
    const ua = String(globalThis.navigator?.userAgent ?? "");
    if (/ipad/i.test(ua)) return "iPad";
    if (/iphone/i.test(ua)) return "iPhone";
  }
  return "AiiGrow Con";
}

/** Trang chạy trên web bằng máy tính (không phải điện thoại / máy tính bảng): hướng dẫn ghép máy khác điện thoại (không «quét», không «vuốt ngang»). */
export function laMayTinhWeb(): boolean {
  if (Platform.OS !== "web") return false;
  const nav = globalThis.navigator;
  const ua = String(nav?.userAgent ?? "");
  if (/android|iphone|ipad|ipod|mobile/i.test(ua)) return false;
  return !(/macintosh/i.test(ua) && nav?.maxTouchPoints > 1);            // iPadOS giả «Macintosh» nhưng có cảm ứng (Mac thật không có)
}

/** Máy dùng chung (S3 06/11, `GET|POST /api/device/ho-so`): bé trên máy, ai đang dùng, Ba Mẹ đang dùng tới lúc nào. */
export type HoSoBe = { id: string; ten: string; avatar: string; coPin?: boolean; khoaDen?: string; choGiay?: number; /** #267: số dư (âm khi nợ) */ sao?: number };
export type HoSoMay = { con: HoSoBe[]; mayRieng?: boolean; /** #267 */ mayChung?: boolean; tenMay?: string; soCon?: number; motCon?: boolean; /** #1091 điện thoại (Android / iOS) */ dienThoai?: boolean; dangDung?: { id: string; ten: string } | null; baMeDung?: { den: string; tu?: string | null; /** #1091 */ denKhiKetThuc?: boolean } | null;
  pinSaiToiDa?: number; pinChoGiay?: number };

// ------------------------------------------------------------------ kiểu dữ liệu (khớp server/lib/api-con.ts + choi-tre.ts)
export type NhomTre = "nhi" | "teen";
/** #262: chế độ app & web của Con (máy chủ cũ không có ⇒ undefined = Theo danh sách). */
export type CheDo = "mo_het" | "theo_danh_sach";
export type ToiTre = { con: { id: string; ten: string; nhom: NhomTre; avatar: string; daChao: boolean }; soDu: number; diemChoDuyet: number; cheDo?: CheDo;
  loiKhen: { id: string; noi_dung: string; phan_hoi: string | null; created_at: string }[];
  /** #1136: Ba Mẹ bật màn «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi mở máy (máy chủ cũ không có) */ hoiNhiemVu?: boolean };
export type NhaTre = { soDu: number; diemChoDuyet: number; tongKiem: number; capDo: { cap: number; diemCapSau: number; conThieu: number }; chuoiNgay: number;
  mucTieu: { id: string; ten: string; diem: number; conThieu: number } | null; nhiemVuMo: number; canBoSung: { id: string; ten: string; luot: string | null }[];
  phutChoi: number; tranNgay: number; conPhut: number; khung: { dang: boolean; den: string | null; moLai: string | null; moMai: boolean };
  nghiDen: string | null; phien: { id: string; muc: string; conPhut: number } | null; phienToiDa: number; nghiGiua: number };
export type NvTre = { id: string; ten: string; mo_ta: string; nhom: string; /** #1166: mã hình Ba Mẹ chọn (lib/kho-hinh); máy chủ cũ / việc cũ có thể null */ hinh?: string | null; diem: number; bang_chung: string; /** #1152: các cách Ba Mẹ cho nộp (máy chủ cũ không gửi) */ bang_chung_ds?: string[] | null; kieu: string; toi_da_ngay: number | null;
  toi_da_tuan: number | null; phut_toi_thieu: number; trang_thai_con: "san_sang" | "dang_lam" | "can_bo_sung" | "du_hom_nay" | "du_tuan" | "da_xong";
  luot_dang: string | null; hom_nay: number; dang_cho: number;
  /** #433 B12: lượt hôm nay Ba Mẹ từ chối (lý do) — null khi không có / con đã nộp lượt mới. Máy chủ cũ không gửi. */
  tu_choi?: { ly_do: string | null; luc: string } | null };
export type LuotTre = { id: string; trang_thai: string; diem: number | null; ly_do: string | null; loi_khen: string | null; nop_luc: string | null; ten: string };
export type QuaTre = { id: string; ten: string; loai: "voucher" | "qua" | "dac_quyen" | "tiet_kiem" | "phut"; diem: number; menh_gia: number | null; chi_cuoi_tuan: boolean;
  toi_da_thang: number | null; du: boolean; conThieu: number };
export type ViQua = { daTrao?: QuaDaTrao[]; voucher: { ma: string; menh_gia: number; trang_thai: string; het_han: string; dung_luc: string | null }[];
  phieu: { id: string; ten: string; loai: string; diem: number; trang_thai: string; created_at: string }[];
  /** quà Ba Mẹ từ chối / huỷ 14 ngày gần đây (đã hoàn sao) — máy chủ cũ không gửi */
  daTuChoi?: { id: string; ten: string; loai: string; diem: number; xu_ly_luc: string; ba_me_phat?: boolean; hoan?: number }[] };
export type YcTre = { id: string; loai: "vay_sao" | "them_gio" | "mo_web" | "cai_app" | "mo_tep" | "ngoai_le" | "ngoai_gio" | "khac"; phut: number | null; gia_tri: string | null;
  ly_do: string; trang_thai: string; created_at: string; xu_ly_luc?: string | null; ly_do_tu_choi?: string | null; het_han: string; pham_vi?: "ca_may" | "app" | null;
  /** 15/11: lời xin vay (`so_sao` / `soSao`), kết quả lời xin app / web (#258) — máy chủ cũ không có */
  so_sao?: number | null; soSao?: number | null; muc_dich?: string | null; ketQua?: KetQuaYc; nhom?: "tinh_phut" | "khong_tinh_phut" | null; loiNhan?: string | null;
  tenNguoiDuyet?: string | null; moTam?: { den: string; phut: number } | null };
export type KetQuaYc = "cho" | "da_them" | "mo_tam" | "chua_them" | "het_han" | "huy";
/** Quỹ giờ chơi hôm nay (server/lib/quy-gio.ts › quyHomNay) — mọi app Giải trí Ba Mẹ cho phép dùng chung; app Học không tính. */
export type QuyTre = { ngay: string; cuoiTuan: boolean; quyNgayPhut: number; themPhut: number; doiSaoPhut: number; daDung: number; conPhut: number; tongPhut: number;
  khoa: boolean; tyLe: { sao: number; phut: number }; doiSao: { bat: boolean; toiDaNgay: number; conDoiDuoc: number }; choXinThem: boolean };
/** GET /api/kid/quy */
export type QuyCon = { quy: QuyTre; sao: number; phutDoiDuoc: number; ngoaiLe: { id: string; den: string; muc: string | null; nhom: string }[];
  yeuCauCho: { id: string; loai: string; phut: number | null; gia_tri: string | null; pham_vi: string | null; ly_do: string; created_at: string }[] };
/** Nhà của Con kèm quỹ (05/11: `nha` trả thêm `quy`, `sao`). App bản cũ của máy chủ không có ⇒ undefined. */
/** #302: `gioiHan` — giới hạn ngày + mỗi lượt (máy chủ cũ không có) ⇒ «Còn X phút hôm nay» / «Đang nghỉ tới HH:MM». */
export type NhaTreSao = NhaTre & { so?: import("./quy-doi-sao").BoSo; quy?: QuyTre; sao?: number; gioiHan?: GioiHanTre | null };
/** Sổ sao của Con (15/11): MỘT lần GET kid/sao (máy chủ mới có cả `phutChoiHomNay`, `lichSu`, `appHomNay`). Máy chủ cũ: chưa có kid/sao (404)
 *  hoặc kid/sao thiếu `phutChoiHomNay` ⇒ thêm kid/quy để biết sao / «hôm nay chơi N phút» / Ba Mẹ khoá. */
export async function taiSao(): Promise<SaoCon> {
  const s = await kid.goi<SaoMayChu>("sao").catch((e) => { if (e instanceof LoiApi && e.status === 404) return null; throw e; });
  const q = !s || s.phutChoiHomNay === undefined ? await kid.goi<QuyCon>("quy").catch((e) => { if (!s) throw e; return null; }) : null;
  return saoTuMayChu(s, q);
}

/** Ba Mẹ có đang khoá máy không (kid/quy › quy.khoa). */
export const taiKhoa = () => kid.goi<QuyCon>("quy").then((r) => !!r.quy?.khoa);

/** Chế độ app & web của Con (kid/toi › cheDo — #262). Lỗi / máy chủ cũ ⇒ null (= Theo danh sách). */
export const taiCheDo = () => kid.goi<ToiTre>("toi").then((r) => r.cheDo ?? null).catch(() => null);

/** «Xin Ba Mẹ mở» app / web ngoài danh sách (= xin thêm vào danh sách) ⇒ POST kid/xin-duyet. `kieu` (#422 «Xin thêm app / web»: thẻ «App trên
 *  máy» / «Trang web», máy chủ PR #429) ⇒ máy chủ xếp đúng loại — tên app trần («Minecraft») vẫn là app, thẻ web phải là tên miền (sai ⇒ 400
 *  `web_sai` kèm câu hướng dẫn, màn hiện qua cauLoi). Máy chủ cũ bỏ qua `kieu` và xếp tên trần thành web (trả `loai: "mo_web"`) ⇒ huỷ lời xin
 *  nhầm đó rồi gửi yeu-cau cai_app như trước. Không có `kieu` (màn chặn, lời xin cũ): mã app thật / web ⇒ xin-duyet; tên app gõ tay ⇒ yeu-cau
 *  cai_app. Lỗi `bam_don` (bấm dồn vài giây) ném ra cho màn gọi xử lý. Máy chủ cũ còn trả 409 `web_cam` ⇒ ném lại LoiApi cùng mã với câu thân
 *  thiện «Ba Mẹ chưa thêm X lúc này…». */
export async function guiXinMo(b: { loai: "mo_web" | "cai_app" | "khac"; muc: string; ten?: string; lyDo?: string; kieu?: "app" | "web" }): Promise<{ id: string }> {
  const muc = b.muc.trim();
  const theoYeuCau = () => kid.goi<{ id: string }>("yeu-cau", { loai: b.loai, giaTri: b.ten ?? muc, lyDo: b.lyDo ?? "" });
  try {
    if (b.kieu) {
      const r = await kid.goi<{ id: string; loai?: string; daCo?: boolean }>("xin-duyet", { muc, ten: b.ten ?? muc, lyDo: b.lyDo ?? "", kieu: b.kieu });
      if (b.kieu !== "app" || r.loai !== "mo_web") return r;
      // máy chủ cũ (chưa hiểu `kieu`): tên app trần thành lời xin web ⇒ huỷ (trừ lời xin web có từ trước) rồi xin app kiểu cũ
      if (!r.daCo) await kid.goi(`yeu-cau/${r.id}/huy`, {}).catch(() => {});
      return await theoYeuCau();
    }
    if (b.loai === "mo_web" || (b.loai === "cai_app" && laMaApp(muc))) return await kid.goi<{ id: string }>("xin-duyet", { muc, ten: b.ten ?? muc, lyDo: b.lyDo ?? "" });
    return await theoYeuCau();
  } catch (e) {
    if (e instanceof LoiApi && e.ma === "web_cam") throw new LoiApi(e.ma, `Ba Mẹ chưa thêm ${b.ten ?? muc} lúc này. Con xin lại sau được nhé`, e.status, e.them);
    throw e;
  }
}

/** «Xin Ba Mẹ cho vay sao» (POST kid/xin-vay). Máy chủ cũ (404) ⇒ lời xin «thêm giờ» cũ cùng số (Ba Mẹ đồng ý = cho vay ở máy chủ mới). */
export async function xinVay(b: { soSao: number; mucDich?: "choi" | "qua"; quaId?: string; loiNhan?: string; khoa?: string }): Promise<{ id: string }> {
  try {
    return await kid.goi<{ id: string }>("xin-vay", b);
  } catch (e) {
    if (!(e instanceof LoiApi) || e.status !== 404) throw e;
    return kid.goi<{ id: string }>("yeu-cau", { loai: "them_gio", phut: b.soSao, lyDo: b.loiNhan ?? "", khoa: b.khoa });
  }
}
/** Quà đã Ba Mẹ trao (GET vi-qua › daTrao). */
export type QuaDaTrao = { id: string; ten: string; loai: string; diem: number; xu_ly_luc: string };
/** Việc của Con, trường mới 05/11 (GET nhiem-vu?tuCham=1). */
export type NvTreSao = NvTre & { sao?: number; lam_lai?: boolean; loi_nhan?: string | null; ly_do?: string | null; tu_cham?: boolean; hinh?: string | null };
export type TroChoi = { muc: string; ten: string; nhom: string; giaPhut: number };
export type ThanhTich = { chuoiNgay: number; soDu: number; tongKiem: number; capDo: { cap: number; diemCapSau: number; conThieu: number };
  huyHieu: { ma: string; ten: string; mo_ta: string; dat: boolean; datLuc: string | null }[] };

/** Tên trò chơi đẹp từ định danh (#691: lib/ten-muc.ts — com.mojang.minecraftpe → Minecraft, msedge.exe → Microsoft Edge). */
export { tenMuc } from "./ten-muc";

// ------------------------------------------------------------------ hàng chờ nộp bằng chứng khi mất mạng (#1077: ghi bền, gắn bé)
export type AnhNop = TepNop;
const KHOA_HANG = "aiig_tre_hang";
const khoaToken = (id: string) => `aiig_hang_${id}`;
/** Web: cả hàng trong localStorage (đầy ⇒ ghi lỗi ⇒ màn không hứa «không mất»). Bài cũ (trước #1077) chưa có id / bé ⇒ gắn id theo lượt. */
const khoWeb: KhoHang = {
  doc: async () => {
    try {
      const ds = JSON.parse(globalThis.localStorage?.getItem(KHOA_HANG) ?? "[]") as any[];
      return ds.filter((v) => v && typeof v.luot === "string").map((v) => (v.bai ? v : { id: idViec(v.luot, null), luot: v.luot, con: null, token: null, luc: Date.now(),
        bai: { anh: v.anh ?? [], ghiChu: v.ghiChu, ...(v.ghiAm ? { ghiAm: v.ghiAm } : {}) } })) as ViecCho[];
    } catch { return []; }
  },
  async ghi(v) {
    const ds = (await khoWeb.doc()).filter((x) => x.id !== v.id);
    globalThis.localStorage.setItem(KHOA_HANG, JSON.stringify([...ds, v]));
  },
  async xoa(id) {
    const ds = (await khoWeb.doc()).filter((x) => x.id !== id);
    if (ds.length) globalThis.localStorage?.setItem(KHOA_HANG, JSON.stringify(ds)); else globalThis.localStorage?.removeItem(KHOA_HANG);
  },
};
/** App: mỗi bài một tệp JSON trong Documents/hang-nop (ảnh base64 lớn — SecureStore không chứa nổi), token phiên của bé trong SecureStore. */
const thuMucHang = () => new Directory(Paths.document, "hang-nop");
const khoMay: KhoHang = {
  async doc() {
    const tm = thuMucHang();
    if (!tm.exists) return [];
    const ds: ViecCho[] = [];
    for (const t of tm.list()) {
      if (!(t instanceof File) || !t.name.endsWith(".json")) continue;
      let chu: string;
      try { chu = await t.text(); } catch { continue; }       // đọc lỗi tạm (máy khoá, I/O) ⇒ không xoá; tệp còn đó, mở lại app sẽ đọc
      try {
        const v = JSON.parse(chu) as Omit<ViecCho, "token">;
        ds.push({ ...v, token: await SecureStore.getItemAsync(khoaToken(v.id)).catch(() => null) });
      } catch {                                                 // tệp hỏng thật ⇒ xoá cả tệp lẫn token
        try { t.delete(); } catch { /* bỏ qua */ }
        await SecureStore.deleteItemAsync(khoaToken(t.name.replace(/\.json$/, ""))).catch(() => {});
      }
    }
    return ds;
  },
  async ghi(v) {
    const tm = thuMucHang();
    if (!tm.exists) tm.create({ intermediates: true, idempotent: true });
    const { token, ...tep } = v;
    const daCo = await SecureStore.getItemAsync(khoaToken(v.id)).catch(() => null);
    if (token) await SecureStore.setItemAsync(khoaToken(v.id), token);   // token trước: có tệp là có token để gửi đúng phiên
    try { await new File(tm, `${v.id}.json`).write(JSON.stringify(tep)); }
    catch (e) {                                                 // không để token mồ côi; ghi đè bài đã có thì giữ token cũ cho tệp cũ
      if (token) await (daCo ? SecureStore.setItemAsync(khoaToken(v.id), daCo) : SecureStore.deleteItemAsync(khoaToken(v.id))).catch(() => {});
      throw e;
    }
  },
  async xoa(id) {
    try { const t = new File(thuMucHang(), `${id}.json`); if (t.exists) t.delete(); } catch { /* bỏ qua */ }
    await SecureStore.deleteItemAsync(khoaToken(id)).catch(() => {});
  },
};
const hang = taoHang(Platform.OS === "web" ? khoWeb : khoMay);

/** Bé của phiên đang dùng (ui-tre gọi khi nạp xong kid/toi) — bài nộp gắn bé này; chỉ tin khi token chưa đổi. */
let conCuaPhien: { token: string | null; con: string } | null = null;
export const ganConTre = async (con: string | null) => {
  const token = kid.token();
  conCuaPhien = con ? { token, con } : null;
  if (con && token) await hang.ganCon(token, con).catch(() => {});
};
const phienHienTai = () => { const token = kid.token(); return { token, con: conCuaPhien && conCuaPhien.token === token ? conCuaPhien.con : null }; };

/** Gửi bằng đúng token của bé đã nộp: còn là phiên đang dùng ⇒ client kid; không thì gọi thẳng (401 của token cũ không đăng xuất bé đang dùng). */
const guiBai: GuiBai = async (luot, bai, token) => {
  // #1152: Ba Mẹ đổi các cách nộp trong lúc bài nằm hàng chờ ⇒ 409 cach_khong_duoc; gửi lại KHÔNG kèm cách (máy chủ nhận khi bằng chứng đủ cho một
  //   cách còn được) thay vì để hàng chờ bỏ bài của bé.
  if (bai.cach) {
    try { return await guiBai1(luot, bai, token); } catch (e) {
      if (!(e instanceof LoiApi) || e.ma !== "cach_khong_duoc") throw e;
      return guiBai1(luot, { ...bai, cach: undefined }, token);
    }
  }
  return guiBai1(luot, bai, token);
};
const guiBai1: GuiBai = async (luot, bai, token) => {
  const body = { anh: bai.anh, ghiChu: bai.ghiChu, ...(bai.ghiAm ? { ghiAm: bai.ghiAm } : {}), ...(bai.cach ? { cach: bai.cach } : {}) };
  if (!token || token === kid.token()) return kid.goi(`luot/${luot}/nop`, body);
  let r: Response;
  try {
    r = await fetch(`${GOC}/api/kid/luot/${luot}/nop`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", authorization: `Bearer ${token}` } });
  } catch { throw new LoiApi("mat_mang", "Mất kết nối mạng", 0); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new LoiApi(j.error ?? "loi", j.message ?? cauLoiMa(r.status), r.status, j);
  return j;
};

/** Định danh trông như app thật (tệp .exe/.app, gói / bundle a.b.c) ⇒ xin-duyet hiểu là app; tên trần («Minecraft») máy chủ hiểu là tên miền. */
// khớp server/lib/chinh-sach.ts › kieuMuc (BUNDLE + .exe/.app) — lệch thì máy chủ xếp nhầm lời xin thành web
export const laMaApp = (muc: string) => /\.(exe|app)$/i.test(muc) || /^(com|vn|org|net|io|me|tv|uk|de|jp|us|co|app|dev)\.[a-z0-9_-]+(\.[a-z0-9_-]+)+$/i.test(muc);

/** Nộp bài (05/11): ảnh / ghi âm (audio/*, ≤ 2 MB) / viết kể lại / bấm «Xong» (không kèm gì). Mất mạng ⇒ xếp hàng (#1077: ghi bền, gắn bé đã nộp);
 *  `ben` = đã ghi bền (tắt app vẫn còn) — chỉ khi đó màn mới nói «không mất». `bay`: mốc giờ (ms) — test truyền vào. */
export async function nopBai(luot: string, b: { anh?: AnhNop[]; ghiChu?: string; ghiAm?: AnhNop; cach?: string; /** #1465: bài của một việc trong kế hoạch */ keHoach?: ViecCho["keHoach"] }, bay = Date.now()): Promise<{ trang_thai: string; daXepHang?: boolean; ben?: boolean }> {
  const anh = b.anh ?? [];
  const cach = b.cach ? { cach: b.cach } : {};
  try {
    const r = await kid.goi<{ trang_thai: string }>(`luot/${luot}/nop`, { anh, ghiChu: b.ghiChu, ...(b.ghiAm ? { ghiAm: b.ghiAm } : {}), ...cach });
    await hang.daVao(luot, phienHienTai());
    return r;
  } catch (e) {
    if (e instanceof LoiApi && daToiRoi(e)) await hang.daVao(luot, phienHienTai());
    if (!(e instanceof LoiApi) || e.ma !== "mat_mang") throw e;
    const { token, con } = phienHienTai();
    const ben = await hang.them({ luot, con, token, luc: bay, ...(b.keHoach ? { keHoach: b.keHoach } : {}), bai: { anh, ghiChu: b.ghiChu, ...(b.ghiAm ? { ghiAm: b.ghiAm } : {}), ...cach } });
    return { trang_thai: "cho_gui", daXepHang: true, ben };
  }
}

/** Số bài còn chờ (đã nạp từ máy khi gửi lại / nộp lần đầu). */
export const soViecCho = () => hang.so();

/** #1465: bài kế hoạch của bé đang dùng còn trên máy (chờ mạng / bị từ chối chưa đọc). */
export const baiKeHoach = async () => { await hang.nap(); return hang.cuaKeHoach(phienHienTai()); };
export const daDocLoiBai = (id: string) => hang.daDoc(id);

/** Gửi lại hàng chờ (vào /tre, về Nhà, app quay lại, hẹn giờ màn chờ). → số bài còn chờ. Máy chủ từ chối (đã nộp, hết hạn…) ⇒ bỏ khỏi hàng. */
export const guiHangCho = (bay = Date.now()): Promise<number> => hang.gui(guiBai, phienHienTai(), bay);

// ------------------------------------------------------------------ lời khen đã xem (màn ăn mừng chỉ hiện một lần)
const KHOA_DA_XEM = "aiig_tre_da_xem";
export function daXem(id: string) {
  try {
    if (Platform.OS !== "web") return daXemRam.has(id);
    return (JSON.parse(globalThis.localStorage?.getItem(KHOA_DA_XEM) ?? "[]") as string[]).includes(id);
  } catch { return false; }
}
const daXemRam = new Set<string>();
export function ghiDaXem(id: string) {
  daXemRam.add(id);
  if (Platform.OS !== "web") return;
  try {
    const ds = (JSON.parse(globalThis.localStorage?.getItem(KHOA_DA_XEM) ?? "[]") as string[]).filter((x) => x !== id).slice(-60);
    globalThis.localStorage?.setItem(KHOA_DA_XEM, JSON.stringify([...ds, id]));
  } catch { /* bỏ qua */ }
}
