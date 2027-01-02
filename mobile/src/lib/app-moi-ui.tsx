// #1526: danh sách «App mới» của một máy — dòng «cài N app mới» (Thông báo, Hôm nay, Chờ duyệt) mở ra (ung-dung/[may]?loc=moi). Máy chủ đánh dấu `moi` bằng
// CHÍNH hàm đếm của dòng đó (server/lib/app-may.ts › dsAppMoi) ⇒ số app ở đây = số trên thông báo.
// Mỗi app hai ô Trừ sao / Không trừ sao; «Chọn cho cả N app» đặt một lượt rồi sửa từng app; chưa ghi gì tới khi bấm nút đáy.
import { type ReactNode } from "react";
import { View } from "react-native";
import { TEN_NHOM, type Nhom } from "./app-web";
import { ChonNhomNgang, KhoiNhom } from "./ui-bm3";
import { Chu, M } from "./ui";

export type XepMoi = ReadonlyMap<string, Nhom>;
type App = { khoa: string; ten: string; tenHien?: string };

/** Chữ nút đáy: chưa chọn ⇒ nói việc phải làm. */
export function chuNutXep(ds: App[], xep: XepMoi) {
  const chon = ds.filter((a) => xep.has(a.khoa));
  return !chon.length ? "Chọn Trừ sao hoặc Không trừ sao" : chon.length === 1 ? `Lưu ${chon[0].tenHien ?? chon[0].ten} · ${TEN_NHOM[xep.get(chon[0].khoa)!]}` : `Lưu ${chon.length} app`;
}

export function KhoiAppMoi<A extends App>({ ds, xep, doi, icon, phu }: { ds: A[]; xep: XepMoi; doi: (x: XepMoi) => void; icon: (a: A) => ReactNode; phu: (a: A) => string }) {
  const nhomDau = xep.get(ds[0]?.khoa), caNhom = nhomDau && ds.every((a) => xep.get(a.khoa) === nhomDau) ? nhomDau : null;
  return (
    <>
      {ds.length > 1 ? (
        <View style={{ gap: 8 }} accessibilityLabel={`Chọn cho cả ${ds.length} app`}>
          <Chu kieu="rat" co={15} style={{ marginHorizontal: 6 }}>{`Chọn cho cả ${ds.length} app`}</Chu>
          <ChonNhomNgang gia={caNhom} doi={(n) => doi(new Map(ds.map((a) => [a.khoa, n])))} />
          <Chu co={13} mau={M.chu3} style={{ marginHorizontal: 6 }}>Chọn một lượt rồi đổi riêng từng app ở dưới cũng được.</Chu>
        </View>
      ) : null}
      <KhoiNhom>
        {ds.map((a, i) => (
          <View key={a.khoa} accessibilityLabel={a.tenHien ?? a.ten} style={[{ gap: 8, paddingVertical: 12 }, i > 0 && { borderTopWidth: 1, borderTopColor: "rgba(120,98,70,0.18)" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              {icon(a)}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Chu kieu="rat" co={15} dong={2}>{a.tenHien ?? a.ten}</Chu>
                <Chu kieu="dam" co={12.5} mau={M.chu3} dong={1}>{phu(a)}</Chu>
              </View>
            </View>
            <ChonNhomNgang gia={xep.get(a.khoa) ?? null} doi={(n) => doi(new Map(xep).set(a.khoa, n))} />
          </View>
        ))}
      </KhoiNhom>
    </>
  );
}
