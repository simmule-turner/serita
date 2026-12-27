package org.serita.shell

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

/** Hosts the web app. The page is served from the assets under a fixed https origin, so it works offline and is a secure context. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    lateinit var bridge: Bridge
        private set
    private val pending = HashMap<Int, (Intent?) -> Unit>()
    private var nextCode = 100

    /** Whether this window is on the screen, if only behind another that is opening. */
    @Volatile var onScreen = false
        private set

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.page)) // until the page draws itself, so a dark phone sees no white
        setContentView(web)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            textZoom = 100 // the page sizes its own text, so the phone's Font size setting does not scale it
        }
        bridge = Bridge(this, web)
        Notifier(this).restore()
        web.addJavascriptInterface(bridge, "SeritaAndroid")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (request.url.host == HOST) Assets.serve(this@MainActivity, request.url.path ?: "/") else null

            // A link to another site opens in the phone's browser, never inside the app's page, which holds the bridge.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == HOST) return false
                if ((request.url.scheme ?: "") in setOf("http", "https", "mailto")) try { startActivity(Intent(Intent.ACTION_VIEW, request.url)) } catch (e: Exception) { /* no app opens it, or the link is not one: nothing happens */ }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            /** An <input type=file> of the page (import, attachments): the phone's own file chooser, with every answer reaching the page, a cancel included. */
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                val types = params.acceptTypes.map { it.trim() }.filter { it.isNotEmpty() }
                val mimes = types.filter { it.contains('/') && !it.startsWith(".") }
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                // a list of file extensions (.org, .ics) cannot be a type filter: the chooser then shows every file
                if (types.isNotEmpty() && mimes.size == types.size) intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toTypedArray())
                if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                return try {
                    launch(intent) { data ->
                        val clip = data?.clipData
                        val uris = when {
                            clip != null -> Array(clip.itemCount) { clip.getItemAt(it).uri }
                            data?.data != null -> arrayOf(data.data!!)
                            else -> null
                        }
                        callback.onReceiveValue(uris)
                    }
                    true
                } catch (e: Exception) {
                    callback.onReceiveValue(null)
                    false
                }
            }
        }
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        // another app can start this activity with any extra: only the shell's own self-test page may be asked for
        val page = intent?.getStringExtra("page")?.takeIf { it == "selftest.html" } ?: "index.html"
        if (savedInstanceState == null) web.loadUrl("https://$HOST/$page")
        else web.restoreState(savedInstanceState)
        if (savedInstanceState == null) bridge.handle(intent)
    }

    override fun onStart() { super.onStart(); onScreen = true }
    override fun onStop() { onScreen = false; super.onStop() }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        bridge.handle(intent)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    /** Starts an activity and hands its result to [done]; null when the user backed out. */
    fun launch(intent: Intent, done: (Intent?) -> Unit) {
        val code = nextCode++
        pending[code] = done
        @Suppress("DEPRECATION")
        startActivityForResult(intent, code)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        pending.remove(requestCode)?.invoke(if (resultCode == RESULT_OK) data else null)
    }

    companion object { const val HOST = "appassets.serita.invalid" }
}
