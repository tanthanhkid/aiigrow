// #1155 (thuộc #1133): gợi ý app theo DANH SÁCH APP HỌC SINH HAY DÙNG, chia 4 nhóm, không theo tuổi — dùng chung cho Lần đầu › App (thiet-lap/app),
// Lần đầu › Thêm app khác (thiet-lap/them-app) và tab App & web › Thêm app (ung-dung/them). File viết tay (khác lib/danh-muc-lan-dau.ts là file tự sinh).
// Mỗi nhóm có chế độ mặc định: Học tập / Liên lạc học tập / Sáng tạo = Không trừ sao; Giải trí = Trừ sao. Ba Mẹ vẫn đổi được khi chọn.
// Tên app trùng tên lưới máy chủ (APP_GOI_Y ở server/lib/che-do-chan.ts) khi có — máy chủ khớp theo tên; app khác máy chủ khớp với app thật máy Con báo.
// Không import React Native — test bằng `node --test` (goi-y-app.test.ts).
import type { Nhom } from "./app-web";

export type AppGoiYNhom = { ten: string; phu: string };
export type NhomGoiYApp = { k: "hoc_tap" | "lien_lac" | "sang_tao" | "giai_tri"; ten: string; nhom: Nhom; ds: AppGoiYNhom[] };

export const GOI_Y_APP: NhomGoiYApp[] = [
  { k: "hoc_tap", ten: "Học tập", nhom: "khong_tinh_phut", ds: [
    { ten: "OLM", phu: "Bài tập theo sách giáo khoa" },
    { ten: "VioEdu", phu: "Luyện Toán, Tiếng Việt theo lớp" },
    { ten: "Photomath", phu: "Xem từng bước giải bài toán" },
    { ten: "Duolingo", phu: "Học ngoại ngữ mỗi ngày" },
    { ten: "Học với AiiRob", phu: "Học AI cùng AiiLab" },
    { ten: "Quizlet", phu: "Thẻ ghi nhớ từ, công thức" },
    { ten: "Khan Academy", phu: "Toán, khoa học" },
    { ten: "Hocmai", phu: "Học online các môn" },
    { ten: "ELSA Speak", phu: "Luyện phát âm tiếng Anh" },
    { ten: "Từ điển", phu: "Tra từ Anh – Việt (Laban, Cambridge…)" },
  ] },
  { k: "lien_lac", ten: "Liên lạc học tập", nhom: "khong_tinh_phut", ds: [
    { ten: "Google Classroom", phu: "Xem và nộp bài thầy cô giao" },
    { ten: "Microsoft Teams", phu: "Học online" },
    { ten: "Zoom", phu: "Lớp học online" },
    { ten: "Google Meet", phu: "Lớp học online" },
    { ten: "Zalo", phu: "Nhắn Ba Mẹ, nhóm lớp" },
    { ten: "Kahoot!", phu: "Đố vui trên lớp" },
  ] },
  { k: "sang_tao", ten: "Sáng tạo", nhom: "khong_tinh_phut", ds: [
    { ten: "Canva", phu: "Làm poster, bài thuyết trình" },
    { ten: "Lập trình Scratch", phu: "Tự làm game, hoạt hình" },
    { ten: "ibis Paint X", phu: "Vẽ tranh" },
    { ten: "GarageBand", phu: "Tự làm nhạc" },
    { ten: "Minecraft Education", phu: "Học qua thế giới khối" },
    { ten: "Google Docs", phu: "Viết bài, làm bài nhóm" },
  ] },
  { k: "giai_tri", ten: "Giải trí", nhom: "tinh_phut", ds: [
    { ten: "YouTube Kids", phu: "Video dành cho trẻ em" },
    { ten: "Minecraft", phu: "Xây thế giới khối" },
    { ten: "Roblox", phu: "Game nhiều người chơi, có trò chuyện" },
    { ten: "Toca Life World", phu: "Trò chơi nhập vai" },
    { ten: "Spotify", phu: "Nghe nhạc" },
  ] },
];

/** Khoá so trùng tên app: bỏ dấu, chữ thường, chỉ chữ + số (cùng cách với lib/app-may-ui › chuanTen). */
export const khoaApp = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]/g, "")
  || t.normalize("NFC").replace(/\s+/g, "");   // tên không có chữ Latin / số (抖音, emoji) ⇒ giữ ký tự, bỏ khoảng trắng — cùng cách máy chủ khoaTen

/** «Không trừ sao» / «Trừ sao» — chữ mặc định ghi ở đầu mỗi nhóm. */
export const chuMacDinh = (n: Nhom) => (n === "tinh_phut" ? "Trừ sao" : "Không trừ sao");

/** Các nhóm gợi ý sau khi bỏ app `daCo` (tên đã có trong danh sách của bé — so theo khoaApp); nhóm hết app thì bỏ. */
export function goiYAppConLai(daCo: Iterable<string>): NhomGoiYApp[] {
  const co = new Set([...daCo].map(khoaApp));
  return GOI_Y_APP.map((g) => ({ ...g, ds: g.ds.filter((a) => !co.has(khoaApp(a.ten))) })).filter((g) => g.ds.length);
}

/** App trong danh sách gợi ý có tên `ten` (so theo khoaApp) kèm nhóm của nó — null nếu không có. */
export function timGoiYApp(ten: string): (AppGoiYNhom & { nhom: Nhom; tenNhom: string }) | null {
  const k = khoaApp(ten);
  for (const g of GOI_Y_APP) for (const a of g.ds) if (khoaApp(a.ten) === k) return { ...a, nhom: g.nhom, tenNhom: g.ten };
  return null;
}

/** Mọi app gợi ý (phẳng) kèm chế độ mặc định của nhóm — để ô tìm khớp cả app trong danh sách. */
export const tatCaGoiYApp = () => GOI_Y_APP.flatMap((g) => g.ds.map((a) => ({ ...a, nhom: g.nhom, tenNhom: g.ten })));
