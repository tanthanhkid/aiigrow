// #1054: thông báo / «Cần Ba Mẹ để ý» mở Chờ duyệt kèm ?xin=<id lời xin> | ?nop=<id bài nộp> | ?qua=<id quà chờ trao> ⇒ cuộn tới, làm nổi đúng mục.
// Không còn (đã trả lời / hết hạn / Ba Mẹ kia xử lý) ⇒ nói rõ, không mở lặng lẽ mục khác. Thuần để test.
export type DichCho = { loai: "xin" | "nop" | "qua"; id: string };
type CoId = { id: string; child_id: string };

export function dichTuThamSo(p: { xin?: string | string[]; nop?: string | string[]; qua?: string | string[] }): DichCho | null {
  const mot = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v) || null;
  const xin = mot(p.xin), nop = mot(p.nop), qua = mot(p.qua);
  return xin ? { loai: "xin", id: xin } : nop ? { loai: "nop", id: nop } : qua ? { loai: "qua", id: qua } : null;
}

/** Mục đang hiện ứng với đích (lời xin gộp nhiều lần ⇒ tìm trong `gop_ids`), hoặc null nếu không còn chờ. */
export function timDich(cd: { yeuCau: (CoId & { gop_ids?: string[] })[]; nhiemVu: CoId[]; phieu?: CoId[] }, dich: DichCho): CoId | null {
  if (dich.loai === "xin") return cd.yeuCau.find((y) => y.id === dich.id || !!y.gop_ids?.includes(dich.id)) ?? null;
  if (dich.loai === "nop") return cd.nhiemVu.find((x) => x.id === dich.id) ?? null;
  return (cd.phieu ?? []).find((x) => x.id === dich.id) ?? null;
}

export const CAU_KHONG_CON: Record<DichCho["loai"], string> = {
  xin: "Lời xin này đã được trả lời hoặc đã hết hạn — không còn chờ Ba Mẹ.",
  nop: "Việc này đã được duyệt hoặc không còn chờ Ba Mẹ.",
  qua: "Quà này đã được trao hoặc đã huỷ — không còn chờ Ba Mẹ.",
};
