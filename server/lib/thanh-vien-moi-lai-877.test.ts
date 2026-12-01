// #877 (lần 2) — mời lại số / email đã là người nhà phải bị chặn, kể cả khi định danh lưu dạng khác. Qua API /api/m/* trên PGlite.
// Dữ liệu nhà cũ gieo TỰ ĐỘNG vào MỌI bảng có cột family_id (đọc information_schema) ⇒ thêm bảng mới mà quên chuyển thì test đỏ.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { q } = await import("./db.ts");
const { sha } = await import("./auth.ts");
const tv = await import("./thanh-vien.ts");
const { bangM4b } = await import("./tuan-thu.ts");
const { bangMang } = await import("./dns-gia-dinh.ts");
const { bangLog } = await import("./log-may.ts");
const { damBaoBang } = await import("./admin.ts");

type Kq = { status: number; body: any };
let soIp = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}): Promise<Kq> => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.9.0.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() };
};
let soDt = 0;
const sdt = () => `0955${String(++soDt).padStart(6, "0")}`;
async function dangKy(ten: string, so = sdt()) {
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { tok: r.body.token as string, so };
}
const famCua = async (tok: string) => {
  const id = (await m("toi", { tok })).body.baMe.id;
  return { id, fam: (await q<{ family_id: string }>(`select family_id from parents where id = $1`, [id]))[0].family_id };
};
/** Mời `so` vào nhà của `tok` ⇒ id lời mời. */
const moi = async (tok: string, so: string, quyen = "ba_me") => (await m("thanh-vien/moi", { tok, body: { dinhDanh: so, quyen, tenGoi: "Người nhà" } })).body.id as string;
async function vaoBangLoiMoi(ma: string, ten: string) {
  const so = sdt(), otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("moi/dang-ky", { body: { ma, dinhDanh: so, otp: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}


test("mời lại SĐT / email đã là người nhà ⇒ 409 da_trong_nha, nêu tên + quyền; không tạo lời mời; dạng lưu khác (+84, hoa thường, email Facebook) vẫn nhận ra", async () => {
  const ba = await dangKy("Mẹ Lan");
  const { fam } = await famCua(ba.tok);
  const gv = sdt(), gv2 = sdt();
  const cho0 = (await m("thanh-vien", { tok: ba.tok })).body.loiMoi.length;
  // người nhà thật: vào bằng lời mời rồi bị chặn mời lại
  const id1 = await moi(ba.tok, gv);
  const tokGv = await dangKy("Cô Ba", gv);
  const cho = (await m("moi/cho-toi", { tok: tokGv.tok })).body.ds.find((x: any) => x.id === id1);
  assert.equal((await m("moi/nhan", { tok: tokGv.tok, body: { id: cho.id } })).status, 200);
  const lai = await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: gv, quyen: "ba_me", tenGoi: "Giáo viên" } });
  assert.equal(lai.status, 409);
  assert.equal(lai.body.error, "da_trong_nha");
  assert.match(lai.body.message, /Cô Ba.*đã ở trong nhà rồi/);
  assert.equal((await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: `+84${gv.slice(1)}`, quyen: "ba_me" } })).body.error, "da_trong_nha");
  assert.equal((await m("thanh-vien", { tok: ba.tok })).body.loiMoi.length, cho0, "không sinh lời mời");
  // dòng cũ lưu dạng không chuẩn (84…, có dấu cách)
  await q(`insert into parents(id, family_id, dinh_danh, ten, vai) values ('p877a', $1, $2, 'Chú Tư', 'trong_giup')`, [fam, `84 ${gv2.slice(1)}`]);
  assert.equal((await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: gv2, quyen: "ba_me" } })).body.error, "da_trong_nha");
  await q(`insert into parents(id, family_id, dinh_danh, ten, vai) values ('p877b', $1, 'Co.Nam@Vidu.VN', 'Cô Năm', 'ba_me')`, [fam]);
  assert.equal((await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: "co.nam@vidu.vn", quyen: "ba_me" } })).body.error, "da_trong_nha");
  // tài khoản Facebook: email đã liên kết
  await q(`insert into parents(id, family_id, dinh_danh, ten, vai) values ('p877c', $1, 'fb:877', 'Bác Sáu', 'ba_me')`, [fam]);
  await q(`insert into ba_me_mxh(nguon, sub, parent_id, email) values ('facebook', '877', 'p877c', 'bac.sau@vidu.vn')`);
  const r = await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: "Bac.Sau@vidu.vn", quyen: "trong_giup" } });
  assert.equal(r.body.error, "da_trong_nha");
  assert.match(r.body.message, /Bác Sáu/);
  // người đã mời ra (vai roi) thì mời lại được
  await q(`update parents set vai = 'roi', dinh_danh = dinh_danh || '#roi:p877a' where id = 'p877a'`);
  assert.equal((await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: gv2, quyen: "ba_me" } })).status, 200);
});
