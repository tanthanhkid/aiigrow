// #1359: «đánh thức» app AiiGrow trên iPhone/iPad của Con bằng push IM LẶNG để máy gửi nhịp ngay.
// Vì sao cần: iOS chỉ cho app chạy nền khi iOS muốn (BGAppRefresh — vài chục phút tới vài giờ). Con tắt quyền Thời gian sử dụng trong Cài đặt
// lúc app nằm nền ⇒ không có nhịp nào báo «quyenQuanLy: false» cho tới lần iOS cho chạy / con mở app ⇒ Ba Mẹ không được báo (test 17/12, build 115).
// Cách làm: cron /api/cron/mat-nhip (mỗi 5 phút — scripts/vps/aiigrow.cron) gọi `danhThucIos`: máy iOS có token APNs (app gửi kèm nhịp,
// ios-may.ts › ios.tokenNen) mà đã DANH_THUC_PHUT phút không báo về và chưa đánh thức trong DANH_THUC_PHUT phút ⇒ gửi push im lặng
// (push.ts › guiApnsNen). App thức dậy ⇒ một lượt đồng bộ ⇒ nhịp mang trạng thái quyền ⇒ tuan-thu.ts › nhanNhip đẩy thông báo về điện thoại Ba Mẹ.
// Máy im quá IM_TOI_DA_NGAY ngày thôi đánh thức (máy cất đi / app đã xoá — APNs trả 410 thì xoá token luôn). Máy đang có lệnh gỡ ⇒ không đánh thức.
import { q } from "./db.ts";
import { guiDanhThuc } from "./push.ts";

/** Máy im bao lâu thì đánh thức, và khoảng cách tối thiểu giữa hai lần đánh thức một máy (iOS tự giới hạn vài lần / giờ). */
export const DANH_THUC_PHUT = 10;
export const IM_TOI_DA_NGAY = 3;

/** → số máy đã gửi push đánh thức. Không ném lỗi (cron gọi cùng quetMatNhip). */
export async function danhThucIos(now = new Date()): Promise<number> {
  try {
    const moc = new Date(now.getTime() - DANH_THUC_PHUT * 60_000);
    const ds = await q<{ id: string; token: string; moi: string | null }>(
      `select d.id, d.status->'ios'->>'tokenNen' as token, d.status->'ios'->>'moiTruongNen' as moi
       from devices d left join tuan_thu_may t on t.device_id = d.id
       where d.platform = 'ios' and d.status->'ios'->>'tokenNen' is not null
         and coalesce(d.last_seen, t.nhip_cuoi) < $1::timestamptz and coalesce(d.last_seen, t.nhip_cuoi) > $2::timestamptz
         and (d.status->'ios'->>'danhThucLuc' is null or (d.status->'ios'->>'danhThucLuc')::timestamptz < $1::timestamptz)
         and not exists (select 1 from lenh_may l where l.device_id = d.id and l.loai = 'go' and l.trang_thai = 'cho')`,
      [moc, new Date(now.getTime() - IM_TOI_DA_NGAY * 86_400_000)]);
    let so = 0;
    for (const d of ds) {
      const kq = await guiDanhThuc(d.token, d.moi === "sandbox" ? "sandbox" : "production");
      // ghi lúc đánh thức vào status.ios (nhịp kế tiếp ghi đè cả `ios` ⇒ tự xoá); token chết ⇒ bỏ token, thôi đánh thức
      await q(kq === "chet"
        ? `update devices set status = jsonb_set(status, '{ios}', (status->'ios') - 'tokenNen' - 'moiTruongNen' - 'danhThucLuc') where id = $1`
        : `update devices set status = jsonb_set(status, '{ios,danhThucLuc}', to_jsonb($2::text)) where id = $1`,
        kq === "chet" ? [d.id] : [d.id, now.toISOString()]);
      if (kq === "ok") so++;
    }
    return so;
  } catch (e) {
    console.error("danh thuc ios loi:", e instanceof Error ? e.message : e);
    return 0;
  }
}
