package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal

/**
 * The Worker's `local_series` (AR2 stage D, draft): every model at the place itself, every valid hour of the window,
 * column-wise. Read verbatim. Grid coordinates are used only to compute a distance from the place centre and are never
 * copied into an export.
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
