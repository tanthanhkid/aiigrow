// #1487: phần không phụ thuộc trình duyệt của trang /trang-chan khi có vé — chữ, nút, tiêu đề tab cho từng trạng thái (app/trang-chan/TrangXin.tsx vẽ).
import { dauLanTai, tieuDeTrangChan } from "./trang-chan.ts";
import type { TrangThaiTrang } from "./ve-trang-chan.ts";

/** Đứng trước dauLanTai (12 dấu) trong tiêu đề ⇒ một dãy 16 dấu không hiện: khay biết trang đang tự lo lời xin, không bật hộp. Trang chữ chỉ có 12 dấu.
 *  Agent đọc cùng quy ước: agent-win/src/AiiGrow.Core/TrangChanSong.cs. */
export const DAU_SONG = "\u200c\u200b\u200c\u200b";
export const dauSong = (ms: number) => DAU_SONG + dauLanTai(ms);

/** Ba nút mở app AiiGrow: trang đổi tiêu đề trong MO_APP_MS, khay đọc tiêu đề rồi mở đúng mục. Tiêu đề không mang lời xin nào. */
export const MO_APP = { app: "AiiGrow · Mở AiiGrow", "nhiem-vu": "AiiGrow · Mở nhiệm vụ", "tin-nhan": "AiiGrow · Mở tin nhắn" } as const;
export type MucApp = keyof typeof MO_APP;
export const MO_APP_MS = 8000;

export type Nut = { viec: "xin" | "vay" | "xin_lai" | "vao" | "mo"; muc?: MucApp; chu: string; kieu: "chinh" | "phu" | "chu" };
export type Hinh = "chi" | "cho" | "xong" | "trong-loi" | "sao";
export type Man = { man: TrangThaiTrang["trangThai"]; tieuDeTab: string; hinh: Hinh; nut: Nut[]; oLyDo?: boolean; sao?: number };

const VE_APP = (kieu: Nut["kieu"]): Nut => ({ viec: "mo", muc: "app", chu: "Về AiiGrow", kieu });
const NHIEM_VU: Nut = { viec: "mo", muc: "nhiem-vu", chu: "Làm nhiệm vụ", kieu: "chinh" };
const NHAN = (kieu: Nut["kieu"]): Nut => ({ viec: "mo", muc: "tin-nhan", chu: "Nhắn Ba Mẹ", kieu });

/** Trạng thái máy chủ trả ⇒ màn. `xinLai`: con đã bấm «Xin lại» ở màn «chưa cho» ⇒ về màn xin. */
export function manCua(t: TrangThaiTrang, xinLai = false): Man {
  const man = t.trangThai === "chua_cho" && xinLai ? "chua_xin" : t.trangThai, chan = tieuDeTrangChan(t.trang);
  switch (man) {
    case "chua_xin": return { man, tieuDeTab: chan, hinh: "chi", oLyDo: true, nut: [{ viec: "xin", chu: "Xin Ba Mẹ mở", kieu: "chinh" }, VE_APP("phu")] };
    case "dang_cho": return { man, tieuDeTab: "AiiGrow · Đang chờ Ba Mẹ trả lời", hinh: "cho", nut: [NHAN("chinh"), VE_APP("phu")] };
    case "dong_y": return { man, tieuDeTab: "AiiGrow · Ba Mẹ cho mở rồi", hinh: "xong", sao: t.truSao ? t.sao : undefined, nut: [{ viec: "vao", chu: `Vào ${t.trang}`, kieu: "chinh" }, VE_APP("phu")] };
    case "chua_cho": return { man, tieuDeTab: "AiiGrow · Ba Mẹ chưa cho mở", hinh: "trong-loi", nut: [{ viec: "xin_lai", chu: "Xin lại", kieu: "chinh" }, VE_APP("phu")] };
    case "het_sao": return { man, tieuDeTab: "AiiGrow · Con hết sao rồi", hinh: "sao", sao: 0, nut: [NHIEM_VU, { viec: "vay", chu: "Xin Ba Mẹ cho vay sao", kieu: "phu" }, VE_APP("chu")] };
    case "da_xin_vay": return { man, tieuDeTab: "AiiGrow · Đang chờ Ba Mẹ trả lời", hinh: "cho", sao: 0, nut: [NHIEM_VU, NHAN("phu"), VE_APP("chu")] };
    case "cho_vay": return { man, tieuDeTab: "AiiGrow · Ba Mẹ cho vay rồi", hinh: "xong", sao: t.sao, nut: [{ viec: "vao", chu: `Vào ${t.trang}`, kieu: "chinh" }, VE_APP("phu")] };
    case "gioi_han": return { man, tieuDeTab: "AiiGrow · Nghỉ một chút nhé", hinh: "cho", nut: [VE_APP("phu")] };
    // trang đã có trong danh sách, máy con chưa báo đã mở ⇒ chưa có nút «Vào»
    default: return { man: "dang_mo", tieuDeTab: chan, hinh: "cho", nut: [VE_APP("phu")] };
  }
}

/** Vé trong phần sau dấu # («#ve=…»); không có / sai dạng ⇒ null. */
export const veTrongDiaChi = (hash: string) => /^#ve=([\w-]{20,128})$/.exec(hash)?.[1] ?? null;
/** Lỗi máy chủ trả nghĩa là vé này không dùng được nữa ⇒ bỏ vé, về trang chữ. */
export const laVeHong = (ma: unknown) => ma === "ve_sai" || ma === "ve_het_han" || ma === "doi_be";
