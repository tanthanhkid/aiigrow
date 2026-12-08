// #1055: Ba Mẹ cộng sao tay khi bé đang nợ ⇒ POST con/:id/diem trả đủ số để app báo rõ phần trả nợ
// (`traNo` = phần cộng đã dùng trả nợ, `no` = nợ còn lại, `sao`/`soDu` = sao tiêu được sau điều chỉnh).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");

type Kq = { status: number; body: any };
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}): Promise<Kq> => {
  const req = new Request(`http://x/api/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() };
};

test("#1055: cộng tay khi nợ 20 ⇒ cộng 10 trả nợ hết 10 (còn nợ 10, 0 sao); cộng 15 ⇒ trả hết nợ 10, còn 5 sao; hết nợ ⇒ traNo 0", async () => {
  const otp = await m("otp", { body: { dinhDanh: "0911055001" } });
  const tok = (await m("dang-ky", { body: { dinhDanh: "0911055001", ma: otp.body.ma, ten: "Mẹ Lan", matKhau: "matkhau123" } })).body.token as string;
  const con = (await m("con", { tok, body: { ten: "Bảo Anh", saoKhoiDau: 0 } })).body.id as string;
  // bé ứng 20 sao rồi tiêu hết ⇒ 0 sao, nợ 20 (như «Phát quà» món 50 khi có 30)
  assert.equal((await m(`con/${con}/cho-vay`, { tok, body: { soSao: 20 } })).status, 200);
  assert.deepEqual((await m(`con/${con}/diem`, { tok, body: { delta: -20, lyDo: "Đổi quà" } })).body, { soDu: 0, sao: 0, traNo: 0, no: 20 });

  const r1 = await m(`con/${con}/diem`, { tok, body: { delta: 10, lyDo: "Thưởng ngoan" } });
  assert.equal(r1.status, 200);
  assert.deepEqual(r1.body, { soDu: 0, sao: 0, traNo: 10, no: 10 });

  const r2 = await m(`con/${con}/diem`, { tok, body: { delta: 15, lyDo: "Sinh nhật" } });
  assert.deepEqual(r2.body, { soDu: 5, sao: 5, traNo: 10, no: 0 });

  const r3 = await m(`con/${con}/diem`, { tok, body: { delta: 7, lyDo: "Giúp mẹ" } });
  assert.deepEqual(r3.body, { soDu: 12, sao: 12, traNo: 0, no: 0 });

  // ví sao: số dư + nợ khớp số vừa trả
  const vi = (await m(`con/${con}/vi-sao`, { tok })).body;
  assert.equal(vi.sao, 12);
  assert.equal(vi.no, 0);
  assert.ok(vi.lichSu.some((x: any) => x.loai === "tra_no" && x.delta === -10 && x.lyDo === "Trả nợ 10 sao · Thưởng ngoan"));
});
