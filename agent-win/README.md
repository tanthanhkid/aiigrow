# AiiGrow cho Windows (tác tử máy con)

Tác tử Windows của AiiGrow: tính giờ dùng máy của con, áp chính sách do bố mẹ đặt, và **luôn nói rõ cho con biết**
máy đang được quản lý. Chỉ dùng cơ chế chính thức của Windows (tài khoản Standard, dịch vụ hệ thống, AppLocker,
khoá phiên). Không ẩn mình, không né hệ điều hành. Căn cứ và phần chưa xác minh: tài liệu khả thi (đã bỏ khỏi repo),
API máy con: xem `docs/API.md`.

## Kiến trúc

```
AiiGrow.Setup.exe   (quản trị, chạy một lần)  ghép máy, hạ quyền con, cài dịch vụ, đặt Run cho tray
AiiGrow.Service.exe (LocalSystem, dịch vụ)    sync, AppLocker, đóng app ngoài danh sách, khoá phiên
AiiGrow.Tray.exe    (phiên của con, HKLM Run) khay, xin thêm giờ, màn chặn, màn hết giờ
AiiGrow.Core        (thư viện)                API client, DPAPI, Policy, AppLocker XML, pipe, WTS
```

- **Core**: client `POST /api/pair`, `POST /api/device/sync`, `POST /api/device/requests`, `GET /api/device/requests/:id`
  (Bearer). Cấu hình + token ở `%ProgramData%\AiiGrow\config.json`, mã hoá DPAPI `LocalMachine`, thư mục chỉ
  SYSTEM/Administrators đọc. Nhớ Policy cuối để chạy khi mất mạng (giờ còn lại tự trừ theo phút đã dùng).
- **Service**: vòng lặp 5 giây; sync mỗi `nextCheckSec`.
  - `mode = hoc`: sinh XML AppLocker và gọi `Set-AppLockerPolicy -XmlPolicy` (PowerShell), bật `AppIDSvc`.
    Luật: Allow cho Everyone + **Deny riêng SID của con**, trừ ngoại lệ (thư mục Windows, `%PROGRAMFILES%\AiiGrow`,
    Windows Defender, Common Files, và từng `allowedApps` dạng `*\ten.exe`). Mọi luật có tiền tố `AiiGrow:`;
    rời chế độ học thì gỡ đúng các luật đó, luật của người khác giữ nguyên.
  - Dự phòng: đóng tiến trình trong phiên con không thuộc danh sách (app đã chạy từ trước, hoặc AppLocker chưa áp).
  - `locked`: tray hiện màn khoá toàn màn hình và đếm ngược (60 giây khi hết giờ, 10 giây các lý do khác), sau đó
    dịch vụ `WTSDisconnectSession` phiên của con; tray cũng gọi `LockWorkStation`.
  - Đếm phút theo app: tray báo app tiền cảnh của phiên con qua pipe. Nếu tray bị tắt, dịch vụ vẫn tính giờ
    phiên con dưới tên "Không rõ" (không dừng được đồng hồ bằng cách tắt tray).
  - Service và tray nói chuyện qua named pipe `\\.\pipe\AiiGrow.Tray`, ACL: SYSTEM + Administrators toàn quyền,
    người dùng đã đăng nhập đọc/ghi; lệnh gửi lời xin và báo app chỉ nhận từ phiên của con.
- **Tray** (WinForms, Segoe UI, xanh lá `#15803d`): biểu tượng "AiiGrow đang bật" + thời gian còn lại; cửa sổ Xin thêm
  thời gian (30 phút / 1 giờ / 2 giờ + lời nhắn) rồi chờ bố mẹ; nút «Dùng sao để chơi» chỉ hiện khi `canExchangePoints`
  (**không bao giờ hiện số sao**, tray cũng không nhận số sao); màn "chưa được bố mẹ cho mở"; màn hết giờ;
  đếm ngược khi được thêm giờ; nhắc còn 5 phút / 1 phút.
- **Setup** (3 bước theo thiết kế tre-win-1..3): quyền quản trị, chọn/tạo tài khoản của con (đang là Administrator thì
  hạ xuống Users, bắt buộc còn một quản trị viên khác), nhập mã 6 số. Đồng thời đặt thông báo trước khi đăng nhập
  (`LegalNoticeCaption/Text`). Gỡ: `AiiGrow.Setup.exe --uninstall`.

## Sổ sao + App & web 15/11 (#262–#267, #258) — THAY các mục quỹ giờ / đổi sao / ngoại lệ / giờ ngủ bên dưới

- **1 sao = 1 phút** app / web «Tính phút». Máy chủ gửi phút còn chơi ở `windows.quyConPhut` (= sao tiêu được) + khối gốc `sao {sao, no, phutCon, hetSao}`
  và `cheDo` (`PolicyParser.TuDongBo`). Dịch vụ đếm lùi TẠI MÁY khi app «Tính phút» ở tiền cảnh (`QuyTaiCho`, cả lúc mất mạng); hết sao ⇒ app «Tính phút»
  rời danh sách được phép và web «Tính phút» vào danh sách chặn của trình duyệt (`QuyTaiCho.WebHetSao`, #331) (không khoá máy, «Không tính phút» vẫn mở). Sao không tự đầy qua đêm. Số dư âm khi nợ («−15 sao», dấu U+2212).
- **Bộ số (#903)**: khay KHÔNG tự ghép «N sao = N phút». Máy chủ gửi `sao.so` (sao khả dụng, `phutChoiDuoc` đã kẹp giới hạn, `lyDo`, câu `cau.*`);
  `Core/BoSoSao.cs` là bản chép `server/lib/quy-doi-sao.ts › tinhBoSo` (test chạy hết `server/lib/test-fixtures/bo-so-ca.json`). Máy chủ cũ (không có `so`) ⇒ dựng
  từ trường cũ bằng cùng công thức; đếm lùi tại máy = gọi lại công thức với sao − d và giới hạn tại chỗ (`BoSoSao.TaiMay`). Hai giới hạn ngày / lượt bằng nhau ⇒ giới hạn NGÀY.
- **«Mở hết»** (`cheDo: mo_het` / `windows.moHet`): không đếm, không đóng app «Tính phút» (kể cả khi máy chủ cũ còn gửi `appTinhGio`).
- **Mở bằng mã offline**: app «Tính phút» chạy được, không trừ sao; phút đó gửi ở `dong-bo {phutBoiMa}`.
- **Máy chung (#267)**: `dong-bo usage[].con` = bé của dòng (`UsageTracker` theo bé) ⇒ «Đổi người» thì lượt đồng bộ sau chốt phút bé trước; màn chọn tên hiện
  sao từng bé (`ho-so.con[].sao`), hộp «Đổi người» «● Đang dùng · còn 18 sao · Đổi người là dừng trừ sao». `409 ios_mot_con` chỉ áp iPhone/iPad — Windows không gặp.
- **Khay** (khớp bàn thiết kế aiigrow-figma bản 15/11): Hôm nay «Sao để chơi · 1 sao = 1 phút» + «còn N sao = N phút chơi» + «Xin Ba Mẹ cho vay sao»
  (cmt-hom-nay), đang nợ (them-er4nxw6z), «Mở hết» (them-upgropiw); «Chờ Ba Mẹ duyệt +N sao» + «Sao dùng thế nào?» (them-a7sh10qs); nhắc «Còn 5 sao»
  (`NhacSaoForm`, them-da3zy02w) → «Sắp hết sao rồi» đếm ngược (≤ 1 phút) → «Hết sao rồi» toàn màn hình KHÔNG khoá (`LockForm(chiBao)`, Esc đóng);
  mở app «Tính phút» lúc 0 sao ⇒ popup «Hết sao rồi» (them-zxuekzer). `XinVayForm`: 10 / 15 / 30 sao (mặc định 15) → `yeu-cau {loai: vay_sao, soSao}`
  → «Đã gửi» → «Mẹ Lan cho vay rồi! +15 sao» / «Ba Mẹ chưa cho vay sao»; mất mạng ⇒ lưu `XinCho`, có mạng tự gửi. Đổi quà thiếu sao ⇒ «Xin Ba Mẹ cho vay 20 sao»
  (`mucDich: qua`). Màn khoá chỉ còn «Ba Mẹ đang khoá máy» (lý do `ngu`/`het_gio` của máy chủ cũ hiện như vậy) và mất mạng «Hết sao rồi» + mã 6 số.
- **Theo danh sách (#258)**: app / trang ngoài danh sách ⇒ «YouTube chưa được thêm · Chưa có trong danh sách của con» (danh sách tô xanh «Không tính phút» /
  vàng «Tính phút») · «Xin Ba Mẹ thêm …» → kết quả `GET yeu-cau/:id › ketQua`: `da_them` + nhóm («Ba Mẹ đã thêm CapCut · Nhóm «Tính phút» · Còn 18 sao = 18 phút chơi»
  / «Không tính phút · Không trừ sao»), `mo_tam` («Ba Mẹ cho mở 30 phút»), `chua_them` («Ba Mẹ chưa thêm … · Xin lại»). Máy chủ cũ chỉ có `status` ⇒ vẫn đọc.
  Tin khay `dong_y_yeu_cau` / `bo_qua_yeu_cau` ⇒ hộp kết quả.
- **Gỡ**: hộp «Thêm giờ chơi» (đổi sao lấy giờ, xin thêm giờ), `NgoaiLeForm` (xin mở ngoại lệ), giờ ngủ / giờ học tại máy, quỹ ngày; đường khay `hoc-vien/quy`,
  `hoc-vien/doi-sao`; lời xin chờ mạng loại cũ (`them_gio`, `ngoai_le`) bị bỏ khi gửi. Ảnh: `chup-man` thêm `app-hom-nay-dang-no`, `app-hom-nay-mo-het`,
  `het-sao*`, `nhac-5-sao`, `xin-vay*`, `sao-dung-the-nao`, `chan-ba-me-*`, `het-sao-popup`, `chan-web`.

## Màn Con theo thiết kế chốt 05/11 (`docs/thiet-ke-chot/con-cai-win|con-bi-chan|con-het-gio|con-mat-mang`)

- Bộ cài (`SetupForm`): 5 bước Chào → Đồng ý → Tài khoản → Ghép máy (6 ô số, mã 10 phút) → Cài → Xong; lỗi mã sai / hết hạn / mất mạng mỗi loại một màn.
  Bộ cài mang gói ghép (tên tệp `AiiGrow-Setup.enroll-<gói>.exe` / trailer / `--enroll=`) mà không `--silent` ⇒ vẫn chọn tài khoản, bước Ghép tự ghép (`ghep-goi`).
- Màn chặn (`BlockedForm`): app lạ ⇒ khay TỰ gửi `POST /api/device/xin-duyet` → «Đã gửi Ba Mẹ duyệt» → chờ → được / chưa cho; app Ba Mẹ đặt «Chặn» ⇒ chỉ nút
  «Xin Ba Mẹ mở …» + «Về Hôm nay». Không còn lưới web cấm cứng: máy chủ gửi `webLuonChan: []`, web nào ngoài danh sách đều qua «Ba Mẹ chưa thêm … · Xin lại». Không dùng sao để mở app.
- Trang web bị chặn (#1487): khay chuyển tab sang `/trang-chan` kèm vé ngắn hạn (`PipeCmd.VeTrang` ⇒ `POST /api/device/trang-chan/ve`), con xin mở / xin vay sao và xem câu trả lời
  ngay trên trang. Trang báo khay qua tiêu đề tab (`TrangChanSong`): trang còn vé ⇒ không hộp nổi; ba nút mở app; tiêu đề không bao giờ thành lời xin. Trong lúc con xem trang, dịch vụ
  báo máy chủ trang đã mở hay chưa (`PipeCmd.MayTrang`, sau khi trình duyệt nhận luật mới) ⇒ nút «Vào» chỉ hiện khi vào được. Hộp nổi chỉ còn khi mất mạng, không chuyển được tab
  hoặc không có vé.
- Màn khoá (`LockForm`): đếm ngược «Sắp hết giờ chơi» → «Hết giờ chơi hôm nay» (đổi sao lấy phút, 1 sao = 1 phút / xin Ba Mẹ thêm giờ / ngoại lệ / nhắn / Ba Mẹ dùng máy);
  giờ ngủ và Ba Mẹ khoá chỉ «Xin Ba Mẹ mở ngoại lệ» (`NgoaiLeForm`: 1 app học hoặc cả máy, 5–120 phút, `yeu-cau loai ngoai_le`). Nút đổi sao / thêm giờ mở hộp
  «Thêm giờ chơi» của W1 (`RequestForm`).
- Mất mạng: vẫn tính giờ, vẫn chặn; lời xin (thêm giờ / ngoại lệ / xin duyệt) lưu ở `config.XinCho`, lần đồng bộ được kế tiếp dịch vụ tự gửi (4xx ⇒ bỏ).
  Menu khay: ● trạng thái · Đồng bộ ngay · Mở AiiGrow · Xin Ba Mẹ thêm giờ… · Kiểm tra cập nhật (`PipeCmd.KiemCapNhat` / `CapNhatNgay`) · Hỏi AiiGrow… (khi lỗi).
- Policy (S1, `server/lib/agent-windows.ts`): `quyTongPhut` ⇒ «Đã chơi 60 / 60 phút», `gioNgu.den` ⇒ «Máy mở lại lúc 6:30»; ngoại lệ gửi `yeu-cau {loai: ngoai_le, phamVi: ca_may | app, giaTri, phut ≤ 60}`.
  `windows.sao` (số sao) có từ W1 ⇒ màn khoá / nhắc 5 phút ghi «Con có N sao».
- App Con (`AppForm`, W1 — `con-ngay-thuong`, `con-xin`): Hôm nay (giờ chơi còn lại theo quỹ, thanh đã chơi, ví sao, nhiệm vụ, tin Ba Mẹ), Nhiệm vụ
  (làm lại → chờ Ba Mẹ xem → chưa làm → xong; nút «Khoe Ba Mẹ», «Vào học»), Kế hoạch (#1466: con lập 1 ngày / 1 tuần / 1 tháng, gửi Ba Mẹ duyệt, khoe từng việc, chọn lại, xoá — `AppFormKeHoach.cs`,
  luật ở `KeHoachCon.cs` / `LamKeHoach.cs`; nháp theo bé ở `LocalAppData\AiiGrow\ke-hoach-nhap`), Sao &amp; quà (đổi sao lấy phút, đổi quà gửi Ba Mẹ, «Quà của con»), Tin nhắn (trả lời nhanh / tự nhắn).
  Hộp «Thêm giờ chơi» (`RequestForm`): Dùng sao (`hoc-vien/doi-sao`) / Xin Ba Mẹ (`yeu-cau them_gio`) + màn kết quả. Nộp bài (`NopBaiForm`, nút «Gửi Ba Mẹ xem»): ảnh ≤ 3,
  ghi âm (MCI, WAV 8 kHz ≤ 4 phút ≈ ≤ 2 MB), viết, bấm Xong. Ba Mẹ duyệt / nhờ làm lại / trao quà / cho thêm giờ ⇒ khay bật màn kết quả (`KetQuaHop`).
- Quỹ tại máy (`QuyTaiCho`): dịch vụ đếm giây khi app trong `windows.appTinhGio` ở tiền cảnh (lưu `config.QuyDem`), hết quỹ ⇒ bỏ app chơi khỏi danh sách
  được phép ngay (không chờ máy chủ, cả khi mất mạng); ngoại lệ hết hạn ⇒ khoá lại theo `windows.khoaKhiHetNgoaiLe`; mất mạng ⇒ tự xét giờ ngủ / giờ học theo
  đồng hồ máy. Bài nộp lúc mất mạng lưu ở `ProgramData\AiiGrow\bai-cho` (mỗi bài một tệp), có mạng tự gửi (`BaiChoMang`, 12 giờ / 3 lần lỗi / 4xx bỏ).

## Bộ gõ tiếng Việt trong tài khoản con (#1406)

- Khay (`Tray/BoGoKhay.cs`, quyền của con) làm một lần mỗi lần con đăng nhập Windows; chọn gì ở `Core/BoGo.cs › Chon`:
  UniKey / EVKey đang chạy ⇒ giữ · con đã bật bộ gõ Windows ⇒ giữ kiểu gõ, đặt lại mặc định · có UniKey / EVKey cài dùng chung ⇒ mở · còn lại ⇒ bật Telex của Windows
  (`input.dll`: `InstallLayoutOrTip`, `SetDefaultLayoutOrTip`). Bộ gõ rời không chạy được ⇒ lui về Telex của Windows.
- Chỉ chạy khi dịch vụ xác nhận đúng phiên của con (`TrayState.BoGoMay`) ⇒ HKCU của Ba Mẹ không bị đụng. Con mở UniKey sau đó ⇒ tắt Telex do AiiGrow bật.
- Được chạy ở «Theo danh sách» và không tính phút: `Core/BoGo.cs › BoGoTinCay` — tệp trong Program Files, tệp và mọi thư mục chứa nó chỉ quản trị ghi được.
- CHƯA thử trên Windows thật: gõ dấu ở Notepad / trình duyệt / ô nộp bài, Windows 10 và 11, tài khoản mới và có sẵn. UniKey / EVKey: AiiGrow không đọc được
  nó đang ở chế độ Việt hay Anh, và cửa sổ cài đặt của nó có thể hiện khi mở.

## Máy dùng chung — chọn tên + PIN, quà bảng giá (thiết kế chốt 06/11, L13 L14 — `docs/KE-HOACH-KHOP-THIET-KE-0611.md`)

- **Một tài khoản Windows giới hạn dùng chung** cho các bé (bộ cài bước 3: «Các con dùng chung 1 tài khoản giới hạn»; tạo mới = tài khoản `con` KHÔNG mật khẩu
  Windows — `New-LocalUser -NoPassword`). Cài xong: máy cả nhà «Đã cài xong cho cả nhà!» → «Mở màn chọn tên» (khoá phiên, vào tài khoản Con là thấy màn chọn tên); máy riêng một bé (ghép `dungChung=false`) «Đã cài xong cho <tên>!», không nói «cả nhà» / PIN / «mỗi bé chọn tên».
- **Trạng thái bảo vệ sau khi cài (#1413)**: màn Xong hỏi dịch vụ (≤ 15 giây) rồi báo chạy / chưa chạy; config `ChoConDangNhap` = true tới khi con đăng nhập
  Windows lần đầu ⇒ `status.choCon`, app Ba Mẹ hiện «Đã cài, chờ con đăng nhập» (máy chủ chỉ chấp nhận 24 giờ). Khay chỉ tính khi chạy ở đúng phiên con; vắng
  liên tục > 2 phút (lần đăng nhập đầu > 10 phút) mới báo thiếu (`Core/KhayCon.cs`); có lại thì phải chạy ổn định ~2 phút mới hết báo (tắt / mở nhịp nhàng, đăng xuất, khởi động lại không xoá được). Quyền đổi ⇒ đồng bộ sớm.
- **Duyệt nhiệm vụ lúc đang nợ (#263)**: tin «Ba Mẹ đã duyệt» thêm «Sao nhiệm vụ trả nợ trước, còn nợ N sao» khi Con còn nợ; `NopThongBao` cùng chữ.
- **Ai đang dùng máy** (`Core/DangNhapMay.cs`, lưu `config.DangNhap`): chưa ai ⇒ dịch vụ khoá lý do `chon_ten` (không đếm ngược, KHÔNG ngắt phiên Windows, không
  tính giờ) ⇒ màn khoá «Ai đang dùng máy?» (`Tray/LockForm.ChonTen.cs`): chạm tên → PIN 4 số (bàn phím số trên màn hoặc bàn phím thật) → «Chưa đúng · còn N
  lần thử» → sai 5 lần chờ 15 giây → «Quên PIN rồi à?» («Báo Ba Mẹ giúp con» = `POST quen-pin`) · «Ba Mẹ dùng máy» → «Ba Mẹ nhập mã» (6 số). Máy riêng
  (một bé) vào thẳng, không hiện lưới tên / ô PIN (PIN chỉ dành cho máy chung, #267); khoá do hết sao / Ba Mẹ khoá vẫn có «Ba Mẹ nhập mã». Bé chưa có PIN chạm tên là vào (khay nhắc Ba Mẹ đặt PIN).
- Lệnh pipe mới (`PipeCmd.HoSo / DangNhapBe / QuenPin / BaMeMo / DangXuat / KhoaLai`, chỉ khay đã cài) ⇒ dịch vụ (`Service/NguoiDungMay.cs`) gọi
  `/api/device/ho-so | dang-nhap-be | quen-pin | ba-me-mo | dang-xuat | khoa-lai` (docs/API.md mục «S3»). Máy chủ ghi bé đang dùng ⇒ `dong-bo`, `hoc-vien/*`
  không cần header vẫn tính giờ, sao, nhiệm vụ theo bé đó. **Đổi người / Đăng xuất / Khoá lại**: máy về màn chọn tên NGAY; báo máy chủ sau lượt `dong-bo` kế
  (lượt đó gửi nốt phút dùng của bé vừa ra). Máy chủ báo `nguoiDung.loai = chua` (phiên bé hết 12 giờ) ⇒ về màn chọn tên.
- **Mất mạng**: PIN kiểm tại máy bằng vân PIN của `ho-so` (HMAC-SHA256 bằng bí mật mã offline, máy tự đếm 5 lần / 15 giây), lượt vào chờ báo máy chủ
  (`DangNhapCho`, PIN giữ trong cấu hình DPAPI tới khi báo được); mã Ba Mẹ kiểm TOTP thử biến thể **60 → 30 → 15 phút** (`MaOffline.KiemPhut`, cũng áp cho ô mã
  trên màn mất mạng).
- **Ba Mẹ đang dùng máy**: mở hết (không danh sách app, không chặn app, gỡ luật web khi mở lúc mất mạng), KHÔNG tính giờ con, hộp nổi góc phải dưới + viên
  trên đầu màn hình, «Khoá lại» (hộp / menu khay) ⇒ màn chọn tên; hết hạn ⇒ tự khoá (không chờ mạng).
- App Con: thanh bên viên chữ + tên bé, «Đổi người / Đăng xuất» (hộp con-ngay-thuong 08), «Ba Mẹ dùng máy» (→ nhập mã). Màn hết giờ máy dùng chung thêm
  «Đổi người · Ba Mẹ mở máy». Đổi người ⇒ khay xoá tin / app của bé trước.
- **Sao & quà = bảng giá** (L14): «Đổi là trừ sao ngay · Ba Mẹ từ chối thì hoàn sao cho con» (#757), mục «Đang chờ Ba Mẹ trao» (đã trừ N sao), «Quà con đổi được» xếp theo
  giá (nhãn «Mã QR» / «Chỉ cuối tuần» / «Còn 1 bộ»), bấm quà chưa đủ sao ⇒ «Con có 30 sao · còn thiếu 20 sao». «Quà của con»: voucher AiiCafe Ba Mẹ đã
  trao hiện mã (= nội dung QR quầy quét) + hạn + «Còn N ngày».
- Chưa thử trên Windows thật: `New-LocalUser -NoPassword` + đăng nhập không mật khẩu, màn chọn tên toàn màn hình, phím số. Ảnh: `chup-man` (CI `chup-man-win`)
  thêm `chon-ten*`, `khoa-het-gio-doi-be`, `ba-me-dung-may`, `nhac-quan-tri-trong`, `nhac-quan-tri-trong-2` (#863), `ba-me-nhap-ma-app`, `doi-be`, `doi-qua-chua-du`.

## Build

Cần .NET 8 SDK. Trên Windows:

```powershell
cd agent-win
dotnet build AiiGrow.sln -c Release
dotnet test  AiiGrow.sln -c Release
foreach ($p in 'Service','Tray','Setup') {
  dotnet publish src/AiiGrow.$p -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o publish
}
```

**Bộ cài MỘT file** (bản phát hành cho phụ huynh): `./build-mot-file.sh` (Mac/Linux, cần .NET 8 SDK) → `ra/AiiGrow-Setup.exe`
(~180 MB, tự chứa .NET; Service + Tray nhúng bên trong, bộ cài tự giải ra `Program Files\AiiGrow`). Tệp exe đặt cạnh bộ cài vẫn được ưu tiên
(bản zip cũ chạy như trước). Bộ cài là wizard 5 bước: Chào → Điều khoản → Tài khoản của Con → Ghép máy (mã 6 số) → Cài.

Trên Mac chỉ build/test được logic: thêm `-p:EnableWindowsTargeting=true` (test DPAPI tự bỏ qua ngoài Windows).
CI: `.github/workflows/agent-win.yml` (`windows-latest`, unit + build ×3 + e2e). Exe bản đang phát là artifact `setup-goc`, có ngay khi job
build xong (không chờ e2e): `gh run list -R tanthanhkid/aiigrow -w agent-win -c <sha commit tăng Version>` lấy `<run-id>` của đúng commit (không lấy «run mới nhất của nhánh» — `paths`
hẹp nên commit chỉ đụng web không có run) → `gh run download <run-id> -R tanthanhkid/aiigrow -n setup-goc -D ra-ci` → `ra-ci/AiiGrow-Setup.exe`.

## Cập nhật đè và tự cập nhật (từ 0.2.0)

- **Chạy lại `AiiGrow-Setup.exe` trên máy đã cài** (dịch vụ có + config đã ghép) ⇒ màn «Cập nhật AiiGrow lên bản X»: dừng dịch vụ + khay,
  sao lưu `Program Files\AiiGrow` sang `AiiGrow.sao-luu`, chép bản mới, chạy lại, ghi số bản ở mục Ứng dụng. Config/token, tài khoản Con,
  luật AppLocker (ProgramData / chính sách Windows) không đụng ⇒ không ghép lại. Lỗi giữa chừng ⇒ chép bản sao lưu trở lại.
  Cùng bản hoặc bản cũ hơn ⇒ «Đã là bản mới nhất» (Mở lại · Sửa cài đặt). `--sua` ép chạy wizard cài như cũ.
- **Tự cập nhật**: dịch vụ (`UpdateWorker`) hỏi `GET /api/agent/ban-moi` sau 2 phút rồi theo `chuKyKiemPhut` của manifest (kẹp 5–1440 phút, thiếu ⇒ 6 giờ, tính theo giờ thật) → `{version, url, sha256}`. Chỉ nhận bản
  mới hơn, URL https cùng host máy chủ; tải về `ProgramData\AiiGrow\cap-nhat`, sha256 sai ⇒ xoá.
  Đúng ⇒ chạy `AiiGrow-Setup.exe --capnhat --im-lang` bằng tác vụ SYSTEM `AiiGrowCapNhat` (mã thoát 0 ok · 7 lỗi đã khôi phục · 8 lỗi chưa khôi phục).
  Khay báo «AiiGrow đã cập nhật lên bản X» một lần. Mỗi request gửi header `X-AiiGrow-Ban`.
- **Phát bản mới**: tăng `<Version>` ở `Directory.Build.props` → `../scripts/ci/kiem-ci.sh agent-win` (từ agent-win/) ở commit phát (CI đỏ ⇒ dừng; `--bo-kiem-ci` khi sửa gấp) → exe từ CI (`gh run download <run-id> -n setup-goc`, như trên) hoặc
  `./build-mot-file.sh` → `gh release create v<ver>` ở repo public `tanthanhkid/aiigrow-tai` với tệp `AiiGrow-Setup-<ver>.exe` → sửa
  `server/lib/ban-agent.ts` (version, url, sha256 của đúng tệp đã tải lên) → merge. (Blob bỏ từ 23/10.) Không cần chờ e2e để lấy exe, nhưng
  e2e của run đó đỏ ⇒ đừng merge manifest (máy Con tự cập nhật theo nó) và gỡ/đánh dấu release đó.
- TODO: khay gợi ý «có bản mới» cho máy không tự cập nhật được (mạng chặn Blob…).

## Cài thử (máy Windows thật hoặc máy ảo)

1. Có sẵn một tài khoản quản trị của bố mẹ và một tài khoản của con (Administrator hay Standard đều được).
2. Chép thư mục `publish` sang máy; (tuỳ chọn) tạo `server.txt` cạnh `AiiGrow.Setup.exe` chứa địa chỉ máy chủ,
   hoặc đặt biến môi trường `AIIGROW_SERVER`.
3. Chạy `AiiGrow-Setup.exe` (hoặc `AiiGrow.Setup.exe` bản zip) bằng quản trị viên, làm theo từng bước, nhập mã 6 số lấy ở app Ba Mẹ.
4. Đăng xuất, con đăng nhập: thấy thông báo "Máy được bố mẹ quản lý" và biểu tượng AiiGrow ở khay.
5. Đổi chế độ ở app bố mẹ rồi quan sát: `Get-AppLockerPolicy -Local -Xml` (luật `AiiGrow:`), nhật ký dịch vụ trong Event Viewer.

## Nghiệm thu trong môi trường cách ly (VM / Windows Sandbox)

> **CHƯA CHẠY.** Máy phát triển hiện tại là máy công ty, KHÔNG cài dịch vụ / bật AppIDSvc / áp AppLocker trên đó.
> Mốc M4 mới chỉ `dotnet build` + `dotnet test` + dry-run (sinh XML/kế hoạch ra thư mục tạm rồi kiểm bằng test,
> xem `AppLockerBlockListTests`, `InstallPlanTests`). Các bước dưới đây là kịch bản để chạy **khi có máy ảo**.

Chạy trên một **máy ảo Windows riêng** (Hyper-V / VirtualBox) hoặc **Windows Sandbox**, đăng nhập bằng **tài khoản Standard** (không phải máy công ty):

1. **Chuẩn bị exe vô hại giả tên game**: chép `notepad.exe` thành `game-thu.exe`
   (`Copy-Item C:\Windows\System32\notepad.exe $env:USERPROFILE\Desktop\game-thu.exe`). Không cần phần mềm game thật.
2. **Cài**: chạy `AiiGrow.Setup.exe` (bộ cài tự xin quyền quản trị MỘT lần qua `app.manifest`), dùng token nhúng sẵn để ghép máy,
   cài dịch vụ (LocalSystem), đặt recovery, dựng AppLocker. Đăng nhập lại bằng tài khoản con.
3. **Ngoài giờ ⇒ bị chặn**: ở app Ba Mẹ đặt lịch sao cho đang là giờ nghỉ. Mở `game-thu.exe` ⇒ mong đợi màn chặn hiện
   tên app + lý do «Ngoài giờ dùng máy», chỉ có nút «Xin phép Ba Mẹ». Kiểm `Get-AppLockerPolicy -Local -Xml` thấy luật `AiiGrow:`.
4. **«Dùng sao để chơi» ⇒ mở được**: chuyển sang tình huống chặn giải trí (hết sao / chưa phân loại). Bấm «Dùng sao để chơi»
   ⇒ dịch vụ gọi `phien/xet` → `phien/mo`; máy chủ cho ⇒ phiên bắt đầu, `game-thu.exe` chạy được.
5. **Hết phiên ⇒ bị đóng**: để phiên chạy tới hết số phút đã đổi ⇒ mong đợi `game-thu.exe` bị đóng và màn chặn hiện lại.
6. **Thu bằng chứng**: lưu `Get-AppLockerPolicy -Local -Xml > applocker.xml`, nhật ký dịch vụ trong Event Viewer, nhật ký
   `%ProgramData%\AiiGrow\install.log`, và **ảnh chụp** màn chặn + lúc mở được + lúc hết phiên. Ghi kết quả vào phần Độ bền máy con của `docs/KE-HOACH.md`.

Lưu ý an toàn: toàn bộ bước 2–5 chỉ chạy trong máy ảo/Sandbox; **không** chạy trên máy công ty.
Khi chưa áp được AppLocker (Windows Home), còn lớp dự phòng đóng tiến trình (`ProcessEnforcer`) — vẫn đóng được `game-thu.exe`.

## Giới hạn và việc cần thử (tài liệu khả thi đã bỏ)

- **Chưa chạy thử trên Windows thật.** Mã mới chỉ build và test logic (sinh XML AppLocker, phân tích Policy, đếm phút).
- AppLocker trên **Windows Home**: `Set-AppLockerPolicy` có chạy và có enforce không là việc **chưa xác minh**.
  Cần thử cả việc `AppIDSvc` có bật được bằng `Set-Service`/`Start-Service` hay không; chưa bật được thì chỉ còn lớp dự phòng (đóng tiến trình).
- Cú pháp ngoại lệ `*\ten.exe` và luật Deny theo SID có ngoại lệ cần xác nhận trên máy thật.
- **Khác bản yêu cầu một chút**: không cho phép nguyên `%PROGRAMFILES%` (nếu cho thì Chrome, game cài ở đó đều chạy được,
  trái với "Chỉ app học"). Chỉ cho Windows, AiiGrow, Windows Defender, Common Files và `allowedApps`.
  App Store (Appx) chưa có luật; app cài trong thư mục khác thì cần có tên trong `allowedApps`.
- Lớp dự phòng đóng tiến trình dựa trên thư mục nên có thể đóng nhầm helper của app lạ; helper cùng thư mục với app được phép thì được giữ.
- Tray là tiến trình của con nên con tắt được; khi đó dịch vụ vẫn tính giờ và khoá, nhưng không có màn hình báo. Tray tự chạy lại ở lần đăng nhập sau (HKLM Run).
- Số phút chưa gửi lên máy chủ không được lưu khi dịch vụ khởi động lại giữa chừng.
- Chạy offline: giờ còn lại tính theo phút đã đếm từ lần sync cuối; không tự đổi ngày/lịch ngủ khi mất mạng.
- Safe Mode với tài khoản Standard, kiểm `LegalNoticeText` trên Home: thuộc danh sách cần thử trên máy thật.
- Chưa ký số (code signing): Windows SmartScreen sẽ cảnh báo bộ cài; cần chứng chỉ trước khi phát hành.

## Ví quà (V1, 07/11)

«Sao & quà» / «Quà của con» lấy dữ liệu từ `GET /api/device/vi-qua` (qua pipe `HocVien`, đường `vi-qua` — `HocVienPaths.Duong`): quà theo bảng giá kèm điều kiện (`conHopLe` / `lyDoKhong` / `doiDuoc`),
phiếu chờ trao, quà đã trao, voucher AiiCafe và huy hiệu. Ảnh QR voucher vẽ tại máy từ trường `qr` (QRCoder, MIT, chỉ dùng bộ sinh ma trận; `UI.AnhQr` tự vẽ) — voucher đã dùng / hết hạn không có `qr` thì chỉ hiện dòng chữ.
Nút «‹» của màn PIN / quên PIN / Ba Mẹ nhập mã nằm ở góc thẻ (24 px) như HTML thiết kế, không còn hàng riêng. Chưa thử trên Windows thật; CI `chup-man-win` chụp `app-phan-qua`, `app-qua-cua-con`.
