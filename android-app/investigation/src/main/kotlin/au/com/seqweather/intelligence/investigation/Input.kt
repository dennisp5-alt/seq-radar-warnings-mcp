package au.com.seqweather.intelligence.investigation

import java.time.Instant

/** The feeds the app already caches. The engine reads only these; it never fetches anything. */
enum class FeedKind(val id: String, val label: String) {
    WARNINGS("warnings", "Official warnings (BOM and Queensland Government)"),
    OBSERVATIONS("observations", "Station observations (BOM)"),
    SEVERE("severe", "Severe weather ingredients (app assessment)"),
    ATMOSPHERE("atmosphere", "Atmospheric parameters (models)"),
    FORECAST("forecast", "Today's model forecast (app)"),
    OUTLOOK("outlook", "7-day model outlook (app)"),
    GLANCE("glance", "At-a-glance summary (app)"),
    BOM_FORECAST("bom_forecast", "Official BOM forecast"),
    SEVERE_VERIFICATION("severe_verification", "Severe assessment verification (app)"),
    SKILL("skill", "Forecast skill history (app)"),
    RADAR("radar", "Radar frame index (RainViewer)"),
    /** A bounded copy of an earlier severe response's model evidence, stored on this device when a newer model run arrived. */
    PREVIOUS_MODEL_EVIDENCE("previous_model_evidence", "Previous model evidence (stored on this device)"),
}

enum class Profile(val id: String, val title: String) {
    STANDARD("standard", "Standard Investigation"),
    DEEP("deep", "Deep Investigation"),
    SEVERE("severe", "Severe Weather Investigation"),
}

/**
 * Two complementary views of the same report (AR3 decisions, 29 Dec 2026). FULL keeps every hourly table and all provenance.
 * COMPACT is derived from the FULL report by [Compact.view]: the same evidence and evidence hash, with the hourly tables and
 * long lists summarised (changes, peaks, model differences, limitations) and each summarised part named.
 */
enum class Detail(val id: String, val title: String) {
    FULL("full", "Full evidence"),
    COMPACT("compact", "Compact investigation"),
}

enum class Format(val id: String, val mime: String, val extension: String) {
    TEXT("text", "text/plain", "txt"),
    MARKDOWN("markdown", "text/markdown", "md"),
    JSON("json", "application/json", "json"),
}

/**
 * The selected place, by name and id only. No coordinates: the export never carries the user's location;
 * distances to model points are computed from the Worker's own place geography.
 */
data class PlaceRef(val id: String, val label: String, val region: String, val isTown: Boolean)

/**
 * One cached feed exactly as the app holds it. [payloadJson] is the Worker's JSON text (null when the app has none).
 * [staleAfterMinutes] is the app's own rule for how long a copy of this feed is used; null when the app has no rule.
 */
data class FeedSnapshot(
    val kind: FeedKind,
    val payloadJson: String?,
    val retrievedAt: Instant?,
    val savedCopy: Boolean,
    val error: String?,
    val staleAfterMinutes: Long?,
    /** The app's rule in words, e.g. "the app shows a saved copy for at most 180 minutes". */
    val staleRule: String?,
)

/**
 * An immutable snapshot of the app's cached evidence. [referenceTime] is passed in by the caller: the engine never
 * reads a clock, so every age and freshness label is computed from this value.
 */
data class InvestigationInput(
    val place: PlaceRef,
    val appVersion: String,
    val referenceTime: Instant,
    val feeds: List<FeedSnapshot>,
    /** The app's rule for when a station reading counts as old (minutes since the observation). */
    val observationOldMinutes: Long? = null,
    /** The user's notes about Bureau charts they viewed on the Bureau's site (user-supplied evidence; never fetched by the app). */
    val suppliedCharts: List<SuppliedChart> = emptyList(),
    /** A deep atmospheric profile the user explicitly requested (inv-9). Null for every normal export, which stays inv-8. */
    val deepProfile: DeepProfileSnapshot? = null,
) {
    fun feed(kind: FeedKind): FeedSnapshot? = feeds.firstOrNull { it.kind == kind }
}

/** A finished export: the exact text shown in the preview and written by copy, share or save. */
data class InvestigationExport(
    val profile: Profile,
    val format: Format,
    val content: String,
    val evidenceHash: String,
    val fileName: String,
    val complete: Boolean,
    val detail: Detail = Detail.FULL,
)
