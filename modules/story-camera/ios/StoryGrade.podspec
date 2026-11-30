Pod::Spec.new do |s|
  s.name = 'StoryGrade'
  s.version = '1.0.0'
  s.summary = 'Cuevas graded story viewfinder'
  s.author = 'Cuevas'
  s.license = 'Proprietary'
  s.homepage = 'https://www.ecothot.com'
  s.source = { :git => 'https://github.com/pujithegreatest/Cuevas.git' }
  s.platform = :ios, '15.1'
  s.static_framework = true
  s.source_files = '*.swift'
  s.frameworks = 'AVFoundation', 'CoreImage'
  s.dependency 'ExpoModulesCore'
end
