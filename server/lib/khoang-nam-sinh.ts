// Tuổi của Con nhận được (tính theo năm) — MỘT nguồn cho máy chủ (gia-dinh.ts › namSinhHopLe) và app (mobile/src/lib/nam-sinh.ts;
// nam-sinh.test.ts so hai bên). Lệch hai bên thì Ba Mẹ chọn được năm mà máy chủ từ chối (#330). File không import gì để app test đọc được.
export const TUOI_CON = { min: 3, max: 18 } as const;
