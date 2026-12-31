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
 * inactive, past its stated expiry, final/cancelled, or a test or exercise message never notifies (checked on validity too,
 * so a payload without the active flag is still safe). An entry with no expiry (BOM RSS gives none;
 * validity "current_status_not_verified") still notifies: missing expiry is never a reason to suppress a warning.
 */
fun notifiable(w: WarningEntry, nowMs: Long): Boolean {
    if (w.regionalScreen != "possible_regional_match") return false
    if (w.title.isBlank()) return false
    if (w.active == false) return false
    val v = w.validity ?: ""
    if (v == "past_stated_expiry" || Regex("(?i)final|cancel|test|exercise|not_live").containsMatchIn(v)) return false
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

/**
 * One notice about warnings that were already current when the history could not be established (for example after an
 * update whose old history was unreadable or full). It never calls them new.
 */
data class ConsolidatedNotice(val entries: List<WarningEntry>) {
    fun title(placeLabel: String) = "Current official warnings · " + placeLabel
    fun body(): String {
        val issuers = entries.map { WarningIssuer.of(it.source, it.url) }.distinct().joinToString(" and ") { it.channelText }
        return "${entries.size} official warning(s) are current for your area (issued by $issuers). They may have been issued before this " +
            "app update, so they are not described as new:\n" + entries.take(5).joinToString("\n") { "• " + it.title } +
            (if (entries.size > 5) "\n• and ${entries.size - 5} more" else "") + "\n\nOpen the app or the official notices for details."
    }
}

/**
 * Notification history. seen: per-place keys (most recent last). initialisedPlaces: places whose first check has run.
 * legacySeen: keys from the released app's place-less history (treated as seen for every place). consolidatePlaces:
 * places whose next check must send one consolidated notice instead of individual "new" ones.
 */
data class NoticeState(val seen: List<String> = emptyList(), val initialisedPlaces: Set<String> = emptySet(),
                       val legacySeen: Set<String> = emptySet(), val consolidatePlaces: Set<String> = emptySet())

data class NoticePlan(val notify: List<Notice>, val consolidated: ConsolidatedNotice?, val state: NoticeState) {
    val seen get() = state.seen
    val initialisedPlaces get() = state.initialisedPlaces
}

/**
 * Migration from the released app's history (a place-less set of "title|issued" keys, at most 200, plus "initialised").
 * Its keys are the same warning identifiers, so they migrate exactly and keep suppressing warnings already seen.
 * When the old history cannot be read, or was full (its eviction was arbitrary, so a current warning may have been
 * dropped from it), the current place's next check sends one consolidated notice instead of calling anything new.
 * If the old app never checked, there is nothing to migrate: the first check records, as on a new installation.
 */
fun migrateLegacy(oldSeen: Set<String>?, oldInitialised: Boolean?, readable: Boolean, currentPlaceId: String, oldLimit: Int = 200): NoticeState = when {
    !readable -> NoticeState(legacySeen = oldSeen.orEmpty(), initialisedPlaces = setOf(currentPlaceId), consolidatePlaces = setOf(currentPlaceId))
    oldInitialised == true -> NoticeState(legacySeen = oldSeen.orEmpty(), initialisedPlaces = setOf(currentPlaceId),
        consolidatePlaces = if ((oldSeen?.size ?: 0) >= oldLimit) setOf(currentPlaceId) else emptySet())
    else -> NoticeState()
}

/**
 * What to notify and what to record. A place's first check (first installation, turning alerts on, changing place)
 * only records what is already current. Later, an entry not seen before for this place (nor in the legacy history)
 * notifies; one that re-uses a seen title with a new issue time is labelled an update. If the place is marked for a
 * consolidated notice, unseen current entries go into one notice that does not call them new.
 * History is bounded, but keys of entries that are still current are never evicted, so a still-current warning can
 * never notify again because of eviction. In-app warning lists never read this history.
 */
fun planNotices(placeId: String, entries: List<WarningEntry>, nowMs: Long, state: NoticeState, limit: Int = 300): NoticePlan {
    val current = entries.filter { notifiable(it, nowMs) }.distinctBy { noticeKey(placeId, it) }
    val keys = current.map { noticeKey(placeId, it) }
    val legacyKey = { w: WarningEntry -> w.title + "|" + (w.issued ?: "") }
    val unseen = current.filter { noticeKey(placeId, it) !in state.seen && legacyKey(it) !in state.legacySeen }
    val initialised = placeId in state.initialisedPlaces
    val consolidate = placeId in state.consolidatePlaces
    val notify = if (!initialised || consolidate) emptyList() else unseen.map { w ->
        Notice(w, WarningIssuer.of(w.source, w.url), state.seen.any { it.startsWith(titleKey(placeId, w)) } || state.legacySeen.any { it.startsWith(w.title + "|") })
    }
    val consolidated = if (initialised && consolidate && unseen.isNotEmpty()) ConsolidatedNotice(unseen) else null
    val older = state.seen.filter { it !in keys }
    val merged = older.takeLast(maxOf(0, limit - keys.size)) + keys
    return NoticePlan(notify, consolidated, state.copy(seen = merged, initialisedPlaces = state.initialisedPlaces + placeId,
        consolidatePlaces = state.consolidatePlaces - placeId))
}

/** Back-compatible form used by earlier tests. */
fun planNotices(placeId: String, entries: List<WarningEntry>, nowMs: Long, seen: List<String>, initialisedPlaces: Set<String>, limit: Int = 300): NoticePlan =
    planNotices(placeId, entries, nowMs, NoticeState(seen, initialisedPlaces), limit)

/** Whether a feed may be used for notification history at all: never a cached copy, a failed or an unread retrieval. */
fun usableForNotices(isCached: Boolean, status: String?, feedOk: Boolean?, hasWarningList: Boolean): Boolean =
    !isCached && hasWarningList && feedOk != false && status !in setOf("unavailable", "error", "unavailable_not_all_clear", "feed_error")

/** Storage for [NoticeState]. */
interface NoticeStore { fun load(): NoticeState; fun save(s: NoticeState) }

/** One check at a time per process, so two overlapping checks cannot both notify for the same warning. */
object NoticeChecks {
    private val lock = Any()
    fun run(store: NoticeStore, placeId: String, entries: List<WarningEntry>, nowMs: Long): NoticePlan = synchronized(lock) {
        val plan = planNotices(placeId, entries, nowMs, store.load())
        store.save(plan.state)
        plan
    }
}

/**
 * How the Warning centre labels an entry's lifecycle, from the Worker's own fields (active, validity, superseded_by,
 * ended_by_final_notice). Every entry stays listed; only live entries are labelled current. A missing state is said
 * to be missing, never treated as current or as over.
 */
enum class WarningLifecycle(val label: String, val live: Boolean) {
    TEST("Test or exercise message: not a live warning", false),
    FINAL("Final or cancellation notice", false),
    EXPIRED("Past its stated expiry", false),
    SUPERSEDED("Replaced by a newer issue", false),
    ENDED("Ended by a final notice", false),
    CURRENT("Current: status not independently verified", true),
    UNSTATED("Status not stated by the feed", true);

    companion object {
        fun of(active: Boolean?, validity: String?, supersededBy: String?, endedByFinal: Boolean): WarningLifecycle {
            val v = validity ?: ""
            return when {
                Regex("(?i)test|exercise|not_live").containsMatchIn(v) -> TEST
                Regex("(?i)final|cancel").containsMatchIn(v) -> FINAL
                v == "past_stated_expiry" -> EXPIRED
                !supersededBy.isNullOrBlank() -> SUPERSEDED
                endedByFinal -> ENDED
                active == false -> EXPIRED
                active == true -> CURRENT
                else -> UNSTATED
            }
        }
    }
}
