package be.recoveryheroes.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context

object Notifications {
    const val CH_TRACKING = "tracking"
    const val CH_WATCH = "watch"
    const val CH_CALLS = "calls"

    fun ensureChannels(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_TRACKING, ctx.getString(R.string.notif_channel_tracking), NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel(CH_WATCH, ctx.getString(R.string.notif_channel_watch), NotificationManager.IMPORTANCE_MIN))
        nm.createNotificationChannel(NotificationChannel(CH_CALLS, ctx.getString(R.string.notif_channel_calls), NotificationManager.IMPORTANCE_HIGH))
    }
}
