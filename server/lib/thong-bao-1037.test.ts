// #1037: công tắc «Con xin mở tệp trên máy» (mo_tep) và «Máy mất mạng» (mat_mang) — lưu được qua API, máy chủ áp vào quyết định đẩy (`day`).
// Mốc giờ truyền vào (không dùng đồng hồ thật để quyết định).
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
    headers: { "content-type": "application/json", "x-real-ip": `10.9.37.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() as any };
};
async function dangKy(ten: string) {
  const so = `0937${String(++soDt).padStart(6, "0")}`;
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
    [`sk1037-${++soSk}`, fam, loai, JSON.stringify(chi), luc.toISOString()]);

const canhBao = (fam: string, id: string, loai: string, muc: string, luc: Date, may: string | null = null) =>
  q(`insert into alerts(id, family_id, device_id, loai, muc, noi_dung, created_at) values ($1, $2, $3, $4, $5, $6, $7::timestamptz)`,
    [id, fam, may, loai, muc, `Máy ${id} đã 30 phút không gửi nhịp`, luc.toISOString()]);

test("#1037: lời xin mở tệp thuộc nhóm mo_tep, cảnh báo máy mất mạng thuộc nhóm mat_mang — mặc định bật, tắt riêng từng công tắc", async () => {
  const me = await dangKy("Mẹ Tệp");
  const now = new Date("2026-12-07T05:00:00Z");      // 12:00 giờ VN
  await suKien(me.fam, "gui_yeu_cau", { loai: "mo_tep", gia_tri: "bai-tap.docx" }, new Date(now.getTime() - 60_000));
  await suKien(me.fam, "gui_yeu_cau", { loai: "vay_sao", so_sao: 10 }, new Date(now.getTime() - 120_000));
  await canhBao(me.fam, `a1037-${me.id}`, "may_ngoai_vong", "nghiem_trong", new Date(now.getTime() - 180_000), `m1037-${me.id}`);
  await canhBao(me.fam, `b1037-${me.id}`, "may_thu_go", "nghiem_trong", new Date(now.getTime() - 240_000));
  const ds = async () => (await tb.dsThongBao({ id: me.id, family_id: me.fam } as never, now)).ds;
  const truoc = await ds();
  const tep = truoc.find((x) => /xin mở tệp bai-tap/.test(x.tieu))!, mm = truoc.find((x) => x.id === `a:a1037-${me.id}`)!;
  assert.equal(tep.nhom, "mo_tep");
  assert.equal(mm.nhom, "mat_mang");
  assert.equal(mm.may, `m1037-${me.id}`, "dòng mất mạng mang id máy để app gom theo máy");
  assert.equal(truoc.find((x) => x.id === `a:b1037-${me.id}`)!.nhom, "canh_bao");
  assert.ok(tep.day && mm.day, "mặc định hai nhóm mới đều đẩy");
  // tắt hai công tắc mới ⇒ lưu được, đọc lại đúng; lời xin tệp và cảnh báo mất mạng (kể cả mức nghiêm trọng) không đẩy; nhóm khác vẫn đẩy
  const r = await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["mo_tep", "mat_mang"], daTach: true, tachMoTep: true } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([...r.body.tat].sort(), ["mat_mang", "mo_tep"]);
  assert.deepEqual([...(await m("thong-bao/cai-dat", { tok: me.tok })).body.tat].sort(), ["mat_mang", "mo_tep"]);
  const sau = await ds();
  assert.equal(sau.find((x) => x.nhom === "mo_tep")!.day, false);
  assert.equal(sau.find((x) => x.nhom === "mat_mang")!.day, false);
  assert.equal(sau.find((x) => x.nhom === "yeu_cau")!.day, true);
  assert.equal(sau.find((x) => x.id === `a:b1037-${me.id}`)!.day, true, "cảnh báo nghiêm trọng khác vẫn đẩy");
  assert.ok(sau.some((x) => x.nhom === "mat_mang"), "tắt chỉ không đẩy, dòng vẫn ở Thông báo");
  // app cũ (không có hai công tắc) lưu cài đặt khác, gửi lại nguyên `tat` đã nhận ⇒ không bật ngầm hai nhóm mới
  await m("thong-bao/cai-dat", { tok: me.tok, body: { yenLang: { bat: true }, tat: r.body.tat } });
  assert.deepEqual([...(await tb.caiDatTb(me.id)).tat].sort(), ["mat_mang", "mo_tep"]);
  const nhom = (await m("thong-bao", { tok: me.tok })).body.nhom;
  assert.deepEqual(nhom.find((x: any) => x.ma === "mo_tep"), { ma: "mo_tep", ten: "Con xin mở tệp trên máy" });
  assert.deepEqual(nhom.find((x: any) => x.ma === "mat_mang"), { ma: "mat_mang", ten: "Máy mất mạng" });
});

test("#1037: tài khoản cũ đã tắt «Con xin vay sao» (lời xin tệp từng nằm trong nhóm này) ⇒ lời xin tệp cũng không đẩy; app mới lưu lại thì theo lựa chọn mới", async () => {
  const me = await dangKy("Ba Tệp Cũ");
  await q(`insert into ba_me_tb(parent_id, yen_lang, tat) values ($1, '{"bat":false,"tu":"22:00","den":"06:30","tachXinApp":true}'::jsonb, '["yeu_cau"]'::jsonb)
           on conflict (parent_id) do update set yen_lang = excluded.yen_lang, tat = excluded.tat`, [me.id]);
  const luc = new Date("2026-12-07T05:00:00Z");
  assert.deepEqual((await m("thong-bao/cai-dat", { tok: me.tok })).body.tatHieuLuc, ["yeu_cau", "mo_tep"]);
  assert.equal(tb.quyetDinhDay("thong_tin", "mo_tep", luc, await tb.caiDatTb(me.id), "Asia/Ho_Chi_Minh").day, false);
  // app cũ (không biết mo_tep) lưu cài đặt khác ⇒ vẫn coi như tắt
  await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["yeu_cau"], daTach: true } });
  assert.equal(tb.quyetDinhDay("thong_tin", "mo_tep", luc, await tb.caiDatTb(me.id), "Asia/Ho_Chi_Minh").day, false);
  // app mới bật lại riêng «Con xin mở tệp trên máy» ⇒ đẩy
  await m("thong-bao/cai-dat", { tok: me.tok, body: { tat: ["yeu_cau"], daTach: true, tachMoTep: true } });
  assert.equal(tb.quyetDinhDay("thong_tin", "mo_tep", luc, await tb.caiDatTb(me.id), "Asia/Ho_Chi_Minh").day, true);
  assert.deepEqual(tb.tachMoTep(["yeu_cau"], false), ["yeu_cau", "mo_tep"]);
  assert.deepEqual(tb.tachMoTep(["yeu_cau"], true), ["yeu_cau"]);
});

test("#1037: quyetDinhDay — tắt mat_mang chặn cả mức nghiêm trọng; giờ yên lặng không chặn cảnh báo mất mạng nghiêm trọng khi nhóm bật", () => {
  const luc = new Date("2026-12-07T16:00:00Z");      // 23:00 giờ VN, trong giờ yên lặng
  const cd = (tat: string[]) => ({ yenLang: { bat: true, tu: "22:00", den: "06:30" }, tat: tat as never });
  assert.deepEqual(tb.quyetDinhDay("nghiem_trong", "mat_mang", luc, cd(["mat_mang"]), "Asia/Ho_Chi_Minh"), { day: false, imLang: false });
  assert.deepEqual(tb.quyetDinhDay("nghiem_trong", "mat_mang", luc, cd([]), "Asia/Ho_Chi_Minh"), { day: true, imLang: false });
  assert.deepEqual(tb.quyetDinhDay("nghiem_trong", "canh_bao", luc, cd(["canh_bao"]), "Asia/Ho_Chi_Minh"), { day: true, imLang: false });
  assert.deepEqual(tb.quyetDinhDay("thong_tin", "mo_tep", luc, cd([]), "Asia/Ho_Chi_Minh"), { day: false, imLang: true });
  assert.deepEqual(tb.quyetDinhDay("thong_tin", "mo_tep", luc, cd(["mo_tep"]), "Asia/Ho_Chi_Minh"), { day: false, imLang: false });
});
