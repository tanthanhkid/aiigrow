// M4b — NHỊP (heartbeat) + TUÂN THỦ (compliance) của máy Con. Cách tổ chức học từ Intune (compliance policy + «Mark device noncompliant»
// + hành động theo lịch), Workspace ONE (luật «Device Last Seen», «Compromised»), Jamf (nhóm thông minh theo lần kiểm kê cuối):
//   · agent gửi nhịp: còn sống, phiên bản, trạng thái khoá, giờ máy, tài khoản đang đăng nhập + nhóm quản trị, app quản lý còn bật không;
//   · máy chủ chấm «điểm tuân thủ» (100 − tổng điểm trừ của vấn đề đang có); dưới ngưỡng ⇒ KHOÁ giải trí (fail-closed);
//   · mất nhịp quá ngưỡng (ngung_chay_phut; điện thoại: mat_nhip_di_dong_phut) ⇒ «ngoài vòng kiểm soát» + cảnh báo Ba Mẹ MỘT lần / lần mất;
//   · Ba Mẹ mở khẩn cấp qua app (có hạn, ghi nhật ký). Không có «chế độ cục bộ»: mọi nới lỏng chỉ do Ba Mẹ duyệt qua máy chủ.
// Máy chưa từng gửi nhịp (agent M4 cũ chỉ dong-bo) ⇒ «chua_co_nhip»: không khoá (tương thích), Ba Mẹ thấy rõ trạng thái này.
import { quanTriTrongHieuLuc } from "./quan-tri-trong.ts";
import { dangChoCon } from "./bao-ve-may.ts";
import { coDemYeuCau, one, q, type Q, sanSang } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { dangKhoa, khoaDen, khoaMayHieuLuc, thamSo, type ThamSo } from "./cau-hinh.ts";
import { conMay, tomTatNoi } from "./may-nhieu-con.ts";
import { gioDiaPhuong } from "./gio.ts";
import { canhBao, ghiSuKien } from "./nhat-ky.ts";
import { chiTietBaoVe, conMoHet, moHetCuaMay, type May } from "./gia-dinh.ts";
import type { TrangThaiTuanThu, TuanThu, VanDeTuanThu } from "./chinh-sach.ts";
import { coCuaSoThemGio, coTacTu, laDiDong, nhomCuaSo, SQL_NHOM_CUA_SO } from "./chuyen-doi.ts";

import { cheDoBaMeChon, cheDoCua, cheDoMayBao, trangThaiGo } from "./lenh-may.ts";
import { banMayBao } from "./ban-agent.ts";
import { mayMatMang } from "./may-mat-mang.ts";
import { hienThiMay, type HienThiMay } from "./hien-thi-may.ts";
import { baoAppTat, baoNgoaiVong } from "./bao-mat-quan-ly.ts";
import { cauAppTat, lamDeHieu, thoiGian } from "./cau-de-hieu.ts";

let coBang = false;
/** Tạo lười bảng M4b (schema.ts › SCHEMA_M4B). Gọi NGOÀI tx (PGlite một kết nối). */
export async function bangM4b() {
  if (coBang) return;
  await sanSang();                       // bảng M4b tạo trong db.ts cùng lược đồ chung
  coBang = true;
}

export type NhipVao = {
  phienBan?: unknown; clientTime?: unknown; trangThaiKhoa?: unknown;
  taiKhoan?: { ten?: unknown; laAdmin?: unknown } | null;   // tài khoản đang đăng nhập
  taiKhoanAdmin?: unknown;                                  // mọi tài khoản trong nhóm quản trị cục bộ (Windows / macOS)
  appQuanLyBat?: unknown;                                   // app / dịch vụ quản lý còn bật
  thanhPhan?: unknown;                                      // { dichVu, khay, quyenQuanLy (Device Owner / FamilyControls) … }: false = tắt
  matKetNoiPhut?: unknown;                                  // agent đo: không tới được máy chủ bao lâu trước nhịp này
  nguon?: unknown;                                          // "bat" | "sap_tat" | "sap_ngu"
};

const TRU: Record<VanDeTuanThu["loai"], number> = { gio_sai: 40, app_tat: 50, admin_la: 40, khong_toi_may_chu: 30, ngoai_vong: 100 };

const chuanTen = (s: unknown) => String(s ?? "").trim().toLowerCase().slice(0, 80);

/** Chấm vấn đề từ một nhịp — hàm thuần. */
function danhGiaNhip(b: NhipVao, o: { now: Date; lechGioPhut: number; matKetNoiToiDaPhut: number; adminTinCay: string[]; nen: string }): VanDeTuanThu[] {
  const ra: VanDeTuanThu[] = [];
  const gm = b.clientTime !== undefined && b.clientTime !== null ? new Date(b.clientTime as string) : null;
  if (gm && Number.isFinite(gm.getTime())) {
    const lechGiay = Math.round((gm.getTime() - o.now.getTime()) / 1000);
    if (Math.abs(lechGiay) > o.lechGioPhut * 60)
      ra.push({ loai: "gio_sai", tru: TRU.gio_sai, chiTiet: { lechGiay }, cauBaMe: "Giờ trên máy lệch so với giờ thật",
        cauCon: "Giờ máy chưa đúng — giải trí tạm khoá tới khi giờ đúng lại" });
  }
  const tp = b.thanhPhan && typeof b.thanhPhan === "object" ? (b.thanhPhan as Record<string, unknown>) : {};
  const tat = Object.entries(tp).filter(([, v]) => v === false).map(([k]) => k.slice(0, 40));
  if (b.appQuanLyBat === false || tat.length)
    ra.push({ loai: "app_tat", tru: TRU.app_tat, chiTiet: { tat }, cauBaMe: cauAppTat(tat, o.nen),   // #1359: không lộ tên trường (quyenQuanLy, monitor…)
      cauCon: "AiiGrow trên máy đang bị tắt — giải trí tạm khoá, nhờ Ba Mẹ bật lại" });
  const tin = new Set(o.adminTinCay.map(chuanTen));
  const admins = new Set((Array.isArray(b.taiKhoanAdmin) ? b.taiKhoanAdmin : []).slice(0, 50).map(chuanTen).filter(Boolean));
  const dang = b.taiKhoan && typeof b.taiKhoan === "object" ? chuanTen(b.taiKhoan.ten) : "";
  if (dang && b.taiKhoan?.laAdmin === true) admins.add(dang);
  const la = [...admins].filter((a) => !tin.has(a)).sort();
  if (la.length)
    ra.push({ loai: "admin_la", tru: TRU.admin_la, chiTiet: { taiKhoan: la, dangDung: la.includes(dang) ? dang : null },
      cauBaMe: `Có tài khoản quản trị chưa được Ba Mẹ xác nhận: ${la.join(", ")}`,
      cauCon: "Máy có tài khoản quản trị lạ — giải trí tạm khoá tới khi Ba Mẹ kiểm tra" });
  const mk = Number(b.matKetNoiPhut);
  if (Number.isFinite(mk) && mk > o.matKetNoiToiDaPhut)
    ra.push({ loai: "khong_toi_may_chu", tru: TRU.khong_toi_may_chu, chiTiet: { matKetNoiPhut: Math.round(mk) },
      cauBaMe: `Máy không tới được máy chủ AiiGrow trong ${thoiGian(Math.round(mk))} (mạng bị chặn / VPN / proxy?)`,
      cauCon: "Máy không kết nối được AiiGrow — giải trí tạm khoá" });
  return ra;
}

/** Điểm + có khoá giải trí không — hàm thuần. Mở khẩn cấp còn hạn ⇒ không khoá vì tuân thủ (khoá ngay / giờ ngủ vẫn giữ). */
export function tongHop(vanDe: VanDeTuanThu[], nguong: number, moKhanCapDen: Date | null, now: Date, trangThai?: TrangThaiTuanThu): TuanThu {
  const diem = Math.max(0, 100 - vanDe.reduce((s, v) => s + v.tru, 0));
  const moKC = moKhanCapDen && moKhanCapDen > now ? moKhanCapDen : null;
  const tt: TrangThaiTuanThu = trangThai ?? (vanDe.length ? "lech_chuan" : "tuan_thu");
  const khongTT = tt === "ngoai_vong" || diem < nguong;
  return { trangThai: tt, diem, vanDe, khoaGiaiTri: khongTT && !moKC, moKhanCapDen: moKC ? moKC.toISOString() : null };
}

type DongTT = {
  device_id: string; family_id: string; nhip_cuoi: Date | null; phien_ban: string | null; nhip: Record<string, unknown>; van_de: VanDeTuanThu[];
  diem: number; tat_luc: Date | null; ngoai_vong_tu: Date | null; mo_khan_cap_den: Date | null; mo_khan_cap_nguoi: string | null;
  mo_khan_cap_ly_do: string | null; admin_tin_cay: string[];
};

const thamSoMay = async (may: Pick<May, "family_id" | "child_id">, t: Q = q): Promise<ThamSo> => {
  if (t === q && coDemYeuCau()) {   // đọc theo id: dùng chung bộ nhớ đệm yêu cầu với taoPolicy / dongBo
    const f = await one<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from families where id = $1`, [may.family_id]);
    const c = may.child_id ? await one<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from children where id = $1`, [may.child_id]) : undefined;
    return thamSo(f?.cau_hinh, c?.cau_hinh);
  }
  const r = (await t<{ f: Record<string, unknown>; c: Record<string, unknown> | null }>(
    `select f.cau_hinh as f, c.cau_hinh as c from families f left join children c on c.id = $2 where f.id = $1`, [may.family_id, may.child_id]))[0];
  return thamSo(r?.f, r?.c);
};

/** Ngưỡng mất nhịp (phút) theo nền tảng: máy tính ngung_chay_phut, điện thoại mat_nhip_di_dong_phut (nhịp thưa vì OS giới hạn chạy nền). */
/** #1359: iPhone/iPad có token APNs (bản app gửi được push im lặng) bị máy chủ đánh thức sau DANH_THUC_PHUT phút im (danh-thuc-ios.ts) — app còn
 *  sống thì trả nhịp trong vài giây. Im quá ngưỡng này (đã đánh thức mà không trả lời: app bị xoá, bị tắt hẳn, máy mất mạng) ⇒ «ngoài vòng»
 *  + báo Ba Mẹ ngay, không chờ mat_nhip_di_dong_phut (180 phút). Máy chưa có token (bản cũ) giữ ngưỡng cũ. */
export const NGUONG_IOS_DANH_THUC_PHUT = 15;
const nguongMatNhip = (may: Pick<May, "platform"> & { status?: May["status"] | null }, ts: ThamSo) =>
  may.platform === "ios" && typeof may.status?.ios?.tokenNen === "string" ? Math.min(NGUONG_IOS_DANH_THUC_PHUT, ts.mat_nhip_di_dong_phut)
    : laDiDong(may.platform) ? ts.mat_nhip_di_dong_phut : ts.ngung_chay_phut;

/** Trạng thái hiện tại của một máy (đọc, không ghi). */
function trangThaiMay(may: Pick<May, "platform" | "last_seen"> & { status?: May["status"] | null }, r: DongTT | undefined, ts: ThamSo, now: Date): TuanThu {
  // máy Windows/Mac chưa có nhịp tuân thủ (agent chỉ đồng bộ qua dong-bo ⇒ chỉ devices.last_seen) ⇒ đánh giá theo last_seen như
  // nhịp: còn trong ngưỡng ⇒ đang chạy, quá ngưỡng ⇒ ngoài vòng; chưa từng thấy ⇒ chua_co_nhip (không khoá)
  if (coTacTu(may.platform) && !r?.nhip_cuoi && !may.last_seen)
    return tongHop([], ts.tuan_thu_nguong, r?.mo_khan_cap_den ? new Date(r.mo_khan_cap_den) : null, now, "chua_co_nhip");
  if (!r) {
    if (!coTacTu(may.platform)) return { trangThai: "chua_co_nhip", diem: 100, vanDe: [], khoaGiaiTri: false, moKhanCapDen: null };
    r = { nhip_cuoi: null, van_de: [], tat_luc: null, mo_khan_cap_den: null } as unknown as DongTT;
  }
  const ls = may.last_seen ? new Date(may.last_seen) : r.nhip_cuoi ? new Date(r.nhip_cuoi) : null;
  const moKC = r.mo_khan_cap_den ? new Date(r.mo_khan_cap_den) : null;
  if (r.tat_luc && ls && ls.getTime() <= new Date(r.tat_luc).getTime() + 60_000) return tongHop([], ts.tuan_thu_nguong, moKC, now, "tat_may");
  if (!ls || now.getTime() - ls.getTime() > nguongMatNhip(may, ts) * 60_000) {
    const phut = ls ? Math.round((now.getTime() - ls.getTime()) / 60_000) : null;
    return tongHop([...deHieu(r.van_de ?? [], may.platform), { loai: "ngoai_vong", tru: TRU.ngoai_vong, chiTiet: { matNhipPhut: phut },
      cauBaMe: `Máy ${phut === null ? "đã lâu" : thoiGian(phut)} không báo về AiiGrow — có thể AiiGrow đã bị tắt, bị xoá hoặc máy mất mạng`,
      cauCon: "Máy mất liên lạc với AiiGrow — giải trí tạm khoá" }], ts.tuan_thu_nguong, moKC, now, "ngoai_vong");
  }
  return tongHop(deHieu(r.van_de ?? [], may.platform), ts.tuan_thu_nguong, moKC, now);
}

/** #1359: vấn đề đã lưu từ nhịp cũ còn câu kỹ thuật («bị tắt một phần (quyenQuanLy, monitor)») ⇒ câu dễ hiểu khi đọc. */
const deHieu = (ds: VanDeTuanThu[], nen: string) => ds.map((v) => (v.cauBaMe ? { ...v, cauBaMe: lamDeHieu(v.cauBaMe, nen) } : v));

const dongTT = (mayId: string, t: Q = q) => t<DongTT>(`select * from tuan_thu_may where device_id = $1`, [mayId]).then((r) => r[0]);

/** Hết hạn mở khẩn cấp ⇒ ghi nhật ký + xoá (khoá lại tự động vì tongHop không còn thấy hạn). */
async function donHetHan(r: DongTT | undefined, may: Pick<May, "id" | "family_id" | "child_id">, now: Date) {
  if (!r?.mo_khan_cap_den || new Date(r.mo_khan_cap_den) > now) return r;
  const xoa = await q(`update tuan_thu_may set mo_khan_cap_den = null, mo_khan_cap_nguoi = null, mo_khan_cap_ly_do = null
                       where device_id = $1 and mo_khan_cap_den = $2::timestamptz returning device_id`, [may.id, r.mo_khan_cap_den]);
  if (xoa.length) await ghiSuKien(may.family_id, "het_mo_khan_cap", { den: new Date(r.mo_khan_cap_den).toISOString() }, { con: may.child_id, may: may.id });
  return { ...r, mo_khan_cap_den: null, mo_khan_cap_nguoi: null, mo_khan_cap_ly_do: null };
}

/** Tuân thủ hiện tại của máy (dọn mở khẩn cấp hết hạn trước). */
export async function tuanThuMay(may: May, now = new Date()): Promise<TuanThu> {
  await bangM4b();
  const r = await donHetHan(await dongTT(may.id), may, now);
  return trangThaiMay(may, r, await thamSoMay(may), now);
}

/** Dùng ở /api/device trước phien/xet · phien/mo · phien/nhip: máy KHÔNG tuân thủ ⇒ không mở / dừng phiên giải trí. */
export async function khoaTuanThu(may: May, now = new Date()) {
  const tt = await tuanThuMay(may, now);
  return { khoa: tt.khoaGiaiTri, tuanThu: tt, cau: tt.vanDe[0]?.cauCon ?? "Máy đang chưa đúng quy tắc — giải trí tạm khoá, nhờ Ba Mẹ kiểm tra" };
}

// ---------------------------------------------------------------- nhận nhịp
type KetNhip = { tuanThu: TuanThu; trangThaiTruoc: TrangThaiTuanThu; troLai: boolean };

export async function nhanNhip(may: May, b: NhipVao, now = new Date()): Promise<KetNhip> {
  await bangM4b();
  const ts = await thamSoMay(may);
  const f = (await one<{ tz: string }>(`select tz from families where id = $1`, [may.family_id]))!;
  const cu = await donHetHan(await dongTT(may.id), may, now);
  const truoc = trangThaiMay(may, cu, ts, now);
  // iPhone/iPad: `matKetNoiPhut` = phút từ lần đồng bộ trước, mà iOS chỉ cho app chạy khi đang mở ⇒ đóng app vài phút không phải bị chặn mạng.
  // Máy im thật sự thì «ngoài vòng» (mat_nhip_di_dong_phut) lo.
  const vanDe = danhGiaNhip(b, { now, lechGioPhut: ts.lech_gio_phut, matKetNoiToiDaPhut: may.platform === "ios" ? Infinity : ts.ngung_chay_phut, adminTinCay: cu?.admin_tin_cay ?? [], nen: may.platform });
  const tt = tongHop(vanDe, ts.tuan_thu_nguong, cu?.mo_khan_cap_den ? new Date(cu.mo_khan_cap_den) : null, now);
  const nguon = String(b.nguon ?? "bat");
  const sach = {
    phienBan: String(b.phienBan ?? "").slice(0, 40) || null, trangThaiKhoa: String(b.trangThaiKhoa ?? "").slice(0, 40) || null,
    clientTime: b.clientTime ?? null, taiKhoan: b.taiKhoan && typeof b.taiKhoan === "object" ? { ten: chuanTen(b.taiKhoan.ten), laAdmin: b.taiKhoan.laAdmin === true } : null,
    appQuanLyBat: b.appQuanLyBat !== false, matKetNoiPhut: Number.isFinite(Number(b.matKetNoiPhut)) ? Number(b.matKetNoiPhut) : null, nguon,
  };
  await q(`insert into tuan_thu_may(device_id, family_id, nhip_cuoi, phien_ban, nhip, van_de, diem, tat_luc, updated_at)
           values ($1,$2,$3,$4,$5::text::jsonb,$6::text::jsonb,$7,$8,$3)
           on conflict (device_id) do update set nhip_cuoi = excluded.nhip_cuoi, phien_ban = excluded.phien_ban, nhip = excluded.nhip,
             van_de = excluded.van_de, diem = excluded.diem, tat_luc = excluded.tat_luc, ngoai_vong_tu = null, updated_at = excluded.updated_at`,
    [may.id, may.family_id, now, sach.phienBan, JSON.stringify(sach), JSON.stringify(vanDe), tt.diem, nguon === "sap_tat" || nguon === "sap_ngu" ? now : null]);
  await q(`update devices set last_seen = $2 where id = $1`, [may.id, now]);

  const o = { con: may.child_id, may: may.id };
  const troLai = truoc.trangThai === "ngoai_vong" && !!cu;
  if (troLai) {
    const ls = may.last_seen ? new Date(may.last_seen) : null;
    await ghiSuKien(may.family_id, "may_tro_lai", { vangPhut: ls ? Math.round((now.getTime() - ls.getTime()) / 60000) : null }, o);
  }
  // sự kiện khi vấn đề MỚI xuất hiện / hết; cảnh báo Ba Mẹ có khoá chống trùng (mỗi loại / máy / ngày)
  const cuLoai = new Set((cu?.van_de ?? []).map((v) => v.loai));
  const nay = gioDiaPhuong(now, f.tz).ngay;
  for (const v of vanDe) {
    if (!cuLoai.has(v.loai)) await ghiSuKien(may.family_id, "tuan_thu_lech", { loai: v.loai, tru: v.tru, diem: tt.diem, ...(v.chiTiet ?? {}) }, o);
    if (v.loai === "gio_sai")   // cùng khoá với dongBo (may-con.ts) ⇒ không báo đôi
      await canhBao(may.family_id, "lech_gio", "chu_y", `Có dấu hiệu đổi giờ hệ thống trên ${may.name}`, { ...o, khoa: `lech_gio:${nay}:${may.id}`, chiTiet: v.chiTiet });
    else {
      const noiDung = `${v.cauBaMe} — ${may.name}. Giải trí trên máy này đang khoá.`, khoa = `tuan_thu:${v.loai}:${may.id}:${nay}`;
      const chiTiet = { ...(v.chiTiet ?? {}), diem: tt.diem };
      const ghi = await canhBao(may.family_id, `tuan_thu_${v.loai}`, "nghiem_trong", noiDung, { ...o, khoa, chiTiet });
      // #1359 (test TF 115): vấn đề MỚI (nhịp trước còn bình thường) mà hôm nay máy đã có cảnh báo cùng loại (Ba Mẹ đã đọc / con bật rồi tắt lại)
      // ⇒ khoá theo ngày chặn ghi ⇒ «Cần Ba Mẹ để ý» trống. Ghi cảnh báo mới cho lần tắt này (khoá theo mốc nhịp — mỗi lần tắt một dòng, chưa đọc);
      // các nhịp sau cùng lần tắt vẫn đụng khoá ngày ⇒ không ghi thêm.
      if (!ghi && cu?.nhip_cuoi && !cuLoai.has(v.loai))
        await canhBao(may.family_id, `tuan_thu_${v.loai}`, "nghiem_trong", noiDung, { ...o, khoa: `${khoa}:${now.getTime()}`, chiTiet });
    }
    // #1359: AiiGrow vừa bị tắt (nhịp trước còn bình thường) ⇒ đẩy ngay về điện thoại Ba Mẹ. Nhịp đầu tiên của máy (đang ghép, chưa cấp quyền) không báo.
    if (v.loai === "app_tat" && cu?.nhip_cuoi && !cuLoai.has("app_tat"))
      await baoAppTat(may, Array.isArray(v.chiTiet?.tat) ? (v.chiTiet?.tat as unknown[]).map(String) : [], nay);
  }
  if (cu && cuLoai.size && !vanDe.length) await ghiSuKien(may.family_id, "tuan_thu_on", { diem: tt.diem }, o);
  await quetMatNhip(may.family_id, now);
  return { tuanThu: tt, trangThaiTruoc: truoc.trangThai, troLai };
}

// ---------------------------------------------------------------- quét mất nhịp (gọi khi có nhịp / Ba Mẹ mở màn tuân thủ / cron)
/** Máy im lặng quá ngưỡng (Windows: chỉ máy đã từng gửi nhịp — agent Windows không gửi nhịp riêng; nền khác giữ như cũ) quá ngưỡng (không báo tắt sạch) ⇒ «ngoài vòng» + cảnh báo MỘT lần cho mỗi lần mất nhịp. → id máy mới báo. */
export async function quetMatNhip(fam: string | null, now = new Date()) {
  await bangM4b();
  // #1359 (cron quét MỌI nhà mỗi 10 phút): chỉ lấy máy im ≥ 5 phút (ngưỡng nhỏ nhất của ngung_chay_phut) và CHƯA báo cho lần mất nhịp này
  // (ngoai_vong_tu = last_seen đã ghi lúc báo) ⇒ không đọc tham số + chèn cảnh báo lại cho mọi máy mỗi lượt. `dang_go`: Ba Mẹ đã ra lệnh gỡ ⇒ không đẩy.
  const ds = await q<May & { tt: DongTT; fam_tz: string; dang_go: boolean }>(
    `select d.*, to_jsonb(t) as tt, f.tz as fam_tz,
            exists (select 1 from lenh_may l where l.device_id = d.id and l.loai = 'go' and l.trang_thai = 'cho') as dang_go
     from devices d join tuan_thu_may t on t.device_id = d.id join families f on f.id = d.family_id
     where (t.nhip_cuoi is not null or d.platform not in ('windows', 'mac')) and ($1::text is null or d.family_id = $1)
       and (coalesce(d.last_seen, t.nhip_cuoi) is null or coalesce(d.last_seen, t.nhip_cuoi) < $2::timestamptz)
       and (t.ngoai_vong_tu is null or t.ngoai_vong_tu is distinct from date_trunc('milliseconds', d.last_seen))`,
    [fam, new Date(now.getTime() - 5 * 60_000)]);
  const moi: string[] = [];
  for (const d of ds) {
    const ts = await thamSoMay(d);
    const tt = trangThaiMay(d, { ...d.tt, mo_khan_cap_den: d.tt.mo_khan_cap_den ? new Date(d.tt.mo_khan_cap_den) : null }, ts, now);
    if (tt.trangThai !== "ngoai_vong") continue;
    const ls = d.last_seen ? new Date(d.last_seen) : null;
    const phut = ls ? Math.round((now.getTime() - ls.getTime()) / 60000) : null;
    const ghi = await canhBao(d.family_id, "may_ngoai_vong", "nghiem_trong",
      `${d.name} đã ${thoiGian(phut)} không báo về AiiGrow — AiiGrow có thể đã bị tắt hoặc bị xoá. Giải trí trên máy này khoá tới khi máy báo về lại.`,
      { con: d.child_id, may: d.id, khoa: `ngoai_vong:${d.id}:${ls ? ls.getTime() : 0}`, chiTiet: { matNhipPhut: phut } });
    if (ghi) {
      await q(`update tuan_thu_may set ngoai_vong_tu = $2 where device_id = $1`, [d.id, ls]);
      await ghiSuKien(d.family_id, "may_ngoai_vong", { matNhipPhut: phut }, { con: d.child_id, may: d.id });
      if (!d.dang_go) await baoNgoaiVong(d, phut, gioDiaPhuong(now, d.fam_tz).ngay);   // #1359: đẩy về điện thoại Ba Mẹ (app có thể đã bị xoá / tắt)
      moi.push(d.id);
    }
  }
  return moi;
}

// ---------------------------------------------------------------- phía Ba Mẹ
async function mayCua(fam: string, mayId: string) {
  const m = await one<May>(`select * from devices where id = $1 and family_id = $2`, [mayId, fam]);
  if (!m) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  return m;
}

/** #657: trạng thái hiển thị (hien-thi-may.ts) của MỘT máy từ dữ liệu thật — cho nơi không đi qua dsTuanThu (Hồ sơ Con, Cần Ba Mẹ để ý). `matMang` = tập máy mất mạng hôm nay. */
export async function hienThiCuaMay(m: May, matMang: Set<string>, now = new Date(), o: { moHet?: boolean } = {}): Promise<HienThiMay> {
  const [t, go] = await Promise.all([tuanThuMay(m, now), trangThaiGo(m, now)]);
  const bv = chiTietBaoVe(m, o);
  return hienThiMay({ trangThai: t.trangThai, baoVe: bv.muc, dangGo: !!go.dangGo, matMang: matMang.has(m.id), coThieu: bv.thieu.length > 0 });
}

/** Danh sách tuân thủ mọi máy của gia đình (quét mất nhịp trước). */
/** `nhe`: bỏ bước quét mất nhịp (ghi cảnh báo) — Trang chủ chỉ cần đọc chế độ + bảo vệ; màn Máy / nhịp máy vẫn quét như cũ. */
export async function dsTuanThu(fam: string, now = new Date(), o: { nhe?: boolean } = {}) {
  if (!o.nhe) await quetMatNhip(fam, now);
  const ds = await q<May>(`select * from devices where family_id = $1 order by created_at`, [fam]);
  const cfgCon = new Map((await q<{ id: string; c: Record<string, unknown> }>(`select id, cau_hinh as c from children where family_id = $1`, [fam])).map((x) => [x.id, x.c]));
  const noi = await tomTatNoi(fam, ds, now);
  const matMang = new Set((await mayMatMang(fam, now)).map((x) => x.mayId));
  const moHet = await conMoHet(fam);   // #1072: iPhone của Con «Mở hết» không cần chọn app
  return Promise.all(ds.map(async (m) => {
    const r = await dongTT(m.id);
    const tt = await tuanThuMay(m, now);
    // MỘT nguồn tính mức bảo vệ (gia-dinh.ts › chiTietBaoVe) cho cả Hồ sơ Con lẫn An toàn thiết bị — hai trang không còn báo ngược nhau (BUG-010)
    const bv = chiTietBaoVe(m, moHetCuaMay(m, moHet));
    const go = await trangThaiGo(m, now);
    // #657: MỘT trạng thái hiển thị + cờ «cần sửa» — mọi màn đọc từ đây
    const hienThi = hienThiMay({ trangThai: tt.trangThai, baoVe: bv.muc, dangGo: !!go.dangGo, matMang: matMang.has(m.id), coThieu: bv.thieu.length > 0 });
    return { id: m.id, hienThi, canSua: hienThi === "can_sua", matMang: matMang.has(m.id), ten: m.name, nen: m.platform, con: m.child_id, dungChung: m.dung_chung, baoVe: bv.muc, baoVeCau: bv.cau, baoVeThieu: bv.thieu,
      choCon: hienThi === "bao_ve" && bv.muc === "chua" && dangChoCon(m),   // #1413: «Đã cài, chờ con đăng nhập»
      lanCuoi: m.last_seen ? new Date(m.last_seen).toISOString() : null, phienBan: r?.phien_ban ?? banMayBao(m),
      adminTinCay: r?.admin_tin_cay ?? [], ...tt,
      coMaOffline: coMaOffline(m.platform),   // app Ba Mẹ hiện «Mã mở khi mất mạng» theo cờ này (máy chủ cũ không gửi ⇒ chỉ Windows)
      // hạn «đang mở» thật của máy Windows (mở khẩn cấp hoặc thêm giờ đã duyệt) — app hiện «Đang mở tới …» + «Khoá lại ngay»
      // Con đang bị khoá thì cửa sổ không có tác dụng (khoá thắng — agent-windows) ⇒ không báo «Đang mở tới …»
      moDen: coCuaSoThemGio(m.platform) && !(m.child_id && dangKhoa(cfgCon.get(m.child_id), now)) && !khoaMayHieuLuc(m, now) ? (await hanMoCuaMay(m, m.child_id, now))?.toISOString() ?? null : null,
      lenhCho: (await q<{ id: string; loai: string }>(`select id, loai from lenh_may where device_id = $1 and trang_thai = 'cho'`, [m.id])),
      // An toàn & gỡ cài đặt: chế độ agent (Ba Mẹ chọn từ xa) + trạng thái gỡ (đang chờ máy nhận lệnh / xoá hẳn được chưa)
      // cheDo: hiển thị (Ba Mẹ chọn, không thì máy báo; null = chưa biết) · cheDoMay: agent THẬT SỰ đang chạy · cheDoBaMeChon: null = chưa chọn
      cheDo: cheDoCua(m), cheDoMay: cheDoMayBao(m), cheDoBaMeChon: cheDoBaMeChon(m), ...go,
      // #267: khoá riêng máy này {khoa, den} (trước chỉ ở con/:id) · Con nối với máy · bé đang dùng · số Con · iPhone/iPad (một Con) · Ba Mẹ đang dùng tới
      khoaMay: { khoa: dangKhoa(m.khoa_may, now), den: khoaDen(m.khoa_may, now) },
      // #772: bé nào trên máy này đang bị khoá THEO BÉ (mọi máy của bé) — trang máy hiện «<bé> đang khoá tới …» + nút Mở khoá
      khoaBe: (noi.get(m.id)?.conDs ?? []).filter((c) => dangKhoa(cfgCon.get(c.id), now)).map((c) => ({ id: c.id, ten: c.ten, den: khoaDen(cfgCon.get(c.id), now) })),
      conDs: noi.get(m.id)?.conDs ?? [], dangDung: noi.get(m.id)?.dangDung ?? null, soCon: noi.get(m.id)?.soCon ?? 0, motCon: noi.get(m.id)?.motCon ?? false,
      baMeDungDen: m.ba_me_den && new Date(m.ba_me_den).getTime() > now.getTime() ? new Date(m.ba_me_den).toISOString() : null,
      // #861: tài khoản quản trị chưa có mật khẩu agent báo ([] = ổn / agent chưa báo / máy im quá 7 ngày) — trang máy hiện cảnh báo + cách đặt mật khẩu
      quanTriTrong: quanTriTrongHieuLuc(m, now) };
  }));
}

export async function chiTietTuanThu(fam: string, mayId: string, now = new Date()) {
  await mayCua(fam, mayId);
  const may = (await dsTuanThu(fam, now)).find((x) => x.id === mayId)!;
  // #772: khoá / mở khoá THEO BÉ (events.child_id, không có device_id) của bé đang gắn với máy này cũng nằm trong nhật ký máy
  const conIds = may.conDs.map((c) => c.id);
  const suKien = await q(`select loai, chi_tiet, nguoi, created_at from events where family_id = $1 and (
      (loai in ('khoa_ngay','mo_lai') and child_id = any($3::text[]) and device_id is null and coalesce(chi_tiet->>'hoanTac','') = '') or (device_id = $2 and
      loai in ('tuan_thu_lech','tuan_thu_on','may_ngoai_vong','may_tro_lai','mo_khan_cap','huy_mo_khan_cap','het_mo_khan_cap','tin_cay_admin','lenh_go','huy_lenh_go','hen_go','huy_hen_go','go_may','xem_ma_offline','may_mo_ma_offline','may_sai_ma_offline','may_het_ma_offline','may_dang_xuat_ma_offline','doi_che_do','doi_ten_may','may_chuyen_nha','doi_con_may','khoa_may','mo_khoa_may','quan_tri_trong_mat_khau','quan_tri_co_mat_khau'))
    ) order by created_at desc, seq desc limit 50`, [fam, mayId, conIds]);
  // #267 «Máy cả nhà · chi tiết»: từng Con đã gán (sao, phút hôm nay trên máy này, lần cuối, khoá theo Con) — đủ danh sách nhà ở GET may/:id/con
  const tungCon = (await conMay(fam, mayId, now)).ds.filter((c) => c.gan);
  return { ...may, tungCon, suKien };
}

/** Ba Mẹ mở khẩn cấp (có hạn, ghi nhật ký, báo các Ba Mẹ khác). Chỉ gỡ khoá do KHÔNG TUÂN THỦ; khoá ngay / giờ ngủ / điểm vẫn giữ. */
export async function moKhanCap(fam: string, mayId: string, b: { phut?: unknown; lyDo?: unknown }, nguoi: string, now = new Date()) {
  await bangM4b();
  const m = await mayCua(fam, mayId);
  const ts = await thamSoMay(m);
  const phut = Math.max(5, Math.min(ts.mo_khan_cap_toi_da_phut, Math.round(Number(b.phut) || 30)));
  const lyDo = String(b.lyDo ?? "").trim().slice(0, 200);
  const den = new Date(now.getTime() + phut * 60000);
  await q(`insert into tuan_thu_may(device_id, family_id, mo_khan_cap_den, mo_khan_cap_nguoi, mo_khan_cap_ly_do) values ($1,$2,$3,$4,$5)
           on conflict (device_id) do update set mo_khan_cap_den = excluded.mo_khan_cap_den, mo_khan_cap_nguoi = excluded.mo_khan_cap_nguoi,
           mo_khan_cap_ly_do = excluded.mo_khan_cap_ly_do`, [m.id, fam, den, nguoi, lyDo]);
  await ghiSuKien(fam, "mo_khan_cap", { phut, den: den.toISOString(), lyDo }, { con: m.child_id, may: m.id, nguoi });
  await canhBao(fam, "mo_khan_cap", "thong_tin", `Đã mở khẩn cấp ${m.name} trong ${phut} phút${lyDo ? ` — ${lyDo}` : ""}`,
    { con: m.child_id, may: m.id, khoa: `mo_khan_cap:${m.id}:${now.getTime()}` });
  return { den: den.toISOString(), phut };
}

/** Hạn «đang mở» của máy cho agent Windows = muộn nhất của (mở khẩn cấp của máy, cửa sổ «thêm giờ» của Con). null = không có cửa sổ mở.
 * Chỉ ĐỌC (không dọn hạn); hết hạn tự rơi ra ngoài vì so với `now`. */
export async function hanMoCuaMay(may: Pick<May, "id" | "platform">, con: string | null, now = new Date()): Promise<Date | null> {
  await bangM4b();
  const kc = (await dongTT(may.id))?.mo_khan_cap_den;
  // Chỉ cửa sổ duyệt cho lời xin từ máy CÙNG nhóm (chuyen-doi.ts › nhomCuaSo): xin trên iPhone không mở tự do PC Windows
  const gr = con ? (await one<{ d: Date | null }>(`select max(g.cua_so_den) as d from grants g
      where g.child_id = $1 and g.cua_so_den > $2 and ${SQL_NHOM_CUA_SO} = $3`, [con, now, nhomCuaSo(may.platform)]))?.d ?? null : null;
  const ds = [kc, gr].filter((x): x is Date => !!x).map((x) => new Date(x)).filter((x) => x.getTime() > now.getTime());
  return ds.length ? new Date(Math.max(...ds.map((x) => x.getTime()))) : null;
}

export async function huyMoKhanCap(fam: string, mayId: string, nguoi: string, now = new Date()) {
  await bangM4b();
  const m = await mayCua(fam, mayId);
  await q(`update tuan_thu_may set mo_khan_cap_den = null, mo_khan_cap_nguoi = null, mo_khan_cap_ly_do = null where device_id = $1`, [m.id]);
  // «Khoá lại ngay» trên máy Windows/Mac/iOS đóng luôn cửa sổ thêm giờ đã duyệt của Con cho nhóm máy này (hanMoCuaMay lấy cả hai)
  const dong = coCuaSoThemGio(m.platform) && m.child_id
    ? (await q(`update grants g set cua_so_den = $2
        where g.child_id = $1 and g.cua_so_den > $2 and ${SQL_NHOM_CUA_SO} = $3 returning g.id`, [m.child_id, now, nhomCuaSo(m.platform)])).length : 0;
  // …và đóng ngoại lệ đang mở của Con (05/11, lib/quy-gio.ts › ngoaiLeDangMo đọc grants.den — cả máy lẫn từng app)
  if (m.child_id) await q(`update grants set den = $2, cua_so_den = case when cua_so_den > $2 then $2 else cua_so_den end
                           where child_id = $1 and nguon = 'ngoai_le' and den > $2 and coalesce(nhom_cua_so, 'may_tinh') = $3`, [m.child_id, now, nhomCuaSo(m.platform)]);
  // …và huỷ «mở tạm» (yeu-cau.ts › dongY) để «Khoá ngay» của Ba Mẹ có hiệu lực lại ngay — không thì máy chỉ về luật thường tới hết mốc
  const huyMoTam = coCuaSoThemGio(m.platform) && m.child_id
    ? (await q(`update children set cau_hinh = cau_hinh - 'khoa_mo_tam_den' where id = $1 and cau_hinh->>'khoa_mo_tam_den' is not null returning id`, [m.child_id])).length > 0 : false;
  await ghiSuKien(fam, "huy_mo_khan_cap", { ...(dong ? { dongCuaSo: dong } : {}), ...(huyMoTam ? { huyMoTam: true } : {}) }, { con: m.child_id, may: m.id, nguoi });
}

/** Ba Mẹ xác nhận / bỏ xác nhận một tài khoản quản trị trên máy là của Ba Mẹ. */
export async function tinCayAdmin(fam: string, mayId: string, b: { ten?: unknown; tinCay?: unknown }, nguoi: string) {
  await bangM4b();
  const m = await mayCua(fam, mayId);
  const ten = chuanTen(b.ten);
  if (!ten) throw new LoiNghiepVu("thieu_ten", "Cho biết tên tài khoản quản trị");
  const r = await dongTT(m.id);
  const ds = new Set(r?.admin_tin_cay ?? []);
  if (b.tinCay === false) ds.delete(ten); else ds.add(ten);
  const moi = [...ds].sort().slice(0, 20);
  // gỡ vấn đề admin_la đang lưu nếu mọi tài khoản lạ giờ đã được xác nhận (nhịp kế tiếp chấm lại đầy đủ)
  const vanDe = (r?.van_de ?? []).filter((v) => v.loai !== "admin_la" || ((v.chiTiet?.taiKhoan as string[]) ?? []).some((x) => !ds.has(x)));
  await q(`insert into tuan_thu_may(device_id, family_id, admin_tin_cay, van_de) values ($1,$2,$3::text::jsonb,$4::text::jsonb)
           on conflict (device_id) do update set admin_tin_cay = excluded.admin_tin_cay, van_de = excluded.van_de`,
    [m.id, fam, JSON.stringify(moi), JSON.stringify(vanDe)]);
  await ghiSuKien(fam, "tin_cay_admin", { ten, tinCay: b.tinCay !== false }, { con: m.child_id, may: m.id, nguoi });
  return { adminTinCay: moi };
}

// ---------------------------------------------------------------- Mã mở offline (lib/ma-offline.ts): bí mật chung máy ↔ máy chủ
import { BUOC_GIAY, DUNG_SAI, maOfflinePhut, PHUT_MO, taoBiMatOffline, type PhutMo } from "./ma-offline.ts";

/** Nền nhận bí mật mã offline: máy có tác tử (Windows, Mac — qua dong-bo) + Android, iOS (qua nhịp, nhip-may.ts). */
export const coMaOffline = (nen: string | null | undefined) => coTacTu(nen) || nen === "android" || nen === "ios";   // iOS: agent-ios MaOffline (nhịp mang bí mật)

/** Lấy (hoặc tạo lần đầu) bí mật mã offline của một máy — dùng cả cho agent (theo deviceId) lẫn Ba Mẹ. */
export async function biMatOfflineMay(deviceId: string): Promise<string | null> {
  const r = await one<{ offline_secret: string | null }>(`select offline_secret from devices where id = $1`, [deviceId]);
  if (!r) return null;
  if (r.offline_secret) return r.offline_secret;
  const moi = taoBiMatOffline();
  // chỉ ghi nếu còn trống (tránh đè khi hai lần song song)
  const kq = await q<{ offline_secret: string }>(`update devices set offline_secret = $2 where id = $1 and offline_secret is null returning offline_secret`, [deviceId, moi]);
  if (kq[0]) return kq[0].offline_secret;
  // thua cuộc đua: lần thắng vừa ghi bí mật khác ⇒ đọc lại, KHÔNG trả bí mật của mình (kẻo máy chủ và agent lệch nhau).
  // Máy bị xoá chen giữa ⇒ null (không trả bí mật chưa lưu để rồi hiện mã agent không bao giờ nhận).
  const lai = await one<{ offline_secret: string | null }>(`select offline_secret from devices where id = $1`, [deviceId]);
  return lai ? lai.offline_secret ?? moi : null;
}

/** Ba Mẹ xem mã mở offline của một máy (có kiểm chủ quyền + ghi nhật ký). */
/** 06/11 (L19): `phutMo` = «Mở máy trong 15 / 30 / 60 phút» (mã mang sẵn số phút — lib/ma-offline.ts › maOfflinePhut); giá trị khác ⇒ 60.
 *  Trả thêm `maHien` («731 594»), `doiSauGiay` (tới lúc mã đổi bước), `matMang` (máy đang mất mạng theo lib/can-de-y.ts). */
export async function maOfflineChoMay(fam: string, mayId: string, nguoi: string, now = new Date(), phutMo: unknown = 60) {
  const m = await mayCua(fam, mayId);
  if (!coMaOffline(m.platform)) throw new LoiNghiepVu("sai_nen_tang", "Mã mở offline chỉ dùng cho máy có tác tử AiiGrow (Windows, Mac, Android, iPhone/iPad)", 400);
  const bm = await biMatOfflineMay(m.id);
  if (!bm) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  const phut: PhutMo = (PHUT_MO as readonly number[]).includes(Number(phutMo)) ? Number(phutMo) as PhutMo : 60;
  const ma = maOfflinePhut(bm, phut, now);
  const doiSauGiay = BUOC_GIAY - Math.floor((now.getTime() / 1000) % BUOC_GIAY);
  const conGiay = BUOC_GIAY * DUNG_SAI + doiSauGiay;
  // Nhật ký «xem mã»: một dòng mỗi (người, số phút, bước mã) — màn mã tải lại cùng mã (đổi 15/30/60 qua lại, quay lại màn) không ghi trùng
  const buoc = Math.floor(now.getTime() / 1000 / BUOC_GIAY);
  if (!(await one(`select 1 from events where family_id = $6 and device_id = $1 and loai = 'xem_ma_offline' and created_at > $2 and nguoi is not distinct from $3
      and chi_tiet->>'phut' = $4 and chi_tiet->>'buoc' = $5 limit 1`, [m.id, new Date(now.getTime() - 2 * BUOC_GIAY * 1000), nguoi, String(phut), String(buoc), fam])))
    await ghiSuKien(fam, "xem_ma_offline", { phut, buoc }, { con: m.child_id, may: m.id, nguoi });
  return { ma, maHien: `${ma.slice(0, 3)} ${ma.slice(3)}`, conGiay, doiSauGiay, hieuLucPhut: Math.round((BUOC_GIAY * (2 * DUNG_SAI + 1)) / 60),
    phutMo: phut, chonPhut: [15, 30, 60], may: { id: m.id, ten: m.name, nen: m.platform } };
}

/** Đường nhẹ cho màn «Mã mở máy» (them-s8nltlaa): chỉ sự kiện «máy đã mở bằng mã» (`may_mo_ma_offline`) máy chủ nhận SAU `sau`
 *  (ISO hoặc mili giây; thiếu/sai ⇒ 10 phút trước). Thay việc dò cả `may/:id/tuan-thu` mỗi 30 giây. → `{suKien: [{loai, chi_tiet, created_at}], bayGio}`
 *  — cùng dạng phần tử `suKien` của tuan-thu (app dùng chung hàm đọc). Không ghi gì. */
export async function moBangMaSau(fam: string, mayId: string, sau: string | null, now = new Date()) {
  const m = await mayCua(fam, mayId);
  const so = sau && /^\d+$/.test(sau) ? Number(sau) : sau ? Date.parse(sau) : Number.NaN;
  const tuSo = new Date(so);
  const tu = Number.isNaN(tuSo.getTime()) ? new Date(now.getTime() - 10 * 60_000) : tuSo;   // NaN / ngoài tầm Date ⇒ 10 phút trước
  const suKien = await q<{ loai: string; chi_tiet: Record<string, unknown>; created_at: Date }>(`select loai, chi_tiet, created_at from events
      where family_id = $1 and device_id = $2 and loai = 'may_mo_ma_offline' and created_at > $3 order by created_at desc, seq desc limit 20`, [fam, m.id, tu]);
  return { suKien, bayGio: now.toISOString() };
}
