// #1047: tắt mua quà «Ba Mẹ mua» (voucher AiiCafe, sách / workshop AiiLab — chưa có cổng thanh toán). Cờ tắt (mặc định ngoài test) ⇒
// thư viện không còn nhóm ba_me_mua và không thêm được; voucher đã lỡ có trong kho không hiện bên Ba Mẹ / cửa hàng Con, Con không đổi được;
// quà mặc định không gieo voucher; Ba Mẹ không tạo voucher. Bật lại ⇒ voucher cũ hiện lại (dữ liệu giữ nguyên).
import { test, after } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const g = await import("./gia-dinh.ts");
const v = await import("./vi.ts");
const { datMuaQua } = await import("./mua-qua.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");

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

async function nha() {
  const { fam, bm } = await taoNha();
  const tokBm = await taoPhien(bm);
  const anh = (await m(tokBm, "con", { ten: "Bảo Anh", saoKhoiDau: 0 })).body.id as string;
  const may = await g.ghepMay(await g.taoMaGhep(fam, anh, "windows"), "windows", "Laptop của Bảo Anh");
  await v.dieuChinhTay(fam, anh, 2000, "Sao thử", bm);
  return { fam, bm, tokBm, anh, tokMay: may.token as string };
}
const VOUCHER = ["aiicafe_20k", "aiicafe_50k", "aiicafe_100k", "sach_aiilab", "workshop_aiilab"];

after(() => datMuaQua(true));

test("#1047 tắt mua quà: voucher đã có bị gỡ khỏi kho (Ba Mẹ + Con), thư viện không còn nhóm Ba Mẹ mua, không thêm / tạo / đổi được; bật lại thì hiện lại", async () => {
  datMuaQua(true);
  const { tokBm, anh, tokMay } = await nha();
  // lúc còn bật: nhà đã lỡ «Mua» voucher vào kho của con (+ quà gieo mặc định có AiiCafe 20k / 50k)
  const r = await m(tokBm, "qua/thu-vien", { mau: ["aiicafe_100k", "sach_aiilab", "workshop_aiilab"], con: anh, soLuong: { aiicafe_100k: 1, sach_aiilab: 1, workshop_aiilab: 1 } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const maCo = async () => ((await m(tokBm, `qua?con=${anh}`)).body.ds as any[]).map((x) => x.mau ?? x.ten);
  for (const x of VOUCHER) assert.ok((await maCo()).includes(x), `bật: kho có ${x}`);
  const vc = ((await m(tokBm, `qua?con=${anh}`)).body.ds as any[]).find((x) => x.mau === "sach_aiilab");

  datMuaQua(false);
  // Ba Mẹ: không còn voucher trong «Quà của <Con>», quà nhà vẫn đủ
  const co = await maCo();
  for (const x of VOUCHER) assert.ok(!co.includes(x), `tắt: kho không còn ${x}`);
  assert.ok(co.includes("bua_toi") && co.includes("lego"), "quà nhà / Lego vẫn còn");
  // thư viện: chỉ còn Quà nhà
  const tv = (await m(tokBm, `qua/thu-vien?con=${anh}`)).body.nhom as any[];
  assert.deepEqual(tv.map((x) => x.ma), ["qua_nha"]);
  // không thêm được quà Ba Mẹ mua (app bản cũ gửi lên)
  const them = await m(tokBm, "qua/thu-vien", { mau: ["aiicafe_20k"], con: anh });
  assert.equal(them.status, 409);
  assert.equal(them.body.error, "mua_qua_tat");
  // không tạo voucher riêng; quà thường vẫn tạo được
  assert.equal((await m(tokBm, "qua", { ten: "AiiCafe 30k", loai: "voucher", sao: 300, menhGia: 30000 })).status, 409);
  assert.equal((await m(tokBm, "qua", { ten: "Đi bơi", loai: "qua", sao: 100, apCho: [anh] })).status, 200);
  // quà gợi ý mặc định: không còn voucher
  const md = (await m(tokBm, "qua/mac-dinh")).body.ds as any[];
  assert.ok(md.every((x) => x.loai !== "voucher") && !md.some((x) => x.ma === "lego"), "#1231: Lego (nhóm Ba Mẹ mua) không còn trong quà gợi ý khi tắt mua quà");
  // Con (khay máy): cửa hàng không có voucher, đổi voucher cũ bị chặn
  const ch = (await dv(tokMay, "hoc-vien/cua-hang")).body.qua as any[];
  assert.ok(ch.length > 0 && ch.every((x) => x.loai !== "voucher"), JSON.stringify(ch.map((x) => x.ten)));
  const doi = await dv(tokMay, `hoc-vien/doi/${vc.id}`, {});
  assert.deepEqual([doi.status, doi.body.error], [409, "mua_qua_tat"]);
  // «Mua thêm» / đặt số voucher (app bản cũ) bị chặn; Lego cũng không «mua thêm» được
  assert.equal((await m(tokBm, `qua/${vc.id}/mua-them`, { them: 1 })).status, 409);
  assert.equal((await m(tokBm, `qua/${vc.id}/so-luong`, { soLuong: 3 })).status, 409);
  const lego = ((await m(tokBm, `qua?con=${anh}`)).body.ds as any[]).find((x) => x.mau === "lego");
  assert.equal((await m(tokBm, `qua/${lego.id}/mua-them`, { them: 1 })).status, 409);

  // bật lại ⇒ voucher cũ hiện lại (không xoá dữ liệu)
  datMuaQua(true);
  for (const x of VOUCHER) assert.ok((await maCo()).includes(x), `bật lại: kho có ${x}`);
});

test("#1047 tắt mua quà: nhà mới không được gieo voucher AiiCafe", async () => {
  datMuaQua(false);
  const { tokBm, anh } = await nha();
  const ds = (await m(tokBm, `qua?con=${anh}`)).body.ds as any[];
  assert.ok(ds.length >= 4, JSON.stringify(ds.map((x) => x.ten)));
  assert.ok(!ds.some((x) => x.mau === "lego"), "#1231: không tự gieo «Bộ Lego» — Lần đầu không hiện quà Ba Mẹ mua để Ba Mẹ chọn");
  datMuaQua(true);
  const ca = (await m(tokBm, `qua?con=${anh}`)).body.ds as any[];
  assert.ok(ca.every((x) => x.loai !== "voucher"), "không có voucher nào được tạo khi gieo");
});

test("#1231 tắt mua quà: bước «Quà của <bé>» (qua/mac-dinh không gửi chon) không tự thêm Lego; Lego đã có của nhà cũ vẫn giữ", async () => {
  datMuaQua(false);
  const { tokBm, anh } = await nha();
  // app bản cũ «Mẫu» / chọn mặc định không gửi chon ⇒ chỉ tạo quà nhà còn thiếu
  assert.equal((await m(tokBm, "qua/mau", {})).status, 200);
  assert.equal((await m(tokBm, "qua/mac-dinh", { con: anh })).status, 200);
  const ds = (await m(tokBm, `qua?con=${anh}`)).body.ds as any[];
  assert.ok(!ds.some((x) => x.mau === "lego"), JSON.stringify(ds.map((x) => x.ten)));
  assert.ok(ds.some((x) => x.mau === "bua_toi"), "quà nhà mặc định vẫn có");
  // nhà cũ đã có Lego (gieo lúc còn bật) ⇒ bỏ tick quà mặc định khi tắt không xoá Lego
  datMuaQua(true);
  const cu = await nha();
  datMuaQua(false);
  assert.equal((await m(cu.tokBm, "qua/mac-dinh", { chon: ["bua_toi"], con: cu.anh })).status, 200);
  assert.ok(((await m(cu.tokBm, `qua?con=${cu.anh}`)).body.ds as any[]).some((x) => x.mau === "lego"), "Lego đã có giữ nguyên");
  datMuaQua(true);
});
