// Máy con «mất mạng hôm nay» — một nguồn cho Cần Ba Mẹ để ý, Hôm nay con dùng gì, trạng thái máy (hien-thi-may.ts).
import { one, q } from "./db.ts";
import { dauNgayUtc, gioDiaPhuong } from "./gio.ts";
import { sqlMayCoBe } from "./hien-thi-may.ts";

/** Máy im lặng quá chừng này (phút) trong hôm nay ⇒ «mất mạng». Agent nhịp 30–120 giây nên 10 phút là chắc. */
const MAT_MANG_PHUT = 10;
/** Nền có nhịp nền đều đặn (iPhone/iPad không chạy nền liên tục ⇒ im lặng không có nghĩa là mất mạng). */
const NEN_NHIP_DEU = ["windows", "mac", "android"];
/** iPhone / iPad: nhịp 3 phút khi app đang mở + 1 phút dư. */
const IOS_CHO_PHUT = 4;

/** `coBe`: máy còn ít nhất một bé được dùng (#1282) — false ⇒ không phải thông báo (canDeY bỏ, `conId` null nên Hôm nay của bé không hiện). */
export type MayMatMang = { mayId: string; ten: string; nen: string; conId: string | null; tenCon: string | null; tu: string; phut: number; coBe: boolean };

/** Máy con mất mạng HÔM NAY: đã liên lạc trong hôm nay (giờ nhà) mà im lặng > MAT_MANG_PHUT, không phải tắt / ngủ sạch (agent báo trước).
 *  Máy dùng chung tính cho bé đang dùng (devices.con_dang_dung). #1282: vẫn trả máy không còn bé nào dùng (trạng thái màn Máy cần) nhưng `coBe` false, `conId` null. */
export async function mayMatMang(fam: string, now = new Date()): Promise<MayMatMang[]> {
  const tz = (await one<{ tz: string }>(`select tz from families where id = $1`, [fam]))?.tz ?? "Asia/Ho_Chi_Minh";
  const dau = dauNgayUtc(gioDiaPhuong(now, tz).ngay, tz);
  const ds = await q<{ id: string; name: string; platform: string; child_id: string | null; con_dang_dung: string | null; last_seen: Date; tat_luc: Date | null;
    ten_con: string | null; co_be: boolean }>(
    `select d.id, d.name, d.platform, d.child_id, d.con_dang_dung, d.last_seen, t.tat_luc, c.ten as ten_con, ${sqlMayCoBe("d")} as co_be
       from devices d left join tuan_thu_may t on t.device_id = d.id left join children c on c.id = coalesce(d.child_id, d.con_dang_dung)
      where d.family_id = $1 and d.last_seen is not null and d.last_seen >= $2 and d.last_seen < $3 and d.platform = any($4::text[])
      order by d.last_seen desc`, [fam, dau, new Date(now.getTime() - MAT_MANG_PHUT * 60_000), NEN_NHIP_DEU]);
  return ds.filter((d) => !(d.tat_luc && new Date(d.last_seen).getTime() <= new Date(d.tat_luc).getTime() + 60_000))
    .map((d) => ({ mayId: d.id, ten: d.name, nen: d.platform, conId: d.co_be ? d.child_id ?? d.con_dang_dung : null, tenCon: d.co_be ? d.ten_con : null,
      tu: new Date(d.last_seen).toISOString(), phut: Math.floor((now.getTime() - new Date(d.last_seen).getTime()) / 60_000), coBe: !!d.co_be }));
}


/** #967: máy (của một Con, hoặc đúng một máy) đang im lặng quá MAT_MANG_PHUT ⇒ lệnh khoá / mở vừa gửi chưa tới — app báo «Đã gửi — <máy> sẽ nhận khi có mạng»
 *  thay vì «Đã mở lại máy». Không giới hạn trong hôm nay (máy im từ hôm qua cũng chưa nhận). Máy chưa liên lạc lần nào không tính.
 *  #1071 iPhone / iPad chỉ nhận lệnh khi AiiGrow trên máy đó đang mở (nhịp 3 phút) hoặc iOS cho chạy nền ⇒ quá IOS_CHO_PHUT không thấy nhịp = chưa nhận,
 *  không báo «Đã khoá». → tên máy. */
export async function mayChoMang(fam: string, o: { con?: string; may?: string }, now = new Date()): Promise<string[]> {
  const ds = await q<{ name: string }>(
    `select d.name from devices d where d.family_id = $1 and d.last_seen is not null
        and ((d.last_seen < $2 and d.platform = any($3::text[])) or (d.last_seen < $5 and d.platform = 'ios'))
        and ${o.may ? "d.id = $4" : "(d.child_id = $4 or exists (select 1 from device_children x where x.device_id = d.id and x.child_id = $4))"}
      order by d.created_at`, [fam, new Date(now.getTime() - MAT_MANG_PHUT * 60_000), NEN_NHIP_DEU, o.may ?? o.con ?? "",
      new Date(now.getTime() - IOS_CHO_PHUT * 60_000)]);
  return ds.map((d) => d.name);
}
