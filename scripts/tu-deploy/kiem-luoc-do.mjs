// Thay đổi lược đồ có thể LÀM MẤT dữ liệu không được tự deploy: lược đồ chạy ngay lúc máy chủ mở CSDL (server/lib/db.ts), quay về bản cũ không lấy lại được.
//   node scripts/tu-deploy/kiem-luoc-do.mjs <sha cũ> <sha mới>     thoát 0 = không có · 1 = có (in ra từng câu) · 3 = lỗi
// Xét các dòng THÊM giữa hai bản. Tệp chạy lúc mở CSDL (db.ts và các tệp nó import): cả câu sửa / xoá dữ liệu; tệp khác của server: chỉ câu đổi
// cấu trúc (delete / update ở đó là nghiệp vụ).
// Thà báo nhầm: người xem rồi bấm deploy tay (scripts/deploy-vps.sh, sao lưu trước: /usr/local/bin/aiigrow-sao-luu trên VPS).
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const CAU_TRUC = [/\bdrop\s+(table|column|schema|type|materialized\s+view|database|owned)\b/i, /\balter\s+(column\s+)?"?\w+"?\s+(set\s+data\s+)?type\b/i, /\btruncate\b/i,
  /\brename\s+(column\s+)?("?\w+"?\s+)?to\b/i, /\balter\s+table\b[^;`]*?\bdrop\s+(?!constraint\b|default\b|not\s+null\b|expression\b|identity\b)/i];
const DU_LIEU = [/\bdelete\s+from\b/i, /\bupdate\s+(only\s+)?(?!of\b|set\b)[\w".]+\s+((as\s+)?\w+\s+)?set\b/i];

/** `them`: các dòng thêm của một tệp; `luocDo`: tệp này chạy lúc mở CSDL. → câu khớp đầu tiên của từng luật. Bỏ chú thích và thân hàm TRIGGER
 *  (chỉ chạy khi có ghi; hàm thường thì câu sau có thể gọi ngay ⇒ vẫn xét). */
export function timNguyHiem(tep, them, luocDo = tep === "server/lib/schema.ts") {
  const sql = them.map((l) => l.replace(/^\s*(\/\/|\*|--).*$/, "").replace(/\s\/\/\s.*$/, "")).join(" ").replace(/\s+/g, " ")
    .replace(/create (or replace )?function [\w.]+\(\) returns trigger\b.*?\bas (\$\w*\$).*?\2/gi, " ");
  return [...CAU_TRUC, ...(luocDo ? DU_LIEU : [])].flatMap((re) => { const m = re.exec(sql); return m ? [sql.slice(Math.max(0, m.index - 40), m.index + 100).trim()] : []; });
}

/** Đọc `git diff -U0` ⇒ {tệp: [dòng thêm]} (bỏ test). */
export function dongThem(diff) {
  const ra = {}; let tep = null;
  for (const l of diff.split("\n")) {
    if (l.startsWith("+++ ")) { tep = l.startsWith("+++ b/") ? l.slice(6) : null; if (tep && /\.test\.ts$|\/test-fixtures\/|\/nghiem-thu\//.test(tep)) tep = null; continue; }
    if (tep && l.startsWith("+")) (ra[tep] ??= []).push(l.slice(1));
  }
  return ra;
}

/** Tệp chạy lúc mở CSDL ở bản mới: db.ts + mọi tệp nó import (tĩnh hoặc động). */
export const tepLuocDo = (dbTs) => new Set(["server/lib/db.ts", "server/lib/schema.ts", ...[...dbTs.matchAll(/(?:from\s+|import\()\s*["']\.\/([\w./-]+\.ts)["']/g)].map((m) => `server/lib/${m[1]}`)]);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const diff = execFileSync("git", ["-c", "core.quotepath=off", "diff", "-U0", "--no-renames", "--no-color", "--src-prefix=a/", "--dst-prefix=b/", process.argv[2], process.argv[3], "--", "server/*.ts", "server/*.mjs", "server/*.sql"], { encoding: "utf8", maxBuffer: 256e6 });
    const ld = tepLuocDo(execFileSync("git", ["show", `${process.argv[3]}:server/lib/db.ts`], { encoding: "utf8" }));
    const ds = Object.entries(dongThem(diff)).flatMap(([t, l]) => timNguyHiem(t, l, ld.has(t)).map((c) => `${t}: …${c}…`));
    for (const x of ds) console.log(x);
    process.exit(ds.length ? 1 : 0);
  } catch (e) { console.error(`kiểm lược đồ: ${e?.message ?? e}`); process.exit(3); }
}
