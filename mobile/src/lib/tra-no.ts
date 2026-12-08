// #1055: Ba Mẹ cộng sao khi bé đang nợ — sao cộng trả nợ trước (máy chủ vi.ts › ghiDiem), số dư có thể đứng yên ở 0.
// Câu báo (toast sau «± Điều chỉnh» và dòng lịch sử Ví sao) phải nói rõ phần trả nợ để Ba Mẹ không tưởng lỗi:
//   còn nợ ⇒ «10 sao dùng để trả nợ, còn nợ 10» · trả hết ⇒ «Trả hết nợ 20 sao, còn 5 sao».
const so = (n: number) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Câu phần trả nợ của một lần cộng (`traNo` = phần đã trả, `no` = nợ còn lại, `sao` = sao tiêu được sau đó). Không trả nợ ⇒ null. */
export function cauTraNo(k: { traNo?: number | null; no?: number | null; sao?: number | null }): string | null {
  const tra = Math.max(0, Math.round(Number(k.traNo ?? 0)));
  if (!tra) return null;
  const no = Math.max(0, Math.round(Number(k.no ?? 0)));
  return no > 0 ? `${so(tra)} sao dùng để trả nợ, còn nợ ${so(no)}` : `Trả hết nợ ${so(tra)} sao, còn ${so(Math.max(0, Number(k.sao ?? 0)))} sao`;
}

/** Toast sau «± Điều chỉnh». Máy chủ cũ (chỉ trả `soDu`) ⇒ câu cũ. */
export function cauDieuChinh(dau: 1 | -1, soSao: number, ten: string, kq?: { traNo?: number; no?: number; sao?: number; soDu?: number } | null): string {
  const goc = `Đã ${dau > 0 ? "cộng" : "trừ"} ${so(soSao)} sao cho ${ten}`;
  const tra = dau > 0 && kq ? cauTraNo({ traNo: kq.traNo, no: kq.no, sao: kq.sao ?? kq.soDu }) : null;
  return tra ? `${goc} · ${tra}` : goc;
}

/** Dòng sổ sao tối thiểu để ghép phần trả nợ (GET con/:id/vi-sao › lichSu, mới nhất trước). */
export type DongSo = { id: string; delta: number; loai: string; kieu: string; lyDo: string; luc: string };

/** Khoản cộng KHÔNG trả nợ (khớp máy chủ vi.ts › KHONG_TRA_NO). */
const KHONG_TRA_NO = new Set(["vay", "tra_no", "hoan", "qua_phut", "khoi_dau"]);

/** Ghép mỗi dòng `tra_no` âm với khoản cộng sinh ra nó (cùng giao dịch: cách nhau < 2 giây, ưu tiên lý do «Trả nợ N sao · <lý do>»)
 *  — máy chủ ghi khoản cộng rồi mới ghi trả nợ nên trong danh sách mới-nhất-trước dòng trả nợ đứng TRƯỚC. Kèm câu trả nợ theo
 *  nợ / sao NGAY SAU lần cộng đó, suy ngược từ nợ / sao hiện tại (`noNay`, `saoNay`) trừ dần các dòng mới hơn.
 *  → `cong`: id khoản cộng ⇒ { tra, cau }; `traDaGhep`: id các dòng trả nợ đã gộp (không vẽ riêng). */
export function ghepTraNo(ds: DongSo[], noNay: number, saoNay: number) {
  const noSau: number[] = [], saoSau: number[] = [];
  let n = Math.max(0, noNay), s = Math.max(0, saoNay);
  for (const x of ds) {   // trạng thái ngay sau dòng i = hiện tại trừ mọi dòng mới hơn i
    noSau.push(n); saoSau.push(s);
    s -= x.delta;
    if (x.loai === "vay" || x.loai === "tra_no") n -= x.delta;
  }
  const cong = new Map<string, { tra: number; cau: string }>();
  const traDaGhep = new Set<string>();
  const ms = (x: DongSo) => new Date(x.luc).getTime();
  ds.forEach((x, i) => {
    if (!(x.delta > 0) || KHONG_TRA_NO.has(x.loai) || x.kieu === "tra_no" || x.kieu === "vay") return;
    const gan = ds.map((r, j) => ({ r, j })).filter(({ r }) => r.loai === "tra_no" && r.delta < 0 && !traDaGhep.has(r.id) && Math.abs(ms(r) - ms(x)) < 2000);
    const t = gan.find(({ r }) => r.lyDo === `Trả nợ ${-r.delta} sao · ${x.lyDo}`.slice(0, 120)) ?? gan[0];
    if (!t) return;
    traDaGhep.add(t.r.id);
    const k = Math.min(i, t.j);   // cặp cùng giao dịch ⇒ trạng thái sau = trước dòng mới hơn trong cặp
    cong.set(x.id, { tra: -t.r.delta, cau: cauTraNo({ traNo: -t.r.delta, no: noSau[k], sao: saoSau[k] })! });
  });
  return { cong, traDaGhep };
}
