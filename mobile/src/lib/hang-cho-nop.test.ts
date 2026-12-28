import { test } from "node:test";
import assert from "node:assert/strict";
import { HAN_GIU_HIEN_MS, HAN_GIU_MS, idViec, taoHang, type BaiNop, type KhoHang, type ViecCho } from "./hang-cho-nop.ts";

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
  assert.deepEqual(gui, [["l9", "tok-a"]]);        // token lúc nộp = phiên đang dùng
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
  assert.deepEqual(gui, ["tok-a2"]);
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
  assert.deepEqual(gui, ["tok-a2"]);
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

test("nộp lúc chưa biết bé → gắn bé → nộp lại cùng lượt ⇒ chỉ còn bài mới", async () => {
  const kho = khoGia();
  const h = taoHang(kho);
  await h.them({ luot: "l9", con: null, token: "tok-a", luc: T0, bai: BAI });
  await h.ganCon("tok-a", "c1");
  const moi: BaiNop = { anh: [{ mime: "image/jpeg", base64: "BBBB" }] };
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0 + 1000, bai: moi });
  assert.equal(h.so(), 1);
  assert.equal(kho.dia.size, 1);
  const gui: BaiNop[] = [];
  await h.gui(async (_l, bai) => { gui.push(bai); }, { token: "tok-a", con: "c1" }, T0 + 2000);
  assert.deepEqual(gui, [moi]);
});

test("nộp lại cùng lượt trong lúc đang gửi bài cũ ⇒ bài mới không bị xoá khi bài cũ gửi xong / bị từ chối", async () => {
  const kho = khoGia();
  const h = taoHang(kho);
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  let mo!: () => void;
  const cho = new Promise<void>((r) => (mo = r));
  let lan = 0;
  const p = h.gui(async () => { lan++; if (lan === 1) { await cho; throw loi("da_nop", 409); } }, { token: "tok-a", con: "c1" }, T0);
  await new Promise((r) => setTimeout(r, 0));
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0 + 1, bai: { anh: [] } });
  mo();
  await p;
  assert.equal(h.so(), 1);
  assert.equal(kho.dia.size, 1);
});

test("403 trên phiên đang dùng (proxy / cổng Wi‑Fi chặn) ⇒ dừng, giữ bài", async () => {
  const kho = khoGia();
  const h = taoHang(kho);
  await h.them({ luot: "l1", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  assert.equal(await h.gui(async () => { throw loi("loi", 403); }, { token: "tok-a", con: "c1" }, T0), 1);
  assert.equal(kho.dia.size, 1);
});

test("bài của bé đang dùng máy chủ mãi không nhận ⇒ quá 30 ngày thì bỏ", async () => {
  const h = taoHang(khoGia());
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  let lan = 0;
  assert.equal(await h.gui(async () => { lan++; throw loi("loi", 500); }, { token: "tok-a", con: "c1" }, T0 + HAN_GIU_HIEN_MS + 1), 0);
  assert.equal(lan, 0);
});

test("nộp lại cùng lượt mà ghi máy lỗi ⇒ bài cũ trên máy vẫn còn", async () => {
  const dia = new Map<string, ViecCho>();
  await taoHang(khoGia(dia)).them({ luot: "l9", con: null, token: "tok-a", luc: T0, bai: BAI });
  const h = taoHang(khoGia(dia, { ghiLoi: true }));
  assert.equal(await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0 + 1, bai: { anh: [] } }), false);
  assert.equal(dia.size, 1);
  assert.equal(h.so(), 1);
});

test("đồng hồ máy bị chỉnh tới trước > 7 ngày ⇒ bài của bé đang dùng vẫn gửi, không bị xoá", async () => {
  const h = taoHang(khoGia());
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  let lan = 0;
  assert.equal(await h.gui(async () => { lan++; }, { token: "tok-a", con: "c1" }, T0 + HAN_GIU_MS * 2), 0);
  assert.equal(lan, 1);
});

test("gọi gửi với phiên khác lúc đang gửi ⇒ chạy thêm một lượt bằng phiên mới", async () => {
  const h = taoHang(khoGia());
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  const token: (string | null)[] = [];
  const g = async (_l: string, _b: BaiNop, t: string | null) => { token.push(t); await new Promise((r) => setTimeout(r, 5)); if (t === "tok-a") throw loi("token_sai", 401); };
  const [a, b] = await Promise.all([h.gui(g, { token: "tok-b", con: null }, T0), h.gui(g, { token: "tok-b", con: "c1" }, T0)]);
  assert.deepEqual([a, b], [1, 0]);
  assert.deepEqual(token, ["tok-a", "tok-b"]);
});

const KH = { id: "kh2", viec: "a1", ten: "Tưới cây" }, BE = { token: "tok-a", con: "c1" };
const quaHan = Object.assign(loi("qua_han", 409), { message: "Kế hoạch đã hết hạn" });

test("#1465 bài kế hoạch bị từ chối ⇒ giữ lý do (không giữ hình), không gửi nữa, tắt app vẫn còn; con đọc rồi thì bỏ", async () => {
  const kho = khoGia(), h = taoHang(kho);
  await h.them({ luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI, keHoach: KH });
  assert.equal(await h.gui(async () => { throw quaHan; }, BE, T0), 0, "không còn tính là bài đang chờ");
  const h2 = taoHang(khoGia(kho.dia));
  await h2.nap();
  assert.equal(h2.so(), 0);
  const [v] = h2.cuaKeHoach(BE);
  assert.deepEqual([v.loi, v.bai, v.keHoach], [{ ma: "qua_han", cau: "Kế hoạch đã hết hạn" }, { anh: [] }, KH]);
  assert.deepEqual(h2.cuaKeHoach({ token: "tok-b", con: "c2" }), [], "bé khác trên cùng máy không thấy");
  let lan = 0;
  await h2.gui(async () => { lan++; }, BE, T0);
  assert.equal(lan, 0);
  await h2.daDoc(v.id);
  assert.equal(h2.cuaKeHoach(BE).length + kho.dia.size, 0);
});

test("#1465 da_nop = lần gửi trước đã vào ⇒ bỏ im lặng; nhiệm vụ mỗi ngày bị từ chối vẫn bỏ như cũ", async () => {
  const kho = khoGia(), h = taoHang(kho);
  await h.them({ luot: "l1", con: "c1", token: "tok-a", luc: T0, bai: BAI, keHoach: KH });
  await h.them({ luot: "l2", con: "c1", token: "tok-a", luc: T0, bai: BAI });
  assert.equal(await h.gui(async (luot) => { throw luot === "l1" ? loi("da_nop", 409) : quaHan; }, BE, T0), 0);
  assert.equal(h.cuaKeHoach(BE).length + kho.dia.size, 0);
});

test("#1465 «Con biết rồi» không xoá bài còn chờ mạng; gửi lại cùng lượt thì thay lời báo cũ", async () => {
  const h = taoHang(khoGia()), v = { luot: "l9", con: "c1", token: "tok-a", luc: T0, bai: BAI, keHoach: KH };
  await h.them(v);
  await h.daDoc(idViec("l9", "c1"));
  assert.equal(h.so(), 1);
  await h.gui(async () => { throw quaHan; }, BE, T0);
  await h.them({ ...v, luc: T0 + 1 });
  assert.deepEqual([h.so(), h.cuaKeHoach(BE).length, h.cuaKeHoach(BE)[0].loi], [1, 1, undefined]);
});

test("#1465 nộp lại được đúng lượt đó ⇒ bỏ lời báo cũ; lượt khác, bé khác, bài còn chờ thì giữ", async () => {
  const kho = khoGia(), h = taoHang(kho), v = { con: "c1", token: "tok-a", luc: T0, bai: BAI, keHoach: KH };
  await h.them({ ...v, luot: "l1" });
  await h.them({ ...v, luot: "l2" });
  await h.gui(async () => { throw quaHan; }, BE, T0);
  await h.them({ ...v, luot: "l3" });
  await h.daVao("l1", { token: "tok-b", con: "c2" });
  assert.equal(h.cuaKeHoach(BE).length, 3);
  await h.daVao("l1", BE);
  await h.daVao("l3", BE);
  assert.deepEqual(h.cuaKeHoach(BE).map((x) => x.luot), ["l2", "l3"]);
  assert.equal(kho.dia.size, 2);
});

test("#1465 da_nop kèm trangThai: đã tới ⇒ bỏ im lặng; lượt đã đóng ⇒ giữ lời báo, không dùng câu «đã nộp rồi»; nhiệm vụ mỗi ngày luôn bỏ như cũ", async () => {
  for (const [trangThai, giu] of [["cho_duyet", false], ["duoc_duyet", false], ["tu_choi", true], ["het_han", true]] as const) {
    const kho = khoGia(), h = taoHang(kho);
    await h.them({ luot: "l1", con: "c1", token: "tok-a", luc: T0, bai: BAI, keHoach: KH });
    await h.them({ luot: "l2", con: "c1", token: "tok-a", luc: T0, bai: BAI });
    const e = Object.assign(loi("da_nop", 409), { message: "Con đã nộp rồi, đợi Ba Mẹ nhé", them: { trangThai } });
    assert.equal(await h.gui(async () => { throw e; }, BE, T0), 0);
    assert.deepEqual(h.cuaKeHoach(BE).map((x) => x.loi), giu ? [{ ma: "bai_dong", cau: "" }] : [], trangThai);
    assert.equal(kho.dia.size, giu ? 1 : 0, "bài nhiệm vụ mỗi ngày không để lại gì");
  }
});
