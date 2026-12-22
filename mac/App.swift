import Cocoa
import WebKit
import UniformTypeIdentifiers

final class DragRegion: NSView {
    struct Layout: Decodable {
        let headers: [CGRect]
        let controls: [CGRect]
    }
    var layoutRects: Layout?
    private var dragAnchor: NSPoint?
    override var isFlipped: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func hitTest(_ point: NSPoint) -> NSView? {
        // AppKit supplies a point in the superview. Use the same top-left origin as WebKit.
        let p = convert(point, from: superview)
        guard let rects = layoutRects,
              rects.headers.contains(where: { $0.contains(p) }),
              !rects.controls.contains(where: { $0.contains(p) }) else { return nil }
        return self
    }

    override func mouseDown(with event: NSEvent) {
        dragAnchor = nil
        guard let window, !window.styleMask.contains(.fullScreen) else { return }
        if event.clickCount == 2 { window.zoom(nil); return }
        dragAnchor = event.locationInWindow
        window.performDrag(with: event)
    }

    // When the system takes over the drag it consumes the tracking events.
    // If they still arrive here, keep the original grab point under the pointer.
    override func mouseDragged(with event: NSEvent) {
        guard let window, let dragAnchor else { return }
        let pointer = window.convertPoint(toScreen: event.locationInWindow)
        var frame = window.frame
        frame.origin = NSPoint(x: pointer.x - dragAnchor.x, y: pointer.y - dragAnchor.y)
        let screen = NSScreen.screens.first { $0.frame.contains(pointer) } ?? window.screen
        window.setFrameOrigin(window.constrainFrameRect(frame, to: screen).origin)
    }

    override func mouseUp(with event: NSEvent) { dragAnchor = nil }
}

@MainActor
final class Shixu: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, NSWindowDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var entry: URL!
    private let drag = DragRegion()
    private let folder: URL = {
        #if TESTING
        return URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        #else
        return FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Shixu", isDirectory: true)
        #endif
    }()
    private var file: URL { folder.appendingPathComponent("tasks.json") }
    private var lastRead: Data?
    private var theme: String { UserDefaults.standard.string(forKey:"ShixuTheme") ?? "system" }
    private func applyTheme() {
        switch theme {
        case "light": NSApp.appearance = NSAppearance(named:.aqua)
        case "dark": NSApp.appearance = NSAppearance(named:.darkAqua)
        default: NSApp.appearance = nil
        }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        #if !TESTING
        if let id = Bundle.main.bundleIdentifier,
           let other = NSRunningApplication.runningApplications(withBundleIdentifier:id)
            .first(where: { $0.processIdentifier != ProcessInfo.processInfo.processIdentifier }) {
            other.activate(options: [])
            NSApp.terminate(nil)
            return
        }
        #endif
        applyTheme()
        installMenu()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name:"shixu")
        web = WKWebView(frame:.zero, configuration:config)
        web.navigationDelegate = self
        web.setValue(false, forKey:"drawsBackground")
        web.underPageBackgroundColor = .clear
        web.allowsMagnification = false
        let size = NSScreen.main?.visibleFrame.size ?? NSSize(width:1320,height:900)
        let rect = NSRect(x:0,y:0,width:min(1420,size.width-60),height:min(920,size.height-50))
        window = NSWindow(contentRect:rect,styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
        window.title = "时间管理大师"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.titlebarSeparatorStyle = .none
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.minSize = NSSize(width:860,height:580)
        window.center()
        #if !TESTING
        window.setFrameAutosaveName("ShixuMain")
        #endif
        let glass = NSVisualEffectView(frame:window.contentView!.bounds)
        glass.material = .sidebar
        glass.blendingMode = .behindWindow
        glass.state = .active
        window.contentView = glass
        web.frame = glass.bounds
        web.autoresizingMask = [.width,.height]
        glass.addSubview(web)
        drag.frame = glass.bounds
        drag.autoresizingMask = [.width,.height]
        glass.addSubview(drag)
        entry = Bundle.main.url(forResource:"index",withExtension:"html")!
        web.loadFileURL(entry,allowingReadAccessTo:entry)
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        NSApp.activate(ignoringOtherApps:true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url == entry && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        drag.layoutRects = nil
        webView.reload()
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler reply: @escaping (Any?,String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url == entry,
              let body = message.body as? [String:String], let action = body["action"] else {
            reply(nil,"请求无效"); return
        }
        do {
            switch action {
            case "theme":
                if let choice=body["content"] {
                    guard ["light","dark","system"].contains(choice) else {reply(nil,"无效的主题");return}
                    UserDefaults.standard.set(choice,forKey:"ShixuTheme")
                    applyTheme()
                }
                reply(theme,nil)
            case "titlebar":
                let json = Data((body["content"] ?? "").utf8)
                drag.layoutRects = try JSONDecoder().decode(DragRegion.Layout.self, from:json)
                reply("ok",nil)
            case "load":
                if FileManager.default.fileExists(atPath:file.path) {
                    let bytes = try Data(contentsOf:file)
                    guard let json=String(data:bytes,encoding:.utf8) else {reply(nil,"无法解码任务文件");return}
                    lastRead=bytes
                    reply(json,nil)
                } else { lastRead=nil; reply(NSNull(),nil) }
            case "save":
                guard let bytes=body["content"]?.data(using:.utf8) else { reply(nil,"内容为空");return }
                try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
                let current = FileManager.default.fileExists(atPath:file.path) ? try Data(contentsOf:file) : nil
                guard current == lastRead else {reply(nil,"磁盘文件已在其他窗口中修改，请先导出备份再重启");return}
                if let old=current {
                    try old.write(to:folder.appendingPathComponent("previous.json"), options:.atomic)
                }
                try bytes.write(to:file,options:.atomic)
                lastRead=bytes
                reply("ok",nil)
            case "export":
                let panel=NSSavePanel()
                panel.allowedContentTypes=[.json]
                let format=DateFormatter()
                format.dateFormat="yyyy-MM-dd"
                panel.nameFieldStringValue="时间管理大师备份-"+format.string(from:Date())+".json"
                panel.beginSheetModal(for:window) { result in
                    guard result == .OK, let url=panel.url, let json=body["content"] else {reply(NSNull(),nil);return}
                    do {
                        if url.standardizedFileURL == self.file.standardizedFileURL {reply(nil,"请选择其他文件");return}
                        try json.write(to:url,atomically:true,encoding:.utf8)
                        reply("ok",nil)
                    } catch {reply(nil,error.localizedDescription)}
                }
            case "import":
                let panel=NSOpenPanel()
                panel.allowedContentTypes=[.json]
                panel.allowsMultipleSelection=false
                panel.canChooseDirectories=false
                panel.beginSheetModal(for:window) { result in
                    guard result == .OK, let url=panel.url else {reply(NSNull(),nil);return}
                    do {reply(try String(contentsOf:url,encoding:.utf8),nil)}
                    catch {reply(nil,error.localizedDescription)}
                }
            default: reply(nil,"未知操作")
            }
        } catch {reply(nil,error.localizedDescription)}
    }

    @objc func command(_ sender:NSMenuItem) {
        guard let key=sender.representedObject as? String else {return}
        web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('shixu',{detail:key}))",
            arguments:["key":key],in:nil,in:.page,completionHandler:nil)
    }
    private func installMenu() {
        let menu=NSMenu()
        NSApp.mainMenu=menu
        func section(_ name:String)->NSMenu {
            let sub=NSMenu(title:name)
            let item=menu.addItem(withTitle:name,action:nil,keyEquivalent:"")
            item.submenu=sub
            return sub
        }
        func add(_ parent:NSMenu,_ name:String,_ key:String,_ id:String,_ shift:Bool=false) {
            let item=parent.addItem(withTitle:name,action:#selector(command(_:)),keyEquivalent:key)
            item.target=self
            item.representedObject=id
            item.keyEquivalentModifierMask=shift ? [.command,.shift] : [.command]
        }
        let app=section("时间管理大师")
        app.addItem(withTitle:"关于时间管理大师",action:#selector(NSApplication.orderFrontStandardAboutPanel(_:)),keyEquivalent:"")
        app.addItem(.separator())
        add(app,"设置…",",","settings")
        app.addItem(.separator())
        app.addItem(withTitle:"隐藏时间管理大师",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:"退出时间管理大师",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let file=section("文件")
        add(file,"新建任务","n","new")
        add(file,"新建项目","n","project",true)
        file.addItem(.separator())
        add(file,"导出备份…","e","export",true)
        add(file,"导入备份…","i","import",true)
        file.addItem(.separator())
        file.addItem(withTitle:"关闭窗口",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        let edit=section("编辑")
        edit.addItem(withTitle:"撤销",action:Selector(("undo:")),keyEquivalent:"z")
        edit.addItem(withTitle:"重做",action:Selector(("redo:")),keyEquivalent:"Z")
        edit.addItem(.separator())
        for (label,action,key) in [("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
            edit.addItem(withTitle:label,action:Selector((action)),keyEquivalent:key)
        }
        edit.addItem(.separator())
        add(edit,"搜索任务","f","search")
        let view=section("显示")
        add(view,"甘特图","1","甘特图")
        add(view,"列表","2","列表")
        add(view,"看板","3","看板")
        view.addItem(.separator())
        add(view,"前往今天","t","today")
        add(view,"显示或隐藏侧边栏","s","sidebar",true)
        let win=section("窗口")
        win.addItem(withTitle:"最小化",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        win.addItem(withTitle:"缩放",action:#selector(NSWindow.performZoom(_:)),keyEquivalent:"")
        NSApp.windowsMenu=win
    }
    #if TESTING
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        runSmokeTests(webView,folder)
    }
    #endif
}
@main
struct Main {
    @MainActor static func main() {
        let app=NSApplication.shared
        let delegate=Shixu()
        app.setActivationPolicy(.regular)
        app.delegate=delegate
        withExtendedLifetime(delegate) { app.run() }
    }
}
