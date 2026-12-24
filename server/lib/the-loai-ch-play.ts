// #1396: tra THỂ LOẠI app Android trên CH Play theo tên gói ⇒ app học ngoài danh sách có sẵn cũng tự vào «Không tính phút» (Android
// `ApplicationInfo.category` không có loại Giáo dục nên máy Con không báo được). Kết quả đi cùng đường với thể loại máy báo: luat-app.ts › SQL_THE_LOAI
// ⇒ app-may.ts › tuXepAppHoc (vẫn trừ danh sách «không tự mở», Ba Mẹ đã đặt thì giữ).
//  • Nguồn: trang công khai play.google.com/store/apps/details, khối JSON-LD (schema.org SoftwareApplication › applicationCategory). Google KHÔNG có API
//    chính thức cho thể loại app của người khác ⇒ trang đổi cấu trúc / chặn thì lượt tra hỏng: app chỉ không tự xếp (Ba Mẹ xếp tay như trước),
//    log «[ch-play]». Mọi lỗi đều bỏ qua, không bao giờ mở nhầm.
//  • Chỉ tra app CH Play đã cài (nguồn cài com.android.vending): APK cài ngoài khai trùng tên gói một app học thì không được mở theo thể loại.
//  • Chỉ gửi đi TÊN GÓI (đã kiểm định dạng); không cookie, không thông tin gia đình / máy.
//  • Chạy SAU khi trả lời máy (traSauPhanHoi) và trong cron qua-han (30 phút) cho phần còn thiếu; bộ nhớ đệm chung theo gói (the_loai_ch_play).
import { after } from "next/server";
import { q } from "./db.ts";
import { tuXepAppHoc } from "./app-may.ts";
import { CAI_TU_CH_PLAY, theLoaiApp } from "./luat-app.ts";

const HAN_CHO_MS = 5_000;            // một trang
const HAN_LUOT_MS = 20_000;          // cả lượt — hết giờ thì phần còn lại để lượt sau
const NGHI_KHI_LOI_MS = 10 * 60_000;  // CH Play lỗi / từ chối ⇒ cả tiến trình nghỉ, không để mỗi máy gửi danh sách lại dồn thêm yêu cầu
const TOI_DA_MOI_LUOT = 60, SONG_SONG = 4;
const TOI_DA_BYTE = 4 * 1024 * 1024; // trang thật ~1,3 MB
// giữ kết quả (giờ): có thể loại 30 ngày · CH Play không có gói này 7 ngày · trang không đọc được 1 ngày · lỗi mạng / bị từ chối 1 giờ
const GIU_GIO = { co: 30 * 24, khong_thay: 7 * 24, khong_doc_duoc: 24, loi: 1 } as const;

export type KetQuaTra = { kq: "co"; theLoai: string } | { kq: "khong_thay" | "khong_doc_duoc" | "loi" };

// globalThis: /api/device và /api/cron có thể là hai bản module ⇒ hàng chờ, giờ nghỉ phải chung
type TrangThai = { hang: Promise<unknown>; soCho: number; mayCho: Set<string>; nghiDen: number };
const s: TrangThai = ((globalThis as unknown as { __aiigChPlay?: TrangThai }).__aiigChPlay ??= { hang: Promise.resolve(), soCho: 0, mayCho: new Set(), nghiDen: 0 });

type Fetch = typeof fetch;
let fetchChPlay: Fetch | null = null;
/** Chỉ cho test: thay fetch (giả); null ⇒ như thật. Test không đặt thì KHÔNG tra (không bao giờ gọi mạng thật). */
export const datFetchChPlay = (f: Fetch | null) => { fetchChPlay = f; s.nghiDen = 0; };
const layFetch = (): Fetch | null => fetchChPlay ?? (process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT ? null : fetch);

/** Tên gói Android hợp lệ (tên do máy Con gửi — không tin): ≥ 2 đoạn, mỗi đoạn bắt đầu bằng chữ cái, chỉ chữ / số / gạch dưới. */
export const laTenGoi = (s: string) => s.length <= 150 && s.split(".").length >= 2 && s.split(".").every((d) => /^[a-zA-Z][a-zA-Z0-9_]*$/.test(d));

/** Đọc thể loại từ HTML trang app: khối JSON-LD SoftwareApplication có `url` đúng gói `goi`. Không thấy ⇒ null. */
export function docTheLoai(html: string, goi: string): string | null {
  const MO = '<script type="application/ld+json"', DONG = "</script>";
  for (let i = html.indexOf(MO); i >= 0; i = html.indexOf(MO, i + MO.length)) {
    const a = html.indexOf(">", i), b = a < 0 ? -1 : html.indexOf(DONG, a);
    if (b < 0) return null;
    try {
      const o = JSON.parse(html.slice(a + 1, b)) as { "@type"?: unknown; url?: unknown; applicationCategory?: unknown } | null;
      if (o?.["@type"] !== "SoftwareApplication" || typeof o.applicationCategory !== "string") continue;
      if (new URL(String(o.url)).searchParams.get("id") !== goi) continue;
      return theLoaiApp(o.applicationCategory);
    } catch { /* khối khác / hỏng ⇒ xem khối sau */ }
  }
  return null;
}

async function docThan(r: Response): Promise<string | null> {
  if (!r.body) return "";
  const doc = r.body.getReader(), khuc: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await doc.read();
    if (done) return Buffer.concat(khuc).toString("utf8");
    if ((n += value.length) > TOI_DA_BYTE) { await doc.cancel().catch(() => {}); return null; }
    khuc.push(value);
  }
}

/** Tra một gói. Không ném lỗi. */
export async function traMotGoi(goi: string, f: Fetch): Promise<KetQuaTra> {
  if (!laTenGoi(goi)) return { kq: "khong_thay" };
  try {
    const r = await f(`https://play.google.com/store/apps/details?${new URLSearchParams({ id: goi, hl: "en", gl: "VN" })}`,
      { redirect: "manual", credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(HAN_CHO_MS) });
    if (r.status !== 200) await r.body?.cancel().catch(() => {});
    if (r.status === 404) return { kq: "khong_thay" };
    if (r.status !== 200) { console.warn(`[ch-play] tra thể loại: HTTP ${r.status}`); return { kq: "loi" }; }
    const html = await docThan(r);
    const t = html === null ? null : docTheLoai(html, goi);
    if (t) return { kq: "co", theLoai: t };
    console.warn("[ch-play] trang app không có thể loại đọc được (CH Play có thể đã đổi cấu trúc trang)");
    return { kq: "khong_doc_duoc" };
  } catch (e) {
    console.warn("[ch-play] tra thể loại lỗi:", e instanceof Error ? e.name : "?");
    return { kq: "loi" };
  }
}

/** Tra các gói chưa có / đã hết hạn trong bộ nhớ đệm (`mayId`: chỉ app của máy đó; bỏ trống: mọi máy Android), rồi tự xếp app học cho mọi máy có gói
 *  vừa ra thể loại Giáo dục. Gặp lỗi mạng / bị từ chối ⇒ thôi cả lượt (không dồn thêm yêu cầu). → số gói đã tra, số app vừa tự xếp. */
export async function traTheLoaiChPlay(mayId: string | null = null): Promise<{ tra: number; xep: number }> {
  const f = layFetch();
  if (!f || Date.now() < s.nghiDen) return { tra: 0, xep: 0 };
  // gói chưa tra lần nào trước, rồi tới gói hết hạn lâu nhất: một gói cứ lỗi hoài (làm dừng lượt) không chặn mãi các gói đứng sau
  const goi = (await q<{ muc: string }>(`select a.muc from app_may a join devices d on d.id = a.device_id left join the_loai_ch_play c on c.goi = a.muc
    where d.platform = 'android' and a.nha_phat_hanh = '${CAI_TU_CH_PLAY}' and a.the_loai is null and ($1::text is null or a.device_id = $1)
      and (c.goi is null or c.het <= now()) group by a.muc, c.het order by c.het nulls first, a.muc limit ${TOI_DA_MOI_LUOT}`, [mayId])).map((x) => x.muc);
  const het = Date.now() + HAN_LUOT_MS, hoc: string[] = [];
  let tra = 0, dung = false;
  const tho = async () => {
    for (let g = goi.shift(); g !== undefined && !dung && Date.now() < het; g = goi.shift()) {
      const r = await traMotGoi(g, f);
      if (r.kq === "loi") { dung = true; s.nghiDen = Date.now() + NGHI_KHI_LOI_MS; }
      tra++;
      // hỏng tạm thời ⇒ giữ thể loại đã biết; CH Play trả lời rõ (có / không thấy) ⇒ thay
      await q(`insert into the_loai_ch_play(goi, the_loai, kq, het) values ($1, $2, $3, now() + $4::int * interval '1 hour')
        on conflict (goi) do update set the_loai = case when excluded.kq in ('co', 'khong_thay') then excluded.the_loai else the_loai_ch_play.the_loai end,
          kq = excluded.kq, het = excluded.het, tra_luc = now()`, [g, r.kq === "co" ? r.theLoai : null, r.kq, GIU_GIO[r.kq]]);
      if (r.kq === "co" && r.theLoai === "education") hoc.push(g);
    }
  };
  await Promise.all(Array.from({ length: SONG_SONG }, tho));
  let xep = 0;
  if (hoc.length) for (const m of await q<{ id: string; family_id: string }>(`select distinct d.id, d.family_id from devices d join app_may a on a.device_id = d.id
      where d.platform = 'android' and a.nha_phat_hanh = '${CAI_TU_CH_PLAY}' and a.muc = any($1::text[])
        and not exists (select 1 from app_rules r where r.family_id = d.family_id and r.muc = lower(a.muc))`, [hoc])) {
    try { xep += await tuXepAppHoc(m); } catch (e) { console.error("tự xếp app học (CH Play) lỗi", e); }
  }
  return { tra, xep };
}

/** Mọi lượt tra xếp một hàng ⇒ cả tiến trình không quá SONG_SONG yêu cầu cùng lúc, không tra trùng gói. */
function xepHang<T>(chay: () => Promise<T>): Promise<T> {
  s.soCho++;
  const p = s.hang.then(chay).finally(() => { s.soCho--; });
  s.hang = p.catch(() => {});
  return p;
}
/** Máy Android vừa gửi danh sách app ⇒ tra SAU khi đã trả lời máy; máy đã có lượt đang chờ thì không xếp thêm. Không ném lỗi. */
export function traSauPhanHoi(may: { id: string; platform: string }) {
  if (may.platform !== "android" || !layFetch()) return;
  const chay = async () => {
    if (s.mayCho.has(may.id)) return;
    s.mayCho.add(may.id);
    await xepHang(() => { s.mayCho.delete(may.id); return traTheLoaiChPlay(may.id); }).catch((e) => console.error("[ch-play] lượt tra lỗi", e));
  };
  try { after(chay); } catch { void chay(); }      // ngoài request Next (test, script) ⇒ chạy thẳng
}
/** Cron qua-han: dọn gói hết hạn không còn máy nào có, rồi tra bù. Đang có lượt khác chạy ⇒ bỏ qua (null), lượt cron sau làm. */
export async function traTheoCron() {
  if (s.soCho) return null;
  return xepHang(async () => {
    await q(`delete from the_loai_ch_play c where c.het <= now() and not exists (select 1 from app_may a where a.muc = c.goi)`);
    return traTheLoaiChPlay();
  });
}
/** Chỉ cho test: chờ các lượt đang xếp hàng xong. */
export const choTraXong = async () => { await s.hang; };
