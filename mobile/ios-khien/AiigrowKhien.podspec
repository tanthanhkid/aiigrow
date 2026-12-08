# Pod của module native Expo `aiigrow-khien` (#1070). Gốc pod = mobile/ios-khien ⇒ biên dịch thẳng ConCore + HeThong (nguồn dùng chung
# với 3 extension, không chép) + lớp vỏ ExpoModule/. Autolinking tìm pod này qua mobile/modules/aiigrow-khien/expo-module.config.json
# (podspecPath). Chỉ link khi prebuild với AIIGROW_KHIEN=1 — tắt thì plugins/with-aiigrow-khien.js loại module khỏi Podfile.
Pod::Spec.new do |s|
  s.name           = 'AiigrowKhien'
  s.version        = '0.1.0'
  s.summary        = 'Screen Time (FamilyControls / ManagedSettings / DeviceActivity) cho app AiiGrow'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'AiiLab'
  s.homepage       = 'https://aiigrow.aiilab.vn'
  s.platforms      = { :ios => '16.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'FamilyControls', 'ManagedSettings', 'DeviceActivity', 'BackgroundTasks', 'UserNotifications'

  s.source_files = 'ConCore/*.swift', 'HeThong/*.swift', 'ExpoModule/*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
