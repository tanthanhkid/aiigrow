// #896: xác nhận lại chủ tài khoản trước việc «bỏ bảo vệ» (gỡ máy từ xa / xoá hẳn máy) theo ĐÚNG cách tài khoản đăng nhập — không bắt mọi
// người nhớ mật khẩu:
//   · có mật khẩu AiiGrow ⇒ mật khẩu;
//   · không mật khẩu, đã gắn Google / Facebook ⇒ đăng nhập lại đúng tài khoản Google / Facebook đó (tài khoản có mật khẩu KHÔNG dùng
//     Google / Facebook thay mật khẩu: Google thường đăng nhập sẵn trên máy, người cầm máy bấm là qua) (dang-nhap-mxh.ts › xacMinhLaiMxh);
//   · tài khoản SĐT / email (đăng ký bằng mã OTP) ⇒ mã 6 số gửi về CHÍNH SĐT / email đăng nhập. Tài khoản tạo bằng Google (định danh = email
//     Google, chưa có mật khẩu) xác nhận bằng Google, không bằng mã.
// Kênh gửi mã: email gửi thật qua Resend (lib/mail.ts). SĐT chưa có nhà cung cấp SMS ⇒ ở production KHÔNG có cách «mã» (không trả mã trong
// phản hồi kể cả khi AIIGROW_OTP_THU=1: người cầm máy đang mở app đọc được mã là gỡ được máy — cùng lý do auth.ts chặn quen_mk ở production).
// Ngoài production (dev, test) mã trả trong phản hồi như guiOtp.
// App đọc các cách được dùng ở GET toi › xacNhan; máy chủ kiểm lại ở xacNhanChinhChu (không tin app).
import { one, tx } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { dungMatKhau, kiemOtp, taoMaXacNhan, TIEN_TO_FB, type BaMe } from "./auth.ts";
import { cauHinhMxh, giuLuotXacNhan, nguonDaGan, xacMinhLaiMxh } from "./dang-nhap-mxh.ts";
import { chiBaMe } from "./quyen.ts";
import { guiMail, type ThuGui } from "./mail.ts";
import { coXuongDong } from "./chuoi-tuyen-tinh.ts";

export type KenhMa = "sdt" | "email";
/** Các cách xác nhận lại tài khoản này dùng được ngay lúc này. `den` = định danh đã che («0996 *** 765», «a***@gmail.com»). */
export type CachXacNhan = { matKhau: boolean; google: boolean; facebook: boolean; ma: KenhMa | null; den: string;
  /** #896 (b, 02/12): số giờ chờ của «Hẹn gỡ» (gỡ không cần mật khẩu, mọi Ba Mẹ được báo, huỷ được) — CHỈ khi tài khoản không có cách xác nhận
   *  ngay nào ngoài mật khẩu (không Google / Facebook, không nhận được mã: SĐT chưa có nhà cung cấp tin nhắn). null = không dùng. */
  henGio: number | null };

/** Giờ chờ của «Hẹn gỡ» (lenh-may.ts › henGoMay). */
export const GIO_HEN_GO = 24;

const thatSu = (env: Record<string, string | undefined>) => env.NODE_ENV === "production";

/** «a***@miền» — như `d.replace(/^(.).*(@.*)$/, "$1***$2")` (O(n), S8786): @ cuối ở vị trí ≥ 1, không xuống dòng; khác thì giữ nguyên. */
const cheEmail = (d: string) => { const a = d.lastIndexOf("@"); return a >= 1 && !coXuongDong(d) ? `${d[0]}***${d.slice(a)}` : d; };

/** Che bớt định danh để hiện / báo «đã gửi mã tới …». */
export const cheDinhDanh = (d: string) =>
  d.startsWith(TIEN_TO_FB) ? "Facebook" : d.includes("@") ? cheEmail(d) : /^\d{9,11}$/.test(d) ? `${d.slice(0, 4)} *** ${d.slice(-3)}` : d;

/** Kênh gửi mã cho định danh `d` (null = không gửi được lúc này). */
export function kenhMa(d: string, env: Record<string, string | undefined> = process.env): KenhMa | null {
  if (d.startsWith(TIEN_TO_FB)) return null;
  const kenh: KenhMa = d.includes("@") ? "email" : "sdt";
  if (!thatSu(env)) return kenh;
  return kenh === "email" && env.RESEND_API_KEY?.trim() ? "email" : null;      // SĐT: chưa có nhà cung cấp SMS
}

async function docTk(bm: BaMe) {
  const p = await one<{ pass_hash: string | null; dinh_danh: string }>(`select pass_hash, dinh_danh from parents where id = $1 and vai <> 'roi'`, [bm.id]);
  if (!p) throw new LoiNghiepVu("chua_dang_nhap", "Phiên đăng nhập đã hết — đăng nhập lại nhé", 401);
  return p;
}

/** Tài khoản này xác nhận lại được bằng gì. */
export async function cachXacNhan(bm: BaMe, env: Record<string, string | undefined> = process.env): Promise<CachXacNhan> {
  const p = await docTk(bm);
  const gan = await nguonDaGan(bm.id), bat = cauHinhMxh();
  // «mã»: tài khoản SĐT / email đăng ký bằng OTP (có mật khẩu, hoặc không gắn MXH nào). Tài khoản tạo bằng Google chưa có mật khẩu ⇒ Google.
  const theoOtp = !!p.pass_hash || gan.length === 0;
  const c: CachXacNhan = {
    matKhau: !!p.pass_hash,
    // có mật khẩu ⇒ mật khẩu (hoặc mã khi quên) — không thay mật khẩu bằng Google / Facebook đang đăng nhập sẵn trên máy
    google: !p.pass_hash && bat.google && gan.includes("google"),
    facebook: !p.pass_hash && bat.facebook && gan.includes("facebook"),
    ma: theoOtp ? kenhMa(p.dinh_danh, env) : null,
    den: cheDinhDanh(p.dinh_danh),
    henGio: null,
  };
  // chỉ tài khoản SĐT (đăng ký bằng OTP, không gắn MXH nào nếu chưa có mật khẩu) mà không nhận được mã — KHÔNG mở khi Google / Facebook tạm tắt
  // phía máy chủ (tài khoản MXH khi đó «chưa xác nhận được — thử lại sau» như trước), không cho email (thư gửi được thì đã có mã)
  c.henGio = theoOtp && !c.ma && !p.dinh_danh.startsWith(TIEN_TO_FB) && !p.dinh_danh.includes("@") ? GIO_HEN_GO : null;
  return c;
}

function thuMa(den: string, ma: string): ThuGui {
  const text = `Mã xác nhận AiiGrow của bạn: ${ma}\n\nMã dùng để xác nhận gỡ máy của con, hết hạn sau 10 phút. Không phải bạn yêu cầu thì bỏ qua thư này — đừng đưa mã cho ai.`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:480px">
<p>Mã xác nhận AiiGrow của bạn:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${ma}</p>
<p style="color:#555;font-size:13px">Mã dùng để xác nhận gỡ máy của con, hết hạn sau 10 phút. Không phải bạn yêu cầu thì bỏ qua thư này — đừng đưa mã cho ai.</p></div>`;
  return { den, tieuDe: `Mã xác nhận AiiGrow: ${ma}`, html, text };
}

/** POST xac-nhan/gui-ma: gửi mã 6 số về SĐT / email đăng nhập. → {guiDen, kenh, ma?} — `ma` chỉ ngoài production (thử). */
export async function guiMaXacNhan(bm: BaMe, env: Record<string, string | undefined> = process.env, now = Date.now()) {
  chiBaMe(bm, "gỡ máy");                           // Người trông giúp không gỡ máy ⇒ không gửi mã vô ích
  const p = await docTk(bm);
  const c = await cachXacNhan(bm, env);
  if (!c.ma) throw new LoiNghiepVu("khong_gui_ma", c.google || c.facebook
    ? `Tài khoản này xác nhận bằng ${c.google ? "Google" : "Facebook"} — bấm «Xác nhận bằng ${c.google ? "Google" : "Facebook"}»`
    : `Chưa gửi được mã qua ${p.dinh_danh.includes("@") ? "email" : "số điện thoại"} lúc này — xác nhận bằng mật khẩu${c.henGio ? `, hoặc «Hẹn gỡ sau ${c.henGio} giờ» (không cần mật khẩu)` : ""}`, 409);
  const thu = !thatSu(env);
  let daGui = false;
  const ma = await taoMaXacNhan(p.dinh_danh, async (m) => {
    if (c.ma === "email" && (await guiMail(thuMa(p.dinh_danh, m), env))) return (daGui = true);
    return thu;                                       // production: email không đi ⇒ báo lỗi; thử: mã trả trong phản hồi
  }, now);
  return { guiDen: c.den, kenh: c.ma, ...(thu && !daGui ? { ma } : {}) };       // đã gửi thư thật ⇒ không trả mã (kể cả ngoài production)
}

/** Kiểm thân yêu cầu theo cách tài khoản dùng được: {matKhau} | {idToken} (Google) | {accessToken} (Facebook) | {ma} (mã 6 số).
 *  Sai ⇒ 401 (sai_mat_khau / otp_sai); cách không hợp tài khoản ⇒ 409 kèm câu chỉ đúng cách. → cách đã dùng (ghi sự kiện). */
export async function xacNhanChinhChu(bm: BaMe, b: Record<string, unknown>, env: Record<string, string | undefined> = process.env, now = Date.now()) {
  const c = await cachXacNhan(bm, env);
  const goiY = c.matKhau ? "nhập mật khẩu đăng nhập AiiGrow" : c.google ? "bấm «Xác nhận bằng Google»" : c.facebook ? "bấm «Xác nhận bằng Facebook»"
    : c.ma ? `nhận mã gửi tới ${c.den}` : "đăng nhập lại rồi thử";
  const khongHop = () => new LoiNghiepVu("cach_khong_hop", `Tài khoản này chưa xác nhận được bằng cách đó — ${goiY}`, 409);
  if (b.idToken || b.accessToken) {
    const nguon = b.idToken ? "google" : "facebook";
    if (!c[nguon]) throw khongHop();
    await xacMinhLaiMxh(bm, nguon, b, now);
    return nguon;
  }
  if (b.ma !== undefined && b.ma !== null && String(b.ma).trim() !== "") {
    const p = await docTk(bm);
    // mã đã gửi trước khi kênh tắt vẫn kiểm được — chỉ cần tài khoản thuộc loại xác nhận bằng mã (cùng điều kiện cachXacNhan › theoOtp)
    if (p.dinh_danh.startsWith(TIEN_TO_FB) || (!p.pass_hash && (await nguonDaGan(bm.id)).length > 0)) throw khongHop();
    const dung = await tx((t) => kiemOtp(t, p.dinh_danh, b.ma, "xac_nhan", now));
    if (!dung) throw new LoiNghiepVu("otp_sai", "Mã chưa đúng — kiểm lại hoặc bấm «Gửi lại mã»", 401);
    return "ma";
  }
  const p = await docTk(bm);
  await giuLuotXacNhan(bm, now);
  if (!p.pass_hash) throw new LoiNghiepVu("chua_co_mat_khau", `Tài khoản ${c.den} chưa có mật khẩu AiiGrow — ${goiY}`, 409);
  if (!(await dungMatKhau(String(b.matKhau ?? ""), p.pass_hash)))
    throw new LoiNghiepVu("sai_mat_khau", `Mật khẩu chưa đúng — thử lại${c.ma ? ` hoặc nhận mã gửi tới ${c.den}` : ""}`, 401);
  return "mat_khau";
}
