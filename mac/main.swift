// Mole Smash as a Mac app: a window with the game in it, and the body tracker running behind it.
import AppKit
import WebKit

final class Game: NSObject, NSApplicationDelegate, WKUIDelegate {
  private var window: NSWindow!, web: WKWebView!, listeners: [Any] = [], awake: NSObjectProtocol?

  func applicationDidFinishLaunching(_ note: Notification) {
    let resources = Bundle.main.resourceURL!; guard let files = serveFiles(from: resources.appendingPathComponent("web")) else { return fail("The game could not open a connection to itself.") }
    let page = "http://localhost:\(files.port)", socket = files.port + 1; listeners.append(files.listener)
    let setup = WKWebViewConfiguration(); setup.mediaTypesRequiringUserActionForPlayback = []
    setup.userContentController.addUserScript(WKUserScript(source: "window.APP = { tracker: 'ws://localhost:\(socket)' };", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 760), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    let sky = NSColor(red: 0.45, green: 0.53, blue: 0.78, alpha: 1); window.title = "Mole Smash"; window.backgroundColor = sky; window.collectionBehavior = .fullScreenPrimary; window.contentMinSize = NSSize(width: 900, height: 560); window.center(); window.setFrameAutosaveName("game")
    web = WKWebView(frame: .zero, configuration: setup); web.uiDelegate = self; web.underPageBackgroundColor = sky; window.contentView = web; window.makeKeyAndOrderFront(nil); NSApp.activate()
    web.load(URLRequest(url: URL(string: "\(page)/mole-smash/" + (CommandLine.arguments.dropFirst().first { $0.hasPrefix("?") } ?? ""))!))      // "?fake" plays by itself
    awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled], reason: "Players stand too far away to touch the keyboard")
    DispatchQueue.global(qos: .userInitiated).async {      // the page waits until this is done
      do { let tracker = try Tracker(models: resources.appendingPathComponent("models"), cache: FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("Mole Smash")), l = serveTracker(tracker, port: socket, page: page); DispatchQueue.main.async { if let l { self.listeners.append(l) } else { self.fail("The body tracker could not open a connection.") } } }
      catch { DispatchQueue.main.async { self.fail(error.localizedDescription) } }
    }
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
  /** macOS itself asks about the camera; the page need not ask a second time. */
  func webView(_ web: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) { decisionHandler(origin.host == "localhost" && type == .camera ? .grant : .deny) }
  private func fail(_ why: String) { let a = NSAlert(); a.messageText = "Mole Smash cannot start"; a.informativeText = why; a.runModal(); NSApp.terminate(nil) }
}

func menu(_ title: String, _ items: [(String, Selector, String)]) -> NSMenuItem { let top = NSMenuItem(), m = NSMenu(title: title); for (name, action, key) in items { m.addItem(withTitle: name, action: action, keyEquivalent: key) }; top.submenu = m; return top }
let app = NSApplication.shared, game = Game(), bar = NSMenu(); app.delegate = game; app.setActivationPolicy(.regular); app.mainMenu = bar
bar.addItem(menu("Mole Smash", [("About Mole Smash", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""), ("Hide Mole Smash", #selector(NSApplication.hide(_:)), "h"), ("Quit Mole Smash", #selector(NSApplication.terminate(_:)), "q")]))
let view = menu("View", [("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f")]); view.submenu!.items[0].keyEquivalentModifierMask = [.command, .control]; bar.addItem(view)
app.run()
