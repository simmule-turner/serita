# Serita for iOS

A Swift app around the web app: a WKWebView that takes Serita's files from the app itself, so it starts without a network. No libraries, no Org logic. It runs on the iOS Simulator; a real iPhone needs an Apple developer account to sign it.

## Build and test on GitHub

Actions, **ios**, **Run workflow**. The Mac builds the app and runs it on a simulated iPhone, on iOS 27 and on iOS 26. The artifacts `serita-ios-shell-xcode-27` and `serita-ios-shell-macos-26` hold the pictures (`index.html`) and `report.txt`.

## Build on a Mac

With Xcode and XcodeGen: `node tools/ios/shell.mjs`. To work in Xcode, run `node tools/ios-assets.mjs`, then `SERITA_VERSION=0 SHELL_VERSION=0 xcodegen` in `shells/ios`, and open `Serita.xcodeproj`.

## The check page

`check.html` tests what the app needs of the shell: a secure context, encryption, the app's files, the preview of an export, files, settings and passwords that outlast a restart, and the bridge (`shells/BRIDGE.md`): the clipboard, the Keychain and links. Start the app with `-page check.html` to see it; each line says `ok`, `FAIL` or `note`.

| File | What it is |
| --- | --- |
| `App/App.swift` | the app and its window |
| `App/PageController.swift` | the page; opens links to other sites in the browser |
| `App/Bridge.swift` | answers the page's requests: links, the clipboard, the saved passwords |
| `App/Secrets.swift` | keeps the tokens and passwords in the Keychain |
| `App/Assets.swift` | serves the files in `www` as `serita://app/` |
| `Tests/ShellTests.swift` | the UI test |
| `project.yml` | the project, for XcodeGen |

## The saved passwords

Tokens and passwords are in the phone's Keychain, encrypted, for this app alone. They stay out of backups and do not move to a new phone. When the app is deleted and installed again, it starts without them.

## Versions

The name is the web version and the shell's own, as on Android: `0.17.146+shell.0.1.0`. `SHELL_VERSION` changes only when the Swift code does.
