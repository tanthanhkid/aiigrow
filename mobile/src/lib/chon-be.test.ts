// #1134: bé đang chọn + «Cả nhà» dùng chung mọi tab; app nhớ qua lần mở lại bằng kho bền (SecureStore) — chon-be.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { _datLai, camKhoBen, datBeDangChon, datCaNha, denThongBao, docBeDangChon, docCaNha, ngheBeDangChon, type KhoBen } from "./chon-be.ts";

const khoGia = (dau: Record<string, string> = {}) => {
  const m = new Map(Object.entries(dau));
  const k: KhoBen & { m: Map<string, string> } = { m, doc: async (x) => m.get(x) ?? null, ghi: async (x, v) => { m.set(x, v); } };
  return k;
};

test("Cả nhà giữ bé đang chọn; chọn bé thì thoát Cả nhà", () => {
  _datLai();
  assert.equal(docCaNha(), true, "máy mới: Chờ duyệt mở ra «Cả nhà» như chuông");
  let lan = 0;
  const bo = ngheBeDangChon(() => { lan++; });
  datBeDangChon("c2");
  assert.equal(docBeDangChon(), "c2");
  assert.equal(docCaNha(), false);
  datCaNha(true);
  assert.equal(docCaNha(), true);
  assert.equal(docBeDangChon(), "c2", "Cả nhà không xoá bé trước đó (tab không có chế độ tổng vẫn hiện c2)");
  datBeDangChon("c1");
  assert.equal(docCaNha(), false, "chọn một bé (chip / thông báo) ⇒ hết Cả nhà ở mọi tab");
  datBeDangChon("c1");   // không đổi ⇒ không báo lại
  assert.equal(lan, 3);
  bo();
});

test("app: mở lại app đọc bé + Cả nhà từ kho bền, ghi lại khi đổi", async () => {
  _datLai();
  const k = khoGia({ "aiigrow.be-dang-chon": "c3", "aiigrow.be-dang-chon.ca-nha": "0" });
  await camKhoBen(k);
  assert.equal(docBeDangChon(), "c3");
  assert.equal(docCaNha(), false);
  datBeDangChon("c2");
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(k.m.get("aiigrow.be-dang-chon"), "c2");
  assert.equal(k.m.get("aiigrow.be-dang-chon.ca-nha"), "0");
});

test("app: Ba Mẹ đã chọn bé trước khi kho bền đọc xong ⇒ lựa chọn mới thắng", async () => {
  _datLai();
  const k = khoGia({ "aiigrow.be-dang-chon": "c3" });
  const cho = camKhoBen(k);
  datBeDangChon("c1");
  await cho;
  assert.equal(docBeDangChon(), "c1");
});

test("app: kho bền trống / lỗi ⇒ không đổi gì", async () => {
  _datLai();
  await camKhoBen({ doc: async () => { throw new Error("hỏng"); }, ghi: async () => {} });
  assert.equal(docBeDangChon(), null);
  assert.equal(docCaNha(), true);
});

test("tin quà «/diem-qua» mở thẳng phần Quà; đường khác giữ nguyên", () => {
  assert.equal(denThongBao("/diem-qua"), "/diem-qua?phan=qua");
  assert.equal(denThongBao("/diem-qua", "c2"), "/diem-qua?con=c2&phan=qua", "tin của bé nào mở quà của bé đó");
  assert.equal(denThongBao("/cho-duyet?xin=y1"), "/cho-duyet?xin=y1");
  assert.equal(denThongBao("/quy"), "/quy");
});
