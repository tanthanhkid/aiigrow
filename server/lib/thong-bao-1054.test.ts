// #1054: bấm thông báo / «Cần Ba Mẹ để ý» mở Chờ duyệt kèm id đúng mục (?xin= lời xin · ?nop= bài nộp · ?qua= quà chờ trao); lời xin gộp (#962)
// mang `gop_ids` để id của lần xin cũ vẫn tìm ra dòng; sự kiện cũ chưa ghi id ⇒ ?con=<bé>. Mốc giờ truyền vào.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const g = await import("./gia-dinh.ts");
const yc = await import("./yeu-cau.ts");
const nv = await import("./nhiem-vu.ts");
const cdy = await import("./can-de-y.ts");
const { q, newId } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");

const m = async (tok: string, duong: string) => {
  const r = await xuLyM(new Request(`http://x/api/m/${duong}`, { headers: { authorization: `Bearer ${tok}` } }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};

test("#1054: thông báo lời xin / bài nộp và «Cần Ba Mẹ để ý» dẫn tới đúng mục ở Chờ duyệt", async () => {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const an = await g.taoCon(fam, { ten: "An" });
  const binh = await g.taoCon(fam, { ten: "Bình" });
  const now = new Date();
  const x1 = await yc.guiYeuCau(binh, null, { loai: "mo_web", giaTri: "ntp.msn.com" }, new Date(now.getTime() - 120_000));
  const x2 = await yc.guiYeuCau(an, null, { loai: "cai_app", giaTri: "Notepad" }, new Date(now.getTime() - 60_000));
  // bài nộp chờ duyệt qua đúng đường nộp (ghi sự kiện nop_nhiem_vu)
  const task = newId();
  await q(`insert into tasks(id, family_id, ten, diem, bang_chung) values ($1,$2,'Rửa chén',10,'xong')`, [task, fam]);
  const sub = { id: await nv.batDau(an, task) };
  await nv.nop(an, sub.id, {});
  const quaId = newId();
  await q(`insert into redemptions(id, child_id, ten, loai, diem, trang_thai) values ($1,$2,'Đi ăn kem','khac',30,'giu')`, [quaId, binh]);

  const tb = (await m(tok, "thong-bao")).body;
  const dong = (chu: string) => tb.ds.find((x: { tieu: string }) => x.tieu.includes(chu));
  assert.equal(dong("ntp.msn.com")?.den, `/cho-duyet?xin=${x1.id}`);
  assert.equal(dong("Notepad")?.den, `/cho-duyet?xin=${x2.id}`);
  assert.equal(dong("vừa nộp «Rửa chén»")?.den, `/cho-duyet?nop=${sub.id}`);

  const c = await cdy.canDeY(fam);
  const theo = (id: string) => c.ds.find((x) => x.id === id)?.den;
  assert.equal(theo(`con_xin:${x1.id}`), `/cho-duyet?xin=${x1.id}`);
  assert.equal(theo(`con_xin:${x2.id}`), `/cho-duyet?xin=${x2.id}`);
  assert.equal(theo(`nop_bai:${sub.id}`), `/cho-duyet?nop=${sub.id}`);
  assert.equal(theo(`qua:${quaId}`), `/cho-duyet?qua=${quaId}`);

  // Chờ duyệt có đúng các id đó (màn dùng chúng để cuộn tới)
  const cd = (await m(tok, "cho-duyet")).body;
  assert.ok(cd.yeuCau.some((y: { id: string }) => y.id === x1.id) && cd.nhiemVu.some((y: { id: string }) => y.id === sub.id));
});

test("#1054: Bình xin cùng trang hai lần ⇒ một dòng, gop_ids có cả hai id (thông báo lần đầu vẫn tìm ra)", async () => {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const binh = await g.taoCon(fam, { ten: "Bình" });
  // hai lời xin cùng trang đang chờ (máy cũ gửi hai lần — guiYeuCau tự gộp lời xin mới nên chèn thẳng như #962)
  const xin = async (phutTruoc: number) => {
    const id = newId();
    await q(`insert into requests(id, child_id, loai, gia_tri, ly_do, created_at, het_han)
             values ($1,$2,'mo_web','youtube.com','', now() - make_interval(mins => $3), now() + interval '1 day')`, [id, binh, phutTruoc]);
    return { id };
  };
  const a = await xin(10), b = await xin(1);
  const cd = (await m(tok, "cho-duyet")).body;
  const dongYt = cd.yeuCau.filter((y: { gia_tri: string }) => y.gia_tri === "youtube.com");
  assert.equal(dongYt.length, 1);
  assert.deepEqual([...dongYt[0].gop_ids].sort(), [a.id, b.id].sort());
});

test("#1054: sự kiện cũ chưa ghi id ⇒ ?con=<bé>; nhiều bài nộp gộp một dòng ⇒ ?con=<bé>", async () => {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const an = await g.taoCon(fam, { ten: "An" });
  const t0 = Date.now() - 300_000;
  const sk = (loai: string, chi: Record<string, unknown>, luc: number) =>
    q(`insert into events(id, family_id, child_id, loai, chi_tiet, created_at) values ($1,$2,$3,$4,$5::text::jsonb,$6::timestamptz)`,
      [newId(), fam, an, loai, JSON.stringify(chi), new Date(luc).toISOString()]);
  await sk("gui_yeu_cau", { loai: "mo_web", gia_tri: "vnexpress.net" }, t0);
  await sk("nop_nhiem_vu", { luot: "s1", ten: "Đọc sách" }, t0 + 60_000);
  await sk("nop_nhiem_vu", { luot: "s2", ten: "Tưới cây" }, t0 + 120_000);
  const tb = (await m(tok, "thong-bao")).body;
  assert.equal(tb.ds.find((x: { tieu: string }) => x.tieu.includes("vnexpress.net"))?.den, `/cho-duyet?con=${an}`);
  const gop = tb.ds.find((x: { tieu: string }) => x.tieu.includes("vừa nộp 2 nhiệm vụ"));
  assert.equal(gop?.den, `/cho-duyet?con=${an}`);
});
