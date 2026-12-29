// #1482: Ba Mẹ đồng ý một tệp .exe con tải về (bộ cài Zalo, Zoom…) ⇒ máy con chỉ mở ĐÚNG tệp đó, theo SHA-256 dịch vụ trên máy tự băm lúc con xin.
//   • xin-duyet {muc: "zalosetup.exe", sha256} ⇒ lời xin cai_app kèm requests.sha256. Agent cũ không gửi sha256 ⇒ như trước.
//     kyBoi đi kèm ⇒ requests.ky_boi: màn duyệt hiện «Ký bởi …» / «Không rõ nguồn gốc». App điện thoại của con không gửi được hai trường này (api-con.ts).
//   • Ba Mẹ đồng ý ⇒ app_rules.bo_cai của đúng dòng luật thêm băm; bỏ mục khỏi danh sách ⇒ dòng luật mất, băm mất theo.
//   • dong-bo › windows.boCai = [{ten, sha256}]. Agent cũ bỏ qua trường lạ.
import type { Q } from "./db.ts";
import { chuanMuc } from "./luat-app.ts";

export const BO_CAI_TOI_DA = 100;
const MOI_MUC = 10;   // số bản khác nhau giữ cho một tên (bản cũ nhất rơi ra)
const SHA256 = /^[0-9a-f]{64}$/;

/** Băm của lời xin app: chỉ nhận cho tên tệp .exe và đúng 64 hex; còn lại ⇒ null (lời xin vẫn gửi như trước). */
export function bamBoCai(muc: unknown, sha256: unknown): string | null {
  const s = typeof sha256 === "string" ? sha256.trim().toLowerCase() : "";
  return chuanMuc(muc).endsWith(".exe") && SHA256.test(s) ? s : null;
}

/** Người ký của tệp có băm trên, dịch vụ trên máy đã kiểm: "" = không có chữ ký hợp lệ; null = không biết (agent cũ, hoặc lời xin không kèm băm). Chỉ để hiện. */
export const kyBoiCua = (bam: string | null, kyBoi: unknown): string | null =>
  bam && typeof kyBoi === "string" ? kyBoi.replace(/\p{C}/gu, "").trim().slice(0, 120) : null;

/** Ba Mẹ vừa đồng ý ĐÚNG lời xin này ⇒ ghi băm của nó vào luật của Con. Gọi sau datLuat, cùng giao dịch. */
export async function ghiBoCai(t: Q, fam: string, r: { child_id: string; loai: string; gia_tri: string | null; sha256?: string | null }) {
  const sha = r.loai === "cai_app" ? bamBoCai(r.gia_tri, r.sha256) : null;
  if (!sha) return;
  await t(`update app_rules set bo_cai = (array_prepend($4::text, array_remove(coalesce(bo_cai, '{}'::text[]), $4::text)))[1:${MOI_MUC}]
            where family_id = $1 and child_id = $2 and muc = $3 and loai in ('hoc', 'giai_tri')`, [fam, r.child_id, chuanMuc(r.gia_tri), sha]);
  await t(`delete from bo_cai_app where child_id = $1 and sha256 = $2`, [r.child_id, sha]);   // #1506: lần đồng ý mới ⇒ lại được thêm một app chính
}

/** Đúng tệp này Ba Mẹ đã đồng ý và còn hiệu lực ⇒ lời xin đã đồng ý gần nhất của nó ("" = không còn giữ lời xin nào); chưa ⇒ null. */
export async function tepDaDongY(t: Q, fam: string, con: string, sha: string): Promise<string | null> {
  const luat = (await t<{ muc: string }>(`select muc from app_rules where family_id = $1 and child_id = $2 and loai in ('hoc', 'giai_tri') and (het is null or het > now()) and $3 = any(bo_cai) limit 1`, [fam, con, sha]))[0];
  if (!luat) return null;
  return (await t<{ id: string }>(`select id from requests where child_id = $1 and (sha256 = $2 or gia_tri = $3) and loai = 'cai_app' and trang_thai in ('dong_y', 'da_thuc_thi')
    order by (sha256 is not distinct from $2) desc, created_at desc limit 1`, [con, sha, luat.muc]))[0]?.id ?? "";
}

/** Khối `windows.boCai` từ các luật đang có hiệu lực của Con. */
export const boCaiChoMay = (luat: { muc: string; bo_cai?: string[] | null }[]) =>
  luat.flatMap((l) => (l.bo_cai ?? []).map((sha256) => ({ ten: l.muc, sha256 }))).slice(0, BO_CAI_TOI_DA);
