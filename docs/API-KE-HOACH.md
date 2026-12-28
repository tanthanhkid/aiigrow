# «Kế hoạch của con» — hợp đồng API (#1461)

Con tự lập kế hoạch 1 ngày / 1 tuần / 1 tháng, gửi Ba Mẹ duyệt. Mã: `server/lib/ke-hoach.ts` · test: `ke-hoach.test.ts`, `ke-hoach-pg.test.ts`.
Làm bài (nộp từng lượt, chặn theo hạn), chọn lại, xoá kế hoạch: #1464, **chưa có** đường nào ở đây.

Lỗi: `{ "error": "<mã>", "message": "<câu tiếng Việt cho người dùng>" }` + HTTP status. Ngày là chuỗi `YYYY-MM-DD` theo **múi giờ gia đình**; mốc giờ là ISO UTC.

## Trạng thái

| `trangThai` | Nghĩa | Con | Ba Mẹ |
|---|---|---|---|
| `nhap` | Nháp (`ban` = 0) | sửa, gửi | không thấy |
| `cho_duyet` | Chờ duyệt | sửa rồi gửi lại | duyệt, bỏ bớt, nhờ sửa |
| `can_sua` | Ba Mẹ nhờ sửa (`loiNhan`, việc `canSua`) | sửa rồi gửi lại | chờ |
| `da_duyet` | Đã duyệt, chưa tới ngày (`batDauSau` ngày nữa) | chỉ xem | chỉ xem |
| `dang_lam` | Đã duyệt, đang trong khoảng (`conNgay` ngày, tính cả hôm nay) | chỉ xem | chỉ xem |
| `het_han` | Đã qua ngày cuối; `daDuyet` cho biết từng được duyệt hay chưa | chỉ xem | chỉ xem |

`dang_lam` và `het_han` do máy chủ tính theo ngày của gia đình lúc trả lời; app không tự tính bằng giờ máy.

## Đối tượng `KeHoach`

```json
{
  "id": "kh1", "con": "c1", "tenCon": "An",
  "loai": "tuan", "tuNgay": "2026-12-28", "denNgay": "2027-01-03", "tenKhoang": "tuần 28/12–03/01",
  "han": "2027-01-03T17:00:00.000Z",
  "trangThai": "cho_duyet", "daDuyet": false, "ban": 2, "suaDuoc": true, "batDauSau": 0, "conNgay": 7,
  "loiNhan": null, "nguoiXuLy": null, "xuLyLuc": null,
  "guiLuc": "2026-12-28T04:00:00.000Z", "taoLuc": "2026-12-28T03:00:00.000Z",
  "viec": [
    { "id": "v1", "ten": "Rửa chén", "soLan": 2, "cach": "anh", "sao": null, "baMeBo": false, "canSua": false, "nhan": "doi" },
    { "id": "v5", "ten": "Gấp đồ", "soLan": 1, "cach": "van_ban", "sao": null, "baMeBo": false, "canSua": false, "nhan": "moi" }
  ],
  "saoToiDa": null,
  "doi": {
    "them": [{ "id": "v5", "ten": "Gấp đồ", "soLan": 1, "cach": "van_ban" }],
    "doi": [{ "id": "v1", "truoc": { "ten": "Rửa chén", "soLan": 3, "cach": "anh" }, "sau": { "ten": "Rửa chén", "soLan": 2, "cach": "anh" } }],
    "bo": [{ "id": "v4", "ten": "Tưới cây", "soLan": 5, "cach": "anh" }],
    "khoang": null
  }
}
```

- `loai`: `ngay` · `tuan` (thứ Hai → Chủ Nhật) · `thang` (ngày đầu → ngày cuối tháng). `han` = hết ngày cuối (0 giờ ngày kế tiếp).
- `cach`: `anh` chụp hình · `ghi_am` thu tiếng · `van_ban` viết vài câu.
- `sao`: cho **mỗi lần làm**, có sau khi duyệt. `saoToiDa` = tổng `sao × soLan` của việc được giữ. Duyệt chưa cộng sao.
- `baMeBo: true`: Ba Mẹ bỏ việc này lúc duyệt; vẫn trả về để hiện cho con.
- `doi`: khác biệt bản đang chờ duyệt so với bản trước (`null` ở bản 1 và ở trạng thái khác); `viec[].nhan` = `moi` | `doi` | `null` để gắn nhãn.
- Đường trả **một** kế hoạch có thêm `lichSu`: `[{ "ban": 1, "luc": "…", "doi": null }, { "ban": 2, "luc": "…", "doi": { … } }]`.

## Phía Con

Điện thoại: `/api/kid/…` · máy tính, máy dùng chung: `/api/device/hoc-vien/…` (đăng nhập như các đường con khác). Hai nơi cùng hành vi. Mọi POST trả `{ "keHoach": KeHoach }` (trừ `xoa`).

| Đường | Vào | Ra |
|---|---|---|
| `GET ke-hoach?trangThai=` | | `{ moc, ds: [KeHoach] }`, mới lập trước, tối đa 200 |
| `GET ke-hoach/:id` | | `{ keHoach }` |
| `POST ke-hoach` | `{ khoa, loai, ngay, viec?, gui? }` | lưu nháp; `gui: true` ⇒ lưu và gửi luôn |
| `POST ke-hoach/:id` | `{ loai?, ngay?, viec? }` | lưu tiếp nháp (chỉ khi `nhap`) |
| `POST ke-hoach/:id/xoa` | | xoá hẳn bản nháp ⇒ `{ "ok": true }`; đã gửi ⇒ 409 `da_gui` |
| `POST ke-hoach/:id/gui` | `{ ban, loai?, ngay?, viec? }` | gửi nháp (`ban: 0`) hoặc gửi lại |

- `moc` để dựng nút chọn nhanh: `{ homNay, ngayMai, tuanNay, tuanToi, thangNay, thangToi }`; tuần / tháng là `{ loai, tuNgay, denNgay }`.
- `ngay`: một ngày bất kỳ trong khoảng muốn chọn; máy chủ tự ra ngày đầu và ngày cuối.
- `khoa`: chuỗi ngẫu nhiên (≤ 64 ký tự) app sinh **một lần khi mở màn lập**, giữ nguyên khi thử lại ⇒ bấm hai lần chỉ ra một kế hoạch, một thông báo. Lần trước đã gửi được mà app mất phản hồi: gọi lại y nguyên ⇒ 200 trả kế hoạch đó; con đã sửa thêm ⇒ 409 `da_gui` kèm `id`, `ban`, `trangThai`: app gửi tiếp nội dung đang có qua `POST ke-hoach/<id>/gui` với `ban` đó.
- `viec`: `[{ id?, ten, soLan, cach }]` — danh sách **đầy đủ** theo thứ tự hiện; gửi lại `id` của việc cũ để máy chủ nhận ra đổi / thêm / bỏ. Tên ≤ 90 ký tự, `soLan` 1–100, tối đa 30 việc.
- `ban`: số bản app đang giữ. Gửi trùng đúng nội dung vừa gửi (bấm hai lần, mất phản hồi) ⇒ 200, không tăng bản, không báo lần hai.

| Mã lỗi | HTTP | Khi |
|---|---|---|
| `loai_sai` · `ngay_sai` · `khoang_da_qua` · `khoang_qua_xa` | 400 | khoảng sai, đã qua, hoặc xa hơn 366 ngày |
| `chua_co_viec` | 400 | gửi mà không có việc nào |
| `thieu_ten` · `ten_dai` · `so_lan_sai` · `cach_sai` · `nhieu_viec` · `viec_sai` | 400 | một việc chưa đúng |
| `thieu_khoa` · `thieu_ban` | 400 | thiếu `khoa` / `ban` |
| `da_gui` (kèm `ban`; ở `POST ke-hoach` thêm `id`, `trangThai`) | 409 | lưu / xoá nháp khi đã gửi, hoặc lập lại cùng `khoa` với nội dung khác ⇒ dùng `/gui` |
| `da_duyet` | 409 | Ba Mẹ đã duyệt, không sửa được nữa |
| `het_han` | 409 | đã qua ngày cuối |
| `da_sua_ban_moi` (kèm `ban`) | 409 | máy khác vừa gửi bản mới ⇒ tải lại |
| `chua_doi` | 409 | gửi lại mà chưa đổi gì |
| `nhieu_ke_hoach` | 409 | đã có 50 kế hoạch chưa qua hạn |
| `khong_thay` | 404 | không có, hoặc của bé / nhà khác |

## Phía Ba Mẹ — `/api/m/…`

| Đường | Vào | Ra |
|---|---|---|
| `GET ke-hoach?con=&trangThai=` | | `{ ds: [KeHoach] }`, không có nháp |
| `GET ke-hoach/:id` | | `{ keHoach }` |
| `POST ke-hoach/:id/duyet` | `{ ban, viec: [{ id, sao }], bo?: [id] }` | `{ keHoach }` |
| `POST ke-hoach/:id/nho-sua` | `{ ban, viec: [id], loiNhan }` | `{ keHoach }` |

- Duyệt: mỗi việc phải có `sao` (1–1000) **hoặc** nằm trong `bo`; giữ lại ít nhất một việc.
- Nhờ sửa: ít nhất một việc và phải có lời nhắn (chỉ dấu cách = trống, tối đa 500 ký tự).
- `ban` = số bản **đang hiện trên màn**, không lấy lại ngay trước khi gửi.
- «Chỉ trông con» xem được; duyệt / nhờ sửa ⇒ 403 `chi_xem`.

| Mã lỗi | HTTP | Khi |
|---|---|---|
| `da_sua_ban_moi` (kèm `ban` mới nhất) | 409 | con vừa gửi bản mới ⇒ tải lại, cho xem bản mới |
| `da_xu_ly` (kèm `trangThai`, `ban`, `nguoiXuLy`, `laToi`) | 409 | người lớn khác (hoặc chính mình, `laToi: true`) đã duyệt / nhờ sửa |
| `het_han` | 409 | đã qua ngày cuối |
| `con_it_nhat_mot` · `sao_sai` · `viec_sai` · `thieu_ban` | 400 | duyệt chưa đúng |
| `chua_chon_viec` · `thieu_loi_nhan` · `loi_nhan_dai` | 400 | nhờ sửa chưa đúng |
| `khong_thay` | 404 | không có, còn là nháp, hoặc của nhà khác |

## Thông báo

| Sự kiện (`events.loai`) | Tới | Nội dung |
|---|---|---|
| `gui_ke_hoach`, `gui_lai_ke_hoach` | Ba Mẹ: đẩy + `GET /api/m/thong-bao` | xem «Mở từ thông báo» |
| `duyet_ke_hoach` | con: `tin` (kèm tên việc bị bỏ) · người lớn còn lại: `thong-bao` | |
| `nho_sua_ke_hoach` | con: `tin` (kèm lời nhắn) · người lớn còn lại: `thong-bao` | |

`tin` = `GET /api/device/hoc-vien/tin` (máy tính). App điện thoại của con chưa có đường tin riêng: đọc `trangThai`, `loiNhan`, `baMeBo` ở `GET /api/kid/ke-hoach`.
Đẩy theo công tắc nhóm «Con nộp nhiệm vụ» (`nhiem_vu`) của từng người, không đẩy cho «Chỉ trông con».

### Mở từ thông báo và số trên chuông

Kế hoạch `cho_duyet` chưa hết hạn là một mục «Cần Ba Mẹ để ý» (`GET /api/m/can-de-y`, `thong-bao.canDeY[]`): `{ "id": "ke_hoach:<id>", "loai": "ke_hoach", "keHoach": "<id>", "nut": "Duyệt", "den": "/cho-duyet?con=<con>", … }`.
Được tính vào chuông, chấm Hôm nay, số từng bé; hết ngay khi duyệt / nhờ sửa / quá hạn. `so.keHoach` = số kế hoạch chờ, **đã nằm trong** `so.deY`.

**App có màn kế hoạch: thấy trường `keHoach` (mục cần để ý, dòng `thong-bao.ds[]`, `data.keHoach` của tin đẩy) thì mở `/ke-hoach/<keHoach>`, không dùng `den`.**
`den` trỏ màn Chờ duyệt vì app đã phát mở thẳng `den` và chưa có màn kế hoạch.

## Dữ liệu

`ke_hoach` (một kế hoạch), `ke_hoach_viec` (việc của bản mới nhất), `ke_hoach_ban` (mỗi lần gửi một dòng: nội dung + khác biệt).
Khi duyệt, mỗi việc được giữ có một dòng `tasks` với `ke_hoach_id`, `diem` = sao mỗi lần, `han` = hết ngày cuối. **Câu nào liệt kê nhiệm vụ thường phải lọc `ke_hoach_id is null`.**
Tới khi có #1464, bắt đầu làm / nộp bài cho các dòng này bị từ chối (`khong_thay` / `ke_hoach_chua_mo`).
