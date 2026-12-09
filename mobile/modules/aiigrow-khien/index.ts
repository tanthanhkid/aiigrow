// Module native `aiigrow-khien` (#1070): Screen Time cho chế độ máy Con trên iPhone/iPad — xin quyền, token máy, một lượt đồng bộ
// `nhip` + áp khiên, chọn app (FamilyActivityPicker), đồng bộ nền (BGAppRefreshTask, đăng ký trong native).
// Android / web / bản iOS không bật AIIGROW_KHIEN: không có module native ⇒ giá trị trung tính (src/vo.ts).
import { requireOptionalNativeModule } from "expo";

import { taoKhien, type BanNative } from "./src/vo.ts";

export type { KetQuaDongBo, Khien, KiemBaMe, NguonDongBo, NhanChon, Quyen, SoApp, XinTuManChan } from "./src/vo.ts";

const khien = taoKhien(requireOptionalNativeModule<BanNative>("AiigrowKhien"));

export const coKhien = khien.coKhien;
export const trangThaiQuyen = khien.trangThaiQuyen;
export const xinQuyen = khien.xinQuyen;
export const xinQuyenChiTiet = khien.xinQuyenChiTiet;
export const datMay = khien.datMay;
export const dongBo = khien.dongBo;
export const apLai = khien.apLai;
export const soApp = khien.soApp;
export const moChonApp = khien.moChonApp;
export const layXinTuManChan = khien.layXinTuManChan;
export const kiemMaBaMeOffline = khien.kiemMaBaMeOffline;
export const moChoBaMeOffline = khien.moChoBaMeOffline;
export const ketThucBaMeOffline = khien.ketThucBaMeOffline;
export const ghiMaBaMeDaDung = khien.ghiMaBaMeDaDung;
export const boViecPhienCho = khien.boViecPhienCho;
export const phienBaMeOffline = khien.phienBaMeOffline;
