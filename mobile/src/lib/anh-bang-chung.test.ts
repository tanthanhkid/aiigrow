// node --test src/lib/anh-bang-chung.test.ts — #1158, #1460: số hình cần, khay tối đa 3 (chụp + thư viện), bỏ hình bằng ×, câu còn thiếu, mức nén.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ANH_TOI_DA_LUOT, boHinh, byteCua, cauSauKhiLay, cauThieu, conCho, duAnh, duNhe, HINH_TOI_DA_BYTE, khayRong, MUC_NEN, NHAC_AN_TOAN, nhanHinh, soAnhCan, themHinh, thuNho } from "./anh-bang-chung.ts";

test("việc trước/sau cần 2 hình, việc khác 1 hình", () => {
  assert.equal(soAnhCan({ ten: "Lau sàn nhà", mo_ta: "Lau sàn khoảng 100 m², chụp trước và sau." }), 2);
  assert.equal(soAnhCan({ ten: "Dọn phòng (trước & sau)", mo_ta: "" }), 2);
  assert.equal(soAnhCan({ ten: "Dọn bàn học", mo_ta: "Chụp trước sau khi dọn" }), 2);
  assert.equal(soAnhCan({ ten: "Rửa chén sau bữa ăn", mo_ta: "" }), 1);          // có «sau» nhưng không có «trước»
  assert.equal(soAnhCan({ ten: "Đánh răng trước khi ngủ", mo_ta: null }), 1);     // có «trước» nhưng không có «sau»
  assert.equal(soAnhCan({ ten: "Làm bài tập", mo_ta: "Ôn bài trước, sau đó làm bài" }), 1);  // «trước, sau đó» là trình tự, không phải trước/sau
  assert.equal(soAnhCan({ ten: "Lau bàn", mo_ta: "Chụp trước và sau".normalize("NFD") }), 2);  // chữ tổ hợp (NFD)
  assert.equal(soAnhCan(null), 1);
});

test("chọn 2 hình từ thư viện, chụp thêm 1 ⇒ đủ 3 hình đúng thứ tự", () => {
  const k = themHinh(themHinh(khayRong<string>(), ["tv1", "tv2"]), ["chup"]);
  assert.deepEqual(k.ds, ["tv1", "tv2", "chup"]);
  assert.equal(conCho(k.ds.length), 0);
  assert.equal(ANH_TOI_DA_LUOT, 3);
});

test("đang có 2 hình mà chọn 3 hình nữa ⇒ chỉ nhận thêm 1; đủ 3 thì giữ nguyên", () => {
  const hai = themHinh(khayRong<string>(), ["a", "b"]);
  const ba = themHinh(hai, ["c", "d", "e"]);
  assert.deepEqual(ba.ds, ["a", "b", "c"]);
  assert.equal(themHinh(ba, ["f"]), ba);
  assert.equal(themHinh(hai, []), hai, "mở thư viện rồi huỷ ⇒ hình cũ còn nguyên");
  assert.deepEqual(hai.ds, ["a", "b"], "không sửa khay gốc");
});

test("× bỏ đúng hình; việc trước/sau: hình mới lấp lại đúng ô vừa bỏ", () => {
  const goc = themHinh(khayRong<string>(), ["truoc", "sau", "them"]);
  assert.deepEqual(boHinh(goc, 1).ds, ["truoc", "them"]);
  assert.equal(boHinh(goc, 5), goc);
  assert.equal(boHinh(goc, -1), goc);
  const thieuTruoc = boHinh(themHinh(khayRong<string>(), ["truoc", "sau"]), 0, true);
  assert.deepEqual(themHinh(thieuTruoc, ["truoc-moi"]).ds, ["truoc-moi", "sau"]);
  assert.deepEqual(themHinh(boHinh(themHinh(khayRong<string>(), ["a", "b"]), 0), ["c"]).ds, ["b", "c"], "việc thường ⇒ thêm vào cuối");
  assert.deepEqual(themHinh(boHinh(boHinh(goc, 0, true), 1), ["x"]).ds, ["sau", "x"], "bỏ thêm hình khác ⇒ quên ô trống cũ");
});

test("chưa đủ hình ⇒ nói còn thiếu gì", () => {
  assert.equal(duAnh(0, 1), false);
  assert.equal(cauThieu(0, 1), "Con thêm ít nhất 1 hình rồi mới gửi được.");
  assert.equal(cauThieu(0, 2), "Việc này cần 2 hình trước và sau. Con thêm 2 hình nữa nhé.");
  assert.equal(cauThieu(1, 2), "Việc này cần 2 hình trước và sau. Con thêm 1 hình nữa nhé.");
  assert.equal(cauThieu(1, 1), null);
  assert.equal(cauThieu(3, 2), null);
  assert.match(NHAC_AN_TOAN, /đừng chụp mặt hay giấy tờ/);
});

test("câu sau khi lấy hình: tệp hỏng, chọn quá số ô, bình thường", () => {
  assert.deepEqual(cauSauKhiLay({ nhan: 0, hong: 1, trung: 0, bo: 0 }), { chu: "Hình này chưa mở được. Con chọn hình khác nhé.", loi: true });
  assert.equal(cauSauKhiLay({ nhan: 1, hong: 1, trung: 0, bo: 0 })?.chu, "Có 1 hình chưa mở được. Con chọn hình khác nhé.");
  assert.deepEqual(cauSauKhiLay({ nhan: 1, hong: 0, trung: 0, bo: 2 }), { chu: "Mỗi lần gửi nhiều nhất 3 hình nên chỉ thêm 1 hình.", loi: false });
  assert.equal(cauSauKhiLay({ nhan: 2, hong: 0, trung: 0, bo: 0 }), null);
});

test("cùng một hình hai lần không tính là hai hình; hình trùng / hỏng không chiếm ô", async () => {
  const nen = async (x: string) => { if (x === "hong") throw new Error("hinh"); return x; };
  assert.deepEqual(await nhanHinh(["a", "a"], [], nen), { moi: ["a"], hong: 0, trung: 1, bo: 0 });
  assert.deepEqual(await nhanHinh(["a"], ["a"], nen), { moi: [], hong: 0, trung: 1, bo: 0 });
  assert.deepEqual(await nhanHinh(["a", "hong", "c", "d"], ["a", "b"], nen), { moi: ["c"], hong: 1, trung: 1, bo: 1 });
  assert.deepEqual(await nhanHinh([], ["a"], nen), { moi: [], hong: 0, trung: 0, bo: 0 });
  assert.equal(cauSauKhiLay({ nhan: 0, hong: 0, trung: 1, bo: 0 })?.chu, "Hình này con đã chọn rồi. Con chọn hình khác nhé.");
});

test("nén: cạnh dài ≤ 1280, tệp ≤ 300 KB, nhỏ rồi thì không phóng to", () => {
  assert.deepEqual(thuNho(4032, 3024, 1280), { width: 1280 });
  assert.deepEqual(thuNho(3024, 4032, 1280), { height: 1280 });
  assert.equal(thuNho(1280, 720, 1280), null);
  assert.equal(thuNho(0, 0, 1280), null, "máy chưa cho biết cỡ hình");
  assert.ok(MUC_NEN.every(([canh, chat]) => canh <= 1280 && chat > 0 && chat < 1));
  for (const n of [1, 2, 3, 300]) assert.equal(byteCua(Buffer.alloc(n).toString("base64")), n);
  assert.equal(duNhe(Buffer.alloc(HINH_TOI_DA_BYTE).toString("base64")), true);
  assert.equal(duNhe(Buffer.alloc(HINH_TOI_DA_BYTE + 1).toString("base64")), false);
  assert.equal(duNhe(""), false);
});
