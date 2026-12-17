// #1359: máy Con mất quyền / bị xoá app / im lâu ⇒ đẩy thông báo về điện thoại Ba Mẹ (bộ gửi push giả, không gọi mạng; mốc giờ truyền vào, không dùng đồng hồ thật).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const tt = await import("./tuan-thu.ts");
const g = await import("./gia-dinh.ts");
const push = await import("./push.ts");
const bao = await import("./bao-mat-quan-ly.ts");
const { q } = await import("./db.ts");
const { taoNha, taoBaMe } = await import("./test-fixtures/nha.ts");

const VN = (s: string) => new Date(`${s}+07:00`);
const sau = (d: Date, phut: number) => new Date(d.getTime() + phut * 60000);
type Gui = { parent: string; tin: import("./push.ts").TinPush };

async function nha(nen: "windows" | "android" | "ios", ten: string) {
  const { fam, bm } = await taoNha(ten);
  const con = await g.taoCon(fam, { ten: "Bin" });
  const ghep = await g.ghepMay(await g.taoMaGhep(fam, con, nen), nen, nen === "ios" ? "iPhone của Bin" : `Máy của Bin (${nen})`);
  const may = async () => (await g.mayTuToken(ghep.token))!;
  return { fam, bm, con, may, mayId: ghep.deviceId };
}
const tokenCho = async (parent: string) => {
  const tok = Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
  await push.dangKyPushToken(parent, { token: tok, loai: "apns" });
  return tok;
};
/** Bộ gửi giả: ghi lại tin gửi tới token của test này (máy của test khác trong cùng tiến trình có thể bị quét «ngoài vòng» — bỏ qua). */
function boGia(map: Map<string, string>) {
  const gui: Gui[] = [];
  push.datBoGuiPush({ apns: async (token, _m, tin) => { const p = map.get(token); if (p) gui.push({ parent: p, tin }); return "ok"; } });
  return gui;
}

const IOS_TOT = { phienBan: "app-ios-1.0", appQuanLyBat: true, thanhPhan: { quyenQuanLy: true, monitor: true } };
const IOS_TAT = { phienBan: "app-ios-1.0", appQuanLyBat: false, thanhPhan: { quyenQuanLy: false, monitor: false } };

test("tinMatQuanLy: tên thành phần dễ hiểu theo nền tảng, mở trang máy; thời gian im đổi phút → giờ → ngày", () => {
  const t = bao.tinMatQuanLy({ id: "m1", name: "iPhone của Bin", platform: "ios" }, { loai: "app_tat", tat: ["quyenQuanLy", "monitor"] });
  assert.equal(t.title, "iPhone của Bin vừa tắt AiiGrow");
  assert.match(t.body, /không giới hạn — đã tắt quyền Thời gian sử dụng, phần theo dõi thời gian\./);
  assert.deepEqual(t.data, { den: "/may/m1", loai: "mat_quan_ly" });
  assert.match(bao.tinMatQuanLy({ id: "m2", name: "A", platform: "android" }, { loai: "app_tat", tat: ["quyenQuanLy"] }).body, /quyền quản lý thiết bị/);
  assert.equal(bao.tinMatQuanLy({ id: "m3", name: "A", platform: "windows" }, { loai: "app_tat", tat: [] }).body, "Con có thể đang dùng máy không giới hạn. Bấm để mở trang máy.");
  const nv = (phut: number | null) => bao.tinMatQuanLy({ id: "m4", name: "PC", platform: "windows" }, { loai: "ngoai_vong", phut });
  assert.equal(nv(16).title, "PC không còn báo về AiiGrow");
  assert.match(nv(16).body, /^16 phút không có tín hiệu — AiiGrow có thể đã bị xoá hoặc tắt/);
  assert.match(nv(185).body, /^3 giờ /);
  assert.match(nv(3 * 1440).body, /^3 ngày /);
  assert.match(nv(null).body, /^lâu /);
  assert.equal(nv(16).data?.den, "/may/m4");
});

test("iPhone tắt quyền Thời gian sử dụng ⇒ đẩy NGAY cho mọi Ba Mẹ (không cho người đã rời nhà); còn tắt ở nhịp sau không đẩy lại; bật lại rồi tắt ⇒ đẩy lại, tối đa 3 lần/ngày", async () => {
  const { fam, bm, may, mayId } = await nha("ios", "Lan");
  const ba = await taoBaMe(fam, "Ba");
  const roi = await taoBaMe(fam, "Cũ", "roi");
  const map = new Map([[await tokenCho(bm), bm], [await tokenCho(ba), ba], [await tokenCho(roi), roi]]);
  const gui = boGia(map);
  try {
    const t0 = VN("2026-12-17T15:00:00");
    await tt.nhanNhip(await may(), IOS_TOT, t0);
    assert.equal(gui.length, 0);
    await tt.nhanNhip(await may(), IOS_TAT, sau(t0, 5));
    assert.deepEqual(gui.map((x) => x.parent).sort(), [bm, ba].sort(), "mọi Ba Mẹ còn trong nhà, không người đã rời");
    assert.equal(gui[0].tin.title, "iPhone của Bin vừa tắt AiiGrow");
    assert.equal(gui[0].tin.data?.den, `/may/${mayId}`);
    await tt.nhanNhip(await may(), IOS_TAT, sau(t0, 10));
    assert.equal(gui.length, 2, "vẫn tắt ⇒ không đẩy lại");
    let luc = sau(t0, 10);
    for (let i = 0; i < 3; i++) {                   // bật / tắt thêm 3 lần trong ngày: lần 2, 3 đẩy, lần 4 (vượt trần 3) im
      luc = sau(luc, 5); await tt.nhanNhip(await may(), IOS_TOT, luc);
      luc = sau(luc, 5); await tt.nhanNhip(await may(), IOS_TAT, luc);
    }
    assert.equal(gui.length, 2 * bao.SO_LAN_NGAY);
    await tt.nhanNhip(await may(), IOS_TOT, VN("2026-12-18T08:00:00"));
    await tt.nhanNhip(await may(), IOS_TAT, VN("2026-12-18T08:05:00"));
    assert.equal(gui.length, 2 * bao.SO_LAN_NGAY + 2, "sang ngày mới ⇒ đếm lại");
    assert.equal((await q(`select 1 from pin_sai where khoa like $1`, [`bao_mat_ql:${mayId}:%`])).length, 1, "bộ đếm ngày cũ đã dọn");
  } finally { push.datBoGuiPush(); }
});

test("nhịp ĐẦU TIÊN của máy đã thiếu quyền (đang ghép, chưa cấp) ⇒ không đẩy; Android tắt quyền quản lý ⇒ đẩy", async () => {
  const a = await nha("ios", "Hoa");
  const b = await nha("android", "Mai");
  const map = new Map([[await tokenCho(a.bm), a.bm], [await tokenCho(b.bm), b.bm]]);
  const gui = boGia(map);
  try {
    const t0 = VN("2026-12-17T09:00:00");
    await tt.nhanNhip(await a.may(), IOS_TAT, t0);
    assert.equal(gui.length, 0);
    await tt.nhanNhip(await b.may(), { phienBan: "1.0", appQuanLyBat: true, thanhPhan: { dichVu: true, quyenQuanLy: true, troNang: true } }, t0);
    await tt.nhanNhip(await b.may(), { phienBan: "1.0", appQuanLyBat: false, thanhPhan: { dichVu: true, quyenQuanLy: false, troNang: true } }, sau(t0, 3));
    assert.equal(gui.length, 1);
    assert.equal(gui[0].parent, b.bm);
    assert.match(gui[0].tin.body, /đã tắt quyền quản lý thiết bị/);
  } finally { push.datBoGuiPush(); }
});

test("máy im quá ngưỡng (app bị xoá) ⇒ quét (cron, cả hệ thống) đẩy MỘT lần mỗi lần mất nhịp; Ba Mẹ tắt «Máy mất mạng» thì không nhận", async () => {
  const { fam, bm, may, mayId } = await nha("windows", "Thu");
  const me = await taoBaMe(fam, "Mẹ");
  await q(`insert into ba_me_tb(parent_id, tat) values ($1, '["mat_mang"]'::jsonb)`, [me]);
  const map = new Map([[await tokenCho(bm), bm], [await tokenCho(me), me]]);
  const gui = boGia(map);
  try {
    const t0 = VN("2026-12-17T15:00:00");
    await tt.nhanNhip(await may(), { phienBan: "1.4.0", appQuanLyBat: true }, t0);
    await tt.quetMatNhip(null, sau(t0, 10));
    assert.equal(gui.length, 0, "chưa quá ngưỡng 15 phút");
    assert.ok((await tt.quetMatNhip(null, sau(t0, 20))).includes(mayId));
    assert.equal(gui.length, 1);
    assert.equal(gui[0].parent, bm);
    assert.equal(gui[0].tin.title, "Máy của Bin (windows) không còn báo về AiiGrow");
    assert.equal(gui[0].tin.data?.den, `/may/${mayId}`);
    await tt.quetMatNhip(null, sau(t0, 60));
    assert.equal(gui.length, 1, "quét lại cùng lần mất ⇒ không đẩy trùng");
    // có nhịp lại rồi mất lần nữa ⇒ đẩy lại
    const t1 = sau(t0, 90);
    await tt.nhanNhip(await may(), { phienBan: "1.4.0", appQuanLyBat: true }, t1);
    await tt.quetMatNhip(null, sau(t1, 30));
    assert.equal(gui.length, 2);
  } finally { push.datBoGuiPush(); }
});

test("máy chập chờn mạng: đẩy «không còn báo về» tối đa 3 lần/máy/ngày; Ba Mẹ đã ra lệnh gỡ máy ⇒ vẫn có cảnh báo, không đẩy", async () => {
  const a = await nha("windows", "Vy");
  const b = await nha("windows", "Khoa");
  const map = new Map([[await tokenCho(a.bm), a.bm], [await tokenCho(b.bm), b.bm]]);
  const gui = boGia(map);
  try {
    let luc = VN("2026-12-17T08:00:00");
    for (let i = 0; i < 4; i++) {                    // 4 lần mất nhịp trong ngày ⇒ 3 lần đẩy
      await tt.nhanNhip(await a.may(), { phienBan: "1.4.0", appQuanLyBat: true }, luc);
      luc = sau(luc, 20); await tt.quetMatNhip(null, luc);
      luc = sau(luc, 5);
    }
    assert.equal(gui.filter((x) => x.parent === a.bm).length, bao.SO_LAN_NGAY);
    const t0 = VN("2026-12-17T15:00:00");
    const mb = await b.may();
    await tt.nhanNhip(mb, { phienBan: "1.4.0", appQuanLyBat: true }, t0);
    await q(`insert into lenh_may(id, family_id, device_id, token_hash, loai, nguoi, created_at) values ($1,$2,$3,$4,'go',$5,$6)`,
      [`lg-${b.mayId}`, b.fam, b.mayId, "th", b.bm, sau(t0, 1)]);
    assert.ok((await tt.quetMatNhip(null, sau(t0, 30))).includes(b.mayId), "vẫn ghi cảnh báo ngoài vòng");
    assert.equal(gui.filter((x) => x.parent === b.bm).length, 0, "máy đang gỡ theo lệnh Ba Mẹ ⇒ không đẩy");
  } finally { push.datBoGuiPush(); }
});

test("bộ gửi lỗi không làm hỏng nhịp", async () => {
  const { bm, may } = await nha("ios", "Ngọc");
  await tokenCho(bm);
  push.datBoGuiPush({ apns: async () => { throw new Error("mat mang"); } });
  try {
    const t0 = VN("2026-12-17T10:00:00");
    await tt.nhanNhip(await may(), IOS_TOT, t0);
    const k = await tt.nhanNhip(await may(), IOS_TAT, sau(t0, 2));
    assert.equal(k.tuanThu.trangThai, "lech_chuan");
  } finally { push.datBoGuiPush(); }
});
