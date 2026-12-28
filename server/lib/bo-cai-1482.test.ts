// #1482: lời xin mở một tệp .exe con tải về kèm SHA-256 do dịch vụ trên máy băm ⇒ Ba Mẹ đồng ý ⇒ dong-bo › windows.boCai chỉ có đúng băm đó.
// Ca lách: không cho theo tên (băm khác vẫn không có trong boCai), Ba Mẹ bỏ mục / không cho ⇒ hết băm, thêm lại mục bằng tên không làm băm cũ sống lại.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { bamBoCai, boCaiChoMay, BO_CAI_TOI_DA, kyBoiCua } = await import("./bo-cai.ts");
const { boMucChoCon, datLuat } = await import("./luat-app.ts");
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyCon } = await import("./api-con.ts");
const { taoPhien } = await import("./auth.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) => async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const m = goi(xuLyM, "m"), dv = goi(xuLyMay, "device"), kid = goi(xuLyCon, "kid");
const H1 = "a".repeat(64), H2 = "b".repeat(64), H3 = "c".repeat(64);
const MUC = "zalosetup.exe";

async function nha() {
  const { fam, bm } = await taoNha("Lan");
  const con = await g.taoCon(fam, { ten: "Bảo Anh" });
  const tok = await taoPhien(bm);
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop");
  return { fam, con, tok, may };
}
const win = async (token: string) => (await dv(token, "dong-bo", {})).body.windows;
const xin = async (token: string, them: object = {}) => (await dv(token, "xin-duyet", { muc: "ZaloSetup.exe", ten: "ZaloSetup", ...them })).body;
const trangThai = async (id: string) => (await q<{ trang_thai: string }>(`select trang_thai from requests where id = $1`, [id]))[0].trang_thai;

test("bamBoCai: chỉ tên .exe + 64 hex; còn lại ⇒ null (lời xin vẫn đi như trước)", () => {
  assert.equal(bamBoCai("ZaloSetup.exe", H1.toUpperCase()), H1);
  for (const [muc, sha] of [["zalo.me", H1], ["com.zing.zalo", H1], [MUC, "abc"], [MUC, "g".repeat(64)], [MUC, null], [MUC, undefined], [MUC, 5]] as const)
    assert.equal(bamBoCai(muc, sha), null, `${muc} ${sha}`);
});

test("boCaiChoMay: gộp theo mục, có trần", () => {
  assert.deepEqual(boCaiChoMay([{ muc: "a.exe", bo_cai: [H1, H2] }, { muc: "b.exe", bo_cai: null }, { muc: "c.exe" }]), [{ ten: "a.exe", sha256: H1 }, { ten: "a.exe", sha256: H2 }]);
  assert.equal(boCaiChoMay([{ muc: "a.exe", bo_cai: Array(BO_CAI_TOI_DA + 5).fill(H1) }]).length, BO_CAI_TOI_DA);
});

test("xin bộ cài kèm băm ⇒ đồng ý ⇒ windows.boCai đúng băm; băm khác cùng tên phải xin lại", async () => {
  const { tok, may } = await nha();
  const a = await xin(may.token, { sha256: H1 });
  assert.deepEqual([a.trang_thai, a.loai, a.muc, a.daCo], ["cho", "cai_app", MUC, false], JSON.stringify(a));
  assert.equal((await win(may.token)).boCai, undefined, "chưa đồng ý ⇒ không có trường");
  assert.equal((await m(tok, `yeu-cau/${a.id}/dong-y`, { nhom: "tinh_phut" })).status, 200);
  assert.deepEqual((await win(may.token)).boCai, [{ ten: MUC, sha256: H1 }]);
  // game đổi tên thành ZaloSetup.exe: băm khác ⇒ không tự được, là lời xin mới
  const b = await xin(may.token, { sha256: H2 });
  assert.deepEqual([b.trang_thai, b.daCo], ["cho", false]);
  assert.deepEqual((await win(may.token)).boCai, [{ ten: MUC, sha256: H1 }]);
  // Ba Mẹ không cho bản đó ⇒ vẫn chỉ có bản cũ
  assert.equal((await m(tok, `yeu-cau/${b.id}/bo-qua`, {})).status, 200);
  assert.deepEqual((await win(may.token)).boCai, [{ ten: MUC, sha256: H1 }]);
  // bản cài mới được đồng ý ⇒ cả hai (mới trước)
  const c = await xin(may.token, { sha256: H3 });
  await m(tok, `yeu-cau/${c.id}/dong-y`, { nhom: "khong_tinh_phut" });
  assert.deepEqual((await win(may.token)).boCai, [{ ten: MUC, sha256: H3 }, { ten: MUC, sha256: H1 }]);
});

test("đang chờ: cùng băm ⇒ lời xin cũ; tệp khác ⇒ thay lời xin cũ; máy bản cũ không gửi băm ⇒ dùng lời xin đang chờ", async () => {
  const { tok, may } = await nha();
  const a = await xin(may.token, { sha256: H1 });
  const a2 = await xin(may.token, { sha256: H1 });
  assert.deepEqual([a2.id, a2.daCo], [a.id, true]);
  const cu = await xin(may.token);
  assert.deepEqual([cu.id, cu.daCo], [a.id, true]);
  const b = await xin(may.token, { sha256: H2 });
  assert.notEqual(b.id, a.id);
  assert.equal(await trangThai(a.id), "huy", "Ba Mẹ chỉ còn thấy tệp con vừa mở");
  await m(tok, `yeu-cau/${b.id}/dong-y`, { nhom: "tinh_phut" });
  assert.deepEqual((await win(may.token)).boCai, [{ ten: MUC, sha256: H2 }], "băm của lời xin đã huỷ không được cho theo");
});

test("máy bản cũ (không băm): đồng ý như trước, không có boCai", async () => {
  const { tok, may } = await nha();
  const a = await xin(may.token);
  assert.equal((await m(tok, `yeu-cau/${a.id}/dong-y`, { nhom: "khong_tinh_phut" })).status, 200);
  const w = await win(may.token);
  assert.equal(w.boCai, undefined);
  assert.ok(w.allowedApps.includes(MUC));
});

test("Ba Mẹ bỏ mục ⇒ hết băm; thêm lại bằng tên ⇒ băm cũ không sống lại; đổi nhóm ⇒ giữ băm", async () => {
  const { fam, con, tok, may } = await nha();
  const a = await xin(may.token, { sha256: H1 });
  await m(tok, `yeu-cau/${a.id}/dong-y`, { nhom: "tinh_phut" });
  await datLuat(fam, { con, muc: MUC, loai: "khong_tinh_phut" });
  assert.deepEqual((await win(may.token)).boCai, [{ ten: MUC, sha256: H1 }], "đổi nhóm giữ nguyên");
  await boMucChoCon(q, fam, con, MUC);
  assert.equal((await win(may.token)).boCai, undefined);
  await datLuat(fam, { con, muc: MUC, loai: "tinh_phut" });
  assert.equal((await win(may.token)).boCai, undefined);
});

test("«Thêm luôn» lời xin đã bỏ qua ⇒ cho đúng băm của lời xin đó", async () => {
  const { tok, may } = await nha();
  const a = await xin(may.token, { sha256: H1 });
  await m(tok, `yeu-cau/${a.id}/bo-qua`, {});
  assert.equal((await win(may.token)).boCai, undefined);
  const r = await m(tok, `yeu-cau/${a.id}/them-luon`, { nhom: "tinh_phut" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual((await win(may.token)).boCai, [{ ten: MUC, sha256: H1 }]);
});

test("kyBoi: chỉ đi cùng băm; «» = không có chữ ký; bỏ ký tự điều khiển, có trần", () => {
  assert.equal(kyBoiCua(H1, " VNG\u202e\n CORPORATION "), "VNG CORPORATION");
  assert.equal(kyBoiCua(H1, ""), "");
  assert.equal(kyBoiCua(H1, undefined), null);
  assert.equal(kyBoiCua(null, "VNG"), null);
  assert.equal(kyBoiCua(H1, "x".repeat(500))?.length, 120);
});

test("Ba Mẹ thấy người ký dịch vụ đã kiểm; agent cũ không gửi ⇒ null", async () => {
  const { con, tok, may } = await nha();
  const dang = async () => (await m(tok, `con/${con}/danh-sach`)).body.dangXin.map((x: any) => x.kyBoi);
  await xin(may.token, { sha256: H1 });
  assert.deepEqual(await dang(), [null]);
  await xin(may.token, { sha256: H2, kyBoi: "VNG CORPORATION" });
  assert.deepEqual(await dang(), ["VNG CORPORATION"]);
  await xin(may.token, { sha256: H3, kyBoi: "" });
  assert.deepEqual(await dang(), [""]);
});

test("app điện thoại của con gửi sha256 / kyBoi ⇒ bỏ qua, đồng ý xong không có boCai", async () => {
  const { con, tok, may } = await nha();
  for (const [duong, muc] of [["xin-duyet", { muc: "ZaloSetup.exe" }], ["yeu-cau", { loai: "cai_app", giaTri: "ZoomInstaller.exe" }]] as const) {
    const r = await kid(may.token, duong, { ...muc, sha256: H1, kyBoi: "VNG CORPORATION" });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const d = (await q<{ sha256: string | null; ky_boi: string | null }>(`select sha256, ky_boi from requests where id = $1 and child_id = $2`, [r.body.id, con]))[0];
    assert.deepEqual([d.sha256, d.ky_boi], [null, null], duong);
    assert.equal((await m(tok, `yeu-cau/${r.body.id}/dong-y`, { nhom: "tinh_phut" })).status, 200);
  }
  assert.equal((await win(may.token)).boCai, undefined);
});
