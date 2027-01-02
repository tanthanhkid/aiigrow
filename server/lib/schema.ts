// Lược đồ CSDL AiiGrow — chạy lại được (create … if not exists) mỗi lần mở DB. Thêm cột mới bằng `alter table … add column if not exists`.
// Tên cột tiếng Việt không dấu; trạng thái theo BRD Phụ lục A. Tiền (đồng) và điểm là số nguyên; giá điểm/phút lưu theo phần nghìn (int)
// để không lệch số thực (1 điểm/phút = 1000, 0,5 điểm/phút = 500).
export const SCHEMA = `
create table if not exists families (
  id text primary key,
  ten text not null default '',
  tz text not null default 'Asia/Ho_Chi_Minh',
  cau_hinh jsonb not null default '{}',
  quy_voucher int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists parents (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  dinh_danh text not null unique,
  ten text not null,
  vai text not null default 'chu',
  pass_hash text,
  sai_lien int not null default 0,
  khoa_den timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists otp (
  dinh_danh text primary key,
  ma_hash text not null,
  muc_dich text not null,
  het timestamptz not null,
  so_lan int not null default 0
);
create table if not exists sessions (
  id text primary key,
  parent_id text not null references parents(id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists children (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  ten text not null,
  nam_sinh int,
  avatar text not null default 'rob',
  nhom text not null default 'nhi',
  pin_hash text,
  cau_hinh jsonb not null default '{}',
  lich jsonb not null default '{}',
  chao_luc timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists devices (
  id text primary key,
  child_id text references children(id) on delete set null,
  family_id text not null references families(id) on delete cascade,
  platform text not null,
  name text not null,
  token_hash text not null unique,
  dung_chung boolean not null default false,
  status jsonb not null default '{}',
  last_seen timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists kid_sessions (
  id text primary key,
  child_id text not null references children(id) on delete cascade,
  device_id text references devices(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists pin_sai (
  khoa text primary key,
  so_lan int not null default 0,
  khoa_den timestamptz
);
create table if not exists pair_codes (
  code text primary key,
  family_id text not null references families(id) on delete cascade,
  child_id text references children(id) on delete cascade,
  platform text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  device_id text
);

create table if not exists tasks (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  ten text not null,
  mo_ta text not null default '',
  nhom text not null default 'khac',
  diem int not null,
  bang_chung text not null default 'anh',
  kieu text not null default 'thuong',
  toi_da_ngay int,
  toi_da_tuan int,
  phut_toi_thieu int not null default 0,
  tu_duyet boolean not null default false,
  giao_cho text references children(id) on delete cascade,
  han timestamptz,
  bat boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists submissions (
  id text primary key,
  task_id text not null references tasks(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  trang_thai text not null default 'dang_lam',
  bat_dau_luc timestamptz not null default now(),
  nop_luc timestamptz,
  ghi_chu text,
  diem int,
  nghi_trung boolean not null default false,
  nguoi_duyet text references parents(id) on delete set null,
  duyet_luc timestamptz,
  ly_do text,
  loi_khen text,
  nguon text not null default 'con',
  ref text,
  created_at timestamptz not null default now()
);
create unique index if not exists submissions_ref on submissions(child_id, ref) where ref is not null;
create table if not exists evidence (
  id text primary key,
  submission_id text not null references submissions(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  mime text not null,
  du_lieu bytea not null,
  bam text not null,
  chup_luc timestamptz not null default now()
);
create index if not exists evidence_bam on evidence(child_id, bam);

create table if not exists points (
  id text primary key,
  child_id text not null references children(id) on delete cascade,
  delta int not null,
  loai text not null,
  ly_do text not null,
  ref text,
  nguoi text,
  seq bigserial,
  created_at timestamptz not null default now()
);
create index if not exists points_con on points(child_id, created_at);

create table if not exists rewards (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  ten text not null,
  loai text not null,
  diem int not null,
  phut int,
  menh_gia int,
  ton_kho int,
  toi_da_thang int,
  chi_cuoi_tuan boolean not null default false,
  can_xac_nhan boolean not null default false,
  bat boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists redemptions (
  id text primary key,
  child_id text not null references children(id) on delete cascade,
  reward_id text references rewards(id) on delete set null,
  ten text not null,
  loai text not null,
  diem int not null,
  trang_thai text not null,
  xu_ly_boi text,
  xu_ly_luc timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists vouchers (
  id text primary key,
  ma text not null unique,
  family_id text not null references families(id) on delete cascade,
  child_id text references children(id) on delete set null,
  redemption_id text,
  menh_gia int not null,
  diem int not null,
  trang_thai text not null,
  het_han timestamptz not null,
  dung_luc timestamptz,
  quay text,
  created_at timestamptz not null default now()
);
create table if not exists quy_gd (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  so_tien int not null,
  loai text not null,
  ghi_chu text not null default '',
  ref text,
  nguoi text,
  created_at timestamptz not null default now()
);

create table if not exists app_rules (
  family_id text not null references families(id) on delete cascade,
  child_id text not null default '',
  muc text not null,
  ten text not null,
  loai text not null,
  nhom text not null default 'khac',
  het timestamptz,
  primary key (family_id, child_id, muc)
);
create table if not exists usage (
  device_id text not null,
  child_id text not null references children(id) on delete cascade,
  ngay text not null,
  muc text not null,
  loai text not null,
  phut int not null,
  primary key (device_id, child_id, ngay, muc)
);
create table if not exists play_sessions (
  id text primary key,
  child_id text not null references children(id) on delete cascade,
  device_id text,
  muc text not null,
  nhom text not null,
  gia_phan_nghin int not null,
  toi_da_phut int not null,
  bat_dau timestamptz not null default now(),
  nhip_cuoi timestamptz not null default now(),
  phut_dung real not null default 0,
  phan_nghin_tru int not null default 0,
  diem_tru int not null default 0,
  phut_thuong real not null default 0,
  trang_thai text not null default 'chay',
  ly_do_ket text,
  ket_thuc timestamptz,
  nghi_den timestamptz
);
create unique index if not exists play_mot_phien on play_sessions(child_id) where trang_thai in ('chay', 'tam');
create table if not exists requests (
  id text primary key,
  child_id text not null references children(id) on delete cascade,
  device_id text,
  loai text not null,
  phut int,
  gia_tri text,
  ly_do text not null default '',
  trang_thai text not null default 'cho',
  het_han timestamptz not null,
  tru_diem boolean,
  ngoai_le boolean not null default false,
  pham_vi text,
  phan_loai text,
  nguoi_duyet text,
  tu_dong boolean not null default false,
  ly_do_tu_choi text,
  xu_ly_luc timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists grants (
  id text primary key,
  child_id text not null references children(id) on delete cascade,
  request_id text,
  phut int not null,
  ngoai_le boolean not null default false,
  ngay text not null,
  created_at timestamptz not null default now()
);
create table if not exists exceptions (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  parent_id text,
  loai text not null,
  ref text,
  created_at timestamptz not null default now()
);
create table if not exists alerts (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  child_id text,
  device_id text,
  loai text not null,
  muc text not null,
  noi_dung text not null,
  chi_tiet jsonb not null default '{}',
  khoa text,
  da_doc boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists alerts_khoa on alerts(family_id, khoa) where khoa is not null;
create table if not exists events (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  child_id text,
  device_id text,
  loai text not null,
  chi_tiet jsonb not null default '{}',
  nguoi text,
  seq bigserial,
  created_at timestamptz not null default now()
);
create index if not exists events_gd on events(family_id, created_at);
create table if not exists badges (
  child_id text not null references children(id) on delete cascade,
  ma text not null,
  dat_luc timestamptz not null default now(),
  primary key (child_id, ma)
);
create table if not exists ho_tro (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  tu text not null,
  nguoi text,
  noi_dung text not null,
  seq bigserial,
  created_at timestamptz not null default now()
);
create table if not exists messages (
  id text primary key,
  family_id text not null references families(id) on delete cascade,
  child_id text not null references children(id) on delete cascade,
  parent_id text,
  noi_dung text not null,
  phan_hoi text,
  created_at timestamptz not null default now()
);
`;
// Ghi chú cột (giá trị hợp lệ):
// children.nhom: nhi (6–10) | teen (11–16). children.cau_hinh: ghi đè tham số mục 10 cho riêng Con (lib/cau-hinh.ts kẹp min–max).
// children.lich: { ngayHoc: Khung[], cuoiTuan: Khung[], ngu: Khung } — rỗng = theo gia đình / mặc định.
// devices.child_id null + dung_chung = máy dùng chung, chọn Con bằng PIN (FR-01.03).
// tasks.nhom: doc_sach | viec_nha | hoc_tap | van_dong | ky_nang | khac. tasks.bang_chung: anh | video | ghi_am | van_ban | tu_dong.
// tasks.kieu: thuong | mot_lan | thu_thach. submissions.trang_thai (Phụ lục A.1): dang_lam | cho_duyet | can_bo_sung | duoc_duyet | tu_choi |
//   het_han | huy. submissions.nguon: con | aiirob | ba_me (giao xong ghi tay). submissions.ref: mã bài AiiRob (một lần / bài).
// points.loai: nhiem_vu | phien | doi_qua | hoan | tay | chao_mung | voucher | ngoai_le.
// rewards.loai: phut | voucher | qua | dac_quyen | tiet_kiem. redemptions.trang_thai: giu (chờ Ba Mẹ trao) | da_trao | huy | xong.
// vouchers.trang_thai (Phụ lục A.4): cho_xac_nhan | da_phat_hanh | da_dung | het_han | thu_hoi. quy_gd.loai: nap | phat_hanh | hoan.
// app_rules.het: null = vĩnh viễn; có giá trị = phê duyệt «Lần này / Hôm nay» hết hạn lúc đó. usage.loai: hoc | giai_tri | he_thong | chua_phan_loai.
// app_rules.muc: tên miền (vd youtube.com) hoặc định danh app (vd roblox.exe, com.roblox.client); child_id '' = cả gia đình.
//   app_rules.loai: hoc | giai_tri | chan. app_rules.nhom: game | video_ngan | mxh | phim_gd | khac (giá điểm/phút theo nhóm).
// play_sessions.trang_thai (Phụ lục A.3): chay | tam | ket_thuc. requests.loai: them_gio | mo_web | cai_app | mo_tep | ngoai_le | ngoai_gio | khac.
//   requests.trang_thai (A.2): cho | dong_y | tu_choi | het_han | huy | da_thuc_thi. requests.pham_vi: lan_nay | hom_nay | vinh_vien.
// alerts.muc: thong_tin | chu_y | nghiem_trong. alerts.khoa: chặn báo trùng (vd «ngoai_le_mem:2026-W43:<con>»).

// ---------------------------------------------------------------- M5 quầy AiiCafe + cổng admin (lib/admin.ts tự chạy khối này một lần)
// staff.vai: quay (Nhân viên AiiCafe — chỉ màn /quay) | admin (AiiLab — /admin, dùng được cả /quay). Tạo bằng scripts/tao-tai-khoan.ts
// (mật khẩu đọc từ biến môi trường, không nằm trong mã). he_thong: khoá 'tham_so' (mặc định hệ thống mục 10), 'allowlist_them' (mục thêm
// vào Allowlist hệ thống). mau_he_thong.loai: nhiem_vu | qua; nhom: nhi | teen | '' (quà). audit.hanh_dong: dang_nhap, nap_quy, quet_voucher…
export const SCHEMA_M5 = `
create table if not exists staff (
  id text primary key,
  ten_dang_nhap text not null unique,
  ten text not null,
  vai text not null,
  quay text not null default '',
  pass_hash text not null,
  sai_lien int not null default 0,
  khoa_den timestamptz,
  bat boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists staff_sessions (
  id text primary key,
  staff_id text not null references staff(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists audit (
  id text primary key,
  staff_id text,
  vai text,
  hanh_dong text not null,
  family_id text,
  chi_tiet jsonb not null default '{}',
  seq bigserial,
  created_at timestamptz not null default now()
);
create index if not exists audit_luc on audit(created_at);
create index if not exists audit_gia_dinh on audit(family_id) where family_id is not null;
create table if not exists he_thong (
  khoa text primary key,
  gia_tri jsonb not null default '{}',
  nguoi text,
  updated_at timestamptz not null default now()
);
create table if not exists mau_he_thong (
  id text primary key,
  loai text not null,
  nhom text not null default '',
  du_lieu jsonb not null,
  bat boolean not null default true,
  created_at timestamptz not null default now()
)
`;

// ================================================================ M4b — độ bền máy con (chỉ thêm). Tạo lười trong lib/tuan-thu.ts
// (bangM4b) để không đổi chuỗi SCHEMA chung. Mỗi câu một lệnh, ngăn bằng dòng trống + «;».
// tuan_thu_may: nhịp cuối + vấn đề tuân thủ của từng máy (van_de: [{loai, tru, ...}]), mở khẩn cấp do Ba Mẹ cấp (có hạn),
//   tài khoản quản trị Ba Mẹ đã xác nhận là của mình (admin_tin_cay). tat_luc: agent báo tắt/ngủ sạch ⇒ im lặng sau đó không phải «ngoài vòng».
// lenh_may: lệnh máy chủ ⇒ agent (loai: go). trang_thai: cho | xong | huy (Ba Mẹ xoá hẳn máy / máy đã gỡ). Giữ cả khi máy đã xoá (token_hash) ⇒ agent báo «xong» lần hai vẫn ok.
// goi_cai: token ghép nhúng trong gói cài (một lần, có hạn, chỉ lưu băm).
export const SCHEMA_M4B = [
  `create table if not exists tuan_thu_may (
    device_id text primary key references devices(id) on delete cascade,
    family_id text not null references families(id) on delete cascade,
    nhip_cuoi timestamptz,
    phien_ban text,
    nhip jsonb not null default '{}',
    van_de jsonb not null default '[]',
    diem int not null default 100,
    tat_luc timestamptz,
    ngoai_vong_tu timestamptz,
    mo_khan_cap_den timestamptz,
    mo_khan_cap_nguoi text,
    mo_khan_cap_ly_do text,
    admin_tin_cay jsonb not null default '[]',
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists lenh_may (
    id text primary key,
    family_id text not null references families(id) on delete cascade,
    device_id text not null,
    token_hash text not null,
    loai text not null,
    trang_thai text not null default 'cho',
    nguoi text,
    created_at timestamptz not null default now(),
    xong_luc timestamptz
  )`,
  `create index if not exists lenh_may_cho on lenh_may(device_id) where trang_thai = 'cho'`,
  // #896 (b, 02/12): «Hẹn gỡ» — tài khoản không xác nhận ngay được (SĐT quên mật khẩu, chưa có kênh tin nhắn) đặt lệnh gỡ có hiệu lực sau
  // GIO_HEN_GO giờ (lenh-may.ts › henGoMay); tới giờ thì thành lệnh «go» thường (chotHenGo). Theo máy ⇒ xoá máy là xoá hẹn.
  `create table if not exists hen_go_may (
    device_id text primary key references devices(id) on delete cascade,
    nguoi text,
    tao_luc timestamptz not null,
    hieu_luc timestamptz not null
  )`,
  `create table if not exists goi_cai (
    token_hash text primary key,
    family_id text not null references families(id) on delete cascade,
    child_id text,
    platform text not null,
    expires_at timestamptz not null,
    used_at timestamptz,
    device_id text,
    nguoi text,
    created_at timestamptz not null default now()
  )`,
  // Mã mở offline: bí mật chung cấp lúc ghép máy để agent tự tính/kiểm mã TOTP khi mất mạng (lib/ma-offline.ts).
  `alter table devices add column if not exists offline_secret text`,
  // Chế độ agent do Ba Mẹ chọn từ xa (lib/lenh-may.ts › datCheDo): giam-sat = chỉ ghi lại, không chặn · chan = chặn thật.
  // Agent-win đọc `dong-bo.windows.cheDo` (giá trị máy chủ thắng CheDo cục bộ) — chỉ gửi khi che_do_ba_me (dưới).
  `alter table devices add column if not exists che_do text not null default 'giam-sat'`,
  // che_do_ba_me: Ba Mẹ đã chọn chế độ chưa. Chưa ⇒ máy chủ không gửi cheDo (agent giữ chế độ đang chạy) và app hiện chế độ agent báo
  // (status.cheDo) — máy cũ cài sẵn «chặn» không bị hiện nhầm «giám sát» hay lặng lẽ tụt về giám sát.
  `alter table devices add column if not exists che_do_ba_me boolean not null default false`,
  // grants.cua_so_den: «thêm giờ» duyệt cho lời xin từ MÁY WINDOWS = cửa sổ mở tự do tới giờ này (lib/yeu-cau.ts › dongY), đẩy xuống agent qua
  // dong-bo.windows (mode tu_do + grantEndsAt). Phút của cửa sổ KHÔNG còn tính vào «thưởng» của phiên điểm (tránh dùng hai lần). Null = thưởng như cũ.
  `alter table grants add column if not exists cua_so_den timestamptz`,
  // grants.nhom_cua_so: nhóm máy được mở theo cửa sổ (chuyen-doi.ts › nhomCuaSo) — lưu lúc duyệt, không suy qua devices (máy gỡ rồi vẫn đúng nhóm)
  `alter table grants add column if not exists nhom_cua_so text`,
  // tam_tu: lúc phiên bắt đầu tạm dừng — nhịp tạm dừng vẫn đổi nhip_cuoi nên phải đo `tu_dong_dong` từ mốc riêng (chốt BRD #56 câu 7)
  `alter table play_sessions add column if not exists tam_tu timestamptz`,
  // Giám sát WEB (agent đọc lịch sử trình duyệt của Con, lib/web.ts): CHỈ tên miền (gốc, bỏ www) + số lần mở + số giây ở trang theo ngày —
  // không lưu URL đầy đủ, tiêu đề trang hay nội dung. Agent gửi TỔNG của ngày (greatest ⇒ gửi lại không cộng đôi). Giữ 90 ngày.
  // child_id có thể rỗng: máy dùng chung khi chưa biết Con nào đang dùng.
  `create table if not exists web_nhat_ky (
    device_id text not null references devices(id) on delete cascade,
    child_id text,
    ngay text not null,
    ten_mien text not null,
    so_lan int not null default 0,
    giay int not null default 0,
    lan_cuoi timestamptz,
    primary key (device_id, ngay, ten_mien)
  )`,
  `create index if not exists web_nhat_ky_con on web_nhat_ky(child_id, ngay)`,
  `create index if not exists web_nhat_ky_ngay on web_nhat_ky(ngay)`,          // #563: cron dọn quá 90 ngày (web.ts › donWebCu)
  // Danh sách APP ĐÃ CÀI THẬT trên từng máy (lib/app-may.ts): agent quét máy rồi gửi lên; Ba Mẹ chọn từ đây để xếp / chặn đúng app.
  // khoa: duy nhất trong máy (Win32 «exe:<đường dẫn>», Store «appx:<PackageFamilyName>», bundle id, package). muc: định danh để xếp/chặn
  // (tên exe chính / tên gói Store / bundle id / package — chữ thường, như app_rules.muc). icon: PNG base64 nhỏ (≤ 48 px).
  `create table if not exists app_may (
    device_id text not null references devices(id) on delete cascade,
    khoa text not null,
    muc text not null,
    ten text not null,
    nguon text,
    nha_phat_hanh text,
    team_id text,
    duong_dan text,
    thu_muc text,
    phien_ban text,
    sha256 text,
    icon text,
    thay_luc timestamptz not null default now(),
    primary key (device_id, khoa)
  )`,
  // app_bam: băm danh sách agent gửi lần cuối (phần đổi chỉ nhận khi khớp) · app_luc: lúc nhận · app_yeu_cau: Ba Mẹ bấm «Làm mới»
  `alter table app_may add column if not exists icon_bam text`,
  // #508: lúc máy chủ THẤY app lần đầu (dau_luc, null = trước #508) + lúc nhận danh sách đầu tiên của máy (app_dau_luc): app thấy SAU danh sách đầu = «app mới cài» ⇒ «Cần Ba Mẹ để ý»
  `alter table app_may add column if not exists dau_luc timestamptz`,
  `alter table app_may alter column dau_luc set default now()`,
  `alter table devices add column if not exists app_dau_luc timestamptz`,
  // #1527: gói Store vừa biến mất CÙNG LÚC khỏi danh sách (máy đọc lỗi) {khoa: lúc thấy lần đầu}; app_may.goc_luc: lúc thấy lần đầu THẬT
  // của app chỉ đổi dòng (đổi thư mục / về lại sau lần đọc lỗi; null = dau_luc) ⇒ không báo «app mới» (app-may.ts › giuMocCu)
  `alter table app_may add column if not exists goc_luc timestamptz`,
  `alter table devices add column if not exists app_vang jsonb`,
  `alter table devices add column if not exists app_bam text`,
  `alter table devices add column if not exists app_luc timestamptz`,
  `alter table devices add column if not exists app_yeu_cau timestamptz`,
  // ---- Thiết kế chốt 05/11 (S1 sao-gio-choi, lib/quy-gio.ts) — chỉ thêm.
  // grants.nguon: phút cộng vào QUỸ hôm nay đến từ đâu — xin (Ba Mẹ duyệt lời xin thêm giờ) | doi_sao (Con tự đổi sao) | ba_me (Ba Mẹ
  //   bấm «Cho thêm giờ») | ngoai_le (mở ngoại lệ lúc giờ ngủ / Ba Mẹ khoá / giờ học — KHÔNG cộng vào quỹ). null = grant cũ (trước 05/11).
  // grants.muc: ngoại lệ chỉ mở 1 app (null = cả máy). grants.den: hạn ngoại lệ. grants.nguoi: Ba Mẹ đã cho (null = Con tự đổi sao).
  `alter table grants add column if not exists nguon text`,
  `alter table grants add column if not exists muc text`,
  `alter table grants add column if not exists den timestamptz`,
  `alter table grants add column if not exists nguoi text`,
  `create index if not exists grants_con_ngay on grants(child_id, ngay)`,
  // tasks (L9): hinh = mã hình/emoji của việc · lap_lai = mot_lan | hang_ngay | ngay_thuong | cuoi_tuan | thu:1,3,5 (0 = CN) ·
  //   gio_nhac = «HH:MM» nhắc Con (null = không nhắc) · bo = mã bộ nhiệm vụ đã giao (tu_lap, viec_nha, hoc_tap, khoe_manh — lib/bo-nhiem-vu.ts).
  `alter table tasks add column if not exists hinh text`,
  `alter table tasks add column if not exists lap_lai text`,
  `alter table tasks add column if not exists gio_nhac text`,
  `alter table tasks add column if not exists bo text`,
  // submissions.loi_nhan: lời Ba Mẹ nhắn khi «Nhờ làm lại» (trạng thái mới lam_lai) — ly_do giữ chip «Vì sao».
  `alter table submissions add column if not exists loi_nhan text`,
  // redemptions.phut: số phút của quà «Thêm N phút chơi» chốt LÚC ĐỔI (Ba Mẹ sửa / xoá quà sau đó không đổi phần Con đã đổi).
  `alter table redemptions add column if not exists phut int`,
  // #887 «Phát quà cho con»: Ba Mẹ phát (phiếu ra thẳng da_trao) · số sao ứng (vay) kèm phiếu · id dòng vay — huỷ phiếu hoàn sao + gỡ đúng phần vay đó
  `alter table redemptions add column if not exists ba_me_phat boolean not null default false`,
  `alter table redemptions add column if not exists ung_sao int not null default 0`,
  `alter table redemptions add column if not exists vay_id text`,
  // 14/11 «Bảo Anh đã dùng gì» (hom-nay-dung.ts): lúc THẤY LẦN ĐẦU app / trang trong ngày (dòng mới ⇒ now(); cập nhật không đổi) — giờ bắt đầu gần đúng.
  // Thêm cột KHÔNG default rồi mới đặt default: dòng cũ để null (không biết giờ) thay vì nhận giờ chạy migration.
  `alter table usage add column if not exists dau_luc timestamptz`,
  `alter table usage alter column dau_luc set default now()`,
  `alter table web_nhat_ky add column if not exists dau_luc timestamptz`,
  `alter table web_nhat_ky alter column dau_luc set default now()`,
  // khoá quỹ của «Thiết lập lần đầu» (S2) đổi tên sang tham số mục 10 mà quỹ đọc — chuyển dữ liệu cũ (chạy lại vô hại)
  `update children set cau_hinh = (cau_hinh - 'quy_phut_ngay_thuong' - 'quy_phut_cuoi_tuan')
     || jsonb_strip_nulls(jsonb_build_object('quy_ngay_thuong', cau_hinh->'quy_phut_ngay_thuong', 'quy_cuoi_tuan', cau_hinh->'quy_phut_cuoi_tuan'))
   where cau_hinh ? 'quy_phut_ngay_thuong' or cau_hinh ? 'quy_phut_cuoi_tuan'`,
];

// ================================================================ M4b kiểm soát MẠNG (chỉ thêm). Tạo lười trong lib/dns-gia-dinh.ts.
// dns_gia_dinh: nhà cung cấp DNS của gia đình (tu_host | nextdns) + mã hồ sơ NextDNS do Ba Mẹ tự nhập (không lưu khoá API).
// dns_thiet_bi: thiết bị đi qua resolver lọc — loai: agent (máy có AiiGrow, device_id) | tv | console | khac («máy con loại mạng»).
//   nhan: nhãn ngắn trong hostname DoT / đường DoH để resolver biết thiết bị. truy_van_cuoi: lần cuối resolver thấy truy vấn.
// dns_nhat_ky: nhật ký TÓM TẮT — chỉ tên miền + số lần (+ số lần bị chặn) theo ngày; không lưu URL, nội dung, giờ từng truy vấn.
export const SCHEMA_M4B_MANG = [
  `create table if not exists dns_gia_dinh (
    family_id text primary key references families(id) on delete cascade,
    nha_cung_cap text not null default 'tu_host',
    ho_so_ngoai text,
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists dns_thiet_bi (
    id text primary key,
    family_id text not null references families(id) on delete cascade,
    child_id text,
    device_id text unique,
    ten text not null,
    loai text not null,
    mac text,
    nhan text not null unique,
    truy_van_cuoi timestamptz,
    mat_bao_luc timestamptz,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists dns_nhat_ky (
    thiet_bi_id text not null references dns_thiet_bi(id) on delete cascade,
    ngay text not null,
    ten_mien text not null,
    so_lan int not null default 0,
    so_lan_chan int not null default 0,
    ngoai_gio int not null default 0,
    primary key (thiet_bi_id, ngay, ten_mien)
  )`,
];

// ================================================================ Thành viên gia đình + thông báo trong app (chỉ thêm). Tạo lười trong
// lib/thanh-vien.ts (bangTvTb) — không đổi chuỗi SCHEMA chung.
// loi_moi: lời mời Ba / Mẹ / Ông Bà vào gia đình (FR-01.04) — mã một lần, hạn 72 giờ, CHỈ lưu băm; vai: duyet | xem.
// ba_me_tb: thiết lập thông báo của TỪNG Ba Mẹ (FR-08.01): đọc đến lúc nào («Đánh dấu đã đọc hết»; từng thông báo ở tb_da_doc — #1281), nhóm tắt []; yen_lang (#1283 bỏ giờ yên lặng) chỉ còn giữ cờ tachXinApp / tachMoTep.
// parents.vai = 'roi': thành viên đã bị chủ gia đình mời ra — giữ dòng để lịch sử «ai duyệt» còn tên, mọi phiên bị xoá.
export const SCHEMA_TV_TB = [
  `create table if not exists loi_moi (
    id text primary key,
    family_id text not null references families(id) on delete cascade,
    ma_hash text not null unique,
    vai text not null,
    ten_goi text not null default '',
    nguoi text,
    het timestamptz not null,
    dung_luc timestamptz,
    dung_boi text,
    huy_luc timestamptz,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists ba_me_tb (
    parent_id text primary key references parents(id) on delete cascade,
    doc_den timestamptz,
    yen_lang jsonb not null default '{}',
    tat jsonb not null default '[]',
    updated_at timestamptz not null default now()
  )`,
  // #1281: thông báo Ba Mẹ đã bấm đọc — riêng TỪNG Ba Mẹ (hai Ba Mẹ một nhà có trạng thái riêng). tb_id = id dòng của GET thong-bao
  // (e:<sự kiện> · a:<cảnh báo> · m:<lời mời> · con_xin:… / nop_bai:… / qua:… / mat_mang:<máy> …); luc = lúc bấm đọc. Giữ 30 ngày (lib/thong-bao.ts).
  `create table if not exists tb_da_doc (
    parent_id text not null references parents(id) on delete cascade,
    tb_id text not null,
    luc timestamptz not null default now(),
    primary key (parent_id, tb_id)
  )`,
  // #876: token push GỐC của từng máy Ba Mẹ (lib/push.ts): loai = apns (iOS, device token) | fcm (Android); moi_truong chỉ cho apns (sandbox | production).
  // Một token = một máy: đăng nhập tài khoản khác trên máy đó ⇒ token chuyển chủ.
  `create table if not exists push_token (
    token text primary key,
    parent_id text not null references parents(id) on delete cascade,
    loai text not null,
    moi_truong text not null default 'production',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `create index if not exists push_token_parent on push_token(parent_id)`,
  // dong_bang_chuoi: ngày Ba Mẹ «đóng băng» chuỗi ngày của Con (FR-03.06, tối đa 1 lần/tuần) — ngày đó không làm đứt chuỗi.
  `create table if not exists dong_bang_chuoi (
    child_id text not null references children(id) on delete cascade,
    ngay text not null,
    nguoi text,
    created_at timestamptz not null default now(),
    primary key (child_id, ngay)
  )`,
  // #928 (lib/rut-lai-nha.ts): nhận lời mời «Mang các bé theo» / «Bỏ nhà cũ» rút lại được trong 7 ngày — nhà cũ ở lại làm vỏ tới cho_xoa_den
  // (cron xoá hẳn), rut_lai_nha giữ bản chụp khoá dòng đã chuyển. Không đặt tên cột family_id (không phải dữ liệu của một nhà để chuyển).
  `alter table families add column if not exists cho_xoa_den timestamptz`,
  `create index if not exists families_cho_xoa on families(cho_xoa_den) where cho_xoa_den is not null`,
  `create table if not exists rut_lai_nha (
    id text primary key,
    parent_id text not null references parents(id) on delete cascade,
    nha_cu text not null,
    nha_moi text not null,
    kieu text not null,
    vai_cu text not null,
    chup jsonb not null default '{}',
    tao_luc timestamptz not null default now(),
    het_luc timestamptz not null,
    rut_luc timestamptz
  )`,
  `create index if not exists rut_lai_nha_nguoi on rut_lai_nha(parent_id, tao_luc desc)`,
  // «Không nhận, ở lại nhà của tôi» (#928): lời mời bị người được mời từ chối (kèm huy_luc ⇒ link không dùng lại được)
  `alter table loi_moi add column if not exists tu_choi_luc timestamptz`,
];

// ================================================================ S2 «gia đình + chặn» theo thiết kế chốt 05/11 (docs/KE-HOACH-KHOP-THIET-KE-0511.md L4–L8).
// Chỉ thêm. lib/db.ts chạy khối này (sau SCHEMA_TV_TB) mỗi lần lược đồ đổi; mọi câu chạy lại được.
// families.chu_id: người TẠO nhà — chỉ người này xoá được cả nhà (xoa-tai-khoan.ts). Không còn vai «Chủ gia đình» trên giao diện.
// parents.vai (L6): ba_me (làm được hết) | trong_giup (xem, duyệt, khoá máy; không đổi cài đặt) | roi (đã rời / bị mời ra — giữ tên cho lịch sử).
//   Dữ liệu cũ: chu + duyet ⇒ ba_me, xem ⇒ trong_giup (lib/quyen.ts vẫn hiểu giá trị cũ cho dòng ghi bởi bản cũ đang chạy song song lúc deploy).
// loi_moi.vai giờ mang quyền (ba_me | trong_giup); loi_moi.dinh_danh: SĐT (0xxxxxxxxx) / email người được mời — đăng ký / đăng nhập khớp định
//   danh thì tự thấy lời mời (lib/thanh-vien.ts › loiMoiChoToi). null = lời mời chỉ qua link (app cũ). gui_luc: lần gửi (lại) cuối.
// children.che_do_chan (L4): mo_het | chi_app_duoc_phep. null = Con tạo trước 05/11 ⇒ coi như chi_app_duoc_phep cho APP (như trước), web theo
//   tham số web_chi_cho_phep cũ; Ba Mẹ chọn một lần là có giá trị. Con mới: chi_app_duoc_phep.
// pair_codes.platform = '' (và goi_cai.platform = '') ⇒ không gắn loại máy (L8: «trang tải tự nhận loại máy»). pair_codes / goi_cai.giong_may: «Cài giống máy trước» —
//   lúc ghép chép cài đặt của Con dùng máy đó sang Con của máy mới (lib/ghep-may.ts › saoChepCaiDat).
// app_theo_ten: app Ba Mẹ cho phép theo TÊN lúc thiết lập («Thêm app khác») khi chưa máy nào báo định danh thật — máy gửi danh sách app
//   (POST /api/device/ung-dung) thì khớp tên ⇒ ghi luật app_rules thật, đặt khop_luc. tinh_gio: true = tính vào giờ chơi (giai_tri), false = hoc.
/** Tài khoản tạo bằng Facebook còn mang email làm định danh ⇒ email sang ba_me_mxh.email, định danh = fb:<id> (TIEN_TO_FB, auth.ts).
 *  Chạy trong SCHEMA_S2 và cron hằng ngày (dang-nhap-mxh.ts › chuyenFbCu — dọn tài khoản bản cũ tạo lúc deploy). Chạy lại vô hại. */
export const SQL_CHUYEN_FB = [
  `update ba_me_mxh m set email = p.dinh_danh from parents p
     where p.id = m.parent_id and m.nguon = 'facebook' and not m.lien_ket and m.email is null and p.dinh_danh like '%@%'`,
  `update parents p set dinh_danh = 'fb:' || m.sub from ba_me_mxh m
     where m.parent_id = p.id and m.nguon = 'facebook' and not m.lien_ket and p.dinh_danh not like 'fb:%' and p.vai <> 'roi'`,
];
export const SCHEMA_S2 = [
  // Đăng nhập Google / Facebook (lib/dang-nhap-mxh.ts): (nguồn, mã người dùng của nhà cung cấp) ⇒ Ba Mẹ. Không gắn theo email vào tài khoản sẵn có.
  `create table if not exists ba_me_mxh (nguon text not null, sub text not null, parent_id text not null references parents(id) on delete cascade,
     created_at timestamptz not null default now(), primary key (nguon, sub))`,
  `create index if not exists ba_me_mxh_parent on ba_me_mxh(parent_id)`,
  // Tài khoản tạo bằng Facebook: định danh riêng `fb:<id Facebook>` — email Facebook (chưa chắc đã xác minh) chỉ lưu tham khảo ở
  // ba_me_mxh.email, không giữ chỗ email của ai. lien_ket = gắn vào tài khoản có sẵn khi đang đăng nhập (POST lien-ket/:nguon).
  // Chuyển dữ liệu: tài khoản Facebook tạo trước đó mang email Facebook làm dinh_danh ⇒ email sang ba_me_mxh.email, dinh_danh = fb:<id>.
  `alter table ba_me_mxh add column if not exists email text`,
  `alter table ba_me_mxh add column if not exists lien_ket boolean not null default false`,
  // mỗi Ba Mẹ gắn tối đa một tài khoản mỗi nguồn (lien-ket/* gửi song song không gắn được hai)
  `delete from ba_me_mxh a using ba_me_mxh b where a.parent_id = b.parent_id and a.nguon = b.nguon and a.sub > b.sub`,   // phòng dữ liệu tay
  `create unique index if not exists ba_me_mxh_mot_nguon on ba_me_mxh(parent_id, nguon)`,
  ...SQL_CHUYEN_FB,
  `alter table families add column if not exists chu_id text`,
  `update families f set chu_id = (select p.id from parents p where p.family_id = f.id and p.vai = 'chu' order by p.created_at limit 1)
     where f.chu_id is null and exists (select 1 from parents p where p.family_id = f.id and p.vai = 'chu')`,
  `update parents set vai = case when vai = 'xem' then 'trong_giup' else 'ba_me' end where vai in ('chu', 'duyet', 'xem')`,
  `update loi_moi set vai = case when vai = 'xem' then 'trong_giup' else 'ba_me' end where vai in ('duyet', 'xem')`,
  `alter table loi_moi add column if not exists dinh_danh text`,
  `alter table loi_moi add column if not exists gui_luc timestamptz`,
  `create index if not exists loi_moi_dinh_danh on loi_moi(dinh_danh) where dinh_danh is not null and dung_luc is null and huy_luc is null`,
  `alter table children add column if not exists che_do_chan text`,
  // #302: ảnh đại diện Con (JPEG/PNG đã thu nhỏ ở app) — avatar ghi «mau-N|anh:<giây>» để mọi danh sách biết có ảnh, ảnh tải riêng ở GET con/:id/anh
  `alter table children add column if not exists anh_dai_dien bytea`,
  `alter table children add column if not exists anh_mime text`,
  // máy luôn chặn thật: máy Windows/Mac RIÊNG của Con mang lựa chọn cũ «giam-sat» / chưa chọn ⇒ «chan» (màn Ba Mẹ không còn hiện «Giám sát»)
  `update devices set che_do = 'chan', che_do_ba_me = true where platform in ('windows', 'mac') and child_id is not null and (che_do <> 'chan' or not che_do_ba_me)`,
  `alter table pair_codes add column if not exists giong_may text`,
  `alter table pair_codes add column if not exists nguoi text`,
  `alter table goi_cai add column if not exists giong_may text`,
  // một «phiên ghép» (lib/ghep-may.ts › taoPhienGhep) = mã 6 số + link bộ cài (gói cài không gắn loại máy); máy ghép bằng đường nào thì
  // đường kia cũng hết dùng: pair_codes.goi_cai = băm token gói cài đi kèm, goi_cai.ma_ghep = mã 6 số đi kèm.
  `alter table pair_codes add column if not exists goi_cai text`,
  `alter table goi_cai add column if not exists ma_ghep text`,
  `create table if not exists app_theo_ten (
    child_id text not null references children(id) on delete cascade,
    family_id text not null references families(id) on delete cascade,
    ten text not null,
    ten_khoa text not null,
    tinh_gio boolean not null default true,
    khop_luc timestamptz,
    created_at timestamptz not null default now(),
    primary key (child_id, ten_khoa)
  )`,
];

// ================================================================ S3 «PIN theo bé + quà bảng giá + mã mở máy» — thiết kế chốt 06/11
// (docs/KE-HOACH-KHOP-THIET-KE-0611.md L13 L14 L19). Chỉ thêm; lib/db.ts chạy khối này sau SCHEMA_S2. Mọi câu chạy lại được.
// children.pin_ma (L13, đảo L5): PIN 4 số Ba Mẹ đặt để bé vào máy dùng chung. Ba Mẹ cần «Hiện» lại PIN (màn them-z2fyhohj) nên không băm —
//   #555: lưu BẢN MÃ AES-256-GCM bằng khoá máy chủ ngoài DB (lib/pin-ma.ts; PIN rõ cũ chuyển lúc mở DB — db.ts › chuyenPinCu); chặn dò bằng
//   bộ đếm phía máy chủ (pin_sai: 5 lần sai / máy + bé ⇒ chờ 15 giây; 20 lần sai / bé / giờ trên mọi máy).
//   null = bé chưa có PIN ⇒ chọn tên vào thẳng. pin_dat_luc: «Đặt lần cuối 06/11». children.pin_hash (cũ) không dùng.
// devices.con_dang_dung: bé đang đăng nhập trên máy (máy dùng chung) — nhịp / đồng bộ không kèm X-Phien-Con vẫn tính giờ, sao, chính sách theo bé này.
//   dang_nhap_luc: lúc bé vào. ba_me_den: «Ba Mẹ đang dùng máy» (mở bằng mã mở máy) tới lúc này — không tính giờ con; null = không.
// rewards (L14): mo_ta (dòng phụ «Con chọn, Ba Mẹ nấu»), hinh (mã hình), ap_cho (jsonb mảng id Con; null = mọi Con), mau (mã quà mặc định /
//   thư viện mẫu, lib/qua-bang-gia.ts). families.qua_seed_luc: đã gieo 7 quà mặc định (gieo MỘT lần — Ba Mẹ xoá hết thì không gieo lại).
// vouchers.trao_tay: voucher AiiCafe kiểu 06/11 — Con đổi ⇒ giữ sao + voucher «cho_xac_nhan»; Ba Mẹ trao ⇒ «da_phat_hanh», hạn tính từ lúc trao
//   (tham số voucher_han_ngay, mặc định 60 như màn), KHÔNG trừ quỹ phiếu quà (quỹ đã ngừng 05/11).
// ================================================================ #267 «một máy nhiều Con» (lib/may-nhieu-con.ts — đọc đầu tệp đó)
// device_children: máy ⇄ Con. 1 Con = máy riêng, ≥ 2 Con = máy chung (chọn tên + PIN). iPhone/iPad đúng 1 Con (kiểm ở mã, không ở CSDL).
// devices.child_id / dung_chung GIỮ trong giai đoạn chuyển = bản sao suy ra (may-nhieu-con.ts › dongBoCotCu) — agent / mã cũ đọc vẫn đúng.
// pair_codes.con_ds / goi_cai.con_ds: mảng id Con (≥ 2) khi Ba Mẹ ghép một máy cho nhiều Con; một Con vẫn ở child_id như trước.
// Chuyển dữ liệu (chạy lại được — mỗi câu chỉ chạm máy CHƯA có dòng nối): máy riêng cũ ⇒ nối child_id; máy dùng chung cũ ⇒ nối MỌI Con trong nhà;
// iPhone/iPad dùng chung cũ ⇒ MỘT Con (bé đang dùng › bé đăng nhập gần nhất › bé tạo trước); rồi đồng bộ cột cũ theo bảng nối.
export const CHUYEN_DOI_MAY_NHIEU_CON = "device_children_267";
export const SCHEMA_MAY_NHIEU_CON = [
  `create table if not exists device_children (
    device_id text not null references devices(id) on delete cascade,
    child_id text not null references children(id) on delete cascade,
    family_id text not null references families(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (device_id, child_id)
  )`,
  `create index if not exists device_children_con on device_children(child_id)`,
  `create index if not exists device_children_gd on device_children(family_id)`,
  `alter table pair_codes add column if not exists con_ds jsonb`,
  `alter table goi_cai add column if not exists con_ds jsonb`,
  // chuyển dữ liệu MỘT lần (đánh dấu ở _chuyen_doi): lược đồ chạy lại mỗi lần mở PGlite / mỗi lần băm lược đồ đổi trên Postgres —
  // không quét lại devices, không nối lại cả nhà cho máy Ba Mẹ đã sửa / máy 0 Con đang chờ gán
  `create table if not exists _chuyen_doi (ten text primary key, luc timestamptz not null default now())`,
  `do $$ begin
     if not exists (select 1 from _chuyen_doi where ten = '${CHUYEN_DOI_MAY_NHIEU_CON}') then
       insert into device_children(device_id, child_id, family_id)
     select d.id, d.child_id, d.family_id from devices d join children c on c.id = d.child_id and c.family_id = d.family_id
      where not exists (select 1 from device_children x where x.device_id = d.id)
     on conflict do nothing;
       insert into device_children(device_id, child_id, family_id)
     select d.id, c.id, d.family_id from devices d join children c on c.family_id = d.family_id
      where d.child_id is null and d.dung_chung and d.platform not in ('ios', 'ipados')
        and not exists (select 1 from device_children x where x.device_id = d.id)
     on conflict do nothing;
       insert into device_children(device_id, child_id, family_id)
     select d.id, (select c.id from children c where c.family_id = d.family_id
                    order by (c.id = d.con_dang_dung) desc,
                             (select max(k.expires_at) from kid_sessions k where k.device_id = d.id and k.child_id = c.id) desc nulls last,
                             c.created_at, c.id limit 1), d.family_id
       from devices d
      where d.child_id is null and d.dung_chung and d.platform in ('ios', 'ipados')
        and not exists (select 1 from device_children x where x.device_id = d.id)
        and exists (select 1 from children c where c.family_id = d.family_id)
     on conflict do nothing;
       update devices d set child_id = x.mot, dung_chung = x.n >= 2
     from (select device_id, count(*)::int as n, case when count(*) = 1 then min(child_id) end as mot from device_children group by device_id) x
    where x.device_id = d.id and (d.child_id is distinct from x.mot or d.dung_chung <> (x.n >= 2));
       insert into _chuyen_doi(ten) values ('${CHUYEN_DOI_MAY_NHIEU_CON}');
     end if;
   end $$`,
];
export const SCHEMA_S3 = [
  `alter table children add column if not exists pin_ma text`,
  `alter table children add column if not exists pin_dat_luc timestamptz`,
  `alter table devices add column if not exists con_dang_dung text`,
  `alter table devices add column if not exists dang_nhap_luc timestamptz`,
  `alter table devices add column if not exists ba_me_den timestamptz`,
  `alter table devices add column if not exists ba_me_tu timestamptz`,
  `alter table rewards add column if not exists mo_ta text`,
  `alter table rewards add column if not exists hinh text`,
  `alter table rewards add column if not exists ap_cho jsonb`,
  `alter table rewards add column if not exists mau text`,
  `alter table families add column if not exists qua_seed_luc timestamptz`,
  // P1 (07/11): số phiên bản «Ba Mẹ vừa đổi gì» của gia đình — long-poll /api/device/cho-thay-doi (lib/cho-thay-doi.ts)
  `alter table families add column if not exists phien_ban_doi bigint not null default 0`,
  `alter table vouchers add column if not exists trao_tay boolean not null default false`,
  // pin_sai.cap_nhat: lần thử cuối — lượt sai cũ hơn 15 phút không cộng dồn (lib/pin-be.ts › giuLuot)
  `alter table pin_sai add column if not exists cap_nhat timestamptz`,
  // S4 (L13 giờ tính theo bé): usage từng có khoá (device_id, ngay, muc) ⇒ hai bé dùng chung máy + cùng app bị gộp phút vào bé ghi trước.
  // Đổi khoá thành (device_id, child_id, ngay, muc); hàng cũ đã mang child_id (bé được gán máy / bé ghi trước) nên giữ nguyên. Chạy lại được.
  `do $$ begin
     lock table usage in access exclusive mode;
     if not exists (select 1 from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
                    where c.conrelid = 'usage'::regclass and c.contype = 'p' and a.attname = 'child_id') then
       alter table usage drop constraint if exists usage_pkey, add primary key (device_id, child_id, ngay, muc);
     end if;
   end $$`,
  // 11/11 «hai nhà một máy»: devices.ma_may = SHA-256 hex(MachineGuid / IOPlatformUUID + muối) agent gửi lúc ghép (tuỳ chọn). Ghép lại cùng ma_may
  // ⇒ bản ghi cũ (nhà cũ hoặc cùng nhà) rời danh sách như gỡ máy + sự kiện «may_chuyen_nha» (lib/may-trung-ma.ts). Agent cũ không gửi ⇒ null.
  `alter table devices add column if not exists ma_may text`,
  `create index if not exists devices_ma_may on devices(ma_may) where ma_may is not null`,
  // #1336: ma_may không duy nhất (máy cài từ cùng ảnh ghost trùng MachineGuid). ten_ghep = tên máy agent gửi lúc ghép (name thì Ba Mẹ đổi được).
  // may_tam_go: dòng devices đã cất vì trùng ma_may (may / tuan_thu = bản chụp dòng, con_ds = Con nối, xin_ds = lời xin đã chuyển sang máy mới moi_id);
  // máy cũ còn gọi bằng token đó ⇒ khôi phục (lib/may-trung-ma.ts). Không khoá ngoại tới devices vì dòng máy đã xoá.
  `alter table devices add column if not exists ten_ghep text`,
  `create table if not exists may_tam_go (
    device_id text primary key,
    family_id text not null references families(id) on delete cascade,
    token_hash text not null unique,
    may jsonb not null,
    tuan_thu jsonb,
    con_ds jsonb not null default '[]',
    xin_ds jsonb not null default '[]',
    moi_id text not null,
    luc timestamptz not null default now()
  )`,
  `create index if not exists may_tam_go_gd on may_tam_go(family_id)`,
  // 14/11 «Khoá riêng máy này» (lib/khoa-may.ts): khoá MỘT máy, cùng khoá như children.cau_hinh ({khoa_ngay, khoa_den}) ⇒ taoPolicy gộp vào
  // Policy.khoaNgay sẵn có — agent mọi OS không phải phát lại.
  `alter table devices add column if not exists khoa_may jsonb not null default '{}'`,
  // hộp thư hỗ trợ quản trị (ho-tro-admin.ts › dsHoTro): tin mới nhất / trả lời cuối theo gia đình
  `create index if not exists ho_tro_fam_seq on ho_tro(family_id, seq)`,
  ...SCHEMA_MAY_NHIEU_CON,
];

// ---- Sổ sao (#263–#266, 15/11/2026 — lib/so-sao.ts). Chạy lại được (mọi câu kiểm điều kiện / «if not exists»).
// points.loai mới: vay (+N: Ba Mẹ cho vay · −N: hoàn tác cho vay) | tra_no (−N: sao kiếm được trả nợ · +N: hoàn tác trả nợ khi hoàn tác duyệt) |
//   choi (−N: phút «Tính phút» đã chơi, 1 sao = 1 phút) | khoi_dau (sao tặng khởi đầu khi tạo Con) | qua_phut (quà «Thêm N phút» đã trao = +N sao).
//   Nợ = tổng delta (vay + tra_no) ≥ 0. Số dư hiển thị (`sao`) = tổng delta − nợ (âm được). Sao tiêu được (= phút chơi còn) = tổng delta ≥ 0.
// points.cap_nhat: lần cộng dồn cuối của dòng «choi» (một dòng «Chơi YouTube 20 phút» gom các nhịp liền nhau).
// choi_tru: mỗi lần tính phút «Tính phút» (lúc, phút) — đồng hồ theo cửa sổ của so-sao.ts › tinhPhutChoi (song song không trừ đôi, nối tiếp không mất).
// choi_dong_ho.phut_le: phần lẻ phút chưa đủ 1 sao (phu_den: cột cũ của bản đầu PR, không dùng).
// requests.muc_dich (lời xin vay sao): choi | qua; gia_tri = id quà khi muc_dich = qua; phut = số sao xin vay (1 sao = 1 phút).
export const SCHEMA_SAO = [
  `alter table points add column if not exists cap_nhat timestamptz`,
  `create index if not exists points_con_loai on points(child_id, loai)`,
  `create table if not exists choi_dong_ho (
    child_id text primary key references children(id) on delete cascade,
    phu_den timestamptz,
    phut_le real not null default 0
  )`,
  `create table if not exists choi_tru (
    child_id text not null references children(id) on delete cascade,
    luc timestamptz not null,
    phut real not null
  )`,
  `create index if not exists choi_tru_con_luc on choi_tru(child_id, luc)`,
  // #903 (02/12): kênh báo (db:<máy> / ph:<phiên>) — so-sao › tinhPhutChoi không coi đoạn của chính kênh là trùng
  `alter table choi_tru add column if not exists kenh text`,
  `alter table requests add column if not exists muc_dich text`,
  // #264: bỏ quỹ phút miễn phí mỗi ngày — XOÁ cấu hình quỹ / đổi sao / xin thêm giờ / ngoại lệ cũ của mọi nhà (không quy đổi thành sao).
  `update children set cau_hinh = cau_hinh - 'quy_ngay_thuong' - 'quy_cuoi_tuan' - 'quy_phut_ngay_thuong' - 'quy_phut_cuoi_tuan' - 'phut_10_sao'
     - 'doi_sao_bat' - 'doi_sao_toi_da_ngay' - 'cho_xin_them_gio' - 'ngoai_le_toi_da_phut' - 'ngoai_le_mem_tuan' - 'ngoai_le_mem_thang' - 'ngoai_le_manh_tuan'
     - 'tu_dong_15'
   where cau_hinh ?| array['quy_ngay_thuong','quy_cuoi_tuan','quy_phut_ngay_thuong','quy_phut_cuoi_tuan','phut_10_sao','doi_sao_bat','doi_sao_toi_da_ngay',
     'cho_xin_them_gio','ngoai_le_toi_da_phut','ngoai_le_mem_tuan','ngoai_le_mem_thang','ngoai_le_manh_tuan','tu_dong_15']`,
  `update families set cau_hinh = cau_hinh - 'quy_ngay_thuong' - 'quy_cuoi_tuan' - 'phut_10_sao' - 'doi_sao_bat' - 'doi_sao_toi_da_ngay'
     - 'cho_xin_them_gio' - 'ngoai_le_toi_da_phut' - 'ngoai_le_mem_tuan' - 'ngoai_le_mem_thang' - 'ngoai_le_manh_tuan'
   where cau_hinh ?| array['quy_ngay_thuong','quy_cuoi_tuan','phut_10_sao','doi_sao_bat','doi_sao_toi_da_ngay','cho_xin_them_gio','ngoai_le_toi_da_phut',
     'ngoai_le_mem_tuan','ngoai_le_mem_thang','ngoai_le_manh_tuan']`,
  // #265: bỏ «ngoại lệ». Ngoại lệ còn hiệu lực lúc nâng cấp (tối đa 240 phút) KẾT THÚC ngay — không quy thành khoản vay (không tạo nợ Ba Mẹ
  // chưa đồng ý), Policy không còn gửi ngoại lệ nên máy Con về luật sao thường. Bảng exceptions giữ cho lịch sử, không ghi thêm.
  `update grants set den = now(), cua_so_den = case when cua_so_den > now() then now() else cua_so_den end where nguon = 'ngoai_le' and den > now()`,
  // #433 B9: số sao của việc LÚC CON NỘP — duyệt cộng đúng số này dù Ba Mẹ sửa điểm việc sau đó (null = lượt cũ ⇒ dùng tasks.diem)
  `alter table submissions add column if not exists diem_nop int`,
  // #1164: lúc ảnh / ghi âm bằng chứng bị xoá (Ba Mẹ bấm «Xoá ảnh» hoặc cron qua-han dọn sau HAN_GIU_ANH_NGAY ngày kể từ lúc duyệt). Dòng evidence
  // giữ lại với du_lieu rỗng (còn mã băm để nhận ra ảnh nộp trùng, không dựng lại được ảnh); lượt vẫn giữ tên việc, sao, giờ nộp/duyệt.
  `alter table submissions add column if not exists anh_xoa_luc timestamptz`,
  // #1460: hình bằng chứng do Con chụp («chup») hay chọn từ thư viện («thu_vien»); null = app / khay cũ không gửi, hoặc bản ghi âm. Chưa hiện cho Ba Mẹ.
  `alter table evidence add column if not exists nguon text`,
];

// ---- App & web: «Mở hết» / «Theo danh sách» (#262 / #258, 15/11/2026 — lib/chan-co-ban.ts, che-do-chan.ts). Chạy lại được (mọi câu tự kiểm điều kiện).
// children.che_do_chan: theo_danh_sach (mới, thay chi_app_duoc_phep — code vẫn đọc giá trị cũ) | mo_het. null (Con trước 05/11) ⇒ theo_danh_sach.
// app_rules = danh sách trắng: loai giai_tri = «Tính phút», hoc = «Không tính phút» (mục «Cho phép» cũ — hoc + nhom cho_phep — đã là «Không tính
//   phút», giữ nguyên). Luật «chan» (Chặn / Luôn chặn) XOÁ — ở «Theo danh sách» mục ngoài danh sách vốn không mở. Luật mới «loai_tru» (riêng
//   một Con, đè luật cả nhà = «không có trong danh sách của Con này») KHÔNG bị câu xoá đụng tới.
// children.lich: bỏ giờ ngủ (ngu) + giờ học (hoc) — lichCua luôn trả giờ ngủ «tắt».
// requests.trang_thai thêm «bo_qua» (Ba Mẹ «Bỏ qua» lời xin app / web — không ghi gì, Con xin lại được) · requests.loi_nhan: lời Ba Mẹ nhắn Con.
export const SCHEMA_APP_WEB = [
  `alter table requests add column if not exists loi_nhan text`,
  `update children set che_do_chan = 'theo_danh_sach' where che_do_chan is distinct from 'mo_het' and che_do_chan is distinct from 'theo_danh_sach'`,
  `delete from app_rules where loai = 'chan'`,
  `update children set lich = lich - 'ngu' - 'hoc' where lich ?| array['ngu', 'hoc']`,
  `create index if not exists requests_con_gia_tri on requests(child_id, gia_tri) where loai in ('mo_web', 'cai_app')`,
  // tham số web_chi_cho_phep bỏ (web theo chế độ Con)
  `update children set cau_hinh = cau_hinh - 'web_chi_cho_phep' where cau_hinh ? 'web_chi_cho_phep'`,
  `update families set cau_hinh = cau_hinh - 'web_chi_cho_phep' where cau_hinh ? 'web_chi_cho_phep'`,
  // #302: mục đích khoản vay có cấu trúc (choi | qua | null) — giới hạn giờ chơi chỉ cộng sao vay để CHƠI. Dữ liệu cũ suy MỘT lần theo ly_do.
  `alter table points add column if not exists muc_dich text`,
  `update points set muc_dich = case when ly_do like '%· đổi quà%' then 'qua' when ly_do like '%· chơi%' then 'choi' else null end
     where loai = 'vay' and delta > 0 and muc_dich is null and (ly_do like '%· đổi quà%' or ly_do like '%· chơi%')`,
  // #425 (#422): lời xin app theo TÊN (true — «Minecraft» gõ tay / iPhone) hay theo ĐỊNH DANH thật máy báo (false — exe, id Store, bundle, package);
  // null = lời xin cũ ⇒ đoán theo dạng gia_tri (yeu-cau.ts › theoTen)
  `alter table requests add column if not exists theo_ten boolean`,
  // tên hiển thị app Con chọn trong lưới («Paint» cho microsoft.mspaint) — Ba Mẹ đọc tên, luật vẫn khoá theo gia_tri
  `alter table requests add column if not exists ten_app text`,
  `alter table requests add column if not exists khoa_gui text`,
  // #758: khoá một lần bấm xin vay (gửi lại cùng khoá ⇒ cùng lời xin); chỉ mục một phần — chỉ hàng có khoá; lần triển khai đầu nên ngoài giờ cao điểm
  `create unique index if not exists requests_khoa_gui on requests(child_id, khoa_gui) where khoa_gui is not null`,
  // #556: index cho các câu nóng (FK Postgres không tự tạo index). Chạy một lần theo BAM_LUOC_DO; bảng usage lớn thì deploy ngoài giờ cao điểm.
  `create index if not exists usage_con_ngay on usage(child_id, ngay)`,
  `create index if not exists usage_ngay on usage(ngay)`,       // cho cron xoá usage quá hạn (xoa-tai-khoan.ts › donUsageCu)
  // #565: index cho cron giữ hạn (don-het-han.ts). Lần đầu dựng trên bảng events lớn giữ khoá ghi ⇒ deploy ngoài giờ cao điểm.
  `create index if not exists events_luc on events(created_at)`,
  `create index if not exists alerts_luc on alerts(created_at)`,
  `create index if not exists events_doi_nguoi on events(device_id, child_id, created_at) where loai = 'doi_nguoi_may'`,
  `create index if not exists sessions_het on sessions(expires_at)`,
  `create index if not exists kid_sessions_het on kid_sessions(expires_at)`,
  `create index if not exists play_con_bat_dau on play_sessions(child_id, bat_dau)`,
  `create index if not exists evidence_sub on evidence(submission_id)`,
  `create index if not exists submissions_con_tt on submissions(child_id, trang_thai)`,
  `create index if not exists submissions_cho on submissions(nop_luc) where trang_thai = 'cho_duyet'`,
  `create index if not exists kid_sessions_may on kid_sessions(device_id)`,
  `create index if not exists devices_gd on devices(family_id)`,
  `create index if not exists children_gd on children(family_id)`,
  `create index if not exists tasks_gd on tasks(family_id)`,
  `create index if not exists rewards_gd on rewards(family_id)`,
  `create index if not exists requests_con_luc on requests(child_id, created_at)`,
  // #811: `$n::jsonb` + JSON.stringify qua postgres.js ghi CHUỖI JSON ⇒ `cau_hinh || <chuỗi>` biến cau_hinh thành MẢNG (giờ chơi lưu rồi đọc ra 0,
  // «Mở lại» không gỡ được khoá). Gộp mảng về một đối tượng theo thứ tự ghi (phần tử sau thắng), phần tử chuỗi «{…}» JSON hợp lệ giải ra đối tượng.
  // Khoá ngay (khoa_ngay / khoa_den / khoa_mo_tam_den) BỎ: lúc cau_hinh là mảng khoá không có hiệu lực (máy đang mở) và «Mở lại» sau đó bị nuốt —
  // gộp lại sẽ dựng lại khoá cũ không ai yêu cầu. Chạy lại vô hại.
  `update children c set cau_hinh = coalesce((
     select jsonb_object_agg(kv.key, kv.value order by e.n)
       from jsonb_array_elements(c.cau_hinh) with ordinality e(x, n)
       cross join lateral jsonb_each(case when jsonb_typeof(e.x) = 'object' then e.x
         when jsonb_typeof(e.x) = 'string' and left(e.x #>> '{}', 1) = '{' and pg_input_is_valid(e.x #>> '{}', 'jsonb') then (e.x #>> '{}')::jsonb
         else '{}'::jsonb end) kv), '{}'::jsonb) - 'khoa_ngay' - 'khoa_den' - 'khoa_mo_tam_den'
   where jsonb_typeof(c.cau_hinh) = 'array'`,
  // cùng lỗi: web_lan_dau ghi thành chuỗi «["a","b"]» ⇒ đổi về mảng
  `update children set cau_hinh = jsonb_set(cau_hinh, '{web_lan_dau}', (cau_hinh->>'web_lan_dau')::jsonb)
   where jsonb_typeof(cau_hinh) = 'object' and jsonb_typeof(cau_hinh->'web_lan_dau') = 'string' and left(cau_hinh->>'web_lan_dau', 1) = '['
     and pg_input_is_valid(cau_hinh->>'web_lan_dau', 'jsonb')`,
  // #810: máy phát sinh dòng sổ `choi` (phút trừ sao theo máy — trang máy cùng số với Hôm nay). Dòng cũ null ⇒ suy theo usage.
  `alter table points add column if not exists device_id text`,
  // #1005: máy dùng chung tự đăng xuất bé sau N phút không dùng (lib/tu-dang-xuat.ts) — null = mặc định 10, 0 = tắt
  `alter table devices add column if not exists tu_dang_xuat_phut int`,
  // #1018 (#1017): lời xin mở TỆP HTML trên máy (loai «mo_tep» — lib/tep-may.ts): gia_tri = URL file:///…, ten_app = tên tệp, sha256 = băm nội dung
  // lúc bé chọn. Ba Mẹ đồng ý ⇒ tep_cho_phep (mỗi Con + URL một dòng; duyệt băm mới thay băm cũ) ⇒ dong-bo › windows.web.tep.
  `alter table requests add column if not exists sha256 text`,
  `create table if not exists tep_cho_phep (
    child_id text not null references children(id) on delete cascade,
    url text not null,
    sha256 text not null,
    ten text not null,
    request_id text,
    tao_luc timestamptz not null default now(),
    primary key (child_id, url)
  )`,
  `create index if not exists requests_con_tep on requests(child_id, gia_tri) where loai = 'mo_tep'`,
  // Con có tệp đã cho ⇒ taoPolicy mới đọc tep_cho_phep (dong-bo không thêm câu SQL cho Con không có tệp — #557)
  `alter table children add column if not exists co_tep boolean not null default false`,
  // #1035: lời xin app / web / tệp giữ tối đa 3 ngày (cau-hinh yc_het_ngay_cai) — lời xin đang chờ tạo trước đó với hạn 7 ngày kẹp về 3 ngày
  `update requests set het_han = created_at + interval '3 days'
    where trang_thai = 'cho' and loai in ('mo_web', 'cai_app', 'mo_tep') and het_han > created_at + interval '3 days' and created_at > now() - interval '30 days'`,
  // #1152: các cách Con được nộp (anh | ghi_am | van_ban | xong) khi Ba Mẹ tick nhiều; null = chỉ cột bang_chung cũ (việc trước 12/2026, khay cũ).
  //   bang_chung giữ = cách đầu tiên của mảng để khay / agent / webhook AiiRob đọc như cũ (lib/nhiem-vu.ts › dsBc).
  `alter table tasks add column if not exists bang_chung_ds text[]`,
  // #1159: chưa nhận video ⇒ việc cũ loại video thành «anh» (khay Mac / agent cũ đọc thẳng cột bang_chung — chỉ hiện chọn ảnh khi = anh). Chạy lại: 0 dòng.
  `update tasks set bang_chung = 'anh' where bang_chung = 'video'`,
  // #1136: Ba Mẹ bật «Hỏi con về nhiệm vụ khi mở máy» theo bé (mặc định TẮT) — lib/hoi-nhiem-vu.ts
  `alter table children add column if not exists hoi_nhiem_vu boolean not null default false`,
  // Máy đã rời danh sách mà vẫn gọi về (lib/may-da-go.ts): mỗi token máy hết hiệu lực để lại một dòng — CHỈ băm token + băm id máy (ma),
  // không id, tên máy, nhà, bé (xoá tài khoản xong không còn gì dẫn về gia đình).
  // Ghi bằng trigger trên devices ⇒ mọi đường xoá (gỡ, cất vì trùng mã, xoá theo nhà, đường thêm sau này) đều có dấu, không phải nhớ gọi hàm.
  // Dòng máy được đưa lại với cùng token (khôi phục) ⇒ trigger bỏ dấu.
  `create table if not exists may_da_go (
    token_hash text primary key,
    ma text not null,
    nen text,
    ban text,
    luc timestamptz not null default now(),
    so_lan int not null default 0,
    goi_dau timestamptz,
    goi_cuoi timestamptz,
    ly_do text,
    bao_luc timestamptz
  )`,
  `create or replace function aiig_may_da_go() returns trigger language plpgsql as $f$
   begin
     if tg_op = 'INSERT' then
       delete from may_da_go where token_hash = new.token_hash;
       return new;
     end if;
     insert into may_da_go(token_hash, ma, nen, ban) values (old.token_hash, translate(left(encode(sha256(convert_to(old.id, 'UTF8')), 'base64'), 12), '+/', '-_'), old.platform,
         left(coalesce((select t.phien_ban from tuan_thu_may t where t.device_id = old.id), old.status->>'version'), 40))
       on conflict (token_hash) do update set luc = now(), so_lan = 0, goi_dau = null, goi_cuoi = null, ly_do = null, bao_luc = null;
     if tg_op = 'DELETE' then return old; end if;
     return new;
   end $f$`,
  `create or replace trigger may_da_go_bo before delete on devices for each row execute function aiig_may_da_go()`,
  `create or replace trigger may_da_go_doi before update of token_hash on devices for each row when (old.token_hash is distinct from new.token_hash) execute function aiig_may_da_go()`,
  `create or replace trigger may_da_go_lai before insert on devices for each row execute function aiig_may_da_go()`,
  // #1394: app_rules.tu_dong — dòng máy chủ TỰ xếp «Không tính phút» (app_hoc: app học máy báo lên — app-may.ts › tuXepAppHoc); null = Ba Mẹ đặt.
  //   Ba Mẹ đổi nhóm ⇒ datLuat đặt lại null; Ba Mẹ bỏ ⇒ dòng thành «loai_tru» cả nhà (không tự thêm lại). Trang «edu» / «edu.vn» không lưu
  //   (luat-app.ts › themTrangHocTuDong) — chỉ lưu khi Ba Mẹ đổi / bỏ. app_may.the_loai: thể loại máy báo (Mac LSApplicationCategoryType…) — «education» ⇒ app học.
  `alter table app_rules add column if not exists tu_dong text`,
  `alter table app_may add column if not exists the_loai text`,
  // #1396: bộ nhớ đệm thể loại CH Play theo TÊN GÓI, chung mọi nhà (không chứa thông tin gia đình / máy) — lib/the-loai-ch-play.ts.
  //   kq: co | khong_thay | khong_doc_duoc | loi · het: lúc được tra lại.
  `create table if not exists the_loai_ch_play (
    goi text primary key,
    the_loai text,
    kq text not null,
    tra_luc timestamptz not null default now(),
    het timestamptz not null
  )`,
  // #1394: máy cũ chỉ gửi danh sách app khi băm đổi ⇒ app học đã cài sẵn không bao giờ qua tuXepAppHoc. Một lần (dấu ở he_thong): đặt «Làm mới»
  // cho mọi máy đã từng gửi danh sách ⇒ agent gửi lại ⇒ app học có sẵn được tự xếp. Chạy lại (deploy sau) không đặt lại.
  `with moi as (insert into he_thong(khoa, gia_tri) values ('chuyen_1394_lam_moi_app', '{}'::jsonb) on conflict (khoa) do nothing returning khoa)
   update devices set app_yeu_cau = now() where app_bam is not null and exists (select 1 from moi)`,
  // #1461 «Kế hoạch của con» (lib/ke-hoach.ts). loai: ngay | tuan | thang · tu_ngay / den_ngay: YYYY-MM-DD theo múi giờ gia đình (gồm cả hai đầu) ·
  //   trang_thai: nhap | cho_duyet | can_sua | da_duyet («đang làm», «hết hạn» tính lúc đọc) · ban: số lần đã gửi (0 = nháp) ·
  //   khoa_tao: mã một lần lập, bấm hai lần không ra hai kế hoạch · chon_lai_tu: kế hoạch cũ con chọn lại · an_luc: con đã xoá kế hoạch hết hạn khỏi danh sách của con (#1464; Ba Mẹ vẫn xem được).
  `create table if not exists ke_hoach (
    id text primary key,
    family_id text not null references families(id) on delete cascade,
    child_id text not null references children(id) on delete cascade,
    loai text not null,
    tu_ngay text not null,
    den_ngay text not null,
    trang_thai text not null default 'nhap',
    ban int not null default 0,
    loi_nhan text,
    nguoi_xu_ly text references parents(id) on delete set null,
    xu_ly_luc timestamptz,
    gui_luc timestamptz,
    khoa_tao text,
    chon_lai_tu text,
    an_luc timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `create unique index if not exists ke_hoach_khoa on ke_hoach(child_id, khoa_tao) where khoa_tao is not null`,
  `create index if not exists ke_hoach_gd on ke_hoach(family_id, created_at)`,
  // cach: anh | ghi_am | van_ban (cùng tên với tasks.bang_chung) · sao: cho MỖI lần làm, Ba Mẹ chọn khi duyệt · task_id: dòng tasks tạo khi duyệt
  `create table if not exists ke_hoach_viec (
    id text primary key,
    ke_hoach_id text not null references ke_hoach(id) on delete cascade,
    thu_tu int not null default 0,
    ten text not null,
    so_lan int not null,
    cach text not null,
    sao int,
    ba_me_bo boolean not null default false,
    can_sua boolean not null default false,
    task_id text
  )`,
  `create index if not exists ke_hoach_viec_kh on ke_hoach_viec(ke_hoach_id)`,
  // mỗi lần con gửi một dòng: nội dung bản đó + khác biệt so với bản trước (null ở bản 1)
  `create table if not exists ke_hoach_ban (
    ke_hoach_id text not null references ke_hoach(id) on delete cascade,
    ban int not null,
    viec jsonb not null,
    doi jsonb,
    luc timestamptz not null default now(),
    primary key (ke_hoach_id, ban)
  )`,
  // việc của kế hoạch đã duyệt; null = nhiệm vụ thường. Câu nào liệt kê nhiệm vụ thường PHẢI lọc ke_hoach_id is null.
  `alter table tasks add column if not exists ke_hoach_id text references ke_hoach(id) on delete cascade`,
  `create index if not exists tasks_ke_hoach on tasks(ke_hoach_id) where ke_hoach_id is not null`,
  // #1482: SHA-256 của đúng tệp .exe Ba Mẹ đã đồng ý (requests.sha256 của lời xin cai_app) — nằm ngay trên dòng luật nên bỏ luật là hết hiệu lực
  // (lib/bo-cai.ts) ⇒ dong-bo › windows.boCai
  `alter table app_rules add column if not exists bo_cai text[]`,
  // người ký của tệp đó, dịch vụ trên máy đã kiểm: '' = không có chữ ký hợp lệ; null = không biết
  `alter table requests add column if not exists ky_boi text`,
  // #1487: vé ngắn hạn của trang /trang-chan (lib/ve-trang-chan.ts) — chỉ lưu băm của vé. Một vé = một máy + một bé + một tên miền.
  // may_thay: máy con tự báo đang mở / chặn trang này (mo | chua_co | het_sao | gioi_han; null = chưa báo) ⇒ chỉ hiện «Vào» khi máy đã mở.
  // trinh_duyet: băm khoá của trang mở vé đầu tiên ⇒ địa chỉ chép sang tab / máy khác không dùng lại được. khung / so_doc / so_gui: đếm lượt gọi trong một phút.
  `create table if not exists ve_trang_chan (
    ve_bam text primary key,
    device_id text not null references devices(id) on delete cascade,
    child_id text not null references children(id) on delete cascade,
    mien text not null,
    tao_luc timestamptz not null,
    het_han timestamptz not null,
    may_thay text,
    trinh_duyet text,
    khung bigint not null default 0,
    so_doc int not null default 0,
    so_gui int not null default 0
  )`,
  `create index if not exists ve_trang_chan_may on ve_trang_chan(device_id, tao_luc)`,
  // may_doi_luc: lúc may_thay đổi sang giá trị đang có (báo lại cùng giá trị không dời) ⇒ biết sao được cộng trước hay sau lúc máy hết sao.
  `alter table ve_trang_chan add column if not exists may_doi_luc timestamptz`,
  // #1506 (lib/dong-y-mot-lan.ts): trang_cai = Ba Mẹ cho «cài app từ trang này» lúc đồng ý lời xin trang (id = mã lời xin): MỘT bộ cài ký số; url = địa chỉ tải
  // ngoài tên miền trang, do máy chủ tìm. sha256 + ky_boi: bộ cài đã dùng lượt này. bo_cai_app = app chính mà một bộ cài đã đồng ý cài ra (mỗi bộ cài một app).
  `create table if not exists trang_cai (
    id text primary key,
    child_id text not null references children(id) on delete cascade,
    mien text not null,
    url text[] not null default '{}',
    tao_luc timestamptz not null,
    het_han timestamptz not null,
    sha256 text,
    ky_boi text,
    dung_luc timestamptz
  )`,
  `create index if not exists trang_cai_con on trang_cai(child_id, het_han)`,
  // goc: địa chỉ tải ghi trên trang (chưa đi theo chuyển hướng) — tệp ở đích đổi địa chỉ mỗi lần tải thì máy con vẫn đối chiếu được
  `alter table trang_cai add column if not exists goc text[] not null default '{}'`,
  // cờ để dong-bo / nhip của Con không có lượt nào khỏi thêm vòng SQL (như co_tep)
  `alter table children add column if not exists co_trang_cai boolean not null default false`,
  `create table if not exists bo_cai_app (
    child_id text not null references children(id) on delete cascade,
    sha256 text not null,
    muc text not null,
    tao_luc timestamptz not null,
    primary key (child_id, sha256)
  )`,
  // sha_app: app không ghi tên nào chỉ được cho theo băm ⇒ các bản đã cho (mới nhất trước), để bản tự cập nhật thay bản cũ
  `alter table bo_cai_app add column if not exists sha_app text[] not null default '{}'`,
  // lời xin tự được đồng ý nhờ lượt trang_cai: tên miền trang
  `alter table requests add column if not exists trang_cai text`,
];
