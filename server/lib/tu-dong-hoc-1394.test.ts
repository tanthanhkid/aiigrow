// #1394: trang .edu / .edu.vn và app học TỰ ĐỘNG ở nhóm «Không tính phút» — Ba Mẹ không phải thêm tay, Con không phải xin. Ba Mẹ đã tự đặt
// (Tính phút / Không tính phút / bỏ khỏi danh sách — cả nhà hay riêng Con) ⇒ theo Ba Mẹ, không bị tự động ghi đè lại.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const la = await import("./luat-app.ts");
const cd = await import("./che-do-chan.ts");
const am = await import("./app-may.ts");
const { taoPolicy } = await import("./may-con.ts");
const { chinhSachChung } = await import("./chinh-sach.ts");
const { chinhSachWebCho } = await import("./web.ts");
const { canDeY } = await import("./can-de-y.ts");
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const { taoPhien } = await import("./auth.ts");
const { q, one } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) => async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const m = goi(xuLyM, "m"), dv = goi(xuLyMay, "device");
const tuanThu = { trangThai: "tuan_thu" as const, diem: 100, vanDe: [], khoaGiaiTri: false, moKhanCapDen: null };

test("#1394 khớp đuôi tên miền: chỉ đúng nhãn cuối .edu / .edu.vn (gồm tên miền con); khoaSo ra «edu» cho tên miền .edu", () => {
  for (const x of ["scratch.mit.edu", "vio.edu.vn", "lms.hcmus.edu.vn", "edu.vn", "edu", "https://www.vio.edu.vn/bai/1"]) assert.ok(la.laTrangHocTuDong(x), x);
  for (const x of ["education.com", "myedu.com", "edu.com.vn", "fakeedu.vn", "edu-game.io", "eduvn.com", "vio.edu.vn.example.com", ""]) assert.ok(!la.laTrangHocTuDong(x), x);
  assert.deepEqual(la.khoaSo("scratch.mit.edu"), ["scratch.mit.edu", "mit.edu", "edu"]);
  assert.deepEqual(la.khoaSo("lms.hcmus.edu.vn"), ["lms.hcmus.edu.vn", "hcmus.edu.vn", "edu.vn"]);
  assert.deepEqual(la.khoaSo("youtube.com"), ["youtube.com"]);
  // app: định danh có sẵn hoặc thể loại Giáo dục; KHÔNG theo tên hiển thị (Con đặt tên game «Scratch» được); Roblox tự xưng Giáo dục không tự mở
  assert.ok(la.laAppHocTuDong({ muc: "org.khanacademy.android", ten: "Khan Academy" }));
  assert.ok(!la.laAppHocTuDong({ muc: "vn.x.y", ten: "VioEdu" }));
  assert.ok(!la.laAppHocTuDong({ muc: "minecraft.exe", ten: "Scratch" }));
  assert.ok(la.laAppHocTuDong({ muc: "com.la.hoc", ten: "Lạ", theLoai: "public.app-category.education" }));
  assert.ok(la.laAppHocTuDong({ muc: "com.mojang.minecraftedu", ten: "Minecraft Education", theLoai: "education" }));
  assert.ok(!la.laAppHocTuDong({ muc: "com.roblox.client", ten: "Roblox", theLoai: "education" }));
  assert.ok(!la.laAppHocTuDong({ muc: "com.game.x", ten: "Game X", theLoai: "public.app-category.games" }));
  assert.equal(am.sachApp({ khoa: "a", muc: "com.x.y", ten: "X", theLoai: "public.app-category.education" } as never)?.the_loai, "education");
  assert.equal(am.sachApp({ khoa: "a", muc: "com.x.y", ten: "X" })?.the_loai, null);
});

test("#1394 trang học: nhà mới vào được, không phải xin; hết sao vẫn mở (Tính phút vẫn khoá); Ba Mẹ bỏ / đổi nhóm thì theo Ba Mẹ, không tự thêm lại", async () => {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const con = await g.taoCon(fam, { ten: "An" });
  // 1. nhà mới: trang .edu / .edu.vn ⇒ «Không tính phút» ngay
  for (const x of ["scratch.mit.edu", "vio.edu.vn", "lms.hcmus.edu.vn"]) assert.equal((await la.phanLoai(fam, con, x)).loai, "hoc", x);
  // 3. không khớp ⇒ vẫn chưa xếp như cũ
  for (const x of ["education.com", "edu.com.vn", "myedu.com"]) assert.equal((await la.phanLoai(fam, con, x)).loai, "chua_phan_loai", x);
  assert.equal(la.phanLoaiTu(await la.dsLuat(fam), con, "scratch.mit.edu"), "hoc");
  // 2. máy Con nhận «edu» / «edu.vn» trong nhóm Không tính phút; Con mới (chưa có sao) ⇒ trang học vẫn ở «cho», youtube (Tính phút) bị chặn
  await la.datLuat(fam, { con, muc: "youtube.com", ten: "youtube.com", loai: "tinh_phut" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop");
  const dev = async () => (await one<any>(`select * from devices where id = $1`, [may.deviceId]))!;
  let p = await taoPolicy(await dev(), con, { gioMaySai: false });
  assert.ok(p.luat.some((l) => l.muc === "edu" && l.loai === "hoc") && p.luat.some((l) => l.muc === "edu.vn" && l.loai === "hoc"));
  const w = chinhSachWebCho(p);
  assert.ok(w.cho.some((d) => d === "edu") && w.cho.some((d) => d === "edu.vn") && w.chan.some((d) => d === "youtube.com") && !w.chan.some((d) => d === "edu.vn"));
  // phút dùng trang học vẫn ghi để Ba Mẹ xem, loại «hoc» (không trừ sao)
  await dv(may.token, "dong-bo", { usage: [{ muc: "vio.edu.vn", phut: 10 }] });
  assert.equal((await one<{ loai: string; phut: number }>(`select loai, phut from usage where child_id = $1 and muc = 'vio.edu.vn'`, [con]))?.loai, "hoc");
  // Ba Mẹ thấy hai mục tự động ở «Không tính phút», có nhãn
  let ds = await cd.danhSachCon(fam, con);
  assert.deepEqual(ds.web.khongTinhPhut.filter((x) => x.tuDong).map((x) => [x.ten, x.tuDong, x.theoCaNha]).sort(), [["edu", "trang_hoc", true], ["edu.vn", "trang_hoc", true]]);

  // 4. Ba Mẹ chặn riêng vio.edu.vn (thêm rồi bỏ khỏi danh sách) ⇒ chặn; máy nhận «chan» cho đúng trang; đồng bộ lại vẫn chặn; trang .edu khác vẫn mở
  assert.equal((await m(tok, `con/${con}/danh-sach`, { muc: "vio.edu.vn", nhom: "tinh_phut" })).status, 200);
  assert.equal((await la.phanLoai(fam, con, "vio.edu.vn")).loai, "giai_tri", "Ba Mẹ đặt Tính phút ⇒ theo Ba Mẹ");
  assert.equal((await m(tok, `con/${con}/danh-sach/bo`, { muc: "vio.edu.vn" })).body.bo, 1);
  for (let lan = 0; lan < 2; lan++) {
    assert.equal((await la.phanLoai(fam, con, "vio.edu.vn")).loai, "chua_phan_loai");
    assert.equal((await la.phanLoai(fam, con, "lop.vio.edu.vn")).loai, "chua_phan_loai", "tên miền con của trang đã bỏ cũng không mở");
    assert.equal((await la.phanLoai(fam, con, "olm.edu.vn")).loai, "hoc");
    p = await taoPolicy(await dev(), con, { gioMaySai: false });
    assert.ok(p.luat.some((l) => l.muc === "vio.edu.vn" && l.loai === "chan"), JSON.stringify(p.luat));
    assert.ok(chinhSachWebCho(p).chan.includes("vio.edu.vn"));
    const cs = await chinhSachChung(await dev(), con, tuanThu);
    assert.ok(cs.ungDung.chan.some((x) => x.muc === "vio.edu.vn" && x.kieu === "web"));
    assert.ok(cs.ungDung.hoc.some((x) => x.muc === "edu.vn"));
  }
  // «Mở hết»: không chặn gì ⇒ không gửi «chan»
  await q(`update children set che_do_chan = 'mo_het' where id = $1`, [con]);
  assert.ok(!(await taoPolicy(await dev(), con, { gioMaySai: false })).luat.some((l) => l.loai === "chan"));
  await q(`update children set che_do_chan = 'theo_danh_sach' where id = $1`, [con]);

  // Ba Mẹ đổi mục tự động «edu.vn» sang Tính phút cho An ⇒ theo Ba Mẹ, hết nhãn tự động
  assert.equal((await m(tok, `con/${con}/danh-sach/doi`, { muc: "edu.vn", nhom: "tinh_phut" })).status, 200);
  assert.equal((await la.phanLoai(fam, con, "olm.edu.vn")).loai, "giai_tri");
  ds = await cd.danhSachCon(fam, con);
  assert.ok(ds.web.tinhPhut.some((x) => x.ten === "edu.vn" && !x.tuDong));
  // Con khác vẫn tự động
  const em = await g.taoCon(fam, { ten: "Em" });
  assert.equal((await la.phanLoai(fam, em, "olm.edu.vn")).loai, "hoc");

  // Ba Mẹ bỏ «edu» cho cả nhà ⇒ dòng loai_tru cả nhà giữ chỗ, mục tự động không quay lại
  assert.equal((await m(tok, "luat", { muc: "edu", loai: "chan" })).status, 200);
  assert.equal((await one<{ loai: string }>(`select loai from app_rules where family_id = $1 and child_id = '' and muc = 'edu'`, [fam]))?.loai, "loai_tru");
  assert.equal((await la.phanLoai(fam, em, "scratch.mit.edu")).loai, "chua_phan_loai");
  assert.ok(!(await la.dsLuat(fam)).some((l) => l.muc === "edu" && l.loai === "hoc"));
  assert.ok(!(await cd.danhSachCon(fam, em)).web.khongTinhPhut.some((x) => x.ten === "edu"));
});

test("#1394 trang .edu bị bỏ đầu giống bundle vẫn vào luật web chặn; app không khớp mục ảo «edu»; màn phút dùng thấy mục tự động", async () => {
  const { kieuMuc } = await import("./chinh-sach.ts");
  const { docDongDung } = await import("./phut-dung.ts");
  assert.equal(kieuMuc("com.studio.edu"), "app");
  assert.ok(!la.khoaSo("com.studio.edu").includes("edu"));
  const w = chinhSachWebCho({ luat: [{ muc: "edu", loai: "hoc", nhom: null, giaPhanNghin: null }, { muc: "app.school.edu", loai: "chan", nhom: null, giaPhanNghin: null, kieu: "web" }],
    allowlistHeThong: [], phien: null, webChiChoPhep: false } as never);
  assert.ok(w.chan.some((d) => d === "app.school.edu") && w.cho.some((d) => d === "edu"));
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Phút" });
  const luat = await la.dsLuat(fam);
  assert.ok(luat.some((l) => l.muc === "edu") && !la.boTrangHocAo(luat).some((l) => l.muc === "edu"));
  assert.equal(am.trangThaiApp("com.studio.edu", con, la.boTrangHocAo(luat) as never).trangThai, "chua_xep", "gói Android đuôi .edu không thành app học");
  assert.ok((await docDongDung(fam, con, "2026-12-19", new Date())).luat.some((l) => l.muc === "edu.vn" && l.loai === "hoc"));
  assert.equal((await la.phanLoai(fam, con, "org.foo.edu")).loai, "chua_phan_loai", "gói app đuôi .edu không thành Không tính phút");
  assert.equal(la.phanLoaiTu(await la.dsLuat(fam), con, "vn.abc.edu.vn"), "chua_phan_loai");
  // dòng cả nhà «edu.vn» đã hết hạn (duyệt «Hôm nay» cũ) ⇒ mục tự động vẫn đổi nhóm được
  await q(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom, het) values ($1, '', 'edu.vn', 'edu.vn', 'hoc', 'khac', now() - interval '1 day')`, [fam]);
  await cd.doiNhomDanhSach(fam, con, { muc: "edu.vn", nhom: "tinh_phut" } as never);
  assert.equal((await la.phanLoai(fam, con, "olm.edu.vn")).loai, "giai_tri");
});

test("#1394 nhà cũ đã có luật cho trang .edu ⇒ giữ nguyên luật cũ", async () => {
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Cũ" });
  await la.datLuat(fam, { muc: "vio.edu.vn", ten: "vio.edu.vn", loai: "tinh_phut" });
  await la.datLuat(fam, { con, muc: "scratch.mit.edu", ten: "scratch.mit.edu", loai: "tinh_phut" });
  assert.equal((await la.phanLoai(fam, con, "vio.edu.vn")).loai, "giai_tri");
  assert.equal((await la.phanLoai(fam, con, "scratch.mit.edu")).loai, "giai_tri");
  assert.equal((await la.phanLoai(fam, con, "khac.edu.vn")).loai, "hoc");
});

test("#1394 app học máy báo lên tự vào «Không tính phút» (định danh / thể loại Giáo dục, không theo tên), không thành «app mới»; Roblox không tự mở; Ba Mẹ đã đặt thì giữ", async () => {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const con = await g.taoCon(fam, { ten: "Bin" });
  await la.datLuat(fam, { con, muc: "com.duolingo", ten: "Duolingo", loai: "tinh_phut" });      // Ba Mẹ đã đặt riêng cho Bin
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "android"), "android", "Điện thoại của Bin");
  const app = (muc: string, ten: string, theLoai?: string) => ({ khoa: muc, muc, ten, nguon: "launcher", ...(theLoai ? { theLoai } : {}) });
  const ds = [app("org.khanacademy.android", "Khan Academy"), app("vn.vioedu.hoc", "VioEdu", "education"), app("com.duolingo", "Duolingo"),
    app("com.duolingo.duolingoapp", "Duolingo"), app("com.gia.scratch", "Scratch"),
    app("com.roblox.client", "Roblox", "education"), app("com.mojang.minecraftedu", "Minecraft Education", "education"),
    app("com.la.hoc", "Lạ Học", "public.app-category.education"), app("com.game.x", "Game X")];
  assert.equal((await dv(may.token, "ung-dung", { du: true, bam: "a".repeat(64), ds })).status, 200);
  for (const x of ["org.khanacademy.android", "vn.vioedu.hoc", "com.mojang.minecraftedu", "com.la.hoc"]) assert.equal((await la.phanLoai(fam, con, x)).loai, "hoc", x);
  assert.equal((await la.phanLoai(fam, con, "com.duolingo")).loai, "giai_tri", "Ba Mẹ đã đặt ⇒ giữ");
  assert.equal((await la.phanLoai(fam, con, "com.duolingo.duolingoapp")).loai, "chua_phan_loai", "cùng app khác định danh, Ba Mẹ đã đặt theo tên ⇒ không tự xếp");
  assert.equal((await la.phanLoai(fam, con, "com.gia.scratch")).loai, "chua_phan_loai", "tên «Scratch» mà định danh lạ ⇒ không tự mở");
  assert.equal((await la.phanLoai(fam, con, "com.roblox.client")).loai, "chua_phan_loai", "Roblox tự xưng Giáo dục ⇒ không tự mở");
  assert.equal((await la.phanLoai(fam, con, "com.game.x")).loai, "chua_phan_loai");
  const tu = await q<{ muc: string; child_id: string; tu_dong: string }>(`select muc, child_id, tu_dong from app_rules where family_id = $1 and tu_dong is not null order by muc`, [fam]);
  assert.deepEqual(tu.map((x) => [x.muc, x.child_id, x.tu_dong]),
    [["com.la.hoc", "", "app_hoc"], ["com.mojang.minecraftedu", "", "app_hoc"], ["org.khanacademy.android", "", "app_hoc"], ["vn.vioedu.hoc", "", "app_hoc"]]);
  const dsCon = await cd.danhSachCon(fam, con);
  assert.ok(dsCon.app.khongTinhPhut.some((x) => x.ten === "Khan Academy" && x.tuDong === "app_hoc"));
  // máy nhận app học trong nhóm Không tính phút
  const cs = (await dv(may.token, "nhip", {})).body.chinhSach;
  assert.ok(cs.ungDung.hoc.some((x: any) => x.muc === "org.khanacademy.android" && x.kieu === "app"));

  // app cài SAU danh sách đầu: app học tự xếp ⇒ không báo «app mới»; game vẫn báo
  await q(`update devices set app_dau_luc = now() - interval '2 hours' where id = $1`, [may.deviceId]);
  await q(`update app_may set dau_luc = now() - interval '2 hours' where device_id = $1`, [may.deviceId]);
  assert.equal((await dv(may.token, "ung-dung", { du: false, bamTruoc: "a".repeat(64), bam: "b".repeat(64),
    them: [app("org.khankids.android", "Khan Academy Kids"), app("com.game.y", "Game Y")], bo: [] })).status, 200);
  const moi = (await canDeY(fam)).ds.filter((x) => x.loai === "app_moi");
  assert.equal(moi.length, 1);
  assert.match(moi[0].phu, /Game Y/);
  assert.doesNotMatch(moi[0].phu, /Khan/);

  // Ba Mẹ bỏ app tự xếp cho cả nhà ⇒ loai_tru cả nhà; máy báo lại không tự thêm lại
  assert.equal((await m(tok, "luat", { muc: "org.khanacademy.android", loai: "chan" })).status, 200);
  assert.equal((await one<{ loai: string }>(`select loai from app_rules where family_id = $1 and child_id = '' and muc = 'org.khanacademy.android'`, [fam]))?.loai, "loai_tru");
  await dv(may.token, "ung-dung", { du: true, bam: "c".repeat(64), ds });
  assert.equal((await la.phanLoai(fam, con, "org.khanacademy.android")).loai, "chua_phan_loai");
  // Ba Mẹ đổi app tự xếp sang Tính phút ⇒ hết dấu tự động
  assert.equal((await m(tok, `con/${con}/danh-sach/doi`, { muc: "vn.vioedu.hoc", nhom: "tinh_phut" })).status, 200);
  assert.equal((await la.phanLoai(fam, con, "vn.vioedu.hoc")).loai, "giai_tri");
  // … rồi bỏ khỏi danh sách của Bin ⇒ giữ dòng loai_tru (app thể loại Giáo dục) ⇒ máy báo lại không tự thêm lại
  assert.equal((await m(tok, `con/${con}/danh-sach/bo`, { muc: "vn.vioedu.hoc" })).status, 200);
  await dv(may.token, "ung-dung", { du: true, bam: "d".repeat(64), ds });
  assert.equal((await la.phanLoai(fam, con, "vn.vioedu.hoc")).loai, "chua_phan_loai");
});

test("#1394 DNS: mục rộng «edu.vn» không đè trang con Ba Mẹ chặn / cho Tính phút", async () => {
  const { chinhSachDns } = await import("./ho-so-dns.ts");
  const { luatMang } = await import("./chuyen-doi.ts");
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Dns" });
  await la.datLuat(fam, { con, muc: "vio.edu.vn", ten: "vio.edu.vn", loai: "tinh_phut" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop");
  const dev = (await one<any>(`select * from devices where id = $1`, [may.deviceId]))!;
  const cs = await chinhSachChung(dev, con, tuanThu);
  const d = chinhSachDns(cs, { nhan: "x", ten: "x", loai: "agent" });
  assert.ok(d.choPhep.includes("edu.vn") && d.choPhep.includes("edu") && d.giaiTri.includes("vio.edu.vn"), JSON.stringify(d));
  // resolver xét khớp dài nhất: trang con Tính phút không lọt qua «edu.vn»; trang .edu.vn khác vẫn cho phép kể cả khoá
  const { xetTruyVan } = await import("./ho-so-dns.ts");
  const khoa = { ...d, khoaNgay: true };
  assert.equal(xetTruyVan(khoa, "vio.edu.vn", new Date()).lyDo, "khoa");
  assert.equal(xetTruyVan(khoa, "olm.edu.vn", new Date()).lyDo, "cho_phep");
  // mục Ba Mẹ tự thêm (không tự động) giữ nguyên trong danh sách cho phép dù có trang con Tính phút
  await la.datLuat(fam, { muc: "microsoft.com", ten: "microsoft.com", loai: "hoc" });
  await la.datLuat(fam, { muc: "xbox.microsoft.com", ten: "xbox.microsoft.com", loai: "tinh_phut" });
  const cs2 = await chinhSachChung(dev, con, tuanThu);
  assert.ok(chinhSachDns(cs2, { nhan: "x", ten: "x", loai: "agent" }).choPhep.some((d) => d === "microsoft.com"));
  const lm = luatMang(cs);
  assert.ok(!lm.dns.choPhep.includes("edu.vn") && !lm.nextdns.allowlist.some((x) => x.id === "edu.vn"));
  assert.ok(!lm.dns.choPhep.includes("edu") && !lm.nextdns.allowlist.some((x) => x.id === "edu"), "«edu» một nhãn không gửi nhà cung cấp");
});
