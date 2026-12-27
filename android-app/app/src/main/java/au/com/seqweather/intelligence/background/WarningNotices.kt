package au.com.seqweather.intelligence.background

import java.time.Instant
import java.time.OffsetDateTime

/** Who issued a warning, from the entry's own source address. Never assumed from the feed as a whole. */
enum class WarningIssuer(val title: String, val channelText: String) {
    BOM("BOM warning", "Bureau of Meteorology"),
    QLD("Queensland Government alert", "Queensland Government"),
    UNKNOWN("Official warning", "issuer not identified");

    companion object {
        fun of(source: String?, url: String?): WarningIssuer {
            val t = "${source ?: ""} ${url ?: ""}".lowercase()
            return when {
                "bom.gov.au" in t -> BOM
                "publiccontent-gis-psba-qld-gov-au" in t || "qld.gov.au" in t -> QLD
                else -> UNKNOWN
            }
        }
    }
}

/** One warning-feed entry, as the Worker supplies it (only the fields notifications need). */
data class WarningEntry(
    val title: String,
    val issued: String?,
    val source: String?,
    val url: String?,
    val regionalScreen: String?,
    val active: Boolean?,
    val validity: String?,
    val expires: String?,
)

/**
 * Whether an entry may raise a notification: matched to the area, and not known to be over. An entry the Worker marks
 * inactive, past its stated expiry, or final/cancelled never notifies. An entry with no expiry (BOM RSS gives none;
 * validity "current_status_not_verified") still notifies: missing expiry is never a reason to suppress a warning.
 */
fun notifiable(w: WarningEntry, nowMs: Long): Boolean {
    if (w.regionalScreen != "possible_regional_match") return false
    if (w.title.isBlank()) return false
    if (w.active == false) return false
    val v = w.validity ?: ""
    if (v == "past_stated_expiry" || Regex("(?i)final|cancel").containsMatchIn(v)) return false
    val exp = w.expires?.let { e -> runCatching { OffsetDateTime.parse(e).toInstant() }.getOrNull() ?: runCatching { Instant.parse(e) }.getOrNull() }
    if (exp != null && exp.toEpochMilli() < nowMs) return false
    return true
}

/** History key: scoped to the place, so changing place never makes that place's existing entries look new. */
fun noticeKey(placeId: String, w: WarningEntry) = placeId + "|" + w.title + "|" + (w.issued ?: "")
private fun titleKey(placeId: String, w: WarningEntry) = placeId + "|" + w.title + "|"

data class Notice(val entry: WarningEntry, val issuer: WarningIssuer, val revision: Boolean) {
    fun title(placeLabel: String) = issuer.title + (if (revision) " updated" else "") + " · " + placeLabel
    fun body() = entry.title + "\n\nIssued by: " + issuer.channelText + ". Matched to your area by the warning's area or keywords. " +
        "Open the official notice for details, exact areas and current status."
}

data class NoticePlan(val notify: List<Notice>, val seen: List<String>, val initialisedPlaces: Set<String>)

/**
 * What to notify and what to record. A place's first check (first installation, turning alerts on, changing place,
 * or the first run after this history format) only records what is already current. Later, an entry not seen before
 * for this place notifies; one that re-uses a seen title with a new issue time is labelled an update.
 * History is bounded (oldest dropped first). In-app warning lists never read this history.
 */
fun planNotices(placeId: String, entries: List<WarningEntry>, nowMs: Long, seen: List<String>, initialisedPlaces: Set<String>, limit: Int = 300): NoticePlan {
    val current = entries.filter { notifiable(it, nowMs) }.distinctBy { noticeKey(placeId, it) }
    val keys = current.map { noticeKey(placeId, it) }
    val notify = if (placeId !in initialisedPlaces) emptyList() else current.filter { noticeKey(placeId, it) !in seen }.map { w ->
        Notice(w, WarningIssuer.of(w.source, w.url), seen.any { it.startsWith(titleKey(placeId, w)) })
    }
    val merged = (seen.filter { it !in keys } + keys).takeLast(limit)
    return NoticePlan(notify, merged, initialisedPlaces + placeId)
}
