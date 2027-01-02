# AiiGrow — hợp đồng API (M1)

Mọi lỗi trả `{ "error": "<mã>", "message": "<câu cho người dùng, tiếng Việt>" }` kèm HTTP status. JSON vào/ra, `cache-control: no-store`.
«Kế hoạch của con» (#1461): [`API-KE-HOACH.md`](API-KE-HOACH.md).
Xử lý nằm ở `server/lib/api-m.ts`, `api-con.ts`, `api-may.ts` (route Next chỉ chuyển tiếp) — test: `server/lib/api.test.ts`.

## App Ba Mẹ — `/api/m/*` (Bearer = token phiên Ba Mẹ; quyền «Người trông giúp» POST chỉ xem / duyệt / khoá máy — xem mục «S2 thiết kế 05/11»)

| Nhóm | Đường |
|---|---|
| Tài khoản | `POST otp {dinhDanh, mucDich}` → `{guiDen, ma?}` (ma chỉ ở chế độ thử) · `POST dang-ky {dinhDanh, ma, ten, matKhau}` → `{token}` · `POST dang-nhap {dinhDanh, matKhau}` · `POST quen-mat-khau {dinhDanh, ma, matKhauMoi}` · `GET toi` · `POST dang-xuat` · `POST xoa-tai-khoan {kiemTra: true}` → `{duoc: true}` hoặc 409 chặn (không cần mật khẩu, app hỏi trước) · `POST xoa-tai-khoan {matKhau}` → `{xoa: "tai_khoan"}` (không phải chủ: vai `roi`, bỏ định danh + mật khẩu + phiên) hoặc `{xoa: "gia_dinh", soCon}` (chủ là người lớn cuối, không còn máy: xoá cả gia đình). Mọi vai kể cả Chỉ xem. Lỗi: `sai_mat_khau` 401 · `tam_khoa` 429 (sai 5 lần, bộ đếm riêng) · `con_thanh_vien` 409 (mời ra trước) · `con_may` 409 (gỡ máy trước) |
| Gia đình | `GET gia-dinh` → `{ten, quyVoucher, choDuyet (nhiệm vụ + yêu cầu + phiếu quà), canhBao, con[]}` (mỗi Con: số dư, chờ duyệt, `phieuCho` (quà chờ trao), phút chơi hôm nay/trần, «Hôm nay con đã») · `GET/POST cau-hinh` (tham số mục 10, kẹp min–max) |
| Con | `POST con {ten, namSinh?, pin?, avatar?, nhom?}` · `GET con/:id` (ví, cấp độ, lịch, tham số, thiết bị + mức bảo vệ + lệch giờ) · `POST con/:id/sua` · `POST con/:id/lich {ngayThuong[], cuoiTuan[], ngu}` · `POST con/:id/cau-hinh` · `POST con/:id/khoa {khoa, den?: "sang" \| ISO, hoanTac?}` → `{ok, soMay}` (#738: `soMay` = máy nối với Con, 0 ⇒ app báo «chưa ghép máy nào»; Khoá ngay / Mở lại; `"sang"` = 6:30 sáng mai giờ gia đình — 14/11, trước là 7:00) · `POST con/:id/xoa {xacNhan: true}` (14/11, mục cuối) · `POST con/:id/diem {delta, lyDo}` → `{soDu, sao, traNo, no}` (#1055: `traNo` = phần cộng đã trả nợ, `no` = nợ còn lại) · `GET con/:id/vi` (`lichSu[]` có `nguoi` = id Ba Mẹ và `ten_nguoi` = tên để hiện) · `GET con/:id/bao-cao` · `GET con/:id/thanh-tich` · `POST con/:id/loi-khen {noiDung}` |
| Thiết bị | `POST ma-ghep {con?, nen}` → `{ma}` (con trống = máy dùng chung) · `POST may/:id/go {matKhau, xoaHan?}` (gỡ an toàn — xem mục «An toàn & gỡ cài đặt») |
| Nhiệm vụ | `GET/POST nhiem-vu` · `POST nhiem-vu/mau {nhom: nhi\|teen}` · `POST nhiem-vu/:id` (sửa, bật/tắt) |
| Chờ duyệt | `GET cho-duyet` → `{nhiemVu[], yeuCau[], phieu[] (quà Con đổi đang chờ trao/xác nhận, kèm `hinh` của quà — null khi quà đã xoá: `POST phieu/:id/xac-nhan` · `POST phieu/:id/huy`), tuDong[]}` · `GET luot/:id/anh` · `POST luot/:id/duyet {diem?, loiKhen?}` · `POST luot/:id/tu-choi {lyDo, boSung?}` · `POST duyet-hang-loat {ids[]}` |
| Quản trị trong app | `GET toi` có thêm `laAdmin` (`parents.id` nằm trong env `AIIGROW_ADMIN_ID`, cách nhau dấu phẩy; không so email/SĐT; không đặt env ⇒ không ai là admin; lấy id bằng `GET toi` → `baMe.id`) · `GET admin/ho-tro[?loc=cho\|da_tra_loi\|cua_toi]` → `{ds[{family_id, ten, tu, noi_dung, created_at, chua_tra_loi, nguoi_gui, cho_tu, cho_phut, gap, nguoi_tra_loi, cua_toi}], soCho, soGap}` (14/11 — xem mục cuối) · `GET admin/ho-tro/:fam` → `{ten, tin[{id, tu, noi_dung, created_at, ten_nguoi}]}` · `POST admin/ho-tro/:fam {noiDung}`. Ba Mẹ thường gọi ⇒ 403 `khong_du_quyen` |
| Yêu cầu | `GET yeu-cau/:id/xem-truoc` → cảnh báo ngoại lệ trước khi xác nhận · `POST yeu-cau/:id/dong-y {truDiem?, phut?, phanLoai?, nhom?, phamVi?}` · `POST yeu-cau/:id/tu-choi {lyDo}` · `POST yeu-cau/:id/mo-lai` (14/11: «Hoàn tác» lời xin vừa «Không cho» trong 10 phút ⇒ về «chờ»; quá ⇒ 409 `khong_mo_lai`) · mo_web/cai_app `phamVi: "lan_nay"` kèm `phut` (5–240) ⇒ mở đúng N phút (thiếu `phut` ⇒ 1 giờ) |
| Phần thưởng | `GET/POST qua` · `POST qua/mau` · `POST qua/:id` · `GET phieu` (chờ trao / chờ xác nhận) · `POST phieu/:id/xac-nhan` · `POST phieu/:id/huy` · `GET quy` · #947 `GET con/:id/da-phat` → `{ds[{id, ten, loai, diem, ung, hinh, luc, trangThai: da_trao\|huy, huyDuoc}]}` (lần Ba Mẹ «Phát quà» 30 ngày, ≤ 20; huỷ = `POST phieu/:id/huy`, được trong 24 giờ, Con đã tiêu phần ứng ⇒ 409 `da_tieu`) |
| Phân loại | `GET luat` → luật gia đình + Allowlist hệ thống · `POST luat {con?, muc, ten?, loai: hoc\|giai_tri\|chan, nhom?}` |
| Theo dõi | `GET canh-bao` · `POST canh-bao/:id/doc` · `GET nhat-ky?con=` |

## Màn Con — `/api/kid/*` (Bearer = phiên Con (chọn tên + PIN trên máy dùng chung — PIN theo bé từ 06/11, xem mục «S3»), hoặc token thiết bị riêng của Con)

`GET toi` (Con, ví, hôm nay, lời khen) · `POST chao` (điểm chào mừng một lần) · `GET nhiem-vu` · `POST nhiem-vu/:id/bat-dau` → `{luot}` ·
`POST luot/:id/nop {anh: [{mime, base64}], ghiChu?}` · `GET luot` · `GET cua-hang` · `POST doi/:quaId` · `GET vi-qua` · `GET lich-su` ·
`GET thanh-tich` · `GET/POST yeu-cau {loai, phut?, giaTri?, lyDo}` · `POST yeu-cau/:id/huy` · `GET quy-tac` (bảng công khai) ·
`POST loi-khen/:id/phan-hoi {phanHoi}`

## Agent thiết bị — `/api/device/*` (Bearer = token thiết bị)

| Đường | Ý |
|---|---|
| `POST ghep {ma, nen, tenMay}` | → `{deviceId, token, dungChung}` (không cần Bearer) |
| `POST dong-bo {status?, clientTime?, usage?: [{muc, phut, day?}]}` (Windows: `status.boGo` `windows` / `roi` / `loi` — #1406, bộ gõ tiếng Việt trong tài khoản con; `loi` ⇒ cảnh báo `bo_go_loi`, giá trị khác ⇒ tự hết) | → Policy: `serverTime`, `gioMaySai`, `con`, `canChonCon`, `allowlistHeThong`, `luat[]` (mục, loại, nhóm, giá phần nghìn điểm/phút), `lich`, `khoaNgay`, `soDu`, `phien` |
| `POST ho-so` / `POST chon-con {con}` (bí danh cũ `POST pin {con, pin}` — pin bỏ qua) | máy dùng chung: danh sách hồ sơ / Con chọn tên (agent cũ, không PIN) → `{phienCon}`, gửi kèm header `X-Phien-Con` ở các lệnh sau. **06/11: agent mới dùng `POST dang-nhap-be {con, pin}` (PIN theo bé) — mục «S3»** |
| `POST phien/xet {muc}` | xét trước «Dùng điểm để chơi?» → `{duoc, lyDo?, cau?, phutToiDa, giaPhanNghin, soDu}` |
| `POST phien/mo {muc}` · `POST phien/nhip {id, dangDung}` · `POST phien/dung {id}` | phiên giải trí; nhịp mỗi phút → `{trangThai, conPhut, canhBao: 5\|1\|null, lyDoKet?, nghiDen?}` |
| `POST yeu-cau {loai, phut?, giaTri?, lyDo}` | gửi từ màn chặn |

Không có lệnh «mở khoá», «cộng điểm» hay «kết thúc nghỉ» nào cho thiết bị: điểm, phiên, phê duyệt chỉ máy chủ quyết (KE-HOACH 3b, dòng 7).

## Agent Windows — cài một chạm, heartbeat, gỡ từ xa (M4 cài một chạm)

Mốc «cài một chạm + service + gỡ từ xa». Agent E làm phần máy chủ (token gói cài + lệnh gỡ); hợp đồng đề xuất bên dưới, **lệch thì sửa theo máy chủ**.

| Đường | Ý |
|---|---|
| `POST ghep-goi {token, nen, tenMay}` | Ghép bằng token NHÚNG SẴN trong bộ cài (một chạm, không cần Bearer) → `{deviceId, token, dungChung, childName?}`. `token` = token gói cài do máy chủ sinh (một lần); trả về token thiết bị. |
| `POST dong-bo … → { …, nextCheckSec, lenh?: [{id, loai}] }` | Heartbeat. Agent chỉ đọc thêm `lenh`: `loai = "go"` ⇒ gỡ máy khỏi gia đình. |
| `POST lenh/:id/xong` | Agent báo đã thực thi xong lệnh (gỡ sạch xong). Nên để máy chủ giữ thiết bị tới khi nhận ack rồi mới xoá hẳn. |

Token gói cài nhúng vào bộ cài theo một trong các cách (agent đọc tự động, không hỏi người dùng):
- **Tên tệp**: `AiiGrow-Setup.enroll-<gói>.exe`.
- **Trailer**: nối `<payload><4 byte độ dài LE><"AIIGROW-ENROLL1">` vào cuối `.exe/.msi`.
- **Tham số / biến môi trường**: `--enroll=<gói>` / `/enroll:<gói>` / `AIIGROW_ENROLL`.

`<gói>` = base64url của JSON `{ "server": "<địa chỉ máy chủ>", "token": "<token gói cài>" }` (hoặc dạng gọn `token@server`). Máy chủ biết `server`, nên người cài không phải nhập URL.
## Quầy AiiCafe — `/api/quay/*` (M5; Bearer = phiên nhân viên, bảng `staff` riêng — token Ba Mẹ / thiết bị / Con không dùng được)

`POST dang-nhap {tenDangNhap, matKhau}` → `{token}` (sai 5 lần ⇒ khoá 15 phút) · `GET toi` → `{nhanVien: {ten, vai, quay}}` · `POST dang-xuat` ·
`POST quet {ma}` → `{ketQua: hop_le|da_dung|het_han|chua_phat_hanh|thu_hoi|khong_thay, ma, menhGia?, tenCon?, tenGiaDinh?, dungLuc?, quayDung?, hetHan?, luc}`.
`ma` nhận cả chữ thường, có gạch/cách, hoặc chuỗi QR chứa mã. Hợp lệ ⇒ đánh dấu «Đã dùng» ngay, một lần (hai lượt cùng lúc chỉ một hợp lệ).
Mọi lượt quét vào nhật ký kiểm toán. Màn web: `/quay`.

## Quản trị AiiLab — `/api/admin/*` (M5; Bearer = phiên vai `admin`; nhân viên quầy ⇒ 403)

`POST dang-nhap` · `GET toi` · `POST dang-xuat` · `GET tong-quan` · `GET gia-dinh?tim=` · `GET gia-dinh/:id` (Ba Mẹ, Con + số dư, giao dịch quỹ,
phiếu quà — KHÔNG có ảnh bằng chứng) · `POST gia-dinh/:id/nap-quy {soTien, ghiChu}` → `{soDu}` · `GET voucher?trangThai=&tim=` ·
`GET doi-soat?tu=YYYY-MM-DD&den=` (giờ VN) → `{ds[], tong}` · `GET ho-tro[?loc=]` (như app: `{ds, soCho, soGap}`, «của tôi» = `admin:<id nhân viên>`) · `GET/POST ho-tro/:familyId {noiDung}` (ghi tin `tu: "aiilab"`) ·
`GET/POST mau` · `POST mau/:id {bat}` · `GET/POST allowlist {muc, bo?}` · `GET/POST tham-so {<khoá mục 10>: số | null}` (kẹp min–max) ·
`GET nhat-ky?loai=`. Mọi thao tác ghi vào bảng `audit`. Màn web: `/admin`. Tài khoản: `pnpm tao-tai-khoan` (mật khẩu từ biến môi trường).

## Webhook AiiRob — `POST /api/aiirob` (M6)

Header `X-AiiRob-Timestamp: <giây Unix>`, `X-AiiRob-Signature: sha256=<hex HMAC-SHA256(AIIROB_WEBHOOK_SECRET, "<timestamp>.<thân>")>`; lệch > 5 phút
hoặc chữ ký sai ⇒ 401; thiếu biến môi trường ⇒ 503. Thân `{suKien: "bai_dat", giaDinh, con, maBai, tenBai, diemSo}` → `{ok, congDiem, lyDo}`.
Đạt ngưỡng `aiirob_nguong` ⇒ +`aiirob_diem` tự duyệt, một lần mỗi bài (gửi trùng / cùng lúc không cộng đôi).
Liên kết (M6): Ba Mẹ lấy mã `GET /api/m/con/:id/lien-ket-aiirob` → `{ma: "<family_id>.<child_id>"}` (màn hồ sơ Con, mục «Liên kết AiiRob») và dán vào AiiRob.
AiiRob gửi lại `giaDinh` (= phần trước dấu chấm) + `con` (= phần sau). `giaDinh` **bắt buộc**: thiếu, `null`, rỗng hoặc không phải
chuỗi ⇒ 400 `thieu_truong`; không khớp gia đình của Con ⇒ 404 `khong_thay`, giống hệt Con không tồn tại. Không có nhánh tương thích
"thiếu `giaDinh` vẫn nhận" (bên gửi dulich-mvp #224 ra đời cùng lúc và luôn gửi `giaDinh`).
**Mã liên kết là định danh, không phải bí mật.** Mã tất định, không hết hạn, không thu hồi được và không cần giấu: nó chỉ nói webhook
nhắm vào Con nào của gia đình nào. Bảo vệ thật là chữ ký HMAC bằng `AIIROB_WEBHOOK_SECRET`, khoá chung chỉ máy chủ AiiRob và AiiGrow
giữ: người có mã mà không có khoá không gửi được điểm. `giaDinh` chỉ chặn nhầm Con (dán sai mã, id Con trùng ngẫu nhiên), không phải
chứng minh quyền. Nếu sau này cần mã ghép nối là bí mật (cho bên thứ ba khác AiiRob) thì phải đổi sang mã ngẫu nhiên có hạn + bảng lưu.

### Màn Con — bổ sung M3 (`server/lib/choi-tre.ts`, test `choi-tre.test.ts`)

`GET nha` (số dư, chuỗi ngày, mục tiêu «còn thiếu X điểm», nhiệm vụ mở / cần chụp lại, phút chơi còn lại hôm nay, khung giờ + giờ mở lại, nghỉ đến, phiên đang chạy) ·
`GET tro-choi` (trò chơi Ba Mẹ cho phép + giá điểm/phút) · `POST phien/xet {muc}` → `{duoc, lyDo?, cau, phutToiDa, giaPhanNghin, soDu, nghiDen?}` ·
`POST phien/mo {muc}` · `POST phien/nhip {id, dangDung}` → như agent + `{muc, toiDaPhut, giaPhanNghin}` · `POST phien/dung {id}` → `{diemTru, nghiDen, soDu}` ·
`POST dang-xuat` (xoá phiên PIN — «Đổi người»). Phiên dùng đúng `phien.ts` của agent (một Con một phiên trên mọi thiết bị).
App Con (web) nhận phiên PIN qua `…/tre?phien=<phiên Con>` (agent Windows mở khung Kid), đọc rồi xoá khỏi URL.

## M4b — độ bền máy con + M4c cài một chạm / gỡ từ xa (chỉ thêm; hợp đồng cũ giữ nguyên)

Xử lý: `server/lib/tuan-thu.ts` (nhịp, tuân thủ, mở khẩn cấp), `chinh-sach.ts` (chính sách chung), `chuyen-doi.ts` (bộ chuyển đổi
nền tảng, thuần), `lenh-may.ts` (gói cài, lệnh gỡ), `nhip-may.ts`. Test: `tuan-thu.test.ts`, `chuyen-doi.test.ts`, `lenh-may.test.ts`.
Bảng tính năng × OS: `docs/QUAN-LY-DA-NEN-TANG.md`.

### Agent — `/api/device/*`

| Đường | Ý |
|---|---|
| `POST ghep-goi {token, nen, tenMay}` | đổi token gói cài (một lần, có hạn) ⇒ `{deviceId, token, dungChung, childName?}`. Không cần Bearer. Bí danh: `POST ghep {token, nen, tenMay}` (cách cũ `{ma}` giữ nguyên). Lỗi: `ma_sai` 404 · `ma_da_dung` 409 · `ma_het_han` 410 · `sai_nen_tang` 409 |
| `POST nhip {phienBan?, clientTime?, trangThaiKhoa?, taiKhoan?: {ten, laAdmin}, taiKhoanAdmin?: string[], appQuanLyBat?, thanhPhan?: {[tên]: bool}, matKetNoiPhut?, nguon?: bat\|sap_tat\|sap_ngu}` | nhịp + tuân thủ ⇒ `{serverTime, tuanThu: {trangThai: tuan_thu\|lech_chuan\|ngoai_vong\|tat_may\|chua_co_nhip, diem, vanDe[{loai, tru, cauBaMe, cauCon, chiTiet}], khoaGiaiTri, moKhanCapDen}, chinhSach (chính sách chung), nenTang (cấu hình đã chuyển cho nền tảng của máy: muc[], khongLamDuoc[], viecCho[], nhipGiay), lenh: [{id, loai: "go"}]}`. `vanDe.loai`: `gio_sai` (−40) · `app_tat` (−50) · `admin_la` (−40) · `khong_toi_may_chu` (−30) · `ngoai_vong` (−100). Điểm < `tuan_thu_nguong` (80) ⇒ `khoaGiaiTri` |
| `POST dong-bo {status: {…, cheDo?}}` | như cũ, thêm `lenh: [{id, loai}]` (lệnh đang chờ, vd gỡ từ xa) và `windows` (Policy dịch cho agent-win; `cheDo` chỉ có khi Ba Mẹ đã chọn hoặc đang gỡ). agent-win gửi `status.cheDo` = chế độ THẬT đang áp; gửi thêm `status.quyen` = `{dichVu, khay, chanThat, appLocker?}` (true = có) ⇒ máy chủ tính «mức bảo vệ» + liệt kê quyền còn thiếu và cách khắc phục (`con/:id` → `may[].baoVeThieu`, `baoVeCau`). Máy cũ chưa gửi `quyen` thì máy chủ suy ra từ `status` thô. #1413: `status.choCon` = vừa cài, con chưa đăng nhập Windows lần nào (máy chủ chấp nhận 24 giờ ⇒ `tuan-thu` trả `choCon: true`, không vào «Cần Ba Mẹ để ý»); `status.khayChuaRo` = chưa kết luận được về khay (vắng chưa quá ngưỡng, vừa có lại, con không ngồi máy) ⇒ đang ghi thiếu khay thì giữ nguyên; máy chủ tự ghi `quyenThieuTu`. `windows.mode = "tu_do"` + `windows.grantEndsAt` = Ba Mẹ đang «mở» có hạn (mở khẩn cấp, hoặc «thêm giờ» duyệt cho lời xin từ máy Windows): agent gỡ AppLocker tới hạn đó. `nextCheckSec`: 120 giây nhàn rỗi, 30 giây khi có phiên / đang mở / còn thưởng (agent kẹp 10–600) |
| `POST da-go` | Ba Mẹ gỡ ngay tại máy (Cài đặt › Ứng dụng › AiiGrow / `AiiGrow.Setup.exe --uninstall`): bộ gỡ gọi TRƯỚC khi xoá token ⇒ `{ok: true}`, máy rời gia đình như ack lệnh gỡ (lệnh `go` đang chờ ⇒ `xong`, sự kiện `go_may {cach: "tai_may"}` + cảnh báo). Gọi lại ⇒ 401 `token_sai` |
| `POST lenh/:id/xong` | agent báo đã làm xong lệnh (Bearer = token máy). Lệnh `go` ⇒ máy «đã gỡ» (xoá khỏi gia đình, token hết hiệu lực, hết cảnh báo mất nhịp). Gọi lại ⇒ `{ok: true, lapLai: true}`, không ghi đôi |
| `POST phien/xet` · `phien/mo` · `phien/nhip` | máy KHÔNG tuân thủ (đã từng gửi nhịp) ⇒ `phien/xet` → `{duoc: false, lyDo: "khong_tuan_thu", cau}` · `phien/mo` → 409 `khong_mo_duoc` · `phien/nhip` → kết thúc phiên, `{trangThai: "ket_thuc", lyDoKet: "khong_tuan_thu"}` |

### Khay học viên (máy Con) — `/api/device/hoc-vien/*` (Bearer = token máy riêng của Con)

Cổng mỏng cho ứng dụng khay của agent-win (`AppForm` — cửa sổ app to của Con), dùng lại luật của màn Con (`/api/kid/*`): tần suất, thời gian tối thiểu, ảnh trùng, trừ điểm, tồn kho đều do máy chủ quyết. Máy dùng chung chưa có PIN trong khay ⇒ `409 chua_chon_con`. Khay chỉ được gọi các đường dưới đây (agent-win `HocVienPaths.Allowed`).

| Đường | Ý |
|---|---|
| `GET tong-quan` | `{con, soDu, tongKiem, capDo{cap, diemCapSau, conThieu}, diemChoDuyet, nhiemVu[{id, ten, moTa, diem, bangChung, kieu, han, phutToiThieu, trangThai: san_sang\|dang_lam\|can_bo_sung\|du_hom_nay\|du_tuan, luot, dangCho, toiDaNgay (số lần tối đa mỗi ngày, null = không đặt), giaoRieng, lyDo}], gan[] (lượt 14 ngày), loiKhen[], phieuCho[]}` |
| `GET tin?sau=ISO` | thông báo cho Con: `{ds[{id, loai, tieu, noi, luc}], thuHoi[{id, ten, luc}], bay}` (`thuHoi` #759: tin duyệt đã gửi rồi Ba Mẹ «Hoàn tác» — `id` = id tin duyệt cũ; khay đã thấy tin đó thì đóng popup + báo «Ba Mẹ đã hoàn tác»; `huy_qua` #757: «Ba Mẹ đã từ chối · đã hoàn N sao»; #947 huỷ lần «Phát quà» (`ly_do: huy_phat`) ⇒ «Ba Mẹ đã huỷ quà · đã hoàn N sao»). Loại: `giao_nhiem_vu` · `nhiem_vu_moi` (việc mở cho cả nhà) · `duyet_nhiem_vu` · `tu_duyet_nhiem_vu` · `tu_choi_nhiem_vu` · `can_bo_sung` · `loi_khen` · `xac_nhan_qua` · `huy_qua` · `huy_hieu`. Không có `sau` ⇒ 7 ngày gần nhất. Máy chủ **lùi `sau` 5 phút** (sự kiện mang giờ mở giao dịch) ⇒ khay lọc trùng theo `id` (`TinTracker`) và truyền `bay` làm `sau` lần kế |
| `POST nhiem-vu/:id/bat-dau` | Con nhận việc ⇒ `{luot}` (bấm lại trả cùng lượt). Ghi sự kiện `bat_dau_nhiem_vu` ⇒ Ba Mẹ thấy «Ken đã nhận …». Lỗi: `du_hom_nay` · `du_tuan` · `da_xong` · `qua_han` 409 |
| `POST luot/:id/nop {ghiChu?, anh?: [{mime, base64}]}` | nộp bài ⇒ `{trangThai: cho_duyet\|duoc_duyet, nghiTrung}`. Ảnh ≤ 400 KB (khay nén JPEG ≤ 300 KB, cạnh dài ≤ 1280). Lỗi: `thieu_anh` · `thieu_chu` · `chua_du_gio` · `da_nop` (kèm `trangThai` của lượt; chỉ `cho_duyet` / `duoc_duyet` là bài đã tới) · `anh_qua_lon` |
| `GET cua-hang` | `{soDu, qua[{id, ten, loai, diem, menhGia, chiCuoiTuan, du, conThieu}]}` |
| `POST doi/:quaId` | đổi quà ⇒ `{phieu, trangThai: cho_trao\|cho_xac_nhan\|da_phat_hanh, voucher?{ma, hetHan}}`. Lỗi: `khong_du_diem` · `het_hang` · `chi_cuoi_tuan` · `du_thang` · `quy_thieu` 409 |
| `POST loi-khen/:id/phan-hoi {phanHoi}` | Con nhắn lại Ba Mẹ (≤ 60 ký tự) ⇒ `{ok}`; sự kiện `phan_hoi_con` ⇒ thông báo «Ken nhắn lại Ba Mẹ» ở app Ba Mẹ |

### App Ba Mẹ — `/api/m/*`

| Đường | Ý |
|---|---|
| `POST goi-cai {con?, nen}` | tạo gói cài: token enroll một lần, hạn `goi_cai_gio` (48 giờ), lưu băm ⇒ `{token, het, cai: {nen, cach, buoc[], quyenAdmin, chiTiet}}` (`chiTiet`: lệnh cài im lặng Windows, tên tệp .pkg, QR Android Device Owner, liên kết iOS…). `con` trống = máy dùng chung |
| `GET tuan-thu` | mọi máy của gia đình: trạng thái, điểm, vấn đề, khoá giải trí, mở khẩn cấp, lần cuối, phiên bản, tài khoản quản trị đã xác nhận, lệnh chờ (quét mất nhịp trước) |
| `GET may/:id/tuan-thu` | như trên cho một máy + 50 sự kiện tuân thủ gần nhất |
| `GET may/:id/cau-hinh-nen-tang` | `{chinhSach, nenTang}` — máy nhận cấu hình gì, OS không làm được gì |
| `POST may/:id/mo-khan-cap {phut, lyDo?}` | mở khẩn cấp (5–`mo_khan_cap_toi_da_phut` = 120 phút) ⇒ `{den, phut}`; chỉ gỡ khoá do không tuân thủ (khoá ngay / giờ ngủ / điểm vẫn giữ); ghi nhật ký + báo. `POST may/:id/mo-khan-cap/huy` |
| `GET may/:id/ma-offline` | mã mở khi máy MẤT MẠNG ⇒ `{ma (6 số), conGiay, hieuLucPhut, phutMo}`. Ba Mẹ đọc cho Con gõ vào màn khoá; máy tự kiểm bằng bí mật TOTP chung (`lib/ma-offline.ts`, cấp lúc ghép + qua `dong-bo.windows.maOfflineBiMat`). Mỗi mã sống ~5–15 phút; ghi nhật ký `xem_ma_offline`. Chỉ máy Windows. Máy nhận mã (`agent-win` `MoTamOffline`): mở 60 phút, gỡ MỌI khoá (hết giờ, giờ ngủ, khoá ngay) — mã do Ba Mẹ đọc và khi mất mạng đây là đường duy nhất mở máy, không để máy kẹt (khác mở khẩn cấp online vốn giữ giờ ngủ/khoá ngay); sai 5 lần / 10 phút thì chờ; mỗi mã một lượt; mã chỉ dành cho lúc mất mạng: lần đồng bộ thành công đầu tiên kết thúc lượt mở (sự kiện `het_ma_offline`, `ket_thuc: co_mang`, chỉ ghi nhật ký); có mạng lại gửi sự kiện `mo_ma_offline` / `sai_ma_offline` / `het_ma_offline` (`su-kien`) |
| `POST may/:id/tai-khoan-tin-cay {ten, tinCay?}` | xác nhận (hoặc bỏ, `tinCay: false`) tài khoản quản trị trên máy là của Ba Mẹ ⇒ `{adminTinCay}` |
| `POST may/:id/che-do {cheDo: "giam-sat"\|"chan"}` | chế độ agent do Ba Mẹ chọn từ xa ⇒ `{cheDo, doi}` (`doi: false` khi không đổi). Vai Chỉ xem 403 `chi_xem` · `che_do_sai` 400 · `khong_thay` 404. Ghi nhật ký `doi_che_do {tu, sang}` (+ người) và cảnh báo cho Ba Mẹ trong gia đình |
| `POST may/:id/doi-ten {ten}` | Ba Mẹ đổi tên hiển thị của máy (1–80 ký tự, NFC + gộp khoảng trắng) ⇒ `{ok, ten, doi}` (`doi: false` = tên không đổi, không ghi nhật ký). Rỗng `thieu_ten` · dài `ten_qua_dai` 400 · máy nhà khác `khong_thay` 404 · Chỉ xem 403. Ghi nhật ký `doi_ten_may {tu, den}`. Đổi tên Con: `POST con/:id/sua {ten}` và tạo Con (1–30 ký tự sau NFC + gộp khoảng trắng; tạo Con cho phép trùng tên, chỉ đổi tên (`con/:id/sua`) mới `ten_trung` nếu trùng Con khác trong nhà; ghi `doi_ten_con`) |
| `POST may/:id/go {matKhau, xoaHan?}` | **gỡ an toàn** — xem mục «An toàn & gỡ cài đặt» bên dưới |
| `GET con/:id/luat-mang?mac=&ten=&nen=tvos\|android_tv\|tizen\|webos\|mang` | TV / thiết bị không có agent: luật router (chặn Internet theo MAC + lịch) + DNS (NextDNS / Pi-hole) dựng từ chính sách chung của Con |

### An toàn & gỡ cài đặt (22/10 — Ba Mẹ luôn tắt được hạn chế và gỡ sạch được, không để AiiGrow «dính» trên máy Con)

Xử lý: `server/lib/lenh-may.ts` (`datCheDo`, `goMayAnToan`, `trangThaiGo`). Test: `an-toan-go.test.ts`. Màn: app Ba Mẹ › máy › «An toàn & gỡ cài đặt».

- **Chế độ**: `giam-sat` = chỉ ghi lại việc sẽ chặn, không chặn, không màn khoá · `chan` = chặn thật.
  `devices.che_do` + `devices.che_do_ba_me` (Ba Mẹ đã chọn chưa). **Máy Windows/Mac riêng của Con ghép từ 25/10 vào thẳng Chặn thật** (máy dùng chung chưa gán Con thì không): lúc ghép ghi sẵn
  `che_do = chan`, `che_do_ba_me = true` ⇒ lần đồng bộ đầu đã gửi `windows.cheDo = "chan"` (agent hiện có đổi ngay, không cần bản mới); máy ghép trước
  giữ nguyên (chưa chọn). Ba Mẹ vẫn chuyển «Chỉ theo dõi» bằng `POST may/:id/che-do`. Chưa chọn ⇒ máy chủ **không** gửi `windows.cheDo` (agent giữ chế độ lúc cài) và
  app hiện chế độ agent báo (`status.cheDo`) — máy cài sẵn «chặn» không bị hiện nhầm «giám sát», cũng không lặng lẽ tụt về giám sát.
  Đã chọn ⇒ `dong-bo.windows.cheDo` mang lựa chọn; agent-win: giá trị máy chủ thắng `CheDo` cục bộ (`--che-do=` của Setup), lưu lại cho lúc mất mạng;
  đổi sang `giam-sat` ⇒ agent gỡ ngay luật AppLocker, thôi đóng app / ngắt phiên / màn khoá. Máy đang có lệnh gỡ chờ ⇒ luôn `giam-sat`.
  Agent cũ bỏ qua trường này và không gửi `status.cheDo` (app ghi «máy chưa báo chế độ — bản cũ»).
- **Fail-open (agent-win)**: `dong-bo` bị từ chối token (401/403) liên tục > 6 giờ (máy bị xoá khỏi gia đình mà chưa gỡ) ⇒ agent về giám sát,
  gỡ luật AppLocker, bỏ Policy cuối (không khoá giờ ngủ / allowlist cũ, kể cả sau khởi động lại), khay báo «gỡ ở Cài đặt › Ứng dụng»; vẫn thử đồng bộ.
  Lỗi mạng không tính (mất mạng vẫn chạy theo Policy cuối như cũ).
- **Gỡ từ xa (agent-win)**: nhận `go` ⇒ `POST lenh/:id/xong` TRƯỚC (không theo token huỷ của dịch vụ; mất mạng ⇒ chưa gỡ, lần sau nhận lại) ⇒ tắt khôi phục SCM +
  `start= disabled` ⇒ hẹn tác vụ `AiiGrow-Dontay` (SYSTEM, tách rời) chờ dịch vụ thoát rồi `sc delete` + xoá tệp ⇒ gỡ AppLocker, khay, thông báo,
  mục Ứng dụng, cấu hình ⇒ dịch vụ tự dừng. Không `Stop-Service` chính mình.
- **`POST may/:id/go {matKhau, xoaHan?}`** — chỉ **chủ gia đình**, nhập lại mật khẩu (vì gỡ = bỏ bảo vệ):
  - máy đã từng đồng bộ (đã gọi `dong-bo` hoặc gửi `nhip`) ⇒ ghi lệnh `go` (bấm lại không tạo lệnh mới) ⇒
    `{trangThai: "dang_go", id, lapLai, cach}`. Máy **không** bị xoá ngay: chỉ rời gia đình khi agent `POST lenh/:id/xong`.
  - máy chưa đồng bộ lần nào ⇒ 409 `can_xoa_han` (app hỏi lại) · gửi `xoaHan: true` ⇒ xoá ngay ⇒ `{trangThai: "da_xoa", canGoTaiMay: false}`.
  - `xoaHan: true` khi đang gỡ: chỉ được nếu lệnh đã chờ > 7 ngày **và** máy không liên lạc (dong-bo / nhịp) > 7 ngày, **hoặc** máy im > 30 ngày
    (tính cả trước lúc gửi lệnh), **hoặc** máy tính (Windows / Mac) đã được cài lại thành dòng mới (#858: cùng nhà, cùng loại, cùng tên, ghép sau
    lần liên lạc cuối, dòng cũ im ≥ 24 giờ, không mang hai `ma_may` khác nhau — `banMoi`; khi đó `canGoTaiMay: false`) ⇒ lệnh chờ chuyển `huy`,
    máy xoá, `{trangThai: "da_xoa", canGoTaiMay: true}` (app nhắc gỡ tại máy). Chưa đủ điều kiện ⇒ 409 `chua_duoc_xoa_han`.
  - Lỗi khác: `sai_mat_khau` 401 · `chi_chu` 403 · `khong_thay` 404. Sự kiện: `lenh_go` · `go_may {cach: tu_xa | xoa_han}`.
  - #896 (b) **`{henGio: true}` — Hẹn gỡ** (không mật khẩu): chỉ khi `GET toi › xacNhan.henGio` khác null (tài khoản không có cách xác nhận ngay
    nào ngoài mật khẩu — SĐT ở production chưa có nhà cung cấp tin nhắn, không Google / Facebook; khác ⇒ 409 `cach_khong_hop`). Máy đã đồng bộ ⇒
    ghi `hen_go_may` (hiệu lực sau `henGio` giờ, hiện 24), báo mọi Ba Mẹ (thông báo `go_may` mức `chu_y` + đẩy), sự kiện `hen_go` ⇒
    `{trangThai: "hen_go", luc, lapLai}`. Tới giờ, lượt đọc kế (`dong-bo` / `nhip` / trang máy) đổi hẹn thành lệnh `go` thường (sự kiện `lenh_go
    {cach: hen_gio}`). Trang máy (`tuan-thu`) có `henGo {tu, luc}`; `go/huy` huỷ cả hẹn (sự kiện `huy_hen_go`). Chỉ tài khoản SĐT (OTP);
    rủi ro chấp nhận: người cầm máy Ba Mẹ đang đăng nhập đặt được hẹn — khoảng chờ 24 giờ + báo mọi Ba Mẹ để huỷ (cùng mức như «Mở hết» vốn không cần mật khẩu).
- **`POST may/:id/go/huy`** (#858 «Huỷ gỡ») — Ba Mẹ, không cần mật khẩu (huỷ = giữ bảo vệ): lệnh `go` đang chờ ⇒ `huy`, máy về chặn thật ở lần
  đồng bộ tới ⇒ `{ok: true, huy}` (`huy: false` = không có lệnh chờ). Sự kiện `huy_lenh_go`. Agent đã nhận lệnh trước khi huỷ mà vẫn gỡ xong ⇒
  `lenh/:id/xong` vẫn nhận (lệnh `huy` ⇒ `xong`), máy rời danh sách.
- `GET tuan-thu` / `GET may/:id/tuan-thu` thêm: `cheDo` (hiển thị; `null` = chưa biết), `cheDoMay` (agent báo; `null` = chưa báo), `cheDoBaMeChon`
  (`null` = chưa chọn), `daDongBo`, `dangGo: {lenhId, tu} | null`, `coTheXoaHan`, `lienLacCuoi` (ISO | null), `choMayBat` (máy chưa liên lạc từ lúc gửi
  lệnh ⇒ app ghi «Chờ máy bật để gỡ (gửi lúc …)»), `banMoi: {id, ten} | null` (#858 máy đã cài lại thành dòng mới).
- **Gỡ tại máy** (Windows): Cài đặt → Ứng dụng → AiiGrow → Gỡ cài đặt — mục `HKLM\…\Uninstall\AiiGrow` trỏ `"C:\Program Files\AiiGrow\AiiGrow.Setup.exe" --uninstall`
  (Setup xin quyền quản trị ⇒ Windows hỏi mật khẩu của Ba Mẹ). Bộ gỡ gọi `POST /api/device/da-go` trước khi xoá token, rồi gỡ sạch (dịch vụ, khay,
  AppLocker, thông báo đăng nhập, mục Ứng dụng, ProgramData). Máy cài bản cũ (chưa có mục này / chưa chép Setup.exe): tải bộ cài ở `/tai`, chạy
  `AiiGrow.Setup.exe --uninstall` bằng quyền quản trị.

Tham số mới (cau-hinh, kẹp min–max): `mat_nhip_di_dong_phut` 180 (30–1440) · `tuan_thu_nguong` 80 (0–100) · `mo_khan_cap_toi_da_phut` 120
(15–720) · `goi_cai_gio` 48 (1–168). Ngưỡng mất nhịp máy tính dùng `ngung_chay_phut` 15 có sẵn.

## M4b kiểm soát mạng — hồ sơ DNS gia đình, máy con loại mạng (chỉ thêm)

Xử lý: `server/lib/dns-gia-dinh.ts`, `ho-so-dns.ts` (thuần), `huong-dan-mang.ts` (dữ liệu), `api-dns.ts`. Test: `dns.test.ts`.
Chi tiết + giới hạn của DNS: `docs/QUAN-LY-DA-NEN-TANG.md` mục 5.

### App Ba Mẹ — `/api/m/*`

| Đường | Ý |
|---|---|
| `GET dns` | `{nhaCungCap, thietBi[{id, ten, loai, con, mayId, mac, nhan, truyVanCuoi, trangThai: qua_bo_loc\|mat_truy_van\|chua_thay}], huongDan}` |
| `GET dns/huong-dan` | `{chiMotLan, router[], tv[], gioiHan[], loaiThietBi}` — dắt tay đặt DNS ở router (TP-Link, Viettel, FPT, VNPT, Tenda, ASUS) / TV, console |
| `POST dns/nha-cung-cap {loai: tu_host\|nextdns, hoSo?}` | chọn nhà cung cấp; NextDNS cần mã hồ sơ Ba Mẹ tự tạo (không lưu khoá API) |
| `POST dns/thiet-bi {con?, ten, loai: tv\|console\|khac, mac?}` | thêm máy con loại mạng → `{id}` |
| `GET dns/thiet-bi/:id/ho-so` | `{thietBi, nhaCungCap, diemCuoi{dohUrl, dotHost, ipv4, ghiChu}, apple{mobileconfig, tep}, android{privateDns, buoc}, windows{mauDoh, powerShell, netsh}, dnsThuong}` |
| `GET dns/thiet-bi/:id/mobileconfig` | tệp `.mobileconfig` (`application/x-apple-aspen-config`) |
| `GET dns/thiet-bi/:id/nhat-ky?ngay=` | tóm tắt: `{ngay, ds[{tenMien, soLan, soLanChan, ngoaiGio}], tong}` |
| `POST dns/thiet-bi/:id/day` | đẩy chính sách lên nhà cung cấp → `{cheDo: khong_can\|gia\|that, yeuCau[]}` |
| `POST dns/thiet-bi/:id/xoa` | |
| `GET may/:id/ho-so-dns` | hồ sơ DNS cho máy có agent |

### Agent — `/api/device/*`

`POST ho-so-dns` → hồ sơ DNS của chính máy (trình cài một chạm tự cài: mobileconfig / Private DNS / DoH Windows).

### Resolver tự host — `/api/dns/*` (Bearer = `AIIGROW_DNS_BI_MAT`; chưa đặt ⇒ 503)

`GET chinh-sach/:nhan` → `{thietBi, tz, chan[], giaiTri[], choPhep[], lichMo, chanTatCaNgoaiGio, khoaNgay, giaiTriDuocMo}` ·
`POST nhat-ky {nhan, ds: [{tenMien, soLan, soLanChan, ngoaiGio}]}` hoặc `{nextdns: [{domain, status, device: {name}}]}` → `{nhan}` ·
`POST quet` → quét thiết bị mất truy vấn.

Tham số mới: `dns_mat_truy_van_phut` 180 (30–1440) · `dns_vuot_gio_nguong` 20 (1–1000).

## Thành viên gia đình + thông báo trong app (FR-01.04, FR-08.01 — chỉ thêm)

> **Phần thành viên dưới đây đã được thay bởi thiết kế 05/11** — xem mục «S2 thiết kế chốt 05/11» cuối tệp (2 quyền, mời bằng SĐT / email, link). Phần thông báo giữ nguyên.

Xử lý: `server/lib/thanh-vien.ts`, `thong-bao.ts`, router `api-gia-dinh.ts` (api-m chuyển tiếp). Test: `thanh-vien.test.ts`.

| Đường | Ý |
|---|---|
| `GET moi/:ma` (không cần đăng nhập) | xem trước lời mời → `{tenGiaDinh, nguoiMoi, vai: duyet\|xem, tenVai, tenGoi, het}`. Lỗi: `ma_moi_sai` 404 (link không có thật) · `ma_moi_da_huy` 410 · `ma_moi_da_dung` 409 · `ma_moi_het_han` 410 |
| `POST moi/dang-ky {ma, dinhDanh, otp, ten, matKhau}` (không cần đăng nhập) | tạo tài khoản bằng lời mời (OTP lấy như đăng ký: `POST otp {dinhDanh, mucDich: "dang_ky"}`) → `{token}`; vào đúng gia đình, đúng vai. `ma` nhận cả link `…/moi?ma=…`, chữ thường, có gạch. Lỗi lời mời: như `GET moi/:ma` |
| `POST moi/nhan {ma}` | tài khoản đã đăng nhập nhưng còn TRỐNG (chưa có Con, máy, thành viên) nhận lời mời ⇒ chuyển sang gia đình mời → `{vai}`. Lỗi `gia_dinh_co_du_lieu` 409, `da_trong_gia_dinh` 409; lỗi lời mời như `GET moi/:ma` |
| `GET thanh-vien` | `{ds[{id, ten, vai, dinh_danh, laToi}], loiMoi[{id, vai, tenGoi, het}], toi{id, vai}, hanGio: 72}` (người đã mời ra không hiện) |
| `POST thanh-vien/moi {vai: duyet\|xem, tenGoi?}` | chỉ **Chủ gia đình** → `{id, ma: "ABCD-2345", lienKet, vai, tenGoi, het}` — mã chỉ trả MỘT lần (lưu băm), hạn 72 giờ, dùng một lần; tối đa 5 lời mời chờ, 8 người lớn |
| `POST thanh-vien/moi/:id/huy` | Chủ huỷ lời mời |
| `POST thanh-vien/:id/vai {vai}` | Chủ đổi quyền thành viên (không đổi Chủ, không tự đổi) → `{vai}` |
| `POST thanh-vien/:id/moi-ra` | Chủ mời ra: vai `roi` (giữ tên cho lịch sử «ai duyệt»), xoá mọi phiên, không đăng nhập lại được |
| `GET thong-bao` | dòng thời gian 14 ngày của RIÊNG Ba Mẹ đang gọi → `{ds[{id, nhom, muc, tieu, phu, luc, con, den, so, moi, day, imLang}], chuaDoc, caiDat, nhom[]}` (#1283: `imLang` luôn `false`, `caiDat.yenLang` là hằng số «tắt» cho app cũ). Dựng từ nhật ký + cảnh báo; nộp nhiệm vụ cùng Con cách nhau ≤ 60 phút gộp một dòng («Ken vừa nộp 3 nhiệm vụ»); việc chính mình làm không báo, việc Ba Mẹ khác làm thì báo. `den` = đường app để mở. `day` = có đẩy push không (nhóm tắt ⇒ false, trừ `nghiem_trong`; riêng `mat_mang` tắt thì cả nghiêm trọng cũng không đẩy); không xét giờ |
| `POST thong-bao/doc {id} \| {het: true} \| {den?}` | #1281 — đã đọc lưu theo TỪNG Ba Mẹ (bảng `tb_da_doc`): `{id}` = một dòng (id của `ds[]` hoặc `canDeY[]`) đã đọc (mục `canDeY[]` ⇒ kèm các dòng `ds[]` chưa đọc đang gom vào nó, để xử lý xong mục không hiện lại thành chưa đọc) · `{het: true}` = «Đánh dấu đã đọc hết» · `{}` (app đã phát, khi mở màn) = đọc hết · `{den}` = đọc tới mốc `den` (cũ). `id` không phải chuỗi 1–200 ký tự ⇒ 400 `thieu_ma`. Có cái mới cùng id sau lúc bấm (vd `app_moi:<máy>` thêm app) ⇒ chưa đọc lại |
| `GET/POST thong-bao/cai-dat {tat?: nhom[]}` | thiết lập riêng từng Ba Mẹ (#1283: bỏ giờ yên lặng — `yenLang` app cũ gửi bị bỏ qua, phản hồi vẫn có `yenLang` hằng số «tắt»); `nhom`: `nhiem_vu · yeu_cau · qua · thanh_tich · ba_me_khac · canh_bao · gia_dinh` |

`thong-bao*` đi trước chặn «Chỉ xem» (vai xem vẫn đánh dấu đọc / đổi cài đặt thông báo được). Push thật (Expo / APNs / FCM): chờ thiết bị.

### Đóng băng chuỗi ngày (FR-03.06) + xuất CSV báo cáo tuần (FR-06.02) — chỉ thêm

Xử lý: `server/lib/dong-bang.ts`, `xuat-csv.ts`. Test: `dong-bang.test.ts`.

| Đường | Ý |
|---|---|
| `GET con/:id/thanh-tich` | thêm `dongBang: {ngay, duocDung, daDung[]}` — chỉ đọc (đường ghi `dong-bang-chuoi` đã bỏ ở #568): `daDung[]` = ngày đã đóng băng; `ngay`/`duocDung` tính theo luật cũ, không còn nút nào dùng |
| `GET con/:id/bao-cao/csv` | `{tenTep, noiDung}` — CSV (BOM UTF-8, CRLF) của báo cáo tuần: theo ngày (giải trí / học), tổng so tuần trước, dùng nhiều nhất, điểm theo nhóm nhiệm vụ, duyệt / từ chối, ngoại lệ. Không có nội dung, ảnh, tin nhắn |

## Giám sát và lọc web theo tên miền (22/10) — chỉ thêm

Xử lý: `server/lib/web.ts`, bảng `web_nhat_ky` (thiết bị, ngày, tên miền → số lượt, giây, lần cuối). Test: `web.test.ts`. Agent: `agent-win` (`WebGuard`, `WebHistory`).
Chỉ lưu **tên miền gốc + đếm**, không URL đầy đủ, không tiêu đề trang. Luật dùng lại bảng `app_rules` (`hoc` = Cho phép, `chan` = Chặn, `giai_tri` = chặn trừ khi đang có phiên chơi bằng điểm đúng trang đó); allowlist hệ thống (classroom.google.com, zoom.us…) luôn mở.

| Đường | Ý |
|---|---|
| `POST /api/device/web/lich-su {ds:[{ngay, tenMien, soLan, giay, lanCuoi}]}` | agent gửi TỔNG theo (ngày, tên miền) mỗi ~5 phút (hôm qua + hôm nay, mỗi lần). Máy chủ lấy giá trị **lớn hơn** (`greatest`) nên gửi lại không cộng đôi; tối đa 400 dòng/lần; giữ 90 ngày. Tên miền sai bị bỏ |
| `GET /api/m/con/:id/web?ngay=7` | `{soNgay, homNay{giay,soLan,soTrang}, theoNgay[], tongGiay, top[{tenMien, giay, soLan, lanCuoi, trangThai: cho_phep\|chan\|giai_tri\|he_thong\|chua_xep, nguon}], tatCa, luat[], cheDoWeb: mo\|chi_cho_phep, heThong[], mayLoc[{id, ten, cheDo, lanCuoi}]}` — `mayLoc` là máy Windows có thể lọc web, `cheDo` giam-sat ⇒ chưa chặn thật |
| `POST /api/m/con/:id/web/trang {muc, trangThai: cho_phep\|chan\|mac_dinh, caNha?}` | đặt/bỏ luật cho một tên miền (một Con, hoặc `caNha: true` cho cả gia đình). 409 `he_thong` nếu là trang hệ thống; ghi sự kiện `doi_luat_web` |
| `POST /api/m/con/:id/cau-hinh {web_chi_cho_phep: 0\|1}` | tham số mới (mặc định 0): 1 = chỉ vào trang Cho phép (chặn `*`, cho phép danh sách) |
| `dong-bo.windows.web` | `{cheDo: mo\|chi_cho_phep, chan[], cho[]}` cho agent Windows. Agent chỉ ghi vào Chrome/Edge/Brave khi chế độ là **Chặn thật** |

## Danh sách app thật (25/10) — Ba Mẹ chặn / cho phép đúng app ĐÃ CÀI trên máy Con, kèm icon thật (`server/lib/app-may.ts`, test `app-may.test.ts`)

Thanh: *"danh sách ứng dụng load trực tiếp từ máy thực tế để phụ huynh chọn đúng app muốn chặn, không chặn chủ quan từ trên app xuống"*.

### Agent — `/api/device/*`
- `POST ung-dung` — đủ `{du: true, bam, ds: [App]}` hoặc phần đổi `{du: false, bamTruoc, bam, them: [App], bo: [khoa]}`. `bamTruoc` khác bam máy chủ
  giữ ⇒ **409 `can_gui_du`** (agent gửi đủ). 200 `{ok, bam, soApp}`. ≤ 1500 app/máy; icon > 16 KB base64 bị bỏ icon.
  App: `khoa` (duy nhất trong máy: Win32 `exe:<đường dẫn>`, Store `appx:<PackageFamilyName>`, bundle id, package), `muc` (định danh để xếp/chặn — tên exe
  chính / Name gói Store / bundle id / package; máy chủ hạ chữ thường), `ten`, `nguon` (registry | start | store | applications | user-applications | launcher),
  `nhaPhatHanh`, `teamId` (Mac), `duongDan`, `thuMuc` (Windows: thư mục cài, không gửi thư mục quá rộng), `phienBan`, `sha256` (exe Windows), `icon` (PNG base64 icon THẬT trích từ máy, 96 px, ≤ 64 KB base64), `iconBam` (SHA-256 hex của byte PNG), `theLoai` (#1394, tuỳ chọn: Mac gửi `LSApplicationCategoryType`, vd `public.app-category.education`).
  #1394: app học (định danh có sẵn trong `server/lib/luat-app.ts` — không theo tên hiển thị, không tên `.exe`; hoặc `theLoai` Giáo dục — trừ danh sách «không tự mở», vd Roblox; bỏ app Mac `nguon = user-applications`) mà nhà chưa có luật cho định danh đó hay cho app cùng tên ⇒ máy chủ tự xếp «Không tính phút» cả nhà (`tu_dong = app_hoc`), không thành «app mới» chờ Ba Mẹ xếp. Ba Mẹ bỏ ⇒ giữ dòng `loai_tru` (không tự thêm lại). Deploy đầu đặt «Làm mới» cho mọi máy một lần để app đã cài được xếp.
  #1396: Android không có thể loại Giáo dục ⇒ app cài từ CH Play (`nhaPhatHanh = com.android.vending`) được máy chủ tra thể loại trên trang CH Play theo tên gói, sau khi đã trả lời máy (cron `qua-han` tra bù); đệm chung theo gói ở `the_loai_ch_play` (30 ngày). Thể loại Giáo dục ⇒ tự xếp như trên; lỗi mạng / không thấy ⇒ bỏ qua, app chờ Ba Mẹ xếp.
  Icon theo băm: chỉ gửi `icon` khi app mới / icon đổi; gửi `iconBam` không kèm ảnh mà băm trùng ⇒ máy chủ giữ ảnh cũ. 200 có `thieuIcon: [khoa]` (băm có, ảnh chưa) ⇒ lượt sau gửi kèm ảnh.
- `dong-bo` (Win/Mac) và `nhip` (Android) trả thêm ở gốc `danhSachApp: {bam, yeuCau}` — `yeuCau` đổi (Ba Mẹ bấm Làm mới) ⇒ gửi đủ; `bam` lệch ⇒ gửi phần đổi/đủ.
- `dong-bo.windows.blockedApps: [{muc, duongDan?, thuMuc?, sha256?, nhaPhatHanh?, teamId?}]` — app Ba Mẹ đặt Chặn, kèm định danh thật của CHÍNH máy này;
  agent đóng ở mọi mode (kể cả `tu_do`) khi chế độ «chan». Android chặn theo `chinhSach.ungDung.chan` (gói lạ như `ru.*` nay có `kieu: "app"` nhờ danh sách thật).

### App Ba Mẹ — `/api/m/*`
- `GET may/:id/icon/:bam` (#560) → PNG icon của app theo `iconBam`; `ETag` = băm, `Cache-Control: private, max-age=31536000, immutable`, `If-None-Match` ⇒ 304; không có / máy nhà khác ⇒ 404.
- `GET may/:id/ung-dung?gon=1` (#560) bỏ `icon` base64 khỏi từng app (chỉ `iconBam`; ≈ 100 app < 60 KB) — app tải lười icon qua đường trên; không `gon` ⇒ như cũ kèm `icon` (app bản cũ). Mỗi app có `iconBam` (null = máy chưa trích được icon; không gọi đường icon).
- `GET may/:id/ung-dung` → `{may, capNhatLuc, yeuCauLuc, ds: [{khoa, muc, ten, nguon, nhaPhatHanh, teamId, duongDan, phienBan, icon, trangThai, nhom, theoCaNha, tamThoi?}]}`;
  `trangThai`: he_thong | cho_phep | hoc | giai_tri | chan | chua_xep (Allowlist hệ thống → luật riêng Con dùng máy → luật cả nhà).
- `POST may/:id/ung-dung/dat {khoa, trangThai: cho_phep|hoc|giai_tri|chan|bo, nhom?}` → `{muc, con, truoc}` — `muc` lấy từ danh sách của máy (app không còn ⇒ 404
  `khong_thay_app`). Máy riêng ⇒ luật riêng của Con; máy dùng chung ⇒ luật cả nhà. «Cho phép» = `loai hoc` + `nhom cho_phep` (thời gian màn hình tính Tiện ích).
  Hoàn tác: `luat` với `truoc` / `luat/xoa` khi `truoc` null.
- `POST may/:id/ung-dung/dat-nhieu {con?, ds: [{khoa, trangThai: tinh_phut|khong_tinh_phut}]}` (#1526, ≤ 300 app) → `{xong: [{khoa, trangThai, muc, con, truoc}], loi: [{khoa, message}]}` — app vừa gỡ nằm ở `loi`, app khác vẫn được xếp.
- App mới (#1526 / #1527): app trong `GET may/:id/ung-dung` có `moi: true` khi nằm trong dòng `app_moi` của `can-de-y` (cùng hàm `dsAppMoi`; `den` = `/ung-dung/<máy>?loc=moi`). App đi kèm Windows
  (`server/lib/app-kem-windows.ts`) không tính là app mới nhưng vẫn `chua_xep`. `tenHien` chỉ có khi `ten` là tên kỹ thuật của gói Store.
- `POST may/:id/ung-dung/lam-moi` → `{yeuCauLuc}`.

## S2 thiết kế chốt 05/11 — gia đình 2 quyền, chặn 2 chế độ, bỏ PIN, lần đầu, ghép máy (L4–L8, `docs/KE-HOACH-KHOP-THIET-KE-0511.md`)

Xử lý: `server/lib/quyen.ts`, `thanh-vien.ts`, `chan-co-ban.ts`, `che-do-chan.ts`, `thiet-lap.ts`, `ghep-may.ts`. Test: `s2-gia-dinh-chan.test.ts`, `thanh-vien.test.ts`, `agent-windows.test.ts`.
Lược đồ: `SCHEMA_S2` (cuối `schema.ts`). Hợp đồng cũ giữ chạy cho app / agent bản trước; chỗ đổi nghĩa ghi rõ dưới.

### Quyền (L6)

- `parents.vai`: **`ba_me`** (hiện «Như Ba Mẹ» — làm được mọi việc) · **`trong_giup`** (hiện «Chỉ trông con», #492) · `roi`. Dữ liệu cũ đã đổi: `chu`, `duyet` ⇒ `ba_me`; `xem` ⇒ `trong_giup`. Người tạo nhà: `families.chu_id` (chỉ người này xoá được cả nhà; không ai đổi quyền / mời ra người này).
- `GET toi` → `baMe {id, ten, dinhDanh, quyen, laChuNha, vai}` — `vai` là giá trị **kiểu cũ** cho app bản trước (`chu` = người tạo nhà, `duyet` = Ba Mẹ khác, `xem` = Người trông giúp).
- «Chỉ trông con» (`trong_giup`): mọi `GET`; `POST` chỉ: `con/:id/khoa`, `con/:id/cho-vay` + `vay/:id/hoan-tac` (#492: cho vay sao), `con/:id/loi-khen`, `luot/:id/duyet|tu-choi|hoan-tac`, `duyet-hang-loat`, `yeu-cau/:id/dong-y|tu-choi|mo-lai`, `phieu/:id/xac-nhan|huy|trao` (trao quà con đã đổi), `phien/:id/dung`, `thong-bao/*`, `moi/nhan`, `moi/tu-choi`, `moi/rut-lai`, `thanh-vien/roi-nha`, `dang-xuat`, `xoa-tai-khoan` (danh sách: `quyen.ts` › `trongGiupDuoc` — đường POST mới thuộc loại «xem / duyệt / khoá máy» phải thêm vào đây). Còn lại ⇒ 403 `chi_xem` — tức KHÔNG đổi luật (cấu hình, chế độ chặn, giờ, hồ sơ con, nhiệm vụ), KHÔNG mua / sửa quà, KHÔNG mời người / đổi quyền / mời ra, KHÔNG ghép / gỡ máy. Test gọi API trực tiếp: `server/lib/chi-trong-con-492.test.ts`. `GET may/:id/ma-offline` mở cho cả Người trông giúp.
- Gỡ máy (`may/:id/go`) và gỡ tại máy bằng mật khẩu: mọi **Ba Mẹ** (trước: chỉ Chủ).

### Mời người nhà (L6) — bỏ mã gõ tay

| Đường | Ý |
|---|---|
| `POST thanh-vien/moi {dinhDanh, quyen: ba_me\|trong_giup, tenGoi?}` | Ba Mẹ mời bằng SĐT / email → `{id, ma, lienKet, quyen, vai, tenGoi, dinhDanh, het, chiaSe{tieuDe, noiDung, lienKet}}`. `ma` = token 16 ký tự trong link (trả MỘT lần, lưu băm, hạn 72 giờ). Mời lại đúng SĐT / email ⇒ huỷ lời mời cũ. Lỗi: `dinh_danh_sai` · `da_trong_nha` 409 · `quyen_sai` · `qua_nhieu_loi_moi` 409 (5) · `du_thanh_vien` 409 (8). App cũ gửi `{vai: duyet\|xem}` không định danh vẫn được (lời mời chỉ qua link). Mời qua email ⇒ máy chủ gửi thư mời (ai mời, nhà nào, link mời, link tải app) qua Resend (`server/lib/mail.ts`, env `RESEND_API_KEY` + `MAIL_TU` (mặc định `AiiGrow <khong-tra-loi@aiicafe.vn>`); thiếu khoá thì không gửi, chỉ cảnh báo; «Gửi lại» gửi thư link mới). SĐT / email so theo dạng chuẩn (`server/lib/dinh-danh.ts`). Máy chủ chưa gửi SMS — app chia sẻ `chiaSe` qua Zalo / Tin nhắn / Messenger / Sao chép |
| `GET thanh-vien` | `{ds[{id, ten, quyen, tenQuyen, laChuNha, vai(cũ), dinh_danh, laToi}], loiMoi[{id, quyen, vai(cũ), tenGoi, dinhDanh, het, guiLuc}] (đang chờ, còn hạn), toi{id, quyen, vai, laChuNha}, hanGio}` |
| `POST thanh-vien/moi/:id/gui-lai` | «Gửi lại»: link MỚI (link cũ chết), hạn thêm 72 giờ — kể cả lời mời đã quá hạn; đã nhận / đã huỷ ⇒ 404 |
| `POST thanh-vien/moi/:id/huy` | huỷ |
| `POST thanh-vien/:id/quyen {quyen}` (bí danh `/vai {vai}`) | đổi quyền → `{quyen, vai}`. Lỗi `khong_doi_chu` 409 (người tạo nhà), `khong_tu_doi` 409 |
| `POST thanh-vien/:id/moi-ra` | mời ra (vai `roi`, xoá phiên). Không mời ra người tạo nhà |
| `POST thanh-vien/roi-nha` | «Rời nhà?»: người không phải người tạo nhà rời đi, giữ tài khoản — sang một nhà trống mới của mình. Người tạo nhà ⇒ 409 `chu_khong_roi` (dùng xoá tài khoản) |
| `GET moi/:ma` (không đăng nhập) | xem trước → `{tenGiaDinh, nguoiMoi, quyen, tenQuyen, tenGoi, tenCon[], het, vai(cũ), tenVai}` |
| `POST moi/dang-ky {ma, dinhDanh, otp, ten, matKhau}` (không đăng nhập) | tạo tài khoản bằng link → `{token}` |
| `POST dang-ky` / `POST dang-nhap` | trả thêm `loiMoi[]` = lời mời đang chờ gửi tới đúng SĐT / email này ⇒ app rẽ nhánh «Vào nhà cùng …» (không tạo Con) |
| `GET moi/cho-toi` | lời mời đang chờ cho SĐT / email của người đang đăng nhập → `{ds[{id, tenGiaDinh, nguoiMoi, quyen, tenQuyen, tenGoi, tenCon[], het}], chiQuaLink}`. `chiQuaLink: true` = tài khoản tạo bằng Facebook (định danh `fb:<id>`, không có SĐT / email để khớp): `ds` luôn rỗng, chỉ nhận qua link mời (`moi/nhan {ma}`; `{id}` ⇒ 403 `can_link_moi`) |
| `GET moi/nha-cu` | nhà hiện tại của người đang đăng nhập, cho bước xác nhận ở `/moi/vao` (#877) → `{soBe, soMay, soNguoiLon, laNguoiLonDuyNhat, laChu, tenBe[], tenNha}` |
| `POST moi/tu-choi {id \| ma}` | #928 «Không nhận, ở lại nhà của tôi»: lời mời `huy_luc` + `tu_choi_luc` (link không dùng lại được), nhà mời có sự kiện `tu_choi_loi_moi`; nhà mình không đổi → `{ok}`. Lỗi lời mời như `moi/nhan`; lời mời không gửi tới mình ⇒ 404 |
| `GET moi/rut-lai` | #928 lần «Mang các bé theo» / «Bỏ nhà cũ» còn rút lại được → `{rutLai: null \| {kieu: mang_theo\|bo, tenNhaCu, soBe, soMay, hetLuc, conNgay}}` |
| `POST moi/rut-lai {}` | #928 về lại nhà cũ trong 7 ngày: người lớn về nhà cũ với quyền cũ; `mang_theo` ⇒ bé, máy (token giữ nguyên), luật app (kể cả luật «cả nhà»), sổ sao, nhiệm vụ, tin nhắn, nhật ký… về nhà cũ, kể cả dòng mới của các bé sinh ở nhà mời trong 7 ngày (lib/rut-lai-nha.ts) → `{ok, kieu}`. Lỗi `khong_rut_lai_duoc` 409 (quá hạn / đã sang nhà khác / đã rút), `can_nguoi_giu_nha` 409 (mình là người lớn duy nhất mà nhà mời còn bé / máy khác), `can_ba_me_giu_nha` 409 (mình là chủ nhà, chỉ còn người trông giúp). Nhà mời không còn ai và không còn bé / máy khác ⇒ xoá. Mời ra người còn hạn rút lại = đưa họ về nhà cũ cùng các bé. Mã ghép / gói cài nhà cũ hết hạn lúc nhận không mở lại |
| `POST moi/nhan {id \| ma, huong?}` | «Vào nhà» một lệnh: `id` (lời mời gửi tới đúng định danh của mình) hoặc `ma` (token link) → `{quyen, vai, mangTheo?{soBe, soMay}}`. #877: tài khoản đã có nhà vẫn nhận được. Nhà cũ còn người lớn khác ⇒ chỉ mình rời (Con / máy ở lại; mình là người tạo nhà ⇒ `chu_id` sang Ba Mẹ còn lại, không có Ba Mẹ thì người lớn vào sớm nhất lên Ba Mẹ). Mình là người lớn duy nhất và nhà cũ có Con / máy ⇒ bắt buộc `huong`: `mang_theo` (Con + máy + mọi dữ liệu có `family_id` sang nhà mời trong một giao dịch, token máy giữ nguyên) hoặc `bo_nha_cu` (bỏ nhà cũ; còn máy đã ghép ⇒ `con_may` 409) — #928: hai hướng này giữ nhà cũ làm vỏ 7 ngày (`families.cho_xoa_den`, lời mời nhà cũ còn chờ bị huỷ), trả thêm `rutLaiDen`; quá hạn cron `don-kiem-toan` xoá hẳn; thiếu ⇒ `can_chon_nha_cu` 409, sai ⇒ `huong_sai` 400. Nhà cũ trống ⇒ xoá như trước. Lỗi: `du_thanh_vien` 409 (nhà mời đủ 8 người lớn, không đổi gì), `da_trong_gia_dinh` 409 |

### Đăng nhập Google / Facebook (05/11 — `lib/dang-nhap-mxh.ts`, cách tạo app OAuth + env: `docs/OAUTH.md`)

| Đường (không cần đăng nhập) | Ý |
|---|---|
| `GET cau-hinh-dang-nhap` | `{google: bool, facebook: bool}` — app ẩn nút nào `false` (thiếu env `GOOGLE_CLIENT_IDS` / `FACEBOOK_APP_ID` + `FACEBOOK_APP_SECRET`) |
| `POST dang-nhap/google {idToken}` | id_token Google (kiểm chữ ký JWKS, `iss`, `aud` ∈ `GOOGLE_CLIENT_IDS`, hạn, `email_verified`) → `{token, moi?, loiMoi[]}` |
| `POST dang-nhap/facebook {accessToken}` | access token Facebook (Graph `debug_token` đúng app, `/me` lấy id + email tham khảo) → `{token, moi?, loiMoi[]}` |
| `POST lien-ket/google {idToken, matKhau}` · `POST lien-ket/facebook {accessToken, matKhau}` | (đăng nhập + mật khẩu hiện tại) gắn tài khoản Google / Facebook vào CHÍNH tài khoản đang đăng nhập → `{ok, nguon}`; lỗi `chua_co_mat_khau` 409 · `sai_mat_khau` 401 · `mxh_da_gan` 409 (đã gắn tài khoản khác) · `mxh_da_gan_khac` 409 (tài khoản này đã gắn một cái cùng nguồn) · `qua_nhieu_lan` 429 (5 / Ba Mẹ + 10 / IP mỗi 15 phút) |

Danh tính = (nguồn, mã người dùng Google/Facebook) — bảng `ba_me_mxh`. Lần đầu ⇒ tạo nhà mới, Ba Mẹ là người tạo nhà, không mật khẩu
(`moi: true`). Google: định danh = email (đã xác minh); email ĐÃ có tài khoản ⇒ 409 `mxh_da_co_tai_khoan` (không tự gắn theo email — chống
chiếm trước). Facebook: định danh riêng `fb:<id>` (`GET toi` › `dinhDanh: "Facebook"`, `laFacebook: true`), email Facebook chỉ lưu tham khảo — không khớp, không
giữ chỗ, không chặn ai đăng ký email / Google đó; không có email vẫn vào được. Gắn vào tài khoản có sẵn: `lien-ket/*` khi đang đăng nhập.
`loiMoi[]` như `dang-nhap`: email khớp `loi_moi.dinh_danh` ⇒ thấy lời mời — chỉ Google (email_verified); tài khoản tạo bằng Facebook luôn `[]`
(chỉ nhận qua link mời). Lỗi: `mxh_chua_bat` 503 · `mxh_sai` 401 · `mxh_khong_email` 400 (Google) · `mxh_mang` 502 · `qua_nhieu_lan` 429 (30 lượt hỏng / IP,
10 lượt / tài khoản MXH mỗi 15 phút; `dat-mat-khau` 5 / Ba Mẹ + 10 / IP). `quen-mat-khau` cho tài khoản chưa từng có mật khẩu ⇒ 409 `chua_co_mat_khau`.
`GET toi` › `baMe.coMatKhau` (false = tài khoản Google/Facebook chưa đặt mật khẩu). Gỡ máy / xoá tài khoản khi chưa có mật khẩu ⇒ 409
`chua_co_mat_khau`. `POST dat-mat-khau {matKhauMoi, idToken | accessToken}` (đăng nhập; xác minh lại bằng đúng tài khoản Google/Facebook đã gắn)
⇒ `{ok}`; lỗi `mk_ngan` · `mxh_khong_khop` 403 · `da_co_mat_khau` 409.

### Chặn app 2 chế độ (L4)

> **15/11 (#262 / #258): ĐÃ THAY** bởi mục «App & web 15/11» cuối tệp — «Mở hết» / «Theo danh sách» (danh sách trắng, 2 nhóm Tính phút / Không tính phút),
> bỏ «Chặn», «Luôn chặn», giờ ngủ, giờ học. Các đường dưới đây vẫn trả lời cho app / agent cũ (xem bảng tương thích ở đó).

| Đường | Ý |
|---|---|
| `GET con/:id` | thêm `cheDoChan: chi_app_duoc_phep\|mo_het`; `coPin` luôn `false` |
| `POST con/:id/che-do-chan {cheDo}` | Ba Mẹ đổi chế độ → `{cheDoChan, ten}`. Lỗi `che_do_chan_sai` |
| `POST con/:id/app-cho-phep {apps: [{ma} \| {ten, tinhGio?}]}` | cho Con dùng thêm app (không bỏ app cũ). `ma` = app trong lưới ⇒ luật cho MỌI định danh (exe / bundle / gói / tên miền). `{ten}` («Thêm app khác») ⇒ khớp tên với app thật máy của Con đã báo; chưa thấy thì chờ (`app_theo_ten`) và tự khớp khi máy gửi `POST /api/device/ung-dung`. `tinhGio`: true ⇒ `giai_tri` (tính vào giờ chơi), false ⇒ `hoc`. → `{daDat[{ten, muc[]}], choKhop[ten]}` |
| `GET app-goi-y?con=` | lưới app → `{ds[{ma, ten, tinhGio, chon}]}` (`chon` = Rob chọn sẵn theo nhóm tuổi) |
| `GET luon-chan` | `{nhom[{ma: nguoi_lon\|co_bac\|bao_luc, ten, soTrang}], cheDo[{ma, ten}]}` |
| `POST luat` | không còn lưới web cấm cứng (15/11, #262): web nào cũng thêm được; `loai: chan` = bỏ khỏi danh sách |
| `POST may/:id/che-do {cheDo}` | chỉ còn `chan`; `giam-sat` ⇒ 409 `che_do_bo` |

Agent: `POST /api/device/xin-duyet {muc, ten?, lyDo?}` và `POST /api/kid/xin-duyet` (cùng thân) — Con «Xin Ba Mẹ mở …» app / web lạ ⇒ yêu cầu `cai_app` (app) / `mo_web` (web) chờ duyệt → `{id, trang_thai: "cho", daCo, loai, muc}`; đã có lời xin chờ cho đúng mục ⇒ trả lời xin đó (`daCo: true`); không còn lưới web cấm cứng (không 409 `web_cam`). `POST yeu-cau` loại `mo_web` / `cai_app`: `lyDo` không bắt buộc nữa. Không còn trần số lời xin (25/11, #671): chỉ chống bấm dồn — cùng loại + mục trong 5 giây (hoặc app / web đang chờ) ⇒ trả lời xin cũ `daCo: true`; hơn 10 lời xin trong 5 giây ⇒ 429 `bam_don`. Ba Mẹ duyệt như cũ (`yeu-cau/:id/dong-y {phanLoai, phamVi}`) — không trừ điểm.

**Trang chặn có vé (#1487 — lib/ve-trang-chan.ts).** Con xin Ba Mẹ ngay trên `/trang-chan`; vé là quyền duy nhất, gắn một máy + một bé + một tên miền, sống 60 phút.

| Đường | Ý |
|---|---|
| `POST /api/device/trang-chan/ve {trang, ly?}` (token máy) | → `{ve, hetHan}`. Bé = bé đang dùng máy (máy chủ tự biết). Vé của bé khác trên máy này bị xoá. Máy mở `/trang-chan?trang=…#ve=<vé>` (phần sau `#` không tới máy chủ, không vào Referer). 40 vé / máy / 10 phút |
| `POST /api/device/trang-chan/may {ds: [{trang, tinhTrang: mo\|chua_co\|het_sao\|gioi_han}]}` (token máy) | máy báo trang đang mở hay chặn sau khi trình duyệt nhận luật mới → `{trang: [tên miền còn vé]}`. Chưa báo `mo` ⇒ trang không có nút «Vào» |
| `POST /api/trang-chan {trang, ve, khoa, viec: xem\|xin\|vay, lyDo?}` (không token) | → `{trangThai: chua_xin\|dang_cho\|dong_y\|chua_cho\|het_sao\|da_xin_vay\|cho_vay\|dang_mo\|gioi_han, trang, gio?, lyDo?, loiNhan?, truSao?, sao?, soSao?, chuaChoVay?}`. `khoa` do trang tự sinh, vé thuộc về khoá dùng đầu tiên. `xin` ⇒ `mo_web`, `vay` ⇒ `vay_sao` 10 sao; không đúng trạng thái thì không gửi gì. Lỗi 401 `ve_sai` · `ve_het_han` · `doi_be`; 429 `qua_nhieu_lan` (60 lượt xem, 6 lượt gửi / vé / phút; 60 lượt vé sai / IP / phút) |

**Tệp .exe con tải về — bộ cài (#1482 — lib/bo-cai.ts).** `POST /api/device/xin-duyet {muc: "ZaloSetup.exe", ten?, sha256: "<64 hex>"}` — `sha256` do dịch vụ quyền cao trên máy con tự băm (không lấy của khay), không bắt buộc (agent cũ không gửi ⇒ như trước), chỉ nhận cho mục `.exe`. Kèm `kyBoi?` = tên người ký dịch vụ đã kiểm (`""` = không có chữ ký hợp lệ), chỉ nhận khi có `sha256` ⇒ `ky_boi` của lời xin và `kyBoi` trong `con/:id/danh-sach › dangXin`, app Ba Mẹ hiện «Ký bởi …» / «Không rõ nguồn gốc»; null ⇒ không hiện. `POST /api/kid/xin-duyet` và `kid/yeu-cau` bỏ qua hai trường này cho lời xin app. Cùng băm đang chờ ⇒ lời xin cũ (`daCo: true`); tệp khác cùng tên ⇒ lời xin mới, bản đang chờ chuyển `huy`. Ba Mẹ đồng ý (`dong-y` / `them-luon`) ⇒ băm ghi vào `app_rules.bo_cai` của đúng dòng luật (≤ 10 bản mỗi mục) ⇒ `dong-bo.windows.boCai: [{ten, sha256}]`; bỏ mục khỏi danh sách ⇒ băm hết hiệu lực, thêm lại mục bằng tên không làm băm cũ sống lại. Máy con chỉ mở tệp có đúng băm đó, không theo tên.

**Ba Mẹ đồng ý một lần (#1506 — lib/dong-y-mot-lan.ts, lib/tim-tep-tai.ts).** Con xin cài một app trên Windows thì chỉ phải xin một lần.
- **Bộ cài → app chính.** `POST /api/device/app-da-cai {sha256, muc, khoa, ten, kyBoi, coSan?, shaApp?, con?}` → `{them: true, muc}` hoặc `{them: false, lyDo}`. Dịch vụ trên máy gọi khi bộ cài Ba Mẹ đã đồng ý vừa cài ra một app cùng người ký. Máy chủ chỉ thêm app khi: băm đang nằm trong `boCai` của bé; người ký trùng lời xin đã đồng ý và không rỗng; app có trong danh sách app của chính máy đó; bộ cài chưa thêm app nào khác; trên máy không có app khác mang cùng tên exe ở thư mục khác (`trung_ten`); app xuất hiện sau lúc đồng ý (`co_tu_truoc`), trừ khi máy gửi `coSan: true` = đã kiểm app có từ trước đúng là app của bộ cài (cài lại app Ba Mẹ từng gỡ). `khoa` = khoá app trong danh sách app của máy. `shaApp` = tệp app không ghi tên nào để đối chiếu ⇒ chỉ cho đúng tệp đó theo băm, không thêm mục theo tên; app đó tự cập nhật ⇒ máy gọi lại với `shaApp` mới, máy chủ thay bản cũ (giữ 3 bản), Ba Mẹ không phải đồng ý lại. `con` = bé được đồng ý bộ cài (máy chung đã đổi bé), phải đang nối với máy. App vào danh sách cùng nhóm với bộ cài. `lyDo`: `chua_duyet`, `chua_thay`, `chua_chon_con`, `trung_ten`, `co_tu_truoc` (thử lại sau) · `da_dung`, `khac_nguoi_ky`, `khong_can`, `ba_me_da_bo`, `can_xac_nhan_tuoi` (thôi, con xin riêng) · `thieu`. Ba Mẹ gỡ app ⇒ băm bộ cài cũng bị gỡ.
- **«Cho cài app từ trang này».** `POST /api/m/yeu-cau/:id/dong-y` và `/them-luon` của lời xin `mo_web` nhận thêm `choCaiApp: true` (trả thêm `trangCai: id`). Không gửi ⇒ chỉ cho xem trang như trước. Mỗi lượt cho MỘT bộ cài ký số hợp lệ, hạn 7 ngày, hết khi trang bị gỡ. Sau khi trả lời, máy chủ đọc trang đó (chỉ https, không vào mạng nội bộ) để tìm địa chỉ tải nằm ở tên miền khác.
- `dong-bo.windows.trangCai = [{id, mien, url[], goc[]}]`: lượt chưa dùng. `goc` = địa chỉ tải ghi trên trang; máy tự đi theo chuyển hướng từ đó rồi đối chiếu tệp ở đích, vì địa chỉ đích có thể đổi mỗi lần tải. `dong-bo.windows.web.tai = [url]`: địa chỉ tải ngoài tên miền, mở đúng địa chỉ đó, chỉ khi trang đang mở; `https://*.cdn.example/win/App.exe` = đúng đường dẫn tệp đó trên các máy phát của cùng một nhà (chỉ khi máy chủ đã thấy từ hai máy của nhà đó; chỗ cho thuê như `cloudfront.net`, `github.io` thì mỗi tên con là một nhà nên chỉ đúng máy chủ đã thấy). Agent cũ bỏ qua hai trường này.
- `POST /api/device/xin-duyet` nhận thêm `trangCai: id` (chỉ từ dịch vụ trên máy; `/api/kid` bỏ trường này). Máy phải tự đối chiếu tệp với địa chỉ tải trước khi gửi. Hợp lệ ⇒ `trang_thai: "dong_y"`, cùng nhóm với trang, không báo Ba Mẹ «con xin». Không hợp (không ký, lượt đã dùng cho tệp khác, app giới hạn tuổi chưa được nhắc, Ba Mẹ đã gỡ đúng tệp này) ⇒ lời xin thường. Gửi lại lời xin của đúng tệp (`sha256`) đang còn hiệu lực trong `boCai` ⇒ luôn `{id, trang_thai: "dong_y", daCo: true}` của lời xin cũ, không tạo lời xin mới. Tệp mang tên exe của một app khác đang có trên máy ⇒ mục ghi là `tep-<16 hex>.exe`, để đồng ý tệp này không mở app kia.
- **Tên trên thẻ xin.** Lời xin kèm `sha256` ⇒ `ten_app` là tên app đã bỏ «Setup», số bản, «x64»…; không còn chữ nào có nghĩa ⇒ «Bộ cài của <người ký>». Lời xin trong `cho-duyet` có thêm `nen_tang`, `cai_app_duoc`; trong `danh-sach.dangXin` là `nenTang`, `caiAppDuoc`; `yeu-cau/bo-qua` có `caiAppDuoc`. `cai_app_duoc` = máy gửi lời xin là Windows có agent từ 0.2.69 ⇒ app Ba Mẹ mới hiện «Cho cài app từ trang này».
- **App ở thư mục khác.** Máy nhận một thư mục là của app Ba Mẹ đã cho khi đúng người ký, hoặc khi thư mục đó có sẵn lúc Ba Mẹ cho (app không ký). Thư mục khác mang cùng tên tệp ⇒ con xin riêng đúng tệp (`xin-duyet` kèm `sha256`), máy chủ đặt tên riêng cho lời xin, không đổi app đã cho.
- `dong-bo.windows.appDaCho = ["x.exe"]`: mọi app «Tính phút» đã cho, chỉ gửi khi `playChoices` (tối đa 40 mục) không chứa hết. Agent cũ bỏ qua trường này; máy chủ cũ không gửi ⇒ agent dùng `playChoices`.
- `POST /api/device/su-kien` loại `app_chua_mo`, `chiTiet: {app}`: app Ba Mẹ đã cho mà máy không xác nhận được chữ ký (tự ký, hết hạn, tệp bị sửa; hoặc kiểm lỗi quá 5 phút). Máy không mở cả thư mục của app; con xin riêng theo tệp (`xin-duyet` kèm `sha256`). Cảnh báo `may_app_chua_mo` mức `chu_y`, một lần mỗi app; nhiều app cùng máy gộp vào một cảnh báo chưa đọc trong 24 giờ (`chi_tiet.ds`). Máy chủ cũ bỏ qua loại này.

**Tệp HTML trên máy (#1017 / #1018 — lib/tep-may.ts).** `POST /api/device/xin-duyet` (và `/api/con/xin-duyet`) `{kieu: "tep", muc: "file:///C:/Users/Bao%20Anh/Downloads/gemini-code-1.html", ten, sha256: "<64 hex>", lyDo?}` ⇒ lời xin `mo_tep` (`requests.gia_tri` = URL, `ten_app` = tên tệp lấy từ khúc cuối đường dẫn, `sha256`) → `{id, trang_thai: "cho", daCo, loai: "mo_tep", muc, ten}`. Chỉ nhận `file:///…` đuôi `.html` / `.htm`, ≤ 500 ký tự, không `..`, không `?` / `#`, băm 64 hex — sai ⇒ 400 `tep_sai`. Cùng URL + cùng băm đang chờ ⇒ lời xin cũ (`daCo: true`); tệp đổi nội dung (băm khác) ⇒ lời xin mới, bản cũ đang chờ của cùng tệp chuyển `huy`. `kieu: "web"` (hoặc không `kieu`) mà `muc` bắt đầu `file:` ⇒ 400 `la_tep` «Đây là tệp trên máy. Con chọn «Tệp trên máy» để xin Ba Mẹ nhé».
Ba Mẹ: `yeu-cau/:id/dong-y {}` = «Cho mở tệp này» ⇒ bảng `tep_cho_phep(child_id, url, sha256, ten, request_id, tao_luc)` (mỗi Con + URL một dòng; duyệt băm mới thay băm cũ) → `{tep: {url, ten}, muc}` · `yeu-cau/:id/bo-qua` = «Không cho» (Hoàn tác 60 giây như lời xin web) · `GET /api/m/con/:id/tep` → `{ds: [{url, ten, duong, sha256, luc}]}` · `POST /api/m/con/:id/tep/go {url} | {yeuCau}` → `{go}` (theo `yeuCau` = «Hoàn tác» ngay sau khi cho: lời xin về `bo_qua`) · `GET con/:id/danh-sach` thêm `tep` (cùng dạng) và lời xin tệp trong `dangXin` (`kieu: "tep"`).
Máy Con: `dong-bo › windows.web.tep = [{url, sha256}]` (≤ 100, chỉ của bé đang dùng máy; không có tệp ⇒ không có trường) — chung cho Windows và Mac. Máy chỉ thêm đúng `url` vào `URLAllowlist` khi tệp còn ở đó VÀ băm hiện tại khớp. `GET /api/device/yeu-cau/:id` với lời xin tệp: `loai: "mo_tep"`, `tenTep`, `ketQua` (`da_them` = Ba Mẹ đã cho mở · `chua_them` · `cho` · `het_han` · `huy`), `nhom: null`.

Policy (`POST /api/device/dong-bo`): thêm `cheDoChan`, `webLuonChan[]` (**luôn `[]`** từ 15/11 — lưới web cấm cứng đã bỏ, giữ trường cho agent cũ); `webChiChoPhep` = (Con có chế độ rõ ⇒ `cheDoChan === chi_app_duoc_phep`; Con cũ `che_do_chan` null ⇒ tham số `web_chi_cho_phep` như trước).
`windows` (Windows + Mac): `cheDo` **luôn `chan`** (trừ máy đang có lệnh gỡ ⇒ `giam-sat`); Con «Mở hết» ⇒ `mode: tu_do` không `grantEndsAt` (khoá ngay / giờ ngủ vẫn `khoa`), `web.cheDo: mo`, trang Giải trí mở; `web.chan` chỉ chứa trang Ba Mẹ chặn (không còn lưới cứng); `blockedApps` vẫn áp.
Chính sách chung (`chinh-sach.ts`, Android / iOS / DNS): `ungDung.cheDoChan`, `ungDung.webLuonChan` (luôn `[]`), `ungDung.chuaXep: chan\|cho_phep` (Mở hết ⇒ `cho_phep`).

### Bỏ PIN hồ sơ Con (L5) — **ĐÃ ĐẢO 06/11 (L13, mục «S3» cuối tệp): PIN theo bé quay lại**

`POST con` / `con/:id/sua`: `pin` bỏ qua (không lưu, không lỗi). Agent: `POST /api/device/chon-con {con}` (bí danh `pin`, `pin` bỏ qua) → `{phienCon}`. Máy riêng của Con chỉ chọn được chính Con đó.

### Thiết lập lần đầu (L7)

`POST thiet-lap {con: {id?, ten, namSinh?, avatar?}, gioChoi?: {ngayThuong, cuoiTuan}, ngu?: {tu: "HH:MM", den: "HH:MM"}, cheDoChan?, apps?: [...], web?: [{muc, tinhGio?} | "ten.com"]}` — một lệnh cho màn tên Con + Giờ chơi + Chọn app + Chọn web. Gửi lại với `con.id` ⇒ sửa, không tạo Con thứ hai. → `{conId, ten, cheDoChan, gioChoi{ngayThuong, cuoiTuan}, ngu{tu, den}, soApp, soWeb, app{daDat, choKhop}}`.
**Web (thiết kế chốt 14/11, them-3xbscpzm / them-ubomxl31):** mỗi tên miền (dán cả link cũng được — máy chủ rút tên miền, bỏ `www.`) ⇒ luật `app_rules` của Con với `ten = muc`: `tinhGio` false/bỏ trống ⇒ `hoc` (xanh «Vào thoải mái», không trừ giờ chơi), true ⇒ `giai_tri` (vàng «Tính giờ»). Trang hệ thống luôn mở bỏ qua; không còn nhóm luôn chặn (không 409 `web_cam`); không phải tên miền ⇒ 400 `ten_mien_sai` (kiểm trước khi tạo Con). `soApp` không đếm luật web (`ten = muc`) — đếm ở `soWeb`. `GET con/:id/thiet-lap` → cùng tóm tắt (màn «Đã ghép máy» / «Xong rồi»).
**Quỹ giờ chơi** lưu ở `children.cau_hinh`: `quy_ngay_thuong`, `quy_cuoi_tuan` (phút / ngày, 0–480 ở thiết lập; tham số mục 10 — S1 tính quỹ, xem mục «Thiết kế chốt 05/11 — sao, quỹ giờ chơi»). `ghep-may.ts` chép nguyên `cau_hinh`. Giờ ngủ ghi `children.lich.ngu`.
Lỗi: `phut_sai`, `gio_sai`, `che_do_chan_sai`, `app_sai`, `ten_mien_sai`. Nhánh «Tôi được mời vào nhà» không gọi đường này (xem `moi/cho-toi`, `moi/nhan`).

### Con thứ 2+: «Giống <con trước>» (#420)

| Đường | Ý |
|---|---|
| `GET con/:id/chep-tu` | nguồn chép cho Con `:id` → `{thu, ds: [{id, ten, avatar, cheDo, soApp, soWeb, tinhPhut: [tên…≤3, không trùng], soViec (việc riêng sẽ chép), nhomViec: [hoc_tap…], saoKhoiDau, gioiHanNgayThuong, gioiHanCuoiTuan, phutMoiLuot}]}` — mọi Con khác trong nhà (tạo trước đứng trước); `thu` = Con `:id` là con thứ mấy |
| `POST con/:id/chep-tu {tu}` | chép luật của Con `tu` (cùng nhà, khác `:id`) sang Con `:id` trong MỘT giao dịch, THAY luật cũ của Con đích: chế độ App & web, luật app / web lâu dài (giữ nhóm Tính phút / Không tính phút), app theo tên chờ khớp, cấu hình (giới hạn chơi, tham số — trừ khoá máy), khung giờ, việc riêng đang bật (chép thành việc mới; việc riêng cũ của Con đích: chưa nộp ⇒ xoá, đã nộp ⇒ tắt), sao khởi đầu (chỉ khi Con đích chưa được tặng). → tóm tắt như `GET con/:id/thiet-lap` + `{tu, soViec, soViecChep, daTangSao}`. Lỗi: `thieu_con`, `cung_con` (400), Con khác nhà 404, người trông giúp 403 |

App: màn `thiet-lap/giong` (bàn them-s84hkh82 / them-5t1kazz5) mở từ «Thiết lập tiếp cho …» (màn Xong rồi) và sau «Thêm con»; «Giống X» ⇒ chép rồi thẳng Ghép máy, «Thiết lập riêng» ⇒ luồng cũ. Xử lý: `server/lib/chep-thiet-lap.ts`, test `chep-thiet-lap.test.ts`.

### Ghép máy (L8)

| Đường | Ý |
|---|---|
| `POST ghep-may {con?, giongMay?, nen?}` | một lần «Ghép máy» → `{ma, maHien: "482 017", het, hanPhut: 10, conGiay, lienKet, qr, tokenGoi, hetGoi, con, giongMay, chiaSe{tieuDe, noiDung, lienKet}}`. `nen` bỏ trống (mặc định) = không gắn loại máy. `lienKet` = `<gốc>/tai?g=<tokenGoi>&ma=<ma>`: trang tải tự nhận loại máy, trao `g` cho bộ cài ⇒ bộ cài gọi `POST /api/device/ghep-goi {token: g, nen, tenMay}` là tự ghép (hạn `goi_cai_gio`, mặc định 48 giờ); mã 6 số là dự phòng (`POST /api/device/ghep {ma, nen, tenMay}`). Máy ghép bằng đường nào thì đường kia hết dùng. `giongMay` = id máy trong nhà ⇒ «Cài giống máy trước»: lúc ghép chép chế độ chặn, giờ ngủ + khung giờ, cấu hình (quỹ phút…), luật app/web lâu dài, app chờ khớp tên của Con dùng máy đó sang Con của máy mới (cùng Con thì không cần chép; luật riêng sẵn có của Con đích giữ) |
| `GET ghep-may/:ma` | màn «Đang chờ máy của con» → `{daGhep, hetHan, conGiay, con, may{id, ten, nen}\|null}` |
| `POST ma-ghep {con?, nen?}` | đường cũ: `{ma, hanPhut: 10}`; `nen` trống ⇒ không gắn loại máy |

Máy Windows / Mac mới ghép ⇒ `che_do = chan` ngay (kể cả máy dùng chung).

## Thiết kế chốt 05/11 — sao, quỹ giờ chơi, ngoại lệ, nhiệm vụ theo bộ, quà trao tay (S1, chỉ thêm)

> **15/11 (#263–#266): phần quỹ giờ chơi / đổi sao / cho thêm giờ / ngoại lệ dưới đây ĐÃ THAY** bởi mục «Sổ sao 15/11» cuối tệp (1 sao = 1 phút, vay sao, số dư âm). Đường cũ còn trả lời để app / agent cũ không vỡ — xem bảng tương thích ở đó.

Xử lý: `server/lib/quy-gio.ts` (quỹ + đổi sao + cài đặt giờ chơi), `bo-nhiem-vu.ts`, `api-sao.ts` (router các đường mới — api-m / api-con /
api-may gọi trước đường cũ), sửa `phien.ts`, `yeu-cau.ts`, `nhiem-vu.ts`, `phan-thuong.ts`, `agent-windows.ts`. Test: `sao-gio-choi.test.ts`.
Luật: `docs/KE-HOACH-KHOP-THIET-KE-0511.md` L1 L2 L3 L9 L10 — thiết kế thắng BRD / CHOT-BRD khi khác.

**Sao (L1).** Sao = điểm cũ (cột `diem`, bảng `points` giữ tên; 1 điểm = 1 sao). Trả thêm `sao` song song `soDu` / `diem` (một bản rồi bỏ):
`tomTatVi` (+`sao`, `saoChoDuyet` — có trong `GET con/:id`, `con/:id/vi`, `gia-dinh` › `con[]`, `kid/toi`), `kid/nha` (`sao`),
`hoc-vien/tong-quan` (`sao`, `saoChoDuyet`, mỗi việc `sao`), `cua-hang` (`sao`, mỗi quà `sao`), `cho-duyet` › `nhiemVu[].sao`,
`luot/:id/duyet` (`sao`, `soSao`). Lý do điểm mới `points.loai = doi_gio` (đổi sao lấy giờ / «trừ sao» khi Ba Mẹ duyệt thêm giờ).

**Quỹ giờ chơi (L2).** Mỗi ngày Con có QUỸ phút chơi; MỌI app/web Giải trí Ba Mẹ cho phép dùng chung quỹ; app Học («Từ điển») không tính.
Phút đã dùng = tổng các máy, mỗi máy lấy lớn hơn của (phút phiên chơi cũ) và (usage app `giai_tri` + giây `web_nhat_ky` của tên miền Giải trí).
Quỹ hôm nay = quỹ ngày (`quy_ngay_thuong` 60 · `quy_cuoi_tuan` 90) + phút cộng thêm hôm nay (`grants.nguon`: `xin` Ba Mẹ duyệt lời xin ·
`doi_sao` Con đổi sao · `ba_me` Ba Mẹ bấm «Cho thêm giờ» · `qua` Ba Mẹ trao quà phút). Giờ ngủ (`lich.ngu`) + **giờ học** (mới:
`lich.hoc = {tu, den, thu: [0..6]}` — chỉ app Học) khoá giải trí. **Bỏ**: giá điểm/phút theo nhóm (`giaPhanNghin` luôn 0, phiên không trừ sao),
trần ngày/tuần (`tran_ngay`, `tran_tuan` không còn chặn), khung giờ chơi (`lich.ngayThuong/cuoiTuan` không còn chặn — giữ để app cũ đọc),
nghỉ giữa hai phiên (Con tự dừng không bị bắt nghỉ). Phiên (`phien/*`) vẫn chạy cho agent / khay cũ: tối đa = quỹ còn (tới giờ ngủ / giờ học),
phiên tự dài ra khi quỹ tăng giữa chừng, hết quỹ ⇒ `lyDoKet: het_thoi_gian`; `phien/xet` lý do mới `het_gio`, `gio_hoc`.

Tham số mới (cau-hinh, kẹp min–max; Ba Mẹ đặt cho từng Con qua `con/:id/gio-choi` hoặc `con/:id/cau-hinh`):
`quy_ngay_thuong` 60 (0–600) · `quy_cuoi_tuan` 90 (0–720) · `phut_10_sao` 10 (1–60: 10 sao đổi được X phút) · `doi_sao_bat` 1 (0/1) ·
`doi_sao_toi_da_ngay` 30 (0–480 phút) · `cho_xin_them_gio` 1 (0/1) · `ngoai_le_toi_da_phut` 60 (5–240).

Đối tượng `quy` (trả ở nhiều đường): `{ngay, cuoiTuan, quyNgayPhut, themPhut, doiSaoPhut, daDung, conPhut, tongPhut, dangNgu, dangHoc, khoa,
gioNgu: {tu, den}, gioHoc: {tu, den, thu[]} | null, phutToiNgu, phutToiHoc | null, tyLe: {sao: 10, phut}, doiSao: {bat, toiDaNgay, conDoiDuoc},
choXinThem}`. «Hôm nay: còn 18 phút (42/60)» = `conPhut` (`daDung` / `tongPhut`).

**Hết giờ / ngoại lệ (L3).** Hết quỹ: Con «Dùng sao» (`doi-sao`) hoặc «Xin Ba Mẹ thêm giờ» (`yeu-cau {loai: them_gio, phut, lyDo?}` — lời nhắn
không bắt buộc; Ba Mẹ tắt `cho_xin_them_gio` ⇒ 409 `khong_cho_xin`). Ba Mẹ cho ⇒ phút cộng vào QUỸ hôm nay (mọi máy) — **không còn cửa sổ mở tự do**
(`cua_so_den`) cho thêm giờ. Giờ ngủ / Ba Mẹ khoá / giờ học: `them_gio` và `doi-sao` ⇒ 409 (`chi_ngoai_le` / `khong_them_gio`); Con chỉ xin
`yeu-cau {loai: ngoai_le, phamVi: ca_may | app, giaTri?: <app khi phamVi app>, phut ≤ ngoai_le_toi_da_phut, lyDo?}` (`ngoai_gio` của app cũ vượt tối đa ⇒ kẹp, không lỗi; ngoại lệ gửi được cả khi chỉ hết giờ — «Không trừ giờ chơi») («Không trừ giờ chơi, không trừ sao»).
Ba Mẹ đồng ý (`yeu-cau/:id/dong-y {phut?}`) ⇒ `grants.nguon = ngoai_le` tới hạn: **cả máy** = cửa sổ cho nhóm máy của lời xin (máy tính /
iPhone / Android — `hanMoCuaMay`, như mở khẩn cấp) và **thắng giờ ngủ / khoá** trên agent; Ba Mẹ đang «Khoá ngay» thì gỡ khoá tạm tới hạn (như cũ);
**một app** = chỉ app đó + app hệ thống (cả lúc ngủ / khoá). Ngoại lệ không cộng vào quỹ. `requests.pham_vi` của ngoại lệ = `ca_may` | `app`.
`dong-y` trả thêm `grantId` (Hoàn tác thêm giờ). `yeu-cau/:id` (Ba Mẹ) trả thêm `sao`, `phutDoiDuoc` («Con có 30 sao, tự đổi được 30 phút»).
«Trừ sao» khi duyệt thêm giờ (`truDiem: true`) tính theo tỷ lệ sao (`phut_10_sao`), không còn theo `gia_khac`.

### App Ba Mẹ — `/api/m/*`

| Đường | Ý |
|---|---|
| `GET con/:id/gio-choi` | «Giờ chơi của <Con>» (bm2-gio) ⇒ `{gioiHanNgayThuong, gioiHanCuoiTuan, phutMoiLuot, phut10Sao, doiSaoBat, doiSaoToiDaNgay, choXinThemGio, ngoaiLeToiDaPhut, gioNgu, gioHoc, homNay: quy}` |
| `POST con/:id/gio-choi {gioiHanNgayThuong?, gioiHanCuoiTuan?, phutMoiLuot?, phut10Sao?, doiSaoBat?, doiSaoToiDaNgay?, choXinThemGio?, ngoaiLeToiDaPhut?, gioNgu?: {tu, den}, gioHoc?: {tu, den, thu[]} \| null}` | chỉ khoá gửi lên; số kẹp min–max; giờ sai ⇒ 400 `gio_sai`; ghi nhật ký `doi_gio_choi` ⇒ như GET |
| `GET con/:id/quy` | `{quy, sao, ngoaiLe: [{id, den, muc \| null, nhom}]}` — thẻ «Bảo Anh còn chơi 18 phút trong 60 phút hôm nay» |
| `POST con/:id/them-gio {phut: 5–240}` | Ba Mẹ «Cho thêm giờ» (15 / 30 / 60) — chỉ hôm nay ⇒ `{id, phut, quy}`; nhật ký `them_gio` (khay Con nhận tin «Ba Mẹ cho thêm giờ») |
| `POST them-gio/:id/hoan-tac` | «Hoàn tác» trong 60 giây, đúng người cho (cả grant duyệt lời xin — lời xin về «chờ»). Quá hạn ⇒ 409 `het_hoan_tac` |
| `GET nhiem-vu/bo` | bộ nhiệm vụ (Tự lập, Phụ việc nhà, Học tập, Khoẻ mạnh) ⇒ `{ds: [{ma, ten, tuoi, soViec, saoToiDaNgay, viec: [{ten, moTa, sao, bangChung, tuCham, lapLai, hinh, nhan, toiDaNgay}]}]}` |
| `POST nhiem-vu/bo {bo, con?, chon?: [tên việc giữ tick]}` | «Giao N việc cho <Con>» ⇒ `{taoMoi, ids}`; việc trùng tên đã có / việc AiiRob tự chấm đã có thì bỏ qua. 400 `bo_sai` |
| `GET nhiem-vu/kho` | kho việc màn «Một ngày của <Con>» (Bàn bm-thiet-lap-con 10/12 — #1165): Học 20 · Vận động 18 · Giúp Ba Mẹ 20 chia chủ đề · Khác 15, cộng 100 việc Giúp Ba Mẹ «Xem thêm» (`xemThem: true`, 10 chủ đề ở `chuDe`, mã cũ `giup_x_y`) ⇒ `{chuDe: [{ten, e}], ds: [{ma, muc: hoc\|van_dong\|giup\|khac, chuDe, e, ten, sao, hinh, lon, xemThem}]}` (`hinh` = mã hình trong kho hình dùng chung, vd `dan_piano`; `lon` = việc cho bé 12+; thứ tự = thứ tự hiện). Kho viết sẵn ở `server/lib/kho-viec.ts` |
| `POST nhiem-vu/kho {con, chon: [ma]}` | giao các việc Ba Mẹ chạm ＋ cho Con ⇒ `{taoMoi, ids}`: hằng ngày, 1 lượt/ngày, hình = `hinh` của việc; đọc/kể/hát nộp ghi âm, vận động và mục Khác bấm «Xong», việc khác nộp ảnh, AiiRob tự chấm (giao cả nhà, chỉ một việc). Tên > 60 ký tự rút gọn (bỏ ví dụ trong ngoặc), tên đủ ghi ở mô tả. Việc trùng tên đã có bỏ qua. 400 `thieu_viec`, `viec_sai` |
| `POST nhiem-vu {…, hinh?, lap_lai?, gio_nhac?, giao_cho?: id \| id[]}` | «Thêm việc riêng»: `giao_cho` mảng ⇒ một việc mỗi Con ⇒ `{id, ids}`. `lap_lai`: `mot_lan \| hang_ngay \| ngay_thuong \| cuoi_tuan \| thu:1,3,5` (0 = CN; sai ⇒ 400 `lap_lai_sai`) · `gio_nhac` «HH:MM» (sai ⇒ `gio_nhac_sai`) · `hinh` mã hình ≤ 40 ký tự · `bang_chung`: `anh \| ghi_am \| xong` (bấm «Xong») `\| viet` (= `van_ban`) `\| tu_cham` (= `tu_dong`, AiiRob); `video` (#1159, chưa nhận video) lưu thành `anh` · `bang_chung_ds` (#1152, mảng — Ba Mẹ tick nhiều cách `anh \| ghi_am \| van_ban \| xong`, bí danh như trên; bỏ giá trị lạ / trùng; `tu_dong` không đi chung cách khác; rỗng / thiếu ⇒ dùng `bang_chung`): lưu `bang_chung` = cách đầu theo thứ tự chuẩn anh, ghi_am, van_ban, xong (khay / agent / webhook AiiRob đọc như cũ), cột `bang_chung_ds` = mảng khi từ hai cách (một cách ⇒ null). Gửi cả hai ⇒ `bang_chung_ds` thắng. `POST nhiem-vu/:id` chỉ gửi `bang_chung` (app / khay cũ) ⇒ thay cả danh sách · `tu_duyet` = «Tự cộng sao». Cũng nhận ở `POST nhiem-vu/:id` |
| `POST luot/:id/lam-lai {lyDo?, loiNhan?}` | «Nhờ làm lại» ⇒ `{trangThai: "lam_lai"}`; Con chưa nhận sao, phải nộp bằng chứng MỚI rồi Ba Mẹ duyệt tiếp. Nhật ký `lam_lai_nhiem_vu` |
| `GET luot/:id/bang-chung` | `{ds: [{id, mime, loai: anh \| ghi_am, base64, chupLuc}]}` theo đúng thứ tự Con gửi (#1158: ảnh trước → sau) (đường cũ `luot/:id/anh` vẫn trả mọi tệp) |
| `POST duyet-hang-loat {ids[], loiKhen?}` | «Duyệt cả 2 · +20 sao» ⇒ `{daDuyet, sao}` (cùng lời khen cho mọi lượt) |
| `GET nhiem-vu` | mọi việc của nhà; mỗi việc có `bang_chung_ds` đã chuẩn hoá (#1152 — luôn là mảng: việc cũ = `[bang_chung]`, `video` ⇒ `anh`) |
| `GET cho-duyet` | `nhiemVu[]` thêm `sao, bang_chung, hinh, so_ghi_am` |
| `POST phieu/:id/trao` | Ba Mẹ «Đã trao, báo cho con» (= `phieu/:id/xac-nhan`) ⇒ `{ok, trangThai: "da_trao", phut?}` — quà «Thêm N phút chơi» cộng N phút vào quỹ hôm nay |
| `POST qua {ten, loai: qua \| dac_quyen \| tiet_kiem \| phut, diem, phut? (loai phut, 5–240)}` | `loai: voucher` ⇒ 400 `voucher_ngung`. Mẫu `qua/mau` mới: Thêm 30 phút chơi (30), Đi ăn kem (50), Xem phim cả nhà (40), Đồ chơi nhỏ (100) |
| `GET quy` | **410 `da_bo`** — quỹ phiếu AiiCafe ngừng (05/11). Voucher cũ còn hạn vẫn quét ở quầy (`/api/quay`), Admin vẫn đối soát |

### Màn Con — `/api/kid/*` và khay `/api/device/hoc-vien/*` (cùng đường)

| Đường | Ý |
|---|---|
| `GET quy` | `{quy, sao, phutDoiDuoc, ngoaiLe[], yeuCauCho: [{id, loai, phut, gia_tri, pham_vi, ly_do, created_at}]}` (lời xin thêm giờ / ngoại lệ đang chờ) |
| `POST doi-sao {phut}` | «Đổi 10 sao lấy 10 phút» ⇒ `{id, phut, sao, soDu, conPhut}`. Lỗi 409: `khong_du_sao` («còn thiếu X sao») · `vuot_toi_da_doi` · `khong_cho_doi` (Ba Mẹ tắt) · `khong_them_gio` (giờ ngủ / khoá / giờ học) |
| `GET nhiem-vu?tuCham=1` | như `nhiem-vu` + việc AiiRob tự chấm (`tu_cham: true` — nút «Mở Học với AiiRob»). Mỗi việc thêm `sao, lam_lai, ly_do, loi_nhan, tu_cham, hinh, lap_lai, gio_nhac, bang_chung_ds` (#1152: các cách Con được nộp, luôn là mảng; máy chủ cũ không gửi ⇒ app coi `[bang_chung]`); việc ngoài ngày lặp lại (vd «Tự xếp cặp» T2–T6) không hiện. `lam_lai` hiện `trang_thai_con: can_bo_sung` (khay cũ hiểu) + `lam_lai: true` |
| `POST luot/:id/nop {anh?, ghiChu?, ghiAm?: {mime: audio/*, base64}}` | mỗi ảnh có thể kèm `nguon: chup \| thu_vien` (#1460: Con chụp hay chọn từ thư viện — lưu ở `evidence.nguon`, thiếu / lạ ⇒ null) · ghi âm ≤ 2 MB (`ghi_am_sai`, `ghi_am_qua_lon` 413); việc `ghi_am` thiếu ghi âm ⇒ `thieu_ghi_am` CHỈ khi app gửi `ghiAmDuoc: true` (khay Windows/Mac chưa ghi âm được ⇒ nộp không kèm vẫn được, Ba Mẹ duyệt); việc `xong` không cần bằng chứng; nộp từ `lam_lai` phải kèm bằng chứng mới. #1152 `cach?: anh \| ghi_am \| van_ban \| xong` (bí danh `viet`, `ghi`, `video` = anh): cách không nằm trong `bang_chung_ds`, hoặc kèm ảnh / ghi âm mà Ba Mẹ không cho cách đó ⇒ 409 `cach_khong_duoc`; rồi chỉ kiểm bằng chứng của cách đã chọn. Không gửi `cach` (khay, app cũ) ⇒ nhận khi đủ bằng chứng cho MỘT cách bất kỳ (việc một cách: như trước; thiếu ⇒ lỗi theo cách đầu). Ghi âm ở việc nhiều cách cần bản ghi thật, trừ khi không gửi `cach` và cách đầu là ghi âm (khay chỉ thấy `bang_chung`). Việc cũ loại `video` (#1159) phải có ảnh |
| `GET cua-hang` · `POST doi/:quaId` | ẩn / chặn phiếu AiiCafe (`voucher_ngung` 409). Quà thêm `sao`, `choTraoTu` (lúc đổi, đang chờ Ba Mẹ trao) |
| `GET vi-qua` | thêm `daTrao[]` («Quà của con» đã trao) |
| `hoc-vien/tong-quan` | thêm `sao, saoChoDuyet, quy {conPhut, daDung, tongPhut, quyNgayPhut, themPhut, dangNgu, dangHoc, khoa, gioNgu, gioHoc, tyLe, doiSao, choXinThem}`; việc thêm `sao, hinh, lapLai, gioNhac, lamLai, loiNhan` |
| `hoc-vien/vi-qua` (chỉ khay) | `{daTrao[{id, ten, loai, diem, xu_ly_luc}], voucher[], phieu[]}` — «Quà của con» trên khay Windows (W1). `tong-quan` › `nhiemVu[]` thêm `bo` (mã bộ: tu_lap…) |
| `hoc-vien/tin` | loại mới `lam_lai_nhiem_vu` («Ba Mẹ nhờ con làm lại»), `them_gio` («Ba Mẹ cho thêm giờ»); `xac_nhan_qua` = «Ba Mẹ đã trao quà!» (+N phút; #947 lần «Phát quà» thêm `sao: {gia, truoc, sau, ung}` = sao khả dụng trước / sau lúc phát, `huy: true` khi Ba Mẹ đã huỷ phiếu đó); chữ «điểm» ⇒ «sao» |

Quyền (L6 của S2): **Người trông giúp** gọi được `luot/:id/lam-lai`, `con/:id/them-gio`, `them-gio/:id/hoan-tac`, `phieu/:id/trao` (xem / duyệt / trao); `con/:id/gio-choi` (POST), `nhiem-vu/bo` (POST), `qua` (POST) là đổi cài đặt ⇒ chỉ Ba Mẹ (`lib/quyen.ts` › `trongGiupDuoc`).

### Agent — Policy (`dong-bo`, `nhip`)

- Policy gốc thêm `quy: {ngayPhut, themPhut, daDung, conPhut, dangNgu, dangHoc, phutToiNgu, phutToiHoc, tyLe} | null` (null = máy dùng chung chưa
  chọn Con), `ngoaiLe: [{id, den, muc | null, nhom}]`, `lich.hoc`. `luat[].giaPhanNghin` của mục Giải trí = 0. Chính sách chung (`nhip` › `chinhSach`)
  thêm `quy`, `gioHoc`, `ngoaiLeMo` (Android / iOS đọc thay `phienDiem`).
- `dong-bo.windows` (Windows + Mac): **còn quỹ, không ngủ / khoá / giờ học / giờ máy sai ⇒ MỌI app Giải trí vào `allowedApps`** (không cần phiên),
  trang Giải trí mở trong trình duyệt; hết quỹ ⇒ rời danh sách. Trường mới: `quyConPhut` (0 khi không được chơi), `quyTongPhut`, `quyDaDung`,
  `appTinhGio[]` (app đang được thả nhờ quỹ — agent mới đếm lùi `quyConPhut` khi chúng ở tiền cảnh, cả lúc mất mạng; «Mở hết» mà hết quỹ ⇒ vẫn gửi app Giải trí với `quyConPhut` 0 để agent đóng chúng trong mode `tu_do` — 06/11), `gioNgu`, `gioHoc`, `dangGioHoc`,
  `ngoaiLe: [{den, app | null}]`. Ngoại lệ cả máy ⇒ `mode: tu_do` + `grantEndsAt` (thắng giờ ngủ / khoá); ngoại lệ một app ⇒ `locked: false`, `mode: hoc`,
  `allowedApps` = app hệ thống + app đó. `khoaKhiHetNgoaiLe: "khoa" | "ngu"` khi ngoại lệ mở lúc máy đang bị khoá (Ba Mẹ khoá / giờ ngủ) ⇒ agent
  tự khoá lại đúng lý do khi MỌI ngoại lệ hết hạn (cả lúc mất mạng — agent-win `QuyTaiCho`). `nextCheckSec` ≤ 60 khi quỹ còn ≤ 10 phút. `playOfflineMinutes` = min(quỹ còn, tới giờ ngủ / giờ học).
- **Agent cũ** (không đọc `quyConPhut`): vẫn chạy — app Giải trí vào/ra `allowedApps` theo quỹ ở mỗi lần đồng bộ (trễ ≤ 1–2 phút); mất mạng thì
  agent cũ không tự đếm quỹ (giữ danh sách cuối tới khi có mạng). Khay cũ «Chơi bằng điểm» vẫn mở phiên (giá 0, giới hạn theo quỹ).

## S3 thiết kế chốt 06/11 — PIN theo bé, quà bảng giá, mã mở máy, chuông (L13 L14 L19, `docs/KE-HOACH-KHOP-THIET-KE-0611.md`)

Xử lý: `server/lib/pin-be.ts` (PIN, máy dùng chung, Ba Mẹ dùng máy), `qua-bang-gia.ts` (quà mặc định, thư viện, xoá hoàn sao), `can-de-y.ts`
(mất mạng + chuông), `api-s3.ts` (router — api-m / api-con / api-may gọi TRƯỚC đường cũ), sửa `phan-thuong.ts` (voucher trao tay, «Áp cho»),
`ma-offline.ts` (mã mang số phút), `api-may.ts` (bé đang đăng nhập, Ba Mẹ dùng máy). Test: `s3-pin-qua.test.ts`.
Lược đồ: `SCHEMA_S3` (cuối `schema.ts`): `children.pin_ma, pin_dat_luc` · `devices.con_dang_dung, dang_nhap_luc, ba_me_den, ba_me_tu` ·
`rewards.mo_ta, hinh, ap_cho, mau` · `families.qua_seed_luc` · `vouchers.trao_tay`. Lỗi có trường phụ trả cạnh `{error, message}` (vd `conLan`, `choGiay`).

### PIN theo bé (L13 — đảo L5)

PIN = đúng 4 chữ số (`pin_sai_dang` 400). Lưu bản mã AES-256-GCM bằng khoá máy chủ (#555, `server/lib/pin-ma.ts`, env `AIIGROW_PIN_KHOA`, đổi khoá thì khoá cũ vào `AIIGROW_PIN_KHOA_CU`; production chưa đặt khoá ⇒ vẫn lưu rõ + cảnh báo lúc khởi động); Ba Mẹ vẫn «Hiện» lại được (không giải được ⇒ `pin: null`; bé đăng nhập ⇒ 409 `pin_can_dat_lai`, không tính lượt sai). Chống dò bằng bộ đếm máy chủ: sai 5 lần ⇒ chờ 15 giây (theo máy + bé); 20 lần sai / bé / giờ trên mọi máy ⇒ `pin_tam_khoa` (`theoBe: true`) tới hết khung giờ + báo Ba Mẹ (`pin_bi_do`); đặt PIN mới mở ngay.
Bé **chưa có PIN** ⇒ chạm tên vào thẳng (`canDatPin: true` — máy nhắc Ba Mẹ đặt). Máy chỉ gán 1 bé vẫn hỏi PIN khi mở khoá.

**App Ba Mẹ `/api/m/*`**

| Đường | Ý |
|---|---|
| `POST con {ten, …, pin?: "4821"}` | «Thêm con» đặt PIN luôn (bỏ trống = chưa có PIN). Cũng nhận ở `con/:id/sua {pin}` |
| `GET con/:id/pin` | màn «PIN của Bảo Anh» → `{coPin: true, pin: "4821", pinDatLuc: "2026-11-06T12:30:00.000Z", ten: "Bảo Anh"}` (mọi quyền xem được) |
| `POST con/:id/pin {pin: "4821" \| null}` | «Lưu PIN mới» (chỉ Ba Mẹ; Người trông giúp 403) → `{coPin, pinDatLuc, ten}`. `null` = bỏ PIN. Xoá bộ đếm sai + mục «quên PIN» / «chưa có PIN» đang chờ. **#1127:** PIN trùng bé khác cùng nhà ⇒ 400 `pin_trung` «PIN này đang dùng cho <tên>, chọn số khác» (cả `POST con`); bé nối máy dùng chung ⇒ `null` bị từ chối 400 `pin_bat_buoc`. Bé chưa PIN vào máy chung (`dang-nhap-be`) ⇒ cảnh báo `chua_pin` (mục «Cần Ba Mẹ để ý» «Đặt PIN», mỗi bé một lần một ngày) |
| `GET con/:id` | `coPin` thật (trước luôn false) + `pinDatLuc`; `may[]` thêm `dangDung` (id bé đang đăng nhập máy dùng chung), `baMeDungDen` (ISO \| null), `matMang` (bool) |

**Agent `/api/device/*`** (Bearer = token máy; máy dùng chung Windows / Mac / điện thoại)

| Đường | Ý |
|---|---|
| `GET\|POST ho-so` (bí danh `nguoi-dung`) | «Ai đang dùng máy?» → ví dụ dưới. `vanPin` = HMAC-SHA256(khoá = bí mật mã offline của máy `maOfflineBiMat`, chuỗi `"<id bé>:<PIN>"`) hex — agent nhớ để tự kiểm PIN khi MẤT MẠNG (tự đếm 5 lần / 15 giây). `khoaDen`/`choGiay` khi bé đang bị chờ |
| `POST dang-nhap-be {con, pin?}` | chạm tên + PIN (#267: PIN chỉ cho máy chung; máy có đúng một Con nối ⇒ vào thẳng, không kiểm PIN, `can_pin` không xảy ra) → `{phienCon, con: {id, ten, avatar}, coPin, canDatPin?}`; máy ghi «bé đang dùng» (`devices.con_dang_dung`). Lỗi: `pin_sai` 401 `{conLan: 4…1}` («Chưa đúng · còn 3 lần thử») · `pin_tam_khoa` 429 `{choGiay: 15, khoaDen}` (lần sai thứ 5, và mọi lần thử trong 15 giây) · `can_pin` 400 (bé có PIN mà không gửi) · `khong_thay` 404 (bé nhà khác / máy riêng của bé khác) |
| `POST quen-pin {con}` | «Báo Ba Mẹ giúp con» → `{daGui: true, lapLai}` (`lapLai: true` = đã báo, chưa xử lý — không báo trùng). Ba Mẹ thấy mục `quen_pin` trong «Cần Ba Mẹ để ý»; đặt PIN mới ⇒ mục tự xong |
| `POST ba-me-mo {ma}` | «Ba Mẹ nhập mã»: mã mở máy 6 số của CHÍNH máy này (cùng mã `GET /api/m/may/:id/ma-offline`) → `{baMeDung: {den, tu}, phut}` — «Ba Mẹ đang dùng máy» trong số phút mã mang (15 / 30 / 60). Bé đang dùng bị đăng xuất. **Mỗi mã một lượt** (Con thấy mã Ba Mẹ gõ cũng không dùng lại được sau «Khoá lại»). Lỗi `ma_sai` 401 `{conLan}` · `ma_tam_khoa` 429 `{choGiay}` (sai 5 lần ⇒ chờ 10 phút) · `ma_da_dung` 409 |
| `POST dang-xuat` · `POST khoa-lai` | «Đổi bé / Đăng xuất» của bé, «Khoá lại» của Ba Mẹ → `{ok: true, khoa: true}`: bỏ bé đang dùng + xoá phiên Con của máy + hết «Ba Mẹ dùng» ⇒ máy về màn chọn tên |
| `POST chon-con {con}` · `POST pin {con, pin}` | agent CŨ — KHÔNG kiểm PIN; KHÔNG ghi «bé đang dùng». **#1127: máy dùng chung (≥ 2 bé nối) + bé có PIN ⇒ `chon-con` 400 `can_pin`; `pin {con, pin}` kiểm PIN như `dang-nhap-be` (pin_sai / pin_tam_khoa)**; máy riêng / bé chưa PIN vẫn ra `{phienCon}` |

```json
// GET /api/device/ho-so
{ "con": [ { "id": "c1", "ten": "Bảo Anh", "avatar": "rob", "coPin": true, "vanPin": "9f2c…" },
           { "id": "c2", "ten": "Bảo Minh", "avatar": "rob", "coPin": false, "khoaDen": "2026-11-06T12:40:15.000Z", "choGiay": 11 } ],
  "mayRieng": false, "dangDung": { "id": "c1", "ten": "Bảo Anh", "avatar": "rob", "tu": "2026-11-06T12:30:00.000Z" },
  "baMeDung": null, "pinSaiToiDa": 5, "pinChoGiay": 15 }
```

Lượt sai cũ hơn 15 phút không cộng dồn. Mã «Ba Mẹ nhập mã» chính là mã mở máy khi mất mạng (đúng thiết kế) — Ba Mẹ đọc mã cho Con lúc mất mạng thì mã đó cũng mở được chế độ Ba Mẹ trong hạn của nó (≤ 15 phút). Lượt thử PIN / mã được GIỮ CHỖ trước khi so (một upsert nguyên tử) ⇒ gửi song song cũng chỉ 5 lượt được so mỗi đợt.
`vanPin` dùng chung khoá với `maOfflineBiMat` — ai đọc được bí mật của máy vốn đã tự tính được mã mở máy, nên vân PIN không mở thêm lỗ nào; đổi lại máy kiểm được PIN khi mất mạng.

**Giờ, sao, nhiệm vụ, phiên tính theo bé đang đăng nhập.** Thứ tự xác định bé của một lệnh: máy riêng ⇒ chủ máy · header `X-Phien-Con` ·
không header ⇒ `devices.con_dang_dung` (chỉ khi phiên Con của bé đó trên máy còn hạn 12 giờ; đăng xuất / hết hạn ⇒ máy thả ra như trước).
⇒ `dong-bo`, `nhip`, `hoc-vien/*`, `yeu-cau`, `xin-duyet`, `phien/*` không cần header vẫn đúng bé.

`dong-bo` và `nhip` trả thêm `nguoiDung`: `{loai: "con", con: {id, ten, coPin}}` | `{loai: "ba_me", den}` | `{loai: "chua"}` (máy dùng chung chưa ai vào ⇒ màn chọn tên).
**Ba Mẹ đang dùng máy** (`baMeDung: {den}` ở gốc): không bé nào (kể cả máy riêng — `hoc-vien/*`, `phien/*` ⇒ 409 `chua_chon_con`), không tính giờ con (máy chủ bỏ `usage`, nhịp phiên, web theo Con); `dong-bo.windows`: `mode: "tu_do"`,
`locked: false`, `grantEndsAt = den` (thắng giờ ngủ / Ba Mẹ khoá — Ba Mẹ mở bằng mã), không `quyConPhut`, `appTinhGio: []`, web mở Giải trí (web luôn
chặn vẫn chặn); `nhip`: `grantEndsAt` / `moDen` = max(cửa sổ cũ, `den`). Hết `den` ⇒ máy về màn chọn tên (agent tự khoá, không chờ mạng).

### Mã mở máy theo từng máy (L19)

`GET /api/m/may/:id/ma-offline?phut=15|30|60` (mặc định 60; giá trị khác ⇒ 60) — màn «Mã mở máy cho Bảo Anh» (them-rz77kk45):

```json
{ "ma": "731594", "maHien": "731 594", "phutMo": 30, "chonPhut": [15, 30, 60], "doiSauGiay": 212, "conGiay": 512, "hieuLucPhut": 15,
  "may": { "id": "d1", "ten": "Laptop", "nen": "windows" } }
```

Số phút nằm TRONG mã (agent kiểm offline, không cần máy chủ): TOTP RFC 6238 HMAC-SHA1, bước 300 giây, 6 số, dung sai ±1 bước;
**60 phút** = bí mật gốc (y hệt mã cũ — agent cũ hiểu, mở 60 phút); **30 / 15 phút** = bí mật `"<bí mật>|30"` / `"<bí mật>|15"`. Agent mới thử 60 → 30 → 15,
mở đúng số phút của biến thể khớp (`lib/ma-offline.ts` › `kiemMaOfflinePhut`). Bí mật cấp qua `dong-bo.windows.maOfflineBiMat` (Windows/Mac) và
`nhip.maOfflineBiMat` (Android/iOS, gửi khi `maOfflineVan` lệch) như cũ. Cùng mã gõ ở màn «Ba Mẹ nhập mã» (có mạng ⇒ `POST /api/device/ba-me-mo`;
mất mạng ⇒ agent tự kiểm rồi gửi sự kiện `mo_ma_offline` khi có mạng lại). Mọi máy có tác tử (Windows, Mac, Android, iPhone/iPad).

Nhật ký `xem_ma_offline` ghi MỘT dòng mỗi (Ba Mẹ, số phút, bước mã 300 giây) — màn tải lại cùng mã (đổi 15/30/60 qua lại, quay lại màn) không ghi trùng
(`chi_tiet: {phut, buoc}`). **`GET /api/m/may/:id/mo-bang-ma?sau=<ISO | mili giây>`** (đường nhẹ, không ghi gì) — màn mã dò «đã mở máy bằng mã»
(them-s8nltlaa) mỗi 30 giây thay cho cả `may/:id/tuan-thu`: → `{suKien: [{loai: "may_mo_ma_offline", chi_tiet: {phut, luc?}, created_at}], bayGio}` —
chỉ sự kiện máy chủ nhận SAU `sau` (thiếu/sai ⇒ 10 phút trước), mới trước, tối đa 20; cùng dạng phần tử `suKien` của tuan-thu. Máy nhà khác ⇒ 404.

### Máy con mất mạng + chuông (L19)

**Mất mạng hôm nay** = máy Windows / Mac / Android đã liên lạc trong hôm nay (giờ nhà) mà im lặng > 10 phút, không phải tắt / ngủ sạch (agent báo
`nguon: sap_tat|sap_ngu`). iPhone/iPad không tính (không chạy nền liên tục). Máy dùng chung tính cho bé đang dùng.

| Đường | Ý |
|---|---|
| `GET gia-dinh` | thêm `soChuong` (số trên chuông) và mỗi `con[]`: `coPin`, `matMang: [{mayId, ten, nen, tu, phut}]` (dòng «Máy mất mạng · Laptop ›» + nút «Lấy mã mở máy») |
| `GET can-de-y` | «Cần Ba Mẹ để ý» → `{ds: [...], soChuong}` — `soChuong` = `ds.length` (đúng số mục, không đếm «Để biết») |
| `GET thong-bao` | như cũ + `canDeY` (= `can-de-y.ds`) + `soChuong`. Các dòng cũ (`ds`) là phần «Để biết». #1281: mỗi dòng `ds[]` / `canDeY[]` thêm `daDoc` (riêng Ba Mẹ đang gọi; `moi = !daDoc`); dòng `ds[]` trùng một mục `canDeY` thêm `gom: true` (app không hiện lại); `soChuaDoc` = số chưa đọc hiện trên màn (= chuông, chấm tab Hôm nay). GET không đánh dấu đọc |
| `GET can-de-y?tb=1` | #1281: như `GET can-de-y` + `soChuaDoc` (cùng số với `GET thong-bao`) — thanh tab dùng cho chấm Hôm nay |

Mục `can-de-y.ds[]`: `{id, loai, tieu, phu, luc, con, may?, so, nut, den}` — xếp theo loại rồi mới trước:
`mat_mang` («Laptop của Bảo Anh mất mạng» · «19:30 · Con cần mã để mở máy» · nút «Lấy mã» → `/may/<id>/ma-offline`) · `quen_pin` («Bảo Anh quên PIN vào máy» →
`/ho-so/<con>/pin`) · `canh_bao` (cảnh báo chú ý / nghiêm trọng chưa đọc 7 ngày: «Cảnh báo: Bảo Anh mở trang bị chặn» → `/canh-bao/<id>`) ·
`con_xin` (gộp theo Con: «Bảo Anh xin 2 việc», `so: 2` → `/cho-duyet`) · `nop_bai` (gộp theo Con: «Bảo Anh nộp bài 2 việc» → `/cho-duyet`) ·
`ke_hoach` (#1461, thêm trường `keHoach` — [`API-KE-HOACH.md`](API-KE-HOACH.md)) · `chua_bao_ve` («iPad chưa được bảo vệ» · việc thiếu đầu tiên → `/may/<id>`). Đọc cảnh báo (`canh-bao/:id/doc`) / xử lý việc ⇒ mục tự hết.

```json
{ "ds": [ { "id": "mat_mang:d1", "loai": "mat_mang", "tieu": "Laptop của Bảo Anh mất mạng", "phu": "19:30 · Con cần mã để mở máy",
            "luc": "2026-11-06T12:30:00.000Z", "con": "c1", "may": "d1", "so": 1, "nut": "Lấy mã", "den": "/may/d1/ma-offline" },
          { "id": "con_xin:c1", "loai": "con_xin", "tieu": "Bảo Anh xin 2 việc", "phu": "Mở youtube.com · thêm 20 phút",
            "luc": "2026-11-06T12:20:00.000Z", "con": "c1", "so": 2, "nut": "Trả lời", "den": "/cho-duyet" } ],
  "soChuong": 2 }
```

### Quà = bảng giá sao (L14 — đảo L10 phần voucher)

**7 quà mặc định** (đúng tên + sao trong màn `them-s416tfdj` / `them-473f52w6`), gieo MỘT lần khi nhà tạo Con mà chưa có quà nào
(`families.qua_seed_luc`; Ba Mẹ xoá hết thì không gieo lại): Chọn món bữa tối 50 (`bua_toi`) · Đi ăn kem 100 (`an_kem`) · AiiCafe 20k 200 (`aiicafe_20k`,
voucher 20.000đ) · Đồ chơi nhỏ 200 (`do_choi_nho`) · Đi xem phim 300 (`xem_phim`, chỉ cuối tuần) · AiiCafe 50k 500 (`aiicafe_50k`) · Bộ Lego 800 (`lego`, còn 1 bộ).
«Thêm 30 phút» **không phải quà** — là nút đổi sao lấy phút (`POST /api/kid/doi-sao`, L2). Quà `loai: phut` cũ vẫn chạy cho dữ liệu cũ.

**Giữ / trao / huỷ.** Con đổi ⇒ sao bị GIỮ (ghi trừ tạm, phiếu `giu`) — ví trả `saoGiu` («Con đang có 0 sao · Đang giữ 50 sao»: `tomTatVi`, `GET con/:id/vi`,
`gia-dinh.con[]`, `kid/toi`, `cua-hang`). Ba Mẹ «Đã trao» (`POST phieu/:id/trao` → `{trangThai, saoTru, voucher?}`) = trừ hẳn; «Từ chối & hoàn sao» (`phieu/:id/huy` → `{ok, hoan}`) = hoàn đúng số sao đã trừ, con thấy ở `vi-qua › daTuChoi` (#947: mỗi dòng có `ba_me_phat` / máy `daHuy` = lần «Phát quà» Ba Mẹ đã huỷ ⇒ ghi «Ba Mẹ đã huỷ quà»; `hoan` = sao thật về ví, đã trừ phần ứng gỡ lại);
**quà bị xoá ⇒ hoàn mọi phiếu đang giữ**.

**Voucher AiiCafe bật lại** (trao tay, KHÔNG cần quỹ phiếu): Con đổi ⇒ `cho_trao`, chưa có mã; Ba Mẹ trao ⇒ phát mã: `voucher: {ma, qr, hetHan, menhGia}` —
`qr` = chuỗi mã hoá vào QR (= mã phiếu; quầy `/quay` quét / gõ như cũ), hạn = lúc trao + `voucher_han_ngay` (**60 ngày** — đúng chữ «Voucher QR · 60 ngày» trong màn;
tham số mục 10, 30–365). `GET /api/kid/vi-qua` › `voucher[]`: chỉ phiếu đã phát, thêm `qr`, `conNgay` («Còn 49 ngày»), `ten`. Huỷ phiếu đang giữ ⇒ voucher `thu_hoi`.

**Điều kiện** (màn «Sửa quà»): chỉ cuối tuần (`chiCuoiTuan` ⇒ 409 `chi_cuoi_tuan`), tối đa X lần / tháng (`toiDaThang` ⇒ 409 `du_thang`), số lượng có sẵn
(`tonKho`, hết ⇒ ẩn khỏi cửa hàng, 409 `het_hang`), «Ba Mẹ xác nhận khi trao» (`canXacNhan`), **«Áp cho»** từng Con (`apCho: [id Con] | null` = mọi Con — quà
áp cho Con khác thì không hiện ở cửa hàng, đổi ⇒ 404).

**#1157 — đổi nhiều lần, giới hạn tháng, lý do quà mờ, một trần sao, một nguồn gợi ý:**
- Quà nhà (`tonKho: null`) đổi bao nhiêu lần cũng được, **kể cả khi phiếu trước còn «chờ trao»** — mỗi lần một phiếu, sao giữ cộng dồn. Quà Ba Mẹ mua
  (voucher, Lego — `tonKho` số) giữ số lượng thật như cũ.
- «Tối đa N lần / tháng»: `toiDaThang` (số ≥ 1; `null` / `0` = không giới hạn — mặc định). Đếm phiếu của Con với quà đó từ 00:00 ngày 1 **giờ nhà**
  (`families.tz`, mặc định giờ VN), bỏ phiếu đã huỷ và phiếu 0 sao Ba Mẹ «Trao luôn». Lần N+1 ⇒ 409 `du_thang` «Hết lượt tháng này — con đã đổi đủ N lần».
- **Trần giá sao một quà = 9.999** (`lib/goi-y-qua.ts › TRAN_SAO_QUA`, trước: máy chủ 100.000, app 999). Quá trần ⇒ 400 `diem_sai`
  «Số sao của quà là số nguyên từ 1 đến 9.999» kèm `tranSao: 9999`. Quà cũ đã lỡ vượt trần vẫn sửa tên / hình… được khi không đổi giá.
  App đọc trần ở `tranSao` của `GET qua/goi-y`, `GET qua`, `GET qua/thu-vien`, `kid/cua-hang`, `hoc-vien/cua-hang`.
- `GET qua/goi-y` → `{tranSao, saoGoiY: [50, 100, 200, 300], ds: [{ma, ten, sao, loai, moTa, hinh, chiCuoiTuan}]}` — gợi ý quà nhà, **nguồn duy nhất**
  (cùng nguồn với 7 quà mặc định, thư viện «Quà nhà», mẫu Admin): mỗi quà một tên (vd «Đi xem phim», không còn «Xem phim» / «Đi xem phim cuối tuần»).
- `GET qua` (Ba Mẹ): mỗi quà thêm `lyDo` (`ba_me_cat` — đang cất, Con không thấy · `het_hang` · null) + `lyDoChu` («Ba Mẹ cất» / «Hết hàng»).
- Cửa hàng của Con (`kid/cua-hang`, khay `device/hoc-vien/cua-hang`, `device/vi-qua` — đều nhận `?kemHet=1`): mỗi quà thêm `doiDuoc`, `lyDo`, `lyDoChu`, `daDoiThang`,
  `conLuotThang` (null = không giới hạn), `hetHang`. `lyDo` theo thứ tự ưu tiên: `het_hang` «Hết hàng» · `du_thang` «Hết lượt tháng này» ·
  `chi_cuoi_tuan` «Chỉ Thứ 7, CN» · `thieu_sao` «Thiếu N sao» · null (đổi được). Quà Ba Mẹ cất không trả cho Con.
  `?kemHet=1` (app mới) ⇒ kèm quà Ba Mẹ mua đã hết hàng (mờ, `lyDo: het_hang`); không gửi ⇒ ẩn như trước (app cũ).

| Đường (`/api/m/*`) | Ý |
|---|---|
| `GET qua?con=` | danh sách quà (`con` ⇒ chỉ quà áp cho Con đó) → `{ds: [quà]}` (ví dụ dưới; giữ cả khoá snake_case cũ) |
| `POST qua {ten, loai: qua\|dac_quyen\|voucher\|tiet_kiem, sao, menhGia? (voucher ≥ 1000), moTa?, hinh?, chiCuoiTuan?, toiDaThang?, tonKho?, canXacNhan?, apCho?}` | «Tự đặt quà riêng» → `{id}` (nhận cả `diem`, `menh_gia`… kiểu cũ). Voucher không còn `voucher_ngung` |
| `POST qua/:id {…cùng khoá, chỉ khoá gửi lên}` | «Lưu quà» → `{ok, qua}`. `apCho` có id lạ ⇒ 404 |
| `POST qua/:id/xoa` | «Xoá quà này» → `{ok, hoanPhieu, hoanSao}` |
| `GET qua/mac-dinh` | 7 quà Rob chọn sẵn cho bước «Chọn quà» → `{ds: [{ma, ten, moTa, hinh, sao, loai, menhGia, chiCuoiTuan, tonKho, daCo}]}` |
| `POST qua/mac-dinh {chon?: [ma], con?}` | «Lưu 7 quà, sang giờ chơi» / «Dùng 7 quà Rob gợi ý»: tạo quà được tick còn thiếu, **bật lại quà mặc định đã cất** (`bat=false`) cho Con đang chọn, bỏ quà mặc định bị bỏ tick (chưa ai đổi) → như `GET qua` (`con` ⇒ lọc theo Con; quà đang áp riêng cho Con khác ⇒ áp thêm Con này; quà Con khác đã cất ⇒ tạo dòng riêng cho Con này). Thiếu `chon` = cả 7. Mã lạ ⇒ 400 `mau_sai`. **Chỉ khi có `con`** mới bật lại / áp thêm (và quà thiếu tạo riêng cho Con đó); không `con` (bước Chọn quà lúc thiết lập) chỉ tạo quà thiếu |
| `POST qua/mau` | (app cũ) thêm quà mặc định còn thiếu → `{taoMoi, ds}` |
| `GET qua/thu-vien?con=` | «Thêm quà từ thư viện», 5 nhóm → ví dụ dưới; `daCo` = nhà (hoặc Con) đã có quà ĐANG BẬT cùng mã / cùng tên (quà đã cất ⇒ `false`, «+» = bật lại) |
| `POST qua/thu-vien {mau: [ma], con?}` | «Thêm N quà cho Bảo Anh» → `{taoMoi, ids}` (`con` ⇒ áp cho riêng Con đó). Mẫu đã có (cùng mã) áp cho Con này / mọi Con ⇒ bỏ qua (đang cất ⇒ bật lại, có tính); **đang áp riêng cho Con khác ⇒ áp thêm Con này vào quà đó** (một quà, `apCho` nhiều Con — không nhân bản); quà mọi Con đang cất ⇒ bật lại chỉ cho Con này; quà Con khác đã cất ⇒ tạo dòng riêng. `taoMoi` = số quà Con có thêm, `ids` = các quà đó. Mã lạ ⇒ 400 `mau_sai` |
| `GET phieu/:id` | màn «Trao quà cho con» → `{id, con: {id, ten}, ten, loai, hinh, sao, trangThai, dangGiu, doiLuc, voucher: {menhGia, trangThai, ma?, qr?, hetHan?} \| null}` |

```json
// một phần tử GET /api/m/qua › ds
{ "id": "r1", "ten": "AiiCafe 20k", "loai": "voucher", "sao": 200, "diem": 200, "moTa": "Voucher QR · 60 ngày", "hinh": "aiicafe",
  "menhGia": 20000, "tonKho": null, "toiDaThang": null, "chiCuoiTuan": false, "canXacNhan": false, "apCho": null, "mau": "aiicafe_20k",
  "dangGiu": 1, "laVoucher": true, "bat": true }
// GET /api/m/qua/thu-vien
{ "nhom": [ { "ma": "thoi_gian", "ten": "Thời gian chơi", "phu": "giá gợi ý",
              "ds": [ { "ma": "thuc_them_30", "ten": "Thức thêm 30 phút", "moTa": "Tối thứ 7", "hinh": "dong_ho", "sao": 100, "loai": "dac_quyen",
                        "menhGia": null, "chiCuoiTuan": false, "tonKho": null, "canXacNhan": false, "daCo": false } ] },
            { "ma": "voucher", "ten": "Voucher AiiCafe", "phu": "mã QR · 60 ngày", "ds": [ "AiiCafe 20k 200 · 50k 500 · 100k 1.000 (Ba Mẹ duyệt khi con đổi)" ] },
            { "ma": "qua_vat_ly", "ten": "Quà vật lý", "phu": "Ba Mẹ mua", "ds": [ "Sách mới con chọn 150 · Đồ chơi nhỏ 200 · Bộ Lego 800" ] },
            { "ma": "dac_quyen", "ten": "Đặc quyền", "phu": "trải nghiệm cả nhà", "ds": [ "Chọn món bữa tối 50 · Đi ăn kem 100 · Đi xem phim cuối tuần 300 · Ngủ nướng Chủ nhật 80" ] },
            { "ma": "tiet_kiem", "ten": "Tiết kiệm", "phu": "sao thành tiền heo đất", "ds": [ "Bỏ heo đất 10.000đ 100 · Góp quỹ mua xe đạp 300" ] } ] }
```

**Màn Con** `/api/kid/cua-hang` và khay `/api/device/hoc-vien/cua-hang`: voucher hiện lại; mỗi quà thêm `moTa, hinh, menhGia, chiCuoiTuan, toiDaThang, tonKho`;
gốc thêm `saoGiu`. `POST /api/kid/doi/:id` → `{phieu, trang_thai: "cho_trao", saoGiu, …}` (voucher cũng `cho_trao`); khay `hoc-vien/doi/:id` → `{phieu, trangThai, saoGiu, voucher: null}`.
Quyền: mọi `POST qua*`, `con/:id/pin` = đổi cài đặt ⇒ chỉ Ba Mẹ; `phieu/:id/trao|huy` Người trông giúp làm được (như S1).

### Ví quà của bé đang đăng nhập trên máy con (V1, 07/11) — `GET /api/device/vi-qua`

Bearer = token máy. Bé xác định như mọi lệnh khác của máy (máy riêng ⇒ chủ máy · header `X-Phien-Con` · không header ⇒ bé đang đăng nhập `devices.con_dang_dung`);
chưa ai đăng nhập hoặc «Ba Mẹ đang dùng máy» ⇒ 409 `chua_chon_con`. Chỉ đọc (trừ việc đánh dấu voucher quá hạn thành `het_han`, như `kid/vi-qua`). Xử lý: `lib/vi-qua-may.ts`. Dùng cho màn «Ví quà» / «Quà» (Win, Mac, ĐT).
Đổi quà vẫn qua `POST hoc-vien/doi/:quaId` (trả `{phieu, trangThai, saoGiu}`); `hoc-vien/vi-qua` / `hoc-vien/cua-hang` cũ giữ nguyên.

| Trường | Ý |
|---|---|
| `con` | `{id, ten, avatar}` |
| `sao`, `saoGiu` | sao đang có (đã trừ phần giữ) · sao đang giữ chờ Ba Mẹ trao |
| `qua[]` | quà bảng giá ÁP CHO bé, đang bật, còn hàng (xếp theo sao). `du` (đủ sao), `conThieu`, `choTraoTu` (ISO nếu bé đã đổi, đang chờ trao), `dieuKien {chiCuoiTuan, toiDaThang, daDoiThang, tonKho}`, `conHopLe` + `lyDoKhong` (`chi_cuoi_tuan` \| `du_thang` \| null), `doiDuoc` = đủ sao && hợp lệ; #1157: `lyDo` + `lyDoChu` (đủ loại, gồm `thieu_sao`) |
| `phieuCho[]` | phiếu đang chờ Ba Mẹ trao (sao giữ): `{id, ten, loai, sao, doiLuc}` |
| `daTrao[]` | quà đã trao (30 gần nhất); quà voucher kèm `voucher` (mã QR = mã phiếu + hạn), quà khác `voucher: null` |
| `voucher[]` | mọi voucher AiiCafe đã phát: `{ten, ma, qr (chỉ khi còn dùng được), menhGia, trangThai (da_phat_hanh \| da_dung \| het_han), hetHan, conNgay, dungLuc}` |
| `huyHieu[]` | huy hiệu bé đã đạt: `{ma, ten, moTa, datLuc}` |

```json
{ "con": { "id": "c1", "ten": "Bảo Anh", "avatar": "rob" }, "sao": 450, "saoGiu": 50,
  "qua": [ { "id": "q3", "ten": "Đi xem phim", "loai": "dac_quyen", "sao": 300, "hinh": "phim", "moTa": "Chỉ cuối tuần", "menhGia": null, "laVoucher": false,
             "du": true, "conThieu": 0, "choTraoTu": null,
             "dieuKien": { "chiCuoiTuan": true, "toiDaThang": null, "daDoiThang": 0, "tonKho": null },
             "conHopLe": false, "lyDoKhong": "chi_cuoi_tuan", "doiDuoc": false } ],
  "phieuCho": [ { "id": "p1", "ten": "Chọn món bữa tối", "loai": "dac_quyen", "sao": 50, "doiLuc": "2026-11-07T03:00:00.000Z" } ],
  "daTrao": [ { "id": "p2", "ten": "AiiCafe 20k", "loai": "voucher", "sao": 200, "traoLuc": "2026-11-07T03:05:00.000Z",
                "voucher": { "ma": "AGK3M9X2PQ7R", "qr": "AGK3M9X2PQ7R", "menhGia": 20000, "trangThai": "da_phat_hanh", "hetHan": "2027-01-06T03:05:00.000Z", "conNgay": 60 } } ],
  "voucher": [ { "ten": "AiiCafe 20k", "ma": "AGK3M9X2PQ7R", "qr": "AGK3M9X2PQ7R", "menhGia": 20000, "trangThai": "da_phat_hanh", "hetHan": "2027-01-06T03:05:00.000Z", "conNgay": 60, "dungLuc": null } ],
  "huyHieu": [ { "ma": "khoi_dau", "ten": "Khởi đầu", "moTa": "Nhiệm vụ đầu tiên được Ba Mẹ duyệt", "datLuc": "2026-11-07T03:00:00.000Z" } ] }
```
### S4 — giờ dùng ghi theo bé (06/11, L13)
`usage` có khoá `(device_id, child_id, ngay, muc)` (trước: `(device_id, ngay, muc)` ⇒ hai bé dùng chung máy + cùng app bị gộp phút vào bé ghi trước). Migration chỉ thêm ở cuối `SCHEMA_S3` (đổi khoá, giữ hàng cũ — mỗi hàng đã mang `child_id`).
Agent gửi TỔNG phút của máy theo app/ngày (không phân bé); máy chủ ghi cho bé đang dùng (X-Phien-Con, chủ máy riêng, hoặc `devices.con_dang_dung`) phần = tổng − phần các bé khác đã ghi trên máy ấy; agent không cần gửi thêm trường. «Ba Mẹ đang dùng máy» ⇒ `usage` bị bỏ. Quỹ phút, báo cáo Ba Mẹ, «Hôm nay» đều đã lọc `child_id`.

## Khớp thiết kế 14/11 — «Giao việc» từ danh mục (`server/lib/danh-muc-viec.ts`, test `khop-1411-duyet-ca-nha.test.ts`)

Màn «Giao việc» (Việc & quà › Thêm việc, bm-viec-duyet/03). **#1221:** dùng MỘT kho với màn Lần đầu — `server/lib/kho-viec.ts` (#1165): **Học** 20 ·
**Vận động** 18 · **Giúp Ba Mẹ** 20 chia chủ đề, kèm `xemThem: {soViec: 100, chuDe}` (10 chủ đề — dòng «Xem thêm» trên màn; app cũ bỏ qua) · **Khác** 15 việc kho +
việc Ba Mẹ tự thêm. Mã việc = mã kho (`hoc_1`, `giup_1_3`, `khac_4`…), mỗi việc thêm `e` (emoji). POST tạo việc như `POST nhiem-vu/kho` (tên rút gọn,
cách nộp, hình, `bo = kho_<mục>`). Mã danh mục cũ `<chủ đề>:<thứ tự>` (app bản trước) vẫn nhận, đổi sang mã kho; `daCo` nhận cả tên cũ.

| Phương thức | Đường dẫn | Vào | Ra |
|---|---|---|---|
| GET | `/api/m/nhiem-vu/danh-muc?con=<id>` | — | `{muc:[{ma:"hoc"\|"van_dong"\|"giup_ba_me", ten, soViec, chuDe:[{ma, ten, viec:[{ma, ten, e, sao, tu12, bangChung, hinh, daCo}]}], xemThem?:{soViec, chuDe}}]}` |
| POST | `/api/m/nhiem-vu/danh-muc` | `{con, viec: ma[]}` | `{taoMoi, ids, boQua}` |

**#1151 — mục thứ tư «Khác».** `GET …/danh-muc?con=<id>&khac=1` trả thêm `{ma:"khac", ten:"Khác", soViec, chuDe:[{ma:"khac", ten:"Khác", viec}]}` sau ba mục
(không gửi `khac=1` ⇒ vẫn ba mục — app bản cũ không vỡ). `viec` = 15 việc kho mục Khác (#1221) rồi việc đang bật Ba Mẹ tự thêm thuộc «Khác»: `bo = "khac:<tên>"`, hoặc không thuộc Học / Vận động /
Giúp Ba Mẹ (`bo` trống / mã bộ việc và `nhom` ngoài `hoc_tap`, `doc_sach`, `van_dong`, `viec_nha` — cùng luật `mobile/src/lib/muc-viec.ts`); bỏ việc tự chấm `tu_dong`.
Mỗi tên một dòng (bản mới nhất), mã `nv:<id việc>`, `sao = diem`, `hinh` của việc (trống ⇒ `sao`), `daCo` như trên (so tên không phân biệt hoa thường).
POST nhận lẫn mã `nv:<id>`: chép NGUYÊN dòng việc gốc (mọi cột) sang Con, chỉ đổi `id`, `giao_cho`, `created_at`; Con đã có việc cùng tên ⇒ `boQua`.
Mã `nv:` của nhà khác / việc thuộc ba mục kia / id lạ không được nhận (chỉ toàn mã như thế ⇒ `viec_sai` 400).

- `daCo`: Con đã có việc đang bật cùng tên (của riêng con hoặc cả nhà) ⇒ màn hiện «Con đã có việc này», POST bỏ qua (đếm vào `boQua`).
- Việc tạo ra: `giao_cho = con`, `bo = mã mục`, `lap_lai = hang_ngay`, `toi_da_ngay = 1`, Ba Mẹ duyệt (`tu_duyet = false`).
  Cách nộp mặc định: đọc / từ vựng / ôn bài = `ghi_am`; vận động và việc 5 sao = `xong`; còn lại `anh`.
- «Học 1 bài với AiiRob» = `tu_dong`, `tu_duyet = true`, cả nhà (`giao_cho = null`), không tạo trùng.
- Lỗi: `thieu_con` 400, `chua_chon` 400, `viec_sai` 400 (mã không có trong danh mục), `khong_thay` 404 (con không thuộc nhà).
- Tên việc tối đa 90 ký tự (`TEN_NV_TOI_DA`, trước là 60) — vài việc trong danh mục dài hơn 60.

## Khớp thiết kế 14/11 — Quà, Tài khoản (PR #236; test `khop-1411-duyet-ca-nha.test.ts`, `s3-pin-qua.test.ts`)

**Thư viện quà** (`GET/POST qua/thu-vien`, màn «Thêm quà cho Bảo Anh» bm-sao-qua/04): còn **2 nhóm** theo màn —
`ba_me_mua` «Quà Ba Mẹ mua · trả tiền» (AiiCafe 20k 200 · 50k 500 · Bộ Lego 800 · AiiCafe 100k 1.000 · **Sách AiiLab con chọn** 150 sao / 60.000đ (`sach_aiilab`) ·
**Workshop AiiLab** 600 sao / 150.000đ (`workshop_aiilab`) — hai mẫu mới là `loai: voucher`, `menhGia` = giá Ba Mẹ trả) và `qua_nha` «Quà nhà · không tốn tiền»
(Chọn món bữa tối 50 · Đi ăn kem 100 · Đồ chơi nhỏ 200 · Đi xem phim cuối tuần 300 · Chơi game cùng Ba 150 · Thức thêm 30 phút 100 · Ngủ nướng Chủ nhật 80).
Thay 5 nhóm 06/11. Mã mẫu cũ không còn trên màn (`sach_moi`, `heo_dat_10k`, `quy_xe_dap`) vẫn nhận khi POST (app bản cũ). 7 quà mặc định không đổi (N12).
App «Quà của <Con>» tab «Voucher AiiGrow» = mẫu `loai: voucher`; «Mua» hiện = POST qua/thu-vien (cho vào kho của con) — **chưa có cổng thanh toán**.

| Phương thức | Đường dẫn | Vào | Ra |
|---|---|---|---|
| POST | `/api/m/toi/ten` | `{ten}` (1–40 ký tự) | `{ok, ten}` — đổi tên hiển thị của chính mình (mọi quyền). Rỗng ⇒ 400 `thieu_ten` |
| POST | `/api/m/doi-mat-khau` | `{matKhau, matKhauMoi}` | `{ok}` — mật khẩu mới ≥ 8 (400 `mk_ngan`); sai mật khẩu đang dùng ⇒ 401 `sai_mat_khau`; chưa có mật khẩu (Google/Facebook) ⇒ 409 `chua_co_mat_khau`; 5 lượt / 15 phút (429 `qua_nhieu_lan`). Đăng xuất các phiên KHÁC, giữ phiên đang gọi |

`GET thanh-vien` › `ds[]` thêm `vaoLuc` (ISO — «Vào nhà từ 20/10»).

`POST /api/m/nhiem-vu/:id/luu {sua?: {…trường như POST nhiem-vu/:id}, apCho?: [id Con]}` → `{ok, taoMoi, tat}` — «Lưu việc» ở màn Sửa việc trong MỘT giao dịch:
sửa trường đã đổi, rồi «Áp cho»: Con mới chọn nhận bản sao chép đủ cột (giữ `bang_chung` + `bang_chung_ds`/`tu_duyet` gốc — việc AiiRob `tu_dong` vẫn tự chấm), Con đã có
việc cùng tên bỏ qua, con của việc gốc (hoặc cả nhà) không còn trong danh sách ⇒ tắt việc gốc. `apCho: []` ⇒ 400 `chua_chon`; id Con lạ ⇒ 404 (không ghi gì).
`POST nhiem-vu/danh-muc` chạy trong một giao dịch. Sự kiện đổi tên người lớn: `doi_ten_ba_me {tu, den}`.

## P1 (07/11) — «Ba Mẹ bấm ⇒ máy Con áp ≤5 giây»: long-poll chờ thay đổi (`server/lib/cho-thay-doi.ts`, test `cho-thay-doi.test.ts`)
Thanh 07/11: *«khi chặn có effect liền ở máy trẻ em ko, phải có»*. Trước đây máy Con chỉ hỏi máy chủ theo vòng; giờ thêm đường «gõ cửa»:

- `GET /api/device/cho-thay-doi?ver=<số đã thấy>` (Bearer = token thiết bị, mọi nền) → `{phienBanThayDoi, doi, quaTai?}`. Máy chủ giữ yêu cầu tối đa ~25 giây và trả NGAY khi số phiên bản của gia đình ≠ `ver` (`doi: true`).
  Thiếu `ver` ⇒ trả ngay số hiện tại (`doi:false`) để agent lấy mốc. Quá `AIIGROW_CHO_TOI_DA_YC` (400) yêu cầu đang giữ ⇒ `{quaTai:true}` ngay, agent lùi 5 giây.
- Số phiên bản = `families.phien_ban_doi` (cột mới, tự thêm khi khởi động). MỌI lời gọi ghi (POST) của Ba Mẹ ở `/api/m/*` (trừ `thong-bao/*`) tăng nó ở cuối `xuLyM` — khoá máy, chế độ chặn, chặn app/web, duyệt / từ chối xin, giờ, sao, quà, PIN… không cần liệt kê từng chỗ.
- Trong tiến trình: `EventEmitter` đánh thức tức thì. Khác tiến trình (nhiều instance / khởi động lại): mỗi `AIIGROW_CHO_KIEM_DB_MS` (4 giây) đọc lại số bằng một câu SELECT theo khoá chính — KHÔNG giữ kết nối DB trong lúc chờ.
- `dong-bo` và `nhip` trả thêm `phienBanThayDoi` (đọc TRƯỚC khi dựng chính sách ⇒ đổi sau đó thì số khác, không lọt).
- nginx mẫu (`scripts/vps/aiigrow-proxy.conf`) đã có `proxy_read_timeout 120s` ≥ 25 giây + `proxy_http_version 1.1` + `Connection ""` ⇒ không cần sửa VPS.
- Chỉ là «gõ cửa»: nội dung chính sách vẫn do `dong-bo` / `nhip` trả. Mất kết nối / máy chủ cũ (404) ⇒ agent lùi dần 2→30 giây (404: 60 giây) và vòng theo `nextCheckSec` / 60 giây vẫn là dự phòng.

Agent: Windows `ChoThayDoiWorker` (⇒ `AgentRuntime.RequestSyncSoon`) · Mac `BoMay.vongChoThayDoi` (Task riêng của daemon) · Android `DichVuNhip.vongChoThayDoi` (luồng riêng ⇒ `vong(true)`) · iOS `MoHinhApp.batDauCho` (chỉ khi app đang mở).

| Từ lúc Ba Mẹ bấm tới lúc máy áp | Trước P1 | Sau P1 (có mạng) |
|---|---|---|
| Windows | 30 giây khi có phiên / đang mở; **120 giây** khi nhàn rỗi (`nhipDongBo`) | ≈ 1–2 giây (long-poll trả <1 giây + đồng bộ + áp cùng vòng) |
| Mac | như Windows (30 / 120 giây, vòng đồng bộ ngủ 1 giây) | ≈ 1–2 giây |
| Android | tới 60 giây (`DichVuNhip` gọi nhịp mỗi 60 giây; trung bình ~30) | ≈ 1–2 giây |
| iOS, app đang mở | chỉ khi mở app / `scenePhase` active (không có vòng) | ≈ 1–2 giây khi app còn mở |
| iOS, app ở nền | BGAppRefresh ≥15 phút, iOS quyết (thường vài chục phút – vài giờ) | **không đổi** — giới hạn nền tảng |

**Giới hạn iOS**: app ở nền không giữ kết nối được ⇒ chưa đạt ≤5 giây khi app tắt / ở nền. Bước sau (chưa làm, cần khoá APNs của Apple Developer — KHÔNG tự tạo): máy chủ gửi *silent push* (`content-available`) khi `baoThayDoi` ⇒ iOS đánh thức app chạy `dongBoNgay(nen: true)` (Apple không bảo đảm thời gian, thường vài giây – vài chục giây, bị giới hạn lượt/giờ).

Thay đổi theo THỜI GIAN (hết giờ chơi, tới giờ ngủ, hết hạn mở) không phải việc Ba Mẹ bấm — agent tự tính từ chính sách đã nhớ; không cần gõ cửa.

## Khớp thiết kế 14/11 — Hằng ngày / Báo cáo (`server/lib/hom-nay-dung.ts`, `nhat-ky-ca-nha.ts`, `bao-cao.ts`; test `khop-1411-hang-ngay.test.ts`, chỉ thêm)

| Đường | Trả về |
|---|---|
| `GET con/:id/hom-nay` | «<Con> đã dùng gì» hôm nay (màn `bm-bao-cao-ngay/03`): `{ten, ngay, choi: {daDung, tongPhut, conPhut}, hoc: {phut, khung: {tu, den} \| null}, dung[], biChan[]}`. `dung[]` = `{luc, ten, muc, kieu: "app"\|"web", may, nen, mayId, phut, tinhGio, dangMo, matMang}` — một dòng mỗi app / trang (gộp các máy; máy = máy dùng nhiều nhất; `luc` = lần đầu thấy hôm nay, null = không rõ), mới trước. `tinhGio` = đèn Vàng (luật `giai_tri` / `chan`, hoặc chưa có luật mà `usage.loai` ≠ hoc/he_thong) — N3: đèn Xanh (`hoc`) không trừ quỹ giờ chơi. `biChan[]` = `{luc, ten, may, ly: "dang_xin"\|"chua_cho"\|"grow_chan", yeuCau, phut}` — lời xin app / web / ngoại lệ hôm nay đang chờ hoặc bị từ chối + tên miền Grow chặn ở tầng DNS. Chỉ tên app / tên miền + thời lượng |
| `GET con/:id/bao-cao?bay=1` | như `GET con/:id/bao-cao` nhưng cửa sổ = **7 ngày tính tới hôm nay** (so với 7 ngày trước đó) cho tab Báo cáo «7 ngày qua». Thêm (cả hai chế độ): `tuanNay.xinThemGio {so, cho}` (số lần con xin thêm giờ / được cho), `tuanNay.saoKiem` (sao kiếm, không tính hoàn), `dungNhieu[].ten` (tên dễ đọc), `dungNhieu[].may` (máy dùng app đó nhiều nhất) |
| `GET nhat-ky?ca-nha=1[&con=][&ngay=7]` | «Nhật ký cả nhà» (màn `bm-bao-cao-ngay/04`): `{soNgay, ds[], ngoaiQuyTac: {so, theoNguoi[{ten, so}]}}`. `ds[]` = `{luc, ngay, con, tenCon, nguoi, tenNguoi, tieu, phu, nhan, kieu: "tot"\|"xau"\|"cho"\|"ngoai"\|"thuong"}` — câu đời thường dịch từ bảng `events` (ai cho giờ, ai duyệt, ai đổi cài đặt, con xin / nộp / đổi sao), mới trước, ≤200 dòng (chỉ loại sự kiện có câu — lọc trong SQL), `ngay` 1–30 (mặc định 7). «Ngoài quy tắc» = người lớn cho thêm giờ (`them_gio`) hoặc đồng ý lời xin như ngoại lệ (`ngoai_le` true, không trừ sao); đồng ý theo quy tắc (trừ sao) không tính; `hoan_tac_them_gio` trừ lại 1 lần — đếm trên cả cửa sổ, không phụ thuộc giới hạn danh sách. Không có `ca-nha=1` ⇒ `{ds}` sự kiện thô như cũ |

Cột mới: `usage.dau_luc`, `web_nhat_ky.dau_luc` (timestamptz — giờ con bắt đầu dùng app / trang trong ngày; dòng có trước bản này để null). Agent gửi được `usage[].dauLuc` (đồng bộ máy) / `dauLuc` (lịch sử web), ISO, tuỳ chọn; không gửi ⇒ máy chủ lấy giờ nhận lần đầu nếu là dòng HÔM NAY (dòng ngày cũ gửi bù ⇒ null). Gửi lại nhiều lần giữ giờ SỚM nhất (`least`). Còn lệch: agent chưa gửi `dauLuc` ⇒ máy offline rồi có mạng lại thì giờ bắt đầu = lúc đồng bộ lại.

## Khớp thiết kế 14/11 — phía Con (máy Windows / Mac) (`docs/thiet-ke-chot/DOI-1411.md`)
- `GET /api/device/hoc-vien/tong-quan` thêm `chuoi: {soNgay, tuan: [{ngay: "YYYY-MM-DD", thu: 0 (CN)…6 (T7), co, bang}]}` — chuỗi ngày (như
  `thanh-tich.chuoiNgay`) + 7 ô ngày gần nhất (cũ → hôm nay, giờ gia đình): `co` = ngày có ≥ 1 nhiệm vụ được duyệt, `bang` = ngày Ba Mẹ đóng băng.
  Máy Con hiện «Giỏi lắm! N ngày liền» (con-ngay-thuong 25) khi chuỗi ≥ 2 và hôm nay có việc được duyệt, mỗi ngày một lần
  (Windows: sau khi đóng «Ba Mẹ duyệt rồi!» bằng ×; Mac: thay bảng tin khi tin `duyet_nhiem_vu` tới). Lib: `server/lib/thanh-tich.ts › tuanChuoi`.
- `POST /api/device/su-kien` nhận loại mới `con_muon_thoat` (`SU_KIEN_MAY` trong `server/lib/may-con.ts`) ⇒ cảnh báo `may_con_muon_thoat`,
  mức `chu_y`: «Con muốn tắt / gỡ AiiGrow trên <máy> — cần mã của Ba Mẹ». Máy gửi khi Con mở «Thoát AiiGrow…» (Windows con-ngay-thuong 24,
  Mac con-cai-mac 60); mất mạng thì vào hàng đợi sự kiện, cùng `ma` ⇒ máy chủ không báo lặp. Tắt / gỡ chỉ khi Ba Mẹ gõ mã mở máy 6 số
  (`POST /api/device/ba-me-mo`, như «Ba Mẹ nhập mã») ⇒ «Ba Mẹ đang dùng máy».

## Khớp thiết kế 14/11 — phần máy chủ còn lệch (`server/lib/xoa-con.ts`, `khoa-may.ts`, `phan-thuong.ts › traoLuon`, `ho-tro-admin.ts`; test `khop-1411-may-chu.test.ts`, chỉ thêm)

| Đường (`/api/m/*`) | Quyền | Trả về / ghi chú |
|---|---|---|
| `POST con/:id/xoa {xacNhan: true}` | chỉ Ba Mẹ (Người trông giúp ⇒ 403) | Xoá HẲN hồ sơ Con (như nếp xoá gia đình — không xoá mềm) trong một giao dịch: mọi bảng `on delete cascade` tới `children` + xoá tay `app_rules`, `alerts`, `events`, `web_nhat_ky`, `pin_sai` của Con; quà chỉ áp cho riêng Con ⇒ xoá, áp cho nhiều Con ⇒ bỏ id khỏi `ap_cho`; gói cài chưa dùng của Con ⇒ xoá; voucher chờ trao ⇒ xoá, voucher đã phát / đã dùng giữ lại (`child_id` null) cho quầy + đối soát. Máy đã ghép của Con ⇒ thành **máy dùng chung** (bé khác chọn tên; chưa ai đăng nhập ⇒ chặn «chỉ app được phép»), không gỡ (gỡ cần lệnh an toàn tới agent). → `{ok, ten, mayChuyenDungChung[{id, ten}]}` — app gợi ý «Gắn cho Con khác» (`may/:id/gan-con`) / «Gỡ máy này». Lỗi: thiếu `xacNhan` ⇒ 400 `can_xac_nhan`; Con còn thiết bị lọc mạng đứng riêng (TV, console — `dns_thiet_bi` không có máy AiiGrow) ⇒ 409 `con_thiet_bi_mang` (xoá thiết bị đó trước — DNS không có «dùng chung»); Con CUỐI của nhà mà nhà còn máy / thiết bị mạng (kể cả máy dùng chung) ⇒ 409 `con_may` (gỡ máy hoặc thêm Con trước). Ghi sự kiện `xoa_con` (`{ten, so_may}`, không gắn Con — «Nhật ký cả nhà»: «<người> xoá hồ sơ <tên>») + `audit` `xoa_con` (`{con, soMay, nguoi}`) |
| `POST may/:id/khoa {khoa, den?: "sang" \| ISO}` | Ba Mẹ + Người trông giúp (khoá máy) | Khoá / mở **riêng một máy** (không đụng hồ sơ Con). → `{khoa, den}`. Lưu `devices.khoa_may` (`{khoa_ngay, khoa_den}` — cùng dạng khoá Con); `taoPolicy` gộp vào **`khoaNgay`** sẵn có (+ `khoaHetLuc`, `nextCheckSec` tới hạn) ⇒ agent Windows (`windows.locked`) / Mac / Android / iOS / hồ sơ DNS hiện tại áp ngay, KHÔNG cần phát lại agent; Ba Mẹ bấm ⇒ long-poll `cho-thay-doi` đánh thức máy (≤ 5 giây). Khoá Con (kể cả đang mở tạm) và khoá máy cùng bật ⇒ `khoaHetLuc` = hạn MUỘN hơn (một bên không hạn ⇒ null). Máy đang khoá riêng ⇒ `khoaLaiLuc` null và `ngoaiLe` rỗng (ngoại lệ đang mở của Con không mở máy này); phiên chơi trên máy đó ⇒ `ba_me_khoa`; `tuan-thu` không báo `moDen`. «Ba Mẹ đang dùng máy» (nhập mã) ⇒ máy không khoá trong lúc đó. Hạn qua ⇒ tự hết. Giờ sai / ở quá khứ ⇒ 400 `sai_gio`; máy nhà khác ⇒ 404. `GET con/:id` → `may[].khoaMay {khoa, den}` (khoá Ba Mẹ ĐẶT; lúc «Ba Mẹ đang dùng máy» Policy tạm mở — xem `baMeDungDen`). Lời xin ngoại lệ được duyệt trong lúc máy khoá riêng KHÔNG mở máy đó (mở khoá máy trước). Đổi sao lấy giờ / quỹ giờ là theo Con, không xét khoá riêng máy (máy khác của Con vẫn dùng được). Sự kiện `khoa_may` / `mo_khoa_may` (`{ten, den?}`) |
| `POST qua/:id/trao-luon {con}` | chỉ Ba Mẹ | «Trao luôn cho <Con>» (quà Ba Mẹ mua, `bm-sao-qua/03`): trao NGAY, **không trừ sao**, khỏi bước con đổi / chờ trao. Một giao dịch: phiếu 0 sao ⇒ như «Đã trao»; quà «Thêm N phút» ⇒ +N phút quỹ hôm nay. **Voucher AiiCafe ⇒ 409 `voucher_can_thanh_toan`** (mệnh giá thật, «Ba Mẹ đã trả» cần thu tiền — cổng thanh toán chưa làm, chờ Thanh); con vẫn đổi voucher bằng sao như S3. Bỏ qua điều kiện của con (chỉ cuối tuần, tối đa / tháng); vẫn giữ quà đang bật, `apCho` đúng Con (sai ⇒ 404), tồn kho (hết ⇒ 409 `het_hang`, có ⇒ trừ 1). Phiếu 0 sao này không tính vào «tối đa / tháng» của con. → `{ok, phieu, trangThai: "da_trao", phut?, saoTru: 0}`. Sự kiện `xac_nhan_qua` có `trao_luon: true` |
| `POST qua/:id/phat {con}` | chỉ Ba Mẹ (không có «Chỉ trông con») | «Phát quà cho con» (#887, `bm-sao-qua/01` v9): Ba Mẹ đứng cạnh con, **không cần máy của con**. MỘT giao dịch khoá Con: thiếu sao (`ung = giá − sao đang có`, ≥ 0) ⇒ ghi khoản `vay` `ung` sao (mục đích quà, gắn quà) rồi đổi quà trừ ĐỦ giá (sao tiêu được về 0, nợ +ung, `saoRong` âm); đủ sao ⇒ chỉ trừ giá. Phiếu ra thẳng `da_trao` (không vào hàng chờ trao), cột `redemptions.ba_me_phat / ung_sao / vay_id`. Khác `trao-luon`: **có trừ sao**, tối đa / tháng vẫn tính lần này. Hết hàng ⇒ 409 `het_hang`; voucher ⇒ 409 `voucher_can_thanh_toan`; `apCho` sai / Con khác nhà ⇒ 404. Huỷ: `POST phieu/:id/huy` trong 5 phút (`HAN_HUY_PHAT_GIAY`) hoàn đúng giá đã trừ **và** gỡ phần vay ứng (`goVay`); Con đã tiêu / trả bớt phần ứng ⇒ 409 `da_tieu`. → `{ok, phieu, trangThai: "da_trao", saoTru, ung}` |
| `GET admin/ho-tro?loc=` | cờ admin (`AIIGROW_ADMIN_ID`) | Hộp thư hỗ trợ (`bm-cai-dat/13`): mỗi gia đình một dòng, thêm `nguoi_gui` (tên người lớn gửi tin gần nhất), `cho_tu` / `cho_phut` (tin Ba Mẹ CŨ nhất chưa trả lời — «Chờ 42′»; null = đã trả lời), `gap` (chờ ≥ 30 phút), `nguoi_tra_loi` (`admin:<nhân viên>` / `admin-app:<Ba Mẹ admin>`), `cua_toi` (mình trả lời gần nhất). `loc`: `cho` (Chờ trả lời) · `da_tra_loi` · `cua_toi`; không có ⇒ tất cả, đang chờ lên đầu (gấp trước, chờ lâu trước). Lọc + xếp làm trong SQL trước giới hạn 200 dòng; `soCho`, `soGap` đếm trên cả hộp thư. Cổng web `/api/admin/ho-tro?loc=` cùng dạng. `GET admin/ho-tro/:fam` → `tin[].ten_nguoi` (tin Ba Mẹ). Trả lời: `POST admin/ho-tro/:fam {noiDung}` như cũ (kiểm toán `tra_loi_ho_tro`) |

«Sáng mai» = **6:30** (`server/lib/may-con.ts › SANG_MAI_PHUT`, trước 7:00) cho `con/:id/khoa {den: "sang"}` và `may/:id/khoa {den: "sang"}`.
Phía app (chưa sửa — 2 agent khác đang làm màn): `mobile/src/lib/hang-ngay.tsx:221` («tới 7:00») và `mobile/src/lib/khoa-may.tsx:51` («mở lúc 7:00»), `:67` («tới 7:00 sáng»).
App Ba Mẹ đã nối (logic thuần `mobile/src/lib/noi-1411.ts`, test `noi-1411.test.ts`): bảng «Khoá máy <Con>?» chọn từng máy (đủ máy ⇒ `con/:id/khoa`, một phần ⇒ `may/:id/khoa`), màn máy khoá / mở riêng (`may/[id].tsx`), xoá hồ sơ (`ho-so/[id]/xoa.tsx` — kết quả gắn máy dùng chung cho Con khác / gỡ), «Trao luôn» (`vi/qua-mua.tsx`, voucher ẩn nút), hộp thư (`admin-ho-tro.tsx` ?loc=).

## #267 Mô hình máy — một Con một máy, một Con nhiều máy, một máy nhiều Con (`server/lib/may-nhieu-con.ts`, test `may-nhieu-con.test.ts`)

Bảng nối **`device_children`** (máy ⇄ Con). Máy nối **1 Con = máy riêng**, **≥ 2 Con = máy chung** (Windows / Mac / Android: bé chọn tên + PIN,
chưa ai vào ⇒ khoá). **iPhone / iPad** (`nen` `ios` / `ipados`) chỉ nối **đúng một Con** ⇒ gán thêm bị từ chối `409 ios_mot_con`
(`message`: lý do để hiện; `toiDa: 1`). Luật đi theo Con (sao, nợ, chế độ app & web, danh sách); máy chỉ biết bé đang dùng và áp luật bé đó.

**Giai đoạn chuyển (tương thích ngược):** `devices.child_id` / `dung_chung` GIỮ, là bản sao suy ra từ bảng nối (1 Con ⇒ `child_id` = Con đó;
≥ 2 ⇒ `child_id` null + `dung_chung` true; **0 ⇒ null + true** — máy 0 Con không chạy tự do: `canChonCon`, không bé nào vào được, chờ Ba Mẹ gán). Mọi trường cũ trả ra (`con`, `dungChung`, `childName`, `mayRieng`, `canChonCon`) giữ
nghĩa cũ. Bỏ hai cột khi app Ba Mẹ đọc `conDs` thay `con`/`dungChung`, máy chủ đọc hết từ bảng nối, và mọi agent đang chạy là bản phát hành sau #267
(sớm nhất 2 bản sau). **Chuyển dữ liệu** (MỘT lần — dấu `device_children_267` ở bảng `_chuyen_doi`; mở DB lại không quét): máy riêng cũ ⇒ nối `child_id`; máy dùng chung cũ ⇒ nối **mọi Con trong nhà**;
iPhone/iPad dùng chung cũ ⇒ một Con (bé đang dùng › bé đăng nhập gần nhất › bé tạo trước). Máy cũ không phải ghép lại.
**Đổi nghĩa:** mã ghép không gắn Con (cả nhà) ở nhà chỉ có **một** Con giờ là máy riêng của Con đó (`dungChung: false`). **Con mới tạo**
chỉ tự nối vào máy 0 Con (ghép mã cả nhà khi nhà chưa có Con, không phải iPhone/iPad). #1137: máy chung (≥ 2 Con) và máy riêng KHÔNG tự thêm bé mới — Ba Mẹ tự bật ở «Máy này ai dùng?».
Gán / bỏ gán khoá dòng máy (`select … for update`) ⇒ hai lần song song không mất lần nào. Xoá Con: mã / gói cài nhiều Con (`con_ds`) bỏ bé khỏi mảng
(còn 1 ⇒ về `child_id`, rỗng ⇒ mã chưa dùng bị huỷ).

### App Ba Mẹ — `/api/m/*`
| Đường | Mô tả |
|---|---|
| `GET may/:id/con` | «Máy này ai dùng?» / «Máy cả nhà · chi tiết» → `{may{id, ten, nen, motCon, soCon, mayChung, mayRieng}, dangDung{id, ten, avatar, tu, phutHomNay}\|null, baMeDungDen, khoaMay{khoa, den}, ds[]}`. `ds` = **mọi Con trong nhà**: `{id, ten, avatar, coPin, gan, dangDung, sao, phutHomNay, lanCuoi, khoaCon{khoa, den}, mayKhac[{id, ten, nen, rieng}], ganDuoc, lyDo?}` — `sao` = số dư hiện có (`vi.ts › soDu`); `phutHomNay` = phút ghi trên máy này hôm nay; `lanCuoi` = lần cuối bé vào máy này; iPhone/iPad: Con chưa gán ⇒ `ganDuoc: false` + `lyDo`. Người trông giúp xem được |
| `POST may/:id/con {ds: string[]}` | Đặt danh sách Con dùng máy (thay toàn bộ, ≥ 1). → `{ok, them, bo, ...như GET}`. Con bị bỏ gán đang dùng máy ⇒ thả ra (phiên Con trên máy xoá, phiên chơi dừng `het_dang_nhap`). Lỗi: `[]` ⇒ 400 `can_mot_con` (muốn bỏ hẳn: gỡ máy); Con nhà khác / máy nhà khác ⇒ 404; iPhone/iPad > 1 ⇒ 409 `ios_mot_con`; Người trông giúp ⇒ 403. Sự kiện `doi_con_may {ten, ds, them, bo}` |
| `POST may/:id/con/:con/gan` · `POST may/:id/con/:con/bo` | Gán thêm / bỏ gán một Con (cùng trả + lỗi như trên). iPhone/iPad đã có Con ⇒ 409 `ios_mot_con`; bỏ Con cuối ⇒ 400 `can_mot_con` |
| `POST may/:id/gan-con {con}` (cũ) | `con` chuỗi = máy riêng của đúng Con đó (thay danh sách, như trước); `con` mảng = như `may/:id/con {ds}` |
| `POST ghep-may {conDs?: string[], con?, nen?, giongMay?}` | Ghép một máy cho **một hay nhiều** Con (`conDs`, hoặc `con` là mảng). ≥ 2 Con ⇒ máy chung; trả thêm `conDs`, `mayChung`. `nen: "ios"` + ≥ 2 Con ⇒ 409 `ios_mot_con`; `nen` trống mà máy hoá ra iPhone ⇒ lúc ghép agent chọn một Con (xem Agent). «Cài giống máy trước» chép cho từng Con. `GET ghep-may/:ma` thêm `conDs` (đã ghép ⇒ Con thật nối với máy) |
| `GET tuan-thu` · `GET may/:id/tuan-thu` | mỗi máy thêm `khoaMay{khoa, den}` (trước thiếu), `khoaBe[{id, ten, den}]` (#772: bé trên máy đang bị khoá THEO BÉ),  `conDs[{id, ten, avatar}]`, `dangDung{id, ten, avatar}\|null` (máy riêng = Con của máy), `soCon`, `motCon`, `baMeDungDen`. `may/:id/tuan-thu` thêm `tungCon` (phần tử `ds` của `GET may/:id/con`, chỉ Con đã gán) và sự kiện `doi_con_may`, `khoa_may`, `mo_khoa_may`, cùng `khoa_ngay` / `mo_lai` (khoá theo bé) của bé đang gắn với máy |
| `GET con/:id` | `may[]` = máy **nối với Con** (trước: máy riêng + mọi máy dùng chung của nhà); mỗi máy thêm `conDs`, `soCon`, `motCon` |

**Khoá:** theo máy = `POST may/:id/khoa` (mọi Con trên máy đó; máy riêng khác vẫn dùng) · theo Con = `POST con/:id/khoa` (mọi máy của Con; máy chung
chỉ khoá lúc Con đó đang dùng, bé khác vẫn vào). Không đổi đường — test `may-nhieu-con.test.ts` khoá hành vi.

### Agent / Con — `/api/device/*`
| Đường | Mô tả |
|---|---|
| `GET\|POST ho-so` (bí danh `nguoi-dung`) | `con[]` chỉ gồm Con **nối với máy**, mỗi bé thêm `sao` (số dư hiện có). Thêm `mayChung`, `soCon`, `tenMay`, `motCon` |
| `POST dang-nhap-be` · `POST chon-con` · `POST quen-pin` | Con không nối với máy ⇒ 404 `khong_thay`. **«Đổi người»**: bé mới vào ⇒ phiên Con của bé trước trên máy xoá + phiên chơi của bé trước trên máy dừng (`het_dang_nhap`) — phút bé trước dừng tính |
| `POST dang-xuat` / `khoa-lai` | như cũ + phiên chơi của bé vừa ra trên máy dừng |
| header `X-Phien-Con` | chỉ có hiệu lực khi Con của phiên nối với máy (phiên của bé không gán ⇒ bỏ qua, như không gửi) |
| `POST ghep {ma, nen, tenMay, maMay?, con?}` · `POST ghep-goi {token, nen, tenMay, maMay?, con?}` | → thêm `conDs[{id, ten, avatar}]`; `dungChung` = nối ≠ 1 Con. iPhone/iPad với mã / gói cài cho nhiều Con: thiếu `con` (hoặc `con` không trong danh sách) ⇒ 409 `ios_mot_con` `{conChon[{id, ten, avatar}], canChon: true}` — mã / gói **không** bị đốt; agent hỏi chọn bé rồi gửi lại kèm `con`. `maMay` trùng máy đã ghép (#1336, `lib/may-trung-ma.ts`): cùng nhà mà khác Con hoặc khác tên máy lúc ghép ⇒ giữ cả hai máy; còn lại máy cũ rời danh sách (token 401), nhưng nếu token cũ còn gọi tới sau khi máy mới đã đồng bộ và quá 5 phút từ lúc ghép (= máy khác cài từ cùng ảnh Windows) thì máy chủ đưa máy cũ lại đúng nhà, đúng Con, giữ token |

**Xoá hồ sơ Con (`POST con/:id/xoa`) từ #267:** bé bỏ khỏi mọi máy. Máy còn Con khác ⇒ giữ (máy chung còn ≥ 2 Con vẫn chung). Máy riêng của bé ⇒ nối mọi
Con còn lại (còn một Con ⇒ máy riêng Con đó) và nằm trong `mayChuyenDungChung`; iPhone/iPad riêng của bé mà nhà còn ≥ 2 Con ⇒ chưa nối ai (máy khoá,
Ba Mẹ chọn ở `may/:id/con`; trong lúc đó máy khoá, `canChonCon` true).

### #1005 Máy chung tự đăng xuất bé khi không dùng N phút (`server/lib/tu-dang-xuat.ts`, `pin-be.ts › roiMay / xetMatKetNoi`; test `tu-dang-xuat-1005.test.ts`)

Chỉ áp cho **máy chung** (nối ≥ 2 Con, Windows / Mac / Android). Máy riêng một bé, iPhone/iPad: không đổi gì. «Ba Mẹ đang dùng máy» (mở bằng mã) không áp (đã có hạn riêng).
Cấu hình theo máy: cột **`devices.tu_dang_xuat_phut`** (int; `null` = mặc định **10**, `0` = tắt). Lựa chọn: Tắt · 5 · 10 · 15 · 30 · 60.

| Đường | Mô tả |
|---|---|
| `POST /api/m/may/:id/tu-dang-xuat {phut: 0\|5\|10\|15\|30\|60}` | Ba Mẹ đặt N (0 = tắt) → `{ok, tuDangXuatPhut}`; ghi sự kiện `doi_tu_dang_xuat {phut, truoc}`; đánh thức máy (long-poll) như mọi POST. Lỗi: giá trị khác ⇒ 400 `phut_sai` · máy riêng / iPhone / iPad ⇒ 400 `khong_ap_dung` · máy nhà khác ⇒ 404 `khong_thay` · Người trông giúp ⇒ 403 `chi_xem` |
| `GET /api/m/may/:id/con` | thêm `tuDangXuatPhut` (số, đã áp mặc định 10; 0 = tắt) · `dangDung` thêm `tuGio` («HH:MM» theo múi giờ nhà, chỉ máy chung) |
| `GET /api/m/tuan-thu` | `dangDung` của máy chung thêm `tu` (ISO, lúc bé vào) + `tuGio` («HH:MM» giờ nhà) — app ghi «<bé> đang dùng từ 14:05» |
| `POST /api/device/dong-bo` · `GET\|POST /api/device/ho-so` | thêm **`tuDangXuat: {phut, hoiTruocGiay: 60} \| null`** (null = máy riêng / iPhone / Ba Mẹ đặt Tắt). **Agent gặp máy chủ cũ không có trường này trên máy chung ⇒ dùng mặc định 10 phút** |
| `POST /api/device/dang-xuat {lyDo?}` | `lyDo` ∈ `khong_dung` (không thao tác N phút) · `khoa_man` (khoá / tắt màn hình) · `ngu` (máy ngủ — gửi khi thức dậy). Hành vi đăng xuất y như cũ (xoá phiên Con của máy, dừng phiên chơi `het_dang_nhap`); khác ở sự kiện: **`tu_dang_xuat {lyDo, phutDung}`** cho bé vừa ra (thay `dang_xuat_may`). `lyDo` ngoài danh sách / không gửi ⇒ như bé tự bấm (`dang_xuat_may`). Máy chủ cũ bỏ qua body ⇒ tương thích. Mất mạng ⇒ agent vẫn đăng xuất tại máy, xếp hàng lệnh gửi khi có mạng |

**Hộp «Con còn dùng không?» (agent):** hiện khi còn `hoiTruocGiay` (60 giây) trước hạn; nút «Con vẫn đang dùng» (đếm lại từ đầu), dòng «Tự đăng xuất sau 0:59».
Bé chạm chuột / phím / màn hình cũng tính là còn dùng. Hết giờ ⇒ về màn «Ai đang dùng máy?».

**Lưới an toàn phía máy chủ:** máy chung **im** (không gọi máy chủ — `devices.last_seen`, hoặc lúc bé vào nếu muộn hơn) quá **N + 2 phút** mà còn ghi bé đang dùng
⇒ coi như bé đã ra: `tuan-thu`, `con/:id`, `may/:id/con` không còn «đang dùng». Lời gọi kế tiếp của máy (bất kỳ đường `/api/device/*` nào có token) đăng xuất bé TRƯỚC khi
xử lý (`roiMay` với `lyDo: mat_ket_noi`, `phutDung` tính tới lần liên lạc cuối) ⇒ `dong-bo` trả `nguoiDung: {loai: "chua"}`. N = 0 (Tắt) ⇒ không áp.
`mat_ket_noi` chỉ máy chủ dùng — agent gửi giá trị này ⇒ như bé tự bấm.

## Sổ sao 15/11 — vay sao, số dư âm, 1 sao = 1 phút «Tính phút», bỏ quỹ ngày + ngoại lệ (#263–#266; `server/lib/so-sao.ts`, test `so-sao.test.ts`)

> **#903 — BỘ SỐ `so` (một nguồn, 01/12).** Mọi phản hồi có số sao / phút chơi của một Con đều mang khoá `so`, dựng ở MỘT chỗ
> (`server/lib/bo-so.ts` › `boSoTuQuy`, công thức `server/lib/quy-doi-sao.ts` › `tinhBoSo`). App / khay / agent chỉ HIỂN THỊ `so`, không tự tính lại:
> ```json
> { "sao": 49, "no": 0, "saoVayChuaTieu": 0, "daChoi": 7, "saoTru": 7, "phutChoiDuoc": 38, "saoBiGiu": 11, "lyDo": "gioi_han_ngay",
>   "gioiHanNgay": 45, "conNgay": 38, "hetSao": false, "choiDuoc": true,
>   "cau": { "sao": "49 sao", "phut": "hôm nay chơi được 38 phút (theo giới hạn giờ chơi)",
>            "con": "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", "daChoi": "Hôm nay đã chơi 7 phút · −7 sao", "no": null } }
> ```
> `sao` = sao khả dụng (con số «N sao» ở mọi màn) · `phutChoiDuoc` = phút chơi được LÚC NÀY = min(sao, phần còn của giới hạn ngày / lượt) ·
> `daChoi` = `saoTru` = sao đã trừ vì chơi hôm nay (ngày theo múi giờ gia đình) · `lyDo` (`het_sao` | `het_gio_ngay` | `dang_nghi` | `gioi_han_ngay` |
> `gioi_han_luot` | null) giải thích vì sao phút < sao. Nơi phát: `m/gia-dinh › con[]`, `m/con/:id` (+ `/vi`, `/vi-sao`, `/quy`, `/gio-choi`, `/hom-nay`),
> `m/may/:id/con › ds[]`, `m/yeu-cau/:id`, kết quả cho vay / tặng / hoàn tác; `kid/sao`, `kid/quy`, `kid/nha`, `kid/toi`, `kid/cua-hang`;
> `device/hoc-vien/tong-quan`, Policy `dong-bo › sao.so`, `chon-con › con[]`. Trường cũ giữ cho bản đã phát và LUÔN khớp `so`: `sao` / `soDu` /
> `saoTieuDuoc` = `so.sao`; `phutCon` (trong khối `sao` / `soSao` của máy Con) / `quy.conPhut` / `phutChoiDuoc` = `so.phutChoiDuoc` (đã kẹp — KHÔNG phải số sao);
> `phutChoiHomNay` / `soHomNay.daChoi` = `so.daChoi`. Test bất biến: `server/lib/bo-so.test.ts`.


**Mô hình.** Sổ cái `points`. Tổng delta = **sao tiêu được** (≥ 0, = phút «Tính phút» còn chơi). **Nợ** = tổng delta loại `vay` + `tra_no` (≥ 0, không trần).
**Số dư Con thấy `sao` = sao tiêu được − nợ** — ÂM khi đang nợ. Ví dụ: 0 sao, vay 30 ⇒ `sao` 0 / `phutCon` 30 / `no` 30; tiêu hết ⇒ `sao` −30;
nhiệm vụ +10 ⇒ trả nợ trước ⇒ −20; +30 ⇒ +10. **Hết sao** (`hetSao`) = sao tiêu được ≤ 0 (số dư ≤ 0 và không còn sao vay chưa tiêu) ⇒ máy khoá nhóm «Tính phút».
- `points.loai` mới: `vay` (+N Ba Mẹ cho vay, −N hoàn tác) · `tra_no` (−N sao kiếm được trả nợ; +N khi hoàn tác duyệt nhiệm vụ đã trả nợ) · `choi` (−N phút
  Tính phút, một dòng «Chơi Roblox 20 phút» gom các nhịp liền nhau ≤ 10 phút) · `khoi_dau` (sao tặng khởi đầu) · `qua_phut` (quà «Thêm N phút» đã trao = +N sao).
  Khoản trả nợ: mọi khoản cộng trừ `vay`, `hoan`, `qua_phut`, `khoi_dau`.
- **Trừ phút**: app / web luật `giai_tri` («Tính phút») — phút agent báo thêm trong `dong-bo` (`usage`), giây trang web (`web/lich-su`), nhịp phiên
  (`phien/nhip`, nhịp Windows), bù offline (`phien/bu`) — đều qua MỘT đồng hồ cửa sổ mỗi Con (bảng `choi_tru`): một lần báo `d` phút lúc `t` = chơi
  trong (t − d, t]; phút trừ thêm = d − phút đã tính (mọi kênh) trong cửa sổ đó ⇒ 2 máy chơi song song không trừ đôi, chơi nối tiếp / kênh báo thưa không
  mất phút. Phần lẻ cộng dồn, đủ 1 phút trừ 1 sao. Hết sao thì dừng trừ (không tự ghi nợ). Chỉ phút HÔM NAY mới trừ (usage ngày cũ gửi bù chỉ ghi báo cáo).
  «Không tính phút» (`hoc`), chế độ «Mở hết», lúc «Ba Mẹ đang dùng máy» (mã mở máy) ⇒ không trừ. Mã mở máy giữ nguyên, không trừ sao.
- **iPhone/iPad** (`nhip {phienBan, clientTime, ios: {phutDaDung, …}, phutBoiMa?}`, `lib/ios-may.ts › luuIosNhip / truSaoIos`): `ios.phutDaDung` = phút app «Tính phút» CỘNG DỒN hôm nay trên máy; agent-ios ≥ 0.2.0 đã BỎ phút lúc mở bằng mã ⇒ máy chủ không trừ `phutBoiMa` lần nữa (chỉ cộng dồn vào `devices.status.ios.boiMaHomNay`). Chỉ trừ cho agent MỚI — nhận ra qua trường `phutBoiMa` (Swift bỏ trường khi nil, nên chỉ có khi > 0) hoặc `phienBan` `ios-x.y.z` ≥ 0.2.0; agent cũ không trừ (khoá tại máy như trước). Phút trừ = phần tăng so với MỐC (`status.ios.mocPhut/mocLuc`) cùng ngày (giờ gia đình), cho BÉ ĐANG DÙNG của nhịp, qua cùng đồng hồ cửa sổ (không trừ đôi với máy khác), dòng sổ «Chơi <tên máy> N phút» (ref `choi:<ngày>:ios:<id máy>`). Chỉ lấy mốc, không trừ: agent cũ · không có bé · Ba Mẹ đang dùng máy (`ba_me_den`) · Mở hết · lần đầu · số giảm (cài lại) · qua nửa đêm mà máy còn báo tổng hôm qua (ngày theo `clientTime` khác ngày gia đình, hoặc `phutDaDung` > phút từ nửa đêm + 1). Phần tăng kẹp ≤ thời gian thật từ mốc (hoặc nửa đêm) + 1 phút. Đọc mốc + trừ + ghi mốc trong MỘT giao dịch khoá dòng máy (`for update`) ⇒ nhịp song song không trừ đôi; trừ lỗi ⇒ mốc giữ nguyên, lần sau trừ lại. Trừ TRƯỚC khi dựng chính sách ⇒ `chinhSach.sao` của chính lượt nhịp đó đã mới.
- **Máy chung**: `dong-bo` `usage[].con` (agent mới) = bé của dòng, `phut` = TỔNG CỦA BÉ đó (gửi cả lúc «Đổi người» để chốt phút bé trước). Dòng không
  `con` (agent cũ) = bé đang dùng, phần = tổng máy − các bé khác, phút trừ kẹp ≤ thời gian bé đó đã đăng nhập máy.
- **Mở bằng mã offline (agent mới gửi — CHƯA agent nào gửi)**: `dong-bo {phutBoiMa}` = phút «Tính phút» dùng lúc máy mở bằng mã kể từ lần đồng bộ trước ⇒
  trừ khỏi phút tính sao của bé đang dùng; `phien/bu {…, boiMa: true}` ⇒ phần bù không trừ sao. Agent cũ không gửi ⇒ phút lúc mở bằng mã vẫn bị trừ.
- **Bỏ quỹ ngày**: tham số `quy_ngay_thuong`, `quy_cuoi_tuan`, `phut_10_sao`, `doi_sao_bat`, `doi_sao_toi_da_ngay`, `cho_xin_them_gio`, `ngoai_le_*`
  bỏ khỏi bảng tham số; migration `SCHEMA_SAO` (chạy lại được) XOÁ chúng khỏi `children.cau_hinh` / `families.cau_hinh` (không quy đổi thành sao).
- **Bỏ ngoại lệ** (`lib/ngoai-le.ts` gỡ): không ghi `exceptions`, không cảnh báo «ngoại lệ», Policy `ngoaiLe` luôn `[]`. Ngoại lệ còn hiệu lực lúc nâng cấp
  (≤ 240 phút) **kết thúc ngay** ở migration (`grants.den = now()`), KHÔNG quy thành khoản vay (không tạo nợ Ba Mẹ chưa đồng ý).
- **Sao khởi đầu**: tạo Con qua `POST con` / `POST thiet-lap` tặng `saoKhoiDau` ∈ {0, 20, 30, 60} (không gửi ⇒ 30; sai ⇒ 400 `sao_khoi_dau_sai`), một lần.

### App Ba Mẹ — `/api/m/*`
| Đường | Mô tả |
|---|---|
| `GET gia-dinh` · `GET con/:id` · `GET con/:id/vi` | mỗi Con thêm `sao` (âm được), `no`, `phutCon`, `saoVayChuaTieu`, `hetSao`, `canhBaoNo` (nợ > 200), `tongVay`, `daTraNo`; `soDu` = sao tiêu được (≥ 0). Ở `gia-dinh`, `phutChoi` = phút «Tính phút» đã trừ sao hôm nay (số nguyên, #700 — cùng số `phutChoiHomNay`; phút lúc «Mở hết» không trừ sao nên không tính) |
| `GET con/:id/vi-sao[?gioiHan=50]` | Ví sao: `{ten, sao, no, phutCon, saoVayChuaTieu, hetSao, canhBaoNo, tongVay, daTraNo, saoGiu, tyLe {sao:1, phut:1}, phutChoiHomNay, cau {soDu: "−20 sao", phut: "còn 30 sao = 30 phút chơi", no: "Đang nợ Ba Mẹ 20 sao · sao nhiệm vụ trả nợ trước" \| null}, bayNgay {saoKiem, saoVay, lanVay, saoTraNo, saoTieu, saoTieuChoi, saoTieuQua, phutChoi}, lichSu[{id, delta, loai, kieu: vay\|hoan_vay\|tra_no\|choi\|nhiem_vu\|qua\|khoi_dau\|ba_me\|khac (cùng bảng với `kid/sao`; trước 15/11 tối: doi_qua\|kiem\|tru), lyDo, nguoi, tenNguoi, luc}]}` |
| `GET con/:id/cho-vay/xem-truoc?soSao=15` | Bảng «Cho vay sao»: `{ten, soSao, mucVay [10,15,30], macDinh 15, sao, no, phutCon, …, noSau, cau: "= 15 phút chơi hoặc đổi quà · Bảo Anh sẽ nợ 35 sao", nhacNo: "Bảo Anh đã nợ quá 200 sao (đang nợ 220)" \| null (chỉ khi ĐANG nợ > 200), seCanhBao}` |
| `POST con/:id/cho-vay {soSao: 1–1000, mucDich?: choi\|qua, quaId?}` | Cho vay ⇒ `{id (khoản vay — để Hoàn tác), soSao, sao, no, phutCon, saoVayChuaTieu, hetSao, canhBaoNo: {cau, no, vuotMoc} \| null}`. Nhật ký `cho_vay {so_sao, muc_dich, no_truoc, no_sau}`. Không chặn khi nợ lớn |
| `POST vay/:id/hoan-tac` (= `them-gio/:id/hoan-tac`) | Trong 60 giây, đúng người cho (409 `het_hoan_tac`). Rút x = min(khoản vay, nợ còn, sao tiêu được) — phần chưa tiêu, chưa được trả nợ; nợ không âm, sao Con tự kiếm không mất. x = 0 ⇒ 409 `da_tieu`. → `{ok, soSaoHoan, tron, sao, no, phutCon, …}`. Rút trọn ⇒ lời xin vay về «chờ» + gỡ cảnh báo nợ của khoản đó; lần vay rút trọn không tính vào `lanVay` |
| `GET yeu-cau/:id` | thêm `laVay, soSao, mucDich, qua {id, ten, diem} \| null, sao, no, phutCon, hetSao, canhBaoNo`; `xemTruoc` = như `cho-vay/xem-truoc`. `ngoaiLeTheoNguoi` luôn `[]` |
| `GET yeu-cau/:id/xem-truoc[?soSao=]` | lời xin vay ⇒ như `cho-vay/xem-truoc` + `mucCanhBao` (`manh` khi đang nợ > 200, không thì `khong`), `soTuan`/`soThang` 0 (cũ) |
| `POST yeu-cau/:id/dong-y {soSao?}` | lời xin vay (và `them_gio`/`ngoai_le`/`ngoai_gio` cũ) ⇒ cho vay `soSao` (mặc định số Con xin; `phut` cũ cũng nhận) ⇒ `{ngoaiLe: false, grantId (= id khoản vay), vay}`. `truDiem` bỏ qua |
| `GET con/:id/bao-cao` | `tuanNay`/`tuanTruoc` thêm `saoKiem, saoVay, lanVay, saoTieu, saoTieuChoi, saoTieuQua, saoTraNo, xinVay {so, cho}`; `ngoaiLe` (cũ) = số lần cho vay; chú giải «Ba Mẹ cho <Con> vay N lần · S sao». CSV thêm 4 dòng sao |
| `GET nhat-ky?ca-nha=1` | thêm `choVay {so, sao, theoNguoi[{ten, so, sao}]}` (hoàn tác trừ lại); dòng «Bà Hoa cho vay 30 sao» (nhãn «Cho vay»), «Xin vay 15 sao»; không còn «Ngoài quy tắc». `ngoaiQuyTac` (cũ) = số lần cho vay |
| `GET thong-bao` · cài đặt | nhóm mới `canh_bao_no` «Cảnh báo nợ» (công tắc trong `tat[]`: tắt ⇒ vẫn có dòng, không đẩy). Dòng «<Tên> đã nợ quá 200 sao (đang nợ 220)» (alert `no_qua_1000`, mức `chu_y`) — MỖI khoản vay mà nợ sau vay > 200 (NGUONG_NO, hạ từ 1.000 ở #781): lần vượt mốc «<Tên> đã nợ quá 200 sao (đang nợ N)», các lần cho vay thêm sau đó «<Tên> vẫn nợ quá 200 sao · <Mẹ> vừa cho vay thêm 15 sao (đang nợ N)» (`chiTiet.vuot_moc` phân biệt). Dòng «Mẹ đã cho Bảo Anh vay 15 sao». Đẩy thật: hạ tầng push vẫn CHỜ THIẾT BỊ — `day` của dòng là quyết định đẩy |
| `POST con {…, saoKhoiDau?}` · `POST thiet-lap {…, saoKhoiDau?}` | tặng sao khởi đầu; `thiet-lap` bỏ qua `gioChoi`, tóm tắt trả `saoKhoiDau`, `gioChoi {null, null}` |

### Màn Con `/api/kid/*` + khay `/api/device/hoc-vien/*` + agent
| Đường | Mô tả |
|---|---|
| `GET sao[?gioiHan=20]` | `{sao, no, phutCon, saoVayChuaTieu, hetSao, canhBaoNo, cau {soDu, phut, no}, mucVay [10,15,30], vayMacDinh 15, phutChoiHomNay, lichSu[], appHomNay[]}` — **lichSu** (cùng sổ với `m/con/:id/vi-sao`, mới nhất trước, tối đa 100): `{id, loai (points.loai), kieu: vay\|hoan_vay\|tra_no\|choi\|nhiem_vu\|qua\|khoi_dau\|ba_me\|khac, sao (+/−), luc, chuThich ("Ba Mẹ cho vay 15 sao · chơi", "Trả nợ 5 sao · …", "Chơi Roblox 20 phút"), tenNguoi}` (`qua` = đổi quà / voucher / hoàn quà / quà phút; `ba_me` = Ba Mẹ cộng-trừ tay). **appHomNay** (màn «Đang chơi», «Roblox 30 phút · −30 sao»; nhiều phút trước, đủ mọi mục): `{ten, muc, kieu: app\|web, phut, nhom: tinh_phut\|khong_tinh_phut, sao (đã trừ hôm nay, ≥ 0), dangMo, may}` — phút gộp mọi máy của Con (như «đã dùng gì» của Ba Mẹ); `sao` = tổng dòng `choi` hôm nay của mục đó (Không tính phút / Mở hết / mở bằng mã ⇒ 0). iPhone/iPad của bé (máy một bé — #267; Apple không lộ tên app) ⇒ một dòng `{ten: "App trên iPad của Bảo Minh", muc: "ios:<id máy>"}` từ `ios.phutDaDung`. Dòng sổ không mục / máy đã gỡ ⇒ dòng cuối `{ten: "Khác", muc: ""}` ⇒ tổng `sao` = `phutChoiHomNay`. **phutChoiHomNay** = sao «Tính phút» đã trừ hôm nay |
| `POST xin-vay {soSao?: 15, mucDich?: choi\|qua, quaId?, loiNhan?}` | = `POST yeu-cau {loai: "vay_sao", soSao, mucDich, quaId, lyDo}` ⇒ `{id, trang_thai: "cho", soSao, mucDich}`. Giới hạn chờ / ngày như mọi lời xin |
| `POST yeu-cau {loai: vay_sao \| them_gio \| ngoai_le \| ngoai_gio, soSao \| phut}` | 1–1000 sao (`so_sao_sai`). Loại cũ giữ nguyên `loai` (máy cũ đọc được), `phut` = số sao. Không còn 409 `chi_ngoai_le` / `khong_cho_xin` |
| `GET quy` | thêm `soSao` + `cau`; `sao` = số dư Con thấy (âm được); `phutDoiDuoc` = phút còn; `ngoaiLe` `[]`; `yeuCauCho` gồm `vay_sao` (+ `muc_dich`) |
| `POST doi-sao` | (cũ) không trừ gì ⇒ 200 `{phut: 0, sao: 0, soDu, conPhut, daBo: true}` |
| `GET tong-quan` (khay) | `sao` = số dư Con thấy (âm được); thêm `soSao {…, cau}` |
| Policy `dong-bo` / `nhip` / chính sách chung | thêm `sao {sao, no, phutCon, saoVayChuaTieu, hetSao, canhBaoNo, cau}` (null = máy dùng chung chưa chọn Con). `windows.sao` = số dư Con thấy (âm được). `windows.playOfflineMinutes` ≤ sao tiêu được |

**Tương thích agent / app cũ (tới khi bản mới phát hành).** `quy.conPhut` = sao tiêu được; `quy.ngayPhut` = 0, `quy.themPhut` = conPhut + daDung,
`quy.daDung` = max(phút Tính phút đã dùng hôm nay, phút đã trừ sao) ⇒ agent cũ tính «còn» = ngayPhut + themPhut − daDung − phút đếm thêm sau đồng bộ = đúng
số sao. `soDu` (Policy, ví, `toi`) = sao tiêu được (không âm). `windows.quyConPhut` / `appTinhGio` theo sao (hết sao ⇒ 0 / rỗng ⇒ app Tính phút bị đóng).
`ngoaiLe` = `[]`. `quy.tyLe` {10, 10}, `quy.doiSao.bat` false, `quy.choXinThem` true. `GET con/:id/gio-choi` trả ô quỹ cố định (0); POST nhận mà không lưu gì (giờ ngủ / giờ học bỏ từ #258).
`POST con/:id/them-gio {phut}` = cho vay `phut` sao (trả thêm `quy`). Quy tắc tự động «tự đồng ý thêm 15 phút» bỏ (luôn không tự cho).

## Giới hạn giờ chơi 16/11 — tối đa mỗi ngày + mỗi lượt tối đa rồi nghỉ (#302 mục 4; `server/lib/gioi-han-choi.ts`, test `gioi-han-choi.test.ts`, chỉ thêm)

- Không phải quỹ phút miễn phí: chơi vẫn trả bằng sao (1 sao = 1 phút). Bé chơi được `min(giới hạn ngày còn lại, sao tiêu được [gồm sao vay], phút còn của lượt)`.
  Hết giới hạn ngày ⇒ khoá tới hôm sau dù còn sao. Ba Mẹ cho thêm = **cho vay sao** (không có «ngoại lệ»): sao vay hôm nay (trừ vay đổi quà) cộng vào giới hạn hôm nay và kết thúc lượt nghỉ đang chạy.
- Mỗi lượt N phút: chơi đủ N phút «Tính phút» (đồng hồ máy chủ, bảng `choi_tru`, chung mọi máy) ⇒ khoá NGHỈ đúng N phút; tự dừng ≥ N phút cũng tính là đã nghỉ. Nghỉ không trừ sao. «Mở hết» ⇒ không áp dụng.
- Cấu hình theo Con (`children.cau_hinh`: `gh_ngay_thuong`, `gh_cuoi_tuan`, `gh_moi_luot`; 0 = không giới hạn). `GET/POST /api/m/con/:id/gio-choi` nhận / trả `gioiHanNgayThuong` (10–720), `gioiHanCuoiTuan`, `phutMoiLuot` (5–240), `moTaGioiHan`, `mucGioiHan`; ngoài khoảng ⇒ 400 `gioi_han_sai`. `POST /api/m/thiet-lap` nhận cùng ba trường.
- Máy Con: Policy / chính sách chung / Windows có khối `gioiHan {apDung, ngayPhut, daChoi, conNgay, luotPhut, luotDaChoi, conLuot, dangNghi, nghiDen, nghiDenGio, hetNgay, lyDoKhoa: het_gio_ngay|dang_nghi|null, phutToiDa, cau}`.
  Agent cũ không đọc vẫn khoá đúng: `sao.phutCon` / `sao.hetSao` / `quy.conPhut` / `quyConPhut` đã kẹp theo giới hạn (`sao.saoTieuDuoc` = số sao thật; `sao.cau.phut` = câu giới hạn khi khoá vì giới hạn). `nextCheckSec` không vượt `nghiDen`.
- Phiên: `phien/xet` ⇒ `dang_nghi` («Nghỉ một chút · chơi tiếp lúc HH:MM», `nghiDen`, `moLai`) / `dat_tran_ngay`; nhịp kết thúc phiên khi đủ lượt kèm `nghiDen`. `kid/nha` có `gioiHan`.

## App & web 15/11 — «Mở hết» / «Theo danh sách», danh sách trắng 2 nhóm, lời xin 3 cách trả lời (#262 / #258; `server/lib/chan-co-ban.ts`, `che-do-chan.ts`, `yeu-cau.ts`, test `app-web.test.ts`)

**Mô hình.** Mỗi Con một chế độ `cheDo`: `theo_danh_sach` (mặc định, Con mới) | `mo_het`. Lưu ở `children.che_do_chan`.
- **Theo danh sách** = DANH SÁCH TRẮNG: chỉ app / web trong danh sách của Con mở được, ngoài danh sách ⇒ không mở, Con «Xin Ba Mẹ mở».
  Mỗi mục đúng một nhóm `nhom`: `tinh_phut` (lưu `app_rules.loai = giai_tri` — trừ sao 1 sao = 1 phút, `so-sao.ts`) | `khong_tinh_phut` (`loai = hoc` — vào thoải mái).
- **Mở hết** = không chặn gì, không tính phút (không trừ sao). Danh sách giữ nguyên («tạm nghỉ»), bật lại «Theo danh sách» là dùng tiếp.
- **Bỏ hẳn**: luật «Chặn» (`loai = chan`), màn «Luôn chặn web người lớn, cờ bạc, bạo lực», giờ ngủ, giờ học. Lưới web cấm cứng cũ (`WEB_CAM` / `WEB_LUON_CHAN`) **đã gỡ hẳn**: không còn 409 `web_cam` / «thuộc nhóm luôn chặn»; web nào
  cũng thêm được vào danh sách và Con xin được. Policy vẫn trả `webLuonChan: []` cho agent cũ.
- **Giờ ngủ «tắt»** = khung `tu = den` ({00:00, 00:00}) — mọi chỗ đọc khung (máy chủ `chuyen-doi.ts`, `quy-gio.ts`, `agent-windows.ts`; agent Android / iOS / Windows) coi là RỖNG. Luật nền tảng gửi `cauHinh.ngu: null`, Windows `netUserTimes: "M-Su,00:00-24:00"`.
- **`loai_tru`**: luật riêng một Con đè luật cả nhà cùng mục = «không có trong danh sách của Con này»; mọi chỗ đọc coi như chưa xếp. Tham số `web_chi_cho_phep` bỏ.
- **Chuyển dữ liệu** (`SCHEMA_APP_WEB`, chạy lại được): `che_do_chan` `chi_app_duoc_phep` / null ⇒ `theo_danh_sach`; XOÁ mọi luật `chan`; mục «Cho phép» cũ
  (`hoc` + nhom `cho_phep`) / Học ⇒ Không tính phút, Giải trí ⇒ Tính phút (không đổi dữ liệu — cùng `loai`); bỏ `lich.ngu` + `lich.hoc`; `requests.loi_nhan`;
  `requests.trang_thai` thêm `bo_qua`.

### App Ba Mẹ — `/api/m/*`
| Đường | Mô tả |
|---|---|
| `GET con/:id` · `GET con/:id/thiet-lap` | thêm `cheDo: theo_danh_sach\|mo_het`; `cheDoChan` (cũ) = `chi_app_duoc_phep\|mo_het`. `lich.ngu` luôn `{00:00, 00:00}` (tắt), `lich.hoc` null |
| `POST con/:id/che-do {cheDo}` (= `che-do-chan`) | `mo_het` \| `theo_danh_sach` (cũ `chi_app_duoc_phep` vẫn nhận) ⇒ `{cheDo, cheDoChan, ten: "Mở hết"\|"Theo danh sách"}`. Sai ⇒ 400 `che_do_sai` |
| `GET con/:id/danh-sach` | Màn «App & web» / «App của <Con>» / «Web của <Con>»: `{con {id, ten}, cheDo, cheDoChan, tenCheDo, tamNghi (= Mở hết), app {tinhPhut[], khongTinhPhut[]}, web {tinhPhut[], khongTinhPhut[]}, soMuc {app, web, tinhPhut}, dangXin[{id, loai, kieu: app\|web, muc, ten, lyDo, luc, may}], boQua {so}, nhom[{ma, ten}]}`. Mỗi hàng: `{ten, kieu, nhom, muc[] (mọi định danh của app: exe / bundle / gói / tên miền đi kèm), phutHomNay (nhóm Tính phút = số sao đã trừ hôm nay), theoCaNha, choKhop?}` — `choKhop` = app thêm theo tên, máy chưa báo app trùng tên |
| `POST con/:id/danh-sach {nhom, ma? \| ten? \| muc?, kieu?}` hoặc `{ds: [...]}` | Thêm (đã có ⇒ đổi nhóm). `ma` = app trong lưới (`GET app-goi-y`); `ten` không `muc` = «Thêm app khác» theo tên (khớp app thật của máy, chưa thấy ⇒ chờ khớp); `muc` = tên miền / link (`kieu: web`, mọi trang con theo cùng nhóm) hoặc định danh app. ⇒ `{daDat[{ten, muc[], nhom}], choKhop[ten]}`. Lỗi `nhom_sai`, `ten_mien_sai`, `he_thong` 409 |
| `POST con/:id/danh-sach/doi {muc: string \| string[], nhom, ten?}` | Đổi nhóm một hàng (gửi đủ `muc[]` của hàng). `ten` = hàng `choKhop`. ⇒ `{muc[], nhom}`; không còn mục ⇒ 404 |
| `POST con/:id/danh-sach/bo {muc: string \| string[], ten?}` | «Bỏ khỏi danh sách» (Con xin lại được). Luật cả nhà ⇒ ghi luật riêng `loai_tru` cho Con này (luật cả nhà GIỮ cho máy dùng chung chưa chọn Con + Con khác + Con tạo sau); thêm lại ⇒ luật riêng đè. ⇒ `{bo}` |
| `POST yeu-cau/:id/dong-y {nhom: tinh_phut\|khong_tinh_phut, loiNhan?}` | Lời xin app / web ⇒ thêm LÂU DÀI vào danh sách của Con, đúng nhóm (app: tên thật máy báo). ⇒ `{ngoaiLe: false, nhom, muc}`. Không gửi `nhom` ⇒ đường cũ (`phanLoai`, `phamVi`): `vinh_vien` = đã thêm; `lan_nay`/`hom_nay` = chỉ MỞ TẠM ⇒ `{moTam {den, phut}, muc}`, Con thấy `ketQua: mo_tam` («Ba Mẹ cho mở N phút»), không phải «đã thêm» |
| `POST yeu-cau/:id/bo-qua {loiNhan?}` | «Bỏ qua» — chỉ lời xin `mo_web` / `cai_app` (khác ⇒ 409 `khong_bo_qua`): không ghi gì vào danh sách, không chặn thêm, xin lại được ⇒ `{ok, trangThai: "bo_qua", hoanTacDen}`. **Con chỉ thấy «chưa thêm» sau 60 giây** (trong 60 giây đầu `ketQua`/`status` vẫn `cho`, tin khay chưa phát) |
| `POST yeu-cau/:id/hoan-tac` (= `mo-lai`) | Trong 60 giây sau «Bỏ qua» (10 phút sau «Không cho» kiểu cũ) ⇒ lời xin về «chờ»; sự kiện `bo_qua_yeu_cau` bị thu hồi (Con không thấy gì). Quá hạn / đã trả lời lại ⇒ 409 `khong_mo_lai`; lời xin hết hạn ⇒ 409 `het_han` |
| `GET yeu-cau/bo-qua[?con=]` | «Lời xin đã bỏ qua» (30 ngày, mỗi (Con, mục) một dòng mới nhất; bỏ dòng đã vào danh sách / Con đang xin lại): `{ds[{id, con, tenCon, loai, kieu, muc, ten, lyDo, luc, nguoiBoQua, may}]}` |
| `POST yeu-cau/:id/them-luon {nhom, loiNhan?}` | «Thêm luôn» một lời xin đã bỏ qua (hoặc «Không cho» cũ; hết hạn — kể cả lời xin quá hạn còn ghi «cho» — cũng được) ⇒ thêm vào danh sách, lời xin thành `dong_y` ⇒ `{ok, nhom, muc}`. Lời xin còn chờ trong hạn ⇒ như `dong-y`. Đã thêm ⇒ 409 `da_xu_ly` |
| `GET con/:id/web` | `luat[]`, `top[]` thêm `nhom`; `cheDo`; `cheDoWeb` theo chế độ (Theo danh sách ⇒ `chi_cho_phep`) |
| `POST con/:id/web/trang {muc, nhom}` | (cũ) `trangThai` `cho_phep` = Không tính phút, `giai_tri` = Tính phút, `chan`/`mac_dinh`/`bo` = bỏ khỏi danh sách |
| `POST may/:id/ung-dung/dat {khoa, trangThai}` | `trangThai` thêm `tinh_phut` \| `khong_tinh_phut`; `chan` (cũ) = bỏ khỏi danh sách. `GET may/:id/ung-dung` mỗi app thêm `nhomDs` |
| `POST luat {loai}` | `loai` thêm `tinh_phut` \| `khong_tinh_phut`; `chan` (cũ) = bỏ khỏi danh sách (có `con` ⇒ như `danh-sach/bo`, gỡ cả mục cả nhà cho Con đó). Hoàn tác kiểu cũ `neuLoai: "chan"` (POST luat / luat/xoa) khớp khi mục đang «không có» ⇒ không 409. `GET luat` không trả luật `chan` / `loai_tru` |
| `POST app-cho-phep` · `POST thiet-lap` | `apps[].nhom`, `web[].nhom` (đè `tinhGio` cũ); `thiet-lap {cheDo}` (cũ `cheDoChan` vẫn nhận); `ngu` nhận mà không lưu; tóm tắt thêm `cheDo` |
| `GET luon-chan` | (cũ) `{nhom: [], cheDo: [{ma: theo_danh_sach\|mo_het, ten}]}` |
| `GET con/:id/bao-cao` | `tuanNay`/`tuanTruoc` thêm `phutKhongTinhPhut`, `khongTinhPhutTheoNgay[]` (ô «Giờ học» ⇒ «Không tính phút»; `phutHoc`/`hocTheoNgay` cũ = cùng số); `dungNhieu[].nhom` |
| `GET con/:id/hom-nay` | thêm `khongTinhPhut {phut}` (cả ngày, #704); `soDung` = số mục «Đã dùng» cả ngày (`dung[]` vẫn tối đa 50 dòng); `choi` thêm `daChoi, gioiHanNgay, conNgay, gioiHanGoc` (= `soHomNay`, #705); `hoc.khung` luôn null; `biChan` không còn dòng `grow_chan` («web người lớn · Grow chặn»); lời xin bị bỏ qua ⇒ `chua_cho` |
| `GET con/:id/gio-choi` | thêm `soHomNay {daChoi, gioiHanNgay, conNgay, gioiHanGoc}` (#705, `quy-gio.ts › soHomNay`): đã chơi = sao đã trừ hôm nay; giới hạn hôm nay theo thứ của giờ gia đình, đã cộng sao cho vay; còn = phần còn của giới hạn ngày; `gioiHanGoc` = giới hạn Ba Mẹ đặt cho thứ hôm nay (chưa cộng vay). Màn Ba Mẹ đọc số này, không tự tính lại |
| `GET nhat-ky?ca-nha=1` · `GET thong-bao` | dòng «Lan thêm YouTube» (nhãn «Tính phút» / «Không tính phút»), «Lan bỏ qua lời xin tiktok.com» (nhãn «Bỏ qua»), «thêm / đổi / bỏ … khỏi danh sách»; bỏ dòng «Chặn», «đổi giờ ngủ, giờ học». Sự kiện mới: `bo_qua_yeu_cau`, `them_vao_danh_sach`, `doi_nhom_danh_sach`, `bo_khoi_danh_sach`; `dong_y_yeu_cau` (app / web) thêm `gia_tri, nhom, ten_nguoi, loi_nhan` |

Quyền «Người trông giúp»: được `yeu-cau/:id/bo-qua`, `hoan-tac`, `them-luon` (như đồng ý / từ chối). Danh sách, chế độ: chỉ Ba Mẹ.

### Màn Con `/api/kid/*` + khay `/api/device/hoc-vien/*` + agent `/api/device/*`
| Đường | Mô tả |
|---|---|
| `POST xin-duyet {muc, lyDo?}` | như cũ — «Xin Ba Mẹ mở» app / web ngoài danh sách (bị bỏ qua thì xin lại được, lời xin mới) |
| `GET /api/device/yeu-cau/:id` | thêm kết quả: `ketQua: cho\|da_them\|mo_tam\|chua_them\|het_han\|huy`, `nhom` (khi `da_them`), `muc`, `tenNguoiDuyet` («Mẹ Lan»), `loiNhan`, `luc`. `status` (cũ) — `bo_qua` ⇒ `tu_choi` |
| `GET /api/kid/yeu-cau` | mỗi lời xin thêm `ketQua`, `nhom`, `loiNhan`, `tenNguoiDuyet` |
| `GET /api/kid/toi` · `GET tong-quan` (khay) | thêm `cheDo` («Hôm nay Ba Mẹ để chế độ Mở hết · không tính phút») |
| `GET tin` (khay) | tin mới: «Lan đã thêm Roblox» / «Nhóm «Tính phút» · 1 sao = 1 phút · «lời nhắn»», «Lan chưa thêm Roblox lúc này» / «Con xin lại sau được nhé» |
| Policy `dong-bo` / `nhip` | thêm `cheDo`; `cheDoChan` (cũ) giữ; `luat[]` chỉ còn `giai_tri` (Tính phút) / `hoc` (Không tính phút); `webChiChoPhep` = Theo danh sách; `webLuonChan` luôn `[]` (lưới web cứng đã bỏ); `lich.ngu` luôn `{00:00, 00:00}` (tắt), `lich.hoc` null; `quy.dangNgu`/`dangHoc` false, `phutToiNgu` 1440 |
| Chính sách chung (Android / iOS / DNS) | `ungDung.cheDo`; `ungDung.chan` luôn `[]`; `chuaXep` Theo danh sách ⇒ `chan`, Mở hết ⇒ `cho_phep`; `gioHoc` null |
| `windows` (Win / Mac) | `blockedApps` luôn `[]`; `gioNgu` tắt, `gioHoc` null; Mở hết ⇒ `mode: tu_do`, `web.chan` rỗng |

**Tương thích agent / app cũ (tới khi bản mới phát hành).** `cheDoChan` vẫn có ở Policy, chính sách chung, `con/:id`, thiết lập (`chi_app_duoc_phep` = Theo danh
sách). `chuaXep`, `webChiChoPhep`, `luat[].loai` giữ ý nghĩa cũ ⇒ agent cũ thực thi đúng danh sách trắng. Giờ ngủ «tắt» là khung `tu = den` (mọi agent đã
coi là không trúng). Đường cũ `che-do-chan`, `luat {loai: chan}`, `web/trang {trangThai: chan}`, `ung-dung/dat {trangThai: chan}`, `tu-choi`, `mo-lai`,
`gio-choi` vẫn trả lời. Lời xin bị bỏ qua: agent cũ đọc `status: tu_choi`.

## Đường Ba Mẹ đã bỏ (#568, 24/11)

Không client nào (app Ba Mẹ, agent, admin) còn gọi: `POST con/:id/dong-bang-chuoi` (app bỏ nút từ thiết kế 05/11; ngày đã đóng băng vẫn được đọc),
`POST may/:id/go-tu-xa` (dùng `POST may/:id/go`), `GET may-mat-mang` (đã nằm trong `can-de-y`), `GET may/:id/nguoi-dung` (Ba Mẹ). Nhánh `qua/mau`
cũ trong api-m.ts không bao giờ chạy tới (api-s3.ts trả lời trước) nên cũng xoá. `qua/mau` của S3 vẫn giữ.

## #1136 — «Con nghĩ còn nhiệm vụ nào con chưa làm không?» khi mở máy (`server/lib/hoi-nhiem-vu.ts`, test `hoi-nhiem-vu-1136.test.ts`)
Chỉ là nhắc nhở: không đổi luật khoá. Ba Mẹ bật theo từng bé (mặc định TẮT); máy Con hỏi mỗi lần mở máy, trên mọi máy Con.

| Đường | Ghi chú |
|---|---|
| `POST /api/m/con/:id/hoi-nhiem-vu {bat: boolean}` | → `{hoiNhiemVu}`; đổi thật ⇒ sự kiện `doi_hoi_nhiem_vu {bat}`; đánh thức máy (long-poll). `bat` không phải boolean ⇒ 400 `sai_du_lieu` · Người trông giúp ⇒ 403 |
| `GET /api/m/con/:id` | thêm `hoiNhiemVu: boolean` |
| `POST /api/device/dong-bo` · `POST /api/device/nhip` | thêm **`hoiNhiemVu: boolean`** = công tắc của bé đang dùng máy (không bé / Ba Mẹ đang dùng ⇒ `false`). Máy chủ cũ không có trường ⇒ coi như `false` |
| `GET /api/kid/toi` | thêm `hoiNhiemVu: boolean` |
| `POST /api/device/hoi-nhiem-vu` · `POST /api/kid/hoi-nhiem-vu` | `{luaChon: "co_viec"\|"chac_khong"\|"lam_tren_may"\|"de_sau", noiDung?, luc?: ISO, ma?: string, con?: id}` → `{ok, id}`. `co_viec` cần ≥ 5 chữ ⇒ không đủ 400 `noi_dung_ngan` (một chữ = dãy liền `[\p{L}\p{M}\p{N}]+` sau `normalize("NFC")` — dấu câu / khoảng trắng không tính; máy Con mọi nền đếm y như vậy rồi mới gửi `co_viec`). `ma` (một lần) gửi lại ⇒ cùng `id`, không ghi đôi. `luc` = giờ con trả lời (gửi bù khi mất mạng; tương lai / quá 7 ngày ⇒ giờ máy chủ). Device: `con` (bé đã trả lời, nối với máy) thắng bé đang dùng máy — câu gửi bù không bị ghi sang bé đăng nhập sau; không `con` ⇒ bé đang dùng máy; không ai ⇒ 409 `chua_chon_con`. Kid: `con` khác bé của phiên ⇒ 409 `khac_con` (máy giữ lại, gửi khi bé đó vào). Ghi sự kiện `tra_loi_nhiem_vu {lua_chon, noi_dung, ten (tên máy), ma}` ⇒ Nhật ký của bé (nhãn «Lúc mở máy») |

Lựa chọn: `co_viec` = con ghi nhiệm vụ còn lại (≥ 5 chữ) · `chac_khong` = «Có, con chắc» · `lam_tren_may` = «Có, con làm trên máy» · `de_sau` = «Thôi, để con hoàn thành trước đã» (chỉ đóng màn nhắc).
