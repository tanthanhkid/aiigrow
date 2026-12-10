// Thiết kế 14/11 (docs/KE-HOACH-KHOP-THIET-KE-1411.md · bm-viec-duyet): «Giao việc» từ danh mục Học · Vận động · Giúp Ba Mẹ.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const g = await import("./gia-dinh.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");
const { DANH_MUC_VIEC, VIEC_DM, TEN_AIIROB } = await import("./danh-muc-viec.ts");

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
  const a = await g.taoCon(fam, { ten: "Bảo Anh" });
  const b = await g.taoCon(fam, { ten: "Bảo Minh" });
  return { fam, a, b, tok: await taoPhien(bm) };
}

test("danh mục: 3 mục, Giúp Ba Mẹ 100 việc / 10 chủ đề, mã không trùng", () => {
  assert.deepEqual(DANH_MUC_VIEC.map((x) => x.ma), ["hoc", "van_dong", "giup_ba_me"]);
  const gbm = DANH_MUC_VIEC[2];
  assert.equal(gbm.chuDe.length, 10);
  assert.equal(gbm.chuDe.reduce((n, c) => n + c.viec.length, 0), 100);
  assert.equal(new Set(VIEC_DM.map((v) => v.ma)).size, VIEC_DM.length);
  assert.ok(VIEC_DM.every((v) => v.ten.length <= 90 && v.sao > 0));
});

test("GET nhiem-vu/danh-muc ⇒ daCo theo con; POST thêm việc, bỏ qua việc đã có", async () => {
  const { a, b, tok } = await nha();
  const r0 = await m(tok, `nhiem-vu/danh-muc?con=${a}`);
  assert.equal(r0.status, 200);
  assert.equal(r0.body.muc.length, 3);
  const hoc = r0.body.muc[0].chuDe.flatMap((c: any) => c.viec);
  const doc = hoc.find((v: any) => v.bangChung === "ghi_am");
  const rob = hoc.find((v: any) => v.ten === TEN_AIIROB);
  assert.ok(doc && rob && rob.bangChung === "tu_dong");

  const r1 = await m(tok, "nhiem-vu/danh-muc", { con: a, viec: [doc.ma, rob.ma, doc.ma] });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.taoMoi, 2);

  const ds = (await m(tok, "nhiem-vu")).body.ds as any[];
  const vDoc = ds.find((x) => x.ten === doc.ten);
  assert.equal(vDoc.giao_cho, a);
  assert.equal(vDoc.bang_chung, "ghi_am");
  assert.equal(vDoc.bo, "hoc");
  assert.equal(ds.find((x) => x.ten === TEN_AIIROB).giao_cho, null);   // AiiRob tự chấm: cả nhà

  const r2 = await m(tok, `nhiem-vu/danh-muc?con=${a}`);
  const hoc2 = r2.body.muc[0].chuDe.flatMap((c: any) => c.viec);
  assert.equal(hoc2.find((v: any) => v.ma === doc.ma).daCo, true);
  const rb = await m(tok, `nhiem-vu/danh-muc?con=${b}`);
  const hocB = rb.body.muc[0].chuDe.flatMap((c: any) => c.viec);
  assert.equal(hocB.find((v: any) => v.ma === doc.ma).daCo, false);   // Bảo Minh chưa có
  assert.equal(hocB.find((v: any) => v.ma === rob.ma).daCo, true);    // việc AiiRob cả nhà

  const r3 = await m(tok, "nhiem-vu/danh-muc", { con: a, viec: [doc.ma] });
  assert.deepEqual([r3.body.taoMoi, r3.body.boQua], [0, 1]);
});

test("#1151 GET nhiem-vu/danh-muc?khac=1 ⇒ mục thứ tư «Khác» = việc Ba Mẹ tự thêm ngoài 3 mục; POST nv:<id> chép sang con", async () => {
  const { a, b, tok } = await nha();
  // không gửi khac ⇒ vẫn 3 mục (app bản cũ)
  assert.equal((await m(tok, `nhiem-vu/danh-muc?con=${a}`)).body.muc.length, 3);
  const tao = async (x: Record<string, unknown>) => (await m(tok, "nhiem-vu", { diem: 12, bang_chung: "anh", giao_cho: [a], ...x })).body;
  await tao({ ten: "Tưới cây ngoài ban công", nhom: "khac", bo: null, hinh: "cay" });   // không chọn mục
  await tao({ ten: "Tập đàn 15 phút", nhom: "khac", bo: "khac:Năng khiếu" });            // chọn «Khác»
  await tao({ ten: "Đọc truyện tranh", nhom: "hoc_tap", bo: "hoc" });                     // mục Học ⇒ không vào «Khác»
  await tao({ ten: "Lau bàn học", nhom: "viec_nha", bo: null });                          // nhóm suy ra Giúp Ba Mẹ
  await tao({ ten: "Đi dã ngoại", nhom: "khac", bo: null, han: new Date(Date.UTC(2020, 0, 1)).toISOString() });   // đã quá hạn ⇒ không vào «Khác»
  const r = await m(tok, `nhiem-vu/danh-muc?con=${b}&khac=1`);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.muc.map((x: any) => x.ma), ["hoc", "van_dong", "giup_ba_me", "khac"]);
  const khac = r.body.muc[3];
  assert.equal(khac.ten, "Khác");
  const viec = khac.chuDe.flatMap((c: any) => c.viec);
  assert.deepEqual(viec.map((v: any) => v.ten).sort(), ["Tưới cây ngoài ban công", "Tập đàn 15 phút"].sort());
  assert.equal(khac.soViec, 2);
  const tuoi = viec.find((v: any) => v.ten === "Tưới cây ngoài ban công");
  assert.deepEqual([tuoi.sao, tuoi.hinh, tuoi.daCo], [12, "cay", false]);   // Bảo Minh chưa có
  assert.ok(tuoi.ma.startsWith("nv:"));
  // với Bảo Anh (con của việc gốc) ⇒ «Đã có»
  const ra = await m(tok, `nhiem-vu/danh-muc?con=${a}&khac=1`);
  assert.ok(ra.body.muc[3].chuDe[0].viec.every((v: any) => v.daCo));

  // giao cho Bảo Minh: chép đủ cột, giao_cho = Bảo Minh; gửi lại ⇒ bỏ qua; mã việc của Bảo Anh chọn cho chính Bảo Anh ⇒ bỏ qua
  const p1 = await m(tok, "nhiem-vu/danh-muc", { con: b, viec: [tuoi.ma, VIEC_DM[0].ma] });
  assert.equal(p1.status, 200);
  assert.deepEqual([p1.body.taoMoi, p1.body.boQua], [2, 0]);
  const ds = (await m(tok, "nhiem-vu")).body.ds as any[];
  const banSao = ds.find((x) => x.ten === "Tưới cây ngoài ban công" && x.giao_cho === b);
  assert.ok(banSao);
  assert.deepEqual([banSao.diem, banSao.hinh, banSao.bang_chung, banSao.nhom, banSao.bo], [12, "cay", "anh", "khac", null]);
  assert.equal(ds.filter((x) => x.ten === "Tưới cây ngoài ban công").length, 2);
  const p2 = await m(tok, "nhiem-vu/danh-muc", { con: b, viec: [tuoi.ma] });
  assert.deepEqual([p2.body.taoMoi, p2.body.boQua], [0, 1]);
  const p3 = await m(tok, "nhiem-vu/danh-muc", { con: a, viec: [tuoi.ma] });
  assert.deepEqual([p3.body.taoMoi, p3.body.boQua], [0, 1]);
  const rb2 = await m(tok, `nhiem-vu/danh-muc?con=${b}&khac=1`);
  assert.equal(rb2.body.muc[3].chuDe[0].viec.find((v: any) => v.ten === "Tưới cây ngoài ban công").daCo, true);
  assert.equal(rb2.body.muc[3].soViec, 2, "hai bản cùng tên vẫn một dòng");
});

test("#1151 POST nhiem-vu/danh-muc nv:<id>: việc nhà khác / việc mục Học / id lạ ⇒ viec_sai", async () => {
  const { a, tok } = await nha();
  const khac = await nha();
  const idKhac = (await m(khac.tok, "nhiem-vu", { ten: "Tưới cây", diem: 5, nhom: "khac", giao_cho: [khac.a] })).body.ids[0];
  const idHoc = (await m(tok, "nhiem-vu", { ten: "Đọc truyện tranh", diem: 5, nhom: "hoc_tap", bo: "hoc", giao_cho: [a] })).body.ids[0];
  const idQuaHan = (await m(tok, "nhiem-vu", { ten: "Đi dã ngoại", diem: 5, nhom: "khac", han: new Date(Date.UTC(2020, 0, 1)).toISOString(), giao_cho: [a] })).body.ids[0];
  for (const ma of [`nv:${idKhac}`, `nv:${idHoc}`, "nv:khong-co", `nv:${idQuaHan}`]) {
    const r = await m(tok, "nhiem-vu/danh-muc", { con: a, viec: [ma] });
    assert.equal(r.status, 400, ma);
  }
});

test("#1167: việc giao từ kho «Một ngày của con» (tên mới) ⇒ danh mục Giao việc vẫn báo «Đã có»", async () => {
  const { a, b, tok } = await nha();
  const r = await m(tok, "nhiem-vu/kho", { con: a, chon: ["hoc_6", "van_dong_3"] });
  assert.equal(r.status, 200);
  const viec = (await m(tok, `nhiem-vu/danh-muc?con=${a}`)).body.muc.flatMap((x: any) => x.chuDe.flatMap((c: any) => c.viec));
  const bt = viec.find((v: any) => v.ma === "hoc:6"), td = viec.find((v: any) => v.ma === "van_dong:3");
  assert.equal(bt.ten, "Làm xong bài tập về nhà");   // tên danh mục khác tên kho («Làm bài tập về nhà»)
  assert.deepEqual([bt.daCo, td.daCo], [true, true]);
  const viecB = (await m(tok, `nhiem-vu/danh-muc?con=${b}`)).body.muc.flatMap((x: any) => x.chuDe.flatMap((c: any) => c.viec));
  assert.equal(viecB.find((v: any) => v.ma === "hoc:6").daCo, false);
  const r2 = await m(tok, "nhiem-vu/danh-muc", { con: a, viec: ["hoc:6"] });
  assert.deepEqual([r2.body.taoMoi, r2.body.boQua], [0, 1]);
});

test("POST nhiem-vu/danh-muc: thiếu con / chưa chọn / mã sai / con nhà khác ⇒ lỗi", async () => {
  const { a, tok } = await nha();
  const khac = await nha();
  assert.equal((await m(tok, "nhiem-vu/danh-muc", { viec: ["x"] })).status, 400);
  assert.equal((await m(tok, "nhiem-vu/danh-muc", { con: a, viec: [] })).status, 400);
  assert.equal((await m(tok, "nhiem-vu/danh-muc", { con: a, viec: ["khong:1"] })).status, 400);
  assert.equal((await m(tok, "nhiem-vu/danh-muc", { con: khac.a, viec: [VIEC_DM[0].ma] })).status, 404);
});

// «Tài khoản của bạn» (bm-ca-nha/08–09): đổi tên hiển thị, đổi mật khẩu (giữ phiên đang dùng, đăng xuất máy khác)
test("POST toi/ten + doi-mat-khau", async () => {
  const { bm } = await taoNha();
  const tok = await taoPhien(bm), tok2 = await taoPhien(bm);
  const { bamMatKhau } = await import("./auth.ts");
  const { q } = await import("./db.ts");
  assert.equal((await m(tok, "toi/ten", { ten: "  " })).status, 400);
  assert.equal((await m(tok, "toi/ten", { ten: "Mẹ Lan" })).body.ten, "Mẹ Lan");
  assert.equal((await m(tok, "toi")).body.baMe.ten, "Mẹ Lan");
  const tv = (await m(tok, "thanh-vien")).body.ds[0];
  assert.ok(tv.vaoLuc, "thành viên có vaoLuc (Vào nhà từ …)");

  // chưa có mật khẩu (Google / Facebook) ⇒ 409
  assert.equal((await m(tok, "doi-mat-khau", { matKhau: "x", matKhauMoi: "12345678" })).body.error, "chua_co_mat_khau");
  await q(`update parents set pass_hash = $2 where id = $1`, [bm, await bamMatKhau("matkhau-cu")]);
  assert.equal((await m(tok, "doi-mat-khau", { matKhau: "matkhau-cu", matKhauMoi: "ngan" })).body.error, "mk_ngan");
  assert.equal((await m(tok, "doi-mat-khau", { matKhau: "sai-roi", matKhauMoi: "matkhau-moi" })).status, 401);
  const r = await m(tok, "doi-mat-khau", { matKhau: "matkhau-cu", matKhauMoi: "matkhau-moi" });
  assert.equal(r.status, 200);
  assert.equal((await m(tok, "toi")).status, 200, "phiên đang dùng còn");
  assert.equal((await m(tok2, "toi")).status, 401, "máy khác bị đăng xuất");
  const { dangNhap } = await import("./auth.ts");
  const dn = (await q<{ dinh_danh: string }>(`select dinh_danh from parents where id = $1`, [bm]))[0].dinh_danh;
  assert.equal(await dangNhap(dn, "matkhau-moi"), bm);
});

// Sửa việc «Áp cho» (review PR #243): một giao dịch; bản sao giữ bang_chung / tu_duyet gốc (việc AiiRob tự chấm vẫn tu_dong)
test("POST nhiem-vu/:id/luu — Áp cho chép đủ cột, giữ tự chấm; lỗi thì không để nửa chừng", async () => {
  const { a, b, tok } = await nha();
  const id = (await m(tok, "nhiem-vu", { ten: "Học 1 bài với AiiRob", diem: 20, bang_chung: "tu_dong", tu_duyet: true, giao_cho: a, gio_nhac: "19:00" })).body.id;
  const r = await m(tok, `nhiem-vu/${id}/luu`, { sua: { diem: 25 }, apCho: [a, b] });
  assert.deepEqual([r.status, r.body.taoMoi, r.body.tat], [200, 1, false]);
  const ds = (await m(tok, "nhiem-vu")).body.ds as any[];
  const banSao = ds.find((x) => x.giao_cho === b && x.ten === "Học 1 bài với AiiRob");
  assert.deepEqual([banSao.bang_chung, banSao.tu_duyet, banSao.diem, banSao.gio_nhac], ["tu_dong", true, 25, "19:00"]);
  // bỏ Bảo Anh ⇒ tắt việc gốc
  assert.equal((await m(tok, `nhiem-vu/${id}/luu`, { apCho: [b] })).body.tat, true);
  // id Con lạ ⇒ 404, và phần «sua» trong cùng lượt không được ghi
  const id2 = (await m(tok, "nhiem-vu", { ten: "Dọn phòng", diem: 10, giao_cho: a })).body.id;
  assert.equal((await m(tok, `nhiem-vu/${id2}/luu`, { sua: { diem: 30 }, apCho: ["khong-co"] })).status, 404);
  assert.equal(((await m(tok, "nhiem-vu")).body.ds as any[]).find((x) => x.id === id2).diem, 10, "rollback");
});
