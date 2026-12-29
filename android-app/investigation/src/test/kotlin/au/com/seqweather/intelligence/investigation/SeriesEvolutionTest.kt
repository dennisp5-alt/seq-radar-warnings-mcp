package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.math.BigDecimal
import java.time.Instant

/** AR2 stages D and E: the local hourly series in exports, and client-side forecast evolution between stored runs. */
class SeriesEvolutionTest {
    private val t = Instant.parse("2026-12-27T09:31:00Z")
    private fun r(i: InvestigationInput, p: Profile = Profile.DEEP) = InvestigationEngine.report(i, p, t)
    private fun severeRaw(area: String = "toowoomba") = Fixtures.text("2026-12-27-series-$area", "severe")!!
    private fun sev(area: String = "toowoomba") = JsonParser.parse(severeRaw(area)) as Json.Obj

    // ---------------------------------------------------------------- stage D: the series as exported
    @Test fun everyModelEveryHourIsExportedExactlyAsSupplied() {
        val src = sev().obj("local_series")!!
        for (p in listOf(Profile.DEEP, Profile.SEVERE)) {
            val ls = r(Fixtures.series(), p).obj("local_series")!!
            assertTrue(ls.bool("available")!!)
            assertEquals(48, ls.num("hours")!!.value.toInt())
            assertEquals(src.arr("valid_utc"), ls.arr("valid_utc"))
            val models = ls.arr("models")
            assertEquals(4, models.size)
            for ((i, m) in models.withIndex()) {
                val sm = src.arr("models")[i]
                assertEquals(sm.str("resolution"), m.str("resolution"))
                assertEquals(sm.str("run_init_utc"), m.str("run_init_utc"))
                assertEquals(JsonWriter.canonical(sm["values"]!!), JsonWriter.canonical(m["values"]!!))
                assertEquals(JsonWriter.canonical(sm["lead_hours"]!!), JsonWriter.canonical(m["lead_hours"]!!))
            }
            assertTrue(ls.arr("structure_problems").isEmpty())
        }
    }

    @Test fun nativeAndInterpolatedHoursAreMarked() {
        val ls = r(Fixtures.series()).obj("local_series")!!
        val ec = ls.arr("models").first { it.str("model") == "ecmwf_ifs025" }
        assertTrue(ec.str("resolution")!!.startsWith("NII"))
        assertEquals(16, ec.obj("resolution_counts")!!.num("N")!!.value.toInt())
        val md = InvestigationEngine.render(r(Fixtures.series()), Format.MARKDOWN)
        assertTrue(md.contains("## Local hourly series at the place (descriptive model output)"))
        assertTrue(md.contains("### CAPE (J/kg) — every hour"))
        val capeRows = md.substringAfter("### CAPE (J/kg) — every hour").substringBefore("###").lines().count { it.startsWith("| ") && !it.startsWith("| Valid") && !it.startsWith("| ---") }
        assertEquals(48, capeRows)
        assertTrue(md.contains("*"))
    }

    /** Owner exception (29 Dec 2026): curated places may show grid coordinates rounded to 0.01°, never more precise ones. */
    @Test fun gridCoordinatesNeverReachAnExportMorePreciselyThan001Degrees() {
        val coords = (sev().obj("local_series")!!.arr("models").flatMap { m -> listOf(m.obj("grid")!!.num("latitude")!!.value, m.obj("grid")!!.num("longitude")!!.value) } +
            listOf(sev().obj("local_series")!!.num("latitude")!!.value, sev().obj("local_series")!!.num("longitude")!!.value))
            .filter { it.stripTrailingZeros().scale() > 2 }.map { it.toPlainString() }
        for (p in Profile.entries) for (f in Format.entries) {
            val text = InvestigationEngine.export(Fixtures.series(), p, f, t).content
            for (c in coords) assertFalse("$p/$f contains $c", Regex("(?<![0-9.])" + Regex.escape(c) + "(?![0-9])").containsMatchIn(text))
        }
    }

    @Test fun withoutTheSeriesTheExportSaysSo() {
        val ls = r(Fixtures.pr61Full()).obj("local_series")!!
        assertFalse(ls.bool("available")!!)
        assertTrue(ls.str("note")!!.contains("not deployed"))
        assertTrue(InvestigationEngine.render(r(Fixtures.series(), Profile.STANDARD), Format.MARKDOWN).contains("A local hourly series for every model at the place is in this snapshot"))
    }

    @Test fun seriesExportsPassBothAudits() {
        for (i in listOf(Fixtures.series("toowoomba"), Fixtures.series("mooloolah"))) for (p in Profile.entries) {
            val rep = r(i, p)
            assertEquals(emptySet<String>(), ExportAudit.defects(rep))
            assertEquals(emptySet<String>(), ExportAudit.contradictions(rep, InvestigationEngine.render(rep, Format.MARKDOWN)))
        }
    }

    // ---------------------------------------------------------------- stage E: evolution between stored runs
    /** A synthetic earlier payload made from the capture: earlier runs, window one hour earlier, CAPE +100 everywhere. Test data only. */
    private fun previous(transform: (Json.Obj) -> Unit = {}): String {
        val s = sev()
        val ls = s.obj("local_series") as Json.Obj
        val valid = ls.arr("valid_utc").map { Instant.parse((it as Json.Str).value).minusSeconds(3600).toString() }
        val m = LinkedHashMap(ls.members)
        m["valid_utc"] = Json.arr(valid.map { Json.Str(it) })
        m["models"] = Json.arr(ls.arr("models").map { mod ->
            val mm = LinkedHashMap((mod as Json.Obj).members)
            mm["run_init_utc"] = Json.Str("2026-12-26T18:00:00.000Z")
            // The earlier window starts one hour earlier: shift every array one place (index k now means valid_utc[k] − 1 h).
            val vals = LinkedHashMap((mod.obj("values") as Json.Obj).members)
            for ((k, arr) in vals) { val items = (arr as Json.Arr).items; vals[k] = Json.arr(listOf(Json.Null) + items.dropLast(1).map { x ->
                if (k == "cape" && x is Json.Num) Json.num(x.value.subtract(BigDecimal(100))) else x }) }
            mm["values"] = Json.Obj(vals)
            Json.Obj(mm)
        })
        val root = LinkedHashMap(s.members); root["local_series"] = Json.Obj(m)
        root["checked_utc"] = Json.Str("2026-12-27T03:00:00.000Z") // the stored snapshot is older
        val out = Json.Obj(root); transform(out)
        return JsonWriter.pretty(out)
    }

    private fun ev(prev: String?) = r(Fixtures.series(previous = prev)).obj("forecast_evolution")!!

    @Test fun noStoredEvidenceMeansNoComparison() {
        val e = ev(null)
        assertFalse(e.bool("available")!!)
        assertTrue(e.str("note")!!.contains("No earlier model evidence is stored on this device"))
        assertTrue(e.str("run_to_run_claims")!!.startsWith("disabled"))
    }

    @Test fun aChangedReportedRunIsNotAttributedWithoutPerValueProvenance() {
        val e = ev(previous())
        assertTrue(e.bool("available")!!)
        assertTrue(e.str("run_to_run_claims")!!.startsWith("disabled"))
        val byModel = e.arr("models").associateBy { it.str("model") }
        for (m in e.arr("models")) {
            assertEquals(m.str("model")!!, "uncertain_run_provenance", m.str("category"))
            assertTrue(m.str("reason")!!.contains("not attributed to the new run"))
            assertEquals("2026-12-26T18:00:00.000Z", m.str("previous_reported_run_utc"))
            assertEquals(47, m.num("common_valid_hours")!!.value.toInt())
            val cape = m.arr("changes").first { it.str("parameter") == "cape" }
            assertEquals(0, BigDecimal(100).compareTo(cape.num("mean_change_current_minus_previous")!!.value))
            assertEquals(0, BigDecimal(100).compareTo(cape.num("largest_change")!!.value))
            assertEquals(47, cape.num("compared_hours")!!.value.toInt())
            assertTrue(cape.num("native_hours_compared")!!.value.toInt() <= 47)
        }
        assertEquals("verified", byModel["ecmwf_ifs025"]!!.obj("grid_identity")!!.str("status"))
        assertEquals("same verified grid cell", byModel["ecmwf_ifs025"]!!.arr("changes")[0].str("exactness"))
        assertEquals("uncertain", byModel["ncep_gfs_seamless"]!!.obj("grid_identity")!!.str("status"))
        assertTrue(byModel["ncep_gfs_seamless"]!!.arr("changes").all { it.str("exactness") == "indicative: grid identity uncertain" })
        assertTrue(JsonWriter.canonical(e).let { !it.contains("revision") || it.contains("never as a model-run revision") })
    }

    @Test fun incompatibleRecordsAreListedNotCompared() {
        val e = ev(previous { root ->
            val ls = root.obj("local_series") as Json.Obj
            val dict = ls.obj("dictionary") as Json.Obj
            dict.members["dew_point"] = Json.Obj(LinkedHashMap((dict.obj("dew_point") as Json.Obj).members).apply { put("unit", Json.Str("°F")) })
            dict.members["model_rain"] = Json.Obj(LinkedHashMap((dict.obj("model_rain") as Json.Obj).members).apply { put("temporal", Json.Str("sum over the preceding 3 hours")) })
            val models = (ls["models"] as Json.Arr).items
            ((models[0] as Json.Obj).members["grid"] as Json.Obj).members["latitude"] = Json.num(BigDecimal("-27.25"))
            (ls.members as LinkedHashMap)["models"] = Json.arr(models.dropLast(1))
            ((models[1] as Json.Obj).obj("types") as Json.Obj).members["freezing_level_agl"] = Json.Str("calculated (0 °C height interpolated between 850–500 hPa, minus ground height)")
        })
        val byModel = e.arr("models").associateBy { it.str("model") }
        assertEquals("not_comparable", byModel["ecmwf_ifs025"]!!.str("category"))
        assertTrue(byModel["ecmwf_ifs025"]!!.str("reason")!!.startsWith("grid identity different"))
        assertEquals("not_comparable", byModel["ukmo_global_deterministic_10km"]!!.str("category"))
        assertTrue(byModel["ukmo_global_deterministic_10km"]!!.str("reason")!!.contains("not in the stored snapshot"))
        val gfs = byModel["ncep_gfs_seamless"]!!
        assertEquals("unit changed (°F → °C)", gfs.obj("not_comparable")!!.str("dew_point"))
        assertEquals("temporal meaning or accumulation interval changed", gfs.obj("not_comparable")!!.str("model_rain"))
        assertTrue(gfs.obj("not_comparable")!!.str("freezing_level_agl")!!.startsWith("value type changed"))
        assertTrue(gfs.arr("changes").none { it.str("parameter") in setOf("dew_point", "freezing_level_agl", "model_rain") })
    }

    @Test fun aChangedRetrievalTimeIsNeverARevision() {
        fun sameRun(change: Boolean) = previous { root ->
            val ls = root.obj("local_series") as Json.Obj
            for (m in (ls["models"] as Json.Arr).items) (m as Json.Obj).members["run_init_utc"] = Json.Str("2026-12-27T00:00:00.000Z")
            if (!change) { // identical values at identical valid times: undo the synthetic shift and CAPE offset
                val cur = sev().obj("local_series") as Json.Obj
                ls.members["valid_utc"] = cur["valid_utc"]!!
                for ((i, m) in (ls["models"] as Json.Arr).items.withIndex()) (m as Json.Obj).members["values"] = (cur["models"] as Json.Arr).items[i].obj("values")!!
            }
            for (m in (root["models"] as Json.Arr).items) (m as Json.Obj).members["fetched_utc"] = Json.Str("2026-12-27T03:00:00.000Z")
        }
        val identical = ev(sameRun(change = false))
        assertTrue(identical.arr("models").all { it.str("category") == "refetched_identical" && it.str("reason") == "fetched again; every compared value is identical" })
        val changed = ev(sameRun(change = true))
        assertTrue(changed.arr("models").all { it.str("category") == "changed_uncertain_cause" && !it.str("reason")!!.contains("revision") })
    }

    @Test fun olderOrNewerStoredEvidenceIsNeverCompared() {
        val newerRun = ev(previous { root ->
            for (m in ((root.obj("local_series") as Json.Obj)["models"] as Json.Arr).items) (m as Json.Obj).members["run_init_utc"] = Json.Str("2026-12-27T06:00:00.000Z")
        })
        assertTrue(newerRun.arr("models").all { it.str("category") == "not_comparable" && it.str("reason")!!.contains("newer run") })
        val notOlder = ev(previous { root -> root.members["checked_utc"] = Json.Str("2026-12-27T10:00:00.000Z") })
        assertTrue(notOlder.arr("models").all { it.str("category") == "not_comparable" && it.str("reason")!!.contains("is not older") })
        val method = ev(previous { root -> root.members["version"] = Json.Str("0.9.0-experimental") })
        assertTrue(method.arr("models").all { it.str("category") == "not_comparable" && it.str("reason")!!.startsWith("calculation method version changed") })
    }

    @Test fun perValueRunProvenanceEnablesVerifiedRunCategories() {
        fun tag(root: Json.Obj) { (root.obj("local_series") as Json.Obj).members["run_provenance"] = Json.Str("per value (synthetic test data)") }
        val cur = sev().also { tag(it) }
        val i = Fixtures.series(previous = previous { tag(it) }).let { base ->
            base.copy(feeds = base.feeds.map { f -> if (f.kind == FeedKind.SEVERE) f.copy(payloadJson = JsonWriter.pretty(cur)) else f })
        }
        val e = r(i).obj("forecast_evolution")!!
        assertTrue(e.str("run_to_run_claims")!!.startsWith("enabled"))
        assertTrue(e.arr("models").all { it.str("category") == "verified_new_run" })
    }

    @Test fun storedEvidenceIsPartOfTheEvidenceHashAndPassesTheAudits() {
        assertNotEquals(ReportBuilder.evidenceHash(Fixtures.series()), ReportBuilder.evidenceHash(Fixtures.series(previous = previous())))
        for (p in Profile.entries) {
            val rep = r(Fixtures.series(previous = previous()), p)
            assertEquals(emptySet<String>(), ExportAudit.contradictions(rep, InvestigationEngine.render(rep, Format.MARKDOWN)))
        }
        val md = InvestigationEngine.render(r(Fixtures.series(previous = previous())), Format.MARKDOWN)
        assertTrue(md.contains("## Snapshot changes between stored and current model evidence (on this device)"))
        assertTrue(md.contains(": originating run of the values not verified"))
    }
}
