package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal

/**
 * The Worker's `local_series` (AR2 stage D, draft): every model at the place itself, every valid hour of the window,
 * column-wise. Read verbatim. Grid coordinates compute the distance from the place centre and grid identity at full
 * precision; only for curated places are they exported, rounded to 0.01° (owner decision, 29 Dec 2026).
 */
data class SeriesParam(val key: String, val unit: String?, val type: String?, val method: String?, val layer: String?, val heightReference: String?,
                       val levels: String? = null, val derivation: String? = null, val temporal: String? = null)

data class SeriesModel(
    val model: String, val label: String, val sourceKind: String?, val runInitUtc: String?, val runStale: Boolean?,
    val gridDistanceKm: BigDecimal?, val gridElevationM: Json, val gridLat: BigDecimal?, val gridLon: BigDecimal?,
    val singleGrid: Boolean?, val gridDescription: String?, val elevationSource: String?,
    val leads: List<Long?>, val resolution: String,
    val values: Map<String, List<BigDecimal?>>, val missing: Map<String, String>, val types: Map<String, String>,
)

data class LocalSeries(
    val schema: String?, val point: String?, val validUtc: List<String>, val legend: Map<String, String>,
    val dictionary: Map<String, SeriesParam>, val models: List<SeriesModel>,
    val runProvenance: String? = null, val methodVersion: String? = null,
) {
    val hours: Int get() = validUtc.size
}

object SeriesReader {
    private fun bd(j: Json?): BigDecimal? = (j as? Json.Num)?.value

    fun read(severe: Json?): LocalSeries? {
        val s = severe?.obj("local_series") ?: return null
        val valid = s.arr("valid_utc").mapNotNull { (it as? Json.Str)?.value }
        val cLat = bd(s["latitude"]) ?: EvidenceReader.centre(severe)?.num("latitude")?.value
        val cLon = bd(s["longitude"]) ?: EvidenceReader.centre(severe)?.num("longitude")?.value
        val dict = (s.obj("dictionary") as? Json.Obj)?.members.orEmpty().mapValues { (k, v) ->
            SeriesParam(k, v.str("unit"), v.str("type"), v.str("method"), v.str("layer"), v.str("height_reference"), v.str("levels"), v.str("derivation"), v.str("temporal")) }
        val models = s.arr("models").map { m ->
            val g = m.obj("grid")
            val gl = bd(g?.get("latitude")); val go = bd(g?.get("longitude"))
            val dist = if (gl != null && go != null && cLat != null && cLon != null) Fmt.distanceKm(cLat, cLon, gl, go) else null
            val vals = (m.obj("values") as? Json.Obj)?.members.orEmpty().mapValues { (_, arr) -> (arr as? Json.Arr)?.items.orEmpty().map { bd(it) } }
            SeriesModel(m.str("model") ?: "?", m.str("label") ?: m.str("model") ?: "?", m.str("source_kind"), m.str("run_init_utc"),
                (m["run_stale"] as? Json.Bool)?.value, dist, g?.get("elevation_m") ?: Json.Null, gl, go,
                (g?.get("single_grid") as? Json.Bool)?.value, g?.str("description"), g?.str("elevation_source"),
                m.arr("lead_hours").map { bd(it)?.toLong() }, m.str("resolution") ?: "",
                vals, (m.obj("missing") as? Json.Obj)?.members.orEmpty().mapValues { (it.value as? Json.Str)?.value ?: "" },
                (m.obj("types") as? Json.Obj)?.members.orEmpty().mapValues { (it.value as? Json.Str)?.value ?: "" })
        }
        val legend = (s.obj("resolution_legend") as? Json.Obj)?.members.orEmpty().mapValues { (it.value as? Json.Str)?.value ?: "" }
        return LocalSeries(s.str("schema"), s.str("point"), valid, legend, dict, models, s.str("run_provenance"), severe.str("method_version") ?: severe.str("version"))
    }

    /** Structural problems: arrays that do not line up with the valid times. Empty when the series is consistent. */
    fun problems(ls: LocalSeries): List<String> = buildList {
        for (m in ls.models) {
            if (m.leads.size != ls.hours) add("${m.model}: ${m.leads.size} lead times for ${ls.hours} valid times")
            if (m.resolution.length != ls.hours) add("${m.model}: ${m.resolution.length} resolution codes for ${ls.hours} valid times")
            for ((k, v) in m.values) if (v.size != ls.hours) add("${m.model} $k: ${v.size} values for ${ls.hours} valid times")
        }
    }
}

/**
 * Whether two records refer to the same provider grid cell, decided only on the device from the provider's grid-cell
 * centres (never exported). verified: same single-grid model and identical cell centre and elevation. uncertain: the
 * product combines grids (GFS seamless) or a field is missing. unavailable: no cell centre.
 */
object GridIdentity {
    data class Result(val status: String, val basis: String)
    fun compare(a: SeriesModel, b: SeriesModel): Result = when {
        a.gridLat == null || a.gridLon == null || b.gridLat == null || b.gridLon == null -> Result("unavailable", "the provider grid-cell centre is not supplied")
        a.gridLat.compareTo(b.gridLat) != 0 || a.gridLon.compareTo(b.gridLon) != 0 -> Result("different", "the provider grid-cell centres differ")
        a.gridElevationM != b.gridElevationM -> Result("different", "the elevation used differs")
        a.singleGrid != true || b.singleGrid != true -> Result("uncertain", "same reported cell centre, but the product combines grids (${b.gridDescription ?: "not stated"}), so the cell of each field is not certain")
        else -> Result("verified", "same provider grid-cell centre and elevation in a single-grid model")
    }
    /** Export-safe availability statement for one series model (no coordinates). */
    fun availability(m: SeriesModel): Result = when {
        m.gridLat == null || m.gridLon == null -> Result("unavailable", "the provider grid-cell centre is not supplied")
        m.singleGrid != true -> Result("uncertain", "the product combines grids (${m.gridDescription ?: "not stated"}); the reported cell centre is checked on the device but not every field's cell is known")
        else -> Result("verifiable", "the provider grid-cell centre is supplied; it is checked on the device and never exported")
    }
}

/**
 * Descriptive evolution of the local series within each local (AEST) day of the window (AR3): for each model and parameter,
 * the first value, the maximum and minimum and the last value, in time order, with "rising" or "falling" between them.
 * Only comparisons between the model's own values are made: no threshold, class or probability, and nothing here is
 * described as storm development. CIN is described as inhibition magnitude |CIN| because provider signs differ.
 */
object SeriesTrend {
    val SCALARS = listOf("cape", "cin", "dew_point", "precipitable_water", "bulk_shear_0_6km", "model_rain")
    const val NOTE = "Descriptive change in model output at the nearest grid point, within each local day: not confirmed storm development, " +
        "not a probability. Times AEST; * marks an interpolated hour (not independent evidence)."

    private data class Pt(val i: Int, val v: BigDecimal, val tag: String?)

    private fun day(utc: String) = Fmt.instant(utc)?.atZone(Fmt.BRISBANE)
    private fun hm(ls: LocalSeries, m: SeriesModel, i: Int) = (day(ls.validUtc[i])?.toLocalTime()?.toString() ?: "?") + (if (m.resolution.getOrNull(i) == 'I') "*" else "")

    fun describe(ls: LocalSeries, scalars: List<String> = SCALARS): List<Json> {
        val dates = ls.validUtc.indices.groupBy { day(ls.validUtc[it])?.toLocalDate()?.toString() ?: "?" }
        val out = ArrayList<Json>()
        for (m in ls.models) for ((date, idx) in dates) {
            for (k in scalars) {
                val raw = m.values[k] ?: continue
                val pts = idx.mapNotNull { i -> raw.getOrNull(i)?.let { Pt(i, if (k == "cin") it.abs() else it, null) } }
                if (pts.size < 3) continue
                val mx = pts.maxByOrNull { it.v }!!; val mn = pts.minByOrNull { it.v }!!
                val seq = (listOf(pts.first(), pts.last()) + (if (mx.v.compareTo(mn.v) == 0) emptyList() else listOf(mx.copy(tag = "max"), mn.copy(tag = "min"))))
                    .groupBy { it.i }.map { (_, g) -> g.firstOrNull { it.tag != null } ?: g.first() }.sortedBy { it.i }
                val unit = ls.dictionary[k]?.unit ?: ""
                val sb = StringBuilder("${Fmt.plain(seq[0].v)} at ${hm(ls, m, seq[0].i)}" + (seq[0].tag?.let { " ($it)" } ?: ""))
                for (j in 1 until seq.size) {
                    val a = seq[j - 1].v; val b = seq[j].v
                    val verb = when { b > a -> "rising to"; b < a -> "falling to"; else -> "unchanged at" }
                    sb.append(", $verb ${Fmt.plain(b)} at ${hm(ls, m, seq[j].i)}" + (seq[j].tag?.let { " ($it)" } ?: ""))
                }
                if (mx.v.compareTo(mn.v) == 0) sb.append(" (the same value at every hour)")
                fun point(p: Pt) = Json.obj("value" to Json.num(p.v), "valid_utc" to Json.Str(ls.validUtc[p.i]), "resolution" to Json.Str(m.resolution.getOrNull(p.i)?.toString() ?: "?"))
                out += Json.obj("model" to Json.Str(m.label), "parameter" to Json.Str(k),
                    "quantity" to Json.Str(if (k == "cin") "|CIN| (inhibition magnitude)" else Catalogue.param(k).name), "unit" to Json.Str(unit), "date_aest" to Json.Str(date),
                    "hours_with_values" to Json.num(pts.size.toLong()),
                    "first" to point(pts.first()), "max" to point(mx), "min" to point(mn), "last" to point(pts.last()),
                    "text" to Json.Str("${m.label} — ${if (k == "cin") "|CIN| (inhibition magnitude)" else Catalogue.param(k).name} ($unit) on $date: $sb."))
            }
            // Surface wind direction: first and last direction of the day, with speed; no averaging of directions.
            val dir = m.values["wind_10m_from"]; val spd = m.values["wind_10m_speed"]
            if (dir != null) {
                val di = idx.filter { dir.getOrNull(it) != null }
                if (di.size >= 2) {
                    fun w(i: Int) = Fmt.windText(spd?.getOrNull(i), dir[i]) + " at ${hm(ls, m, i)}"
                    out += Json.obj("model" to Json.Str(m.label), "parameter" to Json.Str("wind_10m"), "quantity" to Json.Str("10 m wind"), "unit" to Json.Str("km/h, ° from"),
                        "date_aest" to Json.Str(date), "hours_with_values" to Json.num(di.size.toLong()),
                        "text" to Json.Str("${m.label} — 10 m wind on $date: ${w(di.first())}, then ${w(di.last())}."))
                }
            }
        }
        return out
    }
}

/**
 * The At a Glance request's per-model cloud and pressure at the place's grid point (Worker investigation_surface, AR3
 * decisions): a separate source from the severe feed's local series, with its own grid point and resolution codes.
 */
object SurfaceReader {
    val KEYS = listOf("cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "pressure_msl", "surface_pressure", "pressure_tendency_3h")
    fun read(glance: Json?): LocalSeries? {
        val g = glance?.obj("investigation_surface") ?: return null
        val aest = g.arr("valid_aest").mapNotNull { (it as? Json.Str)?.value }
        if (aest.isEmpty()) return null
        val utc = aest.map { Fmt.local(it)?.toString() ?: it }
        val dict = (g.obj("dictionary") as? Json.Obj)?.members.orEmpty().mapValues { (k, d) ->
            SeriesParam(k, d.str("unit"), d.str("type"), d.str("definition"), null, null, "surface", if (d.str("type") == "derived") "derived from the same model's values" else "provider field", "instantaneous at the valid time") }
        val models = g.arr("models").map { m ->
            val vals = (m.obj("values") as? Json.Obj)?.members.orEmpty().mapValues { (_, a) -> (a as? Json.Arr)?.items.orEmpty().map { (it as? Json.Num)?.value } }
            SeriesModel(m.str("model") ?: "?", m.str("label") ?: m.str("model") ?: "?", m.str("source_kind"), null, null, null, Json.Null, null, null, null, null, null,
                List(aest.size) { null }, m.str("resolution") ?: "U".repeat(aest.size), vals,
                m.arr("unavailable").mapNotNull { (it as? Json.Str)?.value }.associateWith { "not supplied by this request" }, emptyMap())
        }
        return LocalSeries(g.str("schema"), null, utc, mapOf("N" to "native model time step", "I" to "interpolated by Open-Meteo", "U" to "unknown"), dict, models)
    }
}
