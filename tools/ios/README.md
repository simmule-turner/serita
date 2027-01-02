# Serita on a simulated iPhone

GitHub, Actions, **iphone**, **Run workflow** starts Serita in Safari on a simulated iPhone and takes a picture of every screen, in light and dark, on iOS 27 and on iOS 26, each on a Mac of its own. A second part taps Edit title and Edit entry, so the phone's own keyboard comes up.

The pictures come as two artifacts, `serita-iphone-pictures-xcode-27` and `serita-iphone-pictures-macos-26`. Unpack one and open `index.html`. `report.txt` has a line for each screen: `ok`, or `LOOK` with what differs in size from the other screens, and how the sheets moved while the keyboard came.

On a Mac with Xcode and XcodeGen: `node tools/ios/pictures.mjs`.

| File | What it is |
| --- | --- |
| `pictures.mjs` | chooses and starts the phones, takes the pictures, writes the page and the report |
| `tour.js` | goes through the screens, inside the page |
| `shell.mjs` | builds and tests the iOS shell (`shells/ios/README.md`) |
| `server.mjs` | serves the app with the tour added to it |
| `keyboard/` | the UI test, in Swift |
