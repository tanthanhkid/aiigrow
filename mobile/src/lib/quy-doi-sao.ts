// #903: bản pure cho app Ba Mẹ của server/lib/quy-doi-sao.ts (nguồn chuẩn; test cùng ca). 1 sao = 1 phút; phút chơi được hôm nay = min(sao, còn theo giới hạn ngày).
// Hai số CHỈ khác nhau khi giới hạn kẹp — khi đó câu chữ ghi lý do, mọi màn dùng đúng hai hàm này.
const so = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const saoKhaDungTu = (tong: number) => Math.max(0, Math.round(Number(tong) || 0));
export const saoBiGiu = (sao: number, phutChoi: number) => Math.max(0, saoKhaDungTu(sao) - Math.max(0, Math.floor(Number(phutChoi) + 1e-6)));
/** «= 49 phút chơi» · bị giới hạn: «hôm nay chơi được 38 phút (theo giới hạn giờ chơi)». */
export const cauPhutChoi = (sao: number, phutChoi: number) =>
  saoBiGiu(sao, phutChoi) > 0 ? `hôm nay chơi được ${so(Math.max(0, Math.floor(Number(phutChoi) + 1e-6)))} phút (theo giới hạn giờ chơi)` : `= ${so(saoKhaDungTu(sao))} phút chơi`;
/** «còn 49 sao = 49 phút chơi» · bị giới hạn: «còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)». */
export const cauConSao = (sao: number, phutChoi: number) =>
  saoBiGiu(sao, phutChoi) > 0 ? `còn ${so(saoKhaDungTu(sao))} sao · ${cauPhutChoi(sao, phutChoi)}` : `còn ${so(saoKhaDungTu(sao))} sao ${cauPhutChoi(sao, phutChoi)}`;
