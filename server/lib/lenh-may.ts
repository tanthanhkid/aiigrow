// M4b — CÀI MỘT CHẠM + GỠ TỪ XA (yêu cầu cứng, master 21/10).
// (a) Gói cài: Ba Mẹ tạo «gói cài» cho một Con + nền tảng ⇒ token enroll MỘT lần, có hạn (goi_cai_gio), chỉ lưu băm; token nhúng sẵn trong
//     tệp tải / QR (lib/chuyen-doi.ts › huongDanCai) ⇒ không nhập URL / mã tay. Agent đổi token lấy token máy qua `POST /api/device/ghep
//     {token, nen, tenMay}` — tái dùng ghepMay (mã 6 số tạm tạo từ token) nên mọi kiểm tra / sự kiện ghép giữ nguyên một chỗ.
// (b) Gỡ từ xa: chủ gia đình xác thực lại bằng mật khẩu ⇒ máy chủ ghi lệnh «go» ⇒ agent lấy lệnh qua nhịp / dong-bo (`lenh: [{id, loai}]`)
//     ⇒ `POST /api/device/lenh/:id/xong` ⇒ máy chuyển «đã gỡ» (xoá khỏi gia đình, hết cảnh báo mất nhịp). Báo xong lần hai ⇒ ok, không ghi đôi.
import { cachXacNhan, xacNhanChinhChu } from "./xac-nhan-lai.ts";
import { gioDiaPhuong, hhmmDiaPhuong } from "./gio.ts";
import { newId, one, q, tx } from "./db.ts";
import { sha, taoToken } from "./auth.ts";
import { LoiNghiepVu } from "./loi.ts";
import { thamSo } from "./cau-hinh.ts";
import { NEN_TANG, capLaiTokenGhep, conCua, daDongBo as daDongBoMay, ghepMayGd, maMayHopLe, taoMaGhep, type May, type NenTang } from "./gia-dinh.ts";
import { canhBao, ghiSuKien } from "./nhat-ky.ts";
import { bangM4b } from "./tuan-thu.ts";
import { laMotCon, loiMotCon } from "./may-nhieu-con.ts";
import { huongDanCai, CACH_GO_TU_XA } from "./chuyen-doi.ts";
import type { BaMe } from "./auth.ts";
import { chiBaMe } from "./quyen.ts";
import { guiPushChoBaMe } from "./push.ts";

// ---------------------------------------------------------------- gói cài
export async function taoGoiCai(fam: string, b: { con?: unknown; nen?: unknown }, goc: string, nguoi?: string, now = new Date()) {
  await bangM4b();
  const nen = String(b.nen ?? "");
  if (!(NEN_TANG as readonly string[]).includes(nen)) throw new LoiNghiepVu("nen_tang_sai", "Chọn loại thiết bị");
  const con = b.con ? String(b.con).slice(0, 40) : null;
  if (con) await conCua(fam, con);
  const f = (await one<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from families where id = $1`, [fam]))!;
  const het = new Date(now.getTime() + thamSo(f.cau_hinh).goi_cai_gio * 3600_000);
  const token = taoToken();
  await q(`delete from goi_cai where expires_at < $1::timestamptz - interval '7 days'`, [now]);
  await q(`insert into goi_cai(token_hash, family_id, child_id, platform, expires_at, nguoi) values ($1,$2,$3,$4,$5,$6)`, [sha(token), fam, con, nen, het, nguoi ?? null]);
  await ghiSuKien(fam, "tao_goi_cai", { nen, het: het.toISOString() }, { con, nguoi });
  return { token, het: het.toISOString(), cai: huongDanCai(nen as NenTang, token, goc) };
}

/** Agent đổi token gói cài ⇒ token máy (một lần). */
export async function doiGoiCai(token: string, nen: string, tenMay: string, now = new Date(), maMay?: unknown, chon?: unknown) {
  await bangM4b();
  const h = sha(String(token ?? ""));
  const g = await one<{ family_id: string; child_id: string | null; platform: string; expires_at: Date; used_at: Date | null; giong_may: string | null;
    ma_ghep: string | null; con_ds: string[] | null; device_id: string | null }>(
    `select family_id, child_id, platform, expires_at, used_at, giong_may, ma_ghep, con_ds, device_id from goi_cai where token_hash = $1`, [h]);
  if (!g) throw new LoiNghiepVu("ma_sai", "Gói cài không hợp lệ — tải lại gói mới từ app Ba Mẹ", 404);
  // #685: gói đã đổi xong nhưng phản hồi không tới máy ⇒ cùng máy (maMay) thử lại trong hạn được cấp lại token thay vì 409
  if (g.used_at && g.device_id) {
    const lai = await tx((t) => capLaiTokenGhep(t, g.device_id, g.family_id, maMayHopLe(maMay), nen, g.used_at, now));
    if (lai) return lai;
  }
  if (g.used_at) throw new LoiNghiepVu("ma_da_dung", "Gói cài này đã dùng rồi — tải gói mới từ app Ba Mẹ", 409);
  if (new Date(g.expires_at) < now) throw new LoiNghiepVu("ma_het_han", "Gói cài đã hết hạn — tải gói mới từ app Ba Mẹ", 410);
  // gói cài của «phiên ghép» (lib/ghep-may.ts) không gắn loại máy ('') ⇒ nhận loại máy bộ cài báo
  if (g.platform === "" ? !(NEN_TANG as readonly string[]).includes(nen) : g.platform !== nen)
    throw new LoiNghiepVu("sai_nen_tang", g.platform ? "Gói cài này dành cho loại máy khác" : "Loại máy không hợp lệ", 409);
  // nhận gói nguyên tử (một câu update có điều kiện) ⇒ hai lần đổi song song chỉ một lần thắng
  const nhan = await q(`update goi_cai set used_at = $2 where token_hash = $1 and used_at is null and expires_at > $2 returning token_hash`, [h, now]);
  if (!nhan.length) throw new LoiNghiepVu("ma_da_dung", "Gói cài này đã dùng rồi — tải gói mới từ app Ba Mẹ", 409);
  // giữ luôn mã 6 số của cùng «phiên ghép» TRƯỚC khi ghép ⇒ không máy thứ hai ghép bằng mã trong lúc này (device_id điền sau)
  if (g.ma_ghep) await q(`update pair_codes set used_at = coalesce(used_at, $3) where code = $1 and goi_cai = $2`, [g.ma_ghep, h, now]);
  let kq: Awaited<ReturnType<typeof ghepMayGd>>;
  try {
    // con_ds (#267): gói cài cho nhiều Con. iPhone/iPad chỉ một Con ⇒ agent gửi `chon` (một id trong danh sách) — thiếu ⇒ 409 ios_mot_con kèm conChon
    let conMa = g.child_id, conDs = g.con_ds?.length ? g.con_ds : null;
    if (conDs && laMotCon(nen)) {
      const c = String(chon ?? "").trim();
      if (!conDs.includes(c)) throw loiMotCon({ canChon: true,
        conChon: await q(`select id, ten, avatar from children where family_id = $1 and id = any($2::text[]) order by created_at`, [g.family_id, conDs]) });
      conMa = c; conDs = null;
    }
    kq = await ghepMayGd(await taoMaGhep(g.family_id, conMa, nen, { giongMay: g.giong_may, conDs }), nen, tenMay, maMay, chon);
  } catch (e) {
    // ghép hỏng ⇒ trả lại link + mã cùng phiên (không để «Đang chờ» treo mãi, không đốt cả hai đường)
    await q(`update goi_cai set used_at = null where token_hash = $1 and device_id is null`, [h]);
    if (g.ma_ghep) await q(`update pair_codes set used_at = null where code = $1 and goi_cai = $2 and device_id is null`, [g.ma_ghep, h]);
    throw e;
  }
  await q(`update goi_cai set device_id = $2 where token_hash = $1`, [h, kq.deviceId]);
  // mã 6 số của cùng «phiên ghép» hết dùng; app Ba Mẹ đang chờ thấy «đã ghép» qua mã đó (ghep-may.ts › trangThaiGhep)
  if (g.ma_ghep) await q(`update pair_codes set device_id = coalesce(device_id, $3) where code = $1 and goi_cai = $2`,
    [g.ma_ghep, h, kq.deviceId]);
  return kq;
}

// ---------------------------------------------------------------- lệnh gỡ từ xa
type MayDb = May & { token_hash: string };

/** Ba Mẹ (quyền ba_me) + xác nhận lại đúng chủ tài khoản (gỡ = bỏ bảo vệ — «Gỡ máy này») theo cách tài khoản đăng nhập (#896,
 *  lib/xac-nhan-lai.ts): {matKhau} | {idToken} | {accessToken} | {ma}. */
async function xacThucChu(bm: BaMe, mayId: string, b: Record<string, unknown>, viec: string, kiemTruoc?: (m: MayDb) => Promise<void>) {
  await bangM4b();
  chiBaMe(bm, viec.replace(/ được/, ""));      // L6: mọi «Ba Mẹ» (không còn «Chủ gia đình»); Người trông giúp không gỡ máy
  const m = await one<MayDb>(`select * from devices where id = $1 and family_id = $2`, [mayId, bm.family_id]);
  if (!m) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  // lỗi không phụ thuộc người xác nhận (vd máy chưa đồng bộ ⇒ phải «Xoá hẳn») báo TRƯỚC: mã 6 số / lượt Google không bị đốt vô ích
  if (kiemTruoc) await kiemTruoc(m);
  try { await xacNhanChinhChu(bm, b); } catch (e) {
    if (e instanceof LoiNghiepVu && ["sai_mat_khau", "otp_sai", "otp_qua_so_lan", "otp_tam_khoa", "mxh_khong_khop", "mxh_sai", "mxh_cu", "qua_nhieu_lan"].includes(e.ma))
      await ghiSuKien(bm.family_id, "lenh_go_sai_mat_khau", { cach: e.ma }, { con: m.child_id, may: m.id, nguoi: bm.id });
    throw e;
  }
  return m;
}

async function ghiLenhGo(bm: BaMe, m: MayDb, now = new Date()) {
  const da = await one<{ id: string }>(`select id from lenh_may where device_id = $1 and loai = 'go' and trang_thai = 'cho'`, [m.id]);
  if (da) return { id: da.id, lapLai: true, cach: CACH_GO_TU_XA[m.platform] };
  const id = newId();
  // created_at theo cùng đồng hồ với devices.last_seen / nhip_cuoi (đồng hồ máy chủ ứng dụng) ⇒ so «máy liên lạc sau lúc gửi lệnh» không lệch giờ DB
  await q(`insert into lenh_may(id, family_id, device_id, token_hash, loai, nguoi, created_at) values ($1,$2,$3,$4,'go',$5,$6)`, [id, bm.family_id, m.id, m.token_hash, bm.id, now]);
  await ghiSuKien(bm.family_id, "lenh_go", { ten: m.name }, { con: m.child_id, may: m.id, nguoi: bm.id });
  return { id, lapLai: false, cach: CACH_GO_TU_XA[m.platform] };
}

/** Đang gỡ: lệnh chờ > NGAY_XOA_HAN ngày VÀ máy im > NGAY_XOA_HAN ngày ⇒ xoá hẳn được (cho lệnh cơ hội tới máy chỉ đang cất / tắt ít hôm). */
const NGAY_XOA_HAN = 7;
/** #858: máy đã im quá ngần này ngày (tính cả trước lúc gửi lệnh) ⇒ xoá hẳn ngay, không bắt chờ thêm 7 ngày sau lệnh. */
const NGAY_IM_HAN = 30;
/** #858: bản ghép lại chỉ tính khi dòng cũ đã im ít nhất ngần này (máy đang ngủ một lúc không bị coi là «đã cài lại»). */
const GIO_IM_GHEP_LAI = 24;

type MayGo = Pick<May, "id" | "status" | "last_seen"> & Partial<Pick<May, "family_id" | "platform" | "name">> & { ma_may?: string | null };

/** #858: máy đã CÀI LẠI / ghép lại thành dòng mới (agent cũ chưa gửi ma_may, hoặc ghép lại cho Con khác, nên ghepMay không tự bỏ dòng cũ — may-trung-ma.ts › thuHoiMayCu):
 *  dòng khác cùng nhà, cùng loại máy, cùng tên (không phân biệt hoa thường), ghép SAU lần liên lạc cuối của dòng này. Token cũ không còn trên máy
 *  ⇒ lệnh gỡ gửi dòng cũ không bao giờ tới; Ba Mẹ xoá hẳn dòng cũ ngay, muốn gỡ máy thật thì gỡ dòng mới. */
//  Chỉ máy tính (Windows / Mac — tên máy là hostname, ít trùng; điện thoại hay cùng tên «iPhone»). Hai dòng cùng có ma_may mà khác nhau = hai máy
//  khác nhau ⇒ không tính. Dòng cũ phải im ≥ GIO_IM_GHEP_LAI giờ; dòng mới phải đã đồng bộ (cài hỏng
//  trước lần đồng bộ đầu thì không phải «đang bảo vệ»).
async function banGhepLai(m: MayGo, lienLacCuoi: number, now: Date) {
  if (!m.family_id || !m.name || (m.platform !== "windows" && m.platform !== "mac")) return null;
  if (now.getTime() - lienLacCuoi < GIO_IM_GHEP_LAI * 3600_000) return null;
  return await one<{ id: string; name: string }>(
    `select id, name from devices where family_id = $1 and platform = $2 and id <> $3 and lower(btrim(name)) = lower(btrim($4)) and created_at > $5
       and ($6::text is null or ma_may is null or ma_may = $6)
       and (status <> '{}'::jsonb or exists (select 1 from tuan_thu_may t where t.device_id = devices.id and t.nhip_cuoi is not null))
     order by created_at desc limit 1`,
    [m.family_id, m.platform, m.id, m.name, new Date(lienLacCuoi), m.ma_may ?? null]) ?? null;
}

/** Trạng thái gỡ của một máy — dùng cho «Gỡ máy này» và màn An toàn (tuan-thu).
 *  coTheXoaHan: chưa đồng bộ lần nào · hoặc đang gỡ và (lệnh chờ > 7 ngày mà máy im > 7 ngày · máy im > NGAY_IM_HAN ngày tính cả trước lúc gửi
 *  lệnh · máy đã được cài lại thành dòng mới — banMoi).
 *  lienLacCuoi: lần cuối máy gọi máy chủ · choMayBat: máy chưa liên lạc từ lúc gửi lệnh (web ghi «Chờ máy bật để gỡ»). */
export async function trangThaiGo(m: MayGo, now = new Date()) {
  await bangM4b();
  const tt = await one<{ nhip_cuoi: Date | null }>(`select nhip_cuoi from tuan_thu_may where device_id = $1`, [m.id]);
  // Ghép xong (ghepMay) đã đặt last_seen = lúc ghép ⇒ «đã đồng bộ» = agent đã gọi dong-bo (status có dữ liệu) hoặc đã gửi nhịp.
  const daDongBo = await daDongBoMay(m.id, m.status);
  const hen = await chotHenGo(m.id, now);
  const l = await one<{ id: string; created_at: Date }>(
    `select id, created_at from lenh_may where device_id = $1 and loai = 'go' and trang_thai = 'cho' order by created_at limit 1`, [m.id]);
  const moc = now.getTime() - NGAY_XOA_HAN * 86400_000;
  const lienLacCuoi = Math.max(m.last_seen ? new Date(m.last_seen).getTime() : 0, tt?.nhip_cuoi ? new Date(tt.nhip_cuoi).getTime() : 0);
  const moi = l && daDongBo ? await banGhepLai(m, lienLacCuoi, now) : null;
  const coTheXoaHan = !daDongBo || (!!l && ((new Date(l.created_at).getTime() < moc && lienLacCuoi < moc)
    || lienLacCuoi < now.getTime() - NGAY_IM_HAN * 86400_000 || !!moi));
  return { daDongBo, dangGo: l ? { lenhId: l.id, tu: new Date(l.created_at).toISOString() } : null, coTheXoaHan,
    lienLacCuoi: lienLacCuoi ? new Date(lienLacCuoi).toISOString() : null, choMayBat: !!l && lienLacCuoi < new Date(l.created_at).getTime(),
    banMoi: moi ? { id: moi.id, ten: moi.name } : null,
    henGo: hen ? { tu: new Date(hen.tao_luc).toISOString(), luc: new Date(hen.hieu_luc).toISOString() } : null };
}

/** #896 (b): hẹn gỡ đã tới giờ ⇒ thành lệnh «go» thường (created_at = giờ hẹn), xoá hẹn. Chưa tới giờ ⇒ trả hẹn (null = không có).
 *  Gọi lười ở mọi chỗ đọc lệnh / trạng thái gỡ (trangThaiGo, lenhCho) — không cần lịch chạy riêng. */
async function chotHenGo(mayId: string, now: Date) {
  const h0 = await one<{ tao_luc: Date; hieu_luc: Date; nguoi: string | null }>(`select tao_luc, hieu_luc, nguoi from hen_go_may where device_id = $1`, [mayId]);
  if (!h0) return null;
  if (new Date(h0.hieu_luc).getTime() > now.getTime()) return h0;
  // tới giờ: xoá hẹn + ghi lệnh trong MỘT giao dịch, khoá dòng máy (huyGoMay khoá cùng dòng) ⇒ «Huỷ hẹn gỡ» đúng lúc tới giờ hoặc thắng
  // (không có lệnh) hoặc thấy lệnh mới để huỷ; ghi lệnh hỏng thì hẹn vẫn còn
  await tx(async (t) => {
    const m = (await t<MayDb>(`select * from devices where id = $1 for update`, [mayId]))[0];
    const h = (await t<{ hieu_luc: Date; nguoi: string | null }>(`delete from hen_go_may where device_id = $1 and hieu_luc <= $2 returning hieu_luc, nguoi`, [mayId, now]))[0];
    if (!m || !h) return;
    if ((await t(`select id from lenh_may where device_id = $1 and loai = 'go' and trang_thai = 'cho'`, [mayId])).length) return;
    await t(`insert into lenh_may(id, family_id, device_id, token_hash, loai, nguoi, created_at) values ($1,$2,$3,$4,'go',$5,$6)`,
      [newId(), m.family_id, m.id, m.token_hash, h.nguoi, now]);   // giờ chốt (không lùi về giờ hẹn: «chờ 7 ngày mới xoá hẳn» tính từ lúc lệnh có)
    await ghiSuKien(m.family_id, "lenh_go", { ten: m.name, cach: "hen_gio" }, { con: m.child_id, may: m.id, nguoi: h.nguoi }, t);
  });
  return null;
}

/** #896 (b, 02/12) «Hẹn gỡ» (POST may/:id/go {henGio: true}): tài khoản KHÔNG xác nhận ngay được — SĐT quên mật khẩu (chưa có nhà cung cấp
 *  tin nhắn ⇒ không gửi được mã), không Google / Facebook (cachXacNhan › henGio) — vẫn gỡ được máy mà không cần mật khẩu: lệnh gỡ có hiệu lực sau
 *  GIO_HEN_GO giờ; mọi Ba Mẹ trong nhà được báo ngay (thông báo + đẩy) và «Huỷ hẹn gỡ» được trước giờ đó (huyGoMay). Người cầm máy đang đăng nhập
 *  sẵn không gỡ tức thì được: khoảng chờ cho Ba Mẹ thật thấy và huỷ. Chỉ máy đã đồng bộ (máy chưa đồng bộ không có gì để gỡ — «Xoá hẳn»). */
export async function henGoMay(bm: BaMe, mayId: string, now = new Date(), env: Record<string, string | undefined> = process.env) {
  await bangM4b();
  chiBaMe(bm, "gỡ máy");
  const m = await one<MayDb>(`select * from devices where id = $1 and family_id = $2`, [mayId, bm.family_id]);
  if (!m) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  const c = await cachXacNhan(bm, env);
  if (!c.henGio) throw new LoiNghiepVu("cach_khong_hop", c.matKhau || c.ma
    ? `Tài khoản này xác nhận được ngay — ${c.ma ? `nhận mã gửi tới ${c.den}` : "nhập mật khẩu đăng nhập AiiGrow"}`
    : `Tài khoản này xác nhận được ngay — bấm «Xác nhận bằng ${c.google ? "Google" : "Facebook"}»`, 409);
  const t = await trangThaiGo(m, now);
  if (!t.daDongBo) throw new LoiNghiepVu("can_xoa_han", "Máy này chưa đồng bộ lần nào nên không nhận được lệnh gỡ.", 409);
  if (t.dangGo) return { trangThai: "dang_go" as const, id: t.dangGo.lenhId, lapLai: true, cach: CACH_GO_TU_XA[m.platform] };
  if (t.henGo) return { trangThai: "hen_go" as const, luc: t.henGo.luc, lapLai: true };
  // trần 3 lần hẹn / máy / 24 giờ (hẹn rồi huỷ lặp lại = mỗi lần một thông báo + đẩy cho mọi Ba Mẹ)
  const khoaLan = `hengo:${m.id}:${Math.floor(now.getTime() / 86_400_000)}`;
  const lan = (await q<{ so_lan: number }>(`select so_lan from pin_sai where khoa = $1`, [khoaLan]))[0]?.so_lan ?? 0;
  if (lan >= 3) throw new LoiNghiepVu("hen_go_nhieu", "Đã hẹn gỡ máy này nhiều lần hôm nay — thử lại sau, hoặc gỡ bằng mật khẩu", 429);
  const luc = new Date(now.getTime() + c.henGio * 3600_000);
  const moi = await q(`insert into hen_go_may(device_id, nguoi, tao_luc, hieu_luc) values ($1, $2, $3, $4) on conflict (device_id) do nothing returning device_id`,
    [m.id, bm.id, now, luc]);
  if (!moi.length) return { trangThai: "hen_go" as const, luc: (await trangThaiGo(m, now)).henGo?.luc ?? luc.toISOString(), lapLai: true };
  await q(`insert into pin_sai(khoa, so_lan) values ($1, 1) on conflict (khoa) do update set so_lan = pin_sai.so_lan + 1`, [khoaLan]);
  const f = await one<{ tz: string }>(`select tz from families where id = $1`, [m.family_id]);
  const tz = f?.tz ?? "Asia/Ho_Chi_Minh", ngay = gioDiaPhuong(luc, tz).ngay;
  const gio = `${hhmmDiaPhuong(luc, tz)} ngày ${ngay.slice(8, 10)}/${ngay.slice(5, 7)}`;
  const ai = (await one<{ ten: string | null }>(`select ten from parents where id = $1`, [bm.id]))?.ten || "Ba Mẹ";
  await ghiSuKien(m.family_id, "hen_go", { ten: m.name, luc: luc.toISOString() }, { con: m.child_id, may: m.id, nguoi: bm.id });
  const tin = `${ai} đã hẹn gỡ AiiGrow khỏi ${m.name} lúc ${gio} (không nhập mật khẩu). Không phải bạn hoặc đổi ý: mở trang máy, bấm «Huỷ hẹn gỡ».`;
  await canhBao(m.family_id, "go_may", "chu_y", tin, { con: m.child_id, may: m.id, khoa: `hen_go:${m.id}:${now.getTime()}`, chiTiet: { luc: luc.toISOString(), nguoi: bm.id } });
  const baMe = await q<{ id: string }>(`select id from parents where family_id = $1 and vai <> 'roi'`, [m.family_id]);
  await Promise.all(baMe.map((x) => guiPushChoBaMe(x.id, { title: `Hẹn gỡ AiiGrow khỏi ${m.name}`, body: tin, data: { den: `/may/${m.id}`, loai: "hen_go" } }).catch(() => 0)));
  return { trangThai: "hen_go" as const, luc: luc.toISOString(), lapLai: false };
}

/** #858 «Huỷ gỡ» (POST may/:id/go/huy): Ba Mẹ đổi ý / gửi nhầm máy ⇒ lệnh gỡ đang chờ huỷ, máy về chặn thật ở lần đồng bộ tới.
 *  Không cần mật khẩu (huỷ = giữ bảo vệ); Người trông giúp không làm được (như gỡ). Không có lệnh chờ ⇒ ok, huy: false. */
export async function huyGoMay(bm: BaMe, mayId: string) {
  await bangM4b();
  chiBaMe(bm, "huỷ gỡ máy");
  const m = await one<May>(`select * from devices where id = $1 and family_id = $2`, [mayId, bm.family_id]);
  if (!m) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  // #896 (b): huỷ cả hẹn gỡ chưa tới giờ — cùng giao dịch, khoá dòng máy như chotHenGo (huỷ đúng lúc tới giờ không lọt lệnh)
  const { hen, huy } = await tx(async (t) => {
    await t(`select id from devices where id = $1 for update`, [m.id]);
    return { hen: await t(`delete from hen_go_may where device_id = $1 returning device_id`, [m.id]),
      huy: await t(`update lenh_may set trang_thai = 'huy' where device_id = $1 and loai = 'go' and trang_thai = 'cho' returning id`, [m.id]) };
  });
  if (huy.length) await ghiSuKien(bm.family_id, "huy_lenh_go", { ten: m.name }, { con: m.child_id, may: m.id, nguoi: bm.id });
  if (hen.length) await ghiSuKien(bm.family_id, "huy_hen_go", { ten: m.name }, { con: m.child_id, may: m.id, nguoi: bm.id });
  return { ok: true, huy: huy.length > 0 || hen.length > 0 };
}

/**
 * «Gỡ máy này» an toàn (POST may/:id/go {matKhau, xoaHan?}) — KHÔNG bao giờ bỏ agent mồ côi trên máy Con:
 *  • máy đã từng đồng bộ ⇒ ghi lệnh «go», máy ở trạng thái «đang gỡ»; dòng máy chỉ xoá khi agent báo xong (xongLenh).
 *  • xoaHan: true ⇒ xoá ngay khỏi danh sách, CHỈ khi trangThaiGo cho (coTheXoaHan: chưa từng đồng bộ · đang gỡ > 7 ngày mà không liên lạc ·
 *    máy im > 30 ngày · máy đã cài lại thành dòng mới). Agent (nếu còn) mất token ⇒ Ba Mẹ phải gỡ tại máy (UI hướng dẫn) — trừ ca cài lại:
 *    AiiGrow trên máy là dòng mới, KHÔNG nhắc gỡ tại máy.
 *  • máy chưa đồng bộ mà không gửi xoaHan ⇒ 409 can_xoa_han (app hỏi lại Ba Mẹ).
 */
const loiChuaXoaHan = () => new LoiNghiepVu("chua_duoc_xoa_han",
  `Máy vẫn còn liên lạc gần đây — hãy chờ máy nhận lệnh gỡ. Lệnh chờ quá ${NGAY_XOA_HAN} ngày mà máy vẫn không liên lạc thì xoá hẳn được.`, 409);

export async function goMayAnToan(bm: BaMe, mayId: string, b: Record<string, unknown> & { xoaHan?: unknown }, now = new Date()) {
  if (b.henGio === true && b.xoaHan !== true) return henGoMay(bm, mayId, now);
  const m = await xacThucChu(bm, mayId, b, "gỡ được máy", async (m) => {
    const t = await trangThaiGo(m, now);
    if (b.xoaHan !== true && !t.daDongBo) throw new LoiNghiepVu("can_xoa_han",
      "Máy này chưa đồng bộ lần nào nên không nhận được lệnh gỡ. Xác nhận «Xoá hẳn» để bỏ máy khỏi danh sách.", 409);
    if (b.xoaHan === true && !t.coTheXoaHan) throw loiChuaXoaHan();
  });
  const t = await trangThaiGo(m, now);
  if (b.xoaHan === true) {
    if (!t.coTheXoaHan) throw loiChuaXoaHan();
    await q(`update lenh_may set trang_thai = 'huy' where device_id = $1 and trang_thai = 'cho'`, [m.id]);
    await q(`delete from devices where id = $1`, [m.id]);
    await ghiSuKien(bm.family_id, "go_may", { ten: m.name, cach: "xoa_han", daDongBo: t.daDongBo, ...(t.banMoi ? { banMoi: t.banMoi.id } : {}) },
      { con: m.child_id, may: m.id, nguoi: bm.id });
    // #858 máy đã cài lại: AiiGrow trên máy là dòng mới (vẫn bảo vệ) ⇒ không nhắc «gỡ tại máy» (làm theo là mất bảo vệ của dòng mới)
    await canhBao(bm.family_id, "go_may", t.banMoi ? "thong_tin" : "chu_y", t.banMoi
      ? `Đã xoá bản cũ của ${m.name} khỏi danh sách — máy đang được bảo vệ dưới tên «${t.banMoi.ten}». Nếu đây là một máy khác cùng tên, hãy gỡ AiiGrow tại máy cũ.`
      : `Đã xoá hẳn ${m.name} khỏi danh sách. Nếu AiiGrow còn trên máy, hãy gỡ tại máy.`, { con: m.child_id, may: m.id, khoa: `xoa_han:${m.id}` });
    return { trangThai: "da_xoa" as const, canGoTaiMay: t.daDongBo && !t.banMoi };
  }
  if (!t.daDongBo) throw new LoiNghiepVu("can_xoa_han",
    "Máy này chưa đồng bộ lần nào nên không nhận được lệnh gỡ. Xác nhận «Xoá hẳn» để bỏ máy khỏi danh sách.", 409);
  const l = await ghiLenhGo(bm, m, now);
  return { trangThai: "dang_go" as const, ...l };
}

// ---------------------------------------------------------------- chế độ agent (giám sát / chặn thật) do Ba Mẹ chọn từ xa
const CHE_DO = ["giam-sat", "chan"] as const;
type CheDo = (typeof CHE_DO)[number];
const TEN_CHE_DO: Record<CheDo, string> = { "giam-sat": "Giám sát (chỉ ghi lại, không chặn)", chan: "Chặn thật" };
const laCheDo = (v: unknown): v is CheDo => (CHE_DO as readonly string[]).includes(String(v));
type MayCheDo = Pick<May, "che_do" | "che_do_ba_me" | "status">;
/** Chế độ Ba Mẹ đã chọn trên app (null = chưa ai chọn ⇒ máy chủ KHÔNG ép, agent giữ chế độ đang chạy). */
export const cheDoBaMeChon = (m: MayCheDo): CheDo | null => (m.che_do_ba_me ? (m.che_do === "chan" ? "chan" : "giam-sat") : null);
/** Chế độ agent THẬT SỰ đang chạy (agent-win báo trong status.cheDo mỗi lần đồng bộ). null = agent chưa báo (bản cũ / chưa đồng bộ). */
export const cheDoMayBao = (m: Pick<May, "status">): CheDo | null => (laCheDo(m.status?.cheDo) ? m.status.cheDo : null);
/** Chế độ hiển thị: lựa chọn của Ba Mẹ nếu có, không thì chế độ máy báo; null = chưa biết (không đoán «giám sát» cho máy cài sẵn «chặn»). */
export const cheDoCua = (m: MayCheDo): CheDo | null => cheDoBaMeChon(m) ?? cheDoMayBao(m);
/** Giá trị gửi agent trong dong-bo.windows.cheDo: đang gỡ ⇒ luôn giam-sat (gỡ hỏng giữa chừng cũng không còn chặn); còn lại LUÔN «chan»
 *  (thiết kế 05/11: bỏ «Giám sát / Chặn thật» khỏi màn Ba Mẹ — máy luôn chặn thật; mức chặn theo Con: Mở hết / Chặn app & web, lib/chan-co-ban.ts).
 *  Máy cũ Ba Mẹ từng để «Giám sát» cũng chuyển sang chặn ở lần đồng bộ kế. `m` giữ trong chữ ký cho nơi gọi cũ. */
export const cheDoGuiMay = (m: MayCheDo, dangGo: boolean, coCon = true): CheDo | undefined =>
  dangGo ? "giam-sat" : coCon ? "chan" : cheDoBaMeChon(m) ?? "giam-sat";
// coCon = false: máy dùng chung CHƯA chọn Con (hoặc phiên Con đã hết) ⇒ không chặn (luật rỗng sẽ khoá nhầm cả nhà) — gửi rõ «giam-sat» để agent
// đang chặn từ phiên Con trước thả ra; Ba Mẹ từng chọn «chan» cho máy đó thì giữ.

/** POST may/:id/che-do {cheDo} — máy đổi ở lần đồng bộ tới (≤ 1 phút khi có mạng). Ghi nhật ký + báo các Ba Mẹ khác. */
export async function datCheDo(fam: string, mayId: string, b: { cheDo?: unknown }, nguoi: string, now = new Date()) {
  await bangM4b();
  const sang = String(b.cheDo ?? "") as CheDo;
  if (!laCheDo(sang)) throw new LoiNghiepVu("che_do_sai", "Chọn Giám sát hoặc Chặn thật");
  // Thiết kế 05/11: máy luôn chặn thật — không còn «Giám sát». Mức chặn đổi ở hồ sơ Con (POST con/:id/che-do-chan: Mở hết / Chặn app & web).
  if (sang === "giam-sat") throw new LoiNghiepVu("che_do_bo", "Máy luôn chặn thật. Muốn con dùng thoải mái hơn: hồ sơ con › Chặn app › «Mở hết»", 409);
  const m = await one<May>(`select * from devices where id = $1 and family_id = $2`, [mayId, fam]);
  if (!m) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  const tu = cheDoCua(m);
  if (tu === sang) {
    // Ba Mẹ xác nhận đúng chế độ máy đang báo ⇒ từ giờ máy chủ giữ lựa chọn này (không ghi nhật ký «đổi»).
    if (!m.che_do_ba_me) await q(`update devices set che_do = $2, che_do_ba_me = true where id = $1`, [m.id, sang]);
    return { cheDo: sang, doi: false };
  }
  await q(`update devices set che_do = $2, che_do_ba_me = true where id = $1`, [m.id, sang]);
  await ghiSuKien(fam, "doi_che_do", { tu, sang }, { con: m.child_id, may: m.id, nguoi });
  const ten = (await one<{ ten: string }>(`select ten from parents where id = $1`, [nguoi]))?.ten;
  await canhBao(fam, "doi_che_do", sang === "chan" ? "thong_tin" : "chu_y",
    `${ten ?? "Ba Mẹ"} đã chuyển ${m.name} sang chế độ ${TEN_CHE_DO[sang]}`,
    { con: m.child_id, may: m.id, khoa: `doi_che_do:${m.id}:${now.getTime()}`, chiTiet: { tu, sang, nguoi } });
  return { cheDo: sang, doi: true };
}

/** Lệnh đang chờ cho máy — gửi kèm phản hồi dong-bo / nhịp. */
export async function lenhCho(may: Pick<May, "id">, now = new Date()) {
  await bangM4b();
  // #896 (b): hẹn gỡ tới giờ ⇒ thành lệnh gỡ ngay ở lượt đồng bộ này. Cùng MỘT câu với đọc lệnh (đường nhịp / dong-bo rảnh đếm số câu SQL).
  const ds = await q<{ id: string | null; loai: string }>(`select id, loai, created_at from lenh_may where device_id = $1 and trang_thai = 'cho'
     union all select null, 'hen', hieu_luc from hen_go_may where device_id = $1 and hieu_luc <= $2 order by 3`, [may.id, now]);
  if (!ds.some((x) => x.loai === "hen")) return ds.map(({ id, loai }) => ({ id: id!, loai: loai as "go" }));
  await chotHenGo(may.id, now);
  return q<{ id: string; loai: "go" }>(`select id, loai from lenh_may where device_id = $1 and trang_thai = 'cho' order by created_at`, [may.id]);
}

/**
 * POST /api/device/da-go (Bearer = token máy) — Ba Mẹ gỡ AiiGrow NGAY TẠI MÁY (Cài đặt › Ứng dụng › AiiGrow, hoặc `AiiGrow.Setup.exe --uninstall`):
 * bộ gỡ báo về TRƯỚC khi xoá token ⇒ cùng kết quả như agent báo xong lệnh gỡ: máy rời gia đình, lệnh gỡ đang chờ (nếu có) xong, hết cảnh báo mất nhịp.
 * Gọi lại sau đó ⇒ 401 token_sai (máy đã xoá) — bộ gỡ coi như đã báo.
 */
export async function daGoTaiMay(may: Pick<May, "id" | "family_id" | "child_id" | "name">, cach: "tai_may" | "ma_ba_me" = "tai_may") {
  await bangM4b();
  const cho = await q<{ id: string }>(`update lenh_may set trang_thai = 'xong', xong_luc = now() where device_id = $1 and loai = 'go' and trang_thai = 'cho' returning id`, [may.id]);
  await q(`update lenh_may set trang_thai = 'huy' where device_id = $1 and trang_thai = 'cho'`, [may.id]);
  await q(`delete from devices where id = $1`, [may.id]);
  await ghiSuKien(may.family_id, "go_may", { ten: may.name, cach, coLenhCho: cho.length > 0 }, { con: may.child_id, may: may.id });
  // #1091: Ba Mẹ gỡ bằng mã Ba Mẹ ngay trên máy (đã xác nhận «Gỡ máy») ⇒ chỉ là thông tin, không phải cảnh báo có người tự gỡ
  if (cach === "ma_ba_me") {
    await canhBao(may.family_id, "go_may", "thong_tin", `Ba Mẹ đã gỡ ${may.name} khỏi AiiGrow bằng mã Ba Mẹ`, { con: may.child_id, may: may.id, khoa: `go_ma_ba_me:${may.id}` });
    return { ok: true };
  }
  // chu_y: ai đó có quyền quản trị đã gỡ AiiGrow ngay tại máy — Ba Mẹ nên biết (không chỉ là thông tin lặng lẽ).
  await canhBao(may.family_id, "go_may", "chu_y", `Đã gỡ AiiGrow khỏi ${may.name} (gỡ tại máy)`, { con: may.child_id, may: may.id, khoa: `go_tai_may:${may.id}` });
  return { ok: true };
}

/** Agent báo đã làm xong lệnh. `token` = Bearer của máy (máy đã xoá vẫn đối chiếu được qua token_hash lưu trong lệnh). */
export async function xongLenh(token: string | null, lenhId: string) {
  await bangM4b();
  const l = await one<{ id: string; family_id: string; device_id: string; token_hash: string; loai: string; trang_thai: string }>(
    `select * from lenh_may where id = $1`, [lenhId]);
  if (!l || !token || l.token_hash !== sha(token)) throw new LoiNghiepVu("khong_thay", "Không thấy lệnh", 404);
  if (l.trang_thai === "xong") return { ok: true, lapLai: true };
  // #858: Ba Mẹ «Huỷ gỡ» khi agent ĐÃ nhận lệnh và đang gỡ ⇒ agent vẫn báo xong; máy đã gỡ thật ⇒ nhận (lệnh «huy» do xoá hẳn / gỡ tại máy thì
  // dòng máy đã xoá, phần dưới không làm gì thêm ngoài ghi xong).
  // Lệnh «huy» chỉ nhận khi máy không còn lệnh gỡ mới đang chờ (Ba Mẹ gửi lại thì lệnh mới là lệnh có hiệu lực). Token máy vốn đã gỡ được máy khỏi
  // nhà qua POST device/da-go ⇒ nhận «xong» của lệnh đã huỷ không mở thêm quyền nào.
  const ok = await q(`update lenh_may set trang_thai = 'xong', xong_luc = now() where id = $1 and (trang_thai = 'cho' or (trang_thai = 'huy'
    and not exists (select 1 from lenh_may k where k.device_id = $2 and k.trang_thai = 'cho'))) returning id`, [l.id, l.device_id]);
  if (!ok.length) return { ok: true, lapLai: true };
  if (l.loai === "go") {
    const m = await one<{ id: string; child_id: string | null; name: string }>(`select id, child_id, name from devices where id = $1`, [l.device_id]);
    if (!m && l.trang_thai === "huy") return { ok: true, lapLai: true };   // lệnh huỷ vì máy đã rời danh sách ⇒ không báo lại
    await q(`delete from devices where id = $1`, [l.device_id]);           // tuan_thu_may xoá theo (cascade) ⇒ hết cảnh báo mất nhịp
    await q(`update lenh_may set trang_thai = 'huy' where device_id = $1 and trang_thai = 'cho'`, [l.device_id]);
    await ghiSuKien(l.family_id, "go_may", { ten: m?.name ?? null, cach: "tu_xa" }, { con: m?.child_id ?? null, may: l.device_id });
    await canhBao(l.family_id, "go_may", "thong_tin", `Đã gỡ AiiGrow khỏi ${m?.name ?? "thiết bị"} (gỡ từ xa)`, { con: m?.child_id ?? null, may: l.device_id, khoa: `go_tu_xa:${l.id}` });
  }
  return { ok: true, lapLai: false };
}
