// #1054 / #1134: hook bé đang chọn dùng chung cho Hôm nay · Việc & quà · App & web · Báo cáo · Chờ duyệt (kho + luật chọn: chon-be.ts).
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { useFocusEffect, useNavigation } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { camKhoBen, chonBe, datBeDangChon, datCaNha, docBeDangChon, docCaNha, ngheBeDangChon } from "./chon-be";

// app (không localStorage): nhớ bé qua lần mở lại app bằng SecureStore — cắm một lần khi module nạp
if (Platform.OS !== "web") {
  void camKhoBen({ doc: (k) => SecureStore.getItemAsync(k), ghi: (k, v) => SecureStore.setItemAsync(k, v) });
}

/** «Cả nhà» dùng chung (Chờ duyệt): [đang xem cả nhà, bật/tắt]. Bật không xoá bé đang chọn. */
export function useCaNha(): [boolean, (bat: boolean) => void] {
  return [useSyncExternalStore(ngheBeDangChon, docCaNha, docCaNha), datCaNha];
}

/** `vao` = ?con= của route, `nonce` = tham số buộc áp lại cùng ?con= (chip «Chặn» Hôm nay). Trả [bé hiện, đổi bé].
 *  Chỉ ghi kho khi Ba Mẹ chạm chip hoặc khi áp ?con= hợp lệ — KHÔNG ghi bé đầu dự phòng (tab còn danh sách cũ chưa có bé mới sẽ đè lựa chọn đúng). */
export function useBeDangChon(ds: readonly { id: string }[] | undefined, vao?: string, nonce?: string): [string | null, (id: string) => void] {
  const nav = useNavigation();
  const luu = useSyncExternalStore(ngheBeDangChon, docBeDangChon, docBeDangChon);
  // ?con= mới (mở từ màn của một bé) thắng lựa chọn cũ; chip đổi sau đó thì chip thắng (bỏ ?con= đã áp)
  const khoa = vao ? `${vao}|${nonce ?? ""}` : null;
  const [ap, setAp] = useState<{ khoa: string | null; id: string | null; luu0?: string | null }>({ khoa: null, id: null });
  if (khoa !== ap.khoa) setAp({ khoa, id: vao ?? null, luu0: luu });
  // đã thành bé dùng chung ⇒ thôi giữ riêng: tab khác đổi bé thì tab này theo. ?con= chưa có trong danh sách (tab còn danh sách cũ, bé vừa
  // thêm) thì vẫn giữ chờ danh sách mới; bé đã xoá thì chonBe tự bỏ qua.
  // Ba Mẹ chọn bé khác (kho đổi) trong lúc ?con= còn chờ ⇒ lựa chọn mới thắng, bỏ ?con= đang chờ.
  else if (ap.id && (luu === ap.id || luu !== ap.luu0)) setAp({ khoa, id: null });
  const hien = chonBe(ds, (ap.khoa === khoa ? ap.id : vao) ?? undefined, luu);
  const apHopLe = !!ap.id && ap.khoa === khoa && !!ds?.some((c) => c.id === ap.id);
  useEffect(() => { if (apHopLe && ap.id) datBeDangChon(ap.id); }, [apHopLe, ap.id]);
  // ?con= trên đường dẫn của CHÍNH tab này theo bé đang hiện (đổi bé ở tab khác / chip) ⇒ F5 không đưa bé cũ trở lại.
  // Chỉ khi tab đang mở (useFocusEffect) và ?con= là bé có thật trong danh sách (không đè theo danh sách cũ).
  const lechDuong = !!vao && !ap.id && ap.khoa === khoa && !!hien && hien !== vao && !!ds?.some((c) => c.id === vao);
  useFocusEffect(useCallback(() => { if (lechDuong && hien) nav.setParams({ con: hien } as never); }, [lechDuong, hien, nav]));
  const doi = (id: string) => { setAp((a) => ({ ...a, id: null })); datBeDangChon(id); };
  return [hien, doi];
}
