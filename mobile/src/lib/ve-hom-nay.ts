// #1433: chạm «Đổi bé ở Hôm nay» ⇒ mở tab Hôm nay (bé đang chọn giữ nguyên — kho chung lib/be-dang-chon), không chồng thêm màn.
import { router } from "expo-router";

/** `tuTab`: gọi từ trong một tab ⇒ `navigate` đổi tab. Từ màn ngăn xếp (Giao việc, Thêm quà) ⇒ `dismissTo` lùi về nhóm tab đã có
 *  (`navigate` ở đó đẩy THÊM một bản nhóm tab — xem nv-tab › xemViecCuaCon). */
export const veHomNay = (tuTab: boolean) => { if (tuTab) router.navigate("/hom-nay"); else router.dismissTo("/hom-nay"); };
