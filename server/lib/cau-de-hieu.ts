// #1359: câu cảnh báo cho Ba Mẹ đọc hiểu — không lộ tên trường kỹ thuật của nhịp (quyenQuanLy, monitor, troNang…) hay chữ «nhịp».
// Dùng khi GHI cảnh báo mới (tuan-thu.ts, bao-mat-quan-ly.ts) và khi ĐỌC cảnh báo đã ghi bằng câu cũ (nhat-ky.ts, thong-bao.ts, can-de-y.ts) — thuần.

/** Tên dễ hiểu của thành phần agent báo tắt (`thanhPhan` trong nhịp). */
export function tenThanhPhan(k: string, nen: string): string {
  switch (k) {
    case "quyenQuanLy": return nen === "ios" ? "quyền Thời gian sử dụng" : nen === "android" ? "quyền quản lý thiết bị" : "quyền quản lý";
    case "monitor": return "phần theo dõi thời gian";
    case "troNang": return "quyền Trợ năng";
    case "usageStats": return "quyền Truy cập dữ liệu sử dụng";
    case "dichVu": return "dịch vụ AiiGrow";
    case "khay": return "biểu tượng AiiGrow";
    default: return "một phần của AiiGrow";
  }
}

/** «AiiGrow trên máy đã bị tắt quyền Thời gian sử dụng, phần theo dõi thời gian». */
export function cauAppTat(tat: string[], nen: string): string {
  const ds = [...new Set(tat.map((k) => tenThanhPhan(k.trim(), nen)))];
  return ds.length ? `AiiGrow trên máy đã bị tắt ${ds.join(", ")}` : "AiiGrow trên máy đã bị tắt";
}

/** Câu cảnh báo đã lưu bằng mẫu cũ ⇒ câu dễ hiểu. Câu mới / câu khác giữ nguyên. `nen` = nền tảng máy (không biết ⇒ tên chung). */
export function lamDeHieu(noiDung: string, nen?: string | null): string {
  return noiDung
    .replace(/AiiGrow trên máy bị tắt một phần(?: \(([^)]*)\))?/, (_, ds?: string) => cauAppTat(ds ? ds.split(",").filter((x) => x.trim()) : [], nen ?? ""))
    .replace(/khoá tới khi có nhịp lại/g, "khoá tới khi máy báo về lại")
    .replace(/không gửi nhịp/g, "không báo về AiiGrow");
}
