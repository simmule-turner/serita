import UIKit
import WebKit

struct BridgeError: Error {
    let code: String
    let message: String
    var capability: String?
}

/// Answers the page's requests; the protocol is in shells/BRIDGE.md. The shell carries no Org logic: it moves links, the clipboard and the saved passwords.
final class Bridge: NSObject, WKScriptMessageHandler {
    /// The page posts to webkit.messageHandlers.serita.
    static let name = "serita"
    /// The page sends only these; an address of another kind is never opened from here.
    static let linkSchemes: Set<String> = ["http", "https", "ftp", "news", "irc", "mailto"]

    weak var web: WKWebView?
    /// Every request but `hello` carries this. WebKit gives the handler to every frame, and a message from any but the top one is dropped below; the key is the protocol's own guard.
    private let key = UUID().uuidString + UUID().uuidString

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == Assets.scheme,
              let text = message.body as? String,
              let request = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
              let id = request["id"] as? Int else { return }
        Task {
            do {
                let method = request["method"] as? String ?? ""
                if method != "hello" && request["key"] as? String != key { throw BridgeError(code: "denied", message: "the request does not carry the key from hello") }
                reply(id, true, try await answer(method, request["args"] as? [String: Any] ?? [:]))
            } catch let error as BridgeError {
                var payload = ["code": error.code, "message": error.message]
                payload["capability"] = error.capability
                reply(id, false, payload)
            } catch {
                reply(id, false, ["code": "error", "message": error.localizedDescription])
            }
        }
    }

    private func reply(_ id: Int, _ ok: Bool, _ payload: Any) {
        guard let data = try? JSONSerialization.data(withJSONObject: payload, options: .fragmentsAllowed) else { return }
        web?.evaluateJavaScript("__seritaBridge.reply(\(id),\(ok),\(String(decoding: data, as: UTF8.self)))", completionHandler: nil)
    }

    private func answer(_ method: String, _ args: [String: Any]) async throws -> Any {
        func given(_ name: String) throws -> String {
            guard let value = args[name] as? String else { throw BridgeError(code: "error", message: "\(method) needs \(name)") }
            return value
        }
        switch method {
        case "hello":
            return hello()
        case "secrets.read":
            let kept = try Secrets.read()
            return ["text": kept.text as Any? ?? NSNull(), "lost": kept.lost] as [String: Any]
        case "secrets.info":
            let kept = try Secrets.read()
            return ["key": kept.text == nil ? NSNull() : "Keychain" as Any] as [String: Any]
        case "secrets.write":
            try Secrets.write(try given("text"))
            return NSNull()
        case "intents.take":
            return [Any]()
        case "links.open":
            try await open(try given("url"))
            return NSNull()
        case "links.openAll":
            return ["opened": try await openAll(args["urls"] as? [String] ?? [])]
        case "clipboard.read":
            return ["text": UIPasteboard.general.string ?? ""]
        case "clipboard.write":
            UIPasteboard.general.string = try given("text")
            return NSNull()
        case _ where method.hasPrefix("fs.") || method.hasPrefix("files."):
            throw BridgeError(code: "unavailable", message: Self.noFiles, capability: "files")
        case _ where method.hasPrefix("notify."):
            throw BridgeError(code: "unavailable", message: Self.noAlerts, capability: "notify")
        default:
            throw BridgeError(code: "unknown", message: "unknown method \(method)")
        }
    }

    private static let noFiles = "this version of the iPhone app cannot open or save files on the phone yet"
    private static let noAlerts = "this version of the iPhone app cannot give alerts yet"

    private func hello() -> [String: Any] {
        let yes: [String: Any] = ["available": true]
        func no(_ reason: String) -> [String: Any] { ["available": false, "reason": reason] }
        return [
            "platform": "ios",
            "version": Bundle.main.object(forInfoDictionaryKey: "SeritaVersion") as? String ?? "",
            "key": key,
            "capabilities": [
                "links": yes, "clipboard": yes,
                "files": no(Self.noFiles), "notify": no(Self.noAlerts),
            ],
        ]
    }

    private func open(_ address: String) async throws {
        guard let url = URL(string: address), let scheme = url.scheme?.lowercased(), Self.linkSchemes.contains(scheme) else {
            throw BridgeError(code: "error", message: "not a link this app opens: \(address)")
        }
        if await !UIApplication.shared.open(url) { throw BridgeError(code: "error", message: "No app on this phone opens \(scheme): links") }
    }

    /// Several web pages, asked for all at once, as iOS may refuse one that is asked for after the browser has covered the app. Says of each whether it was opened.
    private func openAll(_ addresses: [String]) async throws -> [Bool] {
        let urls = try addresses.map { address -> URL in
            guard let url = URL(string: address), ["http", "https"].contains(url.scheme?.lowercased() ?? "") else { throw BridgeError(code: "error", message: "not a web page: \(address)") }
            return url
        }
        let asked = urls.map { url in Task { await UIApplication.shared.open(url) } }
        var opened: [Bool] = []
        for one in asked { opened.append(await one.value) }
        return opened
    }
}
