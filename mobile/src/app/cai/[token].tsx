// #1086 link ghép iPhone: universal link `https://<máy chủ>/cai/<token>` (AASA) hoặc scheme `aiigrow://cai/<token>` (nút trên trang /cai)
// ⇒ màn ghép máy Con; bấm «Ghép máy với Ba Mẹ» thì ghép bằng token gói cài (POST /api/device/ghep-goi). Token sai dạng ⇒ màn ghép bình thường
// (gõ mã / quét QR). Máy đã ghép ⇒ vào thẳng màn Con (bỏ qua link).
import { useEffect, useState } from "react";
import { Redirect, useLocalSearchParams } from "expo-router";
import { may } from "@/lib/api-tre";
import { tokenTuDuongCai } from "@/lib/con-diu";
import { ChoD, ManD } from "@/lib/ui-diu";

export default function LienKetCai() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [san, setSan] = useState(false);       // ngoài /tre (không có TreProvider) ⇒ tự nạp token máy
  useEffect(() => { let bo = false; may.nap().catch(() => null).finally(() => { if (!bo) setSan(true); }); return () => { bo = true; }; }, []);
  if (!san) return <ManD><ChoD tai={() => {}} /></ManD>;      // chờ nạp token máy (mở app nguội)
  if (may.co()) return <Redirect href="/tre" />;
  const goi = tokenTuDuongCai(`/cai/${token ?? ""}`);
  return <Redirect href={goi ? { pathname: "/tre/ghep", params: { goi } } : "/tre/ghep"} />;
}
