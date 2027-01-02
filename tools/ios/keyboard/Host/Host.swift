// A UI test needs an app of its own; the test itself works in Safari.
import SwiftUI

@main
struct Host: App {
    var body: some Scene {
        WindowGroup { Text("Serita keyboard test") }
    }
}
