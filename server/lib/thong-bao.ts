// Thông báo trong app cho Ba Mẹ (FR-08.01): một dòng thời gian dựng từ nhật ký (events) + cảnh báo (alerts) của gia đình — không
// thêm chỗ ghi nào ở các mô-đun khác. Gộp thông minh: Con nộp nhiều nhiệm vụ liền nhau ⇒ một dòng «Ken vừa nộp 3 nhiệm vụ».
// Việc chính Ba/Mẹ đang xem tự làm thì không báo lại; việc Ba Mẹ KHÁC làm (duyệt, từ chối, mở khẩn cấp…) thì báo.
// Mỗi Ba Mẹ có thiết lập riêng: tắt từng nhóm (cảnh báo nghiêm trọng không tắt được). #1283: bỏ «Giờ yên lặng» — thông báo đẩy như thường ở mọi giờ.
// Push thật thẳng APNs / FCM (lib/push.ts › guiPushChoBaMe, #876 nối cho lời mời người nhà): `day` trên mỗi dòng là quyết định «có đẩy không» mà bộ gửi dùng chung sẽ dùng.
import { one, q } from "./db.ts";
import type { BaMe } from "./auth.ts";
import { bangTvTb, loiMoiChoToi, TEN_VAI } from "./thanh-vien.ts";
import { soVN } from "./so-sao.ts";
import { tenAppDep } from "./ten-app.ts";
import { laTienTrinhNenWindows } from "./luat-app.ts";
import { sqlMayCoBe } from "./hien-thi-may.ts";
import { lamDeHieu } from "./cau-de-hieu.ts";
import { giuaNgoacKep } from "./chuoi-tuyen-tinh.ts";
import { gioDiaPhuong } from "./gio.ts";

// canh_bao_no (15/11, #266): «<Tên> đã nợ quá 1.000 sao» — công tắc «Cảnh báo nợ» trong cài đặt thông báo (tắt ⇒ vẫn có dòng, không đẩy)
// xin_app (#970): lời con xin thêm app / web vào danh sách tách khỏi `yeu_cau` (giờ chỉ còn xin vay sao / lời xin khác) — công tắc riêng.
// Tài khoản cũ đã tắt `yeu_cau` trước khi tách: tắt luôn `xin_app` (công tắc cũ gộp cả hai) — xem `tachXinApp`.
// #1037: mo_tep = lời con xin mở tệp trên máy (#1018, trước nằm trong `yeu_cau`); mat_mang = máy của con mất mạng / im lâu (cảnh báo may_ngoai_vong,
// offline_lau). Hai nhóm mới mặc định bật; tắt `mat_mang` ⇒ không đẩy cả khi cảnh báo mức nghiêm trọng (vẫn có dòng ở Thông báo).
export const NHOM_TB = ["nhiem_vu", "yeu_cau", "xin_app", "mo_tep", "qua", "thanh_tich", "ba_me_khac", "canh_bao", "canh_bao_no", "mat_mang", "gia_dinh"] as const;
type NhomTb = (typeof NHOM_TB)[number];
export const TEN_NHOM_TB: Record<NhomTb, string> = {
  nhiem_vu: "Con nộp nhiệm vụ", yeu_cau: "Con xin vay sao", xin_app: "Con xin thêm app / web", mo_tep: "Con xin mở tệp trên máy", qua: "Đổi quà, phiếu quà", thanh_tich: "Huy hiệu, AiiRob",
  ba_me_khac: "Việc Ba Mẹ khác làm", canh_bao: "Cảnh báo", canh_bao_no: "Cảnh báo nợ", mat_mang: "Máy mất mạng", gia_dinh: "Thành viên gia đình",
};
const LOAI_MAT_MANG = ["may_ngoai_vong", "offline_lau"];   // #1037: cảnh báo máy mất mạng / im lâu ⇒ nhóm `mat_mang`
const GOP_PHUT = 60;          // nộp nhiệm vụ cách nhau ≤ 60 phút ⇒ gộp một dòng
const NGAY_GIU = 14;          // dòng thời gian lấy 14 ngày gần nhất

type MucTb = "thong_tin" | "chu_y" | "nghiem_trong";
type ThongBao = {
  id: string; nhom: NhomTb; muc: MucTb; tieu: string; phu: string; luc: string; con: string | null; den: string; so: number;
  moi: boolean; day: boolean; imLang: boolean; may?: string | null;   // #1037: máy của cảnh báo (app gom dòng mất mạng theo máy)
  /** #1461: id kế hoạch của dòng — app có màn kế hoạch mở theo trường này */ keHoach?: string;
};
// `tat` = đúng như đã lưu (app cũ đọc / ghi lại nguyên); `tatHieuLuc` (#970) = nhóm thực sự tắt khi quyết định đẩy (có thể thêm `xin_app`, xem tachXinApp)
type CaiDatTb = { tat: NhomTb[]; tatHieuLuc?: NhomTb[] };
// #1283: bỏ «Giờ yên lặng». App cũ (bản đã phát) vẫn đọc `yenLang.tu/den` khi mở màn cài đặt ⇒ máy chủ trả hằng số «đang tắt» cho khỏi vỡ;
// `yenLang` app cũ gửi lên bị bỏ qua (không lỗi, không lưu). Cột ba_me_tb.yen_lang giờ chỉ còn giữ cờ tachXinApp / tachMoTep.
export const YEN_LANG_CU = { bat: false, tu: "22:00", den: "06:30" } as const;

const LOAI_SU_KIEN = ["nop_nhiem_vu", "gui_yeu_cau", "doi_qua", "dung_voucher", "nap_quy", "huy_hieu", "tu_duyet_nhiem_vu",
  "duyet_nhiem_vu", "tu_choi_nhiem_vu", "can_bo_sung", "dong_y_yeu_cau", "tu_choi_yeu_cau", "xac_nhan_qua", "huy_qua",
  "bat_dau_nhiem_vu", "phan_hoi_con", "mo_khan_cap", "lenh_go", "thanh_vien_vao", "doi_vai", "moi_ra", "loi_khen", "dong_bang_chuoi", "cho_vay", "bo_qua_yeu_cau", "tang_sao",
  "gui_ke_hoach", "gui_lai_ke_hoach", "duyet_ke_hoach", "nho_sua_ke_hoach"];   // #1461: đẩy tới máy Ba Mẹ ở ke-hoach.ts › dayBaMe

export async function caiDatTb(parent: string): Promise<CaiDatTb & { docDen: Date | null; daTach: boolean; daTachMoTep: boolean }> {
  await bangTvTb();
  const r = await one<{ doc_den: Date | null; yen_lang: Record<string, unknown> | null; tat: string[] }>(
    `select doc_den, yen_lang, tat from ba_me_tb where parent_id = $1`, [parent]);
  const y = r?.yen_lang ?? {};
  return {
    docDen: r?.doc_den ?? null,
    tat: tachXinApp(r?.tat ?? [], true),
    tatHieuLuc: tachMoTep(tachXinApp(r?.tat ?? [], y.tachXinApp === true), y.tachMoTep === true),
    daTach: y.tachXinApp === true,
    daTachMoTep: y.tachMoTep === true,
  };
}

/** #970: danh sách nhóm tắt đã lọc; bản ghi lưu TRƯỚC khi tách `xin_app` (chưa có cờ `tachXinApp`) mà tắt `yeu_cau` ⇒ coi như tắt cả `xin_app`.
 *  Chỉ áp vào `tatHieuLuc`, KHÔNG trả trong `tat`: app cũ (một công tắc gộp) bật lại `yeu_cau` ⇒ ghi `tat` không có `yeu_cau` ⇒ cả hai cùng bật lại. Thuần, test được. */
export function tachXinApp(tat: readonly string[], daTach: boolean): NhomTb[] {
  const ds = tat.filter((x): x is NhomTb => (NHOM_TB as readonly string[]).includes(x));
  return !daTach && ds.includes("yeu_cau") && !ds.includes("xin_app") ? [...ds, "xin_app"] : ds;
}

/** #1037: lời xin mở tệp trước nằm trong `yeu_cau` ⇒ bản ghi lưu TRƯỚC khi tách `mo_tep` (chưa có cờ `tachMoTep`) mà tắt `yeu_cau` ⇒ coi như tắt cả `mo_tep`
 *  (cùng cách `tachXinApp`; chỉ áp vào `tatHieuLuc`). Thuần, test được. */
export function tachMoTep(tat: NhomTb[], daTach: boolean): NhomTb[] {
  return !daTach && tat.includes("yeu_cau") && !tat.includes("mo_tep") ? [...tat, "mo_tep"] : tat;
}

// #970: app mới gửi `daTach: true` (có công tắc riêng `xin_app`). Không có dấu = app cũ: công tắc gộp quyết cả hai nhóm (`yeu_cau` tắt ⇔ `xin_app` tắt),
// và không đặt cờ đã tách — app cũ lưu cài đặt khác không làm bật / tắt ngầm `xin_app`.
// #1283: `yenLang` (app cũ) không còn đọc — bỏ qua, không lỗi.
export async function luuCaiDatTb(parent: string, b: { tat?: unknown; daTach?: unknown; tachMoTep?: unknown }) {
  const cu = await caiDatTb(parent);
  const moi = b.daTach === true;
  let tat = b.tat === undefined ? cu.tatHieuLuc ?? cu.tat : (Array.isArray(b.tat) ? b.tat : []).map(String).filter((x): x is NhomTb => (NHOM_TB as readonly string[]).includes(x));
  if (b.tat !== undefined && !moi) tat = [...tat.filter((x) => x !== "xin_app"), ...(tat.includes("yeu_cau") ? ["xin_app" as const] : [])];
  await q(`insert into ba_me_tb(parent_id, yen_lang, tat) values ($1, $2::text::jsonb, $3::text::jsonb)
           on conflict (parent_id) do update set yen_lang = excluded.yen_lang, tat = excluded.tat, updated_at = now()`,
    [parent, JSON.stringify({ ...(moi || cu.daTach ? { tachXinApp: true } : {}), ...(b.tachMoTep === true || cu.daTachMoTep ? { tachMoTep: true } : {}) }),
      JSON.stringify([...new Set(tat)])]);   // #1037: cờ app có công tắc riêng `mo_tep`   // cờ: app mới đã lưu sau khi tách `xin_app`
  return { yenLang: YEN_LANG_CU, tat: [...new Set(tat)] };
}

/** Đánh dấu đọc đến mốc `den` (kiểu cũ: mọi thông báo có lúc ≤ den là đã đọc). App đã phát gọi khi mở màn Thông báo. */
export async function danhDauDoc(parent: string, den = new Date()) {
  await bangTvTb();
  await q(`insert into ba_me_tb(parent_id, doc_den) values ($1, $2::timestamptz)
           on conflict (parent_id) do update set doc_den = greatest(coalesce(ba_me_tb.doc_den, $2::timestamptz), $2::timestamptz), updated_at = now()`,
    [parent, den.toISOString()]);
}

// #1281: đã đọc / chưa đọc TỪNG thông báo, riêng từng Ba Mẹ (bảng tb_da_doc — schema SCHEMA_TV_TB): một dòng (parent_id, tb_id, luc = lúc bấm đọc).
// Một thông báo là đã đọc khi: lúc của nó ≤ ba_me_tb.doc_den («Đánh dấu đã đọc hết» / app cũ mở màn) HOẶC ≤ lúc Ba Mẹ bấm đọc đúng id đó.
// So theo lúc (không chỉ theo id) vì vài mục «Cần Ba Mẹ để ý» giữ nguyên id khi có cái mới (app_moi:<máy> thêm app ⇒ lúc mới ⇒ chưa đọc lại).
// Riêng «chua_bao_ve:<máy>»: lúc = lần cuối máy đồng bộ (đổi liên tục) ⇒ chỉ xét id đã đọc hay chưa.
const DOC_THEO_ID = (x: { id: string }) => x.id.startsWith("chua_bao_ve:");
const NGAY_GIU_DOC = 30;   // dòng đã đọc giữ 30 ngày (thông báo chỉ lấy 14 ngày)

type DaDoc = { docDen: number; theoId: Map<string, number> };

/** Trạng thái đọc của một Ba Mẹ (mốc đọc hết + từng id đã bấm). */
export async function docDaDoc(parent: string): Promise<DaDoc> {
  await bangTvTb();
  const [cd, rows] = await Promise.all([one<{ doc_den: Date | null }>(`select doc_den from ba_me_tb where parent_id = $1`, [parent]),
    q<{ tb_id: string; luc: Date }>(`select tb_id, luc from tb_da_doc where parent_id = $1`, [parent])]);
  return { docDen: cd?.doc_den ? new Date(cd.doc_den).getTime() : 0, theoId: new Map(rows.map((r) => [r.tb_id, new Date(r.luc).getTime()])) };
}

/** Thông báo `x` đã đọc chưa (thuần, test được). */
export function daDocTb(x: { id: string; luc: string }, dd: DaDoc): boolean {
  const r = dd.theoId.get(x.id);
  if (DOC_THEO_ID(x)) return r !== undefined;
  const t = Date.parse(x.luc);
  if (!Number.isFinite(t)) return r !== undefined;
  return dd.docDen >= t || (r !== undefined && r >= t);
}

/** Bấm một thông báo ⇒ đã đọc (chỉ của Ba Mẹ này). `id` là id dòng máy chủ trả (e:… / a:… / m:… / con_xin:… …). */
export async function danhDauDocMot(parent: string, id: string, now = new Date(), kem: readonly string[] = []) {
  await bangTvTb();
  const ds = [...new Set([id, ...kem])].slice(0, 500);
  await q(`insert into tb_da_doc(parent_id, tb_id, luc) select $1, x, $3::timestamptz from unnest($2::text[]) as x
           on conflict (parent_id, tb_id) do update set luc = greatest(tb_da_doc.luc, excluded.luc)`, [parent, ds, now.toISOString()]);
  await q(`delete from tb_da_doc where parent_id = $1 and luc < $2::timestamptz`, [parent, new Date(now.getTime() - NGAY_GIU_DOC * 86_400_000).toISOString()]);
}

/** «Đánh dấu đã đọc hết»: mốc đọc = bây giờ + ghi từng id đang có (`ids` — để mục chỉ xét theo id cũng thành đã đọc). */
export async function danhDauDocHet(parent: string, ids: readonly string[], now = new Date()) {
  await danhDauDoc(parent, now);
  const ds = [...new Set(ids)].slice(0, 500);
  if (ds.length) await q(`insert into tb_da_doc(parent_id, tb_id, luc) select $1, x, $3::timestamptz from unnest($2::text[]) as x
           on conflict (parent_id, tb_id) do update set luc = greatest(tb_da_doc.luc, excluded.luc)`, [parent, ds, now.toISOString()]);
  await q(`delete from tb_da_doc where parent_id = $1 and luc < $2::timestamptz`, [parent, new Date(now.getTime() - NGAY_GIU_DOC * 86_400_000).toISOString()]);
}

/** Dòng «Để biết» trùng một mục «Cần Ba Mẹ để ý» đang có (cùng loại, cùng Con / cùng máy) ⇒ không hiện lại, không đếm (cùng luật app — thong-bao/index.tsx).
 *  Cùng id ⇒ luôn gom; còn lại chỉ gom dòng chưa đọc: dòng đã đọc (lời xin cũ đã trả lời…) vẫn ở «Để biết». Thuần, test được. */
const LOAI_GOM: Partial<Record<NhomTb, string>> = { yeu_cau: "con_xin", xin_app: "con_xin", mo_tep: "con_xin", mat_mang: "mat_mang", nhiem_vu: "nop_bai", canh_bao: "canh_bao", canh_bao_no: "canh_bao" };
export function daGomVaoCanDeY(x: { id: string; nhom: string; moi: boolean; con: string | null; may?: string | null; den: string; tieu: string; keHoach?: string },
  gom: readonly { id: string; loai: string; con: string | null; may?: string; tieu: string; keHoach?: string }[]): boolean {
  if (gom.some((g) => g.id === x.id)) return true;   // cùng một cảnh báo (a:<id>) ở cả hai nơi ⇒ luôn chỉ một dòng, kể cả khi đã đọc
  // #1461: dòng kế hoạch chỉ gom vào mục của ĐÚNG kế hoạch đó (không theo nhóm `nhiem_vu` ⇒ không bị bài nộp cùng bé che); «Ba / Mẹ kia đã duyệt, nhờ sửa» không gom
  if (x.keHoach) return x.nhom === "nhiem_vu" && gom.some((g) => g.keHoach === x.keHoach);
  if (!x.moi) return false;
  const l = LOAI_GOM[x.nhom as NhomTb];
  if (l && gom.some((g) => g.loai === l && (x.nhom === "mat_mang" && x.may ? g.may === x.may : !x.con || g.con === x.con))) return true;
  return x.nhom === "qua" && !!x.con && x.den === "/diem-qua" && gom.some((g) => g.loai === "qua" && g.con === x.con && g.tieu === x.tieu);
}

/** Bấm đọc một mục «Cần Ba Mẹ để ý» `id` ⇒ id các dòng thời gian CHƯA ĐỌC đang gom vào đúng mục đó (`kem` của danhDauDocMot). Không ghi kèm thì
 *  xử lý xong mục (mục rời «Cần Ba Mẹ để ý») dòng gom hiện lại ở «Để biết» thành chưa đọc ⇒ chuông tăng sau khi Ba Mẹ đã đọc. Thuần, test được. */
export function idGomVao<G extends { id: string; loai: string; con: string | null; may?: string; tieu: string; keHoach?: string }>(id: string, can: readonly G[],
  ds: readonly { id: string; nhom: string; moi: boolean; con: string | null; may?: string | null; den: string; tieu: string; keHoach?: string }[]): string[] {
  const g = can.find((x) => x.id === id);
  return g ? ds.filter((x) => x.moi && x.id !== id && daGomVaoCanDeY(x, [g])).map((x) => x.id) : [];
}

/** GET thong-bao đầy đủ (#1281): dòng thời gian + «Cần Ba Mẹ để ý», mỗi dòng có `daDoc`; dòng «Để biết» trùng mục cần để ý có `gom: true`;
 *  `soChuaDoc` = số thông báo chưa đọc HIỆN trên màn (mục cần để ý chưa đọc + dòng không gom chưa đọc) — số trên chuông và chấm tab Hôm nay. */
export async function thongBaoDayDu<C extends { id: string; loai: string; con: string | null; may?: string; tieu: string; luc: string; keHoach?: string }>(
  bm: BaMe, canDeYCho: readonly C[] | Promise<readonly C[]>, now = new Date()) {
  // nhận Promise ⇒ chạy song song với canDeY của người gọi (mọi nhánh gắn vào Promise.all ngay — không để lời hứa bị từ chối mà chưa ai bắt)
  const ddCho = docDaDoc(bm.id);
  const [dd, tb0, canDeY] = await Promise.all([ddCho, ddCho.then((x) => dsThongBao(bm, now, x)), canDeYCho]);
  const cdy = canDeY.map((x) => ({ ...x, daDoc: daDocTb(x, dd) }));
  const ds = tb0.ds.map((x) => ({ ...x, daDoc: !x.moi, gom: daGomVaoCanDeY(x, canDeY) }));
  const soChuaDoc = cdy.filter((x) => !x.daDoc).length + ds.filter((x) => !x.gom && !x.daDoc).length;
  return { ...tb0, ds, canDeY: cdy, soChuaDoc };
}

/** Có đẩy (push) dòng này không: nhóm bị tắt ⇒ không, TRỪ cảnh báo nghiêm trọng (#1037: riêng nhóm `mat_mang` tắt thì
 *  không đẩy cả khi nghiêm trọng — Ba Mẹ đã chọn không nhận báo máy mất mạng). #1283: không còn xét giờ — mọi giờ như nhau. Thuần, test được. */
export function quyetDinhDay(muc: MucTb, nhom: NhomTb, cd: CaiDatTb): boolean {
  const tat = (cd.tatHieuLuc ?? cd.tat).includes(nhom);
  if (tat && nhom === "mat_mang") return false;
  return muc === "nghiem_trong" || !tat;
}

type SuKien = { id: string; loai: string; child_id: string | null; chi_tiet: Record<string, any>; nguoi: string | null; created_at: Date;
  ten_con: string | null; ten_nguoi: string | null; /** #1461: kế hoạch của sự kiện không còn chờ duyệt */ kh_xong?: boolean | null;
  /** #1463: ngày cuối của kế hoạch còn chờ duyệt + múi giờ nhà */ kh_den?: string | null; tz?: string | null };
type CanhBaoRow = { id: string; child_id: string | null; device_id: string | null; loai: string; muc: MucTb; noi_dung: string; created_at: Date; ten_con: string | null; nen?: string | null };

// 15/11 (#265): lời xin thêm giờ / ngoại lệ (cả từ máy cũ) đều là xin VAY sao (chi_tiet.vay = true, so_sao)
const xinVay = (c: Record<string, any>) => `xin vay ${c.so_sao ?? c.phut ?? ""} sao${c.muc_dich === "qua" ? " để đổi quà" : ""}`.replace("  ", " ");
const YC: Record<string, (c: Record<string, any>) => string> = {
  vay_sao: xinVay, them_gio: (c) => (c.vay ? xinVay(c) : `xin thêm ${c.phut ?? ""} phút`.replace("  ", " ")), mo_web: (c) => `xin mở ${c.gia_tri ?? "một trang web"}`,
  cai_app: (c) => `xin mở ${c.gia_tri ? tenAppDep(c.gia_tri, c.ten_app) : "một ứng dụng"}`, ngoai_le: xinVay, ngoai_gio: xinVay,
  khac: (c) => (c.gia_tri ? `xin: ${c.gia_tri}` : "gửi một yêu cầu"),
  mo_tep: (c) => `xin mở tệp ${c.gia_tri ?? "trên máy"}`,   // #1018: gia_tri của sự kiện = tên tệp
};
const so = soVN;
const tien = (n: number) => `${Math.round(n).toLocaleString("en-US").replace(/,/g, ".")}đ`;

/** Một sự kiện ⇒ một dòng thông báo (null = không báo). */
function tuSuKien(e: SuKien): Omit<ThongBao, "moi" | "day" | "imLang" | "so" | "luc" | "id"> | null {
  const c = e.chi_tiet ?? {}, con = e.ten_con ?? "Con", ai = e.ten_nguoi ?? "Ba Mẹ";
  const veCon = e.child_id ? `/vi/${e.child_id}` : "/hom-nay";
  // #1054: lời xin / bài nộp ⇒ Chờ duyệt cuộn tới đúng mục (?xin= / ?nop=); sự kiện cũ chưa ghi id ⇒ ít nhất lọc đúng bé (?con=)
  const choDuyet = (k: "xin" | "nop", id: unknown) => (typeof id === "string" && id ? `/cho-duyet?${k}=${encodeURIComponent(id)}` : e.child_id ? `/cho-duyet?con=${e.child_id}` : "/cho-duyet");
  // #1461: `den` là màn app đã phát nào cũng có (bản cũ mở thẳng `den`); app có màn kế hoạch mở theo `keHoach`
  const k = (nhom: NhomTb, tieu: string, phu: string, den: string) => ({ ...g(nhom, tieu, phu, den), ...(typeof c.ke_hoach === "string" ? { keHoach: c.ke_hoach } : {}) });
  const g = (nhom: NhomTb, tieu: string, phu: string, den: string, muc: MucTb = "thong_tin") => ({ nhom, muc, tieu, phu, den, con: e.child_id });
  switch (e.loai) {
    case "nop_nhiem_vu": return g("nhiem_vu", `${con} vừa nộp «${c.ten ?? "nhiệm vụ"}»`, c.nghi_trung ? "Ảnh giống ảnh cũ — Ba Mẹ xem kỹ nhé" : "Chờ Ba Mẹ duyệt", choDuyet("nop", c.luot), c.nghi_trung ? "chu_y" : "thong_tin");
    case "bat_dau_nhiem_vu": return g("nhiem_vu", `${con} đã nhận «${c.ten ?? "nhiệm vụ"}»`, "Đang làm, nộp xong sẽ báo Ba Mẹ", veCon);
    case "phan_hoi_con": return g("nhiem_vu", `${con} nhắn lại Ba Mẹ`, `«${String(c.noi_dung ?? "").slice(0, 80)}»`, veCon);
    case "gui_yeu_cau": if (c.loai === "cai_app" && laTienTrinhNenWindows(c.gia_tri)) return null;   // #727: lời xin của tiến trình nền không báo
      return g(c.loai === "mo_web" || c.loai === "cai_app" ? "xin_app" : c.loai === "mo_tep" ? "mo_tep" : "yeu_cau", `${con} ${(YC[c.loai] ?? YC.khac)(c)}`,
      c.loai === "mo_web" || c.loai === "cai_app" ? "Chưa có trong danh sách · Trừ sao, Không trừ sao hoặc Bỏ qua"
        : c.loai === "mo_tep" ? "Tệp trên máy · Cho mở tệp này hoặc Không cho" : "Đồng ý hoặc từ chối trong Chờ duyệt", choDuyet("xin", c.yc));
    case "doi_qua": return g("qua", `${con} đổi «${c.ten ?? "phần thưởng"}»`, `${c.diem ?? 0} sao${c.cho_xac_nhan ? " · chờ Ba Mẹ trao quà" : ""}`, "/diem-qua");
    case "dung_voucher": return g("qua", `Phiếu quà ${tien(Number(c.menh_gia ?? 0))} đã dùng ở AiiCafe`, c.ma ? `Mã ${c.ma}` : "Quầy đã quét", "/quy");
    case "nap_quy": return g("qua", `Quỹ phiếu quà +${tien(Number(c.so_tien ?? 0))}`, e.nguoi ? `${ai} ghi nạp` : "AiiLab đã ghi nhận khoản nạp", "/quy");
    case "huy_hieu": return g("thanh_tich", `${con} nhận huy hiệu ${c.ten ?? ""}`.trim(), "Khen Con một câu nhé", e.child_id ? `/vi/${e.child_id}` : "/hom-nay");
    case "tu_duyet_nhiem_vu": return g("thanh_tich", `${con} xong «${c.ten ?? "nhiệm vụ"}»`, `+${c.diem ?? 0} sao, tự duyệt`, e.child_id ? `/vi/${e.child_id}` : "/hom-nay");
    case "duyet_nhiem_vu": return g("ba_me_khac", `${ai} đã duyệt «${c.ten ?? "nhiệm vụ"}» của ${con}`, `+${c.diem ?? 0} sao`, e.child_id ? `/vi/${e.child_id}` : "/hom-nay");
    case "tu_choi_nhiem_vu": return g("ba_me_khac", `${ai} chưa duyệt «${c.ten ?? "nhiệm vụ"}» của ${con}`, c.ly_do ? `Lý do: ${c.ly_do}` : "Đã báo Con lý do", "/hom-nay");
    case "can_bo_sung": return g("ba_me_khac", `${ai} nhờ ${con} chụp lại «${c.ten ?? "nhiệm vụ"}»`, c.ly_do ? `Lý do: ${c.ly_do}` : "Con được nộp lại", "/hom-nay");
    // đồng ý lời xin vay ⇒ dòng «cho_vay» (không hiện hai dòng)
    case "dong_y_yeu_cau": return c.vay ? null
      // #262: lời xin app / web ⇒ «Mẹ Lan đã thêm YouTube cho Bảo Anh · Tính phút»
      : c.tep ? g("ba_me_khac", `${ai} đã cho ${con} mở tệp ${c.gia_tri ?? "trên máy"}`, "Tệp trên máy · chỉ đúng tệp này", veCon)   // #1018
      : c.nhom ? g("ba_me_khac", `${ai} đã thêm ${c.gia_tri ?? "một mục"} cho ${con}`, c.nhom === "khong_tinh_phut" ? "Không trừ sao · vào thoải mái" : "Trừ sao · 1 phút = 1 sao", veCon)
      : g("ba_me_khac", `${ai} đã đồng ý yêu cầu của ${con}`, "Theo quy tắc gia đình", veCon);
    case "bo_qua_yeu_cau": return g("ba_me_khac", `${ai} đã bỏ qua lời xin ${c.gia_tri ?? ""} của ${con}`.replace("  ", " "), "Không ghi gì vào danh sách · con xin lại được", veCon);
    case "cho_vay": return g("ba_me_khac", `${ai} đã cho ${con} vay ${so(c.so_sao)} sao`, `${con} đang nợ ${so(c.no_sau)} sao · sao nhiệm vụ trả nợ trước`, veCon);
    case "tang_sao": return g("ba_me_khac", `${ai} đã tặng ${con} ${so(c.so_sao)} sao`, `Lý do: ${c.ly_do ?? ""}${Number(c.tra_no) > 0 ? ` · ${so(c.tra_no)} sao trả nợ trước` : ""}`, veCon);
    case "tu_choi_yeu_cau": return g("ba_me_khac", `${ai} đã từ chối yêu cầu của ${con}`, c.ly_do ? `Lý do: ${c.ly_do}` : "Đã báo Con lý do", veCon);
    case "xac_nhan_qua": return g("ba_me_khac", `${ai} đã trao «${c.ten ?? "quà"}» cho ${con}`, "Đã trao quà cho con", "/diem-qua");
    case "huy_qua": { const h = (Number(c.hoan) || 0) - (Number(c.go_vay) || 0);   // #947: trừ phần ứng đã gỡ; không còn sao về ví thì không nói «đã hoàn»
      return g("ba_me_khac", `${ai} đã huỷ một quà của ${con}`, h > 0 ? `Đã hoàn ${h} sao cho Con` : Number(c.go_vay) > 0 ? "Đã gỡ phần sao ứng" : "Đã huỷ quà", "/diem-qua"); }
    case "mo_khan_cap": return g("ba_me_khac", `${ai} mở khẩn cấp máy của ${con} ${c.phut ?? ""} phút`.replace("  ", " "), c.lyDo ? `Lý do: ${c.lyDo}` : "Hết hạn tự khoá lại", veCon, "chu_y");
    case "lenh_go": return g("ba_me_khac", `${ai} đã ra lệnh gỡ một máy khỏi gia đình`, "Máy gỡ xong sẽ biến khỏi danh sách", veCon, "chu_y");
    case "loi_khen": return g("ba_me_khac", `${ai} đã khen ${con}`, `«${String(c.noi_dung ?? "").slice(0, 80)}»`, veCon);
    case "dong_bang_chuoi": return g("ba_me_khac", `${ai} đã giữ chuỗi ngày của ${con}`, `Đóng băng ngày ${String(c.ngay ?? "").split("-").reverse().slice(0, 2).join("/")}`, veCon);
    case "gui_ke_hoach": return k("nhiem_vu", `${con} gửi kế hoạch ${c.khoang ?? ""}`.trim(), `${c.so_viec ?? 0} việc · chờ Ba Mẹ duyệt`, choDuyet("nop", null));
    case "gui_lai_ke_hoach": return k("nhiem_vu", `${con} đã sửa kế hoạch ${c.khoang ?? ""}`.trim(), "Ba Mẹ xem bản mới rồi duyệt nhé", choDuyet("nop", null));
    case "duyet_ke_hoach": return k("ba_me_khac", `${ai} đã duyệt kế hoạch ${c.khoang ?? ""} của ${con}`, `${c.so_viec ?? 0} việc · tối đa ${so(c.sao_toi_da)} sao`, veCon);
    case "nho_sua_ke_hoach": return k("ba_me_khac", `${ai} nhờ ${con} sửa kế hoạch ${c.khoang ?? ""}`.trim(), `«${String(c.loi_nhan ?? "").slice(0, 80)}»`, veCon);
    case "thanh_vien_vao": return g("gia_dinh", `${c.ten ?? "Một người"} đã vào gia đình`, `Quyền ${TEN_VAI[c.vai] ?? ""}`.trim(), "/thanh-vien");
    case "doi_vai": return g("gia_dinh", `${ai} đổi quyền của ${c.ten ?? "thành viên"}`, `Thành ${TEN_VAI[c.thanh] ?? c.thanh}`, "/thanh-vien");
    case "moi_ra": return g("gia_dinh", `${c.ten ?? "Một thành viên"} không còn trong gia đình`, `${ai} đã mời ra`, "/thanh-vien");
    default: return null;
  }
}

/** Dòng thời gian thông báo của một Ba Mẹ: mới nhất trước, đã gộp, kèm cờ mới / có đẩy (`imLang` luôn false — #1283, giữ cho app cũ). */
export async function dsThongBao(bm: BaMe, now = new Date(), daDoc?: DaDoc) {
  const cd = await caiDatTb(bm.id);
  const tu = new Date(now.getTime() - NGAY_GIU * 86_400_000).toISOString();
  const sk = await q<SuKien>(
    `select e.id, e.loai, e.child_id, e.chi_tiet, e.nguoi, e.created_at, c.ten as ten_con, p.ten as ten_nguoi,
            (e.loai in ('gui_ke_hoach', 'gui_lai_ke_hoach') and kh.trang_thai <> 'cho_duyet') as kh_xong,
            case when e.loai in ('gui_ke_hoach', 'gui_lai_ke_hoach') then kh.den_ngay end as kh_den, f.tz from events e
       join families f on f.id = e.family_id
       left join children c on c.id = e.child_id left join parents p on p.id = e.nguoi
       left join ke_hoach kh on kh.id = e.chi_tiet->>'ke_hoach' and kh.family_id = e.family_id
     where e.family_id = $1 and e.created_at >= $2::timestamptz and e.loai = any($3::text[]) and (e.nguoi is null or e.nguoi <> $4)
     order by e.created_at desc, e.seq desc limit 300`, [bm.family_id, tu, LOAI_SU_KIEN, bm.id]);
  // #1282: cảnh báo gắn máy không còn bé nào dùng ⇒ không báo (máy đã gỡ / cảnh báo không gắn máy giữ nguyên)
  const cb = await q<CanhBaoRow>(
    `select a.id, a.child_id, a.device_id, a.loai, a.muc, a.noi_dung, a.created_at, c.ten as ten_con,
            (select d.platform from devices d where d.id = a.device_id) as nen from alerts a left join children c on c.id = a.child_id
     where a.family_id = $1 and a.created_at >= $2::timestamptz
       and not exists (select 1 from devices d where d.id = a.device_id and not ${sqlMayCoBe("d")})
     order by a.created_at desc limit 100`, [bm.family_id, tu]);
  type Tho = Omit<ThongBao, "moi" | "day" | "imLang"> & { t: number; loai: string; xong?: boolean };
  const tho: Tho[] = [];
  // #1463: quá ngày cuối mà chưa duyệt thì không duyệt được nữa ⇒ dòng «chờ Ba Mẹ duyệt» không giữ số trên chuông (khớp «Cần Ba Mẹ để ý»)
  const homNay = gioDiaPhuong(now, sk[0]?.tz ?? "Asia/Ho_Chi_Minh").ngay;
  for (const e of sk) {
    const d = tuSuKien(e);
    if (d) tho.push({ ...d, id: `e:${e.id}`, so: 1, luc: new Date(e.created_at).toISOString(), t: new Date(e.created_at).getTime(), loai: e.loai, xong: e.kh_xong === true || (!!e.kh_den && e.kh_den < homNay) });
  }
  const daCo = new Set<string>();
  for (const a of cb) {
    a.noi_dung = lamDeHieu(a.noi_dung, a.nen);   // #1359: câu cũ còn tên trường kỹ thuật / «nhịp»
    const k = `${a.loai}|${a.noi_dung}|${a.child_id ?? ""}${LOAI_MAT_MANG.includes(a.loai) ? `|${a.device_id ?? ""}` : ""}`;     // #657: cùng nội dung chỉ một thông báo (#1037: mất mạng thì theo từng máy)
    if (daCo.has(k)) continue;
    daCo.add(k);
    tho.push({ id: `a:${a.id}`, nhom: a.loai === "no_qua_1000" ? "canh_bao_no" : LOAI_MAT_MANG.includes(a.loai) ? "mat_mang" : "canh_bao", muc: a.muc, tieu: a.noi_dung, phu: a.ten_con ? `Cảnh báo · ${a.ten_con}` : "Cảnh báo",   // phụ luôn khác tiêu (tiêu = nội dung cảnh báo)
      luc: new Date(a.created_at).toISOString(), t: new Date(a.created_at).getTime(), con: a.child_id, may: a.device_id, den: `/canh-bao/${a.id}`, so: 1, loai: "canh_bao" });
  }
  // #876: lời mời vào nhà khác đang chờ gửi tới đúng SĐT / email của mình ⇒ một dòng «gia_dinh» (bấm ⇒ màn nhận lời mời)
  for (const m of await loiMoiChoToi(bm)) {
    const luc = new Date(m.moiLuc);
    tho.push({ id: `m:${m.id}`, nhom: "gia_dinh", muc: "chu_y", tieu: `${m.nguoiMoi ?? "Người nhà"} mời bạn vào nhà ${m.tenGiaDinh}`,
      phu: `Quyền ${m.tenQuyen} · bấm để xem lời mời`, luc: luc.toISOString(), t: luc.getTime(), con: null, den: "/moi/vao", so: 1, loai: "loi_moi" });
  }
  tho.sort((a, b) => b.t - a.t);
  // gộp: nộp nhiệm vụ cùng Con, liền nhau (không xen dòng khác của Con đó) và cách nhau ≤ GOP_PHUT
  const gop: (Tho & { cuoiT: number; ten: string[] })[] = [];
  for (const x of tho) {
    let truoc: (typeof gop)[number] | undefined;
    if (x.loai === "nop_nhiem_vu") for (let i = gop.length - 1; i >= 0 && !truoc; i--) if (gop[i].con === x.con && gop[i].loai !== "canh_bao") truoc = gop[i];
    if (truoc && truoc.loai === "nop_nhiem_vu" && truoc.cuoiT - x.t <= GOP_PHUT * 60_000) {
      truoc.so += 1;
      truoc.cuoiT = x.t;
      truoc.ten.push(giuaNgoacKep(x.tieu) ?? "");
      if (x.muc === "chu_y") truoc.muc = "chu_y";
      continue;
    }
    gop.push({ ...x, cuoiT: x.t, ten: [giuaNgoacKep(x.tieu) ?? ""] });
  }
  const dd = daDoc ?? await docDaDoc(bm.id);   // #1281: đọc theo từng thông báo (+ mốc đọc hết cũ)
  const ds: ThongBao[] = gop.slice(0, 100).map((g) => {
    if (g.so > 1) {
      const ten = /^(.*) vừa nộp/.exec(g.tieu)?.[1] ?? "Con";
      g.tieu = `${ten} vừa nộp ${g.so} nhiệm vụ`;
      g.phu = g.ten.filter(Boolean).reverse().slice(0, 3).join(" · ") + (g.muc === "chu_y" ? " · có ảnh giống ảnh cũ" : "");
      if (g.con) g.den = `/cho-duyet?con=${g.con}`;   // #1054: nhiều bài nộp gộp một dòng ⇒ Chờ duyệt lọc đúng bé (không cuộn tới riêng một bài)
    }
    const day = quyetDinhDay(g.muc, g.nhom, cd), imLang = false;
    return { id: g.id, nhom: g.nhom, muc: g.muc, tieu: g.tieu, phu: g.phu, luc: g.luc, con: g.con, ...(g.may ? { may: g.may } : {}), ...(g.keHoach ? { keHoach: g.keHoach } : {}), den: g.den, so: g.so,
      // #1461: «con gửi kế hoạch» mà Ba / Mẹ đã duyệt hay nhờ sửa ⇒ coi như đã đọc, chuông giảm ngay
      moi: !g.xong && !daDocTb({ id: g.id, luc: g.luc }, dd), day, imLang };
  });
  return { ds, chuaDoc: ds.filter((x) => x.moi).length, caiDat: { yenLang: YEN_LANG_CU, tat: cd.tat }, nhom: NHOM_TB.map((k) => ({ ma: k, ten: TEN_NHOM_TB[k] })) };
}

