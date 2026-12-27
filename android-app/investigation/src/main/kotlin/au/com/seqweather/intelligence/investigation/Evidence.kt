package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal
import java.time.Instant

enum class Role(val id: String) { LOCAL("local"), REGIONAL("regional") }

/** One model value exactly as the Worker supplied it. A missing value stays missing (Json.Null), never zero. */
data class ValueRec(
    val param: Param,
    /** Json.Num, or Json.Obj for vector values (mean wind), or Json.Null when unavailable. */
    val value: Json,
    val unit: String?,
    val sourceType: String?,
    val status: String,
    val method: String?,
) {
    val number: BigDecimal? get() = (value as? Json.Num)?.value
    val available: Boolean get() = status != "unavailable"
}

/** One model at one point and one valid time, with provenance and the provenance fields the source did not give. */
data class ModelRec(
    val ref: String,
    val model: String,
    val label: String,
    val sourceKind: String?,
    val role: Role,
    val point: String?,
    val distanceKm: BigDecimal?,
    val elevationM: Json.Num?,
    val runInitUtc: String?,
    val validLocal: String?,
    val leadHours: BigDecimal?,
    val values: List<ValueRec>,
    val provenanceMissing: List<String>,
    /** "local_evidence" (every model at the place, one common hour) or "evidence" (each model's own most-supportive hour and point). */
    val source: String,
    val note: String?,
) {
    fun v(key: String): ValueRec? = values.firstOrNull { it.param.key == key }
    val valid: Instant? get() = Fmt.local(validLocal)
}

/** The Worker's own class definitions, read verbatim from the severe feed. Nothing here is a default or an invention. */
class WorkerThresholds(val root: Json?) {
    /** Ordered classes for a threshold object: e.g. cape_jkg → [some=250, elevated=1000, strong=2000]. */
    fun classes(key: String): List<Pair<String, BigDecimal>> {
        val o = root?.obj(key) ?: return emptyList()
        return listOf("some", "elevated", "strong").mapNotNull { k -> o.num(k)?.let { k to it.value } }
    }
    fun single(key: String, field: String = "value"): BigDecimal? = root?.obj(key)?.num(field)?.value
    fun note(key: String): String? = root?.obj(key)?.str("note")
    val present: Boolean get() = root is Json.Obj
}

object EvidenceReader {
    /** Parse a payload; malformed JSON is reported, never guessed at. */
    fun parse(feed: FeedSnapshot?): Pair<Json?, String?> {
        val text = feed?.payloadJson ?: return null to null
        return try { JsonParser.parse(text) to null } catch (e: JsonException) { null to "unreadable payload (${e.message})" }
    }

    /** The place centre from the Worker's own geography (sector "centre", or the first point when none is marked). */
    fun centre(severe: Json?): Json? {
        val geo = severe?.arr("geography") ?: return null
        return geo.firstOrNull { it.str("sector") == "centre" } ?: geo.firstOrNull()
    }

    private fun latLon(o: Json?): Pair<BigDecimal, BigDecimal>? {
        val la = o?.num("latitude")?.value ?: return null
        val lo = o.num("longitude")?.value ?: return null
        return la to lo
    }

    private fun values(aligned: Json?): List<ValueRec> {
        val a = aligned as? Json.Obj ?: return emptyList()
        val keys = a.members.keys.filter { it != "valid_time_aest" }
        // Catalogue order first, then any unknown fields in the Worker's order.
        val ordered = Catalogue.PARAMS.map { it.key }.filter { it in keys } + keys.filter { !Catalogue.known(it) }
        return ordered.mapNotNull { k ->
            val o = a[k] as? Json.Obj ?: return@mapNotNull null
            val raw = o["value"] ?: Json.Null
            val has = raw is Json.Num || raw is Json.Obj
            ValueRec(Catalogue.param(k), if (has) raw else Json.Null, o.str("unit"), o.str("type"),
                Catalogue.status(o.str("type"), has), o.str("method"))
        }
    }

    /**
     * Local and regional model evidence. With `local_evidence` (Worker PR #61) every model at the place itself is local and
     * evidence[] entries at other points are regional. Without it, an evidence[] entry is local only when its point is the
     * place centre; every other point is regional. Regional values are never counted as local agreement.
     */
    fun models(severe: Json?, retrievedNote: String? = null): List<ModelRec> {
        if (severe == null) return emptyList()
        val centre = centre(severe)
        val centreName = centre?.str("name")
        val centreLL = latLon(centre)
        val out = ArrayList<ModelRec>()
        val le = severe.obj("local_evidence")
        val localModels = le?.arr("models").orEmpty()
        fun rec(e: Json, role: Role, source: String, pointOverride: String?, n: Int): ModelRec {
            val grid = e.obj("grid")
            val gridLL = latLon(grid)
            val dist = if (gridLL != null && centreLL != null) Fmt.distanceKm(centreLL.first, centreLL.second, gridLL.first, gridLL.second) else null
            val aligned = e["aligned"]
            val validLocal = (aligned as? Json.Obj)?.str("valid_time_aest") ?: e.str("valid_time_aest")
            val run = e.str("run_init_utc")
            val lead = Fmt.hours(Fmt.instant(run), Fmt.local(validLocal))
            val point = pointOverride ?: e.str("point")
            val missing = buildList {
                if (point == null) add("sampled point")
                if (dist == null) add("distance from the selected place")
                if (grid?.num("elevation_m") == null) add("model terrain elevation")
                if (run == null) add("model initialisation time")
                if (validLocal == null) add("forecast valid time")
                if (lead == null) add("forecast lead time")
                if (aligned !is Json.Obj) add("values at this hour")
            }
            return ModelRec("${role.id}-${n + 1}-${e.str("model") ?: "unknown"}", e.str("model") ?: "unknown", e.str("label") ?: e.str("model") ?: "unknown model",
                e.str("source_kind"), role, point, dist, grid?.num("elevation_m"), run, validLocal, lead, values(aligned), missing, source,
                if (aligned !is Json.Obj) (e.str("note") ?: "no output at this hour") else null)
        }
        if (le != null) {
            localModels.forEachIndexed { n, e -> out += rec(e, Role.LOCAL, "local_evidence", le.str("point") ?: centreName, n) }
            severe.arr("evidence").filter { it.str("point") != null && it.str("point") != (le.str("point") ?: centreName) }
                .forEachIndexed { n, e -> out += rec(e, Role.REGIONAL, "evidence", null, n) }
        } else {
            var l = 0; var r = 0
            severe.arr("evidence").forEach { e ->
                if (centreName != null && e.str("point") == centreName) out += rec(e, Role.LOCAL, "evidence", null, l++)
                else out += rec(e, Role.REGIONAL, "evidence", null, r++)
            }
        }
        // Stable order: local first (feed order), regional nearest first then by model id.
        val local = out.filter { it.role == Role.LOCAL }
        val regional = out.filter { it.role == Role.REGIONAL }
            .sortedWith(compareBy<ModelRec>({ it.distanceKm ?: BigDecimal("1e9") }, { it.model }, { it.point ?: "" }))
        return local + regional
    }

    // ---------------------------------------------------------------- safeguards recovered from the experimental branch

    /** Whether local models can be compared directly: same valid time. Regional models never take part. */
    data class Alignment(val comparable: Boolean, val text: String, val validTimes: List<String>)

    fun alignment(models: List<ModelRec>, place: String): Alignment {
        val local = models.filter { it.role == Role.LOCAL && it.values.any { v -> v.available } }
        val regional = models.count { it.role == Role.REGIONAL }
        val times = local.mapNotNull { it.validLocal }.distinct().sorted()
        return when {
            local.isEmpty() && regional > 0 -> Alignment(false, "Regional evidence only: no model values for $place itself. " +
                "Regional values describe their own places and are not local model agreement.", times)
            local.isEmpty() -> Alignment(false, "No model evidence in the cached data.", times)
            local.size == 1 -> Alignment(false, "One local model (${local[0].label}) at $place: no local multi-model comparison is possible.", times)
            times.size == 1 && local.all { it.validLocal != null } ->
                Alignment(true, "${local.size} local models at $place, all valid ${Fmt.aest(Fmt.local(times[0]))}: directly comparable.", times)
            else -> Alignment(false, "Local models at $place are valid at different times (" +
                local.joinToString("; ") { "${it.label} ${Fmt.aest(it.valid) ?: "valid time unknown"}" } +
                "): differences may partly reflect timing, so they are not treated as agreement or disagreement.", times)
        }
    }

    /** Spread across local models only, and only when all are valid at the same time. Never a probability. */
    data class Spread(val key: String, val n: Int, val min: BigDecimal, val max: BigDecimal, val unit: String?, val models: List<String>)

    fun spread(models: List<ModelRec>, align: Alignment): List<Spread> {
        if (!align.comparable) return emptyList()
        val local = models.filter { it.role == Role.LOCAL }
        return Catalogue.PARAMS.mapNotNull { p ->
            val vs = local.mapNotNull { m -> m.v(p.key)?.takeIf { it.number != null }?.let { m to it } }
            if (vs.size < 2) return@mapNotNull null
            val units = vs.map { it.second.unit }.distinct()
            if (units.size != 1) return@mapNotNull null // never mix units
            val nums = vs.map { it.second.number!! }
            Spread(p.key, vs.size, nums.min(), nums.max(), units[0], vs.map { it.first.label })
        }
    }

    /** Observation timing and distance rule (recovered): compare only within 3 h of a local valid time and within 25 km. */
    const val OBS_MATCH_HOURS = 3
    const val OBS_MAX_KM = 25

    data class ObsTiming(val comparable: Boolean, val text: String)

    fun observationTiming(observedUtc: String?, stationKm: BigDecimal?, models: List<ModelRec>): ObsTiming {
        val obs = Fmt.instant(observedUtc) ?: return ObsTiming(false, "Observation time unknown: treated as current conditions only.")
        val local = models.filter { it.role == Role.LOCAL && it.valid != null }
        if (stationKm != null && stationKm > BigDecimal(OBS_MAX_KM))
            return ObsTiming(false, "The station is ${Fmt.plain(stationKm)} km from the place (more than $OBS_MAX_KM km): current regional context only, not compared with model values.")
        if (local.isEmpty()) return ObsTiming(false, "The observation describes current conditions; there is no local model valid time to compare it with.")
        val nearest = local.minByOrNull { Math.abs(java.time.Duration.between(obs, it.valid).toMinutes()) }!!
        val h = Fmt.hours(obs, nearest.valid)!!
        return if (h.abs() <= BigDecimal(OBS_MATCH_HOURS))
            ObsTiming(true, "The observation is ${Fmt.plain(h.abs())} h from ${nearest.label}'s valid time at the place, within the $OBS_MATCH_HOURS-hour rule, so a direct comparison with its 2 m values is reasonable.")
        else ObsTiming(false, "Current conditions only: the observation is ${Fmt.plain(h.abs())} h ${if (h.signum() > 0) "before" else "after"} the local model valid time " +
            "(${Fmt.aest(nearest.valid)}). It describes now, not the forecast time.")
    }
}
