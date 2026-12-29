// Giám sát + lọc WEB trên máy Con (Windows trước). Ba phần cùng một kho luật:
//   1) agent đọc LỊCH SỬ trình duyệt của Con rồi gửi về TỔNG theo (ngày, tên miền): số lần mở + số giây ở trang  → POST /api/device/web/lich-su
//   2) Ba Mẹ xem THỐNG KÊ (top trang, theo ngày) và đặt từng trang Cho phép / Chặn / Mặc định         → GET/POST /api/m/con/:id/web…
//   3) máy chủ dịch luật tên miền sang `windows.web` (lib/agent-windows.ts) để agent ghi chính sách Chrome/Edge (URLBlocklist/URLAllowlist).
// Kho luật là app_rules sẵn có (muc = tên miền) = DANH SÁCH TRẮNG của Con (#262): «Không tính phút» = loai «hoc», «Tính phút» = giai_tri
// (mở khi còn sao, trừ 1 sao = 1 phút). Không còn «Chặn»: ngoài danh sách ⇒ «Theo danh sách» không mở, «Mở hết» mở.
// Chỉ lưu TÊN MIỀN GỐC (bỏ www) + đếm — không URL, không tiêu đề, không nội dung (đúng cam kết riêng tư của nhật ký DNS).
import { coTacTu } from "./chuyen-doi.ts";
import { q, tx, xoaTheoLo } from "./db.ts";
import { congNgay, gioDiaPhuong } from "./gio.ts";
import { allowlistHieuLuc, boMucCaNha, boMucChoCon, chuanMuc, datLuat, dsLuat, phanLoai, phanLoaiTu, themTrangHocTuDong } from "./luat-app.ts";
import { kieuMuc } from "./chinh-sach.ts";
import { mucAppThat } from "./app-may.ts";
import { LoiNghiepVu } from "./loi.ts";
import { cheDoCua } from "./lenh-may.ts";
import type { May } from "./gia-dinh.ts";
import type { Policy } from "./may-con.ts";
import { cheDoCua as cheDoConCua, nhanNhom, nhomTuLoai, type NhomDs } from "./chan-co-ban.ts";
import { truPhutChoi } from "./so-sao.ts";
import { boGachCuoi } from "./chuoi-tuyen-tinh.ts";

const NGAY = /^\d{4}-\d{2}-\d{2}$/;
const TEN_MIEN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const GIU_NGAY = 90;
const TOI_DA_MOT_LAN = 500;

type DongWeb = { ngay?: unknown; tenMien?: unknown; soLan?: unknown; giay?: unknown; lanCuoi?: unknown; /** giờ bắt đầu dùng trong ngày (ISO, tuỳ chọn) */ dauLuc?: unknown };

/** #964: đuôi tên miền chỉ có trong mạng nội bộ (router, máy in, máy trong nhà) — không phải trang web cho bé. */
const DUOI_NOI_BO = /\.(local|lan|home|internal|intranet|localhost|localdomain|arpa)$/;

/** Tên miền hợp lệ (không IP, không localhost, không địa chỉ mạng nội bộ) hoặc null. */
export function tenMienSach(v: unknown): string | null {
  const m = chuanMuc(v);
  return m.length <= 100 && TEN_MIEN.test(m) && !/^\d+(\.\d+)+$/.test(m) && !DUOI_NOI_BO.test(m) ? m : null;
}

/** Agent gửi TỔNG của ngày theo từng tên miền (gửi lại bao nhiêu lần cũng không cộng đôi: lấy giá trị lớn hơn). */
export async function nhanLichSuWeb(may: May, con: string | null, ds: unknown, now = new Date()) {
  if (!Array.isArray(ds)) return { nhan: 0 };
  const f = (await q<{ tz: string }>(`select tz from families where id = $1`, [may.family_id]))[0];
  const hom = gioDiaPhuong(now, f?.tz ?? "Asia/Ho_Chi_Minh").ngay;
  let n = 0, giayChoi = 0, giayMuc = 0, mucChoi: string | null = null;
  let cuWeb: Map<string, number> | undefined;     // giây cũ của hôm nay — đọc một lần cho cả lô
  let luat: Awaited<ReturnType<typeof dsLuat>> | undefined;   // #563: luật gia đình đọc MỘT lần, phân loại trong bộ nhớ (không một câu / dòng)
  const allow = allowlistHieuLuc();
  const toiThieu = now.getTime() - 40 * 86_400_000;           // mốc giờ quá cũ / năm 0000 ⇒ bỏ (timestamptz từ chối ⇒ hỏng cả câu upsert gộp)
  const gop = new Map<string, { ngay: string; mien: string; soLan: number; giay: number; lanCuoi: Date | null; dauLuc: Date | null }>();
  for (const x of (ds as DongWeb[]).slice(0, TOI_DA_MOT_LAN)) {
    const ngay = String(x?.ngay ?? "");
    const mien = tenMienSach(x?.tenMien);
    if (!NGAY.test(ngay) || !mien || ngay > congNgay(hom, 1) || ngay < congNgay(hom, -35)) continue;
    const soLan = Math.max(0, Math.min(100_000, Math.round(Number(x.soLan) || 0)));
    const giay = Math.max(0, Math.min(86_400, Math.round(Number(x.giay) || 0)));
    const lc = x.lanCuoi ? new Date(String(x.lanCuoi)) : null;
    const lanCuoi = lc && Number.isFinite(lc.getTime()) && lc.getTime() <= now.getTime() + 3_600_000 && lc.getTime() >= toiThieu ? lc : null;
    // dau_luc: agent gửi `dauLuc` thì lấy; không thì giờ nhận lần đầu nếu là HÔM NAY (ngày cũ gửi bù ⇒ null). Giữ giờ sớm nhất.
    const dl = x.dauLuc ? new Date(String(x.dauLuc)) : null;
    const dauLuc = dl && Number.isFinite(dl.getTime()) && dl.getTime() <= now.getTime() + 3_600_000 && dl.getTime() >= toiThieu ? dl : ngay === hom ? now : null;
    // 15/11 (#264): trang «Tính phút» (luật giai_tri) hôm nay — giây tăng thêm so với lần trước ⇒ trừ sao 1:1 (so-sao.ts, theo đồng hồ máy chủ)
    if (con && ngay === hom && giay > 0 && phanLoaiTu(luat ??= await dsLuat(may.family_id), con, mien, allow) === "giai_tri") {
      cuWeb ??= new Map((await q<{ ten_mien: string; giay: number }>(`select ten_mien, giay from web_nhat_ky where device_id = $1 and ngay = $2`, [may.id, hom]))
        .map((r) => [r.ten_mien, Number(r.giay)]));
      const cu = cuWeb.get(mien) ?? 0;
      cuWeb.set(mien, Math.max(cu, giay));
      if (giay > cu) { giayChoi += giay - cu; if (giay - cu > giayMuc) { giayMuc = giay - cu; mucChoi = mien; } }
    }
    // gộp dòng trùng (ngày, tên miền) trong lô theo đúng luật upsert bên dưới — một câu INSERT không được đụng một dòng hai lần
    const k = `${ngay}|${mien}`, cu = gop.get(k);
    gop.set(k, cu ? {
      ngay, mien, soLan: Math.max(cu.soLan, soLan), giay: Math.max(cu.giay, giay),
      lanCuoi: !cu.lanCuoi ? lanCuoi : !lanCuoi ? cu.lanCuoi : lanCuoi > cu.lanCuoi ? lanCuoi : cu.lanCuoi,
      dauLuc: !cu.dauLuc ? dauLuc : !dauLuc ? cu.dauLuc : dauLuc < cu.dauLuc ? dauLuc : cu.dauLuc,
    } : { ngay, mien, soLan, giay, lanCuoi, dauLuc });
    n++;
  }
  // #563: MỘT câu upsert nhiều dòng (unnest mảng) thay cho tối đa 500 câu tuần tự
  if (gop.size) {
    const ds2 = [...gop].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v);   // khoá dòng theo thứ tự cố định ⇒ hai lô song song không deadlock
    await q(`insert into web_nhat_ky(device_id, child_id, ngay, ten_mien, so_lan, giay, lan_cuoi, dau_luc)
             select $1, $2, t.ngay, t.mien, t.so_lan, t.giay, t.lan_cuoi, t.dau_luc
               from unnest($3::text[], $4::text[], $5::int[], $6::int[], $7::timestamptz[], $8::timestamptz[]) with ordinality as t(ngay, mien, so_lan, giay, lan_cuoi, dau_luc, i)
              order by t.i
             on conflict (device_id, ngay, ten_mien) do update set so_lan = greatest(web_nhat_ky.so_lan, excluded.so_lan),
               giay = greatest(web_nhat_ky.giay, excluded.giay), child_id = coalesce(excluded.child_id, web_nhat_ky.child_id),
               lan_cuoi = greatest(web_nhat_ky.lan_cuoi, excluded.lan_cuoi),
               dau_luc = least(coalesce(web_nhat_ky.dau_luc, excluded.dau_luc), coalesce(excluded.dau_luc, web_nhat_ky.dau_luc))`,
      [may.id, con, ds2.map((x) => x.ngay), ds2.map((x) => x.mien), ds2.map((x) => x.soLan), ds2.map((x) => x.giay),
        ds2.map((x) => x.lanCuoi?.toISOString() ?? null), ds2.map((x) => x.dauLuc?.toISOString() ?? null)]);
  }
  if (con && giayChoi > 0) {
    try { await truPhutChoi(con, giayChoi / 60, now, { muc: mucChoi, may: may.id, kenh: `web:${may.id}` }); } catch (e) { console.error("web: trừ sao phút chơi lỗi", e); }
  }
  return { nhan: n };
}

/** #563: dọn lịch sử web quá GIU_NGAY ngày — trong cron hằng ngày (xoa-tai-khoan.ts › chayDonKiemToan), không trên đường agent gửi. */
// mốc theo ngày VN + 1 ngày đệm: gia đình ở múi giờ khác không bao giờ mất ngày thứ 90 sớm
export const donWebCu = (now = new Date()) =>
  xoaTheoLo("web_nhat_ky", "ngay < $1", [congNgay(gioDiaPhuong(now, "Asia/Ho_Chi_Minh").ngay, -GIU_NGAY - 1)]);

type TrangThaiTrang = "cho_phep" | "chan" | "giai_tri" | "he_thong" | "chua_xep";
/** `nhom` (#262): tinh_phut | khong_tinh_phut — null = hệ thống / ngoài danh sách. `trangThai` (cũ) giữ cho app cũ. */
type TrangWeb = { tenMien: string; giay: number; soLan: number; lanCuoi: string | null; trangThai: TrangThaiTrang; nhom: NhomDs | null; nguon: "he_thong" | "con" | "gia_dinh" | null };

const doiLoai = (l: string): TrangThaiTrang => (l === "hoc" ? "cho_phep" : l === "chan" ? "chan" : l === "giai_tri" ? "giai_tri" : l === "he_thong" ? "he_thong" : "chua_xep");

/** Thống kê web của một Con trong `soNgay` ngày gần nhất (gồm hôm nay) + các luật tên miền đang áp. */
export async function thongKeWeb(fam: string, con: string, soNgay = 7, now = new Date()) {
  const sn = Math.max(1, Math.min(30, Math.round(soNgay) || 7));
  const f = (await q<{ tz: string; cau_hinh: Record<string, unknown> }>(`select tz, cau_hinh from families where id = $1`, [fam]))[0];
  const hom = gioDiaPhuong(now, f?.tz ?? "Asia/Ho_Chi_Minh").ngay;
  const tu = congNgay(hom, -(sn - 1));
  const dong = await q<{ ngay: string; ten_mien: string; so_lan: number; giay: number; lan_cuoi: Date | null }>(
    `select w.ngay, w.ten_mien, sum(w.so_lan)::int as so_lan, sum(w.giay)::int as giay, max(w.lan_cuoi) as lan_cuoi
       from web_nhat_ky w left join devices d on d.id = w.device_id
      where (w.child_id = $1 or (w.child_id is null and d.child_id = $1)) and d.family_id = $2 and w.ngay >= $3
      group by w.ngay, w.ten_mien`, [con, fam, tu]);
  const theoNgayMap = new Map<string, { giay: number; soLan: number; soTrang: number }>();
  for (let i = 0; i < sn; i++) theoNgayMap.set(congNgay(tu, i), { giay: 0, soLan: 0, soTrang: 0 });
  const theoMien = new Map<string, { giay: number; soLan: number; lanCuoi: Date | null }>();
  for (const r of dong) {
    const n = theoNgayMap.get(r.ngay); if (n) { n.giay += r.giay; n.soLan += r.so_lan; n.soTrang++; }
    const m = theoMien.get(r.ten_mien) ?? { giay: 0, soLan: 0, lanCuoi: null };
    m.giay += r.giay; m.soLan += r.so_lan;
    if (r.lan_cuoi && (!m.lanCuoi || r.lan_cuoi > m.lanCuoi)) m.lanCuoi = new Date(r.lan_cuoi);
    theoMien.set(r.ten_mien, m);
  }
  const trang: TrangWeb[] = [];
  for (const [tenMien, m] of theoMien) {
    const pl = await phanLoai(fam, con, tenMien);
    trang.push({ tenMien, giay: m.giay, soLan: m.soLan, lanCuoi: m.lanCuoi ? m.lanCuoi.toISOString() : null, trangThai: doiLoai(pl.loai),
      nhom: pl.loai === "hoc" || pl.loai === "giai_tri" ? nhomTuLoai(pl.loai) : null, nguon: pl.nguon });
  }
  trang.sort((a, b) => b.giay - a.giay || b.soLan - a.soLan || a.tenMien.localeCompare(b.tenMien));
  const appThat = await mucAppThat(fam);           // gói Store / bundle id máy gửi không phải tên miền
  // #1394: + «edu» / «edu.vn» tự động (dòng ảo cả nhà) rồi xếp lại theo (muc, child_id) cho bước «dòng sau thắng»
  const luat = themTrangHocTuDong(await q<{ child_id: string; muc: string; loai: string }>(
    `select child_id, muc, loai from app_rules where family_id = $1 and child_id in ('', $2) and (het is null or het > $3) and loai in ('hoc', 'giai_tri', 'loai_tru')
      order by muc, child_id`, [fam, con, now]))
    .sort((a, b) => (a.muc < b.muc ? -1 : a.muc > b.muc ? 1 : (a.child_id ? 1 : 0) - (b.child_id ? 1 : 0)))
    // luật riêng của Con đè luật cả nhà cùng mục (order by child_id: '' trước ⇒ dòng sau thắng); loai_tru = đã bỏ cho Con này
    .filter((r, i, a) => a[i + 1]?.muc !== r.muc && r.loai !== "loai_tru")
    .filter((r) => kieuMuc(r.muc) === "web" && !appThat.has(r.muc.toLowerCase()))
    .map((r) => ({ tenMien: r.muc, trangThai: doiLoai(r.loai), nhom: nhomTuLoai(r.loai), nguon: r.child_id ? "con" as const : "gia_dinh" as const }));
  const c = (await q<{ che_do_chan: string | null }>(`select che_do_chan from children where id = $1`, [con]))[0];
  // #262: web theo chế độ (như may-con.ts › taoPolicy) — «Theo danh sách» chỉ mở trang trong danh sách
  const cheDo = cheDoConCua(c?.che_do_chan);
  const chiChoPhep = cheDo === "theo_danh_sach";
  const ngayDs = [...theoNgayMap.entries()].map(([ngay, v]) => ({ ngay, ...v }));
  const homNay = theoNgayMap.get(hom) ?? { giay: 0, soLan: 0, soTrang: 0 };
  const may = await q<{ id: string; name: string; platform: string; last_seen: Date | null; che_do: string; che_do_ba_me: boolean; status: Record<string, unknown> | null }>(
    `select id, name, platform, last_seen, che_do, che_do_ba_me, status from devices where family_id = $1 and exists (select 1 from device_children x where x.device_id = devices.id and x.child_id = $2)`, [fam, con]);
  return {
    soNgay: sn, homNay, theoNgay: ngayDs, tongGiay: ngayDs.reduce((a, x) => a + x.giay, 0), top: trang.slice(0, 30), tatCa: trang.length, luat,
    cheDoWeb: chiChoPhep ? "chi_cho_phep" as const : "mo" as const, cheDo,
    heThong: allowlistHieuLuc().filter((x) => kieuMuc(x) === "web"),
    // chỉ máy có tác tử (Windows/Mac) lọc được web; Ba Mẹ cần biết có máy nào thực thi và đang ở chế độ nào
    mayLoc: may.filter((m) => coTacTu(m.platform)).map((m) => ({ id: m.id, ten: m.name, cheDo: cheDoCua(m as never) ?? "giam-sat", lanCuoi: m.last_seen ? new Date(m.last_seen).toISOString() : null })),
  };
}

/** Ba Mẹ đặt một trang (đường cũ — app mới dùng con/:id/danh-sach): `nhom` tinh_phut | khong_tinh_phut, hoặc `trangThai` cũ
 *  cho_phep (= khong_tinh_phut) | giai_tri (= tinh_phut) | chan / mac_dinh / bo (= bỏ khỏi danh sách — #262 không còn «Chặn»). `con` '' = cả gia đình. */
export async function datTrangWeb(fam: string, con: string, b: { muc?: unknown; trangThai?: unknown; nhom?: unknown }) {
  const muc = tenMienSach(b.muc);
  if (!muc) throw new LoiNghiepVu("ten_mien_sai", "Nhập tên miền dạng ten.com (không cần https://)");
  const tt = String(b.trangThai ?? "");
  if (b.nhom === undefined && (tt === "mac_dinh" || tt === "chan" || tt === "bo")) {
    // khoá (nhà, Con, mục) như mọi đường ghi luật; của một Con ⇒ luật cả nhà cùng mục chỉ bị loại trừ cho Con đó
    await tx(async (t) => { if (con) await boMucChoCon(t, fam, con, muc); else await boMucCaNha(t, fam, muc); });   // #1394: trang .edu ⇒ giữ dòng loai_tru
    return { muc, trangThai: "mac_dinh" as const, nhom: null };
  }
  const nhom = nhanNhom(b.nhom ?? tt);
  if (!nhom) throw new LoiNghiepVu("nhom_sai", "Chọn «Trừ sao» hoặc «Không trừ sao»");
  await datLuat(fam, { con, muc, ten: muc, loai: nhom === "tinh_phut" ? "giai_tri" : "hoc", nhom: nhom === "tinh_phut" ? "khac" : undefined });
  return { muc, trangThai: nhom === "tinh_phut" ? "giai_tri" as const : "cho_phep" as const, nhom };
}

// ---------------------------------------------------------------- dịch sang agent Windows

/** Tên miền ĐI KÈM: trang chính tải video/ảnh/đăng nhập từ tên miền KHÁC (không phải tên miền con) ⇒ ở «Chặn app & web»
 *  (URLBlocklist «*») cho mỗi youtube.com thì video/ảnh bị chặn, YouTube báo «kiểm tra kết nối Internet» (Nghi 11/11).
 *  Khoá khớp chính nó + tên miền con (classroom.google.com ⇒ khoá google.com). Chỉ thêm vào `cho`, không mở cả google.com. */
const TEN_MIEN_DI_KEM: Record<string, string[]> = {
  "youtube.com": ["googlevideo.com", "ytimg.com", "ggpht.com", "youtubei.googleapis.com", "youtube-nocookie.com", "youtu.be", "accounts.google.com", "gstatic.com"],
  "google.com": ["accounts.google.com", "gstatic.com", "googleapis.com", "googleusercontent.com"],
  "office.com": ["login.microsoftonline.com", "login.live.com", "office.net", "officeapps.live.com", "sharepoint.com"],
  "microsoft.com": ["login.microsoftonline.com", "login.live.com", "office.net"],
  "khanacademy.org": ["kastatic.org", "kasandbox.org"],
  "canva.com": ["canva-apps.com", "canva.dev"],
  // #1329: đã thêm trang thì mọi đường dẫn trong trang phải mở được — video/ảnh/đăng nhập của các trang này nằm ở tên miền riêng
  "youtubekids.com": ["googlevideo.com", "ytimg.com", "ggpht.com", "youtubei.googleapis.com", "accounts.google.com", "gstatic.com"],
  "tiktok.com": ["tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "tiktokv.com", "tiktokv.us", "tiktokw.us", "ttwstatic.com", "byteoversea.com",
    "ibytedtos.com", "ibyteimg.com", "byteimg.com", "muscdn.com"],
  "roblox.com": ["rbxcdn.com", "rbx.com"],
  "facebook.com": ["fbcdn.net", "facebook.net", "fbsbx.com", "fb.com", "fb.me"],
  "instagram.com": ["cdninstagram.com", "fbcdn.net", "facebook.net"],
  // #1481: tải bộ cài Zalo đi từ zalo.me sang máy chủ tệp *.zadn.vn (tên đổi mỗi lần). Để ở đây, không thành luật riêng: nhà đã thêm Zalo (có chat.zalo.me)
  // nhận ngay, bỏ Zalo thì mất theo, và hai địa chỉ này không bị tính phút riêng. Chỉ chat.zalo.me kéo theo zalo.me: khoá khớp cả tên miền con, nên luật
  // id.zalo.me / oa.zalo.me không được mở cả zalo.me (có chat) khi Ba Mẹ chưa cho
  "chat.zalo.me": ["zalo.me", "zadn.vn"],
  "zalo.me": ["zadn.vn"],
  "discord.com": ["discord.gg", "discordapp.com", "discordapp.net", "discord.media"],
};

/** Bí danh hai chiều (#750): trang chuyển hướng giữa hai tên — khớp ĐÚNG tên miền (không tính tên miền con), dùng cho cả cho phép lẫn chặn. */
const BI_DANH: Record<string, string> = { "vioedu.vn": "vio.edu.vn", "vio.edu.vn": "vioedu.vn", "olm.vn": "olm.edu.vn", "olm.edu.vn": "olm.vn",
  "violympic.vn": "violympic.edu.vn", "violympic.edu.vn": "violympic.vn" };
export const biDanhTenMien = (ds: string[]): string[] => ds.map((m) => BI_DANH[m]).filter((x): x is string => !!x && !ds.includes(x));

/** Tên miền đi kèm của các mục `ds` (không lặp lại mục đã có). */
export function tenMienDiKem(ds: string[]): string[] {
  const co = new Set(ds), ra = new Set<string>();
  for (const m of ds) for (const [k, kem] of Object.entries(TEN_MIEN_DI_KEM))
    if (m === k || m.endsWith("." + k)) for (const x of kem) if (!co.has(x)) ra.add(x);
  for (const x of biDanhTenMien(ds)) ra.add(x);
  return [...ra];
}

/** Dán đường dẫn con (youtube.com/kids): luật chỉ giữ tên miền ⇒ trả thêm `gopVe` để báo Ba Mẹ mục sẽ được gộp về cả tên miền. */
export function chuanHoaDuongDan(v: unknown): { mien: string | null; gopVe?: { tu: string; ve: string } } {
  const mien = tenMienSach(v);
  if (!mien) return { mien: null };
  const tho = String(v ?? "").trim();
  let duong = "";
  try { duong = boGachCuoi(new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(tho) ? tho : `https://${tho.replace(/^\/\//, "")}`).pathname); } catch { /* không có đường dẫn */ }
  return duong ? { mien, gopVe: { tu: (mien + duong.toLowerCase()).slice(0, 200), ve: mien } } : { mien };
}

export type ChinhSachWeb = {
  /** mo: chỉ chặn trang trong `chan` · chi_cho_phep: chặn tất cả trừ `cho`. */
  cheDo: "mo" | "chi_cho_phep";
  /** Tên miền chặn (gồm tên miền con). */
  chan: string[];
  /** Tên miền luôn mở (đè `chan` khi cụ thể hơn): Allowlist hệ thống + trang Cho phép + trang Giải trí đang có phiên điểm. */
  cho: string[];
  /** Các mục trong `cho` chỉ mở nhờ cửa sổ «mở» có hạn (grantEndsAt) — agent chặn lại khi hết hạn lúc mất mạng. Agent cũ bỏ qua. */
  choKhiMo?: string[];
  /** #1018: tệp HTML trên máy Ba Mẹ đã cho mở — máy Con chỉ thêm đúng `url` vào URLAllowlist khi tệp còn đó VÀ băm khớp `sha256`. Agent cũ bỏ qua. */
  tep?: { url: string; sha256: string }[];
  /** #1506: địa chỉ tải ngoài tên miền của trang Ba Mẹ đã cho cài app (đúng địa chỉ, không cả tên miền) — chỉ khi trang đang mở. Agent cũ bỏ qua. */
  tai?: string[];
};

/** Hàm THUẦN: Policy ⇒ chính sách web cho agent. Giải trí (giai_tri) bị chặn trừ khi đang có phiên chơi bằng điểm đúng trang đó. */
/** `appThat`: mục app thật máy gửi (lib/app-may.ts) — gói Store «microsoft.minecraftuwp», bundle «ru.keepcoder.telegram» không phải tên miền. */
/** `moGiaiTri`: mở trang Giải trí (cửa sổ «mở» có hạn, hoặc Con ở chế độ «Mở hết» — L4); `choKhiMo` chỉ khi mở NHỜ cửa sổ có hạn (`moCoHan`, mặc định = moGiaiTri).
 *  `p.webLuonChan` (cũ, luôn []) nếu có thì vào `chan`. */
export function chinhSachWebCho(p: Pick<Policy, "luat" | "allowlistHeThong" | "phien" | "webChiChoPhep"> & Partial<Pick<Policy, "webLuonChan" | "tepChoPhep" | "trangCai">>, o: { moGiaiTri?: boolean; moCoHan?: boolean; appThat?: Set<string> } = {}): ChinhSachWeb {
  const web = p.luat.filter((l) => l.kieu === "web" || (kieuMuc(l.muc) === "web" && !o.appThat?.has(l.muc.toLowerCase())));   // kieu: #1394 trang .edu bị bỏ
  const phien = p.phien?.muc?.toLowerCase() ?? "";
  // moGiaiTri: Ba Mẹ đang «mở» có hạn (mở khẩn cấp / thêm giờ — agent-windows.ts) ⇒ mọi trang Giải trí mở, trang «chan» vẫn chặn.
  const mo = (m: string) => !!o.moGiaiTri || phien === m.toLowerCase() || (phien !== "" && phien.endsWith("." + m.toLowerCase()));
  const chan = web.filter((l) => l.loai === "chan" || (l.loai === "giai_tri" && !mo(l.muc))).map((l) => l.muc.toLowerCase());
  const cho = [...p.allowlistHeThong.filter((x) => kieuMuc(x) === "web").map((x) => x.toLowerCase()),
    ...web.filter((l) => l.loai === "hoc" || (l.loai === "giai_tri" && mo(l.muc))).map((l) => l.muc.toLowerCase())];
  // choKhiMo: trang Giải trí chỉ mở NHỜ cửa sổ «mở» có hạn ⇒ agent tự chặn lại khi grantEndsAt qua mà máy đang mất mạng
  const theoPhien = (m: string) => phien === m.toLowerCase() || (phien !== "" && phien.endsWith("." + m.toLowerCase()));
  const choKhiMo = (o.moCoHan ?? o.moGiaiTri) ? web.filter((l) => l.loai === "giai_tri" && !theoPhien(l.muc)).map((l) => l.muc.toLowerCase()) : [];
  const chanHet = [...chan, ...biDanhTenMien(chan), ...(p.webLuonChan ?? [])];     // lưới web cấm cứng đã bỏ (#258/#262): webLuonChan luôn []
  // tên miền đi kèm (TEN_MIEN_DI_KEM) — trừ trang Ba Mẹ chặn đích danh; kèm của trang chỉ mở nhờ cửa sổ có hạn cũng vào choKhiMo
  const kem = (ds: string[]) => tenMienDiKem(ds).filter((m) => !chan.includes(m));
  const choLau = cho.filter((m) => !choKhiMo.includes(m)), kemLau = new Set(kem(choLau));
  const kemKhiMo = kem(choKhiMo.filter((m) => cho.includes(m))).filter((m) => !kemLau.has(m));
  const choHet = [...cho, ...kemLau, ...kemKhiMo], khiMoHet = [...choKhiMo, ...kemKhiMo];
  const tai = [...new Set((p.trangCai ?? []).filter((x) => choHet.includes(x.mien)).flatMap((x) => x.url))].slice(0, 100);
  return { cheDo: p.webChiChoPhep ? "chi_cho_phep" : "mo", chan: [...new Set(chanHet)].sort(), cho: [...new Set(choHet)].sort(),
    ...(khiMoHet.length ? { choKhiMo: [...new Set(khiMoHet)].sort() } : {}),
    ...(p.tepChoPhep?.length ? { tep: p.tepChoPhep.slice(0, 100).map((x) => ({ url: x.url, sha256: x.sha256 })) } : {}), ...(tai.length ? { tai } : {}) };
}
