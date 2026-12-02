// Bộ nghiệm thu các issue «sửa nhiều vòng» — mỗi issue một kịch bản kb-<số>.mjs, chạy trên máy chủ thật + web app thật (khung.mjs).
//   cd server && pnpm build:app && npx next build      # một lần (CI: workflow nghiem-thu)
//   node nghiem-thu/chay.mjs                           # mọi kịch bản
//   node nghiem-thu/chay.mjs 903 876                   # chọn kịch bản
//   NT_ANH=<thư mục> chụp màn ở các bước kiểm · NT_TOM_TAT=<tệp> ghi bảng kết quả markdown (CI: $GITHUB_STEP_SUMMARY)
// Mã thoát: 0 = mọi tiêu chí ĐẠT (BỎ không tính), 1 = có ĐỎ (lỗi thật chưa đạt), 2 = kịch bản tự hỏng (không kết luận được).
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { GOC_SV, ghiTomTat } from "./khung.mjs";

const chon = process.argv.slice(2).filter((x) => /^\d+$/.test(x));
const ds = readdirSync(join(GOC_SV, "nghiem-thu")).map((f) => /^kb-(\d+)\.mjs$/.exec(f)?.[1]).filter(Boolean).filter((n) => !chon.length || chon.includes(n)).sort();
const tatCa = []; let hong = 0;
for (const n of ds) {
  console.log(`\n=== #${n}`);
  const { default: chayKb } = await import(`./kb-${n}.mjs`);
  try { tatCa.push(...(await chayKb())); }
  catch (e) { hong++; console.log(`HỎNG kịch bản #${n}: ${e?.stack ?? e}`); tatCa.push({ issue: n, kq: "HỎNG", tieuChi: "kịch bản chạy hết", chiTiet: String(e?.message ?? e) }); }
}
console.log("\n" + ghiTomTat(tatCa, process.env.NT_TOM_TAT));
process.exit(tatCa.some((x) => x.kq === "ĐỎ") ? 1 : hong ? 2 : 0);
