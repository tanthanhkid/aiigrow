// Máy đã bị gỡ / cất / xoá khỏi danh sách mà VẪN gọi về máy chủ = máy thật đang chạy AiiGrow nhưng Ba Mẹ không còn quản lý được (P0 — #1336 lọt
// vì không ai thấy chuyện này). Bảng may_da_go (schema.ts) do trigger trên devices ghi lúc token hết hiệu lực; ở đây đếm lượt gọi bằng token đó.
// Quá ngưỡng ⇒ ghi bao_luc + lý do ĐÚNG MỘT LẦN, một dòng log JSON và một sự kiện Sentry; scripts/tu-deploy/may-mo-coi.mjs đọc các dòng này mở issue.
// Không tính:
//   • gỡ chủ động đang chờ máy nhận lệnh: dòng devices còn nguyên, token còn dùng được ⇒ không tới đây;
//   • tự khôi phục (may_tam_go): máy trùng mã bị cất nhầm tự về sau vài phút, chậm nhất GHEP_LAI_MS ⇒ SAU_GO_MS dài hơn mốc đó;
//   • vài lượt gọi dở lúc gỡ / cài lại: ngưỡng số lượt + kéo dài.
// Chỉ lưu băm token và băm id máy; không lưu id, tên máy, nhà, bé.
import { one, q } from "./db.ts";
import { sha } from "./auth.ts";
import { baoSuKien } from "./giam-sat.ts";
import { GHEP_LAI_MS } from "./gia-dinh.ts";

export const NGUONG_LAN = 10, KEO_DAI_MS = 30 * 60_000, SAU_GO_MS = GHEP_LAI_MS + 30 * 60_000;

type DaGo = { token_hash: string; ma: string; nen: string | null; ban: string | null; luc: Date; so_lan: number; goi_dau: Date; goi_cuoi: Date; bao_luc: Date | null };

const quaNguong = (d: DaGo) => d.so_lan >= NGUONG_LAN && +new Date(d.goi_cuoi) - +new Date(d.goi_dau) >= KEO_DAI_MS && +new Date(d.goi_cuoi) - +new Date(d.luc) >= SAU_GO_MS;

/** Máy rời danh sách bằng đường nào — để người đọc issue biết bắt đầu từ đâu. Không còn dấu nào ⇒ «khong_ro» (đường xoá lạ: đáng ngờ nhất). */
async function lyDoGo(d: DaGo) {
  if (await one(`select 1 from may_tam_go where token_hash = $1`, [d.token_hash])) return "trung_ma_chua_khoi_phuc";
  const e = await one<{ loai: string; cach: string | null }>(`select loai, chi_tiet->>'cach' as cach from events
    where loai in ('go_may', 'may_chuyen_nha', 'ghep_may_lai') and translate(left(encode(sha256(convert_to(device_id, 'UTF8')), 'base64'), 12), '+/', '-_') = $1
    order by created_at desc limit 1`, [d.ma]);
  return e ? [e.loai, e.cach].filter(Boolean).join(":") : "khong_ro";
}

/** Gọi khi token máy không còn hợp lệ (sắp trả 401). Token lạ chưa từng là của máy nào ⇒ không ghi gì (không cho ai làm đầy bảng). */
export async function ghiMayDaGoGoi(token: string | null, now = new Date()): Promise<void> {
  if (!token) return;
  const d = (await q<DaGo>(`update may_da_go set so_lan = so_lan + 1, goi_dau = coalesce(goi_dau, $2), goi_cuoi = $2 where token_hash = $1 returning *`, [sha(token), now]))[0];
  if (!d || d.bao_luc || !quaNguong(d)) return;
  const lyDo = await lyDoGo(d);
  // nhiều yêu cầu song song cùng qua ngưỡng ⇒ chỉ một lượt báo
  if (!(await q(`update may_da_go set bao_luc = $2, ly_do = $3 where token_hash = $1 and bao_luc is null returning ma`, [d.token_hash, now, lyDo])).length) return;
  const du = { ma: d.ma, nen: d.nen, ban: d.ban, lyDo, soLan: d.so_lan, goLuc: new Date(d.luc).toISOString(), goiDau: new Date(d.goi_dau).toISOString(), goiCuoi: new Date(d.goi_cuoi).toISOString() };
  console.error(JSON.stringify({ suKien: "may_da_go_van_goi", ...du }));
  baoSuKien("Máy đã gỡ khỏi danh sách vẫn gọi về", "may_da_go_van_goi", du);
}

/** Mã máy trong bảng / log / issue: 12 ký tự đầu băm SHA-256 (base64url) của id nội bộ — cùng phép tính với trigger ở schema.ts. */
export const maMayBam = (id: string) => sha(id).slice(0, 12);

/** Cron: dấu đã 180 ngày không được gọi lại ⇒ xoá (cùng hạn với may_tam_go). */
export const donMayDaGo = (now = new Date()) => q(`delete from may_da_go where greatest(luc, goi_cuoi) < $1`, [new Date(now.getTime() - 180 * 86_400_000)]);
