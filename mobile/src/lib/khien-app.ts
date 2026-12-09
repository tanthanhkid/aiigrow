// #1071 — nối module native `aiigrow-khien` vào chế độ máy Con: một bộ nhịp dùng chung cho cả app (ghép, TreProvider, màn Ba Mẹ chọn app).
// Bản không bật AIIGROW_KHIEN / Android / web: module trả `coKhien=false` ⇒ mọi lời gọi không làm gì (giữ hành vi cũ).
import { Platform } from "react-native";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import * as Khien from "../../modules/aiigrow-khien";
import { GOC } from "./api";
import { kid, may } from "./api-tre";
import { taoNhipKhien } from "./khien-tre";
import { guiLanLuot, ketQuaBao, ketThucBao, themBao, type BaoBaMe } from "./ma-ba-me";

export { Khien };
export const coKhien = Khien.coKhien;

export const nhipKhien = taoNhipKhien({
  khien: Khien,
  mayChu: GOC,
  layToken: () => may.lay(),
  coPhienCon: () => kid.co(),
  // máy bị gỡ ⇒ quên cả phiên bé (ghép lại phải chọn tên + PIN) rồi về màn ghép
  // daGo (Ba Mẹ gỡ máy) ⇒ datMay(null) gỡ khiên; 401 ⇒ chỉ xoá token JS (native giữ kế hoạch + app đã chọn tới khi ghép lại)
  veGhep: (daGo) => { void Promise.allSettled([may.dat(null, { chiMay: !daGo }), kid.dat(null)]).then(() => router.replace("/tre/ghep")); },
  // chờ màn sau đăng nhập (vao ⇒ replace /tre/nha) xong rồi mới mở màn xin, không bị thay mất
  moMan: (d) => { setTimeout(() => router.push(d as never), 800); },
  bayGio: () => Date.now(),
  hen: (fn, ms) => { const t = setInterval(fn, ms); return () => clearInterval(t); },
});

// token máy ⇒ Keychain native (ghép, mở app có token cũ); null ⇒ gỡ khiên, dừng lịch
if (coKhien) may.nghe((t) => { void nhipKhien.datMay(t); });

/** Xin quyền thông báo sau khi có quyền Thời gian sử dụng: nút trên màn chặn gửi thông báo cục bộ để mở màn xin. Không hỏi được ⇒ bỏ qua. */
export async function xinQuyenThongBao(): Promise<void> {
  if (!coKhien || Platform.OS !== "ios") return;
  try {
    const N = await import("expo-notifications");
    const { status, canAskAgain } = await N.getPermissionsAsync();
    if (status !== "granted" && canAskAgain) await N.requestPermissionsAsync();
  } catch { /* không có thông báo: Con vẫn mở app bằng tay, lượt đồng bộ sau đọc lời xin */ }
}

/** Chạm thông báo «Xin Ba Mẹ…» do ShieldAction gửi (`data.mo = "xin-them-gio"`), kể cả mở app nguội. Trả hàm gỡ. */
export async function ngheThongBaoManChan(): Promise<() => void> {
  if (!coKhien) return () => {};
  try {
    const N = await import("expo-notifications");
    const xu = (r: { notification: { request: { content: { data?: unknown } } } } | null) => {
      if ((r?.notification.request.content.data as { mo?: unknown } | undefined)?.mo === "xin-them-gio") nhipKhien.xemXin();
    };
    try { xu(await N.getLastNotificationResponseAsync()); } catch { /* bỏ qua */ }
    const ng = N.addNotificationResponseReceivedListener(xu);
    return () => ng.remove();
  } catch { return () => {}; }
}

// ---------------------------------------------------------------- #1096 việc Ba Mẹ làm lúc mất mạng (iPhone), có mạng lại báo máy chủ
// Lưu SecureStore (có mã Ba Mẹ + token máy). Báo theo thứ tự làm; mất mạng / máy chủ lỗi tạm ⇒ giữ; 4xx (máy đã gỡ, mã đã dùng…) ⇒ bỏ.
const KHOA_BAO = "aiig_bao_ba_me";
let dsBao: BaoBaMe[] | null = null;
let dangGuiBao: Promise<void> | null = null;
const docBao = async (): Promise<BaoBaMe[]> => {
  if (dsBao) return dsBao;
  try { const v = await SecureStore.getItemAsync(KHOA_BAO); dsBao = v ? (JSON.parse(v) as BaoBaMe[]) : []; } catch { dsBao = []; }
  return dsBao;
};
const ghiBao = async (ds: BaoBaMe[]) => {
  dsBao = ds;
  try { if (ds.length) await SecureStore.setItemAsync(KHOA_BAO, JSON.stringify(ds)); else await SecureStore.deleteItemAsync(KHOA_BAO); } catch { /* giữ trong bộ nhớ */ }
};
const thanBao = (x: BaoBaMe): [string, Record<string, unknown>] =>
  x.loai === "mo" ? ["ba-me-mo-offline", { ma: x.ma, luc: x.luc, moLuc: x.moLuc, phut: x.phut, ...(x.ketThuc ? { ketThuc: x.ketThuc } : {}) }]
    : x.loai === "go" ? ["ba-me-go-may", { offline: true }] : ["khoa-lai", {}];

/** Ghi một việc chờ báo (chỉ bản có khiên — iPhone). */
export async function themBaoBaMe(x: BaoBaMe): Promise<void> {
  if (!coKhien) return;
  await ghiBao(themBao(await docBao(), x));
}

/** «Kết thúc phiên» lúc mất mạng: khiên áp lại ngay tại máy + chờ báo máy chủ. */
export async function ketThucBaMeOffline(): Promise<void> {
  if (!coKhien) return;
  await Khien.ketThucBaMeOffline();
  const tk = may.lay();
  if (tk) await ghiBao(ketThucBao(await docBao(), tk, new Date().toISOString()));
  void guiBaoBaMe();
}

/** Báo các việc chờ (vào /tre, về tiền cảnh, mỗi nhịp). Đang báo ⇒ dùng chung lượt đang chạy. */
export function guiBaoBaMe(): Promise<void> {
  if (!coKhien) return Promise.resolve();
  dangGuiBao ??= (async () => {
    try {
      const ds = await docBao();
      if (!ds.length) return;
      let moXong = false;
      const con = await guiLanLuot(ds, async (x) => {
        const [duong, than] = thanBao(x);
        let st = 0;
        try {
          const r = await fetch(`${GOC}/api/device/${duong}`, { method: "POST", body: JSON.stringify(than),
            headers: { "content-type": "application/json", authorization: `Bearer ${x.token}` } });
          st = r.status;
        } catch { st = 0; }
        const kq = ketQuaBao(st);
        if (kq === "xong" && x.loai !== "go" && x.token === may.lay()) moXong = true;
        return kq;
      });
      await ghiBao(con);
      if (moXong) void nhipKhien.dongBo("tay");     // máy chủ đã biết phiên Ba Mẹ / kết thúc ⇒ khiên theo máy chủ
    } finally { dangGuiBao = null; }
  })();
  return dangGuiBao;
}
