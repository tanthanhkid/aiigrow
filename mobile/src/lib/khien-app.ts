// #1071 — nối module native `aiigrow-khien` vào chế độ máy Con: một bộ nhịp dùng chung cho cả app (ghép, TreProvider, màn Ba Mẹ chọn app).
// Bản không bật AIIGROW_KHIEN / Android / web: module trả `coKhien=false` ⇒ mọi lời gọi không làm gì (giữ hành vi cũ).
import { Platform } from "react-native";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import * as Khien from "../../modules/aiigrow-khien";
import { GOC } from "./api";
import { kid, may } from "./api-tre";
import { taoNhipKhien } from "./khien-tre";
import { boViec, ketQuaBao, ketThucBao, themBao, type BaoBaMe, type KetQuaBao } from "./ma-ba-me";

export { Khien };
export const coKhien = Khien.coKhien;

export const nhipKhien = taoNhipKhien({
  khien: Khien,
  mayChu: GOC,
  layToken: () => may.lay(),
  coPhienCon: () => kid.co(),
  // máy bị gỡ ⇒ quên cả phiên bé (ghép lại phải chọn tên + PIN) rồi về màn ghép
  // daGo (Ba Mẹ gỡ máy) ⇒ datMay(null) gỡ khiên; 401 ⇒ chỉ xoá token JS (native tự gỡ khiên, giữ app đã chọn tới khi ghép lại)
  veGhep: (daGo) => { void Promise.allSettled([may.dat(null, { chiMay: !daGo }), kid.dat(null)]).then(() => router.replace("/tre/ghep")); },
  // chờ màn sau đăng nhập (vao ⇒ replace /tre/nha) xong rồi mới mở màn xin, không bị thay mất
  moMan: (d) => { setTimeout(() => router.push(d as never), 800); },
  bayGio: () => Date.now(),
  hen: (fn, ms) => { const t = setInterval(fn, ms); return () => clearInterval(t); },
});

// token máy ⇒ Keychain native (ghép, mở app có token cũ); null ⇒ gỡ khiên, dừng lịch
if (coKhien) may.nghe((t) => { void nhipKhien.datMay(t); });
// 401 ở lời gọi khác nhịp (bé mở màn nhiệm vụ…): token native còn đó ⇒ một lượt nhịp native tự nhận 401 và gỡ khiên; không chờ BGTask
if (coKhien) may.ngheMat(() => { void Khien.dongBo("tay"); });
// #1096: đăng nhập bé / khoá lại / đăng xuất đã qua máy chủ ⇒ việc phiên làm lúc mất mạng (khoa_lai…) đã cũ, không phát lại đá bé vừa vào
const DUONG_PHIEN = new Set(["dang-nhap-be", "khoa-lai", "dang-xuat", "ba-me-mo", "ba-me-dang-xuat"]);
if (coKhien) may.ngheXong((d) => { if (DUONG_PHIEN.has(d)) void Khien.boViecPhienCho(); });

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
// Mọi lần đọc / ghi hàng đợi đi qua MỘT chuỗi nối tiếp (`lamHang`) — việc thêm trong lúc đang báo không bị ghi đè.
const KHOA_BAO = "aiig_bao_ba_me";
let dsBao: BaoBaMe[] | null = null;
let hang: Promise<unknown> = Promise.resolve();
let dangGuiBao: Promise<void> | null = null;
function lamHang<T>(f: (ds: BaoBaMe[]) => BaoBaMe[] | null, tra: (ds: BaoBaMe[]) => T): Promise<T> {
  const p = hang.then(async () => {
    if (!dsBao) { try { const v = await SecureStore.getItemAsync(KHOA_BAO); dsBao = v ? (JSON.parse(v) as BaoBaMe[]) : []; } catch { dsBao = []; } }
    const moi = f(dsBao);
    if (moi) {
      dsBao = moi;
      try { if (moi.length) await SecureStore.setItemAsync(KHOA_BAO, JSON.stringify(moi)); else await SecureStore.deleteItemAsync(KHOA_BAO); } catch { /* giữ trong bộ nhớ */ }
    }
    return tra(dsBao);
  });
  hang = p.catch(() => {});
  return p;
}
const thanBao = (x: BaoBaMe): [string, Record<string, unknown>] =>
  x.loai === "mo" ? ["ba-me-mo-offline", { ma: x.ma, luc: x.luc, moLuc: x.moLuc, phut: x.phut, ...(x.ketThuc ? { ketThuc: x.ketThuc } : {}) }]
    : ["ba-me-go-may", { offline: true, ma: x.ma, luc: x.luc }];

type ViecMoi = BaoBaMe extends infer X ? (X extends BaoBaMe ? Omit<X, "id"> : never) : never;
/** Ghi một việc chờ báo (chỉ bản có khiên — iPhone). */
export async function themBaoBaMe(x: ViecMoi): Promise<void> {
  if (!coKhien) return;
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await lamHang((ds) => themBao(ds, { ...x, id } as BaoBaMe), () => undefined);
}

/** «Kết thúc phiên»: khiên áp lại ngay tại máy (mất mạng: native xếp khoa-lai chờ mạng; có mạng: khoa-lai đã gửi, chỉ hết phiên offline
 *  tại máy nếu có); lượt mở offline chưa báo mang mốc kết thúc. */
export async function ketThucPhienBaMe(o: { matMang: boolean }): Promise<void> {
  if (!coKhien) return;
  await Khien.ketThucBaMeOffline(o.matMang ? {} : { xepKhoaLai: false, chiPhienOffline: true });
  const tk = may.lay();
  if (tk) await lamHang((ds) => ketThucBao(ds, tk, new Date().toISOString()), () => undefined);
  void guiBaoBaMe();
}

/** «Kết thúc phiên» có mạng: TRƯỚC khi gửi khoa-lai, gắn mốc kết thúc vào lượt mở offline chưa báo và chờ lượt báo đang chạy xong — báo mở
 *  không tới máy chủ SAU khoa-lai (bật lại «Ba Mẹ dùng»). */
export async function choBaoTruocKetThuc(): Promise<void> {
  if (!coKhien) return;
  const tk = may.lay();
  if (tk) await lamHang((ds) => ketThucBao(ds, tk, new Date().toISOString()), () => undefined);
  await dangGuiBao?.catch(() => {});
}

async function guiMot(x: BaoBaMe): Promise<KetQuaBao> {
  const [duong, than] = thanBao(x);
  let st = 0;
  try {
    const r = await fetch(`${GOC}/api/device/${duong}`, { method: "POST", body: JSON.stringify(than),
      headers: { "content-type": "application/json", authorization: `Bearer ${x.token}` } });
    st = r.status;
  } catch { st = 0; }
  return ketQuaBao(st);
}

/** Báo các việc chờ (vào /tre, về tiền cảnh, mỗi phút). Đang báo ⇒ dùng chung lượt đang chạy, lượt đó báo cả việc thêm sau. */
export function guiBaoBaMe(): Promise<void> {
  if (!coKhien) return Promise.resolve();
  dangGuiBao ??= (async () => {
    try {
      let dongBoLai = false;
      for (;;) {
        const x = await lamHang(() => null, (ds) => ds[0]);
        if (!x) break;
        const kq = await guiMot(x);
        if (kq === "giu") break;
        await lamHang((ds) => boViec(ds, x), () => undefined);
        if (x.loai === "mo" && x.token === may.lay()) {
          // máy chủ từ chối lượt mở (mã sai / quá hạn) ⇒ máy cũng kết thúc phiên Ba Mẹ offline (nếu còn), không mở tới hạn
          if (kq === "bo") await Khien.ketThucBaMeOffline({ xepKhoaLai: false, chiPhienOffline: true });
          dongBoLai = true;
        }
      }
      if (dongBoLai) void nhipKhien.dongBo("tay");     // khiên theo máy chủ
    } finally { dangGuiBao = null; }
  })();
  return dangGuiBao;
}
