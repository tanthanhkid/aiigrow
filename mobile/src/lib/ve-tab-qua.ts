// #1163: các màn con của tab Quà Ba Mẹ (Danh sách quà, Thêm quà, Sửa quà / Tự đặt quà nhà) lùi hoặc lưu xong thì về thẳng tab «Việc & quà › Quà»
// của đúng bé — không dừng lại ở màn trung gian. Còn màn để lùi ⇒ dismissTo (đóng các màn phía trên, tab Quà có sẵn thì dùng lại); mở thẳng ⇒ replace.
import { router } from "expo-router";

/** Đường tới tab Quà (phần «Quà» của Việc & quà), kèm bé đang xem nếu có. */
export const duongTabQua = (con?: string | null) => ({ pathname: "/diem-qua", params: { phan: "qua", ...(con ? { con } : {}) } }) as const;

export function veTabQua(con?: string | null) {
  const h = duongTabQua(con) as never;
  if (router.canGoBack()) router.dismissTo(h);
  else router.replace(h);
}
