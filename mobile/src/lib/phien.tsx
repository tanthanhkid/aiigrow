// Phiên Ba Mẹ: nạp token lúc mở app; hết phiên (401) ⇒ về màn Chào. Đăng nhập / đăng ký xong gọi `vao(token)`.
// #1076: máy có token thiết bị (máy của con) ⇒ phiên Ba Mẹ chỉ là phiên TẠM (lib/phien-tam.ts): mở app còn sót thì bỏ, đang dùng thì tự thoát
// sau 15 phút / khi rời app, «Về chế độ Con» (veCon) thoát ngay; thoát xong về /tre, huỷ push Ba Mẹ trên máy.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { router } from "expo-router";
import { bm } from "./api";
import { may } from "./api-tre";
import { tokenPushCanHuy } from "./push-tb";
import { boPhienKhiMo, HAN_PHIEN_TAM_MS, laPhienTam, phienTamHet } from "./phien-tam";

/** ra({ daXoa: true }): tài khoản vừa bị xoá trên máy chủ (phiên đã mất) ⇒ không gọi dang-xuat, chỉ xoá token trên máy. */
/** vao(token, moi?, den?): `den` = đường vào sau khi có phiên (thiết kế 05/11: nhánh được mời ⇒ /moi/vao); không có ⇒ như cũ. */
/** tam: phiên Ba Mẹ trên máy của con (#1076); veCon(): thoát phiên tạm, về /tre. */
type Phien = { san: boolean; co: boolean; tam: boolean; vao: (token: string, moi?: boolean, den?: string) => Promise<void>; ra: (o?: { daXoa?: boolean }) => Promise<void>;
  veCon: () => Promise<void> };
const Ctx = createContext<Phien>({ san: false, co: false, tam: false, vao: async () => {}, ra: async () => {}, veCon: async () => {} });

const cho = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Bỏ phiên Ba Mẹ đang có token: huỷ push (tìm token push của máy nếu chưa biết) + đăng xuất trên máy chủ, rồi xoá token trên máy.
 * Mỗi lời gọi PHÁT ĐI khi token còn (header lấy lúc gọi), có hạn chờ — mất mạng / máy chủ chậm không giữ nút Đăng xuất / màn mở app. */
async function boPhien(o: { daXoa?: boolean; timPush?: boolean }) {
  const tp = await Promise.race([tokenPushCanHuy(!!o.daXoa, !!o.timPush), cho(1500).then(() => null)]);
  if (tp) await Promise.race([bm.goi("thong-bao/push-token/huy", { token: tp }).catch(() => {}), cho(1500)]);   // tối đa còn một push thừa, máy chủ tự xoá token chết
  if (!o.daXoa) await Promise.race([bm.goi("dang-xuat", {}).catch(() => {}), cho(2500)]);                       // đã phát kèm token dù hết hạn chờ
  await bm.dat(null).catch(() => {});
}
/** Về màn Con: bỏ các màn Ba Mẹ còn trong ngăn (vuốt / nút lùi không quay lại được), rồi /tre. */
function veTre() {
  try { if (router.canDismiss()) router.dismissAll(); } catch { /* ngăn rỗng */ }
  router.replace("/tre");
}

export function PhienProvider({ children }: { children: ReactNode }) {
  const [san, setSan] = useState(false);
  const [co, setCo] = useState(false);
  const veTreKhiDung = useRef(false);
  const batDau = useRef<number | null>(null);                 // lúc phiên tạm bắt đầu (đăng nhập trên máy của con)
  useEffect(() => {
    void (async () => {
      try {
        const [t, m] = await Promise.all([bm.nap(), may.nap().catch(() => null)]);   // nap không ném: đọc khoá máy lỗi ⇒ null (api.ts › kho.doc)
        // #1076: phiên Ba Mẹ còn sót trên máy của con (lần trước đăng nhập rồi tắt app / tải lại trang) ⇒ bỏ, không vào thẳng app Ba Mẹ;
        // mở thẳng một màn Ba Mẹ (tải lại /hom-nay, link sâu) ⇒ đưa về /tre sau khi dựng màn
        if (boPhienKhiMo(!!t, !!m)) { await boPhien({ timPush: true }); setCo(false); veTreKhiDung.current = true; } else setCo(!!t);
      } catch { setCo(false); }
      finally { setSan(true); }                                // lỗi đọc / xoá khoá máy không được để màn trắng mãi
    })();
    bm.onHetPhien(() => { setCo(false); if (may.co()) veTre(); else router.replace("/chao"); });
  }, []);
  const vao = useCallback(async (t: string, moi?: boolean, den?: string) => {
    await bm.dat(t);
    batDau.current = Date.now();
    setCo(true);
    router.replace((den ?? (moi ? "/thiet-lap/ten-con" : "/")) as never);
  }, []);
  const ra = useCallback(async (o?: { daXoa?: boolean }) => {
    const tam = may.co();
    await boPhien({ daXoa: o?.daXoa, timPush: tam });
    batDau.current = null;
    setCo(false);
    if (tam) veTre(); else router.replace("/chao");
  }, []);
  // effect của cha chạy sau khi Stack con đã dựng (cùng lượt san = true) ⇒ điều hướng được
  useEffect(() => {
    if (!san || !veTreKhiDung.current) return;
    veTreKhiDung.current = false;
    const hen = setTimeout(() => { if (!/^\/tre(\/|$)/.test(globalThis.location?.pathname ?? "")) veTre(); }, 0);
    return () => clearTimeout(hen);
  }, [san]);
  const veCon = useCallback(() => ra(), [ra]);
  const tam = laPhienTam(co, may.co());
  // Phiên tạm: hẹn mốc 15 phút; rời app ⇒ ghi lúc rời, quay lại xét (timer JS có thể dừng khi app ở nền nên xét lại lúc «active»)
  useEffect(() => {
    if (!tam) return;
    const bd = batDau.current ?? (batDau.current = Date.now());
    let roi: number | null = null, xong = false;
    const xet = () => { if (!xong && phienTamHet(bd, Date.now(), roi)) { xong = true; void ra(); } };
    const hen = setTimeout(xet, Math.max(0, bd + HAN_PHIEN_TAM_MS - Date.now()));
    const s = AppState.addEventListener("change", (tt) => {
      if (tt === "background") { if (roi === null) roi = Date.now(); }
      else if (tt === "active") { xet(); roi = null; }
    });
    return () => { xong = true; clearTimeout(hen); s.remove(); };
  }, [tam, ra]);
  // Chưa nạp xong token thì chưa dựng màn: mở thẳng một đường dẫn (tải lại trang web, link sâu) không được gọi API khi chưa có Bearer.
  return <Ctx.Provider value={{ san, co, tam, vao, ra, veCon }}>{san ? children : null}</Ctx.Provider>;
}

export const usePhien = () => useContext(Ctx);
