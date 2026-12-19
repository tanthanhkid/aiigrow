// Kiểm tĩnh quyền Apple (CI workflow quyen-apple, job tinh — chạy được trên Linux, không cần Xcode).
//   node scripts/kiem-quyen-apple.mjs               kiểm mã đang có; thoát 1 nếu sai
//   node scripts/kiem-quyen-apple.mjs --doi-chung   thêm: phá thử từng mục trong bộ nhớ, cổng phải báo đúng lỗi đó
// Đầu vào app iOS là cấu hình Expo đã qua mọi config plugin (`expo config --type introspect`), không phải app.json thô: hai plugin cùng đặt
// một khoá thì chỉ thấy được chuỗi cuối cùng ở đây. Phần chỉ có sau khi build (nhị phân, .appex) do kiem-khien.sh <AiiGrow.app> kiểm.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const M = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const GOC = path.join(M, "..");
const require = createRequire(import.meta.url);
const plist = createRequire(require.resolve("expo/package.json"))("@expo/plist").default;   // phụ thuộc của expo, app không khai trực tiếp
const plugin = require("../plugins/with-aiigrow-khien.js");

const APP = "vn.aiilab.aiigrow";
const GROUP = "group.vn.aiilab.aiigrow";
const FC = "com.apple.developer.family-controls";
const AG = "com.apple.security.application-groups";
const DIEM = {
  AiiGrowMonitor: "com.apple.deviceactivity.monitor-extension",
  AiiGrowShieldConfig: "com.apple.ManagedSettingsUI.shield-configuration-service",
  AiiGrowShieldAction: "com.apple.ManagedSettings.shield-action-service",
};

// Khoá xin quyền: `dung` = mã của mình gọi (JS hoặc Swift) ⇒ bắt buộc có khoá; `lop` = lớp hệ thống trong mã Swift/ObjC của thư viện
// ⇒ được phép có khoá. Có khoá mà không khớp cả hai ⇒ thừa.
const QUYEN = {
  NSCameraUsageDescription: { dung: /\bCameraView\b|useCameraPermissions|launchCameraAsync|AVCaptureDevice|AVCaptureSession|sourceType = \.camera/, lop: /AVCaptureDevice/ },
  NSPhotoLibraryUsageDescription: { dung: /launchImageLibraryAsync|requestMediaLibraryPermissionsAsync|PHPhotoLibrary|UIImagePickerController/, lop: /PHPhotoLibrary|PHAsset/ },
  NSMicrophoneUsageDescription: { dung: /useMicrophonePermissions|requestMicrophonePermissionsAsync|requestRecordingPermissionsAsync|\.recordAsync\(|AVAudioRecorder|requestRecordPermission/, lop: /(?!)/ },
  NSFaceIDUsageDescription: { dung: /requireAuthentication|LocalAuthentication|LAContext/, lop: /LAContext/ },
  NSLocationWhenInUseUsageDescription: { dung: /expo-location|CLLocationManager/, lop: /CLLocationManager/ },
  NSContactsUsageDescription: { dung: /expo-contacts|CNContactStore/, lop: /CNContactStore/ },
  NSCalendarsFullAccessUsageDescription: { dung: /expo-calendar|EKEventStore/, lop: /EKEventStore/ },
  NSBluetoothAlwaysUsageDescription: { dung: /CBCentralManager|CBPeripheralManager/, lop: /CBCentralManager|CBPeripheralManager/ },
  NSMotionUsageDescription: { dung: /CMPedometer|CMMotionActivityManager|\bPedometer\b/, lop: /CMPedometer|CMMotionActivityManager/ },
  NSUserTrackingUsageDescription: { dung: /expo-tracking-transparency|ATTrackingManager/, lop: /ATTrackingManager/ },
  NSSpeechRecognitionUsageDescription: { dung: /SFSpeechRecognizer/, lop: /SFSpeechRecognizer/ },
  NSLocalNetworkUsageDescription: { dung: /NWBrowser|NetServiceBrowser|MCNearbyService/, lop: /NWBrowser|NetServiceBrowser/ },
  NSAppleEventsUsageDescription: { dung: /NSAppleScript|NSAppleEventDescriptor|osascript/, lop: /(?!)/ },
};
// macOS: quyền TCC không khai trong Info.plist được, Ba Mẹ phải bật tay ⇒ mã bắt đầu dùng thì phải kèm hướng dẫn cài rồi mới thêm vào đây.
const TCC_MAC = {
  "Ghi màn hình": /SCShareableContent|SCStream\b|CGWindowListCreateImage|CGDisplayCreateImage|CGRequestScreenCaptureAccess/,
  "Trợ năng": /AXIsProcessTrusted|AXUIElementCreate/,
  "Theo dõi bàn phím": /CGEvent\.tapCreate|CGEventTapCreate|IOHIDRequestAccess|addGlobalMonitorForEvents/,
};

const doc = (p) => fs.readFileSync(path.join(GOC, p), "utf8");
const docPlist = (p) => plist.parse(doc(p));
/** Nối nội dung mọi tệp có đuôi trong `duoi` dưới thư mục, bỏ test và chú thích. */
function gom(thuMuc, duoi) {
  const goc = path.join(GOC, thuMuc);
  if (!fs.existsSync(goc)) return "";
  return fs.readdirSync(goc, { recursive: true })
    .filter((f) => duoi.some((d) => f.endsWith(d)) && !/(?:(^|\/)(Tests|node_modules|android)\/)|(?:\.test\.)|(?:\.web\.tsx?$)/.test(f))
    .sort().map((f) => boChuThich(fs.readFileSync(path.join(goc, f), "utf8"))).join("\n");
}
const boChuThich = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;{}(),])\/\/.*$/gm, "$1");

function cauHinh(khien) {
  const ra = execFileSync("npx", ["expo", "config", "--type", "introspect", "--json"], {
    cwd: M, encoding: "utf8", maxBuffer: 64e6, env: { ...process.env, AIIGROW_KHIEN: khien, AIIGROW_APPLINKS: "", EXPO_PUBLIC_API: "", EXPO_OFFLINE: "1", CI: "1" },
  });
  const c = JSON.parse(ra.slice(ra.indexOf("{")));
  const { infoPlist, entitlements } = c._internal.modResults.ios;
  return { infoPlist, entitlements, plugins: c.plugins, ios: c.ios };
}

function napDauVao() {
  // introspect lấy ios/ đã sinh (nếu có) làm nền ⇒ kết quả của lần prebuild trước, không phải của cấu hình đang có
  if (fs.existsSync(path.join(M, "ios"))) { console.error("có mobile/ios (do prebuild sinh) — xoá rồi chạy lại"); process.exit(2); }
  const NG = path.join(M, "ios-khien");
  const pk = JSON.parse(doc("mobile/package.json"));
  const KH = "mobile/ios-khien";
  return {
    bat: cauHinh("1"), tat: cauHinh("0"),
    ext: plugin.EXTENSIONS(NG).map((e) => {
      const ent = fs.readdirSync(path.join(NG, e.thuMuc)).find((f) => f.endsWith(".entitlements"));
      const rt = e.taiNguyen.find((f) => path.basename(f) === "PrivacyInfo.xcprivacy");
      return {
        ...e, ent: docPlist(`${KH}/${e.thuMuc}/${ent}`), info: docPlist(`${KH}/${e.thuMuc}/Info.plist`),
        ma: e.swift.map((f) => boChuThich(doc(`${KH}/${f}`))).join("\n"), riengTu: rt ? docPlist(`${KH}/${rt}`) : null,
      };
    }),
    maApp: gom("mobile/src", [".ts", ".tsx"]) + gom("mobile/modules", [".ts"]) + gom(KH, [".swift"]),
    maThuVien: Object.keys(pk.dependencies).map((d) => gom(`mobile/node_modules/${d}/ios`, [".swift", ".m", ".mm"])).join("\n"),
    testflight: doc("mobile/scripts/testflight.sh"),
    push: doc("server/lib/push.ts"), aasa: doc("server/lib/ios-link.ts"),
    mac: {
      info: docPlist("agent-mac/goi/Info.plist.in"), ma: gom("agent-mac/Sources", [".swift"]), goi: doc("agent-mac/goi/build-pkg.sh"),
      daemon: docPlist("agent-mac/goi/vn.aiilab.aiigrow.daemon.plist"), tray: docPlist("agent-mac/goi/vn.aiilab.aiigrow.tray.plist"),
    },
    // App rời «AiiGrow Con» đang bỏ: còn trong repo và còn build ở agent-ios thì vẫn giữ cho khớp.
    cu: fs.existsSync(path.join(GOC, "agent-ios/App/Info.plist")) ? {
      info: docPlist("agent-ios/App/Info.plist"), ma: gom("agent-ios/App", [".swift"]) + gom(`${KH}/HeThong`, [".swift"]),
      ent: ["App/AiiGrowCon", "Monitor/Monitor", "ShieldConfig/ShieldConfig", "ShieldAction/ShieldAction"].map((f) => docPlist(`agent-ios/${f}.entitlements`)),
    } : null,
  };
}

function kiem(d) {
  const loi = [];
  const can = (dk, cau) => { if (!dk) loi.push(cau); };
  const khoaQuyen = (noi, info, ma, thuVien) => {
    for (const [k, { dung, lop }] of Object.entries(QUYEN)) {
      const co = k in info;
      if (dung.test(ma)) can(co, `${noi}: mã dùng ${ma.match(dung)[0]} mà thiếu ${k}`);
      else if (co) can(lop.test(thuVien), `${noi}: thừa ${k} — không mã nào dùng`);
    }
    for (const [k, v] of Object.entries(info)) {
      if (!/^NS\w+UsageDescription$/.test(k)) continue;
      can(k in QUYEN, `${noi}: ${k} chưa có trong bảng QUYEN của kiem-quyen-apple.mjs`);
      can(typeof v === "string" && v.trim().length >= 15 && !/^Allow \$\(PRODUCT_NAME\)/.test(v), `${noi}: ${k} để trống hoặc còn câu mẫu tiếng Anh: «${v}»`);
    }
  };
  const nhomDung = (noi, e, group = GROUP) => {
    can(e[FC] === true, `${noi}: entitlements thiếu ${FC}`);
    can(JSON.stringify(e[AG]) === JSON.stringify([group]), `${noi}: app group ${JSON.stringify(e[AG])} khác ["${group}"]`);
  };
  const coKhoChung = (m) => m?.NSPrivacyAccessedAPITypes?.some((t) => t.NSPrivacyAccessedAPIType === "NSPrivacyAccessedAPICategoryUserDefaults"
    && t.NSPrivacyAccessedAPITypeReasons?.includes("1C8F.1"));

  // --- app iOS, khiên bật ---
  const { infoPlist: ip, entitlements: ent, ios, plugins } = d.bat;
  can(ios.bundleIdentifier === APP, `app: bundle id ${ios.bundleIdentifier} khác ${APP}`);
  nhomDung("app", ent);
  can(ip.AiiGrowAppGroup === GROUP, `app: Info.plist AiiGrowAppGroup = ${ip.AiiGrowAppGroup}`);
  can(ip.ITSAppUsesNonExemptEncryption === false, "app: thiếu ITSAppUsesNonExemptEncryption=false");
  khoaQuyen("app", ip, d.maApp, d.maThuVien);
  // Hai plugin cùng đặt một khoá với câu khác nhau ⇒ một câu bị đè im lặng, người dùng không thấy mục đích đó.
  const cau = new Set(Object.values(ip));
  for (const [ten, cfg] of plugins.filter(Array.isArray)) {
    for (const [k, v] of Object.entries(cfg ?? {})) {
      if (/Permission$/.test(k) && typeof v === "string") can(cau.has(v), `app: câu ${k} của ${ten} bị plugin khác đè, không tới Info.plist: «${v}»`);
    }
  }
  if (/UserDefaults\(suiteName/.test(d.maApp)) can(coKhoChung(ios.privacyManifests), "app: privacyManifests thiếu UserDefaults 1C8F.1 (app group)");

  // BGTask và chế độ nền: id đăng ký trong mã = id khai; chế độ nền khai phải có mã dùng
  const choPhep = ip.BGTaskSchedulerPermittedIdentifiers ?? [];
  const cheDo = ip.UIBackgroundModes ?? [];
  const dangKy = /BGTaskScheduler\.shared\.register/.test(d.maApp) ? [...d.maApp.matchAll(/static let id = "([\w.]+)"/g)].map((m) => m[1]) : [];
  can(JSON.stringify([...dangKy].sort()) === JSON.stringify([...choPhep].sort()), `app: BGTask khai ${JSON.stringify(choPhep)} khác id mã đăng ký ${JSON.stringify(dangKy)}`);
  const NEN = {
    fetch: /BGAppRefreshTaskRequest/.test(d.maApp), processing: /BGProcessingTaskRequest/.test(d.maApp),
    "remote-notification": /content-available/.test(d.push),
  };
  for (const [k, dung] of Object.entries(NEN)) can(dung === cheDo.includes(k), `app: UIBackgroundModes «${k}» ${dung ? "thiếu" : "khai mà không dùng"}`);
  for (const k of cheDo) can(k in NEN, `app: UIBackgroundModes «${k}» không có mã dùng`);

  // Push và universal link: entitlement app khớp phía máy chủ
  can(ent["aps-environment"] === "production", `app: aps-environment = ${ent["aps-environment"]} (bản TestFlight/App Store phải production)`);
  can(d.push.includes(`"${APP}"`), `máy chủ: push.ts không có apns-topic mặc định ${APP}`);
  can(ent["com.apple.developer.associated-domains"]?.includes("applinks:aiigrow.aiilab.vn"), "app: thiếu associated-domains applinks:aiigrow.aiilab.vn");
  can(d.aasa.includes(`BUNDLE_APP = "${APP}"`), `máy chủ: ios-link.ts (AASA) không trỏ ${APP}`);
  const team = d.testflight.match(/^TEAM=(\w+)/m)?.[1];
  can(team && d.aasa.includes(`TEAM_MAC_DINH = "${team}"`), `máy chủ: Team ID trong AASA khác testflight.sh (${team})`);

  // --- 3 extension ---
  can(JSON.stringify(d.ext.map((e) => e.ten).sort()) === JSON.stringify(Object.keys(DIEM).sort()), `extension: ${d.ext.map((e) => e.ten)} khác ${Object.keys(DIEM)}`);
  for (const e of d.ext) {
    can(e.bundle.startsWith(`${APP}.`), `${e.ten}: bundle id ${e.bundle} phải nằm dưới ${APP}.`);
    can(d.testflight.includes(`"$BUNDLE.${e.bundle.slice(APP.length + 1)}"`), `${e.ten}: testflight.sh không ký ${e.bundle}`);
    nhomDung(e.ten, e.ent);
    can(e.info.AiiGrowAppGroup === GROUP, `${e.ten}: Info.plist AiiGrowAppGroup = ${e.info.AiiGrowAppGroup}`);
    can(e.info.AiiGrowKeychainService === ip.AiiGrowKeychainService, `${e.ten}: AiiGrowKeychainService khác app`);
    const x = e.info.NSExtension ?? {};
    can(x.NSExtensionPointIdentifier === DIEM[e.ten], `${e.ten}: NSExtensionPointIdentifier = ${x.NSExtensionPointIdentifier}`);
    const lop = String(x.NSExtensionPrincipalClass).split(".").pop();
    can(new RegExp(`class ${lop}\\b`).test(e.ma), `${e.ten}: không có lớp ${lop} (NSExtensionPrincipalClass)`);
    khoaQuyen(e.ten, e.info, e.ma, "");
    if (/UserDefaults\(suiteName/.test(e.ma)) can(coKhoChung(e.riengTu), `${e.ten}: PrivacyInfo.xcprivacy thiếu UserDefaults 1C8F.1`);
  }

  // --- khiên tắt: không được xin quyền mà profile thường không có ---
  can(!(FC in d.tat.entitlements) && !(AG in d.tat.entitlements), "khiên tắt: app vẫn còn entitlement Family Controls / app group");
  can(!d.tat.infoPlist.BGTaskSchedulerPermittedIdentifiers && !d.tat.infoPlist.UIBackgroundModes, "khiên tắt: app vẫn khai chạy nền");

  // --- agent Mac ---
  const m = d.mac;
  khoaQuyen("agent-mac", m.info, m.ma, "");
  can(m.info.CFBundleIdentifier === APP, `agent-mac: bundle id ${m.info.CFBundleIdentifier}`);
  for (const [ten, re] of Object.entries(TCC_MAC)) can(!re.test(m.ma), `agent-mac: mã dùng ${m.ma.match(re)?.[0]} cần quyền «${ten}» — chưa có trong hướng dẫn cài`);
  // TCC nhận app theo danh tính ký: daemon và app phải ký cùng identifier + hardened runtime (điều kiện notarize)
  const kyThat = m.goi.split("\n").filter((l) => /codesign .*\$KY_APP/.test(l));
  can(kyThat.length === 2 && kyThat.every((l) => /--options runtime/.test(l)), "agent-mac: ký phát hành thiếu --options runtime");
  can(kyThat.some((l) => l.includes(`--identifier ${APP} `) && l.includes("aiigrow-daemon")), `agent-mac: daemon không ký identifier ${APP}`);
  for (const [l, p, ten] of [["daemon", m.daemon, "aiigrow-daemon"], ["tray", m.tray, m.info.CFBundleExecutable]]) {
    can(p.Label === `${APP}.${l}` && p.ProgramArguments?.[0] === `/Applications/AiiGrow.app/Contents/MacOS/${ten}`, `agent-mac: launchd ${l} sai Label hoặc đường dẫn`);
  }

  // --- app rời cũ ---
  if (d.cu) {
    for (const e of d.cu.ent) nhomDung("agent-ios (cũ)", e, d.cu.info.AiiGrowAppGroup);
    khoaQuyen("agent-ios (cũ)", d.cu.info, d.cu.ma, "");
  }
  return loi;
}

// [tên, phá gì, lỗi phải thấy]
const DOI_CHUNG = [
  ["bỏ Family Controls của app", (d) => { delete d.bat.entitlements[FC]; }, /^app: entitlements thiếu/],
  ["bỏ Family Controls của một extension", (d) => { delete d.ext[2].ent[FC]; }, /^AiiGrowShieldAction: entitlements thiếu/],
  ["app group extension lệch app", (d) => { d.ext[0].ent[AG] = ["group.khac"]; }, /^AiiGrowMonitor: app group/],
  ["bundle id extension ngoài app", (d) => { d.ext[1].bundle = "vn.aiilab.khac"; }, /^AiiGrowShieldConfig: bundle id/],
  ["sai điểm mở rộng", (d) => { d.ext[1].info.NSExtension.NSExtensionPointIdentifier = "x"; }, /NSExtensionPointIdentifier = x/],
  ["đổi tên lớp chính của extension", (d) => { d.ext[0].ma = d.ext[0].ma.replaceAll("MonitorExtension", "Khac"); }, /không có lớp MonitorExtension/],
  ["thiếu câu xin camera", (d) => { delete d.bat.infoPlist.NSCameraUsageDescription; }, /thiếu NSCameraUsageDescription/],
  ["mã bắt đầu dùng vị trí", (d) => { d.maApp += 'import * as L from "expo-location";'; }, /thiếu NSLocationWhenInUseUsageDescription/],
  ["khai quyền không dùng", (d) => { d.bat.infoPlist.NSContactsUsageDescription = "AiiGrow đọc danh bạ của Ba Mẹ."; }, /thừa NSContactsUsageDescription/],
  ["còn câu mẫu tiếng Anh", (d) => { d.bat.infoPlist.NSFaceIDUsageDescription = "Allow $(PRODUCT_NAME) to access your Face ID biometric data."; }, /NSFaceIDUsageDescription để trống hoặc còn câu mẫu/],
  ["hai plugin đặt hai câu camera", (d) => { d.bat.plugins.find((p) => p[0] === "expo-camera")[1].cameraPermission = "Câu khác cho camera."; }, /cameraPermission của expo-camera bị plugin khác đè/],
  ["bỏ privacy manifest của extension", (d) => { d.ext[0].riengTu = null; }, /^AiiGrowMonitor: PrivacyInfo/],
  ["bỏ privacy manifest của app", (d) => { delete d.bat.ios.privacyManifests; }, /^app: privacyManifests/],
  ["BGTask lệch id", (d) => { d.bat.infoPlist.BGTaskSchedulerPermittedIdentifiers = ["vn.aiilab.aiigrow.khac"]; }, /BGTask khai/],
  ["bỏ chế độ nền fetch", (d) => { d.bat.infoPlist.UIBackgroundModes = []; }, /«fetch» thiếu/],
  ["khai chế độ nền không dùng", (d) => { d.bat.infoPlist.UIBackgroundModes.push("location"); }, /«location» không có mã dùng/],
  ["aps-environment development", (d) => { d.bat.entitlements["aps-environment"] = "development"; }, /aps-environment = development/],
  ["khiên tắt mà còn Family Controls", (d) => { d.tat.entitlements[FC] = true; }, /^khiên tắt/],
  ["testflight.sh quên ký một extension", (d) => { d.testflight = d.testflight.replace('"$BUNDLE.monitor"', ""); }, /testflight\.sh không ký/],
  ["agent Mac chụp màn hình", (d) => { d.mac.ma += "CGWindowListCreateImage()"; }, /«Ghi màn hình»/],
  ["agent Mac ký thiếu hardened runtime", (d) => { d.mac.goi = d.mac.goi.replaceAll("--options runtime", ""); }, /thiếu --options runtime/],
];

const d = napDauVao();
const loi = kiem(d);
for (const l of loi) console.log(process.env.GITHUB_ACTIONS ? `::error::${l}` : `  SAI  ${l}`);
console.log(loi.length ? `QUYỀN APPLE (tĩnh): SAI — ${loi.length} lỗi` : "QUYỀN APPLE (tĩnh): đạt");
let hong = loi.length;
if (process.argv.includes("--doi-chung")) {
  const nen = new Set(loi);
  for (const [ten, pha, mong] of DOI_CHUNG) {
    const b = structuredClone(d);
    pha(b);
    const thay = kiem(b).filter((l) => !nen.has(l) && mong.test(l));
    console.log(`  ${thay.length ? "đạt " : "SAI "} đối chứng: ${ten}${thay.length ? ` → ${thay[0]}` : " — cổng không bắt được"}`);
    if (!thay.length) hong++;
  }
}
process.exit(hong ? 1 : 0);
