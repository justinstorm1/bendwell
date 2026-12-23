Pod::Spec.new do |s|
  s.name           = 'LetterWriter'
  s.version        = '1.0.0'
  s.summary        = 'Writes the weekly letter with Apple\'s on-device language model.'
  s.description    = 'A local Expo module for Bendwell.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # FoundationModels only exists on iOS 26 and later; weak linking lets the app start on earlier versions.
  s.weak_frameworks = 'FoundationModels'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
