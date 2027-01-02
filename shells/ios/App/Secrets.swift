import Foundation
import Security

/// One text, the page's tokens and passwords, in the phone's Keychain: encrypted, for this app alone, readable once the phone has been unlocked after a start,
/// and left out of backups and transfers to a new phone.
enum Secrets {
    private static let item: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "org.serita.shell.secrets",
        kSecAttrAccount as String: "page",
    ]

    /// `text` is nil when nothing is kept; `lost` says that something is, but it can no longer be read.
    static func read() throws -> (text: String?, lost: Bool) {
        var found: CFTypeRef?
        let status = SecItemCopyMatching(item.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &found)
        switch status {
        case errSecSuccess:
            guard let data = found as? Data, let text = String(data: data, encoding: .utf8) else { return (nil, true) }
            return (text, false)
        case errSecItemNotFound: return (nil, false)
        case errSecDecode: return (nil, true)
        default: throw problem(status)
        }
    }

    static func write(_ text: String) throws {
        let value: [String: Any] = [kSecValueData as String: Data(text.utf8)]
        var status = SecItemUpdate(item as CFDictionary, value as CFDictionary)
        if status == errSecItemNotFound {
            let new = item.merging(value) { $1 }.merging([kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 }
            status = SecItemAdd(new as CFDictionary, nil)
        }
        if status != errSecSuccess { throw problem(status) }
    }

    /// The Keychain outlasts an app that is deleted. A new one starts with nothing, as everywhere else.
    static func clearAfterInstall() {
        if UserDefaults.standard.bool(forKey: "installed") { return }
        SecItemDelete(item as CFDictionary)
        UserDefaults.standard.set(true, forKey: "installed")
    }

    private static func problem(_ status: OSStatus) -> BridgeError {
        BridgeError(code: "error", message: "\(SecCopyErrorMessageString(status, nil) as String? ?? "the Keychain refused") (\(status))")
    }
}
