// Phân biệt «GitHub không cấp được máy chạy» với «mã hỏng» trong một run đã / đang chạy. Không thư viện ngoài (gh + node ≥ 22).
//   node scripts/ci/thieu-may.mjs --run <id> [--needs '<json toJSON(needs)>']      in một dòng JSON (dem.yml, ci-do-tao-issue.yml, bao-do.yml, kiem-ci.sh đọc)
// Vì sao: hết máy macOS thì job chờ ~15 phút rồi `cancelled`, 0 bước, chú thích «The job was not acquired by Runner…»; run thành `failure`,
// còn `needs.<job>.result` thành `abandoned` — nhìn kết luận thì giống lỗi mã, mà chưa dòng mã nào được chạy.
// Luật:
//   · THIẾU MÁY chỉ khi đủ cả ba: job không xanh / không timed_out, không có bước nào, và GitHub ghi đúng chú thích đó. Thiếu một điều ⇒ xét như cũ
//     (đỏ hoặc huỷ). Không đọc được chú thích ⇒ KHÔNG coi là thiếu máy.
//   · thiếu máy = CHƯA KIỂM: không phải lỗi mã, nhưng cũng không bao giờ là xanh. Job bị bỏ qua vì chờ một job thiếu máy cũng là chưa kiểm.
//   · chạy lại chỉ khi run không có job đỏ thật (kẻo chạy lại che mất lỗi chập chờn), tối đa LAN_TOI_DA lượt kể cả lượt đầu.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const LAN_TOI_DA = 3;
const CHU_THICH = /not acquired by Runner/i;
const QUA = new Set(["success", "skipped", "neutral"]);

/** Job đáng hỏi chú thích: đã xong, không xanh, không hết giờ, chưa chạy bước nào. */
export const nghiThieuMay = (j) => j.status === "completed" && !QUA.has(j.conclusion) && j.conclusion !== "timed_out" && !(j.steps ?? []).length;
export const laThieuMay = (j, chuThich) => nghiThieuMay(j) && chuThich.some((c) => CHU_THICH.test(c));
/** «agent-mac / unit» (gọi từ dem.yml) ⇒ «agent-mac»; job của chính workflow ⇒ "". */
const nhom = (ten) => (ten.includes(" / ") ? ten.slice(0, ten.indexOf(" / ")) : "");

/** `chuThichCua(job)` → chuỗi[] (ném lỗi ⇒ coi như không có). → tên job theo loại; job chưa xong không tính. */
export function phanLoai(jobs, chuThichCua) {
  const kq = { do: [], thieuMay: [], boQuaTheo: [], huy: [] };
  const xong = jobs.filter((j) => j.status === "completed");
  for (const j of xong) {
    if (QUA.has(j.conclusion)) continue;
    let ct = [];
    if (nghiThieuMay(j)) try { ct = chuThichCua(j); } catch { /* không đọc được ⇒ không đoán */ }
    (laThieuMay(j, ct) ? kq.thieuMay : j.conclusion === "cancelled" ? kq.huy : kq.do).push(j.name);
  }
  const thieu = new Set(kq.thieuMay.map(nhom));
  kq.boQuaTheo = xong.filter((j) => j.conclusion === "skipped" && thieu.has(nhom(j.name))).map((j) => j.name);
  return kq;
}

/** Việc cần làm với một run ĐÃ XONG ở lượt chạy thứ `lan`: "do" có job đỏ / bị huỷ · "chay-lai" · "chua-kiem" hết lượt chạy lại · "khong" không thiếu máy. */
export function quyetDinh(pl, lan) {
  if (pl.do.length || pl.huy.length) return "do";
  if (!pl.thieuMay.length) return "khong";
  return lan < LAN_TOI_DA ? "chay-lai" : "chua-kiem";
}

/** Lượt đêm: `needs` (toJSON) + phân loại job → workflow đỏ thật / chưa kiểm / khác. Job continue-on-error đỏ mà workflow vẫn success ⇒ không tính. */
export function xetDem(needs, pl) {
  const co = (ds, w) => ds.some((t) => nhom(t) === w || t === w);
  const kq = { do: [], chuaKiem: [], khac: [] };
  for (const [w, { result }] of Object.entries(needs)) {
    const thieu = co(pl.thieuMay, w);
    if (thieu) kq.chuaKiem.push(w);
    if (result === "success") continue;
    // `failure` mà không thấy job nào giải thích ⇒ vẫn đỏ; `abandoned` che được một job đỏ thật cùng workflow ⇒ xét theo job
    if (co(pl.do, w) || (result === "failure" && !thieu)) kq.do.push(w);
    else if (!thieu) kq.khac.push(`${w}=${result}`);
  }
  return kq;
}

const REPO = process.env.GH_REPO || process.env.GITHUB_REPOSITORY || "tanthanhkid/aiigrow";
const gh = (duong, jq) => execFileSync("gh", ["api", "--paginate", duong, "--jq", jq], { encoding: "utf8", maxBuffer: 64e6 }).split("\n").filter(Boolean).map((x) => JSON.parse(x));

function chinh(argv) {
  const lay = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const run = lay("--run");
  if (!/^\d+$/.test(run ?? "")) { console.error("dùng: thieu-may.mjs --run <id> [--needs <json>]"); return 3; }
  const [{ lan }] = gh(`repos/${REPO}/actions/runs/${run}`, "{lan: .run_attempt}");
  const jobs = gh(`repos/${REPO}/actions/runs/${run}/jobs?per_page=100`, ".jobs[] | {id, name, status, conclusion, steps: [.steps[]?.name]}");
  const pl = phanLoai(jobs, (j) => gh(`repos/${REPO}/check-runs/${j.id}/annotations`, ".[].message | tojson"));
  const needs = lay("--needs");
  console.log(JSON.stringify({ lan, viec: quyetDinh(pl, lan), ...pl, ...(needs ? { dem: xetDem(JSON.parse(needs), pl) } : {}) }));
  return 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(chinh(process.argv.slice(2)));
