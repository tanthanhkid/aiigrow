// M4b — phản hồi nhịp cho agent: tuân thủ + chính sách chung + cấu hình đã chuyển đổi cho nền tảng của máy + lệnh đang chờ.
import type { May } from "./gia-dinh.ts";
import { chinhSachChung } from "./chinh-sach.ts";
import { chuyenDoi, LA_TV, NEN_CHUYEN_DOI, type NenChuyenDoi } from "./chuyen-doi.ts";
import { nhanNhip, tongHop, tuanThuMay, type NhipVao } from "./tuan-thu.ts";
import { one } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { conCua } from "./gia-dinh.ts";
import { lenhCho } from "./lenh-may.ts";
import { coCuaSoThemGio } from "./chuyen-doi.ts";
import { luuAndroidNhip, luuIosNhip, thanhPhanChoTuanThu, type NhipIosVao } from "./ios-may.ts";
import { biMatOfflineMay, hanMoCuaMay } from "./tuan-thu.ts";
import { tinHieuDanhSachApp } from "./app-may.ts";
import { createHash } from "node:crypto";

/** Vân bí mật mã offline: 12 ký tự hex đầu SHA-256 (agent-android logic/MaOffline.kt › vanBiMat). */
export const vanBiMat = (s: string) => createHash("sha256").update(s, "utf8").digest("hex").slice(0, 12);

export async function nhipMay(may: May, con: string | null, b: NhipVao, now = new Date()) {
  const kq = await nhanNhip(may, may.platform === "android" ? { ...b, thanhPhan: thanhPhanChoTuanThu(b.thanhPhan) } : b, now);
  // iPhone/iPad: lưu phần `ios` + trừ sao theo phút «Tính phút» tăng thêm (ios-may.ts › truSaoIos) TRƯỚC khi dựng chính sách ⇒ `sao` trả về đã mới
  // (trừ cho `con` = bé đang dùng của nhịp; agent iOS cũ / Ba Mẹ đang dùng máy ⇒ chỉ lưu mốc)
  if (may.platform === "ios") await luuIosNhip(may, con, b as NhipIosVao, now);
  const cs = await chinhSachChung(may, con, kq.tuanThu, now);
  const nen = ((NEN_CHUYEN_DOI as readonly string[]).includes(may.platform) ? may.platform : "windows") as NenChuyenDoi;
  const kqNhip = { serverTime: now.toISOString(), tuanThu: kq.tuanThu, chinhSach: cs, nenTang: chuyenDoi(cs, nen), lenh: await lenhCho(may, now),
    danhSachApp: await tinHieuDanhSachApp(may.id, may) };   // agent gửi lại danh sách app thật khi bam lệch / Ba Mẹ bấm «Làm mới» (lib/app-may.ts)
  if (may.platform !== "ios" && may.platform !== "android") return kqNhip;
  // iPhone/iPad: lưu phần `ios` + trả hạn «thêm giờ đã duyệt / mở khẩn cấp» (app lập lịch DeviceActivity «themgio» kết thúc đúng hạn).
  // Máy Con Android: lưu `android` (phút dùng theo app + quyền) + cùng hạn ở gốc phản hồi (tác tử đọc `grantEndsAt`).
  if (may.platform === "android") await luuAndroidNhip(may, b, now);
  const den = coCuaSoThemGio(may.platform) ? await hanMoCuaMay(may, con, now) : null;
  // Android + iOS: bí mật mã mở offline (lib/ma-offline.ts) — tác tử nhớ khi còn mạng để tự kiểm mã Ba Mẹ đọc lúc mất mạng (như dong-bo.windows.maOfflineBiMat).
  // Agent báo vân bí mật đang nhớ (`maOfflineVan`) ⇒ khớp thì không gửi lại (bí mật ít đi qua mạng); thiếu / lệch ⇒ gửi bí mật đúng.
  const coSan = (may as { offline_secret?: string | null }).offline_secret;   // hàng devices đã nạp (select *) ⇒ khỏi đọc lại
  const bm = may.platform === "android" || may.platform === "ios" ? coSan || await biMatOfflineMay(may.id) : null;
  const maOfflineBiMat = bm && (b as { maOfflineVan?: unknown }).maOfflineVan !== vanBiMat(bm) ? bm : null;
  return { ...kqNhip, grantEndsAt: den ? den.toISOString() : null, moDen: den ? den.toISOString() : null, ...(maOfflineBiMat ? { maOfflineBiMat } : {}) };
}

// ---------------------------------------------------------------- phía Ba Mẹ: xem trước cấu hình nền tảng · luật tầng mạng cho TV
/** Ba Mẹ xem máy này nhận cấu hình gì (và OS không làm được gì). */
export async function cauHinhNenTangMay(fam: string, mayId: string, now = new Date()) {
  const may = await one<May>(`select * from devices where id = $1 and family_id = $2`, [mayId, fam]);
  if (!may) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  const cs = await chinhSachChung(may, may.child_id, await tuanThuMay(may, now), now);
  const nen = ((NEN_CHUYEN_DOI as readonly string[]).includes(may.platform) ? may.platform : "windows") as NenChuyenDoi;
  return { chinhSach: cs, nenTang: chuyenDoi(cs, nen) };
}

/** TV / thiết bị không có agent: luật router + DNS theo MAC, dựng từ chính sách chung của Con. `nen`: tvos | android_tv | tizen | webos | mang. */
export async function luatMangCon(fam: string, con: string, o: { mac?: unknown; ten?: unknown; nen?: unknown }, now = new Date()) {
  const c = await conCua(fam, con);
  const nenVao = String(o.nen ?? "mang") as NenChuyenDoi;
  const nen: NenChuyenDoi = LA_TV(nenVao) || nenVao === "mang" ? nenVao : "mang";
  const ten = String(o.ten ?? "").trim().slice(0, 60) || `TV của ${c.ten}`;
  const gia: May = { id: `mang:${String(o.mac ?? "")}`.slice(0, 40), child_id: con, family_id: fam, platform: "android", name: ten, dung_chung: false,
    status: {}, last_seen: null, created_at: now };
  const cs = await chinhSachChung(gia, con, tongHop([], 0, null, now), now);
  return chuyenDoi({ ...cs, may: { ...cs.may, nen } }, nen, { mac: o.mac, ten });
}
