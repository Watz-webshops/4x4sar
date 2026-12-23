package be.recoveryheroes.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

/** Thin shell around the web app: same UI, plus a native background location service and call notifications. */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var pendingTrackId: String? = null

    private val prefs get() = getSharedPreferences("rh", Context.MODE_PRIVATE)
    private val base get() = Http.baseUrl(this)

    private val permissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        val loc = granted[Manifest.permission.ACCESS_FINE_LOCATION] == true || granted[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        val id = pendingTrackId
        pendingTrackId = null
        if (id != null) {
            if (loc) TrackingService.start(this, id) else Toast.makeText(this, R.string.location_denied, Toast.LENGTH_LONG).show()
        }
        if (prefs.getBoolean("watch", false)) HeroWatchService.start(this)
    }

    private val chooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val uris = if (r.resultCode == Activity.RESULT_OK) WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data) else null
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        setContentView(web)
        Notifications.ensureChannels(this)
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false)

        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.setGeolocationEnabled(true)
        web.settings.mediaPlaybackRequiresUserGesture = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.addJavascriptInterface(Bridge(), "RHAndroid")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url.toString()
                if (Helpers.isSameOrigin(url, base)) return false
                // Maps, Waze, geo:, share links and everything else leaves the app (this keeps the JS bridge on our own origin).
                try { startActivity(Intent(Intent.ACTION_VIEW, request.url)) } catch (e: Exception) { /* no handler */ }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                val ok = hasLocation() && Helpers.isSameOrigin(origin, base)
                callback.invoke(origin, ok, false)
                if (!hasLocation()) requestPermissions()
            }

            override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = cb
                return try { chooser.launch(params.createIntent()); true } catch (e: Exception) { fileCallback = null; false }
            }
        }

        if (prefs.getString("baseUrl", null) == null) askServer(first = true) else open(intent)
        requestPermissions()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        open(intent)
    }

    private fun open(i: Intent?) {
        val path = i?.getStringExtra("path")?.takeIf { it.startsWith("/") && !it.startsWith("//") } ?: "/app"
        web.loadUrl(base + path)
    }

    private fun hasLocation() = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    private fun requestPermissions() {
        val wanted = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        if (Build.VERSION.SDK_INT >= 33) wanted.add(Manifest.permission.POST_NOTIFICATIONS)
        val missing = wanted.filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) { if (prefs.getBoolean("watch", false)) HeroWatchService.start(this) } else permissions.launch(missing.toTypedArray())
    }

    private fun askServer(first: Boolean = false) {
        val input = EditText(this).apply { setText(prefs.getString("baseUrl", null) ?: BuildConfig.DEFAULT_BASE_URL); hint = getString(R.string.server_hint) }
        AlertDialog.Builder(this)
            .setTitle(R.string.server_title)
            .setView(input)
            .setCancelable(!first)
            .setPositiveButton(R.string.ok) { _, _ ->
                val url = Helpers.normalizeBaseUrl(input.text.toString())
                if (url == null) {
                    Toast.makeText(this, R.string.invalid_url, Toast.LENGTH_LONG).show(); askServer(first)
                } else {
                    prefs.edit().putString("baseUrl", url).apply(); open(null)
                }
            }
            .apply { if (!first) setNegativeButton(R.string.cancel, null) }
            .show()
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menu.add(0, 1, 0, R.string.menu_server)
        menu.add(0, 2, 1, R.string.menu_watch).isCheckable = true
        return true
    }

    override fun onPrepareOptionsMenu(menu: Menu): Boolean {
        menu.findItem(2)?.isChecked = prefs.getBoolean("watch", false)
        return super.onPrepareOptionsMenu(menu)
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean = when (item.itemId) {
        1 -> { askServer(); true }
        2 -> {
            val on = !item.isChecked
            prefs.edit().putBoolean("watch", on).apply()
            if (on) { requestPermissions(); HeroWatchService.start(this) } else HeroWatchService.stop(this)
            true
        }
        else -> super.onOptionsItemSelected(item)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else @Suppress("DEPRECATION") super.onBackPressed()
    }

    /** Called by the web page (LiveTrack) so sharing keeps working with the screen off. */
    inner class Bridge {
        @JavascriptInterface
        fun startTracking(incidentId: String) {
            if (!Helpers.isSafeId(incidentId)) return
            runOnUiThread {
                if (hasLocation()) TrackingService.start(this@MainActivity, incidentId)
                else { pendingTrackId = incidentId; requestPermissions() }
            }
        }

        @JavascriptInterface
        fun stopTracking() { runOnUiThread { TrackingService.stop(this@MainActivity) } }
    }
}
