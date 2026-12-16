Pod::Spec.new do |s|
  s.name           = 'BhavinWebView'
  s.version        = '0.0.1'
  s.summary        = 'Native iOS WKWebView bridge for Bhavin synced video & hub'
  s.description    = 'Native WKWebView supporting inline video, AirPlay, and JS postMessage bridge'
  s.author         = 'Bhavin'
  s.homepage       = 'https://ma.bhavin.lat'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'WebKit'
  s.source_files   = '**/*.{h,m,mm,swift}'
end
