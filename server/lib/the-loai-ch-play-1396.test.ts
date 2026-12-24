// #1396: thể loại Giáo dục trên CH Play ⇒ app học Android ngoài danh sách có sẵn tự vào «Không tính phút». CH Play luôn là bản giả — không gọi mạng thật.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const la = await import("./luat-app.ts");
const cd = await import("./che-do-chan.ts");
const cp = await import("./the-loai-ch-play.ts");
const { xuLyMay } = await import("./api-may.ts");
const { q, one } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const trang = (goi: string, loai: string) => `<html><script>var x = {"applicationCategory":"GAME"}</script>
  <script type="application/ld+json" nonce="a">{"@type":"Organization","url":"https://play.google.com"}</script>
  <script type="application/ld+json" nonce="b">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"X","url":"https://play.google.com/store/apps/details/X?id\\u003d${goi}\\u0026hl\\u003den","applicationCategory":"${loai}"}</script></html>`;
/** CH Play giả: gói ⇒ thể loại | mã HTTP | lỗi mạng; ghi lại mọi yêu cầu. */
function chPlayGia(kho: Record<string, string | number | Error>) {
  const goi: string[] = [], yc: { url: string; init?: RequestInit }[] = [];
  cp.datFetchChPlay((async (url: string, init?: RequestInit) => {
    const id = new URL(url).searchParams.get("id")!;
    goi.push(id); yc.push({ url, init });
    const v = kho[id] ?? 404;
    if (v instanceof Error) throw v;
    return typeof v === "number" ? new Response("x", { status: v }) : new Response(trang(id, v), { status: 200 });
  }) as unknown as typeof fetch);
  return { goi, yc };
}
afterEach(async () => { await cp.choTraXong(); cp.datFetchChPlay(null); await q(`delete from the_loai_ch_play`); await q(`delete from app_may`); });

const app = (muc: string, ten: string, nhaPhatHanh: string | null = "com.android.vending") => ({ khoa: muc, muc, ten, nguon: "launcher", ...(nhaPhatHanh ? { nhaPhatHanh } : {}) });
async function gui(tok: string, bam: string, ds: unknown[]) {
  const r = await xuLyMay(new Request("http://x/api/device/ung-dung", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: JSON.stringify({ du: true, bam: bam.repeat(64), ds }) }), ["ung-dung"]);
  const kq = { status: r.status, body: (await r.json()) as any };
  await cp.choTraXong();
  return kq;
}
async function nhaAndroid(ten: string) {
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "android"), "android", "Điện thoại");
  return { fam, con, may, loai: async (m: string) => (await la.phanLoai(fam, con, m)).loai };
}

test("#1396 tên gói: chỉ nhận đúng định dạng Android", () => {
  for (const x of ["com.duolingo", "vn.hoc_tot.app2", "com.UCMobile.intl"]) assert.ok(cp.laTenGoi(x), x);
  for (const x of ["", "abc", "com..x", ".com.x", "com.x.", "com.1x", "com.x&hl=vi", "com.x/../y", "com.x y", "com.x#a", "com.họcbài", "a.".repeat(100) + "b"]) assert.ok(!cp.laTenGoi(x), x);
});

test("#1396 đọc thể loại từ JSON-LD của đúng gói; trang lạ / gói khác / hỏng ⇒ null", () => {
  assert.equal(cp.docTheLoai(trang("vn.hoc.toan", "EDUCATION"), "vn.hoc.toan"), "education");
  assert.equal(cp.docTheLoai(trang("vn.hoc.toan", "GAME_EDUCATIONAL"), "vn.hoc.toan"), "game_educational");
  assert.equal(cp.docTheLoai(trang("vn.hoc.toan", "EDUCATION"), "vn.game.x"), null);
  for (const x of ["", "<html></html>", '<script type="application/ld+json">{hỏng</script>', '<script type="application/ld+json">{"@type":"SoftwareApplication"', '<script type="application/ld+json">null</script>'])
    assert.equal(cp.docTheLoai(x, "vn.hoc.toan"), null, x);
});

test("#1396 app học CH Play tự vào «Không tính phút»; game, game giáo dục, Roblox, APK cài ngoài, Ba Mẹ đã đặt ⇒ không", async () => {
  const n = await nhaAndroid("An");
  await la.datLuat(n.fam, { con: n.con, muc: "vn.hoc.van", ten: "Học Văn", loai: "tinh_phut" });
  const gia = chPlayGia({ "vn.hoc.toan": "EDUCATION", "vn.hoc.van": "EDUCATION", "vn.game.x": "GAME_ACTION", "vn.game.hoc": "GAME_EDUCATIONAL", "com.roblox.client": "EDUCATION", "vn.gia.mao": "EDUCATION" });
  const r = await gui(n.may.token, "a", [app("vn.hoc.toan", "Học Toán"), app("vn.hoc.van", "Học Văn"), app("vn.game.x", "Game X"), app("vn.game.hoc", "Game Học"),
    app("com.roblox.client", "Roblox"), app("vn.gia.mao", "Giả", null), app("vn.gia.mao2", "Giả 2", "com.android.packageinstaller"), app("khong hop le", "Lạ")]);
  assert.equal(r.status, 200);
  assert.equal(await n.loai("vn.hoc.toan"), "hoc");
  assert.equal(await n.loai("vn.hoc.van"), "giai_tri", "Ba Mẹ đã đặt ⇒ giữ");
  for (const x of ["vn.game.x", "vn.game.hoc", "com.roblox.client", "vn.gia.mao"]) assert.equal(await n.loai(x), "chua_phan_loai", x);
  assert.ok((await cd.danhSachCon(n.fam, n.con)).app.khongTinhPhut.some((x) => x.ten === "Học Toán" && x.tuDong === "app_hoc"));
  assert.deepEqual([...gia.goi].sort(), ["com.roblox.client", "vn.game.hoc", "vn.game.x", "vn.hoc.toan", "vn.hoc.van"], "APK cài ngoài và tên gói sai định dạng không tra");
  // yêu cầu gửi đi chỉ có tên gói + ngôn ngữ / vùng, không kèm header hay cookie
  for (const y of gia.yc) {
    const u = new URL(y.url);
    assert.equal(u.origin + u.pathname, "https://play.google.com/store/apps/details");
    assert.deepEqual([...u.searchParams.keys()].sort(), ["gl", "hl", "id"]);
    assert.equal(y.init?.headers, undefined);
    assert.ok(y.init?.signal, "có hạn giờ chờ");
  }
});

test("#1396 bộ nhớ đệm: máy báo lại / nhà khác không tra lại, app được xếp ngay trong lượt nhận; hết hạn mới tra lại", async () => {
  const a = await nhaAndroid("A"), b = await nhaAndroid("B");
  const gia = chPlayGia({ "vn.hoc.toan": "EDUCATION" });
  await gui(a.may.token, "a", [app("vn.hoc.toan", "Học Toán"), app("vn.khong.co", "Không Có")]);
  await gui(a.may.token, "b", [app("vn.hoc.toan", "Học Toán"), app("vn.khong.co", "Không Có")]);
  await gui(b.may.token, "a", [app("vn.hoc.toan", "Học Toán")]);
  assert.deepEqual([...gia.goi].sort(), ["vn.hoc.toan", "vn.khong.co"]);
  assert.equal(await b.loai("vn.hoc.toan"), "hoc");
  await q(`update the_loai_ch_play set het = now() - interval '1 minute' where goi = 'vn.hoc.toan'`);
  assert.equal((await cp.traTheLoaiChPlay()).tra, 1);
});

test("#1396 lỗi mạng / bị từ chối: lượt nhận danh sách vẫn 200, thôi cả lượt tra, cron tra bù sau; giữ thể loại đã biết", async () => {
  const n = await nhaAndroid("Lỗi");
  const nhieu = Array.from({ length: 30 }, (_, i) => app(`vn.a.goi${i}`, `Gói ${i}`));
  const loi = chPlayGia(Object.fromEntries([...nhieu.map((x) => [x.muc, new TypeError("fetch failed")]), ["vn.hoc.toan", 429]]));
  const r = await gui(n.may.token, "a", [...nhieu, app("vn.hoc.toan", "Học Toán")]);
  assert.equal(r.status, 200);
  assert.equal(r.body.soApp, 31);
  assert.ok(loi.goi.length <= 4, "gặp lỗi ⇒ không dồn thêm yêu cầu");
  assert.equal(await n.loai("vn.hoc.toan"), "chua_phan_loai");
  await q(`update the_loai_ch_play set het = now() - interval '1 minute'`);
  chPlayGia({ "vn.hoc.toan": "EDUCATION" });
  assert.equal((await cp.traTheLoaiChPlay()).xep, 1);
  assert.equal(await n.loai("vn.hoc.toan"), "hoc");
  await q(`update the_loai_ch_play set het = now() - interval '1 minute' where goi = 'vn.hoc.toan'`);
  chPlayGia({ "vn.hoc.toan": 503 });
  await cp.traTheLoaiChPlay();
  assert.deepEqual(await one(`select the_loai, kq from the_loai_ch_play where goi = 'vn.hoc.toan'`), { the_loai: "education", kq: "loi" });
});

test("#1396 Ba Mẹ bỏ app học khỏi danh sách ⇒ không tự mở lại, kể cả khi lúc bỏ chưa tra được thể loại", async () => {
  const n = await nhaAndroid("Bỏ");
  chPlayGia({ "vn.hoc.toan": "EDUCATION", "vn.hoc.van": new TypeError("fetch failed") });
  const ds = [app("vn.hoc.toan", "Học Toán")];
  await gui(n.may.token, "a", ds);
  await la.boMucCaNha(q, n.fam, "vn.hoc.toan");
  await gui(n.may.token, "b", [...ds, app("vn.hoc.van", "Học Văn")]);
  assert.equal(await n.loai("vn.hoc.toan"), "chua_phan_loai");
  await la.datLuat(n.fam, { con: n.con, muc: "vn.hoc.van", ten: "Học Văn", loai: "tinh_phut" });
  await la.boMucChoCon(q, n.fam, n.con, "vn.hoc.van");
  await q(`update the_loai_ch_play set het = now() - interval '1 minute'`);
  chPlayGia({ "vn.hoc.toan": "EDUCATION", "vn.hoc.van": "EDUCATION" });
  await cp.traTheLoaiChPlay();
  assert.equal(await n.loai("vn.hoc.van"), "chua_phan_loai");
});

test("#1396 trang quá lớn, chuyển hướng, bị từ chối, hết giờ ⇒ không ra thể loại; tên gói sai không gọi mạng", async () => {
  const tra = (f: () => Promise<Response>) => cp.traMotGoi("vn.hoc.toan", f as unknown as typeof fetch);
  const lon = new Uint8Array(1024 * 1024).fill(32);
  let khuc = 0;
  const vo = new ReadableStream<Uint8Array>({ pull(c) { khuc++; c.enqueue(lon); } });
  assert.deepEqual(await tra(async () => new Response(vo)), { kq: "khong_doc_duoc" });
  assert.ok(khuc <= 7, "quá 4 MB ⇒ thôi đọc");
  for (const status of [302, 403, 429, 500]) assert.deepEqual(await tra(async () => new Response(null, { status })), { kq: "loi" }, String(status));
  assert.deepEqual(await tra(async () => { throw new DOMException("x", "TimeoutError"); }), { kq: "loi" });
  assert.deepEqual(await cp.traMotGoi("com.x&id=com.duolingo", (() => assert.fail("không được gọi mạng")) as unknown as typeof fetch), { kq: "khong_thay" });
});

test("#1396 CH Play từ chối ⇒ máy khác gửi danh sách cũng không dồn thêm yêu cầu", async () => {
  const a = await nhaAndroid("A"), b = await nhaAndroid("B");
  const gia = chPlayGia({ "vn.a.x": 429, "vn.b.x": "EDUCATION" });
  await gui(a.may.token, "a", [app("vn.a.x", "A")]);
  assert.equal((await gui(b.may.token, "a", [app("vn.b.x", "B")])).status, 200);
  assert.deepEqual(gia.goi, ["vn.a.x"]);
});

test("#1396 gói cứ lỗi hoài không chặn gói chưa tra; cron dọn gói hết hạn không còn máy nào có", async () => {
  const n = await nhaAndroid("Xoay");
  const moi = Array.from({ length: 6 }, (_, i) => `vn.b.goi${i}`);
  await q(`insert into the_loai_ch_play(goi, kq, het) values ('vn.a.loi', 'loi', now() - interval '1 minute'), ('vn.cu.bo', 'khong_thay', now() - interval '1 minute'), ('vn.cu.con', 'co', now() + interval '1 day')`);
  const gia = chPlayGia({ "vn.a.loi": new TypeError("fetch failed"), ...Object.fromEntries(moi.map((x) => [x, "TOOLS"])) });
  await gui(n.may.token, "a", ["vn.a.loi", ...moi].map((x) => app(x, x)));
  assert.deepEqual([...gia.goi].sort(), ["vn.a.loi", ...moi]);
  await cp.traTheoCron();
  assert.deepEqual((await q<{ goi: string }>(`select goi from the_loai_ch_play where goi like 'vn.cu.%'`)).map((x) => x.goi), ["vn.cu.con"]);
});

test("#1396 Ba Mẹ bỏ app lúc CH Play chưa có gói ⇒ sau này có, là app học, vẫn không tự mở", async () => {
  const n = await nhaAndroid("Bỏ sớm");
  chPlayGia({});
  await gui(n.may.token, "a", [app("vn.hoc.toan", "Học Toán")]);
  await la.boMucCaNha(q, n.fam, "vn.hoc.toan");
  await q(`update the_loai_ch_play set het = now() - interval '1 minute'`);
  chPlayGia({ "vn.hoc.toan": "EDUCATION" });
  assert.deepEqual(await cp.traTheoCron(), { tra: 1, xep: 0 });
  assert.equal(await n.loai("vn.hoc.toan"), "chua_phan_loai");
});

test("#1396 test không đặt CH Play giả ⇒ không tra gì", async () => {
  const n = await nhaAndroid("Im");
  await gui(n.may.token, "a", [app("vn.hoc.toan", "Học Toán")]);
  assert.deepEqual(await cp.traTheLoaiChPlay(), { tra: 0, xep: 0 });
  assert.equal((await one<{ n: number }>(`select count(*)::int as n from the_loai_ch_play`))!.n, 0);
});
