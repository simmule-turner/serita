import UIKit
import WebKit

/// Hosts the web app, over the whole screen; the page keeps clear of the notch and the home bar by itself.
final class PageController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    /// Lies over the page until it is drawn whole: the page learns only after its first picture how much room the clock and the home bar take, and would move.
    private let cover = UIView()
    private let bridge = Bridge()
    private var watching: NSKeyValueObservation?

    override func loadView() {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(Assets(), forURLScheme: Assets.scheme)
        configuration.allowsInlineMediaPlayback = true
        configuration.userContentController.add(bridge, name: Bridge.name)
        web = WKWebView(frame: .zero, configuration: configuration)
        bridge.web = web
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = UIColor(named: "Page")
        web.scrollView.backgroundColor = UIColor(named: "Page")
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        view = UIView()
        for part in [web, cover] as [UIView] {
            part.frame = view.bounds
            part.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            view.addSubview(part)
        }
        cover.backgroundColor = UIColor(named: "Page") // as the launch screen, so a dark phone sees no white
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // the clock and the battery are dark on a light page and light on a dark one, also when the app's theme is not the phone's
        watching = web.observe(\.underPageBackgroundColor) { [weak self] _, _ in
            MainActor.assumeIsolated { self?.setNeedsStatusBarAppearanceUpdate() }
        }
        #if DEBUG
        web.isInspectable = true
        if UserDefaults.standard.bool(forKey: "offline") { // the tests start the app with -offline YES
            let rules = #"[{"trigger": {"url-filter": "^https?:"}, "action": {"type": "block"}}]"#
            WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "offline", encodedContentRuleList: rules) { [weak self] list, error in
                MainActor.assumeIsolated {
                    guard let self, let list else { fatalError("the rule that blocks the network: \(String(describing: error))") }
                    self.web.configuration.userContentController.add(list)
                    self.start()
                }
            }
            return
        }
        #endif
        start()
    }

    private func start() {
        // only the shell's own check page may be asked for (-page check.html)
        let page = UserDefaults.standard.string(forKey: "page") == "check.html" ? "check.html" : "index.html"
        web.load(URLRequest(url: Assets.origin.appendingPathComponent(page)))
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        var white: CGFloat = 1
        guard let color = web.underPageBackgroundColor?.resolvedColor(with: traitCollection), color.getWhite(&white, alpha: nil) else { return .default }
        return white < 0.5 ? .lightContent : .darkContent
    }

    // A link to another site opens in the phone's browser, never inside the app's page.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        if url.scheme == Assets.scheme { return .allow }
        guard let frame = navigationAction.targetFrame else { return .allow } // a new window: createWebViewWith below is asked next
        if !frame.isMainFrame && ["about", "blob", "data"].contains(url.scheme ?? "") { return .allow } // the preview of an export
        openOutside(url)
        return .cancel
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { openOutside(url) }
        return nil
    }

    private func openOutside(_ url: URL) {
        if Bridge.linkSchemes.contains((url.scheme ?? "").lowercased()) { UIApplication.shared.open(url) }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task {
            _ = try? await webView.callAsyncJavaScript("await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))", contentWorld: .defaultClient)
            cover.isHidden = true
        }
    }

    /// iOS ends the page's process when memory is short; without this the app would come back as an empty screen.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}
