# Serita for Android

A plain Kotlin WebView that hosts the web app and adds what a browser cannot do: folders you choose, files saved to disk, reminders that arrive while the app is closed, and links that open in other apps. No libraries, no Org logic. The protocol is in `shells/BRIDGE.md`.

## Build

1. From the web app's folder, copy the app into the project: `node tools/android-assets.mjs`. For a local build, set `SERITA_KEYSTORE` and `SERITA_KEYSTORE_PASSWORD` to the keystore's path and password.
2. Open `shells/android` in Android Studio and let it sync (it uses its own Gradle; JDK 17).
3. Run on a phone (Android 8 or newer), or Build > Build APK.

## Check it on the phone

Open the app, then run the shell's self-test: it is the page `selftest.html` served from the same assets. Start it with an intent extra, or from a computer:

    adb shell am start -n org.serita.shell/.MainActivity --es page selftest.html

Tap Run, choose an empty folder. Every line should say `ok`; it ends with `all ok`. The same script runs in the unit tests against `test/native-mock.js`.

## Build on Linux (no Android Studio)

For Debian or Ubuntu on x86_64, such as the Linux of a Chromebook. From the web app's folder:

    tools/build-apk.sh setup    # once; about 3 GB
    tools/build-apk.sh

Put the two values of the GitHub secrets below in `~/.serita`, as `serita-keystore-base64.txt` and `serita-keystore-password.txt`. The signed APK goes to `~/serita-apk`.

## Build on GitHub (no Android Studio)

Add the signing key once: in the repository, Settings > Secrets and variables > Actions, create `SERITA_KEYSTORE_BASE64` (the keystore file as one line of base64) and `SERITA_KEYSTORE_PASSWORD`. Then Actions > android > Run workflow; the APK is the run's artifact, named `serita-android-v<web version>+shell.<shell version>.apk`. Every build uses the same key, so a new APK installs over the old one and keeps its data. Never commit the keystore.

## Versions

The name is the web version it bundles plus the shell's own version, for example `0.17.52+shell.0.1.0`. The shell version is in `SHELL_VERSION` and changes only when the Kotlin code does: the middle number for a new capability (0.2.0 added opening files and shared text from other apps; 0.3.0 keeps the tokens and passwords in the Keystore; 0.4.0 renames files and keeps the encoding of a file), the last for a fix (0.2.1 fixed the files other apps hand over; 0.2.2 made the file chooser, saving and viewing files work; 0.3.1 to 0.3.3 open several links at once).

## Settings the phone needs

- Notifications: allow when asked.
- Reminders and the countdown timer: allow notifications for the app (Android 13 and newer asks at the first start). On Android 12 only, also turn on Settings > Apps > Serita > Alarms & reminders; newer versions allow the timer's alarm without it. The timer notification sounds like an alarm (the "Timer" channel under the app's notification settings). Until it is on, the app reports reminders as unavailable and says why.
