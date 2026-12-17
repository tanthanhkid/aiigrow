// #1359 (test lại build 115): con tắt quyền Thời gian sử dụng lúc app nằm nền ⇒ Ba Mẹ không được báo vì iOS chưa cho app chạy để gửi nhịp.
// Máy chủ đánh thức app bằng push im lặng (danh-thuc-ios.ts) + câu cảnh báo không còn tên trường kỹ thuật (cau-de-hieu.ts).
// Bộ gửi push giả, mốc giờ truyền vào — không gọi mạng, không dùng đồng hồ thật.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const tt = await import("./tuan-thu.ts");
const push = await import("./push.ts");
const dt = await import("./danh-thuc-ios.ts");
const cau = await import("./cau-de-hieu.ts");
const nk = await import("./nhat-ky.ts");
const { nhipMay } = await import("./nhip-may.ts");
const { q, one } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const VN = (s: string) => new Date(`${s}+07:00`);
const sau = (d: Date, phut: number) => new Date(d.getTime() + phut * 60000);
const hex = () => Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
const ios = (o: Record<string, unknown> = {}) => ({ soAppHoc: 1, soAppGiaiTri: 3, soAppChan: 0, soDanhMucGiaiTri: 1, phutDaDung: 0, uyQuyen: "approved", ...o });
const nhip = (tat: boolean, iosThem: Record<string, unknown> = {}) => ({ phienBan: "app-ios-1.0", appQuanLyBat: !tat,
  thanhPhan: { quyenQuanLy: !tat, monitor: true }, ios: ios({ uyQuyen: tat ? "denied" : "approved", ...iosThem }) });

async function nhaIos(ten: string) {
  const { fam } = await taoNha(ten);
  const con = await g.taoCon(fam, { ten: "Bin" });
  const ghep = await g.ghepMay(await g.taoMaGhep(fam, con, "ios"), "ios", "iPhone của Bin");
  return { fam, con, may: async () => (await g.mayTuToken(ghep.token))!, mayId: ghep.deviceId };
}
const statusIos = async (id: string) => (await one<{ s: Record<string, any> }>(`select status as s from devices where id = $1`, [id]))!.s.ios;

test("cau-de-hieu: câu cảnh báo cũ «bị tắt một phần (quyenQuanLy, monitor)» / «không gửi nhịp» ⇒ câu dễ hiểu theo nền tảng", () => {
  const cu = "AiiGrow trên máy bị tắt một phần (quyenQuanLy, monitor) — iPhone của Bin. Giải trí trên máy này đang khoá.";
  assert.equal(cau.lamDeHieu(cu, "ios"), "AiiGrow trên máy đã bị tắt quyền Thời gian sử dụng, phần theo dõi thời gian — iPhone của Bin. Giải trí trên máy này đang khoá.");
  assert.match(cau.lamDeHieu(cu, "android"), /quyền quản lý thiết bị/);
  assert.equal(cau.lamDeHieu("AiiGrow trên máy bị tắt một phần — Laptop", null), "AiiGrow trên máy đã bị tắt — Laptop");
  assert.equal(cau.lamDeHieu("Máy A đã 30 phút không gửi nhịp — AiiGrow có thể đã bị tắt. Giải trí trên máy này khoá tới khi có nhịp lại."),
    "Máy A đã 30 phút không báo về AiiGrow — AiiGrow có thể đã bị tắt. Giải trí trên máy này khoá tới khi máy báo về lại.");
  assert.equal(cau.lamDeHieu("Có dấu hiệu đổi giờ hệ thống trên A"), "Có dấu hiệu đổi giờ hệ thống trên A", "câu khác giữ nguyên");
  assert.equal(cau.cauAppTat(["laMoi"], "ios"), "AiiGrow trên máy đã bị tắt một phần của AiiGrow", "trường lạ không lộ tên");
});

test("iPhone tắt quyền ⇒ cảnh báo mới + vấn đề trên trang máy không còn chữ kỹ thuật; cảnh báo cũ đọc ra câu dễ hiểu", async () => {
  const { fam, con, may, mayId } = await nhaIos("Hoa");
  const t0 = VN("2026-12-17T15:30:00");
  await nhipMay(await may(), con, nhip(false), t0);
  await nhipMay(await may(), con, nhip(true), sau(t0, 7));
  const ds = await nk.dsCanhBao(fam, false, sau(t0, 8));
  const cb = ds.find((x) => x.loai === "tuan_thu_app_tat");
  assert.ok(cb, "có cảnh báo tắt quyền");
  assert.match(cb.noi_dung, /^AiiGrow trên máy đã bị tắt quyền Thời gian sử dụng — iPhone của Bin\./);
  const tuanThu = await tt.tuanThuMay(await may(), sau(t0, 8));
  assert.deepEqual(tuanThu.vanDe.map((v) => v.cauBaMe), ["AiiGrow trên máy đã bị tắt quyền Thời gian sử dụng"]);
  // cảnh báo ghi bằng bản cũ (trước #1359) vẫn còn trong CSDL ⇒ đọc ra câu dễ hiểu
  await q(`insert into alerts(id, family_id, device_id, loai, muc, noi_dung, created_at) values ($1, $2, $3, 'tuan_thu_app_tat', 'nghiem_trong', $4, $5::timestamptz)`,
    [`cu-${mayId}`, fam, mayId, "AiiGrow trên máy bị tắt một phần (quyenQuanLy, monitor) — iPhone của Bin. Giải trí trên máy này đang khoá.", sau(t0, -60).toISOString()]);
  for (const x of await nk.dsCanhBao(fam, false, sau(t0, 8))) assert.doesNotMatch(x.noi_dung, /quyenQuanLy|monitor|nhịp/, x.noi_dung);
});

test("nhịp iOS mang token APNs ⇒ lưu (token sai bỏ); máy im ≥ 10 phút ⇒ đánh thức bằng push im lặng, cách nhau ≥ 10 phút; nhịp mới ⇒ đếm lại; token chết ⇒ thôi", async () => {
  const { con, may, mayId } = await nhaIos("Mai");
  const tok = hex();
  const gui: { token: string; moi: string }[] = [];
  let traVe: import("./push.ts").KetQuaGui = "ok";
  push.datBoGuiPush({ apnsNen: async (token, moi) => { if (token === tok) gui.push({ token, moi }); return token === tok ? traVe : "ok"; } });
  try {
    const t0 = VN("2026-12-17T15:30:00");
    await nhipMay(await may(), con, nhip(false, { tokenNen: "khong-phai-hex" }), t0);
    assert.equal((await statusIos(mayId)).tokenNen, undefined, "token sai không lưu");
    await nhipMay(await may(), con, nhip(false, { tokenNen: tok, moiTruongNen: "production" }), t0);
    assert.equal((await statusIos(mayId)).tokenNen, tok);

    await dt.danhThucIos(sau(t0, 5));
    assert.equal(gui.length, 0, "mới im 5 phút ⇒ chưa đánh thức");
    await dt.danhThucIos(sau(t0, 11));
    assert.deepEqual(gui, [{ token: tok, moi: "production" }]);
    await dt.danhThucIos(sau(t0, 16));
    assert.equal(gui.length, 1, "vừa đánh thức 5 phút trước ⇒ chờ");
    await dt.danhThucIos(sau(t0, 22));
    assert.equal(gui.length, 2, "đủ 10 phút ⇒ đánh thức lại");

    // app thức dậy gửi nhịp: quyền đã tắt ⇒ cảnh báo; danhThucLuc bị nhịp ghi đè ⇒ lần sau tính lại từ nhịp mới
    await nhipMay(await may(), con, nhip(true, { tokenNen: tok }), sau(t0, 23));
    assert.equal((await statusIos(mayId)).danhThucLuc, undefined);
    await dt.danhThucIos(sau(t0, 30));
    assert.equal(gui.length, 2, "nhịp mới 7 phút trước ⇒ chưa đánh thức");

    traVe = "chet";
    await dt.danhThucIos(sau(t0, 34));
    assert.equal(gui.length, 3);
    assert.equal((await statusIos(mayId)).tokenNen, undefined, "APNs báo token chết ⇒ xoá");
    await dt.danhThucIos(sau(t0, 50));
    assert.equal(gui.length, 3, "không còn token ⇒ thôi đánh thức");
  } finally { push.datBoGuiPush(); }
});

test("không đánh thức: máy im quá 3 ngày, máy đang có lệnh gỡ", async () => {
  const { con, may, mayId } = await nhaIos("Lan");
  const tok = hex();
  const gui: string[] = [];
  push.datBoGuiPush({ apnsNen: async (token) => { if (token === tok) gui.push(token); return "ok"; } });
  try {
    const t0 = VN("2026-12-17T08:00:00");
    await nhipMay(await may(), con, nhip(false, { tokenNen: tok }), t0);
    await dt.danhThucIos(sau(t0, dt.IM_TOI_DA_NGAY * 1440 + 5));
    assert.equal(gui.length, 0, "máy im quá lâu (cất đi / đã xoá app) ⇒ thôi");
    await q(`insert into lenh_may(id, device_id, family_id, token_hash, loai, trang_thai) select 'go-' || $1, $1, family_id, token_hash, 'go', 'cho' from devices where id = $1`, [mayId]);
    await dt.danhThucIos(sau(t0, 15));
    assert.equal(gui.length, 0, "đang gỡ ⇒ không đánh thức");
  } finally { push.datBoGuiPush(); }
});

test("guiApnsNen: push im lặng — push-type background, priority 5, chỉ content-available + khoá «aiigrow: nhip» (app nhận ra), đúng máy chủ APNs theo môi trường", async () => {
  const { generateKeyPairSync } = await import("node:crypto");
  const { EventEmitter } = await import("node:events");
  const env = process.env as Record<string, string | undefined>;
  const cu = { k: env.APNS_KEY_ID, t: env.APNS_TEAM_ID, p: env.APNS_KEY_P8 };
  env.APNS_KEY_ID = "K1"; env.APNS_TEAM_ID = "T1";
  env.APNS_KEY_P8 = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const da: { url: string; h: Record<string, string>; body: string }[] = [];
  const ket = ((url: string) => {
    const kn = new EventEmitter() as EventEmitter & { close(): void; request(h: Record<string, string>): unknown };
    kn.close = () => {};
    kn.request = (h) => {
      const rq = new EventEmitter() as EventEmitter & { setTimeout(): void; close(): void; end(b: string): void };
      rq.setTimeout = () => {}; rq.close = () => {};
      rq.end = (b) => { da.push({ url, h, body: b }); queueMicrotask(() => { rq.emit("response", { ":status": 200 }); rq.emit("end"); }); };
      return rq;
    };
    return kn;
  }) as never;
  try {
    assert.equal(await push.guiApnsNen("ab".repeat(32), "production", ket), "ok");
    assert.equal(await push.guiApnsNen("ab".repeat(32), "sandbox", ket), "ok");
    assert.equal(da[0].url, "https://api.push.apple.com");
    assert.equal(da[1].url, "https://api.sandbox.push.apple.com");
    assert.equal(da[0].h["apns-push-type"], "background");
    assert.equal(da[0].h["apns-priority"], "5");
    assert.deepEqual(JSON.parse(da[0].body), { aps: { "content-available": 1 }, aiigrow: "nhip" });
    // push thường cho Ba Mẹ không đổi
    assert.equal(await push.guiApns("ab".repeat(32), "production", { title: "T", body: "B" }, ket), "ok");
    assert.equal(da[2].h["apns-push-type"], "alert");
    assert.deepEqual(JSON.parse(da[2].body).aps.alert, { title: "T", body: "B" });
  } finally {
    for (const [k, v] of [["APNS_KEY_ID", cu.k], ["APNS_TEAM_ID", cu.t], ["APNS_KEY_P8", cu.p]] as const) { if (v === undefined) delete env[k]; else env[k] = v; }
  }
});
