// #1018 (#1017): Con xin mở MỘT tệp HTML trên máy — hợp đồng chung với khay Windows (#1019) / Mac (#1020): xin-duyet {kieu: "tep", muc, ten, sha256}
// ⇒ lời xin mo_tep · kiểm dạng (đuôi, băm, «..», ?/#) · chờ trùng theo URL + băm · `kieu: "web"` + file: ⇒ 400 la_tep · Ba Mẹ «Cho mở tệp này» ⇒
// dong-bo › windows.web.tep · «Không cho» (bỏ qua + Hoàn tác) · gỡ tệp ⇒ mất mục · khay đọc trạng thái lời xin.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { kiemTep, duongDoc } = await import("./tep-may.ts");
const { chinhSachWebCho } = await import("./web.ts");
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const { taoPhien } = await import("./auth.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) => async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const m = goi(xuLyM, "m"), dv = goi(xuLyMay, "device");

const URL1 = "file:///C:/Users/Bao%20Anh/Downloads/gemini-code-1.html";
const H1 = "a".repeat(64), H2 = "b".repeat(64);

async function nha() {
  const { fam, bm } = await taoNha("Lan");
  const con = await g.taoCon(fam, { ten: "Bảo Anh" });
  const tok = await taoPhien(bm);
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop");
  return { fam, con, tok, may };
}
const tepDongBo = async (token: string) => (await dv(token, "dong-bo", {})).body.windows.web.tep as { url: string; sha256: string }[] | undefined;

test("kiemTep: nhận URL file:/// .html/.htm + băm 64 hex; từ chối đuôi khác, thiếu / sai băm, «..», ?/#, quá dài, không phải file:///", () => {
  assert.deepEqual(kiemTep({ muc: URL1, sha256: H1.toUpperCase() }), { url: URL1, sha256: H1, ten: "gemini-code-1.html" }, "băm chữ hoa ⇒ chữ thường");
  assert.equal(kiemTep({ muc: "file:///Users/bao/Downloads/Bai%20hoc.HTM", sha256: H1 }).ten, "Bai hoc.HTM", "Mac + đuôi .HTM, tên giải mã phần trăm");
  const sai = (muc: unknown, sha: unknown = H1) => assert.throws(() => kiemTep({ muc, sha256: sha }), (e: { ma?: string }) => e.ma === "tep_sai", String(muc));
  sai("file:///C:/Users/a/Downloads/bai.pdf");
  sai("file:///C:/Users/a/Downloads/bai.html.exe");
  sai("file:///C:/Users/a/Downloads/.html");
  sai("file:///C:/Users/a/../b/bai.html");
  sai("file:///C:/Users/a/%2e%2e/b/bai.html");
  sai("file:///C:/Users/a/%2E%2E%5Cb/bai.html");
  sai("file:///C:/Users/a/bai.html?x=1");
  sai("file:///C:/Users/a/bai.html#top");
  sai("file://server/share/bai.html");
  sai("https://scratch.mit.edu/bai.html");
  sai("C:\\Users\\a\\bai.html");
  sai(`file:///C:/${"a".repeat(500)}.html`);
  sai("file:///C:/a/%E0%A4%A.html");
  sai("file:///C:/a/bai%E2%80%AElmth.html");
  sai(URL1, "");
  sai(URL1, "abc");
  sai(URL1, "g".repeat(64));
  sai(URL1, null);
  assert.equal(duongDoc(URL1), "C:/Users/Bao Anh/Downloads/gemini-code-1.html");
  assert.equal(duongDoc("file:///Users/bao/a.html"), "/Users/bao/a.html");
});

test("chinhSachWebCho: tepChoPhep ⇒ web.tep (≤ 100); không có ⇒ không có trường", () => {
  const p = { luat: [], allowlistHeThong: [], phien: null, webChiChoPhep: true };
  assert.equal(chinhSachWebCho(p).tep, undefined);
  const ds = Array.from({ length: 120 }, (_, i) => ({ url: `file:///C:/a/${i}.html`, sha256: H1 }));
  const w = chinhSachWebCho({ ...p, tepChoPhep: ds });
  assert.equal(w.tep?.length, 100);
  assert.deepEqual(w.tep?.[0], { url: "file:///C:/a/0.html", sha256: H1 });
});

test("xin mở tệp: lời xin mo_tep · chờ trùng theo URL + băm · kieu web + file: ⇒ la_tep · Ba Mẹ cho ⇒ dong-bo windows.web.tep · gỡ ⇒ mất", async () => {
  const { fam, con, tok, may } = await nha();
  // thẻ «Trang web» dán file: ⇒ 400 la_tep với câu chỉ đường
  let r = await dv(may.token, "xin-duyet", { kieu: "web", muc: URL1 });
  assert.deepEqual([r.status, r.body.loi ?? r.body.ma ?? r.body.error], [400, "la_tep"], JSON.stringify(r.body));
  assert.match(JSON.stringify(r.body), /Tệp trên máy/);
  // dạng sai ⇒ tep_sai
  r = await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html" });
  assert.equal(r.status, 400);
  assert.match(JSON.stringify(r.body), /tep_sai/);
  r = await dv(may.token, "xin-duyet", { kieu: "tep", muc: "file:///C:/Users/a/bai.txt", sha256: H1 });
  assert.match(JSON.stringify(r.body), /tep_sai/);
  // đúng hợp đồng
  const a = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html", sha256: H1, lyDo: "Bài toán cô giao ạ" })).body;
  assert.deepEqual([a.trang_thai, a.loai, a.muc, a.ten, a.daCo], ["cho", "mo_tep", URL1, "gemini-code-1.html", false]);
  const row = (await q<any>(`select loai, gia_tri, ten_app, sha256 from requests where id = $1`, [a.id]))[0];
  assert.deepEqual([row.loai, row.gia_tri, row.ten_app, row.sha256], ["mo_tep", URL1, "gemini-code-1.html", H1]);
  // cùng tệp + cùng băm ⇒ lời xin cũ; tệp đổi nội dung ⇒ lời xin mới
  const a2 = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html", sha256: H1 })).body;
  assert.deepEqual([a2.id, a2.daCo], [a.id, true]);
  const b = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html", sha256: H2 })).body;
  assert.notEqual(b.id, a.id);
  // bản mới (b) thay bản cũ đang chờ (a ⇒ huỷ) — Ba Mẹ chỉ duyệt bản mới nhất
  assert.equal((await q<any>(`select trang_thai from requests where id = $1`, [a.id]))[0].trang_thai, "huy");
  const a3 = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html", sha256: H1 })).body;
  assert.notEqual(a3.id, a.id);
  assert.equal((await q<any>(`select trang_thai from requests where id = $1`, [b.id]))[0].trang_thai, "huy");
  // Ba Mẹ thấy ở Chờ duyệt + danh sách của Con (kieu tep)
  const cd = (await m(tok, "cho-duyet")).body;
  assert.ok(cd.yeuCau.some((y: any) => y.id === a3.id && y.loai === "mo_tep" && y.ten_app === "gemini-code-1.html" && y.gia_tri === URL1));
  let ds = (await m(tok, `con/${con}/danh-sach`)).body;
  assert.deepEqual(ds.dangXin.filter((x: any) => x.kieu === "tep").map((x: any) => [x.loai, x.muc, x.ten]).slice(0, 1), [["mo_tep", URL1, "gemini-code-1.html"]]);
  assert.deepEqual(ds.tep, []);
  // chưa cho ⇒ dong-bo chưa có tệp
  assert.equal(await tepDongBo(may.token), undefined);
  // «Cho mở tệp này»
  r = await m(tok, `yeu-cau/${a3.id}/dong-y`, {});
  assert.deepEqual([r.status, r.body.muc, r.body.tep?.ten], [200, URL1, "gemini-code-1.html"], JSON.stringify(r.body));
  assert.deepEqual(await tepDongBo(may.token), [{ url: URL1, sha256: H1 }]);
  // khay hỏi trạng thái lời xin
  const kq = (await dv(may.token, `yeu-cau/${a3.id}`)).body;
  assert.deepEqual([kq.status, kq.ketQua, kq.nhom, kq.loai, kq.tenTep, kq.muc, kq.tenNguoiDuyet], ["duoc", "da_them", null, "mo_tep", "gemini-code-1.html", URL1, "Lan"]);
  // danh sách «Tệp trên máy»
  ds = (await m(tok, `con/${con}/danh-sach`)).body;
  assert.deepEqual(ds.tep.map((x: any) => [x.url, x.ten, x.duong, x.sha256]), [[URL1, "gemini-code-1.html", "C:/Users/Bao Anh/Downloads/gemini-code-1.html", H1]]);
  // duyệt băm mới cùng tệp ⇒ thay băm cũ (một dòng)
  const c = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html", sha256: H2 })).body;
  await m(tok, `yeu-cau/${c.id}/dong-y`, {});
  assert.deepEqual(await tepDongBo(may.token), [{ url: URL1, sha256: H2 }]);
  // nhật ký / thông báo đọc tên tệp
  const nk = (await m(tok, "nhat-ky")).body;
  assert.ok(JSON.stringify(nk).includes("gemini-code-1.html"), "nhật ký nhắc tên tệp");
  // «Hoàn tác» ngay sau khi cho: gỡ theo lời xin (yeuCau) — lời xin a3 đã bị c thay ⇒ không gỡ gì; theo c ⇒ gỡ + lời xin về «chưa cho»
  assert.equal((await m(tok, `con/${con}/tep/go`, { yeuCau: a3.id })).body.go, 0);
  assert.equal((await m(tok, `con/${con}/tep/go`, { yeuCau: c.id })).body.go, 1);
  assert.equal(await tepDongBo(may.token), undefined);
  assert.equal((await q<any>(`select trang_thai from requests where id = $1`, [c.id]))[0].trang_thai, "bo_qua");
  assert.equal((await q<any>(`select count(*)::int as n from events where loai = 'dong_y_yeu_cau' and chi_tiet->>'yeu_cau' = $1`, [c.id]))[0].n, 0, "Hoàn tác thu hồi sự kiện cho mở");
  assert.equal((await q<any>(`select count(*)::int as n from events where loai = 'dong_y_yeu_cau' and chi_tiet->>'yeu_cau' = $1`, [a3.id]))[0].n, 1);
  assert.deepEqual([(await dv(may.token, `yeu-cau/${a3.id}`)).body.ketQua, (await dv(may.token, `yeu-cau/${c.id}`)).body.ketQua], ["chua_them", "chua_them"],
    "thu hồi ⇒ mọi lời xin đã cho của tệp đó về «chưa cho» ngay (không «chờ» 60 giây)");
  await q(`insert into tep_cho_phep(child_id, url, sha256, ten) values ($1, $2, $3, 'gemini-code-1.html')`, [con, URL1, H2]);
  await q(`update children set co_tep = true where id = $1`, [con]);
  assert.deepEqual(await tepDongBo(may.token), [{ url: URL1, sha256: H2 }]);
  // gỡ tệp ⇒ mất khỏi dong-bo
  r = await m(tok, `con/${con}/tep/go`, { url: URL1 });
  assert.deepEqual([r.status, r.body.go], [200, 1]);
  assert.equal(await tepDongBo(may.token), undefined);
  assert.deepEqual((await m(tok, `con/${con}/tep`)).body.ds, []);
  // tệp của Con khác không lọt sang
  const khac = await g.taoCon(fam, { ten: "Bin" });
  await q(`insert into tep_cho_phep(child_id, url, sha256, ten) values ($1, $2, $3, 'x.html')`, [khac, "file:///C:/x.html", H1]);
  assert.equal(await tepDongBo(may.token), undefined);
});

test("«Không cho» lời xin tệp = Bỏ qua (Hoàn tác 60 giây) — không ghi tệp; Con xin lại được", async () => {
  const { con, tok, may } = await nha();
  const a = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html", sha256: H1 })).body;
  let r = await m(tok, `yeu-cau/${a.id}/bo-qua`, {});
  assert.deepEqual([r.status, r.body.trangThai], [200, "bo_qua"]);
  r = await m(tok, `yeu-cau/${a.id}/hoan-tac`, {});
  assert.equal(r.status, 200);
  r = await m(tok, `yeu-cau/${a.id}/bo-qua`, {});
  assert.equal(r.status, 200);
  assert.deepEqual((await m(tok, `con/${con}/danh-sach`)).body.tep, []);
  assert.equal(await tepDongBo(may.token), undefined);
  const b = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html", sha256: H1 })).body;
  assert.notEqual(b.id, a.id, "đã bỏ qua ⇒ xin lại thành lời xin mới");
  // bản mới hơn đang chờ ⇒ không Hoàn tác (mở lại) bản cũ đã «Không cho»
  await m(tok, `yeu-cau/${b.id}/bo-qua`, {});
  const c = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, ten: "gemini-code-1.html", sha256: H2 })).body;
  r = await m(tok, `yeu-cau/${b.id}/hoan-tac`, {});
  assert.deepEqual([r.status, JSON.stringify(r.body).includes("khong_mo_lai")], [409, true]);
  // gỡ theo đường dẫn ⇒ lời xin đã cho về «chưa cho» (khay không còn báo đã cho)
  await m(tok, `yeu-cau/${c.id}/dong-y`, {});
  assert.equal((await dv(may.token, `yeu-cau/${c.id}`)).body.ketQua, "da_them");
  await m(tok, `con/${con}/tep/go`, { url: URL1 });
  assert.notEqual((await dv(may.token, `yeu-cau/${c.id}`)).body.ketQua, "da_them");
});

test("trần 100 tệp mỗi Con: đầy ⇒ 409 tep_day (không lặng lẽ rớt tệp cũ); duyệt lại tệp đã có vẫn được", async () => {
  const { con, tok, may } = await nha();
  for (let i = 0; i < 100; i++) await q(`insert into tep_cho_phep(child_id, url, sha256, ten) values ($1, $2, $3, 'x.html')`, [con, `file:///C:/a/${i}.html`, H1]);
  const a = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: URL1, sha256: H1 })).body;
  const r = await m(tok, `yeu-cau/${a.id}/dong-y`, {});
  assert.deepEqual([r.status, JSON.stringify(r.body).includes("tep_day")], [409, true]);
  const b = (await dv(may.token, "xin-duyet", { kieu: "tep", muc: "file:///C:/a/5.html", sha256: H2 })).body;
  assert.equal((await m(tok, `yeu-cau/${b.id}/dong-y`, {})).status, 200);
});
