// Ba Mẹ: đăng ký SĐT/email + OTP, đăng nhập, khoá sau 5 lần sai, quên mật khẩu, phiên (FR-01.01, BRD mục 9).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test"; // PGlite trong bộ nhớ, OTP chế độ thử
delete process.env.DATABASE_URL;
const a = await import("./auth.ts");
const { q, one } = await import("./db.ts");

const loi = async (p: Promise<unknown>, ma: string) => assert.rejects(p, (e: { ma?: string }) => e.ma === ma);

test("chuẩn hoá số điện thoại / email", () => {
  for (const s of ["0912345678", "+84912345678", "84912345678", "091 234 5678", "091.234.5678"]) assert.equal(a.chuanDinhDanh(s), "0912345678", s);
  assert.equal(a.chuanDinhDanh(" Lan@Vidu.VN "), "lan@vidu.vn");
  for (const s of ["", "123", "091234567", "lan@", null]) assert.equal(a.chuanDinhDanh(s), null, String(s));
});

test("đăng ký: OTP đúng ⇒ gia đình mới, Ba Mẹ là người tạo nhà; OTP sai / dùng lại bị chặn", async () => {
  const { ma } = await a.guiOtp("0901000001", "dang_ky");
  assert.match(ma!, /^\d{6}$/);
  await loi(a.dangKy({ dinhDanh: "0901000001", ma: "000000" === ma ? "111111" : "000000", ten: "Lan", matKhau: "matkhau123" }), "otp_sai");
  await loi(a.dangKy({ dinhDanh: "0901000001", ma, ten: "Lan", matKhau: "ngan" }), "mk_ngan");
  const id = await a.dangKy({ dinhDanh: "+84 901 000 001", ma, ten: "Chị Lan", matKhau: "matkhau123" });
  const p = (await one<{ vai: string; family_id: string }>(`select vai, family_id from parents where id = $1`, [id]))!;
  assert.equal(p.vai, "ba_me");                                   // L6: quyền Ba Mẹ + người tạo nhà (families.chu_id)
  assert.equal((await one<{ chu_id: string }>(`select chu_id from families where id = $1`, [p.family_id]))!.chu_id, id);
  assert.equal((await one<{ ten: string }>(`select ten from families where id = $1`, [p.family_id]))!.ten, "Nhà Chị Lan");
  await loi(a.dangKy({ dinhDanh: "0901000001", ma, ten: "Lan", matKhau: "matkhau123" }), "otp_het_han");      // mã đã dùng
  await loi(a.guiOtp("0901000001", "dang_ky"), "da_co_tai_khoan");
});

test("OTP nhập sai quá 5 lần thì phải gửi lại mã", async () => {
  const { ma } = await a.guiOtp("lan2@vidu.vn", "dang_ky");
  const sai = ma === "123456" ? "654321" : "123456";
  for (let i = 0; i < 5; i++) await loi(a.dangKy({ dinhDanh: "lan2@vidu.vn", ma: sai, ten: "Lan", matKhau: "matkhau123" }), "otp_sai");
  await loi(a.dangKy({ dinhDanh: "lan2@vidu.vn", ma, ten: "Lan", matKhau: "matkhau123" }), "otp_qua_so_lan");
  await q(`update otp set het = now() - interval '1 minute' where dinh_danh = 'lan2@vidu.vn'`);
  await loi(a.dangKy({ dinhDanh: "lan2@vidu.vn", ma, ten: "Lan", matKhau: "matkhau123" }), "otp_het_han");
});

test("đăng nhập + phiên; sai 5 lần liền ⇒ tạm khoá; quên mật khẩu đặt lại và đăng xuất mọi máy", async () => {
  const { ma } = await a.guiOtp("0901000002", "dang_ky");
  const id = await a.dangKy({ dinhDanh: "0901000002", ma, ten: "Anh Bảo", matKhau: "matkhau123" });
  assert.equal(await a.dangNhap("0901000002", "matkhau123"), id);
  const tok = await a.taoPhien(id);
  assert.equal((await a.baMeTuToken(tok))!.ten, "Anh Bảo");
  assert.equal(await a.baMeTuToken("sai"), null);
  await loi(a.dangNhap("0909999999", "matkhau123"), "sai_dang_nhap");          // không lộ số nào có tài khoản
  for (let i = 0; i < 5; i++) await loi(a.dangNhap("0901000002", "sai-mat-khau"), "sai_dang_nhap");
  await loi(a.dangNhap("0901000002", "matkhau123"), "tam_khoa");
  // quên mật khẩu: số không có tài khoản cũng trả như thường (không lộ), không có mã
  assert.equal((await a.guiOtp("0909999999", "quen_mk")).ma, undefined);
  const r = await a.guiOtp("0901000002", "quen_mk");
  await a.datLaiMatKhau("0901000002", r.ma, "matkhaumoi1");
  assert.equal(await a.baMeTuToken(tok), null, "đặt lại mật khẩu ⇒ phiên cũ chết");
  assert.equal(await a.dangNhap("0901000002", "matkhaumoi1"), id, "đặt lại cũng gỡ tạm khoá");
});

test("bản chạy thật: quên mật khẩu không bao giờ trả mã trong phản hồi, kể cả khi bật OTP chế độ thử; có hay không có tài khoản đều trả như nhau", async () => {
  const { ma } = await a.guiOtp("0901000003", "dang_ky");
  await a.dangKy({ dinhDanh: "0901000003", ma, ten: "Lan", matKhau: "matkhau123" });
  const env = process.env as Record<string, string | undefined>;
  const cu = { NODE_ENV: env.NODE_ENV, AIIGROW_OTP_THU: env.AIIGROW_OTP_THU };
  const thu = (d: string) => a.guiOtp(d, "quen_mk").then((r) => ({ tra: r }), (e: { ma?: string; message?: string }) => ({ ma: e.ma, cau: e.message }));
  try {
    env.NODE_ENV = "production"; env.AIIGROW_OTP_THU = "1";
    const co = await thu("0901000003"), khong = await thu("0901000004");
    assert.deepEqual(co, khong, "không lộ số nào có tài khoản");
    assert.ok(!("tra" in co) || !("ma" in (co.tra as object)), "mã không nằm trong phản hồi");
    assert.equal(await one(`select 1 from otp where dinh_danh = '0901000003'`), null, "không phát mã dùng được");
  } finally {
    for (const [k, v] of Object.entries(cu)) if (v === undefined) delete env[k]; else env[k] = v;
  }
});

test("OTP: trần gửi 3 mã/giờ theo định danh, 20/giờ theo IP; sang khung giờ mới thì gửi lại được", async () => {
  const t0 = Date.parse("2030-01-01T10:10:00Z");
  for (let i = 0; i < 3; i++) await a.guiOtp("0902000001", "dang_ky", "9.9.9.1", t0 + i);
  await loi(a.guiOtp("0902000001", "dang_ky", "9.9.9.1", t0 + 5), "otp_gui_nhieu");
  await a.guiOtp("0902000001", "dang_ky", "9.9.9.1", t0 + 3_600_000);
  for (let i = 0; i < 20; i++) await a.guiOtp(`09020001${String(i).padStart(2, "0")}`, "dang_ky", "9.9.9.2", t0);
  await loi(a.guiOtp("0902009999", "dang_ky", "9.9.9.2", t0), "otp_gui_nhieu");
  await a.guiOtp("0902009999", "dang_ky", "9.9.9.3", t0);                  // IP khác vẫn gửi được
});

test("OTP: gửi mã mới KHÔNG xoá lần sai đã cộng dồn; ≥10 lần sai/giờ ⇒ khoá, kể cả mã đúng; đúng thì xoá bộ đếm", async () => {
  const d = "0902000002";
  let ma = (await a.guiOtp(d, "dang_ky", "9.9.9.4")).ma!;
  const sai = ma === "000000" ? "111111" : "000000";
  const thu = () => a.dangKy({ dinhDanh: d, ma: sai, ten: "Lan", matKhau: "matkhau123" });
  for (let i = 0; i < 5; i++) await loi(thu(), "otp_sai");
  ma = (await a.guiOtp(d, "dang_ky", "9.9.9.4")).ma!;                      // gửi lại: so_lan của mã về 0 nhưng đếm giờ vẫn giữ
  for (let i = 0; i < 5; i++) await loi(thu(), "otp_sai");
  ma = (await a.guiOtp(d, "dang_ky", "9.9.9.4")).ma!;
  await loi(thu(), "otp_tam_khoa");
  await loi(a.dangKy({ dinhDanh: d, ma, ten: "Lan", matKhau: "matkhau123" }), "otp_tam_khoa");
  await q(`delete from pin_sai where khoa like $1`, [`otpsai:${d}:%`]);     // hết khung giờ
  await a.dangKy({ dinhDanh: d, ma, ten: "Lan", matKhau: "matkhau123" });
});

test("khởi động: production + AIIGROW_OTP_THU=1 cảnh báo, không chặn (trừ bộ pha)", async () => {
  const { kiemOtpThu } = await import("./otp-khoi-dong.ts");
  const goc = console.error; console.error = () => {};
  try {
    assert.equal(kiemOtpThu({ NODE_ENV: "production", AIIGROW_OTP_THU: "1" }), true);
    assert.equal(kiemOtpThu({ NODE_ENV: "production" }), false);
    assert.equal(kiemOtpThu({ NODE_ENV: "development", AIIGROW_OTP_THU: "1" }), false);
    assert.equal(kiemOtpThu({ NODE_ENV: "production", AIIGROW_OTP_THU: "1", AIIGROW_PHA: "1" }), false);
  } finally { console.error = goc; }
});
