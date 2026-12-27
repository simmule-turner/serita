package org.serita.shell

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors

class BridgeError(val code: String, message: String, val capability: String? = null) : Exception(message)

/**
 * The object the page sees as SeritaAndroid. Every request is answered on a worker thread; the protocol is in shells/BRIDGE.md.
 * The shell carries no Org logic: it moves files, alarms, links and the clipboard.
 */
class Bridge(private val activity: MainActivity, private val web: WebView) {
    private val worker = Executors.newSingleThreadExecutor()
    private val storage = Storage(activity)
    private val notifier = Notifier(activity)
    private val secrets = Secrets(activity.noBackupFilesDir)
    private val incoming = ArrayList<JSONObject>()

    /**
     * The WebView gives this object to every frame of the page, including the sandboxed preview frame that runs the script of an exported
     * slide show. `hello` needs no key and answers the top frame only; every other request must carry the key from that answer, which no
     * other frame can read.
     */
    private val key = java.util.UUID.randomUUID().toString() + java.util.UUID.randomUUID().toString()

    @JavascriptInterface
    fun post(json: String) {
        val req = try { JSONObject(json) } catch (e: Exception) { return }
        val id = req.optInt("id", -1)
        if (id < 0) return
        worker.execute {
            try {
                val method = req.getString("method")
                if (method != "hello" && req.optString("key") != key) throw BridgeError("denied", "the request does not carry the key from hello")
                reply(id, true, dispatch(method, req.optJSONObject("args") ?: JSONObject()))
            } catch (e: BridgeError) {
                reply(id, false, JSONObject().put("code", e.code).put("message", e.message).also { if (e.capability != null) it.put("capability", e.capability) }.toString())
            } catch (e: Exception) {
                reply(id, false, JSONObject().put("code", "error").put("message", e.message ?: e.javaClass.simpleName).toString())
            }
        }
    }

    private fun reply(id: Int, ok: Boolean, payload: String) {
        web.post { web.evaluateJavascript("__seritaBridge.reply($id,$ok,$payload)", null) }
    }

    private fun json(v: Any?): String = v?.toString() ?: "null"

    private fun dispatch(method: String, a: JSONObject): String = when (method) {
        "hello" -> hello().toString()
        "fs.pickFolder", "files.pickFolder" -> json(storage.pickFolder())
        "fs.pickFile" -> json(storage.pickFile(a.getString("mode") == "save", a.optString("suggestedName").ifEmpty { null }))
        "fs.read" -> json(storage.read(a.getString("path")))
        "fs.readBytes" -> json(storage.readBytes(a.getString("path")))
        "fs.write" -> storage.write(a.getString("path"), a.getString("text"), if (a.has("baseVersion")) a.getString("baseVersion") else null).toString()
        "fs.writeBytes" -> storage.writeBytes(a.getString("path"), a.getString("base64")).toString()
        "fs.entries" -> storage.entries(a.optString("prefix"), a.optBoolean("shallow")).toString()
        "fs.remove" -> { storage.remove(a.getString("path")); "null" }
        "notify.schedule" -> { notifier.schedule(a.getString("id"), a.getLong("at"), a.getString("title"), if (a.has("body")) a.getString("body") else null, a.optBoolean("alarm")); "null" }
        "notify.cancel" -> { notifier.cancel(a.getString("id")); "null" }
        "secrets.read" -> secrets.read().let { JSONObject().put("text", it.text ?: JSONObject.NULL).put("lost", it.lost) }.toString()
        "secrets.info" -> JSONObject().put("key", secrets.holder() ?: JSONObject.NULL).toString()
        "secrets.write" -> { secrets.write(a.getString("text")); "null" }
        "intents.take" -> take().toString()
        "links.open" -> { openLink(a.getString("url")); "null" }
        "links.openAll" -> openLinks(a).toString()
        "clipboard.read" -> JSONObject().put("text", onMain { clipboardText() }).toString()
        "clipboard.write" -> { onMain { clipboard().setPrimaryClip(ClipData.newPlainText("Serita", a.getString("text"))) }; "null" }
        "files.openBytes" -> { openBytes(a.getString("name"), a.getString("base64")); "null" }
        "files.saveBytes" -> JSONObject().put("saved", saveBytes(a.getString("name"), a.getString("base64"))).toString()
        else -> throw BridgeError("unknown", "unknown method $method")
    }

    /** What other apps handed to the shell (an Open with, a Share) is queued here until the page takes it, so nothing is lost while the page loads. */
    private fun take(): org.json.JSONArray = synchronized(incoming) {
        val out = org.json.JSONArray(incoming)
        incoming.clear()
        out
    }

    /** Called on the main thread with an intent that started or came back to the app. */
    fun handle(intent: Intent) {
        // another app builds this intent: a malformed extra must not take the app down
        val item = try { itemOf(intent) } catch (e: Exception) { null } ?: return
        synchronized(incoming) { incoming.add(item) }
        web.evaluateJavascript("window.__seritaBridge && __seritaBridge.event('intent')", null)
    }

    private fun itemOf(intent: Intent): JSONObject? {
        return when (intent.action) {
            Intent.ACTION_VIEW, Intent.ACTION_EDIT -> intent.data?.takeIf { it.scheme == "content" }?.let {
                JSONObject().put("kind", "open").put("path", storage.adopt(it, intent.action == Intent.ACTION_EDIT || (intent.flags and Intent.FLAG_GRANT_WRITE_URI_PERMISSION) != 0))
            }
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)?.let { JSONObject().put("kind", "share").put("text", it) }
            else -> null
        }
    }

    private fun hello(): JSONObject {
        val unavailable = { reason: String -> JSONObject().put("available", false).put("reason", reason) }
        val ok = JSONObject().put("available", true)
        return JSONObject()
            .put("platform", "android").put("version", BuildConfig.VERSION_NAME).put("key", key)
            .put("capabilities", JSONObject()
                .put("notify", notifier.problem()?.let(unavailable) ?: ok)
                .put("links", ok).put("clipboard", ok).put("files", ok))
    }

    private fun openLink(url: String) {
        val uri = Uri.parse(url)
        // the page sends only these; a file:, content: or intent: address is never opened from here
        if ((uri.scheme ?: "").lowercase() !in LINK_SCHEMES) throw BridgeError("error", "not a link this app opens: $url")
        try { onMain { activity.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }
        catch (e: android.content.ActivityNotFoundException) { throw BridgeError("error", "No app on this phone opens ${uri.scheme}: links") }
    }

    /**
     * Several web pages at once: each goes to the person's browser by name, so no other app takes one of them, and a little after the one before,
     * so the browser has begun with that one. Android lets an app open a page only while the app is on the screen, so nothing here waits for the page.
     * The answer says of each whether Serita was still on the screen. `gap`, `newTask`, `named` and `together` are for finding out what a phone allows.
     */
    private fun openLinks(a: JSONObject): JSONObject {
        val given = a.getJSONArray("urls")
        val uris = (0 until given.length()).map { Uri.parse(given.getString(it)) }
        uris.firstOrNull { (it.scheme ?: "").lowercase() !in setOf("http", "https") }?.let { throw BridgeError("error", "not a web page: $it") }
        val browser = if (a.optBoolean("named", true)) browserPackage() else null
        val intents = uris.map { uri ->
            Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE).also {
                if (browser != null) it.setPackage(browser)
                if (a.optBoolean("newTask", true)) it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }
        val gap = a.optLong("gap", LINK_GAP_MS)
        val seen = java.util.Collections.synchronizedList(ArrayList<Boolean>())
        var problem: String? = null
        val left = CountDownLatch(if (a.optBoolean("together")) 1 else intents.size)
        val main = android.os.Handler(android.os.Looper.getMainLooper())
        if (a.optBoolean("together")) main.post {
            try { activity.startActivities(intents.toTypedArray()) } catch (e: Exception) { problem = e.message }
            intents.forEach { _ -> seen.add(activity.onScreen) }
            left.countDown()
        } else intents.forEachIndexed { i, intent -> main.postDelayed({
            seen.add(activity.onScreen)
            try { activity.startActivity(intent) } catch (e: Exception) { problem = e.message }
            left.countDown()
        }, i * gap) }
        left.await()
        problem?.let { throw BridgeError("error", "The browser could not be opened: $it") }
        return JSONObject().put("onScreen", org.json.JSONArray(seen)).put("browser", browser ?: JSONObject.NULL)
    }

    /** The person's default browser. Null when none is chosen: the phone then answers with its own chooser, which belongs to the system. */
    private fun browserPackage(): String? {
        val anyPage = Intent(Intent.ACTION_VIEW, Uri.parse("https://${MainActivity.HOST}/")).addCategory(Intent.CATEGORY_BROWSABLE)
        val answer = activity.packageManager.resolveActivity(anyPage, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY) ?: return null
        val name = answer.activityInfo.packageName
        return if (name == SYSTEM) null else name
    }

    private fun clipboard() = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    private fun clipboardText(): String = clipboard().primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(activity)?.toString() ?: ""

    /** Shows a file the page holds (an attachment) in the phone's own viewer for its type. */
    private fun openBytes(name: String, base64: String) {
        val safe = name.substringAfterLast('/').replace(Regex("[\\\\:*?\"<>|]"), "_").let { if (it.isEmpty() || it == "." || it == "..") "file" else it }
        val dir = java.io.File(activity.cacheDir, OpenProvider.DIR).also { it.mkdirs() }
        dir.listFiles()?.forEach { it.delete() } // one file at a time: the last one shown is replaced
        java.io.File(dir, safe).writeBytes(android.util.Base64.decode(base64, android.util.Base64.DEFAULT))
        val uri = Uri.Builder().scheme("content").authority(OpenProvider.AUTHORITY).appendPath(safe).build()
        val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, OpenProvider.mimeOf(safe)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try { onMain { activity.startActivity(intent) } }
        catch (e: android.content.ActivityNotFoundException) { throw BridgeError("error", "No app on this phone opens $safe") }
    }

    /** Saves a file the page made (an export, a plot, an attachment) where the user chooses; false when the user backs out. */
    private fun saveBytes(name: String, base64: String): Boolean {
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name)
        val uri = (await { done -> activity.launch(intent, done) } ?: return false).data ?: return false
        activity.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)) }
        return true
    }

    private fun <T> onMain(f: () -> T): T {
        var result: Result<T>? = null
        val latch = CountDownLatch(1)
        activity.runOnUiThread { result = runCatching(f); latch.countDown() }
        latch.await()
        return result!!.getOrThrow()
    }

    private fun await(start: ((Intent?) -> Unit) -> Unit): Intent? = Companion.await(activity, start)

    companion object {
        private const val LINK_GAP_MS = 150L
        private const val SYSTEM = "android"
        private val LINK_SCHEMES = setOf("http", "https", "ftp", "news", "irc", "mailto")

        /** Starts something on the main thread and waits, on the calling worker thread, for the answer it passes to `done`. */
        fun await(activity: MainActivity, start: ((Intent?) -> Unit) -> Unit): Intent? {
            var answer: Intent? = null
            val latch = CountDownLatch(1)
            activity.runOnUiThread { start { answer = it; latch.countDown() } }
            latch.await()
            return answer
        }
    }
}
