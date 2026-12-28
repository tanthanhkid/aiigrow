import assert from "node:assert/strict";
import test from "node:test";
import { chon, soO, trongGioMacBook } from "./chon-may.mjs";

const T = Date.parse("2026-12-28T10:00:00Z"), VIEC = ["s1", "s2", "s3", "s4", "s5", "s6", "tre-giao-dien", "tre-luong"];
const job = (nhan, status, phut = 0, name = "x") => ({ name, status, labels: [nhan], created_at: new Date(T - phut * 60000).toISOString(), started_at: new Date(T - phut * 60000).toISOString() });
const dem = (ra) => Object.values(ra).reduce((k, n) => ({ ...k, [n]: (k[n] ?? 0) + 1 }), {});
const chay = (o) => dem(chon({ viec: VIEC, jobs: [], oMacMini: 4, oMacBook: 0, bayGio: T, ...o }));

test("mọi máy rảnh: Mac mini đầy 4 ô, phần còn lại sang GitHub, đủ 8 việc", () => assert.deepEqual(chay({}), { "mac-mini-nang": 4, "ubuntu-latest": 4 }));
test("có MacBook: nhận đúng số ô trống, không xếp hàng", () => {
  assert.deepEqual(chay({ oMacBook: 2 }), { "mac-mini-nang": 4, "macbook-nang": 2, "ubuntu-latest": 2 });
  assert.equal(chay({ oMacBook: 2, jobs: [job("macbook-nang", "in_progress"), job("macbook-nang", "queued")] })["macbook-nang"], undefined);
});
test("Mac mini đang bận hết: sang GitHub", () => assert.deepEqual(chay({ jobs: Array(4).fill(0).map(() => job("mac-mini-nang", "in_progress", 1)) }), { "ubuntu-latest": 8 }));
test("GitHub bắt chờ 40 phút: ở lại Mac mini", () => assert.deepEqual(chay({ jobs: [job("ubuntu-latest", "queued", 40)] }), { "mac-mini-nang": 8 }));
test("GitHub kín 20 job: phần lớn ở Mac mini", () => assert.ok(chay({ jobs: Array(20).fill(0).map(() => job("ubuntu-latest", "in_progress", 0)) })["mac-mini-nang"] >= 4));
test("không máy riêng nào sống: tất cả GitHub, kể cả khi GitHub nghẽn", () => assert.deepEqual(chay({ oMacMini: 0, jobs: [job("ubuntu-latest", "queued", 60)] }), { "ubuntu-latest": 8 }));
test("ô tự báo: đúng dạng và còn mới mới tính", () => {
  const s = T / 1000;
  assert.equal(soO(`4 ${s - 60}`, T, 600), 4);
  for (const x of [undefined, "", "4", `4 ${s - 601}`, `4 ${s + 9999}`, `-1 ${s}`, `4 ${s}; ls`]) assert.equal(soO(x, T, 600), 0);
});
test("MacBook: 8:00 tới trước 17:40 giờ VN", () => {
  for (const [gio, mong] of [["07:59", false], ["08:00", true], ["17:39", true], ["17:40", false], ["23:00", false]]) assert.equal(trongGioMacBook(Date.parse(`2026-12-28T${gio}:00+07:00`)), mong, gio);
});
