import CoreImage
import Foundation
import ImageIO

@main struct StoryGradeCheck {
  static func rgba(_ image: CGImage) -> [Int] {
    var bytes = [UInt8](repeating: 0, count: 4)
    bytes.withUnsafeMutableBytes { p in
      let ctx = CGContext(data: p.baseAddress, width: 1, height: 1, bitsPerComponent: 8,
        bytesPerRow: 4, space: StoryPixelGrade.space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
      ctx.draw(image, in: CGRect(x: 0, y: 0, width: 1, height: 1))
    }
    return bytes.map(Int.init)
  }
  static func main() throws {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    let recipes = try JSONDecoder().decode([String: [Double]?].self, from: data)
    let renderer = StoryPixelGrade()
    for (name, recipe) in recipes {
      guard let m = recipe else { continue }
      for color: [UInt8] in [[57,109,172,255], [212,143,74,255]] {
        let bytes = Data(Array(repeating: color, count: 32*32).flatMap { $0 })
        let raw = CIImage(bitmapData: bytes, bytesPerRow: 32*4, size: CGSize(width:32,height:32),
          format: .RGBA8, colorSpace: StoryPixelGrade.space)
        let shown = renderer.frame(raw, matrix: m)!
        let displayed = rgba(shown)
        let data = NSMutableData()
        let dst = CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil)!
        CGImageDestinationAddImage(dst, shown, [kCGImageDestinationLossyCompressionQuality:0.97] as CFDictionary)
        precondition(CGImageDestinationFinalize(dst))
        let jpeg = rgba(CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithData(data,nil)!,0,nil)!)
        for i in 0..<3 {
          let sum = (0..<4).reduce(m[5*i+4]*255) { $0 + m[5*i+$1]*Double(color[$1]) }
          let expected = Int(min(255,max(0,sum)).rounded())
          precondition(abs(displayed[i]-expected) < 5 && abs(jpeg[i]-displayed[i]) < 5,
            "\(name) channel \(i): recipe \(expected), preview \(displayed), JPEG \(jpeg)")
        }
      }
    }
    print("Core Image: \(recipes.values.compactMap { $0 }.count) shipped grades matched the formula and JPEG.")
  }
}
