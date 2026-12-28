// Danh mục việc «Giao việc» (Việc & quà › Thêm việc — bàn them-1jii7k19, cùng khung «Một ngày của <Con>» bm1-ob-mau). #1221: MỘT nguồn kho việc
// với màn Lần đầu — server/lib/kho-viec.ts (#1165): Học 20 · Vận động 18 · Giúp Ba Mẹ 20 chia chủ đề (+ «Xem thêm» 100 việc / 10 chủ đề, trường `xemThem`)
// · Khác = 15 việc kho + việc Ba Mẹ tự thêm ngoài 3 mục (#1151). Mã việc = mã kho (hoc_1, giup_1_3, khac_4…); việc tạo ra giống hệt khi giao từ Lần đầu
// (viecTuKho — tên, cách nộp, hình, bo `kho_<mục>`). Việc Con đã có cùng tên (kể cả tên danh mục cũ 14/11) ⇒ «Đã có», gửi lại thì bỏ qua; «Học 1 bài
// với AiiRob» là việc tự chấm dùng chung cả nhà. Mã danh mục cũ (`hoc:6`, `bep_nuc:3`… — app bản trước) vẫn nhận, đổi sang mã kho.
// Hợp đồng: docs/API.md «Danh mục việc».
import { newId, q, tx } from "./db.ts";
import { ghiSuKien } from "./nhat-ky.ts";
import { LoiNghiepVu } from "./loi.ts";
import { taoNv } from "./nhiem-vu.ts";
import { KHO_VIEC, type ViecKho } from "./kho-viec.ts";
import { tenNgan, viecTuKho } from "./bo-nhiem-vu.ts";

export const TEN_AIIROB = "Học 1 bài với AiiRob";

/** Tên danh mục cũ (14/11) của việc Học / Vận động mà kho đã đổi tên — việc giao trước #1221 mang tên cũ, «Đã có» vẫn phải nhận (#1167). */
const TEN_CU: Record<string, string> = {
  hoc_4: "1 bài toán tư duy", hoc_6: "Làm xong bài tập về nhà", hoc_7: "Ôn bài trước ngày mai",
  van_dong_3: "Tập thể dục sáng 10 phút", van_dong_5: "Đi bộ cùng Ba Mẹ 20 phút", van_dong_6: "Đá cầu, cầu lông 20 phút", van_dong_7: "Đá bóng với bạn 30 phút",
  van_dong_9: "Yoga trẻ em 10 phút", van_dong_10: "Hít đất, gập bụng 3 hiệp",
};
/** Mã chủ đề Giúp Ba Mẹ của danh mục cũ, theo thứ tự = số giữa của mã kho «Xem thêm» (bep_nuc:3 ⇒ giup_1_3). */
const CHU_DE_CU = ["bep_nuc", "don_bep", "phong_khach", "giat_giu", "phong_ngu", "nha_tam", "cay_thu_cung", "mua_sam", "cham_ba_me", "lat_vat"];
/** Mã danh mục cũ (app bản trước gửi lên) ⇒ mã kho; mã khác giữ nguyên. */
export function maKho(ma: string) {
  const [cd, so] = ma.split(":");
  if (!so || !/^\d+$/.test(so)) return ma;
  if (cd === "hoc" || cd === "van_dong") return `${cd}_${so}`;
  const i = CHU_DE_CU.indexOf(cd);
  return i >= 0 ? `giup_${i + 1}_${so}` : ma;
}
const theoMa = new Map(KHO_VIEC.map((v) => [v.ma, v]));

type CoSan = { ten: string; giao_cho: string | null; bang_chung: string };
/** Mọi tên một việc kho có thể mang trên tasks: tên kho, tên rút gọn khi tạo (tenNgan), tên danh mục cũ. */
const tenCua = (v: ViecKho) => [v.ten, tenNgan(v.ten), TEN_CU[v.ma]].filter((x): x is string => !!x);
const daCo = (co: CoSan[], v: ViecKho, con: string | null) => {
  if (viecTuKho(v).bang_chung === "tu_dong") return co.some((x) => x.bang_chung === "tu_dong");
  const ten = tenCua(v);
  return co.some((x) => ten.includes(x.ten) && (con === null || x.giao_cho === con || x.giao_cho === null));
};
/** Một dòng việc kho trên màn: `e` emoji của việc (kho), `tu12` = nhãn «12+». */
const dongKho = (v: ViecKho, co: CoSan[], con: string | null) =>
  ({ ma: v.ma, ten: v.ten, e: v.e, sao: v.sao, tu12: !!v.lon, bangChung: viecTuKho(v).bang_chung, hinh: v.hinh, daCo: daCo(co, v, con) });
/** Gom việc theo chủ đề (thứ tự xuất hiện trong kho); việc không chủ đề ⇒ một nhóm mang tên mục. */
function theoChuDe(ds: ViecKho[], tenMuc: string, maMuc: string, co: CoSan[], con: string | null) {
  const nhom = new Map<string, ViecKho[]>();
  for (const v of ds) { const k = v.chuDe ?? tenMuc; nhom.set(k, [...(nhom.get(k) ?? []), v]); }
  return [...nhom].map(([ten, vs]) => ({ ma: vs[0].chuDe ? `${maMuc}:${ten}` : maMuc, ten, viec: vs.map((v) => dongKho(v, co, con)) }));
}
const MUC_KHO: { ma: "hoc" | "van_dong" | "giup_ba_me"; muc: ViecKho["muc"]; ten: string }[] = [
  { ma: "hoc", muc: "hoc", ten: "Học" }, { ma: "van_dong", muc: "van_dong", ten: "Vận động" }, { ma: "giup_ba_me", muc: "giup", ten: "Giúp Ba Mẹ" }];

/** #1151: việc Ba Mẹ tự thêm thuộc mục «Khác» — `bo` = «khac:<tên>», hoặc không thuộc Học / Vận động / Giúp Ba Mẹ (bo trống / mã bộ việc
 *  và nhóm không suy ra mục — cùng luật mobile/src/lib/muc-viec.ts › mucCuaViec). */
const MUC_CHINH = new Set(["hoc", "van_dong", "giup_ba_me", "giup"]);
const NHOM_CHINH = new Set(["hoc_tap", "doc_sach", "van_dong", "viec_nha"]);
export const laMucKhac = (v: { bo: string | null; nhom: string }) =>
  !!v.bo?.startsWith("khac:") || (!MUC_CHINH.has(v.bo ?? "") && !NHOM_CHINH.has(v.nhom));
const chuanTen = (t: string) => t.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
type ViecNha = CoSan & { id: string; diem: number; hinh: string | null; nhom: string; bo: string | null; /** hạn chưa qua (việc quá hạn không vào «Khác») */ con_han: boolean };
const MA_NV = "nv:";
/** Mục «Khác»: 15 việc kho (#1221, như Lần đầu) rồi việc Ba Mẹ tự thêm — mỗi tên một dòng (bản mới nhất), mã `nv:<id việc>`; việc tự thêm trùng tên
 *  việc kho (vd giao từ Lần đầu) chỉ hiện dòng kho. `daCo` = Con đã có việc cùng tên (riêng hoặc cả nhà). */
function mucKhac(ds: ViecNha[], con: string | null) {
  const kho = KHO_VIEC.filter((v) => v.muc === "khac");
  const tenKho = new Set(kho.flatMap((v) => tenCua(v).map(chuanTen)));
  const theoTen = new Map<string, ViecNha>();
  for (const v of ds) if (v.con_han && v.bang_chung !== "tu_dong" && laMucKhac(v) && !tenKho.has(chuanTen(v.ten)) && !theoTen.has(chuanTen(v.ten))) theoTen.set(chuanTen(v.ten), v);
  const viec = [...kho.map((v) => dongKho(v, ds, con)), ...[...theoTen.values()].map((v) => ({ ma: MA_NV + v.id, ten: v.ten, sao: v.diem, tu12: false, bangChung: v.bang_chung, hinh: v.hinh ?? "sao",
    daCo: ds.some((x) => chuanTen(x.ten) === chuanTen(v.ten) && (con === null || x.giao_cho === con || x.giao_cho === null)) }))];
  return { ma: "khac" as const, ten: "Khác", soViec: viec.length, chuDe: [{ ma: "khac", ten: "Khác", viec }] };
}

/** GET nhiem-vu/danh-muc?con=[&khac=1] — ba mục từ kho (#1221), mỗi việc kèm `daCo` (Con đã có việc cùng tên ⇒ màn hiện «Đã có», không ＋).
 *  Giúp Ba Mẹ: `chuDe` = 20 việc chính theo chủ đề, `xemThem` = 100 việc / 10 chủ đề (dòng «Xem thêm» — app bản cũ bỏ qua trường này).
 *  `khac` (#1151): thêm mục thứ tư «Khác» = 15 việc kho + việc Ba Mẹ tự thêm không thuộc ba mục kia (app bản cũ không gửi ⇒ vẫn ba mục). */
export async function xemDanhMuc(fam: string, con: string | null, khac = false) {
  const co = await q<ViecNha>(`select id, ten, giao_cho, bang_chung, diem, hinh, nhom, bo, (han is null or han > now()) as con_han from tasks where family_id = $1 and bat and ke_hoach_id is null order by created_at desc, id`, [fam]);
  return {
    muc: [...MUC_KHO.map((m) => {
      const chinh = KHO_VIEC.filter((v) => v.muc === m.muc && !v.xemThem), them = KHO_VIEC.filter((v) => v.muc === m.muc && v.xemThem);
      return { ma: m.ma, ten: m.ten, soViec: chinh.length, chuDe: theoChuDe(chinh, m.ten, m.ma, co, con),
        ...(them.length ? { xemThem: { soViec: them.length, chuDe: theoChuDe(them, m.ten, `${m.ma}_them`, co, con) } } : {}) };
    }), ...(khac ? [mucKhac(co, con)] : [])],
  };
}

/** POST nhiem-vu/danh-muc {con, viec: mã[]} — thêm các việc đã chạm ＋ vào ngày của Con. → {taoMoi, ids, boQua}.
 *  Mã kho (mã danh mục cũ đổi sang mã kho) ⇒ tạo việc như giao từ Lần đầu (viecTuKho).
 *  Mã `nv:<id>` (mục «Khác», #1151) = chép việc Ba Mẹ đã tự thêm sang Con này — đủ mọi cột của việc gốc, chỉ đổi id / giao_cho / created_at. */
export async function themTuDanhMuc(fam: string, b: { con?: unknown; viec?: unknown }, nguoi?: string) {
  const con = b.con ? String(b.con) : null;
  if (!con) throw new LoiNghiepVu("thieu_con", "Chọn con để giao việc");
  if (!(await q(`select 1 from children where id = $1 and family_id = $2`, [con, fam])).length) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  if (!Array.isArray(b.viec) || !b.viec.length) throw new LoiNghiepVu("chua_chon", "Chạm ＋ ở ít nhất một việc");
  const ma = [...new Set(b.viec.map((x) => maKho(String(x))))];
  const ds = ma.map((x) => theoMa.get(x)).filter((v): v is ViecKho => !!v);
  const idNha = ma.filter((x) => x.startsWith(MA_NV)).map((x) => x.slice(MA_NV.length));
  // một giao dịch: lỗi giữa chừng không để lại nửa số việc (review PR #243)
  return tx(async (t) => {
    const co = await t<ViecNha>(`select id, ten, giao_cho, bang_chung, diem, hinh, nhom, bo, (han is null or han > now()) as con_han from tasks where family_id = $1 and bat and ke_hoach_id is null`, [fam]);
    const nha = co.filter((v) => idNha.includes(v.id) && v.con_han && v.bang_chung !== "tu_dong" && laMucKhac(v));
    if (!ds.length && !nha.length) throw new LoiNghiepVu("viec_sai", "Việc đã chọn không còn trong danh sách");
    const ids: string[] = [];
    let boQua = 0;
    for (const v of ds) {
      if (daCo(co, v, con)) { boQua++; continue; }
      const x = viecTuKho(v), tu = x.bang_chung === "tu_dong";
      ids.push(await taoNv(fam, { ...x, giao_cho: tu ? null : con }, nguoi, t, true));
      co.push({ ten: x.ten, giao_cho: tu ? null : con, bang_chung: x.bang_chung, id: "", diem: x.diem, hinh: x.hinh, nhom: x.nhom, bo: x.bo, con_han: true });
    }
    for (const v of nha) {
      if (co.some((x) => chuanTen(x.ten) === chuanTen(v.ten) && (x.giao_cho === con || x.giao_cho === null))) { boQua++; continue; }
      const id = newId();
      // chép nguyên dòng (mọi cột, kể cả cột thêm sau) — chỉ đổi id, con nhận, giờ tạo; việc gốc vừa bị tắt (máy khác) ⇒ không chép, không đếm
      const chep = await t(`insert into tasks select (jsonb_populate_record(null::tasks, to_jsonb(x) || jsonb_build_object('id', $2::text, 'giao_cho', $3::text, 'created_at', now()))).*
               from tasks x where x.id = $1 and x.family_id = $4 and x.bat returning id`, [v.id, id, con, fam]);
      if (!chep.length) continue;
      await ghiSuKien(fam, "giao_nhiem_vu", { ten: v.ten, diem: v.diem }, { con, nguoi }, t);
      ids.push(id);
      co.push({ ...v, id, giao_cho: con });
    }
    return { taoMoi: ids.length, ids, boQua };
  });
}
