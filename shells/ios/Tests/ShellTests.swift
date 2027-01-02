// Starts the iOS shell on a simulated iPhone: its check page twice, to see that files survive, then the app itself without a network. tools/ios/shell.mjs sets the phone to light or dark before it.
import XCTest

@MainActor
final class ShellTests: XCTestCase {
    private let app = XCUIApplication()

    private func picture(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func start(_ arguments: [String]) {
        app.terminate()
        app.launchArguments = arguments
        app.launch()
    }

    /// Waits for the app itself. The first start offers the sample documents, over everything else.
    private func started(_ name: String) {
        let dismiss = app.webViews.buttons["Dismiss"].firstMatch
        if dismiss.waitForExistence(timeout: 10) {
            picture("\(name)-samples")
            dismiss.tap()
        }
        XCTAssertTrue(app.webViews.buttons["Files"].firstMatch.waitForExistence(timeout: 40), "\(name): the app did not start")
        Thread.sleep(forTimeInterval: 2)
    }

    /// The lines of the check page.
    private func check(_ name: String, _ arguments: [String]) -> [String] {
        start(["-page", "check.html"] + arguments)
        let end = app.webViews.staticTexts.matching(NSPredicate(format: "label == 'all ok' OR label ENDSWITH ' failed'")).firstMatch
        XCTAssertTrue(end.waitForExistence(timeout: 60), "\(name): the check page did not come to its end")
        let lines = app.webViews.staticTexts.allElementsBoundByIndex.map(\.label)
        let text = XCTAttachment(string: lines.joined(separator: "\n"))
        text.name = name
        text.lifetime = .keepAlways
        add(text)
        picture(name)
        for line in lines where line.hasPrefix("FAIL") { XCTFail("\(name): \(line)") }
        return lines
    }

    func test1Files() throws {
        continueAfterFailure = true
        func starts(_ lines: [String]) -> Int? { lines.first { $0.hasPrefix("note start ") }.flatMap { Int($0.dropFirst(11)) } }
        let first = starts(check("1-check-online", []))
        let second = starts(check("2-check-offline", ["-offline", "YES"]))
        XCTAssertNotNil(first)
        XCTAssertEqual(second, first.map { $0 + 1 }, "what the first start kept was not there at the second")
    }

    func test2App() throws {
        continueAfterFailure = true
        start(["-offline", "YES"])
        for moment in 1...4 { picture("3-at-once-\(moment)") }
        started("4")
        picture("4-started")
        app.webViews.buttons["Files"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 1)
        picture("5-files")
        app.webViews.buttons["Dismiss"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 1)
        picture("5-files-closed")
        app.webViews.buttons["Commands"].firstMatch.tap()
        let keyboard = app.keyboards.firstMatch.waitForExistence(timeout: 5)
        picture("6-commands")
        XCTAssertTrue(keyboard, "a tap on Commands brought no keyboard")
        if !keyboard { // is it the tap, or what the app does with it
            app.webViews.buttons["Commands"].firstMatch.tap()
            Thread.sleep(forTimeInterval: 3)
            picture("6-commands-again")
        }
        app.webViews.buttons["Agenda"].firstMatch.tap()
        Thread.sleep(forTimeInterval: 2)
        picture("6-agenda")
        XCUIDevice.shared.orientation = .landscapeLeft
        start(["-offline", "YES"])
        started("7-landscape")
        picture("7-landscape")
        XCUIDevice.shared.orientation = .portrait
    }
}
