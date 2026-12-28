// #1461 «Kế hoạch của con»: con tự lập kế hoạch 1 ngày / 1 tuần / 1 tháng, gửi Ba Mẹ duyệt. Hợp đồng: docs/API-KE-HOACH.md.
//   nhap → (con gửi) cho_duyet → (Ba Mẹ duyệt) da_duyet | (Ba Mẹ nhờ sửa) can_sua → (con gửi lại) cho_duyet
// Mỗi lần con gửi tăng `ban`; Ba Mẹ duyệt / nhờ sửa kèm số bản đang xem ⇒ khác bản mới nhất là 409 `da_sua_ban_moi`.
// «Đang làm» và «Hết hạn» không lưu: tính lúc đọc theo NGÀY của gia đình (trangThaiHien) nên cron trễ không làm sai.
// Khoá theo một thứ tự: dòng Con (khoaCon) → dòng kế hoạch — như nhiem-vu.ts (tasks.giao_cho cũng cần khoá dòng Con ⇒ ngược lại là deadlock).
// Duyệt ⇒ mỗi việc giữ lại một dòng `tasks` có `ke_hoach_id`; mọi danh sách nhiệm vụ thường lọc `ke_hoach_id is null`. Luật làm bài (ngày, số lần): luot-ke-hoach.ts (#1464).
import { after } from "next/server";
import { json } from "./api.ts";
import { newId, one, q, tx, type Q } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { tinhViec, type LuotViec } from "./luot-ke-hoach.ts";
import { congNgay, dauNgayUtc, dauTuan, gioDiaPhuong } from "./gio.ts";
import { khoaCon } from "./vi.ts";
import { ghiSuKien } from "./nhat-ky.ts";
import { guiPushChoBaMe } from "./push.ts";
import { quyenTuVai } from "./quyen.ts";
import { caiDatTb, quyetDinhDay } from "./thong-bao.ts";

type Loai = "ngay" | "tuan" | "thang";
type Cach = "anh" | "ghi_am" | "van_ban";
type TrangThaiLuu = "nhap" | "cho_duyet" | "can_sua" | "da_duyet";
/** Trạng thái app thấy: `da_duyet` = đã duyệt, chưa tới ngày · `dang_lam` = đã duyệt, đang trong khoảng. */
export type TrangThaiHien = TrangThaiLuu | "dang_lam" | "het_han";
type Khoang = { loai: Loai; tuNgay: string; denNgay: string };
type NoiDung = { ten: string; soLan: number; cach: Cach };
type ViecVao = NoiDung & { id: string | null };
type ViecBan = NoiDung & { id: string };
type Doi = { them: ViecBan[]; doi: { id: string; truoc: NoiDung; sau: NoiDung }[]; bo: ViecBan[]; khoang: { truoc: Khoang; sau: Khoang } | null };
type HangKh = { id: string; family_id: string; child_id: string; loai: Loai; tu_ngay: string; den_ngay: string; trang_thai: TrangThaiLuu; ban: number;
  loi_nhan: string | null; nguoi_xu_ly: string | null; xu_ly_luc: Date | null; gui_luc: Date | null; created_at: Date; chon_lai_tu: string | null };
type HangViec = { id: string; ke_hoach_id: string; ten: string; so_lan: number; cach: Cach; sao: number | null; ba_me_bo: boolean; can_sua: boolean; task_id: string | null };

const TEN_TOI_DA = 90;        // như tên nhiệm vụ (nhiem-vu.ts)
const SO_LAN_TOI_DA = 100;
const SAO_TOI_DA = 1000;      // như điểm nhiệm vụ
const VIEC_TOI_DA = 30;
const LOI_NHAN_TOI_DA = 500;
const XA_TOI_DA_NGAY = 366;
/** Kế hoạch chưa qua hạn (kể cả nháp) tối đa mỗi con — chặn gửi dồn. */
const KE_HOACH_TOI_DA = 50;
const CACH: Record<string, Cach> = { anh: "anh", ghi_am: "ghi_am", van_ban: "van_ban", ghi: "ghi_am", viet: "van_ban" };

function loiKem(ma: string, msg: string, them: Record<string, unknown>, status = 409) {
  const e = new LoiNghiepVu(ma, msg, status);
  e.them = them;
  return e;
}
const khongThay = () => new LoiNghiepVu("khong_thay", "Không thấy kế hoạch này", 404);

// ---------------------------------------------------------------- khoảng thời gian (thuần)

const laNgay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && congNgay(v, 0) === v;

/** Khoảng chứa `ngay`: đúng ngày đó · thứ Hai → Chủ Nhật · ngày đầu → ngày cuối tháng. */
export function khoangCua(loai: Loai, ngay: string): Khoang {
  if (loai === "tuan") { const tu = dauTuan(ngay); return { loai, tuNgay: tu, denNgay: congNgay(tu, 6) }; }
  if (loai === "thang") {
    const cuoi = new Date(Date.UTC(Number(ngay.slice(0, 4)), Number(ngay.slice(5, 7)), 0)).toISOString().slice(0, 10);
    return { loai, tuNgay: `${ngay.slice(0, 8)}01`, denNgay: cuoi };
  }
  return { loai, tuNgay: ngay, denNgay: ngay };
}

/** Các khoảng app cho con chọn nhanh, theo ngày của gia đình (app không tự tính bằng giờ máy). */
export function mocKeHoach(now: Date, tz: string) {
  const homNay = gioDiaPhuong(now, tz).ngay;
  const tuanNay = khoangCua("tuan", homNay), thangNay = khoangCua("thang", homNay);
  return { homNay, ngayMai: congNgay(homNay, 1), tuanNay, tuanToi: khoangCua("tuan", congNgay(tuanNay.denNgay, 1)),
    thangNay, thangToi: khoangCua("thang", congNgay(thangNay.denNgay, 1)) };
}

const ngayThang = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** «ngày 28/12» · «tuần 28/12–03/01» · «tháng 12/2026» */
export const tenKhoang = (k: Khoang) => (k.loai === "ngay" ? `ngày ${ngayThang(k.tuNgay)}`
  : k.loai === "tuan" ? `tuần ${ngayThang(k.tuNgay)}–${ngayThang(k.denNgay)}` : `tháng ${k.tuNgay.slice(5, 7)}/${k.tuNgay.slice(0, 4)}`);

/** Trạng thái theo ngày `homNay` của gia đình. Nháp không hết hạn (con chọn khoảng khác rồi gửi). */
export function trangThaiHien(kh: { trang_thai: TrangThaiLuu; tu_ngay: string; den_ngay: string }, homNay: string): TrangThaiHien {
  if (kh.trang_thai === "nhap") return "nhap";
  if (homNay > kh.den_ngay) return "het_han";
  return kh.trang_thai === "da_duyet" && homNay >= kh.tu_ngay ? "dang_lam" : kh.trang_thai;
}

const khoangKh = (kh: HangKh): Khoang => ({ loai: kh.loai, tuNgay: kh.tu_ngay, denNgay: kh.den_ngay });

// ---------------------------------------------------------------- đọc dữ liệu gửi lên

/** {loai, ngay} ⇒ khoảng; không gửi cả hai ⇒ null (giữ khoảng cũ). */
function docKhoang(b: Record<string, unknown>): Khoang | null {
  if (b.loai === undefined && b.ngay === undefined) return null;
  const loai = b.loai, ngay = b.ngay;
  if (loai !== "ngay" && loai !== "tuan" && loai !== "thang") throw new LoiNghiepVu("loai_sai", "Chọn kế hoạch 1 ngày, 1 tuần hoặc 1 tháng");
  if (!laNgay(ngay)) throw new LoiNghiepVu("ngay_sai", "Chọn ngày trên lịch nhé");
  return khoangCua(loai, ngay);
}

function kiemKhoang(k: Khoang, homNay: string) {
  if (k.denNgay < homNay) throw new LoiNghiepVu("khoang_da_qua", "Khoảng này đã qua rồi, con chọn ngày khác nhé");
  if (k.tuNgay > congNgay(homNay, XA_TOI_DA_NGAY)) throw new LoiNghiepVu("khoang_qua_xa", "Khoảng này còn xa quá, con chọn ngày gần hơn nhé");
}

function docViec(v: unknown): ViecVao[] {
  if (!Array.isArray(v)) throw new LoiNghiepVu("viec_sai", "Danh sách việc chưa đúng");
  if (v.length > VIEC_TOI_DA) throw new LoiNghiepVu("nhieu_viec", `Một kế hoạch tối đa ${VIEC_TOI_DA} việc`);
  const ra = v.map((x0): ViecVao => {
    const x = (x0 && typeof x0 === "object" ? x0 : {}) as Record<string, unknown>;
    const ten = typeof x.ten === "string" ? x.ten.trim() : "";
    if (!ten) throw new LoiNghiepVu("thieu_ten", "Con đặt tên cho việc nhé");
    if ([...ten].length > TEN_TOI_DA) throw new LoiNghiepVu("ten_dai", `Tên việc tối đa ${TEN_TOI_DA} ký tự`);
    const soLan = x.soLan;
    if (typeof soLan !== "number" || !Number.isInteger(soLan) || soLan < 1 || soLan > SO_LAN_TOI_DA)
      throw new LoiNghiepVu("so_lan_sai", `Số lần từ 1 tới ${SO_LAN_TOI_DA}`);
    const cach = Object.hasOwn(CACH, String(x.cach)) ? CACH[String(x.cach)] : null;
    if (!cach) throw new LoiNghiepVu("cach_sai", "Chọn một cách khoe: chụp hình, thu tiếng hoặc viết vài câu");
    return { id: typeof x.id === "string" && x.id ? x.id : null, ten, soLan, cach };
  });
  const ids = ra.flatMap((x) => (x.id ? [x.id] : []));
  if (new Set(ids).size !== ids.length) throw new LoiNghiepVu("viec_sai", "Danh sách việc bị trùng");
  return ra;
}

/** Số bản người gọi đang xem — bắt buộc, để không ghi đè / duyệt nhầm bản khác. */
function docBan(v: unknown): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) throw new LoiNghiepVu("thieu_ban", "Thiếu số bản đang xem, tải lại kế hoạch nhé");
  return v;
}

const noiDung = (x: NoiDung): NoiDung => ({ ten: x.ten, soLan: x.soLan, cach: x.cach });
const cungViec = (a: NoiDung, b: NoiDung) => a.ten === b.ten && a.soLan === b.soLan && a.cach === b.cach;
const cungKhoang = (a: Khoang, b: Khoang) => a.loai === b.loai && a.tuNgay === b.tuNgay && a.denNgay === b.denNgay;

/** Khác biệt giữa bản trước và bản mới: thêm / đổi / bỏ việc, đổi khoảng. Khớp việc theo `id`. Thuần. */
export function soBan(cu: ViecBan[], moi: ViecBan[], kCu: Khoang, kMoi: Khoang): Doi {
  const theoId = new Map(cu.map((x) => [x.id, x])), con = new Set(moi.map((x) => x.id));
  return {
    them: moi.filter((x) => !theoId.has(x.id)),
    doi: moi.flatMap((x) => { const t = theoId.get(x.id); return t && !cungViec(t, x) ? [{ id: x.id, truoc: noiDung(t), sau: noiDung(x) }] : []; }),
    bo: cu.filter((x) => !con.has(x.id)),
    khoang: cungKhoang(kCu, kMoi) ? null : { truoc: kCu, sau: kMoi },
  };
}

// ---------------------------------------------------------------- đọc / ghi hàng

const COT_KH = "id, family_id, child_id, loai, tu_ngay, den_ngay, trang_thai, ban, loi_nhan, nguoi_xu_ly, xu_ly_luc, gui_luc, created_at, chon_lai_tu";
const COT_VIEC = "id, ke_hoach_id, ten, so_lan, cach, sao, ba_me_bo, can_sua, task_id";

async function muiGio(t: Q, fam: string) {
  return (await t<{ tz: string }>(`select tz from families where id = $1`, [fam]))[0]?.tz ?? "Asia/Ho_Chi_Minh";
}
const viecCua = (t: Q, id: string) => t<HangViec>(`select ${COT_VIEC} from ke_hoach_viec where ke_hoach_id = $1 order by thu_tu, id`, [id]);
const thanhBan = (x: HangViec): ViecBan => ({ id: x.id, ten: x.ten, soLan: x.so_lan, cach: x.cach });

/** Kế hoạch của đúng Con này (Con nhà khác / bé khác ⇒ 404), đã khoá dòng Con rồi dòng kế hoạch. `kemDaXoa`: cả kế hoạch con đã xoá khỏi danh sách. */
async function khoaKhCuaCon(t: Q, con: string, id: string, kemDaXoa = false) {
  const fam = await khoaCon(t, con);
  const kh = (await t<HangKh>(`select ${COT_KH} from ke_hoach where id = $1 and child_id = $2 and family_id = $3 and ($4::boolean or an_luc is null) for update`, [id, con, fam, kemDaXoa]))[0];
  if (!kh) throw khongThay();
  return kh;
}

/** Gắn id cho việc mới; id lạ (không thuộc kế hoạch) ⇒ 400. */
function ganId(viec: ViecVao[], cu: HangViec[]): ViecBan[] {
  const co = new Set(cu.map((x) => x.id));
  return viec.map((v) => {
    if (v.id && !co.has(v.id)) throw new LoiNghiepVu("viec_sai", "Có việc không còn trong kế hoạch, con tải lại nhé");
    return { ...noiDung(v), id: v.id ?? newId() };
  });
}

/** Thay danh sách việc bằng `moi`; việc còn giữ bỏ dấu «cần sửa». */
async function ghiViec(t: Q, khId: string, cu: HangViec[], moi: ViecBan[]) {
  const giu = new Set(moi.map((x) => x.id)), co = new Set(cu.map((x) => x.id));
  const bo = cu.filter((x) => !giu.has(x.id)).map((x) => x.id);
  if (bo.length) await t(`delete from ke_hoach_viec where ke_hoach_id = $1 and id = any($2::text[])`, [khId, bo]);
  for (const [i, v] of moi.entries()) {
    if (co.has(v.id)) await t(`update ke_hoach_viec set ten = $3, so_lan = $4, cach = $5, thu_tu = $6, can_sua = false where id = $1 and ke_hoach_id = $2`,
      [v.id, khId, v.ten, v.soLan, v.cach, i]);
    else await t(`insert into ke_hoach_viec(id, ke_hoach_id, ten, so_lan, cach, thu_tu) values ($1,$2,$3,$4,$5,$6)`, [v.id, khId, v.ten, v.soLan, v.cach, i]);
  }
}

// ---------------------------------------------------------------- phía Con

/** Sau khi gửi thật (không phải bấm lại): dữ liệu để đẩy thông báo cho Ba Mẹ, ngoài giao dịch. */
type VuaGui = { fam: string; con: string; id: string; ban: number; khoang: string; soViec: number };
type KetQua = { id: string; vuaGui: VuaGui | null };

/** Con sửa nháp trong giao dịch `t` (đã khoá). Chưa gửi ⇒ không tăng bản, Ba Mẹ không thấy. */
async function ghiNhap(t: Q, kh: HangKh, b: Record<string, unknown>, homNay: string, now: Date) {
  const k = docKhoang(b);
  if (k) kiemKhoang(k, homNay);
  if (b.viec !== undefined) { const cu = await viecCua(t, kh.id); await ghiViec(t, kh.id, cu, ganId(docViec(b.viec), cu)); }
  const moi = k ?? khoangKh(kh);
  await t(`update ke_hoach set loai = $2, tu_ngay = $3, den_ngay = $4, updated_at = $5 where id = $1 and trang_thai = 'nhap'`, [kh.id, moi.loai, moi.tuNgay, moi.denNgay, now]);
}

/** Đúng nội dung và khoảng đang lưu (bỏ qua id: việc mới của lần gửi mất phản hồi chưa có id). */
const giongBan = (vao: NoiDung[], k: Khoang, cu: HangViec[], kCu: Khoang) =>
  cungKhoang(k, kCu) && vao.length === cu.length && vao.every((v, i) => cungViec(v, thanhBan(cu[i])));

/** Gửi (nháp) hoặc gửi lại (chờ duyệt / cần sửa) trong giao dịch `t`. Gửi lại đúng nội dung vừa gửi (bấm hai lần, mất phản hồi) ⇒ trả kế hoạch
 *  hiện có, không tăng bản, không báo lần hai. */
async function guiTrongTx(t: Q, kh: HangKh, b: Record<string, unknown>, homNay: string, now: Date): Promise<KetQua> {
  const ban = docBan(b.ban), cu = await viecCua(t, kh.id);
  const vao: ViecVao[] = b.viec === undefined ? cu.map(thanhBan) : docViec(b.viec);
  const kCu = khoangKh(kh), k = docKhoang(b) ?? kCu;
  const giong = giongBan(vao, k, cu, kCu);
  if (kh.trang_thai === "da_duyet") throw loiKem("da_duyet", "Ba Mẹ đã duyệt kế hoạch này rồi nên không sửa được nữa", { ban: kh.ban });
  if (kh.ban > 0 && ban === kh.ban - 1 && giong) return { id: kh.id, vuaGui: null };
  if (trangThaiHien(kh, homNay) === "het_han") throw new LoiNghiepVu("het_han", "Kế hoạch này đã hết hạn, con lập kế hoạch cho khoảng khác nhé", 409);
  if (ban !== kh.ban) throw loiKem("da_sua_ban_moi", "Kế hoạch vừa được sửa ở máy khác, con xem bản mới nhé", { ban: kh.ban });
  // #1463: nhờ sửa không tăng bản ⇒ `ban` khớp mà con chưa đọc lời nhắn; app báo trạng thái thấy lúc mở màn thì chặn, không ghi đè mất lời nhắn
  if (b.trangThai === "cho_duyet" && kh.trang_thai === "can_sua")
    throw loiKem("duoc_nho_sua", "Ba Mẹ vừa nhờ con sửa kế hoạch, con đọc lời nhắn rồi gửi lại nhé", { ban: kh.ban, trangThai: kh.trang_thai });
  kiemKhoang(k, homNay);
  if (!vao.length) throw new LoiNghiepVu("chua_co_viec", "Con thêm ít nhất một việc rồi gửi nhé");
  const moi = ganId(vao, cu), lanDau = kh.ban === 0;
  const doi = lanDau ? null : soBan(cu.map(thanhBan), moi, kCu, k);
  if (doi && (giong || !(doi.them.length || doi.doi.length || doi.bo.length || doi.khoang)))
    throw new LoiNghiepVu("chua_doi", "Con chưa đổi gì so với bản đã gửi", 409);
  const r = await t<{ ban: number }>(
    `update ke_hoach set loai = $3, tu_ngay = $4, den_ngay = $5, trang_thai = 'cho_duyet', ban = ban + 1, loi_nhan = null, nguoi_xu_ly = null, xu_ly_luc = null,
            gui_luc = $6, updated_at = $6 where id = $1 and ban = $2 and trang_thai in ('nhap', 'cho_duyet', 'can_sua') returning ban`,
    [kh.id, ban, k.loai, k.tuNgay, k.denNgay, now]);
  if (!r.length) throw loiKem("da_sua_ban_moi", "Kế hoạch vừa được sửa ở máy khác, con xem bản mới nhé", { ban: kh.ban });
  await ghiViec(t, kh.id, cu, moi);
  await t(`insert into ke_hoach_ban(ke_hoach_id, ban, viec, doi, luc) values ($1,$2,$3::text::jsonb,$4::text::jsonb,$5)`,
    [kh.id, r[0].ban, JSON.stringify(moi), doi ? JSON.stringify(doi) : null, now]);
  const khoang = tenKhoang(k);
  await ghiSuKien(kh.family_id, lanDau ? "gui_ke_hoach" : "gui_lai_ke_hoach", { ke_hoach: kh.id, khoang, so_viec: moi.length, ban: r[0].ban }, { con: kh.child_id }, t);
  return { id: kh.id, vuaGui: { fam: kh.family_id, con: kh.child_id, id: kh.id, ban: r[0].ban, khoang, soViec: moi.length } };
}

/** Kế hoạch cũ con chọn lại: của đúng bé này, chưa xoá, đã hết hạn. */
async function khChonLai(t: Q, con: string, id: string, homNay: string) {
  const kh = await khoaKhCuaCon(t, con, id), trangThai = trangThaiHien(kh, homNay);
  if (trangThai !== "het_han") throw loiKem("chua_het_han", "Kế hoạch hết hạn rồi mới chọn lại được nhé", { trangThai });
  return kh.id;
}

/** Con lập kế hoạch: lưu nháp, hoặc lưu và gửi luôn (`gui: true`). `khoa` (app sinh một lần cho mỗi kế hoạch) ⇒ gọi lại không ra kế hoạch thứ hai.
 *  `chonLaiTu` (#1464) = lập từ kế hoạch cũ đã hết hạn: không kèm `viec` thì chép tên, số lần, cách khoe của các việc được giữ; không chép sao, bản cũ giữ nguyên. */
export async function lapKeHoach(con: string, b: Record<string, unknown>, now = new Date()): Promise<KetQua> {
  const khoa = typeof b.khoa === "string" ? b.khoa.trim() : "";
  if (!khoa || khoa.length > 64) throw new LoiNghiepVu("thieu_khoa", "Thiếu mã của lần lập kế hoạch");
  return tx(async (t) => {
    const fam = await khoaCon(t, con), homNay = gioDiaPhuong(now, await muiGio(t, fam)).ngay;
    const theoKhoa = () => t<HangKh>(`select ${COT_KH} from ke_hoach where child_id = $1 and khoa_tao = $2 for update`, [con, khoa]);
    let kh = (await theoKhoa())[0];
    if (kh && kh.trang_thai !== "nhap") {
      // lần trước đã gửi mà app mất phản hồi: y nguyên ⇒ trả bản đang có; con đã sửa thêm ⇒ báo để app gửi tiếp qua /gui (không lặng lẽ bỏ phần sửa);
      // kèm `viec` có id để bản gửi tiếp khớp đúng việc cũ, Ba Mẹ không thấy «bỏ hết, thêm hết» (#1463)
      const cu = await viecCua(t, kh.id), kCu = khoangKh(kh);
      if (giongBan(b.viec === undefined ? cu.map(thanhBan) : docViec(b.viec), docKhoang(b) ?? kCu, cu, kCu)) return { id: kh.id, vuaGui: null };
      throw loiKem("da_gui", "Kế hoạch này đã gửi rồi, con gửi lại bản vừa sửa nhé", { id: kh.id, ban: kh.ban, trangThai: kh.trang_thai, viec: cu.map(thanhBan) });
    }
    if (!kh) {
      const k = docKhoang(b);
      if (!k) throw new LoiNghiepVu("loai_sai", "Chọn kế hoạch 1 ngày, 1 tuần hoặc 1 tháng");
      kiemKhoang(k, homNay);
      const dang = (await t<{ n: number }>(`select count(*)::int as n from ke_hoach where child_id = $1 and an_luc is null and den_ngay >= $2`, [con, homNay]))[0].n;
      if (dang >= KE_HOACH_TOI_DA) throw new LoiNghiepVu("nhieu_ke_hoach", "Con đang có nhiều kế hoạch quá, làm bớt rồi lập thêm nhé", 409);
      const tu = typeof b.chonLaiTu === "string" && b.chonLaiTu ? await khChonLai(t, con, b.chonLaiTu, homNay) : null;
      if (tu && b.viec === undefined) b = { ...b, viec: (await viecCua(t, tu)).filter((x) => !x.ba_me_bo).map((x) => noiDung(thanhBan(x))) };
      await t(`insert into ke_hoach(id, family_id, child_id, loai, tu_ngay, den_ngay, khoa_tao, created_at, updated_at, chon_lai_tu) values ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9)`,
        [newId(), fam, con, k.loai, k.tuNgay, k.denNgay, khoa, now, tu]);
      kh = (await theoKhoa())[0];
    }
    if (b.gui === true) return guiTrongTx(t, kh, { ...b, ban: 0 }, homNay, now);
    await ghiNhap(t, kh, b, homNay, now);
    return { id: kh.id, vuaGui: null };
  });
}

/** Con lưu tiếp bản nháp. Đã gửi rồi ⇒ sửa bằng `guiKeHoach` (mỗi lần sửa là một bản mới). */
export async function luuNhap(con: string, id: string, b: Record<string, unknown>, now = new Date()): Promise<KetQua> {
  return tx(async (t) => {
    const kh = await khoaKhCuaCon(t, con, id);
    if (kh.trang_thai === "da_duyet") throw loiKem("da_duyet", "Ba Mẹ đã duyệt kế hoạch này rồi nên không sửa được nữa", { ban: kh.ban });
    if (kh.trang_thai !== "nhap") throw loiKem("da_gui", "Kế hoạch đã gửi rồi, con sửa xong thì bấm gửi lại nhé",
      { id: kh.id, ban: kh.ban, trangThai: kh.trang_thai, viec: (await viecCua(t, kh.id)).map(thanhBan) });
    await ghiNhap(t, kh, b, gioDiaPhuong(now, await muiGio(t, kh.family_id)).ngay, now);
    return { id, vuaGui: null };
  });
}

/** Con xoá kế hoạch. Nháp: Ba Mẹ chưa từng thấy nên xoá hẳn. Đã hết hạn (#1464): chỉ ẩn khỏi danh sách của con — sao, bài đã gửi, báo cáo và
 *  màn của Ba Mẹ còn nguyên. Còn lại (chờ duyệt, sắp tới, đang làm) ⇒ 409. Xoá lại kế hoạch đã ẩn
 *  (bấm hai lần, mất phản hồi) ⇒ coi như xong. */
async function xoaKeHoach(con: string, id: string, now: Date) {
  await tx(async (t) => {
    const kh = await khoaKhCuaCon(t, con, id, true);
    if (kh.trang_thai === "nhap") { await t(`delete from ke_hoach where id = $1 and trang_thai = 'nhap'`, [id]); return; }
    const trangThai = trangThaiHien(kh, gioDiaPhuong(now, await muiGio(t, kh.family_id)).ngay);
    if (trangThai !== "het_han") throw kh.trang_thai === "da_duyet"
      ? loiKem("chua_het_han", "Kế hoạch chưa hết hạn nên chưa xoá được", { ban: kh.ban, trangThai })
      : loiKem("da_gui", "Kế hoạch đã gửi rồi nên không xoá được", { ban: kh.ban, trangThai });
    await t(`update ke_hoach set an_luc = $2 where id = $1 and an_luc is null`, [id, now]);
  });
}

export async function guiKeHoach(con: string, id: string, b: Record<string, unknown>, now = new Date()): Promise<KetQua> {
  return tx(async (t) => {
    const kh = await khoaKhCuaCon(t, con, id);
    return guiTrongTx(t, kh, b, gioDiaPhuong(now, await muiGio(t, kh.family_id)).ngay, now);
  });
}

/** Đẩy «con gửi kế hoạch» tới Ba Mẹ trong nhà (theo công tắc «Con nộp nhiệm vụ» của từng người). Không ném lỗi. → số máy nhận được. */
export async function dayBaMe(g: VuaGui): Promise<number> {
  try {
    const ten = (await one<{ ten: string }>(`select ten from children where id = $1`, [g.con]))?.ten ?? "Con";
    const tin = { title: g.ban === 1 ? `${ten} gửi kế hoạch ${g.khoang}` : `${ten} đã sửa kế hoạch ${g.khoang}`,
      body: g.ban === 1 ? `${g.soViec} việc, chờ Ba Mẹ duyệt` : "Ba Mẹ xem bản mới rồi duyệt nhé",
      // app đã phát chưa có màn kế hoạch và mở thẳng `den` ⇒ để màn Chờ duyệt (có dòng kế hoạch ở «Cần để ý»); app có màn đó mở theo `keHoach`
      data: { den: "/cho-duyet", loai: "ke_hoach", keHoach: g.id, con: g.con } };
    let n = 0;
    for (const p of await q<{ id: string; vai: string }>(`select id, vai from parents where family_id = $1`, [g.fam]))
      if (quyenTuVai(p.vai) === "ba_me" && quyetDinhDay("thong_tin", "nhiem_vu", await caiDatTb(p.id))) n += await guiPushChoBaMe(p.id, tin);
    return n;
  } catch (e) {
    console.error("[ke-hoach] đẩy thông báo lỗi:", e instanceof Error ? e.message : e);
    return 0;
  }
}

// ---------------------------------------------------------------- phía Ba Mẹ

/** Kế hoạch đang chờ duyệt, đúng bản Ba Mẹ xem; đã khoá dòng Con rồi dòng kế hoạch. Người lớn khác xử lý rồi ⇒ 409 `da_xu_ly`. */
async function khoaChoXuLy(t: Q, fam: string, id: string, ban: number, nguoi: string, now: Date) {
  const DK = `id = $1 and family_id = $2 and trang_thai <> 'nhap'`;
  const con = (await t<{ child_id: string }>(`select child_id from ke_hoach where ${DK}`, [id, fam]))[0]?.child_id;
  if (!con) throw khongThay();
  await khoaCon(t, con);
  const kh = (await t<HangKh>(`select ${COT_KH} from ke_hoach where ${DK} for update`, [id, fam]))[0];
  if (!kh) throw khongThay();
  if (kh.trang_thai !== "cho_duyet") {
    const ai = kh.nguoi_xu_ly ? (await t<{ ten: string }>(`select ten from parents where id = $1`, [kh.nguoi_xu_ly]))[0]?.ten : undefined;
    throw loiKem("da_xu_ly", `${ai ?? "Ba Mẹ"} đã ${kh.trang_thai === "da_duyet" ? "duyệt" : "nhờ con sửa"} kế hoạch này rồi`,
      { trangThai: kh.trang_thai, ban: kh.ban, nguoiXuLy: ai ?? null, laToi: kh.nguoi_xu_ly === nguoi });
  }
  const tz = await muiGio(t, fam);
  if (trangThaiHien(kh, gioDiaPhuong(now, tz).ngay) === "het_han") throw new LoiNghiepVu("het_han", "Kế hoạch này đã hết hạn nên không duyệt được nữa", 409);
  if (ban !== kh.ban) throw banMoi(kh.ban);
  return { kh, tz };
}
const banMoi = (ban: number) => loiKem("da_sua_ban_moi", "Con vừa sửa kế hoạch, Ba Mẹ xem bản mới rồi duyệt nhé", { ban });
/** Cập nhật có điều kiện (đang chờ + đúng bản) — lớp chặn cuối cho hai người bấm cùng lúc. */
async function xuLy(t: Q, kh: HangKh, sang: "da_duyet" | "can_sua", nguoi: string, loiNhan: string | null, now: Date) {
  const r = await t(`update ke_hoach set trang_thai = $3, nguoi_xu_ly = $4, xu_ly_luc = $5, loi_nhan = $6, updated_at = $5
                     where id = $1 and ban = $2 and trang_thai = 'cho_duyet' returning id`, [kh.id, kh.ban, sang, nguoi, now, loiNhan]);
  if (!r.length) throw banMoi(kh.ban);
}

/** Ba Mẹ duyệt {ban, viec: [{id, sao}], bo?: [id]}: mỗi việc hoặc có sao (cho MỖI lần làm) hoặc bị bỏ, còn ít nhất một việc. Chưa cộng sao. */
export async function duyetKeHoach(fam: string, id: string, nguoi: string, b: Record<string, unknown>, now = new Date()) {
  const ban = docBan(b.ban);
  await tx(async (t) => {
    const { kh, tz } = await khoaChoXuLy(t, fam, id, ban, nguoi, now);
    const cu = await viecCua(t, id), co = new Set(cu.map((x) => x.id));
    const sao = new Map<string, unknown>((Array.isArray(b.viec) ? b.viec : []).map((x: { id?: unknown; sao?: unknown } | null) => [String(x?.id ?? ""), x?.sao]));
    const bo = new Set((Array.isArray(b.bo) ? b.bo : []).map(String));
    if ([...sao.keys(), ...bo].some((x) => !co.has(x)) || [...bo].some((x) => sao.has(x))) throw new LoiNghiepVu("viec_sai", "Danh sách việc chưa đúng, Ba Mẹ tải lại nhé");
    const giu = cu.filter((x) => !bo.has(x.id));
    if (!giu.length) throw new LoiNghiepVu("con_it_nhat_mot", "Giữ lại ít nhất một việc nhé");
    const chon = giu.map((x) => {
      const n = sao.get(x.id);
      if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > SAO_TOI_DA) throw new LoiNghiepVu("sao_sai", `Chọn từ 1 tới ${SAO_TOI_DA} sao cho «${x.ten}»`);
      return { ...x, sao: n };
    });
    await xuLy(t, kh, "da_duyet", nguoi, null, now);
    const han = dauNgayUtc(congNgay(kh.den_ngay, 1), tz);      // hết ngày cuối
    for (const x of chon) {
      const task = newId();
      await t(`insert into tasks(id, family_id, ten, diem, bang_chung, giao_cho, han, ke_hoach_id) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [task, fam, x.ten, x.sao, x.cach, kh.child_id, han, id]);
      await t(`update ke_hoach_viec set sao = $2, task_id = $3 where id = $1`, [x.id, x.sao, task]);
    }
    if (bo.size) await t(`update ke_hoach_viec set ba_me_bo = true where ke_hoach_id = $1 and id = any($2::text[])`, [id, [...bo]]);
    await ghiSuKien(fam, "duyet_ke_hoach", { ke_hoach: id, khoang: tenKhoang(khoangKh(kh)), so_viec: chon.length, bo: cu.filter((x) => bo.has(x.id)).map((x) => x.ten),
      sao_toi_da: chon.reduce((s, x) => s + x.sao * x.so_lan, 0) }, { con: kh.child_id, nguoi }, t);
  });
}

/** Ba Mẹ nhờ con sửa {ban, viec: [id], loiNhan}: ít nhất một việc và phải có lời nhắn. */
export async function nhoSuaKeHoach(fam: string, id: string, nguoi: string, b: Record<string, unknown>, now = new Date()) {
  const ban = docBan(b.ban);
  const loiNhan = typeof b.loiNhan === "string" ? b.loiNhan.trim() : "";
  const chon = [...new Set((Array.isArray(b.viec) ? b.viec : []).map(String))];
  if (!chon.length) throw new LoiNghiepVu("chua_chon_viec", "Chọn ít nhất một việc cần sửa");
  if (!loiNhan) throw new LoiNghiepVu("thieu_loi_nhan", "Ghi điều Ba Mẹ muốn con sửa nhé");
  if ([...loiNhan].length > LOI_NHAN_TOI_DA) throw new LoiNghiepVu("loi_nhan_dai", `Lời nhắn tối đa ${LOI_NHAN_TOI_DA} ký tự`);
  await tx(async (t) => {
    const { kh } = await khoaChoXuLy(t, fam, id, ban, nguoi, now);
    const cu = await viecCua(t, id);
    const sua = cu.filter((x) => chon.includes(x.id));
    if (sua.length !== chon.length) throw new LoiNghiepVu("viec_sai", "Danh sách việc chưa đúng, Ba Mẹ tải lại nhé");
    await xuLy(t, kh, "can_sua", nguoi, loiNhan, now);
    await t(`update ke_hoach_viec set can_sua = (id = any($2::text[])) where ke_hoach_id = $1`, [id, chon]);
    await ghiSuKien(fam, "nho_sua_ke_hoach", { ke_hoach: id, khoang: tenKhoang(khoangKh(kh)), loi_nhan: loiNhan, viec: sua.map((x) => x.ten) }, { con: kh.child_id, nguoi }, t);
  });
}

// ---------------------------------------------------------------- đọc

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
const cachNgay = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

type HangDoc = HangKh & { ten_con: string; ten_nguoi: string | null };
const SQL_DOC = `select ${COT_KH.split(", ").map((c) => `k.${c}`).join(", ")}, c.ten as ten_con, p.ten as ten_nguoi
  from ke_hoach k join children c on c.id = k.child_id left join parents p on p.id = k.nguoi_xu_ly`;

/** Cùng luật với trangThaiHien; $5 = hôm nay theo gia đình. */
const SQL_TRANG_THAI = `(case when k.trang_thai = 'nhap' then 'nhap' when k.den_ngay < $5 then 'het_han'
  when k.trang_thai = 'da_duyet' and k.tu_ngay <= $5 then 'dang_lam' else k.trang_thai end)`;

async function raKeHoach(ds: HangDoc[], tz: string, now: Date) {
  if (!ds.length) return [];
  const ids = ds.map((x) => x.id), homNay = gioDiaPhuong(now, tz).ngay;
  const [viec, ban, luot] = await Promise.all([
    q<HangViec>(`select ${COT_VIEC} from ke_hoach_viec where ke_hoach_id = any($1::text[]) order by thu_tu, id`, [ids]),
    q<{ ke_hoach_id: string; doi: Doi | null }>(`select distinct on (ke_hoach_id) ke_hoach_id, doi from ke_hoach_ban where ke_hoach_id = any($1::text[]) order by ke_hoach_id, ban desc`, [ids]),
    // lọc cả child_id để dùng chỉ mục submissions_con_tt
    q<LuotViec>(`select s.id, s.task_id, s.trang_thai, s.diem, s.ly_do, s.loi_nhan, s.nop_luc, s.duyet_luc from submissions s join ke_hoach_viec v on v.task_id = s.task_id
      where s.child_id = any($2::text[]) and v.ke_hoach_id = any($1::text[]) and s.trang_thai <> 'dang_lam' order by s.created_at desc, s.id`, [ids, [...new Set(ds.map((x) => x.child_id))]])]);
  const luotCua = Map.groupBy(luot, (x) => x.task_id);
  const doiCua = new Map(ban.map((x) => [x.ke_hoach_id, x.doi]));
  return ds.map((k) => {
    const trangThai = trangThaiHien(k, homNay), daDuyet = k.trang_thai === "da_duyet";
    const doi = trangThai === "cho_duyet" ? doiCua.get(k.id) ?? null : null;
    const moi = new Set(doi?.them.map((x) => x.id)), sua = new Set(doi?.doi.map((x) => x.id));
    const lam = trangThai === "da_duyet" || trangThai === "dang_lam" || trangThai === "het_han" ? trangThai : null;
    const vs = viec.filter((x) => x.ke_hoach_id === k.id).map((x) => ({ ...x, so: tinhViec(x.so_lan, x.task_id ? luotCua.get(x.task_id) ?? [] : [], x.task_id ? lam : null) }));
    return {
      id: k.id, con: k.child_id, tenCon: k.ten_con, loai: k.loai, tuNgay: k.tu_ngay, denNgay: k.den_ngay, tenKhoang: tenKhoang(khoangKh(k)),
      batDauLuc: dauNgayUtc(k.tu_ngay, tz).toISOString(), han: dauNgayUtc(congNgay(k.den_ngay, 1), tz).toISOString(),
      trangThai, daDuyet, ban: k.ban, suaDuoc: trangThai === "nhap" || trangThai === "cho_duyet" || trangThai === "can_sua",
      batDauSau: Math.max(0, cachNgay(homNay, k.tu_ngay)), conNgay: Math.max(0, cachNgay(homNay, k.den_ngay) + 1),
      loiNhan: k.loi_nhan, nguoiXuLy: k.ten_nguoi, xuLyLuc: iso(k.xu_ly_luc), guiLuc: iso(k.gui_luc), taoLuc: iso(k.created_at), chonLaiTu: k.chon_lai_tu,
      viec: vs.map((x) => ({ id: x.id, ten: x.ten, soLan: x.so_lan, cach: x.cach, sao: x.sao, baMeBo: x.ba_me_bo, canSua: x.can_sua,
        nhan: moi.has(x.id) ? "moi" : sua.has(x.id) ? "doi" : null, taskId: x.task_id, ...x.so })),
      tongLan: vs.reduce((s, x) => s + (x.ba_me_bo ? 0 : x.so_lan), 0), daLam: vs.reduce((s, x) => s + x.so.daLam, 0), saoDuoc: vs.reduce((s, x) => s + x.so.saoDuoc, 0),
      saoToiDa: daDuyet ? vs.reduce((s, x) => s + (x.ba_me_bo ? 0 : (x.sao ?? 0) * x.so_lan), 0) : null,
      doi,
    };
  });
}

/** Danh sách mới lập trước (tối đa 200). `con` null = cả nhà; `baMe` ⇒ không trả nháp, có trả kế hoạch con đã xoá khỏi danh sách của con (#1464). */
export async function dsKeHoach(fam: string, o: { con?: string | null; baMe: boolean; trangThai?: string | null }, now = new Date()) {
  const tz = await muiGio(q, fam);
  // lọc trạng thái trong SQL, TRƯỚC limit (kế hoạch cũ đang chờ không bị 200 kế hoạch mới đẩy ra ngoài)
  const ds = await q<HangDoc>(`${SQL_DOC} where k.family_id = $1 and ($2::text is null or k.child_id = $2) and ($3::boolean or k.an_luc is null) and ($3 = false or k.trang_thai <> 'nhap')
    and ($4::text is null or ${SQL_TRANG_THAI} = $4)
    order by k.created_at desc, k.id limit 200`, [fam, o.con ?? null, o.baMe, o.trangThai || null, gioDiaPhuong(now, tz).ngay]);
  return raKeHoach(ds, tz, now);
}

/** Cho «Cần Ba Mẹ để ý» (can-de-y.ts): kế hoạch đang chờ Ba Mẹ duyệt, chưa qua hạn + Con đang «mở hết» (như gia-dinh.ts › conMoHet).
 *  Gộp MỘT câu trên bảng Con vì GET gia-dinh có trần số câu SQL (gia-dinh-dem-cau.test.ts). */
export async function conVaKeHoachCho(fam: string, tz: string, now: Date) {
  type Cho = { id: string; loai: Loai; tu_ngay: string; den_ngay: string; ban: number; gui_luc: string; so_viec: number };
  const con = await q<{ id: string; ten: string; mo_het: boolean; cho: Cho[] | null }>(
    `select c.id, c.ten, c.che_do_chan = 'mo_het' as mo_het,
            (select json_agg(json_build_object('id', k.id, 'loai', k.loai, 'tu_ngay', k.tu_ngay, 'den_ngay', k.den_ngay, 'ban', k.ban, 'gui_luc', k.gui_luc,
                      'so_viec', (select count(*)::int from ke_hoach_viec v where v.ke_hoach_id = k.id)))
               from ke_hoach k where k.child_id = c.id and k.trang_thai = 'cho_duyet' and k.den_ngay >= $2 and k.an_luc is null) as cho
       from children c where c.family_id = $1`, [fam, gioDiaPhuong(now, tz).ngay]);
  return { moHet: new Set(con.filter((c) => c.mo_het).map((c) => c.id)),
    keHoach: con.flatMap((c) => (c.cho ?? []).map((k) => ({ id: k.id, con: c.id, tenCon: c.ten, ban: k.ban, guiLuc: new Date(k.gui_luc), soViec: k.so_viec,
      khoang: tenKhoang({ loai: k.loai, tuNgay: k.tu_ngay, denNgay: k.den_ngay }) }))) };
}

/** Một kế hoạch + lịch sử các bản đã gửi. Không thuộc nhà / bé này (hoặc nháp, với Ba Mẹ) ⇒ 404. */
export async function chiTietKeHoach(fam: string, id: string, o: { con?: string | null; baMe: boolean }, now = new Date()) {
  const k = await one<HangDoc>(`${SQL_DOC} where k.id = $4 and k.family_id = $1 and ($2::text is null or k.child_id = $2) and ($3::boolean or k.an_luc is null) and ($3 = false or k.trang_thai <> 'nhap')`,
    [fam, o.con ?? null, o.baMe, id]);
  if (!k) throw khongThay();
  const [[kh], lichSu] = await Promise.all([raKeHoach([k], await muiGio(q, fam), now),
    q<{ ban: number; luc: Date; doi: Doi | null }>(`select ban, luc, doi from ke_hoach_ban where ke_hoach_id = $1 order by ban`, [id])]);
  return { ...kh, lichSu: lichSu.map((x) => ({ ban: x.ban, luc: iso(x.luc), doi: x.doi })) };
}

// ---------------------------------------------------------------- đường API

/** /api/kid/ke-hoach… và /api/device/hoc-vien/ke-hoach… (gọi từ api-sao.ts › xuLyConSao). */
export async function xuLyKeHoachCon(con: string, req: Request, p: string[], b: Record<string, unknown>, now = new Date()): Promise<Response | null> {
  const get = req.method === "GET", post = req.method === "POST";
  const nha = await one<{ family_id: string; tz: string }>(`select c.family_id, f.tz from children c join families f on f.id = c.family_id where c.id = $1`, [con]);
  if (!nha) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  const tra = async (r: KetQua) => {
    const g = r.vuaGui;
    if (g) try { after(() => dayBaMe(g)); } catch { void dayBaMe(g); }   // đẩy sau khi trả lời: APNs / FCM chậm không giữ nút Gửi; ngoài request Next (test) ⇒ chạy thẳng
    return json({ keHoach: await chiTietKeHoach(nha.family_id, r.id, { con, baMe: false }, now) });
  };
  if (p.length === 1 && get) return json({ moc: mocKeHoach(now, nha.tz), ds: await dsKeHoach(nha.family_id, { con, baMe: false, trangThai: new URL(req.url).searchParams.get("trangThai") }, now) });
  if (p.length === 1 && post) return tra(await lapKeHoach(con, b, now));
  if (p.length === 2 && get) return json({ keHoach: await chiTietKeHoach(nha.family_id, p[1], { con, baMe: false }, now) });
  if (p.length === 2 && post) return tra(await luuNhap(con, p[1], b, now));
  if (p.length === 3 && p[2] === "xoa" && post) { await xoaKeHoach(con, p[1], now); return json({ ok: true }); }
  if (p.length === 3 && p[2] === "gui" && post) return tra(await guiKeHoach(con, p[1], b, now));
  return null;
}

/** /api/m/ke-hoach… — POST chỉ quyền Ba Mẹ («Chỉ trông con» bị quyen.ts › trongGiupDuoc chặn trước, vì duyệt là đặt số sao như giao việc). */
export async function xuLyKeHoachM(bm: { id: string; family_id: string }, req: Request, p: string[], b: Record<string, unknown>, now = new Date()): Promise<Response | null> {
  if (p[0] !== "ke-hoach") return null;
  const get = req.method === "GET", post = req.method === "POST", fam = bm.family_id;
  if (p.length === 1 && get) {
    const sp = new URL(req.url).searchParams;
    return json({ ds: await dsKeHoach(fam, { con: sp.get("con") || null, baMe: true, trangThai: sp.get("trangThai") }, now) });
  }
  const chiTiet = async () => json({ keHoach: await chiTietKeHoach(fam, p[1], { baMe: true }, now) });
  if (p.length === 2 && get) return chiTiet();
  if (p.length === 3 && p[2] === "duyet" && post) { await duyetKeHoach(fam, p[1], bm.id, b, now); return chiTiet(); }
  if (p.length === 3 && p[2] === "nho-sua" && post) { await nhoSuaKeHoach(fam, p[1], bm.id, b, now); return chiTiet(); }
  return null;
}
