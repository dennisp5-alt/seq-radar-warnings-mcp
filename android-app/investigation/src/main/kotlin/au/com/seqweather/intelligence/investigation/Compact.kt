package au.com.seqweather.intelligence.investigation

/**
 * The Compact investigation view (AR3 decisions, 29 Dec 2026): a pure transformation of the FULL report, so both use the
 * same evidence, evidence hash and validation result. It keeps every finding, warning state, assessment, comparison,
 * limitation and summary, and replaces only bulky detail with what an external assistant needs to interpret it:
 * hourly series become their changes, peaks and model differences; long warning lists become their lifecycle groups;
 * the full district text becomes its storm sentences. Each summarised part is named in 'export_detail' with where the
 * full data is. Nothing scientific is altered, and nothing is silently dropped.
 */
object Compact {
    /** Adds the 'export_detail' block to a FULL report, so the two views identify themselves the same way. */
    fun full(report: Json.Obj): Json.Obj = Json.Obj(LinkedHashMap(report.members).also { m ->
        m["export_detail"] = Json.obj("option" to Json.Str(Detail.FULL.id), "title" to Json.Str(Detail.FULL.title),
            "note" to Json.Str("Every hourly table and all provenance. The Compact investigation export is a summary of this same evidence (same evidence hash)."))
    })

    fun view(report: Json.Obj): Json.Obj {
        val m = LinkedHashMap(report.members)
        val summarised = ArrayList<Json>()
        fun note(path: String, kept: String) { summarised += Json.obj("section" to Json.Str(path), "kept" to Json.Str(kept), "full_data" to Json.Str("Full evidence export, section $path")) }

        // Warnings: the lifecycle groups keep every entry's title, issuer, relevance, issue time and note; only the
        // active-and-relevant and unresolved entries keep their full detail.
        (m["official_warnings"] as? Json.Obj)?.let { ow ->
            val w = LinkedHashMap(ow.members)
            for (k in listOf("other_current_or_unverifiable", "not_current")) {
                val arr = w[k] as? Json.Arr ?: continue
                if (arr.items.isEmpty()) continue
                w[k] = Json.Null
                note("official_warnings.$k", "count, and each entry's title, issuer, relevance, issue time and lifecycle note in lifecycle_groups")
            }
            m["official_warnings"] = Json.Obj(w)
        }
        // Official forecast: the district storm sentences stay verbatim; the rest of the district wording is in the full export.
        (m["forecasts"] as? Json.Obj)?.obj("official_bom")?.let { ob ->
            val days = ob.arr("days")
            if (days.any { it["district_text"].let { t -> t is Json.Str && t.value.isNotBlank() } }) {
                val f = LinkedHashMap((m["forecasts"] as Json.Obj).members)
                val o = LinkedHashMap((ob as Json.Obj).members)
                o["days"] = Json.arr(days.map { d -> Json.Obj(LinkedHashMap((d as Json.Obj).members).also { it["district_text"] = Json.Null }) })
                f["official_bom"] = Json.Obj(o); m["forecasts"] = Json.Obj(f)
                note("forecasts.official_bom.days[].district_text", "the district's storm sentences verbatim and its thunderstorm wording status")
            }
        }
        // Local hourly series and cloud/pressure: the hourly value arrays become their summary (peaks with valid times and
        // resolution), the descriptive evolution and the model metadata (run, grid, resolution counts, types, missing).
        for (sec in listOf("local_series", "surface_cloud_pressure")) {
            val ls = m[sec] as? Json.Obj ?: continue
            if (ls.bool("available") != true) continue
            val x = LinkedHashMap(ls.members)
            x["models"] = Json.arr(ls.arr("models").map { mm -> Json.Obj(LinkedHashMap((mm as Json.Obj).members).also { it.remove("values"); it.remove("lead_hours") }) })
            m[sec] = Json.Obj(x)
            note("$sec.models[].values", "each parameter's peaks with valid times and resolution (summary), the descriptive evolution within each day, and every model's run, grid, resolution counts, types and missing fields")
        }
        // Model evidence: each value's retrieved_utc repeats the section's own retrieved_utc; it is stated once.
        for (sec in listOf("model_evidence", "principal_ingredients")) {
            val me = m[sec] as? Json.Obj ?: continue
            val at = me["retrieved_utc"] ?: continue
            val x = LinkedHashMap(me.members)
            x["records"] = Json.arr(me.arr("records").map { rec -> Json.Obj(LinkedHashMap((rec as Json.Obj).members).also { rm ->
                rm["values"] = Json.arr(rec.arr("values").map { v -> Json.Obj(LinkedHashMap((v as Json.Obj).members).also { vm -> if (vm["retrieved_utc"] == at) vm.remove("retrieved_utc") }) }) }) })
            m[sec] = Json.Obj(x)
            note("$sec.records[].values[].retrieved_utc", "the section's retrieved_utc, identical for every value")
        }
        // Bureau links: every link keeps its title, page, kind, product ids, levels, timing and terms; the not-collected list and per-link notes are in the full export.
        (m["bom_viewers"] as? Json.Obj)?.let { bv ->
            val x = LinkedHashMap(bv.members)
            x["links"] = Json.arr(bv.arr("links").map { l -> Json.Obj(LinkedHashMap((l as Json.Obj).members).also { it.remove("note") }) })
            x["not_collected"] = Json.Null
            m["bom_viewers"] = Json.Obj(x)
            note("bom_viewers", "every link's title, page, kind, product ids, model, levels, timing and reuse terms; per-link notes and the list of Bureau products the app does not collect are in the full export")
        }
        AtmosProfile.compact(m, ::note)   // inv-9 only: no effect when the section is absent
        extra.forEach { it(m, ::note) }
        m["export_detail"] = Json.obj("option" to Json.Str(Detail.COMPACT.id), "title" to Json.Str(Detail.COMPACT.title),
            "note" to Json.Str("A summary of the same evidence as the Full evidence export (same evidence hash and validation). Every finding, warning state, " +
                "assessment, comparison, limitation and summary is kept; only the parts listed in 'summarised' are shortened, and nothing is altered."),
            "summarised" to Json.arr(summarised))
        return Json.Obj(m)
    }

    /** Further compaction steps contributed by sections that exist only in some engine versions (e.g. the local series). */
    internal val extra: MutableList<(MutableMap<String, Json>, (String, String) -> Unit) -> Unit> = mutableListOf()
}
