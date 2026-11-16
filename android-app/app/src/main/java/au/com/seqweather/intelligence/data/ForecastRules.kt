package au.com.seqweather.intelligence.data

import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

// Plain rules about which forecast is safe to show, kept free of Android so they can be unit tested.
object ForecastRules {
    val ZONE: ZoneId = ZoneId.of("Australia/Brisbane")

    /** Brisbane clock used by the app; tests replace it to render a fixed moment. */
    @Volatile var clock: () -> ZonedDateTime = { ZonedDateTime.now(ZONE) }
    fun nowAest(): ZonedDateTime = clock()
    /** The easy-read forecast covers 11 am to 8 pm. From 8 pm it moves on to tomorrow. */
    const val LAST_HOUR = 20
    /** Reopening the app after this long fetches fresh data. */
    const val STALE_AFTER_MS = 10 * 60_000L

    fun forecastDay(now: ZonedDateTime = nowAest()): LocalDate =
        if (now.hour >= LAST_HOUR) now.toLocalDate().plusDays(1) else now.toLocalDate()

    fun isTomorrow(day: LocalDate, now: ZonedDateTime = nowAest()): Boolean =
        day.isAfter(now.toLocalDate())

    /** A forecast is only ever shown for the day it was made for. */
    fun matchesDay(targetDay: String?, day: LocalDate): Boolean = targetDay == day.toString()

    /** If live models are down, a saved forecast for the same day can stand in. Never an older one. */
    fun keepSaved(liveStatus: String?, savedDay: String?, savedStatus: String?, day: LocalDate): Boolean =
        liveStatus == "unavailable" && matchesDay(savedDay, day) && savedStatus in setOf("ok", "partial")

    /** A failed outlook or BOM forecast keeps the last good one, shown as saved, rather than replacing it. */
    fun keepSavedFeed(liveStatus: String?, savedStatus: String?): Boolean =
        liveStatus == "unavailable" && savedStatus in setOf("ok", "partial")

    /** A saved BOM forecast is only offered for a day after it was fetched. */
    const val BOM_SAVED_MAX_MS = 24 * 3_600_000L
    /** BOM issues twice a day; a forecast issued over 30 hours ago means BOM's feed has stalled. */
    const val BOM_ISSUE_MAX_MS = 30 * 3_600_000L
    /** Model outlooks move with every run, so a saved one lasts 12 hours. */
    const val OUTLOOK_SAVED_MAX_MS = 12 * 3_600_000L

    /** The severe assessment looks 48 hours ahead from the time it was made, so a saved one lasts 3 hours. */
    const val SEVERE_SAVED_MAX_MS = 3 * 3_600_000L

    /** Extra atmospheric fields cover the next 48 hours from the time they were fetched; a saved copy lasts 3 hours. */
    const val ATMOS_SAVED_MAX_MS = 3 * 3_600_000L

    /** A live assessment without model data keeps a recent good one, shown as saved. */
    fun keepSavedSevere(liveStatus: String?, savedStatus: String?): Boolean =
        liveStatus in setOf("unavailable", "insufficient_environmental_data") && savedStatus in setOf("ok", "partial")

    /** Tomorrow on the Now screen is always the next calendar date in Brisbane. */
    fun glanceFocusDay(now: ZonedDateTime = nowAest()): LocalDate = now.toLocalDate().plusDays(1)

    /** A glance is shown only if its "today" is today's Brisbane date. */
    fun glanceUsable(status: String?, todayAest: String?, now: ZonedDateTime = nowAest()): Boolean =
        status in setOf("ok", "partial", "unavailable") && todayAest == now.toLocalDate().toString()

    /** The glance describes the next few hours, so a saved copy lasts 2 hours. */
    const val GLANCE_SAVED_MAX_MS = 2 * 3_600_000L

    /** Observations older than this are shown as old, not current. */
    const val OBSERVATION_OLD_MINUTES = 90

    fun observationAgeLabel(status: String?, ageMinutes: Int?): String = when {
        status == null || ageMinutes == null || ageMinutes < 0 -> "No current observation"
        ageMinutes > OBSERVATION_OLD_MINUTES -> "Old reading · $ageMinutes min ago"
        else -> "$ageMinutes min ago"
    }

    fun bomIssueFresh(issuedMs: Long?, nowMs: Long): Boolean = issuedMs == null || nowMs - issuedMs <= BOM_ISSUE_MAX_MS

    /** Whether a saved copy may still be shown. Forecasts are already limited to their own day. */
    fun savedStillUsable(key: String, receivedMs: Long, nowMs: Long, bomIssuedMs: Long? = null): Boolean = when {
        key.startsWith("bom_") -> nowMs - receivedMs <= BOM_SAVED_MAX_MS && bomIssueFresh(bomIssuedMs, nowMs)
        key.startsWith("outlook_") -> nowMs - receivedMs <= OUTLOOK_SAVED_MAX_MS
        key.startsWith("severe_") -> nowMs - receivedMs <= SEVERE_SAVED_MAX_MS
        key.startsWith("glance_") -> nowMs - receivedMs <= GLANCE_SAVED_MAX_MS
        key.startsWith("atmos_") -> nowMs - receivedMs <= ATMOS_SAVED_MAX_MS
        else -> true
    }

    fun needsRefresh(lastRefreshMs: Long, nowMs: Long, refreshing: Boolean): Boolean =
        !refreshing && nowMs - lastRefreshMs > STALE_AFTER_MS
}
