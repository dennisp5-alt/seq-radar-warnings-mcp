package au.com.seqweather.intelligence.data

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

// Plain rules about which forecast is safe to show, kept free of Android so they can be unit tested.
object ForecastRules {
    val ZONE: ZoneId = ZoneId.of("Australia/Brisbane")
    /** The easy-read forecast covers 11 am to 8 pm. From 8 pm it moves on to tomorrow. */
    const val LAST_HOUR = 20
    /** Reopening the app after this long fetches fresh data. */
    const val STALE_AFTER_MS = 10 * 60_000L

    fun forecastDay(now: ZonedDateTime = ZonedDateTime.now(ZONE)): LocalDate =
        if (now.hour >= LAST_HOUR) now.toLocalDate().plusDays(1) else now.toLocalDate()

    fun isTomorrow(day: LocalDate, now: ZonedDateTime = ZonedDateTime.now(ZONE)): Boolean =
        day.isAfter(now.toLocalDate())

    /** A forecast is only ever shown for the day it was made for. */
    fun matchesDay(targetDay: String?, day: LocalDate): Boolean = targetDay == day.toString()

    /** If live models are down, a saved forecast for the same day can stand in. Never an older one. */
    fun keepSaved(liveStatus: String?, savedDay: String?, savedStatus: String?, day: LocalDate): Boolean =
        liveStatus == "unavailable" && matchesDay(savedDay, day) && savedStatus in setOf("ok", "partial")

    /** A failed outlook or BOM forecast keeps the last good one, shown as saved, rather than replacing it. */
    fun keepSavedFeed(liveStatus: String?, savedStatus: String?): Boolean =
        liveStatus == "unavailable" && savedStatus in setOf("ok", "partial")

    fun needsRefresh(lastRefreshMs: Long, nowMs: Long, refreshing: Boolean): Boolean =
        !refreshing && nowMs - lastRefreshMs > STALE_AFTER_MS
}
