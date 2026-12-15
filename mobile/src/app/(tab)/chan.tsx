// Tab «App & web» (bàn bm-ung-dung: bm2-ung-dung-may@v21 · them-a4nqjrmp@v17 — #490): bé theo bé đang chọn ở Hôm nay (#1273: dòng «bé đang xem», không hàng chọn bé), thẻ navy «Máy của <con> đang ở chế độ» +
// công tắc «Mở hết | Theo danh sách» (lib/ds-chung › TheCheDo), «Con đang xin» (thẻ xin ngay trên tab: Trừ sao | Không trừ sao | Bỏ qua — ẩn khi Mở hết),
// «Danh sách của <con>» hai hàng App / Web (icon + chấm nhóm vàng Trừ sao / navy Không trừ sao, «Sửa ›»), «+ Thêm app» / «+ Thêm trang web» (#967), «Đã bỏ qua N lời xin — Xem ›». Đang «Mở hết» ⇒ danh sách mờ,
// đầu danh sách «Đang Mở hết nên chưa cần danh sách…» + nút «＋ Thêm app / trang web» ⇒ «Theo danh sách» (#1317). Đọc: gia-dinh, con/:id/danh-sach. Ghi: POST con/:id/che-do {cheDo}. (Tên tệp route giữ «chan» cho các liên kết cũ /chan?con=.)
import { useEffect, useRef } from "react";
import { useBeDangChon } from "@/lib/be-dang-chon";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { bm, laChiXem, type GiaDinh } from "@/lib/api";
import { DauTroi, VienBeDangXem } from "@/lib/ui-chung";
import { tenGoi } from "@/lib/hang-ngay";
import { TheCheDo } from "@/lib/ds-chung";
import { laAppWeb, TheXin } from "@/lib/hom-nay-xin";
import { BONG, KHOI } from "@/lib/clay";
import { HangBoQua } from "@/lib/ui-bm3";
import { icMuc, xinThanhYc } from "@/lib/ds-con";
import { cheDoTu, doiCheDo as ghiCheDo, hangCua, MAU_NHOM, napDanhSach, TEN_CHE_DO, TEN_NHOM, type CheDo, type DanhSach, type DongDs, type Nhom } from "@/lib/app-web";
import { BaoLoi, CanhGiua, ChoTai, Chu, DauSach, HaiNut, IconNet, M, Man, Nut, The, useHoanTac, useLam, useTai, type TenIcon } from "@/lib/ui";

const TIEU = "App & web";

export default function TabChan() {
  const g = useTai(() => bm.goi<GiaDinh>("gia-dinh"), "tab:chan");
  const { con: conVao, k: nonce } = useLocalSearchParams<{ con?: string; k?: string }>();
  // #1054: bé đang chọn dùng chung ba tab, nhớ qua tải lại; mở từ màn của một Con (?con=) thì Con đó thắng lựa chọn cũ
  // (nonce `k` từ chip «Chặn» Hôm nay: bấm lại cùng con vẫn về đúng con)
  const [con] = useBeDangChon(g.d?.con, conVao, nonce);
  if (!g.d) return <View style={{ flex: 1 }}><Man troi><DauTroi tieu={TIEU} /><ChoTai loi={g.loi} matMang={g.matMang} tai={g.tai} /></Man></View>;
  if (!g.d.con.length) return <View style={{ flex: 1 }}><Man troi><DauTroi tieu={TIEU} /><CanhGiua lv="canh-trong" tieu="Chưa có con nào" loi="Thêm hồ sơ con ở tab Cả nhà." /></Man></View>;
  return <ChanCon key={con!} id={con!} ds={g.d.con} />;
}

type DuLieu = { ds: DanhSach; xem: boolean };

function ChanCon({ id, ds }: { id: string; ds: GiaDinh["con"] }) {
  const idRef = useRef(id);
  const { d, loi, matMang, tai } = useTai<DuLieu>(async () => {
    const [dsMuc, xem] = await Promise.all([napDanhSach(idRef.current), laChiXem()]);
    return { ds: dsMuc, xem };
  }, `tab:chan:${id}`);
  useEffect(() => { idRef.current = id; }, [id]);
  const { lam, loi: loiLam, dangChay } = useLam();
  const { bao, noi } = useHoanTac();
  // #1273: bé theo bé đang chọn ở Hôm nay (lib/be-dang-chon) — nhà nhiều bé chỉ có dòng «bé đang xem» dưới tiêu đề, không hàng chọn bé
  const beXem = ds.length > 1 ? ds.find((x) => x.id === id) : undefined;
  // #1278 (Bàn Ứng dụng trên máy .troi): dải trời buổi sáng — «App & web» 30 + chip «N yêu cầu chờ duyệt» (lời xin app / web của bé, ẩn khi Mở hết hoặc không có), viên «bé đang xem» trong dải
  const vien = beXem ? <VienBeDangXem be={{ ...beXem, ten: tenGoi(beXem.ten) }} /> : null;
  if (!d) return <View style={{ flex: 1 }}><Man troi><DauTroi tieu={TIEU}>{vien}</DauTroi><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man></View>;

  const ten = d.ds.con.ten;
  const cheDo: CheDo = cheDoTu(d.ds);
  const moHet = cheDo === "mo_het";
  const app = hangCua(d.ds, "app"), web = hangCua(d.ds, "web");
  const doiCheDo = (v: CheDo) => {
    if (v === cheDo || d.xem || dangChay) return;
    lam(async () => {
      await ghiCheDo(id, v);
      await tai();
      bao(`${ten}: ${TEN_CHE_DO[v]}`, () => { ghiCheDo(id, cheDo).then(() => tai(), () => tai()); });
    });
  };
  const moApp = () => router.push({ pathname: "/ung-dung", params: { con: id } });
  const moWeb = () => router.push(`/web/${id}`);

  return (
    <View style={{ flex: 1 }}>
      <Man troi tai={tai} vongTai noi={noi}>
        <DauTroi tieu={TIEU} chip={!moHet && d.ds.dangXin.length ? `${d.ds.dangXin.length} yêu cầu chờ duyệt` : null}>{vien}</DauTroi>
        {/* bm2-ung-dung-may@v21: thẻ navy chế độ + công tắc — khối dùng chung với Lần đầu (ds-chung) */}
        <TheCheDo lon ten={ten} cheDo={cheDo} doi={doiCheDo} tat={d.xem || dangChay} />
        <BaoLoi loi={loiLam} />

        {/* bàn them-98obxv7x@v6: đang «Mở hết» thì không có mục «Con đang xin» (con mở được mọi thứ, lời xin cũ vẫn ở Trang chủ / Chờ duyệt) */}
        {!moHet && d.ds.dangXin.length ? (
          <>
            <TieuMuc chu="Con đang xin" so={d.ds.dangXin.length} />
            {d.ds.dangXin.map((y) => (
              <The key={y.id} style={{ paddingVertical: 2 }}>
                <TheXin y={xinThanhYc(y, d.ds.con)} may={y.may} lam={(fn) => lam(fn)} dang={dangChay} dangXin truc={laAppWeb({ loai: y.loai })}
                  phu={`${y.ten ?? y.muc ?? (y.kieu === "web" ? "Trang" : "App")} chưa có trong danh sách được mở`} />
              </The>
            ))}
          </>
        ) : null}

        <TieuMuc chu={`Danh sách của ${ten}`} />
        {moHet ? null : (
          <View style={{ flexDirection: "row", gap: 14, marginHorizontal: 6, marginTop: -2 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {(["tinh_phut", "khong_tinh_phut"] as const).map((n) => (
              <View key={n} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: MAU_NHOM[n], boxShadow: "inset 0px 2px 0px rgba(255,255,255,0.45), inset 0px -3px 4px -1px rgba(0,0,0,0.25)" }} />
                <Chu kieu="dam" co={12.5} mau={M.chu2}>{TEN_NHOM[n]}</Chu>
              </View>
            ))}
          </View>
        )}
        <View style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 28, backgroundColor: M.the, ...KHOI.the }}>
          {/* #1317 (bàn them-98obxv7x@v15): đang «Mở hết» ⇒ ô lõm đầu danh sách nói rõ chưa cần danh sách + nút «＋ Thêm app / trang web» (bấm ⇒ sang «Theo danh sách») */}
          {moHet ? (
            <View style={{ marginTop: 4, marginBottom: 6, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, backgroundColor: M.xamSoft, boxShadow: BONG.lom }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <IconNet ten="dong_ho_cat" co={24} />
                <Chu kieu="dam" co={13} mau={M.chu2} style={{ flex: 1 }}>Đang <Chu kieu="rat" co={13} mau={M.chu}>Mở hết</Chu> nên chưa cần danh sách. Muốn chọn app, trang web cho bé → bật <Chu kieu="rat" co={13} mau={M.chu}>Theo danh sách</Chu>.</Chu>
              </View>
              {d.xem ? null : (
                <View style={{ marginTop: 8 }}>
                  <Nut chu="＋ Thêm app / trang web" loai="vien" rong bam={() => doiCheDo("theo_danh_sach")} tat={dangChay} />
                </View>
              )}
            </View>
          ) : null}
          <View style={{ opacity: moHet ? 0.55 : 1 }}>
            <HangIcon nhan="App" ds={app} trong="Chưa thêm app nào" sua={!moHet} bam={moApp} />
            <View style={{ height: 1.5, backgroundColor: M.xamSoft }} />
            <HangIcon nhan="Web" ds={web} web trong="Chưa thêm trang nào" sua={!moHet} bam={moWeb} />
          </View>
        </View>

        {/* #967: thêm app / trang ngay ở đây — không phải vào «Sửa ›» rồi mới thấy «+ Thêm app» */}
        {!moHet && !d.xem ? (
          <HaiNut>
            <Nut chu="+ Thêm app" loai="vien" bam={() => router.push({ pathname: "/ung-dung/them", params: { con: id } })} />
            <Nut chu="+ Thêm trang web" loai="vien" bam={() => router.push({ pathname: "/web/them", params: { con: id } })} />
          </HaiNut>
        ) : null}

        {!moHet && d.ds.boQua.so ? <HangBoQua so={d.ds.boQua.so} bam={() => router.push({ pathname: "/bo-qua", params: { con: id } })} /> : null}
      </Man>
    </View>
  );
}

function TieuMuc({ chu, so }: { chu: string; so?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, marginHorizontal: 6, marginBottom: -4 }}>
      <DauSach mau={M.dauSach} />
      <Chu kieu="tieu" co={17} mau={M.chu}>{chu}</Chu>
      {so ? <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: M.badge }}><Chu kieu="rat" co={12} mau={M.chu}>{String(so)}</Chu></View> : null}
    </View>
  );
}

/** Một khối «App» / «Web» (.hang): dòng đầu nhãn (+N nếu quá 4) và «Sửa ›»; dưới là tối đa 4 icon (chấm vàng Trừ sao / xanh Không trừ sao ở góc).
 *  #1036: nhãn và «Sửa ›» lên dòng riêng ⇒ 4 ô icon chia hết bề ngang, tên app chữ 12 đủ chỗ hai dòng («Google Classroom» không còn bị cắt). */
function HangIcon({ nhan, ds, web, trong, sua, bam }: { nhan: string; ds: DongDs[]; web?: boolean; trong: string; sua: boolean; bam: () => void }) {
  const ic = (h: DongDs): TenIcon => icMuc(`${h.ten} ${h.muc.join(" ")}`, web ? "web" : "app");
  const dem = (n: Nhom) => ds.filter((h) => h.nhom === n).length;
  return (
    <Pressable onPress={bam} accessibilityRole="button"
      accessibilityLabel={`${nhan}: ${ds.length ? `${dem("tinh_phut")} trừ sao, ${dem("khong_tinh_phut")} không trừ sao` : trong}${sua ? ", sửa" : ""}`}
      style={{ gap: 6, paddingVertical: 8, minHeight: 60, justifyContent: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Chu kieu="rat" co={14} mau={M.chu2}>{nhan}</Chu>
        {ds.length > 4 ? <Chu kieu="rat" co={13} mau={M.chu3}>{`+${ds.length - 4}`}</Chu> : null}
        {ds.length ? <View style={{ flex: 1 }} /> : <Chu kieu="dam" co={13} mau={M.chu3} style={{ flex: 1 }}>{trong}</Chu>}
        {sua ? <Chu kieu="rat" co={14} mau={M.chinhInk}>Sửa ›</Chu> : null}
      </View>
      {ds.length ? (
        <View style={{ flexDirection: "row", gap: 4, alignItems: "flex-start" }}>
          {ds.slice(0, 4).map((h, i) => (
            <View key={i} style={{ flex: 1, minWidth: 0, maxWidth: 96, alignItems: "center", gap: 4 }}>
              <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: M.the, alignItems: "center", justifyContent: "center",
                boxShadow: "0px 8px 12px -8px rgba(28,32,30,0.3), inset 0px -4px 8px -4px rgba(40,44,42,0.12)" }}>
                <IconNet ten={ic(h)} co={22} />
                <View style={{ position: "absolute", right: -3, bottom: -3, width: 12, height: 12, borderRadius: 6, backgroundColor: MAU_NHOM[h.nhom], borderWidth: 2, borderColor: "#FFFBF5" }} />
              </View>
              {/* tên app / web dưới icon (#509, #526, #1036): chữ 12, tối đa hai dòng */}
              <Chu kieu="dam" co={12} mau={M.chu2} dong={2} style={{ alignSelf: "stretch", textAlign: "center", lineHeight: 15, minHeight: 30 }}>{h.ten}</Chu>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}
