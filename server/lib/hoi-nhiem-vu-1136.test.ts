// #1136: màn «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi mở máy — Ba Mẹ bật / tắt theo bé (mặc định TẮT) ⇒ dong-bo / nhip / kid/toi
// trả `hoiNhiemVu`; máy Con gửi câu trả lời POST device/hoi-nhiem-vu (hoặc kid/hoi-nhiem-vu) ⇒ Nhật ký của bé (giờ, nội dung, lựa chọn, máy).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyCon } = await import("./api-con.ts");
const { taoPhienWeb } = await import("./may-con.ts");
const { taoPhien } = await import("./auth.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { demChu, luuTraLoi } = await import("./hoi-nhiem-vu.ts");

const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) => async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const m = goi(xuLyM, "m"), dv = goi(xuLyMay, "device");

async function nha() {
  const { fam, bm } = await taoNha("Lan");
  const con = await g.taoCon(fam, { ten: "Bảo Anh" });
  const tok = await taoPhien(bm);
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop học bài");
  return { fam, con, tok, may };
}
const nhatKy = async (tok: string, con: string) => (await m(tok, `nhat-ky?ca-nha=1&con=${con}`)).body.ds as { tieu: string; phu: string; nhan: string | null; luc: string; baMe: boolean }[];

test("demChu: dãy chữ cái / dấu / số; dấu câu không tính; NFC = NFD", () => {
  assert.equal(demChu(""), 0);
  assert.equal(demChu("   "), 0);
  assert.equal(demChu("Bài tập Toán"), 3);
  assert.equal(demChu("  Bài tập\nToán  trang 25 "), 5);
  assert.equal(demChu(". . . . . -"), 0);
  assert.equal(demChu("Toán,Văn,Anh,Sử,Địa"), 5);
  assert.equal(demChu("Bài tập Toán trang 25".normalize("NFD")), 5);
});

test("công tắc mặc định TẮT · Ba Mẹ bật ⇒ dong-bo / nhip / chi tiết bé trả hoiNhiemVu true · tắt lại ⇒ false · ghi nhật ký", async () => {
  const { con, tok, may } = await nha();
  assert.equal((await m(tok, `con/${con}`)).body.hoiNhiemVu, false);
  assert.equal((await dv(may.token, "dong-bo", {})).body.hoiNhiemVu, false);
  assert.equal((await dv(may.token, "nhip", {})).body.hoiNhiemVu, false);
  let r = await m(tok, `con/${con}/hoi-nhiem-vu`, { bat: true });
  assert.deepEqual([r.status, r.body.hoiNhiemVu], [200, true]);
  assert.equal((await m(tok, `con/${con}`)).body.hoiNhiemVu, true);
  assert.equal((await dv(may.token, "dong-bo", {})).body.hoiNhiemVu, true);
  assert.equal((await dv(may.token, "nhip", {})).body.hoiNhiemVu, true);
  r = await m(tok, `con/${con}/hoi-nhiem-vu`, { bat: "co" });
  assert.equal(r.status, 400, "thiếu bật/tắt kiểu boolean ⇒ 400");
  await m(tok, `con/${con}/hoi-nhiem-vu`, { bat: false });
  assert.equal((await dv(may.token, "dong-bo", {})).body.hoiNhiemVu, false);
  const ds = await nhatKy(tok, con);
  assert.ok(ds.some((x) => /bật «Hỏi con về nhiệm vụ khi mở máy»/.test(x.tieu)), JSON.stringify(ds));
  assert.ok(ds.some((x) => /tắt «Hỏi con về nhiệm vụ khi mở máy»/.test(x.tieu)), JSON.stringify(ds));
});

test("máy Con gửi câu trả lời ⇒ Nhật ký của bé: nội dung, lựa chọn, giờ con trả lời, tên máy · `ma` gửi lại không ghi đôi", async () => {
  const { con, tok, may } = await nha();
  const luc = new Date(Date.now() - 2 * 3600_000).toISOString();
  let r = await dv(may.token, "hoi-nhiem-vu", { luaChon: "co_viec", noiDung: "Bài tập Toán trang 25 và học thuộc bài", luc, ma: "a1" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const id = r.body.id;
  r = await dv(may.token, "hoi-nhiem-vu", { luaChon: "co_viec", noiDung: "Bài tập Toán trang 25 và học thuộc bài", luc, ma: "a1" });
  assert.deepEqual([r.status, r.body.id], [200, id], "gửi bù cùng ma ⇒ cùng id");
  assert.equal((await q(`select count(*)::int as n from events where loai = 'tra_loi_nhiem_vu' and child_id = $1`, [con]))[0].n, 1);
  await dv(may.token, "hoi-nhiem-vu", { luaChon: "chac_khong", noiDung: "", ma: "a2" });
  await dv(may.token, "hoi-nhiem-vu", { luaChon: "lam_tren_may", noiDung: "toán", ma: "a3" });
  await dv(may.token, "hoi-nhiem-vu", { luaChon: "de_sau", ma: "a4" });
  const ds = (await nhatKy(tok, con)).filter((x) => x.nhan === "Lúc mở máy");
  assert.equal(ds.length, 4, JSON.stringify(ds));
  const coViec = ds.find((x) => x.tieu.startsWith("Còn nhiệm vụ chưa làm"))!;
  assert.match(coViec.tieu, /«Bài tập Toán trang 25 và học thuộc bài»/);
  assert.equal(coViec.luc, luc, "giờ con trả lời (gửi bù) — không phải giờ máy chủ nhận");
  assert.match(coViec.phu, /Laptop học bài/);
  assert.equal(coViec.baMe, false, "việc của con");
  assert.ok(ds.some((x) => x.tieu === "Con chắc không còn nhiệm vụ ở trường"));
  assert.ok(ds.some((x) => x.tieu === "Con làm nhiệm vụ trên máy" && /«toán»/.test(x.phu)));
  assert.ok(ds.some((x) => x.tieu === "Con chọn hoàn thành nhiệm vụ trước"));
});

test("kiểm dữ liệu: co_viec < 5 chữ ⇒ 400 noi_dung_ngan · lựa chọn lạ ⇒ 400 · giờ tương lai / quá 7 ngày ⇒ giờ máy chủ", async () => {
  const { fam, con, may } = await nha();
  let r = await dv(may.token, "hoi-nhiem-vu", { luaChon: "co_viec", noiDung: "bài toán nha" });
  assert.deepEqual([r.status, r.body.error ?? r.body.ma ?? r.body.loi], [400, "noi_dung_ngan"], JSON.stringify(r.body));
  r = await dv(may.token, "hoi-nhiem-vu", { luaChon: "khoa_may" });
  assert.equal(r.status, 400);
  const now = new Date("2026-12-11T08:00:00Z");
  const a = await luuTraLoi(fam, con, may.deviceId, { luaChon: "chac_khong", luc: "2026-12-20T00:00:00Z", ma: "t1" }, now);
  const b = await luuTraLoi(fam, con, may.deviceId, { luaChon: "chac_khong", luc: "2026-11-01T00:00:00Z", ma: "t2" }, now);
  const luc = async (id: string) => new Date((await q(`select created_at from events where id = $1`, [id]))[0].created_at).toISOString();
  assert.equal(await luc(a.id), now.toISOString());
  assert.equal(await luc(b.id), now.toISOString());
});

test("máy chung không có bé đang dùng ⇒ 409 chua_chon_con; gửi bù kèm `con` nối với máy ⇒ nhận; `con` không nối ⇒ 409", async () => {
  const { fam } = await taoNha("Hà");
  const a = await g.taoCon(fam, { ten: "An" }), b = await g.taoCon(fam, { ten: "Bình" }), c = await g.taoCon(fam, { ten: "Chi" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, null, "", { conDs: [a, b] }), "windows", "Máy chung");
  let r = await dv(may.token, "hoi-nhiem-vu", { luaChon: "chac_khong" });
  assert.deepEqual([r.status, r.body.error ?? r.body.ma ?? r.body.loi], [409, "chua_chon_con"], JSON.stringify(r.body));
  assert.equal((await dv(may.token, "dong-bo", {})).body.hoiNhiemVu, false, "không bé ⇒ false");
  r = await dv(may.token, "hoi-nhiem-vu", { luaChon: "chac_khong", con: b, ma: "x" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await q(`select child_id from events where id = $1`, [r.body.id]))[0].child_id, b);
  r = await dv(may.token, "hoi-nhiem-vu", { luaChon: "chac_khong", con: c });
  assert.equal(r.status, 409, "bé không nối với máy");
});

test("gửi bù câu của bé A lúc bé B đang dùng máy ⇒ vẫn ghi cho A · phiên Con của B gửi câu của A ⇒ 409 khac_con", async () => {
  const { fam } = await taoNha("Mai");
  const a = await g.taoCon(fam, { ten: "An" }), b = await g.taoCon(fam, { ten: "Bình" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, null, "", { conDs: [a, b] }), "windows", "Máy chung");
  const dongMay = (await q<any>(`select * from devices where id = $1`, [may.deviceId]))[0];
  const phienB = (await taoPhienWeb(dongMay, b)).phienCon;   // phiên Con của B trên máy này (như khung Kid / dang-nhap-be)
  const guiMay = async (body: unknown) => {
    const r = await xuLyMay(new Request("http://x/api/device/hoi-nhiem-vu", { method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${may.token}`, "x-phien-con": phienB }, body: JSON.stringify(body) }), ["hoi-nhiem-vu"]);
    return { status: r.status, body: (await r.json()) as any };
  };
  const ai = async (id: string) => (await q(`select child_id from events where id = $1`, [id]))[0].child_id;
  let r = await guiMay({ luaChon: "chac_khong", ma: "b-1" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(await ai(r.body.id), b, "không kèm `con` ⇒ bé đang dùng máy (B)");
  r = await guiMay({ luaChon: "chac_khong", con: a, ma: "bu-a" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(await ai(r.body.id), a, "câu gửi bù của A không ghi sang B đang dùng máy");
  const kid = goi(xuLyCon, "kid");
  r = await kid(phienB, "hoi-nhiem-vu", { luaChon: "chac_khong", con: a, ma: "k-a" });
  assert.deepEqual([r.status, r.body.error ?? r.body.ma ?? r.body.loi], [409, "khac_con"], JSON.stringify(r.body));
  r = await kid(phienB, "hoi-nhiem-vu", { luaChon: "chac_khong", con: b, ma: "k-b" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(await ai(r.body.id), b);
});
