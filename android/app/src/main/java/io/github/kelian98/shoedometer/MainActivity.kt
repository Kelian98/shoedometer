// Shoedometer for Android: a WebView showing the web app from public/, packaged in the APK.
// No INTERNET permission: pages are served from the APK by WebViewAssetLoader under a local
// https:// address, so ES modules and IndexedDB behave as on the web.
// The web code talks to this activity through `ShoedometerAndroid` (see public/js/android.js).
package io.github.kelian98.shoedometer

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import org.json.JSONObject

class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private lateinit var root: FrameLayout

    // Requests that wait for the user, answered later to the page.
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingSave: Pair<Int, String>? = null // callback id, file content
    private var pendingPermissionId: Int? = null

    private val fileChooser =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            fileCallback?.onReceiveValue(
                WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data),
            )
            fileCallback = null
        }

    private val saveDocument =
        registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
            val (id, text) = pendingSave ?: return@registerForActivityResult
            pendingSave = null
            val saved = uri != null && runCatching {
                contentResolver.openOutputStream(uri)!!.use { it.write(text.toByteArray()) }
            }.isSuccess
            respond(id, saved.toString())
        }

    private val notificationPermissionRequest =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) {
            val id = pendingPermissionId ?: return@registerForActivityResult
            pendingPermissionId = null
            respond(id, JSONObject.quote(notificationPermission()))
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        webView = WebView(this)
        // The page stays clear of the status and navigation bars (edge-to-edge since Android 15).
        root = FrameLayout(this).apply { addView(webView) }
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
                    or WindowInsetsCompat.Type.ime(),
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(root)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
        }
        webView.addJavascriptInterface(Bridge(), "ShoedometerAndroid")

        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == APP_HOST) return false
                openInBrowser(request.url) // donation and source code links
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams,
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                // Photos: images only. Backup import: any file, since phones rarely tag .json files.
                val wantsImage = params.acceptTypes.any { it.startsWith("image/") }
                val intent = Intent(Intent.ACTION_GET_CONTENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(if (wantsImage) "image/*" else "*/*")
                return try {
                    fileChooser.launch(intent)
                    true
                } catch (e: ActivityNotFoundException) {
                    fileCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this) {
            if (webView.canGoBack()) webView.goBack() else finish()
        }

        webView.loadUrl(START_URL + hashFrom(intent))
    }

    // A tap on a notification while the app is open: go to the pair.
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val hash = hashFrom(intent)
        if (hash.isNotEmpty()) webView.evaluateJavascript("location.hash = ${JSONObject.quote(hash)}", null)
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    private fun hashFrom(intent: Intent?): String =
        intent?.getStringExtra(EXTRA_HASH)?.takeIf { it.startsWith("#/") } ?: ""

    private fun respond(id: Int, jsValue: String) {
        webView.evaluateJavascript("window.shoedometerAndroidCallback($id, $jsValue)", null)
    }

    private fun openInBrowser(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (e: ActivityNotFoundException) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_SHORT).show()
        }
    }

    /** Same values as the web's Notification.permission: "granted", "denied" or "default". */
    private fun notificationPermission(): String {
        val enabled = NotificationManagerCompat.from(this).areNotificationsEnabled()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return if (enabled) "granted" else "denied"
        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
        return when {
            granted && enabled -> "granted"
            granted || askedForNotifications() -> "denied"
            else -> "default"
        }
    }

    private fun askedForNotifications() = getPreferences(MODE_PRIVATE).getBoolean(PREF_ASKED, false)

    private fun showWearNotification(tag: String, title: String, body: String, hash: String) {
        if (notificationPermission() != "granted") return
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_WEAR, getString(R.string.channel_wear), NotificationManager.IMPORTANCE_DEFAULT)
                .apply { description = getString(R.string.channel_wear_description) },
        )
        val open = Intent(this, MainActivity::class.java).putExtra(EXTRA_HASH, hash)
        val tapAction = PendingIntent.getActivity(
            this, tag.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(this, CHANNEL_WEAR)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(this, R.color.accent))
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(tapAction)
            .build()
        // One notification per pair, replaced rather than stacked (the `tag`).
        manager.notify(tag, 1, notification)
    }

    /** Methods the page can call. They run on a background thread, hence runOnUiThread. */
    inner class Bridge {
        @JavascriptInterface
        fun saveFile(id: Int, name: String, @Suppress("UNUSED_PARAMETER") mimeType: String, text: String) {
            runOnUiThread {
                pendingSave = id to text
                saveDocument.launch(name)
            }
        }

        @JavascriptInterface
        fun notificationPermission(): String = this@MainActivity.notificationPermission()

        @JavascriptInterface
        fun requestNotificationPermission(id: Int) {
            runOnUiThread {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                    respond(id, JSONObject.quote(notificationPermission()))
                } else {
                    getPreferences(MODE_PRIVATE).edit().putBoolean(PREF_ASKED, true).apply()
                    pendingPermissionId = id
                    notificationPermissionRequest.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
            }
        }

        /** The page's theme, which may differ from the phone's: paint the system bars to match. */
        @JavascriptInterface
        fun setSystemBars(dark: Boolean) {
            runOnUiThread {
                root.setBackgroundColor(Color.parseColor(if (dark) "#15181A" else "#F6F4EF"))
                WindowCompat.getInsetsController(window, window.decorView).apply {
                    isAppearanceLightStatusBars = !dark
                    isAppearanceLightNavigationBars = !dark
                }
            }
        }

        @JavascriptInterface
        fun showNotification(tag: String, title: String, body: String, hash: String) {
            runOnUiThread { showWearNotification(tag, title, body, hash) }
        }
    }

    private companion object {
        const val APP_HOST = "appassets.androidplatform.net"
        const val START_URL = "https://$APP_HOST/index.html"
        const val EXTRA_HASH = "hash"
        const val CHANNEL_WEAR = "wear"
        const val PREF_ASKED = "asked_notifications"
    }
}
