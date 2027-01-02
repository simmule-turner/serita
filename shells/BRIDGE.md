# Shell bridge

A native shell hosts the web app in a WebView and takes requests as JSON: on Android through the object it puts on the page, `SeritaAndroid.post(json)`, on iOS through WebKit's message handler, `webkit.messageHandlers.serita.postMessage(json)`.
A request is `{"id": 1, "method": "fs.read", "args": {...}}`. The shell answers by calling `__seritaBridge.reply(id, ok, payload)` in the page;
on failure `ok` is false and `payload` is `{"code", "message", "capability"?}`. The code `unavailable` becomes the app's `CapabilityUnavailable`.
Every request except `hello` must carry `"key"`, the value `hello` answered with; the shell refuses others with code `denied`. The WebView gives `SeritaAndroid` to every frame of the page, including the sandboxed frame that previews an exported slide show with its script; the answer to `hello` goes to the top frame only, so the preview frame cannot learn the key. The page's bridge (`app/interface/bridge.js`) keeps the key and adds it to each request. On iOS the shell also drops every message that does not come from the top frame.
The shell has no Org logic; it moves bytes, files, alarms and links. The mock in `test/native-mock.js` and `shells/selftest.js` define the behavior; the Kotlin shell must pass the self-test on a phone, the Swift shell on a simulated one. What the iOS shell does not do yet (`fs.`, `files.`, `notify.`) it refuses with `unavailable`, and `hello` says so.

| Method | Args | Answer |
| --- | --- | --- |
| `hello` | | `{platform: "android" \| "ios", version, key, capabilities: {notify, links, clipboard, files: {available, reason?}}}`. The only request that needs no key. |
| `fs.pickFolder` | | `{path: label}` or null if canceled. The label is the folder's name (`Notes<2>` if taken); its files are `label/relative/path`. The grant survives restarts. |
| `fs.pickFile` | `mode: "open" \| "save"`, `suggestedName?` | `{path: name}` or null. The file keeps its name here (`name<2>` if taken). |
| `fs.read` | `path` | `{text, version}`, or `{base64, version}` when the file is not UTF-8 or starts with a byte order mark, or null. A file over 16 MB fails with `error`. |
| `fs.readBytes` | `path` | `{base64}` or null. A file over 16 MB fails with `error`. |
| `fs.write` | `path`, `text` or `base64`, `baseVersion?` | `{ok: true, version}` or `{ok: false, conflict: {theirs, theirsVersion}}` (`theirsBase64` in place of `theirs`, as `fs.read` does). No `baseVersion` means a new file: if it exists, that is a conflict. Missing folders are created. In a granted folder an existing file is replaced through a copy beside it, so an interrupted write leaves the old file or the new one; a picked single file is written in place. A path outside a granted folder or picked file fails with `unavailable`. |
| `fs.writeBytes` | `path`, `base64` | `{ok: true}` or `{ok: false, exists: true}`; never overwrites; only inside a granted folder |
| `fs.entries` | `prefix`, `shallow` | `[{path, size}]`; with `shallow`, subfolders come as `{path: "dir/", size: null, folder: true}` |
| `fs.rename` | `path`, `name`, `replace` | Renames a file where it is: `{ok: true, was, version}`, or `{ok: false, reason: "missing" \| "exists"}`. A file that has the name already is replaced only with `replace`. Only inside a granted folder (`unavailable` otherwise); a folder is not renamed (`error`) |
| `fs.remove` | `path` | null; a picked file is not deleted (`unavailable`); a folder is not deleted (`error`) |
| `notify.schedule` | `id`, `at` (ms), `title`, `body?` | null; the same id replaces the earlier one; survives a restart of the phone |
| `notify.cancel` | `id` | null |
| `secrets.read` | | `{text, lost}`: the one text kept by `secrets.write`, or null when there is none. `lost` is true when something is kept but the phone's key no longer opens it. The page keeps its tokens and passwords here, as JSON. |
| `secrets.info` | | `{key}`: what holds the key, `secure hardware` or `software`, or `Keychain` on iOS; null when there is no key yet |
| `secrets.write` | `text` | null; replaces the text. It is kept in a file encrypted (AES-256-GCM) with a key that the phone's Keystore made and holds, outside backups. On iOS the text is an item of the Keychain for this app and this phone alone. |
| `intents.take` | | `[{kind: "open", path}, {kind: "share", text}]`: what other apps handed to the shell since the last call, oldest first, and the queue is emptied. `open` is a file another app opened with Serita ("Open with"); its `path` is a picked file, as from `fs.pickFile`. `share` is text shared to Serita. |
| `links.open` | `url` | null |
| `links.openAll` | `urls` | On iOS `{opened}`, true or false for each page. On Android `{browser}`: opens several web pages in the default browser, in one call, since Android refuses a page asked for after the first one covers the app. `browser` is null when no default is chosen; Android then asks. |
| `clipboard.read` / `clipboard.write` | `text` | `{text}` / null |
| `files.openBytes` | `name`, `base64` | null: shows the file in the phone's own viewer for its type (a one-time read grant on a cached copy); an error when no app opens it |
| `files.saveBytes` | `name`, `base64` | `{saved: boolean}`: the file chooser to save a file the page made (an export, a plot, an attachment); false when the user backs out |
| `files.pickFolder` | | same as `fs.pickFolder` |

The shell sends the page one event, `intent` (no payload), when something is queued for `intents.take`; the page also takes once at start, so what arrived while it loaded is not lost.

A version is `"<modified ms>:<size>"`. Files are UTF-8.
