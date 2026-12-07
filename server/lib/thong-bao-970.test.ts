// #970: công tắc riêng «Con xin vay sao» (yeu_cau) và «Con xin thêm app / web» (xin_app); giờ yên lặng đổi được giờ bắt đầu / kết thúc,
// máy chủ lưu và áp vào cờ imLang / day của dòng thông báo. Mốc giờ truyền vào (không dùng đồng hồ thật để quyết định).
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
  const luc = new Date("2026-12-04T05:00:00Z");
  assert.equal(tb.quyetDinhDay("thong_tin", "xin_app", luc, cd, "Asia/Ho_Chi_Minh").day, false);
  // Ba bật lại riêng «xin thêm app / web» (app mới) ⇒ giữ đúng như vậy
  assert.deepEqual((await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["yeu_cau"], daTach: true, tachMoTep: true } })).body.tat, ["yeu_cau"]);
  assert.deepEqual((await m("thong-bao/cai-dat", { tok: me.tok })).body, { yenLang: { bat: false, tu: "22:00", den: "06:30" }, tat: ["yeu_cau"] });
  assert.equal(tb.quyetDinhDay("thong_tin", "xin_app", luc, await tb.caiDatTb(me.id), "Asia/Ho_Chi_Minh").day, true);
  assert.deepEqual(tb.tachXinApp(["yeu_cau", "la"], false), ["yeu_cau", "xin_app"]);
});

test("#970: app cũ (một công tắc gộp) bật lại «Con xin vay sao» ⇒ cả xin vay lẫn xin app / web cùng bật lại, không tắt ngầm xin_app", async () => {
  const me = await dangKy("Mẹ App Cũ");
  await q(`insert into ba_me_tb(parent_id, yen_lang, tat) values ($1, '{"bat":false,"tu":"22:00","den":"06:30"}'::jsonb, '["yeu_cau"]'::jsonb)
           on conflict (parent_id) do update set yen_lang = excluded.yen_lang, tat = excluded.tat`, [me.id]);
  const doc = (await m("thong-bao/cai-dat", { tok: me.tok })).body;
  await m("thong-bao/cai-dat", { tok: me.tok, body: { yenLang: doc.yenLang, tat: doc.tat.filter((x: string) => x !== "yeu_cau") } });   // app cũ chỉ biết `tat`
  const cd = await tb.caiDatTb(me.id), luc = new Date("2026-12-04T05:00:00Z");
  assert.deepEqual(cd.tatHieuLuc, []);
  assert.equal(tb.quyetDinhDay("thong_tin", "xin_app", luc, cd, "Asia/Ho_Chi_Minh").day, true);
  assert.equal(tb.quyetDinhDay("thong_tin", "yeu_cau", luc, cd, "Asia/Ho_Chi_Minh").day, true);
  // app cũ lưu cài đặt KHÁC khi công tắc gộp đang tắt ⇒ xin_app vẫn tắt (không bật ngầm); app cũ bật gộp ⇒ cả hai bật
  const tatCu = (await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["yeu_cau", "qua"] } })).body.tat;
  assert.deepEqual([...tatCu].sort(), ["qua", "xin_app", "yeu_cau"]);
  await m("thong-bao/cai-dat", { tok: me.tok, body: { yenLang: { bat: true } } });
  assert.equal(tb.quyetDinhDay("thong_tin", "xin_app", luc, await tb.caiDatTb(me.id), "Asia/Ho_Chi_Minh").day, false);
  await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["qua", "xin_app"] } });                     // app cũ gửi lại cả nhóm lạ nó nhận được
  assert.deepEqual((await tb.caiDatTb(me.id)).tatHieuLuc, ["qua"]);
  assert.deepEqual(tb.tachXinApp(["yeu_cau"], true), ["yeu_cau"]);
});

test("#970: giờ yên lặng đổi giờ bắt đầu / kết thúc ⇒ máy chủ lưu và áp (imLang, không đẩy) theo khung mới", async () => {
  const me = await dangKy("Mẹ Yên Mới");
  const doi = (yenLang: Record<string, unknown>) => m("thong-bao/cai-dat", { tok: me.tok, body: { yenLang } });
  assert.deepEqual((await doi({ bat: true, tu: "21:15" })).body.yenLang, { bat: true, tu: "21:15", den: "06:30" });
  assert.deepEqual((await doi({ den: "07:45" })).body.yenLang, { bat: true, tu: "21:15", den: "07:45" });
  assert.deepEqual((await m("thong-bao/cai-dat", { tok: me.tok })).body.yenLang, { bat: true, tu: "21:15", den: "07:45" });
  assert.equal((await doi({ tu: "07:45" })).body.error, "gio_sai");                    // bắt đầu = kết thúc
  assert.equal((await doi({ den: "7:5" })).body.error, "gio_sai");
  // 21:30 giờ VN (trong khung mới, ngoài khung cũ 22:00) ⇒ im lặng; 07:30 (trong) ⇒ im lặng; 08:00 ⇒ đẩy
  const sk = async (luc: Date) => {
    await suKien(me.fam, "gui_yeu_cau", { loai: "vay_sao", so_sao: 5 }, luc);
    return (await tb.dsThongBao({ id: me.id, family_id: me.fam } as never, new Date(luc.getTime() + 60_000))).ds[0];
  };
  assert.deepEqual(await sk(new Date("2026-12-03T14:30:00Z")).then((x) => [x.imLang, x.day]), [true, false]);
  assert.deepEqual(await sk(new Date("2026-12-04T00:30:00Z")).then((x) => [x.imLang, x.day]), [true, false]);
  assert.deepEqual(await sk(new Date("2026-12-04T01:00:00Z")).then((x) => [x.imLang, x.day]), [false, true]);
});
