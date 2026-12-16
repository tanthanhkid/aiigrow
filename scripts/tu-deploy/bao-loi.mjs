// Issue P0 của tự deploy, gộp trùng theo khoá (mỗi khoá tối đa MỘT issue mở):
//   echo "<thân>" | node scripts/tu-deploy/bao-loi.mjs mo <khoá> "<tiêu đề>" [dấu]    đang có issue mở ⇒ chỉ comment khi `dấu` (vd sha:lần) chưa từng ghi
//   node scripts/tu-deploy/bao-loi.mjs dong <khoá> "<câu>"                              đóng issue đang mở (không có thì thôi)
// Repo public: KHÔNG đưa log máy chủ / log build vào đây — chỉ bước hỏng, mã thoát, sha; log nằm trên Mac.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const REPO = process.env.CONG_REPO || "tanthanhkid/aiigrow", NHAN = "tu-deploy";
const [viec, khoa, chu, dau = ""] = process.argv.slice(2);
if (!["mo", "dong"].includes(viec) || !/^[\w-]+$/.test(khoa ?? "") || !chu) { console.error("dùng: bao-loi.mjs mo|dong <khoá> <chữ> [dấu]"); process.exit(2); }
const gh = (a, vao) => execFileSync("gh", a, { encoding: "utf8", input: vao, maxBuffer: 64e6 });
const KHOA = `<!-- tu-deploy:${khoa} -->`, DAU = dau && `<!-- dau:${dau} -->`;
const mo = JSON.parse(gh(["issue", "list", "-R", REPO, "--label", NHAN, "--state", "open", "--limit", "100", "--json", "number,body,comments"])).filter((i) => i.body.includes(KHOA)).sort((a, b) => a.number - b.number)[0];
if (viec === "dong") {
  if (mo) { gh(["issue", "close", String(mo.number), "-R", REPO, "--comment", chu]); console.log(`đóng #${mo.number}`); }
} else {
  const than = readFileSync(0, "utf8").trim();
  if (!mo) {
    gh(["label", "create", NHAN, "-R", REPO, "--color", "B60205", "--description", "Tự deploy máy chủ dừng / lỗi — tự tạo", "--force"]);
    console.log(gh(["issue", "create", "-R", REPO, "--title", chu, "--label", "p0", "--label", "loi", "--label", NHAN, "--body-file", "-"], `${KHOA}${DAU}\n${than}\n`).trim());
  } else if (DAU && ![mo.body, ...mo.comments.map((c) => c.body)].some((x) => x.includes(DAU))) {
    gh(["issue", "comment", String(mo.number), "-R", REPO, "--body-file", "-"], `${DAU}\n${than}\n`);
    console.log(`thêm vào #${mo.number}`);
  } else console.log(`đã có #${mo.number}`);
}
