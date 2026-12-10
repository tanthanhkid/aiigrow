// Khối «Thêm trang web» DÙNG CHUNG (#1156, thuộc #1133): Lần đầu › Thêm web (thiet-lap/them-web.tsx) và tab App & web › Thêm trang web (web/them.tsx)
// cùng một thân màn — «Kết quả cho «…»» (lib/ds-chung › KetQuaThem) + «Gợi ý cho <con>» chia 5 nhóm (lib/goi-y-web), mỗi nhóm ghi rõ mặc định, chạm ＋ chọn sẵn
// nhóm mặc định (đổi được ngay tại dòng). Khác nhau chỉ ở nguồn kết quả tìm và cách lưu (Lần đầu: lib/thiet-lap; Hằng ngày: máy chủ).
// Lần đầu › Web (thiet-lap/web.tsx) dùng GoiYWebLanDau: cùng nhóm, chạm ＋ hỏi nhóm ngay tại dòng, chọn là thêm luôn (#508).
// Bàn: bm-ung-dung them-yzl99l3y · bm-thiet-lap-con them-ubomxl31, them-3xbscpzm (bản 10/12).
import { useState } from "react";
import { View } from "react-native";
import { MAU_NHOM, TEN_NHOM, type Nhom } from "./app-web";
import { KetQuaThem, type ChonThem, type MucThem } from "./ds-chung";
import { goiYWebTheoNhom, type NhomWeb } from "./goi-y-web";
import { ChonNhomNgang, DongDen, KhoiNhom, NutChon, OIconTrang } from "./ui-bm3";
import { Chu, M } from "./ui";

/** Đầu một nhóm gợi ý: chấm màu chế độ mặc định, tên nhóm, bên phải «Trừ sao» / «Không trừ sao». */
function DauNhomWeb({ n }: { n: NhomWeb }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, marginHorizontal: 6 }} accessibilityLabel={`${n.ten}, mặc định ${TEN_NHOM[n.macDinh]}`}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: MAU_NHOM[n.macDinh] }} />
      <Chu kieu="rat" co={15} style={{ flex: 1 }}>{n.ten}</Chu>
      <Chu kieu="dam" co={12.5} mau={M.chu2}>{TEN_NHOM[n.macDinh]}</Chu>
    </View>
  );
}

/** Mục thêm từ một trang gợi ý: chọn sẵn nhóm mặc định. */
const mucGoiY = (muc: string, phu: string, macDinh: Nhom): MucThem => ({ k: muc, ten: muc, phu, ic: "web", nhom: macDinh });

/** Thân màn Thêm trang web. `kq` = kết quả tìm của màn (đã bỏ trang đã có); `daCo` = trang đã nằm trong danh sách (bỏ khỏi gợi ý). */
export function ThemWebKhoi({ ten, go, kq, chon, doi, datNhom, daCo, trong, nhomSan }: {
  ten: string; go: string; kq: MucThem[]; chon: ChonThem; doi: (m: MucThem) => void; datNhom: (m: MucThem, n: Nhom) => void; daCo: (muc: string) => boolean; trong: string;
  /** nhóm chọn sẵn thay mặc định của nhóm gợi ý (vd trang đã có luật cả nhà) */ nhomSan?: (muc: string) => Nhom | null;
}) {
  const hoi = go.trim().length >= 2;
  const nhom = goiYWebTheoNhom(daCo, new Set(hoi ? kq.map((m) => m.k) : []));
  const trongGoiY = new Set(nhom.flatMap((n) => n.ds.map((w) => w.muc)));
  // trang đã chọn mà đang hiện ở gợi ý thì KHÔNG lặp lại ở khối «Đã chọn» của KetQuaThem (gợi ý đã bỏ trang đang ở «Kết quả cho» nên kết quả vẫn đủ dấu chọn)
  const chonNgoai: ChonThem = new Map([...chon].filter(([k]) => !trongGoiY.has(k)));
  const dong = (u: MucThem, i: number) => {
    const c = chon.get(u.k);
    return (
      <View key={u.k} style={{ paddingBottom: c ? 12 : 0 }}>
        <DongDen dau={i === 0} tieu={u.ten} phu={u.phu} trai={<OIconTrang ic="web" />} phai={<NutChon chon={!!c} />} chon={!!c} bam={() => doi(u)} />
        {c ? (
          <View style={{ gap: 8, marginTop: 2 }}>
            <Chu kieu="rat" co={13.5} mau={M.chu} style={{ marginHorizontal: 2 }}>{`${u.ten} có trừ sao không?`}</Chu>
            <ChonNhomNgang gia={c.nhom} doi={(x) => datNhom(u, x)} />
          </View>
        ) : null}
      </View>
    );
  };
  return (
    <>
      {hoi || chonNgoai.size ? <KetQuaThem go={go} kq={kq} chon={chonNgoai} doi={doi} datNhom={datNhom} trong={trong} chuaGo="" /> : null}
      {nhom.length ? (
        <>
          <Chu kieu="rat" co={15} style={{ marginTop: hoi ? 8 : 0, marginHorizontal: 6 }}>
            {hoi ? "Gợi ý theo nhóm" : `Gợi ý cho ${ten}`}{hoi ? null : <Chu kieu="dam" co={13.5} mau={M.chu2}> · bấm ＋ để chọn</Chu>}
          </Chu>
          {nhom.map((n) => (
            <View key={n.ma} style={{ gap: 8 }}>
              <DauNhomWeb n={n} />
              <KhoiNhom>{n.ds.map((w, i) => dong(mucGoiY(w.muc, w.phu, nhomSan?.(w.muc) ?? n.macDinh), i))}</KhoiNhom>
            </View>
          ))}
        </>
      ) : null}
    </>
  );
}

/** Dòng nhắc sát nút đáy khi chưa chọn trang nào: có gợi ý thì nói chạm ＋ hoặc gõ địa chỉ. Đã chọn ⇒ null. */
export function nhacThemWeb(chon: ChonThem, go: string, soKq: number): string | null {
  if (chon.size) return null;
  if (go.trim().length >= 2) return soKq ? "Chạm ＋ ở trang muốn thêm trong kết quả" : null;
  return "Chạm ＋ ở trang gợi ý, hoặc gõ địa chỉ trang web vào ô trên";
}

/** Lần đầu › Web: «Gợi ý cho <con>» chia nhóm. Chạm ＋ ⇒ ngay tại dòng hỏi «<trang> có trừ sao không?» (chọn sẵn mặc định của nhóm); chọn là thêm luôn. */
export function GoiYWebLanDau({ ten, daCo, them }: { ten: string; daCo: (muc: string) => boolean; them: (muc: string, nhom: Nhom) => void }) {
  const [mo, setMo] = useState<string | null>(null);
  const nhom = goiYWebTheoNhom(daCo);
  if (!nhom.length) return null;
  return (
    <>
      <Chu kieu="rat" co={15} style={{ marginTop: 10, marginHorizontal: 6 }}>{`Gợi ý cho ${ten}`}</Chu>
      {nhom.map((n) => (
        <View key={n.ma} style={{ gap: 8 }}>
          <DauNhomWeb n={n} />
          <KhoiNhom>
            {n.ds.map((w, i) => (
              <View key={w.muc} style={{ paddingBottom: mo === w.muc ? 12 : 0 }}>
                <DongDen dau={i === 0} tieu={w.muc} phu={w.phu} trai={<OIconTrang ic="web" />} bam={() => setMo(mo === w.muc ? null : w.muc)}
                  phai={<View accessibilityRole="button" accessibilityLabel={`Thêm ${w.muc}`} accessibilityState={{ expanded: mo === w.muc }}><NutChon chon={mo === w.muc} /></View>} />
                {mo === w.muc ? (
                  <View style={{ gap: 8, marginTop: 2 }}>
                    <Chu kieu="rat" co={13.5} mau={M.chu} style={{ marginHorizontal: 2 }}>{`${w.muc} có trừ sao không?`}</Chu>
                    <ChonNhomNgang gia={n.macDinh} doi={(x) => { setMo(null); them(w.muc, x); }} />
                  </View>
                ) : null}
              </View>
            ))}
          </KhoiNhom>
        </View>
      ))}
    </>
  );
}
