import { chuPhut } from "./chu-phut.ts";
/** Tiêu đề thẻ chính «Hôm nay» (#672): cùng nguồn phút đã chơi với «Đã dùng» — Con đã chơi phút nào thì không ghi «Chưa dùng máy». */
/** #1230: `chuaCoMay` = bé chưa ghép máy nào ⇒ «Chưa có máy» (không phải «Chưa dùng máy» như bé có máy mà chưa mở). */
export function tieuTheChinh(o: { khoa: boolean; mo?: string | null; dangChoi?: string | null; daChoiPhut: number; gio?: (iso: string) => string; chuaCoMay?: boolean }): string {
  if (o.khoa) return o.mo ? `Đang khoá tới ${(o.gio ?? ((x) => x))(o.mo)}` : "Đang khoá tới khi Ba Mẹ mở";
  if (o.dangChoi) return `Đang chơi ${o.dangChoi}`;
  if (o.daChoiPhut > 0) return `Đã dùng ${chuPhut(o.daChoiPhut)}`;
  return o.chuaCoMay ? "Chưa có máy" : "Chưa dùng máy";
}
