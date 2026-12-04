// #961: «Nhật ký cả nhà» ghi đủ thao tác của người lớn — đổi giờ chơi (cũ → mới), trừ / cộng sao tay, sửa tên / sửa / xoá việc,
// tự đặt quà, thêm quà từ thư viện, xoá quà, thêm con. Mỗi thao tác đúng MỘT dòng, có tên người làm.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { q } = await import("./db.ts");
const { taoNha, taoBaMe } = await import("./test-fixtures/nha.ts");
const { nhatKyCaNha, cauSuKien, moTaDoiGioChoi } = await import("./nhat-ky-ca-nha.ts");
const { datGioChoi } = await import("./quy-gio.ts");
const { dieuChinhTay } = await import("./vi.ts");
const nv = await import("./nhiem-vu.ts");
const qb = await import("./qua-bang-gia.ts");
const { tangSao } = await import("./so-sao.ts");

async function nha() {
  const { fam, bm } = await taoNha("Mẹ Lan");
  const ba = await taoBaMe(fam, "Ba Hùng");
  const con = await g.taoCon(fam, { ten: "Máy ảo" }, bm);
  return { fam, bm, ba, con };
}
const dong = async (fam: string) => (await nhatKyCaNha(fam)).ds;

test("#961 đổi giờ chơi: một dòng «<người> đổi giờ chơi» ghi cũ → mới; Lưu không đổi gì ⇒ không thêm dòng", async () => {
  const { fam, bm, ba, con } = await nha();
  await datGioChoi(fam, con, { gioiHanNgayThuong: 45 }, bm);
  await datGioChoi(fam, con, { gioiHanNgayThuong: 10 }, ba);
  await datGioChoi(fam, con, { gioiHanNgayThuong: 10 }, ba);          // không đổi
  const ds = (await dong(fam)).filter((x) => x.tieu.endsWith("đổi giờ chơi"));
  assert.equal(ds.length, 2);
  assert.equal(ds[0].tieu, "Ba Hùng đổi giờ chơi");
  assert.match(ds[0].phu, /^\d\d:\d\d · Máy ảo · T2–T6 45 → 10 phút$/);
  assert.match(ds[1].phu, /T2–T6 Không giới hạn → 45 phút$/);
  assert.equal(moTaDoiGioChoi({ gh_cuoi_tuan: 0, cu: { gh_cuoi_tuan: 90 } }), "T7, CN 90 phút → Không giới hạn");
  assert.equal(moTaDoiGioChoi({ gh_moi_luot: 30 }), "Mỗi lượt 30 phút", "sự kiện cũ (chưa có `cu`)");
});

test("#961 Ví sao › Trừ sao: «<người> trừ N sao» kèm lý do; cộng tay cũng có dòng", async () => {
  const { fam, bm, ba, con } = await nha();
  await tangSao(fam, con, 20, "Khởi đầu", bm);
  await dieuChinhTay(fam, con, -5, "Nói dối", ba);
  await dieuChinhTay(fam, con, 3, "Sinh nhật", bm);
  const ds = await dong(fam);
  const tru = ds.find((x) => x.tieu === "Ba Hùng trừ 5 sao");
  assert.ok(tru, JSON.stringify(ds.map((x) => x.tieu)));
  assert.equal(tru.nhan, "Trừ sao");
  assert.match(tru.phu, /Máy ảo · Nói dối$/);
  assert.ok(ds.some((x) => x.tieu === "Mẹ Lan cộng 3 sao"));
});

test("#961 việc: đổi tên ⇒ «đổi tên việc «A» thành «B»»; đổi sao ⇒ «sửa việc» cũ → mới; xoá ⇒ «xoá việc»; lưu không đổi ⇒ không có dòng", async () => {
  const { fam, bm, ba, con } = await nha();
  const id = await nv.taoNv(fam, { ten: "Xếp chăn", diem: 10, giao_cho: con }, bm);
  await nv.luuNv(fam, id, { sua: { ten: "Gấp chăn màn" } }, ba);
  await nv.suaNv(fam, id, { diem: 20 }, undefined, bm);
  await nv.suaNv(fam, id, { diem: 20 }, undefined, bm);             // không đổi
  await nv.suaNv(fam, id, { bat: false }, undefined, ba);
  await nv.suaNv(fam, id, { bat: false }, undefined, ba);           // đã xoá rồi ⇒ không ghi lại
  const ds = await dong(fam);
  const viec = ds.filter((x) => /việc/.test(x.tieu));
  assert.deepEqual(viec.map((x) => x.tieu), ["Ba Hùng xoá việc «Gấp chăn màn»", "Mẹ Lan sửa việc «Gấp chăn màn»", "Ba Hùng đổi tên việc «Xếp chăn» thành «Gấp chăn màn»"]);
  assert.match(viec[1].phu, /10 → 20 sao$/);
  assert.ok(viec.every((x) => x.tenCon === "Máy ảo"));
});

test("#961 quà: tự đặt quà, thêm từ thư viện, xoá quà — mỗi việc một dòng có tên người làm", async () => {
  const { fam, bm, ba, con } = await nha();
  const id = await qb.taoQuaRieng(fam, { ten: "Đi ăn kem", loai: "qua", sao: 25, apCho: [con] }, bm);
  await qb.themTuThuVien(fam, { mau: ["sach_aiilab"], con }, ba);
  await qb.xoaQua(fam, id, ba);
  const ds = await dong(fam);
  const tao = ds.find((x) => x.tieu === "Mẹ Lan thêm quà «Đi ăn kem»");
  assert.ok(tao, JSON.stringify(ds.map((x) => x.tieu)));
  assert.match(tao.phu, /Máy ảo · 25 sao$/);
  assert.ok(ds.some((x) => x.tieu === "Ba Hùng thêm quà «Sách AiiLab con chọn»"));
  assert.ok(ds.some((x) => x.tieu === "Ba Hùng xoá quà «Đi ăn kem»"));
  assert.equal(cauSuKien("them_qua", { so: 3, ten: ["a", "b", "c"] }, "Mẹ Lan")?.tieu, "Mẹ Lan thêm 3 quà");
});

test("#961 thêm con: «<người> thêm hồ sơ <tên>»; xoá hồ sơ vẫn có dòng", async () => {
  const { fam, ba } = await nha();
  const moi = await g.taoCon(fam, { ten: "Bé Na", saoKhoiDau: 30 }, ba);
  const ds = await dong(fam);
  const them = ds.find((x) => x.tieu === "Ba Hùng thêm hồ sơ Bé Na");
  assert.ok(them, JSON.stringify(ds.map((x) => x.tieu)));
  assert.match(them.phu, /tặng 30 sao khởi đầu$/);
  assert.ok(ds.some((x) => x.tieu === "Mẹ Lan thêm hồ sơ Máy ảo"));
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'tao_con' and child_id = $2`, [fam, moi])).length, 1);
});
