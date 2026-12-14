// #1282: chỉ báo cho máy đang có bé dùng (công tắc «Bé được dùng máy này» = device_children). Máy không còn bé nào dùng (máy cũ bỏ hết bé)
// không sinh dòng ở Thông báo, «Cần Ba Mẹ để ý» (Hôm nay), chuông; mất mạng của máy đó không gắn bé nào (Hôm nay của bé không hiện).
// Mất mạng tính theo «hôm nay» ⇒ truyền mốc giờ cố định (không dùng đồng hồ thật); phần qua API dùng cảnh báo vừa ghi (không phụ thuộc ngày).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { q, one } = await import("./db.ts");
const g = await import("./gia-dinh.ts");
const cdy = await import("./can-de-y.ts");
const tb = await import("./thong-bao.ts");
const { ghiNoi } = await import("./may-nhieu-con.ts");
const { boMucMayKhongBe } = await import("./hien-thi-may.ts");

let soIp = 0, soDt = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}) => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.12.82.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() as any };
};
async function dangKy(ten: string) {
  const so = `0912${String(++soDt).padStart(6, "0")}`;
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const id = (await m("toi", { tok: r.body.token })).body.baMe.id as string;
  const fam = (await one<{ family_id: string }>(`select family_id from parents where id = $1`, [id]))!.family_id;
  return { tok: r.body.token as string, id, fam };
}
/** Nhà có bé An + hai máy Windows của An: «Laptop mới» (An vẫn dùng) và «Laptop cũ» (đã tắt An ⇒ không còn bé nào dùng). */
async function nhaHaiMay(ten: string) {
  const me = await dangKy(ten);
  const an = await g.taoCon(me.fam, { ten: "An" });
  const moi = (await g.ghepMay(await g.taoMaGhep(me.fam, an, "windows"), "windows", "Laptop mới")).deviceId;
  const cu = (await g.ghepMay(await g.taoMaGhep(me.fam, an, "windows"), "windows", "Laptop cũ")).deviceId;
  await ghiNoi(q, { id: cu, family_id: me.fam }, []);   // tắt «Bé được dùng máy này» cho An ⇒ máy không còn bé nào
  return { ...me, an, moi, cu };
}

test("#1282: máy có bé dùng mất mạng ⇒ có thông báo; máy không bé nào dùng mất mạng ⇒ không (Cần để ý, chuông, Hôm nay của bé)", async () => {
  const n = await nhaHaiMay("Mẹ Mất Mạng");
  const now = new Date("2026-12-07T05:00:00Z");   // 12:00 giờ VN
  const im = new Date(now.getTime() - 40 * 60_000);   // im 40 phút, trong hôm nay ⇒ mất mạng
  await q(`update devices set last_seen = $2 where id = any($1::text[])`, [[n.moi, n.cu], im]);

  const mm = await cdy.mayMatMang(n.fam, now);
  const mmMoi = mm.find((x) => x.mayId === n.moi)!, mmCu = mm.find((x) => x.mayId === n.cu)!;
  assert.ok(mmMoi && mmCu, "trạng thái màn Máy vẫn biết cả hai máy mất mạng");
  assert.equal(mmMoi.coBe, true);
  assert.equal(mmMoi.conId, n.an);
  assert.equal(mmCu.coBe, false);
  assert.equal(mmCu.conId, null, "máy không bé nào dùng ⇒ không lên «Máy mất mạng» ở Hôm nay của bé nào");

  const c = await cdy.canDeY(n.fam, now);
  const matMang = c.ds.filter((x) => x.loai === "mat_mang");
  assert.deepEqual(matMang.map((x) => x.may), [n.moi], JSON.stringify(c.ds));
  assert.ok(!c.ds.some((x) => x.may === n.cu), "không mục nào của máy cũ (mất mạng, chưa bảo vệ, cảnh báo…)");
  assert.equal(c.soChuong, c.ds.length, "chuông đếm đúng số dòng đã lọc");
  assert.equal(c.soTheoCon[n.an], cdy.demCanDeY(c.ds, { con: n.an, boNopBai: true }));

  // bật lại An cho máy cũ ⇒ máy cũ báo lại như thường
  await ghiNoi(q, { id: n.cu, family_id: n.fam }, [n.an]);
  const lai = await cdy.canDeY(n.fam, now);
  assert.deepEqual(lai.ds.filter((x) => x.loai === "mat_mang").map((x) => x.may).sort(), [n.moi, n.cu].sort());
});

test("#1282: qua API — cảnh báo của máy không bé nào dùng không có ở Thông báo, Cần để ý, chuông; máy có bé dùng vẫn có", async () => {
  const n = await nhaHaiMay("Ba Cảnh Báo");
  const luc = new Date(Date.now() - 60_000);
  const canhBao = (id: string, may: string | null, noiDung: string) =>
    q(`insert into alerts(id, family_id, child_id, device_id, loai, muc, noi_dung, created_at) values ($1, $2, null, $3, 'tuan_thu_app_tat', 'nghiem_trong', $4, $5::timestamptz)`,
      [id, n.fam, may, noiDung, luc.toISOString()]);
  await canhBao(`cbm-${n.id}`, n.moi, "AiiGrow trên máy bị tắt một phần — Laptop mới");
  await canhBao(`cbc-${n.id}`, n.cu, "AiiGrow trên máy bị tắt một phần — Laptop cũ");
  await canhBao(`cbg-${n.id}`, `da-go-${n.id}`, "Đã xoá hẳn máy đã gỡ");   // máy đã gỡ (không còn trong devices) ⇒ giữ như cũ
  await canhBao(`cbn-${n.id}`, null, "Cảnh báo không gắn máy");

  const r = await m("thong-bao", { tok: n.tok });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const ids = r.body.ds.map((x: any) => x.id);
  assert.ok(ids.includes(`a:cbm-${n.id}`), "máy có bé dùng ⇒ có ở Thông báo");
  assert.ok(!ids.includes(`a:cbc-${n.id}`), "máy không bé nào dùng ⇒ không có ở Thông báo");
  assert.ok(ids.includes(`a:cbg-${n.id}`) && ids.includes(`a:cbn-${n.id}`), "cảnh báo máy đã gỡ / không gắn máy giữ nguyên");
  assert.ok(!r.body.ds.some((x: any) => x.may === n.cu));
  assert.equal(r.body.chuaDoc, r.body.ds.filter((x: any) => x.moi).length, "số chưa đọc không đếm máy cũ");
  const cdyIds = r.body.canDeY.map((x: any) => x.id);
  assert.ok(cdyIds.includes(`a:cbm-${n.id}`), "Cần để ý có cảnh báo máy có bé dùng");
  assert.ok(!r.body.canDeY.some((x: any) => x.may === n.cu), "Cần để ý không có mục nào của máy cũ");
  assert.equal(r.body.soChuong, r.body.canDeY.length, "chuông = số dòng Cần để ý (đã bỏ máy cũ)");

  // cùng kết quả khi gọi thẳng (mốc giờ truyền vào)
  const ds = (await tb.dsThongBao({ id: n.id, family_id: n.fam } as never, new Date(luc.getTime() + 60_000))).ds;
  assert.ok(!ds.some((x) => x.id === `a:cbc-${n.id}`));
});

test("#1282: boMucMayKhongBe bỏ mục gắn máy không bé nào dùng, giữ mục không gắn máy", () => {
  const ds = [{ id: "1", may: "a" }, { id: "2", may: "b" }, { id: "3" }, { id: "4", may: null }];
  assert.deepEqual(boMucMayKhongBe(ds, new Set(["b"])).map((x) => x.id), ["1", "3", "4"]);
  assert.equal(boMucMayKhongBe(ds, new Set()), ds);
});
