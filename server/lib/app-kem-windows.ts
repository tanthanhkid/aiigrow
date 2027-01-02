// #1527: app Windows tự cài / tự cập nhật cho mọi tài khoản (Bản đồ, Clipchamp, Quick Assist, OneDrive, Thời tiết, Solitaire, Xbox…) — thường hiện ra SAU lúc
// ghép máy (Con đăng nhập lần đầu, Windows cập nhật) ⇒ không phải «con cài app mới».
// CHỈ dùng cho việc BÁO (app-may.ts › dsAppMoi). KHÔNG đổi luật chặn: app ở đây vẫn «chưa xếp», vẫn ở «Mọi app trên máy» / «Thêm app», Con vẫn phải xin.
// Đừng gộp vào luat-app.ts › laCongCuHeThong (hàm đó biến app thành app hệ thống).
// So ĐÚNG định danh máy báo (Name gói Store / tên exe), không so tên hiển thị: tên Con đặt được. App của hãng khác Windows hay ghim sẵn (Spotify, TikTok…)
// KHÔNG ở đây vì con cũng tự cài được ⇒ vẫn báo.
const GOI_STORE = [
  "clipchamp.clipchamp", "microsoftcorporationii.quickassist", "microsoftcorporationii.microsoftfamily", "microsoftteams", "msteams",
  ...["3dbuilder", "bingfinance", "bingfoodanddrink", "binghealthandfitness", "bingnews", "bingsearch", "bingsports", "bingtravel", "bingweather", "copilot",
    "gamingapp", "gethelp", "getstarted", "messaging", "microsoft3dviewer", "microsoftedge.stable", "microsoftjournal", "microsoftofficehub", "microsoftsolitairecollection",
    "microsoftstickynotes", "mixedreality.portal", "mspaint", "office.onenote", "oneconnect", "onedrivesync", "outlookforwindows", "paint", "people",
    "powerautomatedesktop", "print3d", "screensketch", "skypeapp", "storepurchaseapp", "todos", "wallet", "whiteboard", "windows.devhome", "windows.photos",
    "windowsalarms", "windowscalculator", "windowscamera", "windowscommunicationsapps", "windowsfeedbackhub", "windowsmaps", "windowsnotepad", "windowsreadinglist",
    "windowssoundrecorder", "windowsstore", "windowsterminal", "xbox.tcui", "xboxapp", "xboxgameoverlay", "xboxgamingoverlay", "xboxidentityprovider",
    "xboxspeechtotextoverlay", "yourphone", "zunemusic", "zunevideo"].map((x) => `microsoft.${x}`),
];
const TEP_EXE = ["onedrive.exe", "onedrivesetup.exe", "quickassist.exe", "msedge.exe", "notepad.exe", "mspaint.exe", "wordpad.exe", "wmplayer.exe", "snippingtool.exe",
  "psr.exe", "wfs.exe", "stikynot.exe", "magnify.exe", "narrator.exe", "osk.exe"];
const MUC_KEM = new Set([...GOI_STORE, ...TEP_EXE]);

export const laAppKemWindows = (muc: unknown) => MUC_KEM.has(String(muc ?? "").trim().toLowerCase());
