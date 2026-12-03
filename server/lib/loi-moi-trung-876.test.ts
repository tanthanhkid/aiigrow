// #876: bấm đúp «Gửi lời mời» (hai yêu cầu song song cùng SĐT / email) ⇒ chỉ một lời mời chờ, không ra hai dòng «Đang chờ» trùng.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");

let soIp = 0, soDt = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}) => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.9.0.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() as any };
};
const sdt = () => `0955${String(++soDt).padStart(6, "0")}`;
async function dangKy(ten: string, so = sdt()) {
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}
const cho = async (tok: string) => (await m("thanh-vien", { tok })).body.loiMoi as { id: string; dinhDanh?: string | null }[];

test("bấm đúp «Gửi lời mời» bằng email: hai yêu cầu cùng lúc ⇒ đúng một lời mời chờ", async () => {
  const lan = await dangKy("Mẹ Lan");
  const body = { dinhDanh: "Ba.Tuan@Vidu.vn", quyen: "ba_me", tenGoi: "Ba Tuấn" };
  const kq = await Promise.all([m("thanh-vien/moi", { tok: lan, body }), m("thanh-vien/moi", { tok: lan, body: { ...body, dinhDanh: "ba.tuan@vidu.vn" } })]);
  for (const r of kq) assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await cho(lan)).length, 1);
});

test("bấm ba lần liền bằng SĐT ⇒ một lời mời chờ; mời SĐT khác vẫn thêm được", async () => {
  const lan = await dangKy("Mẹ Hoa");
  const so = sdt(), khac = sdt();
  const body = { dinhDanh: so, quyen: "trong_giup" };
  const kq = await Promise.all([1, 2, 3].map(() => m("thanh-vien/moi", { tok: lan, body })));
  for (const r of kq) assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await cho(lan)).length, 1);
  assert.equal((await m("thanh-vien/moi", { tok: lan, body: { dinhDanh: khac, quyen: "ba_me" } })).status, 200);
  assert.equal((await cho(lan)).length, 2);
});
