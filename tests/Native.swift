import Cocoa
import WebKit

@MainActor
func checkDragRegions(_ web:WKWebView) async throws {
    let content=web.window!.contentView!
    let points=try await web.evaluateJavaScript("""
        ['.main-head', 'h1', '.sidebar-top', '.sidebar-top button', '.edit', '.views', '.new', '.search-bar', '.toolbar', '.gantt'].map(selector=>{
            const r=document.querySelector(selector).getBoundingClientRect()
            return [r.left+r.width/2,r.top+r.height/2]
        })
        """) as! [[Double]]
    let hits=points.map{ point in
        let local=web.convert(NSPoint(x:point[0],y:web.isFlipped ? point[1] : web.bounds.height-point[1]), to:content.superview)
        return content.hitTest(local) is DragRegion
    }
    print("Header, title, sidebar, controls and content:",hits)
    guard hits == [true,true,true,false,false,false,false,false,false,false] else {exit(4)}
}

@MainActor
func runSmokeTests(_ web:WKWebView, _ folder:URL) {
    Task {
        do {
            try await Task.sleep(nanoseconds:800_000_000)
            let body = try await web.evaluateJavaScript("document.body.innerText") as? String
            guard body?.contains("甘特图")==true else {exit(1)}
            try await checkDragRegions(web)
            let config=WKSnapshotConfiguration()
            config.snapshotWidth=NSNumber(value:Int(web.bounds.width))
            let img=try await web.takeSnapshot(configuration:config)
            let rep=NSBitmapImageRep(data:img.tiffRepresentation!)!
            try rep.representation(using:.png,properties:[:])!.write(to:folder.appendingPathComponent("native.png"))
            let step=CommandLine.arguments[2]
            if step=="write" {
                _ = try await web.evaluateJavaScript("document.querySelector('.task-name .toggle').click()")
            }
            try await Task.sleep(nanoseconds:400_000_000)
            let json=try Data(contentsOf:folder.appendingPathComponent("tasks.json"))
            let object=try JSONSerialization.jsonObject(with:json) as! [String:Any]
            let tasks=object["tasks"] as! [[String:Any]]
            let percent=try await web.evaluateJavaScript("document.querySelector('.g-row .percent').textContent") as? String
            print("Native check", percent ?? "", tasks.first?["progress"] ?? "")
            if percent != "0%" || tasks.first?["progress"] as? Int != 0 {exit(2)}
            exit(0)
        } catch { print(error);exit(3) }
    }
}
