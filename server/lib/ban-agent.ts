// Bản agent Windows máy chủ đang phát — agent (UpdateWorker, 0.2.0+) hỏi GET /api/agent/ban-moi lúc khởi động + theo chuKyKiemPhut (dưới đây),
// có bản mới hơn thì tải, KIỂM sha256 rồi tự cài đè (giữ config). Phát bản mới: build agent-win (exe của CI có ngay khi job build xong,
// không chờ e2e: run của đúng commit (`gh run list -w agent-win -c <sha>`) → `gh run download <run-id> -R tanthanhkid/aiigrow -n setup-goc` — xem đầu
// .github/workflows/agent-win.yml; e2e của run đó đỏ ⇒ đừng merge manifest này) → `gh release create v<bản>` ở repo
// public tanthanhkid/aiigrow-tai, tệp AiiGrow-Setup-<bản>.exe → sửa ba giá trị dưới đây → merge. sha256 PHẢI là của đúng tệp đã tải lên,
// sai thì agent xoá tệp, không cài. URL nằm trên tên miền máy chủ (agent mới chỉ nhận host máy chủ; bản cũ còn nhận host Blob nhưng vẫn kiểm sha256) — next.config
// chuyển /tai/AiiGrow-Setup-<bản>.exe sang GitHub Release. Không dùng Blob.
import type { May } from "./gia-dinh.ts";

/** Chu kỳ agent hỏi bản mới, phút — DÙNG CHUNG Windows (0.2.12+) và Mac (0.1.6+); agent kẹp [5, 1440], không có trường ⇒ 6 giờ.
 *  Giai đoạn dev: 15 (Thanh 28/10). TRƯỚC GOLIVE đổi về 360 (6 giờ) — chỉ sửa số này rồi deploy máy chủ, không phát lại agent.
 *  Đồng hồ là giờ thật (máy ngủ vẫn tính). */
const CHU_KY_KIEM_PHUT = 15;

// 0.2.70 (02/01, #1512 đứng ở trang chờ không bị tính phút, #1532 tiến trình nền của Windows không bật hộp «chưa được thêm» — PR #1533): exe từ CI agent-win run 53253768174 (job build goc, main 544c1aa0; unit + build + e2e xanh); sha256 đo trên tệp tải lại từ Release v0.2.70.
// 0.2.69 (29/12, #1506 Ba Mẹ đồng ý một lần, con cài và dùng được app — PR #1508, #1511): exe từ CI agent-win run 52508584607 (job build goc, main ee453548; unit + build + e2e xanh); sha256 đo trên tệp tải lại từ Release v0.2.69.
// 0.2.68 (29/12, #1487 con xin Ba Mẹ ngay trên trang chặn, thay hộp nổi — PR #1494): exe từ CI agent-win run 52440697149 (job build goc, main 49d4cef5; unit + build + e2e xanh); sha256 đo trên tệp tải lại từ Release v0.2.68.
// 0.2.67 (28/12, #1466 Kế hoạch của con + «Khoe Ba Mẹ», #1475–#1483 lỗi Windows: Cốc Cốc, Zalo, bàn phím tiếng Việt, tab đang mở khi hết sao, xin Ba Mẹ, bộ cài đã duyệt — PR #1473 #1484 #1485 #1486, bản #1491): exe từ CI agent-win run 52273624617 (job build goc, main 3dd1d8d0; unit + build + e2e xanh); sha256 đo trên tệp tải lại từ Release v0.2.67.
// 0.2.66 (27/12, #331 hết sao tại máy thì web «Tính phút» đóng cùng lúc với app, không chờ lần đồng bộ sau — PR #1453, bản #1455): exe từ CI agent-win run 52094996682 (job build goc, main 0893bca7; unit + build + e2e xanh); sha256 đo trên tệp đã tải lên, khớp digest của Release v0.2.66.
// 0.2.65 (27/12, #1412 chỉ hiện «Mở …» khi quyền vừa duyệt đã áp xong trên máy, #1413 trạng thái bảo vệ sau khi cài, #1406 bật bộ gõ tiếng Việt trong tài khoản của con, #1395 mục trang học «edu» — PR #1441 #1443 #1442 #1439, bản #1450): exe từ CI agent-win run 52067832058 (job build goc, main b4427791; unit + build + e2e xanh); sha256 đo trên tệp đã tải lên, khớp digest của Release v0.2.65.
// 0.2.64 (22/12, #1415 tên nhiệm vụ dài hiện đủ ở danh sách «Nhiệm vụ của con» và cửa sổ nộp bài, cửa sổ dài quá màn hình thì cuộn được — PR #1416): exe từ CI agent-win run 51031597198 (job build goc, main 628ee999; unit + build xanh, không chờ e2e); sha256 đo trên tệp tải về từ Release v0.2.64.
// 0.2.63 (14/12, #1295 lướt danh sách mượt — bước bánh xe áp ngay không chờ WM_TIMER, khung cuộn mang WS_EX_COMPOSITED suốt lượt cuộn nên thẻ không vẽ dở — PR #1296, bản #1313): exe từ CI agent-win run 49227174642 (job build goc, main a1c2cd77; unit + build xanh, không chờ e2e); sha256 đo trên tệp tải về từ Release v0.2.63.
// 0.2.62 (11/12, #1234 bề rộng thẻ app Con không theo thanh cuộn ở 150 % / màn thấp, ô «Không thấy tên con?» không huỷ phông dùng chung, lớp ảnh màn cũ lên màn trước khi dựng màn mới — PR #1237 #1235 #1248, bản #1248): exe từ CI agent-win run 48711122874 (job build goc, main b5b524a9; unit + build xanh, không chờ e2e); sha256 đo trên tệp tải về từ Release v0.2.62.
// 0.2.61 (11/12, #1136 hỏi «Con còn nhiệm vụ nào chưa làm không?» khi mở máy, #1214 cache băm/chữ ký exe khoá theo mã tệp NTFS + USN — PR #1226 #1220, bản #1227): exe từ CI agent-win run 48693354156 (job build goc, main 6b505362; unit + build + e2e xanh); sha256 đo trên tệp tải về từ Release v0.2.61.
// 0.2.60 (11/12, #1210 mở app / mở khoá / màn khoá / đổi mục / hộp không chớp — lớp ảnh màn cũ khi đổi mục, che DWM khi hiện — PR #1217, bản #1218): exe từ CI agent-win run 48676180757 (job build goc, main f6cc40cf; unit + build xanh, không chờ e2e); sha256 đo trên tệp tải về từ Release v0.2.60.
// 0.2.59 (10/12 tối, #1175 hết nhiễu khi cuộn + màn PIN vẽ một lượt, #1154 #1124 Xin thêm app ẩn app đã duyệt + ô tìm + nút web, #1184 #1114 exe phụ đã duyệt không bị AppLocker giữ chặn — PR #1193 #1212 #1213, bản #1194): exe từ CI agent-win run 48558738355 (job build goc, main cf0c433c; unit + build xanh, không chờ e2e); sha256 đo trên tệp tải về từ Release v0.2.59.
// 0.2.58 (10/12, #1188 bé chụp bằng chứng trên khay, #1180 hình kho 55 hình — PR #1188 #1191, bản #1197): exe từ CI agent-win run 48530234101 (job build goc, main d09f5304; unit + build xanh, không chờ e2e); sha256 đo trên tệp tải về từ Release v0.2.58.
// 0.2.57 (09/12, #1114 máy không có AppLocker (Windows Home): exe phụ Ba Mẹ đã duyệt (opencode-cli của OpenCode) không bị đóng mãi, ghi theo SHA-256 đúng tệp — PR #1120, bản #1121): exe từ CI agent-win run 48256949577 (job build goc, main a6b1d1d8); sha256 đo trên tệp tải về từ Release v0.2.57.
// 0.2.56 (09/12, #1105 cấu hình ghi an toàn + bản dự phòng, #1093–#1095 mã Ba Mẹ chỉ «Đăng xuất», #1015 exe phụ cùng người ký chạy tiếp sau cập nhật, #1029 bé vừa vào máy dùng chung không bị đẩy về màn chọn tên — PR #1106 #1108 #1110 #1112, bản #1115): exe từ CI agent-win run 48242011974 (job build goc, main 04c8b039); sha256 đo trên tệp tải về từ Release v0.2.56.
// 0.2.55 (07/12, #1029 «Đổi người / Đăng xuất» trên máy riêng hiện hộp «Máy riêng của <bé>» — PR #1032, bản #1033): exe từ CI agent-win run 47768619222 (job build goc, main b4589326); sha256 đo trên tệp tải về từ Release v0.2.55.
// 0.2.54 (07/12, #1015 exe phụ của app bị AppLocker chặn — cùng chữ ký số app cha tự chạy, khác thì báo Ba Mẹ, #1016 khay không giành phím / dịch vụ không áp lại AppLocker, #1019 thẻ «Tệp trên máy» — PR #1021 #1022 #1024, bản #1026): exe từ CI agent-win run 47737980368 (job build goc, main f1205cdc); sha256 đo trên tệp tải về từ Release v0.2.54.
// 0.2.53 (05/12, #996 mục 8 hộp «Xin thêm app / web» giữ bàn phím khi app Con dựng lại, #1006 máy dùng chung tự đăng xuất bé — PR #1002 #1009, bản #1013): exe từ CI agent-win run 47516702326 (job build goc, main 1b2d2754); sha256 đo trên tệp tải về từ Release v0.2.53.
// 0.2.52 (05/12, #996 mục 7–8 hộp quà tới ngay/không chồng form/huỷ quà thành hộp, bàn phím hộp chặn + form xin app — PR #997, bản #999): exe từ CI agent-win run 47495669771 (job build goc, main 025efab2); sha256 đo trên tệp tải về từ Release v0.2.52.
// 0.2.51 (05/12, #947 hộp «đã trao quà» ghi đúng sao trước / sau, huỷ quà thì không mở / đóng hộp — PR #992, bản #994): exe từ CI agent-win run 47475017121 (job build goc, main dae0361c); sha256 đo trên tệp tải về từ Release v0.2.51.
// 0.2.50 (05/12, #963 mỗi app một hộp, hộp cũ tự đóng khi trạng thái đổi, #978 «Thông tin máy», «Khoá tới HH:MM», tin nhắn có ngày — PR #974 #986, bản #990): exe từ CI agent-win run 47385645863 (job build goc, main beb950ca); sha256 đo trên tệp tải về từ Release v0.2.50.
// 0.2.49 (04/12, #741 «Xin lại» gửi lại lời xin tới Ba Mẹ, #854 log «đã mới nhất» sau khi mạng có lại — PR #959, bản #971): exe từ CI agent-win run 47306255497 (job build goc, main 86d12d55); sha256 đo trên tệp tải về từ Release v0.2.49.
// 0.2.48 (03/12, #854 hạ mức log cập nhật + kiểm bản mới ngay khi mạng có lại, #741 hộp chặn Paint / Notepad gửi lời xin thật tới Ba Mẹ — PR #952 #950, bản #955): exe từ CI agent-win run 47121684878 (job build goc, main fbefdd81); sha256 đo trên tệp tải về từ Release v0.2.48.
// 0.2.47 (01/12, #777 khay mới lên ngay sau cập nhật, #741 trang chặn tiếng Việt /trang-chan, #903 làm tròn phút — PR #927 #929, bản #932): exe từ CI agent-win run 46666599857 (job build goc, main f806a8d5); sha256 đo trên tệp tải về từ Release v0.2.47.
// 0.2.46 (01/12, #903 khay Windows đọc bộ số `so` từ máy chủ — PR #918, bản #922): exe từ CI agent-win run 46630353357 (job build goc, main 3df42125); sha256 đo trên tệp tải về từ Release v0.2.46.
// 0.2.45 (01/12, #854 #777 #741 #857 sửa gốc cập nhật hỏng + khay cũ kẹt + hộp chặn nằm lại, #902 tin thêm/chặn web từ máy chủ, #903 một bộ số sao/phút — PR #912 #911 #914, bản #915): exe từ CI agent-win run 46616091974 (job build goc, main 4520a6da); sha256 đo trên tệp tải về từ Release v0.2.45.
// 0.2.44 (01/12, #854 tự cập nhật nhanh, #857 phát hiện TK quản trị, #777 lớp mờ + bộ cài chạy trên TK bé + báo thiếu quyền + nhãn bản, #902 — PR #893 #895 #897 #904, bản #906): exe từ CI agent-win run 46578660638 (job build goc, main 004e69c3); sha256 đo trên tệp tải về từ Release v0.2.44.
// 0.2.43 (28/11, #741, #854, #860, #862, #822, #823, #757, #759, #810, #780 — bản #874): exe từ CI agent-win run 46117334798 (job build goc, main 09bb26b2); sha256 đo trên tệp tải về từ Release v0.2.43.
// 0.2.42 (28/11, #777, #744, #741 — PR #842 #845 #847, bản #849): exe từ CI agent-win run 46048992021 (job build goc, main 433b8516); sha256 đo trên tệp tải về từ Release v0.2.42.
// 0.2.41 (28/11, #823, #813, #780 phần agent-win — bản #833/#834): exe từ CI agent-win run 46041684261 (job build goc, main 7d036c98); sha256 đo trên tệp tải về từ Release v0.2.41.
// 0.2.40 (27/11, #822 hộp AiiGrow báo bé khi khoá máy / hết giờ chơi, Ba Mẹ thêm web chặn/cho phép — PR #826, bản #828): exe từ CI agent-win run 46028888177 (job build goc, main e5ae86df); sha256 đo trên tệp tải về từ Release v0.2.40.
// 0.2.39 (27/11, #778 màn đăng nhập chọn sẵn tài khoản bé, chữ thông báo pháp lý mới, giảm vòng Enter→đăng xuất — PR #814, bản #817): exe từ CI agent-win run 46020038645 (job build goc, main 0f084a8b); sha256 đo trên tệp tải về từ Release v0.2.39.
// 0.2.38 (27/11, #771 tính phút theo tab đang xem, #774 nút «Mở Học với AiiRob», #791 lời trong bộ cài — PR #787 #789 #798, bản #804): exe từ CI agent-win run 46011030788 (job build goc, main 69f12ad1); sha256 đo trên tệp tải về từ Release v0.2.38.
// 0.2.37 (27/11, #739 — PR #747 bộ cài/gỡ, Service bật lại Tray; sửa CS0103 PR #767, bản #753): exe từ CI agent-win run 45977118045 (job build goc, nhánh phat/fix-cs0103, e2e xanh); sha256 đo trên tệp tải về từ Release v0.2.37.
// 0.2.36 (27/11, #727 phần B — PR #729, bản #734): exe từ CI agent-win run 45939340505 (job build goc, main e826627a); sha256 đo trên tệp tải về từ Release v0.2.36.
// 0.2.35 (26/11, sửa #683 #684 #685 #686 #695 #696 #699 #703 #688 #689 #694 #711 #697 #691 #692 — PR #711 #713 #714 #715 #719 #720 #712, bản #722, DSN Sentry gắn vào bản gốc #723): exe từ CI agent-win run 45791362846 (job build goc, main c83f5198); sha256 đo trên tệp tải về từ Release v0.2.35.
// 0.2.34 (25/11, sửa #645 #668 #669 #670 — PR #675 #673 #676 #677, bản #678): exe từ CI agent-win run 45588892211 (job build goc, main b5108c5e); sha256 đo trên tệp tải về từ Release v0.2.34.
// 0.2.33 (25/11, sửa #639 #641 #642 #643 #645 — PR #646 #647 #648 #649 #650, bản #651): exe từ CI agent-win run 45571956690 (job build goc, main e43ce7c8); sha256 đo trên tệp tải về từ Release v0.2.33.
// 0.2.32 (25/11, sửa #621 #622 #624 #630 — PR #625 #627 #631 #633, bản #634): exe từ CI agent-win run 45535114033 (job build goc, main 19146a46); sha256 đo trên tệp tải về từ Release v0.2.32.
// 0.2.31 (24/11, kiểm chữ ký Authenticode trước khi tự cập nhật #549, dùng chung SocketsHttpHandler #562, xoá code chết #574 — PR #595 #599 #602, bản #604): exe từ CI agent-win run 45331674296 (job build goc, PR head 0db0e322 trên main 1f2424c5); sha256 đo trên tệp tải về từ Release v0.2.31.
// 0.2.30 (22/11, một vòng dong-bo thay vì hai #558 — PR #580, bản #589): exe từ CI agent-win run 45002520552 (job build goc, PR head 64eb35a3 trên main 1d9e52d9); sha256 đo trên tệp tải về từ Release v0.2.30.
// 0.2.29 (21/11, dọn tệp đệm AppLocker cũ để nút Start không bị khoá khi cài lại/gỡ — #537, PR #539, bản #540): exe từ CI agent-win run 44892747398 (job build goc, main 5a795cf1); sha256 đo trên tệp tải về từ Release v0.2.29.
// 0.2.28 (19/11, khớp Bàn E bộ cài + app Windows/Mac #426, ô mã 6 số không bị cắt, báo trễ #433 — bản #474): exe từ CI agent-win run 44500013898 (job build goc, main 931dbad7); sha256 đo trên tệp tải về từ Release v0.2.28.
// 0.2.27 (19/11, Ánh kim #417, phút chơi không phình/không về 0 #433, Xin thêm app #422 — bản #445): exe từ CI agent-win run 44477201499 (job build goc, main 7f9e9868); sha256 đo trên tệp tải về từ Release v0.2.27.
// 0.2.26 (18/11, rà FULL phong cách E phía Con: Fraunces, avatar, icon, hộp thoại, bộ cài — PR #384, bản #407): exe từ CI agent-win run 44246997240 (job build goc, main 26c8e7f9); sha256 đo trên tệp tải về từ Release v0.2.26.
// 0.2.25 (17/11, phong cách E «Ánh kim» phía Con — PR #373): exe từ CI agent-win run 44092545509 (job build goc, main 2c772744); sha256 đo trên tệp tải về từ Release v0.2.25.
// 0.2.24 (17/11, máy chung nhiều bé: luật/khoá/sao theo từng bé khi mất mạng, đổi gán áp ngay — #337 #339, PR #344): exe từ CI agent-win run 44011858778 (job build goc, 3ae06b65 trên main 94ec2025); sha256 đo trên tệp tải về từ Release v0.2.24.
// 0.2.23 (17/11, sửa app máy tính Con — ký tự lạ ở bộ cài, màn khoá vẽ lỗi ở màn nhỏ, menu trái bị cắt — #324, PR #326): exe từ CI agent-win run 44004503806 (job build goc, PR #335 head c1c95114); sha256 đo trên tệp tải về từ Release v0.2.23.
// 0.2.22 (16/11, giao diện app Con trên Windows khớp Bàn thiết kế — #307, PR #319 #320 #321 #322): exe từ CI agent-win run 43888373936 (job build goc, bba66aec trên main 4515ee94); sha256 đo trên tệp tải về từ Release v0.2.22.
// 0.2.21 (16/11, máy Con đổi được quà bằng sao vay — chặn đổi quà theo sao tiêu được, #315, PR #316): exe từ CI agent-win run 43847792845 (job build goc, main eb285125); sha256 đo trên tệp tải về từ Release v0.2.21.
// 0.2.20 (16/11, sửa màn hình chớp / mở trang chậm / bấm mở AiiGrow không lên — #308, PR #309): exe từ CI agent-win run 43824649951 (job build goc, ca346e82 trên main d2855e45); sha256 đo trên tệp tải về từ Release v0.2.20.
// 0.2.19 (15/11, sao = phút, vay sao, Mở hết / Theo danh sách, máy chung theo bé — PR #277): exe từ CI agent-win run 43700041925 (job build goc, main 7ff7691b), e2e xanh; sha256 đo trên tệp tải về từ Release v0.2.19.
// 0.2.18 (14/11, khớp thiết kế 14/11 phía Con; PR #240, bản #245): exe từ CI agent-win run 43568022758 (job build goc, main 2688a3a), e2e xanh; sha256 đo trên tệp tải về từ Release v0.2.18.
// 0.2.17 (11/11, sửa 0.2.16: HostsWorker đọc windows.moHet; PR #231): exe từ CI agent-win run 42991084389 (job build goc, main 7ea132b), e2e xanh; sha256 đo trên tệp tải về từ Release v0.2.17.
// 0.2.16 (11/11, «Mở hết» gỡ chặn web ngoài AiiGrow trong tệp hosts; PR #229): exe từ CI agent-win run 42979852301 (job build goc, PR head trên main 339e67b), e2e xanh; sha256 đo trên tệp tải về từ Release v0.2.16.
// 0.2.15 (11/11, gửi maMay khi ghép — máy ghép sang nhà khác ⇒ nhà cũ được báo; PR #227): exe từ CI agent-win run 42964403362 (job build goc, PR head trên main aaff680), e2e xanh; sha256 đo trên tệp tải về từ Release v0.2.15.
// 0.2.14 (07/11, lô 2: Win UI mượt, long-poll áp chặn ≤5s, PIN theo bé): exe từ CI agent-win run 42336098449 (job build goc, c8b8d87), e2e xanh; sha256 đo trên tệp tải về từ Release v0.2.14.
// 0.2.13 (05/11, khớp thiết kế đã chốt 05/11: bộ cài mới, màn chặn/khoá, app Con, quỹ phút tại máy, 2 chế độ chặn — PR #180 #184 #187 #188): exe từ CI
// agent-win run 41965898883 (job build goc, PR #190 head 3a43ca0 = tag phathanh-0511-src, trên main 87be9d6), e2e xanh; sha256 đo trên tệp tải về từ Release v0.2.13.
// (0.2.12: run 40648893556, commit ae9f0c1, PR #171.)
export const BAN_AGENT_WINDOWS = {
  chuKyKiemPhut: CHU_KY_KIEM_PHUT,
  version: "0.2.70",
  url: "https://aiigrow.aiilab.vn/tai/AiiGrow-Setup-0.2.70.exe",
  sha256: "4ce3637b0f8bba61c668c1bb5120a62491a96bdcfa322d91e79058e458439c70",
} as const;

/** Bản agent macOS (agent-mac, tệp .pkg ký Developer ID + notarize). Phát bản: `KY_APP=… KY_PKG=… NOTARY=1 agent-mac/goi/build-pkg.sh` →
 *  `gh release create mac-<bản>` ở repo public tanthanhkid/aiigrow-tai → điền sha256 của đúng tệp → next.config chuyển /tai/AiiGrow-<bản>.pkg sang Release.
 *  agent Mac TỰ cập nhật từ bản 0.1.1 (hỏi lúc khởi động + theo chuKyKiemPhut từ 0.1.6, bản cũ hơn mỗi 6 giờ; 0.1.0 phải cài tay một lần). Agent chỉ theo 302 tới github.com/tanthanhkid/aiigrow-tai/releases/download/ + máy chủ tệp Release,
 *  kiểm sha256 + chữ ký «Developer ID Installer: TAN THANH TRAN (ADUL7HT969)» trước khi cài — phát bản mới phải ký đúng chứng chỉ đó và điền sha256 của đúng tệp. */
// 0.1.26 (28/12, #331 hết sao tại máy thì web «Tính phút» đóng cùng lúc với app, #1420 tên nhiệm vụ dài hiện đủ, #1394 trang .edu và app học tự «Không tính phút» — PR #1454 #1424 #1397, bản #1425): build-pkg.sh từ 3dd1d8d0 (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.26.
// 0.1.25 (11/12, #1136 hỏi «Con còn nhiệm vụ nào chưa làm không?» khi mở máy — PR #1224, bản #1227): build-pkg.sh từ 6b505362 (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.25.
// 0.1.24 (10/12, #1180 hình kho 55 hình của việc, #1139 hướng dẫn lấy mã 6 số — PR #1191 #1146, bản #1197): build-pkg.sh từ 1b37efb2 (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.24.
// 0.1.23 (09/12, #1105 cấu hình ghi an toàn + bản dự phòng, #1107 khay «Máy cần ghép lại», #1093–#1095 mã Ba Mẹ chỉ «Đăng xuất» — PR #1106 #1109 #1108, bản #1115): build-pkg.sh từ 04c8b039 (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.23.
// 0.1.22 (07/12, #1029 «Đổi người / Đăng xuất» trên máy riêng hiện hộp «Máy riêng của <bé>» — PR #1032, bản #1033): build-pkg.sh từ b4589326 (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.22.
// 0.1.21 (07/12, #1020 thẻ «Tệp trên máy» xin mở tệp .html, mở đúng tệp khi băm khớp — PR #1025, bản #1026): build-pkg.sh từ f1205cdc (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.21.
// 0.1.20 (05/12, #1007 máy dùng chung tự đăng xuất bé — PR #1011, bản #1013): build-pkg.sh từ 1b2d2754 (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.20.
// 0.1.19 (05/12, #979 «Thông tin máy», «Khoá tới HH:MM», tin nhắn có ngày — PR #987, bản #990): build-pkg.sh từ beb950ca (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.19.
// 0.1.18 (01/12, #903 một bộ số sao / phút — PR #920, bản #924): build-pkg.sh từ d8822aa7 (main), notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.18.
// 0.1.17 (19/11, khớp Bàn E app Mac + bộ cài #426 — bản #474): build-pkg.sh từ 931dbad7, notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.17.
// 0.1.16 (19/11, Xin thêm app / web #422 + sửa #433 — bản #445): build-pkg.sh từ 7f9e9868, notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.16.
// 0.1.15 (18/11, rà FULL phong cách E phía Con: bộ cài .pkg, icon app, avatar bé — PR #398, bản #399): build-pkg.sh từ fdf5636e, notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.15.
// 0.1.14 (17/11 tối, phong cách E «Ánh kim» phía Con — PR #375/#376): build-pkg.sh từ d9473d6e, notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.14.
// 0.1.13 (17/11, máy chung nhiều bé: luật + sao theo từng bé khi mất mạng, đổi gán áp ngay — #337 #339, PR #347): build-pkg.sh từ 3ae06b65, notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.13.
// 0.1.12 (15/11, sao = phút, vay sao, Mở hết / Theo danh sách, máy chung theo bé — PR #275 #280): build-pkg.sh từ 3a0e311b, notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.12.
// 0.1.11 (14/11, khớp thiết kế 14/11 phía Con — PR #240, bản #248): build-pkg.sh từ c75e858, notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.11.
// 0.1.10 (07/11, ví quà /vi-qua): build-pkg.sh từ c8b8d87, notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.10.
// 0.1.8 (05/11, quỹ phút, ngoại lệ, 2 chế độ chặn, bỏ PIN — PR #185): build-pkg.sh trên Mac của Thanh từ commit 3a43ca0 (tag phathanh-0511-src, PR #190, trên main 87be9d6),
// notarize Accepted; sha256 đo trên tệp tải về từ Release mac-0.1.8. (0.1.7: commit 562fabc, PR #174 + #176.)
export const BAN_AGENT_MAC = {
  chuKyKiemPhut: CHU_KY_KIEM_PHUT,
  version: "0.1.26",
  url: "https://aiigrow.aiilab.vn/tai/AiiGrow-0.1.26.pkg",
  sha256: "9a7ba439951c5512f9ee41b77424883596dbbf7c2da59b55698bcbc7610b0436",
} as const;

/** Bản app Con Android (agent-android, vn.aiilab.aiigrow.con, APK ký khoá phát hành aiigrow-con — chứng chỉ SHA-256 ED:65:…:C5:93).
 *  App TỰ cập nhật từ bản 0.2.2 (hỏi `?platform=android` lúc mở + mỗi 6 giờ; 0.2.0/0.2.1 phải cài tay một lần): so `versionCode`,
 *  tải qua https (chỉ theo chuyển hướng tới github.com/tanthanhkid/aiigrow-tai/releases/download/ + máy chủ tệp Release), kiểm sha256
 *  + chữ ký APK trùng chữ ký app đang chạy rồi cài (Device Owner: im lặng; không: hộp xác nhận của Android).
 *  Phát bản: tăng versionCode/versionName trong agent-android/app/build.gradle.kts → assembleRelease (ky.env) → `gh release create
 *  con-android-<bản>` ở tanthanhkid/aiigrow-tai, tệp AiiGrow-Con-android.apk → điền ba giá trị dưới (sha256 của đúng tệp tải về từ Release)
 *  → sửa redirect /tai/aiigrow-con.apk trong next.config. versionCode PHẢI khớp APK (app kiểm, lệch ⇒ không cài). */
// 0.3.18 (28/12, #1467 Kế hoạch của con + gửi hình từ máy con, #1420 tên nhiệm vụ dài hiện đủ, #1394 trang .edu và app học tự «Không tính phút», #1367–#1369 chặn gỡ / khôi phục gốc và báo Ba Mẹ khi quyền bị tắt — PR #1488 #1424 #1397 #1370 #1371, bản #1491): assembleRelease khoá aiigrow-con từ 3dd1d8d0 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.18.
// 0.3.16 (11/12, #1136 hỏi «Con còn nhiệm vụ nào chưa làm không?» khi mở máy — PR #1225 + sửa build #1227): assembleRelease khoá aiigrow-con từ 6b505362 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.16.
// 0.3.15 (10/12 tối, #1091 «Mở máy cho Ba Mẹ» / «Gỡ máy này» chọn việc trước, nhập mã sau — PR #1208, bản #1194): assembleRelease khoá aiigrow-con từ cf0c433c (main); sha256 đo trên tệp tải về từ Release con-android-0.3.15.
// 0.3.14 (10/12, #1139 hướng dẫn lấy mã 6 số — PR #1146, bản #1197): assembleRelease khoá aiigrow-con từ 1b37efb2 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.14.
// 0.3.13 (09/12, #1093–#1095 mã Ba Mẹ hai lựa chọn, bỏ mở tạm 15/30/60, #1105 cấu hình an toàn — PR #1108 #1106, bản #1115): assembleRelease khoá aiigrow-con từ 04c8b039 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.13.
// 0.3.12 (07/12, #1029 hộp «Máy riêng của <bé>» thay Đổi người / Đăng xuất trên máy riêng — PR #1032, bản #1033): assembleRelease khoá aiigrow-con từ b4589326 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.12.
// 0.3.11 (05/12, #1008 máy dùng chung tự đăng xuất bé, màn tắt liên tục 60 giây — PR #1012, bản #1013): assembleRelease khoá aiigrow-con từ 1b2d2754 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.11.
// 0.3.10 (05/12, #980 «Thông tin máy», «Khoá tới HH:MM», tin nhắn có ngày — PR #988, bản #990): assembleRelease khoá aiigrow-con từ beb950ca (main); sha256 đo trên tệp tải về từ Release con-android-0.3.10.
// 0.3.9 (01/12, #903 một bộ số sao / phút — PR #919, bản #924): assembleRelease khoá aiigrow-con từ d8822aa7 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.9.
// 0.3.8 (27/11, Android: cập nhật lỗi từ lần 2 báo Ba Mẹ cap_nhat_loi — PR #728, bản này): assembleRelease khoá aiigrow-con từ a72b4276 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.8.
// 0.3.7 (26/11, Android: ghép gói cài lùi dần + gọi máy chủ ngoài luồng #707 #708, lời xin không mất im lặng + cập nhật lỗi thoáng qua nghỉ 1 giờ #709, ghép máy gửi mã máy ổn định + mã 6 số tự thử lại #685 — PR #710 #717 #718, bản #722): assembleRelease khoá aiigrow-con từ bc470788 (main); sha256 đo trên tệp tải về từ Release con-android-0.3.7.
// 0.3.6 (22/11, đếm tiền cảnh gia tăng + cache danh sách app #559 — PR #587 #588, bản #589): assembleRelease khoá aiigrow-con từ 64eb35a3 (trên main 1d9e52d9); sha256 đo trên tệp tải về từ Release con-android-0.3.6.
// 0.3.5 (19/11, #459 sửa dòng «Đang dùng…» — bản #463): assembleRelease khoá aiigrow-con từ 21681eb3; sha256 đo trên tệp tải về từ Release con-android-0.3.5.
// 0.3.4 (19/11, Xin thêm app / web #422 + sửa #433 — bản #445): assembleRelease khoá aiigrow-con từ 7f9e9868; sha256 đo trên tệp tải về từ Release con-android-0.3.4.
// 0.3.3 (18/11, rà FULL phong cách E phía Con: icon, thông báo, theme/splash, avatar bé — PR #385, bản #399): assembleRelease khoá aiigrow-con từ fdf5636e; sha256 đo trên tệp tải về từ Release con-android-0.3.3.
// 0.3.2 (17/11 tối, phong cách E «Ánh kim» phía Con — PR #375/#376): assembleRelease khoá aiigrow-con từ d9473d6e; sha256 đo trên tệp tải về từ Release con-android-0.3.2.
// 0.3.1 (17/11, máy chung đổi bé lúc mất mạng dùng đúng luật của bé — #337 #339, PR #345): assembleRelease khoá aiigrow-con từ 3ae06b65; sha256 đo trên tệp tải về từ Release con-android-0.3.1.
// 0.3.0 (15/11, sao = phút, vay sao, Mở hết / Theo danh sách, máy chung theo bé — PR #273): assembleRelease khoá aiigrow-con từ 3a0e311b; sha256 đo trên tệp tải về từ Release con-android-0.3.0.
// 0.2.6 (14/11, khớp thiết kế 14/11 — PR #239, bản #248): assembleRelease khoá aiigrow-con từ c75e858; sha256 đo trên tệp tải về từ Release con-android-0.2.6.
// 0.2.5 (07/11, bản Dịu + PIN theo bé): assembleRelease khoá aiigrow-con từ c8b8d87; sha256 đo trên tệp tải về từ Release con-android-0.2.5.
// 0.2.4 (05/11, quỹ phút, ngoại lệ, 2 chế độ chặn, bỏ PIN, sao — PR #185): assembleRelease khoá aiigrow-con từ commit 3a43ca0 (tag phathanh-0511-src, PR #190);
// sha256 đo trên tệp tải về từ Release con-android-0.2.4. (0.2.3: commit 68d44f6, PR #128.)
export const BAN_CON_ANDROID = {
  version: "0.3.18",
  versionCode: 27,
  url: "https://aiigrow.aiilab.vn/tai/AiiGrow-Con-0.3.18.apk",
  sha256: "333e90b34f03e017d6b179dd5eff7a5017fab88c84110e6bd9998f0526c4e6b1",
} as const;

/** Đổi host của URL gói sang CHÍNH máy chủ được hỏi (`origin` https — vd staging): agent Mac/Android chỉ nhận gói cùng host với máy chủ
 *  nó ghép; /tai/<tệp> ở mọi bản triển khai đều chuyển tới cùng GitHub Release. */
const theoGoc = <T extends { url: string }>(b: T, origin?: string): T =>
  origin?.startsWith("https://") ? { ...b, url: origin + new URL(b.url).pathname } : b;

/** Manifest bản mới theo nền tảng máy hỏi (`?platform=mac|android|windows`; không có ⇒ Windows để agent Windows cũ nhận y như trước). */
export const banAgentCho = (platform: string | null | undefined, origin?: string) => {
  if (platform === "mac") return theoGoc(BAN_AGENT_MAC, origin);
  if (platform === "android") return theoGoc(BAN_CON_ANDROID, origin);
  return BAN_AGENT_WINDOWS;
};

/** #1506: bản agent Windows đầu tiên hiểu «cho cài app từ trang này». Bản cũ hơn ⇒ Ba Mẹ không thấy lựa chọn. */
const BAN_CAI_TU_TRANG = [0, 2, 69];
export const caiTuTrangDuoc = (nen: string | null | undefined, ban: string | null | undefined) => {
  const v = nen === "windows" ? /^(\d+)\.(\d+)\.(\d+)/.exec(ban ?? "")?.slice(1).map(Number) : undefined;
  if (!v) return false;
  const i = v.findIndex((x, k) => x !== BAN_CAI_TU_TRANG[k]);
  return i < 0 || v[i] > BAN_CAI_TU_TRANG[i];
};

/** Bản agent máy Windows tự báo trong status khi đồng bộ (`status.version`) — máy Windows không gửi nhịp nên tuan_thu_may.phien_ban trống. */
export const banMayBao = (m: Pick<May, "status">): string | null => {
  const v = m.status?.version;
  return typeof v === "string" && v.trim() ? v.trim().slice(0, 40) : null;
};

// Origin công khai: sau reverse proxy (nginx → Next standalone) `req.url` là http://localhost:3000 ⇒ lấy x-forwarded-proto/host
// (giá trị đầu nếu có nhiều chặng). Header bị giả chỉ đổi manifest của chính người gọi; agent vẫn đòi gói https cùng host máy chủ nó ghép.
// Chỉ tin cặp header khi proxy gửi x-forwarded-host (thiếu host thì giữ origin của req.url: http nội bộ ⇒ banAgentCho dùng URL gốc,
// không ghép «https» với host nội bộ thành https://localhost:3000).
export const gocCongKhai = (req: Request, u: URL) => {
  const dau = (t: string | null) => t?.split(",")[0]?.trim() || undefined;
  const host = dau(req.headers.get("x-forwarded-host"));
  if (!host) return u.origin;
  return `${dau(req.headers.get("x-forwarded-proto")) ?? u.protocol.replace(/:$/, "")}://${host}`;
};
