// #1460 «Khoe Ba Mẹ»: Con gửi hình chụp lẫn hình chọn từ thư viện — đúng thứ tự, lưu nguồn từng hình, hình thư viện đã gửi trước vẫn bị gắn nghi_trung.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyCon } = await import("./api-con.ts");
const nv = await import("./nhiem-vu.ts");
const g = await import("./gia-dinh.ts");
const { q } = await import("./db.ts");
const { taoNha, anhGia } = await import("./test-fixtures/nha.ts");

const k = async (tok: string, duong: string, body: unknown) => {
  const r = await xuLyCon(new Request(`http://x/api/kid/${duong}`, { method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify(body) }), duong.split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const bangChung = (luot: string) => q<{ nguon: string | null; du_lieu: Buffer }>(`select nguon, du_lieu from evidence where submission_id = $1 order by chup_luc`, [luot]);

test("trộn thư viện + chụp: đủ 3 hình đúng thứ tự, lưu nguồn; nguồn thiếu / lạ ⇒ null", async () => {
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Ken" });
  const tok = (await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop của Ken")).token as string;
  const t = await nv.taoNv(fam, { ten: "Dọn phòng", diem: 10, nhom: "viec_nha", toi_da_ngay: 5 });
  const l1 = (await k(tok, `nhiem-vu/${t}/bat-dau`, {})).body.luot as string;
  const r = await k(tok, `luot/${l1}/nop`, { cach: "anh", ghiChu: "Con xếp sách rồi ạ",
    anh: [{ ...anhGia("a"), nguon: "thu_vien" }, { ...anhGia("b"), nguon: "thu_vien" }, { ...anhGia("c"), nguon: "chup" }] });
  assert.deepEqual([r.status, r.body.trang_thai, r.body.nghi_trung], [200, "cho_duyet", false]);
  const ds = await bangChung(l1);
  assert.deepEqual(ds.map((x) => x.nguon), ["thu_vien", "thu_vien", "chup"]);
  assert.deepEqual(ds.map((x) => Buffer.from(x.du_lieu).toString("base64")), ["a", "b", "c"].map((x) => anhGia(x).base64));
  assert.equal((await k(tok, `luot/${l1}/nop`, { cach: "anh", anh: [anhGia("a")] })).status, 409, "gửi lần hai cùng lượt ⇒ không thành bài thứ hai");
  assert.equal((await bangChung(l1)).length, 3);

  const l2 = (await k(tok, `nhiem-vu/${t}/bat-dau`, {})).body.luot as string;
  await k(tok, `luot/${l2}/nop`, { anh: [anhGia("d"), { ...anhGia("e"), nguon: "la" }] });
  assert.deepEqual((await bangChung(l2)).map((x) => x.nguon), [null, null]);
});

test("chọn từ thư viện hình đã gửi hôm trước ⇒ nghi_trung, «Duyệt cả» bỏ qua", async () => {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Bill" });
  const t = await nv.taoNv(fam, { ten: "Tưới cây", diem: 10, nhom: "viec_nha", toi_da_ngay: 5 });
  const l1 = await nv.batDau(con, t);
  await nv.nop(con, l1, { anh: [{ ...anhGia("cay"), nguon: "chup" }] });
  await nv.duyet(fam, l1, bm);
  const l2 = await nv.batDau(con, t);
  assert.equal((await nv.nop(con, l2, { anh: [{ ...anhGia("cay"), nguon: "thu_vien" }] })).nghi_trung, true);
  const boQua: string[] = [];
  assert.equal(await nv.duyetHangLoat(fam, [l2], bm, { boQua }), 0);
  assert.deepEqual(boQua, [l2]);
});
