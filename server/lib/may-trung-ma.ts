// #1336 «hai máy trùng maMay»: ma_may = băm định danh hệ điều hành (Windows: MachineGuid) — hai máy cài từ cùng một ảnh ghost / clone có CÙNG
// ma_may (và thường cùng tên máy), nên trùng ma_may KHÔNG đủ để kết luận «chính máy này ghép lại». Máy chủ không phân biệt được lúc ghép, nhưng
// phân biệt được SAU đó: ghép lại trên cùng một máy ghi đè token cũ ⇒ token cũ không bao giờ được dùng nữa; token cũ còn gọi tới sau khi máy mới
// đã đồng bộ (và qua vài phút đệm cho dịch vụ cũ dừng hẳn) ⇒ là một máy khác. Vì vậy:
//   • cùng nhà, khác Con hoặc khác tên máy lúc ghép ⇒ GIỮ cả hai dòng. Nếu thật ra là một máy, dòng cũ im > 30 ngày thì cron cất (donMayGhepLai),
//     hoặc Ba Mẹ xoá hẳn sau 24 giờ im (lenh-may.ts › banGhepLai).
//   • còn lại (ghép lại bình thường, hoặc máy sang nhà khác) ⇒ CẤT dòng cũ vào may_tam_go: rời danh sách + token 401 như gỡ máy, nhưng máy cũ còn
//     gọi bằng token đó sau khi máy mới đã đồng bộ ⇒ tự về đúng nhà cũ của nó (khoiPhucMay).
// Không mở quyền cho nhà cũ lên máy đã chuyển: dòng khôi phục chỉ điều khiển được agent đang giữ token cũ; máy đã ghép sang nhà mới giữ token mới.
import { q, tx, type Q } from "./db.ts";
import { sha } from "./auth.ts";
import { chuanHoaTen, daDongBo, GHEP_LAI_MS, mayTuToken, type May } from "./gia-dinh.ts";
import { ghiNoi, idConMay } from "./may-nhieu-con.ts";
import { canhBao, ghiSuKien } from "./nhat-ky.ts";

/** Khoảng đệm sau lúc cất: dịch vụ CŨ của chính máy vừa ghép lại có thể còn một lượt gọi dở bằng token cũ dù token mới đã đồng bộ (cấu hình đọc đầu
 *  lượt, bộ cài chưa dừng dịch vụ) ⇒ chưa tính là máy khác. Máy khác thật thì gọi đều mỗi phút nên chỉ về trễ chừng này. */
export const DEM_KHOI_PHUC_MS = 5 * 60_000;

type MayCu = { id: string; family_id: string; child_id: string | null; name: string };

/** Cất một dòng máy (đã khoá dòng trong `t`) vào may_tam_go rồi xoá khỏi devices. `xin`: id lời xin đã chuyển sang máy mới (trả lại khi khôi phục). */
async function catMay(t: Q, m: MayCu, moi: string, now: Date, xin: string[] = []) {
  const con = await idConMay(m.id, t);
  await t(`insert into may_tam_go(device_id, family_id, token_hash, may, tuan_thu, con_ds, xin_ds, moi_id, luc)
           select d.id, d.family_id, d.token_hash, to_jsonb(d), (select to_jsonb(x) from tuan_thu_may x where x.device_id = d.id), $2::text::jsonb, $3::text::jsonb, $4::text, $5::timestamptz
             from devices d where d.id = $1
           on conflict (device_id) do update set family_id = excluded.family_id, token_hash = excluded.token_hash, may = excluded.may,
             tuan_thu = excluded.tuan_thu, con_ds = excluded.con_ds, xin_ds = excluded.xin_ds, moi_id = excluded.moi_id, luc = excluded.luc`,
    [m.id, JSON.stringify(con), JSON.stringify(xin), moi, now]);
  await t(`update lenh_may set trang_thai = 'huy' where device_id = $1 and trang_thai = 'cho'`, [m.id]);
  await t(`delete from devices where id = $1`, [m.id]);
}

/** Ghi lại một dòng từ bản chụp, CHỈ các cột bản chụp có: cột thêm vào bảng sau lúc chụp nhận giá trị mặc định (ghi null thì cột `not null` báo lỗi). */
async function ghiBanChup(t: Q, bang: "devices" | "tuan_thu_may", dong: Record<string, unknown>) {
  const cot = (await t<{ column_name: string }>(`select column_name from information_schema.columns where table_schema = current_schema() and table_name = $1`, [bang]))
    .map((x) => x.column_name).filter((c) => c in dong).map((c) => `"${c}"`).join(", ");
  await t(`insert into ${bang}(${cot}) select ${cot} from jsonb_populate_record(null::${bang}, $1::text::jsonb)`, [JSON.stringify(dong)]);
}

/** Máy vừa ghép (`moi`) mang `maMay` ⇒ xử lý các dòng KHÁC cùng ma_may (xem đầu tệp). Nhà cũ có sự kiện + cảnh báo «may_chuyen_nha», KHÔNG lộ nhà
 *  mới. → số dòng giữ lại vì là máy khác (cùng nhà). */
export async function thuHoiMayCu(t: Q, maMay: string, moi: { id: string; fam: string; ten: string; dsCon: string[] }, now: Date) {
  // ten_ghep null = máy ghép trước #1336 ⇒ lấy tên trong sự kiện ghép (devices.name có thể đã được Ba Mẹ đổi)
  const cu = await t<MayCu & { ten_goc: string | null }>(
    `select d.id, d.family_id, d.child_id, d.name, coalesce(d.ten_ghep, (select e.chi_tiet->>'ten' from events e
        where e.family_id = d.family_id and e.device_id = d.id and e.loai = 'ghep_may' order by e.created_at desc limit 1)) as ten_goc
       from devices d where d.ma_may = $1 and d.id <> $2 for update of d`, [maMay, moi.id]);
  const gon = (s: string) => chuanHoaTen(s).toLowerCase();
  let giu = 0;
  for (const m of cu) {
    const cungNha = m.family_id === moi.fam;
    let xin: string[] = [];
    if (cungNha) {
      const conCu = await idConMay(m.id, t);
      const khacCon = conCu.length > 0 && moi.dsCon.length > 0 && !conCu.some((c) => moi.dsCon.includes(c));
      if (khacCon || (m.ten_goc && gon(m.ten_goc) !== gon(moi.ten))) { giu++; continue; }
      // dòng cất trước đó đang chờ máy `m` đồng bộ ⇒ nay chờ máy mới. Làm TRƯỚC khi khoá requests: cùng thứ tự khoá với khoiPhucMay (không kẹt khoá)
      await t(`update may_tam_go set moi_id = $2 where moi_id = $1`, [m.id, moi.id]);
      // #1035: cùng nhà ghép lại ⇒ lời xin đang chờ của bản cũ chuyển sang máy mới (không bị coi là «máy đã gỡ» rồi huỷ)
      xin = (await t<{ id: string }>(`update requests set device_id = $2 where device_id = $1 and trang_thai = 'cho' returning id`, [m.id, moi.id])).map((r) => r.id);
    }
    await catMay(t, m, moi.id, now, xin);
    await ghiSuKien(m.family_id, "may_chuyen_nha", { ten: m.name, ...(cungNha ? { cungNha: true } : {}) }, { con: m.child_id, may: m.id }, t);
    await canhBao(m.family_id, "may_chuyen_nha", cungNha ? "thong_tin" : "chu_y",
      cungNha ? `${m.name} vừa được ghép lại — bản cũ đã bỏ khỏi danh sách`
        : `${m.name} đã ghép sang tài khoản khác — AiiGrow không còn quản lý máy này cho nhà mình`,
      { con: m.child_id, may: m.id, khoa: `chuyen_nha:${m.id}` }, t);
  }
  return giu;
}

/** Token không có trong devices nhưng thuộc một dòng đã cất ⇒ máy đó vẫn đang chạy = máy KHÁC với máy ghép sau ⇒ đưa lại đúng nhà cũ, Con cũ, cùng
 *  id + token (agent không phải làm gì). Chỉ sau DEM_KHOI_PHUC_MS và khi máy mới đã đồng bộ (hoặc không còn dòng, hoặc đã quá hạn ghép lại #685): trước đó có thể là dịch vụ
 *  cũ của chính máy đang cài, chưa kịp dừng. Không khôi phục ⇒ undefined (401 như cũ). */
export async function khoiPhucMay(token: string, now = new Date()): Promise<May | undefined> {
  const h = sha(token);
  await tx(async (t) => {
    const r = (await t<{ device_id: string; family_id: string; may: Record<string, unknown>; tuan_thu: Record<string, unknown> | null; con_ds: string[]; xin_ds: string[];
      moi_id: string; luc: Date }>(`select * from may_tam_go where token_hash = $1 for update`, [h]))[0];
    if (!r) return;                                              // token lạ, hoặc yêu cầu song song vừa khôi phục xong (đọc lại devices ở dưới)
    if (now.getTime() - new Date(r.luc).getTime() < DEM_KHOI_PHUC_MS) return;
    const moi = (await t<{ id: string; status: unknown }>(`select id, status from devices where id = $1`, [r.moi_id]))[0];
    if (moi && now.getTime() - new Date(r.luc).getTime() <= GHEP_LAI_MS && !(await daDongBo(moi.id, moi.status, t))) return;
    await t(`delete from may_tam_go where device_id = $1`, [r.device_id]);
    // family_id lấy ở cột (nhà có thể đã gộp sang nhà mời — thanh-vien.ts); Con, phiên, danh sách app dựng lại bên dưới / ở lần đồng bộ kế
    const may = { ...r.may, family_id: r.family_id, child_id: null, dung_chung: true, con_dang_dung: null, dang_nhap_luc: null, ba_me_den: null, ba_me_tu: null,
      app_bam: null, app_luc: null, app_dau_luc: null };
    await ghiBanChup(t, "devices", may);
    if (r.tuan_thu) await ghiBanChup(t, "tuan_thu_may", { ...r.tuan_thu, family_id: r.family_id });
    const con = (await t<{ id: string }>(`select id from children where family_id = $1 and id = any($2::text[])`, [r.family_id, r.con_ds])).map((x) => x.id);
    await ghiNoi(t, { id: r.device_id, family_id: r.family_id }, con);
    await t(`update requests set device_id = $1 where id = any($2::text[]) and device_id = $3 and trang_thai = 'cho'`, [r.device_id, r.xin_ds, r.moi_id]);
    // cảnh báo «đã ghép sang tài khoản khác / ghép lại» là báo nhầm ⇒ bỏ (khoá theo máy: giữ lại thì lần chuyển nhà thật sau này không báo được)
    await t(`delete from alerts where family_id = $1 and khoa = $2`, [r.family_id, `chuyen_nha:${r.device_id}`]);
    const o = { con: con.length === 1 ? con[0] : null, may: r.device_id }, ten = String(r.may.name ?? "Máy");
    await ghiSuKien(r.family_id, "may_tro_lai", { ten, trungMa: true }, o, t);
    await canhBao(r.family_id, "may_tro_lai", "thong_tin", `${ten} vẫn đang chạy AiiGrow — đã đưa lại vào danh sách máy của nhà mình`,
      { ...o, khoa: `noi_lai:${r.device_id}:${new Date(r.luc).getTime()}` }, t);
  });
  return mayTuToken(token);
}

const NGAY_IM = 30;
/** Cron hằng ngày: dòng được giữ vì khác Con / khác tên nhưng không liên lạc lần nào kể từ khi máy trùng ma_may ghép vào (10 phút đệm: dịch vụ cũ chưa
 *  dừng lúc cài) và đã im > 30 ngày ⇒ nhiều khả năng là chính máy đó ghép lại ⇒ cất. Đoán sai (máy cất tủ lâu) thì máy bật lên là tự về. → số dòng. */
export async function donMayGhepLai(now = new Date()) {
  return tx(async (t) => {
    const ds = await t<MayCu & { moi: string }>(
      `select * from (select d.id, d.family_id, d.child_id, d.name, greatest(d.last_seen, d.created_at, (select x.nhip_cuoi from tuan_thu_may x where x.device_id = d.id)) as cuoi,
            (select m.id from devices m where m.ma_may = d.ma_may and m.family_id = d.family_id and m.id <> d.id and m.created_at > d.created_at and m.status <> '{}'::jsonb
                and m.created_at + interval '10 minutes' > greatest(d.last_seen, d.created_at, (select x.nhip_cuoi from tuan_thu_may x where x.device_id = d.id))
              order by m.created_at desc limit 1) as moi
          from devices d where d.ma_may is not null) k
        where k.moi is not null and k.cuoi < $1 order by k.id limit 500`, [new Date(now.getTime() - NGAY_IM * 86_400_000)]);
    for (const m of ds) {
      await catMay(t, m, m.moi, now);
      await ghiSuKien(m.family_id, "may_chuyen_nha", { ten: m.name, cungNha: true, imLau: true }, { con: m.child_id, may: m.id }, t);
      await canhBao(m.family_id, "may_chuyen_nha", "thong_tin", `${m.name} im hơn ${NGAY_IM} ngày và đã có bản ghép sau — đã bỏ khỏi danh sách. Nếu là máy khác, bật máy lên là tự hiện lại`,
        { con: m.child_id, may: m.id, khoa: `chuyen_nha:${m.id}` }, t);
    }
    return ds.length;
  });
}

/** Cron: dòng đã cất quá 180 ngày không được gọi lại ⇒ xoá hẳn. */
export const donMayTamGo = (now = new Date()) => q(`delete from may_tam_go where luc < $1`, [new Date(now.getTime() - 180 * 86_400_000)]);
