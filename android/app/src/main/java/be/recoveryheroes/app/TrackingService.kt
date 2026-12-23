package be.recoveryheroes.app

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.HandlerThread
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * Foreground service that keeps posting the user's position to /api/incident/{id}/track,
 * also with the screen off or while a car head unit shows another app.
 * Stops itself when the server says the call is over (HTTP 401/403).
 */
class TrackingService : Service() {
    private var thread: HandlerThread? = null
    private var manager: LocationManager? = null
    private var listener: LocationListener? = null
    private var incidentId: String? = null
    private var lastPost = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopSelf(); return START_NOT_STICKY }
        val id = intent?.getStringExtra(EXTRA_INCIDENT)
        if (id == null || !Helpers.isSafeId(id)) { stopSelf(); return START_NOT_STICKY }
        incidentId = id
        Notifications.ensureChannels(this)
        startForeground(1, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        startUpdates()
        return START_REDELIVER_INTENT
    }

    private fun notification(): Notification {
        val stop = PendingIntent.getService(this, 0, Intent(this, TrackingService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, Notifications.CH_TRACKING)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(getString(R.string.tracking_title))
            .setContentText(getString(R.string.tracking_text))
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(0, getString(R.string.stop), stop)
            .build()
    }

    @Suppress("MissingPermission")
    private fun startUpdates() {
        if (listener != null) return
        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val t = HandlerThread("rh-location").also { it.start() }
        val l = LocationListener { loc -> onLocation(loc) }
        try {
            val provider = if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) LocationManager.GPS_PROVIDER else LocationManager.NETWORK_PROVIDER
            lm.requestLocationUpdates(provider, 10_000L, 10f, l, t.looper)
            // Show something right away instead of waiting for the first fix.
            lm.getLastKnownLocation(provider)?.let { onLocation(it) }
        } catch (e: SecurityException) {
            stopSelf(); return
        }
        manager = lm; thread = t; listener = l
    }

    private fun onLocation(loc: Location) {
        val id = incidentId ?: return
        val now = System.currentTimeMillis()
        if (now - lastPost < 8_000) return
        lastPost = now
        val url = Helpers.trackUrl(Http.baseUrl(this), id) ?: return
        val path = url.removePrefix(Http.baseUrl(this))
        try {
            val body = Helpers.postBody(
                loc.latitude, loc.longitude,
                if (loc.hasAccuracy()) loc.accuracy else null,
                if (loc.hasSpeed()) loc.speed * 3.6f else null,
                if (loc.hasBearing()) loc.bearing else null,
            )
            val res = Http.request(this, "POST", path, body)
            if (res.code == 401 || res.code == 403) stopSelf() // call ended or no access any more
        } catch (e: Exception) {
            // Network hiccup: keep going, the next fix retries.
        }
    }

    override fun onDestroy() {
        listener?.let { manager?.removeUpdates(it) }
        thread?.quitSafely()
        listener = null
        super.onDestroy()
    }

    companion object {
        const val EXTRA_INCIDENT = "incidentId"
        const val ACTION_STOP = "be.recoveryheroes.app.STOP_TRACKING"

        fun start(ctx: Context, incidentId: String) {
            ContextCompat.startForegroundService(ctx, Intent(ctx, TrackingService::class.java).putExtra(EXTRA_INCIDENT, incidentId))
        }

        fun stop(ctx: Context) {
            ctx.stopService(Intent(ctx, TrackingService::class.java))
        }
    }
}
