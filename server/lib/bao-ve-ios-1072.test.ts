// #1072: trạng thái bảo vệ iPhone/iPad ghép từ app AiiGrow (chế độ máy Con) — «Chưa bảo vệ» khi chưa báo nhịp / chưa cho phép Screen Time,
// thiếu «chọn app» khi Con theo danh sách; không khuyên «cập nhật lên bản mới nhất» cho iOS. Windows / Mac giữ nguyên.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyM } = await import("./api-m.ts");
const { canDeY } = await import("./can-de-y.ts");
const { taoPhien } = await import("./auth.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { hienThiMay } = await import("./hien-thi-may.ts");

const LUC = new Date("2026-12-08T03:00:00Z");
const ios = (o: Record<string, unknown> = {}) => ({ soAppHoc: 2, soAppGiaiTri: 5, soAppChan: 0, soDanhMucGiaiTri: 1, phutDaDung: 0, uyQuyen: "approved", ...o });
const may = (status: Record<string, unknown>, last_seen: Date | null = LUC) => ({ platform: "ios" as const, status, last_seen });

test("chiTietBaoVe iOS: chưa nhịp · nhịp chưa quyền · đủ quyền · đủ quyền chưa chọn app (Mở hết thì không cần); không câu «bản mới nhất»", () => {
  const chua = g.chiTietBaoVe(may({}, null));
  assert.equal(chua.muc, "chua");
  assert.equal(chua.cau, "Chưa bảo vệ — mở AiiGrow trên máy của con và cho phép Thời gian sử dụng.");
  assert.deepEqual(chua.thieu.map((x) => [x.ma, x.ten]), [["screenTime", "Chưa bật Thời gian sử dụng trên máy của con"]]);
  // app gọi dong-bo (last_seen có) nhưng chưa từng gửi phần ios của nhịp ⇒ vẫn chưa bảo vệ
  assert.equal(g.chiTietBaoVe(may({ lechGiay: null })).muc, "chua");

  for (const uq of ["notDetermined", "denied", ""]) {
    const k = g.chiTietBaoVe(may({ ios: ios({ uyQuyen: uq }) }));
    assert.equal(k.muc, "chua", uq);
    assert.equal(k.cau, "Chưa bảo vệ — Thời gian sử dụng chưa được cho phép trên máy của con.");
    assert.deepEqual(k.thieu.map((x) => x.ma), ["screenTime"]);
    assert.match(k.thieu[0].cach, /máy của con: mở AiiGrow › «Cho phép giữ giờ chơi»/);
  }
  assert.match(g.chiTietBaoVe(may({ ios: ios({ uyQuyen: "denied" }) })).thieu[0].cach, /từ chối hoặc thu hồi/);

  assert.deepEqual(g.chiTietBaoVe(may({ ios: ios() })), { muc: "day_du", thieu: [], cau: "Bảo vệ đầy đủ." });
  // phần ios cũ quá 24 giờ so với lần liên lạc cuối ⇒ coi như chưa báo; trong 24 giờ vẫn tin
  assert.equal(g.chiTietBaoVe(may({ ios: ios({ luc: new Date(LUC.getTime() - 25 * 3_600_000).toISOString() }) })).muc, "chua");
  assert.equal(g.chiTietBaoVe(may({ ios: ios({ luc: new Date(LUC.getTime() - 3_600_000).toISOString() }) })).muc, "day_du");
  assert.equal(g.chiTietBaoVe(may({ ios: ios({ uyQuyen: "child" }) })).muc, "day_du", "bản thử sớm gửi kiểu uỷ quyền");
  assert.equal(g.chiTietBaoVe(may({ ios: ios({ uyQuyen: "individual" }) })).muc, "chua", "tự uỷ quyền: con tự tắt được — không coi là đã cho phép");

  const rong = ios({ soAppHoc: 0, soAppGiaiTri: 0, soDanhMucGiaiTri: 0, soAppChan: 0 });
  assert.equal(g.chiTietBaoVe(may({ ios: { ...rong, soAppChan: 3 } })).muc, "day_du", "chỉ chọn app chặn cũng là đã chọn");
  const chuaChon = g.chiTietBaoVe(may({ ios: rong }));
  assert.equal(chuaChon.muc, "mot_phan");
  assert.deepEqual(chuaChon.thieu.map((x) => [x.ma, x.ten]), [["chonApp", "Ba Mẹ chưa chọn app trên máy của con"]]);
  assert.equal(g.chiTietBaoVe(may({ ios: rong }), { moHet: true }).muc, "day_du", "Mở hết: không cần chọn app");
  assert.equal(g.mucBaoVe(may({ ios: rong }), { moHet: true }), "day_du");

  for (const st of [{}, { ios: ios({ uyQuyen: "denied" }) }, { ios: rong }, { quyen: { dichVu: false } }])
    for (const x of [g.chiTietBaoVe(may(st)), g.chiTietBaoVe(may(st, null))])
      assert.doesNotMatch(JSON.stringify(x), /bản mới nhất/);
});

test("chiTietBaoVe Windows / Mac giữ nguyên", () => {
  assert.equal(hienThiMay({ trangThai: "tuan_thu", baoVe: "chua", coThieu: true }), "can_sua");
  assert.equal(hienThiMay({ trangThai: "tuan_thu", baoVe: "chua", coThieu: false }), "bao_ve", "chưa báo quyền, không việc gì để sửa: giữ như cũ");
  assert.equal(hienThiMay({ trangThai: "chua_co_nhip", baoVe: "chua", coThieu: true }), "tat");
  assert.equal(g.chiTietBaoVe({ platform: "windows", status: {}, last_seen: null }).cau, "Máy chưa kết nối lần nào — kiểm tra AiiGrow đã cài xong trên máy Con và máy có mạng.");
  assert.equal(g.chiTietBaoVe({ platform: "mac", status: {}, last_seen: LUC }).cau, "Máy chưa báo quyền bảo vệ — cập nhật AiiGrow trên máy Con lên bản mới nhất.");
  assert.equal(g.chiTietBaoVe({ platform: "windows", status: { quyen: { dichVu: true, khay: true } }, last_seen: LUC }).muc, "day_du");
  assert.deepEqual(g.chiTietBaoVe({ platform: "windows", status: { quyen: { dichVu: true, khay: false } }, last_seen: LUC }).thieu.map((x) => x.ma), ["khay"]);
  // ios trong status của máy Windows không đổi gì
  assert.equal(g.chiTietBaoVe({ platform: "windows", status: { ios: ios() }, last_seen: LUC }).muc, "chua");
});

type Kq = { status: number; body: any };
async function goi(f: typeof xuLyMay, goc: string, duong: string, o: { tok?: string; body?: unknown } = {}): Promise<Kq> {
  const r = await f(new Request(`http://app.test/api/${goc}/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  }), duong.split("/"));
  return { status: r.status, body: await r.json() };
}

test("API: iPhone ghép từ app AiiGrow (nen ios) ⇒ màn Con, An toàn thiết bị, Cần để ý báo đúng theo nhịp", async () => {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Ken" });
  const bmTok = await taoPhien(bm);
  const ghep = await goi(xuLyMay, "device", "ghep", { body: { ma: await g.taoMaGhep(fam, con, ""), nen: "ios", tenMay: "iPhone của Ken" } });
  assert.equal(ghep.status, 200);
  const tok = ghep.body.token as string;
  assert.equal((await g.mayTuToken(tok))!.platform, "ios");

  const xem = async () => {
    const c = await goi(xuLyM, "m", `con/${con}`, { tok: bmTok });
    assert.equal(c.status, 200);
    const tt = await goi(xuLyM, "m", "tuan-thu", { tok: bmTok });
    const a = c.body.may[0], b = tt.body.ds[0];
    assert.deepEqual([b.baoVe, b.baoVeCau, b.baoVeThieu], [a.baoVe, a.baoVeCau, a.baoVeThieu], "Hồ sơ Con và An toàn thiết bị cùng một nguồn");
    assert.doesNotMatch(JSON.stringify(a), /bản mới nhất/);
    return a as { baoVe: string; baoVeCau: string; baoVeThieu: { ma: string }[] };
  };
  const nhip = async (o?: Record<string, unknown>) =>
    assert.equal((await goi(xuLyMay, "device", "nhip", { tok, body: { clientTime: new Date().toISOString(), phienBan: "app-ios-1.0.0", ...(o ? { ios: o } : {}) } })).status, 200);

  let a = await xem();
  assert.deepEqual([a.baoVe, a.baoVeCau], ["chua", "Chưa bảo vệ — mở AiiGrow trên máy của con và cho phép Thời gian sử dụng."]);

  await nhip();   // app bản hiện tại: nhịp không kèm phần ios ⇒ vẫn chưa bảo vệ ⇒ «Cần sửa» + Cần để ý (không «Đang bảo vệ»)
  assert.equal((await xem()).baoVe, "chua");
  assert.equal((await goi(xuLyM, "m", "tuan-thu", { tok: bmTok })).body.ds[0].canSua, true);
  assert.equal((await canDeY(fam)).ds.find((x: { loai: string }) => x.loai === "chua_bao_ve")?.phu, "Chưa bật Thời gian sử dụng trên máy của con");

  await nhip(ios({ uyQuyen: "denied" }));
  a = await xem();
  const tt0 = (await goi(xuLyM, "m", "tuan-thu", { tok: bmTok })).body.ds[0];
  assert.deepEqual([tt0.hienThi, tt0.canSua], ["can_sua", true], "bị thu hồi quyền: Cần sửa, không phải Đang bảo vệ");
  assert.equal((await canDeY(fam)).ds.find((x: { loai: string }) => x.loai === "chua_bao_ve")?.phu, "Thời gian sử dụng chưa được cho phép");
  assert.deepEqual([a.baoVe, a.baoVeCau, a.baoVeThieu.map((x) => x.ma)], ["chua", "Chưa bảo vệ — Thời gian sử dụng chưa được cho phép trên máy của con.", ["screenTime"]]);

  await nhip(ios({ soAppHoc: 0, soAppGiaiTri: 0, soDanhMucGiaiTri: 0 }));
  a = await xem();
  assert.deepEqual([a.baoVe, a.baoVeThieu.map((x) => x.ma)], ["mot_phan", ["chonApp"]]);
  const dong = (await canDeY(fam)).ds.find((x: { loai: string }) => x.loai === "chua_bao_ve");
  assert.equal(dong?.phu, "Ba Mẹ chưa chọn app trên máy của con");

  await q(`update children set che_do_chan = 'mo_het' where id = $1`, [con]);
  assert.equal((await xem()).baoVe, "day_du", "Con «Mở hết»: không cần chọn app");
  assert.equal((await canDeY(fam)).ds.find((x: { loai: string }) => x.loai === "chua_bao_ve"), undefined);
  await q(`update children set che_do_chan = 'theo_danh_sach' where id = $1`, [con]);

  await nhip(ios());
  assert.deepEqual(await xem(), { ...(await xem()), baoVe: "day_du", baoVeCau: "Bảo vệ đầy đủ.", baoVeThieu: [] });
});
