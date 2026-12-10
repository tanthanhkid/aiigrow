// Kho việc «Một ngày của <Con>» (Bàn bm-thiet-lap-con 10/12 — #1165): GET/POST nhiem-vu/kho.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const g = await import("./gia-dinh.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");
const { tenNgan } = await import("./bo-nhiem-vu.ts");

const m = async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLyM(new Request(`http://x/api/m/${duong}`, { method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: body === undefined ? undefined : JSON.stringify(body) }), duong.split("/"));
  return { status: r.status, body: (await r.json()) as any };
};

// 55 mã hình của màn «Chọn hình cho việc» (Bàn them-468cr8si) — tên không dấu theo nhãn; kho hình dùng chung cùng mã.
const HINH_55 = ["sach", "cay_but", "vo_ghi", "may_tinh", "chu_abc", "ngoai_ngu", "tu_duy", "thi_nghiem", "robot", "lap_trinh",
  "dan_piano", "dan_guitar", "trong", "hat", "nhac", "ve_tranh", "co_ve", "thu_cong", "lego", "may_anh",
  "chay_bo", "boi", "bong_da", "bong_ro", "da_cau_cau_long", "bong_ban", "nhay_day", "dap_xe", "yoga", "hit_dat_tap_ta",
  "quet_nha", "lau_nha", "lau_ban", "do_rac", "may_giat", "phoi_do", "gap_quan_ao", "rua_chen", "nau_com", "nhat_rau", "tuoi_cay", "chau_cay", "cho_thu_cung_an", "di_cho", "cham_ba_me",
  "danh_rang", "tam_goi", "day_dung_gio", "di_ngu", "uong_nuoc", "soan_cap", "don_giuong", "goi_ong_ba", "viet_thiep", "yeu_thuong"];

test("kho việc (Bàn 10/12): Học 20 · Vận động 18 · Giúp Ba Mẹ 20 theo chủ đề + Xem thêm 100 · Khác 15; mã không trùng, mỗi việc có hình", async () => {
  const { bm } = await taoNha();
  const tok = await taoPhien(bm);
  const r = await m(tok, "nhiem-vu/kho");
  assert.equal(r.status, 200);
  const kho = r.body;
  assert.equal(HINH_55.length, 55);
  assert.equal(kho.ds.length, 173);
  const chinh = kho.ds.filter((v: any) => !v.xemThem), them = kho.ds.filter((v: any) => v.xemThem);
  assert.deepEqual(["hoc", "van_dong", "giup", "khac"].map((x) => chinh.filter((v: any) => v.muc === x).length), [20, 18, 20, 15]);
  assert.equal(them.length, 100);
  assert.ok(them.every((v: any) => v.muc === "giup" && /^giup_\d+_\d+$/.test(v.ma)), "kho Xem thêm giữ mã cũ giup_x_y");
  assert.equal(kho.chuDe.length, 10);
  for (const cd of kho.chuDe) assert.equal(them.filter((v: any) => v.chuDe === cd.ten).length, 10, `chủ đề ${cd.ten} đủ 10 việc`);
  // 20 việc Giúp Ba Mẹ chính: chủ đề theo thứ tự trên Bàn, chủ đề nào cũng thuộc 10 chủ đề
  const cdChinh = [...new Set(chinh.filter((v: any) => v.muc === "giup").map((v: any) => v.chuDe))];
  assert.deepEqual(cdChinh, ["Giặt giũ", "Bếp núc", "Dọn bếp", "Phòng khách", "Phòng ngủ", "Cây & thú cưng", "Mua sắm", "Chăm Ba Mẹ"]);
  assert.ok(cdChinh.every((c) => kho.chuDe.some((x: any) => x.ten === c)));
  assert.equal(new Set(kho.ds.map((v: any) => v.ma)).size, kho.ds.length, "mã không trùng");
  for (const muc of ["hoc", "van_dong", "giup", "khac"]) {
    const ten = chinh.filter((v: any) => v.muc === muc).map((v: any) => v.ten);
    assert.equal(new Set(ten).size, ten.length, `tên trong mục ${muc} không trùng`);
  }
  for (const v of kho.ds) {
    assert.ok(HINH_55.includes(v.hinh), `${v.ma} có mã hình thuộc kho 55 hình (đang: ${v.hinh})`);
    assert.ok([5, 10, 15, 20].includes(v.sao), `${v.ma} sao hợp lệ`);
    assert.equal(typeof v.lon, "boolean");
  }
  // tên + sao đúng như Bàn (mẫu mỗi mục), mã cũ giữ nguyên
  const tim = (ma: string) => kho.ds.find((v: any) => v.ma === ma);
  assert.deepEqual([tim("hoc_1").ten, tim("hoc_1").sao, tim("hoc_1").hinh], ["Đọc sách 20 phút", 10, "sach"]);
  assert.deepEqual([tim("hoc_3").ten, tim("hoc_3").sao], ["Học 10 từ tiếng Anh", 10]);
  assert.deepEqual([tim("hoc_5").ten, tim("hoc_5").sao, tim("hoc_5").hinh], ["Học 1 bài với AiiRob", 20, "robot"]);
  assert.deepEqual([tim("van_dong_8").ten, tim("van_dong_8").sao, tim("van_dong_8").hinh], ["Bơi 30 phút (có người lớn)", 20, "boi"]);
  assert.deepEqual(chinh.filter((v: any) => v.muc === "hoc").slice(0, 4).map((v: any) => [v.ten, v.sao, v.hinh]),
    [["Đọc sách 20 phút", 10, "sach"], ["Kể lại truyện vừa đọc", 10, "hat"], ["Tập đàn piano 20 phút", 15, "dan_piano"], ["Tập đàn guitar 20 phút", 15, "dan_guitar"]]);
  assert.deepEqual(chinh.filter((v: any) => v.muc === "giup").slice(0, 1).map((v: any) => [v.ten, v.sao, v.chuDe, v.hinh]), [["Phơi quần áo", 15, "Giặt giũ", "phoi_do"]]);
  assert.deepEqual(chinh.filter((v: any) => v.muc === "khac").map((v: any) => v.ten).slice(-1), ["Cho đồ cũ làm từ thiện"]);
  assert.equal(tim("giup_1_3").ten, "Nấu cơm bằng nồi cơm điện (đong gạo, vo gạo, bấm nút)");
});

test("kho việc: giao việc chạm ＋ (mọi mục, cả Xem thêm) — đúng hình, cách nộp; không tạo lại; mã lạ 400; tên dài rút gọn", async () => {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const con = await g.taoCon(fam, { ten: "Bảo Anh" });
  const kho = (await m(tok, "nhiem-vu/kho")).body;
  const ma = (ten: string) => kho.ds.find((v: any) => v.ten === ten).ma;
  const dai = kho.ds.find((v: any) => [...v.ten].length > 60);
  const chon = [ma("Đọc sách 20 phút"), ma("Tập đàn piano 20 phút"), ma("Hát một bài"), ma("Nhảy dây 100 cái"), ma("Học 1 bài với AiiRob"),
    ma("Phơi quần áo"), ma("Đánh răng sáng tối"), ma("Cho đồ cũ làm từ thiện"), ma("Viết thiệp cảm ơn"), dai.ma];
  let r = await m(tok, "nhiem-vu/kho", { con, chon });
  assert.equal(r.status, 200);
  assert.equal(r.body.taoMoi, chon.length);
  r = await m(tok, "nhiem-vu/kho", { con, chon: [ma("Đọc sách 20 phút"), ma("Phơi quần áo")] });
  assert.equal(r.body.taoMoi, 0, "đã có thì không tạo lại");
  assert.equal((await m(tok, "nhiem-vu/kho", { con, chon: ["khong-co"] })).status, 400);
  const nv = await q<{ ten: string; bang_chung: string; giao_cho: string | null; mo_ta: string; diem: number; hinh: string; nhom: string; lap_lai: string; toi_da_ngay: number }>(
    `select ten, bang_chung, giao_cho, mo_ta, diem, hinh, nhom, lap_lai, toi_da_ngay from tasks where family_id = $1`, [fam]);
  const tim = (t: string) => nv.find((x) => x.ten === t)!;
  assert.deepEqual([tim("Đọc sách 20 phút").bang_chung, tim("Đọc sách 20 phút").hinh, tim("Đọc sách 20 phút").nhom], ["ghi_am", "sach", "doc_sach"]);
  assert.deepEqual([tim("Tập đàn piano 20 phút").bang_chung, tim("Tập đàn piano 20 phút").hinh, tim("Tập đàn piano 20 phút").diem], ["anh", "dan_piano", 15]);
  assert.equal(tim("Hát một bài").bang_chung, "ghi_am");
  assert.deepEqual([tim("Nhảy dây 100 cái").bang_chung, tim("Nhảy dây 100 cái").hinh], ["xong", "nhay_day"]);
  assert.deepEqual([tim("Học 1 bài với AiiRob").bang_chung, tim("Học 1 bài với AiiRob").giao_cho], ["tu_dong", null]);
  assert.deepEqual([tim("Phơi quần áo").bang_chung, tim("Phơi quần áo").hinh, tim("Phơi quần áo").nhom, tim("Phơi quần áo").giao_cho], ["anh", "phoi_do", "viec_nha", con]);
  assert.deepEqual([tim("Đánh răng sáng tối").bang_chung, tim("Đánh răng sáng tối").hinh, tim("Đánh răng sáng tối").nhom, tim("Đánh răng sáng tối").toi_da_ngay],
    ["xong", "danh_rang", "ky_nang", 2], "đánh răng sáng tối: 2 lượt/ngày");
  // việc Khác không hợp «mỗi ngày bấm Xong»: nộp ảnh, lặp riêng
  assert.deepEqual([tim("Cho đồ cũ làm từ thiện").bang_chung, tim("Cho đồ cũ làm từ thiện").lap_lai], ["anh", "mot_lan"]);
  assert.deepEqual([tim("Viết thiệp cảm ơn").bang_chung, tim("Viết thiệp cảm ơn").lap_lai], ["anh", "cuoi_tuan"]);
  assert.equal(tim("Phơi quần áo").lap_lai, "hang_ngay");
  const d = nv.find((x) => x.mo_ta === dai.ten)!;
  assert.ok(d && [...d.ten].length <= 60 && d.giao_cho === con && d.bang_chung === "anh" && d.hinh === dai.hinh);
  // hình hiện ở danh sách việc của Ba Mẹ (GET nhiem-vu)
  const ds = (await m(tok, "nhiem-vu")).body.ds as any[];
  assert.equal(ds.find((x) => x.ten === "Tập đàn piano 20 phút").hinh, "dan_piano");
});

test("tenNgan: bỏ phần ví dụ trong ngoặc, còn dài thì cắt ở khoảng trắng", () => {
  assert.equal(tenNgan("Lấy giúp đồ dùng khi ba mẹ đang bận tay (kính lão, điện thoại, bấm móng tay)"), "Lấy giúp đồ dùng khi ba mẹ đang bận tay");
  const t = tenNgan("Thu dọn đồ đạc ngoài trời/sân thượng cất vào nhà mỗi khi trời đổ mưa");
  assert.ok(t.length <= 60 && !t.endsWith(" "));
  assert.equal(tenNgan("Rửa chén"), "Rửa chén");
});
