// #1487: màn, nút, tiêu đề tab của trang /trang-chan khi có vé. Luồng trên trình duyệt thật: nghiem-thu/kb-1487.mjs.
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import config from "../next.config.ts";
import { dauLanTai, tieuDeTrangChan } from "./trang-chan.ts";
import { MO_APP, dauSong, laVeHong, manCua, veTrongDiaChi } from "./trang-chan-song.ts";
import type { TrangThaiTrang } from "./ve-trang-chan.ts";

const t = (trangThai: TrangThaiTrang["trangThai"], them: Partial<TrangThaiTrang> = {}): TrangThaiTrang => ({ trangThai, trang: "youtube.com", ...them });
const nut = (x: TrangThaiTrang, xinLai = false) => manCua(x, xinLai).nut.map((n) => n.chu);

test("nút theo từng trạng thái đúng bảng của issue; «Vào» chỉ có ở hai trạng thái máy đã mở", () => {
  assert.deepEqual(nut(t("chua_xin")), ["Xin Ba Mẹ mở", "Về AiiGrow"]);
  assert.deepEqual(nut(t("dang_cho")), ["Nhắn Ba Mẹ", "Về AiiGrow"]);
  assert.deepEqual(nut(t("dong_y", { truSao: true, sao: 20 })), ["Vào youtube.com", "Về AiiGrow"]);
  assert.deepEqual(nut(t("chua_cho")), ["Xin lại", "Về AiiGrow"]);
  assert.deepEqual(nut(t("het_sao")), ["Làm nhiệm vụ", "Xin Ba Mẹ cho vay sao", "Về AiiGrow"]);
  assert.deepEqual(nut(t("da_xin_vay")), ["Làm nhiệm vụ", "Nhắn Ba Mẹ", "Về AiiGrow"]);
  assert.deepEqual(nut(t("cho_vay", { sao: 10 })), ["Vào youtube.com", "Về AiiGrow"]);
  for (const x of ["dang_mo", "gioi_han"] as const) assert.deepEqual(nut(t(x)), ["Về AiiGrow"]);
});

test("«Xin lại» về màn xin; Ba Mẹ trả lời khác thì theo trạng thái mới", () => {
  assert.equal(manCua(t("chua_cho"), true).man, "chua_xin");
  assert.equal(manCua(t("dong_y"), true).man, "dong_y");
});

test("trang Không trừ sao ⇒ không có khung sao", () => {
  assert.equal(manCua(t("dong_y", { truSao: false })).sao, undefined);
  assert.equal(manCua(t("dong_y", { truSao: true, sao: 20 })).sao, 20);
});

test("dấu «trang đang sống» dài 16, khác trang chữ (12); bỏ dấu đi còn đúng tiêu đề agent cũ đọc được", () => {
  assert.match(dauSong(5000), /^\u200c\u200b\u200c\u200b[\u200b\u200c]{12}$/);
  assert.equal(dauLanTai(5000).length, 12);
  const td = manCua(t("chua_xin")).tieuDeTab + dauSong(5000);
  assert.equal(td.replace(/[\u200b\u200c]/g, ""), tieuDeTrangChan("youtube.com"));
  assert.notEqual(dauSong(5000), dauSong(6000));
  assert.deepEqual(Object.values(MO_APP), ["AiiGrow · Mở AiiGrow", "AiiGrow · Mở nhiệm vụ", "AiiGrow · Mở tin nhắn"]);   // agent-win › TrangChanSong.cs đọc đúng ba câu này
});

test("vé chỉ đọc từ phần sau dấu #; lỗi nào thì bỏ vé", () => {
  assert.equal(veTrongDiaChi(`#ve=${"a".repeat(43)}`), "a".repeat(43));
  for (const h of ["", "#", "#ve=", "#ve=ngan", `#ve=${"a".repeat(43)}&x=1`, `#xve=${"a".repeat(43)}`, "#ve=<script>aaaaaaaaaaaaaaaaaaaa"]) assert.equal(veTrongDiaChi(h), null, h);
  assert.deepEqual(["ve_sai", "ve_het_han", "doi_be", "qua_nhieu_lan", "loi_may_chu", undefined].map(laVeHong), [true, true, true, false, false, false]);
});

test("/trang-chan không gửi Referer; ô lý do không nằm trong form, không tự lấy tiêu điểm", async () => {
  const r = await config.headers!();
  const i = r.findIndex((x) => x.source === "/trang-chan");
  assert.deepEqual(r[i].headers, [{ key: "Referrer-Policy", value: "no-referrer" }]);
  assert.ok(i > r.findIndex((x) => x.source === "/:duong*"), "đứng sau quy tắc chung thì mới thắng");
  const src = readFileSync(new URL("../app/trang-chan/TrangXin.tsx", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.doesNotMatch(src, /<form|autoFocus|onKeyDown|type="submit"/);
});

test("#1512: tiêu đề của MỌI trạng thái đều nằm trong danh sách agent nhận ra (không thì con đứng ở trang chờ vẫn bị tính phút), và tab chỉ đặt tiêu đề kèm dấu", () => {
  const cs = readFileSync(new URL("../../agent-win/src/AiiGrow.Core/TrangChanSong.cs", import.meta.url), "utf8");
  const MOI = { chua_xin: 1, dang_cho: 1, dong_y: 1, chua_cho: 1, het_sao: 1, da_xin_vay: 1, cho_vay: 1, dang_mo: 1, gioi_han: 1 } satisfies Record<TrangThaiTrang["trangThai"], 1>;
  for (const x of Object.keys(MOI) as TrangThaiTrang["trangThai"][]) {
    const td = manCua(t(x)).tieuDeTab;
    assert.ok(td === tieuDeTrangChan("youtube.com") || cs.includes(`"${td}"`), `${x}: «${td}» thiếu ở TrangChanSong.cs`);
  }
  for (const td of [...Object.values(MO_APP), tieuDeTrangChan(null)]) assert.ok(cs.includes(`"${td}"`), td);
  const src = readFileSync(new URL("../app/trang-chan/TrangXin.tsx", import.meta.url), "utf8");
  assert.match(src, /document\.title = tieuDeTab \? tieuDeTab \+ dauSong\(Date\.now\(\)\) : tieuDeGoc\.current/);
  assert.match(src, /const t = MO_APP\[muc\] \+ dauSong\(Date\.now\(\)\)/);
});
