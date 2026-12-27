// Copyright (c) 2026 Ali Razavi. All rights reserved. Owned and controlled solely by Ali Razavi: no licence check, no remote control, no backdoor. Terms: see the LICENSE file.
//
// The Mito Lens window. A small native app (AppKit + WKWebView, nothing else) with its own Dock icon:
// it makes sure the Python program is running in the background, then shows its page
// (served only to this Mac, 127.0.0.1) in one window. Closing the window quits this app; the
// Python program then stops by itself, as before. It talks to nothing but 127.0.0.1.
import AppKit
import WebKit

let appName = "Mito Lens"
let port = 47820
let script = "mitolens.py"
let defaultSize = NSSize(width: 1680, height: 1000)
let backdrop = NSColor(srgbRed: 7 / 255, green: 6 / 255, blue: 20 / 255, alpha: 1)
let home = URL(string: "http://127.0.0.1:\(port)/")!

/// Is something answering on our port? (A refused local connection returns at once.)
func serverUp() -> Bool {
    let fd = socket(AF_INET, SOCK_STREAM, 0)
    if fd < 0 { return false }
    defer { close(fd) }
    var a = sockaddr_in()
    a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    a.sin_family = sa_family_t(AF_INET)
    a.sin_port = in_port_t(port).bigEndian
    a.sin_addr.s_addr = inet_addr("127.0.0.1")
    return withUnsafePointer(to: &a) { p in
        p.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) == 0 }
    }
}

/// Start the Python program on its own (it keeps running when this app quits, and stops by itself later).
func startServer() {
    guard let res = Bundle.main.resourcePath else { return }
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/bin/sh")
    p.arguments = ["-c", "nohup /usr/bin/python3 \"$0\" >/dev/null 2>&1 &", res + "/" + script]
    p.standardInput = FileHandle.nullDevice
    p.standardOutput = FileHandle.nullDevice
    p.standardError = FileHandle.nullDevice
    try? p.run()
}

final class Controller: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    var window: NSWindow!
    var web: WKWebView!
    var checking = false
    var loaded = false
    var retries = 0

    // ---- start ----
    func applicationDidFinishLaunching(_ note: Notification) {
        buildMenu()
        let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let size = NSSize(width: min(defaultSize.width, screen.width), height: min(defaultSize.height, screen.height))
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = appName
        window.appearance = NSAppearance(named: .darkAqua)
        window.titlebarAppearsTransparent = true
        window.backgroundColor = backdrop
        window.isReleasedWhenClosed = false
        window.tabbingMode = .disallowed
        window.collectionBehavior = [.fullScreenPrimary]
        window.minSize = NSSize(width: 1100, height: 700)
        window.delegate = self
        window.center()
        window.setFrameAutosaveName("MitoLensMain")       // remembers size and place

        let cfg = WKWebViewConfiguration()
        cfg.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "native")
        web = WKWebView(frame: window.contentView!.bounds, configuration: cfg)
        web.autoresizingMask = [.width, .height]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false
        web.allowsMagnification = false
        web.underPageBackgroundColor = backdrop
        web.isHidden = true                                  // shown when the page is in, so there is no white flash
        window.contentView!.addSubview(web)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        ensureServer()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    // A click on the Dock icon (or opening the app again) brings the one window back; never a second one.
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        ensureServer()
        return false
    }
    func applicationDidBecomeActive(_ note: Notification) { if window != nil { ensureServer() } }
    func windowDidDeminiaturize(_ note: Notification) { ensureServer() }
    // The background program switches itself off when its window has been out of sight for a while: wake it when the window is seen again.
    func windowDidChangeOcclusionState(_ note: Notification) { if window.occlusionState.contains(.visible) { ensureServer() } }

    /// Make sure the Python program is running; load the page the first time, or again after a restart.
    func ensureServer() {
        if checking { return }
        checking = true
        DispatchQueue.global(qos: .userInitiated).async {
            var up = serverUp(), started = false
            if !up {
                startServer(); started = true
                for _ in 0..<80 { if serverUp() { up = true; break }; usleep(250_000) }
            }
            DispatchQueue.main.async {
                self.checking = false
                if !up { self.sorry(); return }
                if started || !self.loaded { self.retries = 0; self.web.load(URLRequest(url: home, cachePolicy: .reloadIgnoringLocalCacheData)) }
            }
        }
    }
    func sorry() {
        web.isHidden = false
        web.loadHTMLString("<body style='background:#070b10;color:#e6ecf6;font:15px -apple-system;padding:40px'>\(appName) could not start its background program. Close this window and open \(appName) again.</body>", baseURL: nil)
    }

    // ---- the page ----
    func webView(_ w: WKWebView, didFinish nav: WKNavigation!) {
        loaded = true; web.isHidden = false
        window.makeFirstResponder(web)
    }
    func webView(_ w: WKWebView, didFailProvisionalNavigation nav: WKNavigation!, withError error: Error) {
        loaded = false
        if retries < 5 { retries += 1; DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { self.ensureServer() } } else { sorry() }
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { loaded = false; ensureServer() }

    func isOurs(_ u: URL?) -> Bool { u?.scheme == "http" && u?.host == "127.0.0.1" && u?.port == port }

    // Only our own page is shown here. Every other link (a job posting, the sign-in page) opens in the default browser.
    func webView(_ w: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let u = action.request.url
        if isOurs(u) || u?.scheme == "about" { decisionHandler(.allow); return }
        if let u = u, ["http", "https", "mailto"].contains(u.scheme ?? ""), action.navigationType == .linkActivated { NSWorkspace.shared.open(u) }
        decisionHandler(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith cfg: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = action.request.url, !isOurs(u), ["http", "https", "mailto"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }
        return nil
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK")
        a.beginSheetModal(for: window) { _ in completionHandler() }
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        a.beginSheetModal(for: window) { r in completionHandler(r == .alertFirstButtonReturn) }
    }

    // ---- what the page may ask this window for (only our own page, only these few things) ----
    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        let o = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, o.protocol == "http", o.host == "127.0.0.1", o.port == port,
              let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { replyHandler(nil, "no"); return }
        switch cmd {
        case "fullscreen":
            window.toggleFullScreen(nil); replyHandler(true, nil)
        default:
            replyHandler(nil, "unknown")
        }
    }
    // ---- menu ----
    @objc func reloadPage(_ sender: Any?) { loaded = false; ensureServer() }
    func buildMenu() {
        let main = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) { let m = NSMenu(title: title); items.forEach { m.addItem($0) }; let i = NSMenuItem(); i.submenu = m; main.addItem(i) }
        func item(_ t: String, _ s: Selector?, _ k: String, _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem { let i = NSMenuItem(title: t, action: s, keyEquivalent: k); i.keyEquivalentModifierMask = mods; return i }
        let reload = item("Reload", #selector(reloadPage(_:)), "r"); reload.target = self
        add(appName, [item("Hide \(appName)", #selector(NSApplication.hide(_:)), "h"), item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
                      .separator(), item("Quit \(appName)", #selector(NSApplication.terminate(_:)), "q")])
        add("Edit", [item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), .separator(),
                     item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"),
                     item("Select All", #selector(NSText.selectAll(_:)), "a")])
        add("View", [reload, item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        add("Window", [item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Close", #selector(NSWindow.performClose(_:)), "w")])
        NSApp.mainMenu = main
    }
}

let app = NSApplication.shared
let controller = Controller()
app.delegate = controller
app.setActivationPolicy(.regular)
app.run()
