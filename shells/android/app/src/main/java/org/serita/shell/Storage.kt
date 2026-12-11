package org.serita.shell

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import org.json.JSONArray
import org.json.JSONObject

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
        return Target(Uri.parse(folders.getString(label)), if (slash > 0) path.substring(slash + 1).split('/').filter { it.isNotEmpty() } else emptyList(), null)
    }

    private fun stat(uri: Uri): Doc? = try {
        resolver.query(uri, columns, null, null, null)?.use { c -> if (c.moveToFirst()) row(c) else null }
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

    private fun readText(uri: Uri) = resolver.openInputStream(uri)!!.use { String(it.readBytes(), Charsets.UTF_8) }

    fun read(path: String): JSONObject? {
        val (uri, doc) = find(target(path)) ?: return null
        if (doc.dir) return null
        return JSONObject().put("text", readText(uri)).put("version", doc.version)
    }

    fun readBytes(path: String): JSONObject? {
        val (uri, doc) = find(target(path)) ?: return null
        if (doc.dir) return null
        val bytes = resolver.openInputStream(uri)!!.use { it.readBytes() }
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

    fun write(path: String, text: String, baseVersion: String?): JSONObject {
        val t = target(path)
        val current = find(t)
        if (current?.second?.dir == true) throw BridgeError("error", "$path is a folder")
        if (current?.second?.version != baseVersion) {
            val theirs = current?.let { readText(it.first) }
            return JSONObject().put("ok", false).put("conflict", JSONObject().put("theirs", theirs ?: JSONObject.NULL).put("theirsVersion", current?.second?.version ?: JSONObject.NULL))
        }
        if (current == null && t.fileUri != null) throw BridgeError("missing", "the file is gone")
        val uri = current?.first ?: create(t)
        resolver.openOutputStream(uri, "wt")!!.use { it.write(text.toByteArray(Charsets.UTF_8)) }
        return JSONObject().put("ok", true).put("version", stat(uri)?.version ?: JSONObject.NULL)
    }

    fun writeBytes(path: String, base64: String): JSONObject {
        val t = target(path)
        if (t.tree == null) throw BridgeError("unavailable", "attachments are written into a folder you chose", "storage")
        if (find(t) != null) return JSONObject().put("ok", false).put("exists", true)
        val uri = create(t)
        resolver.openOutputStream(uri, "wt")!!.use { it.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)) }
        return JSONObject().put("ok", true)
    }

    fun remove(path: String) {
        val t = target(path)
        if (t.tree == null) throw BridgeError("unavailable", "a file you opened is not deleted from here", "storage")
        val found = find(t) ?: return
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
