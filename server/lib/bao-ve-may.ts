// #1413: mốc và trạng thái chờ của «chưa được bảo vệ» — phần thuần, dongBo (may-con.ts) gọi trước khi lưu devices.status.
//   status.quyenThieuTu {<quyền>: ISO} = lúc máy BẮT ĐẦU thiếu quyền đó. Vẫn thiếu ⇒ giữ mốc (đồng bộ không làm cùng một sự cố thành mới); có lại ⇒ bỏ mốc.
//   status.choCon (agent) = vừa cài, con chưa đăng nhập Windows lần nào; status.choConTu = lúc máy chủ thấy lần đầu. Quá CHO_CON_MS ⇒ hết chờ, tính như thường.
type Quyen = Record<string, boolean> | null;
type St = Record<string, unknown>;

/** Chờ con đăng nhập lần đầu tối đa chừng này; sau đó máy vẫn dùng tài khoản khác thì báo Ba Mẹ như thường. */
export const CHO_CON_MS = 24 * 3_600_000;

const iso = (v: unknown): string | null => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : null);

/** Trạng thái sẽ lưu, đã kèm mốc. `cu` = status đang lưu, `moi` = status vừa gộp, `quyenCua` = gia-dinh.ts › quyenCuaMay. */
export function kemMocBaoVe(cu: St | null | undefined, moi: St, quyenCua: (st: St) => Quyen, lanCuoiCu: Date | string | null, now: Date): St {
  const ra: St = { ...moi };
  const truoc = (cu ? quyenCua(cu) : null) ?? {};
  // agent chưa biết khay còn chạy không (dịch vụ vừa khởi động lại, con đăng xuất, khay vừa có lại) mà máy chủ đang ghi thiếu ⇒ giữ «thiếu» tới khi khay thật sự báo về
  if (ra.khayChuaRo === true && truoc.khay === false && ra.quyen && typeof ra.quyen === "object") ra.quyen = { ...(ra.quyen as object), khay: false };
  const mocCu = (cu?.quyenThieuTu && typeof cu.quyenThieuTu === "object" ? cu.quyenThieuTu : {}) as St;
  const moc: Record<string, string> = {};
  for (const [ma, co] of Object.entries(quyenCua(ra) ?? {})) {
    if (co === true) continue;
    // đã thiếu từ trước khi có mốc (máy chủ cũ) ⇒ lấy lần liên lạc trước
    const tuTruoc = ma in truoc && truoc[ma] !== true;
    moc[ma] = (tuTruoc ? iso(mocCu[ma]) ?? (lanCuoiCu ? new Date(lanCuoiCu).toISOString() : null) : null) ?? now.toISOString();
  }
  ra.quyenThieuTu = moc;
  // agent báo hết chờ (con đã vào) ⇒ bỏ mốc; bản agent cũ không gửi ⇒ không bao giờ chờ
  ra.choConTu = ra.choCon === true ? iso(cu?.choConTu) ?? now.toISOString() : null;
  return ra;
}

/** Máy vừa cài, đang chờ con đăng nhập Windows lần đầu (còn trong hạn). Mốc so với lần máy liên lạc gần nhất, không cần đồng hồ. */
export function dangChoCon(may: { status?: St | null; last_seen: Date | string | null }): boolean {
  const tu = iso(may.status?.choConTu);
  return may.status?.choCon === true && !!tu && !!may.last_seen && new Date(may.last_seen).getTime() - Date.parse(tu) < CHO_CON_MS;
}

/** Lúc sự cố «chưa được bảo vệ» bắt đầu = mốc sớm nhất của các quyền còn thiếu; không có mốc ⇒ lần liên lạc gần nhất (như trước). */
export function thieuTuLuc(may: { status?: St | null; last_seen: Date | string | null }, ma: readonly string[]): Date {
  const moc = (may.status?.quyenThieuTu ?? {}) as St;
  const ds = ma.flatMap((k) => { const x = iso(moc[k]); return x ? [Date.parse(x)] : []; });
  return ds.length ? new Date(Math.min(...ds)) : new Date(may.last_seen!);
}
