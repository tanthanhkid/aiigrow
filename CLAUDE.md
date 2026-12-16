# AiiGrow — luật cho người và agent sửa repo này

Bản đồ: `mobile/` app Ba Mẹ + màn Con (Expo, đọc thêm `mobile/AGENTS.md`) · `server/` máy chủ Next.js · `agent-win|mac|android|ios/` tác tử máy Con · `docs/API.md`.
Repo **public**: không đưa tên trẻ, SĐT, email, token, log thô của máy chủ thật vào commit / PR / issue.

## Nhánh main (khoá)

- Vào main chỉ qua PR, check `cong` xanh, gộp squash; không push thẳng, không force-push, không xoá. Không đòi người duyệt.
  Chờ rồi gộp: `gh pr checks <số> --required --watch --fail-fast && gh pr merge <số> --squash`. Luật của `cong`: `docs/GITHUB-CHONG-LOI.md`.
- Workflow đỏ vì chập chờn: `gh run rerun <id> --failed`, xanh rồi `gh run rerun <id run cong>`.
- **Khẩn cấp** (sản phẩm đang hỏng, không chờ CI được) — chỉ admin, chỉ qua PR: `gh pr merge <số> --squash --admin`, ghi lý do vào PR, theo dõi CI của commit đó trên main.
  Chính cổng hỏng: `gh api -X PUT repos/tanthanhkid/aiigrow/rulesets/<id> -f enforcement=disabled`, xong việc đặt lại `active` (id: `gh api repos/tanthanhkid/aiigrow/rulesets`).

## Deploy máy chủ

- Gộp vào main là Mac tự deploy (≤10 phút sau khi CI + nghiệm thu của commit đó xanh). Không chạy `deploy-vps.sh` tay trừ khi cần ngay. Đừng gộp thứ chưa muốn lên máy chủ thật.
- Tạm dừng: `touch ~/.aiigrow-tu-deploy/TAM-DUNG` (xoá tệp là chạy lại). Nhật ký: `~/Library/Logs/aiigrow-tu-deploy.log`. Chi tiết: đầu `scripts/tu-deploy/tu-deploy.sh`.
- Cổng nghiệm thu đỏ / chưa chạy ⇒ `deploy-vps.sh` từ chối; sửa gấp: `--bo-nghiem-thu`, ghi lý do vào PR. Kịch bản đỏ thì sửa sản phẩm, không xoá hay nới kịch bản.
- Lược đồ chỉ thêm bảng / cột. Xoá, đổi kiểu, đổi tên cột ⇒ tự deploy dừng: tách PR riêng, sao lưu rồi deploy tay.

## Máy Con không được mất quyền quản lý

- Máy còn chạy mà rời danh sách của Ba Mẹ là **P0**: dừng việc khác, sửa trước.
- PR có xoá / thu hồi / thay token máy (`devices`, `token_hash`) phải **tách riêng**, không gộp việc khác, và nêu rõ ca **trùng** và ca **thiếu** mã định danh (`maMay`, tên máy)
  kèm test của từng ca. Mã do máy gửi lên không chắc duy nhất: hai máy cài từ cùng một ảnh có cùng `maMay` (#1336).
- Xoá thì **cất để khôi phục được** (như `may_tam_go`, `server/lib/may-trung-ma.ts`), không xoá hẳn dựa trên phỏng đoán.
- Test và nghiệm thu phải kiểm điều Ba Mẹ cần (cả hai máy còn trong danh sách, khoá được từng máy), không lấy chính giả định của mã làm chuẩn.
- Lỗi xảy ra trên máy thật chỉ **đóng** sau khi người báo xác nhận trên máy của họ. PR ghi `Refs #<số>`, không ghi `Closes`.
