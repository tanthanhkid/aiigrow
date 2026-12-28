// #1460: lấy hình cho màn «Khoe Ba Mẹ» — chụp hoặc chọn từ thư viện, rồi nén lại thành JPEG ≤ 300 KB, cạnh dài ≤ 1280. Vẽ lại hình khi nén ⇒ tệp gửi đi
// không còn EXIF (vị trí, tên máy). App: expo-image-picker (iPhone chọn hình HEIC được, nén ra JPEG). Web: tệp từ hai ô chọn tệp của gui-hinh.tsx.
import { napThuVienAnh } from "./anh-con";
import { conCho, duNhe, MUC_NEN, nhanHinh, thuNho } from "./anh-bang-chung";
import type { AnhNop } from "./api-tre";

export type NguonHinh = NonNullable<AnhNop["nguon"]>;
/** `hong` = số hình không mở được · `trung` = hình đã có trong bài · `bo` = số hình chọn thừa so với ô còn trống. */
export type KetQuaLay = { hinh: AnhNop[]; hong: number; trung: number; bo: number };

async function nenHet<T>(ds: readonly T[], daCo: readonly string[], nguon: NguonHinh, nen: (x: T) => Promise<string>): Promise<KetQuaLay> {
  const { moi, ...so } = await nhanHinh(ds, daCo, nen);
  return { hinh: moi.map((base64) => ({ mime: "image/jpeg", base64, nguon })), ...so };
}

/** Đọc nội dung tệp rồi dựng Blob không kèm kiểu tệp khai báo: trình duyệt chỉ nhận khi nội dung đúng là hình điểm ảnh (SVG / HTML đội lốt hình ⇒ hỏng). */
const nenTep = async (f: File) => nenBlob(new Blob([await f.arrayBuffer()]));
const nenBlob = (b: Blob) => new Promise<string>((ok, hong) => {
  const url = URL.createObjectURL(b);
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

/** Web: các tệp vừa chọn / vừa chụp. `daCo` = các hình (base64) đang có. */
export const layTuTep = (tep: readonly File[], daCo: readonly string[], nguon: NguonHinh) => nenHet(tep, daCo, nguon, nenTep);

/** App: mở camera hoặc thư viện của máy. Con huỷ ⇒ không có hình nào. Không cho quyền / máy không mở được ⇒ ném câu hướng dẫn cho con. */
export async function layTuMay(nguon: NguonHinh, daCo: readonly string[]): Promise<KetQuaLay> {
  const [ImagePicker, ImageManipulator] = await napThuVienAnh().catch(() => { throw new Error("Chưa lấy được hình. Con thử lại nhé."); });
  const chung = { mediaTypes: ["images" as const], quality: 1, base64: false, exif: false };
  let r: import("expo-image-picker").ImagePickerResult;
  if (nguon === "chup") {
    const q = await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
    if (!q?.granted) throw new Error("Con chưa được dùng camera. Nhờ Ba Mẹ mở quyền Camera cho AiiGrow trong Cài đặt máy. Con vẫn chọn hình từ thư viện được.");
    r = await ImagePicker.launchCameraAsync({ ...chung, cameraType: ImagePicker.CameraType.back })
      .catch(() => { throw new Error("Máy chưa mở được camera. Con chọn hình từ thư viện nhé."); });
  } else {
    const cho = conCho(daCo.length);
    // một ô trống ⇒ chế độ chọn một hình (bộ chọn hình của Android không nhận giới hạn 1 ở chế độ chọn nhiều)
    r = await ImagePicker.launchImageLibraryAsync({ ...chung, ...(cho > 1 ? { allowsMultipleSelection: true, selectionLimit: cho, orderedSelection: true } : {}) })
      .catch((e: unknown) => {                                  // hình hỏng / chưa tải về từ iCloud… cũng ném ở đây ⇒ chỉ nói về quyền khi đúng là lỗi quyền
        throw new Error(/permission/i.test(e instanceof Error ? e.message : "")
          ? "Chưa mở được thư viện hình. Nhờ Ba Mẹ mở quyền Ảnh cho AiiGrow trong Cài đặt máy. Con vẫn chụp hình được."
          : "Chưa lấy được hình, con chọn hình khác nhé.");
      });
  }
  if (r.canceled) return { hinh: [], hong: 0, trung: 0, bo: 0 };
  return nenHet(r.assets, daCo, nguon, async (a) => {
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
