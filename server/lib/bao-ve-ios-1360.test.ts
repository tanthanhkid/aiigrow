// #1360: iPhone xin quyền Screen Time kiểu `.individual` (Apple ID người lớn / «Khác») ⇒ con tự xoá AiiGrow hoặc tắt quyền chỉ bằng Face ID / mật mã máy.
// App báo `ios.kieuUyQuyen` trong nhịp ⇒ trang máy cảnh báo «Con tự gỡ được khoá» kèm cách chuyển sang Apple ID trẻ em; câu «Ba Mẹ xác nhận»
// theo đúng kiểu (không còn khẳng định «Apple ID của Ba Mẹ» khi máy chỉ cần Face ID / mật mã).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyM } = await import("./api-m.ts");
const { taoPhien } = await import("./auth.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const LUC = new Date("2026-12-17T03:00:00Z");
const ios = (o: Record<string, unknown> = {}) => ({ soAppHoc: 2, soAppGiaiTri: 5, soAppChan: 0, soDanhMucGiaiTri: 1, phutDaDung: 0, uyQuyen: "approved", ...o });
const may = (status: Record<string, unknown>) => ({ platform: "ios" as const, status, last_seen: LUC });

test("chiTietBaoVe iOS: approved + individual ⇒ «Con tự gỡ được khoá» (một phần) kèm cách chuyển; child / chưa báo kiểu ⇒ như cũ", () => {
  const k = g.chiTietBaoVe(may({ ios: ios({ kieuUyQuyen: "individual" }) }));
  assert.equal(k.muc, "mot_phan");
  assert.equal(k.cau, "Con tự gỡ được khoá — máy của con chưa dùng Apple ID trẻ em trong Chia sẻ trong gia đình.");
  assert.deepEqual(k.thieu.map((x) => [x.ma, x.ten]), [["appleIdTreEm", "Con tự gỡ được khoá"]]);
  assert.match(k.thieu[0].cach, /Tạo tài khoản trẻ em/);
  assert.match(k.thieu[0].cach, /chọn «Có» ở câu «… có tài khoản Apple trẻ em không\?»/);
  assert.match(k.thieu[0].cach, /Apple ID người lớn nên con tự gỡ được khoá/);
  assert.doesNotMatch(k.thieu[0].cach, /xác nhận bằng Apple ID của Ba Mẹ/, "máy Apple ID người lớn: không nói Ba Mẹ xác nhận bằng Apple ID");

  assert.deepEqual(g.chiTietBaoVe(may({ ios: ios({ kieuUyQuyen: "child" }) })), { muc: "day_du", thieu: [], cau: "Bảo vệ đầy đủ." });
  assert.deepEqual(g.chiTietBaoVe(may({ ios: ios() })), { muc: "day_du", thieu: [], cau: "Bảo vệ đầy đủ." }, "app cũ không báo kiểu ⇒ không đoán");

  // còn thêm việc chọn app ⇒ hai việc, câu đếm số việc
  const hai = g.chiTietBaoVe(may({ ios: ios({ kieuUyQuyen: "individual", soAppHoc: 0, soAppGiaiTri: 0, soDanhMucGiaiTri: 0 }) }));
  assert.deepEqual([hai.muc, hai.cau, hai.thieu.map((x) => x.ma)], ["mot_phan", "2 việc cần sửa (xem bên dưới).", ["appleIdTreEm", "chonApp"]]);
  // Mở hết: không cần chọn app nhưng vẫn cảnh báo tự gỡ
  assert.deepEqual(g.chiTietBaoVe(may({ ios: ios({ kieuUyQuyen: "individual", soAppHoc: 0, soAppGiaiTri: 0, soDanhMucGiaiTri: 0 }) }), { moHet: true }).thieu.map((x) => x.ma), ["appleIdTreEm"]);
  // chưa cho phép thì việc chính vẫn là cho phép (không nêu appleIdTreEm)
  assert.deepEqual(g.chiTietBaoVe(may({ ios: ios({ uyQuyen: "denied", kieuUyQuyen: "individual" }) })).thieu.map((x) => x.ma), ["screenTime"]);
});

test("câu «Ba Mẹ xác nhận» theo kiểu: individual ⇒ Face ID / mật mã; child ⇒ Apple ID Ba Mẹ; chưa biết ⇒ nêu cả hai", () => {
  const cach = (o: Record<string, unknown>) => g.chiTietBaoVe(may({ ios: ios(o) })).thieu[0].cach;
  assert.match(cach({ uyQuyen: "denied", kieuUyQuyen: "individual" }), /Ba Mẹ xác nhận bằng Face ID \/ mật mã của máy\./);
  assert.doesNotMatch(cach({ uyQuyen: "denied", kieuUyQuyen: "individual" }), /Apple ID/);
  assert.match(cach({ uyQuyen: "notDetermined", kieuUyQuyen: "child" }), /Ba Mẹ xác nhận bằng Apple ID của Ba Mẹ \(một lần\)/);
  const chuaBiet = cach({ uyQuyen: "notDetermined" });
  assert.match(chuaBiet, /Face ID \/ mật mã của máy/);
  assert.match(chuaBiet, /máy dùng Apple ID trẻ em thì nhập Apple ID của Ba Mẹ/);
  assert.match(g.chiTietBaoVe(may({})).thieu[0].cach, /Face ID \/ mật mã của máy/, "chưa nhịp: cũng không khẳng định Apple ID");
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

test("API: nhịp báo kieuUyQuyen ⇒ lưu status.ios; trang máy Ba Mẹ hiện «Con tự gỡ được khoá»; chuyển sang child ⇒ đầy đủ; giá trị lạ bị bỏ", async () => {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Ken" });
  const bmTok = await taoPhien(bm);
  const ghep = await goi(xuLyMay, "device", "ghep", { body: { ma: await g.taoMaGhep(fam, con, ""), nen: "ios", tenMay: "iPhone của Ken" } });
  assert.equal(ghep.status, 200);
  const tok = ghep.body.token as string;
  const nhip = async (o: Record<string, unknown>) =>
    assert.equal((await goi(xuLyMay, "device", "nhip", { tok, body: { clientTime: new Date().toISOString(), phienBan: "app-ios-1.0.0", ios: o } })).status, 200);
  const xem = async () => {
    const tt = await goi(xuLyM, "m", "tuan-thu", { tok: bmTok });
    return tt.body.ds[0] as { baoVe: string; baoVeCau: string; baoVeThieu: { ma: string; ten: string }[]; canSua: boolean };
  };

  await nhip(ios({ kieuUyQuyen: "individual" }));
  assert.equal((await g.mayTuToken(tok))!.status.ios.kieuUyQuyen, "individual");
  let a = await xem();
  assert.deepEqual([a.baoVe, a.baoVeThieu.map((x) => x.ten), a.canSua], ["mot_phan", ["Con tự gỡ được khoá"], true]);
  const ct = await goi(xuLyM, "m", `may/${(await g.mayTuToken(tok))!.id}/tuan-thu`, { tok: bmTok });
  assert.equal(ct.status, 200);
  assert.deepEqual(ct.body.baoVeThieu.map((x: { ma: string }) => x.ma), ["appleIdTreEm"], "màn «Sửa iPhone» đọc cùng nguồn");

  await nhip(ios({ kieuUyQuyen: "child" }));
  a = await xem();
  assert.deepEqual([a.baoVe, a.baoVeThieu], ["day_du", []]);

  await nhip(ios({ kieuUyQuyen: "<script>" }));
  assert.equal((await g.mayTuToken(tok))!.status.ios.kieuUyQuyen, undefined, "giá trị lạ không lưu");
  assert.equal((await xem()).baoVe, "day_du");
});
