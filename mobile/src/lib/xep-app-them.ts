// #1065: thứ tự app ở «Thêm app» (Lần đầu · bước App và Hằng ngày · Thêm app — cùng khối lib/app-may-ui › KhoiAppMay):
// app bé đã dùng nhiều (phút 30 ngày qua máy chủ gửi kèm) lên đầu, rồi app phổ biến với trẻ (game, học, chat, video), rồi theo tên; trình duyệt cuối cùng.
// App hệ thống (chứng chỉ, driver, thành phần Windows) máy chủ đã gắn trangThai «he_thong» — luật lọc ở server/lib/luat-app.ts › laCongCuHeThong.
// Thuần (không react-native) để test bằng node --test.

export type AppXep = { ten: string; muc: string; trangThai?: string; trinhDuyet?: boolean; phutDung?: number };

/** App hệ thống ⇒ không hiện ở «Thêm app» (một điều kiện cho mọi chỗ liệt kê app máy gửi về). */
export const laAppHeThong = (a: Pick<AppXep, "trangThai">) => a.trangThai === "he_thong";

// app trẻ hay dùng — so TỪ / cụm trong tên + định danh (không so chuỗi con tuỳ ý: «edge» không khớp «knowledge»)
const PHO_BIEN = [
  // trình duyệt (máy chủ gắn trinhDuyet theo định danh; đây cho bản tên khác) — neo cả tên, không khớp «Chrome Remote Desktop»
  /^(google chrome|microsoft edge|mozilla firefox|firefox|c[oố]c c[oố]c|brave|opera( gx)?)$/,
  // game
  /\b(roblox|robloxplayerbeta|minecraft|minecraftuwp|minecraft launcher|epic games launcher|fortnite|garena|li[eê]n qu[aâ]n|free ?fire|pubg|among us|genshin impact|valorant|league of legends|plants vs\.? zombies|asphalt|subway surfers)\b/, /^steam$/,
  // học tập
  /\b(scratch|duolingo|khan academy|vioedu|olm|hocmai|geogebra|tux ?paint|tux ?math|kahoot|quizlet|google classroom|aiirob|elsa speak|microsoft (word|excel|powerpoint|onenote))\b/,
  // chat · gọi
  /\b(zalo|messenger|facebook|discord|telegram|whatsapp|skype|zoom( workplace)?|microsoft teams|google meet)\b/,
  // video · nhạc
  /\b(youtube|tiktok|netflix|spotify|capcut|vlc media player|fpt play|galaxy play|disney\+?)\b/,
];

/** Điểm phổ biến với trẻ: 1 = khớp danh sách app trẻ hay dùng hoặc là trình duyệt; 0 = còn lại. */
export function diemPhoBien(a: Pick<AppXep, "ten" | "muc" | "trinhDuyet">): number {
  if (a.trinhDuyet) return 1;
  const ten = a.ten.trim().toLowerCase();
  const muc = a.muc.trim().toLowerCase().replace(/\.(exe|app)$/, "").replace(/[._-]+/g, " ");
  return PHO_BIEN.some((r) => r.test(ten) || r.test(muc)) ? 1 : 0;
}

/** So sánh cho Array.sort: trình duyệt xuống cuối (dòng của nó không có nút xếp — vào trang nào theo luật web) → phút đã dùng (nhiều trước)
 *  → phổ biến với trẻ → tên (tiếng Việt). */
export function soThuTuThem(a: AppXep, b: AppXep): number {
  return Number(!!a.trinhDuyet) - Number(!!b.trinhDuyet) || (b.phutDung ?? 0) - (a.phutDung ?? 0) || diemPhoBien(b) - diemPhoBien(a) || a.ten.localeCompare(b.ten, "vi");
}
