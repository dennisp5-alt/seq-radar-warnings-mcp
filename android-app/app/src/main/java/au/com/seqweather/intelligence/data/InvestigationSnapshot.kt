package au.com.seqweather.intelligence.data

import au.com.seqweather.intelligence.investigation.DeepProfileSnapshot
import au.com.seqweather.intelligence.investigation.FeedKind
import au.com.seqweather.intelligence.investigation.FeedSnapshot
import au.com.seqweather.intelligence.investigation.InvestigationInput
import au.com.seqweather.intelligence.investigation.PlaceRef
import au.com.seqweather.intelligence.investigation.SuppliedChart
import java.time.Instant

/**
 * Turns the app's cached feeds into the engine's immutable snapshot. It reads only what the app already holds in
 * memory, makes no request, and passes the reference time explicitly (the engine never reads a clock).
 * The place goes by name and id only; the app never passes coordinates to the engine.
 */
object InvestigationSnapshot {
    /** The app's own saved-copy rules (ForecastRules), in minutes, per feed. Feeds without a rule get none. */
    val STALE_AFTER_MINUTES: Map<FeedKind, Long> = mapOf(
        FeedKind.SEVERE to ForecastRules.SEVERE_SAVED_MAX_MS / 60_000,
        FeedKind.ATMOSPHERE to ForecastRules.ATMOS_SAVED_MAX_MS / 60_000,
        FeedKind.OUTLOOK to ForecastRules.OUTLOOK_SAVED_MAX_MS / 60_000,
        FeedKind.BOM_FORECAST to ForecastRules.BOM_SAVED_MAX_MS / 60_000,
        FeedKind.GLANCE to ForecastRules.GLANCE_SAVED_MAX_MS / 60_000,
    )

    private fun feedFor(kind: FeedKind, s: WeatherUiState): FeedData = when (kind) {
        FeedKind.WARNINGS -> s.warnings
        FeedKind.OBSERVATIONS -> s.observations
        FeedKind.SEVERE -> s.severe
        FeedKind.ATMOSPHERE -> s.atmosphere
        FeedKind.FORECAST -> s.forecast
        FeedKind.OUTLOOK -> s.outlook
        FeedKind.GLANCE -> s.glance
        FeedKind.BOM_FORECAST -> s.bom
        FeedKind.SEVERE_VERIFICATION -> s.severeVerification
        FeedKind.SKILL -> s.skill
        FeedKind.RADAR -> s.radar
        FeedKind.PREVIOUS_MODEL_EVIDENCE -> FeedData()
    }

    /** [previous]: earlier model evidence stored on this device (text and the time it was retrieved), when there is one. */
    /** [notes]: the person's own notes about Bureau charts they viewed (user-supplied evidence, never fetched). */
    /** [deep]: a deep profile the person explicitly requested on the Investigation screen (inv-9); null for every normal export. */
    fun from(state: WeatherUiState, appVersion: String, referenceTime: Instant, previous: Pair<String, Long>? = null,
             notes: List<SuppliedChart> = emptyList(), deep: DeepProfileSnapshot? = null): InvestigationInput {
        val stored = previous?.let { (text, at) -> FeedSnapshot(FeedKind.PREVIOUS_MODEL_EVIDENCE, text, Instant.ofEpochMilli(at), false, null, null,
            "stored on this device when a newer model run arrived") }
        val feeds = FeedKind.entries.filter { it != FeedKind.PREVIOUS_MODEL_EVIDENCE }.map { k ->
            val f = feedFor(k, state)
            val stale = STALE_AFTER_MINUTES[k]
            FeedSnapshot(k, f.payload?.toString(), f.receivedMs.takeIf { it > 0 }?.let { Instant.ofEpochMilli(it) }, f.isCached,
                f.error, stale, stale?.let { "the app shows a saved copy for at most $it minutes" })
        }
        val p = state.place
        return InvestigationInput(PlaceRef(p.id, p.label, p.region, p.isTown), appVersion, referenceTime, feeds + listOfNotNull(stored),
            observationOldMinutes = ForecastRules.OBSERVATION_OLD_MINUTES.toLong(), suppliedCharts = notes, deepProfile = deep)
    }
}
