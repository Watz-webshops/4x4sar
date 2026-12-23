package be.recoveryheroes.app

import android.content.Context
import android.webkit.CookieManager
import java.net.HttpURLConnection
import java.net.URL

data class HttpResult(val code: Int, val body: String)

/** Minimal HTTP client that reuses the WebView session cookie, so the app never handles credentials itself. */
object Http {
    fun baseUrl(ctx: Context): String =
        ctx.getSharedPreferences("rh", Context.MODE_PRIVATE).getString("baseUrl", null) ?: BuildConfig.DEFAULT_BASE_URL

    fun request(ctx: Context, method: String, path: String, json: String? = null): HttpResult {
        val base = baseUrl(ctx)
        val conn = URL(base + path).openConnection() as HttpURLConnection
        return try {
            conn.requestMethod = method
            conn.connectTimeout = 10_000
            conn.readTimeout = 15_000
            CookieManager.getInstance().getCookie(base)?.let { conn.setRequestProperty("Cookie", it) }
            conn.setRequestProperty("Accept", "application/json")
            if (json != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(json.toByteArray()) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            HttpResult(code, stream?.bufferedReader()?.use { it.readText() } ?: "")
        } finally {
            conn.disconnect()
        }
    }
}
