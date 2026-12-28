import { Platform } from "react-native";
import { thuTiengDuoc } from "./web-view";

/** Máy này thu tiếng được không: cần micro + MediaRecorder của trình duyệt. App native chưa có thư viện ghi âm, WebView của AiiGrow Con
 *  (Android) không có quyền micro ⇒ false. */
export const coGhiAm = () => Platform.OS === "web" && typeof (globalThis as { MediaRecorder?: unknown }).MediaRecorder === "function"
  && thuTiengDuoc(!!globalThis.navigator?.mediaDevices?.getUserMedia, globalThis.navigator?.userAgent);
