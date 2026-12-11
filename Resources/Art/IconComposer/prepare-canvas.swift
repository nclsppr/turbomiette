import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
let input=URL(fileURLWithPath:CommandLine.arguments[1]), output=URL(fileURLWithPath:CommandLine.arguments[2])
let source=CGImageSourceCreateWithURL(input as CFURL,nil)!, image=CGImageSourceCreateImageAtIndex(source,0,nil)!
let cs=CGColorSpace(name:CGColorSpace.sRGB)!
let ctx=CGContext(data:nil,width:1024,height:1024,bitsPerComponent:8,bytesPerRow:4096,space:cs,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.interpolationQuality = .high
ctx.draw(image,in:CGRect(x:62,y:42,width:900,height:900))
let dst=CGImageDestinationCreateWithURL(output as CFURL,UTType.png.identifier as CFString,1,nil)!
CGImageDestinationAddImage(dst,ctx.makeImage()!,nil)
precondition(CGImageDestinationFinalize(dst))
