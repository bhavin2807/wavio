Pod::Spec.new do |s|
  s.name           = 'BhavinPlayer'
  s.version        = '0.0.1'
  s.summary        = 'Native iOS AVPlayer + AirPlay + PiP engine for Bhavin'
  s.description    = 'Native iOS AVPlayer engine for Live IPTV, 9x Multiview, and 4K Cinema'
  s.author         = 'Bhavin'
  s.homepage       = 'https://ma.bhavin.lat'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'AVFoundation', 'AVKit', 'CoreMedia', 'Speech'
  s.source_files   = '**/*.{h,m,mm,swift}'
end
