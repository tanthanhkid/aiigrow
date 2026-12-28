import { Platform } from "react-native";

/** Máy này thu tiếng được không: cần micro + MediaRecorder của trình duyệt. App native chưa có thư viện ghi âm ⇒ false. */
export const coGhiAm = () => Platform.OS === "web" && typeof (globalThis as { MediaRecorder?: unknown }).MediaRecorder === "function"
  && !!globalThis.navigator?.mediaDevices?.getUserMedia;
