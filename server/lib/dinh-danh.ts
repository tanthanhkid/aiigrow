// Định danh Ba Mẹ / người được mời (SĐT hoặc email) — MỘT hàm chuẩn hoá cho mọi chỗ ghi và so (#877).
// Mọi cột định danh (parents.dinh_danh, loi_moi.dinh_danh, ba_me_mxh.email, otp.dinh_danh) lưu dạng chuẩn ⇒ so bằng `=` trong SQL là đúng.
// Dữ liệu cũ lưu dạng khác (+84 / 84 / dấu cách / chữ hoa — nhập tay, công cụ, bản cũ) được `chuanHoaDinhDanhCu` đưa về dạng chuẩn lúc mở DB.
// Tệp này KHÔNG nhập db.ts / auth.ts (db.ts gọi chuanHoaDinhDanhCu lúc mở) — chỉ nhận hàm truy vấn.
import { dangEmail } from "./chuoi-tuyen-tinh.ts";

/** Email (chữ thường) hoặc SĐT Việt Nam về dạng 0xxxxxxxxx (+84 / 84 / dấu cách / chấm / gạch đều nhận). null = không hợp lệ. */
export function chuanDinhDanh(s: unknown): string | null {
  const t = String(s ?? "").trim();
  if (dangEmail(t, /\s/)) return t.toLowerCase();
  let so = t.replace(/[\s.\-()]/g, "");
  if (so.startsWith("+84")) so = "0" + so.slice(3);
  else if (/^84\d{9}$/.test(so)) so = "0" + so.slice(2);
  return /^0\d{9}$/.test(so) ? so : null;
}

/** Hậu tố của dòng người đã rời nhà (thanh-vien.ts › rời / mời ra: `<định danh>#roi:<id>`). */
const HAU_TO_ROI = "#roi:";

/** Giá trị cột định danh đã lưu ⇒ dạng chuẩn (giữ hậu tố `#roi:`). null = đã chuẩn, hoặc không phải SĐT / email (fb:…, xoa:…) ⇒ để nguyên. */
export function dinhDanhLuuChuan(luu: string): string | null {
  const i = luu.indexOf(HAU_TO_ROI);
  const dau = i < 0 ? luu : luu.slice(0, i), duoi = i < 0 ? "" : luu.slice(i);
  const d = chuanDinhDanh(dau);
  return d && d !== dau ? d + duoi : null;
}

type Truy = <T = Record<string, unknown>>(sql: string, p?: unknown[]) => Promise<T[]>;

// Lọc thô trong SQL để JS chỉ xét dòng CÓ THỂ chưa chuẩn: bỏ qua SĐT 0xxxxxxxxx và email toàn ký tự ASCII thường (không dựa vào lower() của
// Postgres — phụ thuộc collation với chữ có dấu); quyết định cuối cùng ở JS (dinhDanhLuuChuan). Bảng nhỏ, quét một lượt mỗi lần mở DB.
const CHUA_CHUAN = (cot: string) => `${cot} is not null and ${cot} not like 'fb:%' and ${cot} not like 'xoa:%'
  and split_part(${cot}, '${HAU_TO_ROI}', 1) !~ '^(0[0-9]{9}|[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z0-9-]+)$'`;

/** #877: đưa định danh cũ về dạng chuẩn — parents.dinh_danh, loi_moi.dinh_danh, ba_me_mxh.email. Chạy lại được (lần hai không đổi gì).
 *  parents.dinh_danh là unique: dạng chuẩn đã thuộc tài khoản khác (hai tài khoản cùng một SĐT / email, khác cách viết) ⇒ để nguyên dòng cũ, báo
 *  `trung` (cần người xử lý gộp); kiểm tra «đã là người nhà» vẫn nhận ra dòng đó vì so theo dạng chuẩn (thanh-vien.ts › daLaNguoiNha). */
export async function chuanHoaDinhDanhCu(q: Truy) {
  const kq = { parents: 0, loiMoi: 0, email: 0, trung: 0 };
  for (const r of await q<{ id: string; dinh_danh: string }>(`select id, dinh_danh from parents where ${CHUA_CHUAN("dinh_danh")}`)) {
    const moi = dinhDanhLuuChuan(r.dinh_danh);
    if (!moi) continue;
    // hai tiến trình chạy cùng lúc có thể cùng qua `not exists` ⇒ vi phạm unique: bắt từng dòng, không bỏ dở cả lượt
    const n = await q(`update parents set dinh_danh = $2 where id = $1 and dinh_danh = $3
      and not exists (select 1 from parents x where x.dinh_danh = $2) returning 1`, [r.id, moi, r.dinh_danh]).then((x) => x.length, () => 0);
    if (n) kq.parents++;
    else if ((await q(`select 1 from parents where dinh_danh = $1 and id <> $2`, [moi, r.id])).length) kq.trung++;   // thật sự trùng tài khoản khác
  }
  for (const r of await q<{ id: string; dinh_danh: string }>(`select id, dinh_danh from loi_moi where ${CHUA_CHUAN("dinh_danh")}`)) {
    const moi = dinhDanhLuuChuan(r.dinh_danh);
    if (moi) kq.loiMoi += (await q(`update loi_moi set dinh_danh = $2 where id = $1 and dinh_danh = $3 returning 1`, [r.id, moi, r.dinh_danh])).length;
  }
  for (const r of await q<{ nguon: string; sub: string; email: string }>(`select nguon, sub, email from ba_me_mxh where ${CHUA_CHUAN("email")}`)) {
    const moi = dinhDanhLuuChuan(r.email);
    if (moi?.includes("@")) kq.email += (await q(`update ba_me_mxh set email = $3 where nguon = $1 and sub = $2 and email = $4 returning 1`,
      [r.nguon, r.sub, moi, r.email])).length;
  }
  if (kq.trung) console.error(`[dinh-danh] ${kq.trung} tài khoản trùng SĐT / email với tài khoản khác (khác cách viết) — để nguyên, cần gộp tay (#877)`);
  return kq;
}
