// #970: công tắc riêng «Con xin vay sao» (yeu_cau) và «Con xin thêm app / web» (xin_app). Mốc giờ truyền vào (không dùng đồng hồ thật để quyết định).
// #1283: bỏ «Giờ yên lặng» — `yenLang` app cũ gửi bị bỏ qua; dòng thông báo không còn im lặng theo giờ (imLang luôn false).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { q, one } = await import("./db.ts");
const tb = await import("./thong-bao.ts");

let soIp = 0, soDt = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}) => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.9.70.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() as any };
};
async function dangKy(ten: string) {
  const so = `0955${String(++soDt).padStart(6, "0")}`;
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const id = (await m("toi", { tok: r.body.token })).body.baMe.id as string;
  const fam = (await one<{ family_id: string }>(`select family_id from parents where id = $1`, [id]))!.family_id;
  return { tok: r.body.token as string, id, fam };
}
let soSk = 0;
const suKien = (fam: string, loai: string, chi: Record<string, unknown>, luc: Date) =>
  q(`insert into events(id, family_id, loai, chi_tiet, created_at) values ($1, $2, $3, $4::text::jsonb, $5::timestamptz)`,
    [`sk970-${++soSk}`, fam, loai, JSON.stringify(chi), luc.toISOString()]);

test("#970: lời xin app / web thuộc nhóm xin_app, xin vay thuộc yeu_cau — tắt riêng từng công tắc", async () => {
  const me = await dangKy("Mẹ Tách");
  const now = new Date("2026-12-04T05:00:00Z");      // 12:00 giờ VN
  await suKien(me.fam, "gui_yeu_cau", { loai: "mo_web", gia_tri: "youtube.com" }, new Date(now.getTime() - 60_000));
  await suKien(me.fam, "gui_yeu_cau", { loai: "vay_sao", so_sao: 20 }, new Date(now.getTime() - 120_000));
  const ds = async () => (await tb.dsThongBao({ id: me.id, family_id: me.fam } as never, now)).ds;
  const web = (await ds()).find((x) => /xin mở youtube/.test(x.tieu))!, vay = (await ds()).find((x) => /xin vay 20 sao/.test(x.tieu))!;
  assert.equal(web.nhom, "xin_app");
  assert.equal(vay.nhom, "yeu_cau");
  assert.ok(web.day && vay.day);
  // tắt «Con xin thêm app / web» ⇒ chỉ lời xin web không đẩy; lời xin vay vẫn đẩy
  const r = await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["xin_app"], daTach: true } });
  assert.deepEqual(r.body.tat, ["xin_app"]);
  const sau = await ds();
  assert.equal(sau.find((x) => x.nhom === "xin_app")!.day, false);
  assert.equal(sau.find((x) => x.nhom === "yeu_cau")!.day, true);
  assert.deepEqual((await m("thong-bao", { tok: me.tok })).body.nhom.find((x: any) => x.ma === "xin_app"), { ma: "xin_app", ten: "Con xin thêm app / web" });
});

test("#970: tài khoản cũ đã tắt «Con xin vay sao» (công tắc gộp) ⇒ sau khi tách cũng tắt luôn «xin thêm app / web»; lưu lại rồi thì theo lựa chọn mới", async () => {
  const me = await dangKy("Ba Cũ");
  // bản ghi kiểu cũ: chưa có cờ tachXinApp
  await q(`insert into ba_me_tb(parent_id, yen_lang, tat) values ($1, '{"bat":false,"tu":"22:00","den":"06:30"}'::jsonb, '["yeu_cau"]'::jsonb)
           on conflict (parent_id) do update set yen_lang = excluded.yen_lang, tat = excluded.tat`, [me.id]);
  // `tat` giữ nguyên như đã lưu (app cũ), `tatHieuLuc` có thêm xin_app (app mới hiện theo) và áp khi quyết định đẩy
  assert.deepEqual((await m("thong-bao/cai-dat", { tok: me.tok })).body, { yenLang: { bat: false, tu: "22:00", den: "06:30" }, tat: ["yeu_cau"], tatHieuLuc: ["yeu_cau", "xin_app", "mo_tep"] });   // #1037: mo_tep cũng tách từ yeu_cau
  const cd = await tb.caiDatTb(me.id);
  assert.equal(tb.quyetDinhDay("thong_tin", "xin_app", cd), false);
  // Ba bật lại riêng «xin thêm app / web» (app mới) ⇒ giữ đúng như vậy
  assert.deepEqual((await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["yeu_cau"], daTach: true, tachMoTep: true } })).body.tat, ["yeu_cau"]);
  assert.deepEqual((await m("thong-bao/cai-dat", { tok: me.tok })).body, { yenLang: { bat: false, tu: "22:00", den: "06:30" }, tat: ["yeu_cau"] });
  assert.equal(tb.quyetDinhDay("thong_tin", "xin_app", await tb.caiDatTb(me.id)), true);
  assert.deepEqual(tb.tachXinApp(["yeu_cau", "la"], false), ["yeu_cau", "xin_app"]);
});

test("#970: app cũ (một công tắc gộp) bật lại «Con xin vay sao» ⇒ cả xin vay lẫn xin app / web cùng bật lại, không tắt ngầm xin_app", async () => {
  const me = await dangKy("Mẹ App Cũ");
  await q(`insert into ba_me_tb(parent_id, yen_lang, tat) values ($1, '{"bat":false,"tu":"22:00","den":"06:30"}'::jsonb, '["yeu_cau"]'::jsonb)
           on conflict (parent_id) do update set yen_lang = excluded.yen_lang, tat = excluded.tat`, [me.id]);
  const doc = (await m("thong-bao/cai-dat", { tok: me.tok })).body;
  await m("thong-bao/cai-dat", { tok: me.tok, body: { yenLang: doc.yenLang, tat: doc.tat.filter((x: string) => x !== "yeu_cau") } });   // app cũ chỉ biết `tat`
  const cd = await tb.caiDatTb(me.id);
  assert.deepEqual(cd.tatHieuLuc, []);
  assert.equal(tb.quyetDinhDay("thong_tin", "xin_app", cd), true);
  assert.equal(tb.quyetDinhDay("thong_tin", "yeu_cau", cd), true);
  // app cũ lưu cài đặt KHÁC khi công tắc gộp đang tắt ⇒ xin_app vẫn tắt (không bật ngầm); app cũ bật gộp ⇒ cả hai bật
  const tatCu = (await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["yeu_cau", "qua"] } })).body.tat;
  assert.deepEqual([...tatCu].sort(), ["qua", "xin_app", "yeu_cau"]);
  await m("thong-bao/cai-dat", { tok: me.tok, body: { yenLang: { bat: true } } });
  assert.equal(tb.quyetDinhDay("thong_tin", "xin_app", await tb.caiDatTb(me.id)), false);
  await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["qua", "xin_app"] } });                     // app cũ gửi lại cả nhóm lạ nó nhận được
  assert.deepEqual((await tb.caiDatTb(me.id)).tatHieuLuc, ["qua"]);
  assert.deepEqual(tb.tachXinApp(["yeu_cau"], true), ["yeu_cau"]);
});

test("#1283: bỏ giờ yên lặng — app cũ gửi yenLang (kể cả giờ sai) không lỗi, không lưu; thông báo lúc nửa đêm vẫn đẩy", async () => {
  const me = await dangKy("Mẹ Yên Mới");
  // bản ghi cũ đang bật giờ yên lặng 21:15 – 07:45 (cột yen_lang để nguyên, không migration)
  await q(`insert into ba_me_tb(parent_id, yen_lang, tat) values ($1, '{"bat":true,"tu":"21:15","den":"07:45","tachXinApp":true}'::jsonb, '[]'::jsonb)
           on conflict (parent_id) do update set yen_lang = excluded.yen_lang, tat = excluded.tat`, [me.id]);
  const md = { bat: false, tu: "22:00", den: "06:30" };
  assert.deepEqual((await m("thong-bao/cai-dat", { tok: me.tok })).body, { yenLang: md, tat: [] });
  for (const yenLang of [{ bat: true, tu: "21:15" }, { tu: "07:45", den: "07:45" }, { den: "7:5" }]) {
    const r = await m("thong-bao/cai-dat", { tok: me.tok, body: { yenLang } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body.yenLang, md);
  }
  const cd = await tb.caiDatTb(me.id);
  assert.equal(cd.daTach, true, "lưu lại vẫn giữ cờ tachXinApp trong cột yen_lang");
  assert.ok(!("yenLang" in cd));
  // 21:30, 23:30, 07:30 giờ VN (trong khung cũ) và 12:00 ⇒ đều đẩy, không im lặng
  const sk = async (luc: Date) => {
    await suKien(me.fam, "gui_yeu_cau", { loai: "vay_sao", so_sao: 5 }, luc);
    return (await tb.dsThongBao({ id: me.id, family_id: me.fam } as never, new Date(luc.getTime() + 60_000))).ds[0];
  };
  for (const luc of ["2026-12-03T14:30:00Z", "2026-12-03T16:30:00Z", "2026-12-04T00:30:00Z", "2026-12-04T05:00:00Z"])
    assert.deepEqual(await sk(new Date(luc)).then((x) => [x.imLang, x.day]), [false, true], luc);
  assert.deepEqual((await m("thong-bao", { tok: me.tok })).body.caiDat.yenLang, md);
});
