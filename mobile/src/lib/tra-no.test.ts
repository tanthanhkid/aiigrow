// node --test src/lib/tra-no.test.ts — #1055: cộng sao khi bé đang nợ ⇒ câu nói rõ phần trả nợ (toast + dòng Ví sao).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cauDieuChinh, cauTraNo, ghepTraNo, type DongSo } from "./tra-no.ts";

test("cauTraNo: còn nợ / trả hết / không trả nợ", () => {
  assert.equal(cauTraNo({ traNo: 10, no: 10, sao: 0 }), "10 sao dùng để trả nợ, còn nợ 10");
  assert.equal(cauTraNo({ traNo: 20, no: 0, sao: 5 }), "Trả hết nợ 20 sao, còn 5 sao");
  assert.equal(cauTraNo({ traNo: 1200, no: 3000, sao: 0 }), "1.200 sao dùng để trả nợ, còn nợ 3.000");
  assert.equal(cauTraNo({ traNo: 0, no: 10, sao: 0 }), null);
  assert.equal(cauTraNo({}), null);
});

test("cauDieuChinh: toast theo số máy chủ trả; trừ sao / máy chủ cũ ⇒ câu cũ", () => {
  assert.equal(cauDieuChinh(1, 10, "Bảo Anh", { soDu: 0, sao: 0, traNo: 10, no: 10 }), "Đã cộng 10 sao cho Bảo Anh · 10 sao dùng để trả nợ, còn nợ 10");
  assert.equal(cauDieuChinh(1, 25, "Bảo Anh", { soDu: 5, sao: 5, traNo: 20, no: 0 }), "Đã cộng 25 sao cho Bảo Anh · Trả hết nợ 20 sao, còn 5 sao");
  assert.equal(cauDieuChinh(1, 7, "Bin", { soDu: 12, sao: 12, traNo: 0, no: 0 }), "Đã cộng 7 sao cho Bin");
  assert.equal(cauDieuChinh(1, 7, "Bin", { soDu: 12 }), "Đã cộng 7 sao cho Bin");
  assert.equal(cauDieuChinh(-1, 15, "Bin", { soDu: 3, traNo: 0, no: 0 }), "Đã trừ 15 sao cho Bin");
});

const L = "2026-12-08T03:00:00.000Z", L2 = "2026-12-08T03:00:01.000Z", TRUOC = "2026-12-08T02:00:00.000Z";
test("ghepTraNo: dòng trả nợ đứng ngay trước khoản cộng (thứ tự máy chủ) ⇒ ghép; câu theo nợ / sao ngay sau lần cộng", () => {
  // mới nhất trước: cộng 15 (trả hết 10, còn 5) · cộng 10 (trả 10, còn nợ 10) · vay 20
  const ds: DongSo[] = [
    { id: "t2", delta: -10, loai: "tra_no", kieu: "tra_no", lyDo: "Trả nợ 10 sao · Sinh nhật", luc: L2 },
    { id: "c2", delta: 15, loai: "tay", kieu: "ba_me", lyDo: "Sinh nhật", luc: L2 },
    { id: "t1", delta: -10, loai: "tra_no", kieu: "tra_no", lyDo: "Trả nợ 10 sao · Thưởng ngoan", luc: L },
    { id: "c1", delta: 10, loai: "tay", kieu: "ba_me", lyDo: "Thưởng ngoan", luc: L },
    { id: "v", delta: 20, loai: "vay", kieu: "vay", lyDo: "Ba Mẹ cho vay 20 sao", luc: TRUOC },
  ];
  const { cong, traDaGhep } = ghepTraNo(ds, 0, 5);
  assert.deepEqual(cong.get("c2"), { tra: 10, cau: "Trả hết nợ 10 sao, còn 5 sao" });
  assert.deepEqual(cong.get("c1"), { tra: 10, cau: "10 sao dùng để trả nợ, còn nợ 10" });
  assert.deepEqual([...traDaGhep].sort(), ["t1", "t2"]);
  assert.equal(cong.has("v"), false, "tiền vay không trả nợ");
});

test("ghepTraNo: trả nợ lẻ (hoàn tác ⇒ nợ +N) hay khoản cộng không trả nợ ⇒ không ghép", () => {
  const ds: DongSo[] = [
    { id: "h", delta: 10, loai: "tra_no", kieu: "tra_no", lyDo: "Hoàn tác trả nợ 10 sao", luc: L },
    { id: "q", delta: 30, loai: "hoan", kieu: "qua", lyDo: "Hoàn quà", luc: L },
  ];
  const { cong, traDaGhep } = ghepTraNo(ds, 10, 30);
  assert.equal(cong.size, 0);
  assert.equal(traDaGhep.size, 0);
});

test("ghepTraNo: không gán phần trả nợ sang khoản cộng khác (cùng lý do cách 1 giây / cùng giao dịch khác lý do)", () => {
  // hai lần +10 «Thưởng» cách 1 giây, nợ 5: chỉ lần cũ (c1) trả nợ; lần mới (c2) không trả gì
  const a: DongSo[] = [
    { id: "c2", delta: 10, loai: "tay", kieu: "ba_me", lyDo: "Thưởng", luc: L2 },
    { id: "t1", delta: -5, loai: "tra_no", kieu: "tra_no", lyDo: "Trả nợ 5 sao · Thưởng", luc: L },
    { id: "c1", delta: 10, loai: "tay", kieu: "ba_me", lyDo: "Thưởng", luc: L },
  ];
  const ka = ghepTraNo(a, 0, 15);
  assert.equal(ka.cong.has("c2"), false);
  assert.deepEqual(ka.cong.get("c1"), { tra: 5, cau: "Trả hết nợ 5 sao, còn 5 sao" });
  // duyệt hai việc một lượt: chỉ A trả nợ 5 ⇒ B không nhận câu trả nợ
  const b: DongSo[] = [
    { id: "B", delta: 10, loai: "nhiem_vu", kieu: "nhiem_vu", lyDo: "Nhiệm vụ B", luc: L },
    { id: "tA", delta: -5, loai: "tra_no", kieu: "tra_no", lyDo: "Trả nợ 5 sao · Nhiệm vụ A", luc: L },
    { id: "A", delta: 10, loai: "nhiem_vu", kieu: "nhiem_vu", lyDo: "Nhiệm vụ A", luc: L },
  ];
  const kb = ghepTraNo(b, 0, 15);
  assert.equal(kb.cong.has("B"), false);
  assert.deepEqual(kb.cong.get("A"), { tra: 5, cau: "Trả hết nợ 5 sao, còn 5 sao" });
});
