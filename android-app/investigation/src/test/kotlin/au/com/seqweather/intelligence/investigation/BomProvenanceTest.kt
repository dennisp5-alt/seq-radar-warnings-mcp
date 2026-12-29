package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Owner decision "BOM integration and source attribution" (29 Dec 2026): every Bureau-derived item carries provenance, the
 * Bureau's information stays apart from model guidance and the app's own diagnostics and interpretation, chart viewers are
 * links only, and user chart notes are recorded as user-supplied. Deterministic fixtures only; nothing is fetched.
 */
class BomProvenanceTest {
    private fun r(i: InvestigationInput, p: Profile = Profile.DEEP) = ReportBuilder.build(i, p, null)
    private val allInputs = listOf(Fixtures.toowoomba(), Fixtures.mooloolah(), Fixtures.pr61Full("toowoomba"), Fixtures.pr61Full("mooloolah"),
        Fixtures.series("toowoomba"), Fixtures.series("mooloolah"))

    @Test fun everyBomItemInTheSnapshotHasProvenance() {
        val rep = r(Fixtures.toowoomba())
        val recs = rep.obj("bom_provenance")!!.arr("records")
        fun rec(product: String) = recs.first { it.str("product_id") == product }
        for (p in listOf("IDQ11295", "IDQ10606", "IDZ00056", "IDQ60901")) {
            val x = rec(p)
            assertEquals(BomSources.PROVIDER, x.str("provider"))
            assertEquals("official_bom", x.str("layer"))
            assertTrue(p, x.str("retrieved_utc") != null && x.str("freshness") != null)
            assertTrue(p, rep.obj("bom_provenance")!!.obj("terms")!!.str(x.str("reuse_terms")!!)!!.contains("personal use"))
            assertTrue(p, x.str("source_page")!!.startsWith("https://www.bom.gov.au/"))
            assertTrue(p, x.str("shown_in") != null)
        }
        assertEquals("2026-12-27T03:30:00Z", rec("IDQ60901").str("observed_utc"))
        assertEquals("https://reg.bom.gov.au/fwo/IDQ60901/IDQ60901.95551.json", rec("IDQ60901").str("source_feed"))
        assertTrue(rec("IDQ11295").str("published_local")!!.startsWith("2026-12-27T11:18"))
        assertEquals("observation", rec("IDQ60901").str("kind")); assertEquals("official_forecast", rec("IDQ11295").str("kind"))
        // Model and level are stated, as not applicable, so a reader never assumes a Bureau forecast is model output.
        assertEquals("not applicable", rec("IDQ11295").str("model"))
        assertEquals("surface station", rec("IDQ60901").str("level"))
        // Each Bureau warning entry carries its own product id (or says the source did not state one).
        val warn = rep.obj("official_warnings")!!
        (warn.arr("relevant") + warn.arr("other_current_or_unverifiable") + warn.arr("not_current")).filter { it.str("issuer") == BomSources.PROVIDER }
            .forEach { assertTrue(it.str("product_id") != null) }
    }

    @Test fun anyOtherBureauAddressInAPayloadIsListedNotLeftUnattributed() {
        for (i in allInputs) {
            val rep = r(i)
            val listed = rep.obj("bom_provenance")!!.arr("records").flatMap { listOfNotNull(it.str("source_page"), it.str("source_feed")) }.toSet() +
                rep.obj("official_warnings")!!.let { w -> (w.arr("relevant") + w.arr("other_current_or_unverifiable") + w.arr("not_current")).mapNotNull { it.str("url") } }
            val inPayloads = i.feeds.mapNotNull { it.payloadJson }.flatMap { Regex("https?://[a-z.]*bom\\.gov\\.au/[^\"\\s\\\\]+").findAll(it).map { m -> m.value }.toList() }.toSet()
            val missing = inPayloads - listed
            assertTrue("${i.place.id}: $missing", missing.isEmpty())
        }
    }

    @Test fun pressureTendencyIsAnAppCalculationFromBureauReadingsNotABureauProduct() {
        val rep = r(Fixtures.series("mooloolah"))
        val rec = rep.obj("bom_provenance")!!.arr("records").firstOrNull { it.str("shown_in") == "observations.place_station.pressure_tendency_3h" } ?: return
        assertEquals("app_diagnostics", rec.str("layer"))
        assertTrue(rec.str("derived_from")!!.contains("Bureau readings"))
    }

    @Test fun officialBlockHoldsOnlyBureauWordingAndTheComparisonIsLayerFour() {
        for (i in allInputs) for (p in listOf(Profile.STANDARD, Profile.DEEP)) {
            val f = r(i, p).obj("forecasts")!!
            val ob = f.obj("official_bom")!!
            assertTrue(ob["comparison_with_app"] == null && ob["comparison_rule"] == null)
            assertEquals("app_interpretation", f.obj("official_vs_app")!!.str("layer"))
        }
    }

    @Test fun fiveLayersEveryEvidenceSectionAssignedAndNoExternalAi() {
        for (i in allInputs) for (p in Profile.entries) {
            val rep = r(i, p)
            val el = rep.obj("evidence_layers")!!
            assertEquals(listOf("official_bom", "model_guidance", "app_diagnostics", "app_interpretation", "external_ai"), el.arr("layers").map { it.str("id") })
            assertFalse(el.arr("layers").last().bool("included")!!)
            assertTrue("${i.place.id} $p ${rep.obj("validation")}", rep.obj("validation")!!.bool("passed")!!)
        }
        // A section nobody assigned to a layer is caught.
        val rep = LinkedHashMap(r(Fixtures.toowoomba()).members).also { it["new_section"] = Json.obj("x" to Json.Str("y")) }
        assertTrue(Validation.validate(Json.Obj(rep)).any { it.rule == "layer-unassigned" })
    }

    @Test fun viewerLinksAreBureauPagesOnlyAndChosenForThePlace() {
        assertEquals(BomSources.CATALOGUE.size, BomSources.CATALOGUE.map { it.id }.toSet().size)
        BomSources.CATALOGUE.filter { it.access == Access.VIEWER_LINK }.forEach { assertTrue(it.id, it.page!!.startsWith("https://www.bom.gov.au/")) }
        fun ids(i: InvestigationInput) = r(i).obj("bom_viewers")!!.arr("links").map { it.str("id")!! }
        val too = ids(Fixtures.toowoomba()); val moo = ids(Fixtures.mooloolah())
        assertTrue("radar_marburg" in too && "rain_river_brisbane" in too && "radar_gympie" !in too)
        assertTrue("radar_gympie" in moo && "radar_stapylton" in moo && "rain_river_mary" in moo && "radar_marburg" !in moo)
        val far = Fixtures.toowoomba().copy(place = PlaceRef("q:longreach", "Longreach", "Central West", true))
        assertTrue(ids(far).containsAll(listOf("radar_stapylton", "radar_marburg")))
        // ACCESS charts are model guidance, never an official forecast.
        val access = r(Fixtures.toowoomba()).obj("bom_viewers")!!.arr("links").first { it.str("id") == "access_charts" }
        assertEquals("model_guidance", access.str("kind")); assertTrue(access.str("kind_label")!!.contains("not an official forecast"))
        assertTrue(r(Fixtures.toowoomba(), Profile.STANDARD)["bom_viewers"] == null)
    }

    @Test fun workerFeedsNamedInTheCatalogueAreTheOnesTheWorkerAlreadyReads() {
        val root = listOf(File("../.."), File("..")).firstOrNull { File(it, "feeds.js").isFile } ?: return
        val worker = listOf("bomforecast.js", "feeds.js", "gauges.js", "observations.js").map { File(root, it) }.filter { it.isFile }.joinToString("\n") { it.readText() }
        // The rain-gauge reader (gauges.js) is on main; a branch cut before it was added has no gauge feed to compare.
        val gauges = File(root, "gauges.js").isFile
        BomSources.CATALOGUE.filter { it.access == Access.RETRIEVED && (gauges || it.id != "rain_gauges") }.forEach { x ->
            assertTrue(x.id, x.productIds.all { worker.contains(it) })
            assertTrue(x.id, worker.contains(x.feed!!.substringBefore("<").substringBefore("IDQ60801/")))
        }
    }

    @Test fun chartNotesAreUserSuppliedValidatedAndPartOfTheEvidence() {
        val base = Fixtures.toowoomba()
        val good = SuppliedChart("access_charts", "850 hPa wind and temperature", "850 hPa", "2026-12-27T00:00Z", "2026-12-27T06:00Z", "2026-12-27T04:05Z",
            "Northeasterly flow over the coast,\nturning northwest inland")
        val bad = SuppliedChart("made_up", "", null, null, "tomorrow", null, "x")
        val noInit = SuppliedChart("access_charts", "500 hPa", "500 hPa", null, "2026-12-27T06:00Z", null, "trough west of Toowoomba")
        val rep = r(base.copy(suppliedCharts = listOf(good, bad, noInit)))
        val notes = rep.obj("supplied_charts")!!.arr("notes")
        assertEquals("user-supplied, not verified by the app", notes[0].str("status"))
        assertEquals("Northeasterly flow over the coast, turning northwest inland", notes[0].str("note"))
        assertTrue(notes[0].str("model")!!.contains("ACCESS")); assertEquals("https://www.bom.gov.au/australia/charts/", notes[0].str("page"))
        assertEquals("user-supplied, incomplete", notes[1].str("status"))
        assertTrue(notes[1].arr("problems").map { (it as Json.Str).value }.containsAll(listOf("unknown Bureau chart 'made_up'", "chart description missing", "valid_utc must be ISO 8601 UTC (e.g. 2026-12-29T06:00Z)")))
        assertTrue(notes[2].arr("problems").any { (it as Json.Str).value.contains("base (initialisation)") })
        assertTrue(rep.obj("validation")!!.bool("passed")!!)
        // Notes are evidence: they change the hash; without notes the hash is exactly the earlier one.
        assertEquals(ReportBuilder.evidenceHash(base), ReportBuilder.evidenceHash(base.copy(suppliedCharts = emptyList())))
        assertNotEquals(ReportBuilder.evidenceHash(base), ReportBuilder.evidenceHash(base.copy(suppliedCharts = listOf(good))))
        // Standard shows notes only when there are some; every format carries them.
        assertTrue(r(base, Profile.STANDARD)["supplied_charts"] == null)
        for (f in Format.entries) assertTrue(f.id, InvestigationEngine.export(base.copy(suppliedCharts = listOf(good)), Profile.STANDARD, f, base.referenceTime).content.contains("Northeasterly flow over the coast"))
    }

    @Test fun chartHeadingChecksCatchAWrongLevelAndAMissingRainfallPeriod() {
        fun problems(x: SuppliedChart) = r(Fixtures.toowoomba().copy(suppliedCharts = listOf(x))).obj("supplied_charts")!!.arr("notes")[0].arr("problems").map { (it as Json.Str).value }
        // The viewer menu said 700 hPa but the chart heading still showed 850 hPa: flagged, never filed as 700 hPa.
        assertTrue(problems(SuppliedChart("access_charts", "850 hPa relative humidity", "700 hPa", "2026-12-29T00:00Z", "2026-12-29T06:00Z", null, "moist band")).any { it.startsWith("the level (700 hPa) differs") })
        assertTrue(problems(SuppliedChart("access_charts", "700 hPa relative humidity", "700 hPa", "2026-12-29T00:00Z", "2026-12-29T06:00Z", null, "moist band")).isEmpty())
        // ACCESS rainfall is an accumulation over the period in the heading, never a rate.
        assertTrue(problems(SuppliedChart("access_charts", "MSLP and rainfall", null, "2026-12-29T00:00Z", "2026-12-29T06:00Z", null, "heavy falls on the coast")).any { it.contains("accumulation period") })
        assertTrue(problems(SuppliedChart("access_charts", "MSLP and rainfall, 3 hrly", null, "2026-12-29T00:00Z", "2026-12-29T06:00Z", null, "heavy falls")).isEmpty())
        assertTrue(problems(SuppliedChart("access_charts", "Rainfall", null, "2026-12-29T00:00Z", "2026-12-29T06:00Z", null, "6-hourly totals of 10–25 mm")).isEmpty())
    }

    @Test fun compactKeepsEveryLinkAndNamesWhatItSummarised() {
        val full = r(Fixtures.toowoomba(), Profile.SEVERE)
        val c = Compact.view(full)
        assertEquals(full.obj("bom_viewers")!!.arr("links").size, c.obj("bom_viewers")!!.arr("links").size)
        assertTrue(c.obj("bom_viewers")!!["not_collected"] == Json.Null)
        assertTrue(c.obj("export_detail")!!.arr("summarised").any { it.str("section") == "bom_viewers" })
        assertEquals(JsonWriter.canonical(full["bom_provenance"]!!), JsonWriter.canonical(c["bom_provenance"]!!))
    }

    @Test fun nothingSuggestsEndorsementOrTurnsAnAppAssessmentIntoABureauWarning() {
        for (i in allInputs) for (p in Profile.entries) for (f in Format.entries) {
            val out = InvestigationEngine.export(i, p, f, i.referenceTime).content
            for (w in listOf("endorsed by the Bureau", "approved by the Bureau", "in partnership with the Bureau", "Bureau-certified", "official app warning"))
                assertFalse("$p $f: $w", out.contains(w, ignoreCase = true))
            assertTrue(out.contains("has not reviewed, approved or endorsed"))
        }
    }

    @Test fun productIdsAreReadFromBureauAddressesOnly() {
        assertEquals("IDQ60801", BomSources.productFromUrl("https://www.bom.gov.au/products/IDQ60801/IDQ60801.94568.shtml"))
        assertEquals("IDQ11295", BomSources.productFromUrl("https://reg.bom.gov.au/fwo/IDQ11295.xml"))
        assertEquals("IDR503", BomSources.productFromUrl("https://www.bom.gov.au/products/IDR503.loop.shtml"))
        assertEquals("IDQ20885", BomSources.productFromUrl("https://www.bom.gov.au/qld/warnings/IDQ20885.html"))
        assertEquals(null, BomSources.productFromUrl("https://example.com/IDQ11295.xml"))
        assertEquals(null, BomSources.productFromUrl("https://www.bom.gov.au/qld/warnings.shtml"))
    }
}
