package be.recoveryheroes.app

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.RemoteInput

/** Handles the voice/text reply from the notification (also when shown in the car) and "mark as read". */
class ReplyReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val nm = context.getSystemService(NotificationManager::class.java)
        val notifId = intent.getIntExtra(EXTRA_NOTIF, 0)
        if (intent.action == ACTION_READ) { nm.cancel(notifId); return }
        val id = intent.getStringExtra(EXTRA_INCIDENT) ?: return
        if (!Helpers.isSafeId(id)) return
        val text = RemoteInput.getResultsFromIntent(intent)?.getCharSequence(KEY_REPLY)?.toString()
        val action = Helpers.parseReply(text)
        if (action == Helpers.Reply.UNKNOWN) return // keep the notification so the driver can answer again
        val pending = goAsync()
        Thread {
            try {
                val body = """{"incidentId":"$id","action":"${if (action == Helpers.Reply.ACCEPT) "accept" else "decline"}","eta":30}"""
                val res = Http.request(context, "POST", "/api/hero/respond", body)
                val msg = when {
                    res.code == 200 && action == Helpers.Reply.ACCEPT && res.body.contains("ACCEPTED") -> R.string.accepted
                    res.code == 200 && action == Helpers.Reply.DECLINE -> R.string.declined
                    res.code == 200 && res.body.contains("TAKEN") -> R.string.taken
                    else -> R.string.response_failed
                }
                // Replace the call by a short confirmation (required so the car stops showing "sending...").
                val done = NotificationCompat.Builder(context, Notifications.CH_CALLS)
                    .setSmallIcon(R.drawable.ic_stat)
                    .setContentText(context.getString(msg))
                    .setTimeoutAfter(10_000).build()
                nm.notify(notifId, done)
            } catch (e: Exception) {
                // Leave the original notification in place.
            } finally {
                pending.finish()
            }
        }.start()
    }

    companion object {
        const val ACTION_REPLY = "be.recoveryheroes.app.REPLY"
        const val ACTION_READ = "be.recoveryheroes.app.READ"
        const val EXTRA_INCIDENT = "incidentId"
        const val EXTRA_NOTIF = "notifId"
        const val KEY_REPLY = "reply"
    }
}
