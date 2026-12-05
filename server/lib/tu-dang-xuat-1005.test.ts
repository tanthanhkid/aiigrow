// #1005 (thuộc #1004): máy dùng chung tự đăng xuất bé khi không ai dùng N phút — máy chủ (lib/tu-dang-xuat.ts, pin-be.ts › roiMay / xetMatKetNoi).
import { test } from "node:test";
import assert from "node:assert/strict";
import type { May } from "./gia-dinh.ts";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const g = await import("./gia-dinh.ts");
const pin = await import("./pin-be.ts");
const mnc = await import("./may-nhieu-con.ts");
const tdx = await import("./tu-dang-xuat.ts");
const { q, one } = await import("./db.ts");
const { taoNha, taoBaMe } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");

const VN = (s: string) => new Date(`${s}+07:00`);
const PHUT = 60_000;

const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) =>
  async (tok: string, duong: string, body?: unknown) => {
    const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), duong.split("?")[0].split("/"));
    return { status: r.status, body: (await r.json()) as any };
  };
const m = goi(xuLyM, "m"), dv = goi(xuLyMay, "device");

/** Nhà 2 bé (chưa PIN) + PC dùng chung + laptop riêng của Bảo Anh + iPad của Bảo Minh. */
async function nha() {
  const { fam, bm } = await taoNha();
  const tokBm = await taoPhien(bm);
  const anh = (await m(tokBm, "con", { ten: "Bảo Anh", saoKhoiDau: 0 })).body.id as string;
  const minh = (await m(tokBm, "con", { ten: "Bảo Minh", saoKhoiDau: 0 })).body.id as string;
  const ghep = async (con: string | null, nen: string, ten: string) => {
    const r = await g.ghepMay(await g.taoMaGhep(fam, con, nen), nen, ten);
    return { id: r.deviceId as string, tok: r.token as string };
  };
  return { fam, bm, tokBm, anh, minh, chung: await ghep(null, "windows", "PC phòng máy"), rieng: await ghep(anh, "windows", "Laptop của Bảo Anh"),
    ipad: await ghep(minh, "ios", "iPad của Bảo Minh") };
}
const mayCua = async (id: string) => (await one<May>(`select * from devices where id = $1`, [id]))!;
const suKien = (may: string, loai: string) => q<{ child_id: string | null; chi_tiet: any; nguoi: string | null }>(
  `select child_id, chi_tiet, nguoi from events where device_id = $1 and loai = $2 order by created_at`, [may, loai]);

test("hàm thuần: Policy chỉ cho máy chung (≥ 2 bé, không iPhone/iPad); null = mặc định 10; 0 = tắt", () => {
  assert.deepEqual(tdx.tuDangXuatPolicy(2, "windows", null), { phut: 10, hoiTruocGiay: 60 });
  assert.deepEqual(tdx.tuDangXuatPolicy(3, "mac", 30), { phut: 30, hoiTruocGiay: 60 });
  assert.deepEqual(tdx.tuDangXuatPolicy(2, "android", 5), { phut: 5, hoiTruocGiay: 60 });
  assert.equal(tdx.tuDangXuatPolicy(2, "windows", 0), null, "Ba Mẹ đặt Tắt");
  assert.equal(tdx.tuDangXuatPolicy(1, "windows", 10), null, "máy riêng");
  assert.equal(tdx.tuDangXuatPolicy(2, "ios", 10), null, "iPhone/iPad");
  // lưới an toàn: mốc = max(lần liên lạc cuối, lúc bé vào); quá N + 2 phút mới tính
  const t0 = VN("2026-12-05T14:05:00");
  const may = { platform: "windows", con_dang_dung: "c1", dang_nhap_luc: t0, last_seen: new Date(t0.getTime() + PHUT), tu_dang_xuat_phut: null };
  assert.equal(tdx.hetDoMatKetNoi(may, 2, new Date(t0.getTime() + 13 * PHUT)), false, "im 12 phút = N + 2 ⇒ chưa");
  assert.equal(tdx.hetDoMatKetNoi(may, 2, new Date(t0.getTime() + 13 * PHUT + 1000)), true, "im quá N + 2 phút");
  assert.equal(tdx.hetDoMatKetNoi({ ...may, tu_dang_xuat_phut: 0 }, 2, new Date(t0.getTime() + 600 * PHUT)), false, "Tắt ⇒ không bao giờ");
  assert.equal(tdx.hetDoMatKetNoi(may, 1, new Date(t0.getTime() + 600 * PHUT)), false, "máy riêng");
  assert.equal(tdx.hetDoMatKetNoi({ ...may, con_dang_dung: null }, 2, new Date(t0.getTime() + 600 * PHUT)), false, "chưa ai vào");
  assert.equal(tdx.hetDoMatKetNoi({ ...may, ba_me_den: new Date(t0.getTime() + 999 * PHUT) }, 2, new Date(t0.getTime() + 600 * PHUT)), false, "Ba Mẹ đang dùng");
  assert.equal(tdx.hetDoMatKetNoi({ ...may, last_seen: t0, dang_nhap_luc: new Date(t0.getTime() + 10 * PHUT) }, 2, new Date(t0.getTime() + 21 * PHUT)), false,
    "bé vào sau lần liên lạc cuối ⇒ tính từ lúc vào");
});

test("Ba Mẹ đặt / đọc N: mặc định 10, đổi được Tắt/5/10/15/30/60, ghi doi_tu_dang_xuat; sai giá trị 400; Người trông giúp 403; máy riêng / iPad 400 khong_ap_dung", async () => {
  const { fam, bm, tokBm, chung, rieng, ipad } = await nha();
  assert.equal((await m(tokBm, `may/${chung.id}/con`)).body.tuDangXuatPhut, 10);
  const r = await m(tokBm, `may/${chung.id}/tu-dang-xuat`, { phut: 15 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, tuDangXuatPhut: 15 });
  assert.equal((await m(tokBm, `may/${chung.id}/con`)).body.tuDangXuatPhut, 15);
  const sk = await suKien(chung.id, "doi_tu_dang_xuat");
  assert.equal(sk.length, 1);
  assert.deepEqual([sk[0].chi_tiet.phut, sk[0].chi_tiet.truoc, sk[0].nguoi], [15, 10, bm]);
  assert.equal((await m(tokBm, `may/${chung.id}/tu-dang-xuat`, { phut: 0 })).body.tuDangXuatPhut, 0);
  assert.equal((await m(tokBm, `may/${chung.id}/con`)).body.tuDangXuatPhut, 0, "0 = tắt, không áp mặc định");
  for (const phut of [7, -5, 120, "abc", null]) {
    const x = await m(tokBm, `may/${chung.id}/tu-dang-xuat`, { phut });
    assert.deepEqual([x.status, x.body.error], [400, "phut_sai"], `phut ${phut}`);
  }
  const tg = await taoPhien(await taoBaMe(fam, "Bà", "trong_giup"));
  const x = await m(tg, `may/${chung.id}/tu-dang-xuat`, { phut: 30 });
  assert.deepEqual([x.status, x.body.error], [403, "chi_xem"]);
  for (const id of [rieng.id, ipad.id]) {
    const y = await m(tokBm, `may/${id}/tu-dang-xuat`, { phut: 30 });
    assert.deepEqual([y.status, y.body.error], [400, "khong_ap_dung"]);
  }
  const z = await m(tokBm, `may/khong-co/tu-dang-xuat`, { phut: 30 });
  assert.deepEqual([z.status, z.body.error], [404, "khong_thay"]);
});

test("Policy dong-bo + ho-so có tuDangXuat: máy chung {phut, hoiTruocGiay: 60}, máy riêng null, Ba Mẹ đặt Tắt ⇒ null", async () => {
  const { tokBm, chung, rieng } = await nha();
  const mong = { phut: 10, hoiTruocGiay: 60 };
  assert.deepEqual((await dv(chung.tok, "ho-so")).body.tuDangXuat, mong);
  assert.deepEqual((await dv(chung.tok, "dong-bo", {})).body.tuDangXuat, mong);
  assert.equal((await dv(rieng.tok, "dong-bo", {})).body.tuDangXuat, null);
  assert.equal((await dv(rieng.tok, "ho-so")).body.tuDangXuat, null);
  await m(tokBm, `may/${chung.id}/tu-dang-xuat`, { phut: 30 });
  assert.deepEqual((await dv(chung.tok, "dong-bo", {})).body.tuDangXuat, { phut: 30, hoiTruocGiay: 60 });
  await m(tokBm, `may/${chung.id}/tu-dang-xuat`, { phut: 0 });
  assert.equal((await dv(chung.tok, "dong-bo", {})).body.tuDangXuat, null);
  assert.equal((await dv(chung.tok, "ho-so")).body.tuDangXuat, null);
});

test("dang-xuat {lyDo}: ghi tu_dang_xuat {lyDo, phutDung} cho bé vừa ra, hành vi giữ nguyên; lyDo lạ ⇒ như bé tự bấm (dang_xuat_may)", async () => {
  const { anh, minh, chung } = await nha();
  // qua đường HTTP: phiên Con bị xoá, máy về «chưa ai dùng»
  await dv(chung.tok, "dang-nhap-be", { con: anh });
  const r = await dv(chung.tok, "dang-xuat", { lyDo: "khoa_man" });
  assert.deepEqual(r.body, { ok: true, khoa: true });
  assert.equal((await mayCua(chung.id)).con_dang_dung, null);
  assert.equal((await q(`select 1 from kid_sessions where device_id = $1`, [chung.id])).length, 0);
  const sk = await suKien(chung.id, "tu_dang_xuat");
  assert.deepEqual([sk.length, sk[0].child_id, sk[0].chi_tiet.lyDo, typeof sk[0].chi_tiet.phutDung], [1, anh, "khoa_man", "number"]);
  assert.equal((await suKien(chung.id, "dang_xuat_may")).length, 0);
  // lyDo ngoài danh sách (kể cả mat_ket_noi — chỉ máy chủ dùng) ⇒ như bé tự bấm
  for (const lyDo of ["la_gi_do", "mat_ket_noi"]) {
    await dv(chung.tok, "dang-nhap-be", { con: minh });
    await dv(chung.tok, "dang-xuat", { lyDo });
  }
  await dv(chung.tok, "dang-nhap-be", { con: minh });
  await dv(chung.tok, "dang-xuat", {});                     // agent cũ: không body
  assert.equal((await suKien(chung.id, "dang_xuat_may")).length, 3);
  assert.equal((await suKien(chung.id, "tu_dang_xuat")).length, 1);
  // phutDung tính theo mốc truyền vào (không đồng hồ thật)
  const t0 = VN("2026-12-05T14:05:00");
  await pin.dangNhapBe(await mayCua(chung.id), minh, undefined, t0);
  await pin.roiMay(await mayCua(chung.id), new Date(t0.getTime() + 25 * PHUT), "khong_dung");
  const cuoi = (await suKien(chung.id, "tu_dang_xuat")).at(-1)!;
  assert.deepEqual([cuoi.child_id, cuoi.chi_tiet], [minh, { lyDo: "khong_dung", phutDung: 25 }]);
});

test("lưới an toàn: máy chung im quá N + 2 phút ⇒ không hiện «đang dùng»; lần liên lạc kế tiếp đăng xuất mat_ket_noi; «đang dùng từ HH:MM» giờ nhà", async () => {
  const { fam, anh, chung, rieng } = await nha();
  const t0 = VN("2026-12-05T14:05:00");
  await pin.dangNhapBe(await mayCua(chung.id), anh, undefined, t0);
  await q(`update devices set last_seen = $2 where id = $1`, [chung.id, new Date(t0.getTime() + 3 * PHUT)]);
  // còn trong N + 2 (10 + 2) phút kể từ lần liên lạc cuối ⇒ vẫn đang dùng, kèm giờ vào theo múi giờ nhà
  const luc = new Date(t0.getTime() + 15 * PHUT);
  const cm = await mnc.conMay(fam, chung.id, luc);
  assert.equal(cm.dangDung?.id, anh);
  assert.equal(cm.dangDung?.tu, t0.toISOString());
  assert.equal(cm.dangDung?.tuGio, "14:05");
  const tom = (await mnc.tomTatNoi(fam, [await mayCua(chung.id)], luc)).get(chung.id)!;
  assert.deepEqual([tom.dangDung?.id, tom.dangDung?.tuGio], [anh, "14:05"]);
  assert.equal(await pin.xetMatKetNoi(await mayCua(chung.id), luc), false);
  // quá N + 2 phút ⇒ coi như đã ra (chưa ghi gì vào CSDL cho tới khi máy liên lạc)
  const sau = new Date(t0.getTime() + 15 * PHUT + 1000);
  assert.equal((await mnc.conMay(fam, chung.id, sau)).dangDung, null);
  assert.equal((await mnc.tomTatNoi(fam, [await mayCua(chung.id)], sau)).get(chung.id)!.dangDung, null);
  assert.equal((await mayCua(chung.id)).con_dang_dung, anh);
  const may = await mayCua(chung.id);
  assert.equal(await pin.xetMatKetNoi(may, sau), true);
  assert.equal(may.con_dang_dung, null, "sửa luôn bản trong bộ nhớ");
  assert.equal((await mayCua(chung.id)).con_dang_dung, null);
  const sk = await suKien(chung.id, "tu_dang_xuat");
  assert.deepEqual([sk.length, sk[0].child_id, sk[0].chi_tiet], [1, anh, { lyDo: "mat_ket_noi", phutDung: 3 }], "phút dùng tới lần liên lạc cuối");
  // N lớn hơn ⇒ ngưỡng theo N; Tắt ⇒ không bao giờ
  await q(`update devices set tu_dang_xuat_phut = 0 where id = $1`, [chung.id]);
  await pin.dangNhapBe(await mayCua(chung.id), anh, undefined, t0);
  await q(`update devices set last_seen = $2 where id = $1`, [chung.id, t0]);
  assert.equal((await mnc.conMay(fam, chung.id, new Date(t0.getTime() + 600 * PHUT))).dangDung?.id, anh);
  assert.equal(await pin.xetMatKetNoi(await mayCua(chung.id), new Date(t0.getTime() + 600 * PHUT)), false);
  // máy riêng: không áp
  await q(`update devices set con_dang_dung = $2, dang_nhap_luc = $3, last_seen = $3 where id = $1`, [rieng.id, anh, t0]);
  assert.equal(await pin.xetMatKetNoi(await mayCua(rieng.id), new Date(t0.getTime() + 600 * PHUT)), false);
});

test("lưới an toàn qua đường máy: dong-bo kế tiếp của máy im lâu ⇒ bé bị đăng xuất (nguoiDung chua), danh sách máy hết «đang dùng»", async () => {
  const { tokBm, anh, chung } = await nha();
  await dv(chung.tok, "dang-nhap-be", { con: anh });
  assert.equal((await m(tokBm, "tuan-thu")).body.ds.find((x: any) => x.id === chung.id)?.dangDung?.id, anh);
  // máy im từ năm 2000 (mốc cố định, không phụ thuộc giờ chạy test)
  const xua = new Date("2000-01-01T00:00:00Z");
  await q(`update devices set dang_nhap_luc = $2, last_seen = $2 where id = $1`, [chung.id, xua]);
  assert.equal((await m(tokBm, "tuan-thu")).body.ds.find((x: any) => x.id === chung.id)?.dangDung ?? null, null);
  assert.equal((await m(tokBm, `may/${chung.id}/con`)).body.dangDung, null);
  const db = (await dv(chung.tok, "dong-bo", {})).body;
  assert.equal(db.nguoiDung.loai, "chua");
  assert.equal((await mayCua(chung.id)).con_dang_dung, null);
  assert.equal((await q(`select 1 from kid_sessions where device_id = $1`, [chung.id])).length, 0);
  assert.equal((await suKien(chung.id, "tu_dang_xuat"))[0]?.chi_tiet.lyDo, "mat_ket_noi");
  // máy thức dậy gửi bù dang-xuat {lyDo: ngu} sau khi máy chủ đã đăng xuất ⇒ không thêm sự kiện rỗng
  await dv(chung.tok, "dang-xuat", { lyDo: "ngu" });
  assert.equal((await suKien(chung.id, "tu_dang_xuat")).length, 1);
  assert.equal((await suKien(chung.id, "dang_xuat_may")).length, 0);
});

test("lưới an toàn không xoá lượt vào mới: bản máy đọc trước khi bé đăng nhập lại ⇒ không đăng xuất; dang-xuat {lyDo} sau khi im lâu ⇒ lý do của agent thắng", async () => {
  const { anh, minh, chung } = await nha();
  const t0 = VN("2026-12-05T14:05:00");
  await pin.dangNhapBe(await mayCua(chung.id), anh, undefined, t0);
  await q(`update devices set last_seen = $2 where id = $1`, [chung.id, t0]);
  const cu = await mayCua(chung.id);                          // lời gọi A đọc dòng máy (Bảo Anh, im lâu)
  const sau = new Date(t0.getTime() + 30 * PHUT);
  await pin.dangNhapBe(await mayCua(chung.id), minh, undefined, sau);   // lời gọi B: Bảo Minh vừa vào
  assert.equal(await pin.xetMatKetNoi(cu, sau), false, "dòng máy đã đổi ⇒ không đăng xuất");
  assert.equal((await mayCua(chung.id)).con_dang_dung, minh);
  assert.equal((await q(`select 1 from kid_sessions where device_id = $1 and child_id = $2`, [chung.id, minh])).length, 1);
  assert.equal((await suKien(chung.id, "tu_dang_xuat")).length, 0);
  // agent đã tự đăng xuất tại máy lúc mất mạng, gửi bù khi có mạng: không bị lưới an toàn giành trước
  await pin.roiMay(await mayCua(chung.id), sau);
  await dv(chung.tok, "dang-nhap-be", { con: anh });
  await q(`update devices set dang_nhap_luc = $2, last_seen = $2 where id = $1`, [chung.id, new Date("2000-01-01T00:00:00Z")]);
  await dv(chung.tok, "dang-xuat", { lyDo: "khong_dung" });
  const sk = await suKien(chung.id, "tu_dang_xuat");
  assert.deepEqual(sk.map((x) => x.chi_tiet.lyDo), ["khong_dung"]);
  assert.equal((await mayCua(chung.id)).con_dang_dung, null);
});
