package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.Instant

/**
 * Audit rules for any exported report (inv-1 or inv-2). Each rule is one defect found in Acceptance Review 1.
 * Test code only: it inspects exports, it never changes them.
 */
object ExportAudit {
    fun defects(r: Json): Set<String> {
        val out = HashSet<String>()
        val w = r.obj("official_warnings")
        val allWarnings = listOf("matched", "possible", "other", "relevant", "other_current_or_unverifiable", "not_current").flatMap { w?.arr(it).orEmpty() }
        val ref = Fmt.instant(r.str("snapshot_reference_utc"))
        // 1. Queensland Government alerts under a BOM-only source label, or without an issuer.
        val qld = allWarnings.filter { "disaster.qld.gov.au" in (it.str("url") ?: "") || "qld-gov" in (it.str("feed") ?: "") }
        if (qld.isNotEmpty() && (w?.str("source")?.contains("Bureau of Meteorology") == true && w.str("source")?.contains("Queensland") != true ||
                qld.any { it.str("issuer") == null || it.str("issuer")!!.contains("Bureau") })) out += "qld-alert-attributed-to-bom"
        // 2. Expired entries listed without a currency judgement at the snapshot time.
        if (allWarnings.any { x -> val e = x.str("expires")?.let { runCatching { java.time.OffsetDateTime.parse(it).toInstant() }.getOrNull() }
                e != null && ref != null && e.isBefore(ref) && x.str("currency") != "not current" }) out += "expired-warning-without-currency"
        // 3. A most-supportive pick labelled "local".
        val records = listOf("model_evidence", "principal_ingredients").flatMap { r.obj(it)?.arr("records").orEmpty() }
        if (records.any { it.str("role") == "local" && it.str("selection") != "local_evidence" }) out += "pick-labelled-local"
        // 4. A provider value adjusted for ground height labelled "direct".
        if (records.any { rec -> rec.arr("values").any { it.str("status") == "direct" && (it.str("method") ?: "").contains("minus ground height") } }) out += "adjusted-value-labelled-direct"
        // 5. Freshness claimed for feeds that have no freshness rule.
        val noRule = r.arr("sources").any { it.str("freshness") == "no app freshness rule" || it.str("freshness")?.startsWith("age only") == true }
        if (noRule && r.obj("completeness")?.str("summary")?.contains("within the app's freshness rules") == true) out += "freshness-claimed-without-rule"
        // 6. A CIN spread computed on signed values.
        if (r.obj("local_spread")?.arr("items").orEmpty().any { it.str("parameter") == "cin" && it.str("quantity")?.startsWith("|CIN|") != true }) out += "cin-spread-signed"
        // 7. Worker support count shown without its definition.
        if (r.obj("app_assessment")?.arr("hazards").orEmpty().any { it["models_agreeing"] != null && it.obj("worker_support_count") == null }) out += "support-count-without-definition"
        // 8. Freezing-level heights without an AGL/ASL reference.
        if (records.any { rec -> rec.arr("values").any { it.str("parameter") == "freezing_level_agl" && it.str("height_reference") == null } }) out += "height-without-reference"
        return out
    }

    /**
     * Semantic contradictions (Acceptance Review 2): statements in one export that cannot all be true, or absence
     * presented as evidence. [markdown] is the rendered Markdown of the same report, when available.
     */
    fun contradictions(r: Json, markdown: String? = null): Set<String> {
        val out = HashSet<String>()
        val comp = r.obj("completeness")
        val sources = r.arr("sources")
        val w = r.obj("official_warnings")
        val missing = comp?.arr("missing_feeds").orEmpty() + comp?.arr("unreadable_feeds").orEmpty()
        val staleReq = sources.filter { it.str("freshness") == "stale" && it.str("feed") in comp?.arr("required_feeds").orEmpty().mapNotNull { x -> (x as? Json.Str)?.value } }
        // A. Completeness claimed while required feeds are missing, unreadable or stale.
        val claimsComplete = comp?.bool("complete") == true || (comp?.str("complete_means")?.startsWith("Every required feed is cached") == true) ||
            (markdown != null && Regex("(?m)^Every required feed is cached, readable and not stale").containsMatchIn(markdown))
        if (claimsComplete && (missing.isNotEmpty() || staleReq.isNotEmpty())) out += "completeness-contradiction"
        // B. A missing or unread warning feed presented as "no warnings".
        val wRow = sources.firstOrNull { it.str("feed") == "warnings" }
        val feedRead = w?.obj("source")?.bool("warning_feed_read") ?: (wRow?.str("availability") ?: wRow?.str("freshness")).let { it == "cached" || it == "fresh" }
        val summary = w?.str("summary") ?: ""
        val saysNone = Regex("(?i)\\bno (active|current)[^.]*warning[^.]*matched|relevant to this place: none").containsMatchIn(summary + " " + (markdown ?: ""))
        if (!feedRead && saysNone && !summary.contains("not confirmation")) out += "unavailable-warnings-as-none"
        if (w?.obj("source")?.bool("absence_confirmed") == true || w?.obj("source")?.bool("confirms_no_warnings_exist") == true) out += "absence-confirmed"
        // C. The evidence map says the warning feed was read while it is not cached or unread.
        if (comp?.obj("evidence")?.bool("official warning feed read") == true && !feedRead) out += "warning-evidence-contradiction"
        // D. Counts that disagree with their lists.
        for ((list, count) in listOf("other_current_or_unverifiable" to "other_current_or_unverifiable_count", "not_current" to "not_current_count")) {
            val l = w?.get(list) as? Json.Arr; val n = w?.num(count)?.value?.toInt()
            if (l != null && n != null && l.items.size != n) out += "warning-count-mismatch"
        }
        // E. A local common-hour basis without local records, or local records labelled from evidence[].
        val me = r.obj("model_evidence") ?: r.obj("principal_ingredients")
        if (me?.obj("alignment")?.str("basis") == "local_common_hour" && me.arr("records").none { it.str("role") == "local_common_hour" }) out += "local-basis-without-local-records"
        // F. Rendered output: unexplained empty tables and placeholder runs.
        if (markdown != null) {
            val lines = markdown.lines()
            for (i in 0 until lines.size - 1) if (lines[i].startsWith("| ") && lines[i + 1].startsWith("| --- ") && (i + 2 >= lines.size || !lines[i + 2].startsWith("| ")))
                out += "empty-table"
            if (Regex("— \\(\\)|window — to —|: —, issued —|Today's window — —").containsMatchIn(markdown)) out += "unexplained-placeholder"
        }
        return out
    }
}

class CorrectionsTest {
    private val t = Instant.parse("2026-12-27T04:11:00Z")
    private fun deep(i: InvestigationInput = Fixtures.toowoomba()) = InvestigationEngine.report(i, Profile.DEEP, t)
    private fun out(name: String) = JsonParser.parse(File(Fixtures.ROOT.parentFile, "output-fixtures/$name").readText())

    // ---------------------------------------------------------------- C10: output-level fixtures and the audit
    @Test fun auditDetectsTheReviewedDefectsInThePreCorrectionExports() {
        val pre1410 = ExportAudit.defects(out("2026-12-27T0410Z-toowoomba-deep-engine-1.0.0.json"))
        assertEquals(setOf("qld-alert-attributed-to-bom", "expired-warning-without-currency", "pick-labelled-local", "adjusted-value-labelled-direct",
            "freshness-claimed-without-rule", "cin-spread-signed", "support-count-without-definition", "height-without-reference"), pre1410)
        val phone1724 = ExportAudit.defects(out("2026-12-27T0724Z-toowoomba-deep-phone-engine-1.0.0.json"))
        assertEquals(setOf("qld-alert-attributed-to-bom", "expired-warning-without-currency", "pick-labelled-local", "adjusted-value-labelled-direct",
            "freshness-claimed-without-rule", "support-count-without-definition", "height-without-reference"), phone1724)
    }

    @Test fun correctedEngineOutputOfTheSameRawCapturePassesTheAudit() {
        for (i in listOf(Fixtures.toowoomba(), Fixtures.mooloolah(), Fixtures.pr61())) for (p in Profile.entries)
            assertEquals("$p", emptySet<String>(), ExportAudit.defects(InvestigationEngine.report(i, p, t)))
    }

    @Test fun phoneExportHasNoCoordinatesOrPersonalData() {
        val text = File(Fixtures.ROOT.parentFile, "output-fixtures/2026-12-27T0724Z-toowoomba-deep-phone-engine-1.0.0.json").readText()
        assertFalse(Regex("\"(latitude|longitude)\"").containsMatchIn(text))
        assertFalse(Regex("(?i)(android_id|imei|account|password|token|api[_-]?key)").containsMatchIn(text))
    }

    // ---------------------------------------------------------------- C1: warnings by relevance, currency and issuer
    @Test fun warningsAreSeparatedByIssuerRelevanceAndCurrency() {
        val w = deep().obj("official_warnings")!!
        assertTrue(w.str("title")!!.contains("Queensland Government"))
        assertEquals("6", JsonWriter.canonical(w.obj("issuers")!!["Bureau of Meteorology"]!!))
        assertEquals("2", JsonWriter.canonical(w.obj("issuers")!!["Queensland Government disaster-warning feed"]!!))
        val notCurrent = w.arr("not_current")
        assertEquals(3, notCurrent.size) // two expired Queensland alerts and one final BOM flood warning
        val qld = notCurrent.filter { it.str("issuer") == "Queensland Government disaster-warning feed" }
        assertEquals(2, qld.size)
        assertTrue(qld.all { it.str("currency_basis")!!.startsWith("past its stated expiry") && it.str("expires") != null && it.str("source_validity") == "past_stated_expiry" })
        assertTrue(notCurrent.any { it.str("issuer") == "Bureau of Meteorology" && it.str("currency_basis")!!.startsWith("final or cancellation") })
        val other = w.arr("other_current_or_unverifiable")
        assertEquals(5, other.size)
        assertTrue(other.all { it.str("currency") == "not verifiable" && it.str("issuer") == "Bureau of Meteorology" })
        assertTrue(w.arr("relevant").isEmpty())
    }

    @Test fun currencyIsJudgedAtTheSnapshotReferenceTime() {
        val warnings = """{"status":"feed_retrieved","feed_ok":true,"warnings":[{"title":"Severe Thunderstorm Warning","relevance":"town_named",
            "issued_utc":"2026-12-27T03:00:00Z","expires":"2026-12-27T15:00:00+10:00","source":"https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml","active":true}]}"""
        fun cur(ref: String) = InvestigationEngine.report(Fixtures.toowoomba(reference = Instant.parse(ref), override = mapOf(FeedKind.WARNINGS to warnings)), Profile.STANDARD, t)
            .obj("official_warnings")!!.arr("relevant")[0].str("currency")
        assertEquals("current", cur("2026-12-27T04:59:00Z"))
        assertEquals("not current", cur("2026-12-27T05:01:00Z"))
        // A relevant warning stays in the relevant group whatever its currency.
        assertEquals("Severe Thunderstorm Warning", InvestigationEngine.report(Fixtures.toowoomba(reference = Instant.parse("2026-12-27T05:01:00Z"),
            override = mapOf(FeedKind.WARNINGS to warnings)), Profile.DEEP, t).obj("official_warnings")!!.arr("relevant")[0].str("title"))
    }

    @Test fun issuerComesFromTheSourceAddress() {
        assertEquals("Bureau of Meteorology", ReportBuilder.issuer("https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml", null))
        assertEquals("Queensland Government disaster-warning feed", ReportBuilder.issuer("https://publiccontent-gis-psba-qld-gov-au.s3.ap-southeast-2.amazonaws.com/x.xml", null))
        assertEquals("Queensland Government disaster-warning feed", ReportBuilder.issuer(null, "https://www.disaster.qld.gov.au/"))
        assertEquals("issuer not identified", ReportBuilder.issuer("https://example.org/feed", null))
    }

    // ---------------------------------------------------------------- C2, C3: evidence categories and continuity
    @Test fun picksAreNeverLabelledLocalAndCoincidenceIsExplained() {
        val r = deep()
        val me = r.obj("model_evidence")!!
        assertTrue(me.arr("records").none { it.str("role") == "local_common_hour" })
        assertEquals(2, me.arr("records").count { it.str("role") == "pick_at_place" })
        val al = me.obj("alignment")!!
        assertEquals("coincident_picks", al.str("basis"))
        assertTrue(al.str("text")!!.contains("selectively sampled") && al.str("text")!!.contains("does not establish representative"))
        assertTrue(me.obj("categories")!!.str("local_common_hour")!!.startsWith("not in this feed"))
        for (f in Format.entries) assertFalse(InvestigationEngine.export(Fixtures.toowoomba(), Profile.DEEP, f, t).content.contains("LOCAL"))
        val std = InvestigationEngine.report(Fixtures.toowoomba(), Profile.STANDARD, t).obj("principal_ingredients")!!
        assertEquals("Most-supportive model picks at Toowoomba", std.str("heading"))
    }

    @Test fun everyRecordCarriesAComparisonKeyAndTheContinuityRules() {
        val me = deep().obj("model_evidence")!!
        assertTrue(me.arr("records").all { Regex(".+ \\| run .+ \\| valid .+ \\| .+").matches(it.str("comparison_key")!!) })
        val c = me.str("continuity")!!
        assertTrue(c.contains("forecast evolution between runs (a legitimate comparison)") && c.contains("a different selection, not a change in the forecast"))
    }

    // ---------------------------------------------------------------- C4: agreement scope
    @Test fun workerSupportCountIsExplainedAndDistributionsReported() {
        val hz = deep().obj("app_assessment")!!.arr("hazards")
        val dev = hz.first { it.str("id") == "development" }
        assertEquals("4", JsonWriter.canonical(dev.obj("worker_support_count")!!["value"]!!))
        assertTrue(dev.obj("worker_support_count")!!.str("definition")!!.contains("AT LEAST"))
        assertEquals(2, (dev.obj("regional_class_distribution") as Json.Obj).members.size)
        assertEquals("3 of 4 classified models show exactly the combined class 'Some supportive ingredients'", dev.str("exact_label_matches"))
        assertTrue(dev.str("local_common_hour_agreement")!!.startsWith("not assessed"))
        val rain = hz.first { it.str("id") == "rain" }
        assertEquals(2, rain.arr("insufficient_information").size)
    }

    // ---------------------------------------------------------------- C5, C6: CIN magnitude and comparability
    @Test fun cinSpreadUsesMagnitudesAndKeepsSignedValues() {
        val cin = deep().obj("local_spread")!!.arr("items").first { it.str("parameter") == "cin" }
        assertTrue(cin.str("quantity")!!.startsWith("|CIN|"))
        assertEquals("32", JsonWriter.canonical(cin["min"]!!)); assertEquals("93", JsonWriter.canonical(cin["max"]!!)); assertEquals("61", JsonWriter.canonical(cin["range"]!!))
        assertEquals(listOf("NOAA GFS 32", "UK Met Office Global 10 km -93"), cin.arr("signed_values").map { (it as Json.Str).value })
        assertTrue(cin.str("comparability")!!.contains("sign conventions differ"))
        // The records keep the original signed values.
        val ukmo = deep().obj("model_evidence")!!.arr("records").first { it.str("model") == "ukmo_global_deterministic_10km" && it.str("role") == "pick_at_place" }
        assertEquals("-93", JsonWriter.canonical(ukmo.arr("values").first { it.str("parameter") == "cin" }["value"]!!))
    }

    @Test fun noCinSpreadWhenSignConventionsAreNotEstablished() {
        val raw = Fixtures.text("2026-12-27-toowoomba", "severe")!!.replace("signed as supplied by the provider; cap strength uses the magnitude", "as supplied")
        val items = deep(Fixtures.toowoomba(override = mapOf(FeedKind.SEVERE to raw))).obj("local_spread")!!.arr("items")
        assertTrue(items.none { it.str("parameter") == "cin" })
    }

    @Test fun comparabilityAndHeightReferencesAreStated() {
        val r = deep()
        val fz = r.obj("local_spread")!!.arr("items").first { it.str("parameter") == "freezing_level_agl" }
        assertTrue(fz.str("comparability")!!.startsWith("methods differ"))
        val cape = r.obj("local_spread")!!.arr("items").first { it.str("parameter") == "cape" }
        assertTrue(cape.str("comparability")!!.contains("parcel definition"))
        val v = r.obj("model_evidence")!!.arr("records").flatMap { it.arr("values") }.first { it.str("parameter") == "freezing_level_agl" }
        assertEquals(AGL, v.str("height_reference"))
        assertEquals(ASL, r.obj("atmosphere")!!.obj("field_info")!!.obj("freezing_level_m")!!.str("height_reference"))
        assertTrue(r.obj("evidence")!!.arr("limitation").any { it.str("text")!!.contains("(AGL)") && it.str("text")!!.contains("(ASL)") })
    }

    // ---------------------------------------------------------------- C7, C8, C9
    @Test fun observationComparisonMetadataIsStatedOrMarkedUnavailable() {
        val st = deep().obj("observations")!!.arr("regional_stations").first()
        val mc = st.obj("model_comparison")!!
        assertEquals("Toowoomba", mc.str("point"))
        assertEquals("not supplied by the source", mc.str("valid_time"))
        assertEquals("not supplied by the source", mc.str("station_to_point_distance_km"))
        assertTrue(mc.arr("models").all { it.str("model_run_init_utc") != null })
        assertEquals("2026-12-26T18:00:00.000Z", mc.arr("models").first { it.str("model") == "ecmwf_ifs025" }.str("model_run_init_utc"))
    }

    @Test fun windIsSplitIntoDirectionAndSpeed() {
        val st = deep().obj("observations")!!.arr("regional_stations").first { it.str("station") == "Toowoomba" }
        assertEquals("ESE", st.str("wind_direction")); assertEquals("4", JsonWriter.canonical(st["wind_kmh"]!!)); assertEquals("ESE 4 km/h", st.str("wind_as_supplied"))
    }

    @Test fun adjustedProviderValuesAreDerivedAndFreshnessIsNotOverclaimed() {
        val r = deep()
        val gfsFz = r.obj("model_evidence")!!.arr("records").filter { it.str("model") == "ncep_gfs_seamless" }.flatMap { it.arr("values") }
            .first { it.str("parameter") == "freezing_level_agl" }
        assertEquals("derived", gfsFz.str("status")); assertEquals("direct", gfsFz.str("source_type"))
        val warnings = r.arr("sources").first { it.str("feed") == "warnings" }
        assertTrue(warnings.str("freshness")!!.startsWith("age only"))
        assertFalse(r.obj("completeness")!!.str("summary")!!.contains("within the app's freshness rules"))
        assertTrue(r.obj("completeness")!!.str("summary")!!.contains("age shown only, no freshness rule"))
        assertTrue(r.obj("completeness")!!.obj("evidence")!!.bool("local common-hour model evidence (Worker local_evidence)") == false)
    }

    @Test fun productsAreNotPresentedAsEquivalentMeasurements() {
        val f = deep().obj("forecasts")!!.str("note")!!
        assertTrue(f.contains("different products") && f.contains("not like-for-like"))
    }

    @Test fun currentProductionAndPr61PayloadsBothWork() {
        // Current production shape (no local_evidence) and the PR #61 shape (local_evidence) in every profile and format.
        for (i in listOf(Fixtures.toowoomba(), Fixtures.pr61())) for (p in Profile.entries) for (f in Format.entries)
            assertTrue(InvestigationEngine.export(i, p, f, t).content.isNotBlank())
        assertEquals("local_common_hour", InvestigationEngine.report(Fixtures.pr61(), Profile.SEVERE, t).obj("model_evidence")!!.obj("alignment")!!.str("basis"))
    }
}
