// Máy Con đã rời danh sách của Ba Mẹ mà vẫn gọi về máy chủ ⇒ issue P0. Máy chủ phát hiện và ghi (server/lib/may-da-go.ts › bao_luc);
// máy chủ không có token GitHub nên tu-deploy.sh (launchd trên Mac, 10 phút một lượt) chạy script này: ĐỌC bảng may_da_go qua ssh, mở issue bằng `gh`.
//   node scripts/tu-deploy/may-mo-coi.mjs [--thu]        --thu: in việc sẽ làm, không đụng GitHub
//   MMC_NGUON=<tệp JSON> · CONG_REPO=<chủ/repo>          thử với dữ liệu giả
// Chống bão: chỉ MỘT issue mở tại một thời điểm; máy mới ⇒ thêm vào bảng + một comment; máy đã có trong bảng gọi tiếp ⇒ không làm gì.
// Issue đã đóng mà máy trong đó còn gọi quá 24 giờ sau lúc đóng ⇒ mở issue mới (chưa sửa xong).
// Repo public: issue chỉ có mã băm, nền tảng, bản agent, số lượt, giờ, lý do — không tên, SĐT, email, token.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const REPO = process.env.CONG_REPO || "tanthanhkid/aiigrow";
const NHAN = "may-mo-coi", TIEU_DE = "P0: máy Con đã rời danh sách của Ba Mẹ nhưng vẫn gọi về máy chủ";
const SQL = `set default_transaction_read_only = on;
select coalesce(json_agg(x order by x."goiCuoi"), '[]') from (
  select ma, nen, ban, ly_do as "lyDo", so_lan as "soLan",
    luc as "goLuc", goi_dau as "goiDau", goi_cuoi as "goiCuoi" from may_da_go where bao_luc is not null and goi_cuoi > now() - interval '7 days') x;`;

const dau = (ma) => `<!-- may:${ma} -->`;
export const maTrong = (than) => [...(than ?? "").matchAll(/<!-- may:([\w-]+) -->/g)].map((x) => x[1]);

/** `issues`: mọi issue nhãn may-mo-coi {number, state, body, closedAt}. → null | {loai: "tao", ds} | {loai: "them", so, than, ds} */
export function tinhViec(ds, issues) {
  const mo = issues.filter((i) => i.state === "OPEN").sort((a, b) => a.number - b.number)[0];
  const trongMo = new Set(mo ? maTrong(mo.body) : []);
  const dong = issues.filter((i) => i.state !== "OPEN");
  const moi = ds.filter((m) => !trongMo.has(m.ma) && !dong.some((i) => maTrong(i.body).includes(m.ma) && Date.parse(m.goiCuoi) <= Date.parse(i.closedAt) + 86_400_000));
  if (!moi.length) return null;
  return mo ? { loai: "them", so: mo.number, than: mo.body, ds: moi } : { loai: "tao", ds: moi };
}

// bản agent là chuỗi do máy gửi lên ⇒ chỉ giữ ký tự của số bản
const sach = (v, re = /^[\w.+-]{1,40}$/) => (typeof v === "string" && re.test(v) ? v : "?");
const gio = (v) => { const d = new Date(v); return isNaN(d) ? "?" : d.toISOString().slice(0, 16).replace("T", " "); };
export const dongBang = (m) => `| \`${sach(m.ma)}\`${dau(sach(m.ma))} | ${sach(m.nen)} | ${sach(m.ban)} | ${sach(m.lyDo, /^[\w:]{1,60}$/)} | ${Number(m.soLan) || 0} | ${gio(m.goLuc)} | ${gio(m.goiDau)} | ${gio(m.goiCuoi)} |`;
export const thanMoi = (ds) => `Máy dưới đây đã bị gỡ / cất / xoá khỏi danh sách nhưng AiiGrow trên máy vẫn chạy và gọi về máy chủ: Ba Mẹ không còn thấy, không khoá / mở được máy.
Dừng việc khác, tìm đường xoá trước (\`lyDo\`), rồi đưa máy trở lại.

- \`khong_ro\`: không có sự kiện gỡ nào — đường xoá lạ, nghi nhất. \`trung_ma_chua_khoi_phuc\`: cất vì trùng maMay mà không tự về (\`server/lib/may-trung-ma.ts\`).
- \`go_may:xoa_han\`: Ba Mẹ đã xoá hẳn, máy bật lại. \`go_may:tu_xa\` / \`go_may:tai_may\`: agent báo đã gỡ nhưng vẫn chạy.
- Tra máy theo mã: \`select * from events where translate(left(encode(sha256(convert_to(device_id, 'UTF8')), 'base64'), 12), '+/', '-_') = '<mã>'\` (bảng \`may_da_go\` chỉ giữ băm).

Giờ UTC, số lượt tính tới lúc ghi.

| Mã máy (băm) | Nền | Bản agent | lyDo | Số lượt | Rời danh sách | Gọi lại từ | Gọi gần nhất |
|---|---|---|---|---|---|---|---|
${ds.map(dongBang).join("\n")}

Chỉ đóng khi máy đã trở lại danh sách hoặc người dùng xác nhận đã gỡ. Đóng mà máy còn gọi quá 24 giờ thì có issue mới.`;

const gh = (a, vao) => execFileSync("gh", a, { encoding: "utf8", input: vao, maxBuffer: 64e6 });
const chenDong = (than, ds) => { const l = than.split("\n"), i = l.findLastIndex((x) => x.startsWith("| `")); l.splice(i < 0 ? l.length : i + 1, 0, ...ds.map(dongBang)); return l.join("\n"); };

function chinh() {
  const thu = process.argv.includes("--thu");
  const ds = JSON.parse(process.env.MMC_NGUON ? readFileSync(process.env.MMC_NGUON, "utf8")
    : execFileSync("ssh", ["-o", "ConnectTimeout=30", "-o", "BatchMode=yes", process.env.VPS_HOST || "trinity-crm", "sudo -u postgres psql aiigrow -qAtX -v ON_ERROR_STOP=1"], { encoding: "utf8", input: SQL, cwd: "/" }).trim() || "[]");
  if (!ds.length) { console.log("máy mồ côi: không có"); return; }
  const issues = JSON.parse(gh(["issue", "list", "-R", REPO, "--label", NHAN, "--state", "all", "--limit", "100", "--json", "number,state,body,closedAt"]));
  const v = tinhViec(ds, issues);
  if (!v) { console.log(`máy mồ côi: ${ds.length} máy, đều đã có trong issue`); return; }
  if (thu) { console.log(`(thử) ${v.loai} ${v.so ?? ""}\n${thanMoi(v.ds)}`); return; }
  if (v.loai === "tao") {
    gh(["label", "create", NHAN, "-R", REPO, "--color", "B60205", "--description", "Máy Con rời danh sách nhưng vẫn gọi về — tự tạo", "--force"]);
    console.log(`máy mồ côi: mở ${gh(["issue", "create", "-R", REPO, "--title", TIEU_DE, "--label", "p0", "--label", "loi", "--label", NHAN, "--body-file", "-"], thanMoi(v.ds)).trim()}`);
  } else {
    gh(["issue", "edit", String(v.so), "-R", REPO, "--body-file", "-"], chenDong(v.than, v.ds));
    gh(["issue", "comment", String(v.so), "-R", REPO, "--body", `Thêm ${v.ds.length} máy vào bảng: ${v.ds.map((m) => `\`${sach(m.ma)}\``).join(", ")}.`]);
    console.log(`máy mồ côi: thêm ${v.ds.length} máy vào #${v.so}`);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) chinh();
