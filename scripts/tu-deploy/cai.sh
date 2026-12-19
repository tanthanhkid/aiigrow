#!/bin/bash
# Cài job launchd vn.aiigrow.tu-deploy trên Mac giữ khoá SSH vào VPS (xem đầu tu-deploy.sh). Chạy lại được.
#   bash scripts/tu-deploy/cai.sh [thư mục checkout riêng]      mặc định ~/OFFLINE_FILES/Code/aiigrow-tu-deploy — CHỈ job dùng, mọi thay đổi trong đó bị xoá mỗi lượt
# Không tạo khoá / token nào: dùng ssh (VPS_HOST) và `gh` đã đăng nhập sẵn của người cài.
set -euo pipefail
NGUON="$(cd "$(dirname "$0")/../.." && pwd)"; DICH="${1:-$HOME/OFFLINE_FILES/Code/aiigrow-tu-deploy}"; NHAN=vn.aiigrow.tu-deploy
P="$HOME/Library/LaunchAgents/$NHAN.plist"
[[ -d "$DICH/.git" ]] || git clone -q https://github.com/tanthanhkid/aiigrow.git "$DICH"
git -C "$DICH" fetch -q origin main && git -C "$DICH" checkout -q --detach origin/main
[[ -f "$DICH/scripts/tu-deploy/tu-deploy.sh" ]] || { echo "main chưa có scripts/tu-deploy"; exit 1; }
# Mã client OAuth cho bản web (gitignore) — deploy-vps.sh dừng nếu thiếu
if [[ ! -f "$DICH/mobile/.env.local" ]]; then
  for f in "$NGUON/mobile/.env.local" "$HOME/OFFLINE_FILES/Code/aiigrow/mobile/.env.local"; do [[ -f "$f" ]] && { cp "$f" "$DICH/mobile/.env.local"; break; }; done
  [[ -f "$DICH/mobile/.env.local" ]] || { echo "Thiếu mobile/.env.local — chép vào $DICH/mobile/ rồi chạy lại"; exit 1; }
fi
mkdir -p "$(dirname "$P")" "$HOME/.aiigrow-tu-deploy"
cat > "$P" <<X
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$NHAN</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$DICH/scripts/tu-deploy/tu-deploy.sh</string></array>
  <key>EnvironmentVariables</key><dict><key>LANG</key><string>en_US.UTF-8</string><key>PATH</key><string>$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StartInterval</key><integer>600</integer>
  <key>RunAtLoad</key><true/>
  <key>Nice</key><integer>10</integer>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>$HOME/.aiigrow-tu-deploy/launchd.out</string>
  <key>StandardErrorPath</key><string>$HOME/.aiigrow-tu-deploy/launchd.out</string>
</dict></plist>
X
plutil -lint -s "$P"
# đang có lượt deploy dở ⇒ chờ xong rồi mới thay job (bootout giữa chừng để lại tiến trình dựng mồ côi)
/usr/bin/lockf -k -s -t 2700 "$HOME/.aiigrow-tu-deploy/khoa" /usr/bin/true || { echo "Lượt deploy đang chạy quá 45 phút — thử lại sau"; exit 1; }
launchctl bootout "gui/$(id -u)/$NHAN" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$P"
echo "Đã bật $NHAN (checkout $DICH). Tạm dừng: touch ~/.aiigrow-tu-deploy/TAM-DUNG · nhật ký: ~/Library/Logs/aiigrow-tu-deploy.log"
