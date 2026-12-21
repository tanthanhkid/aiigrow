// node --test src/lib/khien-tre.test.ts — #1071: điều phối khiên iOS bằng module giả (không đồng hồ thật).
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUOC_CHUYEN_APPLE_ID_TRE_EM, CANH_BAO_APPLE_ID_NGUOI_LON, HUONG_DAN_APPLE_ID_TRE_EM, KHIEN_NHIP_MS, XIN_MAN_CHAN_HAN_MS, cauLoiQuyen, cauXacNhan, denTuManChan, taoNhipKhien, xinQuyenGhep, type KhienCan } from "./khien-tre.ts";
import type { KetQuaDongBo, XinTuManChan } from "../../modules/aiigrow-khien/src/vo.ts";

const MOC = Date.parse("2026-12-08T08:00:00.000Z");

function gia(o: { coKhien?: boolean; kq?: KetQuaDongBo[]; xin?: XinTuManChan | null } = {}) {
  const goi: string[] = [];
  const kq = [...(o.kq ?? [])];
  let xin = o.xin ?? null;
  let moDongBo: (() => void) | null = null;
  const k: KhienCan & { goi: string[]; giu: () => void } = {
    goi,
    coKhien: o.coKhien ?? true,
    datMay: async ({ token, mayChu }) => { goi.push(`datMay:${token}:${mayChu}`); },
    dongBo: async (n) => {
      goi.push(`dongBo:${n}`);
      if (moDongBo === null && giuLai) await new Promise<void>((r) => { moDongBo = r; });
      return kq.shift() ?? { ok: true };
    },
    apLai: () => { goi.push("apLai"); },
    layXinTuManChan: () => { const x = xin; xin = null; return x; },
    giu: () => { giuLai = true; },
  };
  let giuLai = false;
  return { k, mo: () => { giuLai = false; const f = moDongBo; moDongBo = null; f?.(); } };
}

function nhip(k: KhienCan, o: { token?: boolean; phien?: boolean } = {}) {
  const su: string[] = [];
  const hen: { fn: () => void; ms: number; huy: boolean }[] = [];
  let token = o.token ?? true;
  const n = taoNhipKhien({
    khien: k, mayChu: "https://aiigrow.aiilab.vn", layToken: () => (token ? "tk" : null), coPhienCon: () => o.phien ?? true,
    veGhep: (daGo) => { su.push(daGo ? "veGhep:daGo" : "veGhep"); token = false; }, moMan: (d) => su.push(`mo:${d}`), bayGio: () => MOC,
    hen: (fn, ms) => { const h = { fn, ms, huy: false }; hen.push(h); return () => { h.huy = true; }; },
  });
  return { n, su, hen, datToken: (v: boolean) => { token = v; } };
}

test("không có module native (khiên tắt / Android / web) ⇒ không gọi gì, không hẹn", async () => {
  const { k } = gia({ coKhien: false });
  const { n, hen } = nhip(k);
  await n.datMay("tk");
  assert.equal(await n.dongBo("bat"), null);
  n.batDau(true);
  assert.deepEqual(k.goi, []);
  assert.equal(hen.length, 0);
});

test("ghép: datMay xong rồi mới dongBo (native chạy theo thứ tự tới lượt)", async () => {
  const { k } = gia();
  const { n } = nhip(k);
  void n.datMay("tk1");
  await n.dongBo("bat");
  assert.deepEqual(k.goi, ["datMay:tk1:https://aiigrow.aiilab.vn", "dongBo:bat"]);
});

test("vào /tre / về tiền cảnh: áp lại + đồng bộ ngay + nhịp 3 phút một lần; dung() huỷ nhịp", async () => {
  const { k } = gia();
  const { n, hen } = nhip(k);
  n.batDau(true);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(k.goi, ["apLai", "dongBo:bat"]);
  assert.equal(hen.length, 1);
  assert.equal(hen[0].ms, KHIEN_NHIP_MS);
  n.batDau(true);                                 // gọi lại khi đã có nhịp ⇒ không hẹn thêm
  assert.equal(hen.length, 1);
  await new Promise((r) => setImmediate(r));
  hen[0].fn();                                    // tới nhịp
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(k.goi.filter((x) => x.startsWith("dongBo")).length, 3);
  n.dung();
  assert.equal(hen[0].huy, true);
  n.batDau();
  assert.equal(hen.length, 2);
});

test("chưa có token máy ⇒ không đồng bộ", async () => {
  const { k } = gia();
  const { n } = nhip(k, { token: false });
  n.batDau(true);
  assert.equal(await n.dongBo("bat"), null);
  assert.deepEqual(k.goi, []);
});

test("bé đăng nhập giữa lượt đang chạy ⇒ thêm đúng một lượt sau, không chạy chồng", async () => {
  const { k, mo } = gia();
  k.giu();
  const { n } = nhip(k);
  const a = n.dongBo("bat");
  await new Promise((r) => setImmediate(r));
  const b = n.dongBo("bat");
  const c = n.dongBo("tay");
  assert.equal(k.goi.length, 1);
  mo();
  await Promise.all([a, b, c]);
  assert.deepEqual(k.goi, ["dongBo:bat", "dongBo:tay"]);
});

test("native mất token (ghi Keychain lỗi) mà JS còn ⇒ ghi lại token rồi thử lại, KHÔNG xoá ghép", async () => {
  const g = gia({ kq: [{ ok: false, chuaGhep: true }, { ok: true }] });
  const { n, su } = nhip(g.k);
  await n.dongBo("bat");
  assert.deepEqual(g.k.goi, ["dongBo:bat", "datMay:tk:https://aiigrow.aiilab.vn", "dongBo:bat"]);
  assert.deepEqual(su, []);
  const g2 = gia({ kq: [{ ok: false, chuaGhep: true }, { ok: false, chuaGhep: true }] });
  const b = nhip(g2.k);
  await b.n.dongBo("bat");
  assert.deepEqual(b.su, []);                     // vẫn không có ⇒ không xoá ghép (lượt sau thử tiếp)
});

test("lượt chen khi đang chạy giữ nguồn quan trọng nhất (Ba Mẹ vừa chọn app ⇒ tay)", async () => {
  const { k, mo } = gia();
  k.giu();
  const { n } = nhip(k);
  const a = n.dongBo("bat");
  await new Promise((r) => setImmediate(r));
  void n.dongBo("tay");
  void n.dongBo("bat");
  mo();
  await a;
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(k.goi, ["dongBo:bat", "dongBo:tay"]);
  await n.dongBo("bat");                          // xong hẳn ⇒ lời gọi sau chạy lượt mới
  assert.equal(k.goi.length, 3);
});

test("rời /tre (dung) giữa lượt ⇒ không chuyển màn", async () => {
  const g = gia({ kq: [{ ok: false, loi: "chua_ghep", chuaGhep: true }] });
  g.k.giu();
  const { n, su } = nhip(g.k);
  const a = n.dongBo("bat");
  await new Promise((r) => setImmediate(r));
  n.dung();
  g.mo();
  await a;
  assert.deepEqual(su, []);
});

test("chưa có bé vào máy ⇒ giữ lời xin từ màn chặn tới khi bé vào", async () => {
  let phien = false;
  const g = gia({ xin: { luc: new Date(MOC - 60_000).toISOString(), loai: "vay" } });
  const su: string[] = [];
  const n = taoNhipKhien({ khien: g.k, mayChu: "https://x", layToken: () => "tk", coPhienCon: () => phien, veGhep: () => {}, moMan: (d) => su.push(d),
    bayGio: () => MOC, hen: () => () => {} });
  await n.dongBo("bat");
  assert.deepEqual(su, []);
  phien = true;
  await n.dongBo("bat");
  assert.deepEqual(su, ["/tre/them-gio"]);
});

test("lượt thoát sớm (native vẫn thiếu token) còn lượt chen ⇒ chạy tiếp, không bỏ", async () => {
  const g = gia({ kq: [{ ok: false, chuaGhep: true }, { ok: false, chuaGhep: true }, { ok: true }] });
  g.k.giu();
  const { n } = nhip(g.k);
  const a = n.dongBo("bat");
  await new Promise((r) => setImmediate(r));
  void n.dongBo("tay");
  g.mo();
  await a;
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  assert.deepEqual(g.k.goi.filter((x) => x.startsWith("dongBo")), ["dongBo:bat", "dongBo:bat", "dongBo:tay"]);
});

test("chuaGhep (máy bị gỡ / 401) ⇒ về màn ghép; đổi máy giữa chừng thì không", async () => {
  const g1 = gia({ kq: [{ ok: false, loi: "chua_ghep", chuaGhep: true }] });
  const a = nhip(g1.k);
  await a.n.dongBo("bat");
  assert.deepEqual(a.su, ["veGhep"]);

  const g2 = gia({ kq: [{ ok: true, chuaGhep: true, daGo: true }] });
  const b = nhip(g2.k);
  await b.n.dongBo("bat");
  assert.deepEqual(b.su, ["veGhep:daGo"]);

  const g3 = gia({ kq: [{ ok: false, loi: "da_doi_may", chuaGhep: true }] });
  const c = nhip(g3.k);
  await c.n.dongBo("bat");
  assert.deepEqual(c.su, []);
});

test("sau đồng bộ: lời xin từ màn chặn ⇒ mở màn xin (một lần)", async () => {
  const g = gia({ xin: { luc: new Date(MOC - 60_000).toISOString(), loai: "vay" } });
  const { n, su } = nhip(g.k);
  await n.dongBo("bat");
  await n.dongBo("bat");
  n.xemXin();
  assert.deepEqual(su, ["mo:/tre/them-gio"]);
});

test("màn mở từ màn chặn theo loại, bé chưa vào / lời xin cũ ⇒ không mở", () => {
  const luc = new Date(MOC - 5 * 60_000).toISOString();
  assert.equal(denTuManChan({ luc, loai: "vay" }, true, MOC), "/tre/them-gio");
  assert.equal(denTuManChan({ luc, loai: "cai" }, true, MOC), "/tre/xin-phep?loai=cai_app");
  assert.equal(denTuManChan({ luc }, true, MOC), null);
  assert.equal(denTuManChan({ luc, loai: "vay" }, false, MOC), null);
  assert.equal(denTuManChan(null, true, MOC), null);
  assert.equal(denTuManChan({ luc: new Date(MOC - XIN_MAN_CHAN_HAN_MS - 1).toISOString(), loai: "vay" }, true, MOC), null);
});

test("luồng quyền iOS: được / Ba Mẹ huỷ / máy ảo / không có module", async () => {
  const k = (quyen: string, loi?: string) => ({ coKhien: true, xinQuyenChiTiet: async (c: boolean) => { assert.equal(c, false); return { quyen: quyen as never, ...(loi ? { loi } : {}) }; } });
  assert.deepEqual(await xinQuyenGhep(k("duoc"), false), { kq: "duoc" });
  const huy = await xinQuyenGhep(k("tu_choi", "authorizationCanceled"), false);
  assert.equal(huy.kq, "tu_choi");
  assert.match(huy.cau ?? "", /Không cho phép/);
  const chua = await xinQuyenGhep(k("chua"), false);
  assert.equal(chua.kq, "tu_choi");
  assert.match(chua.cau ?? "", /chưa xác nhận/);
  assert.equal((await xinQuyenGhep(k("khong_ho_tro"), false)).kq, "khong_ho_tro");
  assert.deepEqual(await xinQuyenGhep({ coKhien: false, xinQuyenChiTiet: async () => ({ quyen: "duoc" }) }, true), { kq: "khong_ho_tro" });
});

test("câu quyền: .individual xác nhận bằng Face ID / mật mã, .child bằng Apple ID Ba Mẹ; mã lỗi FamilyControls", () => {
  assert.match(cauXacNhan(false), /Face ID/);
  assert.match(cauXacNhan(true), /Apple ID của Ba Mẹ/);
  assert.match(cauLoiQuyen("FamilyControlsError.invalidAccountType"), /tài khoản Apple trẻ em.*«Không \/ không biết»/);
  assert.doesNotMatch(cauLoiQuyen("FamilyControlsError.invalidAccountType"), /Khác \/ không rõ/, "#1402: không nhắc lựa chọn cũ");
  assert.match(cauLoiQuyen("authorizationConflict"), /ứng dụng quản lý khác/);
  assert.match(cauLoiQuyen("authenticationMethodUnavailable"), /mật mã màn hình/);
  assert.match(cauLoiQuyen(undefined), /iOS 16/);
});

test("#1360 nhắc lúc ghép iPhone: Apple ID trẻ em trong Chia sẻ trong gia đình thì con không tự gỡ được", () => {
  assert.equal(HUONG_DAN_APPLE_ID_TRE_EM, "Để con không tự gỡ được: cho máy con dùng Apple ID trẻ em trong Chia sẻ trong gia đình.");
});

test("#1360 màn sửa iPhone Apple ID người lớn: nói rõ con tự gỡ được khoá + 3 bước chuyển, không còn câu «Ba Mẹ xác nhận bằng Apple ID của Ba Mẹ»", () => {
  assert.match(CANH_BAO_APPLE_ID_NGUOI_LON, /Apple ID người lớn nên con tự gỡ được khoá/);
  assert.deepEqual(BUOC_CHUYEN_APPLE_ID_TRE_EM.map((b) => b.ten), ["Tạo Apple ID trẻ em", "Đăng nhập Apple ID trẻ em trên máy của con", "Cho phép lại AiiGrow"]);
  for (const c of [CANH_BAO_APPLE_ID_NGUOI_LON, ...BUOC_CHUYEN_APPLE_ID_TRE_EM.map((b) => b.cach)]) assert.doesNotMatch(c, /xác nhận bằng Apple ID của Ba Mẹ/);
});
