# Shell bridge

A native shell hosts the web app in a WebView and puts one object on the page, `SeritaAndroid`, with one method, `post(json)`.
A request is `{"id": 1, "method": "fs.read", "args": {...}}`. The shell answers by calling `__seritaBridge.reply(id, ok, payload)` in the page;
on failure `ok` is false and `payload` is `{"code", "message", "capability"?}`. The code `unavailable` becomes the app's `CapabilityUnavailable`.
The shell has no Org logic; it moves bytes, files, alarms and links. The mock in `test/native-mock.js` and `shells/selftest.js` define the behavior; the Kotlin shell must pass the self-test on a phone.

| Method | Args | Answer |
| --- | --- | --- |
| `hello` | | `{platform: "android", version, capabilities: {notify, links, clipboard, files: {available, reason?}}}` |
| `fs.pickFolder` | | `{path: label}` or null if cancelled. The label is the folder's name (`Notes<2>` if taken); its files are `label/relative/path`. The grant survives restarts. |
| `fs.pickFile` | `mode: "open" \| "save"`, `suggestedName?` | `{path: name}` or null. The file keeps its name here (`name<2>` if taken). |
| `fs.read` | `path` | `{text, version}` or null |
| `fs.readBytes` | `path` | `{base64}` or null |
| `fs.write` | `path`, `text`, `baseVersion?` | `{ok: true, version}` or `{ok: false, conflict: {theirs, theirsVersion}}`. No `baseVersion` means a new file: if it exists, that is a conflict. Missing folders are created. A path outside a granted folder or picked file fails with `unavailable`. |
| `fs.writeBytes` | `path`, `base64` | `{ok: true}` or `{ok: false, exists: true}`; never overwrites; only inside a granted folder |
| `fs.entries` | `prefix`, `shallow` | `[{path, size}]`; with `shallow`, subfolders come as `{path: "dir/", size: null, folder: true}` |
| `fs.remove` | `path` | null; a picked file is not deleted (`unavailable`) |
| `notify.schedule` | `id`, `at` (ms), `title`, `body?` | null; the same id replaces the earlier one; survives a restart of the phone |
| `notify.cancel` | `id` | null |
| `intents.take` | | `[{kind: "open", path}, {kind: "share", text}]`: what other apps handed to the shell since the last call, oldest first, and the queue is emptied. `open` is a file another app opened with Serita ("Open with"); its `path` is a picked file, as from `fs.pickFile`. `share` is text shared to Serita. |
| `links.open` | `url` | null |
| `clipboard.read` / `clipboard.write` | `text` | `{text}` / null |
| `files.pickOpen` | | `{name, text}` or null |
| `files.pickSave` | `suggestedName`, `text` | `{saved: boolean}` |
| `files.pickFolder` | | same as `fs.pickFolder` |

The shell sends the page one event, `intent` (no payload), when something is queued for `intents.take`; the page also takes once at start, so what arrived while it loaded is not lost.

A version is `"<modified ms>:<size>"`. Files are UTF-8.
