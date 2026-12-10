// #1152 «Con nộp bằng» tick nhiều cách (tasks.bang_chung_ds, giữ cột bang_chung cũ) + #1159 việc cũ loại «video» nộp bằng ảnh.
// Đi qua API thật: Ba Mẹ /api/m (tạo / sửa / lưu-áp cho / danh sách / chép thiết lập), Con /api/kid (danh sách việc, bắt đầu, nộp kèm `cach`).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { xuLyCon } = await import("./api-con.ts");
const nv = await import("./nhiem-vu.ts");
const g = await import("./gia-dinh.ts");
const { q, one, newId } = await import("./db.ts");
const { taoNha, anhGia } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");

const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) => async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const m = goi(xuLyM, "m"), k = goi(xuLyCon, "kid");
const ghiAm = (hat: string) => ({ mime: "audio/mp4", base64: Buffer.from(`am-thanh-${hat}`).toString("base64") });

async function nha() {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Bảo Anh" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop của Bảo Anh");
  return { fam, bm, con, tokBm: await taoPhien(bm), tokCon: may.token as string };
}
const cot = (id: string) => one<{ bang_chung: string; bang_chung_ds: string[] | null }>(`select bang_chung, bang_chung_ds from tasks where id = $1`, [id]);
const batDau = async (tok: string, id: string) => (await k(tok, `nhiem-vu/${id}/bat-dau`, {})).body.luot as string;
/** Việc tạo kiểu cũ (trước #1152): chỉ cột bang_chung, bang_chung_ds null. */
async function viecCu(fam: string, ten: string, bangChung: string) {
  const id = newId();
  await q(`insert into tasks(id, family_id, ten, diem, bang_chung, toi_da_ngay) values ($1,$2,$3,10,$4,9)`, [id, fam, ten, bangChung]);
  return id;
}

test("Ba Mẹ tick Ảnh + Ghi âm: lưu mảng (bang_chung = cách đầu), danh sách Ba Mẹ / Con trả đủ; video bị bỏ, tu_dong không đi chung", async () => {
  const { con, tokBm, tokCon } = await nha();
  const r = await m(tokBm, "nhiem-vu", { ten: "Đọc sách 20 phút", diem: 10, bang_chung: "ghi_am", bang_chung_ds: ["ghi_am", "anh", "video", "la"], giao_cho: [con], toi_da_ngay: 5 });
  assert.equal(r.status, 200);
  const id = r.body.ids[0];
  assert.deepEqual(await cot(id), { bang_chung: "anh", bang_chung_ds: ["anh", "ghi_am"] }, "thứ tự chuẩn, bỏ video / giá trị lạ");
  assert.deepEqual((await m(tokBm, "nhiem-vu")).body.ds.find((x: any) => x.id === id).bang_chung_ds, ["anh", "ghi_am"]);
  assert.deepEqual((await k(tokCon, "nhiem-vu?tuCham=1")).body.ds.find((x: any) => x.id === id).bang_chung_ds, ["anh", "ghi_am"], "Con thấy đủ hai cách");

  const mot = (await m(tokBm, "nhiem-vu", { ten: "Gấp quần áo", diem: 5, bang_chung_ds: ["xong"], giao_cho: [con] })).body.ids[0];
  assert.deepEqual(await cot(mot), { bang_chung: "xong", bang_chung_ds: null }, "một cách ⇒ dòng như việc cũ");
  const tu = (await m(tokBm, "nhiem-vu", { ten: "Học với AiiRob", diem: 5, bang_chung_ds: ["anh", "tu_cham"], giao_cho: [con] })).body.ids[0];
  assert.deepEqual(await cot(tu), { bang_chung: "tu_dong", bang_chung_ds: null }, "AiiRob tự chấm không đi chung cách khác");
  const chiVideo = (await m(tokBm, "nhiem-vu", { ten: "Quay clip múa", diem: 5, bang_chung: "video", giao_cho: [con] })).body.ids[0];
  assert.deepEqual(await cot(chiVideo), { bang_chung: "anh", bang_chung_ds: null }, "#1159: video ⇒ ảnh");
});

test("Con nộp: cách đã tick được nhận, cách chưa tick / kèm tệp của cách chưa tick bị từ chối; khay không gửi cách ⇒ đủ một cách bất kỳ", async () => {
  const { con, tokBm, tokCon } = await nha();
  const a = (await m(tokBm, "nhiem-vu", { ten: "Dọn phòng", diem: 10, bang_chung_ds: ["anh", "ghi_am"], giao_cho: [con], toi_da_ngay: 9 })).body.ids[0];
  let luot = await batDau(tokCon, a);
  let r = await k(tokCon, `luot/${luot}/nop`, { cach: "van_ban", ghiChu: "Con dọn xong rồi" });
  assert.deepEqual([r.status, r.body.error], [409, "cach_khong_duoc"], "Viết chưa được tick");
  r = await k(tokCon, `luot/${luot}/nop`, { cach: "anh" });
  assert.equal(r.body.error, "thieu_anh", "chọn Ảnh thì phải có ảnh");
  r = await k(tokCon, `luot/${luot}/nop`, {});
  assert.equal(r.body.error, "thieu_anh", "khay / app cũ nộp trống: thêm «Ghi âm» không bỏ được yêu cầu ảnh");
  r = await k(tokCon, `luot/${luot}/nop`, { cach: "ghi_am", ghiChu: "Con không ghi âm được" });
  assert.equal(r.body.error, "thieu_ghi_am", "việc nhiều cách: chọn Ghi âm phải có bản ghi thật (không gửi ghiAmDuoc vẫn bắt)");
  r = await k(tokCon, `luot/${luot}/nop`, { cach: "ghi_am", ghiAm: ghiAm("1"), ghiAmDuoc: true });
  assert.equal(r.body.trang_thai, "cho_duyet", "nộp bằng ghi âm");
  luot = await batDau(tokCon, a);
  r = await k(tokCon, `luot/${luot}/nop`, { cach: "anh", anh: [anhGia("phong-1")] });
  assert.equal(r.body.trang_thai, "cho_duyet", "nộp bằng ảnh");

  const b = (await m(tokBm, "nhiem-vu", { ten: "Kể chuyện", diem: 10, bang_chung_ds: ["ghi_am", "viet"], giao_cho: [con], toi_da_ngay: 9 })).body.ids[0];
  luot = await batDau(tokCon, b);
  r = await k(tokCon, `luot/${luot}/nop`, { cach: "viet", ghiChu: "Con kể chuyện Tấm Cám", anh: [anhGia("ke-1")] });
  assert.deepEqual([r.status, r.body.error], [409, "cach_khong_duoc"], "kèm ảnh mà Ba Mẹ không cho Ảnh");
  r = await k(tokCon, `luot/${luot}/nop`, { cach: "anh", anh: [anhGia("ke-2")] });
  assert.equal(r.body.error, "cach_khong_duoc");
  r = await k(tokCon, `luot/${luot}/nop`, { ghiAmDuoc: true });
  assert.equal(r.body.error, "thieu_ghi_am", "không gửi cách, không đủ cách nào ⇒ lỗi theo cách đầu");
  r = await k(tokCon, `luot/${luot}/nop`, { ghiAmDuoc: true, ghiChu: "Con kể chuyện Tấm Cám" });
  assert.equal(r.body.trang_thai, "cho_duyet", "khay / app cũ: đủ cách Viết ⇒ nhận");
  const s = await one<{ ghi_chu: string }>(`select ghi_chu from submissions where id = $1`, [luot]);
  assert.equal(s!.ghi_chu, "Con kể chuyện Tấm Cám");
  luot = await batDau(tokCon, b);
  assert.equal((await k(tokCon, `luot/${luot}/nop`, {})).body.trang_thai, "cho_duyet", "khay Mac (chỉ thấy cách đầu = ghi âm, không ghi được) nộp trống như việc chỉ ghi âm");
});

test("Việc tạo trước đây (chỉ cột bang_chung) chạy như cũ; việc cũ loại video nộp ảnh được, Ba Mẹ duyệt được (#1159)", async () => {
  const { fam, bm, tokBm, tokCon } = await nha();
  const viet = await viecCu(fam, "Viết nhật ký", "van_ban");
  assert.deepEqual((await m(tokBm, "nhiem-vu")).body.ds.find((x: any) => x.id === viet).bang_chung_ds, ["van_ban"], "việc cũ = mảng một phần tử");
  let luot = await batDau(tokCon, viet);
  assert.equal((await k(tokCon, `luot/${luot}/nop`, {})).body.error, "thieu_chu", "lỗi như trước");
  assert.equal((await k(tokCon, `luot/${luot}/nop`, { cach: "anh", anh: [anhGia("nk")] })).body.error, "cach_khong_duoc");
  assert.equal((await k(tokCon, `luot/${luot}/nop`, { ghiChu: "Hôm nay con đi học" })).body.trang_thai, "cho_duyet");

  const video = await viecCu(fam, "Nhảy dây", "video");
  assert.deepEqual((await k(tokCon, "nhiem-vu?tuCham=1")).body.ds.find((x: any) => x.id === video).bang_chung_ds, ["anh"], "Con mở màn chụp ảnh");
  luot = await batDau(tokCon, video);
  assert.equal((await k(tokCon, `luot/${luot}/nop`, {})).body.error, "thieu_anh");
  assert.equal((await k(tokCon, `luot/${luot}/nop`, { cach: "video", anh: [anhGia("day-1")] })).body.trang_thai, "cho_duyet", "app cũ gửi cách video ⇒ ảnh");
  await nv.duyet(fam, luot, bm);
  assert.equal((await one<{ trang_thai: string }>(`select trang_thai from submissions where id = $1`, [luot]))!.trang_thai, "duoc_duyet");
  const luot2 = await batDau(tokCon, video);
  assert.equal((await k(tokCon, `luot/${luot2}/nop`, { anh: [anhGia("day-2")] })).body.trang_thai, "cho_duyet", "khay gửi ảnh không kèm cách");

  // migration: việc loại video ⇒ anh (khay Mac đọc thẳng cột bang_chung); chạy lại không đổi gì
  const { SCHEMA_APP_WEB } = await import("./schema.ts");
  const doi = SCHEMA_APP_WEB.find((x) => x.includes("bang_chung = 'video'"))!;
  for (let lan = 0; lan < 2; lan++) await q(doi);
  assert.deepEqual(await cot(video), { bang_chung: "anh", bang_chung_ds: null });
  assert.deepEqual(await cot(viet), { bang_chung: "van_ban", bang_chung_ds: null }, "việc loại khác giữ nguyên");
});

test("Sửa việc: gửi mảng thay mảng; app cũ gửi một bang_chung thay cả mảng; «Áp cho» / chép thiết lập mang theo mảng", async () => {
  const { fam, con, tokBm } = await nha();
  const con2 = await g.taoCon(fam, { ten: "Bảo Minh" });
  const id = (await m(tokBm, "nhiem-vu", { ten: "Tưới cây", diem: 5, bang_chung_ds: ["anh", "ghi_am"], giao_cho: [con] })).body.ids[0];

  assert.equal((await m(tokBm, `nhiem-vu/${id}`, { diem: 6 })).status, 200);
  assert.deepEqual(await cot(id), { bang_chung: "anh", bang_chung_ds: ["anh", "ghi_am"] }, "sửa trường khác giữ nguyên mảng");
  await m(tokBm, `nhiem-vu/${id}`, { bang_chung: "xong" });
  assert.deepEqual(await cot(id), { bang_chung: "xong", bang_chung_ds: null }, "app cũ gửi một cách ⇒ thay cả mảng");

  const r = await m(tokBm, `nhiem-vu/${id}/luu`, { sua: { bang_chung: "van_ban", bang_chung_ds: ["van_ban", "anh"] }, apCho: [con, con2] });
  assert.deepEqual([r.status, r.body.taoMoi], [200, 1]);
  assert.deepEqual(await cot(id), { bang_chung: "anh", bang_chung_ds: ["anh", "van_ban"] });
  const banSao = (await one<{ id: string }>(`select id from tasks where family_id = $1 and giao_cho = $2 and ten = 'Tưới cây'`, [fam, con2]))!.id;
  assert.deepEqual(await cot(banSao), { bang_chung: "anh", bang_chung_ds: ["anh", "van_ban"] }, "bản sao cho con mới chọn mang theo mảng");
  assert.ok(await one(`select 1 from events where loai = 'sua_nhiem_vu' and chi_tiet->>'ten' = 'Tưới cây'`), "đổi cách nộp ghi nhật ký sửa việc");

  const con3 = await g.taoCon(fam, { ten: "Bảo Ngọc" });
  assert.equal((await m(tokBm, `con/${con3}/chep-tu`, { tu: con })).status, 200);
  const chep = (await one<{ id: string }>(`select id from tasks where family_id = $1 and giao_cho = $2 and ten = 'Tưới cây' and bat`, [fam, con3]))!.id;
  assert.deepEqual(await cot(chep), { bang_chung: "anh", bang_chung_ds: ["anh", "van_ban"] }, "chép thiết lập mang theo mảng");
});
