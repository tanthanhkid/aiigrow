// #1017 / #1018: Con xin mở MỘT TỆP HTML trên máy (bài học tải về, `file:///C:/Users/<bé>/Downloads/gemini-code-1.html`) — hợp đồng chung với
// khay Windows (#1019) và Mac (#1020):
//   • Con gửi `POST /api/device/xin-duyet` (và /api/con/xin-duyet) {kieu: "tep", muc: <URL file:/// chuẩn>, ten, sha256: <64 hex>, lyDo}
//     ⇒ lời xin loại `mo_tep` (requests.gia_tri = URL, ten_app = tên tệp, sha256 = băm nội dung lúc bé chọn).
//   • Ba Mẹ «Cho mở tệp này» (yeu-cau/:id/dong-y) ⇒ bảng tep_cho_phep (mỗi Con + URL một dòng — duyệt băm mới thay băm cũ) · «Không cho» (bo-qua,
//     Hoàn tác 60 giây như lời xin web) · gỡ tệp đã cho (POST /api/m/con/:id/tep/go {url}).
//   • dong-bo › windows.web.tep = [{url, sha256}] (≤ 100, chỉ của bé đang dùng máy) — máy Con chỉ thêm đúng URL vào URLAllowlist khi tệp còn
//     ở đúng chỗ VÀ băm hiện tại khớp (bé sửa / thay tệp khác cùng tên ⇒ chặn lại, phải xin lại).
import { q, tx, type Q } from "./db.ts";
import { khoaCon } from "./vi.ts";
import { LoiNghiepVu } from "./loi.ts";

export const TEP_TOI_DA = 100;
const DAI_TOI_DA = 500;
const SHA256 = /^[0-9a-f]{64}$/i;
const DUOI = /.\.html?$/i;    // có tên trước đuôi (không nhận «.html» trần)

export type Tep = { url: string; sha256: string; ten: string };

const sai = (cau = "Chỉ xin được tệp trang web (.html) trên máy") => new LoiNghiepVu("tep_sai", cau);

/** Câu báo khi Con dán `file:` vào ô «Trang web» (400 la_tep). */
export const CAU_LA_TEP = "Đây là tệp trên máy. Con chọn «Tệp trên máy» để xin Ba Mẹ nhé";
/** Chuỗi Con gõ là đường dẫn tệp trên máy (file:…). */
export const laDuongTep = (v: unknown) => typeof v === "string" && /^\s*file:/i.test(v);

/** Kiểm + chuẩn hoá lời xin tệp theo hợp đồng: URL `file:///…` (mã hoá phần trăm, giữ hoa thường như máy gửi), đuôi .html / .htm, ≤ 500 ký tự,
 *  không `..`, không `?` / `#`, băm sha256 64 hex. Tên tệp lấy từ khúc cuối của đường dẫn (không tin `ten` máy gửi — Ba Mẹ đọc đúng tên tệp thật).
 *  Sai ⇒ 400 tep_sai. */
export function kiemTep(b: { muc?: unknown; sha256?: unknown }): Tep {
  const url = typeof b.muc === "string" ? b.muc.trim() : "";
  if (!url || url.length > DAI_TOI_DA || !/^file:\/\/\/[^/]/i.test(url) || /[?#\s\\]/.test(url)) throw sai();
  let duong: string;
  try { duong = decodeURIComponent(url.slice("file://".length)); } catch { throw sai(); }
  // ký tự điều khiển / NUL, ký tự định dạng vô hình (U+202E đảo chiều… — tên Ba Mẹ đọc khác tên thật), khúc «..» / «.» (cả dạng mã hoá %2e%2e, cả dấu \ sau giải mã) ⇒ từ chối; tên «bai...html» vẫn nhận
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]|\p{Cf}/u.test(duong) || duong.split(/[\\/]/).some((k) => k === ".." || k === ".")) throw sai();
  const ten = duong.split(/[\\/]/).pop() ?? "";
  if (!DUOI.test(ten)) throw sai();
  const sha = typeof b.sha256 === "string" ? b.sha256.trim() : "";
  if (!SHA256.test(sha)) throw sai("Thiếu mã kiểm tra của tệp — con chọn lại tệp rồi xin lại nhé");
  return { url, sha256: sha.toLowerCase(), ten: ten.slice(0, 120) };
}

/** Đường dẫn đọc được cho Ba Mẹ: bỏ `file:///`, giải mã phần trăm (C:/Users/Bao Anh/Downloads/a.html). */
export function duongDoc(url: string) {
  let d = url.replace(/^file:\/\/\//i, "");
  try { d = decodeURIComponent(d); } catch { /* giữ nguyên */ }
  return /^[a-z]:\//i.test(d) ? d : `/${d}`;
}

/** Ba Mẹ đồng ý lời xin `mo_tep` ⇒ ghi tệp được mở (cùng Con + URL đã có ⇒ thay băm / tên bằng lời xin mới). */
export async function ghiTepChoPhep(t: Q, r: { id: string; child_id: string; gia_tri: string | null; sha256?: string | null; ten_app?: string | null }, now: Date) {
  if (!r.gia_tri || !r.sha256) throw new LoiNghiepVu("tep_sai", "Lời xin không có đường dẫn / mã kiểm tra của tệp", 409);
  // trần 100 tệp mỗi Con (máy Con chỉ nhận 100) — đầy thì Ba Mẹ gỡ bớt trước, không lặng lẽ rớt tệp cũ
  const n = (await t<{ n: number }>(`select count(*)::int as n, bool_or(url = $2) as co from tep_cho_phep where child_id = $1`, [r.child_id, r.gia_tri]))[0] as { n: number; co?: boolean };
  if (n && n.n >= TEP_TOI_DA && !n.co) throw new LoiNghiepVu("tep_day", `Đã cho mở ${TEP_TOI_DA} tệp — gỡ bớt tệp cũ trong «Web của Con» rồi cho tiếp`, 409);
  await t(`insert into tep_cho_phep(child_id, url, sha256, ten, request_id, tao_luc) values ($1, $2, $3, $4, $5, $6)
           on conflict (child_id, url) do update set sha256 = excluded.sha256, ten = excluded.ten, request_id = excluded.request_id, tao_luc = excluded.tao_luc`,
    [r.child_id, r.gia_tri, r.sha256, r.ten_app || duongDoc(r.gia_tri).split("/").pop() || "tệp", r.id, now]);
  await datCoTep(t, r.child_id);
  return { url: r.gia_tri, ten: r.ten_app ?? null };
}

/** Tệp đã cho của Con (mới nhất trước) — «Web của <Con>» › «Tệp trên máy». */
export async function dsTepCon(con: string, t: Q = q) {
  const r = await t<{ url: string; sha256: string; ten: string; tao_luc: Date }>(
    `select url, sha256, ten, tao_luc from tep_cho_phep where child_id = $1 order by tao_luc desc limit ${TEP_TOI_DA}`, [con]);
  return r.map((x) => ({ url: x.url, ten: x.ten, duong: duongDoc(x.url), sha256: x.sha256, luc: new Date(x.tao_luc).toISOString() }));
}

/** Khối `windows.web.tep` cho máy Con: [{url, sha256}] của bé đang dùng máy (≤ 100). may-con.ts › taoPolicy chỉ gọi khi children.co_tep. */
export async function tepChoMay(con: string) {
  return (await q<{ url: string; sha256: string }>(`select url, sha256 from tep_cho_phep where child_id = $1 order by tao_luc desc limit ${TEP_TOI_DA}`, [con]))
    .map((x) => ({ url: x.url, sha256: x.sha256 }));
}
/** children.co_tep theo bảng tep_cho_phep (sau mỗi lần thêm / gỡ). */
const datCoTep = (t: Q, con: string) =>
  t(`update children set co_tep = exists(select 1 from tep_cho_phep where child_id = $1) where id = $1`, [con]);

/** Ba Mẹ gỡ một tệp đã cho (POST /api/m/con/:id/tep/go {url} — hoặc {yeuCau}: «Hoàn tác» ngay sau khi cho, gỡ đúng tệp do lời xin đó ghi;
 *  tham số đường dẫn của app có thể bị giải mã phần trăm nên Hoàn tác không dựa vào URL). → { go: số dòng đã gỡ }. */
export async function goTep(con: string, b: { url?: unknown; yeuCau?: unknown }, now = new Date()) {
  const url = typeof b.url === "string" && b.url ? b.url : null, yc = typeof b.yeuCau === "string" && b.yeuCau ? b.yeuCau : null;
  if (!url && !yc) throw new LoiNghiepVu("thieu_muc", "Chọn tệp để gỡ");
  return tx(async (t) => {
    await khoaCon(t, con);      // chạy lần lượt với dongY (cùng khoá Con) ⇒ co_tep không lệch với bảng
    const xoa = await t<{ request_id: string | null }>(`delete from tep_cho_phep where child_id = $1 and ${url ? "url" : "request_id"} = $2 returning request_id`, [con, url ?? yc]);
    if (!xoa.length) return { go: 0 };
    await datCoTep(t, con);
    // mọi lời xin đã cho của tệp đó ⇒ «chưa cho» ngay (khay Con không còn báo «Ba Mẹ đã cho mở»; Con xin lại được). xu_ly_luc lùi quá 60 giây:
    // không rơi vào «Bỏ qua còn Hoàn tác được» (ketQuaYc coi là «cho», moLaiYc mở lại được) — đây là thu hồi, không phải bỏ qua
    const ids = xoa.map((x) => x.request_id).filter((x): x is string => !!x);
    await t(`update requests set trang_thai = 'bo_qua', xu_ly_luc = $3 where child_id = $2 and loai = 'mo_tep' and trang_thai = 'dong_y'
              and (id = any($1::text[]) or gia_tri = any(select r.gia_tri from requests r where r.id = any($1::text[])) ${url ? "or gia_tri = $4" : ""})`,
      url ? [ids, con, new Date(now.getTime() - 61_000), url] : [ids, con, new Date(now.getTime() - 61_000)]);
    // «Hoàn tác» ngay sau khi cho ⇒ thu hồi sự kiện «cho mở tệp» (thông báo của Con, nhật ký, thông báo Ba Mẹ khác) — như Hoàn tác «Bỏ qua»
    if (yc) await t(`delete from events where child_id = $1 and loai = 'dong_y_yeu_cau' and chi_tiet->>'yeu_cau' = $2`, [con, yc]);
    return { go: xoa.length };
  });
}
