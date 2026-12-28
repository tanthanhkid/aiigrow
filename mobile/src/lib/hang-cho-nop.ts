// #1077: hàng chờ bài nộp lúc mất mạng — thuần (không React / Expo) để test được; nơi ghi bền do api-tre truyền vào (web: localStorage,
// app: tệp trong thư mục Documents + token phiên trong SecureStore).
// - Mỗi bài lưu kèm bé đã nộp (`con`) + token phiên lúc nộp: chỉ gửi bằng phiên của chính bé đó. «Đổi bé» rồi có mạng ⇒ bài của bé trước
//   gửi bằng token cũ của bé đó; token cũ bị máy chủ từ chối (401/403, bé đã ra khỏi máy) ⇒ GIỮ bài, chờ bé vào lại rồi gửi bằng phiên mới.
// - Ghi bền lỗi (đầy bộ nhớ…) ⇒ bài vẫn nằm trong RAM, gửi được khi app còn mở; màn báo «đừng tắt app» thay vì «không mất».
export type TepNop = { mime: string; base64: string; /** #1460: hình chụp hay chọn từ thư viện (máy chủ cũ bỏ qua) */ nguon?: "chup" | "thu_vien" };
export type BaiNop = { anh: TepNop[]; ghiChu?: string; ghiAm?: TepNop; /** #1152: cách con chọn (anh | ghi_am | van_ban | xong) — máy chủ kiểm nằm trong các cách Ba Mẹ tick */ cach?: string };
export type ViecCho = { id: string; luot: string; con: string | null; token: string | null; /** mốc nộp (ms) */ luc: number; bai: BaiNop;
  /** #1465: bài của một việc trong «Kế hoạch» */ keHoach?: { id: string; viec: string; ten: string };
  /** #1465: máy chủ đã từ chối bài này (hết hạn, đủ số lần…). Giữ lại không kèm hình để nói lý do cho con, không gửi nữa; con bấm «Con biết rồi» thì bỏ. */ loi?: { ma: string; cau: string } };

/** Nơi ghi bền. `doc` bỏ qua mục hỏng; `ghi` ném lỗi khi không ghi được. */
export type KhoHang = { doc: () => Promise<ViecCho[]>; ghi: (v: ViecCho) => Promise<void>; xoa: (id: string) => Promise<void> };
/** Lỗi gửi: `ma` "mat_mang" = chưa tới máy chủ; `status` mã HTTP. */
export type LoiGui = { ma?: string; status?: number; /** câu tiếng Việt của máy chủ */ message?: string; /** trường phụ máy chủ trả kèm */ them?: Record<string, unknown> };
/** `da_nop` nghĩa là lượt không còn nộp được, gồm cả lượt đã đóng: chỉ `trangThai` cho_duyet / duoc_duyet mới là bài đã tới (lần trước mất phản hồi, hoặc máy
 *  khác vừa gửi). Máy chủ cũ không gửi `trangThai` ⇒ coi như đã tới. */
export const daToiRoi = (l: LoiGui) => l.ma === "da_nop" && [undefined, "cho_duyet", "duoc_duyet"].includes(l.them?.trangThai as string | undefined);
/** Mã app tự đặt cho `da_nop` của lượt đã đóng: câu «đã nộp rồi» của máy chủ không đúng cho ca này nên không dùng lại. */
export const BAI_DONG = "bai_dong";
/** Phiên đang dùng trên máy: token + bé (bé chỉ biết khi đã nạp hồ sơ của đúng token đó). */
export type PhienHienTai = { token: string | null; con: string | null };
/** Gửi bằng đúng `token` (bài của bé đang dùng: token phiên lúc bắt đầu lượt gửi; bé khác: token lúc nộp). api-tre: token còn là phiên đang dùng ⇒ client kid. */
export type GuiBai = (luot: string, bai: BaiNop, token: string | null) => Promise<unknown>;

/** Bài chờ quá lâu (bé không vào lại máy) ⇒ bỏ, không giữ ảnh mãi trên máy. */
export const HAN_GIU_MS = 7 * 86_400_000;
/** Bài của bé đang dùng mà máy chủ mãi không nhận (5xx…) ⇒ giữ lâu hơn (chỉnh đồng hồ vài ngày không làm mất bài) nhưng không giữ mãi. */
export const HAN_GIU_HIEN_MS = 30 * 86_400_000;

/** Id tệp / khoá SecureStore an toàn (chữ, số, . - _). Một bài chờ cho mỗi lượt của mỗi bé. */
export const idViec = (luot: string, con: string | null) => `${con ?? "x"}_${luot}`.replace(/[^\w.-]/g, "_").slice(0, 120);

/** Hai bài cùng lượt của cùng một bé (cùng bé đã biết, hoặc cùng token lúc nộp) ⇒ bài sau thay bài trước. */
const cungBai = (a: Omit<ViecCho, "id">, b: Omit<ViecCho, "id">) =>
  a.luot === b.luot && ((!!a.con && a.con === b.con) || (!!a.token && a.token === b.token) || (!a.token && !b.token && !a.con && !b.con));
const cuaBe = (v: ViecCho, p: PhienHienTai) => (!!v.con && v.con === p.con) || (!!v.token && v.token === p.token);
const giongPhien = (a: PhienHienTai, b: PhienHienTai) => a.token === b.token && a.con === b.con;

export function taoHang(kho: KhoHang) {
  const ram = new Map<string, ViecCho>();
  let daNap: Promise<void> | null = null;
  let dangGui: { phien: PhienHienTai; p: Promise<number> } | null = null;
  const nap = () => (daNap ??= kho.doc().then((ds) => { for (const v of ds) if (!ram.has(v.id)) ram.set(v.id, v); }).catch(() => {}));
  // chỉ bỏ đúng bài đã gửi: bài cùng id vừa được nộp lại trong lúc đang gửi thì giữ
  const bo = async (v: ViecCho) => { const r = ram.get(v.id); if (!r || r.luc !== v.luc || r.token !== v.token) return;   // ganCon chỉ thêm bé: vẫn là bài này
    ram.delete(v.id); await kho.xoa(v.id).catch(() => {}); };

  /** Máy chủ từ chối bài của kế hoạch ⇒ thay bằng lời báo cho con (cùng điều kiện «vẫn là bài này» như `bo`). Lần gửi trước đã tới (`daToiRoi`) ⇒ không phải lỗi. */
  const tuChoi = async (v: ViecCho, l: LoiGui) => {
    if (!v.keHoach || daToiRoi(l)) return bo(v);
    const r = ram.get(v.id);
    if (!r || r.luc !== v.luc || r.token !== v.token) return;
    const moi: ViecCho = { ...r, bai: { anh: [] }, loi: l.ma === "da_nop" ? { ma: BAI_DONG, cau: "" } : { ma: l.ma ?? "loi", cau: l.message ?? "" } };
    ram.set(v.id, moi);
    await kho.ghi(moi).catch(() => {});                       // ghi lỗi ⇒ bài cũ còn trên máy, mở lại app gửi lần nữa rồi lại được báo
  };
  const soCho = () => [...ram.values()].filter((v) => !v.loi).length;

  const chay = async (guiBai: GuiBai, phien: PhienHienTai, bay: number): Promise<number> => {
    await nap();
    for (const v of [...ram.values()]) {
      if (ram.get(v.id) !== v) continue;
      // phiên của chính bé: token lúc nộp còn đang dùng, hoặc bé đã vào lại (token mới, cùng bé); bài cũ chưa gắn bé ⇒ phiên đang dùng
      const hien = !!phien.token && (v.token === phien.token || (!!v.con && v.con === phien.con) || (!v.token && !v.con));
      // bài của bé khác giữ quá hạn (bé không vào lại) ⇒ bỏ; bài của bé đang dùng luôn gửi (đồng hồ máy bị chỉnh không làm mất bài)
      const chuaRoBe = !hien && !!v.con && !phien.con;        // chưa nạp được hồ sơ bé đang dùng: có thể chính bé đã nộp ⇒ chưa tính hạn 7 ngày
      if (v.luc <= bay && bay - v.luc > (hien || chuaRoBe ? HAN_GIU_HIEN_MS : HAN_GIU_MS)) { await bo(v); continue; }
      if (v.loi) continue;                                    // đã bị từ chối, chỉ còn chờ con đọc
      if (!hien && !v.token) continue;                        // bài của bé khác mà không có token ⇒ chờ bé đó vào lại
      try {
        await guiBai(v.luot, v.bai, hien ? phien.token : v.token);   // luôn đúng token của lượt này (phiên có thể đổi giữa chừng)
      } catch (e) {
        const l = (e ?? {}) as LoiGui;
        if (l.ma === "mat_mang") break;                       // chưa có mạng: giữ cả hàng
        if ((l.status === 401 || l.status === 403) && hien) break;   // hết phiên / proxy, cổng Wi‑Fi chặn ⇒ dừng, giữ bài
        if (!hien && (l.status === 401 || l.status === 403)) continue;   // token cũ của bé khác bị từ chối ⇒ giữ chờ bé vào lại
        if (l.status === undefined || l.status >= 500 || l.status === 429) continue; // máy chủ trục trặc: giữ bài này, thử bài sau
        // lỗi nghiệp vụ (đã nộp, hết hạn, không có quyền…) ⇒ bỏ khỏi hàng, không gửi mãi
        await tuChoi(v, l);
        continue;
      }
      await bo(v);
    }
    return soCho();
  };

  return {
    nap,
    /** Số bài còn chờ (theo RAM — gọi sau `nap`). */
    so: soCho,
    /** #1465: bài của «Kế hoạch» còn trên máy của đúng bé đang dùng: đang chờ mạng, hoặc bị từ chối mà con chưa đọc (`loi`). Gọi sau `nap`. */
    cuaKeHoach: (phien: PhienHienTai) => [...ram.values()].filter((v) => v.keHoach && cuaBe(v, phien)),
    /** Lượt này vừa nộp được ⇒ lời báo «không gửi được» của lần trước không còn đúng, bỏ đi. */
    async daVao(luot: string, phien: PhienHienTai) { await nap(); for (const v of [...ram.values()]) if (v.loi && v.luot === luot && cuaBe(v, phien)) await bo(v); },
    /** Con đã đọc lý do ⇒ bỏ lời báo. Bài còn chờ gửi thì không đụng. */
    async daDoc(id: string) { const v = ram.get(id); if (v?.loi) await bo(v); },
    /** Xếp bài vào hàng. → true khi đã ghi bền (tắt app vẫn còn). Bài cùng lượt cùng bé thay bài cũ. */
    async them(v: Omit<ViecCho, "id">): Promise<boolean> {
      await nap();
      const viec = { ...v, id: idViec(v.luot, v.con) };
      const cu = [...ram.values()].filter((x) => x.id !== viec.id && cungBai(x, v));
      cu.forEach((x) => ram.delete(x.id));
      ram.set(viec.id, viec);
      // ghi bài mới TRƯỚC rồi mới xoá bài cũ trên máy: ghi lỗi thì bài cũ vẫn còn sau khi tắt app
      try { await kho.ghi(viec); } catch { return false; }
      for (const x of cu) await kho.xoa(x.id).catch(() => {});
      return true;
    },
    /** Nộp lúc chưa biết bé (mở app mất mạng, chưa nạp được hồ sơ) ⇒ khi biết bé của token đó thì gắn vào bài (để bé vào lại vẫn gửi được). */
    async ganCon(token: string, con: string) {
      await nap();
      for (const v of [...ram.values()]) {
        if (v.con || v.token !== token) continue;
        const moi = { ...v, con };
        ram.set(v.id, moi);                                      // giữ id cũ (tệp / khoá token theo id lúc nộp)
        await kho.ghi(moi).catch(() => {});
      }
    },
    /** Gửi lại cả hàng. → số bài còn chờ. Lời gọi chồng nhau cùng phiên (màn + AppState + hẹn giờ) dùng chung một lượt; phiên khác ⇒ chạy tiếp sau lượt đang chạy. */
    gui(guiBai: GuiBai, phien: PhienHienTai, bay: number): Promise<number> {
      if (dangGui && giongPhien(dangGui.phien, phien)) return dangGui.p;
      const truoc = dangGui?.p.catch(() => 0) ?? Promise.resolve(0);
      const muc = { phien, p: truoc.then(() => chay(guiBai, phien, bay)) };
      dangGui = muc;
      muc.p.finally(() => { if (dangGui === muc) dangGui = null; }).catch(() => {});
      return muc.p;
    },
  };
}
