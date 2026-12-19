#!/usr/bin/env bash
# Kiểm nhanh phần «khiên» Screen Time (#1069) sau `AIIGROW_KHIEN=1 npx expo prebuild --platform ios --clean`:
#   - ios/AiiGrow.xcodeproj có 3 target extension (AiiGrowMonitor, AiiGrowShieldConfig, AiiGrowShieldAction) đúng bundle id
#   - 4 file .entitlements (app + 3 extension) có com.apple.developer.family-controls + app group group.vn.aiilab.aiigrow
#   - Info.plist app có BGTask vn.aiilab.aiigrow.nhip, UIBackgroundModes fetch, AiiGrowAppGroup
#   - module native aiigrow-khien (#1070): Podfile không loại module, Podfile.lock (sau pod install) có pod AiigrowKhien
#   - app/extension có PrivacyInfo.xcprivacy khai UserDefaults của app group (1C8F.1)
#   - (tuỳ chọn) kiem-khien.sh <đường/AiiGrow.app>: .app đã build (không cần ký) — đủ 3 .appex đúng bundle id, điểm mở rộng, số bản, app group,
#     privacy manifest; khoá NS*UsageDescription khớp hai chiều với API quyền có trong nhị phân
#   - kiem-khien.sh --ipa <tệp.ipa>: gói phát — như trên, thêm chữ ký hợp lệ, đủ entitlement, đúng profile AppStore
# Dùng: bash mobile/scripts/kiem-khien.sh [AiiGrow.app | --ipa tệp.ipa]   (chạy ở đâu cũng được). Thoát ≠ 0 nếu thiếu.
set -uo pipefail
M="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IOS="$M/ios"; NG="$M/ios-khien"; GROUP=group.vn.aiilab.aiigrow
XAU=0
ok() { echo "  đạt  $1"; }
sai() { echo "  SAI  $1"; XAU=1; }
pb() { /usr/libexec/PlistBuddy -c "Print :$2" "$1" 2>/dev/null; }
# PrivacyInfo.xcprivacy khai NSPrivacyAccessedAPICategoryUserDefaults + lý do 1C8F.1
rieng_tu() {
  [[ -f "$1" ]] || return 1
  local i=0 t
  while t="$(pb "$1" "NSPrivacyAccessedAPITypes:$i:NSPrivacyAccessedAPIType")" && [[ -n "$t" ]]; do
    [[ "$t" = NSPrivacyAccessedAPICategoryUserDefaults ]] \
      && pb "$1" "NSPrivacyAccessedAPITypes:$i:NSPrivacyAccessedAPITypeReasons" | grep -qx ' *1C8F\.1' && return 0
    i=$((i + 1))
  done
  return 1
}

# API quyền trong nhị phân (lớp Objective-C) ⇔ khoá Info.plist của app. Thiếu khoá: iOS dừng app lúc gọi, App Store trả ITMS-90683.
# Micro không có ở chiều «thiếu» ngoài AVAudioRecorder: expo-camera / expo-image-picker luôn link lớp xin micro dù app tắt ghi âm.
QUYEN_API='AVCaptureDevice|NSCameraUsageDescription
PHPhotoLibrary|NSPhotoLibraryUsageDescription
LAContext|NSFaceIDUsageDescription
AVAudioRecorder|NSMicrophoneUsageDescription
CLLocationManager|NSLocationWhenInUseUsageDescription
CNContactStore|NSContactsUsageDescription
EKEventStore|NSCalendarsFullAccessUsageDescription
CBCentralManager|NSBluetoothAlwaysUsageDescription
CBPeripheralManager|NSBluetoothAlwaysUsageDescription
CMPedometer|NSMotionUsageDescription
CMMotionActivityManager|NSMotionUsageDescription
ATTrackingManager|NSUserTrackingUsageDescription
SFSpeechRecognizer|NSSpeechRecognitionUsageDescription
MPMediaLibrary|NSAppleMusicUsageDescription'

# kiem_goi <AiiGrow.app>: phần không cần chữ ký, dùng chung cho .app vừa build và .ipa
kiem_goi() {
  local app="$1" so ban t d b diem tep ky lop khoa co
  so="$(pb "$app/Info.plist" CFBundleVersion)"; ban="$(pb "$app/Info.plist" CFBundleShortVersionString)"
  [[ -n "$so" ]] && [[ "$(pb "$app/Info.plist" CFBundleIdentifier)" = vn.aiilab.aiigrow ]] && ok "app vn.aiilab.aiigrow $ban ($so)" || sai "app: sai bundle id / thiếu số build"
  rieng_tu "$app/PrivacyInfo.xcprivacy" && ok "app PrivacyInfo.xcprivacy (1C8F.1)" || sai "app: PrivacyInfo.xcprivacy thiếu UserDefaults 1C8F.1"
  for t in Monitor:monitor:com.apple.deviceactivity.monitor-extension ShieldConfig:shieldconfig:com.apple.ManagedSettingsUI.shield-configuration-service \
           ShieldAction:shieldaction:com.apple.ManagedSettings.shield-action-service; do
    IFS=: read -r d b diem <<<"$t"; d="$app/PlugIns/AiiGrow$d.appex"; b="vn.aiilab.aiigrow.$b"
    [[ -d "$d" ]] || { sai "thiếu PlugIns/$(basename "$d")"; continue; }
    [[ -s "$d/$(basename "$d" .appex)" ]] && [[ "$(pb "$d/Info.plist" CFBundleIdentifier)" = "$b" ]] && ok "$(basename "$d") ($b)" || sai "$(basename "$d"): thiếu nhị phân / sai bundle id"
    [[ "$(pb "$d/Info.plist" CFBundleVersion)" = "$so" ]] && [[ "$(pb "$d/Info.plist" CFBundleShortVersionString)" = "$ban" ]] \
      && ok "  cùng bản với app" || sai "$(basename "$d"): số bản lệch app"
    [[ "$(pb "$d/Info.plist" NSExtension:NSExtensionPointIdentifier)" = "$diem" ]] && ok "  $diem" || sai "$(basename "$d"): sai NSExtensionPointIdentifier"
    [[ "$(pb "$d/Info.plist" AiiGrowAppGroup)" = "$GROUP" ]] && ok "  AiiGrowAppGroup" || sai "$(basename "$d"): AiiGrowAppGroup khác $GROUP"
    rieng_tu "$d/PrivacyInfo.xcprivacy" && ok "  PrivacyInfo.xcprivacy (1C8F.1)" || sai "$(basename "$d"): PrivacyInfo.xcprivacy thiếu UserDefaults 1C8F.1"
  done

  # nm -u: ký hiệu nhập từ hệ thống, còn cả trong nhị phân đã strip. Không đọc được nhị phân nào ⇒ cổng không có nghĩa, phải đỏ.
  ky="$(for tep in "$app/$(pb "$app/Info.plist" CFBundleExecutable)" "$app"/Frameworks/*.framework "$app"/PlugIns/*.appex; do
    [[ -d "$tep" ]] && tep="$tep/$(basename "${tep%.*}")"
    [[ -f "$tep" ]] && nm -u "$tep" 2>/dev/null
  done | grep -oE '_OBJC_CLASS_\$_[A-Za-z0-9]+' | sort -u)"
  [[ -n "$ky" ]] || { sai "không đọc được ký hiệu nhị phân của $app"; return; }
  co=' '
  while IFS='|' read -r lop khoa; do
    grep -qx "_OBJC_CLASS_\\\$_$lop" <<<"$ky" || continue
    co="$co$khoa "
    [[ -n "$(pb "$app/Info.plist" "$khoa")" ]] && ok "$lop ⇒ $khoa" || sai "nhị phân dùng $lop mà Info.plist thiếu $khoa"
  done <<<"$QUYEN_API"
  for khoa in $(plutil -convert xml1 -o - "$app/Info.plist" | sed -nE 's#.*<key>(NS[A-Za-z]+UsageDescription)</key>.*#\1#p'); do
    case "$co" in *" $khoa "*) ;; *) sai "Info.plist có $khoa mà nhị phân không dùng API tương ứng" ;; esac
  done
}

if [[ "${1:-}" = --ipa ]]; then
  T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
  unzip -q "$2" -d "$T" || { echo "không mở được $2"; exit 2; }
  APP="$(ls -d "$T"/Payload/*.app | head -1)"
  echo "== nội dung gói"; kiem_goi "$APP"
  for x in "$APP|vn.aiilab.aiigrow" "$APP/PlugIns/AiiGrowMonitor.appex|vn.aiilab.aiigrow.monitor" \
           "$APP/PlugIns/AiiGrowShieldConfig.appex|vn.aiilab.aiigrow.shieldconfig" "$APP/PlugIns/AiiGrowShieldAction.appex|vn.aiilab.aiigrow.shieldaction"; do
    d="${x%|*}"; b="${x##*|}"
    echo "== $b"
    [[ -d "$d" ]] || { sai "thiếu $(basename "$d")"; continue; }
    codesign --verify --strict "$d" 2>/dev/null && ok "chữ ký hợp lệ" || sai "chữ ký hỏng"
    codesign -d --entitlements - --xml "$d" > "$T/e.plist" 2>/dev/null
    [[ "$(pb "$T/e.plist" com.apple.developer.family-controls)" = true ]] && ok "family-controls" || sai "thiếu family-controls"
    pb "$T/e.plist" com.apple.security.application-groups | grep -qx " *$GROUP" && ok "$GROUP" || sai "thiếu $GROUP"
    [[ "$(pb "$T/e.plist" application-identifier)" = "ADUL7HT969.$b" ]] && ok "application-identifier" || sai "application-identifier lệch"
    security cms -D -i "$d/embedded.mobileprovision" > "$T/p.plist" 2>/dev/null
    [[ "$(pb "$T/p.plist" Name)" = "$b AppStore" ]] && ok "profile «$b AppStore»" || sai "profile $(pb "$T/p.plist" Name)"
  done
  [[ "$XAU" = 0 ]] && echo "KHIÊN .ipa: đạt" || echo "KHIÊN .ipa: SAI"
  exit "$XAU"
fi

PBX="$IOS/AiiGrow.xcodeproj/project.pbxproj"
[[ -f "$PBX" ]] || { echo "chưa có $PBX — chạy AIIGROW_KHIEN=1 npx expo prebuild --platform ios --clean trước"; exit 2; }

echo "== target extension"
for t in Monitor:monitor ShieldConfig:shieldconfig ShieldAction:shieldaction; do
  ten="AiiGrow${t%%:*}"; bid="vn.aiilab.aiigrow.${t##*:}"
  # dự án có thể ghi tên có/không ngoặc kép
  grep -q 'productType = "com.apple.product-type.app-extension"' "$PBX" && grep -qE "name = \"?$ten\"?;" "$PBX" \
    && grep -qE "PRODUCT_BUNDLE_IDENTIFIER = \"?$bid\"?;" "$PBX" && ok "$ten ($bid)" || sai "$ten ($bid) chưa có trong dự án"
done
grep -q "Embed Foundation Extensions" "$PBX" && ok "phase nhúng extension" || sai "thiếu phase Embed Foundation Extensions"

echo "== entitlements"
for f in "$IOS/AiiGrow/AiiGrow.entitlements" "$NG/Monitor/Monitor.entitlements" "$NG/ShieldConfig/ShieldConfig.entitlements" "$NG/ShieldAction/ShieldAction.entitlements"; do
  [[ -f "$f" ]] || { sai "thiếu $f"; continue; }
  [[ "$(pb "$f" com.apple.developer.family-controls)" = true ]] && pb "$f" com.apple.security.application-groups | grep -qx " *$GROUP" \
    && ok "${f#"$M"/}" || sai "${f#"$M"/} thiếu family-controls hoặc $GROUP"
done

echo "== Info.plist app"
IP="$IOS/AiiGrow/Info.plist"
pb "$IP" BGTaskSchedulerPermittedIdentifiers | grep -qx " *vn.aiilab.aiigrow.nhip" && ok "BGTask vn.aiilab.aiigrow.nhip" || sai "thiếu BGTask"
pb "$IP" UIBackgroundModes | grep -qx " *fetch" && ok "UIBackgroundModes fetch" || sai "thiếu UIBackgroundModes fetch"
[[ "$(pb "$IP" AiiGrowAppGroup)" = "$GROUP" ]] && ok "AiiGrowAppGroup" || sai "thiếu AiiGrowAppGroup"

echo "== privacy manifest"
rieng_tu "$IOS/AiiGrow/PrivacyInfo.xcprivacy" && ok "app (1C8F.1)" || sai "ios/AiiGrow/PrivacyInfo.xcprivacy thiếu UserDefaults 1C8F.1"
rieng_tu "$NG/ConCore/PrivacyInfo.xcprivacy" && ok "extension (1C8F.1)" || sai "ios-khien/ConCore/PrivacyInfo.xcprivacy thiếu UserDefaults 1C8F.1"

echo "== module native aiigrow-khien"
if [[ ! -f "$IOS/Podfile" ]]; then sai "thiếu ios/Podfile"
elif grep -q "exclude: \['aiigrow-khien'\]" "$IOS/Podfile"; then sai "Podfile loại aiigrow-khien (prebuild thiếu AIIGROW_KHIEN=1?)"; else ok "Podfile không loại module"; fi
if [[ -f "$IOS/Podfile.lock" ]]; then
  grep -q "AiigrowKhien (from .*ios-khien" "$IOS/Podfile.lock" && ok "pod AiigrowKhien (ios-khien)" || sai "Podfile.lock chưa có pod AiigrowKhien"
else
  echo "  bỏ   Podfile.lock chưa có (chưa pod install)"
fi

if [[ $# -gt 0 ]]; then
  echo "== sản phẩm $1"
  kiem_goi "$1"
fi
[[ "$XAU" = 0 ]] && echo "KHIÊN: đạt" || echo "KHIÊN: SAI"
exit "$XAU"
