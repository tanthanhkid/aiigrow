// Cửa vào (bản web: trang chủ /): có phiên Ba Mẹ ⇒ trang Hôm nay; chưa ⇒ hiện luôn màn Chào ở /, không đổi đường.
// App native trên máy của Con (đã ghép máy hoặc còn phiên Con, không có phiên Ba Mẹ) ⇒ vào thẳng màn Con /tre.
// #1076: máy có token máy (iOS / Android / web /tre) ⇒ ưu tiên /tre; phiên Ba Mẹ còn sót đã bị bỏ lúc mở app (lib/phien.tsx), `co` ở đây chỉ còn
// là phiên tạm vừa đăng nhập (lib/phien-tam.ts › duongVao).
// #1125: app gốc mở lần đầu (đích là màn Chào) ⇒ Splash (them-9x9mlv6a) trước, chạm hoặc ~2,6 s sau sang Chào; mỗi lần chạy app một lần. Bản web (trang chủ) không có Splash.
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { Redirect } from "expo-router";
import { usePhien } from "@/lib/phien";
import { duongVao } from "@/lib/phien-tam";
import { XuongTai } from "@/lib/ui";
import { kid, may } from "@/lib/api-tre";
import Chao from "./chao";
import Splash from "./splash";

let daQuaSplash = Platform.OS === "web";

export default function Vao() {
  const { san, co } = usePhien();
  const tokenMay = may.co();                                   // PhienProvider đã nạp token máy trước khi dựng màn
  const [mayCon, setMayCon] = useState<boolean | null>(Platform.OS === "web" ? false : null);
  useEffect(() => {
    if (Platform.OS === "web" || !san || co || tokenMay) return;
    Promise.all([may.nap(), kid.nap()]).then(([m, k]) => setMayCon(!!m || !!k), () => setMayCon(false));
  }, [san, co, tokenMay]);
  const [, setQua] = useState(daQuaSplash);
  const den = duongVao({ san, co, tokenMay, mayCon });
  if (den === null) return <XuongTai />;
  if (den === "chao") return daQuaSplash ? <Chao /> : <Splash tuSang xong={() => { daQuaSplash = true; setQua(true); }} />;
  return <Redirect href={den} />;
}
