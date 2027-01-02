// Taps Edit title and Edit entry in Serita in Safari, as only a finger brings up the phone's keyboard, and takes pictures on the way.
// The page (tools/ios/tour.js, scene=keyboard) opens the buttons of a heading by itself and reports how the sheet moved.
import XCTest

@MainActor
final class KeyboardTests: XCTestCase {
    private func picture(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    func testEditing() throws {
        continueAfterFailure = true
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCUIDevice.shared.system.open(URL(string: "http://localhost:8123/?scene=keyboard")!)
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 90), "Safari did not open")
        let page = safari.webViews.firstMatch
        for round in 1...2 { // the app learns the size of the keyboard the first time
            for name in ["title", "entry"] {
                let button = page.buttons.matching(NSPredicate(format: "label == %@", "Edit \(name)")).firstMatch
                guard button.waitForExistence(timeout: 60) else {
                    picture("\(round)-\(name)-missing")
                    XCTFail("no button \(name)")
                    continue
                }
                button.tap()
                picture("\(round)-\(name)-1-at-once")
                let keyboard = safari.keyboards.firstMatch.waitForExistence(timeout: 6)
                picture("\(round)-\(name)-2-keyboard")
                XCTAssertTrue(keyboard, "no keyboard for \(name)")
                Thread.sleep(forTimeInterval: 3) // the page reports after 2.5 seconds
                picture("\(round)-\(name)-3-settled")
                page.buttons["Dismiss"].firstMatch.tap()
            }
        }
    }
}
