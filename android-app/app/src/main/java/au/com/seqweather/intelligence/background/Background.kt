package au.com.seqweather.intelligence.background

import au.com.seqweather.intelligence.BuildConfig
import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.widget.RemoteViews
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import au.com.seqweather.intelligence.MainActivity
import au.com.seqweather.intelligence.R
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.data.WeatherRepository
import au.com.seqweather.intelligence.ui.parseBom
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import java.time.ZonedDateTime
import java.util.concurrent.TimeUnit

/** The user's background choices, and the WorkManager schedule that follows them. */
object BackgroundSettings {
    private const val WORK = "seq_background_refresh"
    private const val NOW = "seq_refresh_now"
    private fun prefs(c: Context) = c.getSharedPreferences("seq_background", Context.MODE_PRIVATE)

    // DWIE Preview: background refresh starts Off (no extra Worker requests beside the installed SEQ Weather app) and
    // warning alerts start off, as in SEQ Weather, so the two apps never both notify unless alerts are switched on here.
    fun interval(c: Context) = RefreshInterval.fromName(prefs(c).getString("interval", null),
        if (BuildConfig.PREVIEW) RefreshInterval.OFF else RefreshInterval.HALF_HOUR)
    fun wifiOnly(c: Context) = prefs(c).getBoolean("wifi_only", false)
    fun warningAlerts(c: Context) = prefs(c).getBoolean("warning_alerts", false)

    fun setInterval(c: Context, v: RefreshInterval) { prefs(c).edit().putString("interval", v.name).apply(); apply(c) }
    fun setWifiOnly(c: Context, v: Boolean) { prefs(c).edit().putBoolean("wifi_only", v).apply(); apply(c) }
    fun setWarningAlerts(c: Context, v: Boolean) { prefs(c).edit().putBoolean("warning_alerts", v).apply() }

    private fun constraints(c: Context) = Constraints.Builder()
        .setRequiredNetworkType(if (wifiOnly(c)) NetworkType.UNMETERED else NetworkType.CONNECTED).build()

    /** Safe to call often: an unchanged schedule is kept, a changed one replaced. */
    fun apply(c: Context) {
        val work = WorkManager.getInstance(c)
        val every = interval(c)
        if (every == RefreshInterval.OFF) { work.cancelUniqueWork(WORK); return }
        work.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.UPDATE,
            PeriodicWorkRequestBuilder<RefreshWorker>(every.minutes, TimeUnit.MINUTES)
                .setConstraints(constraints(c)).build())
    }

    /** One refresh as soon as the network allows, for a widget that was just added. */
    fun refreshNow(c: Context) {
        WorkManager.getInstance(c).enqueueUniqueWork(NOW, ExistingWorkPolicy.KEEP,
            OneTimeWorkRequestBuilder<RefreshWorker>().setConstraints(constraints(c)).build())
    }
}

/** Fetches what the widgets and warning alerts need, into the app's own cache. */
class RefreshWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val repository = WeatherRepository(applicationContext)
        val place = repository.selectedPlace()
        val warnings = coroutineScope {
            val obs = async { repository.observations(place) }
            val bom = async { repository.bom(place) }
            val warnings = async { repository.warnings(place) }
            obs.await(); bom.await()
            warnings.await()
        }
        repository.markRefreshed()
        Widgets.updateAll(applicationContext)
        WarningAlerts.check(applicationContext, warnings, place, notify = true)
        // A failed fetch is not retried early; the next scheduled run will try again.
        return Result.success()
    }
}

abstract class WeatherWidget(private val medium: Boolean) : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        Widgets.render(context, manager, ids, medium)
        // A widget just placed, or one showing old data, asks for one fresh fetch.
        val last = WeatherRepository(context).lastRefreshedMs()
        if (System.currentTimeMillis() - last > 30 * 60_000L) BackgroundSettings.refreshNow(context)
    }
}
class SmallWeatherWidget : WeatherWidget(medium = false)
class MediumWeatherWidget : WeatherWidget(medium = true)

object Widgets {
    private const val TEXT = 0xFFEAF2FA.toInt()
    private const val MUTED = 0xFF8EA3B8.toInt()
    private const val AMBER = 0xFFFFB547.toInt()
    private const val RED = 0xFFFF6B6B.toInt()

    fun updateAll(c: Context) {
        val manager = AppWidgetManager.getInstance(c) ?: return
        for ((cls, medium) in listOf(SmallWeatherWidget::class.java to false, MediumWeatherWidget::class.java to true)) {
            val ids = manager.getAppWidgetIds(ComponentName(c, cls))
            if (ids.isNotEmpty()) render(c, manager, ids, medium)
        }
    }

    fun content(c: Context): WidgetContent {
        val repository = WeatherRepository(c)
        val place = repository.selectedPlace()
        val state = repository.cachedState(place)
        val latest = state.observations.payload?.optJSONObject("latest")
        val observedMs = runCatching {
            java.time.Instant.parse(state.observations.payload?.optString("observed_utc")).toEpochMilli()
        }.getOrNull()
        val warnings = state.warnings.payload
        val warningsKnown = warnings != null && warningsCurrent(warnings.optString("status"),
            if (warnings.has("feed_ok") && !warnings.isNull("feed_ok")) warnings.optBoolean("feed_ok") else null,
            state.warnings.receivedMs, System.currentTimeMillis())
        val matches = WarningAlerts.matched(state.warnings, place.id).size
        val now = ZonedDateTime.now(ForecastRules.ZONE)
        val day = ForecastRules.forecastDay(now)
        val bom = parseBom(state.bom).firstOrNull { it.date == day }
        fun number(key: String) = latest?.optDouble(key, Double.NaN)?.takeIf { it.isFinite() }
        return widgetContent(WidgetInputs(
            nowMs = System.currentTimeMillis(), placeLabel = place.label,
            tempC = number("temperature_c"), rainMm = number("rain_since_9am_mm"), observedMs = observedMs,
            warningsKnown = warningsKnown, warningMatches = matches,
            forecastDayLabel = if (ForecastRules.isTomorrow(day, now)) "Tomorrow" else "Today",
            bomPrecis = bom?.precis, bomChance = bom?.chance, bomMax = bom?.max, bomMin = bom?.min,
            updatedMs = repository.lastRefreshedMs()))
    }

    fun render(c: Context, manager: AppWidgetManager, ids: IntArray, medium: Boolean) {
        val w = content(c)
        val open = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        for (id in ids) {
            val v = RemoteViews(c.packageName, if (medium) R.layout.widget_medium else R.layout.widget_small)
            v.setTextViewText(R.id.widget_temp, w.temp)
            v.setTextColor(R.id.widget_temp, if (w.stale) MUTED else TEXT)
            v.setTextViewText(R.id.widget_rain, w.rain)
            v.setTextViewText(R.id.widget_warnings, w.warnings)
            v.setTextColor(R.id.widget_warnings, if (w.warningAlert) RED else if (w.warnings.startsWith("Warnings unknown")) AMBER else MUTED)
            v.setTextViewText(R.id.widget_footer, w.footer)
            if (medium) {
                v.setTextViewText(R.id.widget_forecast, w.forecast)
                v.setTextViewText(R.id.widget_forecast_detail, w.forecastDetail)
            }
            v.setOnClickPendingIntent(R.id.widget_root, open)
            manager.updateAppWidget(id, v)
        }
    }
}

object WarningAlerts {
    private const val CHANNEL = "area_warnings"
    private fun prefs(c: Context) = c.getSharedPreferences("seq_warning_alerts", Context.MODE_PRIVATE)

    /** Feed entries, with the fields notifications and the widget need. */
    fun entries(feed: FeedData): List<WarningEntry> {
        val list = feed.payload?.optJSONArray("warnings") ?: return emptyList()
        return (0 until list.length()).mapNotNull { i ->
            val w = list.optJSONObject(i) ?: return@mapNotNull null
            fun str(k: String) = w.optString(k).takeIf { it.isNotBlank() && it != "null" }
            WarningEntry(w.optString("title"), str("issued"), str("source"), str("url"), str("regional_screen"),
                if (w.has("active") && !w.isNull("active")) w.optBoolean("active") else null, str("validity"), str("expires"))
        }
    }

    /** (key, title) for each entry matched to the area that is not known to be over (expired, cancelled or final). */
    fun matched(feed: FeedData, placeId: String, nowMs: Long = System.currentTimeMillis()): List<Pair<String, String>> =
        entries(feed).filter { notifiable(it, nowMs) }.map { noticeKey(placeId, it) to it.title }

    /** Records what has been seen for this place, and with [notify] posts anything new. The app's own refreshes only record. */
    /** History in SharedPreferences (format 2), migrating the released app's history once. Writes are synchronous. */
    private class PrefsStore(private val p: android.content.SharedPreferences, private val currentPlaceId: String) : NoticeStore {
        override fun load(): NoticeState {
            if (!p.getBoolean("migrated_v2", false)) {
                val oldInit = runCatching { if (p.contains("initialised")) p.getBoolean("initialised", false) else null }
                val oldSeen = runCatching { p.getStringSet("seen", null)?.toSet() }
                val readable = oldInit.isSuccess && oldSeen.isSuccess && !(p.contains("seen") && oldInit.getOrNull() == null)
                val migrated = migrateLegacy(oldSeen.getOrNull(), oldInit.getOrNull(), readable, currentPlaceId)
                save(migrated)
                p.edit().putBoolean("migrated_v2", true).remove("seen").remove("initialised").commit()
                return migrated
            }
            return NoticeState(
                seen = p.getString("seen_v2", null)?.split('\n')?.filter { it.isNotEmpty() } ?: emptyList(),
                initialisedPlaces = p.getStringSet("initialised_places", emptySet())?.toSet() ?: emptySet(),
                legacySeen = p.getStringSet("legacy_seen", emptySet())?.toSet() ?: emptySet(),
                consolidatePlaces = p.getStringSet("consolidate_places", emptySet())?.toSet() ?: emptySet())
        }
        override fun save(s: NoticeState) {
            p.edit().putString("seen_v2", s.seen.joinToString("\n")).putStringSet("initialised_places", s.initialisedPlaces)
                .putStringSet("legacy_seen", s.legacySeen).putStringSet("consolidate_places", s.consolidatePlaces).commit()
        }
    }

    /** Records what has been seen for this place, and with [notify] posts anything new. The app's own refreshes only record. */
    fun check(c: Context, feed: FeedData, place: WeatherPlace, notify: Boolean) {
        val payload = feed.payload ?: return
        // A saved copy, a failed or an unread retrieval never changes the history and never notifies.
        if (!usableForNotices(feed.isCached, feed.status, if (payload.has("feed_ok")) payload.optBoolean("feed_ok") else null,
                payload.optJSONArray("warnings") != null)) return
        val plan = NoticeChecks.run(PrefsStore(prefs(c), place.id), place.id, entries(feed), System.currentTimeMillis())
        if (!notify || (plan.notify.isEmpty() && plan.consolidated == null) || !BackgroundSettings.warningAlerts(c) || !allowed(c)) return
        val manager = c.getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannel(NotificationChannel(CHANNEL, if (BuildConfig.PREVIEW) "Area warnings (DWIE Preview test app)" else "Area warnings",
            NotificationManager.IMPORTANCE_HIGH).apply { description = "Official warnings (BOM and Queensland Government) matched to your chosen area" })
        val open = PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        fun post(id: Int, title: String, text: String, body: String) = manager.notify(id, android.app.Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_monochrome).setColor(Color.parseColor("#FFB547"))
            .setContentTitle(if (BuildConfig.PREVIEW) "DWIE Preview: $title" else title).setContentText(text).setStyle(android.app.Notification.BigTextStyle().bigText(body))
            .setContentIntent(open).setAutoCancel(true).build())
        plan.consolidated?.let { cn -> post(("consolidated|" + place.id).hashCode(), cn.title(place.label), "${cn.entries.size} current official warning(s)", cn.body()) }
        plan.notify.forEach { n -> post(noticeKey(place.id, n.entry).hashCode(), n.title(place.label), n.entry.title, n.body()) }
    }

    fun allowed(c: Context) = Build.VERSION.SDK_INT < 33 ||
        c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
}
