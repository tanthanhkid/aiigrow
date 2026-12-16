// Bộ nghiệm thu các issue «sửa nhiều vòng» — mỗi issue một kịch bản kb-<số>.mjs, chạy trên máy chủ thật + web app thật (khung.mjs).
//   cd server && pnpm build:app && npx next build      # một lần (CI: workflow nghiem-thu)
//   node nghiem-thu/chay.mjs                           # mọi kịch bản
//   node nghiem-thu/chay.mjs 903 876                   # chọn kịch bản
//   node nghiem-thu/chay.mjs --bat-buoc                # đúng các kịch bản BẮT BUỘC (cổng deploy: workflow nghiem-thu, job bat-buoc)
//   node nghiem-thu/chay.mjs --con-lai                 # các kịch bản chưa đạt, chạy để theo dõi
//   NT_ANH=<thư mục> chụp màn ở các bước kiểm · NT_TOM_TAT=<tệp> ghi bảng kết quả markdown (CI: $GITHUB_STEP_SUMMARY)
// Mã thoát: 0 = mọi tiêu chí ĐẠT (BỎ không tính), 1 = có ĐỎ (lỗi thật chưa đạt), 2 = có kịch bản tự hỏng / không có kịch bản (bảng vẫn ghi các ĐỎ đã thấy).
import { readdirSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { GOC_SV, ghiTomTat, KET_QUA } from "./khung.mjs";

/** Đỏ ⇒ không deploy máy chủ (scripts/deploy-vps.sh đòi job bat-buoc xanh ở đúng commit). Thêm kịch bản mới ⇒ thêm vào đây. */
const BAT_BUOC = ["876", "928", "969", "1336"];
/** Đang ĐỎ từ trước khi có cổng (16/12/2026) — đạt lại thì chuyển lên BAT_BUOC. Không thêm vào đây để né một kịch bản vừa đỏ. */
const CHUA_DAT = {
  896: "hộp «Gỡ AiiGrow khỏi máy này» không hiện nội dung kịch bản tìm (xác nhận Google / Facebook / mật khẩu, hẹn gỡ)",
  903: "không đọc được số ở màn Hôm nay và App & web",
};
const moiKb = readdirSync(join(GOC_SV, "nghiem-thu")).map((f) => /^kb-(\d+)\.mjs$/.exec(f)?.[1]).filter(Boolean);
// mỗi kịch bản phải nằm ở đúng một danh sách, và kịch bản bắt buộc phải còn tệp — không để cổng hở vì quên khai hoặc xoá nhầm
const lech = [...moiKb.filter((n) => BAT_BUOC.includes(n) === (n in CHUA_DAT)).map((n) => `kb-${n} phải ở đúng một danh sách`), ...BAT_BUOC.filter((n) => !moiKb.includes(n)).map((n) => `thiếu kb-${n}.mjs`)];
if (lech.length) { console.log(`Danh sách kịch bản lệch: ${lech.join(" · ")}`); process.exit(2); }

const batBuoc = process.argv.includes("--bat-buoc"), conLai = process.argv.includes("--con-lai");
const chon = batBuoc ? BAT_BUOC : conLai ? Object.keys(CHUA_DAT) : process.argv.slice(2).filter((x) => /^\d+$/.test(x));
if (conLai && !chon.length) { console.log("Không còn kịch bản nào chưa đạt."); process.exit(0); }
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
// kịch bản chạy hết mà không có tiêu chí nào ĐẠT (bỏ hết / thoát sớm) không được coi là đạt
for (const n of ds) if (!KET_QUA.some((x) => String(x.issue) === n && x.kq !== "BỎ")) { hong++; KET_QUA.push({ issue: n, kq: "HỎNG", tieuChi: "có ít nhất một tiêu chí được kiểm", chiTiet: "" }); }
const tatCa = KET_QUA;
console.log("\n" + ghiTomTat(tatCa, process.env.NT_TOM_TAT));
// kịch bản hỏng thắng: chưa kết luận được hết thì không báo như «chỉ còn lỗi sản phẩm»
process.exit(hong ? 2 : tatCa.some((x) => x.kq === "ĐỎ") ? 1 : 0);
