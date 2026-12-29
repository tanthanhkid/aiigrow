// #1506: con xin cài một app trên Windows ⇒ Ba Mẹ đồng ý MỘT lần, con tải, cài, dùng lâu dài.
//  • «Cho cài app từ trang này» (dong-y / them-luon {choCaiApp: true} trên lời xin trang web) ⇒ bảng trang_cai: MỘT bộ cài ký số hợp lệ con tải từ trang đó
//    được cho luôn. Máy con (dịch vụ, không phải khay) kiểm chữ ký + kiểm tệp đúng là của trang rồi gửi xin-duyet kèm `trangCai`; máy chủ kiểm lại ở đây.
//  • Bộ cài Ba Mẹ đã đồng ý cài ra app cùng người ký ⇒ máy báo app-da-cai ⇒ app chính vào danh sách cùng nhóm với bộ cài. Mỗi lần đồng ý một app (bo_cai_app).
//  • Không ký, khác người ký, tệp / app thứ hai ⇒ xin riêng như thường. App giới hạn tuổi chưa được nhắc ở lần đồng ý ⇒ không tự thêm, con xin để Ba Mẹ được nhắc.
import { after } from "next/server";
import { one, q, tx, type Q } from "./db.ts";
import { bamBoCai, kyBoiCua } from "./bo-cai.ts";
import { baoThayDoi } from "./cho-thay-doi.ts";
import { canhBaoTuoi, tenAppGioiHan } from "./gioi-han-tuoi.ts";
import { allowlistHieuLuc, chuanMuc, datLuat, khoaDanhSachCon, laCongCuHeThong } from "./luat-app.ts";
import { ghiSuKien } from "./nhat-ky.ts";
import { nhomTuLoai } from "./chan-co-ban.ts";
import { timTepTai } from "./tim-tep-tai.ts";

const TRANG_CAI_NGAY = 7;
/** Số bản của một app cho theo băm được giữ cùng lúc (nhiều máy cập nhật lệch nhau). */
const BAN_APP_GIU = 3;
export type TrangCaiMay = { id: string; mien: string; url: string[]; /** địa chỉ gốc trên trang: máy tự đi theo chuyển hướng để đối chiếu tệp */ goc: string[]; /** đã có bộ cài dùng lượt này */ xong: boolean };

/** Ba Mẹ vừa đồng ý trang `mien` kèm «cho cài app từ trang này». Lời xin `yc` = mã lượt. Cùng giao dịch với datLuat. */
export async function taoTrangCai(t: Q, r: { id: string; child_id: string; gia_tri: string | null }, now: Date) {
  const mien = chuanMuc(r.gia_tri);
  // một trang một lượt đang mở: đồng ý lại ⇒ thay lượt cũ
  await t(`delete from trang_cai where child_id = $1 and (mien = $2 or het_han <= $3)`, [r.child_id, mien, now]);
  await t(`insert into trang_cai(id, child_id, mien, tao_luc, het_han) values ($1,$2,$3,$4,$5) on conflict (id) do nothing`,
    [r.id, r.child_id, mien, now, new Date(now.getTime() + TRANG_CAI_NGAY * 86_400_000)]);
  await t(`update children set co_trang_cai = true where id = $1`, [r.child_id]);
}

/** Tìm địa chỉ tải ngoài tên miền của trang, sau khi đã trả lời Ba Mẹ; có thì gõ cửa máy con. */
export async function timChoTrangCai(fam: string, id: string) {
  const g = await one<{ mien: string }>(`select mien from trang_cai where id = $1`, [id]);
  if (!g) return [];
  const { url, goc } = await timTepTai(g.mien);
  if (goc.length && (await q(`update trang_cai set url = $2, goc = $3 where id = $1 returning id`, [id, url, goc])).length) await baoThayDoi(fam);
  return url;
}
export function timSauPhanHoi(fam: string, id: string) {
  const chay = () => timChoTrangCai(fam, id).catch((e) => console.error("[trang-cai] tìm địa chỉ tải lỗi", e instanceof Error ? e.message : "?"));
  try { after(chay); } catch { void chay(); }      // ngoài request Next (test, script) ⇒ chạy thẳng
}

const SQL_TRANG_CON_CHO = `exists (select 1 from app_rules l join children c on c.id = g.child_id where l.family_id = c.family_id and l.child_id in ('', g.child_id) and l.muc = g.mien
    and l.loai in ('hoc', 'giai_tri') and (l.het is null or l.het > $2))
  and not exists (select 1 from app_rules l join children c on c.id = g.child_id where l.family_id = c.family_id and l.child_id = g.child_id and l.muc = g.mien and l.loai = 'loai_tru')`;

/** Lượt «cho cài app từ trang này» còn hạn, trang còn trong danh sách — đi ra `windows.trangCai` + `windows.web.tai`. Chỉ gọi khi children.co_trang_cai. */
export const trangCaiChoMay = async (con: string, now = new Date()): Promise<TrangCaiMay[]> =>
  (await q<{ id: string; mien: string; url: string[] | null; goc: string[] | null; sha256: string | null }>(
    `select g.id, g.mien, g.url, g.goc, g.sha256 from trang_cai g where g.child_id = $1 and g.het_han > $2 and ${SQL_TRANG_CON_CHO} order by g.tao_luc desc limit 20`, [con, now]))
    .map((g) => ({ id: g.id, mien: g.mien, url: g.url ?? [], goc: g.goc ?? [], xong: g.sha256 !== null }));

/** Bộ cài con tải từ trang Ba Mẹ đã cho cài ⇒ giữ lượt cho đúng tệp này. null = xin như thường. */
export async function giuTrangCai(con: string, b: { trangCai?: unknown; muc?: unknown; ten?: unknown; sha256?: unknown; kyBoi?: unknown }, now = new Date()) {
  const id = typeof b.trangCai === "string" ? b.trangCai : "";
  const muc = chuanMuc(b.muc), sha = bamBoCai(muc, b.sha256), ky = kyBoiCua(sha, b.kyBoi);
  if (!id || !sha || !ky || laCongCuHeThong(muc, b.ten)) return null;
  return tx(async (t) => {
    const g = (await t<{ id: string; mien: string; sha256: string | null; family_id: string; nam_sinh: number | null; tao_luc: Date }>(
      `select g.id, g.mien, g.sha256, g.tao_luc, c.family_id, c.nam_sinh from trang_cai g join children c on c.id = g.child_id
        where g.child_id = $1 and g.het_han > $2 and g.id = $3 and ${SQL_TRANG_CON_CHO} for update of g`, [con, now, id]))[0];
    if (!g || (g.sha256 !== null && g.sha256 !== sha)) return null;
    // Ba Mẹ đã bỏ qua / bỏ khỏi danh sách đúng tệp này sau khi cho trang ⇒ không tự cho lại
    if ((await t(`select 1 from requests where child_id = $1 and sha256 = $2 and coalesce(xu_ly_luc, created_at) >= $3 and trang_thai in ('bo_qua', 'tu_choi', 'dong_y', 'da_thuc_thi') limit 1`, [con, sha, g.tao_luc])).length) return null;
    if (tuoiChuaNhac([b.ten, muc], [g.mien], g.nam_sinh, now)) return null;
    const loai = (await t<{ loai: string }>(`select loai from app_rules where family_id = $1 and child_id in ('', $2) and muc = $3 and loai in ('hoc', 'giai_tri') order by child_id desc limit 1`,
      [g.family_id, con, g.mien]))[0];
    if (!loai) return null;
    await t(`update trang_cai set sha256 = $2, ky_boi = $3, dung_luc = $4 where id = $1`, [g.id, sha, ky, now]);
    return { id: g.id, fam: g.family_id, mien: g.mien, nhom: nhomTuLoai(loai.loai) };
  });
}

/** Có tên app giới hạn tuổi mà lần đồng ý trước (`daHoi`: trang, tên bộ cài) chưa nhắc Ba Mẹ. */
const tuoiChuaNhac = (ten: unknown[], daHoi: unknown[], namSinh: number | null, now: Date) => {
  const nhac = new Set(daHoi.map(tenAppGioiHan).filter(Boolean));
  return canhBaoTuoi(ten, namSinh, now).some((c) => !nhac.has(c.ten));
};

const trongThuMuc = (p: string, d: string) => !!d && p.startsWith(`${d}\\`);
/** Hai dòng app cùng tên exe là một app: exe này nằm trong thư mục của exe kia (bản cũ / bản mới). */
const cungCho = (a: string | null, b: string | null) => {
  const [x, y] = [a, b].map((p) => (p ?? "").toLowerCase().replace(/\//g, "\\")), dir = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf("\\")));
  return !!x && !!y && (trongThuMuc(x, dir(y)) || trongThuMuc(y, dir(x)));
};

/** Quyền theo TÊN tệp chỉ an toàn khi trên máy có đúng một app mang tên đó, và app đó do bộ cài này đưa vào: luật của máy mở cả thư mục cài theo tên.
 *  `coSan`: máy đã kiểm app có từ trước đúng là app của bộ cài (cùng người ký, trùng hẳn tên đã ký) — cài lại app Ba Mẹ từng gỡ. */
function viSaoKhongTheoTen(app: AppBao, tat: AppBao[], coSan: boolean, dongYLuc: Date) {
  if (tat.some((x) => x.khoa !== app.khoa && !cungCho(x.duong_dan, app.duong_dan))) return "trung_ten";
  return !coSan && (!app.dau_luc || new Date(app.dau_luc) < new Date(dongYLuc)) ? "co_tu_truoc" : null;
}
type AppBao = { khoa: string; muc: string; ten: string; duong_dan: string | null; dau_luc: Date | null };

/** Tệp con xin mở mang đúng tên exe một app KHÁC đang có trên máy của con ⇒ luật không được mang tên đó (mở nhầm thư mục app kia): dùng tên riêng theo băm. */
export async function mucCuaTep(con: string, muc: string, sha: string) {
  const co = await one(`select 1 from app_may a join devices d on d.id = a.device_id where lower(a.muc) = $2 and a.sha256 is distinct from $3
    and (d.child_id = $1 or exists (select 1 from device_children x where x.device_id = d.id and x.child_id = $1)) limit 1`, [con, muc, sha]);
  return co ? `tep-${sha.slice(0, 16)}.exe` : muc;
}

/** POST /api/device/app-da-cai {sha256, muc, khoa, ten?, kyBoi, coSan?, shaApp?, con?} — dịch vụ trên máy: bộ cài có băm này (Ba Mẹ đã đồng ý) vừa cài ra app `muc`, cùng người ký đã kiểm.
 *  → {them, lyDo?}. `them` = app đang trong danh sách nhờ lượt này. `shaApp`: tệp app không ghi tên nào để đối chiếu ⇒ chỉ cho đúng tệp đó theo băm, không cho theo tên. */
export async function appDaCai(con: string, mayId: string, b: { sha256?: unknown; muc?: unknown; ten?: unknown; kyBoi?: unknown; khoa?: unknown; coSan?: unknown; shaApp?: unknown }, now = new Date()) {
  const muc = chuanMuc(b.muc), sha = typeof b.sha256 === "string" && /^[0-9a-f]{64}$/i.test(b.sha256) ? b.sha256.toLowerCase() : "";
  const ky = typeof b.kyBoi === "string" ? b.kyBoi.trim().toLowerCase() : "";
  const khong = (lyDo: string) => ({ them: false as const, lyDo });
  const khoa = typeof b.khoa === "string" ? b.khoa.toLowerCase() : "";
  const shaApp = b.shaApp === undefined || b.shaApp === null ? null : bamBoCai(muc, b.shaApp);
  if (!muc || !sha || !ky || !khoa || (b.shaApp && !shaApp) || shaApp === sha) return khong("thieu");
  const fam = (await one<{ family_id: string }>(`select family_id from children where id = $1`, [con]))?.family_id;
  if (!fam) return khong("thieu");
  return tx(async (t) => {
    await khoaDanhSachCon(t, fam, con);
    const luat = (await t<{ muc: string; loai: string; nhom: string }>(`select muc, loai, nhom from app_rules where family_id = $1 and child_id = $2 and loai in ('hoc', 'giai_tri')
      and (het is null or het > $4) and $3 = any(bo_cai) order by muc limit 1`, [fam, con, sha, now]))[0];
    if (!luat) return khong("chua_duyet");
    const cu = (await t<{ muc: string; sha_app: string[] }>(`select muc, sha_app from bo_cai_app where child_id = $1 and sha256 = $2`, [con, sha]))[0];
    // app chỉ được cho theo băm vừa tự cập nhật (máy đã kiểm: cùng người ký, cùng tên tệp, cùng chỗ) ⇒ bản mới vào thay bản cũ nhất, Ba Mẹ không phải đồng ý lại
    const banMoi = cu?.muc === muc && cu.sha_app.length > 0 && shaApp !== null && !cu.sha_app.includes(shaApp);
    if (cu && !banMoi) return cu.muc === muc ? { them: true as const, muc } : khong("da_dung");
    // người ký phải trùng đúng lời xin Ba Mẹ đã đồng ý (có thể đã đồng ý ở máy khác của con)
    const xin = (await t<{ gia_tri: string; ten_app: string | null; trang: string | null; luc: Date }>(`select r.gia_tri, r.ten_app, r.trang_cai as trang, coalesce(r.xu_ly_luc, r.created_at) as luc from requests r
      where r.child_id = $1 and r.sha256 = $2 and r.loai = 'cai_app' and r.trang_thai in ('dong_y', 'da_thuc_thi') and lower(trim(r.ky_boi)) = $3 order by r.created_at desc limit 1`, [con, sha, ky]))[0];
    if (!xin) return khong("khac_nguoi_ky");
    const tat = await t<AppBao>(`select khoa, muc, ten, duong_dan, dau_luc from app_may where device_id = $1 and lower(muc) = $2`, [mayId, muc]);
    const app = tat.find((x) => x.khoa.toLowerCase() === khoa);
    if (!app) return khong("chua_thay");
    if (muc === luat.muc || laCongCuHeThong(muc, app.ten) || allowlistHieuLuc().includes(muc)) return khong("khong_can");
    const co = await t<{ child_id: string; loai: string }>(`select child_id, loai from app_rules where family_id = $1 and child_id in ('', $2) and muc = $3 and (het is null or het > $4) order by child_id desc`, [fam, con, muc, now]);
    if (co[0]?.loai === "loai_tru") return khong("ba_me_da_bo");
    const themBam = async (cuApp: string[]) => {
      const ds = [shaApp!, ...cuApp].slice(0, BAN_APP_GIU);
      // băm bộ cài đứng ngay sau: không bao giờ rơi khỏi mười chỗ của luật
      await t(`update app_rules set bo_cai = ($4::text[] || $5::text || array(select x from unnest(bo_cai) with ordinality u(x, i) where x <> $5 and x <> all($4::text[]) and x <> all($6::text[]) order by i))[1:10]
        where family_id = $1 and child_id = $2 and muc = $3`, [fam, con, luat.muc, ds, sha, cuApp]);
      return ds;
    };
    if (banMoi) {
      await t(`update bo_cai_app set sha_app = $3 where child_id = $1 and sha256 = $2`, [con, sha, await themBam(cu!.sha_app)]);
      return { them: true as const, muc };
    }
    let shaDaCho: string[] = [];
    if (!co.length) {
      const c = (await t<{ nam_sinh: number | null }>(`select nam_sinh from children where id = $1`, [con]))[0];
      if (tuoiChuaNhac([app.ten, muc], [xin.gia_tri, xin.ten_app, xin.trang], c?.nam_sinh ?? null, now)) return khong("can_xac_nhan_tuoi");
      if (shaApp) shaDaCho = await themBam([]);
      else {
        const vi = viSaoKhongTheoTen(app, tat, b.coSan === true, xin.luc);
        if (vi) return khong(vi);
        await datLuat(fam, { con, muc, ten: app.ten, loai: luat.loai, nhom: luat.nhom }, t);
      }
      await ghiSuKien(fam, "dong_y_yeu_cau", { loai: "cai_app", gia_tri: app.ten, nhom: nhomTuLoai(luat.loai), theo_bo_cai: true }, { con, may: mayId }, t);
    }
    await t(`insert into bo_cai_app(child_id, sha256, muc, tao_luc, sha_app) values ($1,$2,$3,$4,$5) on conflict do nothing`, [con, sha, muc, now, shaDaCho]);
    // bộ cài và app cùng tên ⇒ một dòng trong danh sách của Ba Mẹ, bỏ dòng đó là bỏ cả hai
    await t(`update app_rules set ten = $4 where family_id = $1 and child_id = $2 and muc = $3`, [fam, con, luat.muc, app.ten.slice(0, 80)]);
    return { them: true as const, muc };
  }).then(async (kq) => { if (kq.them) await baoThayDoi(fam); return kq; });
}
