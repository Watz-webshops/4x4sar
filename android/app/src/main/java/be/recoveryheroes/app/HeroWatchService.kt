package be.recoveryheroes.app

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import androidx.core.content.ContextCompat
import org.json.JSONObject

/**
 * Polls /api/hero/pending and shows each new call as a messaging-style notification, which Android Auto
 * reads aloud and lets the driver answer by voice ("ja" / "nee"). Polling is the stop-gap until FCM push exists.
 */
class HeroWatchService : Service() {
    private var thread: HandlerThread? = null
    private var handler: Handler? = null
    private val seen = HashSet<String>()
    private var running = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopSelf(); return START_NOT_STICKY }
        Notifications.ensureChannels(this)
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        startForeground(2, NotificationCompat.Builder(this, Notifications.CH_WATCH)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(getString(R.string.watch_title))
            .setContentText(getString(R.string.watch_text))
            .setContentIntent(open).setOngoing(true).build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        if (!running) {
            running = true
            val t = HandlerThread("rh-watch").also { it.start() }
            thread = t
            handler = Handler(t.looper).also { it.post(poll) }
        }
        return START_STICKY
    }

    private val poll = object : Runnable {
        override fun run() {
            if (!running) return
            try {
                val res = Http.request(this@HeroWatchService, "GET", "/api/hero/pending")
                if (res.code == 200) show(JSONObject(res.body))
                // 401/403: not logged in as a hero (yet); keep polling quietly, the user may log in later.
            } catch (e: Exception) { /* offline: try again */ }
            handler?.postDelayed(this, INTERVAL_MS)
        }
    }

    private fun show(json: JSONObject) {
        val calls = json.optJSONArray("calls") ?: return
        val current = HashSet<String>()
        for (i in 0 until calls.length()) {
            val c = calls.getJSONObject(i)
            val id = c.getString("incidentId")
            if (!Helpers.isSafeId(id)) continue
            current.add(id)
            if (!seen.add(id)) continue
            notifyCall(id, c.optDouble("distanceKm", 0.0), c.optString("vehicle", ""))
        }
        seen.retainAll(current) // a call that disappeared (taken by someone else) may reappear later with a new id
    }

    @Suppress("MissingPermission")
    private fun notifyCall(id: String, km: Double, vehicle: String) {
        val notifId = id.hashCode()
        val title = getString(R.string.call_title, km.toString())
        val body = if (vehicle.isNotBlank()) "$vehicle. ${getString(R.string.call_body)}" else getString(R.string.call_body)
        val sender = Person.Builder().setName(getString(R.string.app_name)).build()
        val style = NotificationCompat.MessagingStyle(sender)
            .setConversationTitle(title)
            .addMessage(body, System.currentTimeMillis(), sender)

        val replyIntent = Intent(this, ReplyReceiver::class.java).setAction(ReplyReceiver.ACTION_REPLY)
            .putExtra(ReplyReceiver.EXTRA_INCIDENT, id).putExtra(ReplyReceiver.EXTRA_NOTIF, notifId)
        val replyPi = PendingIntent.getBroadcast(this, notifId, replyIntent, PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val reply = NotificationCompat.Action.Builder(0, getString(R.string.reply_label), replyPi)
            .addRemoteInput(RemoteInput.Builder(ReplyReceiver.KEY_REPLY).setLabel(getString(R.string.reply_label)).build())
            .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY).setShowsUserInterface(false).build()

        val readIntent = Intent(this, ReplyReceiver::class.java).setAction(ReplyReceiver.ACTION_READ)
            .putExtra(ReplyReceiver.EXTRA_NOTIF, notifId)
        val readPi = PendingIntent.getBroadcast(this, notifId + 1, readIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val read = NotificationCompat.Action.Builder(0, getString(R.string.mark_read), readPi)
            .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ).setShowsUserInterface(false).build()

        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).putExtra("path", "/app/hero"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(this, Notifications.CH_CALLS)
            .setSmallIcon(R.drawable.ic_stat)
            .setStyle(style)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(open)
            .addAction(reply).addAction(read)
            .setAutoCancel(true)
            .build()
        try { NotificationManagerCompat.from(this).notify(notifId, n) } catch (e: SecurityException) { /* notification permission denied */ }
    }

    override fun onDestroy() {
        running = false
        handler?.removeCallbacksAndMessages(null)
        thread?.quitSafely()
        super.onDestroy()
    }

    companion object {
        const val ACTION_STOP = "be.recoveryheroes.app.STOP_WATCH"
        private const val INTERVAL_MS = 20_000L

        fun start(ctx: Context) = ContextCompat.startForegroundService(ctx, Intent(ctx, HeroWatchService::class.java))
        fun stop(ctx: Context) { ctx.stopService(Intent(ctx, HeroWatchService::class.java)) }
    }
}
