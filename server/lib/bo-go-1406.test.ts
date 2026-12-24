// #1406: agent Windows báo `status.boGo` ⇒ "loi" thành một cảnh báo có cách sửa; bật được lại ⇒ tự hết.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { q } = await import("./db.ts");
const { xuLyMay } = await import("./api-may.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { canDeY } = await import("./can-de-y.ts");
const { LOAI_BO_GO } = await import("./bo-go.ts");

const dongBo = (token: string, status: Record<string, unknown>) => xuLyMay(new Request("http://x/api/device/dong-bo", {
  method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ status }),
}), ["dong-bo"]);
const cb = (fam: string) => q<{ noi_dung: string; da_doc: boolean }>(`select noi_dung, da_doc from alerts where family_id = $1 and loai = $2 order by created_at`, [fam, LOAI_BO_GO]);

test("boGo: loi ⇒ một cảnh báo kèm cách sửa, vào «Cần Ba Mẹ để ý»; bật được ⇒ tự hết; hỏng lại ⇒ cảnh báo mới", async () => {
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Bin" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "PC-BIN");
  const muc = async () => {
    const now = (await q<{ last_seen: Date }>(`select last_seen from devices where id = $1`, [may.deviceId]))[0]!.last_seen;
    return (await canDeY(fam, now)).ds.filter((x) => x.tieu.includes("bộ gõ tiếng Việt"));
  };

  for (const v of ["windows", "roi"]) assert.equal((await dongBo(may.token, { boGo: v })).status, 200);
  assert.equal((await cb(fam)).length, 0);

  await dongBo(may.token, { boGo: "loi" });
  await dongBo(may.token, { boGo: "loi" });
  assert.equal((await cb(fam)).length, 1);
  assert.match((await cb(fam))[0]!.noi_dung, /^PC-BIN: .*Cách sửa: /);
  assert.equal((await muc()).length, 1);

  // agent cũ (không gửi) / giá trị lạ ⇒ giữ nguyên
  await dongBo(may.token, { phienBan: "0.2.0" });
  await dongBo(may.token, { boGo: "gi-do" });
  await dongBo(may.token, { boGo: null });
  assert.equal((await cb(fam))[0]!.da_doc, false);

  await dongBo(may.token, { boGo: "windows" });
  assert.equal((await cb(fam))[0]!.da_doc, true);
  assert.equal((await muc()).length, 0);

  await dongBo(may.token, { boGo: "loi" });
  assert.deepEqual((await cb(fam)).map((x) => x.da_doc).sort(), [false, true]);
});

test("boGo: máy chủ bản cũ đã lưu loi mà chưa có cảnh báo ⇒ vẫn báo; Ba Mẹ đã đọc ⇒ không hiện lại mỗi nhịp", async () => {
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Tí" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "PC-TI");
  await q(`update devices set status = '{"boGo":"loi"}'::jsonb where id = $1`, [may.deviceId]);
  await dongBo(may.token, { boGo: "loi" });
  assert.equal((await cb(fam)).length, 1);
  await q(`update alerts set da_doc = true where family_id = $1`, [fam]);
  await dongBo(may.token, { boGo: "loi" });
  assert.deepEqual((await cb(fam)).map((x) => x.da_doc), [true]);
});

test("boGo: máy không phải Windows ⇒ bỏ qua", async () => {
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Na" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "mac"), "mac", "MAC-NA");
  await dongBo(may.token, { boGo: "loi" });
  assert.equal((await cb(fam)).length, 0);
});
