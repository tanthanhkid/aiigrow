// #1035: MỘT bộ số «việc cần Ba Mẹ» do máy chủ đếm — chấm tab Hôm nay = chuông = «Cần trả lời» = Chờ duyệt «Cả nhà N»; chấm Việc & quà = bài nộp + quà chờ trao.
// Lời xin không còn xử lý được (quá 3 ngày, máy đã gỡ) không đếm ở đâu cả.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const g = await import("./gia-dinh.ts");
const yc = await import("./yeu-cau.ts");
const cdy = await import("./can-de-y.ts");
const { q, newId } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");
const { thamSo } = await import("./cau-hinh.ts");

const m = async (tok: string, duong: string) => {
  const r = await xuLyM(new Request(`http://x/api/m/${duong}`, { headers: { authorization: `Bearer ${tok}` } }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
/** lời xin app / web đang chờ, tạo `truocNgay` ngày trước, hạn như máy chủ đặt lúc tạo (`hanNgay` ngày) */
const xin = async (con: string, giaTri: string, o: { truocNgay?: number; hanNgay?: number; may?: string | null; loai?: string } = {}) => {
  const id = newId();
  await q(`insert into requests(id, child_id, device_id, loai, gia_tri, ly_do, created_at, het_han)
           values ($1,$2,$3,$4,$5,'', now() - make_interval(days => $6), now() - make_interval(days => $6) + make_interval(days => $7))`,
    [id, con, o.may ?? null, o.loai ?? "mo_web", giaTri, o.truocNgay ?? 0, o.hanNgay ?? 3]);
  return id;
};

async function nha() {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const an = await g.taoCon(fam, { ten: "An" });
  const binh = await g.taoCon(fam, { ten: "Bình" });
  // một bài nộp chờ duyệt (An) + một quà đang giữ chờ trao (Bình)
  const task = newId();
  await q(`insert into tasks(id, family_id, ten, diem) values ($1,$2,'Rửa chén',10)`, [task, fam]);
  await q(`insert into submissions(id, task_id, child_id, trang_thai, nop_luc) values ($1,$2,$3,'cho_duyet', now())`, [newId(), task, an]);
  await q(`insert into redemptions(id, child_id, ten, loai, diem, trang_thai) values ($1,$2,'Đi ăn kem','khac',30,'giu')`, [newId(), binh]);
  return { fam, tok, an, binh };
}

test("hạn lời xin app / web mặc định 3 ngày, không chỉnh quá 3", () => {
  assert.equal(thamSo({}, {}).yc_het_ngay_cai, 3);
  assert.equal(thamSo({ yc_het_ngay_cai: 7 }, {}).yc_het_ngay_cai, 3);
});

test("bộ số chung: tong = ds = chuông = chấm Hôm nay = Chờ duyệt Cả nhà; viecQua = bài nộp + quà; lời xin quá hạn / máy đã gỡ không tính", async () => {
  const { fam, tok, an, binh } = await nha();
  const may = await g.ghepMay(await g.taoMaGhep(fam, an, "windows"), "windows", "Máy An");
  await xin(an, "youtube.com", { may: may.deviceId });                    // còn xử lý được
  await xin(binh, "flaticon.com", { truocNgay: 5, hanNgay: 3 });           // quá 3 ngày ⇒ hết hạn
  await xin(binh, "ntp.msn.com", { may: "may-da-go" });                    // máy đã gỡ khỏi nhà
  const c = await cdy.canDeY(fam);
  assert.deepEqual(c.ds.filter((x) => x.loai === "con_xin").map((x) => x.tieu), ["Xin mở youtube.com"]);
  assert.deepEqual(c.ds.filter((x) => x.loai === "qua").map((x) => x.tieu), ["Bình đổi «Đi ăn kem»"]);
  assert.equal(c.so.tong, c.ds.length);
  assert.deepEqual([c.so.xin, c.so.nopBai, c.so.qua], [1, 1, 1]);
  assert.equal(c.so.viecQua, 2);
  assert.equal(c.so.tong, c.so.xin + c.so.nopBai + c.so.qua + c.so.deY);
  assert.equal(c.soChuong, c.so.tong);
  assert.equal(c.soTab, c.so.tong, "chấm tab Hôm nay = chuông");
  // Trang chủ từng bé: không tính bài nộp (mục «vừa làm xong»); quà chờ trao là thẻ ⇒ tính (số = số thẻ ở cả app đã phát)
  assert.equal(c.soTheoCon[an], cdy.demCanDeY(c.ds, { con: an, boNopBai: true }));
  assert.equal(c.soTheoCon[binh], c.ds.filter((x) => (x.con === binh || !x.con) && x.loai !== "nop_bai").length);
  assert.ok(c.soTheoCon[binh] >= 1, "quà của Bình nằm trong số Trang chủ của Bình");

  // API: các màn đọc cùng một số
  const [deY, tb, cho, gd] = await Promise.all([m(tok, "can-de-y"), m(tok, "thong-bao"), m(tok, "cho-duyet"), m(tok, "gia-dinh")]);
  for (const r of [deY, tb, cho, gd]) assert.equal(r.status, 200, JSON.stringify(r.body));
  const tong = deY.body.so.tong;
  assert.equal(deY.body.soTab, tong);
  assert.equal(tb.body.soChuong, tong, "chuông");
  assert.equal(tb.body.canDeY.length, tong, "«Cần trả lời» = số dòng máy chủ gom");
  assert.equal(gd.body.soChuong, tong, "chuông ở GET gia-dinh");
  assert.equal(cho.body.yeuCau.length, deY.body.so.xin, "Chờ duyệt «Con xin»");
  assert.equal(cho.body.nhiemVu.length, deY.body.so.nopBai, "Chờ duyệt «Con đã nộp»");
  assert.equal(cho.body.phieu.length, deY.body.so.qua, "Chờ duyệt «Quà chờ trao»");
  assert.equal(cho.body.nhiemVu.length + cho.body.phieu.length, deY.body.so.viecQua, "chấm Việc & quà");
});

test("máy đã gỡ: lời xin app / web bị huỷ (Con xin lại từ máy mới thì Ba Mẹ thấy); xin vay sao của máy đó vẫn còn", async () => {
  const { fam, an } = await nha();
  const may = await g.ghepMay(await g.taoMaGhep(fam, an, "windows"), "windows", "Máy An");
  await yc.guiYeuCau(an, may.deviceId, { loai: "mo_web", giaTri: "youtube.com" });
  await yc.guiYeuCau(an, may.deviceId, { loai: "vay_sao", soSao: 15 });
  await q(`delete from devices where id = $1`, [may.deviceId]);
  const cho = await yc.dsChoYc(fam, new Date(), { ghi: false });
  assert.deepEqual(cho.map((x) => x.loai), ["vay_sao"], "đọc: lời xin web của máy đã gỡ bị lọc, xin vay còn");
  const moi = await g.ghepMay(await g.taoMaGhep(fam, an, "windows"), "windows", "Máy An mới");
  const r = await yc.guiYeuCau(an, moi.deviceId, { loai: "mo_web", giaTri: "youtube.com" });
  assert.ok(!("daCo" in r) || !r.daCo, "không gộp vào lời xin ẩn của máy cũ");
  assert.deepEqual((await yc.dsChoYc(fam)).map((x) => x.loai).sort(), ["mo_web", "vay_sao"]);
  assert.equal((await q<{ n: number }>(`select count(*)::int as n from requests where child_id = $1 and trang_thai = 'huy' and loai = 'mo_web'`, [an]))[0]!.n, 1);
});

test("lời xin 7 ngày tạo trước bản này: kẹp về 3 ngày (câu chuyển đổi), hết đứng ở Chờ duyệt", async () => {
  const { fam, binh } = await nha();
  await xin(binh, "flaticon.com", { truocNgay: 6, hanNgay: 7 });
  await xin(binh, "vnexpress.net", { truocNgay: 1, hanNgay: 7 });
  const { SCHEMA_APP_WEB } = await import("./schema.ts");
  const kep = SCHEMA_APP_WEB.find((x) => x.includes("interval '3 days'"))!;
  assert.ok(kep, "có câu kẹp hạn");
  await q(kep);
  assert.deepEqual((await yc.dsChoYc(fam)).map((x) => x.gia_tri), ["vnexpress.net"]);
  const c = await cdy.canDeY(fam);
  assert.deepEqual(c.ds.filter((x) => x.loai === "con_xin").map((x) => x.tieu), ["Xin mở vnexpress.net"]);
});
