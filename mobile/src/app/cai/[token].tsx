// #1086 link ghép iPhone: universal link `https://<máy chủ>/cai/<token>` (AASA) hoặc scheme `aiigrow://cai/<token>` (nút trên trang /cai)
// ⇒ vào màn ghép máy Con, tự ghép bằng token gói cài (POST /api/device/ghep-goi). Token sai dạng ⇒ màn ghép bình thường (gõ mã / quét QR).
import { Redirect, useLocalSearchParams } from "expo-router";
import { tokenTuDuongCai } from "@/lib/con-diu";

export default function LienKetCai() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const goi = tokenTuDuongCai(`/cai/${token ?? ""}`);
  return <Redirect href={goi ? { pathname: "/tre/ghep", params: { goi } } : "/tre/ghep"} />;
}
