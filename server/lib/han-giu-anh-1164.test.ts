// #1164 — hạn giữ ảnh bằng chứng: Ba Mẹ «Xoá ảnh» sau khi duyệt (POST /api/m/luot/:id/xoa-anh), cron qua-han tự xoá sau HAN_GIU_ANH_NGAY ngày
// kể từ lúc duyệt; lượt vẫn còn (tên việc, sao, giờ) với anh_xoa_luc. Mốc giờ truyền vào, không dựa đồng hồ thật.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const nv = await import("./nhiem-vu.ts");
const g = await import("./gia-dinh.ts");
const { q, one } = await import("./db.ts");
const { taoNha, taoBaMe, anhGia } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");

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
  const con = await g.taoCon(fam, { ten: "Bảo Anh" });
  const viec = await nv.taoNv(fam, { ten: "Dọn phòng", diem: 10, nhom: "viec_nha", bang_chung: "anh", toi_da_ngay: 9 });
  let hat = 0;
  const nop = async () => {
    const s = await nv.batDau(con, viec);
    await nv.nop(con, s, { anh: [anhGia(`truoc-${++hat}`), anhGia(`sau-${hat}`)] });
    return s;
  };
  return { fam, bm, con, nop, tokBm: await taoPhien(bm) };
}

test("#1158: bằng chứng trả đúng thứ tự Con gửi (ảnh trước → sau)", async () => {
  const { nop, tokBm } = await nha();
  const s = await nop();
  const ds = (await m(tokBm, `luot/${s}/bang-chung`)).body.ds;
  assert.deepEqual(ds.map((a: { base64: string }) => Buffer.from(a.base64, "base64").toString()), ["\x89PNG-gia-truoc-1", "\x89PNG-gia-sau-1"]);
});

test("Ba Mẹ xoá ảnh lượt đã duyệt: hết bằng chứng, lượt còn tên việc + sao + anh_xoa_luc; chờ duyệt / nhà khác / Chỉ trông con bị chặn", async () => {
  const { fam, bm, nop, tokBm } = await nha();
  const s = await nop();
  assert.equal((await m(tokBm, `luot/${s}/bang-chung`)).body.ds.length, 2);
  let r = await m(tokBm, `luot/${s}/xoa-anh`, {});
  assert.deepEqual([r.status, r.body.error], [409, "chua_duyet"], "lượt chờ duyệt không xoá được ảnh");
  await nv.duyet(fam, s, bm);

  const tg = await taoPhien(await taoBaMe(fam, "Bà", "trong_giup"));
  assert.deepEqual([(await m(tg, `luot/${s}/xoa-anh`, {})).status], [403], "Chỉ trông con không xoá ảnh");
  const khac = await taoNha("Hoa");
  assert.equal((await m(await taoPhien(khac.bm), `luot/${s}/xoa-anh`, {})).status, 404, "Ba Mẹ nhà khác không thấy lượt");
  assert.equal((await m(tokBm, `luot/${s}/bang-chung`)).body.ds.length, 2, "các lần bị chặn không đụng ảnh");

  r = await m(tokBm, `luot/${s}/xoa-anh`, {});
  assert.deepEqual([r.status, r.body.ok, r.body.soTep], [200, true, 2]);
  assert.equal((await m(tokBm, `luot/${s}/bang-chung`)).body.ds.length, 0);
  const ct = (await m(tokBm, `luot/${s}`)).body;
  assert.deepEqual([ct.ten, ct.diem, ct.trang_thai, !!ct.anh_xoa_luc], ["Dọn phòng", 10, "duoc_duyet", true]);
  const e = await one<{ n: number; rong: number }>(`select count(*)::int as n, count(*) filter (where octet_length(du_lieu) = 0)::int as rong from evidence where submission_id = $1`, [s]);
  assert.deepEqual([e!.n, e!.rong], [2, 2], "nội dung tệp bị xoá, chỉ còn mã băm");
  assert.ok((await one(`select 1 from events where loai = 'xoa_anh_bang_chung' and chi_tiet->>'sub' = $1`, [s])), "ghi nhật ký");
  r = await m(tokBm, `luot/${s}/xoa-anh`, {});
  assert.deepEqual([r.status, r.body.soTep], [200, 0], "gọi lại vô hại");
  r = await m(tokBm, `luot/${s}/hoan-tac`, {});
  assert.deepEqual([r.status, r.body.error], [409, "anh_da_xoa"], "đã xoá ảnh thì không hoàn tác duyệt (còn trong 30 giây)");
});

test("cron qua-han xoá ảnh lượt đã kết thúc quá 60 ngày kể từ lúc duyệt; lượt chờ duyệt / chưa tới hạn giữ nguyên; làm lại nộp ảnh mới thì lượt có ảnh lại", async () => {
  const { fam, bm, nop, tokBm } = await nha();
  assert.equal(nv.HAN_GIU_ANH_NGAY, 60);
  const cu = await nop(), moi = await nop(), tuChoi = await nop(), cho = await nop(), lamLai = await nop();
  await nv.duyet(fam, cu, bm); await nv.duyet(fam, moi, bm);
  await nv.tuChoi(fam, tuChoi, bm, "Ảnh mờ");
  await nv.nhoLamLai(fam, lamLai, bm);
  await q(`update submissions set duyet_luc = '2026-01-01T03:00:00Z' where id = any($1::text[])`, [[cu, tuChoi, lamLai]]);
  await q(`update submissions set duyet_luc = '2026-02-01T03:00:00Z' where id = $1`, [moi]);
  await q(`update submissions set nop_luc = '2026-01-01T03:00:00Z' where id = $1`, [cho]);

  assert.equal(await nv.xoaAnhQuaHan(new Date("2026-03-01T03:00:00Z")), 0, "59 ngày: chưa xoá");
  const r = await nv.quetQuaHan(new Date("2026-03-02T03:00:01Z"));
  assert.deepEqual([r.anhXoa, r.loi], [3, 0], "lượt duyệt + từ chối + nhờ làm lại quá 60 ngày");
  for (const [id, con] of [[cu, 0], [tuChoi, 0], [lamLai, 0], [moi, 2], [cho, 2]] as const)
    assert.equal((await m(tokBm, `luot/${id}/bang-chung`)).body.ds.length, con, id);
  const ct = (await m(tokBm, `luot/${cu}`)).body;
  assert.deepEqual([ct.ten, ct.diem, new Date(ct.anh_xoa_luc).toISOString()], ["Dọn phòng", 10, "2026-03-02T03:00:01.000Z"]);
  assert.equal((await m(tokBm, `luot/${moi}`)).body.anh_xoa_luc, null);
  assert.equal(await nv.xoaAnhQuaHan(new Date("2026-03-02T03:00:01Z")), 0, "chạy lặp không xoá lại");
  assert.equal(await nv.xoaAnhQuaHan(new Date("2026-04-03T00:00:00Z")), 1, "lượt duyệt 01/02 tới hạn");
  // bé nộp lại vào lượt «nhờ làm lại» đã bị dọn ảnh ⇒ ảnh mới hiện, anh_xoa_luc bỏ, «Chờ duyệt» chỉ đếm ảnh mới
  await nv.nop((await one<{ child_id: string }>(`select child_id from submissions where id = $1`, [lamLai]))!.child_id, lamLai, { anh: [anhGia("lam-lai-moi")] });
  assert.equal((await m(tokBm, `luot/${lamLai}`)).body.anh_xoa_luc, null);
  assert.equal((await m(tokBm, `luot/${lamLai}/bang-chung`)).body.ds.length, 1);
  assert.equal((await m(tokBm, "cho-duyet")).body.nhiemVu.find((x: any) => x.id === lamLai).so_anh, 1);
});

test("ảnh đã xoá vẫn nhận ra khi bé nộp lại đúng ảnh cũ (giữ mã băm)", async () => {
  const { fam, bm, con, tokBm } = await nha();
  const viec = await nv.taoNv(fam, { ten: "Tưới cây", diem: 5, nhom: "viec_nha", bang_chung: "anh", toi_da_ngay: 9 });
  const s1 = await nv.batDau(con, viec);
  await nv.nop(con, s1, { anh: [anhGia("cay")] });
  await nv.duyet(fam, s1, bm);
  await m(tokBm, `luot/${s1}/xoa-anh`, {});
  const s2 = await nv.batDau(con, viec);
  assert.equal((await nv.nop(con, s2, { anh: [anhGia("cay")] })).nghi_trung, true);
});
