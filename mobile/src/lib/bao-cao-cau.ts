// #1324: câu chữ phần «sao vay» của tab Báo cáo — thuần hàm (node --test src/lib/bao-cao-cau.test.ts), không đọc đồng hồ: «hôm nay» do máy chủ gửi (giờ gia đình).
import { chuPhut } from "./chu-phut.ts";
import { soVN } from "./con-diu.ts";

const THU_DAI = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
/** Thứ của «YYYY-MM-DD» (lịch thuần, không lệch theo múi giờ máy xem). */
export const thuCua = (ngay: string) => new Date(Date.UTC(Number(ngay.slice(0, 4)), Number(ngay.slice(5, 7)) - 1, Number(ngay.slice(8, 10)))).getUTCDay();

/** Phút trong tuần trả bằng sao vay (tổng cột hai màu `giaiTriTheoNgay[].vay`) — sao vay để ĐỔI QUÀ không tính. */
export const phutChoiBangVay = (ngay: { vay?: number }[]) => ngay.reduce((a, x) => a + Math.max(0, x.vay ?? 0), 0);

/**
 * Câu của Grow khi tuần có sao vay. Trước #1324: ngày «chơi nhiều nhất» lấy cả khi mọi ngày 0 phút (ra ngày đầu tuần — «Thứ Hai» dù hôm nay Thứ Ba),
 * và «chơi bằng <sao vay>» dùng TỔNG sao vay (gồm vay để đổi quà). Giờ: chỉ nói ngày khi có phút chơi; «chơi bằng N sao vay» chỉ khi N phút thật sự
 * trả bằng sao vay; còn lại nói Ba Mẹ cho vay bao nhiêu.
 */
export function cauGrowVay(o: { ten: string; ngay: { ngay: string; phut: number; vay?: number }[]; homNay?: string; saoVay: number; lui: boolean;
  /** đang lọc theo máy (sao vay là sổ của bé, không chia theo máy) */ tenMay?: string }): string {
  const nhieuNhat = [...o.ngay].sort((a, b) => b.phut - a.phut)[0];
  const tuan = o.lui ? "Tuần đó" : "Tuần này";
  const dau = nhieuNhat && nhieuNhat.phut > 0
    ? `${nhieuNhat.ngay === o.homNay ? "Hôm nay" : THU_DAI[thuCua(nhieuNhat.ngay)]} ${o.ten} chơi ${chuPhut(nhieuNhat.phut)}${o.tenMay ? ` trên ${o.tenMay}` : ""}. `
    : "";
  const vayChoi = o.tenMay ? 0 : phutChoiBangVay(o.ngay);
  if (vayChoi > 0) return `${dau}${tuan} chơi bằng ${soVN(vayChoi)} sao vay.`;
  const choi = o.ngay.some((x) => x.phut > 0);
  // sao vay chưa trả phút chơi nào (vay để đổi quà / chưa dùng); lọc theo máy ⇒ không biết chia theo máy, chỉ nói số vay
  return `${dau}${tuan} Ba Mẹ cho ${o.ten} vay ${soVN(o.saoVay)} sao${o.tenMay ? "" : choi ? ", không dùng để chơi" : ""}.`;
}

/** Dòng dưới ô «N sao vay»: có lời xin ⇒ «Ba Mẹ cho vay x trong y lần xin»; không lời xin mà vẫn có sao vay ⇒ Ba Mẹ tự cho (không ghi «Không xin vay» cạnh «20 sao vay»). */
export function cauXinVay(o: { xin: { so: number; cho: number }; saoVay: number; lanVay?: number; lui: boolean }): string {
  if (o.xin.so) return `Ba Mẹ cho vay ${o.xin.cho} trong ${o.xin.so} lần xin`;
  if (o.saoVay > 0) return `Ba Mẹ tự cho vay${o.lanVay ? ` ${o.lanVay} lần` : ""}`;
  return `Không xin vay ${o.lui ? "tuần đó" : "tuần này"}`;
}
