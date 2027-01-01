package au.com.seqweather.intelligence.investigation

/**
 * Semantic validation of the structured report, run before rendering (AR2 corrections, stage A). Each rule names a
 * statement pair that cannot both be true, or absence presented as evidence. The result is part of every export;
 * the formats render it at the top. A corrected export has no problems.
 */
object Validation {
    data class Problem(val rule: String, val detail: String)

    const val RULES = 24
    /** Rules checked for this report: the inv-9 rules count only when the atmospheric_profile section is present. */
    fun rulesFor(r: Json): Int = RULES + if (r.obj("atmospheric_profile") != null) AtmosProfile.RULES else 0

    fun validate(r: Json): List<Problem> {
        val out = ArrayList<Problem>()
        fun add(rule: String, detail: String) { out += Problem(rule, detail) }
        val comp = r.obj("completeness")
        val sources = r.arr("sources")
        val w = r.obj("official_warnings")
        val ws = w?.obj("source")
        val required = comp?.arr("required_feeds").orEmpty().mapNotNull { (it as? Json.Str)?.value }
        val missing = comp?.arr("missing_feeds").orEmpty() + comp?.arr("unreadable_feeds").orEmpty()
        val staleReq = sources.filter { it.str("freshness") == "stale" && it.str("feed") in required }
        if (comp?.bool("complete") == true && (missing.isNotEmpty() || staleReq.isNotEmpty()))
            add("completeness-contradiction", "complete is true while required feeds are missing, unreadable or stale")
        if (comp?.str("status") == "complete" && comp.bool("complete") == false) add("completeness-contradiction", "status complete but complete is false")
        val feedRead = ws?.bool("warning_feed_read") == true
        val summary = w?.str("summary") ?: ""
        if (w != null && ws == null) add("warning-source-missing", "official_warnings has no source state")
        if (!feedRead && Regex("(?i)\\bno (active|current|matching)[^.]*warning").containsMatchIn(summary) && !summary.contains("not confirmation"))
            add("unavailable-warnings-as-none", "the warning feed was not read but the summary reads as no warnings")
        if (ws?.bool("confirms_no_warnings_exist") == true) add("absence-confirmed", "an export can never confirm that no warning exists")
        if (!feedRead && ws?.bool("no_match_in_retrieved_entries") != null) add("absence-without-retrieval", "no_match_in_retrieved_entries is set although the feed was not read")
        if (ws?.bool("stale_or_saved_copy") == true && !summary.contains("STALE")) add("stale-warnings-unqualified", "stale warning information is not qualified in the summary")
        if (ws?.str("state") == "feed_partial" && !summary.contains("may be missing")) add("partial-warnings-unqualified", "partially read feed without saying a warning may be missing")
        if (comp?.obj("evidence")?.bool("official warning feed read") == true && !feedRead) add("warning-evidence-contradiction", "the evidence map says the warning feed was read")
        for ((list, count) in listOf("other_current_or_unverifiable" to "other_current_or_unverifiable_count", "not_current" to "not_current_count")) {
            val l = w?.get(list) as? Json.Arr; val n = w?.num(count)?.value?.toInt()
            if (l != null && n != null && l.items.size != n) add("warning-count-mismatch", "$list has ${l.items.size} entries but $count is $n")
        }
        if (w?.arr("other_current_or_unverifiable").orEmpty().any { it.str("relevance") == "relevance unknown" } || w?.arr("not_current").orEmpty().any { it.str("relevance") == "relevance unknown" })
            add("unknown-relevance-hidden", "an entry of unknown relevance is outside the relevant list")
        val me = r.obj("model_evidence") ?: r.obj("principal_ingredients")
        if (me?.obj("alignment")?.str("basis") == "local_common_hour" && me.arr("records").none { it.str("role") == "local_common_hour" })
            add("local-basis-without-local-records", "alignment basis is local_common_hour but no local record exists")
        // AR3 rules.
        val groups = w?.obj("lifecycle_groups") as? Json.Obj
        if (groups != null) {
            val total = groups.members.values.sumOf { it.num("count")?.value?.toInt() ?: 0 }
            val listed = (w.arr("relevant").size) + (w.num("other_current_or_unverifiable_count")?.value?.toInt() ?: 0) + (w.num("not_current_count")?.value?.toInt() ?: 0)
            if (feedRead && total != listed) add("lifecycle-count-mismatch", "lifecycle groups hold $total entries but the warning lists hold $listed")
        }
        val ended = setOf("expired", "final_or_cancelled", "superseded", "not_live")
        (w?.arr("relevant").orEmpty() + w?.arr("other_current_or_unverifiable").orEmpty() + w?.arr("not_current").orEmpty())
            .filter { it.str("lifecycle") in ended && it.str("currency") != "not current" }
            .forEach { add("ended-warning-as-current", "'${it.str("title")}' is ${it.str("lifecycle")} but its currency is ${it.str("currency")}") }
        val conflicting = r.obj("evidence")?.arr("conflicting").orEmpty() + r.obj("severe_structure")?.arr("unresolved_uncertainty").orEmpty().filter { it.str("aspect") == "initiation" }
        if (conflicting.any { Regex("(?i)does not (explicitly )?mention (thunder)?storms").containsMatchIn(it.str("text") ?: "") && Regex("(?i)official").containsMatchIn(it.str("text") ?: "") })
            add("absence-as-contradiction", "a conflicting item rests on official wording that does not mention storms")
        r.obj("forecasts")?.obj("official_vs_app")?.arr("comparisons").orEmpty().filter { it.bool("contradiction") == true }
            .forEach { add("product-difference-as-contradiction", "comparison ${it.str("date_aest")} calls a forecast/app-class difference a contradiction") }
        if (conflicting.any { val t = it.str("text") ?: ""; Regex("(?i)official").containsMatchIn(t) && Regex("(?i)app's (development|environment) class").containsMatchIn(t) })
            add("product-difference-as-contradiction", "a conflicting item compares official forecast wording with the app's class")
        // Rounded coordinates appear only for curated places, and never more precisely than 0.01°.
        val placeKind = r.obj("place")?.str("kind")
        val coordText = JsonWriter.canonical(r)
        if (placeKind == "town" && Regex("\"(latitude|longitude)\"").containsMatchIn(coordText)) add("coordinates-for-town", "a town place export contains coordinates")
        Regex("\"(latitude|longitude)\":(-?[0-9]+\\.[0-9]{3,})").find(coordText)?.let { add("coordinate-precision", "a coordinate has more than two decimals (${it.groupValues[2]})") }
        val ev = r.obj("evidence")
        if (ev != null) {
            if (ev.arr("supporting").any { (it.str("text") ?: "").startsWith("Freezing level") && (it.str("text") ?: "").contains("above the app's favourable limit") } ||
                ev.arr("limiting").any { (it.str("text") ?: "").startsWith("Freezing level") && (it.str("text") ?: "").contains("at or below the app's favourable limit") })
                add("freezing-level-direction", "a freezing-level item is in the bucket opposite to its own comparison")
        }
        r.obj("time_blocks")?.arr("blocks").orEmpty().filter { it.bool("partial") == true && !(it.str("display_label") ?: "").contains("partly covered") }
            .forEach { add("partial-block-unlabelled", "block ${it.str("label")} is partly covered but not labelled so") }
        (r.obj("model_evidence") ?: r.obj("principal_ingredients"))?.arr("records").orEmpty().flatMap { it.arr("values") }
            .filter { it["value"] is Json.Obj && (it["display"] == null || it["display"] == Json.Null) }
            .forEach { add("vector-value-unformatted", "${it.str("parameter")} is a vector without speed and direction text") }
        // BOM integration rules (owner decision, 29 Dec 2026): provenance, Bureau-only links, layer separation.
        r.obj("bom_provenance")?.arr("records").orEmpty().forEach { x ->
            val missing = listOf("provider", "product_id", "layer", "reuse_terms", "shown_in").filter { x.str(it) == null } + listOf("retrieved_utc").filter { x[it] == null }
            if (missing.isNotEmpty()) add("bom-provenance-incomplete", "'${x.str("item")}' lacks ${missing.joinToString()}")
        }
        r.obj("bom_viewers")?.arr("links").orEmpty().filter { !(it.str("page") ?: "").startsWith("https://www.bom.gov.au/") }
            .forEach { add("viewer-link-off-bureau", "'${it.str("title")}' does not link to www.bom.gov.au") }
        r.obj("supplied_charts")?.arr("notes").orEmpty().filter { !(it.str("status") ?: "").startsWith("user-supplied") }
            .forEach { add("supplied-note-unflagged", "chart note ${it["number"]} is not marked as user-supplied") }
        val layers = r.obj("evidence_layers")
        if (layers != null) {
            if (layers.arr("layers").any { it.str("id") == Layer.EXTERNAL_AI.id && it.bool("included") == true }) add("external-ai-included", "the export claims to include external AI interpretation")
            val assigned = ReportBuilder.LAYER_PARTS.values.flatten().map { it.substringBefore('.') }.toSet()
            (r as? Json.Obj)?.members?.keys.orEmpty().filter { it !in ReportBuilder.METADATA_KEYS && it !in assigned }
                .forEach { add("layer-unassigned", "section '$it' is not assigned to an evidence layer") }
        }
        AtmosProfile.validate(r, ::add)
        return out
    }

    fun toJson(problems: List<Problem>, rules: Int = RULES): Json = Json.obj(
        "checked_before_rendering" to Json.Bool(true), "rules_checked" to Json.num(rules.toLong()), "passed" to Json.Bool(problems.isEmpty()),
        "problems" to Json.arr(problems.map { Json.obj("rule" to Json.Str(it.rule), "detail" to Json.Str(it.detail)) }))
}
