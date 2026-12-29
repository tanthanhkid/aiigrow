# CI rà lỗi app Ba Mẹ

Workflow `.github/workflows/mobile.yml` (ubuntu-latest). Chạy khi `pull_request` hoặc push `main` đụng `mobile/**`, `server/**` hoặc chính tệp workflow, và chạy tay được (`workflow_dispatch`).
Lượt cũ cùng nhánh bị huỷ khi có lượt mới (`concurrency`).

| Job | Kiểm gì | Thời gian |
|---|---|---|
| `kiem` | mobile: `expo install --check`, `tsc`, `expo lint`, `node --test`; server: `tsc`, toàn bộ test (PGlite trong tiến trình); test tranh chấp `server/lib/*-pg.test.ts` và seed CI trên **Postgres 16 thật** (service) + kiểm seed bị chặn khi `NODE_ENV=production` / thiếu cờ | ~6 phút |
| `web` | `expo export --platform web` với `EXPO_PUBLIC_API=/` (giống cổng localhost `scripts/deploy-prod.sh --chi-kiem`) → artifact `web-dist` | ~1–2 phút |
| `giao-dien (1/6 … 6/6)` | `mobile/scripts/pha.mjs` trên Chrome headless, `PHA_SHARD=i/6` (chia xoay vòng danh sách màn và kịch bản): mỗi shard chạy cổng giao diện (màn × 320/390/390 giãn + lượt chữ dài) rồi kịch bản luồng của phần mình, song song 6 job. Có SAI / lỗi giao diện / TREO ⇒ job đỏ | xem bảng đo trong PR #tang-toc-pha |
| `giao-dien (tre giao-dien)` · `giao-dien (tre luong)` | `mobile/scripts/pha-tre.mjs` cho màn Con (`/tre`), hai lượt song song: cổng giao diện và kịch bản luồng; artifact `giao-dien-tre-<lượt>` | ≤ 25 phút |
| `giao-dien-tong` | đỏ nếu bất kỳ shard nào (kể cả hai lượt màn Con) đỏ / bị huỷ | ~10 giây |

`pha.mjs` chặn mọi `/api` bằng CDP và trả dữ liệu giả — không cần máy chủ. Máy chủ thật + dữ liệu thật dùng seed bên dưới.

## Quy trình PR và CI (16/12/2026)

Mở PR (push nhánh không có PR không chạy; push chỉ chạy trên `main`) ⇒ các workflow theo `paths` chạy, check `cong` gom kết quả; `cong` xanh mới gộp được
(`docs/GITHUB-CHONG-LOI.md` › Khoá main). Rà PR ≤3 lượt, gộp squash. CI trên main đỏ ⇒ `ci-do-tao-issue` tự tạo issue nhãn `ci-do`, sửa bằng PR mới, **không revert**.
Chờ rồi gộp: `gh pr checks <số> --required --watch --fail-fast && gh pr merge <số> --squash`.

Muốn xem lỗi một lượt: `gh run download <id> -n giao-dien-<i>` đọc `pha-*.txt`. Watchdog `PHA_HAN_GIAY` (90 s) bắt màn treo: `TREO <tên>`, mã thoát 3.

Issue `ci-do` (`.github/workflows/ci-do-tao-issue.yml`): nghe `workflow_run` của `mobile`, `agent-win`, `agent-mac`, `agent-android`, `agent-ios`, `quet`, `quyen-apple`, `nghiem-thu`, `dem` trên `main`.
Đỏ = failure / timed_out / startup_failure / cancelled (cancelled do có run mới hơn thì bỏ). Đã có issue mở cùng workflow+job ⇒ chỉ comment lượt mới.
Lưới an toàn: cron 6 giờ/lần quét run main 24 giờ qua còn đỏ mà chưa ghi. Chạy tay: `gh workflow run ci-do-tao-issue -f run_id=<id>` (bỏ `run_id` = quét 24 giờ).

**Chưa kiểm ≠ đỏ ≠ xanh.** GitHub không cấp được máy (thường là macOS: job `cancelled`, 0 bước, chú thích «not acquired by Runner») không phải lỗi mã:
`scripts/ci/thieu-may.mjs` nhận ra đúng ca đó, `ci-do-tao-issue` tự chạy lại (tối đa 3 lượt), hết lượt thì mở issue `ci-chua-kiem`. Run vẫn không xanh và
Summary liệt kê job chưa chạy. Lỗi thật, hết giờ, huỷ giữa chừng, không đọc được chú thích ⇒ xử lý như cũ.

## Test chống lỗi cũ

- **Sửa lỗi ⇒ kèm test tái hiện** trong cùng PR, đặt vào bộ test sẵn có của phần đó; test phải đỏ khi bỏ chỗ sửa. Lỗi chỉ thấy trên máy thật thì ghi rõ trong PR là chưa tự kiểm được.
- Test **hành vi** (số sao, mở / chặn, còn / mất dữ liệu), không chốt nguyên câu chữ, toạ độ, số màn, số bản. Giờ truyền vào, không đọc đồng hồ hay mạng thật.
- **Tính năng mới cố ý đổi hành vi cũ ⇒ sửa test cũ trong cùng PR** và nói lý do ở mô tả PR. Test cũ không phải lý do để giữ hành vi cũ; nhưng đừng xoá test chỉ để CI xanh.
- Lỗi hai yêu cầu cùng lúc ⇒ tệp `server/lib/<tên>-pg.test.ts` (tự được chạy trên Postgres thật; PGlite một kết nối không lộ lỗi này).
- **Test chập chờn**: chạy lại để gộp được thì vẫn mở issue và sửa gốc (đồng hồ, thứ tự, chờ cố định). Không thêm tự-chạy-lại quanh test, không nới ngưỡng cho qua.

## Chạy tay

```sh
gh workflow run mobile -R tanthanhkid/aiigrow --ref <nhánh>                 # mặc định chụp MỌI màn
gh workflow run mobile -R tanthanhkid/aiigrow --ref <nhánh> -f chup_tat_ca=false   # chỉ chụp màn lỗi
gh run list -R tanthanhkid/aiigrow -w mobile -L 5
```

## Artifact

- `giao-dien-<i>` (i = 1..6): `pha-giao-dien-<i>.txt` + `pha-luong-<i>.txt` (log đủ) + `anh/*.png` (màn lỗi; chạy tay thì mọi màn). Tóm tắt lỗi nằm ở Summary của lượt chạy.
- `web-dist`: bản web Expo đã dựng (giữ 3 ngày).

```sh
gh run download <run-id> -R tanthanhkid/aiigrow -n giao-dien-1 -D /tmp/gd-1
```

## Dữ liệu thử + đăng nhập không OTP (cho kiểm e2e trên máy chủ thật)

`server/scripts/seed-ci.ts` (logic ở `server/lib/seed-ci.ts`) tạo một nhà Ba Mẹ đi qua đúng API của app/agent:
Ba Mẹ «Mẹ Lan» `0900000001` / mật khẩu `aiigrow-ci-123`; 3 con (Nguyễn Ngọc Bảo Anh, Bill — đang nợ 15 sao, Na);
3 máy con đã ghép (2 Windows, 1 Android); 3 việc chờ duyệt; bộ quà mẫu; lời xin mở web `scratch.mit.edu` + cài app `Minecraft` đang chờ.

```sh
cd server
AIIGROW_CI_LOGIN=1 DATABASE_URL=postgres://postgres:postgres@localhost:5432/aiigrow \
  SEED_CI_RA=/tmp/seed.json node --import ./lib/test-fixtures/next-esm.mjs scripts/seed-ci.ts
```

In/ghi JSON: `dinhDanh`, `matKhau`, `token` (phiên Ba Mẹ — dùng thẳng `Authorization: Bearer`), `con[]`, `may[]` (token máy con),
`luotChoDuyet[]`, `yeuCauCho[]`, `conNo`. Đổi số/mật khẩu: `SEED_CI_SDT`, `SEED_CI_MAT_KHAU`.

Đăng nhập không OTP = **mật khẩu thường** (`POST /api/m/dang-nhap`) — máy chủ không có đường cửa sau nào. OTP chỉ dùng lúc đăng ký,
và seed lấy mã ở chế độ thử (không phải production). Seed **từ chối chạy** (mã thoát 2) khi: thiếu `AIIGROW_CI_LOGIN=1`, `NODE_ENV=production`,
có `AIIGROW_BAT_BUOC_DB=1`, hoặc `DATABASE_URL` không trỏ `localhost` / `127.0.0.1` / `::1`. Test: `server/lib/seed-ci.test.ts`;
job `kiem` chạy lại hai trường hợp bị chặn trên runner.

## Máy chạy job Linux: Mac mini hoặc GitHub

Biến kho `CI_MAC_MINI` = `bat` ⇒ `mobile`, `nghiem-thu`, `quet`, `cong`, `quyen-apple / tinh` chạy trên runner riêng (máy ảo Linux ARM64); giá trị khác hoặc xoá biến ⇒ `ubuntu-latest` như cũ, không phải sửa mã. Máy riêng chết thì tắt biến rồi chạy lại các run đang chờ.

- Chỉ CI do người trong nhóm (danh sách ở `runs-on`) khởi chạy, trên PR của nhóm mở từ chính kho này, mới vào máy riêng; người khác, bot và fork chạy ở `ubuntu-latest`. Runner tự kiểm lại điều này trước bước đầu của mỗi job.
- Nhãn: `mac-mini-nang` (thử giao diện, test, nghiệm thu), `mac-mini-nhe` (quét), `mac-mini-cong` (riêng job `cong`: nó ngồi chờ job khác, chung ô thì chờ nhau mãi).
- Nhiều job chung một máy ⇒ không ghim cổng cố định: Postgres lấy cổng máy tự cấp, `pha.mjs` / `pha-tre.mjs` đọc `PHA_CONG` / `PHA_CDP`.
- **Luật chọn máy:** 8 job thử giao diện không ghim máy. Cuối job `web`, `scripts/ci/chon-may.mjs` đếm ô trống và hàng chờ của Mac mini, MacBook, GitHub rồi giao mỗi job cho chỗ dự kiến xong sớm nhất. Chỉ đổi nơi chạy, không bỏ job hay cổng nào. Máy riêng tự báo «<số ô> <giờ epoch>» vào biến kho `CI_O_MAC_MINI` / `CI_O_MACBOOK`; im quá 10 phút (MacBook 4 phút) coi như tắt. MacBook chỉ nhận 8:00–17:40 và chỉ vào ô đang trống. Bước chọn máy hỏng thì chạy hết ở GitHub.
- Windows, macOS, máy ảo Android, `phat-app` (có khoá ký) vẫn ở máy GitHub.
