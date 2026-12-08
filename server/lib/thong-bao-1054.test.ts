// #1054: bấm thông báo / «Cần Ba Mẹ để ý» mở Chờ duyệt kèm id đúng mục (?xin= lời xin · ?nop= bài nộp · ?qua= quà chờ trao); lời xin gộp (#962)
// mang `gop_ids` để id của lần xin cũ vẫn tìm ra dòng; sự kiện cũ chưa ghi id ⇒ ?con=<bé>. Mốc giờ truyền vào.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const tb = await import("./thong-bao.ts");
const g = await import("./gia-dinh.ts");
const yc = await import("./yeu-cau.ts");
const nv = await import("./nhiem-vu.ts");
const cdy = await import("./can-de-y.ts");
const { q, one, newId } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
type BaMe = Parameters<typeof tb.dsThongBao>[0];

const NOW = new Date("2026-12-08T03:00:00.000Z");   // mốc cố định (10:00 giờ VN)
const truoc = (phut: number) => new Date(NOW.getTime() - phut * 60_000);
const baMe = async (id: string) => (await one<BaMe>(`select * from parents where id = $1`, [id]))!;
const thongBao = async (bm: string) => (await tb.dsThongBao(await baMe(bm), NOW)).ds as { tieu: string; den: string }[];

test("#1054: thông báo lời xin / bài nộp và «Cần Ba Mẹ để ý» dẫn tới đúng mục ở Chờ duyệt", async () => {
  const { fam, bm } = await taoNha();
  const an = await g.taoCon(fam, { ten: "An" });
  const binh = await g.taoCon(fam, { ten: "Bình" });
  const x1 = await yc.guiYeuCau(binh, null, { loai: "mo_web", giaTri: "ntp.msn.com" }, truoc(2));
  const x2 = await yc.guiYeuCau(an, null, { loai: "cai_app", giaTri: "Notepad" }, truoc(1));
  // bài nộp chờ duyệt qua đúng đường nộp (ghi sự kiện nop_nhiem_vu)
  const task = newId();
  await q(`insert into tasks(id, family_id, ten, diem, bang_chung) values ($1,$2,'Rửa chén',10,'xong')`, [task, fam]);
  const sub = { id: newId() };   // lượt «đang làm» bắt đầu từ mốc cố định (batDau lấy giờ máy chủ thật)
  await q(`insert into submissions(id, task_id, child_id, trang_thai, bat_dau_luc) values ($1,$2,$3,'dang_lam',$4::timestamptz)`, [sub.id, task, an, truoc(30).toISOString()]);
  await nv.nop(an, sub.id, {}, truoc(1));
  const quaId = newId();
  await q(`insert into redemptions(id, child_id, ten, loai, diem, trang_thai) values ($1,$2,'Đi ăn kem','khac',30,'giu')`, [quaId, binh]);

  const ds = await thongBao(bm);
  const dong = (chu: string) => ds.find((x) => x.tieu.includes(chu));
  assert.equal(dong("ntp.msn.com")?.den, `/cho-duyet?xin=${x1.id}`);
  assert.equal(dong("Notepad")?.den, `/cho-duyet?xin=${x2.id}`);
  assert.equal(dong("vừa nộp «Rửa chén»")?.den, `/cho-duyet?nop=${sub.id}`);

  const c = await cdy.canDeY(fam, NOW);
  const theo = (id: string) => c.ds.find((x) => x.id === id)?.den;
  assert.equal(theo(`con_xin:${x1.id}`), `/cho-duyet?xin=${x1.id}`);
  assert.equal(theo(`con_xin:${x2.id}`), `/cho-duyet?xin=${x2.id}`);
  assert.equal(theo(`nop_bai:${sub.id}`), `/cho-duyet?nop=${sub.id}`);
  assert.equal(theo(`qua:${quaId}`), `/cho-duyet?qua=${quaId}`);

  // Chờ duyệt có đúng các id đó (màn dùng chúng để cuộn tới)
  const cho = await yc.dsChoYc(fam, NOW, { ghi: false }), nop = await nv.choDuyet(fam);
  assert.ok(cho.some((y) => y.id === x1.id) && nop.some((y) => y.id === sub.id));
});

test("#1054: Bình xin cùng trang hai lần ⇒ một dòng, gop_ids có cả hai id (thông báo lần đầu vẫn tìm ra)", async () => {
  const { fam, bm } = await taoNha();
  const binh = await g.taoCon(fam, { ten: "Bình" });
  // hai lời xin cùng trang đang chờ (máy cũ gửi hai lần — guiYeuCau tự gộp lời xin mới nên chèn thẳng như #962)
  const xin = async (phutTruoc: number) => {
    const id = newId();
    await q(`insert into requests(id, child_id, loai, gia_tri, ly_do, created_at, het_han)
             values ($1,$2,'mo_web','youtube.com','', $3::timestamptz, $4::timestamptz)`, [id, binh, truoc(phutTruoc).toISOString(), truoc(-1440).toISOString()]);
    return { id };
  };
  const a = await xin(10), b = await xin(1);
  const dongYt = (await yc.dsChoYc(fam, NOW, { ghi: false })).filter((y) => y.gia_tri === "youtube.com");
  assert.equal(dongYt.length, 1);
  assert.deepEqual([...dongYt[0].gop_ids].sort(), [a.id, b.id].sort());
});

test("#1054: sự kiện cũ chưa ghi id ⇒ ?con=<bé>; nhiều bài nộp gộp một dòng ⇒ ?con=<bé>", async () => {
  const { fam, bm } = await taoNha();
  const an = await g.taoCon(fam, { ten: "An" });
  const t0 = truoc(5).getTime();
  const sk = (loai: string, chi: Record<string, unknown>, luc: number) =>
    q(`insert into events(id, family_id, child_id, loai, chi_tiet, created_at) values ($1,$2,$3,$4,$5::text::jsonb,$6::timestamptz)`,
      [newId(), fam, an, loai, JSON.stringify(chi), new Date(luc).toISOString()]);
  await sk("gui_yeu_cau", { loai: "mo_web", gia_tri: "vnexpress.net" }, t0);
  await sk("nop_nhiem_vu", { luot: "s1", ten: "Đọc sách" }, t0 + 60_000);
  await sk("nop_nhiem_vu", { luot: "s2", ten: "Tưới cây" }, t0 + 120_000);
  const ds = await thongBao(bm);
  assert.equal(ds.find((x) => x.tieu.includes("vnexpress.net"))?.den, `/cho-duyet?con=${an}`);
  const gop = ds.find((x) => x.tieu.includes("vừa nộp 2 nhiệm vụ"));
  assert.equal(gop?.den, `/cho-duyet?con=${an}`);
});
