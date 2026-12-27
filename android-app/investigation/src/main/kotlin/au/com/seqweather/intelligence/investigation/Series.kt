package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal

/**
 * The Worker's `local_series` (AR2 stage D, draft): every model at the place itself, every valid hour of the window,
 * column-wise. Read verbatim. Grid coordinates are used only to compute a distance from the place centre and are never
 * copied into an export.
 */
data class SeriesParam(val key: String, val unit: String?, val type: String?, val method: String?, val layer: String?, val heightReference: String?)

data class SeriesModel(
    val model: String, val label: String, val sourceKind: String?, val runInitUtc: String?, val runStale: Boolean?,
    val gridDistanceKm: BigDecimal?, val gridElevationM: Json, val gridLat: BigDecimal?, val gridLon: BigDecimal?,
    val leads: List<Long?>, val resolution: String,
    val values: Map<String, List<BigDecimal?>>, val missing: Map<String, String>, val types: Map<String, String>,
)

data class LocalSeries(
    val schema: String?, val point: String?, val validUtc: List<String>, val legend: Map<String, String>,
    val dictionary: Map<String, SeriesParam>, val models: List<SeriesModel>,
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
            SeriesParam(k, v.str("unit"), v.str("type"), v.str("method"), v.str("layer"), v.str("height_reference")) }
        val models = s.arr("models").map { m ->
            val g = m.obj("grid")
            val gl = bd(g?.get("latitude")); val go = bd(g?.get("longitude"))
            val dist = if (gl != null && go != null && cLat != null && cLon != null) Fmt.distanceKm(cLat, cLon, gl, go) else null
            val vals = (m.obj("values") as? Json.Obj)?.members.orEmpty().mapValues { (_, arr) -> (arr as? Json.Arr)?.items.orEmpty().map { bd(it) } }
            SeriesModel(m.str("model") ?: "?", m.str("label") ?: m.str("model") ?: "?", m.str("source_kind"), m.str("run_init_utc"),
                (m["run_stale"] as? Json.Bool)?.value, dist, g?.get("elevation_m") ?: Json.Null, gl, go,
                m.arr("lead_hours").map { bd(it)?.toLong() }, m.str("resolution") ?: "",
                vals, (m.obj("missing") as? Json.Obj)?.members.orEmpty().mapValues { (it.value as? Json.Str)?.value ?: "" },
                (m.obj("types") as? Json.Obj)?.members.orEmpty().mapValues { (it.value as? Json.Str)?.value ?: "" })
        }
        val legend = (s.obj("resolution_legend") as? Json.Obj)?.members.orEmpty().mapValues { (it.value as? Json.Str)?.value ?: "" }
        return LocalSeries(s.str("schema"), s.str("point"), valid, legend, dict, models)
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
