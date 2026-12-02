// Bộ nghiệm thu các issue «sửa nhiều vòng» — mỗi issue một kịch bản kb-<số>.mjs, chạy trên máy chủ thật + web app thật (khung.mjs).
//   cd server && pnpm build:app && npx next build      # một lần (CI: workflow nghiem-thu)
//   node nghiem-thu/chay.mjs                           # mọi kịch bản
//   node nghiem-thu/chay.mjs 903 876                   # chọn kịch bản
//   NT_ANH=<thư mục> chụp màn ở các bước kiểm · NT_TOM_TAT=<tệp> ghi bảng kết quả markdown (CI: $GITHUB_STEP_SUMMARY)
// Mã thoát: 0 = mọi tiêu chí ĐẠT (BỎ không tính), 1 = có ĐỎ (lỗi thật chưa đạt), 2 = có kịch bản tự hỏng / không có kịch bản (bảng vẫn ghi các ĐỎ đã thấy).
import { readdirSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { GOC_SV, ghiTomTat, KET_QUA } from "./khung.mjs";

const chon = process.argv.slice(2).filter((x) => /^\d+$/.test(x));
const ds = readdirSync(join(GOC_SV, "nghiem-thu")).map((f) => /^kb-(\d+)\.mjs$/.exec(f)?.[1]).filter(Boolean).filter((n) => !chon.length || chon.includes(n)).sort();
const thieu = chon.filter((n) => !ds.includes(n));
if (!ds.length || thieu.length) {
  const cau = `Không có kịch bản cho: ${thieu.join(" ") || "(trống)"} — có: ${readdirSync(join(GOC_SV, "nghiem-thu")).filter((f) => /^kb-\d+\.mjs$/.test(f)).join(" ")}`;
  console.log(cau); if (process.env.NT_TOM_TAT) appendFileSync(process.env.NT_TOM_TAT, `### Nghiệm thu: ${cau}\n`); process.exit(2);
}
let hong = 0;
for (const n of ds) {
  console.log(`\n=== #${n}`);
  // kết quả đã ghi trước khi kịch bản hỏng giữa chừng vẫn giữ (KET_QUA chung của khung.mjs)
  try { const { default: chayKb } = await import(`./kb-${n}.mjs`); await chayKb(); }
  catch (e) { hong++; console.log(`HỎNG kịch bản #${n}: ${e?.stack ?? e}`); KET_QUA.push({ issue: n, kq: "HỎNG", tieuChi: "kịch bản chạy hết", chiTiet: String(e?.message ?? e).slice(0, 600) }); }
}
const tatCa = KET_QUA;
console.log("\n" + ghiTomTat(tatCa, process.env.NT_TOM_TAT));
// kịch bản hỏng thắng: chưa kết luận được hết thì không báo như «chỉ còn lỗi sản phẩm»
process.exit(hong ? 2 : tatCa.some((x) => x.kq === "ĐỎ") ? 1 : 0);
