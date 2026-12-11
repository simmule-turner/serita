# Serita for Android

A plain Kotlin WebView that hosts the web app and adds what a browser cannot do: folders you choose, files saved to disk, reminders that arrive while the app is closed, and links that open in other apps. No libraries, no Org logic. The protocol is in `shells/BRIDGE.md`.

## Build

1. From the web app's folder, copy the app into the project: `node tools/android-assets.mjs`.
2. Open `shells/android` in Android Studio and let it sync (it uses its own Gradle; JDK 17).
3. Run on a phone (Android 8 or newer), or Build > Build APK.

## Check it on the phone

Open the app, then run the shell's self-test: it is the page `selftest.html` served from the same assets. Start it with an intent extra, or from a computer:

    adb shell am start -n org.serita.shell/.MainActivity --es page selftest.html

Tap Run, choose an empty folder. Every line should say `ok`; it ends with `all ok`. The same script runs in the unit tests against `test/native-mock.js`.

## Settings the phone needs

- Notifications: allow when asked.
- Reminders: Settings > Apps > Serita > Alarms & reminders (Android 12 and newer). Until it is on, the app reports reminders as unavailable and says why.
