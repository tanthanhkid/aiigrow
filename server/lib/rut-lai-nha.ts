// #928 «Nhận lời mời người nhà an toàn» (Cách 2): rút lại trong 7 ngày, từ chối lời mời, máy mồ côi.
//
// Rút lại: «Mang các bé theo» / «Bỏ nhà cũ» (thanh-vien.ts › nhanLoiMoi) KHÔNG xoá nhà cũ ngay — dòng families nhà cũ ở lại làm «vỏ» với
//   cho_xoa_den = lúc nhận + 7 ngày; bản chụp (bảng rut_lai_nha) ghi đủ khoá dòng đã chuyển để đưa về đúng chỗ:
//   • «bo»: nhà cũ giữ nguyên mọi thứ (bé, luật, sổ sao…) — chỉ người lớn rời đi ⇒ rút lại = đưa người về, bỏ mốc xoá.
//   • «mang_theo»: mọi bảng trong BANG_CHUYEN_NHA đã đổi family_id sang nhà mời ⇒ rút lại đổi về những dòng có khoá trong bản chụp
//     + mọi dòng gắn các bé / máy đã mang theo (dòng mới sinh ở nhà mời trong 7 ngày của chính các bé đó cũng về theo bé);
//     luật app của nhà cũ (kể cả luật «cả nhà» đã tách thành luật riêng từng bé) ghi lại nguyên văn từ bản chụp; dns_gia_dinh về nếu đã chuyển.
//   Quá 7 ngày ⇒ cron (xoa-tai-khoan.ts › chayDonKiemToan › donNhaChoXoa) xoá hẳn vỏ nhà cũ như xoá gia đình.
// Từ chối: «Không nhận, ở lại nhà của tôi» ⇒ lời mời đánh dấu huy_luc + tu_choi_luc (link không dùng lại được), nhà mời có sự kiện «tu_choi_loi_moi».
// Máy mồ côi: máy còn ghép mà (a) nhà không còn người lớn nào quản lý, hoặc (b) nhà không còn bé nào ⇒ trạng thái an toàn
//   ((b) bỏ nối ⇒ máy dùng chung chờ Ba Mẹ gán: Policy không bé — chỉ app hệ thống; (a) máy giữ nguyên luật của bé, không mở thêm — không khoá cứng
//   vì nhà đó không còn ai mở / gỡ được) + báo Ba Mẹ
//   (cảnh báo trong app + push; nhà không còn người lớn ⇒ báo người lớn đã rời nhà đó, ở nhà hiện tại của họ). Báo một lần mỗi máy (khoá alerts).
import { newId, q, tx, type Q } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { ghiSuKien, canhBao } from "./nhat-ky.ts";
import { ghiKiemToan, damBaoBang } from "./admin.ts";
import { xoaGiaDinhTrongTx } from "./xoa-gia-dinh.ts";
import { dongBoCotCu } from "./may-nhieu-con.ts";
import { baoThayDoi } from "./cho-thay-doi.ts";
import { guiPushChoBaMe } from "./push.ts";
import type { BaMe } from "./auth.ts";

const RUT_LAI_NGAY = 7;
const NGAY_MS = 86_400_000;

/** Khoá dòng của từng bảng chuyển nhà (bản chụp lưu giá trị cột này dạng text). Bảng thiếu ở đây ⇒ rut-lai-928.test.ts đỏ. */
export const KHOA_BANG: Record<string, string> = {
  children: "id", devices: "id", device_children: "device_id", tasks: "id", rewards: "id", vouchers: "id", quy_gd: "id", app_theo_ten: "child_id",
  pair_codes: "code", exceptions: "id", events: "id", messages: "id", ho_tro: "id", may_log: "id", lenh_may: "id", goi_cai: "token_hash",
  tuan_thu_may: "device_id", dns_thiet_bi: "id", may_tam_go: "device_id", ke_hoach: "id", alerts: "id",
};
/** Cột trỏ tới bé / máy: dòng có cột này trỏ vào bé / máy đã mang theo thì về theo khi rút lại (kể cả dòng sinh sau ở nhà mời). */
const COT_BE = ["child_id", "giao_cho"], COT_MAY = ["device_id"];

type LuatApp = { child_id: string; muc: string; ten: string; loai: string; nhom: string; het: string | null };
type ChupNha = { be: string[]; may: string[]; khoa: Record<string, string[]>; luat: LuatApp[]; dns: boolean; moiHuy?: string[] };
type DongRut = { id: string; parent_id: string; nha_cu: string; nha_moi: string; kieu: "mang_theo" | "bo"; vai_cu: string; chup: ChupNha;
  tao_luc: Date; het_luc: Date; rut_luc: Date | null };

/** Bảng + cột mà bảng có (đọc information_schema một lần mỗi giao dịch gọi). */
async function cotCuaBang(t: Q, bang: readonly string[]) {
  const r = await t<{ table_name: string; column_name: string }>(`select table_name, column_name from information_schema.columns
    where table_schema = current_schema() and table_name = any($1::text[])`, [[...bang]]);
  const m = new Map<string, Set<string>>();
  for (const x of r) { if (!m.has(x.table_name)) m.set(x.table_name, new Set()); m.get(x.table_name)!.add(x.column_name); }
  return m;
}

/** Chụp nhà cũ TRƯỚC khi «Mang các bé theo» chuyển dữ liệu (gọi trong giao dịch nhận lời mời). */
export async function chupTruocMangTheo(t: Q, cu: string, moi: string, bang: readonly string[]): Promise<ChupNha> {
  const be = (await t<{ id: string }>(`select id from children where family_id = $1`, [cu])).map((x) => x.id);
  const may = (await t<{ id: string }>(`select id from devices where family_id = $1`, [cu])).map((x) => x.id);
  const khoa: Record<string, string[]> = {};
  const cot = await cotCuaBang(t, [...bang, "alerts"]);
  for (const b of [...bang, "alerts"]) {
    const k = KHOA_BANG[b];
    if (!k) throw new LoiNghiepVu("bang_chua_khai_bao", `Bảng ${b} chưa khai báo khoá để rút lại — báo AiiGrow`, 500);
    // dòng gắn bé / máy đang mang theo về theo bé / máy (dua_ve) ⇒ chỉ chụp khoá dòng KHÔNG gắn bé / máy hiện có (bản chụp nhỏ — may_log, events
    // của máy đang dùng không vào đây; dòng của máy đã gỡ / bé đã xoá trước đó vẫn chụp để về đủ)
    const be0 = COT_BE.filter((x) => cot.get(b)?.has(x)), may0 = COT_MAY.filter((x) => cot.get(b)?.has(x));
    const loc = b === "children" || b === "devices" ? ""
      : [...be0.map((x) => ` and (${x} is null or not (${x} = any($2::text[])))`), ...may0.map((x) => ` and (${x} is null or not (${x} = any($3::text[])))`)].join("");
    khoa[b] = (await t<{ k: string }>(`select ${k}::text as k from ${b} where family_id = $1${loc} and $2::text[] is not null and $3::text[] is not null`,
      [cu, be, may])).map((x) => x.k);
  }
  const luat = await t<LuatApp>(`select child_id, muc, ten, loai, nhom, het::text as het from app_rules where family_id = $1`, [cu]);
  const dns = (await t(`select 1 from dns_gia_dinh where family_id = $1`, [cu])).length > 0
    && (await t(`select 1 from dns_gia_dinh where family_id = $1`, [moi])).length === 0;
  return { be, may, khoa, luat, dns };
}

/** Ghi bản chụp + đặt mốc xoá vỏ nhà cũ (cùng giao dịch nhận lời mời). → hạn rút lại. */
export async function ghiRutLai(t: Q, o: { parent: string; cu: string; moi: string; kieu: "mang_theo" | "bo"; vaiCu: string; chup: ChupNha | null }, now = new Date()) {
  const het = new Date(now.getTime() + RUT_LAI_NGAY * NGAY_MS);
  // vỏ nhà cũ: lời mời còn chờ huỷ (ghi lại để rút lại thì mở lại), mã ghép / gói cài chưa dùng hết hạn ⇒ không ai / máy nào vào vỏ nhà
  const moiHuy = (await t<{ id: string }>(`update loi_moi set huy_luc = $2 where family_id = $1 and dung_luc is null and huy_luc is null returning id`, [o.cu, now])).map((x) => x.id);
  await t(`update pair_codes set expires_at = least(expires_at, $2) where family_id = $1 and used_at is null`, [o.cu, now]);
  await t(`update goi_cai set expires_at = least(expires_at, $2) where family_id = $1 and used_at is null`, [o.cu, now]);
  o = { ...o, chup: { ...(o.chup ?? { be: [], may: [], khoa: {}, luat: [], dns: false }), moiHuy } };
  // lần nhận trước còn treo (vd nhận tiếp lời mời khác) không rút được nữa — chỉ lần mới nhất
  await t(`update rut_lai_nha set het_luc = least(het_luc, $2) where parent_id = $1 and rut_luc is null`, [o.parent, now]);
  await t(`insert into rut_lai_nha(id, parent_id, nha_cu, nha_moi, kieu, vai_cu, chup, tao_luc, het_luc) values ($1,$2,$3,$4,$5,$6,$7::text::jsonb,$8,$9)`,
    [newId(), o.parent, o.cu, o.moi, o.kieu, o.vaiCu, JSON.stringify(o.chup ?? { be: [], may: [], khoa: {}, luat: [], dns: false }), now, het]);
  await t(`update families set cho_xoa_den = $2 where id = $1`, [o.cu, het]);
  return het;
}

async function dongRutLai(t: Q, bm: { id: string }, now: Date, khoa = false) {
  return (await t<DongRut>(`select * from rut_lai_nha where parent_id = $1 and rut_luc is null and het_luc > $2 order by tao_luc desc limit 1${khoa ? " for update" : ""}`,
    [bm.id, now]))[0];
}

/** Người `bm` còn rút lại được về nhà cũ từ nhà hiện tại? */
export const coRutLai = async (bm: { id: string; family_id: string }, now = new Date()) => (await dongRutLai(q, bm, now))?.nha_moi === bm.family_id;

/** GET moi/rut-lai — lần nhận lời mời còn rút lại được (null nếu không): app hiện «Về lại nhà cũ» ở Cả nhà. */
export async function xemRutLai(bm: BaMe, now = new Date()) {
  const r = await dongRutLai(q, bm, now);
  if (!r || r.nha_moi !== bm.family_id) return null;
  const f = (await q<{ ten: string }>(`select ten from families where id = $1`, [r.nha_cu]))[0];
  if (!f) return null;
  const soBe = r.kieu === "mang_theo" ? r.chup.be.length : Number((await q<{ n: string }>(`select count(*) as n from children where family_id = $1`, [r.nha_cu]))[0].n);
  const soMay = r.kieu === "mang_theo" ? r.chup.may.length : Number((await q<{ n: string }>(`select count(*) as n from devices where family_id = $1`, [r.nha_cu]))[0].n);
  return { kieu: r.kieu, tenNhaCu: f.ten, soBe, soMay, hetLuc: new Date(r.het_luc).toISOString(),
    conNgay: Math.max(1, Math.ceil((new Date(r.het_luc).getTime() - now.getTime()) / NGAY_MS)) };
}

/** POST moi/rut-lai — về lại nhà cũ đúng như trước lúc nhận lời mời (trong 7 ngày). */
export async function rutLai(bm: BaMe, now = new Date()) {
  await damBaoBang();
  const kq = await tx(async (t) => {
    const r = await dongRutLai(t, bm, now, true);
    const toi = (await t<{ family_id: string }>(`select family_id from parents where id = $1 and vai <> 'roi' for update`, [bm.id]))[0];
    if (!r || !toi || toi.family_id !== r.nha_moi)
      throw new LoiNghiepVu("khong_rut_lai_duoc", `Không còn rút lại được (quá ${RUT_LAI_NGAY} ngày, hoặc bạn đã sang nhà khác)`, 409);
    await t(`select id from families where id = any($1::text[]) order by id for update`, [[r.nha_cu, r.nha_moi]]);
    if (!(await t(`select 1 from families where id = $1`, [r.nha_cu])).length)
      throw new LoiNghiepVu("khong_rut_lai_duoc", "Nhà cũ đã bị xoá hẳn — không rút lại được", 409);
    const { nha_cu: cu, nha_moi: moi, chup } = r;
    // rời nhà mời như «Rời nhà»: còn người lớn khác thì mới đi được (nhà mời còn bé / máy của họ); mình đang là chủ nhà ⇒ chuyển cho Ba Mẹ còn lại
    const khac = await t<{ id: string; vai: string }>(`select id, vai from parents where family_id = $1 and id <> $2 and vai <> 'roi' order by created_at for update`, [moi, bm.id]);
    const conLai = await t(`select 1 from children where family_id = $1 and not (id = any($2::text[]))
      union all select 1 from devices where family_id = $1 and not (id = any($3::text[]))
      union all select 1 from dns_thiet_bi where family_id = $1 and device_id is null and not (id = any($4::text[]) or coalesce(child_id, '') = any($2::text[])) limit 1`,
      [moi, r.kieu === "mang_theo" ? chup.be : [], r.kieu === "mang_theo" ? chup.may : [], r.kieu === "mang_theo" ? chup.khoa.dns_thiet_bi ?? [] : []]);
    // nhà mời chỉ còn mình và không còn bé / máy nào khác ⇒ xoá luôn (không để nhà không người lớn mà lời mời còn mở)
    const xoaNhaMoi = !khac.length && !conLai.length;
    if (!khac.length && conLai.length)
      throw new LoiNghiepVu("can_nguoi_giu_nha", "Bạn đang là người lớn duy nhất của nhà này mà nhà còn bé / máy khác — mời một người lớn vào trông trước khi về lại nhà cũ", 409);
    const chu = (await t<{ chu_id: string | null }>(`select chu_id from families where id = $1`, [moi]))[0]?.chu_id;
    if (chu === bm.id && khac.length) {
      const ke = khac.find((x) => ["ba_me", "chu", "duyet"].includes(x.vai));
      if (!ke) throw new LoiNghiepVu("can_ba_me_giu_nha", "Nhà này chỉ còn người trông giúp — nâng một người lên «Như Ba Mẹ» (Cả nhà › Thành viên) trước khi về lại nhà cũ", 409);
      await t(`update families set chu_id = $2 where id = $1`, [moi, ke.id]);
      await t(`update parents set vai = 'ba_me' where id = $1 and vai <> 'ba_me'`, [ke.id]);
    }
    if (r.kieu === "mang_theo") await dua_ve(t, cu, moi, chup);
    // lời mời nhà cũ bị huỷ lúc nhận ⇒ còn hạn thì dùng lại được
    if (chup.moiHuy?.length) await t(`update loi_moi set huy_luc = null where id = any($1::text[]) and family_id = $2 and dung_luc is null and het > $3`, [chup.moiHuy, cu, now]);
    await t(`update parents set family_id = $2, vai = $3 where id = $1`, [bm.id, cu, r.vai_cu]);
    await t(`update families set cho_xoa_den = null where id = $1`, [cu]);
    await t(`update rut_lai_nha set rut_luc = $2 where id = $1`, [r.id, now]);
    await ghiSuKien(moi, "roi_nha", { ten: bm.ten, qua: "rut_lai", ...(r.kieu === "mang_theo" ? { mangVe: { soBe: chup.be.length, soMay: chup.may.length } } : {}) }, { nguoi: bm.id }, t);
    await ghiSuKien(cu, "rut_lai_nha", { ten: bm.ten, kieu: r.kieu }, { nguoi: bm.id }, t);
    await ghiKiemToan(null, "rut_lai_nha", { kieu: r.kieu, moi }, cu, t);
    if (xoaNhaMoi) await xoaGiaDinhTrongTx(t, moi, { qua: "rut_lai_nha_trong" });
    return { cu, moi, kieu: r.kieu, soBe: r.kieu === "mang_theo" ? chup.be.length : 0 };
  });
  await baoThayDoi(kq.cu);
  await baoThayDoi(kq.moi);
  await quetMayMoCoi([kq.moi, kq.cu], now).catch((e) => console.error("quét máy mồ côi sau rút lại lỗi", e));
  return { ok: true, kieu: kq.kieu };
}

/** Đổi family_id các dòng đã mang theo về nhà cũ. */
async function dua_ve(t: Q, cu: string, moi: string, c: ChupNha) {
  const bang = Object.keys(c.khoa);
  const cot = await cotCuaBang(t, bang);
  for (const b of bang) {
    const co = cot.get(b);
    if (!co) continue;                                                    // bảng đã bỏ khỏi lược đồ
    const ts: unknown[] = [cu, moi, b === "children" ? c.be : b === "devices" ? c.may : c.khoa[b]];
    const dk = [`${KHOA_BANG[b]}::text = any($3::text[])`];
    let chiBeVe = "";
    if (b !== "children" && b !== "devices") {
      const be = COT_BE.filter((x) => co.has(x)), may = COT_MAY.filter((x) => co.has(x));
      const pBe = be.length ? `$${ts.push(c.be)}` : "", pMay = may.length ? `$${ts.push(c.may)}` : "";
      for (const x of be) dk.push(`${x} = any(${pBe}::text[])`);
      for (const x of may) dk.push(`${x} = any(${pMay}::text[])`);
      // dòng có bé của nhà mời (vd bé nhà mời dùng máy mang theo) ở lại nhà mời
      chiBeVe = be.map((x) => ` and (${x} is null or ${x} = any(${pBe}::text[]) or ${KHOA_BANG[b]}::text = any($3::text[]))`).join("");
    }
    await t(`update ${b} set family_id = $1 where family_id = $2 and (${dk.join(" or ")})${chiBeVe}`, ts);
  }
  // nối máy–bé lệch nhà sau khi tách (máy mang theo đã được nối thêm bé nhà mời, hoặc ngược lại) ⇒ bỏ nối lệch, đồng bộ cột cũ
  const lech = await t<{ device_id: string }>(`delete from device_children x where x.family_id in ($1, $2)
      and (not exists (select 1 from children c where c.id = x.child_id and c.family_id = x.family_id)
        or not exists (select 1 from devices d where d.id = x.device_id and d.family_id = x.family_id)) returning device_id`, [cu, moi]);
  for (const d of new Set([...lech.map((x) => x.device_id), ...c.may])) await dongBoCotCu(t, d);
  // luật app: nhà cũ về đúng bản chụp (luật «cả nhà» đã tách riêng từng bé gộp lại), luật của các bé ở nhà mời bỏ
  await t(`delete from app_rules where family_id = $1 and child_id = any($2::text[])`, [moi, c.be]);
  await t(`delete from app_rules where family_id = $1`, [cu]);
  for (const l of c.luat)
    await t(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom, het) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing`,
      [cu, l.child_id, l.muc, l.ten, l.loai, l.nhom, l.het]);
  if (c.dns) await t(`update dns_gia_dinh set family_id = $1 where family_id = $2 and not exists (select 1 from dns_gia_dinh where family_id = $1)`, [cu, moi]);
}

/** Cron: vỏ nhà cũ quá hạn rút lại ⇒ xoá hẳn (như xoá gia đình). → số nhà đã xoá. */
export async function donNhaChoXoa(now = new Date()) {
  await damBaoBang();
  const ds = await q<{ id: string }>(`select id from families where cho_xoa_den is not null and cho_xoa_den <= $1 order by cho_xoa_den limit 200`, [now]);
  let n = 0;
  for (const f of ds) {
    await tx(async (t) => {
      const con = (await t<{ cho_xoa_den: Date | null }>(`select cho_xoa_den from families where id = $1 for update`, [f.id]))[0];
      if (!con?.cho_xoa_den || new Date(con.cho_xoa_den) > now) return;      // vừa rút lại
      if ((await t(`select 1 from parents where family_id = $1 and vai <> 'roi'`, [f.id])).length) {
        await t(`update families set cho_xoa_den = null where id = $1`, [f.id]);   // có người lớn quay lại bằng đường khác ⇒ không xoá
        return;
      }
      const kieu = (await t<{ kieu: string }>(`select kieu from rut_lai_nha where nha_cu = $1 order by tao_luc desc limit 1`, [f.id]))[0]?.kieu;
      await xoaGiaDinhTrongTx(t, f.id, { qua: "het_han_rut_lai", ...(kieu === "mang_theo" ? { mangTheo: true } : kieu === "bo" ? { boNhaCu: true } : {}) });
      n++;
    }).catch((e) => console.error("cron: xoá nhà cũ quá hạn rút lại lỗi", f.id, e));
  }
  await q(`delete from rut_lai_nha where het_luc < $1`, [new Date(now.getTime() - 30 * NGAY_MS)]);
  return n;
}

/** POST moi/tu-choi {id | ma} — «Không nhận, ở lại nhà của tôi»: lời mời thôi hiệu lực, nhà mời được báo. Nhà mình không đổi gì. */
export async function tuChoiLoiMoi(t: Q, m: { id: string; family_id: string }, bm: BaMe) {
  await t(`update loi_moi set huy_luc = now(), tu_choi_luc = now() where id = $1`, [m.id]);
  await ghiSuKien(m.family_id, "tu_choi_loi_moi", { ten: bm.ten }, { nguoi: bm.id }, t);
}

// ---------------------------------------------------------------- máy mồ côi

const TIN_MO_COI = {
  khong_be: (ten: string) => `Máy «${ten}» không còn gắn bé nào nên đã về chế độ khoá an toàn. Mở máy để gắn cho một bé, hoặc gỡ máy.`,
  khong_nguoi_lon: (ten: string, nha: string) => `Máy «${ten}» ở nhà «${nha}» không còn người lớn nào quản lý. Máy vẫn giữ luật cũ của bé, không mở thêm gì. Nhắn AiiLab ở mục Hỗ trợ để chuyển máy về nhà bạn hoặc gỡ máy.`,
};

/** Quét máy mồ côi (cron + sau khi đổi nhà). `fams` = chỉ xét các nhà này. → danh sách máy đã đưa về an toàn. */
export async function quetMayMoCoi(fams?: string[], now = new Date()) {
  const loc = fams ? `and d.family_id = any($2::text[])` : "";
  const p: unknown[] = fams ? [new Date(now.getTime() - 3_600_000), fams] : [new Date(now.getTime() - 3_600_000)];
  // nhà đang chờ xoá (vỏ sau «Bỏ nhà cũ» — chỉ khi không còn máy, mã ghép đã hết hạn) không tính; máy đã báo (khoá alerts) bỏ qua ⇒ mỗi lượt cron tới máy mới
  const ds = await q<{ id: string; name: string; family_id: string; ten_nha: string; khong_nguoi_lon: boolean; khong_be: boolean }>(
    `select d.id, d.name, d.family_id, f.ten as ten_nha,
            not exists (select 1 from parents p where p.family_id = d.family_id and p.vai <> 'roi') as khong_nguoi_lon,
            not exists (select 1 from children c where c.family_id = d.family_id) as khong_be
       from devices d join families f on f.id = d.family_id
      where f.cho_xoa_den is null
        and not exists (select 1 from alerts a where a.family_id = d.family_id and a.khoa = 'may_mo_coi:' || d.id)
        and (not exists (select 1 from parents p where p.family_id = d.family_id and p.vai <> 'roi')
             -- nhà mới ghép máy trước khi thêm bé (trong giờ đầu) chưa tính là mồ côi
             or (not exists (select 1 from children c where c.family_id = d.family_id) and d.created_at < $1)) ${loc}
      order by d.created_at limit 500`, p);
  const xong: { id: string; ly_do: "khong_nguoi_lon" | "khong_be" }[] = [];
  for (const d of ds) {
    const lyDo = d.khong_nguoi_lon ? "khong_nguoi_lon" as const : "khong_be" as const;
    await tx(async (t) => {
      // không bé ⇒ bỏ nối ⇒ máy dùng chung chờ Ba Mẹ gán (Policy không bé: chỉ app hệ thống, không sao, không mở thêm).
      // không người lớn ⇒ máy GIỮ luật của bé (không khoá: không còn ai mở / gỡ được bằng mật khẩu nhà đó) — chỉ báo, AiiLab chuyển / gỡ
      await dongBoCotCu(t, d.id);
      const moi = await canhBao(d.family_id, "may_mo_coi", "nghiem_trong",
        lyDo === "khong_be" ? TIN_MO_COI.khong_be(d.name) : TIN_MO_COI.khong_nguoi_lon(d.name, d.ten_nha), { may: d.id, khoa: `may_mo_coi:${d.id}` }, t);
      if (moi) {
        await ghiSuKien(d.family_id, "may_mo_coi", { ten: d.name, lyDo }, { may: d.id }, t);
        xong.push({ id: d.id, ly_do: lyDo });
      }
    });
    if (lyDo === "khong_be") await baoThayDoi(d.family_id);
  }
  // báo Ba Mẹ (push + cảnh báo ở nhà hiện tại của người lớn đã rời, khi nhà máy không còn ai)
  for (const x of xong) {
    const d = ds.find((y) => y.id === x.id)!;
    const nguoi = x.ly_do === "khong_be"
      ? await q<{ id: string; family_id: string }>(`select id, family_id from parents where family_id = $1 and vai <> 'roi'`, [d.family_id])
      : await q<{ id: string; family_id: string }>(`select distinct p.id, p.family_id from events e join parents p on p.id = e.nguoi
          where e.family_id = $1 and e.loai in ('roi_nha', 'thanh_vien_vao') and p.vai <> 'roi' and p.family_id <> $1`, [d.family_id]);
    const tin = x.ly_do === "khong_be" ? TIN_MO_COI.khong_be(d.name) : TIN_MO_COI.khong_nguoi_lon(d.name, d.ten_nha);
    for (const n of nguoi) {
      if (x.ly_do === "khong_nguoi_lon") await canhBao(n.family_id, "may_mo_coi", "nghiem_trong", tin, { khoa: `may_mo_coi:${d.id}` }).catch(() => false);
      await guiPushChoBaMe(n.id, { title: "Máy không còn ai quản lý", body: tin, data: { loai: "may_mo_coi" } }).catch(() => 0);
    }
  }
  return xong;
}
