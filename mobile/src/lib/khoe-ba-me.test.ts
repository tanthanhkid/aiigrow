// node --test src/lib/khoe-ba-me.test.ts — #1460: bảng trạng thái nút, màn mở khi bấm, bấm gửi hai lần chỉ một bài.
import { test } from "node:test";
import assert from "node:assert/strict";
import { duongKhoe, nutKhoe, taoKhoaGui } from "./khoe-ba-me.ts";

const viec = (o: Partial<Parameters<typeof nutKhoe>[0]> = {}) => ({ trang_thai_con: "san_sang" as const, dang_cho: 0, hom_nay: 0, toi_da_ngay: null, bang_chung: "anh", ...o });

test("bảng trạng thái nút", () => {
  const chu = (o: Partial<Parameters<typeof nutKhoe>[0]>) => nutKhoe(viec(o)).chu;
  assert.equal(chu({}), "Khoe Ba Mẹ");
  assert.equal(chu({ trang_thai_con: "dang_lam" }), "Khoe Ba Mẹ");
  assert.equal(chu({ trang_thai_con: "can_bo_sung" }), "Khoe Ba Mẹ");
  assert.equal(chu({ trang_thai_con: "can_bo_sung", dang_cho: 1 }), "Khoe Ba Mẹ", "nhờ làm lại đứng trước lượt khác đang chờ");
  assert.equal(chu({ dang_cho: 1, hom_nay: 1 }), "Chờ Ba Mẹ xem", "việc không đặt số lần, hôm nay đã gửi");
  assert.equal(chu({ hom_nay: 1 }), "Khoe Ba Mẹ", "không đặt số lần, bài đã duyệt ⇒ khoe tiếp");
  for (const toi_da_ngay of [null, 1, 3]) for (const trang_thai_con of ["san_sang", "dang_lam"] as const)
    assert.equal(chu({ dang_cho: 1, hom_nay: 0, toi_da_ngay, trang_thai_con }), "Khoe Ba Mẹ", "bài hôm qua chưa duyệt, hôm nay làm tiếp");
  assert.equal(chu({ dang_cho: 1, hom_nay: 1, trang_thai_con: "dang_lam" }), "Khoe Ba Mẹ", "có lượt dở ⇒ làm nốt");
  assert.equal(chu({ dang_cho: 1, hom_nay: 1, toi_da_ngay: 3 }), "Khoe Ba Mẹ", "3 lần/ngày, còn lượt");
  assert.equal(chu({ dang_cho: 3, hom_nay: 3, toi_da_ngay: 3, trang_thai_con: "du_hom_nay" }), "Chờ Ba Mẹ xem", "hết 3 lượt, còn bài chờ");
  assert.equal(chu({ dang_cho: 1, trang_thai_con: "du_tuan" }), "Chờ Ba Mẹ xem");
  assert.equal(chu({ trang_thai_con: "du_hom_nay", dang_cho: 1 }), "Chờ Ba Mẹ xem", "đã gửi đủ lượt nhưng chưa duyệt");
  for (const t of ["du_hom_nay", "du_tuan", "da_xong"] as const) assert.equal(chu({ trang_thai_con: t }), "Xong");
  assert.equal(chu({ bang_chung: "tu_dong" }), "Vào học");
  assert.equal(chu({ tu_cham: true }), "Vào học");
  assert.equal(chu({ tu_cham: true, trang_thai_con: "du_hom_nay" }), "Xong");
});

test("màn mở: việc thường vào thẳng màn gửi; có phút tối thiểu ⇒ Đang làm; nhờ làm lại ⇒ màn gửi", () => {
  const x = { id: "t1", trang_thai_con: "san_sang" as const, phut_toi_thieu: 0 };
  assert.equal(duongKhoe(x, "l1"), "/tre/chup/l1?nv=t1");
  assert.equal(duongKhoe({ ...x, phut_toi_thieu: 20 }, "l1"), "/tre/dang/l1?nv=t1");
  assert.equal(duongKhoe({ ...x, phut_toi_thieu: 20, trang_thai_con: "dang_lam" }, "l1"), "/tre/dang/l1?nv=t1");
  assert.equal(duongKhoe({ ...x, phut_toi_thieu: 20, trang_thai_con: "can_bo_sung" }, "l1"), "/tre/chup/l1?nv=t1");
});

test("bấm Gửi hai lần liền ⇒ chỉ một bài; gửi xong bấm nữa cũng không gửi; lỗi thì bấm lại được", async () => {
  const khoa = taoKhoaGui();
  let so = 0;
  let tra: (v: boolean) => void = () => {};
  const gui = () => { so++; return new Promise<boolean>((r) => { tra = r; }); };
  const mot = khoa(gui), hai = khoa(gui);
  assert.equal(await hai, false);
  tra(false);                                    // lần đầu lỗi (máy chủ từ chối)
  assert.equal(await mot, false);
  assert.equal(so, 1);
  const ba = khoa(gui);
  tra(true);
  assert.equal(await ba, true);
  assert.equal(await khoa(gui), false);
  assert.equal(so, 2);
  const khoa2 = taoKhoaGui();
  await assert.rejects(khoa2(() => Promise.reject(new Error("x"))));
  assert.equal(await khoa2(async () => true), true, "ném lỗi cũng mở khoá");
});
