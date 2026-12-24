package be.recoveryheroes.app

import org.json.JSONObject

data class Call(val id: String, val distanceKm: Double, val vehicle: String?)
data class Active(val id: String, val status: String, val lat: Double, val lng: Double)

/** Result of /api/hero/pending, parsed defensively: bad or unexpected data yields an empty list, never a crash in the car. */
data class Pending(val calls: List<Call>, val active: List<Active>)

object CallModel {
    fun parse(body: String): Pending {
        return try {
            val j = JSONObject(body)
            val calls = ArrayList<Call>()
            val ca = j.optJSONArray("calls")
            for (i in 0 until (ca?.length() ?: 0)) {
                val c = ca!!.getJSONObject(i)
                val id = c.optString("incidentId")
                if (!Helpers.isSafeId(id)) continue
                calls.add(Call(id, c.optDouble("distanceKm", 0.0), c.optString("vehicle").takeIf { it.isNotBlank() && it != "null" }))
            }
            val active = ArrayList<Active>()
            val aa = j.optJSONArray("active")
            for (i in 0 until (aa?.length() ?: 0)) {
                val a = aa!!.getJSONObject(i)
                val id = a.optString("id")
                if (!Helpers.isSafeId(id) || !a.has("lat") || !a.has("lng")) continue
                active.add(Active(id, a.optString("status"), a.getDouble("lat"), a.getDouble("lng")))
            }
            Pending(calls, active)
        } catch (e: Exception) {
            Pending(emptyList(), emptyList())
        }
    }

    fun distanceLabel(km: Double) = String.format(java.util.Locale.ROOT, "%.1f", km)

    /** geo: URI the car hands to the navigation app. */
    fun navigateUri(lat: Double, lng: Double) = "geo:$lat,$lng?q=$lat,$lng"
}
