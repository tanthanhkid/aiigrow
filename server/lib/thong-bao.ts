// Thông báo trong app cho Ba Mẹ (FR-08.01): một dòng thời gian dựng từ nhật ký (events) + cảnh báo (alerts) của gia đình — không
// thêm chỗ ghi nào ở các mô-đun khác. Gộp thông minh: Con nộp nhiều nhiệm vụ liền nhau ⇒ một dòng «Ken vừa nộp 3 nhiệm vụ».
// Việc chính Ba/Mẹ đang xem tự làm thì không báo lại; việc Ba Mẹ KHÁC làm (duyệt, từ chối, mở khẩn cấp…) thì báo.
// Mỗi Ba Mẹ có thiết lập riêng: giờ yên lặng (không đẩy trừ nghiêm trọng) và tắt từng nhóm (cảnh báo nghiêm trọng không tắt được).
// Push thật thẳng APNs / FCM (lib/push.ts › guiPushChoBaMe, #876 nối cho lời mời người nhà): `day` trên mỗi dòng là quyết định «có đẩy không» mà bộ gửi dùng chung sẽ dùng.
import { one, q } from "./db.ts";
import type { BaMe } from "./auth.ts";
import { gioDiaPhuong, trongKhung } from "./gio.ts";
import { LoiNghiepVu } from "./loi.ts";
import { bangTvTb, loiMoiChoToi, TEN_VAI } from "./thanh-vien.ts";
import { soVN } from "./so-sao.ts";
import { tenAppDep } from "./ten-app.ts";
import { laTienTrinhNenWindows } from "./luat-app.ts";
import { sqlMayCoBe } from "./hien-thi-may.ts";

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
};
// `tat` = đúng như đã lưu (app cũ đọc / ghi lại nguyên); `tatHieuLuc` (#970) = nhóm thực sự tắt khi quyết định đẩy (có thể thêm `xin_app`, xem tachXinApp)
type CaiDatTb = { yenLang: { bat: boolean; tu: string; den: string }; tat: NhomTb[]; tatHieuLuc?: NhomTb[] };
const YEN_LANG_MD = { bat: false, tu: "22:00", den: "06:30" };

const LOAI_SU_KIEN = ["nop_nhiem_vu", "gui_yeu_cau", "doi_qua", "dung_voucher", "nap_quy", "huy_hieu", "tu_duyet_nhiem_vu",
  "duyet_nhiem_vu", "tu_choi_nhiem_vu", "can_bo_sung", "dong_y_yeu_cau", "tu_choi_yeu_cau", "xac_nhan_qua", "huy_qua",
  "bat_dau_nhiem_vu", "phan_hoi_con", "mo_khan_cap", "lenh_go", "thanh_vien_vao", "doi_vai", "moi_ra", "loi_khen", "dong_bang_chuoi", "cho_vay", "bo_qua_yeu_cau", "tang_sao"];

const GIO = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function caiDatTb(parent: string): Promise<CaiDatTb & { docDen: Date | null; daTach: boolean; daTachMoTep: boolean }> {
  await bangTvTb();
  const r = await one<{ doc_den: Date | null; yen_lang: Partial<CaiDatTb["yenLang"]>; tat: string[] }>(
    `select doc_den, yen_lang, tat from ba_me_tb where parent_id = $1`, [parent]);
  const y = r?.yen_lang ?? {};
  return {
    docDen: r?.doc_den ?? null,
    yenLang: { bat: y.bat === true, tu: GIO.test(String(y.tu)) ? String(y.tu) : YEN_LANG_MD.tu, den: GIO.test(String(y.den)) ? String(y.den) : YEN_LANG_MD.den },
    tat: tachXinApp(r?.tat ?? [], true),
    tatHieuLuc: tachMoTep(tachXinApp(r?.tat ?? [], (y as Record<string, unknown>).tachXinApp === true), (y as Record<string, unknown>).tachMoTep === true),
    daTach: (y as Record<string, unknown>).tachXinApp === true,
    daTachMoTep: (y as Record<string, unknown>).tachMoTep === true,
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
export async function luuCaiDatTb(parent: string, b: { yenLang?: unknown; tat?: unknown; daTach?: unknown; tachMoTep?: unknown }) {
  const cu = await caiDatTb(parent);
  const y = (b.yenLang ?? {}) as Record<string, unknown>;
  const yenLang = {
    bat: y.bat === undefined ? cu.yenLang.bat : y.bat === true,
    tu: y.tu === undefined ? cu.yenLang.tu : String(y.tu),
    den: y.den === undefined ? cu.yenLang.den : String(y.den),
  };
  if (!GIO.test(yenLang.tu) || !GIO.test(yenLang.den) || yenLang.tu === yenLang.den)
    throw new LoiNghiepVu("gio_sai", "Giờ yên lặng cần dạng 22:00 – 06:30, giờ bắt đầu khác giờ kết thúc");
  const moi = b.daTach === true;
  let tat = b.tat === undefined ? cu.tatHieuLuc ?? cu.tat : (Array.isArray(b.tat) ? b.tat : []).map(String).filter((x): x is NhomTb => (NHOM_TB as readonly string[]).includes(x));
  if (b.tat !== undefined && !moi) tat = [...tat.filter((x) => x !== "xin_app"), ...(tat.includes("yeu_cau") ? ["xin_app" as const] : [])];
  await q(`insert into ba_me_tb(parent_id, yen_lang, tat) values ($1, $2::text::jsonb, $3::text::jsonb)
           on conflict (parent_id) do update set yen_lang = excluded.yen_lang, tat = excluded.tat, updated_at = now()`,
    [parent, JSON.stringify({ ...yenLang, ...(moi || cu.daTach ? { tachXinApp: true } : {}), ...(b.tachMoTep === true || cu.daTachMoTep ? { tachMoTep: true } : {}) }),
      JSON.stringify([...new Set(tat)])]);   // #1037: cờ app có công tắc riêng `mo_tep`   // cờ: app mới đã lưu sau khi tách `xin_app`
  return { yenLang, tat: [...new Set(tat)] };
}

export async function danhDauDoc(parent: string, den = new Date()) {
  await bangTvTb();
  await q(`insert into ba_me_tb(parent_id, doc_den) values ($1, $2::timestamptz)
           on conflict (parent_id) do update set doc_den = greatest(coalesce(ba_me_tb.doc_den, $2::timestamptz), $2::timestamptz), updated_at = now()`,
    [parent, den.toISOString()]);
}

/** Có đẩy (push) dòng này không: nhóm bị tắt hoặc đang giờ yên lặng ⇒ không, TRỪ cảnh báo nghiêm trọng (#1037: riêng nhóm `mat_mang` tắt thì
 *  không đẩy cả khi nghiêm trọng — Ba Mẹ đã chọn không nhận báo máy mất mạng). Thuần, test được. */
export function quyetDinhDay(muc: MucTb, nhom: NhomTb, luc: Date, cd: CaiDatTb, tz: string) {
  const tat = (cd.tatHieuLuc ?? cd.tat).includes(nhom);
  if (tat && nhom === "mat_mang") return { day: false, imLang: false };
  if (muc === "nghiem_trong") return { day: true, imLang: false };
  if (tat) return { day: false, imLang: false };
  const imLang = cd.yenLang.bat && trongKhung(gioDiaPhuong(luc, tz).phut, cd.yenLang);
  return { day: !imLang, imLang };
}

type SuKien = { id: string; loai: string; child_id: string | null; chi_tiet: Record<string, any>; nguoi: string | null; created_at: Date;
  ten_con: string | null; ten_nguoi: string | null };
type CanhBaoRow = { id: string; child_id: string | null; device_id: string | null; loai: string; muc: MucTb; noi_dung: string; created_at: Date; ten_con: string | null };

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
    case "thanh_vien_vao": return g("gia_dinh", `${c.ten ?? "Một người"} đã vào gia đình`, `Quyền ${TEN_VAI[c.vai] ?? ""}`.trim(), "/thanh-vien");
    case "doi_vai": return g("gia_dinh", `${ai} đổi quyền của ${c.ten ?? "thành viên"}`, `Thành ${TEN_VAI[c.thanh] ?? c.thanh}`, "/thanh-vien");
    case "moi_ra": return g("gia_dinh", `${c.ten ?? "Một thành viên"} không còn trong gia đình`, `${ai} đã mời ra`, "/thanh-vien");
    default: return null;
  }
}

/** Dòng thời gian thông báo của một Ba Mẹ: mới nhất trước, đã gộp, kèm cờ mới / có đẩy / giờ yên lặng. */
export async function dsThongBao(bm: BaMe, now = new Date()) {
  const cd = await caiDatTb(bm.id);
  const tz = (await one<{ tz: string }>(`select tz from families where id = $1`, [bm.family_id]))?.tz ?? "Asia/Ho_Chi_Minh";
  const tu = new Date(now.getTime() - NGAY_GIU * 86_400_000).toISOString();
  const sk = await q<SuKien>(
    `select e.id, e.loai, e.child_id, e.chi_tiet, e.nguoi, e.created_at, c.ten as ten_con, p.ten as ten_nguoi from events e
       left join children c on c.id = e.child_id left join parents p on p.id = e.nguoi
     where e.family_id = $1 and e.created_at >= $2::timestamptz and e.loai = any($3::text[]) and (e.nguoi is null or e.nguoi <> $4)
     order by e.created_at desc, e.seq desc limit 300`, [bm.family_id, tu, LOAI_SU_KIEN, bm.id]);
  // #1282: cảnh báo gắn máy không còn bé nào dùng ⇒ không báo (máy đã gỡ / cảnh báo không gắn máy giữ nguyên)
  const cb = await q<CanhBaoRow>(
    `select a.id, a.child_id, a.device_id, a.loai, a.muc, a.noi_dung, a.created_at, c.ten as ten_con from alerts a left join children c on c.id = a.child_id
     where a.family_id = $1 and a.created_at >= $2::timestamptz
       and not exists (select 1 from devices d where d.id = a.device_id and not ${sqlMayCoBe("d")})
     order by a.created_at desc limit 100`, [bm.family_id, tu]);
  type Tho = Omit<ThongBao, "moi" | "day" | "imLang"> & { t: number; loai: string };
  const tho: Tho[] = [];
  for (const e of sk) {
    const d = tuSuKien(e);
    if (d) tho.push({ ...d, id: `e:${e.id}`, so: 1, luc: new Date(e.created_at).toISOString(), t: new Date(e.created_at).getTime(), loai: e.loai });
  }
  const daCo = new Set<string>();
  for (const a of cb) {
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
      truoc.ten.push(/«(.*)»/.exec(x.tieu)?.[1] ?? "");
      if (x.muc === "chu_y") truoc.muc = "chu_y";
      continue;
    }
    gop.push({ ...x, cuoiT: x.t, ten: [/«(.*)»/.exec(x.tieu)?.[1] ?? ""] });
  }
  const docDen = cd.docDen ? new Date(cd.docDen).getTime() : 0;
  const ds: ThongBao[] = gop.slice(0, 100).map((g) => {
    if (g.so > 1) {
      const ten = /^(.*) vừa nộp/.exec(g.tieu)?.[1] ?? "Con";
      g.tieu = `${ten} vừa nộp ${g.so} nhiệm vụ`;
      g.phu = g.ten.filter(Boolean).reverse().slice(0, 3).join(" · ") + (g.muc === "chu_y" ? " · có ảnh giống ảnh cũ" : "");
      if (g.con) g.den = `/cho-duyet?con=${g.con}`;   // #1054: nhiều bài nộp gộp một dòng ⇒ Chờ duyệt lọc đúng bé (không cuộn tới riêng một bài)
    }
    const { day, imLang } = quyetDinhDay(g.muc, g.nhom, new Date(g.t), cd, tz);
    return { id: g.id, nhom: g.nhom, muc: g.muc, tieu: g.tieu, phu: g.phu, luc: g.luc, con: g.con, ...(g.may ? { may: g.may } : {}), den: g.den, so: g.so, moi: g.t > docDen, day, imLang };
  });
  return { ds, chuaDoc: ds.filter((x) => x.moi).length, caiDat: { yenLang: cd.yenLang, tat: cd.tat }, nhom: NHOM_TB.map((k) => ({ ma: k, ten: TEN_NHOM_TB[k] })) };
}

