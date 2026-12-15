// #1281: đã đọc / chưa đọc TỪNG thông báo, lưu theo tài khoản Ba Mẹ (hai Ba Mẹ một nhà có trạng thái riêng). Mở màn (GET thong-bao) không đánh dấu gì;
// POST thong-bao/doc {id} = đọc một dòng · {het: true} = «Đánh dấu đã đọc hết». `soChuaDoc` (chuông + chấm tab Hôm nay) chỉ đếm dòng chưa đọc HIỆN trên màn:
// mục «Cần Ba Mẹ để ý» chưa đọc + dòng «Để biết» chưa đọc không trùng mục cần để ý (`gom`).
// Phần thuần truyền mốc giờ cố định; phần qua API dùng sự kiện vừa ghi (như thanh-vien.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { q, one } = await import("./db.ts");
const tb = await import("./thong-bao.ts");
const { ghiSuKien, canhBao } = await import("./nhat-ky.ts");

let soIp = 0, soDt = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}) => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.12.81.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("?")[0].split("/"));
  return { status: r.status, body: await r.json() as any };
};
const sdt = () => `0913${String(++soDt).padStart(6, "0")}`;
async function dangKy(ten: string) {
  const so = sdt();
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}
async function vaoBangLoiMoi(ma: string, ten: string) {
  const so = sdt();
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("moi/dang-ky", { body: { ma, dinhDanh: so, otp: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}
const soChuaDoc = async (tok: string) => (await m("thong-bao", { tok })).body.soChuaDoc as number;
const cho = () => new Promise((r) => setTimeout(r, 15));

// ---------------------------------------------------------------- thuần (mốc giờ cố định)

test("daDocTb: đọc hết theo mốc · đọc từng id theo lúc bấm (có cái mới cùng id ⇒ chưa đọc lại) · chua_bao_ve chỉ theo id", () => {
  const t0 = Date.parse("2026-12-10T03:00:00Z");
  const dd = { docDen: t0, theoId: new Map([["e:1", t0 + 60_000], ["app_moi:m1", t0 + 60_000], ["chua_bao_ve:m2", t0 - 86_400_000]]) };
  const iso = (ms: number) => new Date(ms).toISOString();
  assert.equal(tb.daDocTb({ id: "e:9", luc: iso(t0 - 1000) }, dd), true, "cũ hơn mốc đọc hết ⇒ đã đọc");
  assert.equal(tb.daDocTb({ id: "e:9", luc: iso(t0 + 1000) }, dd), false, "mới hơn mốc, chưa bấm ⇒ chưa đọc");
  assert.equal(tb.daDocTb({ id: "e:1", luc: iso(t0 + 30_000) }, dd), true, "bấm đọc sau lúc của dòng ⇒ đã đọc");
  assert.equal(tb.daDocTb({ id: "app_moi:m1", luc: iso(t0 + 120_000) }, dd), false, "cùng id nhưng có cái mới sau lúc bấm ⇒ chưa đọc lại");
  assert.equal(tb.daDocTb({ id: "chua_bao_ve:m2", luc: iso(t0 + 999_000) }, dd), true, "chua_bao_ve: lúc = lần đồng bộ cuối, chỉ xét id");
  assert.equal(tb.daDocTb({ id: "chua_bao_ve:m3", luc: iso(t0 - 999_000) }, dd), false, "chua_bao_ve chưa bấm ⇒ chưa đọc dù cũ hơn mốc");
  assert.equal(tb.daDocTb({ id: "e:9", luc: iso(t0) }, { docDen: 0, theoId: new Map() }), false, "chưa đọc gì ⇒ chưa đọc");
});

test("daGomVaoCanDeY: dòng chưa đọc trùng mục cần để ý (cùng loại, cùng bé / cùng máy) ⇒ gom; dòng đã đọc / khác bé ⇒ không", () => {
  const can = [{ id: "con_xin:y1", loai: "con_xin", con: "c1", tieu: "Xin mở youtube.com" }, { id: "mat_mang:m1", loai: "mat_mang", con: null, may: "m1", tieu: "Laptop mất mạng" },
    { id: "qua:p1", loai: "qua", con: "c2", tieu: "Bill đổi «Đi ăn kem»" }, { id: "a:cb1", loai: "canh_bao", con: "c4", tieu: "Cảnh báo: đổi giờ" }];
  const dong = (nhom: string, o: Partial<{ id: string; moi: boolean; con: string | null; may: string | null; den: string; tieu: string }> = {}) =>
    ({ id: "e:z", nhom, moi: true, con: "c1", may: null, den: "/cho-duyet", tieu: "x", ...o });
  assert.equal(tb.daGomVaoCanDeY(dong("canh_bao", { id: "a:cb1", con: "c4", moi: false }), can), true, "cùng cảnh báo (cùng id) ⇒ luôn một dòng, kể cả đã đọc");
  assert.equal(tb.daGomVaoCanDeY(dong("xin_app"), can), true);
  assert.equal(tb.daGomVaoCanDeY(dong("xin_app", { moi: false }), can), false, "đã đọc ⇒ vẫn ở «Để biết»");
  assert.equal(tb.daGomVaoCanDeY(dong("yeu_cau", { con: "c3" }), can), false, "bé khác");
  assert.equal(tb.daGomVaoCanDeY(dong("mat_mang", { con: null, may: "m1" }), can), true, "mất mạng theo máy");
  assert.equal(tb.daGomVaoCanDeY(dong("mat_mang", { con: null, may: "m2" }), can), false);
  assert.equal(tb.daGomVaoCanDeY(dong("qua", { con: "c2", den: "/diem-qua", tieu: "Bill đổi «Đi ăn kem»" }), can), true, "quà chờ trao cùng tiêu đề");
  assert.equal(tb.daGomVaoCanDeY(dong("qua", { con: "c2", den: "/quy", tieu: "Bill đổi «Đi ăn kem»" }), can), false, "nạp quỹ / phiếu quà không gom");
  assert.equal(tb.daGomVaoCanDeY(dong("ba_me_khac"), can), false);
});

test("idGomVao: bấm đọc mục cần để ý ⇒ kèm dòng thời gian chưa đọc gom vào đúng mục đó (xử lý xong không hiện lại thành chưa đọc)", () => {
  const can = [{ id: "mat_mang:m1", loai: "mat_mang", con: null, may: "m1", tieu: "Laptop mất mạng" }, { id: "con_xin:y1", loai: "con_xin", con: "c1", tieu: "Xin mở youtube.com" }];
  const dong = (id: string, nhom: string, o: Partial<{ moi: boolean; con: string | null; may: string | null }> = {}) =>
    ({ id, nhom, moi: true, con: null, may: null, den: "/", tieu: "x", ...o });
  const ds = [dong("a:1", "mat_mang", { may: "m1" }), dong("a:2", "mat_mang", { may: "m2" }), dong("a:3", "mat_mang", { may: "m1", moi: false }),
    dong("e:4", "xin_app", { con: "c1" }), dong("e:5", "ba_me_khac", { con: "c1" })];
  assert.deepEqual(tb.idGomVao("mat_mang:m1", can, ds), ["a:1"], "chỉ dòng chưa đọc, đúng máy");
  assert.deepEqual(tb.idGomVao("con_xin:y1", can, ds), ["e:4"]);
  assert.deepEqual(tb.idGomVao("e:5", can, ds), [], "không phải mục cần để ý ⇒ không kèm");
});

test("lưu đã đọc: đọc hết ghi cả id (mục chỉ xét theo id thành đã đọc) · dòng quá 30 ngày được dọn", async () => {
  const tok = await dangKy("Mẹ Dọn");
  const id = (await m("toi", { tok })).body.baMe.id as string;
  const t0 = new Date("2026-12-01T03:00:00Z");
  await tb.danhDauDocHet(id, ["chua_bao_ve:m7", "a:x1"], t0);
  let dd = await tb.docDaDoc(id);
  assert.equal(dd.docDen, t0.getTime());
  assert.equal(tb.daDocTb({ id: "chua_bao_ve:m7", luc: "2026-12-05T00:00:00.000Z" }, dd), true);
  await tb.danhDauDocMot(id, "e:moi", new Date(t0.getTime() + 31 * 86_400_000));
  dd = await tb.docDaDoc(id);
  assert.deepEqual([...dd.theoId.keys()], ["e:moi"], "dòng đọc từ 31 ngày trước đã dọn");
});

// ---------------------------------------------------------------- qua API

test("#1281 API: mở màn không đọc gì · bấm một dòng ⇒ số giảm đúng · «Đánh dấu đã đọc hết» ⇒ 0 · Ba Mẹ kia giữ số của mình · chấm tab = chuông", async () => {
  const me = await dangKy("Mẹ Đọc");
  const moi = (await m("thanh-vien/moi", { tok: me, body: { vai: "duyet" } })).body;
  const ba = await vaoBangLoiMoi(moi.ma, "Ba Đọc");
  const idMe = (await m("toi", { tok: me })).body.baMe.id as string;
  const fam = (await one<{ family_id: string }>(`select family_id from parents where id = $1`, [idMe]))!.family_id;
  const ken = (await m("con", { tok: me, body: { ten: "Ken" } })).body.id as string;
  for (const tok of [me, ba]) assert.equal((await m("thong-bao/doc", { tok, body: { het: true } })).status, 200);
  for (const tok of [me, ba]) assert.equal(await soChuaDoc(tok), 0, "đọc hết ⇒ 0");
  await cho();
  await ghiSuKien(fam, "nop_nhiem_vu", { ten: "Rửa chén", nghi_trung: false }, { con: ken });
  await ghiSuKien(fam, "huy_hieu", { ten: "Chăm chỉ" }, { con: ken });
  // cảnh báo phải là loại Ba Mẹ cần sửa: «lech_gio» thuộc LOAI_CHI_BIET (#657, chỉ để biết) nên không bao giờ lên «Cần Ba Mẹ để ý»
  await canhBao(fam, "may_thu_go", "nghiem_trong", "Có người thử gỡ AiiGrow trên Laptop của Ken", { con: ken });

  // cảnh báo có ở cả «Cần Ba Mẹ để ý» lẫn dòng thời gian ⇒ dòng thời gian gom, chỉ đếm một lần
  let r = (await m("thong-bao", { tok: me })).body;
  const nop = r.ds.find((x: any) => x.tieu === "Ken vừa nộp «Rửa chén»");
  const cb = r.canDeY.find((x: any) => x.loai === "canh_bao");
  assert.ok(nop && cb, JSON.stringify(r.ds.map((x: any) => x.tieu)));
  assert.equal(nop.daDoc, false);
  assert.equal(cb.daDoc, false);
  assert.equal(r.ds.find((x: any) => x.id === cb.id)?.gom, true, "dòng cảnh báo trong dòng thời gian trùng mục cần để ý ⇒ gom");
  assert.equal(r.soChuaDoc, 3, "nộp bài + huy hiệu + cảnh báo (một lần)");
  assert.equal(r.soChuaDoc, r.canDeY.filter((x: any) => !x.daDoc).length + r.ds.filter((x: any) => !x.gom && !x.daDoc).length);
  assert.equal(await soChuaDoc(me), 3, "mở màn lần nữa vẫn 3 — GET không đánh dấu đọc");
  const tab = (await m("can-de-y?tb=1", { tok: me })).body;
  assert.equal(tab.soChuaDoc, 3, "chấm tab Hôm nay = chuông");
  assert.equal((await m("can-de-y", { tok: me })).body.soChuaDoc, undefined, "không hỏi ?tb=1 ⇒ không tính thêm");

  // bấm từng dòng
  assert.equal((await m("thong-bao/doc", { tok: me, body: { id: nop.id } })).status, 200);
  r = (await m("thong-bao", { tok: me })).body;
  assert.equal(r.soChuaDoc, 2);
  assert.equal(r.ds.find((x: any) => x.id === nop.id).daDoc, true);
  assert.equal(r.ds.find((x: any) => x.id === nop.id).moi, false, "app đã phát đọc `moi`");
  await m("thong-bao/doc", { tok: me, body: { id: cb.id } });
  r = (await m("thong-bao", { tok: me })).body;
  assert.equal(r.soChuaDoc, 1);
  assert.equal(r.canDeY.find((x: any) => x.id === cb.id).daDoc, true);
  assert.equal(r.soChuong, r.canDeY.length, "soChuong giữ nghĩa cũ (số mục cần để ý) cho app đã phát");
  assert.equal(await soChuaDoc(ba), 3, "Ba Mẹ kia vẫn thấy số của mình");

  // mã sai
  for (const id of [123, "", "x".repeat(201)]) assert.equal((await m("thong-bao/doc", { tok: me, body: { id } })).status, 400, `id ${JSON.stringify(id).slice(0, 20)}`);

  // đọc hết
  await m("thong-bao/doc", { tok: me, body: { het: true } });
  assert.equal(await soChuaDoc(me), 0, "«Đánh dấu đã đọc hết» ⇒ 0");
  assert.equal((await m("can-de-y?tb=1", { tok: me })).body.soChuaDoc, 0);
  assert.equal(await soChuaDoc(ba), 3, "Ba vẫn 3");

  // có cái mới sau đó ⇒ lại chưa đọc
  await cho();
  await ghiSuKien(fam, "nop_nhiem_vu", { ten: "Lau sàn", nghi_trung: false }, { con: ken });
  assert.equal(await soChuaDoc(me), 1);

  // app đã phát: POST {} khi mở màn ⇒ vẫn là đọc hết
  await m("thong-bao/doc", { tok: ba, body: {} });
  assert.equal(await soChuaDoc(ba), 0);
});

test("#1281 xoá tài khoản (không phải chủ nhà) ⇒ xoá luôn dòng đã đọc", async () => {
  const me = await dangKy("Mẹ Xoá");
  const moi = (await m("thanh-vien/moi", { tok: me, body: { vai: "duyet" } })).body;
  const ba = await vaoBangLoiMoi(moi.ma, "Ba Xoá");
  const idBa = (await m("toi", { tok: ba })).body.baMe.id as string;
  await m("thong-bao/doc", { tok: ba, body: { id: "e:thu" } });
  assert.equal((await q(`select 1 from tb_da_doc where parent_id = $1`, [idBa])).length, 1);
  const x = await m("xoa-tai-khoan", { tok: ba, body: { matKhau: "matkhau123" } });
  assert.equal(x.status, 200, JSON.stringify(x.body));
  assert.equal((await q(`select 1 from tb_da_doc where parent_id = $1`, [idBa])).length, 0);
});
