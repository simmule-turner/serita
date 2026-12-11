package org.serita.shell

import android.content.Context
import android.webkit.WebResourceResponse
import java.io.IOException

/** Serves the web app bundled under assets/www. */
object Assets {
    private val types = mapOf(
        "html" to "text/html", "js" to "text/javascript", "mjs" to "text/javascript", "css" to "text/css",
        "json" to "application/json", "webmanifest" to "application/manifest+json", "png" to "image/png",
        "svg" to "image/svg+xml", "org" to "text/plain", "txt" to "text/plain", "md" to "text/plain",
    )

    fun serve(context: Context, rawPath: String): WebResourceResponse {
        val path = rawPath.trimStart('/').ifEmpty { "index.html" }
        if (path.split('/').any { it == ".." }) return notFound()
        return try {
            val stream = context.assets.open("www/$path")
            val type = types[path.substringAfterLast('.', "").lowercase()] ?: "application/octet-stream"
            WebResourceResponse(type, if (type.startsWith("text/") || type.endsWith("json")) "utf-8" else null, stream)
        } catch (e: IOException) {
            notFound()
        }
    }

    private fun notFound() = WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), "".byteInputStream())
}
