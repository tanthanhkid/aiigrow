// Cổng CI chung: đọc kết quả các workflow của ĐÚNG một commit rồi kết luận xanh / đỏ. Không dùng thư viện ngoài (gh + git + node ≥ 22).
//   node scripts/ci/cong.mjs pr --pr <số> --sha <head>      job `cong` (.github/workflows/cong.yml) — check bắt buộc của main. CHỜ tới khi có kết luận.
//   node scripts/ci/cong.mjs main --sha <sha> [--in]        commit trên main có đủ cổng xanh để tự deploy không (scripts/tu-deploy). KHÔNG chờ.
//   node scripts/ci/cong.mjs nghiem-thu --sha <sha>         riêng nghiệm thu máy chủ của đúng commit (scripts/deploy-vps.sh). KHÔNG chờ.
// Mã thoát: 0 xanh · 1 đỏ · 2 chưa xong / chưa chạy · 3 không đọc được GitHub (coi như chưa được phép).
// Luật:
//   · workflow lọc `paths` không đụng tới ⇒ không tính (GitHub không tạo run; đặt thẳng làm check bắt buộc thì PR treo «expected» mãi);
//   · workflow PHẢI chạy theo `paths` mà chưa có run ⇒ chờ, quá HAN_THIEU phút ⇒ đỏ (không im lặng cho qua);
//   · job chạy runner macOS không tính (xếp hàng cả tiếng): vẫn chạy, đỏ trên main thì ci-do-tao-issue mở issue;
//   · chế độ main: commit không đụng workflow nào thì lấy run gần nhất ở commit tổ tiên (A hỏng máy chủ, B chỉ sửa docs ⇒ B vẫn không được deploy).
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const GOC = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = process.env.CONG_REPO || process.env.GITHUB_REPOSITORY || "tanthanhkid/aiigrow";
const TU = "cong.yml", NGHIEM_THU = "nghiem-thu.yml", JOB_NGHIEM_THU = "bat-buoc";
const HAN_THIEU = 6, NHIP_GIAY = 60;

// ---------------------------------------------------------------- đọc workflow (chỉ phần cần: on.<sự kiện>.paths / branches, runs-on)
const boNhay = (s) => s.trim().replace(/^(['"])(.*)\1$/, "$2");
/** `on:` của một workflow ⇒ {pull_request?: {paths}, push?: {paths, branches}}; `mac`: "het" (mọi job macOS) | "mot-phan" | "khong". */
export function docWorkflow(txt) {
  const dong = txt.split("\n").map((l) => l.replace(/\s+#.*$/, "").replace(/^#.*$/, "").trimEnd());
  const on = {}, neo = {};
  let trong = false, sk = null, khoa = null, dich = null;
  for (const l of dong) {
    if (!l.trim()) continue;
    if (/^\S/.test(l)) { trong = /^["']?on["']?:/.test(l); if (trong && /:\s*\S/.test(l)) throw new Error("on: viết một dòng — chưa hỗ trợ"); continue; }
    if (!trong) continue;
    let m;
    if ((m = /^ {2}([\w-]+):\s*$/.exec(l))) { sk = on[m[1]] = {}; khoa = dich = null; continue; }
    if ((m = /^ {4}([\w-]+):\s*(.*)$/.exec(l)) && sk) {
      khoa = m[1]; dich = null;
      const v = m[2].trim();
      if (/^\*/.test(v)) { sk[khoa] = neo[v.slice(1)]; if (!sk[khoa]) throw new Error(`neo lạ ${v}`); }
      else if (/^\[/.test(v)) sk[khoa] = v.slice(1, -1).split(",").map(boNhay).filter(Boolean);
      else if (v === "" || /^&/.test(v)) { dich = sk[khoa] = []; if (v) neo[v.slice(1)] = dich; }
      continue;
    }
    if ((m = /^ {6}- (.+)$/.exec(l)) && dich) dich.push(boNhay(m[1]));
  }
  const may = [...txt.matchAll(/^\s+runs-on:\s*(.+)$/gm)].map((x) => /macos/i.test(x[1]));
  return { on, mac: may.length && may.every(Boolean) ? "het" : may.some(Boolean) ? "mot-phan" : "khong" };
}
export function moiWorkflow(thuMuc = join(GOC, ".github", "workflows")) {
  return readdirSync(thuMuc).filter((f) => /\.ya?ml$/.test(f) && f !== TU).map((tep) => ({ tep, ten: tep.replace(/\.ya?ml$/, ""), ...docWorkflow(readFileSync(join(thuMuc, tep), "utf8")) }));
}

/** Mẫu đường dẫn của GitHub Actions: `**` mọi ký tự, `*` trừ «/», `?` một ký tự trước có thể vắng (không dùng ở repo này), «!» loại trừ, xét theo thứ tự. */
const sangRe = (mau) => new RegExp("^" + mau.split(/(\*\*\/|\*\*|\*)/).map((p) => p === "**/" ? "(?:.*/)?" : p === "**" ? ".*" : p === "*" ? "[^/]*" : p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("") + "$");
export function dungTep(tep, paths) {
  if (!paths) return tep.length > 0;
  return tep.some((t) => paths.reduce((co, m) => (m.startsWith("!") ? (sangRe(m.slice(1)).test(t) ? false : co) : co || sangRe(m).test(t)), false));
}
const tinhMain = (wf) => !!wf.on.push && (!wf.on.push.branches || wf.on.push.branches.some((b) => sangRe(b).test("main")));

// ---------------------------------------------------------------- kết luận một run
/** runs của CÙNG workflow + commit ⇒ lượt mới nhất (chạy lại giữ nguyên id, tăng run_attempt; mở lại PR ⇒ id mới). */
export const moiNhat = (runs) => runs.reduce((a, b) => (!a || b.id > a.id ? b : a), null);
const XANH = new Set(["success", "skipped", "neutral"]);
/** → "xanh" | "do" | "cho". `jobs` chỉ cần cho workflow có job macOS (lấy các job còn lại). */
export function ketLuan(run, mac, jobs) {
  if (mac !== "mot-phan") return run.status !== "completed" ? "cho" : XANH.has(run.conclusion) ? "xanh" : "do";
  if (run.conclusion === "startup_failure") return "do";       // tệp workflow hỏng ⇒ không có job nào để đọc
  const con = jobs.filter((j) => !(j.labels ?? []).some((l) => /macos/i.test(l)));
  if (con.some((j) => j.status === "completed" && !XANH.has(j.conclusion))) return "do";
  if (con.some((j) => j.status !== "completed")) return "cho";
  return con.length || run.status === "completed" ? "xanh" : "cho";
}

/** PR: `tep` = tệp đổi, `runs` = mọi run sự kiện pull_request của head sha. → {kq, dong[]} */
export function xetPr({ wfs, tep, runs, jobsCua, phut }) {
  const dong = [];
  for (const wf of wfs) {
    if (!wf.on.pull_request || wf.mac === "het") continue;
    const run = moiNhat(runs.filter((r) => r.path?.split("@")[0].endsWith(`/${wf.tep}`)));
    if (!run) {
      if (!dungTep(tep, wf.on.pull_request.paths)) continue;
      dong.push({ ten: wf.ten, kq: phut > HAN_THIEU ? "do" : "cho", vi: phut > HAN_THIEU ? `phải chạy theo paths nhưng ${HAN_THIEU} phút vẫn không có run` : "chưa có run" });
      continue;
    }
    dong.push({ ten: wf.ten, kq: ketLuan(run, wf.mac, wf.mac === "mot-phan" ? jobsCua(run) : []), vi: `${run.status}${run.conclusion ? "/" + run.conclusion : ""}`, url: run.html_url });
  }
  return { kq: gop(dong), dong };
}
const gop = (dong) => (dong.some((d) => d.kq === "do") ? "do" : dong.some((d) => d.kq === "cho") ? "cho" : "xanh");

/** main: `lichSu` = sha → tổ tiên theo cha thứ nhất; `runsCua(wf)` = run push / chạy tay trên main; `tepCua(sha)` = tệp commit đó đổi. */
export function xetMain({ wfs, lichSu, runsCua, jobsCua, tepCua }) {
  const dong = [];
  for (const wf of wfs) {
    if (!tinhMain(wf) || wf.mac === "het") continue;
    const runs = runsCua(wf);
    let xong = false;
    for (const [i, sha] of lichSu.entries()) {
      const cua = runs.filter((r) => r.head_sha === sha);
      const run = moiNhat(cua.filter((r) => r.conclusion !== "cancelled")) ?? moiNhat(cua);
      if (!run) { if (dungTep(tepCua(sha), wf.on.push.paths)) { dong.push({ ten: wf.ten, kq: "cho", vi: `chưa có run ở ${sha.slice(0, 8)}` }); xong = true; break; } continue; }
      // bị huỷ vì có lượt mới hơn ⇒ commit này CHƯA được kiểm (không phải lỗi) — commit mới hơn sẽ có kết luận
      const kq = run.conclusion === "cancelled" ? "cho" : ketLuan(run, wf.mac, wf.mac === "mot-phan" ? jobsCua(run) : []);
      dong.push({ ten: wf.ten, kq, vi: `${run.conclusion || run.status} ở ${i ? "tổ tiên " : ""}${sha.slice(0, 8)}`, url: run.html_url }); xong = true; break;
    }
    if (!xong) dong.push({ ten: wf.ten, kq: "xanh", vi: `không đụng trong ${lichSu.length} commit gần nhất` });
  }
  return { kq: gop(dong), dong };
}

/** Nghiệm thu máy chủ của đúng commit: job «bat-buoc» của nghiem-thu.yml ở một run push / chạy tay (run của PR kiểm bản gộp thử, không phải commit này). */
export function xetNghiemThu(runs, jobsCua) {
  const ds = runs.filter((r) => ["push", "workflow_dispatch"].includes(r.event)).sort((a, b) => b.id - a.id);
  for (const r of ds) {
    if (r.conclusion === "cancelled") continue;
    const j = jobsCua(r).find((x) => x.name === JOB_NGHIEM_THU);
    if (!j) continue;                                      // lượt chọn riêng vài kịch bản — không tính
    const kq = j.status !== "completed" ? "cho" : j.conclusion === "success" ? "xanh" : "do";
    return { kq, dong: [{ ten: "nghiem-thu", kq, vi: j.conclusion || j.status, url: r.html_url }] };
  }
  return { kq: "cho", dong: [{ ten: "nghiem-thu", kq: "cho", vi: "chưa chạy ở commit này" }] };
}

// ---------------------------------------------------------------- GitHub / git
export const gh = (duong, jq) => {
  for (let i = 0; ; i++) {
    try { return execFileSync("gh", ["api", "--paginate", duong, ...(jq ? ["--jq", jq] : [])], { encoding: "utf8", maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] }).split("\n").filter(Boolean).map((x) => JSON.parse(x)); }
    catch (e) { if (i >= 2) throw Object.assign(new Error(`gh api ${duong}: ${String(e.stderr || e.message).trim().slice(0, 300)}`), { gh: true }); execFileSync("sleep", ["5"]); }
  }
};
const git = (...a) => execFileSync("git", ["-C", GOC, ...a], { encoding: "utf8", maxBuffer: 64e6 }).trim();
const COT_RUN = "{id,path,event,status,conclusion,head_sha,html_url}";
const jobsCua = (r) => gh(`repos/${REPO}/actions/runs/${r.id}/jobs?per_page=100`, ".jobs[] | {name,status,conclusion,labels}");
const runsSha = (sha, them = "") => gh(`repos/${REPO}/actions/runs?head_sha=${sha}${them}&per_page=100`, `.workflow_runs[] | ${COT_RUN}`);

const BIEU = { xanh: "xanh", do: "ĐỎ  ", cho: "chờ " };
const inBang = (r) => { for (const d of r.dong) console.log(`  ${BIEU[d.kq]} ${d.ten} — ${d.vi}${d.url && d.kq !== "xanh" ? ` ${d.url}` : ""}`); };
const MA = { xanh: 0, do: 1, cho: 2 };

async function chinh(argv) {
  const che = argv[0], lay = (k) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : undefined; };
  const sha = lay("--sha");
  if (!["pr", "main", "nghiem-thu"].includes(che) || !/^[0-9a-f]{40}$/.test(sha ?? "")) { console.error("dùng: cong.mjs pr|main|nghiem-thu --sha <40 ký tự> [--pr <số>]"); return 3; }
  if (che === "nghiem-thu") { const r = xetNghiemThu(runsSha(sha), jobsCua); inBang(r); return MA[r.kq]; }
  const wfs = moiWorkflow();
  if (che === "main") {
    const lichSu = git("rev-list", "--first-parent", "-n", "40", sha).split("\n");
    const r = xetMain({ wfs, lichSu, jobsCua, tepCua: (s) => git("diff", "--name-only", "--no-renames", `${s}^`, s).split("\n").filter(Boolean),
      runsCua: (wf) => ["push", "workflow_dispatch"].flatMap((e) => JSON.parse(execFileSync("gh", ["api", `repos/${REPO}/actions/workflows/${wf.tep}/runs?branch=main&event=${e}&per_page=60`, "--jq", `[.workflow_runs[] | ${COT_RUN}]`], { encoding: "utf8", maxBuffer: 64e6 }))) });
    const nt = xetNghiemThu(runsSha(sha), jobsCua);        // nghiệm thu đòi đúng commit, không nhận của tổ tiên
    r.dong = [...r.dong.filter((d) => d.ten !== "nghiem-thu"), ...nt.dong];
    inBang(r); return MA[gop(r.dong)];
  }
  const pr = lay("--pr");
  const tep = gh(`repos/${REPO}/pulls/${pr}/files?per_page=100`, "[.[] | .filename, (.previous_filename // empty)]").flat();
  console.log(`PR #${pr} @ ${sha.slice(0, 8)} — ${tep.length} tệp đổi`);
  const dau = Date.now(), han = Number(process.env.CONG_HAN_PHUT || 100);
  for (let cu = ""; ;) {
    const phut = (Date.now() - dau) / 60_000;
    let r = null;
    try { r = xetPr({ wfs, tep, jobsCua, phut, runs: runsSha(sha, "&event=pull_request") }); } catch (e) { if (!e.gh) throw e; console.log(`  (GitHub lỗi tạm: ${e.message})`); }
    if (r) {
      const moi = JSON.stringify(r.dong.map((d) => [d.ten, d.kq, d.vi]));
      if (moi !== cu) { console.log(`-- phút ${phut.toFixed(0)}`); inBang(r); cu = moi; }
      if (r.kq === "xanh") { console.log("CỔNG XANH"); return 0; }
      if (r.kq === "do") { console.log("CỔNG ĐỎ — sửa rồi đẩy lại; lỗi chập chờn: `gh run rerun <id run đỏ> --failed`, xanh rồi `gh run rerun <id run cong>`"); return 1; }
    }
    if (phut > han) { console.log(`CỔNG ĐỎ — quá ${han} phút vẫn chưa đủ kết quả`); return 1; }
    await new Promise((x) => setTimeout(x, (phut < 3 ? 20 : NHIP_GIAY) * 1000));
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  chinh(process.argv.slice(2)).then((m) => process.exit(m), (e) => { console.error(`cổng CI: ${e?.message ?? e}`); process.exit(3); });
