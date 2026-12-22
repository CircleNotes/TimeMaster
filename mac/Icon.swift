import AppKit
let target=URL(fileURLWithPath:CommandLine.arguments[1])
let logo=NSImage(contentsOfFile:"mac/Logo.png")!
// Use pixel coordinates even though the source PNG is tagged at 144 dpi.
logo.size=NSSize(width:406,height:388)
// The original figure is centered at (198, 208) measured from the top.
let crop=NSRect(x:33,y:15,width:330,height:330)
for size in [16,32,128,256,512] {
    for multiplier in 1...2 {
        let width=size*multiplier
        let canvas=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:width,pixelsHigh:width,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:canvas)
        let ctx=NSGraphicsContext.current!.cgContext
        ctx.scaleBy(x:CGFloat(width)/1024,y:CGFloat(width)/1024)
        let tile=NSRect(x:100,y:100,width:824,height:824)
        let outline=NSBezierPath(roundedRect:tile,xRadius:190,yRadius:190)
        ctx.saveGState()
        ctx.setShadow(offset:CGSize(width:0,height:-CGFloat(width)*0.012),blur:CGFloat(width)*0.03,color:NSColor.black.withAlphaComponent(0.23).cgColor)
        NSColor.white.setFill()
        outline.fill()
        ctx.restoreGState()
        outline.addClip()
        NSGraphicsContext.current!.imageInterpolation = .high
        logo.draw(in:tile,from:crop,operation:.sourceOver,fraction:1)
        NSGraphicsContext.restoreGraphicsState()
        let name="icon_\(size)x\(size)"+(multiplier==2 ? "@2x":"")+".png"
        try canvas.representation(using:.png,properties:[:])!.write(to:target.appendingPathComponent(name))
    }
}
