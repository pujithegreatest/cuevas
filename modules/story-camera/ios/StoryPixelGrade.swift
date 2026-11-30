import CoreImage

final class StoryPixelGrade {
  static let space = CGColorSpace(name: CGColorSpace.sRGB)!
  private let context = CIContext(options: [.workingColorSpace: NSNull(), .cacheIntermediates: false])

  func frame(_ input: CIImage, matrix m: [Double]) -> CGImage? {
    guard m.count == 20 else { return nil }
    func row(_ i: Int) -> CIVector {
      CIVector(x: CGFloat(m[i]), y: CGFloat(m[i+1]), z: CGFloat(m[i+2]), w: CGFloat(m[i+3]))
    }
    let image = input.applyingFilter("CIColorMatrix", parameters: [
      "inputRVector": row(0), "inputGVector": row(5), "inputBVector": row(10), "inputAVector": row(15),
      "inputBiasVector": CIVector(x: CGFloat(m[4]), y: CGFloat(m[9]), z: CGFloat(m[14]), w: CGFloat(m[19]))
    ])
    return context.createCGImage(image, from: image.extent, format: .RGBA8, colorSpace: Self.space)
  }
}
