// #1506: Ba Mẹ cho «cài app từ trang này» ⇒ tìm địa chỉ tải app Windows mà CHÍNH trang đó dẫn tới (minecraft.net → aka.ms → launcher.mojang.com),
// để máy con mở được đúng các địa chỉ ấy. Không có danh sách tên miền viết tay.
//  • Chỉ đọc trang công khai qua https, không cookie, không gửi gì về nhà / máy. Mỗi lần nối đều kiểm IP thật: không vào mạng nội bộ.
//  • Chỉ nhận địa chỉ cuối cùng trả về một tệp chạy Windows; địa chỉ trung gian là chuỗi chuyển hướng của chính nó.
//  • Lỗi gì cũng chỉ là «không tìm thêm được» — con vẫn tải được tệp nằm ngay trên trang, hoặc xin như thường.
import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { getDomain } from "tldts";

const NHAY_TOI_DA = 6, TRANG_TOI_DA = 5, LINK_TOI_DA = 30, DIA_CHI_TOI_DA = 40, GOC_TOI_DA = 12;
const HAN_MOT_MS = 8_000, HAN_LUOT_MS = 45_000, THAN_TOI_DA = 1024 * 1024;

const RIENG = new BlockList();
for (const [m, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) RIENG.addSubnet(m, n, "ipv4");
const V6_CHUNG = new BlockList();
V6_CHUNG.addSubnet("2000::", 3, "ipv6");
const V6_BO = new BlockList();
for (const [m, n] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16]] as const) V6_BO.addSubnet(m, n, "ipv6");
/** IP ngoài Internet (không phải mạng nội bộ, máy này, địa chỉ dành riêng). */
export const ipCongKhai = (ip: string) => isIP(ip) === 4 ? !RIENG.check(ip, "ipv4") : isIP(ip) === 6 ? V6_CHUNG.check(ip, "ipv6") && !V6_BO.check(ip, "ipv6") : false;

type TraLoi = { status: number; location?: string; type?: string; disposition?: string; than?: string };
type Tai = (url: string) => Promise<TraLoi>;

/** https, cổng mặc định, tên miền thật (không phải IP), không kèm tài khoản. */
export function urlDuocTai(tho: string, goc?: string): URL | null {
  let u: URL;
  try { u = new URL(tho, goc); } catch { return null; }
  if (u.protocol === "http:") u.protocol = "https:";
  u.hash = "";
  return u.protocol === "https:" && !u.port && !u.username && !u.password && u.hostname.includes(".") && !isIP(u.hostname.replace(/^\[|\]$/g, "")) && u.href.length <= 4000 ? u : null;
}

const taiThat: Tai = (url) => new Promise((xong, loi) => {
  const r = request(url, {
    method: "GET", timeout: HAN_MOT_MS, headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AiiGrow/1.0", accept: "text/html,*/*;q=0.5", "accept-encoding": "identity" },
    // kiểm chính địa chỉ sắp nối (không tra DNS hai lần)
    lookup: (host, o, cb) => lookup(host, { ...o, all: true }, (e, ds) => {
      const tot = e ? [] : ds.filter((x) => ipCongKhai(x.address));
      if (!tot.length || tot.length !== ds.length) return cb(e ?? new Error("địa chỉ không được phép"), "", 4);
      if (o.all) (cb as unknown as (e: null, ds: typeof tot) => void)(null, tot); else cb(null, tot[0].address, tot[0].family);
    }),
  }, (p) => {
    const kq: TraLoi = { status: p.statusCode ?? 0, location: p.headers.location, type: p.headers["content-type"], disposition: p.headers["content-disposition"] };
    if (kq.status !== 200 || !/^text\/html/i.test(kq.type ?? "")) { r.destroy(); return xong(kq); }
    const khuc: Buffer[] = []; let n = 0;
    const het = () => { r.destroy(); xong({ ...kq, than: Buffer.concat(khuc).toString("utf8") }); };
    p.on("data", (d: Buffer) => { khuc.push(d); if ((n += d.length) >= THAN_TOI_DA) het(); }).on("end", het).on("error", loi);
  });
  const han = setTimeout(() => r.destroy(new Error("quá hạn")), HAN_MOT_MS);
  r.on("timeout", () => r.destroy(new Error("quá hạn"))).on("error", loi).on("close", () => clearTimeout(han)).end();
});
let taiGia: Tai | null = null;
/** Chỉ cho test: không bao giờ gọi mạng thật khi chạy test. */
export const datTai = (f: Tai | null) => { taiGia = f; };
const layTai = (): Tai | null => taiGia ?? (process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT ? null : taiThat);

const trongMien = (host: string, mien: string) => host === mien || host.endsWith(`.${mien}`);
const TEP_WIN = /\.(exe|msi)$/i;
const laTepWin = (u: URL, r: TraLoi) => r.status === 200 && !/^text\//i.test(r.type ?? "") && (TEP_WIN.test(u.pathname) || /filename\*?=[^;]*\.(exe|msi)\b/i.test(r.disposition ?? "") || /x-ms-?(dos-)?(download|program)|portable-executable|x-msi\b/i.test(r.type ?? ""));
const NEN_KHAC = /\.(dmg|pkg|apk|aab|deb|rpm|appimage|flatpakref|zip|gz|xz|7z|png|jpe?g|svg|webp|gif|ico|css|m?js|json|xml|pdf|mp4|woff2?|ttf)$|(^|[/_-])(mac(os|_store)?|osx|darwin|linux|flatpak|snap|debian|android|ios|iphone|ipad|server|portable)([/_.-]|$)/i;
const DANG_TAI = /download|tai-?(ve|app|xuong)|setup|install|desktop|windows|win(32|64)|\/dl\/|\/pc\b|get-?started|client/i;

/** Link trên trang có thể dẫn tới bộ cài Windows, đáng thử nhất trước. */
export function linkTai(html: string, goc: string): URL[] {
  const ds = new Map<string, { u: URL; diem: number }>();
  const s = html.replace(/\\u002f/gi, "/").replace(/\\\//g, "/").replace(/&#x2f;/gi, "/").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  for (const m of s.matchAll(/(?:href|src|url|link)["']?\s*[=:]\s*["']([^"'<>\s]{2,1000})["']|(https:\/\/[^"'<>\s\\)]{4,1000})/gi)) {
    const u = urlDuocTai(m[1] ?? m[2], goc);
    if (!u || NEN_KHAC.test(u.pathname) || ds.has(u.href)) continue;
    const duong = u.pathname + u.search;
    const diem = TEP_WIN.test(u.pathname) ? 0 : /win(dows|32|64)?(?![a-z])/i.test(duong) ? 1 : DANG_TAI.test(duong) ? 2 : DANG_TAI.test(u.hostname) ? 3 : 9;
    if (diem < 9) ds.set(u.href, { u, diem });
  }
  return [...ds.values()].sort((a, b) => a.diem - b.diem || a.u.href.length - b.u.href.length).slice(0, LINK_TOI_DA).map((x) => x.u);
}

/** Địa chỉ cho máy con: tệp .exe / .msi ⇒ bỏ tham số (mã tải đổi mỗi lần); địa chỉ khác giữ nguyên tham số để không mở rộng hơn đúng link đó. */
const diaChiLuu = (u: URL) => TEP_WIN.test(u.pathname) ? u.origin + u.pathname : u.origin + u.pathname + u.search;

/** Nơi cho thuê chỗ chứa tệp chưa có trong danh sách hậu tố công cộng: mỗi máy là một khách thuê ⇒ không bao giờ gộp. */
const CHO_THUE = ["b-cdn.net", "backblazeb2.com", "wasabisys.com", "kxcdn.com", "aliyuncs.com", "vstorage.vn"];
/** Tên miền của MỘT nhà. Hậu tố công cộng, kể cả nơi cho thuê chỗ (*.cloudfront.net, *.github.io, *.s3.amazonaws.com, *.info.vn…): mỗi tên con là một nhà riêng. */
const nhaCua = (host: string) => CHO_THUE.some((d) => host.endsWith(`.${d}`)) ? host : getDomain(host, { allowPrivateDomains: true });
/** Phần đuôi chung dài nhất của các máy cùng một nhà. */
const duoiChung = (ds: string[]) => {
  const [dau, ...con] = ds.map((h) => h.split(".").reverse());
  const lech = dau.findIndex((nhan, i) => con.some((c) => c[i] !== nhan));
  return (lech < 0 ? dau : dau.slice(0, lech)).reverse().join(".");
};

/** Cùng một bước tải, đi `cac.length` lần: máy phát / chữ ký hết hạn đổi mỗi lần ⇒ chỉ bỏ đúng phần đã thấy đổi, đường dẫn tệp luôn giữ nguyên.
 *  «https://*.cdn.example/win/App.exe» = đúng tệp đó trên các máy phát của CÙNG một nhà, chỉ khi đã thấy từ hai máy của nhà đó (`may`: máy khác trong cùng chuỗi,
 *  ví dụ máy chia tải chuyển sang máy phát). */
export function diaChiMo(cac: URL[], may: string[] = []): string[] {
  const dau = cac[0];
  if (cac.some((u) => u.pathname !== dau.pathname)) return [...new Set(cac.map(diaChiLuu))];
  const luu = new Set(cac.map((u) => u.search)).size > 1 ? (u: URL) => u.origin + u.pathname : diaChiLuu;
  return [...new Set(cac.map((u) => {
    const nha = nhaCua(u.hostname), cung = [...new Set([u.hostname, ...cac.map((x) => x.hostname), ...may].filter((h) => nha && nhaCua(h) === nha))];
    return cung.length > 1 && u.pathname.length > 1 ? luu(new URL(u.href.replace(u.hostname, duoiChung(cung)))).replace("https://", "https://*.") : luu(u);
  }))];
}
/** Trần số lần đi lại một link; giãn ra để chữ ký theo giây kịp đổi và máy chủ của trang không từ chối vì hỏi dồn. */
const LAN_THU = 5, NGHI_MS = 1_200;

/** `goc` = địa chỉ ghi trên trang mà đi theo thì ra bộ cài Windows. `url` = các địa chỉ NGOÀI tên miền `mien` mà trang dẫn tới khi tải app Windows. Không ném lỗi. */
export async function timTepTai(mien: string, o: { tai?: Tai; hanMs?: number; nghiMs?: number } = {}): Promise<{ url: string[]; goc: string[] }> {
  const layMot = o.tai ?? layTai();
  const goc = urlDuocTai(`https://${mien}/`);
  if (!layMot || !goc) return { url: [], goc: [] };
  const den = Date.now() + (o.hanMs ?? HAN_LUOT_MS), ra = new Set<string>(), gocTai = new Set<string>(), daThu = new Set<string>();
  const trang: URL[] = [];
  let soTrang = 0;
  const nghiMs = o.nghiMs ?? (layMot === taiThat ? NGHI_MS : 0), nghi = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** 429 = hỏi hơi nhanh ⇒ đợi rồi hỏi lại một lần. */
  const tai: Tai = async (u) => { const r = await layMot(u); if (r.status !== 429) return r; await nghi(nghiMs * 2); return layMot(u); };
  /** Đi lại cùng địa chỉ gốc; không ra tệp ⇒ null. */
  const diLai = async (dau: URL) => {
    const chuoi: URL[] = [];
    for (let u = dau, i = 0; i <= NHAY_TOI_DA && Date.now() < den; i++) {
      chuoi.push(u);
      const r = await tai(u.href).catch(() => null);
      if (!r) return null;
      if (!(r.status >= 300 && r.status < 400 && r.location)) return laTepWin(u, r) ? chuoi : null;
      const k = urlDuocTai(r.location, u.href);
      if (!k) return null;
      u = k;
    }
    return null;
  };
  const thu = async (dau: URL) => {
    const chuoi: URL[] = [];
    let u = dau;
    for (let i = 0; i <= NHAY_TOI_DA && Date.now() < den; i++) {
      if (daThu.has(u.href) && i === 0) return;
      daThu.add(u.href);
      chuoi.push(u);
      const r = await tai(u.href).catch(() => null);
      if (!r) return;
      if (r.status >= 300 && r.status < 400 && r.location) { const k = urlDuocTai(r.location, u.href); if (!k) return; u = k; continue; }
      if (laTepWin(u, r)) {
        if (gocTai.size >= GOC_TOI_DA) return;
        gocTai.add(dau.href);
        const cac = [chuoi], cuoi = chuoi.length - 1;
        const cacBuoc = () => chuoi.flatMap((_, b) => cac.some((c) => trongMien(c[b].hostname, mien)) ? [] : [diaChiMo(cac.map((c) => c[b]), b === cuoi ? cac.flat().map((x) => x.hostname) : [])]);
        // còn chỗ có thể đổi mà chưa biết: tệp chỉ mới thấy ở một máy, hoặc địa chỉ còn tham số
        const chuaRo = () => { const ds = cacBuoc(); return ds.length > 0 && (ds.flat().some((d) => d.includes("?")) || !(trongMien(chuoi[cuoi].hostname, mien) || ds.at(-1)!.every((d) => d.startsWith("https://*.")))); };
        if (cuoi > 0) for (let n = 1; n < LAN_THU && Date.now() < den && chuaRo(); n++) { await nghi(nghiMs); const c = await diLai(dau); if (c?.length === chuoi.length) cac.push(c); }
        for (const d of cacBuoc().flat()) if (ra.size < DIA_CHI_TOI_DA) ra.add(d);
        return;
      }
      // trang tải nằm trong chính tên miền Ba Mẹ đã cho ⇒ đọc tiếp link trong đó; trang ngoài thì không
      if (r.than && trongMien(u.hostname, mien) && soTrang < TRANG_TOI_DA) { soTrang++; trang.push(...linkTai(r.than, u.href)); }
      return;
    }
  };
  await thu(goc);
  for (let vong = 0; vong < 2 && trang.length && Date.now() < den; vong++) {
    const lo = trang.splice(0).filter((x) => !daThu.has(x.href)).slice(0, LINK_TOI_DA);
    for (let i = 0; i < lo.length && Date.now() < den; i += 4) await Promise.all(lo.slice(i, i + 4).map(thu));
  }
  return { url: [...ra], goc: [...gocTai] };
}
