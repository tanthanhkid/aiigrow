// #1091 «Mở máy cho Ba Mẹ» trên điện thoại — logic thuần (test bằng node --test, không kéo RN).
/** Trần thời lượng Ba Mẹ đặt — khớp máy chủ (server/lib/pin-be.ts › PHUT_BA_ME_TOI_DA). */
export const PHUT_BA_ME_TOI_DA = 720;
/** Ô «Đặt thời lượng» ⇒ số phút hợp lệ (1–720) hoặc null. */
export function phutBaMe(chu: string): number | null {
  if (!/^\d{1,4}$/.test(chu.trim())) return null;
  const n = Number(chu.trim());
  return n >= 1 && n <= PHUT_BA_ME_TOI_DA ? n : null;
}
