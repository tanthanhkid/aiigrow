// Gợi ý trang web theo NHÓM (#1156, thuộc #1133 — Nghi test tay 10/12): danh sách trang học sinh hay dùng, chia 5 nhóm, KHÔNG theo tuổi. Dùng chung cho
// Lần đầu › Web (thiet-lap/web.tsx), Lần đầu › Thêm web (thiet-lap/them-web.tsx) và tab App & web › Thêm trang web (web/them.tsx).
// Mỗi nhóm có chế độ mặc định: Giải trí = Trừ sao, còn lại = Không trừ sao (cùng quy ước gợi ý app — #1155); Ba Mẹ vẫn đổi được khi chọn.
// File thuần (không gọi mạng, không React) — test: goi-y-web.test.ts. Không sửa lib/danh-muc-lan-dau.ts (file tự sinh); gợi ý app dùng file riêng.
import type { Nhom } from "./app-web-chu.ts";

export type MaNhomWeb = "hoc_tap" | "tra_cuu" | "lien_lac" | "sang_tao" | "giai_tri";
export type NhomWeb = { ma: MaNhomWeb; ten: string; macDinh: Nhom };
export type GoiYWeb = { muc: string; phu: string; nhom: MaNhomWeb };

/** 5 nhóm theo đúng thứ tự hiện trên màn. */
export const NHOM_WEB: NhomWeb[] = [
  { ma: "hoc_tap", ten: "Học tập", macDinh: "khong_tinh_phut" },
  { ma: "tra_cuu", ten: "Tra cứu", macDinh: "khong_tinh_phut" },
  { ma: "lien_lac", ten: "Liên lạc học tập", macDinh: "khong_tinh_phut" },
  { ma: "sang_tao", ten: "Sáng tạo", macDinh: "khong_tinh_phut" },
  { ma: "giai_tri", ten: "Giải trí", macDinh: "tinh_phut" },
];

/** Trang học sinh hay dùng — `muc` là tên miền gửi máy chủ (không www). Phủ hết DM_WEB của danh mục Lần đầu (test kiểm). */
export const GOI_Y_WEB: GoiYWeb[] = [
  { nhom: "hoc_tap", muc: "olm.vn", phu: "Bài tập theo sách giáo khoa" },
  { nhom: "hoc_tap", muc: "vioedu.vn", phu: "Luyện Toán, Tiếng Việt" },
  { nhom: "hoc_tap", muc: "hocmai.vn", phu: "Học online các môn" },
  { nhom: "hoc_tap", muc: "loigiaihay.com", phu: "Lời giải bài tập SGK" },
  { nhom: "hoc_tap", muc: "khanacademy.org", phu: "Toán, khoa học" },
  { nhom: "hoc_tap", muc: "duolingo.com", phu: "Học ngoại ngữ" },
  { nhom: "hoc_tap", muc: "code.org", phu: "Học lập trình" },
  { nhom: "hoc_tap", muc: "aiilab.vn", phu: "Học AI cùng AiiLab" },
  { nhom: "hoc_tap", muc: "blockly.games", phu: "Câu đố lập trình" },
  { nhom: "hoc_tap", muc: "learnenglishkids.britishcouncil.org", phu: "Tiếng Anh cho trẻ em" },
  { nhom: "tra_cuu", muc: "google.com", phu: "Tìm kiếm, luôn bật lọc an toàn" },
  { nhom: "tra_cuu", muc: "vi.wikipedia.org", phu: "Tra cứu kiến thức" },
  { nhom: "tra_cuu", muc: "translate.google.com", phu: "Dịch câu" },
  { nhom: "tra_cuu", muc: "dictionary.cambridge.org", phu: "Từ điển Anh – Việt" },
  { nhom: "lien_lac", muc: "classroom.google.com", phu: "Bài thầy cô giao" },
  { nhom: "lien_lac", muc: "meet.google.com", phu: "Lớp học online" },
  { nhom: "lien_lac", muc: "zoom.us", phu: "Lớp học online" },
  { nhom: "lien_lac", muc: "teams.microsoft.com", phu: "Lớp học online" },
  { nhom: "lien_lac", muc: "vnedu.vn", phu: "Sổ liên lạc điện tử" },
  { nhom: "sang_tao", muc: "canva.com", phu: "Poster, bài thuyết trình" },
  { nhom: "sang_tao", muc: "scratch.mit.edu", phu: "Tự làm game, hoạt hình" },
  { nhom: "sang_tao", muc: "autodraw.com", phu: "Vẽ nhanh" },
  { nhom: "sang_tao", muc: "musiclab.chromeexperiments.com", phu: "Chơi nhạc trên web" },
  { nhom: "giai_tri", muc: "youtubekids.com", phu: "Video dành cho trẻ em" },
  { nhom: "giai_tri", muc: "pbskids.org", phu: "Trò chơi học tập" },
  { nhom: "giai_tri", muc: "storyweaver.org.in", phu: "Truyện tranh miễn phí" },
  { nhom: "giai_tri", muc: "poki.com", phu: "Game trên web, có quảng cáo" },
];

const NHOM_THEO_MA = new Map(NHOM_WEB.map((n) => [n.ma, n]));

/** Trang có trong danh sách gợi ý (khớp đúng tên miền). */
export const trongGoiYWeb = (muc: string) => GOI_Y_WEB.find((w) => w.muc === muc.toLowerCase());

/** Chế độ mặc định của một trang gợi ý (theo nhóm); trang ngoài danh sách ⇒ null (Ba Mẹ tự chọn). */
export const macDinhWeb = (muc: string): Nhom | null => {
  const w = trongGoiYWeb(muc);
  return w ? NHOM_THEO_MA.get(w.nhom)!.macDinh : null;
};

/** Gợi ý chia nhóm, BỎ trang đã có (`daCo`) và trang `bo` (đang hiện ở «Kết quả cho»). Nhóm hết trang thì không trả về. */
export function goiYWebTheoNhom(daCo: (muc: string) => boolean, bo: ReadonlySet<string> = new Set()): (NhomWeb & { ds: GoiYWeb[] })[] {
  return NHOM_WEB.map((n) => ({ ...n, ds: GOI_Y_WEB.filter((w) => w.nhom === n.ma && !daCo(w.muc) && !bo.has(w.muc)) })).filter((n) => n.ds.length);
}

const boDauThuong = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").trim();

/** Trang gợi ý khớp chữ Ba Mẹ gõ (tên miền chứa chữ gõ, hoặc dòng phụ / tên nhóm chứa chữ gõ không dấu). Gõ dưới 2 ký tự ⇒ không khớp gì. */
export function timGoiYWeb(go: string): GoiYWeb[] {
  const k = boDauThuong(go).replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#\s]/)[0] || boDauThuong(go);
  if (k.length < 2) return [];
  return GOI_Y_WEB.filter((w) => w.muc.includes(k) || boDauThuong(w.phu).includes(boDauThuong(go)) || boDauThuong(NHOM_THEO_MA.get(w.nhom)!.ten).includes(boDauThuong(go)));
}

/** Trang mạng xã hội / video dành cho từ 13 tuổi — chỉ để nhắc khi Ba Mẹ tự gõ thêm (không có trong gợi ý). */
const TU_13: Record<string, string> = { tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook", instagram: "Instagram", discord: "Discord" };
/** «m.tiktok.com» ⇒ «TikTok dành cho từ 13 tuổi.» khi con nhỏ hơn 13; còn lại null. */
export function luuYTuoi(muc: string, tuoi: number | null): string | null {
  if (tuoi === null || tuoi >= 13) return null;
  const p = muc.toLowerCase().split(".");
  const bo = p.length > 2 && p[p.length - 2].length <= 3 ? 2 : 1;
  const ten = TU_13[p[p.length - 1 - bo] ?? p[0]];
  return ten ? `${ten} dành cho từ 13 tuổi.` : null;
}
