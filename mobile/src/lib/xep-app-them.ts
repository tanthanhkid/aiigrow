// #1065: thứ tự app ở «Thêm app» (Lần đầu · bước App và Hằng ngày · Thêm app — cùng khối lib/app-may-ui › KhoiAppMay):
// app bé đã dùng nhiều (phút 30 ngày qua máy chủ gửi kèm) lên đầu, rồi app phổ biến với trẻ (trình duyệt, game, học, chat, video), cuối cùng theo tên.
// App hệ thống (chứng chỉ, driver, thành phần Windows) máy chủ đã gắn trangThai «he_thong» — luật lọc ở server/lib/luat-app.ts › laCongCuHeThong.
// Thuần (không react-native) để test bằng node --test.

export type AppXep = { ten: string; muc: string; trangThai?: string; trinhDuyet?: boolean; phutDung?: number };

/** App hệ thống ⇒ không hiện ở «Thêm app» (một điều kiện cho mọi chỗ liệt kê app máy gửi về). */
export const laAppHeThong = (a: Pick<AppXep, "trangThai">) => a.trangThai === "he_thong";

// app trẻ hay dùng — so TỪ / cụm trong tên + định danh (không so chuỗi con tuỳ ý: «edge» không khớp «knowledge»)
const PHO_BIEN = [
  // trình duyệt
  /\b(google chrome|chrome|microsoft edge|msedge|firefox|c[oố]c c[oố]c|coccoc|brave|opera|safari)\b/,
  // game
  /\b(roblox|robloxplayerbeta|minecraft|minecraftuwp|steam|epic games|fortnite|garena|li[eê]n qu[aâ]n|free ?fire|pubg|among us|genshin|valorant|league of legends|riot client|plants vs zombies|asphalt|subway surfers|xbox)\b/,
  // học tập
  /\b(scratch|duolingo|khan academy|khan|vioedu|olm|hoc ?mai|geogebra|typing|tux ?paint|tux ?math|kahoot|quizlet|google classroom|classroom|aiirob|monkey|elsa|word|excel|powerpoint|onenote)\b/,
  // chat · gọi
  /\b(zalo|messenger|facebook|discord|telegram|whatsapp|skype|zoom|teams|google meet)\b/,
  // video · nhạc
  /\b(youtube|tiktok|netflix|spotify|capcut|vlc|fpt play|galaxy play|disney)\b/,
];

/** Điểm phổ biến với trẻ: 1 = khớp danh sách app trẻ hay dùng hoặc là trình duyệt; 0 = còn lại. */
export function diemPhoBien(a: Pick<AppXep, "ten" | "muc" | "trinhDuyet">): number {
  if (a.trinhDuyet) return 1;
  const t = `${a.ten} ${a.muc.replace(/\.(exe|app)$/i, "").replace(/[._-]+/g, " ")}`.toLowerCase();
  return PHO_BIEN.some((r) => r.test(t)) ? 1 : 0;
}

/** So sánh cho Array.sort: phút đã dùng (nhiều trước) → phổ biến với trẻ → tên (tiếng Việt). */
export function soThuTuThem(a: AppXep, b: AppXep): number {
  return (b.phutDung ?? 0) - (a.phutDung ?? 0) || diemPhoBien(b) - diemPhoBien(a) || a.ten.localeCompare(b.ten, "vi");
}
