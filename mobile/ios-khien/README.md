# Khiên Screen Time iOS của app AiiGrow (nguồn Swift duy nhất)

Từ 08/12/2026 (#1068) iPhone/iPad chỉ có MỘT app: **AiiGrow** (`vn.aiilab.aiigrow`). Chế độ máy Con khoá máy bằng Screen Time API
(FamilyControls, ManagedSettings, DeviceActivity). Thư mục này là nguồn Swift duy nhất cho phần đó — chuyển từ `agent-ios/` (app rời
«AiiGrow Con», đang bỏ). Máy chủ coi máy là `platform = "ios"` (`server/lib/chuyen-doi.ts`, `case "ios"`).

| Thư mục | Biên dịch vào | Việc |
|---|---|---|
| `ConCore/` | 3 extension (nguồn chung) + module native app (#1070) | mô hình `nhip`, lập kế hoạch lịch/sự kiện (`KeHoach.swift`), suy khiên (`TinhKhien.swift`), API client, kho app group (`KhoChung.swift`), một lượt đồng bộ (`DongBo.swift`) |
| `HeThong/` | Monitor + module native app | bản thật: ManagedSettingsStore, DeviceActivityCenter, AuthorizationCenter, FamilyActivitySelection, Keychain, thông báo |
| `Monitor/` | extension `vn.aiilab.aiigrow.monitor` | chuông lịch / ngưỡng phút ⇒ suy lại khiên (không gọi mạng) |
| `ShieldConfig/` | extension `vn.aiilab.aiigrow.shieldconfig` | màn chặn tiếng Việt (+ `ManChan.xcassets`) |
| `ShieldAction/` | extension `vn.aiilab.aiigrow.shieldaction` | nút trên màn chặn ⇒ thông báo cục bộ mở app |
| `ExpoModule/` | pod `AiigrowKhien` (module native app, #1070) | vỏ Expo Modules: hàm JS (`mobile/modules/aiigrow-khien/index.ts`), bảng chọn app, BGAppRefreshTask `vn.aiilab.aiigrow.nhip`; logic thuần ở `ConCore/VoKhien.swift` |
| `Tests/` | `ConCoreTests` (`project.yml`) | test logic thuần ConCore (kể cả lớp vỏ `VoKhienTests`) |

Định danh: app group `group.vn.aiilab.aiigrow` (Info.plist khoá `AiiGrowAppGroup`, ConCore đọc lúc chạy), Keychain `vn.aiilab.aiigrow.khien`
(`AiiGrowKeychainService`), BGTask `vn.aiilab.aiigrow.nhip`, entitlement `com.apple.developer.family-controls` + app group ở app và 3 extension.
Các file dùng `#if canImport(ConCore)` nên vừa biên dịch được như framework riêng (test, agent-ios cũ) vừa biên dịch chung nguồn trong
từng target extension.

## Module native `aiigrow-khien` (#1070)
JS: `mobile/modules/aiigrow-khien` (autolinking Expo, `expo-module.config.json` trỏ `podspecPath` về `ios-khien/AiigrowKhien.podspec`).
Pod biên dịch `ConCore/` + `HeThong/` + `ExpoModule/` thẳng từ thư mục này. Khiên tắt (không `AIIGROW_KHIEN=1`) ⇒ plugin ghi
`use_expo_modules!(exclude: ['aiigrow-khien'])` vào Podfile: không link pod, JS nhận giá trị trung tính (`src/vo.ts`).

## Build
Config plugin `mobile/plugins/with-aiigrow-khien.js` thêm 3 target vào dự án Xcode lúc prebuild (tham chiếu thẳng `../ios-khien`, không chép).
**Mặc định tắt** — bản TestFlight chưa có entitlement Family Controls (Distribution) Apple duyệt. Build Development:

```bash
cd mobile
AIIGROW_KHIEN=1 CI=1 npx expo prebuild --platform ios --clean
bash scripts/kiem-khien.sh                      # 3 target, 4 entitlements, Info.plist
xcodebuild -workspace ios/AiiGrow.xcworkspace -scheme AiiGrow -destination 'generic/platform=iOS' CODE_SIGNING_ALLOWED=NO -jobs 2 build
# máy thật: mở ios/AiiGrow.xcworkspace, ký Automatic team ADUL7HT969, Debug ⇒ Run (Simulator không cấp quyền Family Controls được)
```

Test ConCore: `xcodegen generate && xcodebuild test -project KhienTest.xcodeproj -scheme ConCoreTests -destination 'platform=iOS Simulator,name=<máy>'`
(CI: workflow `agent-ios`, job `test`).

## Cần xin Apple trước khi phát TestFlight
Family Controls (Distribution) cho 4 bundle id: `vn.aiilab.aiigrow`, `vn.aiilab.aiigrow.monitor`, `vn.aiilab.aiigrow.shieldconfig`,
`vn.aiilab.aiigrow.shieldaction` (+ App Groups `group.vn.aiilab.aiigrow`). Khi có: bật mặc định plugin và thêm profile AppStore cho
3 extension vào `scripts/testflight.sh`.
