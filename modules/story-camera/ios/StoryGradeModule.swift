import AVFoundation
import CoreImage
import ExpoModulesCore
import UIKit

public final class StoryGradeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CuevasStoryGrade")
    View(StoryGradeView.self) {
      Events("onReady", "onFailure")
      Prop("facing") { (view: StoryGradeView, value: String) in view.changeFacing(value) }
      Prop("grade") { (view: StoryGradeView, value: [Double]) in view.changeGrade(value) }
      AsyncFunction("capture") { (view: StoryGradeView, expected: [Double]) -> String in
        try view.capture(expected)
      }
    }
  }
}

final class StoryGradeView: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate {
  // Serialize camera handoffs when a view is remounted for a different lens.
  private static let queue = DispatchQueue(label: "com.cuevas.story-camera")
  private let session = AVCaptureSession()
  private let surface = UIImageView()
  private let renderer = StoryPixelGrade()
  private var lens: AVCaptureDevice.Position = .back
  private var matrix: [Double] = []
  private var shownMatrix: [Double] = []
  private var wantedMatrix: [Double] = []
  private var didPresent = false
  let onReady = EventDispatcher()
  let onFailure = EventDispatcher()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    surface.contentMode = .scaleAspectFill
    surface.clipsToBounds = true
    addSubview(surface)
  }
  override func layoutSubviews() {
    super.layoutSubviews()
    surface.frame = bounds
  }
  func changeGrade(_ m: [Double]) {
    wantedMatrix = m
    Self.queue.async { self.matrix = m }
  }
  func changeFacing(_ s: String) {
    let position: AVCaptureDevice.Position = s == "front" ? .front : .back
    guard position != lens else { return }
    lens = position
    restart()
  }
  override func didMoveToWindow() {
    super.didMoveToWindow()
    restart()
  }
  private func restart() {
    didPresent = false
    surface.image = nil
    let active = window != nil, position = lens
    Self.queue.async {
      if self.session.isRunning { self.session.stopRunning() }
      self.session.beginConfiguration()
      for input in self.session.inputs { self.session.removeInput(input) }
      for output in self.session.outputs { self.session.removeOutput(output) }
      guard active else { self.session.commitConfiguration(); return }
      let output = AVCaptureVideoDataOutput()
      output.alwaysDiscardsLateVideoFrames = true
      output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
      if self.session.canSetSessionPreset(.hd1920x1080) { self.session.sessionPreset = .hd1920x1080 }
      guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position),
            let input = try? AVCaptureDeviceInput(device: device), self.session.canAddInput(input) else {
        self.session.commitConfiguration(); self.fail(); return
      }
      self.session.addInput(input)
      guard self.session.canAddOutput(output) else {
        self.session.commitConfiguration(); self.fail(); return
      }
      self.session.addOutput(output)
      if let connection = output.connection(with: .video) {
        if connection.isVideoOrientationSupported { connection.videoOrientation = .portrait }
        if connection.isVideoMirroringSupported {
          connection.automaticallyAdjustsVideoMirroring = false
          connection.isVideoMirrored = position == .front
        }
      }
      output.setSampleBufferDelegate(self, queue: Self.queue)
      self.session.commitConfiguration()
      self.session.startRunning()
    }
  }
  private func fail() { DispatchQueue.main.async { self.onFailure([:]) } }

  func captureOutput(_ output: AVCaptureOutput, didOutput sample: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard matrix.count == 20, let buffer = CMSampleBufferGetImageBuffer(sample) else { return }
    let m = matrix
    guard let frame = renderer.frame(CIImage(cvPixelBuffer: buffer), matrix: m) else { return }
    // Backpressure: never queue a backlog of full resolution frames behind the UI.
    DispatchQueue.main.sync {
      guard window != nil, wantedMatrix == m else { return }
      surface.image = UIImage(cgImage: frame)
      shownMatrix = m
      if !didPresent { didPresent = true; onReady([:]) }
    }
  }

  func capture(_ expected: [Double]) throws -> String {
    guard didPresent, shownMatrix == expected, let data = surface.image?.jpegData(compressionQuality: 0.97)
    else { throw NSError(domain: "CuevasStoryCamera", code: 1) }
    let url = FileManager.default.temporaryDirectory.appendingPathComponent("story-\(UUID().uuidString).jpg")
    try data.write(to: url, options: .atomic)
    return url.absoluteString
  }
}
