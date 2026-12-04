// #948: bấm đúp «Thêm» ở «Thêm app cho <con>» (hai yêu cầu song song) ⇒ danh sách một mục VÀ Nhật ký cả nhà một dòng «thêm …».
// PGlite một kết nối ⇒ hai giao dịch không chồng nhau thật; test giữ phần so trước / sau (đỏ trên mã cũ), khoá advisory chỉ có tác dụng trên Postgres thật.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const cd = await import("./che-do-chan.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const soDong = async (fam: string) => (await q(`select 1 from events where family_id = $1 and loai = 'them_vao_danh_sach'`, [fam])).length;
const ma = cd.APP_GOI_Y[0].ma;

test("bấm đúp thêm app theo tên (Notepad) ⇒ một dòng nhật ký; thêm lại cùng nhóm không ghi thêm; đổi nhóm thì ghi", async () => {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Ken" });
  const body = { ds: [{ nhom: "khong_tinh_phut", ten: "Notepad" }] };
  await Promise.all([cd.themVaoDanhSach(fam, con, body, bm), cd.themVaoDanhSach(fam, con, body, bm)]);
  assert.equal(await soDong(fam), 1);
  await cd.themVaoDanhSach(fam, con, body, bm);
  assert.equal(await soDong(fam), 1, "thêm lại y hệt ⇒ không có gì đổi");
  await cd.themVaoDanhSach(fam, con, { ds: [{ nhom: "tinh_phut", ten: "Notepad" }] }, bm);
  assert.equal(await soDong(fam), 2, "đổi sang Tính phút ⇒ có dòng");
});

test("bấm ba lần liền thêm app trong lưới ⇒ một dòng nhật ký; bỏ rồi thêm lại ⇒ thêm dòng", async () => {
  const { fam, bm } = await taoNha("Hoa");
  const con = await g.taoCon(fam, { ten: "Bin" });
  const body = { ds: [{ nhom: "tinh_phut", ma }] };
  await Promise.all([1, 2, 3].map(() => cd.themVaoDanhSach(fam, con, body, bm)));
  assert.equal(await soDong(fam), 1);
  const muc = (await cd.danhSachCon(fam, con)).app.tinhPhut.flatMap((x) => x.muc);
  assert.ok(muc.length > 0);
  await cd.boKhoiDanhSach(fam, con, { muc }, bm);
  await cd.themVaoDanhSach(fam, con, body, bm);
  assert.equal(await soDong(fam), 2);
});
