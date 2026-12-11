# AiiGrow cho macOS — thiết kế (24/10/2026)

Thanh 24/10: *"làm cho máy Mac luôn đi"*. Cùng tinh thần bản Windows (`agent-win/README.md`): chỉ cơ chế chính thức của macOS,
không ẩn mình, Con luôn biết máy được quản lý. Server coi máy này là `platform = "mac"`.

## 1. Thành phần (Swift package này)
| Phần | Chạy ở | Việc |
|---|---|---|
| `AiiGrowCore` (thư viện) | — | `IPC.swift` (chỗ nối, đã chốt), API client, cấu hình, Policy, đếm giờ |
| `aiigrow-daemon` | LaunchDaemon root `vn.aiilab.aiigrow.daemon`, KeepAlive | sync server, áp chính sách: đóng app ngoài danh sách / app bị chặn trong phiên Con, chặn web, khoá phiên, đếm phút; socket IPC |
| `AiiGrowTray` | LaunchAgent `vn.aiilab.aiigrow.tray` (Aqua, mọi phiên) — app `AiiGrow.app` LSUIElement | menu bar: sao còn lại, xin vay sao, màn chưa-có-trong-danh-sách / hết sao / đếm ngược/hết giờ/đếm ngược toàn màn hình; báo app tiền cảnh; phiên admin chưa ghép ⇒ cửa sổ Ghép máy |
| `goi/` | build máy Mac | `build-pkg.sh` ⇒ `ra/AiiGrow-<bản>.pkg`: dựng `AiiGrow.app` (tray + daemon trong Contents/MacOS), plist, postinstall nạp daemon + tray, `go-cai.sh` |

## 2. Đường dẫn — `DuongDan` trong `IPC.swift`

## 3. Daemon ⇄ tray
Unix socket, một dòng JSON yêu cầu (`YeuCauTray`) ⇒ một dòng JSON trả lời (`TraLoi`). Kiểm `getpeereid`:
lệnh của Con chỉ nhận từ uid Con; `ghep` chỉ từ uid nhóm admin và khi chưa ghép. Tray hỏi `trangThai` mỗi 5 giây.

### 3b. App «AiiGrow của Con» (ngang agent-win AppForm, 25/10/2026)
- Menu (phiên Con, đã ghép) «Mở AiiGrow của Con…» ⇒ cửa sổ 4 mục Hôm nay · Nhiệm vụ · Phần quà & điểm · Tin nhắn (`AppConViews.swift`, `AppConModel.swift`); nộp bài (ảnh nén ≤ 300 KB), chơi bằng sao, màn «… chưa được thêm», bảng tin mới (hỏi `hoc-vien/tin` mỗi 30 giây; nhiệm vụ mới ⇒ tự bật mục Nhiệm vụ theo `BatNhiemVu`).
- IPC: `hocVien(method, path, than)` ⇒ `.duLieu(json)` — daemon chỉ chuyển đường trong `HocVienPaths` tới `api/device/hoc-vien/*` bằng token máy (tray không giữ token). `choi(muc)` (phien/xet → phien/mo) / `choiThu(muc)` (phien/xet, nhớ 60/15 giây) ⇒ `.choi(trangThai, phut, chu)`; chỉ mục trong `Policy.playChoices`. Cả ba chỉ nhận từ uid Con.
- Nhịp phiên chơi: Policy có `playSessionId` (máy chủ chỉ gửi cho máy sở hữu phiên) ⇒ daemon gửi `phien/nhip {id, dangDung}` 30 giây/lần (`vongNhipChoi`, Task riêng); «ket_thuc» ⇒ đồng bộ ngay.
- `TrangThai` thêm (chỉ cho phiên Con): `dsChoi`, `chanSeq/chanApp/chanTen/chanLyDo` (app vừa bị đóng — tray hiện màn chặn khi `chanSeq` tăng). Số sao CHỈ có trong dữ liệu `hocVien` và `soSao` (như Windows).

### 3c. Ngang các nền (BANG-TINH-NANG-OS mục 5, 25/10/2026)
- Mã mở offline (`MaOffline.swift`, TOTP như server/lib/ma-offline.ts): IPC `maOffline(ma)` từ uid Con; sai 5 lần/10 phút ⇒ chờ; một mã một lượt; có mạng lại ⇒ kết thúc. Màn khoá hiện ô nhập khi `TrangThai.nhapMaOffline`.
- Log + sự kiện (`NhatKyMay.swift`): mọi `ghiLog` vào bộ đệm, 5 phút gửi `api/device/log`; sự kiện (chan_app, mo/sai/het_ma_offline) lưu đĩa, gửi `su-kien` mã một lần.
- Lịch sử web (`LichSuWeb.swift`): Chromium `History` + Safari `History.db` (Safari cần Full Disk Access cho daemon, thiếu thì bỏ qua) ⇒ tổng theo (ngày, tên miền) ⇒ `web/lich-su`.
- Safari ở «Theo danh sách» bị đóng (Safari không có chế độ «chỉ cho phép»); Chrome / Edge / Brave / Cốc Cốc có allowlist qua chính sách trình duyệt.
- Ghép một chạm: postinstall lấy token từ tên `AiiGrow_<token>.pkg` ⇒ `goi-cai-token` (root 0600) ⇒ cửa sổ Ghép chỉ hỏi tài khoản Con (`ghep-goi`); token hỏng ⇒ quay về mã 6 số.
- Hồ sơ DNS gia đình: menu Ba Mẹ «Cài hồ sơ DNS gia đình…» ⇒ IPC `hoSoDns` ⇒ lưu .mobileconfig vào Tải về và mở.
- Tray: icon thanh menu = Grow; Hôm nay theo app (`homNayTheoApp`); «Ba Mẹ dùng máy» (khoá màn hình); (đã bỏ 15/11: «Đổi sao lấy giờ», «Xin thêm giờ» — nay «Xin Ba Mẹ cho vay sao»); tin mới qua UNUserNotification (trong AiiGrow.app).

### 3d. Mac của cả nhà — PIN theo bé (06/11, L13, `docs/thiet-ke-chot/con-cai-mac` 60 màn)
- Một tài khoản macOS giới hạn cho các bé (tài khoản chọn lúc ghép); AiiGrow nhận từng bé bằng **tên + PIN 4 số**. Máy chủ gửi `nguoiDung`
  (`chua` | `con` | `ba_me`) trong dong-bo ⇒ `PhienMay` (`PinBe.swift`). `chua` ⇒ tray che máy bằng màn «Ai đang dùng máy?» (`ManChonTen.swift`),
  daemon chỉ cho app hệ thống, KHÔNG đếm ngược đăng xuất, không tính giờ con. `ba_me` ⇒ mở hết tới hạn, bảng «Ba Mẹ đang dùng máy · Khoá lại».
- IPC (chỉ uid Con): `hoSo` (không vân PIN), `dangNhapBe`, `quenPin`, `baMeMo`, `dangXuat`, `khoaLai` ⇒ `api/device/{ho-so, dang-nhap-be, quen-pin,
  ba-me-mo, dang-xuat, khoa-lai}`. Lỗi PIN/mã trả `.pin(ketQua, conLan, choGiay, chu)`.
- Mất mạng: PIN kiểm bằng vân PIN đã nhớ (HMAC-SHA256 khoá = `maOfflineBiMat`), đếm sai 5 lần / 15 giây tại máy; mã «Ba Mẹ nhập mã» kiểm
  biến thể 60 / 30 / 15 phút (`MaOffline.kiemPhut`), một mã một lượt; lượt đăng nhập / Đổi người gửi lại máy chủ khi có mạng.
- Giao diện theo màn: chọn tên, PIN, sai 5 lần, Quên PIN, Ba Mẹ nhập mã, Ba Mẹ đang dùng (10–16); app Con thanh bên «Đổi người / Đăng xuất» (17–19);
  Sao & quà bảng giá + đổi quà giữ sao (23–25); ~~đổi sao lấy giờ (49–51)~~ (bỏ 15/11); màn khoá sáng Ba Mẹ khoá / hết sao / mất mạng (32–39, 58); ghép máy 03–09.

### 3e. Sao = phút, vay sao, App & web (15/11, #258 #262–#267, bản 0.1.12 — docs/API.md «Sổ sao 15/11», «App & web 15/11», «#267»)
- **Sao = phút** (`SaoPhut.swift`, `SoSao.swift`): gốc dong-bo `sao {sao, no, phutCon, hetSao…}` ⇒ `Policy.soSao`. Daemon đếm lùi `phutCon` theo giây app
  «Tính phút» (`appTinhGio`, rỗng ⇒ `playChoices`) ở tiền cảnh, cả lúc mất mạng; hết ⇒ bỏ app / trang «Tính phút» khỏi danh sách (lý do `het_sao`),
  nhóm «Không tính phút» vẫn mở. Máy chủ cũ (không có `sao`) ⇒ dùng `quyConPhut`. Đã bỏ: quỹ ngày, đổi sao lấy giờ (`hoc-vien/doi-sao`),
  ngoại lệ (`xinNgoaiLe`), giờ ngủ / giờ học. `blockedApps` máy chủ mới gửi rỗng; khác rỗng (máy chủ cũ) vẫn đóng như trước.
- Máy chung: sổ sao trong Policy gắn bé lúc đồng bộ (`saoCuaBe`); đổi bé ⇒ bộ đếm sao cục bộ đặt lại, không hiện / không áp sổ sao bé trước tới lần đồng bộ kế. Dòng usage không-bé (bản cũ) gộp vào bé đang dùng. `phien/bu` tách phần mở bằng mã thành lượt riêng `{boiMa: true}`. Lời xin vay chờ mạng tối đa 3 (5xx cũng coi là mất mạng).
- `hoc-vien/sao` (`lichSu[]`, `appHomNay[]`, `phutChoiHomNay`) đọc có điều kiện: dòng sổ sao ở Hôm nay đang nợ / Sao & quà, «Roblox 30 phút · −30 sao».
- **Mở hết** (`windows.moHet` / gốc `cheDo: mo_het`): không đếm, không đóng, không trừ sao. **Mở bằng mã offline**: không trừ sao, không đóng; giây «Tính phút»
  lúc đó cộng vào `boiMaGiayTuSync` ⇒ `dong-bo {phutBoiMa}`; `phien/bu {boiMa: true}`.
- **Máy chung**: `usage[].con` = bé đang dùng (khoá `DemPhut` «ngày|app|bé», phút = tổng của bé); «Đổi người» đồng bộ trước khi thả bé (chốt phút).
  `ho-so` `con[].sao/no` ⇒ màn chọn tên hiện viên sao từng bé.
- **Xin vay** IPC `xinVay(soSao, mucDich, quaId, loiNhan)` ⇒ `POST device/yeu-cau {loai: vay_sao}` (máy chủ cũ ⇒ `them_gio`); mất mạng ⇒ lưu `xinVayCho`,
  có mạng tự gửi. Lời xin vay / mở app được theo dõi (`GET device/yeu-cau/:id`: `ketQua` da_them | mo_tam | chua_them, `nhom`, `tenNguoiDuyet`, `loiNhan`)
  sau mỗi lần đồng bộ ⇒ `TrangThai.yeuCauCho` ⇒ tray hiện «Ba Mẹ cho vay 15 sao!» / «Mẹ Lan đã thêm YouTube · Tính phút / Không tính phút» / «chưa cho».
- Tray: `TrangThai.soSao / phutSao / moHet / dsTinhPhut / dsKhongTinhPhut / dangTinhPhut`; màn theo con-cai-mac 15/11 (`SaoViews.swift`).

### 3g. Hỏi nhiệm vụ khi mở máy (#1136, 11/12 — hợp đồng chung mọi máy Con)
- Máy chủ gửi `hoiNhiemVu: Bool` ở gốc dong-bo (công tắc Ba Mẹ bật theo bé; máy chủ cũ ⇒ false). Daemon nhớ theo bé (`CauHinhMay.hoiNhiemVu[id bé]`, "" = máy riêng / máy chủ chưa có PIN theo bé) ⇒ `TrangThai.hoiNhiemVu` (chỉ phiên Con; chưa ai vào / Ba Mẹ dùng ⇒ nil).
- Khay (`HoiNhiemVuViews.swift`, logic thuần `HoiNhiemVu.swift` · `BoHenHoiNhiemVu`): sự kiện «mở máy» = khay khởi động trong phiên đăng nhập, bé đăng nhập trên máy dùng chung, mở khoá màn hình / máy thức / quay lại phiên sau khi khoá / ngủ ≥ 30 phút (`HoiNhiemVu.nguongKhoaGiay`). Bé đang dùng + công tắc bật ⇒ cửa sổ nổi trên cùng (trên cả màn khoá / chọn tên), không nút đóng, Esc không bỏ qua; KHÔNG đổi trạng thái khoá.
- «Xong» ≥ 5 chữ ⇒ `co_viec`; trống / ít hơn ⇒ «Con chắc là không còn nhiệm vụ nào ở trường chứ?» (chac_khong / lam_tren_may / de_sau, «Quay lại ghi nhiệm vụ»). Mọi lựa chọn đóng màn ngay. Đếm chữ = dãy `[\p{L}\p{M}\p{N}]+` sau NFC (khớp máy chủ; «. . . . .» = 0 chữ).
- Ba Mẹ: nút chữ nhỏ «Ba Mẹ mở máy ›» trên màn hỏi ⇒ `moBaMeMa()`, cất màn KHÔNG gửi gì. Bảng nhập mã Ba Mẹ mở / `nguoiDung == "ba_me"` ⇒ bỏ lượt hỏi (`BoHenHoiNhiemVu.baMeMo`), Ba Mẹ trả máy thẳng cho bé không hỏi lại; màn hỏi không cướp phím khi bảng mã đang mở.
- IPC `traLoiNhiemVu(luaChon, noiDung, ma)` (chỉ uid Con) ⇒ daemon ghi giờ, `POST api/device/hoi-nhiem-vu`; mất mạng / 5xx ⇒ `traLoiNhiemVuCho` (≤ 20, gửi sau lần đồng bộ được); thân luôn kèm `con` = bé đã trả lời (khi biết); 4xx ⇒ bỏ + log.

## 4. Ghép máy
Ba Mẹ cài `.pkg` (mật khẩu quản trị một lần) ⇒ tray trong phiên admin thấy `daGhep=false` ⇒ cửa sổ «Ghép máy»: chọn tài khoản Con
(liệt kê user thường trên máy) + mã 6 số ⇒ `ghep` ⇒ daemon gọi server pair (platform `mac`), lưu token, **hạ tài khoản Con về Standard**
nếu đang là admin (bắt buộc còn một admin khác), lưu uid Con.

## 5. Áp chính sách (daemon)
- Đếm phút: chỉ khi Con là console user và màn không khoá; app theo báo của tray, tray tắt thì tính «Không rõ».
- Bundle id: máy chủ lưu luật app bằng chữ thường (`chuanMuc`) ⇒ tác tử so bundle id KHÔNG phân biệt hoa/thường ở mọi chỗ (chặn/cho phép app, đếm phút) và gửi usage bằng chữ thường. Riêng tên tệp plist chính sách trình duyệt giữ đúng chữ hoa của domain (`com.google.Chrome.plist`).
- App: `hoc` ⇒ chỉ app trong `allowedApps` + app hệ thống; app bị chặn ⇒ đóng (SIGTERM, 3 giây sau SIGKILL) tiến trình của uid Con.
- Web: chính sách trình duyệt (Chrome/Edge/Brave/Cốc Cốc `URLBlocklist`/`URLAllowlist`) + Safari: khối `/etc/hosts` có mốc `# AiiGrow`.
- Tệp trên máy (#1020, thuộc #1017 — hợp đồng chung với máy chủ #1018 / Windows #1019): hộp «Xin thêm app / web» có thẻ «Tệp trên máy» (NSOpenPanel chỉ .html/.htm, mở sẵn Tải về; dán `file:` vào thẻ «Trang web» ⇒ chuyển sang thẻ tệp). Tray băm sha256 (CryptoKit) ⇒ IPC `xinMo(loai: "tep", sha256)` ⇒ daemon kiểm `muc` (`TepTrenMay.duongDan`) ⇒ `api/device/xin-duyet {kieu: "tep", muc, ten, sha256}`; lời xin theo dõi là `mo_tep`.
  Daemon đọc `web.tep` (URL + sha256); MỖI vòng áp, chỉ ở «chỉ cho phép»: tệp thường (không symlink / FIFO, ≤ 20 MB) băm khớp ⇒ thêm đúng URL vào `URLAllowlist`; băm lệch / tệp mất ⇒ không thêm. Không bao giờ thêm `file://*` hay thư mục.
  Kẽ khớp tiền tố của Chromium (cho `a.html` thì `a.html.html`, `a.htmlx`, `a.html/…` cũng lọt): URLBlocklist không có ký tự đại diện cho đường dẫn và APFS không phân biệt hoa/thường ⇒ không chặn bằng danh sách chặn được. Cách chặn: chỉ thêm khi thư mục KHÔNG có mục nào (kể cả ẩn) có tên bắt đầu bằng tên tệp đã cho (so chữ thường + NFC); liệt kê thư mục lỗi ⇒ không thêm. Có kẽ ⇒ tệp bị chặn tới khi mục kia không còn (log «cùng tiền tố»). Ngoại lệ: mục cùng tiền tố mà CŨNG là tệp Ba Mẹ đã cho và băm khớp thì không tính là kẽ. Khe hở còn lại: tới 1 vòng (5 giây) + lúc Chrome nạp lại chính sách.
  Mỗi tệp đạt ⇒ thêm mọi dạng URL của nó (`TepTrenMay.bienThe`: NFC / NFD — Finder đưa NFD, gõ tay NFC — và `;` / `%3B` như Chromium dựng), vì bộ lọc so theo byte.
  Chỉ tệp trên ổ của máy (không /Volumes, /Network — ổ mạng treo sẽ treo vòng áp). Quyền: Tải về / Màn hình nền / Tài liệu được macOS (TCC) bảo vệ cả với root; daemon thiếu «Truy cập toàn bộ ổ đĩa» ⇒ không đọc được ⇒ không mở, log nói rõ và khay (`TrangThai.tepThieuQuyen`) nhắc Ba Mẹ bật quyền cho AiiGrow.
  Ba Mẹ vừa duyệt một lời xin đang theo dõi ⇒ daemon đồng bộ sớm để `web.tep` tới ngay.
  Safari: khối hosts không chặn / mở được `file://` — tệp chỉ mở qua Chrome / Edge / Brave / Cốc Cốc (ở «Theo danh sách» Safari đã bị chặn app). Khay mở tệp đã cho bằng trình duyệt có lọc đầu tiên tìm thấy.
- Khoá: tray hiện màn khoá toàn màn hình + đếm ngược, hết đếm ngược daemon khoá/đăng xuất phiên Con.
- Mất mạng: chạy theo Policy nhớ, giờ còn lại tự trừ.

## 6. Tự cập nhật (từ bản 0.1.1)
`CapNhat.swift` (`BoCapNhat`, `LuatCapNhat`), gọi từ `BoMay.kiemCapNhatDinhKy` (Task riêng trong `main.swift`: +90 giây, rồi theo chuKyKiemPhut của máy chủ, mặc định 6 giờ) và `BoMay.capNhatNgay` (IPC `capNhat`).
- **Quyết định**: manifest công khai, nhưng chỉ máy ĐÃ ghép mới tự cập nhật (chưa ghép thì nút «Kiểm tra cập nhật» ẩn); chỉ khi `version` > `PhienBan.hienTai` theo số x.y.z; cờ chống chạy chồng; đang `dangGo` thì bỏ (hỏi lại ngay trước khi cài).
- **An toàn**: URL gói https + host = host máy chủ đang dùng; chuyển hướng chỉ tới https `github.com/tanthanhkid/aiigrow-tai/releases/download/…`, đúng hai host `release-assets.githubusercontent.com` / `objects.githubusercontent.com`, và host máy chủ (đổi nơi phát hành ⇒ sửa `choPhepChuyenHuong`) (tối đa 5 lần, chặn bằng URLSessionTaskDelegate);
  tải vào `…/AiiGrow/cap-nhat` (0700, tệp 0600); sha256 khớp manifest; `pkgutil --check-signature` ra «signed by a developer certificate issued by Apple» + chứng chỉ đầu chuỗi
  «Developer ID Installer: TAN THANH TRAN (ADUL7HT969)»; `spctl -a -t install` mã 0. Sai bước nào ⇒ xoá tệp, ghi log, không cài.
- **Cài**: `HeThong.caiGoi` = `launchctl submit -l vn.aiilab.aiigrow.capnhat -- sh -c 'installer -pkg … -target /; rm gói; launchctl remove nhãn'` — phải là job launchd riêng vì
  preinstall `bootout` chính daemon. Nhãn tự gỡ ở cuối job nên `postinstall` không phải gỡ (gỡ trong postinstall sẽ giết installer giữa chừng).
- **Nút**: tray (chỉ phiên admin, không phải Con) «Kiểm tra cập nhật» ⇒ `YeuCauTray.capNhat` ⇒ `TraLoi.thongBao` («Đang là bản mới nhất (x)» / «Đang tải bản y…») hoặc `.loi`.
  `QuyenIPC`: Con (kể cả khi là admin) bị từ chối. Menu có dòng «AiiGrow bản x».
- **Chỉ khi đã ghép**: chưa ghép / `dangGo` / có dấu `/var/db/aiigrow-da-go` (tuGo + go-cai.sh ghi NGAY ĐẦU; ghép lại thành công thì xoá) ⇒ không kiểm, không cài; hỏi lại NGAY trước khi giao installer.
  go-cai.sh chờ job `…capnhat` xong (≤ ~5 phút) rồi mới gỡ; sau vòng chờ go-cai.sh luôn `launchctl remove` nhãn capnhat + xoá dấu; `DuongDan.dangCapNhat` chứa PID của sh job — postinstall thấy `da-go` + PID đó còn sống (cài tự động) thì không nạp lại daemon/tray (cài tay thì xoá `da-go`, chạy bình thường).
  Gói cài nằm trong thư mục `cap-nhat` (`$1` của postinstall) mà còn `da-go` hoặc mất `config.json` ⇒ cũng không nạp lại (installd cài tiếp sau khi go-cai đã giết job).
  Cài tay (Installer.app hay `installer` dòng lệnh) không bao giờ nằm trong `cap-nhat` nên luôn cài bình thường, kể cả ngay sau một lượt gỡ. Job cài ghi PID rồi kiểm `da-go` ngay trước `installer` (có thì không cài); daemon không bao giờ `launchctl remove` job đang chạy (tránh cài nửa chừng).
- **Chống vòng cài lại**: trước installer ghi `cap-nhat-da-thu.json` (version, sha256, giờ; root 0600). Cùng sha256 ⇒ thử lại tối đa 3 lần (có đếm `lan`), mỗi lần cách ≥ 6 giờ ở vòng định kỳ; quá 3 lần thì 24 giờ mới thử
  một lần (log «cài xong mà bản không đổi»); gói hỏng (sha256/chữ ký/spctl) cũng tính lượt nhưng ghi `daGiao: false`; nút Ba Mẹ thử được sau > 1 giờ (gói hỏng: sau 5 phút); manifest đổi sha256 thì cài tiếp. Nhãn `…capnhat` đang chạy thì không `launchctl remove` (không giết installer).
- **Nút không chờ**: IPC `capNhat` trả «Đang kiểm tra…» ngay, kiểm/tải/cài chạy nền; kết quả ở `TrangThai.capNhat` (+`capNhatLuc`, không trả cho phiên Con) — menu tray hiện dòng đó.
- Gói tải về băm sha256 theo luồng (khúc 1 MiB) rồi mới chuyển vào thư mục 0700 — không đọc cả gói vào bộ nhớ.
- Phát hành bản mới: `BAN=… KY_APP=… KY_PKG=… NOTARY=1 build-pkg.sh` (không ký thì script từ chối, trừ `THU=1`) → release `mac-<bản>` → điền `BAN_AGENT_MAC` (server/lib/ban-agent.ts) gồm sha256 của đúng tệp. Bản 0.1.0 không tự cập nhật, cài tay một lần.

## 7. Luật khi phát triển trên máy Thanh
KHÔNG sudo, KHÔNG nạp daemon/LaunchAgent, KHÔNG kill tiến trình thật, KHÔNG sửa `/etc/hosts` hay Managed Preferences. Mọi tác động hệ thống
đi qua protocol để test bằng bản giả; daemon có cờ `--thu` (chỉ in việc sẽ làm). Build riêng: `swift build --scratch-path .build-<tên> -j 2`.

## 8. Giao diện — Clay gương (từ 24/10/2026)
Theo `docs/THIET-KE-CLAY.md`. `Sources/AiiGrowTray/Clay.swift`: token màu, thẻ clay (bo 26–32, bóng kép, dải men mép trên), ô lõm, nút kẹo
`NutClayStyle` (ngọc / than chì / sứ sáng / kính trên nền tối; bẹp .95×.90 rồi spring 420/14 + vệt men lướt), vào lần lượt (stagger 55ms),
ổ khoá đóng sập, đồng hồ rung. Reduce Motion ⇒ chỉ fade. Icon minh hoạ = Fluent Emoji 3D (MIT, `microsoft/fluentui-emoji` commit
`1ffb34c752ecf5d402f04cfb4b392c77f57c54bc`, 128px) ở `Sources/AiiGrowTray/Fluent/` kèm `LICENSE-fluentui-emoji.txt`; gói cài chép vào
`AiiGrow.app/Contents/Resources/Fluent` (thiếu tệp ⇒ SF Symbol). Chụp duyệt: `CHUP_CLAY=<thư mục> swift test --filter ChupClay`.

### 3f. Khớp #262–#267 lần hai + «Hỏi AiiGrow» (16/11, issue #289, như agent-win)
- Chữ: «điểm» ⇒ «sao» mọi nơi Con thấy; lời xin vay dự phòng cho máy chủ cũ gửi `lyDo` «Con xin vay N sao» (không còn «Con xin thêm giờ»).
- Trả nợ (#263): tin «Ba Mẹ đã duyệt …» khi Con đang nợ thêm «Sao nhiệm vụ trả nợ trước» (không kèm số — tin không mang số nợ; như Windows), cả trong thông báo gộp;
  «Giỏi lắm!» vẫn hiện, tin không bị nuốt khi đang nợ. Thẻ «Chờ Ba Mẹ duyệt»: «+N sao chờ Ba Mẹ duyệt», đang nợ mới thêm «Trả nợ … sao». Mọi màn đọc sổ sao theo một thứ tự (`ManMac.soSao`).
- «Đổi bé» ⇒ «Đổi người» (menu, app Con, màn khoá); giữ «Đăng xuất».
- Cài xong (#267): IPC mới `hoSoGhep` (chỉ Ba Mẹ / admin, sau khi ghép; lấy nền, thử lại, không chặn nút) ⇒ hồ sơ máy; `mayRieng == true` ⇒ «Máy của Bảo Anh đã sẵn sàng!» (không nói PIN / tên / cả nhà);
  `mayRieng == false` ⇒ «Máy đã sẵn sàng cho cả nhà!»; chưa có hồ sơ ⇒ chữ trung tính. **Màn khoá máy riêng KHÔNG hỏi tên / PIN** (máy chủ cho `nguoiDung` = «con», màn chọn tên chỉ cho `chua`); PIN chỉ còn ở «Ba Mẹ nhập mã».
  Chữ chung: «Chỉ mở app, web Ba Mẹ đã thêm · Ba Mẹ có thể để Mở hết».
- **«Hỏi AiiGrow»** (con-mat-mang 10; `HoiAiiGrowViews.swift`, `HoiAiiGrow` trong `ManMacLogic.swift`): menu «Hỏi AiiGrow…» (chỉ phiên Con, vẫn hiện khi dịch vụ không trả lời) + link «Hỏi AiiGrow cách sửa ›» ở thanh báo mất mạng của app Con.
  Cùng bốn thẻ và chữ như Windows (Mất mạng? / Máy bị khoá? / AiiGrow báo lỗi? / Cần cập nhật?) + «Gọi Ba Mẹ giúp» (⇒ Tin nhắn). Khác Windows vì Mac:
  | Thẻ | Windows | Mac |
  |---|---|---|
  | Mất mạng? | thử kết nối lại | hỏi lại daemon, nói thật: chưa trả lời / vẫn chưa có mạng / chạy bình thường |
  | Máy bị khoá? | báo bong bóng «đọc mã 6 số» | thẻ chữ: Ba Mẹ đọc mã 6 số; gõ ở «Mất mạng? Mở bằng mã của Ba Mẹ ›» trên màn khoá |
  | AiiGrow báo lỗi? | «Bật lại AiiGrow» khởi động lại dịch vụ | khay không khởi động lại được daemon root (KeepAlive tự bật lại) ⇒ hỏi lại + hướng dẫn khởi động lại máy / cài lại gói |
  | Cần cập nhật? | Con kiểm + cập nhật ngay | Con không có quyền IPC `capNhat` (chỉ Ba Mẹ) ⇒ nói máy tự cập nhật nền, kiểm ngay nhờ Ba Mẹ; phiên Ba Mẹ bấm thẻ ⇒ «Kiểm tra cập nhật» |
