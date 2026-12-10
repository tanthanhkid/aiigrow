// #1157 (thuộc #1132): quà nhà đổi nhiều lần (kể cả khi phiếu trước còn «chờ trao»), tối đa N lần / tháng (mốc tháng giờ VN),
// lý do quà mờ cho Con, một trần giá sao chung app + máy chủ, gợi ý quà một nguồn (một tên cho một quà).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { xuLyCon } = await import("./api-con.ts");
const { xuLyMay } = await import("./api-may.ts");
const g = await import("./gia-dinh.ts");
const v = await import("./vi.ts");
const pt = await import("./phan-thuong.ts");
const qb = await import("./qua-bang-gia.ts");
const gy = await import("./goi-y-qua.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");

const VN = (s: string) => new Date(`${s}+07:00`);
const loi = async (p: Promise<unknown>, ma: string) => assert.rejects(p, (e: { ma?: string }) => e.ma === ma);
const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) =>
  async (tok: string, duong: string, body?: unknown) => {
    const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, { method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: body === undefined ? undefined : JSON.stringify(body) }), duong.split("?")[0].split("/"));
    return { status: r.status, body: (await r.json()) as any };
  };
const m = goi(xuLyM, "m"), k = goi(xuLyCon, "kid"), dv = goi(xuLyMay, "device");

async function nha(sao = 3000) {
  const { fam, bm } = await taoNha();
  const tokBm = await taoPhien(bm);
  const anh = (await m(tokBm, "con", { ten: "Bảo Anh", saoKhoiDau: 0 })).body.id as string;
  const rieng = await g.ghepMay(await g.taoMaGhep(fam, anh, "windows"), "windows", "Laptop của Bảo Anh");
  if (sao) await v.dieuChinhTay(fam, anh, sao, "Sao thử", bm);
  const ds = (await m(tokBm, "qua")).body.ds;
  const id = (ma: string) => ds.find((x: any) => x.mau === ma).id as string;
  return { fam, bm, tokBm, anh, tok: rieng.token as string, id };
}
/** Phiếu đổi lúc `luc` — created_at ghi theo mốc truyền vào, không theo đồng hồ thật. */
async function doiLuc(con: string, qua: string, luc: Date) {
  const r = await pt.doiQua(con, qua, luc, { voucherTraoTay: true });
  await q(`update redemptions set created_at = $2 where id = $1`, [r.phieu, luc]);
  return r;
}

test("quà nhà: đổi cùng một quà 3 lần liên tiếp khi các phiếu trước còn «chờ trao» — đều được, sao giữ cộng dồn", async () => {
  const { anh, tok, id } = await nha(1000);
  const kem = id("an_kem");
  const ra = [];
  for (let i = 0; i < 3; i++) ra.push((await k(tok, `doi/${kem}`, {})).body);
  assert.deepEqual(ra.map((x) => x.trang_thai), ["cho_trao", "cho_trao", "cho_trao"]);
  assert.equal(new Set(ra.map((x) => x.phieu)).size, 3);
  assert.equal(ra[2].saoGiu, 300);
  const giu = await q<{ n: number }>(`select count(*)::int as n from redemptions where child_id = $1 and reward_id = $2 and trang_thai = 'giu'`, [anh, kem]);
  assert.equal(giu[0].n, 3);
  // vẫn hiện ở cửa hàng, đổi được tiếp (quà nhà không đếm số lượng)
  const ch = (await k(tok, "cua-hang")).body;
  const q1 = ch.qua.find((x: any) => x.id === kem);
  assert.ok(q1.choTraoTu);
  assert.deepEqual([q1.doiDuoc, q1.lyDo, q1.tonKho, q1.hetHang, q1.conLuotThang], [true, null, null, false, null]);
});

test("tối đa N lần / tháng: lần N+1 báo hết lượt; sang tháng (giờ VN) đổi lại được; phiếu huỷ không tính", async () => {
  const { anh, tokBm, id } = await nha(3000);
  const kem = id("an_kem");
  assert.equal((await m(tokBm, `qua/${kem}`, { toiDaThang: 2 })).body.qua.toiDaThang, 2);
  await doiLuc(anh, kem, VN("2026-12-01T00:05:00"));
  const p2 = await doiLuc(anh, kem, VN("2026-12-15T10:00:00"));
  await assert.rejects(pt.doiQua(anh, kem, VN("2026-12-31T23:50:00")), (e: { ma?: string; message: string }) =>
    e.ma === "du_thang" && /Hết lượt tháng này/.test(e.message) && /2 lần/.test(e.message));
  // cửa hàng cùng mốc: mờ, lý do «Hết lượt tháng này»
  const ch = await pt.cuaHang(anh, {}, VN("2026-12-31T23:50:00"));
  const x = ch.qua.find((r) => r.id === kem)!;
  assert.deepEqual([x.doiDuoc, x.lyDo, x.lyDoChu, x.daDoiThang, x.conLuotThang], [false, "du_thang", "Hết lượt tháng này", 2, 0]);
  // 00:10 ngày 01/01 giờ VN (= 17:10 UTC 31/12) đã là tháng mới
  const thangSau = await pt.cuaHang(anh, {}, VN("2027-01-01T00:10:00"));
  assert.deepEqual([thangSau.qua.find((r) => r.id === kem)!.doiDuoc, thangSau.qua.find((r) => r.id === kem)!.conLuotThang], [true, 2]);
  // Ba Mẹ huỷ một phiếu tháng 12 ⇒ còn lượt lại
  await m(tokBm, `phieu/${p2.phieu}/huy`, {});
  assert.equal((await pt.cuaHang(anh, {}, VN("2026-12-31T23:50:00"))).qua.find((r) => r.id === kem)!.conLuotThang, 1);
  await doiLuc(anh, kem, VN("2027-01-01T00:10:00"));
  await doiLuc(anh, kem, VN("2027-01-02T09:00:00"));
  await loi(pt.doiQua(anh, kem, VN("2027-01-03T09:00:00")), "du_thang");
  // ví quà máy (trường cũ lyDoKhong): quà chỉ cuối tuần + hết lượt, ngày thường ⇒ vẫn «chi_cuoi_tuan» như trước
  const { viQuaMay } = await import("./vi-qua-may.ts");
  await m(tokBm, `qua/${kem}`, { chiCuoiTuan: true });
  const vk = (await viQuaMay(anh, VN("2026-12-31T23:50:00"))).qua.find((x) => x.id === kem)!;
  assert.deepEqual([vk.lyDoKhong, vk.lyDo, vk.conHopLe], ["chi_cuoi_tuan", "du_thang", false]);
  await m(tokBm, `qua/${kem}`, { chiCuoiTuan: false });
  // toiDaThang null / 0 ⇒ không giới hạn
  await m(tokBm, `qua/${kem}`, { toiDaThang: null });
  for (let i = 0; i < 3; i++) await doiLuc(anh, kem, VN("2026-12-20T10:00:00"));
});

test("lý do quà mờ: thiếu N sao · chỉ Thứ 7, CN · hết hàng (chỉ khi ?kemHet=1) · quà Ba Mẹ cất thì Con không thấy", async () => {
  const { fam, anh, tok, tokBm, id } = await nha(250);
  const THU4 = VN("2026-12-09T10:00:00"), THU7 = VN("2026-12-12T10:00:00");
  const ch = await pt.cuaHang(anh, {}, THU4);
  const theo = (ma: string, c = ch) => c.qua.find((r) => r.id === id(ma))!;
  assert.deepEqual([theo("lego").lyDo, theo("lego").lyDoChu], ["thieu_sao", "Thiếu 550 sao"]);
  assert.deepEqual([theo("xem_phim").lyDo, theo("xem_phim").lyDoChu], ["chi_cuoi_tuan", "Chỉ Thứ 7, CN"]);
  assert.deepEqual([theo("bua_toi").doiDuoc, theo("bua_toi").lyDo, theo("bua_toi").lyDoChu], [true, null, null]);
  assert.equal(theo("xem_phim", await pt.cuaHang(anh, {}, THU7)).lyDo, "thieu_sao");   // thứ Bảy: còn thiếu 50 sao
  // voucher AiiCafe 20k tồn 1: đổi xong ⇒ hết hàng — app cũ không thấy, app mới (?kemHet=1) thấy mờ «Hết hàng»
  await pt.doiQua(anh, id("aiicafe_20k"), THU4, { voucherTraoTay: true });
  assert.ok(!(await k(tok, "cua-hang")).body.qua.some((x: any) => x.id === id("aiicafe_20k")));
  const moi = (await k(tok, "cua-hang?kemHet=1")).body;
  const v20 = moi.qua.find((x: any) => x.id === id("aiicafe_20k"));
  assert.deepEqual([v20.hetHang, v20.doiDuoc, v20.lyDo, v20.lyDoChu], [true, false, "het_hang", "Hết hàng"]);
  assert.equal(moi.tranSao, gy.TRAN_SAO_QUA);
  // khay máy con: cùng trường
  const khay = (await dv(tok, "hoc-vien/cua-hang?kemHet=1")).body;
  assert.equal(khay.qua.find((x: any) => x.id === id("aiicafe_20k")).lyDo, "het_hang");
  // hai dòng cùng mẫu (một còn, một 0 do dồn số) ⇒ Con chỉ thấy dòng còn hàng, không thêm bản mờ «Hết hàng»
  const lego2 = await pt.taoQua(fam, { ten: "Bộ Lego 2", loai: "qua", diem: 800, ton_kho: 0, mau: "lego" });
  const legoCon = (await k(tok, "cua-hang?kemHet=1")).body.qua.filter((x: any) => x.mau === "lego");
  assert.deepEqual(legoCon.map((x: any) => [x.id, x.hetHang]), [[id("lego"), false]]);
  await q(`delete from rewards where id = $1`, [lego2]);
  assert.ok("lyDoChu" in khay.qua[0] && "doiDuoc" in khay.qua[0]);
  // ví quà máy con: cùng trường + kemHet
  const vq = (await dv(tok, "vi-qua?kemHet=1")).body.qua.find((x: any) => x.id === id("aiicafe_20k"));
  assert.deepEqual([vq.hetHang, vq.lyDo, vq.lyDoChu, vq.daDoiThang, vq.conLuotThang], [true, "het_hang", "Hết hàng", 1, null]);
  assert.deepEqual([vq.conHopLe, vq.doiDuoc], [false, false]);
  // Ba Mẹ cất quà ⇒ Con không thấy (kể cả kemHet); Ba Mẹ thấy lý do «Ba Mẹ cất»
  await m(tokBm, `qua/${id("bua_toi")}`, { bat: false });
  assert.ok(!(await k(tok, "cua-hang?kemHet=1")).body.qua.some((x: any) => x.id === id("bua_toi")));
  const bmDs = (await m(tokBm, "qua")).body;
  assert.deepEqual([bmDs.ds.find((x: any) => x.id === id("bua_toi")).lyDo, bmDs.ds.find((x: any) => x.id === id("bua_toi")).lyDoChu], ["ba_me_cat", "Ba Mẹ cất"]);
  assert.equal(bmDs.ds.find((x: any) => x.id === id("aiicafe_20k")).lyDo, "het_hang");
  assert.equal(bmDs.tranSao, gy.TRAN_SAO_QUA);
  // voucher / Lego giữ số lượng thật như cũ
  assert.equal(bmDs.ds.find((x: any) => x.id === id("lego")).tonKho, 1);
});

test("trần giá sao chung: quá trần ⇒ diem_sai báo đúng con số trần (+ tranSao); quà cũ vượt trần vẫn sửa tên được", async () => {
  const { tokBm, fam, id } = await nha(0);
  assert.equal(gy.TRAN_SAO_QUA, 9_999);
  const qua = (await m(tokBm, "qua", { ten: "Quà to", sao: gy.TRAN_SAO_QUA + 1, loai: "qua" })).body;
  assert.equal(qua.error, "diem_sai");
  assert.match(qua.message, /từ 1 đến 9\.999/);
  assert.equal(qua.tranSao, 9_999);
  assert.ok((await m(tokBm, "qua", { ten: "Quà vừa trần", sao: gy.TRAN_SAO_QUA, loai: "qua" })).body.id);
  assert.equal((await m(tokBm, `qua/${id("an_kem")}`, { sao: 10_000 })).body.error, "diem_sai");
  // quà tạo trước khi hạ trần (100.000) — sửa tên không đổi giá vẫn được, đổi giá vượt trần thì không
  const cu = await pt.taoQua(fam, { ten: "Quà cũ", loai: "qua", diem: 1 });
  await q(`update rewards set diem = 50000 where id = $1`, [cu]);
  assert.equal((await m(tokBm, `qua/${cu}`, { ten: "Quà cũ đổi tên" })).body.ok, true);
  assert.equal((await m(tokBm, `qua/${cu}`, { sao: 60000 })).body.error, "diem_sai");
});

test("gợi ý quà một nguồn: GET qua/goi-y; quà mặc định, thư viện, mẫu Admin cùng tên + sao", async () => {
  const { tokBm } = await nha(0);
  const r = (await m(tokBm, "qua/goi-y")).body;
  assert.equal(r.tranSao, gy.TRAN_SAO_QUA);
  assert.deepEqual(r.saoGoiY, [50, 100, 200, 300]);
  assert.ok(r.ds.length >= 4);
  assert.equal(new Set(r.ds.map((x: any) => x.ten)).size, r.ds.length);
  const phim = r.ds.find((x: any) => x.ma === "xem_phim");
  assert.deepEqual([phim.ten, phim.sao, phim.chiCuoiTuan], ["Đi xem phim", 300, true]);
  // mọi chỗ khác: cùng mã ⇒ cùng tên + sao
  const tv = (await m(tokBm, "qua/thu-vien")).body;
  assert.equal(tv.tranSao, gy.TRAN_SAO_QUA);
  const moiMau = [...qb.QUA_MAC_DINH, ...tv.nhom.flatMap((n: any) => n.ds.map((x: any) => ({ ma: x.ma, ten: x.ten, diem: x.sao })))];
  for (const x of moiMau) {
    const goc = r.ds.find((y: any) => y.ma === x.ma);
    if (goc) assert.deepEqual([x.ten, x.diem], [goc.ten, goc.sao], x.ma);
  }
  assert.ok(!JSON.stringify(tv).includes("Đi xem phim cuối tuần"));
  for (const mau of pt.MAU_QUA) assert.ok(r.ds.some((y: any) => y.ten === mau.ten && y.sao === mau.diem), mau.ten);
});
