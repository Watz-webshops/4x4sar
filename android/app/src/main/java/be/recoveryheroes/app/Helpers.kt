package be.recoveryheroes.app

import java.net.URI

/** Pure helpers (no Android types) so they can be unit-tested on the JVM. */
object Helpers {
    /** "app.example.com" -> "https://app.example.com"; only http/https; no trailing slash; null when unusable. */
    fun normalizeBaseUrl(input: String): String? {
        var s = input.trim()
        if (s.isEmpty()) return null
        if (!s.contains("://")) s = "https://$s"
        return try {
            val u = URI(s)
            if (u.scheme != "http" && u.scheme != "https") return null
            if (u.host.isNullOrBlank()) return null
            val port = if (u.port > 0) ":${u.port}" else ""
            "${u.scheme}://${u.host}$port"
        } catch (e: Exception) {
            null
        }
    }

    /** True when [url] lives on the same origin as [base]; only such pages may use the JS bridge. */
    fun isSameOrigin(url: String, base: String): Boolean {
        return try {
            val a = URI(url)
            val b = URI(base)
            a.scheme == b.scheme && a.host == b.host && effectivePort(a) == effectivePort(b)
        } catch (e: Exception) {
            false
        }
    }

    private fun effectivePort(u: URI) = if (u.port > 0) u.port else if (u.scheme == "https") 443 else 80

    /** Incident ids are UUIDs; anything else never reaches a URL. */
    fun isSafeId(id: String) = Regex("^[A-Za-z0-9-]{1,64}$").matches(id)

    fun trackUrl(base: String, incidentId: String): String? =
        if (isSafeId(incidentId)) "$base/api/incident/$incidentId/track" else null

    enum class Reply { ACCEPT, DECLINE, UNKNOWN }

    /** Voice replies from the car: "ja", "yes", "oui", "ok" accept; "nee", "no", "non" decline. */
    fun parseReply(text: String?): Reply {
        val t = (text ?: "").trim().lowercase().trimEnd('.', '!')
        return when {
            t in setOf("ja", "yes", "oui", "ok", "okay", "accepteer", "accepteren", "accept", "jawel") -> Reply.ACCEPT
            t in setOf("nee", "no", "non", "weiger", "weigeren", "decline", "neen") -> Reply.DECLINE
            else -> Reply.UNKNOWN
        }
    }

    /** Withdrawing is only allowed before arrival (same rule as the server). */
    fun canWithdraw(status: String) = status == "ASSIGNED" || status == "EN_ROUTE"

    /** Body for /api/hero/respond; ids are validated by the callers, the action is a fixed word. */
    fun respondBody(incidentId: String, action: String, eta: Int = 30, reason: String? = null): String {
        require(isSafeId(incidentId)) { "unsafe id" }
        require(action == "accept" || action == "decline" || action == "withdraw") { "bad action" }
        val sb = StringBuilder("{\"incidentId\":\"$incidentId\",\"action\":\"$action\",\"eta\":$eta")
        if (reason != null) {
            require(Regex("^[A-Z_]{1,20}$").matches(reason)) { "bad reason" }
            sb.append(",\"reason\":\"$reason\"")
        }
        return sb.append("}").toString()
    }

    fun postBody(lat: Double, lng: Double, accuracyM: Float?, speedKmh: Float?, bearing: Float?): String {
        val sb = StringBuilder("{\"lat\":$lat,\"lng\":$lng")
        if (accuracyM != null) sb.append(",\"accuracyM\":$accuracyM")
        if (speedKmh != null) sb.append(",\"speedKmh\":$speedKmh")
        if (bearing != null && bearing in 0f..360f) sb.append(",\"heading\":$bearing")
        return sb.append("}").toString()
    }
}
