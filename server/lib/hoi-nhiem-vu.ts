// #1136 «Con nghĩ còn nhiệm vụ nào con chưa làm không?» — màn nhắc khi bé mở máy (anh Thành chốt 10/12):
//  • Ba Mẹ bật / tắt theo từng bé (children.hoi_nhiem_vu, mặc định TẮT) ⇒ dong-bo / nhip trả `hoiNhiemVu`, kid/toi trả `hoiNhiemVu`.
//  • Máy Con hỏi MỖI lần mở máy, trên mọi máy Con; chỉ là nhắc nhở — không đổi luật khoá (máy vẫn theo cấu hình của bé).
//  • Câu trả lời ⇒ sự kiện `tra_loi_nhiem_vu` (giờ, nội dung, lựa chọn, máy) ⇒ Nhật ký của bé (lib/nhat-ky-ca-nha.ts).
//  • Ít hơn 5 chữ coi như chưa trả lời: máy Con hỏi lại «Con chắc là không còn nhiệm vụ nào ở trường chứ?» (3 lựa chọn).
import { createHash } from "node:crypto";
import { one, q, tx } from "./db.ts";
import { conCua } from "./gia-dinh.ts";
import { LoiNghiepVu } from "./loi.ts";
import { ghiSuKien } from "./nhat-ky.ts";

const LUA_CHON_NV = ["co_viec", "chac_khong", "lam_tren_may", "de_sau"] as const;
type LuaChonNv = (typeof LUA_CHON_NV)[number];
/** Số chữ tối thiểu để coi là con đã ghi nhiệm vụ (tiếng Việt mỗi tiếng một chữ). */
const SO_CHU_TOI_THIEU = 5;
const NOI_DUNG_TOI_DA = 1000;
/** Câu trả lời gửi bù khi mất mạng: giờ con trả lời được nhận tối đa ngần này về trước. */
const BU_TOI_DA_MS = 7 * 86_400_000;

/** Một «chữ» = một dãy liền chữ cái / dấu thanh / số (Unicode): NFC và NFD như nhau; khoảng trắng và dấu câu chỉ là chỗ ngắt, không tính
 *  («. . . . .» = 0 chữ, «Toán,Văn,Anh,Sử,Địa» = 5 chữ). Máy Con mọi nền phải đếm y như vậy (docs/API.md mục #1136). */
export const demChu = (s: string) => (s.normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).length;

/** Công tắc của bé (null / không có bé ⇒ false). */
export async function hoiNhiemVuCua(con: string | null | undefined): Promise<boolean> {
  if (!con) return false;
  const r = await one<{ hoi_nhiem_vu: boolean | null }>(`select hoi_nhiem_vu from children where id = $1`, [con]);
  return r?.hoi_nhiem_vu === true;
}

/** Ba Mẹ bật / tắt theo bé. Ghi nhật ký khi đổi. */
export async function datHoiNhiemVu(fam: string, con: string, bat: unknown, nguoi?: string) {
  if (typeof bat !== "boolean") throw new LoiNghiepVu("sai_du_lieu", "Thiếu bật / tắt");
  await conCua(fam, con);
  await tx(async (t) => {
    const cu = (await t<{ hoi_nhiem_vu: boolean | null }>(`select hoi_nhiem_vu from children where id = $1 for update`, [con]))[0]?.hoi_nhiem_vu === true;
    if (cu === bat) return;
    await t(`update children set hoi_nhiem_vu = $2 where id = $1`, [con, bat]);
    await ghiSuKien(fam, "doi_hoi_nhiem_vu", { bat }, { con, nguoi }, t);
  });
  return { hoiNhiemVu: bat };
}

type TraLoiVao = { luaChon?: unknown; noiDung?: unknown; luc?: unknown; ma?: unknown };

/** Lưu câu trả lời của bé. `ma` (một lần, do máy Con sinh) chống ghi đôi khi gửi lại; thiếu ⇒ luôn ghi mới. → id sự kiện. */
export async function luuTraLoi(fam: string, con: string, mayId: string | null, b: TraLoiVao, now = new Date()) {
  const luaChon = String(b.luaChon ?? "") as LuaChonNv;
  if (!LUA_CHON_NV.includes(luaChon)) throw new LoiNghiepVu("sai_du_lieu", "Lựa chọn không hợp lệ");
  const noiDung = (typeof b.noiDung === "string" ? b.noiDung : "").trim().slice(0, NOI_DUNG_TOI_DA);
  if (luaChon === "co_viec" && demChu(noiDung) < SO_CHU_TOI_THIEU) throw new LoiNghiepVu("noi_dung_ngan", `Con ghi ít nhất ${SO_CHU_TOI_THIEU} chữ nhé`);
  const t0 = typeof b.luc === "string" ? new Date(b.luc).getTime() : Number.NaN;
  // giờ con trả lời (gửi bù lúc mất mạng): không ở tương lai, không quá 7 ngày ⇒ ngoài khoảng thì lấy giờ máy chủ
  const luc = Number.isFinite(t0) && t0 <= now.getTime() + 60_000 && t0 >= now.getTime() - BU_TOI_DA_MS ? new Date(Math.min(t0, now.getTime())) : now;
  const ma = typeof b.ma === "string" ? b.ma.trim().slice(0, 64) : "";
  const id = ma ? "nv" + createHash("sha256").update(`${con}|${mayId ?? ""}|${ma}`).digest("hex").slice(0, 18) : "nv" + crypto.randomUUID().replace(/-/g, "").slice(0, 18);
  const may = mayId ? await one<{ name: string }>(`select name from devices where id = $1`, [mayId]) : undefined;
  const chiTiet = { lua_chon: luaChon, noi_dung: noiDung, ...(ma ? { ma } : {}), ...(may?.name ? { ten: may.name } : {}) };
  await q(`insert into events(id, family_id, child_id, device_id, loai, chi_tiet, created_at) values ($1,$2,$3,$4,'tra_loi_nhiem_vu',$5::text::jsonb,$6)
    on conflict (id) do nothing`, [id, fam, con, mayId, JSON.stringify(chiTiet), luc]);
  return { ok: true as const, id };
}

/** Câu trong Nhật ký cả nhà (lib/nhat-ky-ca-nha.ts › cauSuKien). */
export function cauTraLoiNv(ct: Record<string, unknown>): { tieu: string; nhan: string | null; kieu: "tot" | "xau" | "cho" | "ngoai" | "thuong"; phu?: string } {
  const nd = typeof ct.noi_dung === "string" ? ct.noi_dung.trim() : "";
  const trich = nd ? `«${nd.length > 160 ? nd.slice(0, 159) + "…" : nd}»` : undefined;
  switch (ct.lua_chon) {
    case "co_viec": return { tieu: `Còn nhiệm vụ chưa làm: ${trich ?? ""}`.trim(), nhan: "Lúc mở máy", kieu: "cho" };
    case "lam_tren_may": return { tieu: "Con làm nhiệm vụ trên máy", nhan: "Lúc mở máy", kieu: "thuong", phu: trich };
    case "de_sau": return { tieu: "Con chọn hoàn thành nhiệm vụ trước", nhan: "Lúc mở máy", kieu: "tot", phu: trich };
    default: return { tieu: "Con chắc không còn nhiệm vụ ở trường", nhan: "Lúc mở máy", kieu: "thuong", phu: trich };
  }
}
