package org.serita.shell

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import org.json.JSONArray
import org.json.JSONObject

/** The most bytes of one file the app reads. */
private const val MAX_READ = 16 * 1024 * 1024

/** One entry of a listing; `folder` entries are directories. */
private class Doc(val id: String, val name: String, val dir: Boolean, val modified: Long, val size: Long) {
    val version get() = "$modified:$size"
}

/**
 * Files and folders the user granted through the system pickers, addressed as `label/relative/path` (folders) or `name` (single files).
 * The grants and their labels persist in preferences. Uses only DocumentsContract, no library.
 */
class Storage(private val activity: MainActivity) {
    private val resolver = activity.contentResolver
    private val prefs = activity.getSharedPreferences("serita-storage", Context.MODE_PRIVATE)
    private val columns = arrayOf(
        DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_LAST_MODIFIED, DocumentsContract.Document.COLUMN_SIZE,
    )

    private fun map(key: String) = JSONObject(prefs.getString(key, "{}") ?: "{}")
    private fun save(key: String, m: JSONObject) { prefs.edit().putString(key, m.toString()).apply() }
    private fun unique(m: JSONObject, wanted: String): String {
        var label = wanted
        var n = 2
        while (m.has(label)) label = "$wanted<${n++}>"
        return label
    }

    // ---- pickers

    fun pickFolder(): JSONObject? {
        val data = Bridge.await(activity) { done -> activity.launch(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(grantFlags), done) } ?: return null
        val tree = data.data ?: return null
        resolver.takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        val folders = map("folders")
        for (k in folders.keys()) if (folders.getString(k) == tree.toString()) return JSONObject().put("path", k)
        val root = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
        val label = unique(folders, stat(root)?.name?.takeIf { it.isNotEmpty() } ?: "Folder")
        save("folders", folders.put(label, tree.toString()))
        return JSONObject().put("path", label)
    }

    /** Opens or creates one file and keeps the permission; null when the user backs out. */
    fun pickFile(save: Boolean, suggestedName: String?): JSONObject? {
        val intent = if (save) Intent(Intent.ACTION_CREATE_DOCUMENT).putExtra(Intent.EXTRA_TITLE, suggestedName ?: "file.org")
        else Intent(Intent.ACTION_OPEN_DOCUMENT)
        intent.addCategory(Intent.CATEGORY_OPENABLE).setType(if (save) "application/octet-stream" else "*/*").addFlags(grantFlags)
        val uri = (Bridge.await(activity) { done -> activity.launch(intent, done) } ?: return null).data ?: return null
        resolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        return JSONObject().put("path", register(uri, suggestedName))
    }

    /** A file another app opened with Serita. The grant is kept when the other app offers one that lasts; otherwise it lasts while the app runs. */
    fun adopt(uri: Uri, writable: Boolean): String {
        val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or (if (writable) Intent.FLAG_GRANT_WRITE_URI_PERMISSION else 0)
        try { resolver.takePersistableUriPermission(uri, flags) } catch (e: SecurityException) { /* a grant that ends with the app: the file still opens now */ }
        return register(uri, null)
    }

    private fun register(uri: Uri, suggestedName: String?): String {
        val files = map("files")
        for (k in files.keys()) if (files.getString(k) == uri.toString()) return k
        val name = unique(files, stat(uri)?.name?.takeIf { it.isNotEmpty() } ?: suggestedName ?: "file.org")
        save("files", files.put(name, uri.toString()))
        return name
    }

    // ---- files

    private class Target(val tree: Uri?, val segments: List<String>, val fileUri: Uri?)

    private fun target(path: String): Target {
        val files = map("files")
        if (files.has(path)) return Target(null, emptyList(), Uri.parse(files.getString(path)))
        val slash = path.indexOf('/')
        val label = if (slash > 0) path.substring(0, slash) else path
        val folders = map("folders")
        if (!folders.has(label)) throw BridgeError("unavailable", "$path is not in a folder or file you chose", "storage")
        val segments = if (slash > 0) path.substring(slash + 1).split('/').filter { it.isNotEmpty() } else emptyList()
        // a name such as .. is never a place inside the folder; a provider might read it as one
        if (segments.any { it == "." || it == ".." }) throw BridgeError("error", "$path is not a path inside a folder")
        return Target(Uri.parse(folders.getString(label)), segments, null)
    }

    /** A file the picker or a file manager chose is a document; a file another app shares through its own provider (a mail or chat attachment) is not, and only reports its name and size. */
    private fun stat(uri: Uri): Doc? = try {
        if (DocumentsContract.isDocumentUri(activity, uri)) resolver.query(uri, columns, null, null, null)?.use { c -> if (c.moveToFirst()) row(c) else null }
        else resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst()) Doc(uri.toString(), c.getString(0) ?: "", false, 0, if (c.isNull(1)) 0 else c.getLong(1)) else null
        }
    } catch (e: Exception) { null }

    private fun row(c: android.database.Cursor) = Doc(
        c.getString(0), c.getString(1) ?: "", c.getString(2) == DocumentsContract.Document.MIME_TYPE_DIR,
        if (c.isNull(3)) 0 else c.getLong(3), if (c.isNull(4)) 0 else c.getLong(4),
    )

    private fun children(tree: Uri, parentId: String): List<Doc> {
        val uri = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parentId)
        return try { resolver.query(uri, columns, null, null, null)?.use { c -> generateSequence { if (c.moveToNext()) row(c) else null }.toList() } ?: emptyList() }
        catch (e: Exception) { emptyList() }
    }

    private fun rootId(tree: Uri) = DocumentsContract.getTreeDocumentId(tree)
    private fun docUri(tree: Uri, id: String) = DocumentsContract.buildDocumentUriUsingTree(tree, id)

    /** The document at the path, or null. */
    private fun find(t: Target): Pair<Uri, Doc>? {
        t.fileUri?.let { u -> return stat(u)?.let { u to it } }
        val tree = t.tree!!
        var id = rootId(tree)
        var doc: Doc? = null
        if (t.segments.isEmpty()) return docUri(tree, id).let { u -> stat(u)?.let { u to it } }
        for (s in t.segments) {
            doc = children(tree, id).firstOrNull { it.name == s } ?: return null
            id = doc.id
        }
        return docUri(tree, id) to doc!!
    }

    /** The bytes of a file, up to MAX_READ: a mistaken tap on a huge file from another app answers with a message instead of filling the memory and closing the app. The size a provider reports can be missing or wrong, so the bytes are counted as they come. */
    private fun readLimited(uri: Uri): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        resolver.openInputStream(uri)!!.use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                out.write(buffer, 0, n)
                if (out.size() > MAX_READ) throw BridgeError("error", "the file is larger than ${MAX_READ / (1024 * 1024)} MB, which is more than this app opens")
            }
        }
        return out.toByteArray()
    }

    /** A file as text when it is plain UTF-8, else as its bytes: the app reads those in the file's own encoding. */
    private fun content(uri: Uri, asText: String, asBytes: String): JSONObject {
        val bytes = readLimited(uri)
        val text = try { Charsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString() } catch (_: java.nio.charset.CharacterCodingException) { null }
        return if (text != null && !text.startsWith("\uFEFF")) JSONObject().put(asText, text) else JSONObject().put(asBytes, android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP))
    }

    fun read(path: String): JSONObject? {
        val (uri, doc) = find(target(path)) ?: return null
        if (doc.dir) return null
        return content(uri, "text", "base64").put("version", doc.version)
    }

    fun readBytes(path: String): JSONObject? {
        val (uri, doc) = find(target(path)) ?: return null
        if (doc.dir) return null
        val bytes = readLimited(uri)
        return JSONObject().put("base64", android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP))
    }

    /** Creates the folders and the empty file for a path inside a granted folder. */
    private fun create(t: Target): Uri {
        val tree = t.tree ?: throw BridgeError("missing", "the file is gone")
        var id = rootId(tree)
        for ((i, s) in t.segments.withIndex()) {
            val last = i == t.segments.size - 1
            val existing = children(tree, id).firstOrNull { it.name == s }
            if (existing != null) { id = existing.id; continue }
            val made = DocumentsContract.createDocument(resolver, docUri(tree, id), if (last) "application/octet-stream" else DocumentsContract.Document.MIME_TYPE_DIR, s)
                ?: throw BridgeError("error", "could not create $s")
            id = DocumentsContract.getDocumentId(made)
        }
        return docUri(tree, id)
    }

    fun write(path: String, bytes: ByteArray, baseVersion: String?): JSONObject {
        val t = target(path)
        val current = find(t)
        if (current?.second?.dir == true) throw BridgeError("error", "$path is a folder")
        if (current?.second?.version != baseVersion) {
            val theirs = current?.let { content(it.first, "theirs", "theirsBase64") } ?: JSONObject().put("theirs", JSONObject.NULL)
            return JSONObject().put("ok", false).put("conflict", theirs.put("theirsVersion", current?.second?.version ?: JSONObject.NULL))
        }
        if (current == null && t.fileUri != null) throw BridgeError("missing", "the file is gone")
        val uri = if (current == null) create(t).also { resolver.openOutputStream(it, "wt")!!.use { out -> out.write(bytes) } } else replace(t, current.first, bytes)
        return JSONObject().put("ok", true).put("version", stat(uri)?.version ?: JSONObject.NULL)
    }

    /**
     * Replaces the content of a file that exists. In a granted folder the new bytes go into a copy beside it, and the copy takes the file's place, so a crash in
     * the middle leaves the old file or the new one and never a short one. A single file opened from another app has no folder to put a copy in and is written in place.
     * Returns the file's address, which a rename can change.
     */
    private fun replace(t: Target, uri: Uri, bytes: ByteArray): Uri {
        val tree = t.tree
        if (tree == null) { resolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }; return uri }
        var parent = rootId(tree)
        for (s in t.segments.dropLast(1)) parent = children(tree, parent).first { it.name == s }.id
        val name = t.segments.last()
        val fresh = "$name.serita-new"
        val aside = "$name.serita-old"
        // what an earlier crash left beside the file
        for (d in children(tree, parent)) if (d.name == fresh || d.name == aside) DocumentsContract.deleteDocument(resolver, docUri(tree, d.id))
        val copy = DocumentsContract.createDocument(resolver, docUri(tree, parent), "application/octet-stream", fresh)
            ?: throw BridgeError("error", "could not make a copy beside $name")
        var moved: Uri? = null
        val placed: Uri
        try {
            resolver.openOutputStream(copy, "wt")!!.use { it.write(bytes) }
            if ((stat(copy)?.size ?: -1L) != bytes.size.toLong()) throw BridgeError("error", "the copy beside $name is short; $name is unchanged")
            moved = DocumentsContract.renameDocument(resolver, uri, aside) ?: throw BridgeError("error", "could not move $name aside")
            placed = DocumentsContract.renameDocument(resolver, copy, name) ?: throw BridgeError("error", "could not put the new $name in place")
        } catch (e: Exception) {
            // the old file goes back under its name and the copy goes; the cleanup is best effort, the error that stopped the write is the one reported
            moved?.let { try { DocumentsContract.renameDocument(resolver, it, name) } catch (_: Exception) {} }
            try { DocumentsContract.deleteDocument(resolver, copy) } catch (_: Exception) {}
            throw e
        }
        try { DocumentsContract.deleteDocument(resolver, moved!!) } catch (_: Exception) {} // a leftover is removed by the next write
        return placed
    }

    fun writeBytes(path: String, base64: String): JSONObject {
        val t = target(path)
        if (t.tree == null) throw BridgeError("unavailable", "attachments are written into a folder you chose", "storage")
        if (find(t) != null) return JSONObject().put("ok", false).put("exists", true)
        val uri = create(t)
        resolver.openOutputStream(uri, "wt")!!.use { it.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)) }
        return JSONObject().put("ok", true)
    }

    /**
     * Renames a file in its folder. A file that has the name already is refused, or with `replace` set aside first and removed last, so a failure leaves both as they were.
     * A provider may change the name it is asked for (when only the capitals differ it can take the file itself for one that is in the way), so the name is checked.
     */
    fun rename(path: String, name: String, replace: Boolean): JSONObject {
        val t = target(path)
        if (t.tree == null) throw BridgeError("unavailable", "a file you opened by itself is not renamed from here", "storage")
        if (t.segments.isEmpty()) throw BridgeError("error", "$path is a folder")
        if (name.isEmpty() || name.contains('/') || name == "." || name == "..") throw BridgeError("error", "$name is not a file name")
        val old = t.segments.last()
        val (uri, doc) = find(t) ?: return JSONObject().put("ok", false).put("reason", "missing")
        if (doc.dir) throw BridgeError("error", "$path is a folder")
        if (name == old) return JSONObject().put("ok", true).put("was", doc.version).put("version", doc.version)
        val there = find(target(path.substring(0, path.lastIndexOf('/') + 1) + name))
        if (there?.second?.dir == true) throw BridgeError("error", "$name is a folder")
        if (there != null && !replace) return JSONObject().put("ok", false).put("reason", "exists")
        val aside = there?.let { DocumentsContract.renameDocument(resolver, it.first, "$name.serita-old") ?: throw BridgeError("error", "could not move $name aside") }
        var at = uri
        try {
            if (name.equals(old, ignoreCase = true)) at = DocumentsContract.renameDocument(resolver, at, "$old.serita-new") ?: throw BridgeError("error", "could not rename $old")
            at = DocumentsContract.renameDocument(resolver, at, name) ?: throw BridgeError("error", "could not rename $old")
            val got = stat(at)?.name
            if (got != name) throw BridgeError("error", "the phone would name it $got; $old keeps its name")
        } catch (e: Exception) {
            // both files go back under their names; the error that stopped the renaming is the one reported
            if (at != uri) try { DocumentsContract.renameDocument(resolver, at, old) } catch (_: Exception) {}
            aside?.let { try { DocumentsContract.renameDocument(resolver, it, name) } catch (_: Exception) {} }
            throw e
        }
        aside?.let { try { DocumentsContract.deleteDocument(resolver, it) } catch (_: Exception) {} }
        return JSONObject().put("ok", true).put("was", doc.version).put("version", stat(at)?.version ?: JSONObject.NULL)
    }

    fun remove(path: String) {
        val t = target(path)
        if (t.tree == null) throw BridgeError("unavailable", "a file you opened is not deleted from here", "storage")
        // only a file: a folder, and the granted folder itself, would go with everything in it
        if (t.segments.isEmpty()) throw BridgeError("error", "$path is a folder")
        val found = find(t) ?: return
        if (found.second.dir) throw BridgeError("error", "$path is a folder")
        DocumentsContract.deleteDocument(resolver, found.first)
    }

    // ---- listing

    private fun walk(tree: Uri, id: String, dir: String, out: MutableList<Pair<String, Long>>) {
        for (d in children(tree, id)) {
            if (d.dir) walk(tree, d.id, "$dir${d.name}/", out) else out.add("$dir${d.name}" to d.size)
        }
    }

    fun entries(prefix: String, shallow: Boolean): JSONArray {
        val all = ArrayList<Pair<String, Long>>()
        val files = map("files")
        for (k in files.keys()) all.add(k to (stat(Uri.parse(files.getString(k)))?.size ?: 0))
        val folders = map("folders")
        for (label in folders.keys()) { val tree = Uri.parse(folders.getString(label)); walk(tree, rootId(tree), "$label/", all) }
        val under = all.filter { it.first.startsWith(prefix) }.sortedBy { it.first }
        val out = JSONArray()
        if (!shallow) { for ((p, s) in under) out.put(JSONObject().put("path", p).put("size", s)); return out }
        val dir = if (prefix.contains('/')) prefix.substring(0, prefix.lastIndexOf('/') + 1) else ""
        val seen = java.util.TreeMap<String, JSONObject>()
        for ((p, s) in under) {
            val rest = p.substring(dir.length)
            val slash = rest.indexOf('/')
            if (slash < 0) seen[p] = JSONObject().put("path", p).put("size", s)
            else { val d = "$dir${rest.substring(0, slash)}/"; seen[d] = JSONObject().put("path", d).put("size", JSONObject.NULL).put("folder", true) }
        }
        for (e in seen.values) out.put(e)
        return out
    }

    private val grantFlags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
        Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
}
