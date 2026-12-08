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

/** Ghép mỗi dòng `tra_no` âm với khoản cộng sinh ra nó. Máy chủ (vi.ts › ghiDiem) ghi khoản cộng rồi ghi NGAY dòng «Trả nợ N sao · <lý do>»
 *  trong cùng giao dịch; lịch sử xếp mới-nhất-trước theo (created_at, seq) ⇒ dòng trả nợ ở vị trí j thì khoản cộng ở đúng j+1.
 *  Chỉ ghép khi đúng kề nhau + lý do khớp + cách nhau < 2 giây (không đoán theo giờ — tránh gán nhầm sang khoản cộng khác).
 *  Câu trả nợ theo nợ / sao NGAY SAU giao dịch đó, suy ngược từ nợ / sao hiện tại (`noNay`, `saoNay`) trừ dần các dòng mới hơn.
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
  ds.forEach((t, j) => {
    const x = ds[j + 1];
    if (t.loai !== "tra_no" || !(t.delta < 0) || !x || !(x.delta > 0) || x.loai === "tra_no" || x.loai === "vay" || cong.has(x.id)) return;
    if (t.lyDo !== `Trả nợ ${-t.delta} sao · ${x.lyDo}`.slice(0, 120) || Math.abs(ms(t) - ms(x)) >= 2000) return;
    traDaGhep.add(t.id);
    cong.set(x.id, { tra: -t.delta, cau: cauTraNo({ traNo: -t.delta, no: noSau[j], sao: saoSau[j] })! });
  });
  return { cong, traDaGhep };
}
