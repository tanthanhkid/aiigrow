#!/bin/bash
# Build iOS app Expo này rồi đưa lên TestFlight, không mở Xcode (skill app-store-connect).
# Ký tay bằng cert "Apple Distribution" trong goblin-build.keychain + profile "<bundle> AppStore" của app và 3 extension khiên
# (~/.claude/skills/app-store-connect/scripts/bootstrap-distribution.sh <bundle>… tạo; App ID phải có sẵn App Groups + Family Controls (Distribution)).
# Bản phát BẬT khiên Screen Time (#1071). AIIGROW_KHIEN=0 ⇒ dựng bản không khiên (một profile, như trước 16/12). Khoá ASC: ~/.goblinrun-asc.env.
# Mỗi lần upload phải tăng ios.buildNumber trong app.json. Máy 16 GB: chỉ build một app một lúc.
#   ./scripts/testflight.sh              prebuild + archive + export + validate + upload
#   ./scripts/testflight.sh --khong-up   dừng sau validate
#   ./scripts/testflight.sh --bo-kiem-ci bỏ cổng CI (sửa gấp)
set -euo pipefail
export LANG="${LANG:-en_US.UTF-8}"      # pod install hỏng khi gọi từ launchd / phiên nền không có LANG
KHONG_UP=0; BO_CI=""
for a in "$@"; do case "$a" in --khong-up) KHONG_UP=1 ;; --bo-kiem-ci) BO_CI=--bo-kiem-ci ;; *) echo "tham số lạ: $a" >&2; exit 2 ;; esac; done
GOC="$(cd "$(dirname "$0")/.." && pwd)"; cd "$GOC"
TEAM=ADUL7HT969
read -r TEN BUNDLE <<<"$(python3 -c "import json;e=json.load(open('app.json'))['expo'];print(e['name'],e['ios']['bundleIdentifier'])")"
RA="$GOC/build-ios"; ARCHIVE="$RA/$TEN.xcarchive"
buoc() { printf '\n==> %s\n' "$1"; }
dung() { printf '\nDỪNG: %s\n' "$1" >&2; exit 1; }
set -a; . "$HOME/.goblinrun-asc.env"; set +a
# Bản native gọi thẳng máy chủ prod (src/lib/api.ts mặc định localhost cho dev)
export EXPO_PUBLIC_API="${EXPO_PUBLIC_API:-https://aiigrow.aiilab.vn}"
export AIIGROW_KHIEN="${AIIGROW_KHIEN:-1}"
BUNDLES=("$BUNDLE")
[[ "$AIIGROW_KHIEN" = 1 ]] && BUNDLES+=("$BUNDLE.monitor" "$BUNDLE.shieldconfig" "$BUNDLE.shieldaction")
: "${ASC_KEY_ID:?}"; : "${ASC_ISSUER_ID:?}"

# Cổng CI: commit này có run workflow «mobile» hoặc «quyen-apple» ĐỎ thì dừng (--khong-up: chỉ cảnh báo); đang chạy / chưa có run ⇒ cảnh báo, cho qua
if ! "$GOC/../scripts/ci/kiem-ci.sh" $BO_CI mobile quyen-apple; then
  [[ "$KHONG_UP" = 1 ]] && echo "!! cảnh báo (--khong-up): CI đỏ ở commit này" \
    || dung "CI đỏ ở commit này — sửa trước, hoặc --bo-kiem-ci nếu sửa gấp"
fi
# Cổng: gói expo-* lệch bản SDK thì dừng — TF build 21 crash lúc mở vì prebuild ExpoImageManipulator
# cần ký hiệu của ExpoModulesCore mới hơn (dyld «Symbol missing»). Sửa: npx expo install --fix
npm run -s check:expo || dung "phụ thuộc expo lệch SDK — chạy 'npx expo install --fix', commit rồi build lại"
# expo prebuild --clean sửa package.json (scripts ios/android) — khôi phục file đã theo dõi khi thoát nếu cây sạch lúc đầu
if [[ -z "$(git status --porcelain --untracked-files=no)" ]]; then trap 'git checkout -q -- :/' EXIT; fi
buoc "prebuild $TEN ($BUNDLE)"
CI=1 npx expo prebuild --platform ios --clean >/dev/null
(cd ios && pod install >/dev/null)
[[ "$AIIGROW_KHIEN" = 1 ]] && { bash scripts/kiem-khien.sh || dung "dự án iOS thiếu phần khiên"; }

buoc "mở keychain phân phối"
security unlock-keychain -p "${BUILD_KEYCHAIN_PASS:-goblin}" goblin-build.keychain || dung "chưa chạy bootstrap-distribution.sh"
for b in "${BUNDLES[@]}"; do
  grep -qal "<string>$b AppStore</string>" "$HOME/Library/MobileDevice/Provisioning Profiles/"* 2>/dev/null \
    || dung "thiếu profile '$b AppStore' — chạy bootstrap-distribution.sh $b"
done

buoc "archive Release"
rm -rf "$RA"; mkdir -p "$RA"
WS=$(ls -d ios/*.xcworkspace | head -1); SCHEME=$(basename "$WS" .xcworkspace)
xcodebuild -workspace "$WS" -scheme "$SCHEME" -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" -jobs 4 archive \
  DEVELOPMENT_TEAM=$TEAM CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="Apple Distribution" \
  PROVISIONING_PROFILE_SPECIFIER='$(PRODUCT_BUNDLE_IDENTIFIER) AppStore' OTHER_CODE_SIGN_FLAGS="--keychain goblin-build.keychain" > "$RA/archive.log" 2>&1 \
  || { grep -E "error:" "$RA/archive.log" | head -10; dung "archive lỗi — log $RA/archive.log"; }

buoc "export .ipa (ký tay)"
PROFILES=""; for b in "${BUNDLES[@]}"; do PROFILES+="<key>$b</key><string>$b AppStore</string>"; done
cat > "$RA/ExportOptions.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>method</key><string>app-store-connect</string><key>teamID</key><string>$TEAM</string>
<key>destination</key><string>export</string><key>signingStyle</key><string>manual</string>
<key>signingCertificate</key><string>Apple Distribution</string>
<key>provisioningProfiles</key><dict>$PROFILES</dict>
<key>manageAppVersionAndBuildNumber</key><false/></dict></plist>
PL
xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportPath "$RA/export" -exportOptionsPlist "$RA/ExportOptions.plist" > "$RA/export.log" 2>&1 \
  || { tail -15 "$RA/export.log"; dung "export lỗi"; }
IPA=$(ls "$RA"/export/*.ipa | head -1)

[[ "$AIIGROW_KHIEN" = 1 ]] && { buoc "kiểm chữ ký + entitlement khiên trong .ipa"; bash scripts/kiem-khien.sh --ipa "$IPA" || dung ".ipa thiếu quyền khiên"; }

buoc "validate $IPA"
xcrun altool --validate-app -f "$IPA" -t ios --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID" 2>&1 | tail -8
[[ "$KHONG_UP" = 1 ]] && exit 0
buoc "upload TestFlight"
xcrun altool --upload-app -f "$IPA" -t ios --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID" 2>&1 | tail -8
echo "Xong. Theo dõi: python3 ~/.claude/skills/app-store-connect/scripts/asc.py GET /v1/builds --params 'sort=-uploadedDate' 'limit=3'"
