# Tính năng GitHub chống lỗi (bật 19/11/2026)

Luật giữ nguyên: PR merge + deploy ngay, **không** chờ CI — không required status checks, không merge queue, không branch protection chặn merge.
Quy trình 10/12: Mac **không chạy nặng** (không pha đủ, không build/test lớn; `cong-pr.sh` không còn bắt buộc, chỉ chạy khi cần kiểm nhẹ). PR → trưởng review Opus lên plan → Opus review song song (có lỗi ⇒ sửa ⇒ review lại, ≤3 lượt) → merge squash tuần tự, **không chờ CI**. CI trên main đỏ ⇒ workflow `ci-do-tao-issue` tự tạo issue nhãn `ci-do` (mỗi workflow/job một issue, tự đóng khi xanh lại) — sửa sau bằng PR mới, **không revert**.
Mọi thứ dưới đây chỉ **báo** hoặc **chặn phát bản cài**, không chặn merge.

| Thứ | Ở đâu | Làm gì |
|---|---|---|
| Chạy đêm | `.github/workflows/dem.yml` (19:15 UTC = 02:15 VN, + chạy tay `gh workflow run dem --ref main`) | Gọi lại đủ agent-win (gồm chụp màn Win), agent-mac, agent-ios, agent-android, mobile, server trên main (chup-man-win.yml không gọi: trùng artifact `man-win`). Đỏ ⇒ issue «CI đêm trên main đỏ» nhãn `loi` + `ci-dem` (đã mở thì comment), kèm link run + artifact ảnh `man-*`. Xanh ⇒ comment + đóng issue `ci-dem`. |
| Issue CI đỏ | `.github/workflows/ci-do-tao-issue.yml` (`workflow_run` main + cron 6 giờ quét bù) | Mỗi workflow/job đỏ một issue `bug` + `ci-do` (đã mở thì comment), tự đóng khi job xanh lại. Sửa sau, không revert. Thử: `gh workflow run ci-do-tao-issue -f run_id=<id>`. |
| Báo đỏ sau merge | `.github/workflows/bao-do.yml` (`workflow_run`, main, push, failure) | Comment vào PR ra commit đỏ: workflow, job đỏ, link, trỏ sang issue `ci-do`. Không revert. Thử: `gh workflow run bao-do -f run_id=<id>`. |
| Cổng phát bản | `scripts/ci/kiem-ci.sh <workflow>` | Commit đang phát có run ĐỎ ở workflow đó ⇒ dừng + link. Đang chạy / chưa có run ⇒ cảnh báo, cho qua (không chờ CI). `--bo-kiem-ci` (hoặc `BO_KIEM_CI=1`) khi sửa gấp. Gắn sẵn: `mobile/scripts/testflight.sh`, `mobile/scripts/phat-hanh-apk.sh` (workflow `mobile`), `agent-mac/goi/build-pkg.sh` khi `NOTARY=1` (`agent-mac`). Win và Con Android phát tay: README từng agent ghi bước chạy `kiem-ci.sh agent-win` / `agent-android`. |
| CodeQL | Settings › Code security, *default setup* | Quét mã mỗi push/PR + hằng tuần. Cảnh báo ở tab Security › Code scanning. |
| Secret scanning + push protection | Settings › Code security | Đẩy commit chứa khoá lộ bị GitHub chặn ngay lúc push. |
| Dependabot | Settings › Code security + `.github/dependabot.yml` | Cảnh báo lỗ hổng + tự mở PR vá bảo mật. PR nâng bản thường tắt (`open-pull-requests-limit: 0`), riêng github-actions gom một PR mỗi tháng. |
| Cổng quét | `.github/workflows/quet.yml` (PR + push main) | **gitleaks** (`.gitleaks.toml`, allowlist báo giả `bm2-trang-chu`), **osv-scanner** (`osv-scanner.toml`: gói chỉ build/tools đã rà, có lý do từng mục; lỗ hổng mới ⇒ đỏ), **knip** server + mobile (`knip.json` mỗi thư mục: file thừa, dependency thừa/thiếu ⇒ đỏ; export thừa chỉ cảnh báo, gác ở #567 #570). Action ghim SHA (#554), quyền `contents: read`. Chạy cục bộ: `gitleaks detect --config .gitleaks.toml`, `osv-scanner scan --config osv-scanner.toml -r .`, `npx knip@5.88.1` trong `server/` hoặc `mobile/`. Như mọi thứ ở đây: không chặn merge. |
| Mẫu issue | `.github/ISSUE_TEMPLATE/` | «Báo lỗi» (tự gắn `loi`), «Đề xuất thay đổi thiết kế» (`de-xuat`); vẫn viết issue trống được. |

Thêm workflow CI mới cần chạy đêm + báo đỏ: thêm `workflow_call:` vào `on:` của nó, một job `uses:` trong `dem.yml` (tên job = tên workflow,
`kiem-ci.sh` dựa vào đó để đọc lượt đêm) và tên vào `workflows:` của `bao-do.yml` + `ci-do-tao-issue.yml` (cả biến `WORKFLOWS`). Tên artifact phải khác mọi workflow con khác (cùng một run đêm).

## Khi đóng repo private

Repo đang public tạm (chạy Actions Windows/macOS miễn phí). Chuyển private (trước golive) thì:

- **CodeQL và secret scanning cần GitHub Advanced Security** (Code Security / Secret Protection, tính theo người commit) — gói free private
  **không có**: hai mục này tự tắt. Dependabot alerts + security updates vẫn miễn phí.
- **Phút Actions tính tiền**: free 2.000 phút/tháng; runner Windows ×2, **macOS ×10**. Một lượt đêm đủ bộ ≈ 3 h Windows (e2e 60′) + vài giờ macOS
  (agent-mac 4 job, agent-ios 4 job) ⇒ vài nghìn phút quy đổi **mỗi đêm** — vượt quota ngay ngày đầu.
- Thu hẹp: bỏ `schedule` của `dem.yml` (hoặc còn 1 lần/tuần), cắt job macOS khỏi lượt đêm, push main chỉ còn job Linux; giữ
  Dependabot (miễn phí) + `bao-do.yml` (Linux, vài giây). Cổng `kiem-ci.sh` vẫn chạy nhưng thường rơi vào «chưa có run» ⇒ chỉ cảnh báo.
