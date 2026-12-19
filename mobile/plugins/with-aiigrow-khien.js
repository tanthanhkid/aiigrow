// Config plugin «khiên» (#1068/#1069): thêm vào bản iOS của app AiiGrow 3 app extension Screen Time —
// DeviceActivityMonitor, ShieldConfiguration, ShieldAction — cùng entitlement Family Controls và app group dùng chung.
//
// Nguồn Swift DUY NHẤT nằm ở mobile/ios-khien/ (ConCore, HeThong, Monitor, ShieldConfig, ShieldAction). Plugin không chép file:
// dự án Xcode sinh ra (ios/, không commit) tham chiếu thẳng ../ios-khien/... ; ConCore + HeThong biên dịch chung nguồn trong
// từng target (các file dùng `#if canImport(ConCore)` nên không cần framework riêng).
//
// Tự viết thay vì @bacons/apple-targets: apple-targets chỉ nhận nguồn nằm trong thư mục target (targets/<tên>/) nên phải chép
// ConCore vào 3 chỗ hoặc dời cả cây; ở đây cần một nguồn dùng chung cho 3 extension + module native (#1070), và không thêm phụ thuộc.
//
// BẬT bằng biến môi trường lúc prebuild: AIIGROW_KHIEN=1 npx expo prebuild --platform ios --clean
// scripts/testflight.sh bật sẵn (Apple duyệt Family Controls (Distribution) 16/12/2026, 4 profile AppStore). Prebuild tay không đặt biến ⇒ TẮT:
// bản chạy Simulator / máy không có profile khiên vẫn dựng được.
const fs = require("fs");
const path = require("path");
const { withEntitlementsPlist, withInfoPlist, withPodfile, withXcodeProject } = require("expo/config-plugins");

const APP_GROUP = "group.vn.aiilab.aiigrow";
const KEYCHAIN = "vn.aiilab.aiigrow.khien";
const BGTASK = "vn.aiilab.aiigrow.nhip";
// Privacy manifest: kho chung là UserDefaults của app group (ConCore/KhoChung.swift) ⇒ app và từng extension phải khai lý do 1C8F.1.
const RIENG_TU = "ConCore/PrivacyInfo.xcprivacy";
const KHO_CHUNG = { NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults", NSPrivacyAccessedAPITypeReasons: ["1C8F.1"] };
const NHOM = "AiiGrowKhien"; // nhóm trong dự án Xcode, trỏ ../ios-khien

const swiftTrong = (NGUON, thuMuc) =>
  fs.readdirSync(path.join(NGUON, thuMuc)).filter((f) => f.endsWith(".swift")).sort().map((f) => `${thuMuc}/${f}`);

// Bảng định danh dùng chung (#1068). Monitor biên dịch kèm HeThong (ApLai, ThongBao, LuaChon…) như agent-ios.
const EXTENSIONS = (NGUON) => [
  {
    ten: "AiiGrowMonitor", thuMuc: "Monitor", bundle: "vn.aiilab.aiigrow.monitor",
    swift: [...swiftTrong(NGUON, "Monitor"), ...swiftTrong(NGUON, "ConCore"), ...swiftTrong(NGUON, "HeThong")], taiNguyen: [RIENG_TU],
  },
  {
    ten: "AiiGrowShieldConfig", thuMuc: "ShieldConfig", bundle: "vn.aiilab.aiigrow.shieldconfig",
    swift: [...swiftTrong(NGUON, "ShieldConfig"), ...swiftTrong(NGUON, "ConCore")], taiNguyen: ["ShieldConfig/ManChan.xcassets", RIENG_TU],
  },
  {
    ten: "AiiGrowShieldAction", thuMuc: "ShieldAction", bundle: "vn.aiilab.aiigrow.shieldaction",
    swift: [...swiftTrong(NGUON, "ShieldAction"), ...swiftTrong(NGUON, "ConCore")], taiNguyen: [RIENG_TU],
  },
];

const batKhien = () => process.env.AIIGROW_KHIEN === "1";
const MODULE = "aiigrow-khien"; // module native mobile/modules/aiigrow-khien (#1070), pod AiigrowKhien = ios-khien/AiigrowKhien.podspec

/** Khiên TẮT ⇒ loại module native khỏi autolinking iOS (pod không link, bản TestFlight không có mã FamilyControls; JS nhận giá trị
 *  trung tính). Gọi lại trên Podfile đã sửa ⇒ không đổi. */
function loaiModuleKhoiPodfile(podfile) {
  if (podfile.includes(`'${MODULE}'`)) return podfile;
  const moi = podfile.replace(/^(\s*)use_expo_modules!\s*$/m, `$1use_expo_modules!(exclude: ['${MODULE}'])`);
  if (moi === podfile) throw new Error("with-aiigrow-khien: không thấy dòng `use_expo_modules!` trong Podfile để loại module khiên");
  return moi;
}

/** Khiên BẬT ⇒ bỏ lời loại module (prebuild không --clean sau một lần tắt vẫn giữ Podfile cũ). */
const boLoaiModule = (podfile) => podfile.replace(`use_expo_modules!(exclude: ['${MODULE}'])`, "use_expo_modules!");
const them = (mang, ...gt) => [...new Set([...(Array.isArray(mang) ? mang : []), ...gt])];
const q = (s) => `"${String(s).replace(/"/g, '\\"')}"`;
const boNgoac = (s) => (typeof s === "string" ? s.replace(/^"(.*)"$/, "$1") : s);

function loaiFile(p) {
  if (p.endsWith(".swift")) return "sourcecode.swift";
  if (p.endsWith(".xcassets")) return "folder.assetcatalog";
  if (p.endsWith(".entitlements")) return "text.plist.entitlements";
  if (p.endsWith(".plist")) return "text.plist.xml";
  if (p.endsWith(".xcprivacy")) return "text.xml";
  return "file";
}

/** Thêm 3 extension vào dự án (đối tượng `xcode`); `nguon` = đường tuyệt đối mobile/ios-khien. Gọi lại trên dự án đã có ⇒ không làm gì. */
function themExtensions(proj, { version, buildNumber, nguon: NGUON }) {
  const o = proj.hash.project.objects;
  const uid = () => proj.generateUuid();
  const dat = (isa, id, obj, ghiChu) => {
    o[isa] = o[isa] || {};
    o[isa][id] = { isa, ...obj };
    if (ghiChu) o[isa][`${id}_comment`] = ghiChu;
    return id;
  };
  const muc = (isa) => Object.entries(o[isa] || {}).filter(([k]) => !k.endsWith("_comment"));

  if (muc("PBXGroup").some(([, g]) => boNgoac(g.name) === NHOM || boNgoac(g.path) === "../ios-khien")) return false;

  const projectId = proj.hash.project.rootObject;
  const project = o.PBXProject[projectId];
  const [, app] = muc("PBXNativeTarget").find(([, t]) => boNgoac(t.productType) === "com.apple.product-type.application");
  const appCfgs = o.XCConfigurationList[app.buildConfigurationList].buildConfigurations.map((c) => o.XCBuildConfiguration[c.value]);
  const appBs = appCfgs[0].buildSettings;
  const deploy = boNgoac(appBs.IPHONEOS_DEPLOYMENT_TARGET) || "16.0";
  const deployKhien = Number.parseFloat(deploy) >= 16 ? deploy : "16.0";

  // --- nhóm + tham chiếu file (mỗi file một PBXFileReference, dùng chung giữa các target) ---
  const nhomCon = {};
  const fileRef = {};
  const refCua = (rel) => {
    if (fileRef[rel]) return fileRef[rel];
    const thuMuc = path.dirname(rel);
    if (!nhomCon[thuMuc]) {
      nhomCon[thuMuc] = dat("PBXGroup", uid(), { children: [], path: q(thuMuc), sourceTree: q("<group>") }, thuMuc);
    }
    const ten = path.basename(rel);
    const id = dat("PBXFileReference", uid(), { lastKnownFileType: loaiFile(rel), path: q(ten), sourceTree: q("<group>") }, ten);
    o.PBXGroup[nhomCon[thuMuc]].children.push({ value: id, comment: ten });
    fileRef[rel] = id;
    return id;
  };
  const buildFile = (ref, ten, settings) =>
    dat("PBXBuildFile", uid(), { fileRef: ref, fileRef_comment: ten, ...(settings ? { settings } : {}) }, ten);
  const phase = (isa, ten, files) => dat(isa, uid(), { buildActionMask: 2147483647, files, runOnlyForDeploymentPostprocessing: 0 }, ten);

  const productsGroup = project.productRefGroup;
  const embedFiles = [];
  const deps = [];

  for (const ex of EXTENSIONS(NGUON)) {
    for (const f of [`${ex.thuMuc}/Info.plist`, ...ex.swift, ...ex.taiNguyen]) {
      if (!fs.existsSync(path.join(NGUON, f))) throw new Error(`with-aiigrow-khien: thiếu ${path.join(NGUON, f)}`);
    }
    const ent = fs.readdirSync(path.join(NGUON, ex.thuMuc)).find((f) => f.endsWith(".entitlements"));
    if (!ent) throw new Error(`with-aiigrow-khien: thiếu .entitlements trong ios-khien/${ex.thuMuc}`);
    refCua(`${ex.thuMuc}/Info.plist`);
    refCua(`${ex.thuMuc}/${ent}`);

    const appex = `${ex.ten}.appex`;
    const productRef = dat("PBXFileReference", uid(),
      { explicitFileType: q("wrapper.app-extension"), includeInIndex: 0, path: q(appex), sourceTree: "BUILT_PRODUCTS_DIR" }, appex);
    if (productsGroup) o.PBXGroup[productsGroup].children.push({ value: productRef, comment: appex });

    const nguon = phase("PBXSourcesBuildPhase", "Sources",
      ex.swift.map((f) => ({ value: buildFile(refCua(f), path.basename(f)), comment: `${path.basename(f)} in Sources` })));
    const taiNguyen = phase("PBXResourcesBuildPhase", "Resources",
      ex.taiNguyen.map((f) => ({ value: buildFile(refCua(f), path.basename(f)), comment: `${path.basename(f)} in Resources` })));
    const frameworks = phase("PBXFrameworksBuildPhase", "Frameworks", []);

    const cfgIds = appCfgs.map((c) => {
      const ten = boNgoac(c.name);
      const debug = ten === "Debug";
      const bs = {
        PRODUCT_NAME: q("$(TARGET_NAME)"),
        PRODUCT_BUNDLE_IDENTIFIER: ex.bundle,
        INFOPLIST_FILE: q(`../ios-khien/${ex.thuMuc}/Info.plist`),
        CODE_SIGN_ENTITLEMENTS: q(`../ios-khien/${ex.thuMuc}/${ent}`),
        CODE_SIGN_STYLE: "Automatic",
        GENERATE_INFOPLIST_FILE: "NO",
        APPLICATION_EXTENSION_API_ONLY: "YES",
        SKIP_INSTALL: "YES",
        SDKROOT: "iphoneos",
        SWIFT_VERSION: "5.0",
        CLANG_ENABLE_MODULES: "YES",
        IPHONEOS_DEPLOYMENT_TARGET: deployKhien,
        TARGETED_DEVICE_FAMILY: appBs.TARGETED_DEVICE_FAMILY || q("1,2"),
        // Info.plist của app Expo ghi thẳng expo.version / ios.buildNumber ⇒ extension phải khớp đúng hai giá trị đó
        MARKETING_VERSION: version,
        CURRENT_PROJECT_VERSION: buildNumber,
        LD_RUNPATH_SEARCH_PATHS: q("$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"),
        SWIFT_OPTIMIZATION_LEVEL: q(debug ? "-Onone" : "-O"),
        ...(debug ? { SWIFT_ACTIVE_COMPILATION_CONDITIONS: "DEBUG" } : {}),
        ...(appBs.DEVELOPMENT_TEAM ? { DEVELOPMENT_TEAM: appBs.DEVELOPMENT_TEAM } : {}),
      };
      return { value: dat("XCBuildConfiguration", uid(), { buildSettings: bs, name: ten }, ten), comment: ten };
    });
    const cfgList = dat("XCConfigurationList", uid(),
      { buildConfigurations: cfgIds, defaultConfigurationIsVisible: 0, defaultConfigurationName: "Release" },
      `Build configuration list for PBXNativeTarget "${ex.ten}"`);

    const targetId = dat("PBXNativeTarget", uid(), {
      buildConfigurationList: cfgList,
      buildConfigurationList_comment: `Build configuration list for PBXNativeTarget "${ex.ten}"`,
      buildPhases: [
        { value: nguon, comment: "Sources" }, { value: frameworks, comment: "Frameworks" }, { value: taiNguyen, comment: "Resources" },
      ],
      buildRules: [], dependencies: [],
      name: q(ex.ten), productName: q(ex.ten), productReference: productRef, productReference_comment: appex,
      productType: q("com.apple.product-type.app-extension"),
    }, ex.ten);
    project.targets.push({ value: targetId, comment: ex.ten });

    const proxy = dat("PBXContainerItemProxy", uid(),
      { containerPortal: projectId, containerPortal_comment: "Project object", proxyType: 1, remoteGlobalIDString: targetId, remoteInfo: q(ex.ten) },
      "PBXContainerItemProxy");
    const dep = dat("PBXTargetDependency", uid(), { target: targetId, target_comment: ex.ten, targetProxy: proxy, targetProxy_comment: "PBXContainerItemProxy" },
      "PBXTargetDependency");
    deps.push({ value: dep, comment: "PBXTargetDependency" });
    embedFiles.push({ value: buildFile(productRef, appex, { ATTRIBUTES: ["RemoveHeadersOnCopy"] }), comment: `${appex} in Embed Foundation Extensions` });
  }

  // nhóm gốc ../ios-khien chứa các nhóm con, gắn vào mainGroup
  const goc = dat("PBXGroup", uid(), {
    children: Object.entries(nhomCon).map(([ten, id]) => ({ value: id, comment: ten })),
    name: NHOM, path: q("../ios-khien"), sourceTree: q("<group>"),
  }, NHOM);
  o.PBXGroup[project.mainGroup].children.push({ value: goc, comment: NHOM });

  // app: phụ thuộc + phase nhúng extension (đặt ngay sau Resources, trước các script [CP]/bundle để tránh vòng phụ thuộc)
  app.dependencies = [...(app.dependencies || []), ...deps];
  const embed = dat("PBXCopyFilesBuildPhase", uid(), {
    buildActionMask: 2147483647, dstPath: q(""), dstSubfolderSpec: 13, files: embedFiles,
    name: q("Embed Foundation Extensions"), runOnlyForDeploymentPostprocessing: 0,
  }, "Embed Foundation Extensions");
  const viTri = app.buildPhases.findIndex((p) => o.PBXResourcesBuildPhase?.[p.value]);
  app.buildPhases.splice(viTri >= 0 ? viTri + 1 : app.buildPhases.length, 0, { value: embed, comment: "Embed Foundation Extensions" });
  return true;
}

const withAiiGrowKhien = (config) => {
  if (!batKhien()) {
    return withPodfile(config, (c) => {
      c.modResults.contents = loaiModuleKhoiPodfile(c.modResults.contents);
      return c;
    });
  }

  config = withPodfile(config, (c) => {
    c.modResults.contents = boLoaiModule(c.modResults.contents);
    return c;
  });

  // Expo gộp ios.privacyManifests vào ios/AiiGrow/PrivacyInfo.xcprivacy lúc prebuild
  const rt = config.ios?.privacyManifests ?? {};
  config.ios = { ...config.ios, privacyManifests: { ...rt, NSPrivacyAccessedAPITypes: [...(rt.NSPrivacyAccessedAPITypes ?? []), KHO_CHUNG] } };

  config = withEntitlementsPlist(config, (c) => {
    c.modResults["com.apple.developer.family-controls"] = true;
    c.modResults["com.apple.security.application-groups"] = them(c.modResults["com.apple.security.application-groups"], APP_GROUP);
    return c;
  });

  config = withInfoPlist(config, (c) => {
    c.modResults.UIBackgroundModes = them(c.modResults.UIBackgroundModes, "fetch");
    // #1359: push im lặng (content-available) của máy chủ đánh thức app máy Con gửi nhịp — Ba Mẹ biết con tắt quyền trong vài phút
    c.modResults.UIBackgroundModes = them(c.modResults.UIBackgroundModes, "remote-notification");
    c.modResults.BGTaskSchedulerPermittedIdentifiers = them(c.modResults.BGTaskSchedulerPermittedIdentifiers, BGTASK);
    c.modResults.AiiGrowAppGroup = APP_GROUP;
    c.modResults.AiiGrowKeychainService = KEYCHAIN;
    return c;
  });

  config = withXcodeProject(config, (c) => {
    themExtensions(c.modResults, {
      version: c.version || "1.0.0", buildNumber: c.ios?.buildNumber || "1",
      nguon: path.join(c.modRequest.projectRoot, "ios-khien"),
    });
    return c;
  });
  return config;
};

module.exports = withAiiGrowKhien;
module.exports.themExtensions = themExtensions;
module.exports.EXTENSIONS = EXTENSIONS;
module.exports.loaiModuleKhoiPodfile = loaiModuleKhoiPodfile;
module.exports.boLoaiModule = boLoaiModule;
