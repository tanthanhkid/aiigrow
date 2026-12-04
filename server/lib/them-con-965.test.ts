// #965 «Thêm con»: POST con không gửi saoKhoiDau ⇒ 0 sao (trước đây tự tặng 30); Ba Mẹ chọn sao ban đầu + giờ chơi mỗi ngày trong cùng lời tạo;
// giờ chơi sai ⇒ lỗi, KHÔNG tạo Con.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");

const m = async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLyM(new Request(`http://x/api/m/${duong}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};

test("POST con: không chọn sao ⇒ 0 sao; chọn 50 ⇒ 50; giờ chơi Ba Mẹ chọn lưu ngay; giờ chơi sai ⇒ không tạo Con", async () => {
  const { bm } = await taoNha();
  const tok = await taoPhien(bm);
  const an = (await m(tok, "con", { ten: "An" })).body.id;
  const binh = (await m(tok, "con", { ten: "Bình", saoKhoiDau: 50, gioiHanNgayThuong: 60, gioiHanCuoiTuan: 90, phutMoiLuot: 30 })).body.id;
  const gd = (await m(tok, "gia-dinh")).body.con;
  assert.deepEqual(gd.map((c: any) => [c.ten, c.sao]), [["An", 0], ["Bình", 50]]);
  const g = (await m(tok, `con/${binh}/gio-choi`)).body;
  assert.deepEqual([g.gioiHanNgayThuong, g.gioiHanCuoiTuan, g.phutMoiLuot], [60, 90, 30]);
  // không gửi giờ chơi ⇒ giữ như cũ (máy chủ không tự đặt)
  const ga = (await m(tok, `con/${an}/gio-choi`)).body;
  assert.deepEqual([ga.gioiHanNgayThuong, ga.gioiHanCuoiTuan, ga.phutMoiLuot], [0, 0, 0]);
  const sai = await m(tok, "con", { ten: "Chi", gioiHanNgayThuong: 5 });
  assert.equal(sai.body.error, "gioi_han_sai");
  assert.equal((await m(tok, "gia-dinh")).body.con.length, 2, "giờ chơi sai ⇒ không tạo Con");
});
