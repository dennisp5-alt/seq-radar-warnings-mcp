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

    @Test fun gridCoordinatesNeverReachAnExport() {
        val coords = sev().obj("local_series")!!.arr("models").flatMap { m -> listOf(m.obj("grid")!!.num("latitude")!!.value, m.obj("grid")!!.num("longitude")!!.value) }
            .map { it.toPlainString() } + listOf(sev().obj("local_series")!!.num("latitude")!!.value.toPlainString(), sev().obj("local_series")!!.num("longitude")!!.value.toPlainString())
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
        val out = Json.Obj(root); transform(out)
        return JsonWriter.pretty(out)
    }

    private fun ev(prev: String?) = r(Fixtures.series(previous = prev)).obj("forecast_evolution")!!

    @Test fun noStoredEvidenceMeansNoComparison() {
        val e = ev(null)
        assertFalse(e.bool("available")!!)
        assertTrue(e.str("note")!!.contains("No earlier model evidence is stored on this device"))
    }

    @Test fun aNewRunIsComparedOnlyAtCommonValidHoursWithExactChanges() {
        val e = ev(previous())
        assertTrue(e.bool("available")!!)
        for (m in e.arr("models")) {
            assertEquals(m.str("model")!!, "new forecast run", m.str("relation"))
            assertEquals("2026-12-26T18:00:00.000Z", m.str("previous_run_init_utc"))
            assertEquals(47, m.num("common_valid_hours")!!.value.toInt())
            val cape = m.arr("changes").first { it.str("parameter") == "cape" }
            // Previous CAPE at a valid time = current CAPE there − 100 (shifted back by one hour, at the same valid time).
            assertEquals(0, BigDecimal(100).compareTo(cape.num("mean_change_current_minus_previous")!!.value))
            assertEquals(0, BigDecimal(100).compareTo(cape.num("largest_change")!!.value))
            assertEquals(47, cape.num("compared_hours")!!.value.toInt())
            val t2 = m.arr("changes").first { it.str("parameter") == "temperature" }
            assertEquals(0, BigDecimal.ZERO.compareTo(t2.num("largest_change")!!.value))
        }
    }

    @Test fun incompatibleRecordsAreListedNotCompared() {
        val e = ev(previous { root ->
            val ls = root.obj("local_series") as Json.Obj
            (ls.obj("dictionary") as Json.Obj).members["dew_point"] = Json.obj("unit" to Json.Str("°F"), "type" to Json.Str("direct"), "layer" to Json.Str("2 m"))
            val models = (ls["models"] as Json.Arr).items
            ((models[0] as Json.Obj).members["grid"] as Json.Obj).members["latitude"] = Json.num(BigDecimal("-27.25"))
            (ls.members as LinkedHashMap)["models"] = Json.arr(models.dropLast(1))
            ((models[1] as Json.Obj).obj("types") as Json.Obj).members["freezing_level_agl"] = Json.Str("calculated (0 °C height interpolated between 850–500 hPa, minus ground height)")
        })
        val byModel = e.arr("models").associateBy { it.str("model") }
        assertEquals("not comparable", byModel["ecmwf_ifs025"]!!.str("relation"))
        assertTrue(byModel["ecmwf_ifs025"]!!.str("reason")!!.contains("different grid point"))
        assertEquals("not comparable", byModel["ukmo_global_deterministic_10km"]!!.str("relation"))
        assertTrue(byModel["ukmo_global_deterministic_10km"]!!.str("reason")!!.contains("not in the stored previous series"))
        val gfs = byModel["ncep_gfs_seamless"]!!
        assertEquals("unit changed (°F → °C)", gfs.obj("not_comparable")!!.str("dew_point"))
        assertTrue(gfs.obj("not_comparable")!!.str("freezing_level_agl")!!.startsWith("value type changed"))
        assertTrue(gfs.arr("changes").none { it.str("parameter") == "dew_point" || it.str("parameter") == "freezing_level_agl" })
    }

    @Test fun sameRunFetchedAgainIsARevisionAndANewerStoredRunIsNotCompared() {
        val same = ev(previous { root ->
            val ls = root.obj("local_series") as Json.Obj
            for (m in (ls["models"] as Json.Arr).items) (m as Json.Obj).members["run_init_utc"] = Json.Str("2026-12-27T00:00:00.000Z")
            for (m in (root["models"] as Json.Arr).items) (m as Json.Obj).members["fetched_utc"] = Json.Str("2026-12-27T08:00:00.000Z")
        })
        assertTrue(same.arr("models").all { it.str("relation") == "same run, fetched again (any difference is a revision of the same run)" })
        val newer = ev(previous { root ->
            for (m in ((root.obj("local_series") as Json.Obj)["models"] as Json.Arr).items) (m as Json.Obj).members["run_init_utc"] = Json.Str("2026-12-27T06:00:00.000Z")
        })
        assertTrue(newer.arr("models").all { it.str("relation") == "not comparable" && it.str("reason")!!.contains("newer run") })
    }

    @Test fun storedEvidenceIsPartOfTheEvidenceHashAndPassesTheAudits() {
        assertNotEquals(ReportBuilder.evidenceHash(Fixtures.series()), ReportBuilder.evidenceHash(Fixtures.series(previous = previous())))
        for (p in Profile.entries) {
            val rep = r(Fixtures.series(previous = previous()), p)
            assertEquals(emptySet<String>(), ExportAudit.contradictions(rep, InvestigationEngine.render(rep, Format.MARKDOWN)))
        }
        val md = InvestigationEngine.render(r(Fixtures.series(previous = previous())), Format.MARKDOWN)
        assertTrue(md.contains("## Forecast evolution between model runs (stored on this device)"))
        assertTrue(md.contains(": new forecast run"))
    }
}
