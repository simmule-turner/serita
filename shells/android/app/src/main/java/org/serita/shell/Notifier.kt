package org.serita.shell

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONObject

/** Reminders: one exact alarm per id. The list is kept in preferences so the alarms come back after the phone restarts. */
class Notifier(private val context: Context) {
    private val prefs = context.getSharedPreferences("serita-reminders", Context.MODE_PRIVATE)
    private val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    /** Null when reminders work, otherwise why not (shown in the app's capabilities). */
    fun problem(): String? {
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
            return "notifications are turned off for this app in the phone's settings"
        if (Build.VERSION.SDK_INT >= 31 && !alarms.canScheduleExactAlarms())
            return "turn on Alarms & reminders for this app in the phone's settings"
        return null
    }

    private fun intentFor(id: String, title: String, body: String?, alarm: Boolean = false): PendingIntent =
        PendingIntent.getBroadcast(
            context, id.hashCode(),
            Intent(context, AlarmReceiver::class.java).setAction("org.serita.REMINDER:$id").putExtra("id", id).putExtra("title", title).putExtra("body", body).putExtra("alarm", alarm),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    fun schedule(id: String, at: Long, title: String, body: String?, alarm: Boolean = false) {
        problem()?.let { throw BridgeError("unavailable", it, "notify") }
        alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intentFor(id, title, body, alarm))
        val all = JSONObject(prefs.getString("all", "{}") ?: "{}")
        all.put(id, JSONObject().put("at", at).put("title", title).put("body", body ?: JSONObject.NULL).put("alarm", alarm))
        prefs.edit().putString("all", all.toString()).apply()
    }

    fun cancel(id: String) {
        alarms.cancel(intentFor(id, "", null))
        forget(id)
    }

    fun forget(id: String) {
        val all = JSONObject(prefs.getString("all", "{}") ?: "{}")
        all.remove(id)
        prefs.edit().putString("all", all.toString()).apply()
    }

    /** After a restart: sets the alarms again; those already past are dropped, not shown late. */
    fun restore() {
        val all = JSONObject(prefs.getString("all", "{}") ?: "{}")
        val now = System.currentTimeMillis()
        for (id in all.keys().asSequence().toList()) {
            val r = all.getJSONObject(id)
            if (r.getLong("at") <= now || problem() != null) { forget(id); continue }
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, r.getLong("at"), intentFor(id, r.getString("title"), if (r.isNull("body")) null else r.getString("body"), r.optBoolean("alarm")))
        }
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val alarm = intent.getBooleanExtra("alarm", false)
        val channel = if (alarm) "timer" else "reminders"
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel("reminders", "Reminders", NotificationManager.IMPORTANCE_HIGH))
            // The timer sounds like an alarm (it plays even when the notification volume is low) and vibrates.
            manager.createNotificationChannel(NotificationChannel("timer", "Timer", NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_ALARM), android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_ALARM).setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                enableVibration(true)
            })
        }
        val open = PendingIntent.getActivity(context, 0, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(context, channel)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(intent.getStringExtra("title"))
            .setContentText(intent.getStringExtra("body"))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        manager.notify(intent.getStringExtra("id").hashCode(), n)
        Notifier(context).forget(intent.getStringExtra("id") ?: return)
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) Notifier(context).restore()
    }
}
