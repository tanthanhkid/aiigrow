// #962: lời xin app / web đã được xử lý (thêm, bỏ, mở tạm, bỏ qua, từ chối — kể cả gián tiếp qua danh sách app) không còn đứng ở «Cần trả lời»
// và số trên tab Hôm nay; Con xin cùng một app nhiều lần lúc đang chờ ⇒ một dòng «xin 2 lần».
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const yc = await import("./yeu-cau.ts");
const la = await import("./luat-app.ts");
const cd = await import("./che-do-chan.ts");
const cdy = await import("./can-de-y.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const VN = (s: string) => new Date(`${s}+07:00`);
const T = VN("2026-12-04T10:00:00");
const sau = (phut: number) => new Date(T.getTime() + phut * 60_000);

async function nha() {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Bin" });
  return { fam, bm, con };
}
/** Bé xin Paint 2 lần (một lần theo tên, một lần theo định danh máy báo) — cách nhau > 5 giây */
async function xinPaint2(con: string) {
  const a = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "Paint", theoTen: true }, T);
  const b = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "mspaint.exe", theoTen: false, tenApp: "Paint" }, sau(3));
  assert.notEqual(a.id, b.id);
  return [a.id, b.id];
}
const trangThai = async (ids: string[]) => (await q<{ trang_thai: string }>(`select trang_thai from requests where id = any($1::text[]) order by created_at`, [ids])).map((x) => x.trang_thai);

test("xin Paint 2 lần ⇒ «Cần trả lời» một dòng «xin 2 lần», số tab = 1", async () => {
  const { fam, con } = await nha();
  await xinPaint2(con);
  const c = await cdy.canDeY(fam, sau(5));
  const xin = c.ds.filter((x) => x.loai === "con_xin");
  assert.equal(xin.length, 1);
  assert.equal(xin[0].tieu, "Xin mở Paint");
  assert.match(xin[0].phu, /xin 2 lần$/);
  assert.equal(c.soTab, 1);
  assert.equal(c.soChuong, 1);
  const cho = await yc.dsChoYc(fam, sau(5));
  assert.equal(cho.length, 1, "Chờ duyệt cũng một dòng — cùng số với chuông / tab");
  assert.equal(cho[0].so_lan, 2);
  assert.equal(cho[0].gia_tri, "mspaint.exe", "giữ lần xin mới nhất");
  // lời xin app khác vẫn là dòng riêng
  await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "Minecraft", theoTen: true }, sau(4));
  assert.equal((await cdy.canDeY(fam, sau(5))).soTab, 2);
});

test("Ba Mẹ thêm Paint qua danh sách rồi bỏ ⇒ lời xin đã xong, số tab về 0, Con thấy «đã thêm»", async () => {
  const { fam, bm, con } = await nha();
  const ids = await xinPaint2(con);
  await cd.themVaoDanhSach(fam, con, { nhom: "tinh_phut", muc: "mspaint.exe", ten: "Paint", kieu: "app" }, bm);
  assert.deepEqual(await trangThai(ids), ["dong_y", "dong_y"]);
  const c = await cdy.canDeY(fam, sau(5));
  assert.equal(c.ds.filter((x) => x.loai === "con_xin").length, 0);
  assert.equal(c.soTab, 0);
  await cd.boKhoiDanhSach(fam, con, { muc: "mspaint.exe" }, bm);
  assert.deepEqual(await trangThai(ids), ["dong_y", "dong_y"], "bỏ sau khi đã thêm không mở lại lời xin");
  assert.equal((await cdy.canDeY(fam, sau(6))).soTab, 0);
  const cuaCon = await yc.dsYcCuaCon(con);
  assert.ok(cuaCon.every((x) => x.ketQua === "da_them"));
});

test("thêm app theo tên chưa khớp máy ⇒ lời xin theo tên cũng xong", async () => {
  const { fam, bm, con } = await nha();
  const ids = await xinPaint2(con);
  await cd.themVaoDanhSach(fam, con, { nhom: "khong_tinh_phut", ten: "Paint" }, bm);
  assert.deepEqual(await trangThai(ids), ["dong_y", "dong_y"]);
  assert.equal((await cdy.canDeY(fam, sau(5))).soTab, 0);
});

test("bỏ app khỏi danh sách (luật cả nhà / luật riêng) ⇒ lời xin đang chờ chuyển «bỏ qua», Con xin lại được", async () => {
  const { fam, bm, con } = await nha();
  // Paint đã có trong danh sách cả nhà, Con vẫn xin (máy chưa nhận luật) rồi Ba Mẹ bỏ Paint cho Con
  await q(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom, het) values ($1,'','mspaint.exe','Paint','giai_tri','khac',null)`, [fam]);
  const a = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "mspaint.exe", theoTen: false, tenApp: "Paint" }, T);
  await cd.boKhoiDanhSach(fam, con, { muc: "mspaint.exe" }, bm);
  assert.deepEqual(await trangThai([a.id]), ["bo_qua"]);
  assert.equal((await cdy.canDeY(fam, sau(5))).soTab, 0);
  const lai = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "mspaint.exe", theoTen: false, tenApp: "Paint" }, sau(10));
  assert.notEqual(lai.id, a.id);
});

test("khớp tên chính xác: thêm notepad.exe không đóng lời xin «Notepad++»", async () => {
  const { fam, bm, con } = await nha();
  const a = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "Notepad++", theoTen: true }, T);
  await cd.themVaoDanhSach(fam, con, { nhom: "tinh_phut", muc: "notepad.exe", ten: "Notepad", kieu: "app" }, bm);
  assert.deepEqual(await trangThai([a.id]), ["cho"]);
});

test("đồng ý dòng đã gộp ở Chờ duyệt ⇒ lời xin trùng cũng xong (dongY tự đóng nhóm)", async () => {
  const { fam, bm, con } = await nha();
  const a = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "lien quan mobile", theoTen: true }, T);
  const b = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "Lien Quan Mobile", theoTen: true }, sau(2));
  const cho = await yc.dsChoYc(fam, sau(3));
  assert.equal(cho.length, 1);
  await yc.dongY(fam, cho[0].id, bm, { nhom: "tinh_phut" }, sau(3));
  assert.deepEqual(await trangThai([a.id, b.id]), ["dong_y", "dong_y"]);
  assert.equal((await yc.dsChoYc(fam, sau(4))).length, 0);
});

test("mở tạm qua luật có hạn ⇒ lời xin xong với kết quả «mở tạm»", async () => {
  const { fam, con } = await nha();
  const a = await yc.guiYeuCau(con, null, { loai: "mo_web", giaTri: "https://m.youtube.com/watch?v=1" }, T);
  await la.datLuat(fam, { con, muc: "youtube.com", ten: "youtube.com", loai: "giai_tri", het: sau(60) });
  assert.deepEqual(await trangThai([a.id]), ["dong_y"]);
  assert.equal((await yc.dsYcCuaCon(con))[0].ketQua, "mo_tam");
});

test("trả lời một lời xin ở Chờ duyệt (đồng ý / bỏ qua / từ chối) ⇒ lời xin trùng app cùng xong; Con khác không bị đụng", async () => {
  const { fam, bm, con } = await nha();
  const con2 = await g.taoCon(fam, { ten: "Na" });
  let ids = await xinPaint2(con);
  const khac = await yc.guiYeuCau(con2, null, { loai: "cai_app", giaTri: "Paint", theoTen: true }, T);
  await yc.dongY(fam, ids[1], bm, { nhom: "tinh_phut" }, sau(5));
  assert.deepEqual(await trangThai(ids), ["dong_y", "dong_y"]);
  assert.deepEqual(await trangThai([khac.id]), ["cho"], "Con khác vẫn chờ");

  const { fam: f2, bm: b2, con: c2 } = await nha();
  ids = await xinPaint2(c2);
  await yc.boQuaYc(f2, ids[0], b2, {}, sau(5));
  assert.deepEqual(await trangThai(ids), ["bo_qua", "bo_qua"]);
  assert.equal((await cdy.canDeY(f2, sau(6))).soTab, 0);
  await yc.moLaiYc(f2, ids[0], b2, sau(5.5));          // Hoàn tác ⇒ cả hai lời xin về chờ, vẫn một dòng «xin 2 lần»
  assert.deepEqual(await trangThai(ids), ["cho", "cho"]);
  assert.match((await cdy.canDeY(f2, sau(6))).ds.find((x) => x.loai === "con_xin")!.phu, /xin 2 lần$/);

  const { fam: f3, bm: b3, con: c3 } = await nha();
  ids = await xinPaint2(c3);
  await yc.tuChoiYc(f3, ids[0], b3, "Để cuối tuần nhé", sau(5));
  assert.deepEqual(await trangThai(ids), ["tu_choi", "tu_choi"]);
  assert.equal((await cdy.canDeY(f3, sau(6))).soTab, 0);
});
