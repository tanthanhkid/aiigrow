#!/usr/bin/env bash
# Kiểm nhanh phần «khiên» Screen Time (#1069) sau `AIIGROW_KHIEN=1 npx expo prebuild --platform ios --clean`:
#   - ios/AiiGrow.xcodeproj có 3 target extension (AiiGrowMonitor, AiiGrowShieldConfig, AiiGrowShieldAction) đúng bundle id
#   - 4 file .entitlements (app + 3 extension) có com.apple.developer.family-controls + app group group.vn.aiilab.aiigrow
#   - Info.plist app có BGTask vn.aiilab.aiigrow.nhip, UIBackgroundModes fetch, AiiGrowAppGroup
#   - module native aiigrow-khien (#1070): Podfile không loại module, Podfile.lock (sau pod install) có pod AiigrowKhien
#   - (tuỳ chọn) kiem-khien.sh <đường/AiiGrow.app>: .app đã build có PlugIns/ chứa đủ 3 .appex
# Dùng: bash mobile/scripts/kiem-khien.sh [AiiGrow.app]   (chạy ở đâu cũng được). Thoát ≠ 0 nếu thiếu.
set -uo pipefail
M="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IOS="$M/ios"; NG="$M/ios-khien"; GROUP=group.vn.aiilab.aiigrow
XAU=0
ok() { echo "  đạt  $1"; }
sai() { echo "  SAI  $1"; XAU=1; }
pb() { /usr/libexec/PlistBuddy -c "Print :$2" "$1" 2>/dev/null; }

PBX="$IOS/AiiGrow.xcodeproj/project.pbxproj"
[ -f "$PBX" ] || { echo "chưa có $PBX — chạy AIIGROW_KHIEN=1 npx expo prebuild --platform ios --clean trước"; exit 2; }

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
  [ -f "$f" ] || { sai "thiếu $f"; continue; }
  [ "$(pb "$f" com.apple.developer.family-controls)" = true ] && pb "$f" com.apple.security.application-groups | grep -qx " *$GROUP" \
    && ok "${f#"$M"/}" || sai "${f#"$M"/} thiếu family-controls hoặc $GROUP"
done

echo "== Info.plist app"
IP="$IOS/AiiGrow/Info.plist"
pb "$IP" BGTaskSchedulerPermittedIdentifiers | grep -qx " *vn.aiilab.aiigrow.nhip" && ok "BGTask vn.aiilab.aiigrow.nhip" || sai "thiếu BGTask"
pb "$IP" UIBackgroundModes | grep -qx " *fetch" && ok "UIBackgroundModes fetch" || sai "thiếu UIBackgroundModes fetch"
[ "$(pb "$IP" AiiGrowAppGroup)" = "$GROUP" ] && ok "AiiGrowAppGroup" || sai "thiếu AiiGrowAppGroup"

echo "== module native aiigrow-khien"
if [ ! -f "$IOS/Podfile" ]; then sai "thiếu ios/Podfile"
elif grep -q "exclude: \['aiigrow-khien'\]" "$IOS/Podfile"; then sai "Podfile loại aiigrow-khien (prebuild thiếu AIIGROW_KHIEN=1?)"; else ok "Podfile không loại module"; fi
if [ -f "$IOS/Podfile.lock" ]; then
  grep -q "AiigrowKhien (from .*ios-khien" "$IOS/Podfile.lock" && ok "pod AiigrowKhien (ios-khien)" || sai "Podfile.lock chưa có pod AiigrowKhien"
else
  echo "  bỏ   Podfile.lock chưa có (chưa pod install)"
fi

if [ $# -gt 0 ]; then
  echo "== sản phẩm $1"
  for t in Monitor ShieldConfig ShieldAction; do
    [ -d "$1/PlugIns/AiiGrow$t.appex" ] && ok "PlugIns/AiiGrow$t.appex" || sai "thiếu PlugIns/AiiGrow$t.appex"
  done
fi
[ "$XAU" = 0 ] && echo "KHIÊN: đạt" || echo "KHIÊN: SAI"
exit "$XAU"
