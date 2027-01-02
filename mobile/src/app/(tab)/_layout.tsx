// Thanh điều hướng Ba Mẹ (thiết kế chốt 14/11 — N1; bàn 17/11 them-e91jg28j@v13 đổi «Nhiệm vụ» ⇒ «Việc & quà»): năm mục — Hôm nay · Việc & quà · App & web (icon khiên, bm-ung-dung — #262; route giữ tên «chan») · Báo cáo · Cả nhà. «Chờ duyệt» vẫn là route trong nhóm
// tab (/cho-duyet, mở từ Thông báo / Hôm nay) nhưng không có nút trên thanh; số đỏ ở Việc & quà = bài nộp + quà chờ trao, ở Hôm nay = mọi việc cần Ba Mẹ của cả nhà (= chuông, #1035).
import { BONG } from "@/lib/clay";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated as RNAnimated, Platform, Text, View, useWindowDimensions } from "react-native";
import { Tabs, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomTabBarProps } from "expo-router/tabs";
import { bm } from "@/lib/api";
import { F, IconNet, M, NhanMen, napTruoc, type TenIcon } from "@/lib/ui";
import { KHOA_CA_NHA, napCaNha } from "@/lib/ca-nha";
import { type SoCanBaMe } from "@/lib/s3";
import { KHOA_NV_TAB, napNvTab } from "@/lib/nv-tab";
import { useBat, useKhiTang } from "@/lib/chuyen-dong";
import Animated, { useReducedMotion } from "react-native-reanimated";

// ---------------------------------------------------------------- chuyển tab: trượt ngang theo hướng tab
// Vị trí mỗi tab theo TÊN (-1 bên trái · 0 đang mở · 1 bên phải), chạy native driver. Không dùng tiến trình có sẵn của bộ điều hướng: nó gắn theo
// khoá route, mà tab mở lần đầu đổi khoá (route giữ chỗ → route thật) ⇒ tiến trình mới đứng sẵn ở 0, màn hiện bụp không trượt.
// MỖI BẢN nhóm tab giữ bộ vị trí riêng (#1528): mở một tab từ màn ngoài nhóm (Ví sao, Thông báo…) là đẩy thêm một bản nhóm tab; dùng chung bộ vị trí
// thì bản sau kéo Hôm nay của bản đầu ra ngoài màn, lùi về chỉ còn thanh tab.
type LayViTri = (ten: string) => RNAnimated.Value;
const taoViTri = (): LayViTri => {
  const ds: Record<string, RNAnimated.Value> = {};
  return (ten) => (ds[ten] ??= new RNAnimated.Value(ten === "hom-nay" ? 0 : 1));
};
/** Lò xo chuyển tab (docs/THIET-KE-CLAY.md §3 «vui»: lò xo VÀO, không nảy lố — ζ ≈ 0,93, yên sau ~300ms). Bộ điều hướng chạy cùng lò xo này
 *  cho tiến trình của nó ⇒ màn cũ còn được vẽ tới khi trượt hết. Reduce Motion ⇒ mờ chéo 180ms. */
const LO_XO = { stiffness: 260, damping: 30, mass: 1, restDisplacementThreshold: 0.001, restSpeedThreshold: 0.001 };
const SPEC_TRUOT = { animation: "spring", config: LO_XO } as const;
const SPEC_MO = { animation: "timing", config: { duration: 180 } } as const;

function useChuyenTab(ds: string[], dang: number, giam: boolean, viTri: LayViTri) {
  const truoc = useRef<number | null>(null);
  // layout effect: chạy trong cùng lần commit với đổi tab, trước khi vẽ — cùng nhịp với lò xo của bộ điều hướng; lần dựng đầu (mở thẳng một tab,
  // đăng nhập lại) đặt đúng vị trí mọi tab trước khung đầu tiên
  useLayoutEffect(() => {
    const cu = truoc.current;
    truoc.current = dang;
    ds.forEach((ten, i) => {
      const toi = i === dang ? 0 : i > dang ? 1 : -1, v = viTri(ten);
      // chỉ màn cũ và màn mới chạy; tab khác đặt thẳng về đúng phía (lần dựng đầu: mọi tab đặt thẳng)
      if (cu === null || cu === dang || (i !== dang && i !== cu)) { v.setValue(toi); return; }
      const nd = Platform.OS !== "web";   // web không có native driver
      (giam ? RNAnimated.timing(v, { toValue: toi, duration: 180, useNativeDriver: nd }) : RNAnimated.spring(v, { toValue: toi, ...LO_XO, useNativeDriver: nd })).start();
    });
  }, [ds, dang, giam, viTri]);
}

// Bàn Navy 17/11 (bm2-trang-chu v36 .tab): thanh PHẲNG sát đáy cao 84 (6 trên · 24 dưới), nền trắng, viền trên 1px #efe7dd + bóng mờ navy lên trên;
// icon NÉT 24 (Phosphor Regular — nha · sao · khien · lich · nguoi; #417 thay icon 3D), chưa chọn navy, đang chọn vàng kim; chữ 11 đậm 600 #5a5a5a. Tab đang chọn: VIÊN KEM ôm icon (lề 3×16, bo 15,
// bóng lõm nhẹ) + chữ navy ExtraBold — KHÔNG có dấu sách vàng. Số đỏ chờ duyệt / lời xin giữ hành vi cũ, màu theo huy hiệu cam chữ navy.
const MUC: Record<string, { ic: TenIcon; chu: string }> = {
  "hom-nay": { ic: "nha", chu: "Hôm nay" }, "diem-qua": { ic: "sao", chu: "Việc & quà" }, chan: { ic: "khien", chu: "App & web" }, "bao-cao": { ic: "lich", chu: "Báo cáo" },     // thiết kế 05/11: Chờ duyệt không còn là tab (route ẩn /cho-duyet)
  "cai-dat": { ic: "nguoi", chu: "Cả nhà" },
};

function ThanhTab({ state, navigateToTab, viTri }: BottomTabBarProps & { viTri: LayViTri }) {
  const ins = useSafeAreaInsets();
  const [nap, setSo] = useState<number | null>(null);
  const so = nap ?? 0;
  // lời xin của con (thêm giờ, ngoại lệ, app/web) hiện ở Hôm nay ⇒ số đỏ riêng trên tab Hôm nay (review PR #183)
  const [soXin, setSoXin] = useState(0);
  const { st: stSo, bat } = useBat();
  useKhiTang(nap, bat);
  const ten = state.routes.map((r) => r.name).join("|");
  const dsTab = useMemo(() => ten.split("|"), [ten]);
  useChuyenTab(dsTab, state.index, !!useReducedMotion(), viTri);
  // #1463: duyệt xong ở màn mở chồng lên tab (kế hoạch, bài nộp) rồi lùi về ⇒ số trên tab giảm ngay, không đợi đổi tab
  const duong = usePathname(), oTab = dsTab.includes(duong.slice(1));
  useEffect(() => {
    if (!oTab) return;
    // #1035: MỘT lời gọi, MỘT bộ số máy chủ đếm — chấm Hôm nay = so.tong (= chuông = «Cần trả lời» = Chờ duyệt «Cả nhà»), chấm Việc & quà = so.viecQua
    // (bài nộp + quà chờ trao). Máy chủ cũ (không có `so`) ⇒ như trước: cho-duyet (nhiệm vụ + quà) và soTab / số lời xin.
    const cu = () => bm.goi<{ nhiemVu: unknown[]; yeuCau: unknown[]; phieu?: unknown[] }>("cho-duyet")
      .then((c) => { setSo(c.nhiemVu.length + (c.phieu?.length ?? 0)); setSoXin(c.yeuCau.length); }).catch(() => {});
    // #1281: ?tb=1 ⇒ máy chủ thêm `soChuaDoc` (thông báo chưa đọc của Ba Mẹ này) — chấm tab Hôm nay = chuông = «N chưa đọc» ở Thông báo
    bm.goi<{ so?: SoCanBaMe; soTab?: number; soChuaDoc?: number }>("can-de-y?tb=1").then((r) => {
      if (r.so) { setSo(r.so.viecQua); setSoXin(typeof r.soChuaDoc === "number" ? r.soChuaDoc : r.so.tong); return; }
      if (typeof r.soTab === "number") setSoXin(r.soTab);
      bm.goi<{ nhiemVu: unknown[]; yeuCau: unknown[]; phieu?: unknown[] }>("cho-duyet").then((c) => {
        setSo(c.nhiemVu.length + (c.phieu?.length ?? 0)); if (typeof r.soTab !== "number") setSoXin(c.yeuCau.length); }).catch(() => {});
    }).catch(cu);
  }, [state.index, oTab]);       // đổi tab, hoặc lùi về tab, là cập nhật số chờ duyệt
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: M.the, paddingHorizontal: 4, paddingTop: 6,
      // đáy: thiết kế 24 trên khung có thanh home 34 ⇒ chừa (inset − 10), máy không có thanh home vẫn 10
      paddingBottom: ins.bottom > 0 ? Math.max(ins.bottom - 10, 10) : 10,
      // «Ánh kim» (mẫu E `.tab`): thanh kem cùng màu nền, tách bằng bóng nâu ấm mờ lên trên + chỉ sáng kem
      boxShadow: "0px -8px 18px -10px rgba(120,98,70,0.28), 0px -1px 0px #FFFBF5" }}>
      {state.routes.map((r, i) => {
        const m = MUC[r.name];
        if (!m) return null;
        const dang = state.index === i;
        const soDo = r.name === "diem-qua" ? so : r.name === "hom-nay" ? soXin : 0;
        return (
          <NhanMen key={r.key} onPress={() => navigateToTab(r.key)} accessibilityRole="tab" accessibilityState={{ selected: dang }} muc="chip"
            accessibilityLabel={r.name === "diem-qua" && so ? `${m.chu}, ${so} việc chờ duyệt` : r.name === "hom-nay" && soXin ? `${m.chu}, ${soXin} thông báo chưa đọc` : m.chu}
            style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2, minHeight: 54, minWidth: 0 }}>
            {/* viên kem ôm icon khi đang chọn (bàn .tab .on img: nền #F2EBE3, lề 3×16, bo 15, bóng lõm) */}
            {/* #417 (mẫu E `.tab`): icon NÉT — chưa chọn navy, đang chọn vàng kim trong viên lõm */}
            <View style={{ paddingVertical: 3, paddingHorizontal: 16, borderRadius: 15,
              backgroundColor: dang ? M.nen : "transparent", boxShadow: dang ? BONG.lom : undefined }}>
              <IconNet ten={m.ic} co={24} mau={dang ? M.kimIcon : M.chu} />
            </View>
            <Text numberOfLines={1} style={{ fontFamily: dang ? F.den : F.dam, fontSize: 11, lineHeight: 15, color: dang ? M.chu : M.chu3 }}>{m.chu}</Text>
            {soDo ? (
              <Animated.View style={[{ position: "absolute", top: 0, left: "54%", backgroundColor: M.badge, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5,
                alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: M.the }, stSo]}>
                <Text style={{ fontFamily: F.rat, fontSize: 10.5, lineHeight: 13, color: M.chu }}>{soDo}</Text>
              </Animated.View>
            ) : null}
          </NhanMen>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  const rong = useWindowDimensions().width;
  const giam = useReducedMotion();
  const [viTri] = useState(taoViTri);
  // Nạp trước dữ liệu ba tab còn lại khi Trang chủ đã lên: mở tab lần đầu là có nội dung ngay, trượt vào không chớp khung xương.
  useEffect(() => {
    const t = setTimeout(() => { void napTruoc(KHOA_NV_TAB, napNvTab); void napTruoc(KHOA_CA_NHA, napCaNha); }, 1200);
    return () => clearTimeout(t);
  }, []);
  return (
    // detachInactiveScreens={false}: KHÔNG để react-native-screens tự gỡ / gắn màn tab theo tiến trình của bộ điều hướng. Có chuyển động
    // (transitionSpec) thì «màn tab còn gắn hay không» là phép nội suy trên tiến trình chạy native driver; bản native không đẩy giá trị cuối
    // về prop activityState ⇒ màn tab vừa rời (vd Chờ duyệt) vẫn GẮN, nằm TRÊN Trang chủ (vùng chứa xếp theo thứ tự tab, bỏ qua zIndex):
    // trong suốt vì nội dung đã trượt ra ngoài nhưng nuốt mọi chạm ⇒ Trang chủ «đứng», không bấm / không cuộn được (TestFlight build 10).
    // Tắt tách màn ⇒ mỗi tab là View thường, màn đang mở zIndex 0 trên các màn khác (-1) ⇒ chạm luôn tới màn đang thấy.
    <Tabs detachInactiveScreens={false} tabBar={(p) => <ThanhTab {...p} viTri={viTri} />} screenOptions={({ route }) => {
      const v = viTri(route.name);
      return {
        headerShown: false, sceneStyle: { backgroundColor: M.nen }, transitionSpec: giam ? SPEC_MO : SPEC_TRUOT,
        sceneStyleInterpolator: () => ({ sceneStyle: giam ? { opacity: v.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }) }
          : { transform: [{ translateX: v.interpolate({ inputRange: [-1, 0, 1], outputRange: [-rong, 0, rong] }) }] } }),
      };
    }}>
      <Tabs.Screen name="hom-nay" />
      <Tabs.Screen name="cho-duyet" />
      <Tabs.Screen name="diem-qua" />
      <Tabs.Screen name="chan" />
      <Tabs.Screen name="bao-cao" />
      <Tabs.Screen name="cai-dat" />
    </Tabs>
  );
}
