// Yêu cầu Con gửi Ba Mẹ (FR-05.01–05.03, BRD 6.4, Phụ lục A.2): xin thêm giờ, mở website, cài/mở ứng dụng, ngoại lệ không đủ điểm,
// xin ngoài khung giờ, khác. Giới hạn chống spam: ≤ 3 đang chờ, ≤ 10 mỗi ngày. Hết hạn: 24 giờ (thêm giờ…) / 3 ngày (web, app, tệp — #1035).
// TỪ 15/11 (#263/#265, lib/so-sao.ts): mọi lời «cho thêm» là LỜI XIN VAY SAO — loai `vay_sao` (`soSao`, `mucDich` choi | qua, `quaId`).
// Lời xin cũ của agent / app chưa cập nhật (them_gio, ngoai_le, ngoai_gio kèm `phut`) được nhận như xin vay `phut` sao để chơi (1 sao = 1 phút),
// giữ nguyên `loai` cũ để máy cũ còn đọc được trạng thái. Ba Mẹ đồng ý ⇒ cho vay N sao (choVay) — không còn «ngoại lệ», «trừ điểm», quỹ, cửa sổ mở.
// #258/#262 (15/11): lời xin mở app / web (cai_app / mo_web) = xin THÊM VÀO DANH SÁCH. Ba Mẹ trả lời 1 trong 3: «Tính phút» / «Không tính phút»
// (dong-y {nhom} ⇒ luật lâu dài của Con) hoặc «Bỏ qua» (trang_thai «bo_qua» — không ghi gì vào danh sách, Con xin lại được) — Hoàn tác trong
// 60 giây; «Lời xin đã bỏ qua» có «Thêm luôn». Con nhận kết quả (đã thêm vào nhóm nào / chưa thêm) — dsYcCuaCon, api-may › yeu-cau/:id.
import { boSoCon } from "./bo-so.ts";
import { tenThanThien } from "./ten-than-thien.ts";
import { newId, one, q, tx, type Q } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { thamSo } from "./cau-hinh.ts";
import { dauNgayUtc, gioDiaPhuong } from "./gio.ts";
import { khoaCon } from "./vi.ts";
import { allowlistHieuLuc, chuanMuc, datLuat, dsLuat, khoaDanhSachCon, laCongCuHeThong, gopLoiXinTrung, loiXinHienDuoc, phanLoaiTu, SQL_CO_LUAT_YC, SQL_YC_MAY_CON, huyYcMayDaGo, xongLoiXinTheoMuc } from "./luat-app.ts";
import { loaiTuNhom, nhanNhom, nhomTuLoai, type NhomDs } from "./chan-co-ban.ts";
import { ghiSuKien } from "./nhat-ky.ts";
import { kieuMuc } from "./chinh-sach.ts";
import { ghiTepChoPhep, kiemTep } from "./tep-may.ts";
import { bamBoCai, ghiBoCai, kyBoiCua, tepDaDongY } from "./bo-cai.ts";
import { caiTuTrangDuoc } from "./ban-agent.ts";
import { tenBoCai } from "./ten-bo-cai.ts";
import { taoTrangCai } from "./dong-y-mot-lan.ts";
import { choVay, trangThaiSao, VAY_TOI_DA, xemTruocVay, type MucDichVay } from "./so-sao.ts";

// #1018: mo_tep — xin mở MỘT tệp HTML trên máy (lib/tep-may.ts): «Cho mở tệp này» (dong-y) / «Không cho» (bo-qua, Hoàn tác 60 giây)
const LOAI_YC = ["vay_sao", "them_gio", "mo_web", "cai_app", "mo_tep", "ngoai_le", "ngoai_gio", "khac"] as const;
/** Lời xin vay sao (mới) + các loại cũ nay nhận như xin vay để chơi. */
const LOAI_VAY = new Set<string>(["vay_sao", "them_gio", "ngoai_le", "ngoai_gio"]);
type LoaiYc = (typeof LOAI_YC)[number];
/** Chống bấm dồn (#671): khung giây + số lời xin tối đa trong khung. */
export const BAM_DON_GIAY = 5;
export const BAM_DON_TOI_DA = 10;
export const LY_DO_NHANH = ["Để làm bài tập", "Bạn rủ chơi", "Hôm nay con ngoan", "Con làm xong việc rồi"];

type Yc = { id: string; child_id: string; device_id: string | null; loai: LoaiYc; phut: number | null; gia_tri: string | null; ly_do: string;
  trang_thai: string; het_han: Date; created_at: Date; pham_vi: string | null; muc_dich: string | null; theo_ten?: boolean | null; ten_app?: string | null;
  /** #1018: băm nội dung tệp (lời xin mo_tep) */ sha256?: string | null };

async function hetHanCu(t: Q, con: string, now: Date) {
  await t(`update requests set trang_thai = 'het_han', xu_ly_luc = $2 where child_id = $1 and trang_thai = 'cho' and het_han <= $2`, [con, now]);
  await huyYcMayDaGo(t as never, now, { con });   // #1035: trước khi gộp lời xin trùng — lời xin ẩn của máy đã gỡ không «nuốt» lời xin mới
}

export async function guiYeuCau(con: string, mayId: string | null,
  b: { loai?: unknown; phut?: unknown; soSao?: unknown; mucDich?: unknown; quaId?: unknown; giaTri?: unknown; lyDo?: unknown; phamVi?: unknown;
     /** #425: lời xin app theo tên (true) / theo định danh thật (false); không gửi ⇒ đoán theo dạng giaTri */ theoTen?: boolean;
     /** tên hiển thị app (lưới app máy báo) khi giaTri là định danh */ tenApp?: unknown;
     /** #758: khoá một lần bấm (máy tự sinh) — gửi lại cùng khoá ⇒ cùng lời xin */ khoa?: unknown;
     /** #1018: băm sha256 nội dung tệp (lời xin mo_tep) */ sha256?: unknown;
     /** #1482: người ký của tệp .exe, dịch vụ trên máy đã kiểm */ kyBoi?: unknown;
     /** #1506: tên miền trang Ba Mẹ đã cho cài app — máy chủ sắp tự đồng ý lời xin này (không báo Ba Mẹ «con xin») */ trangCai?: string },
  now = new Date()) {
  const loai = (LOAI_YC as readonly string[]).includes(String(b.loai)) ? (b.loai as LoaiYc) : null;
  if (!loai) throw new LoiNghiepVu("loai_sai", "Chọn điều con muốn xin");
  // 05/11: lời nhắn / lý do không bắt buộc (con-xin, con-bi-chan)
  const lyDo = String(b.lyDo ?? "").trim().slice(0, 100);
  const khoa = typeof b.khoa === "string" && /^[\w-]{8,64}$/.test(b.khoa) ? b.khoa : null;
  const laVay = LOAI_VAY.has(loai);
  const soSao = laVay ? Math.round(Number(b.soSao ?? b.phut)) : null;
  if (soSao !== null && !(soSao >= 1 && soSao <= VAY_TOI_DA)) throw new LoiNghiepVu("so_sao_sai", `Số sao xin vay từ 1 đến ${VAY_TOI_DA} (thường 10, 15, 30 sao)`);
  const mucDich: MucDichVay | null = laVay ? (b.mucDich === "qua" || (loai === "vay_sao" && b.quaId) ? "qua" : "choi") : null;
  // giá trị: web / app ⇒ tên miền / app chuẩn hoá · xin vay đổi quà ⇒ id quà · còn lại (lời xin cũ) ⇒ chữ tự do để hiển thị
  // app theo TÊN (#422, «Minecraft» — không .exe / .app / tên gói) giữ hoa thường như Con gõ / chọn để Ba Mẹ đọc đúng tên
  const theoTen = loai === "cai_app" ? (b.theoTen ?? laTenApp(b.giaTri)) : null;
  // #1018: tệp trên máy — URL file:/// giữ nguyên (không chuanMuc), kèm băm; sai dạng ⇒ 400 tep_sai
  const tep = loai === "mo_tep" ? kiemTep({ muc: b.giaTri, sha256: b.sha256 }) : null;
  const giaTri = tep ? tep.url : loai === "mo_web" ? chuanMuc(b.giaTri)
    : loai === "cai_app" ? (theoTen ? String(b.giaTri ?? "").trim().slice(0, 60) : chuanMuc(b.giaTri))
    : mucDich === "qua" ? String(b.quaId ?? b.giaTri ?? "").trim().slice(0, 40) || null
    : String(b.giaTri ?? "").trim().slice(0, 200) || null;
  if ((loai === "mo_web" || loai === "cai_app") && !giaTri) throw new LoiNghiepVu("thieu_gia_tri", loai === "mo_web" ? "Dán đường link website" : "Ghi tên ứng dụng");
  // #525: thành phần Windows / công cụ hệ thống (vd «Storedesktopextension») không phải app con mở — không tạo lời xin, Ba Mẹ không thấy
  if (loai === "cai_app" && laCongCuHeThong(giaTri, typeof b.tenApp === "string" ? b.tenApp : giaTri)) return { id: "", trang_thai: "bo_qua" };
  const bam = tep?.sha256 ?? (loai === "cai_app" && !theoTen ? bamBoCai(giaTri, b.sha256) : null);   // #1482: tệp .exe con tải về
  // #1506: tệp con tải về ⇒ thẻ xin ghi tên app, không ghi tên tệp
  const kyBoi = tep ? null : kyBoiCua(bam, b.kyBoi);
  const tenApp = tep ? tep.ten : bam ? tenBoCai(b.tenApp, giaTri, kyBoi) : loai === "cai_app" && typeof b.tenApp === "string" && b.tenApp.trim() ? b.tenApp.trim().slice(0, 60) : null;
  return tx(async (t) => {
    const fam = await khoaCon(t, con);
    if (mucDich === "qua" && giaTri && !(await t(`select 1 from rewards where id = $1 and family_id = $2`, [giaTri, fam])).length)
      throw new LoiNghiepVu("khong_thay", "Không thấy quà này", 404);
    await hetHanCu(t, con, now);
    const f = (await t<{ tz: string; cau_hinh: Record<string, unknown> }>(`select tz, cau_hinh from families where id = $1`, [fam]))[0];
    const c = (await t<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from children where id = $1`, [con]))[0];
    const ts = thamSo(f.cau_hinh, c.cau_hinh);
    // 25/11 (#671): không còn trần số lời xin (đang chờ / mỗi ngày). Chỉ chặn bấm dồn:
    //  • cùng loại + cùng mục (+ cùng số sao) trong vòng 5 giây, hoặc đang chờ mà là app / web ⇒ gộp vào lời xin đó (không tạo thêm);
    //  • quá BAM_DON_TOI_DA lời xin trong BAM_DON_GIAY giây ⇒ 429 bam_don.
    const gan = await t<{ id: string; loai: string; gia_tri: string | null; phut: number | null; ly_do: string; trang_thai: string; created_at: Date; sha256: string | null }>(
      `select id, loai, gia_tri, phut, ly_do, trang_thai, created_at, sha256 from requests where child_id = $1 and created_at > $2 and created_at <= $3 order by created_at desc limit 50`,
      [con, new Date(now.getTime() - BAM_DON_GIAY * 1000), now]);
    const trung = gan.find((x) => x.loai === loai && (x.gia_tri ?? null) === (giaTri ?? null) && (x.phut ?? null) === (soSao ?? null) && (giaTri || x.ly_do === lyDo) && x.trang_thai === "cho"
      && (bam === null && loai === "cai_app" || (x.sha256 ?? null) === bam));
    if (trung) return { id: trung.id, trang_thai: "cho", daCo: true, ...(laVay ? { soSao, mucDich } : {}) };
    // #758: gửi lại cùng một lần bấm (bấm đúp, mất mạng rồi tự gửi lại khi lời xin đầu đã tới) — máy gửi kèm `khoa` riêng cho mỗi lần bấm ⇒ trả lại chính
    // lời xin đó (kể cả đã được trả lời), không tạo thêm: Ba Mẹ thấy một lời xin, «cho vay» một lần, Con nhận một thông báo
    // chỉ khi cùng nội dung (loại, số sao, mục đích, quà) và chưa huỷ / hết hạn; khác ⇒ lời xin mới, không giữ khoá (chỉ lời xin đầu giữ khoá nên không đụng chỉ mục duy nhất)
    let khoaMoi = khoa;
    if (khoa) {
      const cu = (await t<{ id: string; trang_thai: string; loai: string; phut: number | null; muc_dich: string | null; gia_tri: string | null; sha256: string | null }>(
        `select id, trang_thai, loai, phut, muc_dich, gia_tri, sha256 from requests where child_id = $1 and khoa_gui = $2 limit 1`, [con, khoa]))[0];
      if (cu) {
        if (cu.loai === loai && (cu.phut ?? null) === (soSao ?? null) && (cu.muc_dich ?? null) === (mucDich ?? null) && (cu.gia_tri ?? null) === (giaTri ?? null)
          && (cu.sha256 ?? null) === bam
          && cu.trang_thai !== "huy" && cu.trang_thai !== "het_han") return { id: cu.id, trang_thai: cu.trang_thai, daCo: true, ...(laVay ? { soSao, mucDich } : {}) };
        khoaMoi = null;
      }
    }
    // #1506: máy gửi lại lời xin của đúng tệp đã được đồng ý (mất mạng lúc nhận trả lời, hai lượt gửi chồng nhau) ⇒ trả lại kết quả đó, Ba Mẹ không bị hỏi lần nữa
    const daDongY = bam && loai === "cai_app" ? await tepDaDongY(t, fam, con, bam) : null;
    if (daDongY !== null) return { id: daDongY, trang_thai: "dong_y", daCo: true };
    if (loai === "cai_app" || loai === "mo_web") {
      const cho = (await t<{ id: string }>(`select id from requests where child_id = $1 and loai = $2 and trang_thai = 'cho' and het_han > $4 and gia_tri is not distinct from $3
        and ($5::text is null or sha256 = $5) limit 1`, [con, loai, giaTri, now, bam]))[0];
      if (cho) return { id: cho.id, trang_thai: "cho", daCo: true };
      // #1482: cùng tên mà là tệp khác ⇒ huỷ lời xin cũ, Ba Mẹ chỉ duyệt đúng tệp con vừa mở
      if (bam) await t(`update requests set trang_thai = 'huy', xu_ly_luc = $3 where child_id = $1 and loai = 'cai_app' and gia_tri = $2 and trang_thai = 'cho'`, [con, giaTri, now]);
    }
    if (tep) {   // #1018: cùng tệp + cùng băm đang chờ ⇒ lời xin cũ (tệp đã đổi nội dung ⇒ lời xin mới)
      const cho = (await t<{ id: string }>(`select id from requests where child_id = $1 and loai = 'mo_tep' and trang_thai = 'cho' and het_han > $4 and gia_tri = $2 and sha256 = $3 limit 1`,
        [con, tep.url, tep.sha256, now]))[0];
      if (cho) return { id: cho.id, trang_thai: "cho", daCo: true };
      // bản cũ của cùng tệp (băm khác) còn chờ ⇒ huỷ: Ba Mẹ chỉ thấy / duyệt bản mới nhất (duyệt bản cũ sau sẽ đè băm mới)
      await t(`update requests set trang_thai = 'huy', xu_ly_luc = $3 where child_id = $1 and loai = 'mo_tep' and gia_tri = $2 and trang_thai = 'cho'`, [con, tep.url, now]);
    }
    if (gan.length >= BAM_DON_TOI_DA) throw new LoiNghiepVu("bam_don", "Con bấm nhanh quá, đợi vài giây rồi gửi lại nhé", 429);
    const gio = loai === "mo_web" || loai === "cai_app" || loai === "mo_tep" ? ts.yc_het_ngay_cai * 24 : ts.yc_het_gio_them;
    const id = newId();
    // phut = số sao xin vay (1 sao = 1 phút) — cột cũ giữ để máy cũ đọc «xin thêm 20 phút»
    await t(`insert into requests(id, child_id, device_id, loai, phut, gia_tri, ly_do, het_han, created_at, muc_dich, theo_ten, ten_app, khoa_gui, sha256, ky_boi, trang_cai)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [id, con, mayId, loai, soSao, giaTri, lyDo, new Date(now.getTime() + gio * 3600_000), now, mucDich, loai === "cai_app" ? theoTen : null,
        tenApp, khoaMoi, bam, kyBoi, b.trangCai ?? null]);
    // lời xin tệp: nhật ký / thông báo đọc TÊN tệp (gia_tri), URL đầy đủ ở `url`
    if (!b.trangCai) await ghiSuKien(fam, "gui_yeu_cau", { yc: id, loai, phut: soSao, gia_tri: tep ? tep.ten : (bam && tenApp) || giaTri, ...(tep ? { url: tep.url } : {}),
      ...(laVay ? { vay: true, so_sao: soSao, muc_dich: mucDich } : {}) }, { con, may: mayId }, t);
    return { id, trang_thai: "cho", ...(laVay ? { soSao, mucDich } : {}) };
  });
}

export async function huyYeuCau(con: string, id: string) {
  const r = await q(`update requests set trang_thai = 'huy', xu_ly_luc = now() where id = $1 and child_id = $2 and trang_thai = 'cho' returning id`, [id, con]);
  if (!r.length) throw new LoiNghiepVu("da_xu_ly", "Yêu cầu này đã được xử lý", 409);
}

async function layYc(t: Q, fam: string, id: string, now: Date) {
  const r = (await t<Yc & { ten_con: string }>(
    `select r.*, c.ten as ten_con from requests r join children c on c.id = r.child_id where r.id = $1 and c.family_id = $2 for update of r`, [id, fam]))[0];
  if (!r) throw new LoiNghiepVu("khong_thay", "Không thấy yêu cầu", 404);
  if (r.trang_thai === "cho" && new Date(r.het_han) <= now) {
    await t(`update requests set trang_thai = 'het_han', xu_ly_luc = $2 where id = $1`, [id, now]);
    throw new LoiNghiepVu("het_han", "Yêu cầu đã hết hạn", 409);
  }
  if (r.trang_thai !== "cho") throw new LoiNghiepVu("da_xu_ly", "Yêu cầu này đã được xử lý (có thể người khác trong nhà đã trả lời)", 409);
  return r;
}

/** Xem trước khi đồng ý (them-y1r1eidm): lời xin vay ⇒ đang có / sẽ nợ / dải nhắc «đã nợ quá 1.000 sao». Lời xin khác ⇒ không có gì để nhắc.
 *  `mucCanhBao` / `soTuan` / `soThang` (cũ — ngoại lệ đã bỏ) giữ cho app cũ: «manh» khi đang nợ > 1.000. */
export async function xemTruocDongY(fam: string, id: string, soSao?: unknown) {
  const r = await one<{ child_id: string; loai: string; phut: number | null }>(
    `select r.child_id, r.loai, r.phut from requests r join children c on c.id = r.child_id where r.id = $1 and c.family_id = $2`, [id, fam]);
  if (!r) throw new LoiNghiepVu("khong_thay", "Không thấy yêu cầu", 404);
  if (!LOAI_VAY.has(r.loai)) return { mucCanhBao: "khong" as const, soTuan: 0, soThang: 0, cau: null };
  const x = await xemTruocVay(fam, r.child_id, soSao ?? r.phut ?? undefined);
  return { ...x, mucCanhBao: x.nhacNo ? "manh" as const : "khong" as const, soTuan: 0, soThang: 0 };
}

/** `nhom` (#262, lời xin app / web): tinh_phut | khong_tinh_phut — thêm vào danh sách lâu dài; giá trị khác (game, video_ngan… cũ) = nhóm giải trí
 *  cũ đi cùng `phanLoai`. `loiNhan`: lời Ba Mẹ nhắn Con («Chơi xong nhớ làm bài nha con!») — Con thấy cùng kết quả. */
export type DongY = { truDiem?: boolean; phut?: number; soSao?: number; phanLoai?: "hoc" | "giai_tri"; nhom?: string; phamVi?: "lan_nay" | "hom_nay" | "vinh_vien";
  loiNhan?: unknown;
  /** #1506: lời xin trang web — «Cho cài app từ trang này»: một bộ cài ký số con tải từ trang này không phải xin nữa (lib/dong-y-mot-lan.ts) */ choCaiApp?: unknown };

/** Ba Mẹ đồng ý. Lời xin vay (và lời xin thêm giờ / ngoại lệ cũ) ⇒ cho vay `soSao` (mặc định số Con xin) sao; web/app: phân loại + phạm vi.
 *  Người đầu tiên xử lý quyết. → `{ngoaiLe: false, grantId?, vay?}` — `grantId` = id khoản vay (Hoàn tác: POST them-gio/:id/hoan-tac hoặc vay/:id/hoan-tac). */
export async function dongY(fam: string, id: string, nguoi: string | null, o: DongY = {}, now = new Date()) {
  return tx(async (t) => {
    const r = await layYc(t, fam, id, now);
    await khoaCon(t, r.child_id);
    const f = (await t<{ tz: string; cau_hinh: Record<string, unknown> }>(`select tz, cau_hinh from families where id = $1`, [fam]))[0];
    const ngay = gioDiaPhuong(now, f.tz).ngay;
    let grantId: string | null = null;
    let vay: Awaited<ReturnType<typeof choVay>> | null = null;
    let nhomThem: NhomDs | null = null;
    let moTam: { den: Date; phut: number } | null = null;
    let phanLoaiCu: string | null = null;
    let tepCho: { url: string; ten: string | null } | null = null, trangCai = false;
    if (LOAI_VAY.has(r.loai)) {
      const n = Math.round(Number(o.soSao ?? o.phut ?? r.phut));
      const mucDich: MucDichVay = r.muc_dich === "qua" ? "qua" : "choi";
      vay = await choVay(fam, r.child_id, n, nguoi, { mucDich, yeuCau: r.id, quaId: mucDich === "qua" ? r.gia_tri : null }, t, now);
      grantId = vay.id;
      await t(`update requests set phut = $2 where id = $1`, [r.id, vay.soSao]);
    } else if (r.loai === "mo_web" || r.loai === "cai_app") {
      await khoaDanhSachCon(t, fam, r.child_id);   // #948: chạy lần lượt với «Thêm» / đổi nhóm / bỏ của danh sách Con này
      // app theo tên (#422) không mở tạm được (chưa có định danh) ⇒ đường cũ «Lần này» / «Hôm nay» cũng thêm vào danh sách theo nhóm tương ứng
      const nhomDs = nhanNhom(o.nhom === "tinh_phut" || o.nhom === "khong_tinh_phut" ? o.nhom
        : laAppTheoTen(r) ? (o.phanLoai === "hoc" ? "khong_tinh_phut" : "tinh_phut") : null);
      if (nhomDs) {
        // #262: thêm vào danh sách lâu dài, đúng nhóm Ba Mẹ chọn
        nhomThem = nhomDs;
        await themMucDanhSach(t, fam, r, nhomDs);
        if (o.choCaiApp === true && r.loai === "mo_web") { await taoTrangCai(t, r, now); trangCai = true; }
      } else {
        const loai = o.phanLoai === "hoc" ? "hoc" : "giai_tri";
        const phamVi = o.phamVi ?? "vinh_vien";
        // «Lần này»: mở đúng số phút Ba Mẹ cho (thiết kế 14/11 «Cho 30 phút YouTube») — không gửi phút ⇒ 1 giờ như trước
        const phutLan = Math.round(Number(o.phut));
        if (phamVi === "lan_nay" && o.phut !== undefined && !(phutLan >= 5 && phutLan <= 240)) throw new LoiNghiepVu("phut_sai", "Chọn thời lượng");
        const het = phamVi === "vinh_vien" ? null : phamVi === "hom_nay" ? dauNgayUtc(ngay, f.tz)
          : new Date(now.getTime() + (o.phut !== undefined ? phutLan * 60_000 : 3600_000));
        const hetThat = phamVi === "hom_nay" ? new Date(het!.getTime() + 86_400_000) : het;
        await datLuat(fam, { con: r.child_id, muc: r.gia_tri, ten: r.gia_tri, loai, nhom: o.nhom, het: hetThat }, t);
        await ghiBoCai(t, fam, r);
        // đường cũ: vĩnh viễn = đã thêm vào danh sách; «Lần này» / «Hôm nay» = chỉ MỞ TẠM tới `hetThat` — không báo «đã thêm vào danh sách»
        if (hetThat) moTam = { den: hetThat, phut: Math.round((hetThat.getTime() - now.getTime()) / 60_000) };
        else nhomThem = nhomTuLoai(loai);
        phanLoaiCu = loai;
      }
    } else if (r.loai === "mo_tep") {
      // #1018 «Cho mở tệp này»: đúng tệp (URL + băm) — không tính phút, không trừ sao
      tepCho = await ghiTepChoPhep(t, r, now);
    }
    const loiNhan = sachLoiNhan(o.loiNhan);
    const phanLoaiGhi = nhomThem ? loaiTuNhom(nhomThem) : phanLoaiCu ?? o.phanLoai ?? null;
    await t(`update requests set trang_thai = 'dong_y', nguoi_duyet = $2, xu_ly_luc = $3, tru_diem = null, ngoai_le = false, pham_vi = coalesce($4, pham_vi), phan_loai = $5,
             tu_dong = $6, loi_nhan = $7 where id = $1`, [r.id, nguoi, now, (nhomThem || moTam) && !o.phamVi ? "vinh_vien" : o.phamVi ?? null, phanLoaiGhi, nguoi === null, loiNhan]);
    if (r.loai === "mo_web" || r.loai === "cai_app")   // #962: lời xin trùng app (đã gộp một dòng ở Chờ duyệt) cùng xong — kể cả khi tên Con gõ khác tên máy báo
      await xongLoiXinTheoMuc(t, fam, r.child_id, { muc: r.gia_tri, ten: r.ten_app ?? r.gia_tri }, { trangThai: "dong_y", loai: phanLoaiGhi, het: moTam?.den ?? null, nguoi, boQua: r.id }, now);
    await ghiSuKien(fam, "dong_y_yeu_cau", { loai: r.loai, ...(vay ? { vay: true, so_sao: vay.soSao } : {}),
      ...(nhomThem ? { gia_tri: tenHien(r), nhom: nhomThem, ...(trangCai ? { cho_cai_app: true } : {}), ten_nguoi: await tenNguoi(t, nguoi), ...(loiNhan ? { loi_nhan: loiNhan } : {}) } : {}),
      ...(moTam ? { gia_tri: r.gia_tri, mo_tam: true, phut: moTam.phut, den: moTam.den.toISOString(), ten_nguoi: await tenNguoi(t, nguoi) } : {}),
      ...(tepCho ? { gia_tri: tepCho.ten ?? tepCho.url, url: tepCho.url, tep: true, yeu_cau: r.id, ten_nguoi: await tenNguoi(t, nguoi) } : {}) }, { con: r.child_id, nguoi }, t);
    return { ngoaiLe: false, ...(grantId ? { grantId } : {}), ...(vay ? { vay } : {}), ...(nhomThem ? { nhom: nhomThem, muc: r.gia_tri } : {}), ...(trangCai ? { trangCai: r.id } : {}),
      ...(moTam ? { moTam: { den: moTam.den.toISOString(), phut: moTam.phut }, muc: r.gia_tri } : {}), ...(tepCho ? { tep: tepCho, muc: tepCho.url } : {}) };
  });
}

/** Lời xin app theo tên? Lời xin mới ghi rõ (theo_ten); lời xin cũ (null) ⇒ đoán theo dạng gia_tri. */
const laAppTheoTen = (r: { loai: string; gia_tri: string | null; theo_ten?: boolean | null }) =>
  r.loai === "cai_app" && (r.theo_ten ?? laTenApp(r.gia_tri));
/** Tên app trần (#422 «Minecraft» — không .exe / .app / tên gói, không phải đường link): lời xin cai_app giữ TÊN, Ba Mẹ đồng ý ⇒ thêm app theo tên. */
const laTenApp = (v: unknown) => { const t = String(v ?? "").trim(); return !!t && !/[/:]/.test(t) && kieuMuc(chuanMuc(t)) !== "app"; };

/** Tên trong thông báo / nhật ký: tệp con tải về ⇒ tên app; còn lại ⇒ mục như trước. */
const tenHien = (r: { loai: string; gia_tri: string | null; sha256?: string | null; ten_app?: string | null }) => (r.loai === "cai_app" && r.sha256 && r.ten_app) || r.gia_tri;
const sachLoiNhan = (v: unknown) => String(v ?? "").trim().slice(0, 120) || null;
const tenNguoi = async (t: Q, id: string | null) => (id ? (await t<{ ten: string }>(`select ten from parents where id = $1`, [id]))[0]?.ten ?? null : null);

/** Lời xin app / web ⇒ luật LÂU DÀI của Con, nhóm `nhom`. Tên hiển thị: trang web = tên miền; app = tên thật máy báo (app_may) nếu có. */
async function themMucDanhSach(t: Q, fam: string, r: { child_id: string; loai: string; gia_tri: string | null; theo_ten?: boolean | null; ten_app?: string | null; sha256?: string | null },
  nhom: NhomDs) {
  if (!r.gia_tri) throw new LoiNghiepVu("thieu_gia_tri", "Lời xin không có tên app / trang web", 409);
  const cd = await import("./che-do-chan.ts");      // nạp lúc chạy — che-do-chan.ts đã import file này
  if (laAppTheoTen(r)) {
    // #422: app theo tên ⇒ khớp app thật máy của Con đã báo, chưa thấy thì chờ khớp (app_theo_ten) — như Ba Mẹ «Thêm app khác»
    await cd.datAppChoPhep(fam, r.child_id, [{ ten: r.gia_tri, nhom }], undefined, t, false);
    return;
  }
  const ten = r.loai === "cai_app"
    ? (await t<{ ten: string }>(`select a.ten from app_may a join devices d on d.id = a.device_id where d.family_id = $1 and lower(a.muc) = $2
         order by a.thay_luc desc limit 1`, [fam, r.gia_tri.toLowerCase()]))[0]?.ten ?? r.ten_app ?? r.gia_tri
    : r.gia_tri;
  await datLuat(fam, { con: r.child_id, muc: r.gia_tri, ten, loai: loaiTuNhom(nhom), nhom: nhom === "tinh_phut" ? "khac" : undefined }, t);
  await ghiBoCai(t, fam, r);   // #1482
}

/** «Bỏ qua» (#258, thiết kế bm2-yeu-cau-web / them-hppe9qh6): chỉ lời xin app / web — không ghi gì vào danh sách, không chặn thêm, Con được báo
 *  «Ba Mẹ chưa thêm … lúc này» và xin lại được. Hoàn tác trong BO_QUA_HOAN_TAC_GIAY (POST yeu-cau/:id/hoan-tac). → { ok, hoanTacDen }. */
const BO_QUA_HOAN_TAC_GIAY = 60;
export async function boQuaYc(fam: string, id: string, nguoi: string, b: { loiNhan?: unknown } = {}, now = new Date()) {
  return tx(async (t) => {
    const r = await layYc(t, fam, id, now);
    if (r.loai !== "mo_web" && r.loai !== "cai_app" && r.loai !== "mo_tep") throw new LoiNghiepVu("khong_bo_qua", "Chỉ bỏ qua được lời xin mở app / trang web / tệp", 409);
    const loiNhan = sachLoiNhan(b.loiNhan);
    await t(`update requests set trang_thai = 'bo_qua', nguoi_duyet = $2, xu_ly_luc = $3, loi_nhan = $4 where id = $1`, [r.id, nguoi, now, loiNhan]);
    // #962: Con xin cùng app nhiều lần (Cần trả lời gộp một dòng) ⇒ bỏ qua cả các lời xin trùng đang chờ
    if (r.loai !== "mo_tep") await xongLoiXinTheoMuc(t, fam, r.child_id, { muc: r.gia_tri, ten: r.ten_app }, { trangThai: "bo_qua", nguoi, boQua: r.id }, now);
    await ghiSuKien(fam, "bo_qua_yeu_cau", { yeu_cau: r.id, loai: r.loai, gia_tri: r.loai === "mo_tep" ? r.ten_app ?? r.gia_tri : r.gia_tri, ten_nguoi: await tenNguoi(t, nguoi), ...(loiNhan ? { loi_nhan: loiNhan } : {}) },
      { con: r.child_id, nguoi }, t);
    return { ok: true, trangThai: "bo_qua" as const, hoanTacDen: new Date(now.getTime() + BO_QUA_HOAN_TAC_GIAY * 1000).toISOString() };
  });
}

/** «Thêm luôn» (màn «Lời xin đã bỏ qua» — them-1g0mpf21): Ba Mẹ cho ngay một lời xin đã bỏ qua (hoặc đã «Không cho» kiểu cũ), khỏi chờ Con xin lại.
 *  Lời xin còn chờ ⇒ như đồng ý. Không cần lời xin còn hạn. → { ok, nhom, muc }. */
export async function themLuonYc(fam: string, id: string, nguoi: string, b: { nhom?: unknown; loiNhan?: unknown; choCaiApp?: unknown }, now = new Date()): Promise<{ ok: boolean; trangCai?: string; nhom?: NhomDs; muc?: string | null; ngoaiLe: boolean }> {
  const nhom = nhanNhom(b.nhom ?? "tinh_phut");
  if (!nhom) throw new LoiNghiepVu("nhom_sai", "Chọn «Trừ sao» hoặc «Không trừ sao»");
  const cho = await one<{ trang_thai: string; het_han: Date }>(`select r.trang_thai, r.het_han from requests r join children c on c.id = r.child_id where r.id = $1 and c.family_id = $2`, [id, fam]);
  if (!cho) throw new LoiNghiepVu("khong_thay", "Không thấy yêu cầu", 404);
  // còn chờ và chưa hết hạn ⇒ như đồng ý; hết hạn (dù trang_thai còn «cho») ⇒ thêm luôn như lời xin đã bỏ qua
  if (cho.trang_thai === "cho" && new Date(cho.het_han) > now) return { ok: true, ...(await dongY(fam, id, nguoi, { nhom, loiNhan: b.loiNhan, choCaiApp: b.choCaiApp }, now)) };
  return tx(async (t) => {
    const r = (await t<Yc>(`select r.* from requests r join children c on c.id = r.child_id where r.id = $1 and c.family_id = $2 for update of r`, [id, fam]))[0];
    if (!r) throw new LoiNghiepVu("khong_thay", "Không thấy yêu cầu", 404);
    if ((r.loai !== "mo_web" && r.loai !== "cai_app") || !["bo_qua", "tu_choi", "het_han", "cho"].includes(r.trang_thai))
      throw new LoiNghiepVu("da_xu_ly", "Lời xin này đã được xử lý", 409);
    await khoaCon(t, r.child_id);
    await themMucDanhSach(t, fam, r, nhom);
    const trangCai = b.choCaiApp === true && r.loai === "mo_web";
    if (trangCai) await taoTrangCai(t, r, now);
    const loiNhan = sachLoiNhan(b.loiNhan);
    await t(`update requests set trang_thai = 'dong_y', nguoi_duyet = $2, xu_ly_luc = $3, pham_vi = 'vinh_vien', phan_loai = $4, loi_nhan = coalesce($5, loi_nhan),
             ly_do_tu_choi = null where id = $1`, [r.id, nguoi, now, loaiTuNhom(nhom), loiNhan]);
    await xongLoiXinTheoMuc(t, fam, r.child_id, { muc: r.gia_tri, ten: r.ten_app ?? r.gia_tri }, { trangThai: "dong_y", loai: loaiTuNhom(nhom), nguoi, boQua: r.id }, now);   // #962
    await ghiSuKien(fam, "dong_y_yeu_cau", { loai: r.loai, gia_tri: tenHien(r), nhom, them_luon: true, ...(trangCai ? { cho_cai_app: true } : {}), ten_nguoi: await tenNguoi(t, nguoi), ...(loiNhan ? { loi_nhan: loiNhan } : {}) },
      { con: r.child_id, nguoi }, t);
    return { ok: true, ngoaiLe: false, nhom, muc: r.gia_tri, ...(trangCai ? { trangCai: r.id } : {}) };
  });
}

/** «Lời xin đã bỏ qua» (thay màn «Luôn chặn») — 30 ngày, mỗi (Con, mục) một dòng mới nhất; bỏ dòng đã có trong danh sách hoặc Con đã xin lại
 *  (đang chờ / đã thêm). `con` bỏ trống = cả nhà. */
export async function dsBoQua(fam: string, con: string | null, now = new Date()) {
  const r = await q<{ id: string; child_id: string; ten_con: string; loai: string; gia_tri: string; ten_app: string | null; ly_do: string; luc: Date; ten_nguoi: string | null; device: string | null; nen_tang: string | null; ban_may: string | null }>(
    `select distinct on (r.child_id, r.gia_tri) r.id, r.child_id, c.ten as ten_con, r.loai, r.gia_tri, r.ten_app, r.ly_do, coalesce(r.xu_ly_luc, r.created_at) as luc,
            p.ten as ten_nguoi, d.name as device, d.platform as nen_tang, d.status->>'version' as ban_may
       from requests r join children c on c.id = r.child_id left join parents p on p.id = r.nguoi_duyet left join devices d on d.id = r.device_id
      where c.family_id = $1 and ($2::text is null or r.child_id = $2) and r.loai in ('mo_web', 'cai_app') and r.gia_tri is not null
        and r.trang_thai in ('bo_qua', 'tu_choi') and coalesce(r.xu_ly_luc, r.created_at) > $3::timestamptz - interval '30 days'
        and not exists (select 1 from requests x where x.child_id = r.child_id and x.gia_tri = r.gia_tri and x.loai = r.loai
                         and x.created_at > r.created_at and (x.trang_thai in ('dong_y', 'da_thuc_thi') or (x.trang_thai = 'cho' and x.het_han > $3 and ${SQL_YC_MAY_CON("x")})))
      order by r.child_id, r.gia_tri, r.created_at desc`, [fam, con, now]);
  const luat = r.length ? await dsLuat(fam) : [];          // phân loại trong bộ nhớ — một lần đọc luật cho cả danh sách
  const allow = allowlistHieuLuc();
  const ds = [];
  for (const x of r) {
    const pl = phanLoaiTu(luat, x.child_id, x.gia_tri, allow);
    if (pl === "hoc" || pl === "giai_tri" || pl === "he_thong") continue;     // đã vào danh sách bằng đường khác
    ds.push({ id: x.id, con: x.child_id, tenCon: x.ten_con, loai: x.loai, kieu: x.loai === "mo_web" ? "web" : "app", muc: x.gia_tri, ten: (x.loai === "cai_app" ? tenThanThien(x.gia_tri) : undefined) ?? x.ten_app ?? x.gia_tri,
      lyDo: x.ly_do || null, luc: new Date(x.luc).toISOString(), nguoiBoQua: x.ten_nguoi, may: x.device, caiAppDuoc: x.loai === "mo_web" && caiTuTrangDuoc(x.nen_tang, x.ban_may) });
  }
  return { ds: ds.sort((a, b) => b.luc.localeCompare(a.luc)) };
}

export async function tuChoiYc(fam: string, id: string, nguoi: string, lyDo: string, now = new Date()) {
  const ly = String(lyDo ?? "").trim().slice(0, 120);
  if (!ly) throw new LoiNghiepVu("thieu_ly_do", "Chọn hoặc ghi lý do để Con hiểu");
  return tx(async (t) => {
    const r = await layYc(t, fam, id, now);
    await t(`update requests set trang_thai = 'tu_choi', nguoi_duyet = $2, xu_ly_luc = $4, ly_do_tu_choi = $3 where id = $1`, [r.id, nguoi, ly, now]);
    if (r.loai === "cai_app" || r.loai === "mo_web")   // #962: lời xin trùng app đang chờ cùng nhận câu trả lời
      await xongLoiXinTheoMuc(t, fam, r.child_id, { muc: r.gia_tri, ten: r.ten_app }, { trangThai: "tu_choi", nguoi, lyDo: ly, boQua: r.id }, now);
    await ghiSuKien(fam, "tu_choi_yeu_cau", { loai: r.loai, ly_do: ly }, { con: r.child_id, nguoi }, t);
  });
}

/** «Hoàn tác, xem lại lời xin» (them-hppe9qh6): Ba Mẹ vừa «Bỏ qua» (#258 — trong 60 giây) hoặc «Không cho» kiểu cũ (trong 10 phút) ⇒ đưa lời
 *  xin về «chờ» để trả lời lại. Lời xin đã hết hạn / người khác đã trả lời lại / quá hạn hoàn tác ⇒ 409. POST yeu-cau/:id/hoan-tac (= mo-lai). */
const MO_LAI_PHUT = 10;
export async function moLaiYc(fam: string, id: string, nguoi: string, now = new Date()) {
  return tx(async (t) => {
    const r = (await t<Yc & { xu_ly_luc: Date | null }>(
      `select r.* from requests r join children c on c.id = r.child_id where r.id = $1 and c.family_id = $2 for update of r`, [id, fam]))[0];
    if (!r) throw new LoiNghiepVu("khong_thay", "Không thấy yêu cầu", 404);
    const han = r.trang_thai === "bo_qua" ? BO_QUA_HOAN_TAC_GIAY * 1000 : MO_LAI_PHUT * 60_000;
    if ((r.trang_thai !== "tu_choi" && r.trang_thai !== "bo_qua") || !r.xu_ly_luc || now.getTime() - new Date(r.xu_ly_luc).getTime() > han)
      throw new LoiNghiepVu("khong_mo_lai", "Lời xin này không hoàn tác được nữa", 409);
    if (new Date(r.het_han) <= now) throw new LoiNghiepVu("het_han", "Yêu cầu đã hết hạn", 409);
    // #1018: Con đã xin bản mới hơn của cùng tệp ⇒ không mở lại bản cũ (duyệt bản cũ sẽ đè băm mới)
    if (r.loai === "mo_tep" && (await t(`select 1 from requests where child_id = $1 and loai = 'mo_tep' and gia_tri = $2 and id <> $3 and created_at > $4
                                         and trang_thai in ('cho', 'dong_y') limit 1`, [r.child_id, r.gia_tri, r.id, r.created_at])).length)
      throw new LoiNghiepVu("khong_mo_lai", "Con đã xin lại bản mới hơn của tệp này", 409);
    await t(`update requests set trang_thai = 'cho', nguoi_duyet = null, xu_ly_luc = null, ly_do_tu_choi = null, loi_nhan = null where id = $1`, [r.id]);
    // #962: lời xin trùng app đã đóng cùng lượt (cùng Con, trạng thái, lúc xử lý, người) ⇒ mở lại cùng
    await t(`update requests set trang_thai = 'cho', nguoi_duyet = null, xu_ly_luc = null, ly_do_tu_choi = null, loi_nhan = null
              where child_id = $1 and id <> $2 and loai in ('cai_app', 'mo_web') and trang_thai = $3 and xu_ly_luc = $4 and nguoi_duyet is not distinct from $5 and het_han > $6`,
      [r.child_id, r.id, r.trang_thai, r.xu_ly_luc, (r as { nguoi_duyet?: string | null }).nguoi_duyet ?? null, now]);
    // Hoàn tác «Bỏ qua»: thu hồi sự kiện bo_qua (tin khay «chưa thêm» của Con, nhật ký, thông báo) — Con không thấy gì
    if (r.trang_thai === "bo_qua") await t(`delete from events where family_id = $1 and child_id = $2 and loai = 'bo_qua_yeu_cau' and chi_tiet->>'yeu_cau' = $3`, [fam, r.child_id, r.id]);
    await ghiSuKien(fam, "mo_lai_yeu_cau", { loai: r.loai, tu: r.trang_thai }, { con: r.child_id, nguoi }, t);
    return { ok: true };
  });
}

/** Quy tắc tự động (FR-05.03 «tự đồng ý thêm 15 phút nếu đủ điểm») — BỎ từ 15/11: sao chính là phút (Con đủ sao thì đã chơi được), lời xin nay là
 *  xin VAY và chỉ Ba Mẹ quyết. Giữ hàm (chỗ gọi cũ) — luôn false. */
export async function apQuyTacTuDong(_fam: string, _id: string, _now = new Date()) {
  return false;
}

/** Đánh dấu hết hạn lời xin của MỌI nhà (cron qua-han) hoặc của một nhà (`fam`). */
export const hetHanLoiXin = async (now = new Date(), fam?: string) =>
  (await q(`update requests set trang_thai = 'het_han', xu_ly_luc = $1 where trang_thai = 'cho' and het_han <= $1
            ${fam ? "and child_id in (select id from children where family_id = $2)" : ""} returning id`, fam ? [now, fam] : [now])).length
  + await huyYcMayDaGo(q as never, now, fam ? { fam } : {});   // #1035: + lời xin của máy đã gỡ

/** Hộp thư «Chờ duyệt» (yêu cầu), gom theo Con. `ghi: false` (đường đọc như GET gia-dinh, #561): không ghi DB — lời xin quá hạn chỉ bị lọc khỏi
 *  danh sách, việc đánh dấu `het_han` để cron qua-han làm. */
export async function dsChoYc(fam: string, now = new Date(), o: { ghi?: boolean } = {}) {
  if (o.ghi !== false) await hetHanLoiXin(now, fam);
  return q<Yc & { ten_con: string; co_luat: boolean; nen_tang: string | null; ban_may?: string | null; cai_app_duoc?: boolean }>(`select r.*, c.ten as ten_con, d.platform as nen_tang, d.status->>'version' as ban_may, ${SQL_CO_LUAT_YC("r")} as co_luat from requests r join children c on c.id = r.child_id left join devices d on d.id = r.device_id
                                     where c.family_id = $1 and r.trang_thai = 'cho' and r.het_han > $2 and ${SQL_YC_MAY_CON("r")} order by r.created_at`, [fam, now])
    .then((ds) => gopLoiXinTrung(ds.filter(loiXinHienDuoc).map(({ ban_may, ...x }) => ({ ...x, cai_app_duoc: x.loai === "mo_web" && caiTuTrangDuoc(x.nen_tang, ban_may) }))));   // #525: lời xin cũ của thành phần Windows · #962: trùng app ⇒ một dòng (`so_lan`); trả lời nó đóng cả nhóm
}

/** Lời xin của Con (màn Con) — kèm KẾT QUẢ cho lời xin app / web (#258): `ketQua` cho | da_them | chua_them | het_han | huy · `nhom`
 *  (tinh_phut | khong_tinh_phut khi đã thêm) · `tenNguoiDuyet` («Mẹ Lan») · `loiNhan` (lời Ba Mẹ nhắn). */
export async function dsYcCuaCon(con: string) {
  const r = await q<Yc & { ly_do_tu_choi: string | null; loi_nhan: string | null; phan_loai: string | null; xu_ly_luc: Date | null; ten_nguoi: string | null }>(
    `select r.*, p.ten as ten_nguoi from requests r left join parents p on p.id = r.nguoi_duyet where r.child_id = $1 order by r.created_at desc limit 30`, [con]);
  return r.map(({ ten_nguoi, ...x }) => ({ ...x, ...ketQuaYc(x), tenNguoiDuyet: ten_nguoi }));
}

/** Kết quả lời xin app / web cho Con / agent: cho | da_them | mo_tam (đường cũ «Lần này» / «Hôm nay» — chỉ mở tạm, không vào danh sách) |
 *  chua_them | het_han | huy (lời xin khác ⇒ null). «Bỏ qua» trong 60 giây đầu (Ba Mẹ còn Hoàn tác được) vẫn là «cho» với Con. */
export function ketQuaYc(r: { loai: string; trang_thai: string; phan_loai?: string | null; loi_nhan?: string | null; pham_vi?: string | null; xu_ly_luc?: Date | string | null },
  now = new Date()) {
  if (r.loai !== "mo_web" && r.loai !== "cai_app" && r.loai !== "mo_tep") return { ketQua: null, nhom: null, loiNhan: r.loi_nhan ?? null };
  const boQuaMoi = r.trang_thai === "bo_qua" && !!r.xu_ly_luc && now.getTime() - new Date(r.xu_ly_luc).getTime() < BO_QUA_HOAN_TAC_GIAY * 1000;
  const ketQua = r.trang_thai === "dong_y" || r.trang_thai === "da_thuc_thi" ? (r.pham_vi === "lan_nay" || r.pham_vi === "hom_nay" ? "mo_tam" : "da_them")
    : boQuaMoi ? "cho" : r.trang_thai === "bo_qua" || r.trang_thai === "tu_choi" ? "chua_them"
    : r.trang_thai === "cho" ? "cho" : r.trang_thai === "huy" ? "huy" : "het_han";
  // #1018 tệp: «da_them» = Ba Mẹ đã cho mở tệp (không có nhóm Tính phút / Không tính phút)
  return { ketQua, nhom: ketQua === "da_them" && r.loai !== "mo_tep" ? nhomTuLoai(r.phan_loai ?? "giai_tri") : null, loiNhan: ketQua === "cho" ? null : r.loi_nhan ?? null };
}

/** Chi tiết một yêu cầu cho màn xử lý: yêu cầu + tên Con + sổ sao (số dư âm được, nợ, phút còn chơi) + xem trước bảng cho vay.
 *  Trường cũ giữ cho app cũ: soDu (sao tiêu được) · phutDoiDuoc (= phút còn chơi, 1 sao = 1 phút) · giaPhut 1 · ngoaiLeTheoNguoi [] (ngoại lệ đã bỏ). */
export async function chiTietYc(fam: string, id: string, now = new Date()) {
  const r = await one<Yc & { ten_con: string; ly_do_tu_choi: string | null; nguoi_duyet: string | null }>(
    `select r.*, c.ten as ten_con from requests r join children c on c.id = r.child_id where r.id = $1 and c.family_id = $2`, [id, fam]);
  if (!r) throw new LoiNghiepVu("khong_thay", "Không thấy yêu cầu", 404);
  const st = await trangThaiSao(r.child_id);
  const laVay = LOAI_VAY.has(r.loai);
  const xt = laVay ? await xemTruocDongY(fam, id) : { mucCanhBao: "khong" as const, soTuan: 0, soThang: 0, cau: null };
  const qua = laVay && r.muc_dich === "qua" && r.gia_tri ? await one<{ id: string; ten: string; diem: number }>(`select id, ten, diem from rewards where id = $1`, [r.gia_tri]) : null;
  return { ...r, laVay, soSao: laVay ? r.phut : null, mucDich: r.muc_dich, qua: qua ?? null,
    soDu: st.phutCon, sao: st.sao, no: st.no, phutCon: st.phutCon, hetSao: st.hetSao, canhBaoNo: st.canhBaoNo,
    phutDoiDuoc: st.phutCon, giaPhut: 1, so: await boSoCon(r.child_id, now), xemTruoc: xt, ngoaiLeTheoNguoi: [] as { ten: string; n: number }[] };
}
