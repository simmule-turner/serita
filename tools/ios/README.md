# Serita on a simulated iPhone

GitHub, Actions, **iphone**, **Run workflow** starts Serita in Safari on a simulated iPhone and takes a picture of every screen, in light and dark, on the newest iOS and the major version before it when the Mac has both. A second part taps Edit title and Edit entry, so the phone's own keyboard comes up.

The pictures come as the artifact `serita-iphone-pictures`. Unpack it and open `index.html`. `report.txt` has a line for each screen: `ok`, or `LOOK` with what differs in size from the other screens, and how the sheets moved while the keyboard came.

On a Mac with Xcode and XcodeGen: `node tools/ios/pictures.mjs`.

| File | What it is |
| --- | --- |
| `pictures.mjs` | chooses and starts the phones, takes the pictures, writes the page and the report |
| `tour.js` | goes through the screens, inside the page |
| `server.mjs` | serves the app with the tour added to it |
| `keyboard/` | the UI test, in Swift |
