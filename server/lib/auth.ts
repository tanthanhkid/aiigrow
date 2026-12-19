// Ba Mẹ: đăng ký bằng số điện thoại hoặc email + OTP (FR-01.01), mật khẩu băm scrypt, phiên Bearer (app Ba Mẹ giữ token trong SecureStore).
// Không đụng next/headers ở đây — route tự đọc header, lib test được thẳng bằng node --test.
// OTP: CHƯA có nhà cung cấp SMS/email (CẦN ANH, KE-HOACH mục 5.1) ⇒ `guiOtp` trả mã về ở chế độ thử (AIIGROW_OTP_THU=1 hoặc không phải
// production); có nhà cung cấp thì gửi thật ở đây và bỏ trả mã.
import { createHash, randomBytes, randomInt, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { one, q, tx, newId, type Q } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { chuanDinhDanh } from "./dinh-danh.ts";
import * as gh from "./gioi-han-dang-nhap.ts";
import { coXuongDong } from "./chuoi-tuyen-tinh.ts";

const scrypt = promisify(_scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
const PHIEN_NGAY = 90;
const OTP_PHUT = 10;
const OTP_SAI_TOI_DA = 5;
const OTP_KHUNG_MS = 3_600_000;        // khung đếm OTP: 1 giờ cố định
const OTP_GUI_DINH_DANH = 3;           // tối đa 3 mã/giờ cho một số/email
const OTP_GUI_IP = 20;                 // tối đa 20 yêu cầu gửi mã/giờ cho một nguồn gọi (IP)
const OTP_SAI_KHUNG = 10;              // cộng dồn ≥10 lần nhập sai trong khung 1 giờ ⇒ khoá tới hết khung (≤60 phút), không tính theo từng mã

export const sha = (s: string) => createHash("sha256").update(s).digest("base64url");
export const taoToken = () => randomBytes(32).toString("base64url");

export async function bamMatKhau(mk: string) {
  const muoi = randomBytes(16);
  return `s1$${muoi.toString("base64url")}$${(await scrypt(mk, muoi, 32)).toString("base64url")}`;
}

export async function dungMatKhau(mk: string, bam: string) {
  const [, muoi, h] = bam.split("$");
  const a = await scrypt(mk, Buffer.from(muoi, "base64url"), 32);
  const b = Buffer.from(h, "base64url");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Chuẩn hoá định danh — MỘT hàm cho mọi chỗ ghi và so (lib/dinh-danh.ts, #877). */
export { chuanDinhDanh };

/** Tiền tố định danh của tài khoản tạo bằng Facebook (`fb:<id Facebook>` — dang-nhap-mxh.ts). chuanDinhDanh không nhận được nó.
 *  SQL trong schema.ts (SQL_CHUYEN_FB) và thanh-vien.ts viết cứng 'fb:' — đổi thì đổi cùng. */
export const TIEN_TO_FB = "fb:";
/** Định danh để HIỆN (app, danh sách thành viên): tài khoản tạo bằng Facebook ⇒ «Facebook». */
export const hienDinhDanh = (d: string) => (d.startsWith(TIEN_TO_FB) ? "Facebook" : d);

const cheDoThu = () => process.env.AIIGROW_OTP_THU === "1" || process.env.NODE_ENV !== "production";

/** Gửi mã 6 số (hạn 10 phút). → {guiDen, ma?} — `ma` chỉ có ở chế độ thử. */
export async function guiOtp(dinhDanh: unknown, mucDich: "dang_ky" | "quen_mk", nguon = "?", now = Date.now()) {
  const d = chuanDinhDanh(dinhDanh);
  if (!d) throw new LoiNghiepVu("dinh_danh_sai", "Nhập số điện thoại (10 số) hoặc email");
  // Trần gửi TRƯỚC mọi nhánh khác (cùng một câu trả lời cho mọi số/email, không lộ tài khoản) — chặn dò mã và SMS pumping.
  // Giữ chỗ bằng một upsert nguyên tử theo khung giờ cố định (cùng kiểu ghepMay).
  const khung = Math.floor(now / OTP_KHUNG_MS);
  await q(`delete from pin_sai where khoa ~ '^otp(ip|gui|sai|xn):' and substring(khoa from '[0-9]+$')::bigint < $1`, [khung - 1]);   // dọn khung cũ
  for (const [khoa, toiDa] of [[`otpip:${nguon}:${khung}`, OTP_GUI_IP], [`otpgui:${d}:${khung}`, OTP_GUI_DINH_DANH]] as const) {
    const s = (await q<{ so_lan: number }>(`insert into pin_sai(khoa, so_lan) values ($1, 1)
      on conflict (khoa) do update set so_lan = pin_sai.so_lan + 1 returning so_lan`, [khoa]))[0];
    if (s.so_lan > toiDa) throw new LoiNghiepVu("otp_gui_nhieu", "Đã yêu cầu mã quá nhiều lần — thử lại sau ít phút", 429);
  }
  const co = await one<{ co_mk: boolean }>(`select pass_hash is not null as co_mk from parents where dinh_danh = $1`, [d]);
  if (mucDich === "dang_ky" && co) throw new LoiNghiepVu("da_co_tai_khoan", "Số/email này đã có tài khoản — chọn Đăng nhập", 409);
  // Mã thử trả thẳng trong phản hồi: với quên mật khẩu, ai biết số/email cũng chiếm được tài khoản ⇒ prod chặn tới khi có kênh SMS/mail thật.
  // Chặn TRƯỚC khi xét có tài khoản: cùng một câu trả lời cho mọi số/email (không dò được số nào có tài khoản).
  if (mucDich === "quen_mk" && process.env.NODE_ENV === "production")
    throw new LoiNghiepVu("otp_chua_mo", "Chưa gửi được mã xác thực — AiiLab đang mở kênh gửi mã", 503);
  // không lộ số/email nào có tài khoản. Tài khoản Google / Facebook chưa từng có mật khẩu: không phát mã (quên mật khẩu không đặt được
  // mật khẩu cho nó — phải xác minh lại bằng đúng tài khoản MXH, POST dat-mat-khau), trả y như không có tài khoản.
  if (mucDich === "quen_mk" && (!co || !co.co_mk)) return { guiDen: d };
  if (!cheDoThu()) throw new LoiNghiepVu("otp_chua_mo", "Chưa gửi được mã xác thực — AiiLab đang mở kênh gửi mã", 503);
  const ma = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await q(`insert into otp(dinh_danh, ma_hash, muc_dich, het) values ($1, $2, $3, now() + make_interval(mins => $4))
           on conflict (dinh_danh) do update set ma_hash = excluded.ma_hash, muc_dich = excluded.muc_dich, het = excluded.het, so_lan = 0`,
    [d, sha(`${d}:${ma}`), mucDich, OTP_PHUT]);
  return { guiDen: d, ma };
}

/** #896: mã 6 số XÁC NHẬN LẠI chủ tài khoản đang đăng nhập (gỡ máy) — chỉ gửi về CHÍNH định danh đăng nhập `d` (không nhận định danh từ
 *  người gọi). Trần riêng 3 mã / giờ cho một số/email. Gọi `gui(ma)` rồi mới ghi mã (hạn 10 phút, muc_dich xac_nhan) — `gui`
 *  trả false (chưa gửi được) ⇒ 503, không ghi. Việc chọn kênh (email thật / SĐT chưa có SMS) ở lib/xac-nhan-lai.ts. → mã (cho chế độ thử). */
export async function taoMaXacNhan(d: string, gui: (ma: string) => Promise<boolean>, now = Date.now()) {
  const khung = Math.floor(now / OTP_KHUNG_MS);
  // bộ đếm RIÊNG (otpxn) — người ngoài gọi otp dang_ky / quen_mk cho số/email này không làm Ba Mẹ hết lượt nhận mã xác nhận
  const s = (await q<{ so_lan: number }>(`insert into pin_sai(khoa, so_lan) values ($1, 1)
    on conflict (khoa) do update set so_lan = pin_sai.so_lan + 1 returning so_lan`, [`otpxn:${d}:${khung}`]))[0];
  if (s.so_lan > OTP_GUI_DINH_DANH) throw new LoiNghiepVu("otp_gui_nhieu", "Đã yêu cầu mã quá nhiều lần — thử lại sau ít phút", 429);
  const ma = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // gửi TRƯỚC, ghi sau: gửi hỏng thì mã cũ (nếu có) vẫn dùng được
  if (!(await gui(ma))) {
    // gửi hỏng không tính lượt (thư chập chờn không khoá Ba Mẹ khỏi mã cả giờ)
    await q(`update pin_sai set so_lan = greatest(so_lan - 1, 0) where khoa = $1`, [`otpxn:${d}:${khung}`]);
    throw new LoiNghiepVu("otp_chua_mo", "Chưa gửi được mã — thử lại sau ít phút", 503);
  }
  await q(`insert into otp(dinh_danh, ma_hash, muc_dich, het) values ($1, $2, 'xac_nhan', now() + make_interval(mins => $3))
           on conflict (dinh_danh) do update set ma_hash = excluded.ma_hash, muc_dich = excluded.muc_dich, het = excluded.het, so_lan = 0`,
    [d, sha(`${d}:${ma}`), OTP_PHUT]);
  return ma;
}

/** Khoá đếm lần nhập sai OTP của một định danh trong khung giờ — KHÔNG reset khi gửi mã mới. */
const khoaOtpSai = (d: string, now: number) => `otpsai:${d}:${Math.floor(now / OTP_KHUNG_MS)}`;

async function dungOtp(t: Q, d: string, ma: unknown, mucDich: string, now = Date.now()) {
  const khoa = khoaOtpSai(d, now);
  const da = (await t<{ so_lan: number }>(`select so_lan from pin_sai where khoa = $1`, [khoa]))[0];
  if (da && da.so_lan >= OTP_SAI_KHUNG) throw new LoiNghiepVu("otp_tam_khoa", "Nhập sai mã quá nhiều lần — thử lại sau tối đa 1 giờ", 429);
  const r = (await t<{ ma_hash: string; muc_dich: string; het: Date; so_lan: number }>(
    `select ma_hash, muc_dich, het, so_lan from otp where dinh_danh = $1 for update`, [d]))[0];
  if (!r || r.muc_dich !== mucDich || new Date(r.het) < new Date()) throw new LoiNghiepVu("otp_het_han", "Mã đã hết hạn — gửi lại mã mới");
  if (r.so_lan >= OTP_SAI_TOI_DA) throw new LoiNghiepVu("otp_qua_so_lan", "Nhập sai quá nhiều lần — gửi lại mã mới");
  if (r.ma_hash !== sha(`${d}:${String(ma ?? "").trim()}`)) {
    await t(`update otp set so_lan = so_lan + 1 where dinh_danh = $1`, [d]);
    await t(`insert into pin_sai(khoa, so_lan) values ($1, 1) on conflict (khoa) do update set so_lan = pin_sai.so_lan + 1`, [khoa]);
    return false;
  }
  await t(`delete from otp where dinh_danh = $1`, [d]);
  await t(`delete from pin_sai where khoa = $1`, [khoa]);
  return true;
}

/** Tạo nhà mới + Ba Mẹ là người tạo nhà (trong giao dịch `t`). `bam` null = tài khoản Google / Facebook (dang-nhap-mxh.ts). → id Ba Mẹ. */
export async function taoNha(t: Q, d: string, ten: string, bam: string | null) {
  const fam = newId(), id = newId();
  await t(`insert into families(id, ten) values ($1, $2)`, [fam, `Nhà ${ten}`]);
  // L6 (thiết kế 05/11): người đăng ký là «Ba Mẹ» và là người tạo nhà (families.chu_id) — không còn vai «Chủ gia đình»
  await t(`insert into parents(id, family_id, dinh_danh, ten, vai, pass_hash) values ($1, $2, $3, $4, 'ba_me', $5)`, [id, fam, d, ten, bam]);
  await t(`update families set chu_id = $2 where id = $1`, [fam, id]);
  return id;
}

/** Đăng ký: OTP đúng ⇒ tạo gia đình + Ba Mẹ là Chủ gia đình. → id Ba Mẹ. */
export async function dangKy(b: { dinhDanh?: unknown; ma?: unknown; ten?: unknown; matKhau?: unknown }) {
  const d = chuanDinhDanh(b.dinhDanh);
  if (!d) throw new LoiNghiepVu("dinh_danh_sai", "Nhập số điện thoại (10 số) hoặc email");
  const ten = String(b.ten ?? "").trim().slice(0, 40);
  if (!ten) throw new LoiNghiepVu("thieu_ten", "Cho biết tên gọi của Ba/Mẹ");
  const mk = String(b.matKhau ?? "");
  if (mk.length < 8) throw new LoiNghiepVu("mk_ngan", "Mật khẩu cần ít nhất 8 ký tự");
  const bam = await bamMatKhau(mk);
  const kq = await tx(async (t) => {
    if (!(await dungOtp(t, d, b.ma, "dang_ky"))) return null;          // lần sai vẫn được ghi (không rollback)
    if ((await t(`select 1 from parents where dinh_danh = $1`, [d])).length)
      throw new LoiNghiepVu("da_co_tai_khoan", "Số/email này đã có tài khoản — chọn Đăng nhập", 409);
    return taoNha(t, d, ten, bam);
  });
  if (!kq) throw new LoiNghiepVu("otp_sai", "Mã chưa đúng");
  return kq;
}

/** Đăng nhập → id Ba Mẹ. `ip` = nguồn gọi (gia-dinh.ts › nguonGoi). Giới hạn lượt theo IP + khoá theo cặp (tài khoản, IP), luỹ tiến
 *  (lib/gioi-han-dang-nhap.ts, #553) — không khoá cứng tài khoản. Không lộ số/email nào có tài khoản. */
export async function dangNhap(dinhDanh: unknown, mk: unknown, ip = "?", now = Date.now()) {
  const d = chuanDinhDanh(dinhDanh);
  const tk = d ?? `?${String(dinhDanh ?? "").trim().toLowerCase().slice(0, 80)}`;
  const luot = await gh.truocDangNhap("bm", tk, ip, now, ", hoặc bấm «Quên mật khẩu» để đặt lại bằng mã OTP");
  let p: { id: string; pass_hash: string | null } | undefined, dung: boolean;
  try {
    p = d ? await one<{ id: string; pass_hash: string | null }>(`select id, pass_hash from parents where dinh_danh = $1`, [d]) : undefined;
    dung = p?.pass_hash ? await dungMatKhau(String(mk ?? ""), p.pass_hash) : (await bamMatKhau(String(mk ?? "")), false);
  } catch (e) { await gh.huyLuot(luot); throw e; }                 // lỗi bất ngờ: không để kẹt lượt
  if (!p || !dung) {
    await gh.dangNhapSai(luot);
    throw new LoiNghiepVu("sai_dang_nhap", "Số điện thoại/email hoặc mật khẩu chưa đúng", 401);
  }
  await gh.dangNhapDung(luot);
  return p.id;
}

/** Quên mật khẩu: OTP đúng ⇒ đặt mật khẩu mới, đăng xuất mọi máy. */
export async function datLaiMatKhau(dinhDanh: unknown, ma: unknown, mkMoi: unknown) {
  const d = chuanDinhDanh(dinhDanh);
  if (!d) throw new LoiNghiepVu("dinh_danh_sai", "Nhập số điện thoại (10 số) hoặc email");
  const mk = String(mkMoi ?? "");
  if (mk.length < 8) throw new LoiNghiepVu("mk_ngan", "Mật khẩu cần ít nhất 8 ký tự");
  const bam = await bamMatKhau(mk);
  const dung = await tx(async (t) => {
    if (!(await dungOtp(t, d, ma, "quen_mk"))) return false as const;
    // Tài khoản chưa từng có mật khẩu (vào bằng Google / Facebook) ⇒ không đặt bằng OTP (mã có thể đã phát trước khi tài khoản đổi chủ
    // email, hoặc từ chế độ thử) — đăng nhập bằng đúng Google / Facebook rồi «Đặt mật khẩu» (dang-nhap-mxh.ts › datMatKhauMxh).
    const cu = (await t<{ co_mk: boolean }>(`select pass_hash is not null as co_mk from parents where dinh_danh = $1`, [d]))[0];
    // trả dấu hiệu rồi ném NGOÀI giao dịch: mã đã bị xoá (dungOtp) phải được ghi hẳn — ném trong tx thì rollback, mã còn dùng lại được
    if (cu && !cu.co_mk) return "chua_co_mk" as const;
    const p = (await t<{ id: string }>(`update parents set pass_hash = $2, sai_lien = 0, khoa_den = null
                                        where dinh_danh = $1 and pass_hash is not null returning id`, [d, bam]))[0];
    if (p) await t(`delete from sessions where parent_id = $1`, [p.id]);
    if (p) await gh.goKhoaTaiKhoan("bm", d, t);                         // đặt lại bằng OTP ⇒ gỡ khoá đăng nhập ở mọi nguồn
    return true as const;
  });
  if (dung === "chua_co_mk")
    throw new LoiNghiepVu("chua_co_mat_khau", "Tài khoản này vào bằng Google / Facebook — đăng nhập bằng đó rồi chọn «Đặt mật khẩu» nhé", 409);
  if (!dung) throw new LoiNghiepVu("otp_sai", "Mã chưa đúng");
}

/** vai: ba_me | trong_giup (L6) — giá trị cũ chu | duyet | xem còn gặp ở dòng ghi trước 05/11 (lib/quyen.ts hiểu cả hai).
 *  la_chu: người tạo nhà (families.chu_id) — chỉ có khi đọc từ phiên (baMeTuToken). */
export type BaMe = { id: string; family_id: string; dinh_danh: string; ten: string; vai: "ba_me" | "trong_giup" | "chu" | "duyet" | "xem"; la_chu?: boolean;
  /** false = tài khoản Google / Facebook chưa đặt mật khẩu (chỉ có khi đọc từ phiên). */ co_mat_khau?: boolean };

export async function taoPhien(parentId: string, ngay = PHIEN_NGAY) {
  const t = taoToken();
  await q(`insert into sessions(id, parent_id, expires_at) values ($1, $2, now() + make_interval(days => $3))`, [sha(t), parentId, ngay]);
  return t;
}

export const baMeTuToken = async (t: string) =>
  (await one<BaMe>(`select p.id, p.family_id, p.dinh_danh, p.ten, p.vai,
                      coalesce(f.chu_id = p.id, p.vai = 'chu') as la_chu, p.pass_hash is not null as co_mat_khau
                    from sessions s join parents p on p.id = s.parent_id join families f on f.id = p.family_id
                    where s.id = $1 and s.expires_at > now()`, [sha(t)])) ?? null;

export const xoaPhien = (t: string) => q(`delete from sessions where id = $1`, [sha(t)]);

/** Token sau «Bearer » — giữ đúng kết quả của `/^Bearer\s+(.+)$/i.exec(h)?.[1]?.trim() ?? null` nhưng O(n) (S8786, #1386). */
export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  if (!/^Bearer\s/i.test(h)) return null;
  let i = 6;
  while (i < h.length && /\s/.test(h[i])) i++;
  const sau = h.slice(i);
  if (sau) return coXuongDong(sau) ? null : sau.trim();
  // toàn khoảng trắng: regex cũ nhường ký tự trắng cuối cho (.+) khi còn ≥ 2 ký tự trắng và ký tự cuối không phải xuống dòng ⇒ ""
  return i - 6 >= 2 && !coXuongDong(h[i - 1]) ? "" : null;
}

/** Bearer của request → Ba Mẹ (hoặc null). */
export async function baMeGoi(req: Request) {
  const t = bearer(req);
  return t ? baMeTuToken(t) : null;
}

// ---- chỉ thêm: thành viên gia đình (lib/thanh-vien.ts) đăng ký bằng lời mời cần đúng bước kiểm OTP của đăng ký thường.
/** Kiểm OTP trong giao dịch `t` (sai ⇒ false và tăng số lần sai; đúng ⇒ xoá mã). */
export const kiemOtp = (t: Q, dinhDanh: string, ma: unknown, mucDich: "dang_ky" | "quen_mk" | "xac_nhan", now = Date.now()) => dungOtp(t, dinhDanh, ma, mucDich, now);
