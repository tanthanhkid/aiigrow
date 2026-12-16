// Luật của cổng CI (cong.mjs) — chạy ở job `cong`: node --test scripts/ci/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

import { dungTep, ketLuan, moiWorkflow, xetMain, xetNghiemThu, xetPr } from "./cong.mjs";

const wf = (ten, { paths, mac = "khong", main = true } = {}) => ({ ten, tep: `${ten}.yml`, mac, on: { pull_request: { ...(paths ? { paths } : {}) }, ...(main ? { push: { branches: ["main"], ...(paths ? { paths } : {}) } } : {}) } });
let so = 0;
const run = (ten, conclusion, o = {}) => ({ id: ++so, path: `.github/workflows/${ten}.yml`, event: "push", status: conclusion ? "completed" : "in_progress", conclusion, head_sha: "a", html_url: "u", ...o });
const khongJob = () => [];

test("bộ đọc workflow khớp yq trên mọi tệp thật (neo &/*, branches một dòng)", (t) => {
  let co = true; try { execFileSync("yq", ["--version"], { stdio: "ignore" }); } catch { co = false; }
  const ds = moiWorkflow();
  assert.ok(ds.length >= 10);
  for (const x of ds) for (const sk of ["push", "pull_request"]) for (const k of ["paths", "branches"]) assert.ok(x.on[sk]?.[k] === undefined || x.on[sk][k].length, `${x.tep} ${sk}.${k} rỗng`);
  if (!co) return t.skip("máy không có yq");
  for (const x of ds) {
    const that = JSON.parse(execFileSync("yq", ["explode(.) | .on", "-o=json", `.github/workflows/${x.tep}`], { encoding: "utf8" }));
    for (const sk of ["push", "pull_request"]) for (const k of ["paths", "branches"])
      assert.deepEqual(x.on[sk]?.[k] ?? null, that[sk]?.[k] ?? null, `${x.tep} ${sk}.${k}`);
    assert.equal(!!x.on.pull_request, "pull_request" in that, `${x.tep} pull_request`);
  }
});

test("mẫu paths: ** , * , loại trừ theo thứ tự", () => {
  const p = ["server/lib/**", "!server/lib/**/*.test.ts", "agent-win/**", "!agent-win/chup-man/**"];
  assert.equal(dungTep(["server/lib/a.ts"], p), true);
  assert.equal(dungTep(["server/lib/a.test.ts"], p), false);
  assert.equal(dungTep(["server/lib/x/a.test.ts", "agent-win/chup-man/a.cs"], p), false);
  assert.equal(dungTep(["server/lib/a.test.ts", "agent-win/src/a.cs"], p), true);
  assert.equal(dungTep(["docs/API.md"], p), false);
  assert.equal(dungTep(["a/b.md"], ["*.md"]), false);
  assert.equal(dungTep(["docs/API.md"], undefined), true);
});

test("PR: không đụng ⇒ qua; đang chạy ⇒ chờ; đỏ ⇒ đỏ ngay; phải chạy mà thiếu ⇒ chờ rồi đỏ; workflow macOS không tính", () => {
  const wfs = [wf("mobile", { paths: ["mobile/**"] }), wf("quet"), wf("agent-mac", { mac: "het" }), wf("dem", { main: false })].map((x) => x.ten === "dem" ? { ...x, on: {} } : x);
  const xet = (tep, runs, phut = 0) => xetPr({ wfs, tep, runs, jobsCua: khongJob, phut }).kq;
  assert.equal(xet(["docs/a.md"], [run("quet", "success")]), "xanh");
  assert.equal(xet(["docs/a.md"], []), "cho");
  assert.equal(xet(["docs/a.md"], [], 10), "do");
  assert.equal(xet(["mobile/a"], [run("quet", "success")]), "cho");
  assert.equal(xet(["mobile/a"], [run("quet", "success"), run("mobile", null)]), "cho");
  assert.equal(xet(["mobile/a"], [run("quet", "failure"), run("mobile", null)]), "do");
  assert.equal(xet(["mobile/a"], [run("quet", "success"), run("mobile", "success"), run("agent-mac", "failure")]), "xanh");
  for (const k of ["failure", "cancelled", "timed_out", "startup_failure", "action_required"]) assert.equal(xet(["mobile/a"], [run("quet", "success"), run("mobile", k)]), "do", k);
  // mở lại PR ⇒ run mới của cùng commit thắng run cũ
  const cu = run("mobile", "failure"), moi = run("mobile", "success");
  assert.equal(xet(["mobile/a"], [moi, cu, run("quet", "success")]), "xanh");
});

test("workflow lẫn runner macOS: chỉ tính job còn lại", () => {
  const r = run("quyen-apple", null), mac = { name: "khien", status: "queued", conclusion: null, labels: ["macos-26"] };
  const tinh = (status, conclusion) => ({ name: "tinh", status, conclusion, labels: ["ubuntu-latest"] });
  assert.equal(ketLuan(r, "mot-phan", [mac, tinh("completed", "success")]), "xanh");
  assert.equal(ketLuan(r, "mot-phan", [mac, tinh("in_progress", null)]), "cho");
  assert.equal(ketLuan(r, "mot-phan", [mac, tinh("completed", "failure")]), "do");
  assert.equal(ketLuan(r, "mot-phan", []), "cho");
  assert.equal(ketLuan({ ...r, status: "completed", conclusion: "failure" }, "mot-phan", [{ ...mac, status: "completed", conclusion: "failure" }]), "xanh");
  assert.equal(ketLuan({ ...r, status: "completed", conclusion: "startup_failure" }, "mot-phan", []), "do");
});

test("main: commit không đụng ⇒ lấy tổ tiên gần nhất; tổ tiên đỏ thì đỏ; bị huỷ / chưa có run ⇒ chưa xanh", () => {
  const wfs = [wf("mobile", { paths: ["server/**"] })];
  const xet = (runs, tep = { a: ["docs/x"], b: ["server/x"] }) => xetMain({ wfs, lichSu: ["a", "b", "c"], runsCua: () => runs, jobsCua: khongJob, tepCua: (s) => tep[s] ?? [] }).kq;
  assert.equal(xet([run("mobile", "success", { head_sha: "b" })]), "xanh");
  assert.equal(xet([run("mobile", "failure", { head_sha: "b" }), run("mobile", "success", { head_sha: "c" })]), "do");
  assert.equal(xet([run("mobile", "cancelled", { head_sha: "b" }), run("mobile", "success", { head_sha: "c" })]), "cho");
  assert.equal(xet([run("mobile", "success", { head_sha: "c" })]), "cho", "b đụng server mà chưa có run");
  assert.equal(xet([run("mobile", null, { head_sha: "b" })]), "cho");
  assert.equal(xet([run("mobile", "failure", { head_sha: "b" }), run("mobile", "success", { head_sha: "b" })]), "xanh", "chạy lại xanh");
});

test("nghiệm thu: chỉ nhận job bat-buoc của run push / chạy tay ở đúng commit", () => {
  const job = (name, conclusion) => () => [{ name, status: conclusion ? "completed" : "in_progress", conclusion }];
  assert.equal(xetNghiemThu([], khongJob).kq, "cho");
  assert.equal(xetNghiemThu([run("nghiem-thu", "success")], job("bat-buoc", "success")).kq, "xanh");
  assert.equal(xetNghiemThu([run("nghiem-thu", "failure")], job("bat-buoc", "failure")).kq, "do");
  assert.equal(xetNghiemThu([run("nghiem-thu", null)], job("bat-buoc", null)).kq, "cho");
  assert.equal(xetNghiemThu([run("nghiem-thu", "success", { event: "pull_request" })], job("bat-buoc", "success")).kq, "cho", "run PR kiểm bản gộp thử");
  assert.equal(xetNghiemThu([run("nghiem-thu", "success")], job("chon", "success")).kq, "cho", "lượt chọn vài kịch bản không tính");
});
