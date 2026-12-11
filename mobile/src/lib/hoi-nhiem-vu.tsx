// #1136 màn «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi bé mở máy (iPhone / iPad — app AiiGrow chế độ máy Con; Windows, Mac, Android có
// màn riêng trong agent của từng máy, cùng chữ, cùng luồng). Ba Mẹ bật theo bé (kid/toi › hoiNhiemVu, mặc định tắt). Chỉ là nhắc nhở: không đổi
// luật khoá — «Thôi, để con hoàn thành trước đã» chỉ đóng màn nhắc. Câu trả lời ⇒ POST hoi-nhiem-vu (máy chủ ghi Nhật ký của bé); mất mạng ⇒
// hàng chờ trên máy, gửi bù khi có mạng (giữ giờ con trả lời + `ma` một lần).
import { useState } from "react";
import { Modal, Platform, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import { D, FD, KT } from "./diu";
import { ChuD, NutD, TheD } from "./ui-diu";
import { duChu, giuLaiKhiLoi } from "./hoi-nhiem-vu-chu";

export type LuaChonNv = "co_viec" | "chac_khong" | "lam_tren_may" | "de_sau";
export type TraLoiNv = { luaChon: LuaChonNv; noiDung: string; luc: string; ma: string; con?: string };

const TIEU_1 = "Con nghĩ còn nhiệm vụ nào con chưa làm không?";
const TIEU_2 = "Con chắc là không còn nhiệm vụ nào ở trường chứ?";

// ---------------------------------------------------------------- nhớ công tắc + hàng chờ (SecureStore iOS / localStorage web)

const KHOA_BAT = "aiig_hoi_nv_bat", KHOA_CHO = "aiig_hoi_nv_cho";
const doc = (k: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k).catch(() => null));
const ghi = (k: string, v: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v).catch(() => {}));
/** Công tắc cuối cùng máy chủ trả (dùng khi mất mạng lúc mở máy). */
export const nhoBat = (bat: boolean) => ghi(KHOA_BAT, bat ? "1" : "0");
export const docBat = async () => (await doc(KHOA_BAT)) === "1";

async function docCho(): Promise<TraLoiNv[]> {
  try { const v = JSON.parse((await doc(KHOA_CHO)) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Gửi câu trả lời; lỗi ⇒ vào hàng chờ (tối đa 20 câu mới nhất). Không bao giờ ném — màn nhắc không được chặn bé. */
export async function guiTraLoi(tl: TraLoiNv, gui: (b: TraLoiNv) => Promise<unknown>) {
  try { await gui(tl); } catch { await ghi(KHOA_CHO, JSON.stringify([...(await docCho()), tl].slice(-20))); }
}
/** Gửi bù hàng chờ (gọi khi có mạng / app về tiền cảnh). Câu máy chủ trả lỗi 4xx (sai dữ liệu) bỏ luôn, lỗi mạng giữ lại. */
export async function guiBuTraLoi(gui: (b: TraLoiNv) => Promise<unknown>) {
  const ds = await docCho();
  if (!ds.length) return;
  const con: TraLoiNv[] = [];
  for (const x of ds) {
    try { await gui(x); } catch (e) { if (giuLaiKhiLoi((e as { status?: number })?.status ?? 0)) con.push(x); }
  }
  await ghi(KHOA_CHO, JSON.stringify(con));
}
export const maMotLan = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

// ---------------------------------------------------------------- màn hỏi (phủ toàn màn, không nút đóng ở bước 1)

export function ManHoiNhiemVu({ mo, traLoi }: { mo: boolean; traLoi: (luaChon: LuaChonNv, noiDung: string) => void }) {
  const [buoc, setBuoc] = useState<1 | 2>(1);
  const [noiDung, setNoiDung] = useState("");
  const xong = (l: LuaChonNv) => { traLoi(l, noiDung.trim()); setBuoc(1); setNoiDung(""); };
  const bamXong = () => { if (duChu(noiDung)) xong("co_viec"); else setBuoc(2); };
  return (
    <Modal visible={mo} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => { /* không đóng bằng nút Back — phải trả lời */ }}>
      <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: D.nen }}>
        <View style={{ flex: 1, justifyContent: "center", gap: KT.khoang, paddingHorizontal: KT.le, maxWidth: 560, width: "100%", alignSelf: "center" }}>
          {buoc === 1 ? (
            <>
              <ChuD kieu="den" co={24} giua>{TIEU_1}</ChuD>
              <ChuD co={15} mau={D.chu2} giua>Con ghi lại để Ba Mẹ cùng xem nhé.</ChuD>
              <TheD mong lom>
                <TextInput value={noiDung} onChangeText={setNoiDung} multiline maxLength={1000} autoFocus accessibilityLabel="Nhiệm vụ con chưa làm"
                  placeholder="Ví dụ: Bài tập Toán trang 25, học thuộc bài Tiếng Việt" placeholderTextColor={D.chu3}
                  style={{ fontFamily: FD.dam, fontSize: 16, color: D.chu, minHeight: 96, padding: 0, textAlignVertical: "top" }} />
              </TheD>
              <NutD chu="Xong" bam={bamXong} />
            </>
          ) : (
            <>
              <ChuD kieu="den" co={24} giua>{TIEU_2}</ChuD>
              <View style={{ gap: 10 }}>
                <NutD chu="Có, con chắc" bam={() => xong("chac_khong")} />
                <NutD chu="Có, con làm trên máy" loai="phu" bam={() => xong("lam_tren_may")} />
                <NutD chu="Thôi, để con hoàn thành trước đã" loai="phu" bam={() => xong("de_sau")} />
              </View>
              <NutD chu="Quay lại ghi nhiệm vụ" loai="chu" bam={() => setBuoc(1)} />
            </>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}
