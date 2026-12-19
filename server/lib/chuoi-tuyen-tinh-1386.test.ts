// #1386 (SonarCloud S8786) — các hàm thay regex có thể backtrack siêu tuyến tính: kết quả y như regex cũ, chuỗi dài vẫn chạy nhanh.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { boDuoi, boGachCuoi, dangEmail, giuaNgoacKep } = await import("./chuoi-tuyen-tinh.ts");
const { bearer } = await import("./auth.ts");
const { cheDinhDanh } = await import("./xac-nhan-lai.ts");
const { chuanDinhDanh } = await import("./dinh-danh.ts");
const { chuanTenMien } = await import("./ho-so-dns.ts");

const DAI = 50_000;
const nhanh = (ten: string, fn: () => unknown) => { const t0 = performance.now(); fn(); assert.ok(performance.now() - t0 < 200, `${ten} chạy quá chậm`); };
const MAU = ["", "a", "/", "//", "a/", "a//b//", "a@b.c", "@b.c", "a@b.", "a@.b", "a@@b.c", "a b@c.d", "a@b.c\n", "x«y»z", "«a»«b»", "»a«", "«a\nb»", "a\n«b»",
  "«a»\n«b»", "ab@c", "a\n@b", "a@b\u2028c", "A@B.CO", "a<b@c.d", "a@b.c.", ".a@b..c"];

test("#1386 boGachCuoi / boDuoi khớp replace(/\\/+$/) và replace(/\\.+$/)", () => {
  for (const s of MAU) {
    assert.equal(boGachCuoi(s), s.replace(/\/+$/, ""), JSON.stringify(s));
    assert.equal(boDuoi(s, "."), s.replace(/\.+$/, ""), JSON.stringify(s));
  }
  assert.equal(boGachCuoi("https://aiigrow.aiilab.vn///"), "https://aiigrow.aiilab.vn");
  assert.equal(chuanTenMien(" YouTube.COM.. "), "youtube.com");
  nhanh("boGachCuoi", () => boGachCuoi(`a${"/".repeat(DAI)}b`));
  nhanh("chuanTenMien", () => chuanTenMien(`a${".".repeat(DAI)}b`));
});

test("#1386 dangEmail khớp regex email cũ (dinh-danh, mail)", () => {
  for (const s of MAU) {
    assert.equal(dangEmail(s, /\s/), /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s), JSON.stringify(s));
    assert.equal(dangEmail(s, /[\s<>,;:"()[\]\\]/), /^[^\s<>,;:"()[\]\\@]+@[^\s<>,;:"()[\]\\@]+\.[^\s<>,;:"()[\]\\@]+$/.test(s), JSON.stringify(s));
  }
  assert.equal(chuanDinhDanh(" Ba.Me@Gmail.com "), "ba.me@gmail.com");
  nhanh("chuanDinhDanh", () => chuanDinhDanh(`a@${".".repeat(DAI)} `));
});

test("#1386 giuaNgoacKep khớp /«(.*)»/", () => {
  for (const s of MAU) assert.equal(giuaNgoacKep(s), /«(.*)»/.exec(s)?.[1], JSON.stringify(s));
  nhanh("giuaNgoacKep", () => giuaNgoacKep("«".repeat(DAI)));
});

test("#1386 cheDinhDanh khớp replace(/^(.).*(@.*)$/)", () => {
  for (const s of MAU.filter((x) => x.includes("@"))) assert.equal(cheDinhDanh(s), s.replace(/^(.).*(@.*)$/, "$1***$2"), JSON.stringify(s));
  assert.equal(cheDinhDanh("bame@gmail.com"), "b***@gmail.com");
  nhanh("cheDinhDanh", () => cheDinhDanh(`a${"@".repeat(DAI)}\n`));
});

test("#1386 bearer khớp /^Bearer\\s+(.+)$/i", () => {
  const cu = (h: string) => /^Bearer\s+(.+)$/i.exec(h)?.[1]?.trim() ?? null;
  for (const h of ["", "Bearer", "Bearer ", "Bearer  ", "Bearer\t\t", "Bearer abc", "bearer  abc  ", "BEARER\tx y", "Bearerabc", "Basic abc", "Bearer a\nb", "Bearer \nabc", "Bearer \n"]) {
    const req = { headers: { get: (k: string) => (k === "authorization" && h ? h : null) } } as unknown as Request;
    assert.equal(bearer(req), cu(h), JSON.stringify(h));
  }
  const dai = { headers: { get: () => `Bearer${" ".repeat(DAI)}\n` } } as unknown as Request;
  nhanh("bearer", () => assert.equal(bearer(dai), null));
});
