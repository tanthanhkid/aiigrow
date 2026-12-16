// Đọc / mở issue GitHub cho tự deploy + cảnh báo máy mồ côi. Danh sách issue của GitHub cập nhật trễ vài giây tới vài chục giây: hai lượt chạy liền
// nhau không thấy issue vừa mở ⇒ mở trùng (đã gặp thật). Vì vậy nhớ số issue vừa mở ở ~/.aiigrow-tu-deploy và đọc thẳng issue đó.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const REPO = process.env.CONG_REPO || "tanthanhkid/aiigrow";
const TT = process.env.TD_TRANG_THAI || join(homedir(), ".aiigrow-tu-deploy");
const COT = "number,state,body,comments,closedAt";
export const gh = (a, vao) => execFileSync("gh", a, { encoding: "utf8", input: vao, maxBuffer: 64e6 });
const tep = (nhan) => join(TT, `issue-${nhan}.json`);
const daNho = (nhan) => (existsSync(tep(nhan)) ? JSON.parse(readFileSync(tep(nhan), "utf8")) : []);

/** Mọi issue mang nhãn (mở + đóng), gồm cả issue vừa mở mà danh sách chưa kịp thấy. */
export function moiIssue(nhan) {
  const ds = JSON.parse(gh(["issue", "list", "-R", REPO, "--label", nhan, "--state", "all", "--limit", "100", "--json", COT]));
  for (const so of daNho(nhan)) {
    const moi = JSON.parse(gh(["issue", "view", String(so), "-R", REPO, "--json", COT])), i = ds.findIndex((x) => x.number === so);
    if (i < 0) ds.push(moi); else ds[i] = moi;   // trạng thái đóng / thân vừa sửa cũng có thể trễ
  }
  return ds.sort((a, b) => a.number - b.number);
}

export function moIssue(nhan, moTaNhan, tieuDe, than) {
  gh(["label", "create", nhan, "-R", REPO, "--color", "B60205", "--description", moTaNhan, "--force"]);
  const url = gh(["issue", "create", "-R", REPO, "--title", tieuDe, "--label", "p0", "--label", "loi", "--label", nhan, "--body-file", "-"], than).trim();
  mkdirSync(TT, { recursive: true });
  writeFileSync(tep(nhan), JSON.stringify([...daNho(nhan), Number(url.split("/").pop())].slice(-5)));
  return url;
}
