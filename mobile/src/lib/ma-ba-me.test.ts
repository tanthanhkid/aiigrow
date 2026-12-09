import { test } from "node:test";
import assert from "node:assert/strict";
import { boViec, ketQuaBao, ketThucBao, loiMaOffline, phutBaMe, themBao, type BaoBaMe } from "./ma-ba-me.ts";

test("#1091 ô Đặt thời lượng: 1–720 phút, còn lại null", () => {
  assert.equal(phutBaMe("30"), 30);
  assert.equal(phutBaMe(" 1 "), 1);
  assert.equal(phutBaMe("720"), 720);
  for (const x of ["", "0", "721", "abc", "1.5", "-5"]) assert.equal(phutBaMe(x), null, x);
});

test("#1096 máy tự kiểm mã lúc mất mạng ⇒ lỗi như máy chủ; mã đúng ⇒ null", () => {
  assert.equal(loiMaOffline({ kq: "dung" }), null);
  assert.deepEqual(loiMaOffline({ kq: "sai", conLan: 3 }), { ma: "ma_sai", cau: "Mã chưa đúng · còn 3 lần thử" });
  assert.deepEqual(loiMaOffline({ kq: "sai", conLan: 0, choGiay: 580 }), { ma: "ma_tam_khoa", cau: "Nhập sai mã nhiều lần — đợi một lúc rồi thử lại", choGiay: 580 });
  assert.equal(loiMaOffline({ kq: "choThuLai", choGiay: 30 })?.choGiay, 30);
  assert.equal(loiMaOffline({ kq: "daDung" })?.ma, "ma_da_dung");
  assert.equal(loiMaOffline({ kq: "chuaCoBiMat" })?.ma, "chua_co_bi_mat");
  assert.equal(loiMaOffline({ kq: "khong_ho_tro" })?.ma, "mat_mang");
});

test("#1096 việc chờ báo: Kết thúc phiên gắn mốc vào lượt mở chưa báo; bỏ đúng việc đã báo, giữ việc mới thêm", () => {
  const mo: BaoBaMe = { id: "a", loai: "mo", token: "t1", ma: "123456", luc: "2026-12-09T03:00:00.000Z", moLuc: "2026-12-09T03:00:30.000Z", phut: null };
  const khac: BaoBaMe = { ...mo, id: "b", token: "t2" };
  let ds = themBao(themBao([], mo), khac);
  ds = ketThucBao(ds, "t1", "2026-12-09T03:20:00.000Z");
  assert.deepEqual(ds, [{ ...mo, ketThuc: "2026-12-09T03:20:00.000Z" }, khac], "chỉ lượt của token này");
  assert.equal((ketThucBao(ds, "t1", "x")[0] as { ketThuc?: string }).ketThuc, "2026-12-09T03:20:00.000Z", "lượt đã có mốc không đổi");
  const go: BaoBaMe = { id: "c", loai: "go", token: "t1", ma: "654321", luc: "2026-12-09T03:30:00.000Z" };
  const dangBao = ds[0];
  ds = themBao(ds, go);                       // thêm trong lúc đang báo ds[0]
  assert.deepEqual(boViec(ketThucBao(ds, "t1", "y"), { ...dangBao, ketThuc: undefined } as BaoBaMe).map((x) => x.id), ["b", "c"], "bỏ theo id dù bản ghi đã thay");
  assert.equal(themBao(Array.from({ length: 25 }, () => mo), mo).length, 20, "giữ tối đa 20 việc");
  assert.deepEqual([200, 0, 503, 429, 401, 409, 400].map(ketQuaBao), ["xong", "giu", "giu", "giu", "bo", "xong", "bo"]);
});
