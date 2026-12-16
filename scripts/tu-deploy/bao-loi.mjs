// Issue P0 của tự deploy, gộp trùng theo khoá (mỗi khoá tối đa MỘT issue mở):
//   echo "<thân>" | node scripts/tu-deploy/bao-loi.mjs mo <khoá> "<tiêu đề>" [dấu]    đang có issue mở ⇒ chỉ comment khi `dấu` (vd sha:lần) chưa từng ghi
//   node scripts/tu-deploy/bao-loi.mjs dong <khoá> "<câu>"                              đóng issue đang mở (không có thì thôi)
// Repo public: KHÔNG đưa log máy chủ / log build vào đây — chỉ bước hỏng, mã thoát, sha; log nằm trên Mac.
import { readFileSync } from "node:fs";
import { gh, moiIssue, moIssue, REPO } from "./issue.mjs";

const NHAN = "tu-deploy";
const [viec, khoa, chu, dau = ""] = process.argv.slice(2);
if (!["mo", "dong"].includes(viec) || !/^[\w-]+$/.test(khoa ?? "") || !chu) { console.error("dùng: bao-loi.mjs mo|dong <khoá> <chữ> [dấu]"); process.exit(2); }
const KHOA = `<!-- tu-deploy:${khoa} -->`, DAU = dau && `<!-- dau:${dau} -->`;
const mo = moiIssue(NHAN).find((i) => i.state === "OPEN" && i.body.includes(KHOA));
if (viec === "dong") {
  if (mo) { gh(["issue", "close", String(mo.number), "-R", REPO, "--comment", chu]); console.log(`đóng #${mo.number}`); }
} else {
  const than = readFileSync(0, "utf8").trim();
  if (!mo) {
    console.log(moIssue(NHAN, "Tự deploy máy chủ dừng / lỗi — tự tạo", chu, `${KHOA}${DAU}\n${than}\n`));
  } else if (DAU && ![mo.body, ...mo.comments.map((c) => c.body)].some((x) => x.includes(DAU))) {
    gh(["issue", "comment", String(mo.number), "-R", REPO, "--body-file", "-"], `${DAU}\n${than}\n`);
    console.log(`thêm vào #${mo.number}`);
  } else console.log(`đã có #${mo.number}`);
}
