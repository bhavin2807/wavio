import ExpoModulesCore
import UIKit
import WebKit

final class BhavinIosWebView: ExpoView, WKScriptMessageHandler {
  let onMessage = EventDispatcher()

  private var webView: WKWebView!
  private var lastUrl: String?
  private var lastHtml: String?
  private var baseUrlStr: String = "https://ma.bhavin.lat"
  private var lastJsCmd: String?
  private var lastNav: String?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .black

    let config = WKWebViewConfiguration()
    config.allowsInlineMediaPlayback = true
    config.mediaTypesRequiringUserActionForPlayback = []
    config.allowsPictureInPictureMediaPlayback = true

    let ucc = WKUserContentController()
    ucc.add(self, name: "BhavinBridge")
    let shim = WKUserScript(
      source: "window.ReactNativeWebView = { postMessage: function(m) { try { window.webkit.messageHandlers.BhavinBridge.postMessage(String(m)); } catch(e) {} } };",
      injectionTime: .atDocumentStart,
      forMainFrameOnly: false
    )
    ucc.addUserScript(shim)
    config.userContentController = ucc

    webView = WKWebView(frame: bounds, configuration: config)
    webView.backgroundColor = .black
    webView.isOpaque = false
    webView.scrollView.backgroundColor = .black
    webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addSubview(webView)
  }

  func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
    onMessage(["data": "\(message.body)"])
  }

  func setUrl(_ url: String?) {
    guard let u = url, !u.isEmpty, u != lastUrl, let uri = URL(string: u) else { return }
    lastUrl = u
    webView.load(URLRequest(url: uri))
  }

  func setBaseUrl(_ base: String?) {
    if let b = base, !b.isEmpty { baseUrlStr = b }
  }

  func setHtml(_ html: String?) {
    guard let h = html, !h.isEmpty, h != lastHtml else { return }
    lastHtml = h
    webView.loadHTMLString(h, baseURL: URL(string: baseUrlStr))
  }

  func runJsCommand(_ cmd: String?) {
    guard let raw = cmd, !raw.isEmpty, raw != lastJsCmd else { return }
    lastJsCmd = raw
    let js = raw.contains(":") ? String(raw.split(separator: ":", maxSplits: 1)[1]) : raw
    DispatchQueue.main.async {
      self.webView.evaluateJavaScript(js, completionHandler: nil)
    }
  }

  func runNavAction(_ action: String?) {
    guard let raw = action, !raw.isEmpty, raw != lastNav else { return }
    lastNav = raw
    let act = raw.contains(":") ? String(raw.split(separator: ":", maxSplits: 1)[1]) : raw
    DispatchQueue.main.async {
      switch act {
      case "back": if self.webView.canGoBack { self.webView.goBack() }
      case "forward": if self.webView.canGoForward { self.webView.goForward() }
      case "reload": self.webView.reload()
      default: break
      }
    }
  }

  deinit {
    webView?.configuration.userContentController.removeScriptMessageHandler(forName: "BhavinBridge")
  }
}

public class BhavinWebViewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BhavinWebView")

    Function("setImmersiveFullscreen") { (_ enabled: Bool) in }

    View(BhavinIosWebView.self) {
      Events("onMessage")

      Prop("url") { (view: BhavinIosWebView, url: String?) in view.setUrl(url) }
      Prop("baseUrl") { (view: BhavinIosWebView, base: String?) in view.setBaseUrl(base) }
      Prop("html") { (view: BhavinIosWebView, html: String?) in view.setHtml(html) }
      Prop("jsCommand") { (view: BhavinIosWebView, cmd: String?) in view.runJsCommand(cmd) }
      Prop("navAction") { (view: BhavinIosWebView, act: String?) in view.runNavAction(act) }
      Prop("pinchZoomEnabled") { (_ view: BhavinIosWebView, _ enabled: Bool) in }
      Prop("defaultStretch") { (_ view: BhavinIosWebView, _ enabled: Bool) in }
    }
  }
}
