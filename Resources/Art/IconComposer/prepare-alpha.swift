import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
let input=URL(fileURLWithPath:CommandLine.arguments[1]), output=URL(fileURLWithPath:CommandLine.arguments[2])
let src=CGImageSourceCreateWithURL(input as CFURL,nil)!, im=CGImageSourceCreateImageAtIndex(src,0,nil)!
let w=im.width,h=im.height, row=w*4
var pixels=[UInt8](repeating:0,count:row*h)
let color=CGColorSpace(name:CGColorSpace.sRGB)!
pixels.withUnsafeMutableBytes { buffer in
 let ctx=CGContext(data:buffer.baseAddress,width:w,height:h,bitsPerComponent:8,bytesPerRow:row,space:color,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
 ctx.draw(im,in:CGRect(x:0,y:0,width:w,height:h))
}
var transparent=0, partial=0
for i in stride(from:0,to:pixels.count,by:4) {
 let r=Float(pixels[i]),g=Float(pixels[i+1]),b=Float(pixels[i+2])
 let dominance=g-max(r,b)
 let a=min(1,max(0,1-(dominance-12)/85))
 if a<1 {
   pixels[i+3]=UInt8((a*255).rounded())
   if a>0 { pixels[i+1]=UInt8(min(g,max(r,b)).rounded()); partial += 1 }
   else { pixels[i]=0; pixels[i+1]=0; pixels[i+2]=0; transparent += 1 }
 }
}
let data=Data(pixels)
let cg=CGImage(width:w,height:h,bitsPerComponent:8,bitsPerPixel:32,bytesPerRow:row,space:color,bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.last.rawValue),provider:CGDataProvider(data:data as CFData)!,decode:nil,shouldInterpolate:true,intent:.defaultIntent)!
let dst=CGImageDestinationCreateWithURL(output as CFURL,UTType.png.identifier as CFString,1,nil)!
CGImageDestinationAddImage(dst,cg,nil)
precondition(CGImageDestinationFinalize(dst))
print("RGBA \(w)x\(h), transparent \(transparent), partial \(partial)")
