import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dongThem, tepLuocDo, timNguyHiem } from "./kiem-luoc-do.mjs";

const S = "server/lib/schema.ts", co = (t, ...l) => timNguyHiem(t, l).length > 0;

test("thêm bảng / cột / index / trigger ⇒ cho tự deploy", () => {
  for (const c of ["`alter table devices add column if not exists x text`,", "`create table if not exists a (id text primary key references b(id) on delete cascade)`,",
    "`create index if not exists i on a(b) where c = 'x'`,", "`drop index if exists cu`,", "`alter table a drop constraint if exists p, add primary key (b)`,", "`alter table a alter column b set default now()`,", "`alter table a alter column b drop not null, alter column c drop default`,",
    "insert into a values (1) on conflict (id) do update set b = 1", "`create or replace trigger t before update of token_hash on devices for each row execute function f()`",
    "// trước đây drop table cũ ở đây", "`alter table a add column if not exists type text`,"]) assert.equal(co(S, c), false, c);
  assert.equal(co(S, "`create or replace function f() returns trigger language plpgsql as $f$", "begin delete from a where b = new.b; return new; end $f$`,"), false);
});

test("xoá / đổi kiểu / đổi tên cột, xoá bảng, sửa dữ liệu trong lược đồ ⇒ dừng", () => {
  for (const c of ["`alter table a drop column if exists b`,", "`alter table a drop b`,", "`DROP TABLE a`,", "`alter table a alter column b type int using b::int`,", "`alter table a alter b set data type text`,", "`truncate a`,",
    "`alter table a rename column b to c`,", "`alter table a rename to c`,", "`delete from a where b is null`,", "`update tasks set x = 1`,", "`update children c set cau_hinh = '{}'`,",
    "`alter table a add column x int, drop y`,", "`alter table only a drop y`,", "`update public.tasks set x = 1`,", "`create or replace function f() returns void language sql as $f$ delete from a $f$; select f()`,"]) assert.equal(co(S, c), true, c);
  assert.equal(co(S, "`alter table a", "  drop column b`,"), true, "câu nhiều dòng");
  assert.equal(co(S, "`do $$ begin", "delete from a; end $$`,"), true, "khối do chạy ngay");
});

test("tệp nghiệp vụ: delete / update là bình thường, đổi cấu trúc thì dừng; test không tính", () => {
  assert.equal(co("server/lib/gia-dinh.ts", "await q(`delete from devices where id = $1`)", "await q(`update a set b = 1`)"), false);
  assert.equal(co("server/scripts/x.ts", "await q(`alter table a drop column b`)"), true);
  const ld = tepLuocDo(readFileSync("server/lib/db.ts", "utf8"));
  for (const t of ["schema", "db", "he-thong", "pin-ma", "dinh-danh"]) assert.ok(ld.has(`server/lib/${t}.ts`), t);
  const d = dongThem(["+++ b/server/lib/a.test.ts", "+drop table a", "+++ b/server/lib/schema.ts", "-x", "+y", "+++ /dev/null", "+z"].join("\n"));
  assert.deepEqual(d, { "server/lib/schema.ts": ["y"] });
});
