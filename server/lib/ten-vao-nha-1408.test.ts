// #1408: người được mời tự đặt tên khi vào nhà (POST moi/nhan {ten}); người mời không cần đặt tên (thanh-vien/moi không tenGoi).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { tenKhiVaoNha } = await import("./thanh-vien.ts");

let soIp = 0, soDt = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}) => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.14.8.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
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
/** Mẹ mời số `so` (không tên gọi), người được mời (đã đăng ký tên `tenTk`) nhận với `than` thêm vào body moi/nhan. */
async function moiRoiNhan(tenTk: string, than: Record<string, unknown>) {
  const me = await dangKy("Mẹ Hà");
  const so = sdt();
  const b = await dangKy(tenTk, so);
  const moi = await m("thanh-vien/moi", { tok: me, body: { dinhDanh: so, quyen: "ba_me" } });
  assert.equal(moi.status, 200, JSON.stringify(moi.body));
  const cho = (await m("moi/cho-toi", { tok: b })).body;
  const nhan = await m("moi/nhan", { tok: b, body: { id: cho.ds[0].id, ...than } });
  assert.equal(nhan.status, 200, JSON.stringify(nhan.body));
  return { me, b, so };
}
const tenCuaToi = async (tok: string) => (await m("toi", { tok })).body.baMe.ten as string;
const tenTrongNha = async (tok: string) => ((await m("thanh-vien", { tok })).body.ds as { ten: string }[]).map((x) => x.ten);

test("mời không tên gọi ⇒ lời mời chờ ghi SĐT (tenGoi rỗng)", async () => {
  const me = await dangKy("Mẹ Hà");
  const so = sdt();
  assert.equal((await m("thanh-vien/moi", { tok: me, body: { dinhDanh: so, quyen: "ba_me" } })).status, 200);
  const lm = (await m("thanh-vien", { tok: me })).body.loiMoi;
  assert.equal(lm.length, 1);
  assert.equal(lm[0].tenGoi, "");
  assert.equal(lm[0].dinhDanh, so);
});

test("người được mời đặt «Cô Lan» ⇒ cả hai bên thấy «Cô Lan» (cắt khoảng trắng thừa)", async () => {
  const { me, b } = await moiRoiNhan("Lan Nguyễn", { ten: "  Cô   Lan " });
  assert.equal(await tenCuaToi(b), "Cô Lan");
  assert.ok((await tenTrongNha(me)).includes("Cô Lan"));
  assert.ok((await tenTrongNha(b)).includes("Cô Lan"));
});

test("ô tên để trống ⇒ giữ tên tài khoản", async () => {
  const { b } = await moiRoiNhan("Ba Tuấn", { ten: "" });
  assert.equal(await tenCuaToi(b), "Ba Tuấn");
});

test("ô tên trống, tài khoản chưa có tên (mặc định «Ba Mẹ») ⇒ lấy SĐT", async () => {
  const { b, so } = await moiRoiNhan("Ba Mẹ", { ten: "   " });
  assert.equal(await tenCuaToi(b), so);
});

test("tên dài hơn 30 ký tự ⇒ cắt còn 30", async () => {
  const dai = "Bà ngoại của các bé ở quê nhà Bến Tre";
  const { b } = await moiRoiNhan("X", { ten: dai });
  assert.equal(await tenCuaToi(b), dai.slice(0, 30).trim());
});

test("app bản cũ không gửi ten ⇒ giữ tên tài khoản; tài khoản tên mặc định «Ba Mẹ» ⇒ SĐT (lời mời không có tên gọi)", async () => {
  assert.equal(await tenCuaToi((await moiRoiNhan("Bà Hoa", {})).b), "Bà Hoa");
  const { b, so } = await moiRoiNhan("Ba Mẹ", {});
  assert.equal(await tenCuaToi(b), so);
});

test("app bản cũ đăng ký bằng link (moi/dang-ky gửi «Ba Mẹ») ⇒ tên gọi trên lời mời, lời mời không tên ⇒ SĐT", async () => {
  const me = await dangKy("Mẹ Hà");
  for (const [tenGoi, mong] of [["Bà nội", "Bà nội"], [undefined, null]] as const) {
    const so = sdt();
    const moi = await m("thanh-vien/moi", { tok: me, body: { dinhDanh: so, quyen: "ba_me", ...(tenGoi ? { tenGoi } : {}) } });
    assert.equal(moi.status, 200, JSON.stringify(moi.body));
    const otp = await m("otp", { body: { dinhDanh: so, mucDich: "dang_ky" } });
    const dk = await m("moi/dang-ky", { body: { ma: moi.body.ma, dinhDanh: so, otp: otp.body.ma, ten: "Ba Mẹ", matKhau: "matkhau123" } });
    assert.equal(dk.status, 200, JSON.stringify(dk.body));
    assert.equal(await tenCuaToi(dk.body.token), mong ?? so);
  }
});

test("tenKhiVaoNha: các ca biên", () => {
  const sdtTk = { ten: "Ba Mẹ", dinh_danh: "0909876543" };
  assert.equal(tenKhiVaoNha(sdtTk, undefined), "0909876543");
  assert.equal(tenKhiVaoNha(sdtTk, null, "Bà nội"), "Bà nội");
  assert.equal(tenKhiVaoNha(sdtTk, "", "Bà nội"), "0909876543");      // app mới gửi rỗng (đã điền sẵn tên gọi mà người dùng xoá) ⇒ SĐT
  assert.equal(tenKhiVaoNha({ ten: "Lan", dinh_danh: "a@b.vn" }, undefined, "Bà nội"), null);
  assert.equal(tenKhiVaoNha(sdtTk, ""), "0909876543");
  assert.equal(tenKhiVaoNha({ ten: "", dinh_danh: "a@b.vn" }, ""), "a@b.vn");
  assert.equal(tenKhiVaoNha({ ten: "Lan", dinh_danh: "a@b.vn" }, ""), null);
  assert.equal(tenKhiVaoNha({ ten: "Lan", dinh_danh: "a@b.vn" }, "Lan"), null);
  assert.equal(tenKhiVaoNha({ ten: "Ba Mẹ", dinh_danh: "fb:123" }, ""), null);     // Facebook không lộ mã định danh
  assert.equal(tenKhiVaoNha(sdtTk, "Cô\tLan"), "Cô Lan");
});
