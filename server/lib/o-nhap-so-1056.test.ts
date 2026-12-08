// #1056: máy chủ là chốt cuối của ô nhập số — số sao quà ≤ 0 bị từ chối (không lặng lẽ đổi dấu); giờ chơi mỗi ngày đúng MỘT khoảng (khoang-gio-choi.ts).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const g = await import("./gia-dinh.ts");
const { GH_NGAY, GH_LUOT } = await import("./khoang-gio-choi.ts");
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

async function nha() {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Bảo Anh" });
  return { con, tokBm: await taoPhien(bm) };
}

test("#1056 quà Ba Mẹ tự điền: số sao âm / 0 ⇒ 400 diem_sai, không tạo quà; số dương thì tạo đúng số", async () => {
  const { con, tokBm } = await nha();
  for (const sao of [-5, 0, "-5", 2.5]) {
    const r = await m(tokBm, "qua", { ten: `Quà thử âm ${sao}`, loai: "qua", sao, apCho: [con] });
    assert.equal(r.status, 400, `sao ${sao}: ${JSON.stringify(r.body)}`);
    assert.equal(r.body.error, "diem_sai");
    assert.match(r.body.message, /từ 1/);
  }
  assert.equal((await m(tokBm, "qua")).body.ds.some((x: any) => /Quà thử âm/.test(x.ten)), false, "không quà nào được tạo");
  const ok = await m(tokBm, "qua", { ten: "Quà thử bơi", loai: "qua", sao: 5, apCho: [con] });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal((await m(tokBm, "qua")).body.ds.find((x: any) => x.ten === "Quà thử bơi").sao, 5);
  // sửa quà thành số âm cũng bị từ chối
  assert.equal((await m(tokBm, `qua/${ok.body.id}`, { sao: -5 })).status, 400);
});

test("#1056 giờ chơi mỗi ngày: đúng khoảng dùng chung với app — biên lưu được, ngoài biên / số âm ⇒ 400 kèm khoảng", async () => {
  const { con, tokBm } = await nha();
  assert.deepEqual([GH_NGAY, GH_LUOT], [{ min: 10, max: 720 }, { min: 5, max: 240 }]);
  for (const n of [GH_NGAY.min, 241, GH_NGAY.max]) {
    const r = await m(tokBm, `con/${con}/gio-choi`, { gioiHanNgayThuong: n, gioiHanCuoiTuan: n, phutMoiLuot: 30 });
    assert.equal(r.status, 200, `${n}: ${JSON.stringify(r.body)}`);
    assert.equal((await m(tokBm, `con/${con}/gio-choi`)).body.gioiHanNgayThuong, n);
  }
  for (const n of [GH_NGAY.min - 1, GH_NGAY.max + 1, 999, -60, 45.5]) {
    const r = await m(tokBm, `con/${con}/gio-choi`, { gioiHanNgayThuong: n });
    assert.equal(r.status, 400, `${n}`);
    assert.equal(r.body.error, "gioi_han_sai");
    assert.match(r.body.message, new RegExp(`từ ${GH_NGAY.min} đến ${GH_NGAY.max} phút`));
  }
  for (const n of [GH_LUOT.max + 1, -5]) assert.equal((await m(tokBm, `con/${con}/gio-choi`, { phutMoiLuot: n })).status, 400, `lượt ${n}`);
});
