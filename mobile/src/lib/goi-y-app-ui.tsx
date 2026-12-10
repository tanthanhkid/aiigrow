// #1155: «Gợi ý cho <con>» theo 4 nhóm (lib/goi-y-app) — bàn bm-thiet-lap-con them-mdujxlg2 · them-at57ypdc, bm-ung-dung them-vw103x88 (bản 10/12).
// Mỗi nhóm: chấm + tên nhóm, bên phải «mặc định <chế độ>»; mỗi dòng icon + tên + dòng phụ + nút ＋ tròn.
//  · Có `chon` (màn Thêm app): chạm dòng ⇒ chọn, ngay dưới hiện «<app> có trừ sao không?» với chế độ mặc định của nhóm chọn sẵn; nút đáy của màn ghi
//    (giống KetQuaThem, dùng chung ChonThem / bamChonThem / datNhomThem).
//  · Có `them` (Lần đầu › App): chạm ＋ là thêm ngay theo chế độ mặc định của nhóm (đổi bằng cách chạm app đã thêm ⇒ «Đổi app»).
import { View } from "react-native";
import type { Nhom } from "./app-web";
import type { ChonThem, MucThem } from "./ds-chung";
import { chuMacDinh, khoaApp, type NhomGoiYApp } from "./goi-y-app";
import { ChonNhomNgang, DongDen, icCuaApp, KhoiNhom, NutChon, OIconTrang } from "./ui-bm3";
import { Chu, M } from "./ui";

/** Một app gợi ý dưới dạng mục của màn Thêm (khoá = khoaApp(tên), nhóm = mặc định của nhóm gợi ý). */
export const mucGoiYApp = (a: { ten: string; phu: string }, nhom: Nhom): MucThem => ({ k: khoaApp(a.ten), ten: a.ten, phu: a.phu, ic: icCuaApp(`${a.ten} ${a.phu}`), nhom });

type Chon = { chon: ChonThem; doi: (m: MucThem) => void; datNhom: (m: MucThem, n: Nhom) => void; them?: undefined };
type Them = { them: (ten: string, nhom: Nhom) => void; chon?: undefined; doi?: undefined; datNhom?: undefined };

export function GoiYAppTheoNhom({ tieu, nhom, ...p }: { tieu: string; nhom: NhomGoiYApp[] } & (Chon | Them)) {
  if (!nhom.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Chu kieu="rat" co={15} style={{ marginTop: 10, marginHorizontal: 6 }}>{tieu}<Chu kieu="dam" co={13} mau={M.chu2}> · bấm ＋ để chọn</Chu></Chu>
      {nhom.map((g) => (
        <View key={g.k} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4, marginHorizontal: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: M.chu }} />
            <Chu kieu="rat" co={15} style={{ flex: 1 }} dong={1}>{g.ten}</Chu>
            <Chu kieu="dam" co={12.5} mau={M.chu2}>{`mặc định ${chuMacDinh(g.nhom)}`}</Chu>
          </View>
          <KhoiNhom>
            {g.ds.map((a, i) => {
              const m = mucGoiYApp(a, g.nhom);
              const c = p.chon?.get(m.k);
              return (
                <View key={m.k} style={{ paddingBottom: c ? 12 : 0 }}>
                  {/* cả dòng là MỘT vùng chạm (Pressable của DongDen mang nhãn + vai): màn Thêm app ⇒ checkbox «Chọn …»; Lần đầu ⇒ nút «Thêm …» (pha.mjs bấm đúng nhãn này) */}
                  <DongDen dau={i === 0} tieu={a.ten} phu={a.phu} trai={<OIconTrang ic={m.ic} />} chon={p.chon ? !!c : undefined}
                    nhan={`${p.chon ? "Chọn" : "Thêm"} ${a.ten}`}
                    bam={() => (p.chon ? p.doi(m) : p.them(a.ten, g.nhom))}
                    phai={<NutChon chon={!!c} />} />
                  {c ? (
                    <View style={{ gap: 8, marginTop: 2 }}>
                      <Chu kieu="rat" co={13.5} mau={M.chu} style={{ marginHorizontal: 2 }}>{`${a.ten} có trừ sao không?`}</Chu>
                      <ChonNhomNgang gia={c.nhom} doi={(n) => p.datNhom?.(m, n)} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </KhoiNhom>
        </View>
      ))}
    </View>
  );
}
