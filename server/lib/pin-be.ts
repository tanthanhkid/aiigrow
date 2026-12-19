// PIN theo bé trên máy dùng chung — thiết kế chốt 06/11 (docs/KE-HOACH-KHOP-THIET-KE-0611.md L13, ĐẢO L5 «bỏ PIN» của 05/11).
//   • Ba Mẹ đặt PIN 4 số ở «Thêm con» và đặt lại ở Hồ sơ con («PIN vào máy · Đặt lại»); xem lại được («Hiện»).
//   • Máy khoá ⇒ «Ai đang dùng máy?» chọn tên ⇒ nhập PIN. Sai 5 lần ⇒ chờ 15 giây (đếm ở máy chủ, theo máy + bé). Bé chưa có PIN ⇒ vào thẳng
//     và nhắc Ba Mẹ đặt PIN (#1127). PIN không trùng bé khác cùng nhà; bé nối máy chung không bỏ PIN được (#1127).
//   • «Quên PIN» ⇒ báo Ba Mẹ (mục «Cần Ba Mẹ để ý»); Ba Mẹ đặt PIN mới thì báo đó tự xong.
//   • Ba Mẹ mở máy bằng MÃ MỞ MÁY của chính máy đó (lib/ma-offline.ts — cùng mã khi mất mạng) ⇒ «Ba Mẹ đang dùng máy»: không tính giờ con,
//     máy mở hết tới hạn (15 / 30 / 60 phút theo mã) hoặc tới khi bấm «Khoá lại».
//   • «Đổi bé / Đăng xuất» ⇒ máy về màn chọn tên. Giờ, sao, nhiệm vụ, phiên tính theo bé đang đăng nhập (devices.con_dang_dung — api-may.ts).
// Agent cũ (chọn tên không PIN — POST chon-con): #1127 bé có PIN trên máy chung bị từ chối (gia-dinh.ts › chonCon).
import { boSoCon } from "./bo-so.ts";
import { createHmac, timingSafeEqual } from "node:crypto";
import { one, q, tx, type Q } from "./db.ts";
import { sha, taoToken } from "./auth.ts";
import { LoiNghiepVu } from "./loi.ts";
import { canhBao, ghiSuKien } from "./nhat-ky.ts";
import { conCua, khoaPinNha, pinTrungNha, type May } from "./gia-dinh.ts";
import { biMatOfflineMay } from "./tuan-thu.ts";
import { kiemMaOfflinePhut } from "./ma-offline.ts";
import { coNoi, conNoiMay, idConMay, ketThucPhienTrenMay, laMotCon } from "./may-nhieu-con.ts";
import { giaiPin, LOI_PIN_DE_DOAN, maHoaPin, pinDeDoan } from "./pin-ma.ts";
import { hetDoMatKetNoi, tuDangXuatPolicy, type LyDoTuDangXuat } from "./tu-dang-xuat.ts";
import { laDiDong } from "./chuyen-doi.ts";
import { daGoTaiMay } from "./lenh-may.ts";

const PIN_SAI_TOI_DA = 5;
const PIN_CHO_GIAY = 15;
/** #555: trần lượt sai PIN của MỘT bé trên MỌI máy trong một giờ (bộ đếm theo máy + bé ở trên chỉ chặn dò trên một máy). */
export const PIN_SAI_BE_GIO = 20;
const MA_BA_ME_SAI_TOI_DA = 5;
const MA_BA_ME_CHO_PHUT = 10;

/** Lỗi kèm trường phụ (conLan, choGiay…) — router trả `{error, message, ...them}`. */
class LoiPin extends LoiNghiepVu {
  constructor(ma: string, msg: string, status: number, them: Record<string, unknown>) { super(ma, msg, status); this.them = them; }
}

/** PIN hợp lệ: đúng 4 chữ số. */
function pinHopLe(v: unknown): string {
  const s = String(v ?? "").trim();
  if (!/^\d{4}$/.test(s)) throw new LoiNghiepVu("pin_sai_dang", "PIN gồm đúng 4 chữ số");
  if (pinDeDoan(s)) throw new LoiNghiepVu("pin_de_doan", LOI_PIN_DE_DOAN);
  return s;
}

// ---------------------------------------------------------------- phía Ba Mẹ

/** Bé `con` đang nối với máy DÙNG CHUNG nào đó (máy có ≥ 2 bé nối — cùng định nghĩa `mayChung` ở hoSoMay)? */
const conTrenMayChung = async (con: string, t: Q = q) => (await t(`select 1 from device_children x
    where x.child_id = $1 and (select count(*) from device_children y where y.device_id = x.device_id) >= 2 limit 1`, [con])).length > 0;

/** Ba Mẹ đặt / đặt lại PIN của Con (Thêm con, Hồ sơ › PIN vào máy). `pin` null ⇒ bỏ PIN (bé chọn tên vào thẳng). Báo «quên PIN» đang chờ ⇒ xong.
 *  #1127: PIN trùng bé khác CÙNG nhà ⇒ `pin_trung`, không lưu. Bé đang nối máy dùng chung ⇒ không bỏ PIN được (`pin_bat_buoc`). */
export async function datPin(fam: string, con: string, pin: unknown, nguoi?: string | null, now = new Date()) {
  const c = await conCua(fam, con);
  const ma = pin === null ? null : pinHopLe(pin);
  await tx(async (t) => {
    await khoaPinNha(t, fam);
    if (ma) await pinTrungNha(t, fam, con, ma);
    else if (await conTrenMayChung(con, t)) throw new LoiNghiepVu("pin_bat_buoc", `${c.ten} dùng máy dùng chung nên cần có PIN — đặt PIN khác thay vì bỏ PIN`);
    await t(`update children set pin_ma = $2, pin_dat_luc = $3 where id = $1`, [con, ma ? maHoaPin(con, ma) : null, ma ? now : null]);     // #555: lưu bản mã
  });
  await q(`delete from pin_sai where khoa like $1 or khoa = $2`, [`pin:%:${con}`, `pinbe:${con}`]);          // PIN mới ⇒ bộ đếm sai cũ hết ý nghĩa
  await q(`update alerts set da_doc = true where family_id = $1 and child_id = $2 and loai in ('quen_pin', 'pin_bi_do', 'chua_pin') and not da_doc`, [fam, con]);
  await ghiSuKien(fam, ma ? "dat_pin" : "bo_pin", {}, { con, nguoi });
  return { coPin: !!ma, pinDatLuc: ma ? now.toISOString() : null, ten: c.ten };
}

/** Màn «PIN của <Con>» (xem / đặt lại). */
export async function xemPin(fam: string, con: string) {
  const c = await conCua(fam, con);
  // #555: pin_ma là bản mã — giải bằng khoá máy chủ để Ba Mẹ «Hiện». Không giải được (khoá cũ đã mất) ⇒ pin null, Ba Mẹ đặt PIN mới.
  return { coPin: !!c.pin_ma, pin: giaiPin(con, c.pin_ma), pinDatLuc: c.pin_dat_luc ? new Date(c.pin_dat_luc).toISOString() : null, ten: c.ten };
}

// ---------------------------------------------------------------- phía máy

type MayS3 = May;

/** Ba Mẹ đang dùng máy (còn hạn) ⇒ hạn; không ⇒ null. */
export const baMeDen = (may: MayS3, now = new Date()) =>
  may.ba_me_den && new Date(may.ba_me_den).getTime() > now.getTime() ? new Date(may.ba_me_den) : null;

/** Vân PIN để agent tự kiểm khi MẤT MẠNG: HMAC-SHA256(khoá = bí mật mã offline của máy, «<id Con>:<PIN>») hex. Máy khác bí mật ⇒ vân khác. */
const vanPin = (biMat: string, con: string, pin: string) => createHmac("sha256", biMat).update(`${con}:${pin}`).digest("hex");

/** «Ai đang dùng máy?» — danh sách bé của máy + ai đang dùng. #267: chỉ Con trong danh sách nối của máy (device_children); máy riêng ⇒ chỉ Con
 *  đó (vào thẳng, không hỏi PIN — PIN chỉ cho máy chung). Mỗi bé kèm `sao` (15/11: số dư Con thấy, ÂM khi nợ — so-sao.ts; `soDu` = sao tiêu được, `no` = nợ) để màn chọn tên hiện sao từng bé. */
export async function hoSoMay(may: MayS3, now = new Date()) {
  const ds = await conNoiMay(may.id);
  const bm = await biMatOfflineMay(may.id);
  const khoa = await q<{ khoa: string; khoa_den: Date }>(`select khoa, khoa_den from pin_sai where khoa like $1 and khoa_den > $2`, [`pin:${may.id}:%`, now]);
  const khoaTheo = new Map(khoa.map((k) => [k.khoa.split(":")[2], new Date(k.khoa_den)]));
  for (const [con, den] of await khoaBe(ds.map((c) => c.id), now)) {            // #555: trần theo bé (mọi máy) — hiện hạn chờ xa hơn
    const cu = khoaTheo.get(con);
    if (!cu || cu < den) khoaTheo.set(con, den);
  }
  // bé đang dùng = devices.con_dang_dung còn phiên Con trên máy này (hết 12 giờ / đăng xuất ⇒ không còn)
  const conPhien = may.con_dang_dung && await one(`select 1 from kid_sessions where device_id = $1 and child_id = $2 and expires_at > $3 limit 1`,
    [may.id, may.con_dang_dung, now]) ? may.con_dang_dung : null;
  const dangDung = may.child_id ?? conPhien;
  const den = baMeDen(may, now);
  const con = await Promise.all(ds.map(async (c) => {
    const k = khoaTheo.get(c.id);
    return { id: c.id, ten: c.ten, avatar: c.avatar, coPin: !!c.pin_ma, ...(await (async () => { const so = await boSoCon(c.id, now); return { sao: so.sao, no: so.no, soDu: so.sao, so }; })()), ...vanPinCon(bm, c.id, c.pin_ma),
      ...(k ? { khoaDen: k.toISOString(), choGiay: Math.ceil((k.getTime() - now.getTime()) / 1000) } : {}) };
  }));
  const tenDung = dangDung ? ds.find((c) => c.id === dangDung) : undefined;
  return {
    // #267: tenMay · soCon · mayChung (≥ 2 Con) · motCon (iPhone/iPad — không đổi người)
    con, mayRieng: !!may.child_id || ds.length === 1, mayChung: ds.length >= 2, soCon: ds.length, tenMay: may.name, motCon: laMotCon(may.platform),
    // #1091: điện thoại (Android / iOS) ⇒ mã Ba Mẹ mở hai lựa chọn (Mở máy cho Ba Mẹ · Đăng xuất và gỡ máy); máy tính ⇒ chỉ «Đăng xuất»
    dienThoai: laDiDong(String(may.platform ?? "")),
    dangDung: !den && tenDung && (!may.child_id || conPhien === may.child_id) ? { id: tenDung.id, ten: tenDung.ten, avatar: tenDung.avatar,
      tu: may.dang_nhap_luc ? new Date(may.dang_nhap_luc).toISOString() : null } : null,
    baMeDung: den ? { den: den.toISOString(), tu: may.ba_me_tu ? new Date(may.ba_me_tu).toISOString() : null,
      // #1091 «Đến khi kết thúc» (trần 24 giờ)
      ...(may.ba_me_tu && den.getTime() - new Date(may.ba_me_tu).getTime() >= PHUT_DEN_KHI_KET_THUC * 60_000 ? { denKhiKetThuc: true } : {}) } : null,
    pinSaiToiDa: PIN_SAI_TOI_DA, pinChoGiay: PIN_CHO_GIAY,
    // #1005: máy chung tự đăng xuất sau N phút không dùng (null = máy riêng / iPhone / Ba Mẹ đặt Tắt) — lib/tu-dang-xuat.ts
    tuDangXuat: tuDangXuatPolicy(ds.length, may.platform, may.tu_dang_xuat_phut),
  };
}

/** Giữ chỗ MỘT lượt thử TRƯỚC khi so (một upsert nguyên tử — như gia-dinh.ts › ghepMay): gửi song song cũng chỉ `toiDa` lượt được so.
 *  Hết hạn chờ ⇒ đếm lại từ 1. → `{den}` (đang phải chờ — không so) hoặc `{lan}` (lượt thứ mấy trong đợt). */
async function giuLuot(khoa: string, toiDa: number, now: Date): Promise<{ den: Date } | { lan: number }> {
  // đợt mới khi: hạn chờ đã qua, hoặc lần thử cuối cũ hơn 15 phút (sai lẻ tẻ nhiều ngày không cộng dồn)
  const r = (await q<{ so_lan: number; khoa_den: Date | null }>(`insert into pin_sai(khoa, so_lan, cap_nhat) values ($1, 1, $2)
    on conflict (khoa) do update set
      so_lan = case when (pin_sai.khoa_den is not null and pin_sai.khoa_den <= $2) or coalesce(pin_sai.cap_nhat, $2) < $3 then 1 else pin_sai.so_lan + 1 end,
      khoa_den = case when (pin_sai.khoa_den is not null and pin_sai.khoa_den <= $2) or coalesce(pin_sai.cap_nhat, $2) < $3 then null else pin_sai.khoa_den end,
      cap_nhat = $2
    returning so_lan, khoa_den`, [khoa, now, new Date(now.getTime() - 15 * 60_000)]))[0];
  if (r.khoa_den && new Date(r.khoa_den).getTime() > now.getTime()) return { den: new Date(r.khoa_den) };
  if (r.so_lan > toiDa) return { den: new Date(now.getTime() + 1000) };     // lượt song song vượt đợt — lượt thứ toiDa đang đặt hạn chờ
  return { lan: r.so_lan };
}

/** Lượt `lan` sai: đủ `toiDa` ⇒ đặt hạn chờ. → còn bao nhiêu lần thử. */
async function ghiSai(khoa: string, lan: number, toiDa: number, choGiay: number, now: Date) {
  if (lan >= toiDa) await q(`update pin_sai set khoa_den = $2 where khoa = $1`, [khoa, new Date(now.getTime() + choGiay * 1000)]);
  return Math.max(0, toiDa - lan);
}

async function dangKhoa(khoa: string, now: Date) {
  const r = await one<{ khoa_den: Date | null }>(`select khoa_den from pin_sai where khoa = $1`, [khoa]);
  return r?.khoa_den && new Date(r.khoa_den).getTime() > now.getTime() ? new Date(r.khoa_den) : null;
}

/** Vân PIN cho agent (chỉ khi giải được PIN). */
const vanPinCon = (bm: string | null, con: string, pinMa: string | null) => {
  const p = bm ? giaiPin(con, pinMa) : null;
  return p && bm ? { vanPin: vanPin(bm, con, p) } : {};
};

/** #555: bộ đếm lượt thử PIN theo bé (`pinbe:<con>`, mọi máy) trong khung 1 giờ tính từ lượt đầu (cap_nhat = đầu khung).
 *  Giữ chỗ nguyên tử trước khi so → `{den}` (đã đủ PIN_SAI_BE_GIO lượt sai — chờ tới hết khung, lượt này không chiếm chỗ) hoặc `{lan}`.
 *  Lượt đúng / không so được trả lại chỗ (traLuot) ⇒ chỉ lượt SAI tính trần. */
async function giuLuotBe(con: string, now: Date): Promise<{ den: Date } | { lan: number; dau: Date }> {
  const r = (await q<{ so_lan: number; cap_nhat: Date }>(`insert into pin_sai(khoa, so_lan, cap_nhat) values ($1, 1, $2)
    on conflict (khoa) do update set
      so_lan = case when pin_sai.cap_nhat is null or pin_sai.cap_nhat <= $3 then 1 else pin_sai.so_lan + 1 end,
      cap_nhat = case when pin_sai.cap_nhat is null or pin_sai.cap_nhat <= $3 then $2 else pin_sai.cap_nhat end
    returning so_lan, cap_nhat`, [khoaBeCua(con), now, new Date(now.getTime() - BE_KHUNG_MS)]))[0];
  if (r.so_lan <= PIN_SAI_BE_GIO) return { lan: r.so_lan, dau: new Date(r.cap_nhat) };
  await traLuot(khoaBeCua(con));
  return { den: new Date(new Date(r.cap_nhat).getTime() + BE_KHUNG_MS) };
}
const BE_KHUNG_MS = 3600_000;
const khoaBeCua = (con: string) => `pinbe:${con}`;
/** Trả MỘT lượt đã giữ — lỗi DB khi trả không biến lượt đúng thành lỗi. */
const traLuot = (khoa: string) => q(`update pin_sai set so_lan = greatest(so_lan - 1, 0) where khoa = $1`, [khoa]).then(() => undefined, () => undefined);

/** Lượt đúng trả chỗ; không còn lượt sai nào trong khung ⇒ xoá dòng (khung sau tính từ lượt SAI đầu tiên, không từ lượt đúng). */
const traLuotBeDung = async (con: string) => {
  await traLuot(khoaBeCua(con));
  await q(`delete from pin_sai where khoa = $1 and so_lan <= 0`, [khoaBeCua(con)]).catch(() => undefined);
};

/** #565 — cron hằng ngày: bộ đếm sai PIN theo máy «pin:<máy>:<con>» đã hết khoá và không thử quá 1 ngày; dấu mã Ba Mẹ đã dùng
 *  «bmdung:<máy>:<mã>» hết hạn quá 1 ngày; sai mã Ba Mẹ «bmma:<máy>» như «pin:» (đường dọn theo máy ở dongMaBm chỉ chạy khi máy đó dùng mã lần nữa). → số dòng. */
export async function donBoDemPinMay(now = new Date()) {
  const moc = new Date(now.getTime() - 86_400_000);
  return (await q(`delete from pin_sai where ((khoa like 'pin:%' or khoa like 'bmma:%') and (khoa_den is null or khoa_den < $1) and coalesce(cap_nhat, '-infinity') < $1)
      or (khoa like 'bmdung:%' and khoa_den < $1) returning 1`, [moc])).length;
}

/** Cron hằng ngày (xoa-tai-khoan.ts › chayDonKiemToan): bộ đếm theo bé của khung đã qua. → số dòng. */
export async function donBoDemPinBe(now = new Date()) {
  return (await q(`delete from pin_sai where khoa like 'pinbe:%' and coalesce(cap_nhat, '-infinity') <= $1 returning 1`,
    [new Date(now.getTime() - BE_KHUNG_MS)])).length;
}

/** Bé đang bị trần theo bé (đủ PIN_SAI_BE_GIO lượt sai trong khung còn hiệu lực) ⇒ hạn chờ, theo id Con. */
async function khoaBe(con: string[], now: Date): Promise<Map<string, Date>> {
  if (!con.length) return new Map();
  const r = await q<{ khoa: string; cap_nhat: Date }>(`select khoa, cap_nhat from pin_sai where khoa = any($1::text[]) and so_lan >= $2 and cap_nhat > $3`,
    [con.map(khoaBeCua), PIN_SAI_BE_GIO, new Date(now.getTime() - BE_KHUNG_MS)]);
  return new Map(r.map((x) => [x.khoa.slice("pinbe:".length), new Date(new Date(x.cap_nhat).getTime() + BE_KHUNG_MS)]));
}

const choThu = (den: Date, now: Date) => Math.max(1, Math.ceil((den.getTime() - now.getTime()) / 1000));

const bang = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Bé chạm tên (+ PIN nếu có) ⇒ phiên Con 12 giờ + máy ghi «bé đang dùng». Sai ⇒ 401 `pin_sai` {conLan}; sai đủ 5 ⇒ 429 `pin_tam_khoa` {choGiay}. */
/** `o.agentCu` (#1127, đường cũ `pin {con, pin}`): kiểm PIN y hệt nhưng cấp phiên như chonCon — KHÔNG ghi «bé đang dùng», không đụng phiên bé khác
 *  (agent cũ không có đăng xuất, gửi không header nghĩa là «không bé nào»). */
export async function dangNhapBe(may: MayS3, conId: string, pin: unknown, now = new Date(), o: { agentCu?: boolean } = {}) {
  const c = await one<{ id: string; family_id: string; ten: string; avatar: string; pin_ma: string | null }>(
    `select id, family_id, ten, avatar, pin_ma from children where id = $1`, [conId]);
  if (!c || c.family_id !== may.family_id || !(await coNoi(may.id, c.id)))
    throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ này trên máy", 404);
  const khoa = `pin:${may.id}:${c.id}`;
  // #267: PIN chỉ dành cho máy chung — máy có đúng một Con nối (máy riêng, cùng định nghĩa `mayRieng` ở hoSoMay) và là Con này ⇒ vào thẳng, không kiểm PIN
  const mayRieng = (await idConMay(may.id)).length === 1;
  if (c.pin_ma && !mayRieng) {
    const tamKhoa = (den: Date) => new LoiPin("pin_tam_khoa", `Sai ${PIN_SAI_TOI_DA} lần rồi — chờ ${choThu(den, now)} giây rồi thử lại nhé`, 429,
      { choGiay: choThu(den, now), khoaDen: den.toISOString() });
    // #555: quá trần theo bé (mọi máy) ⇒ cùng mã lỗi pin_tam_khoa (agent hiện đếm ngược sẵn có), câu báo theo phút
    const tamKhoaBe = (den: Date) => new LoiPin("pin_tam_khoa", `Nhập sai PIN nhiều lần — chờ ${Math.ceil(choThu(den, now) / 60)} phút hoặc nhờ Ba Mẹ đặt PIN mới`, 429,
      { choGiay: choThu(den, now), khoaDen: den.toISOString(), theoBe: true });
    const vao = String(pin ?? "").trim();
    if (!vao) {
      const den = await dangKhoa(khoa, now); if (den) throw tamKhoa(den);
      const be = (await khoaBe([c.id], now)).get(c.id); if (be) throw tamKhoaBe(be);
      throw new LoiPin("can_pin", "Nhập PIN 4 số nhé", 400, { coPin: true });
    }
    // #555: PIN lưu bản mã mà máy chủ không giải được (khoá cũ đã mất) ⇒ không phải lỗi của bé: báo Ba Mẹ đặt lại, không tính lượt sai
    const that = giaiPin(c.id, c.pin_ma);
    if (!that) throw new LoiNghiepVu("pin_can_dat_lai", "PIN cần Ba Mẹ đặt lại — bấm «Quên PIN» để báo Ba Mẹ nhé", 409);
    // trần theo BÉ trên mọi máy giữ chỗ TRƯỚC (bị chặn thì không chiếm lượt của máy), rồi tới bộ đếm máy + bé
    const be = await giuLuotBe(c.id, now);
    if ("den" in be) throw tamKhoaBe(be.den);
    let g: Awaited<ReturnType<typeof giuLuot>>;
    try { g = await giuLuot(khoa, PIN_SAI_TOI_DA, now); } catch (e) { await traLuot(khoaBeCua(c.id)); throw e; }   // lỗi DB ⇒ không tính lượt sai
    if ("den" in g) { await traLuot(khoaBeCua(c.id)); throw tamKhoa(g.den); }
    if (!bang(vao, that)) {
      const conLan = await ghiSai(khoa, g.lan, PIN_SAI_TOI_DA, PIN_CHO_GIAY, now);
      await ghiSuKien(may.family_id, "sai_pin", { conLan, ...(be.lan >= PIN_SAI_BE_GIO ? { khoaGio: true } : {}) }, { con: c.id, may: may.id });
      if (be.lan === PIN_SAI_BE_GIO) {
        // lượt sai thứ PIN_SAI_BE_GIO trong khung ⇒ báo Ba Mẹ (có thể là người khác dò PIN); đặt PIN mới thì mở ngay (datPin xoá bộ đếm)
        await canhBao(may.family_id, "pin_bi_do", "chu_y", `PIN của ${c.ten} bị nhập sai ${PIN_SAI_BE_GIO} lần trong một giờ — máy tạm khoá PIN, đặt PIN mới để mở ngay`,
          { con: c.id, may: may.id, khoa: `pin_bi_do:${c.id}:${be.dau.getTime()}`, chiTiet: { may: may.name } });
        throw tamKhoaBe((await khoaBe([c.id], now)).get(c.id) ?? new Date(now.getTime() + BE_KHUNG_MS));
      }
      if (!conLan) throw tamKhoa(new Date(now.getTime() + PIN_CHO_GIAY * 1000));
      throw new LoiPin("pin_sai", `Chưa đúng · còn ${conLan} lần thử`, 401, { conLan });
    }
    await q(`delete from pin_sai where khoa = $1`, [khoa]);
    await traLuotBeDung(c.id);
  }
  if (o.agentCu) {
    const t = taoToken();
    await q(`insert into kid_sessions(id, child_id, device_id, expires_at) values ($1,$2,$3, $4::timestamptz + interval '12 hours')`, [sha(t), c.id, may.id, now.toISOString()]);
    await ghiSuKien(may.family_id, "doi_nguoi_may", { pin: !!c.pin_ma && !mayRieng }, { con: c.id, may: may.id });
    return { phienCon: t, con: { id: c.id, ten: c.ten, avatar: c.avatar }, coPin: !!c.pin_ma };
  }
  // #267 «Đổi người»: máy chỉ một bé một lúc — bé trước (khác bé này) hết phiên Con trên máy + phiên chơi trên máy dừng (phút bé trước dừng tính)
  // #340: một giao dịch, khoá dòng máy (for update) ⇒ hai bé đăng nhập cùng lúc trên một máy nối đuôi nhau: lượt sau thấy phiên Con của lượt
  // trước và xoá nó ⇒ máy chỉ còn MỘT phiên Con, con_dang_dung khớp phiên đó. Đọc con_dang_dung SAU khi khoá (không dùng bản `may` đã cũ).
  const t = taoToken();
  const truoc = await tx(async (tq) => {
    const m = (await tq<{ con_dang_dung: string | null }>(`select con_dang_dung from devices where id = $1 for update`, [may.id]))[0];
    const ds = (await tq<{ child_id: string }>(`select distinct child_id from kid_sessions where device_id = $1 and child_id <> $2`, [may.id, c.id])).map((r) => r.child_id);
    const cdd = m?.con_dang_dung ?? null;
    if (cdd && cdd !== c.id && !ds.includes(cdd)) ds.push(cdd);
    await tq(`delete from kid_sessions where device_id = $1 and child_id <> $2`, [may.id, c.id]);
    await tq(`insert into kid_sessions(id, child_id, device_id, expires_at) values ($1,$2,$3, $4::timestamptz + interval '12 hours')`, [sha(t), c.id, may.id, now.toISOString()]);
    await tq(`update devices set con_dang_dung = $2, dang_nhap_luc = $3, ba_me_den = null, ba_me_tu = null where id = $1`, [may.id, c.id, now]);
    return ds;
  });
  for (const x of truoc) await ketThucPhienTrenMay(may.id, x, now);
  // #1127: bé CHƯA có PIN vào máy dùng chung ⇒ nhắc Ba Mẹ đặt PIN (mục «Cần Ba Mẹ để ý», mỗi bé tối đa một lần một ngày; đặt PIN thì xong)
  if (!c.pin_ma && !mayRieng)
    await canhBao(may.family_id, "chua_pin", "chu_y", `${c.ten} chưa có PIN vào máy dùng chung — đặt PIN để chỉ ${c.ten} vào được`,
      { con: c.id, may: may.id, khoa: `chua_pin:${c.id}:${now.toISOString().slice(0, 10)}`, chiTiet: { may: may.name } });
  await ghiSuKien(may.family_id, "doi_nguoi_may", { pin: !!c.pin_ma && !mayRieng }, { con: c.id, may: may.id });
  return { phienCon: t, con: { id: c.id, ten: c.ten, avatar: c.avatar }, coPin: !!c.pin_ma, ...(c.pin_ma ? {} : { canDatPin: true }) };
}

/** «Đổi bé / Đăng xuất» (bé) hoặc «Khoá lại» (Ba Mẹ đang dùng) ⇒ máy về màn chọn tên: bỏ bé đang dùng, xoá phiên Con của máy, hết «Ba Mẹ dùng».
 *  #1005 `lyDo` (máy chung tự đăng xuất — agent gửi khong_dung / khoa_man / ngu, máy chủ tự gọi mat_ket_noi): hành vi y như trên, chỉ khác sự kiện
 *  `tu_dang_xuat {lyDo, phutDung}` cho bé vừa ra (thay `dang_xuat_may`). Ba Mẹ đang dùng máy ⇒ lyDo bỏ qua (không áp tự đăng xuất). */
export async function roiMay(may: MayS3, now = new Date(), lyDo?: LyDoTuDangXuat) {
  const ai = may.con_dang_dung ?? may.child_id ?? null, baMe = !!baMeDen(may, now);   // máy riêng: Con của máy dù chưa ghi con_dang_dung
  await q(`update devices set con_dang_dung = null, dang_nhap_luc = null, ba_me_den = null, ba_me_tu = null where id = $1`, [may.id]);
  await q(`delete from kid_sessions where device_id = $1`, [may.id]);
  await ketThucPhienTrenMay(may.id, ai, now);            // #267: «Đổi người» / đăng xuất ⇒ phút của bé trước dừng tính
  if (lyDo && ai && !baMe) await ghiTuDangXuat(may, ai, lyDo, now);
  else if (lyDo && !ai && !baMe) { /* máy đã trống (vd lưới an toàn mat_ket_noi đã đăng xuất trước khi agent gửi bù «ngu») ⇒ không ghi sự kiện rỗng */ }
  else await ghiSuKien(may.family_id, baMe ? "ba_me_khoa_lai" : "dang_xuat_may", {}, { con: ai, may: may.id });
  return { ok: true, khoa: true };
}

/** Sự kiện `tu_dang_xuat {lyDo, phutDung}` — mất kết nối: bé coi như đã ra từ lần liên lạc cuối của máy (không tính phần máy im). */
async function ghiTuDangXuat(may: MayS3, ai: string, lyDo: LyDoTuDangXuat, now: Date) {
  const het = lyDo === "mat_ket_noi" && may.last_seen ? Math.min(now.getTime(), new Date(may.last_seen).getTime()) : now.getTime();
  const phutDung = may.dang_nhap_luc ? Math.max(0, Math.round((het - new Date(may.dang_nhap_luc).getTime()) / 60_000)) : 0;
  await ghiSuKien(may.family_id, "tu_dang_xuat", { lyDo, phutDung }, { con: ai, may: may.id });
}

/** #1005 lưới an toàn: máy chung im quá N + 2 phút mà còn ghi bé đang dùng ⇒ lần liên lạc này đăng xuất bé (`mat_ket_noi`) TRƯỚC khi xử lý lời gọi
 *  (bé không được tính tiếp, máy về màn chọn tên). Sửa luôn `may` trong bộ nhớ để phần sau của lời gọi thấy máy đã trống. → đã đăng xuất chưa. */
export async function xetMatKetNoi(may: MayS3, now = new Date()) {
  if (!may.con_dang_dung || may.child_id) return false;            // máy riêng (child_id) / chưa ai vào ⇒ không xét
  if (!hetDoMatKetNoi(may, 2, now)) return false;                  // xét giờ trước (rẻ) — đường nóng: long-poll / nhịp mỗi vài chục giây
  if (!hetDoMatKetNoi(may, (await idConMay(may.id)).length, now)) return false;
  // khoá dòng máy (như dangNhapBe): chỉ đăng xuất khi máy VẪN ghi đúng lượt vào đã đọc — bé vừa đăng nhập lại song song thì giữ nguyên
  const ai = may.con_dang_dung, vao = may.dang_nhap_luc ? new Date(may.dang_nhap_luc).getTime() : null;
  const ra = await tx(async (tq) => {
    const m = (await tq<{ con_dang_dung: string | null; dang_nhap_luc: Date | null }>(`select con_dang_dung, dang_nhap_luc from devices where id = $1 for update`, [may.id]))[0];
    if (!m || m.con_dang_dung !== ai || (m.dang_nhap_luc ? new Date(m.dang_nhap_luc).getTime() : null) !== vao) return false;
    await tq(`update devices set con_dang_dung = null, dang_nhap_luc = null where id = $1`, [may.id]);
    await tq(`delete from kid_sessions where device_id = $1`, [may.id]);
    return true;
  });
  if (!ra) return false;
  await ketThucPhienTrenMay(may.id, ai, now, { khongTinhKhoangIm: true });
  await ghiTuDangXuat(may, ai, "mat_ket_noi", now);
  Object.assign(may, { con_dang_dung: null, dang_nhap_luc: null });
  return true;
}

/** «Quên PIN» ⇒ báo Ba Mẹ (cảnh báo loai quen_pin — mục «Cần Ba Mẹ để ý»). Đang có báo chưa xử lý ⇒ không báo trùng. */
export async function quenPin(may: MayS3, conId: string) {
  const c = await one<{ id: string; family_id: string; ten: string }>(`select id, family_id, ten from children where id = $1`, [conId]);
  if (!c || c.family_id !== may.family_id || !(await coNoi(may.id, c.id))) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ này trên máy", 404);
  // cùng cửa sổ 7 ngày với «Cần Ba Mẹ để ý» (can-de-y.ts) — báo cũ hơn không còn hiện ⇒ không được chặn báo mới
  const co = await one(`select 1 from alerts where family_id = $1 and child_id = $2 and loai = 'quen_pin' and not da_doc
                          and created_at > now() - interval '7 days'`, [c.family_id, c.id]);
  if (!co) {
    await canhBao(c.family_id, "quen_pin", "chu_y", `${c.ten} quên PIN vào máy — đặt PIN mới trong hồ sơ con`, { con: c.id, may: may.id, chiTiet: { may: may.name } });
    await ghiSuKien(c.family_id, "quen_pin", { may: may.name }, { con: c.id, may: may.id });
  }
  return { daGui: true, lapLai: !!co };
}

/** «Ba Mẹ nhập mã» trên máy: mã mở máy (cùng mã khi mất mạng) ⇒ «Ba Mẹ đang dùng máy» trong số phút mã mang (15 / 30 / 60).
 *  Sai 5 lần ⇒ chờ 10 phút (theo máy). Không tính giờ con trong lúc đó (api-may.ts bỏ usage / nhịp phiên). */
export async function baMeMoMay(may: MayS3, ma: unknown, now = new Date()) {
  const phut = await dungMaBaMe(may, ma, now);
  return moChoBaMe(may, phut, now);
}

/** #1079 «Đăng xuất máy» bằng mã Ba Mẹ: kiểm + dùng mã (như ba-me-mo: sai 5 lần chờ, mỗi mã một lượt) rồi đăng xuất NGAY trong cùng lời gọi —
 *  không bật «Ba Mẹ dùng» (mất mạng giữa chừng không để máy mở hết). Bỏ bé đang dùng, xoá phiên Con, hết «Ba Mẹ dùng» nếu đang có ⇒ máy về chọn tên. */
export async function baMeDangXuat(may: MayS3, ma: unknown, now = new Date()) {
  await dungMaBaMe(may, ma, now);
  // bé đang dùng đọc SAU khi khoá dòng máy (như moChoBaMe / dangNhapBe) — bé vừa đăng nhập song song cũng bị đăng xuất
  const ai = await tx(async (tq) => {
    const m = (await tq<{ con_dang_dung: string | null; child_id: string | null }>(`select con_dang_dung, child_id from devices where id = $1 for update`, [may.id]))[0];
    await tq(`update devices set con_dang_dung = null, dang_nhap_luc = null, ba_me_den = null, ba_me_tu = null where id = $1`, [may.id]);
    await tq(`delete from kid_sessions where device_id = $1`, [may.id]);
    return m?.con_dang_dung ?? m?.child_id ?? null;
  });
  await ketThucPhienTrenMay(may.id, ai, now);
  await ghiSuKien(may.family_id, "dang_xuat_may", { maBaMe: true }, { con: ai, may: may.id });
  return { ok: true, khoa: true };
}

// ---------------------------------------------------------------- #1091 điện thoại: xác thực mã trước, Ba Mẹ chọn sau
/** Vé sau khi xác thực mã — 10 phút, một lượt; lưu băm trong pin_sai (khoá `bmve:<máy>:<băm>`, khoa_den = hạn). */
const VE_GIAY = 600;
/** Phiên Ba Mẹ «Đến khi kết thúc»: không có hạn thật — giữ trong ba_me_den bằng trần 24 giờ (Ba Mẹ bấm «Kết thúc phiên» là về chọn tên). */
export const PHUT_DEN_KHI_KET_THUC = 24 * 60;
export const PHUT_BA_ME_TOI_DA = 12 * 60;

/** `POST ba-me-xac-thuc {ma}`: kiểm + dùng mã (như ba-me-mo: sai 5 lần chờ, mỗi mã một lượt) — CHƯA đổi gì trên máy. Trả vé cho bước Ba Mẹ chọn. */
export async function baMeXacThuc(may: MayS3, ma: unknown, now = new Date()) {
  chiDienThoai(may);
  await dungMaBaMe(may, ma, now);
  const ve = taoToken();
  await q(`delete from pin_sai where khoa like $1 and khoa_den <= $2`, [`bmve:${may.id}:%`, now]);   // vé cũ hết hạn (Ba Mẹ Hủy / bỏ dở)
  await q(`insert into pin_sai(khoa, so_lan, khoa_den, cap_nhat) values ($1, 0, $2, $3) on conflict (khoa) do update set khoa_den = excluded.khoa_den`,
    [`bmve:${may.id}:${sha(ve)}`, new Date(now.getTime() + VE_GIAY * 1000), now]);
  return { ve, hetGiay: VE_GIAY };
}

/** Mã Ba Mẹ có hai lựa chọn chỉ trên điện thoại; máy tính chỉ «Đăng xuất» (ba-me-dang-xuat). */
function chiDienThoai(may: MayS3) {
  if (!laDiDong(String(may.platform ?? ""))) throw new LoiNghiepVu("chi_dien_thoai", "Máy tính chỉ đăng xuất bằng mã Ba Mẹ", 403);
}

/** Dùng vé một lượt: xoá NGUYÊN TỬ lúc lấy (hai lời gọi song song chỉ một lời qua); việc sau đó lỗi ⇒ trả vé lại — không mất mã Ba Mẹ đã xác thực. */
async function dungVe<T>(may: MayS3, ve: unknown, now: Date, lam: () => Promise<T>): Promise<T> {
  chiDienThoai(may);
  const khoa = typeof ve === "string" && ve ? `bmve:${may.id}:${sha(ve)}` : null;
  const r = khoa ? await q<{ khoa_den: Date }>(`delete from pin_sai where khoa = $1 and khoa_den > $2 returning khoa_den`, [khoa, now]) : [];
  if (!khoa || !r.length) throw new LoiNghiepVu("ve_sai", "Phiên xác thực đã hết — nhập lại mã Ba Mẹ", 401);
  try { return await lam(); }
  catch (e) {
    await q(`insert into pin_sai(khoa, so_lan, khoa_den, cap_nhat) values ($1, 0, $2, $3) on conflict (khoa) do nothing`, [khoa, r[0].khoa_den, now]).catch(() => {});
    throw e;
  }
}

/** «Mở máy cho Ba Mẹ» sau khi xác thực: `phut` = số phút Ba Mẹ đặt (1–720) hoặc null = «Đến khi kết thúc». Tạm dừng phiên Con (không trừ giờ Con). */
export async function baMeMoTheoVe(may: MayS3, ve: unknown, phut: unknown, now = new Date()) {
  const p = phut === null || phut === undefined || phut === "" ? null : Math.round(Number(phut));
  if (p !== null && !(Number.isFinite(p) && p >= 1 && p <= PHUT_BA_ME_TOI_DA)) throw new LoiNghiepVu("phut_sai", `Thời lượng từ 1 đến ${PHUT_BA_ME_TOI_DA} phút`, 400);
  const r = await dungVe(may, ve, now, () => moChoBaMe(may, p ?? PHUT_DEN_KHI_KET_THUC, now, p === null));
  return { ...r, denKhiKetThuc: p === null };
}

/** «Đăng xuất và gỡ máy» (Ba Mẹ đã xác nhận «Gỡ máy»): kết thúc phiên Con rồi gỡ ghép máy khỏi gia đình (như gỡ tại máy). */
export async function baMeGoMay(may: MayS3, ve: unknown, now = new Date()) {
  await dungVe(may, ve, now, async () => {
    await ketThucPhienTrenMay(may.id, may.con_dang_dung ?? may.child_id ?? null, now);
    await daGoTaiMay(may, "ma_ba_me");
  });
  return { ok: true, daGo: true };
}

// ---------------------------------------------------------------- #1096 iPhone mất mạng: máy tự kiểm mã, có mạng lại thì báo
/** Lượt «Mở máy cho Ba Mẹ» làm lúc mất mạng chỉ được báo trong vòng một ngày (= trần phiên «Đến khi kết thúc»). */
const BAO_OFFLINE_TOI_DA_MS = PHUT_DEN_KHI_KET_THUC * 60_000;

/** `POST ba-me-mo-offline {ma, luc, moLuc?, phut|null, ketThuc?}`: máy (điện thoại) đã tự kiểm mã lúc `luc` khi mất mạng và mở cho Ba Mẹ lúc `moLuc`
 *  (trong vé 10 phút sau `luc`; thiếu / lệch ⇒ tính từ `luc`); có mạng lại thì báo.
 *  Máy chủ kiểm lại mã ĐÚNG mốc `luc` (bí mật offline của máy; sai ⇒ đếm sai như mã thường, mỗi mã một lượt). Phiên Ba Mẹ còn hạn
 *  (`luc` + số phút, hoặc 24 giờ khi «Đến khi kết thúc»; Ba Mẹ đã bấm «Kết thúc phiên» lúc `ketThuc` thì tới đó) ⇒ bật «Ba Mẹ dùng» tới hạn;
 *  hết hạn rồi ⇒ chỉ ghi nhận (`daHet`). */
export async function baMeMoOffline(may: MayS3, b: { ma?: unknown; luc?: unknown; moLuc?: unknown; phut?: unknown; ketThuc?: unknown }, now = new Date()) {
  chiDienThoai(may);
  const luc = lucBaoOffline(b.luc, now);
  const p = b.phut === null || b.phut === undefined || b.phut === "" ? null : Math.round(Number(b.phut));
  if (p !== null && !(Number.isFinite(p) && p >= 1 && p <= PHUT_BA_ME_TOI_DA)) throw new LoiNghiepVu("phut_sai", `Thời lượng từ 1 đến ${PHUT_BA_ME_TOI_DA} phút`, 400);
  // báo lặp đúng lượt đã nhận (lần trước máy mất trả lời) ⇒ 200 daBao, không mở lại; mã đã dùng cho việc khác vẫn 409
  const maBam = sha(`${String(b.ma ?? "").replace(/\D/g, "")}|${luc}`);
  if (await one(`select 1 from events where device_id = $1 and loai = 'ba_me_mo_offline' and chi_tiet->>'maBam' = $2`, [may.id, maBam])) return { ok: true, daBao: true };
  await dungMaBaMe(may, b.ma, now, new Date(luc));
  const kt = b.ketThuc === undefined || b.ketThuc === null ? Number.NaN : Date.parse(String(b.ketThuc));
  const mo = Date.parse(String(b.moLuc ?? ""));
  const tu = Number.isFinite(mo) && mo >= luc && mo <= luc + (VE_GIAY + 60) * 1000 ? mo : luc;
  const den = Math.min(tu + (p ?? PHUT_DEN_KHI_KET_THUC) * 60_000, Number.isFinite(kt) ? Math.max(kt, tu) : Infinity);
  await ghiSuKien(may.family_id, "ba_me_mo_offline", { luc: new Date(luc).toISOString(), den: new Date(den).toISOString(), phut: p, maBam }, { may: may.id });
  if (den <= now.getTime()) return { ok: true, daHet: true };
  const r = await moChoBaMe(may, Math.ceil((den - now.getTime()) / 60_000), now, p === null && !Number.isFinite(kt));
  return { ...r, denKhiKetThuc: p === null && !Number.isFinite(kt) };
}

/** Mốc máy tự kiểm mã lúc mất mạng: không quá 7 phút tới (đồng hồ máy nhanh — mã nhận ±1 bước 5 phút), không cũ hơn `toiDaMs`. */
function lucBaoOffline(v: unknown, now: Date, toiDaMs = BAO_OFFLINE_TOI_DA_MS) {
  const luc = Date.parse(String(v ?? ""));
  if (!Number.isFinite(luc) || luc > now.getTime() + 420_000 || luc < now.getTime() - toiDaMs) throw new LoiNghiepVu("luc_sai", "Mốc giờ không hợp lệ", 400);
  return luc;
}
/** Gỡ máy lúc mất mạng báo được trong 30 ngày (máy đã quên token, không còn gì để lạm dụng — chỉ cần máy chủ biết để xoá máy). */
const BAO_GO_TOI_DA_MS = 30 * 24 * 3600_000;

/** `POST ba-me-go-may {offline: true, ma, luc}`: Ba Mẹ đã gỡ máy bằng mã lúc mất mạng (máy tự kiểm mã, đã gỡ khiên + quên token tại máy) — có mạng
 *  lại máy báo bằng token cũ. Máy chủ kiểm lại mã đúng mốc `luc` (như ba-me-mo-offline) ⇒ kết thúc phiên Con rồi gỡ ghép như `ba-me-go-may {ve}`,
 *  nhật ký «bằng mã Ba Mẹ». Không có mã đúng ⇒ không gỡ (gỡ không mã vẫn là `da-go`, kèm cảnh báo). */
export async function baMeGoMayOffline(may: MayS3, b: { ma?: unknown; luc?: unknown }, now = new Date()) {
  chiDienThoai(may);
  await dungMaBaMe(may, b.ma, now, new Date(lucBaoOffline(b.luc, now, BAO_GO_TOI_DA_MS)));
  await ketThucPhienTrenMay(may.id, may.con_dang_dung ?? may.child_id ?? null, now);
  await daGoTaiMay(may, "ma_ba_me");
  return { ok: true, daGo: true };
}

/** Kiểm mã Ba Mẹ (mã mở máy 15/30/60) và đánh dấu đã dùng ⇒ số phút của mã. Sai ⇒ 401 `ma_sai` {conLan}; sai đủ ⇒ 429 `ma_tam_khoa`; dùng rồi ⇒ 409.
 *  `kiemLuc`: mốc kiểm mã (#1096 máy báo lại mã đã tự kiểm lúc mất mạng) — mặc định `now`. */
async function dungMaBaMe(may: MayS3, ma: unknown, now: Date, kiemLuc = now) {
  const khoa = `bmma:${may.id}`;
  const tamKhoa = (den: Date) => new LoiPin("ma_tam_khoa", "Nhập sai mã nhiều lần — đợi một lúc rồi thử lại", 429, { choGiay: choThu(den, now) });
  const g = await giuLuot(khoa, MA_BA_ME_SAI_TOI_DA, now);
  if ("den" in g) throw tamKhoa(g.den);
  const bm = await biMatOfflineMay(may.id);
  const sach = String(ma ?? "").replace(/\D/g, "");
  const phut = bm ? kiemMaOfflinePhut(bm, sach, kiemLuc) : null;
  if (!phut) {
    const conLan = await ghiSai(khoa, g.lan, MA_BA_ME_SAI_TOI_DA, MA_BA_ME_CHO_PHUT * 60, now);
    await ghiSuKien(may.family_id, "sai_ma_ba_me", { conLan }, { may: may.id });
    if (!conLan) throw tamKhoa(new Date(now.getTime() + MA_BA_ME_CHO_PHUT * 60_000));
    throw new LoiPin("ma_sai", `Mã chưa đúng · còn ${conLan} lần thử`, 401, { conLan });
  }
  // mỗi mã MỘT lượt (như agent-win MoTamOffline): Con thấy mã Ba Mẹ gõ thì không dùng lại được sau «Khoá lại». Giữ dấu 1 ngày + 20 phút (#1096):
  // máy báo lại mã đã tự kiểm lúc mất mạng với mốc tới 1 ngày trước ⇒ mã đã dùng (online hay báo lặp) không mở lại được trong cả cửa sổ đó.
  await q(`delete from pin_sai where khoa like $1 and khoa_den < $2`, [`bmdung:${may.id}:%`, now]);    // dọn dấu mã đã hết hạn của máy
  const daDung = await q(`insert into pin_sai(khoa, so_lan, khoa_den) values ($1, 1, $2) on conflict (khoa) do update
      set so_lan = 1, khoa_den = excluded.khoa_den where pin_sai.khoa_den <= $3 returning khoa`, [`bmdung:${may.id}:${sach}`, new Date(Math.max(now.getTime(), kiemLuc.getTime()) + BAO_OFFLINE_TOI_DA_MS + 20 * 60_000), now]);
  if (!daDung.length) throw new LoiNghiepVu("ma_da_dung", "Mã này đã dùng rồi — mở app Ba Mẹ lấy mã mới", 409);   // không xoá bộ đếm sai
  await q(`delete from pin_sai where khoa = $1`, [khoa]);
  return phut;
}

async function moChoBaMe(may: MayS3, phut: number, now: Date, denKhiKetThuc = false) {
  const het = new Date(now.getTime() + phut * 60_000);
  // bé đang dùng (máy riêng: Con của máy) — đọc SAU khi khoá dòng máy (bé vừa đăng nhập song song không bị bỏ sót), như dangNhapBe
  const ai = await tx(async (tq) => {
    const m = (await tq<{ con_dang_dung: string | null; child_id: string | null }>(`select con_dang_dung, child_id from devices where id = $1 for update`, [may.id]))[0];
    await tq(`update devices set ba_me_den = $2, ba_me_tu = $3, con_dang_dung = null, dang_nhap_luc = null where id = $1`, [may.id, het, now]);
    await tq(`delete from kid_sessions where device_id = $1`, [may.id]);
    return m?.con_dang_dung ?? m?.child_id ?? null;
  });
  // #340: Ba Mẹ mở máy bằng mã ⇒ phiên chơi của bé đang dùng dừng (như «Đăng xuất») — không treo «máy đang chơi» khiến bé không mở được ở máy khác
  await ketThucPhienTrenMay(may.id, ai, now);
  await ghiSuKien(may.family_id, "ba_me_mo_may", denKhiKetThuc ? { denKhiKetThuc: true } : { phut }, { con: may.child_id, may: may.id });
  return { baMeDung: { den: het.toISOString(), tu: now.toISOString() }, phut };
}

/** Khối «ai đang dùng máy» gắn vào phản hồi dong-bo / nhip: loai = con | ba_me | chua (máy dùng chung chưa ai vào). */
export async function nguoiDungMay(may: MayS3, con: string | null, now = new Date()) {
  const den = baMeDen(may, now);
  if (den) return { loai: "ba_me" as const, den: den.toISOString() };
  if (!con) return { loai: "chua" as const };
  const c = await one<{ ten: string; pin_ma: string | null }>(`select ten, pin_ma from children where id = $1`, [con]);
  return { loai: "con" as const, con: { id: con, ten: c?.ten ?? "", coPin: !!c?.pin_ma } };
}
