// Khung bộ nghiệm thu: máy chủ THẬT (next start, cấu hình như bản chạy thật: NODE_ENV=production, AIIGROW_OTP_THU=1 như VPS hiện tại) + PGlite tạm
// + bản web app Ba Mẹ (server/public/app, `pnpm build:app`) + một Chrome headless RIÊNG (hồ sơ tạm, --use-mock-keychain) điều khiển qua CDP.
// Không chặn /api như mobile/scripts/pha.mjs: màn đọc số từ máy chủ thật ⇒ kiểm được lỗi «sửa rồi mà vẫn lệch».
// Đồng hồ + mạng ngoài giả: the-gioi-gia.mjs. Kết quả mỗi tiêu chí: ĐẠT / ĐỎ / BỎ (không kiểm tự động được — kèm lý do, không bao giờ «xanh giả»).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyPairSync, sign, randomBytes } from "node:crypto";

export const GOC_SV = join(dirname(fileURLToPath(import.meta.url)), "..");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHROME = process.env.NT_CHROME || (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  : process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "google-chrome");
export const GOOGLE_WEB = "nt-web.apps.googleusercontent.com";

/** Tắt và CHỜ tiến trình thoát hẳn (cổng cố định: thế giới sau không được nói chuyện với máy chủ / Chrome cũ đang tắt). */
const tatHet = (ds) => Promise.all(ds.map((t) => t.exitCode !== null || t.signalCode !== null ? null
  : new Promise((r) => { const h = setTimeout(() => { try { t.kill("SIGKILL"); } catch { /* đã tắt */ } r(); }, 8000); t.once("exit", () => { clearTimeout(h); r(); }); try { t.kill(); } catch { r(); } })));

/** Mở một «thế giới» mới cho một kịch bản: DB rỗng, máy chủ riêng, đồng hồ giả bắt đầu ở `gioDau`. */
export async function moTheGioi({ ten, gioDau, chanMxh = false, cong = Number(process.env.NT_CONG ?? 3391), cdp = Number(process.env.NT_CDP ?? 9591) }) {
  const tam = mkdtempSync(join(tmpdir(), `aiig-nt-${ten}-`));
  const tepGio = join(tam, "gio.txt"), tepThu = join(tam, "thu.jsonl");
  writeFileSync(tepGio, new Date(gioDau).toISOString()); writeFileSync(tepThu, "");
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "nt1", alg: "RS256", use: "sig" };
  const GOC = `http://localhost:${cong}`;
  const env = { ...process.env, NODE_ENV: "production", AIIGROW_OTP_THU: "1", AIIGROW_PHA: "1", NEXT_TELEMETRY_DISABLED: "1", PGLITE_DIR: join(tam, "pg"),
    RESEND_API_KEY: "re_gia_nghiem_thu", GOOGLE_CLIENT_IDS: GOOGLE_WEB, FACEBOOK_APP_ID: "nt-fb", FACEBOOK_APP_SECRET: "nt-fb-bi",
    NT_GIO_TEP: tepGio, NT_THU_TEP: tepThu, NT_GOOGLE_JWK: JSON.stringify(jwk), AIIGROW_APP_URL: GOC,
    NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import ${JSON.stringify(join(GOC_SV, "nghiem-thu", "the-gioi-gia.mjs"))}`.trim() };
  delete env.DATABASE_URL; delete env.SENTRY_DSN; delete env.NEXT_PUBLIC_SENTRY_DSN;
  if (!existsSync(join(GOC_SV, ".next", "BUILD_ID"))) throw new Error("chưa có server/.next — chạy `npx next build` (và `pnpm build:app` cho web app) trước");
  if (!existsSync(join(GOC_SV, "public", "app", "index.html"))) throw new Error("chưa có server/public/app — chạy `pnpm build:app` trước");
  const tienTrinh = [];
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(cong)], { cwd: GOC_SV, env, stdio: ["ignore", "pipe", "pipe"] });
  tienTrinh.push(next);
  let nextLog = ""; next.stdout.on("data", (b) => { nextLog += b; }); next.stderr.on("data", (b) => { nextLog += b; });
  let song = false;
  for (let i = 0; i < 120 && !song; i++) { try { song = (await fetch(`${GOC}/api/suc-khoe`)).ok; } catch { /* chờ */ } if (!song) await sleep(500); }
  if (!song) { await tatHet(tienTrinh); try { rmSync(tam, { recursive: true, force: true }); } catch { /* còn giữ */ } throw new Error("next start không lên:\n" + nextLog.slice(-3000)); }

  // ---- đồng hồ
  let bay = new Date(gioDau).getTime();
  const datGio = async (d) => { bay = new Date(d).getTime(); writeFileSync(tepGio, new Date(bay).toISOString()); await sleep(200); };
  const toi = (giay) => datGio(bay + giay * 1000);

  // ---- API (mỗi Ba Mẹ một địa chỉ nguồn riêng để giới hạn gửi mã / đăng nhập không dính nhau)
  let ipSo = 10;
  const goi = async (tienTo, duong, o = {}) => {
    const r = await fetch(`${GOC}/api/${tienTo}/${duong}`, { method: o.body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": o.ip ?? "10.9.0.1", ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
      body: o.body === undefined ? undefined : JSON.stringify(o.body) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok && !o.choLoi) throw new Error(`${tienTo}/${duong} → ${r.status} ${JSON.stringify(body)}`);
    return o.choLoi ? { status: r.status, body } : body;
  };
  const m = (d, o) => goi("m", d, o), may = (d, o) => goi("device", d, o), kid = (d, o) => goi("kid", d, o);
  const thu = () => readFileSync(tepThu, "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x)).filter((x) => x.loai === "thu");
  /** Tài khoản SĐT / email đăng ký bằng mã (mật khẩu tuỳ chọn) — đúng đường app dùng. */
  const dangKy = async (dinhDanh, ten, matKhau) => {
    const ip = `10.9.1.${ipSo++}`;
    const otp = await m("otp", { body: { dinhDanh }, ip });
    let ma = otp.ma;
    if (!ma) { const t = thu().filter((x) => JSON.stringify(x.den).includes(dinhDanh)).pop(); ma = /\b(\d{6})\b/.exec(t?.text ?? "")?.[1]; }
    if (!ma) throw new Error(`không lấy được mã đăng ký cho ${dinhDanh}`);
    const r = await m("dang-ky", { body: { dinhDanh, ma, ten, ...(matKhau ? { matKhau } : {}) }, ip });
    return { token: r.token, ip, r };
  };
  /** id_token Google giả ký bằng khoá của «thế giới» này (máy chủ kiểm chữ ký bằng JWKS giả). */
  const idTokenGoogle = (email, ten = "Người dùng Google", sub = `g-${email}`) => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), giay = Math.floor(bay / 1000);
    const dau = b64({ alg: "RS256", kid: "nt1", typ: "JWT" });
    const than = b64({ iss: "https://accounts.google.com", aud: GOOGLE_WEB, sub, email, email_verified: true, name: ten, iat: giay, exp: giay + 3600 });
    return `${dau}.${than}.${sign("RSA-SHA256", Buffer.from(`${dau}.${than}`), privateKey).toString("base64url")}`;
  };

  // ---- Chrome (mở khi cần)
  let ws = null, chrome = null, so = 0, dongHoTd = null; const cho = new Map();
  const cdpGoi = (method, params = {}) => new Promise((res, rej) => { const id = ++so; cho.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (cho.has(id)) { cho.delete(id); rej(new Error(`CDP ${method} quá hạn`)); } }, 30000); });
  const moChrome = async () => {
    if (ws) return;
    const hoSo = join(tam, "chrome");
    chrome = spawn(CHROME, ["--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
      `--remote-debugging-port=${cdp}`,
      // `chanMxh` — đăng nhập Google / Facebook: không vào trang thật (mã OAuth giả) — cửa sổ bật lên đứng yên ở đúng URL app mở (kịch bản đọc state rồi trả kết quả giả)
      ...(chanMxh ? ["--host-resolver-rules=MAP accounts.google.com 127.0.0.1:9, MAP www.facebook.com 127.0.0.1:9, MAP facebook.com 127.0.0.1:9, MAP m.facebook.com 127.0.0.1:9"] : []), `--user-data-dir=${hoSo}`, ...(process.env.CI ? ["--no-sandbox", "--disable-dev-shm-usage"] : []), "about:blank"], { stdio: "ignore" });
    tienTrinh.push(chrome);
    let trang = null;
    for (let i = 0; i < 60 && !trang; i++) { try { trang = (await (await fetch(`http://127.0.0.1:${cdp}/json`)).json()).find((x) => x.type === "page"); } catch { /* chờ */ } if (!trang) await sleep(250); }
    if (!trang) throw new Error("Chrome headless không lên");
    ws = new WebSocket(trang.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    ws.onmessage = (e) => { const x = JSON.parse(String(e.data)); if (x.id && cho.has(x.id)) { const c = cho.get(x.id); cho.delete(x.id); x.error ? c.rej(new Error(x.error.message)) : c.res(x.result); } };
    await cdpGoi("Page.enable"); await cdpGoi("Runtime.enable");
    await cdpGoi("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  };
  const js = async (expr) => (await cdpGoi("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
  const chu = async () => ((await js("document.body ? document.body.innerText : ''")) ?? "").replace(/[ \t]+/g, " ");
  /** Chờ tới khi trang có chữ khớp (chuỗi hoặc RegExp). Trả true/false. */
  const doi = async (mau, ms = 15000) => { for (let t = 0; t < ms; t += 300) { const c = await chu(); if (typeof mau === "string" ? c.includes(mau) : mau.test(c)) return true; await sleep(300); } return false; };
  /** Vào một đường của web app với phiên Ba Mẹ `token` (đặt localStorage aiig_bm như app tự làm sau đăng nhập). */
  const vao = async (duong, token) => {
    await moChrome();
    await cdpGoi("Page.navigate", { url: `${GOC}/favicon.ico` }); await sleep(300);
    await js(token ? `localStorage.setItem("aiig_bm", ${JSON.stringify(token)})` : `localStorage.removeItem("aiig_bm")`);
    // đồng hồ trình duyệt = đồng hồ giả của máy chủ (màn ghi «Hôm nay / Hôm qua», ngày trong tuần theo giờ trình duyệt)
    if (dongHoTd) await cdpGoi("Page.removeScriptToEvaluateOnNewDocument", { identifier: dongHoTd }).catch(() => {});
    dongHoTd = (await cdpGoi("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const D = Date, moc = ${bay}, gio = () => moc;
      globalThis.Date = new Proxy(D, { construct: (t, a, nt) => Reflect.construct(t, a.length ? a : [gio()], nt), apply: () => new D(gio()).toString(),
        get: (t, k, r) => (k === "now" ? gio : Reflect.get(t, k, r)) }); })();` })).identifier;
    await cdpGoi("Page.navigate", { url: `${GOC}${duong}` });
    await sleep(1500);
  };
  /** Bấm phần tử có chữ (khớp đúng, rồi khớp chứa) — nút / link / role=button trước. */
  const bam = async (txt) => {
    const ok = await js(`(() => { const t = ${JSON.stringify(txt)}; const ds = [...document.querySelectorAll('[role=button],button,a,[tabindex]')];
      const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      // khớp đúng trước; khớp chứa thì lấy phần tử NHỎ nhất (không bấm nhầm khung / nền hộp bao ngoài)
      const dt = (x) => { const r = x.getBoundingClientRect(); return r.width * r.height; };
      const chua = ds.filter((x) => hien(x) && x.innerText.includes(t)).sort((a, b) => dt(a) - dt(b))[0];
      const e = ds.find((x) => hien(x) && x.innerText.trim() === t) || chua
        || [...document.querySelectorAll('div,span')].find((x) => hien(x) && x.innerText.trim() === t);
      if (!e) return false; e.scrollIntoView({ block: "center" }); e.click(); return true; })()`);
    await sleep(700);
    return ok;
  };
  /** Bấm phần tử theo aria-label (accessibilityLabel của app). */
  const bamNhan = async (nhan) => { const ok = await js(`(() => { const e = [...document.querySelectorAll("[aria-label]")].find((x) => x.getAttribute("aria-label") === ${JSON.stringify(nhan)});
    if (!e) return false; e.scrollIntoView({ block: "center" }); e.click(); return true; })()`); await sleep(700); return ok; };
  /** Bấm THẬT (chuột qua CDP — có cử chỉ người dùng, window.open không bị chặn) vào phần tử theo aria-label. */
  const bamThat = async (nhan) => {
    const r = await js(`(() => { const e = [...document.querySelectorAll("[aria-label]")].find((x) => x.getAttribute("aria-label") === ${JSON.stringify(nhan)});
      if (!e) return null; e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
    if (!r) return false;
    for (const type of ["mousePressed", "mouseReleased"]) await cdpGoi("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", clickCount: 1 });
    await sleep(700);
    return true;
  };
  /** Các trang (tab / cửa sổ bật lên) Chrome đang mở: [{id, url, webSocketDebuggerUrl}]. */
  const trangMo = async () => (await (await fetch(`http://127.0.0.1:${cdp}/json`)).json()).filter((x) => x.type === "page");
  /** Điều hướng một trang khác (vd cửa sổ đăng nhập bật lên) tới `url` qua CDP của chính trang đó. */
  const dieuHuongTrang = async (t, url) => {
    const w2 = new WebSocket(t.webSocketDebuggerUrl);
    let hen;
    try {
      await Promise.race([
        new Promise((r, j) => { w2.onerror = j; w2.onclose = () => j(new Error("trang đã đóng"));
          w2.onopen = () => { w2.onmessage = (e) => { if (JSON.parse(String(e.data)).id === 1) r(); }; w2.send(JSON.stringify({ id: 1, method: "Page.navigate", params: { url } })); }; }),
        new Promise((_, j) => { hen = setTimeout(() => j(new Error("điều hướng trang quá hạn")), 5000); }),
      ]);
    } finally { clearTimeout(hen); try { w2.close(); } catch { /* đã đóng */ } }
  };
  /** Chạy biểu thức JS trong một trang khác (vd cửa sổ bật lên) — trả giá trị. */
  const jsTrang = async (t, expr) => {
    const w2 = new WebSocket(t.webSocketDebuggerUrl);
    let hen;
    try {
      return await Promise.race([
        new Promise((r, j) => { w2.onerror = j; w2.onopen = () => { w2.onmessage = (e) => { const x = JSON.parse(String(e.data)); if (x.id === 1) r(x.result?.result?.value); };
          w2.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, returnByValue: true } })); }; }),
        new Promise((_, j) => { hen = setTimeout(() => j(new Error("jsTrang quá hạn")), 5000); }),
      ]);
    } finally { clearTimeout(hen); try { w2.close(); } catch { /* đã đóng */ } }
  };
  const dongTrang = async (id) => { await fetch(`http://127.0.0.1:${cdp}/json/close/${id}`).catch(() => {}); await sleep(300); };
  const coNhan = (nhan) => js(`[...document.querySelectorAll("[aria-label]")].some((x) => x.getAttribute("aria-label") === ${JSON.stringify(nhan)})`);
  const go = (nhan, gt) => js(`(() => { const i = [...document.querySelectorAll("input,textarea")].find((e) => (e.getAttribute("aria-label") || e.getAttribute("placeholder") || "").includes(${JSON.stringify(nhan)}));
    if (!i) return false; const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value").set; set.call(i, ${JSON.stringify(gt)});
    i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
  const chup = async (ten2) => {
    const dir = process.env.NT_ANH; if (!dir || !ws) return;
    try { mkdirSync(dir, { recursive: true }); const r = await cdpGoi("Page.captureScreenshot", { format: "png" }); writeFileSync(join(dir, `${ten}-${ten2}.png`), Buffer.from(r.data, "base64")); } catch { /* bỏ */ }
  };

  const dong = async () => {
    try { ws?.close(); } catch { /* đã đóng */ }
    await tatHet(tienTrinh);
    try { rmSync(tam, { recursive: true, force: true }); } catch { /* còn giữ */ }
  };
  process.on("exit", () => { for (const t of tienTrinh) try { t.kill(); } catch { /* đã tắt */ } });
  return { GOC, datGio, toi, gio: () => new Date(bay), m, may, kid, thu, dangKy, idTokenGoogle, vao, chu, doi, bam, bamNhan, bamThat, trangMo, dieuHuongTrang, jsTrang, dongTrang, coNhan, go, js, chup, dong, nextLog: () => nextLog,
    ngauNhien: () => randomBytes(4).toString("hex") };
}

/** Sổ kết quả của một kịch bản: ĐẠT / ĐỎ / BỎ theo tiêu chí. */
/** Mọi kết quả của lượt chạy (chay.mjs đọc kể cả khi một kịch bản hỏng giữa chừng). */
export const KET_QUA = [];
export function soKetQua(issue) {
  const ds = [];
  const ghi = (kq, tieuChi, chiTiet = "") => { const x = { issue, kq, tieuChi, chiTiet: String(chiTiet).replace(/\s+/g, " ").slice(0, 600) }; ds.push(x); KET_QUA.push(x); console.log(`${kq.padEnd(3)} #${issue} ${tieuChi}${chiTiet ? ` — ${String(chiTiet).replace(/\s+/g, " ").slice(0, 400)}` : ""}`); };
  return {
    ds,
    xet: (dk, tieuChi, chiTiet) => ghi(dk ? "ĐẠT" : "ĐỎ", tieuChi, chiTiet),
    bo: (tieuChi, lyDo) => ghi("BỎ", tieuChi, lyDo),
  };
}

export function ghiTomTat(tatCa, tep) {
  const dong = ["| Issue | Kết quả | Tiêu chí | Chi tiết |", "|---|---|---|---|",
    ...tatCa.map((x) => `| #${x.issue} | ${x.kq} | ${x.tieuChi.replace(/\|/g, "/")} | ${x.chiTiet.replace(/\|/g, "/")} |`)];
  const dem = (k) => tatCa.filter((x) => x.kq === k).length;
  const txt = `### Nghiệm thu máy chủ + web — ĐẠT ${dem("ĐẠT")} · ĐỎ ${dem("ĐỎ")} · BỎ ${dem("BỎ")}\n\n${dong.join("\n")}\n`;
  if (tep) appendFileSync(tep, txt);
  return txt;
}
