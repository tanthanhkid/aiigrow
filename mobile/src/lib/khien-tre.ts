// #1071 — chế độ máy Con khoá thật trên iPhone / iPad: điều phối module native `aiigrow-khien` (xin quyền, token máy, nhịp + áp khiên,
// lời xin từ màn chặn). Thuần (không React / React Native) để test bằng module giả; nối với app ở khien-app.ts.
// Không có module native (Android, web, bản iOS prebuild không bật AIIGROW_KHIEN) ⇒ `coKhien=false` ⇒ mọi hàm không làm gì (hành vi cũ).
import type { KetQuaDongBo, Khien, NguonDongBo, XinTuManChan } from "../../modules/aiigrow-khien/src/vo.ts";

/** Đồng bộ định kỳ khi app đang mở (agent-ios giữ long-poll; app dùng nhịp ~3 phút, ở nền do BGAppRefreshTask của module). */
export const KHIEN_NHIP_MS = 3 * 60_000;
/** Lời xin bấm trên màn chặn cũ hơn mốc này thì bỏ (Con mở app hôm sau không bị đẩy sang màn xin). */
export const XIN_MAN_CHAN_HAN_MS = 30 * 60_000;

export type KhienCan = Pick<Khien, "coKhien" | "datMay" | "dongBo" | "apLai" | "layXinTuManChan">;

/** Câu cho màn «Chưa giữ được giờ chơi» theo mã lỗi native (`String(describing: FamilyControlsError)`) — câu theo agent-ios/MoHinhApp.cauLoiQuyen. */
export function cauLoiQuyen(loi?: string | null): string {
  const l = loi ?? "";
  if (/authorizationCanceled/i.test(l)) return "Ba Mẹ bấm «Không cho phép» nên AiiGrow chưa đếm giờ.";
  if (/invalidAccountType/i.test(l)) return "Máy chưa dùng tài khoản Apple trẻ em. Chọn «Không / không biết» để xác nhận bằng Face ID / mật mã máy.";
  if (/authorizationConflict/i.test(l)) return "Máy này đang được một ứng dụng quản lý khác giữ quyền. Gỡ quyền của ứng dụng đó trong Cài đặt › Thời gian sử dụng rồi thử lại.";
  if (/restricted/i.test(l)) return "Cài đặt của máy đang chặn quyền này. Ba Mẹ kiểm tra Cài đặt › Thời gian sử dụng.";
  if (/networkError/i.test(l)) return "Cần mạng để Apple xác nhận. Bật Wi‑Fi hoặc 4G rồi thử lại nhé.";
  if (/authenticationMethodUnavailable/i.test(l)) return "Máy cần đặt mật mã màn hình trước khi cấp quyền.";
  return "Chưa cấp được quyền Thời gian sử dụng. Kiểm tra máy chạy iOS 16 trở lên và đã đăng nhập iCloud, rồi thử lại.";
}

/** Câu khi máy không cấp được quyền (Simulator / máy không hỗ trợ) — không chặn luồng ghép. */
export const CAU_KHONG_HO_TRO = "Máy này không cấp được quyền Thời gian sử dụng (máy ảo hoặc iOS cũ). AiiGrow vẫn chạy nhưng chưa khoá được app.";

/** «Ba Mẹ xác nhận» — `.child` (máy đăng nhập Apple ID của con trong Chia sẻ trong gia đình) hỏi Apple ID của Ba Mẹ; `.individual` hỏi
 *  Face ID / mật mã của chính máy này (agent-ios MoHinhApp / ManCai). */
export const cauXacNhan = (conTrongGiaDinh: boolean) => (conTrongGiaDinh ? "Bằng Apple ID của Ba Mẹ" : "Bằng Face ID / mật mã máy này");

/** #1360: máy dùng Apple ID người lớn (`.individual`) ⇒ con tự xoá AiiGrow / tắt quyền chỉ bằng Face ID / mật mã — nhắc lúc ghép iPhone. */
export const HUONG_DAN_APPLE_ID_TRE_EM = "Để con không tự gỡ được: cho máy con dùng Apple ID trẻ em trong Chia sẻ trong gia đình.";

/** #1360 (mở lại 17/12): màn «Sửa trên máy của con» cho mục `appleIdTreEm` — app tự nói rõ máy Apple ID người lớn thì con tự gỡ được khoá
 *  và tách cách chuyển sang Apple ID trẻ em thành từng bước (khớp web), không dùng câu «Ba Mẹ xác nhận bằng Apple ID của Ba Mẹ». */
export const CANH_BAO_APPLE_ID_NGUOI_LON = "Máy của con đang dùng Apple ID người lớn nên con tự gỡ được khoá: xoá AiiGrow hoặc tắt quyền Thời gian sử dụng chỉ bằng Face ID / mật mã máy.";
export const BUOC_CHUYEN_APPLE_ID_TRE_EM: readonly { ten: string; cach: string }[] = [
  { ten: "Tạo Apple ID trẻ em", cach: "Trên iPhone của Ba Mẹ: Cài đặt › Gia đình › Thêm thành viên › Tạo tài khoản trẻ em." },
  { ten: "Đăng nhập Apple ID trẻ em trên máy của con", cach: "Trên máy của con: Cài đặt › tên tài khoản › Đăng xuất, rồi đăng nhập Apple ID trẻ em vừa tạo." },
  { ten: "Cho phép lại AiiGrow", cach: "Cài đặt › Thời gian sử dụng › tắt quyền của AiiGrow; mở AiiGrow › «Nhờ Ba Mẹ cho phép lại» › chọn «Có» ở câu «… có tài khoản Apple trẻ em không?». Từ đó gỡ app hay tắt quyền đều cần Ba Mẹ đồng ý." },
];

export type KetQuaQuyen = { kq: "duoc" | "tu_choi" | "khong_ho_tro"; cau?: string };

/** Bước quyền khi ghép: hỏi hệ thống, dịch kết quả cho màn. `chua` sau khi hỏi (hộp bị đóng ngang) coi như chưa cho phép. */
export async function xinQuyenGhep(k: Pick<Khien, "coKhien" | "xinQuyenChiTiet">, conTrongGiaDinh: boolean): Promise<KetQuaQuyen> {
  if (!k.coKhien) return { kq: "khong_ho_tro" };
  const r = await k.xinQuyenChiTiet(conTrongGiaDinh);
  if (r.quyen === "duoc") return { kq: "duoc" };
  if (r.quyen === "khong_ho_tro") return { kq: "khong_ho_tro", cau: CAU_KHONG_HO_TRO };
  if (r.quyen === "chua" && !r.loi) return { kq: "tu_choi", cau: "Ba Mẹ chưa xác nhận xong. Bấm «Nhờ Ba Mẹ cho phép lại» để máy hỏi lại nhé." };
  return { kq: "tu_choi", cau: cauLoiQuyen(r.loi) };
}

/** Màn mở khi Con chạm thông báo từ màn chặn (ShieldAction ghi `loai`: "vay" hết sao · "cai" app ngoài danh sách · trống = máy chưa ai vào / khác ⇒ không mở màn nào).
 *  Chưa có bé nào vào máy ⇒ null (app tự ở màn chọn tên). Lời xin cũ (quá hạn) ⇒ null. */
export function denTuManChan(x: XinTuManChan | null, coPhienCon: boolean, bayGio: number): string | null {
  if (!x) return null;
  const luc = Date.parse(x.luc);
  if (Number.isFinite(luc) && bayGio - luc > XIN_MAN_CHAN_HAN_MS) return null;
  if (!coPhienCon) return null;
  if (x.loai === "cai") return "/tre/xin-phep?loai=cai_app";
  if (x.loai === "vay") return "/tre/them-gio";
  return null;                                   // máy chưa ai vào / Ba Mẹ khoá…: mở app là đủ, không đẩy sang màn xin
}

export type PhuThuocNhip = {
  khien: KhienCan;
  mayChu: string;
  /** Token máy JS (SecureStore) — null = chưa ghép. */
  layToken: () => string | null;
  coPhienCon: () => boolean;
  /** Máy bị gỡ khỏi gia đình (`daGo`: Ba Mẹ gỡ ⇒ gỡ khiên) hoặc máy chủ trả 401 ⇒ xoá token JS + về màn ghép. */
  veGhep: (daGo: boolean) => void;
  moMan: (duong: string) => void;
  bayGio: () => number;
  hen: (fn: () => void, ms: number) => () => void;
};

const UU_TIEN: Record<NguonDongBo, number> = { nen: 0, bat: 1, tay: 2 };

/** Nhịp của chế độ Con: khi nào gọi `dongBo`, xử lý `chuaGhep`, lời xin từ màn chặn. */
export function taoNhipKhien(p: PhuThuocNhip) {
  let choDat: Promise<void> = Promise.resolve();
  let dang: Promise<KetQuaDongBo | null> | null = null;
  let lai: NguonDongBo | null = null;       // lượt gọi chen khi đang chạy ⇒ chạy thêm một lượt, giữ nguồn quan trọng nhất
  let huyHen: (() => void) | null = null;
  let the = 0;                               // dung() tăng ⇒ lượt đang chạy dở không chuyển màn nữa (đã rời /tre)

  /** Lời xin chỉ đọc (đọc là xoá) khi đã có bé vào máy — máy chưa ai vào thì giữ tới khi bé nhập PIN xong (lượt đồng bộ sau đăng nhập). */
  const xemXin = () => {
    if (!p.coPhienCon()) return;
    const d = denTuManChan(p.khien.layXinTuManChan(), true, p.bayGio());
    if (d) p.moMan(d);
  };

  const datMay = (token: string | null): Promise<void> => {
    if (!p.khien.coKhien) return Promise.resolve();
    const truoc = choDat;
    choDat = truoc.then(() => p.khien.datMay({ token, mayChu: p.mayChu }));
    return choDat;
  };

  /** Một lượt nhịp + áp khiên. Đang chạy ⇒ hẹn thêm đúng một lượt sau (vd bé vừa đăng nhập giữa lượt cũ — khiên phải theo bé mới). */
  const dongBo = (nguon: NguonDongBo): Promise<KetQuaDongBo | null> => {
    if (!p.khien.coKhien || !p.layToken()) return Promise.resolve(null);
    if (dang) { if (lai === null || UU_TIEN[nguon] > UU_TIEN[lai]) lai = nguon; return dang; }
    const chay = async (): Promise<KetQuaDongBo | null> => {
      let r: KetQuaDongBo | null = null;
      let n: NguonDongBo | null = nguon;
      let daGhiLai = false;
      lai = null;
      try {
        while (n) {
          const theLuc = the;                // dung() giữa lượt ⇒ lượt này không chuyển màn; lượt chen sau batDau thì có
          await choDat;                      // native chạy theo thứ tự tới lượt ⇒ datMay vừa gọi phải xong trước
          const tk = p.layToken();
          if (!tk) return r;
          r = await p.khien.dongBo(n);
          if (r.chuaGhep && r.loi !== "da_doi_may") {
            // native chưa có token (ghi Keychain lỗi lúc ghép…) mà JS còn token ⇒ ghi lại rồi thử một lần, KHÔNG xoá ghép
            if (!r.daGo && !r.loi && !daGhiLai) { daGhiLai = true; void datMay(tk); continue; }
            if (r.daGo || r.loi === "chua_ghep") { if (theLuc === the) p.veGhep(!!r.daGo); return r; }
            return r;
          }
          if (theLuc === the) xemXin();
          n = lai; lai = null;
        }
        return r;
      } finally {
        dang = null;
        const con = lai; lai = null;           // lượt thoát sớm còn lượt chen chờ (vd «Khoá lại» = tay) ⇒ chạy tiếp, không bỏ
        if (con) void dongBo(con);
      }            // bỏ «đang chạy» ngay lúc kết thúc (cùng nhịp): lời gọi tới sau đó chạy lượt mới, không bị nuốt
    };
    dang = chay();
    return dang;
  };

  const dungHen = () => { huyHen?.(); huyHen = null; the++; };

  return {
    datMay,
    dongBo,
    /** Vào /tre hoặc app về tiền cảnh: áp lại từ kế hoạch đã nhớ (không mạng), đồng bộ ngay, giữ nhịp định kỳ. */
    batDau(apLai = false) {
      if (!p.khien.coKhien) return;
      if (apLai && p.layToken()) p.khien.apLai();
      void dongBo("bat");
      if (!huyHen) huyHen = p.hen(() => { void dongBo("bat"); }, KHIEN_NHIP_MS);
    },
    /** App xuống nền / rời /tre: dừng nhịp định kỳ (nền do BGTask native); lượt đang chạy dở không chuyển màn. */
    dung: dungHen,
    /** Chạm thông báo «Xin Ba Mẹ…» từ màn chặn. */
    xemXin,
  };
}

export type NhipKhien = ReturnType<typeof taoNhipKhien>;
