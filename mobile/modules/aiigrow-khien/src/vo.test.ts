// node --test modules/aiigrow-khien/src/vo.test.ts — lớp bọc module native khiên (#1070): trung tính khi không có native, bọc lỗi native.
import { test } from "node:test";
import assert from "node:assert/strict";
import { taoKhien, type BanNative } from "./vo.ts";

test("không có module native (Android / web / iOS chưa bật khiên) ⇒ giá trị trung tính, không ném", async () => {
  const k = taoKhien(null);
  assert.equal(k.coKhien, false);
  assert.equal(k.trangThaiQuyen(), "khong_ho_tro");
  assert.equal(await k.xinQuyen(true), "khong_ho_tro");
  assert.deepEqual(await k.xinQuyenChiTiet(false), { quyen: "khong_ho_tro" });
  await k.datMay({ token: "tk", mayChu: "https://aiigrow.aiilab.vn" });
  await k.datMay({ token: null, mayChu: "" });
  assert.deepEqual(await k.dongBo("tay"), { ok: false, loi: "khong_ho_tro" });
  k.apLai();
  assert.deepEqual(k.soApp(), { hoc: 0, giaiTri: 0, chan: 0 });
  assert.equal(await k.moChonApp("giaiTri"), false);
  assert.equal(k.layXinTuManChan(), null);
});

function banGia(o: Partial<BanNative> = {}): BanNative & { goi: string[] } {
  const goi: string[] = [];
  return {
    goi,
    trangThaiQuyen: () => "duoc",
    xinQuyen: async (c) => { goi.push(`xinQuyen:${c}`); return { quyen: "duoc" }; },
    datMay: async (t, m) => { goi.push(`datMay:${t}:${m}`); },
    dongBo: async (n) => { goi.push(`dongBo:${n}`); return { ok: true, khienLyDo: "ngoai_gio" }; },
    apLai: () => { goi.push("apLai"); },
    soApp: () => ({ hoc: 2, giaiTri: 3, chan: 0 }),
    moChonApp: async (n) => { goi.push(`moChonApp:${n}`); return true; },
    layXinTuManChan: () => ({ luc: "2026-12-08T08:00:00.000Z", loai: "vay" }),
    ...o,
  };
}

test("có module native ⇒ chuyển thẳng lời gọi, hàm tách riêng vẫn chạy", async () => {
  const b = banGia();
  const { coKhien, trangThaiQuyen, xinQuyen, datMay, dongBo, apLai, soApp, moChonApp, layXinTuManChan } = taoKhien(b);
  assert.equal(coKhien, true);
  assert.equal(trangThaiQuyen(), "duoc");
  assert.equal(await xinQuyen(true), "duoc");
  await datMay({ token: null, mayChu: "https://aiigrow.aiilab.vn" });
  assert.deepEqual(await dongBo("nen"), { ok: true, khienLyDo: "ngoai_gio" });
  apLai();
  assert.deepEqual(soApp(), { hoc: 2, giaiTri: 3, chan: 0 });
  assert.equal(await moChonApp("hoc"), true);
  assert.deepEqual(layXinTuManChan(), { luc: "2026-12-08T08:00:00.000Z", loai: "vay" });
  assert.deepEqual(b.goi, ["xinQuyen:true", "datMay:null:https://aiigrow.aiilab.vn", "dongBo:nen", "apLai", "moChonApp:hoc"]);
});

test("native lỗi / trả lạ ⇒ không ném ra JS", async () => {
  const k = taoKhien(banGia({
    trangThaiQuyen: () => { throw new Error("x"); },
    xinQuyen: async () => { throw new Error("FamilyControlsError.authorizationCanceled"); },
    dongBo: async () => { throw new Error("hỏng"); },
    soApp: () => { throw new Error("x"); },
    layXinTuManChan: () => { throw new Error("x"); },
    datMay: async () => { throw new Error("keychain"); },
    moChonApp: async () => { throw new Error("ERR_NHAN"); },
  }));
  await k.datMay({ token: "tk", mayChu: "https://aiigrow.aiilab.vn" });
  assert.equal(await k.moChonApp("giaiTri"), false);
  assert.equal(k.trangThaiQuyen(), "khong_ho_tro");
  assert.deepEqual(await k.xinQuyenChiTiet(false), { quyen: "tu_choi", loi: "FamilyControlsError.authorizationCanceled" });
  assert.deepEqual(await k.dongBo("bat"), { ok: false, loi: "hỏng" });
  assert.deepEqual(k.soApp(), { hoc: 0, giaiTri: 0, chan: 0 });
  assert.equal(k.layXinTuManChan(), null);
});

test("quyền: chuỗi lạ ⇒ chua; từ chối kèm mã lỗi giữ mã", async () => {
  const k = taoKhien(banGia({ trangThaiQuyen: () => "notDetermined", xinQuyen: async () => ({ quyen: "tu_choi", loi: "restricted" }) }));
  assert.equal(k.trangThaiQuyen(), "chua");
  assert.deepEqual(await k.xinQuyenChiTiet(true), { quyen: "tu_choi", loi: "restricted" });
  assert.equal(await k.xinQuyen(true), "tu_choi");
});

test("#1096 mã Ba Mẹ khi mất mạng: không native / native cũ ⇒ khong_ho_tro; native ⇒ chuyển kết quả, lỗi ⇒ trung tính", async () => {
  const rong = taoKhien(null);
  assert.deepEqual(await rong.kiemMaBaMeOffline("123456"), { kq: "khong_ho_tro" });
  assert.equal(await rong.moChoBaMeOffline(30), null);
  await rong.ketThucBaMeOffline();
  assert.deepEqual(await taoKhien(banGia()).kiemMaBaMeOffline("123456"), { kq: "khong_ho_tro" }, "native trước #1096");
  const goi: string[] = [];
  const k = taoKhien(banGia({
    kiemMaBaMeOffline: async (ma) => { goi.push(`kiem:${ma}`); return ma === "111111" ? { kq: "dung" } : { kq: "sai", conLan: 3 }; },
    moChoBaMeOffline: async (p) => { goi.push(`mo:${p}`); return "2026-12-09T10:00:00.000Z"; },
    ketThucBaMeOffline: async (x, c) => { goi.push(`ketThuc:${x}:${c}`); },
  }));
  assert.deepEqual(await k.kiemMaBaMeOffline("111111"), { kq: "dung" });
  assert.deepEqual(await k.kiemMaBaMeOffline("222222"), { kq: "sai", conLan: 3 });
  assert.equal(await k.moChoBaMeOffline(null), "2026-12-09T10:00:00.000Z");
  await k.ketThucBaMeOffline();
  await k.ketThucBaMeOffline({ xepKhoaLai: false, chiPhienOffline: true });
  assert.deepEqual(goi, ["kiem:111111", "kiem:222222", "mo:null", "ketThuc:true:false", "ketThuc:false:true"]);
  assert.equal(k.phienBaMeOffline(), null, "native trước #1096");
  const hong = taoKhien(banGia({ kiemMaBaMeOffline: async () => { throw new Error("x"); }, moChoBaMeOffline: async () => { throw new Error("x"); },
    ketThucBaMeOffline: async () => { throw new Error("x"); } }));
  assert.deepEqual(await hong.kiemMaBaMeOffline("1"), { kq: "khong_ho_tro" });
  assert.equal(await hong.moChoBaMeOffline(5), null);
  await hong.ketThucBaMeOffline();
  assert.deepEqual(await taoKhien(banGia({ kiemMaBaMeOffline: async () => ({ kq: "la" }) })).kiemMaBaMeOffline("1"), { kq: "khong_ho_tro" });
});
