// #1150: mục của việc (tasks.bo / tasks.nhom) ⇄ chip «Mục (không bắt buộc)» của form chuẩn (lib/form-viec-chuan). Hàm thuần — node --test.
export type MucViec = "hoc" | "van_dong" | "giup_ba_me" | "khac";
const NHOM_MUC: Record<MucViec, string> = { hoc: "hoc_tap", van_dong: "van_dong", giup_ba_me: "viec_nha", khac: "khac" };
const MUC_THEO_NHOM: Record<string, MucViec> = { hoc_tap: "hoc", doc_sach: "hoc", van_dong: "van_dong", viec_nha: "giup_ba_me" };

export const gonTenMuc = (t: string) => t.trim().replace(/\s+/g, " ");

/** `tasks.bo` → mục trên form; bo trống hoặc là mã bộ việc (nhiem-vu/bo) ⇒ suy từ nhóm. Không khớp ⇒ không chọn mục («Việc khác»). */
export function mucCuaViec(v: { bo?: string | null; nhom?: string }): { muc: MucViec | null; tenMuc: string } {
  const bo = v.bo ?? "";
  if (bo.startsWith("khac:")) return { muc: "khac", tenMuc: bo.slice(5) };
  if (bo === "hoc" || bo === "van_dong" || bo === "giup_ba_me") return { muc: bo, tenMuc: "" };
  if (bo === "giup") return { muc: "giup_ba_me", tenMuc: "" };
  return { muc: MUC_THEO_NHOM[v.nhom ?? ""] ?? null, tenMuc: "" };
}

/** Mục trên form → {bo, nhom} gửi máy chủ. Không chọn mục ⇒ bo null, nhóm «khac» (danh sách «Việc khác»). */
export function boCuaMuc(muc: MucViec | null, tenMuc: string): { bo: string | null; nhom: string } {
  if (!muc) return { bo: null, nhom: "khac" };
  return { bo: muc === "khac" ? `khac:${gonTenMuc(tenMuc)}` : muc, nhom: NHOM_MUC[muc] };
}
