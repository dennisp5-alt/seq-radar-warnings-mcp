package au.com.seqweather.intelligence.investigation

import java.io.File
import java.time.Instant

/** Loads frozen captures into snapshots with fixed reference times, the way the app would supply them. */
object Fixtures {
    val ROOT: File = listOf(File("src/test/resources/captures"), File("investigation/src/test/resources/captures"),
        File("android-app/investigation/src/test/resources/captures")).first { it.isDirectory }

    /** The app's own rules (ForecastRules), copied as plain numbers the way the app adapter passes them. */
    val STALE = mapOf(FeedKind.SEVERE to 180L, FeedKind.ATMOSPHERE to 180L, FeedKind.OUTLOOK to 720L, FeedKind.BOM_FORECAST to 1440L, FeedKind.GLANCE to 120L)

    fun text(folder: String, name: String): String? = File(ROOT, "$folder/$name.json").takeIf { it.isFile }?.readText()

    fun snapshot(folder: String, placeId: String, label: String, region: String, retrieved: Instant, reference: Instant,
                 drop: Set<FeedKind> = emptySet(), saved: Set<FeedKind> = emptySet(), override: Map<FeedKind, String?> = emptyMap()): InvestigationInput {
        val feeds = FeedKind.entries.mapNotNull { k ->
            if (k in drop) return@mapNotNull null
            val payload = if (k in override) override[k] else text(folder, k.id)
            if (payload == null && k !in override) return@mapNotNull null
            FeedSnapshot(k, payload, retrieved, k in saved, if (k in saved) "Live source unavailable; showing the last good copy" else null,
                STALE[k], STALE[k]?.let { "the app shows a saved copy for at most $it minutes" })
        }
        return InvestigationInput(PlaceRef(placeId, label, region, false), "0.9.4-test", reference, feeds, observationOldMinutes = 90)
    }

    val T_RETRIEVED: Instant = Instant.parse("2026-12-27T04:02:00Z")
    val T_REF: Instant = Instant.parse("2026-12-27T04:10:00Z")

    fun toowoomba(reference: Instant = T_REF, drop: Set<FeedKind> = emptySet(), saved: Set<FeedKind> = emptySet(), override: Map<FeedKind, String?> = emptyMap()) =
        snapshot("2026-12-27-toowoomba", "toowoomba", "Toowoomba", "Darling Downs", T_RETRIEVED, reference, drop, saved, override)

    fun mooloolah(reference: Instant = T_REF) =
        snapshot("2026-12-27-mooloolah", "mooloolah", "Mooloolah Valley", "Sunshine Coast hinterland", T_RETRIEVED, reference)

    /** Complete PR #61 capture (27 Dec 2026 09:19Z): all eight feeds from the PR #61 Worker run locally on a CI runner. */
    val T_PR61_RETRIEVED: Instant = Instant.parse("2026-12-27T09:20:00Z")
    val T_PR61_REF: Instant = Instant.parse("2026-12-27T09:25:00Z")
    fun pr61Full(area: String = "toowoomba", override: Map<FeedKind, String?> = emptyMap()) = when (area) {
        "toowoomba" -> snapshot("2026-12-27-pr61-full-toowoomba", "toowoomba", "Toowoomba", "Darling Downs", T_PR61_RETRIEVED, T_PR61_REF, override = override)
        else -> snapshot("2026-12-27-pr61-full-mooloolah", "mooloolah", "Mooloolah Valley", "Sunshine Coast hinterland", T_PR61_RETRIEVED, T_PR61_REF, override = override)
    }

    /** Stage D Worker (local_series) capture, 27 Dec 2026 09:23Z, all eight feeds. [previous] is a stored earlier model evidence payload. */
    val T_SERIES_REF: Instant = Instant.parse("2026-12-27T09:30:00Z")
    fun series(area: String = "toowoomba", previous: String? = null, previousAt: Instant = Instant.parse("2026-12-27T03:00:00Z")): InvestigationInput {
        val base = if (area == "toowoomba") snapshot("2026-12-27-series-toowoomba", "toowoomba", "Toowoomba", "Darling Downs", Instant.parse("2026-12-27T09:24:00Z"), T_SERIES_REF)
            else snapshot("2026-12-27-series-mooloolah", "mooloolah", "Mooloolah Valley", "Sunshine Coast hinterland", Instant.parse("2026-12-27T09:24:00Z"), T_SERIES_REF)
        return if (previous == null) base else base.copy(feeds = base.feeds + FeedSnapshot(FeedKind.PREVIOUS_MODEL_EVIDENCE, previous, previousAt, false, null, null,
            "stored on this device when a newer model run arrived"))
    }

    /** PR #61 capture: severe only (with local_evidence). */
    fun pr61(): InvestigationInput = snapshot("2026-12-26-pr61-toowoomba", "toowoomba", "Toowoomba", "Darling Downs",
        Instant.parse("2026-12-26T00:26:00Z"), Instant.parse("2026-12-26T00:30:00Z"))
}
