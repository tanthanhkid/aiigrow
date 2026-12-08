// #1054: hook bé đang chọn dùng chung cho tab Việc & quà · App & web · Báo cáo (kho + luật chọn: chon-be.ts).
import { useEffect, useState, useSyncExternalStore } from "react";
import { chonBe, datBeDangChon, docBeDangChon, ngheBeDangChon } from "./chon-be";

/** `vao` = ?con= của route, `nonce` = tham số buộc áp lại cùng ?con= (chip «Chặn» Hôm nay). Trả [bé hiện, đổi bé]. */
export function useBeDangChon(ds: readonly { id: string }[] | undefined, vao?: string, nonce?: string): [string | null, (id: string) => void] {
  const luu = useSyncExternalStore(ngheBeDangChon, docBeDangChon, docBeDangChon);
  // ?con= mới (mở từ màn của một bé) thắng lựa chọn cũ; chip đổi sau đó thì chip thắng (bỏ ?con= đã áp)
  const khoa = vao ? `${vao}|${nonce ?? ""}` : null;
  const [ap, setAp] = useState<{ khoa: string | null; id: string | null }>({ khoa: null, id: null });
  if (khoa !== ap.khoa) setAp({ khoa, id: vao ?? null });
  // đã thành bé dùng chung (hoặc bé không còn trong nhà) ⇒ thôi giữ riêng: tab khác đổi bé thì tab này theo
  else if (ap.id && ds && (luu === ap.id || !ds.some((c) => c.id === ap.id))) setAp({ khoa, id: null });
  const hien = chonBe(ds, (ap.khoa === khoa ? ap.id : vao) ?? undefined, luu);
  // bé đang hiện là bé dùng chung (tab khác, tải lại trang thấy cùng bé); bé đã lưu bị xoá ⇒ lưu luôn bé đầu
  useEffect(() => { if (hien) datBeDangChon(hien); }, [hien]);
  const doi = (id: string) => { setAp((a) => ({ ...a, id: null })); datBeDangChon(id); };
  return [hien, doi];
}
