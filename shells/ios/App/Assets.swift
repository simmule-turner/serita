import Foundation
import WebKit

/// Serves the web app in the bundle's folder www as serita://app/, so it starts without a network.
final class Assets: NSObject, WKURLSchemeHandler {
    static let scheme = "serita"
    /// What the page keeps (localStorage, IndexedDB) belongs to this address: with another one, every file in the app would be gone.
    static let origin = URL(string: "serita://app/")!

    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
        "json": "application/json", "webmanifest": "application/manifest+json", "png": "image/png", "svg": "image/svg+xml",
        "org": "text/plain; charset=utf-8", "el": "text/plain; charset=utf-8", "txt": "text/plain; charset=utf-8", "md": "text/plain; charset=utf-8",
    ]
    private let root = Bundle.main.bundleURL.appendingPathComponent("www", isDirectory: true)

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let path = url.path.isEmpty || url.path == "/" ? "index.html" : String(url.path.dropFirst())
        let inside = url.host == Self.origin.host && !path.split(separator: "/").contains("..")
        let data = try? (inside ? Data(contentsOf: root.appendingPathComponent(path)) : nil)
        let type = Self.types[(path as NSString).pathExtension.lowercased()] ?? "application/octet-stream"
        let headers = ["Content-Type": data == nil ? "text/plain" : type, "Content-Length": String(data?.count ?? 0), "Cache-Control": "no-cache"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    /// Every answer is complete before `start` returns, so there is nothing to stop.
    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) {}
}
