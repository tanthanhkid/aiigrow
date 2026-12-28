#!/usr/bin/env node
// Chọn máy cho 8 job thử giao diện NGAY TRƯỚC khi chúng chạy (job `web` của mobile.yml gọi) — docs/CI-RA-LOI.md «Máy chạy job Linux».
// Đếm ô trống + hàng chờ thật của từng máy, rồi giao lần lượt từng job cho chỗ dự kiến XONG SỚM NHẤT. Không bỏ job nào: chỉ đổi nơi chạy.
//   node scripts/ci/chon-may.mjs s1 s2 … tre-luong   ⇒ in JSON {"s1":"mac-mini-nang","s2":"ubuntu-latest",…}
// Máy riêng tự báo «<số ô> <giờ epoch>» vào biến kho CI_O_MAC_MINI / CI_O_MACBOOK; im quá HAN_BAO giây ⇒ coi như tắt.
import { pathToFileURL } from "node:url";

const PHUT = { kiem: 9.5, "bat-buoc": 7.5 }, PHUT_THUONG = 9.5;   // đo 28/12: job nặng 9–10,6 phút, hai loại máy gần bằng nhau
const TRAN_GITHUB = 20;                                             // số job GitHub chạy cùng lúc của tài khoản
const phutCua = (ten) => PHUT[ten] ?? PHUT_THUONG;

/** «4 1798453088» ⇒ 4; thiếu, sai dạng hoặc báo quá cũ ⇒ 0. */
export function soO(bien, bayGio, hanBao) {
  const m = /^(\d{1,2}) (\d{10})$/.exec((bien ?? "").trim());
  return m && Math.abs(bayGio / 1000 - Number(m[2])) <= hanBao ? Number(m[1]) : 0;
}

/** MacBook chỉ mở trong giờ làm: job dài ~10 phút nên từ 17:40 (giờ VN) tới 8:00 không giao nữa. */
export function trongGioMacBook(bayGio) {
  const p = Math.floor(bayGio / 60000 + 7 * 60) % 1440;
  return p >= 8 * 60 && p < 17 * 60 + 40;
}

const nhoNhat = (ds) => ds.reduce((k, x, i) => (x < ds[k] ? i : k), 0);

/** Giờ rảnh (phút nữa) của từng ô: job đang chạy còn bao lâu, job đang chờ thì xếp nốt vào. */
function gioRanh(o, dangChay, dangCho, bayGio) {
  const ds = Array(o).fill(0);
  dangChay.slice(0, o).forEach((j, i) => { ds[i] = Math.max(1, phutCua(j.name) - (bayGio - Date.parse(j.started_at)) / 60000); });
  for (const j of dangCho) if (o) ds[nhoNhat(ds)] += phutCua(j.name);
  return ds;
}

/** jobs: job chưa xong của cả kho (status, labels, name, created_at, started_at). Trả {tên việc: nhãn máy}. */
export function chon({ viec, jobs, oMacMini, oMacBook, bayGio }) {
  const cua = (nhan, st) => jobs.filter((j) => j.labels.includes(nhan) && (st === "in_progress") === (j.status === "in_progress"));
  const chay = (n) => cua(n, "in_progress"), cho = (n) => cua(n, "queued");
  const gh = jobs.filter((j) => !j.labels.some((l) => /^(self-hosted|mac-mini-|macbook-)/.test(l)));
  const ghCho = cho("ubuntu-latest"), lauNhat = Math.max(0, ...ghCho.map((j) => (bayGio - Date.parse(j.created_at)) / 60000));
  const may = [
    { nhan: "mac-mini-nang", ranh: gioRanh(oMacMini, chay("mac-mini-nang"), cho("mac-mini-nang"), bayGio), tre: 0.1 },
    // MacBook có thể gập máy bất kỳ lúc nào ⇒ chỉ giao vào ô đang TRỐNG, không bao giờ xếp hàng chờ ở đó
    { nhan: "macbook-nang", ranh: Array(Math.max(0, oMacBook - chay("macbook-nang").length - cho("macbook-nang").length)).fill(0), tre: 0.2, motLan: true },
    // GitHub đang bắt người khác chờ bao lâu thì job mới cũng chờ ít nhất chừng đó
    { nhan: "ubuntu-latest", ranh: gioRanh(TRAN_GITHUB, gh.filter((j) => j.status === "in_progress"), ghCho, bayGio), tre: lauNhat > 1 ? lauNhat : 0.3 },
  ];
  const ra = {};
  for (const v of viec) {
    let tot;
    for (const m of may) {
      if (!m.ranh.length) continue;
      const i = nhoNhat(m.ranh), xong = m.ranh[i] + m.tre + PHUT_THUONG;
      if (!tot || xong < tot.xong) tot = { m, i, xong };
    }
    ra[v] = tot.m.nhan;
    if (tot.m.motLan) tot.m.ranh.splice(tot.i, 1); else tot.m.ranh[tot.i] = tot.xong - tot.m.tre;
  }
  return ra;
}

async function docJobs(kho, token) {
  const g = async (p) => {
    const r = await fetch(`https://api.github.com/repos/${kho}/${p}`, { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`);
    return r.json();
  };
  const luot = (await Promise.all(["in_progress", "queued"].map((s) => g(`actions/runs?status=${s}&per_page=50`)))).flatMap((x) => x.workflow_runs.map((r) => r.id));
  const ds = await Promise.all([...new Set(luot)].map((id) => g(`actions/runs/${id}/jobs?per_page=100`)));
  return ds.flatMap((x) => x.jobs).filter((j) => j.status === "in_progress" || j.status === "queued");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const viec = process.argv.slice(2), bayGio = Date.now(), { GITHUB_REPOSITORY, GH_TOKEN, O_MAC_MINI, O_MACBOOK } = process.env;
  const jobs = await docJobs(GITHUB_REPOSITORY, GH_TOKEN);
  const v = { viec, jobs, bayGio, oMacMini: soO(O_MAC_MINI, bayGio, 600), oMacBook: trongGioMacBook(bayGio) ? soO(O_MACBOOK, bayGio, 240) : 0 };
  const ra = chon(v);
  console.error(`ô: Mac mini ${v.oMacMini}, MacBook ${v.oMacBook} · ${jobs.length} job đang chạy/chờ trong kho ⇒ ${JSON.stringify(ra)}`);
  console.log(JSON.stringify(ra));
}
