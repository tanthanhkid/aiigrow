import { test } from "node:test";
import assert from "node:assert/strict";
import { HAN_GIU_MS, idViec, taoHang, type BaiNop, type KhoHang, type ViecCho } from "./hang-cho-nop.ts";

const T0 = Date.UTC(2026, 11, 8, 8, 0);          // mốc cố định — không dùng đồng hồ thật
const BAI: BaiNop = { anh: [{ mime: "image/jpeg", base64: "AAAA" }], ghiChu: "rửa chén" };

/** Kho giả mô phỏng bộ nhớ bền: `dia` sống qua «tắt app» (tạo hàng mới trên cùng dia). */
function khoGia(dia = new Map<string, ViecCho>(), o: { ghiLoi?: boolean } = {}): KhoHang & { dia: Map<string, ViecCho> } {
  return {
    dia,
    doc: async () => [...dia.values()].map((v) => structuredClone(v)),
    ghi: async (v) => { if (o.ghiLoi) throw new Error("đầy bộ nhớ"); dia.set(v.id, structuredClone(v)); },
    xoa: async (id) => { dia.delete(id); },
  };
}
const loi = (ma: string, status: number) => Object.assign(new Error(ma), { ma, status });

test("ghi bền: tắt app (hàng mới cùng bộ nhớ) vẫn còn bài, mở lại có mạng thì gửi bằng phiên của bé", async () => {
  const kho = khoGia();
  const h1 = taoHang(kho);
  assert.equal(await h1.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI }), true);
  assert.equal(kho.dia.size, 1);

  const h2 = taoHang(khoGia(kho.dia));             // app mở lại: RAM trống, đọc từ bộ nhớ
  await h2.nap();
  assert.equal(h2.so(), 1);
  const gui: [string, string | null][] = [];
  const con = await h2.gui(async (luot, bai, token) => { gui.push([luot, token]); assert.deepEqual(bai, BAI); }, { token: "tok-a", con: "c1" }, T0 + 60_000);
  assert.equal(con, 0);
  assert.deepEqual(gui, [["l9", null]]);           // token lúc nộp = phiên đang dùng ⇒ gửi qua client kid
  assert.equal(kho.dia.size, 0);
});

test("ghi bền lỗi ⇒ báo false (màn không hứa «không mất») nhưng bài vẫn gửi được khi app còn mở", async () => {
  const h = taoHang(khoGia(new Map(), { ghiLoi: true }));
  assert.equal(await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI }), false);
  assert.equal(h.so(), 1);
  assert.equal(await h.gui(async () => {}, { token: "tok-a", con: "c1" }, T0), 0);
});

test("mất mạng lúc gửi lại ⇒ giữ cả hàng", async () => {
  const kho = khoGia();
  const h = taoHang(kho);
  await h.them({ luot: "l1", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  await h.them({ luot: "l2", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  let lan = 0;
  assert.equal(await h.gui(async () => { lan++; throw loi("mat_mang", 0); }, { token: "tok-a", con: "c1" }, T0), 2);
  assert.equal(lan, 1);
  assert.equal(kho.dia.size, 2);
});

test("đổi bé: bài của bé trước gửi bằng token của bé đó, không bằng phiên bé đang dùng", async () => {
  const h = taoHang(khoGia());
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  const gui: (string | null)[] = [];
  assert.equal(await h.gui(async (_l, _b, token) => { gui.push(token); }, { token: "tok-b", con: "c2" }, T0), 0);
  assert.deepEqual(gui, ["tok-a"]);
});

test("đổi bé, token cũ bị từ chối (bé đã ra) ⇒ giữ bài; bé vào lại (token mới, cùng bé) ⇒ gửi bằng phiên mới", async () => {
  const kho = khoGia();
  const h = taoHang(kho);
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  assert.equal(await h.gui(async () => { throw loi("token_sai", 401); }, { token: "tok-b", con: "c2" }, T0), 1);
  assert.equal(kho.dia.size, 1);                   // không bỏ bài, không gửi bằng phiên bé c2
  const gui: (string | null)[] = [];
  assert.equal(await h.gui(async (_l, _b, token) => { gui.push(token); }, { token: "tok-a2", con: "c1" }, T0 + 3_600_000), 0);
  assert.deepEqual(gui, [null]);
});

test("nộp lúc chưa biết bé ⇒ biết bé của token thì gắn; đổi bé rồi bé vào lại vẫn gửi bằng phiên của bé", async () => {
  const kho = khoGia();
  const h = taoHang(kho);
  await h.them({ luot: "l9", con: null, token: "tok-a", luc: T0, bai: BAI });
  await h.ganCon("tok-a", "c1");
  assert.equal([...kho.dia.values()][0].con, "c1");
  assert.equal(await h.gui(async () => { throw loi("token_sai", 401); }, { token: "tok-b", con: "c2" }, T0), 1);
  const gui: (string | null)[] = [];
  assert.equal(await h.gui(async (_l, _b, token) => { gui.push(token); }, { token: "tok-a2", con: "c1" }, T0), 0);
  assert.deepEqual(gui, [null]);
});

test("bé khác đang dùng, bài không có token ⇒ không gửi bằng phiên bé khác", async () => {
  const h = taoHang(khoGia());
  await h.them({ luot: "l9", con: "c1", token: null, luc: T0, bai: BAI });
  let lan = 0;
  assert.equal(await h.gui(async () => { lan++; }, { token: "tok-b", con: "c2" }, T0), 1);
  assert.equal(lan, 0);
});

test("hết phiên đang dùng (401) ⇒ dừng, giữ bài; lỗi nghiệp vụ ⇒ bỏ; máy chủ 5xx ⇒ giữ, thử bài sau", async () => {
  const kho = khoGia();
  const h = taoHang(kho);
  await h.them({ luot: "l1", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  await h.them({ luot: "l2", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  assert.equal(await h.gui(async () => { throw loi("het_phien", 401); }, { token: "tok-a", con: "c1" }, T0), 2);
  const kq = await h.gui(async (luot) => { throw luot === "l1" ? loi("loi", 500) : loi("da_nop", 409); }, { token: "tok-a", con: "c1" }, T0);
  assert.equal(kq, 1);
  assert.deepEqual([...kho.dia.keys()], [idViec("l1", "c1")]);
});

test("nộp lại cùng lượt thay bài cũ; bài quá hạn giữ ⇒ bỏ", async () => {
  const kho = khoGia();
  const h = taoHang(kho);
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0 + 1000, bai: { anh: [] } });
  assert.equal(h.so(), 1);
  let lan = 0;
  assert.equal(await h.gui(async () => { lan++; }, { token: "tok-b", con: "c2" }, T0 + 1000 + HAN_GIU_MS + 1), 0);
  assert.equal(lan, 0);
  assert.equal(kho.dia.size, 0);
});

test("gọi gửi chồng nhau (màn + AppState) dùng chung một lượt, không gửi trùng", async () => {
  const h = taoHang(khoGia());
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  let lan = 0;
  const g = async () => { lan++; await new Promise((r) => setTimeout(r, 5)); };
  const [a, b] = await Promise.all([h.gui(g, { token: "tok-a", con: "c1" }, T0), h.gui(g, { token: "tok-a", con: "c1" }, T0)]);
  assert.deepEqual([a, b, lan], [0, 0, 1]);
});

test("id an toàn cho tên tệp / khoá SecureStore", () => {
  assert.equal(idViec("a/b c", "c1"), "c1_a_b_c");
  assert.equal(idViec("l9", null), "x_l9");
});
