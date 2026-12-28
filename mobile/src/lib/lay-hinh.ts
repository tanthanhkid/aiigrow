// #1460: lấy hình cho màn «Khoe Ba Mẹ» — chụp hoặc chọn từ thư viện, rồi nén lại thành JPEG ≤ 300 KB, cạnh dài ≤ 1280. Vẽ lại hình khi nén ⇒ tệp gửi đi
// không còn EXIF (vị trí, tên máy). App: expo-image-picker (iPhone chọn hình HEIC được, nén ra JPEG). Web: tệp từ hai ô chọn tệp của gui-hinh.tsx.
import { napThuVienAnh } from "./anh-con";
import { conCho, duNhe, MUC_NEN, thuNho } from "./anh-bang-chung";
import type { AnhNop } from "./api-tre";

export type NguonHinh = NonNullable<AnhNop["nguon"]>;
/** `hong` = số hình không mở được · `bo` = số hình chọn thừa so với ô còn trống. */
export type KetQuaLay = { hinh: AnhNop[]; hong: number; bo: number };

/** Nén lần lượt (không song song: hình 12 MB giải mã tốn bộ nhớ); hình hỏng thì bỏ qua, giữ thứ tự các hình còn lại. */
async function nenHet<T>(ds: readonly T[], da: number, nguon: NguonHinh, nen: (x: T) => Promise<string>): Promise<KetQuaLay> {
  const nhan = ds.slice(0, conCho(da));
  const hinh: AnhNop[] = [];
  for (const x of nhan) {
    try { hinh.push({ mime: "image/jpeg", base64: await nen(x), nguon }); } catch { /* đếm ở `hong` */ }
  }
  return { hinh, hong: nhan.length - hinh.length, bo: ds.length - nhan.length };
}

const nenTep = (f: File) => new Promise<string>((ok, hong) => {
  const url = URL.createObjectURL(f);
  const img = document.createElement("img");
  img.onload = () => {
    URL.revokeObjectURL(url);
    const w = img.naturalWidth, h = img.naturalHeight;
    const cv = document.createElement("canvas"), ve = cv.getContext("2d");
    if (!w || !h || !ve) { hong(new Error("hinh")); return; }
    for (const [canh, chat] of MUC_NEN) {
      const ti = Math.min(1, canh / Math.max(w, h));
      cv.width = Math.max(1, Math.round(w * ti));
      cv.height = Math.max(1, Math.round(h * ti));
      ve.fillStyle = "#fff";                                  // hình nền trong suốt (PNG) ⇒ nền trắng, không thành đen
      ve.fillRect(0, 0, cv.width, cv.height);
      ve.drawImage(img, 0, 0, cv.width, cv.height);
      const b64 = cv.toDataURL("image/jpeg", chat).split(",")[1] ?? "";
      if (duNhe(b64)) { ok(b64); return; }
    }
    hong(new Error("hinh"));
  };
  img.onerror = () => { URL.revokeObjectURL(url); hong(new Error("hinh")); };
  img.src = url;
});

/** Web: các tệp vừa chọn / vừa chụp. `da` = số hình đang có. */
export const layTuTep = (tep: readonly File[], da: number, nguon: NguonHinh) => nenHet(tep, da, nguon, nenTep);

/** App: mở camera hoặc thư viện của máy. Con huỷ ⇒ không có hình nào. Không cho quyền / máy không mở được ⇒ ném câu hướng dẫn cho con. */
export async function layTuMay(nguon: NguonHinh, da: number): Promise<KetQuaLay> {
  const [ImagePicker, ImageManipulator] = await napThuVienAnh().catch(() => { throw new Error("Chưa lấy được hình. Con thử lại nhé."); });
  const chung = { mediaTypes: ["images" as const], quality: 1, base64: false, exif: false };
  let r: import("expo-image-picker").ImagePickerResult;
  if (nguon === "chup") {
    const q = await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
    if (!q?.granted) throw new Error("Con chưa được dùng camera. Nhờ Ba Mẹ mở quyền Camera cho AiiGrow trong Cài đặt máy. Con vẫn chọn hình từ thư viện được.");
    r = await ImagePicker.launchCameraAsync({ ...chung, cameraType: ImagePicker.CameraType.back })
      .catch(() => { throw new Error("Máy chưa mở được camera. Con chọn hình từ thư viện nhé."); });
  } else {
    const cho = conCho(da);
    // một ô trống ⇒ chế độ chọn một hình (bộ chọn hình của Android không nhận giới hạn 1 ở chế độ chọn nhiều)
    r = await ImagePicker.launchImageLibraryAsync({ ...chung, ...(cho > 1 ? { allowsMultipleSelection: true, selectionLimit: cho, orderedSelection: true } : {}) })
      .catch(() => { throw new Error("Chưa mở được thư viện hình. Nhờ Ba Mẹ mở quyền Ảnh cho AiiGrow trong Cài đặt máy. Con vẫn chụp hình được."); });
  }
  if (r.canceled) return { hinh: [], hong: 0, bo: 0 };
  return nenHet(r.assets, da, nguon, async (a) => {
    let w = a.width, h = a.height;
    for (const [canh, compress] of MUC_NEN) {
      const nen = () => { const c = thuNho(w, h, canh);
        return ImageManipulator.manipulateAsync(a.uri, c ? [{ resize: c }] : [], { compress, format: ImageManipulator.SaveFormat.JPEG, base64: true }); };
      let kq = await nen();
      // máy không cho biết cỡ, hoặc cho cỡ trước khi xoay ⇒ cạnh dài còn vượt: thu lại theo cỡ thật
      if (Math.max(kq.width, kq.height) > canh) { w = kq.width; h = kq.height; kq = await nen(); }
      if (kq.base64 && duNhe(kq.base64)) return kq.base64;
    }
    throw new Error("hinh");
  });
}
