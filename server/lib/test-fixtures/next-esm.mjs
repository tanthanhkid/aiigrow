// Chỉ cho `node --test`: Node ESM đòi đuôi tệp, mà mã Next viết `import … from "next/headers"` (bundler của Next tự giải). Hook này
// thêm ".js" cho `next/<tên>` để test nhập được lib/data.ts, lib/thao-tac.ts (qua auth.ts). Không chạy trong app thật.
// `--test-force-exit` ở package.json: PGlite đặt hẹn giờ 10 s không unref ⇒ mỗi tệp xong rồi vẫn đứng thêm ~9 s (157 tệp: 14 phút, chỉ ~5 phút là chạy thật).
// Cờ này thoát sau khi MỌI bài của tệp đã xong; bài đỏ vẫn đỏ.
import { registerHooks } from "node:module";

// #1047: mua quà «Ba Mẹ mua» tắt mặc định (lib/mua-qua.ts) — test chạy với cờ BẬT để giữ phủ đường mua; test #1047 tự tắt bằng datMuaQua(false).
process.env.MUA_QUA_BAT ??= "1";

registerHooks({
  resolve(spec, ctx, next) {
    if (/^next\/[a-z-]+$/.test(spec)) return next(`${spec}.js`, ctx);
    return next(spec, ctx);
  },
});
