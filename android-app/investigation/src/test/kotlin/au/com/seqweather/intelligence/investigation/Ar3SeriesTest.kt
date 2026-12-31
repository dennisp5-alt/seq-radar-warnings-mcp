package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/**
 * Acceptance Review 3, local hourly evidence (PR #65): common-hour alignment, descriptive evolution within each day, the
 * local-series-3 fields (winds, 700 hPa moisture, the source freezing level) and series-aware terminology. Deterministic
 * fixtures only: the 27 Dec series captures and synthetic series; no provider is called.
 */
class Ar3SeriesTest {
    private val t = Instant.parse("2026-12-27T09:30:00Z")
    private fun r(i: InvestigationInput, p: Profile = Profile.DEEP) = InvestigationEngine.report(i, p, t)

    @Test fun everyModelLinesUpOnTheSameValidTimesAndTheTablesShowOneRowPerTime() {
        val input = Fixtures.series("mooloolah")
        val ls = r(input).obj("local_series")!!
        val valid = ls.arr("valid_utc").map { (it as Json.Str).value }
        val k = valid.indexOf("2026-12-28T03:00:00Z") // 13:00 AEST on 28 Dec
        assertTrue(k >= 0)
        val cape = ls.arr("models").associate { it.str("label")!! to (it.obj("values")!!.arr("cape")[k]) }
        assertEquals(4, cape.size)
        assertTrue(ls.arr("models").all { (it.obj("values")!!.arr("cape")).size == valid.size })
        assertTrue(ls.str("common_valid_times")!!.contains("No value is a maximum taken from another hour"))
        val md = InvestigationEngine.export(input, Profile.DEEP, Format.MARKDOWN, t).content
        val section = md.substringAfter("### CAPE (J/kg) — every hour").substringBefore("###")
        val row = section.lines().first { it.contains("2026-12-28T03:00:00Z") }
        for ((_, v) in cape) if (v is Json.Num) assertTrue(row, row.contains(Json.plain(v.value)))
    }

    @Test fun evolutionIsDescribedFromTheModelsOwnValuesWithoutThresholds() {
        val ev = r(Fixtures.series("mooloolah")).obj("local_series")!!.obj("evolution")!!
        assertTrue(ev.str("note")!!.contains("not confirmed storm development"))
        val items = ev.arr("items")
        assertTrue(items.isNotEmpty())
        val gfsCin = items.first { it.str("model")!!.contains("GFS") && it.str("parameter") == "cin" }
        assertEquals("|CIN| (inhibition magnitude)", items.first { it.str("parameter") == "cin" }.str("quantity"))
        for (it in items.filter { it.str("parameter") != "wind_10m" }) {
            val txt = it.str("text")!!
            assertTrue(txt, Regex("rising to|falling to|unchanged at|the same value at every hour").containsMatchIn(txt))
            assertFalse(txt, Regex("(?i)storm|likely|probab|class").containsMatchIn(txt.substringAfter(": ")))
        }
        assertTrue(gfsCin.str("text")!!.isNotBlank())
    }

    /** A synthetic one-day series: GFS weak inhibition early, increasing through the afternoon (the reviewed pattern). */
    private fun synthetic(): InvestigationInput {
        val s = JsonParser.parse(Fixtures.text("2026-12-27-series-mooloolah", "severe")!!) as Json.Obj
        val ls = s.obj("local_series") as Json.Obj
        val n = ls.arr("valid_utc").size
        fun arr(f: (Int) -> Any?) = Json.arr((0 until n).map { i -> f(i)?.let { Json.num(java.math.BigDecimal(it.toString())) } ?: Json.Null })
        (ls.members["dictionary"] as Json.Obj).members.apply {
            put("wind_10m_speed", Json.obj("unit" to Json.Str("km/h"), "type" to Json.Str("direct"), "layer" to Json.Str("10 m above ground")))
            put("wind_10m_from", Json.obj("unit" to Json.Str("°"), "type" to Json.Str("direct"), "layer" to Json.Str("10 m above ground")))
            put("freezing_level_asl", Json.obj("unit" to Json.Str("m"), "type" to Json.Str("direct or calculated"), "layer" to Json.Str("height of 0 °C"), "height_reference" to Json.Str("above mean sea level (ASL)")))
        }
        ls.members["schema"] = Json.Str("local-series-3")
        for (m in ls.arr("models").map { it as Json.Obj }) {
            val v = m.members["values"] as Json.Obj
            if (m.str("model") == "ncep_gfs_seamless") {
                // 28 Dec AEST = indices 14..37 (valid 2026-12-28T00:00+10 = 2026-12-27T14:00Z at index 5); keep it simple: shape over the whole window.
                v.members["cin"] = arr { i -> when { i < 20 -> -10; i < 24 -> 0; i < 30 -> -(i - 23) * 15; else -> -60 } }
            }
            v.members["wind_10m_speed"] = arr { 18 }
            v.members["wind_10m_from"] = arr { i -> if (i < 24) 40 else 229 }
            v.members["freezing_level_asl"] = arr { 4800 }
        }
        return Fixtures.snapshot("2026-12-27-series-mooloolah", "mooloolah", "Mooloolah Valley", "Sunshine Coast hinterland", Instant.parse("2026-12-27T09:24:00Z"),
            Instant.parse("2026-12-27T09:30:00Z"), override = mapOf(FeedKind.SEVERE to JsonWriter.canonical(s)))
    }

    @Test fun weakeningThenStrengtheningInhibitionIsDescribedInTimeOrder() {
        val items = r(synthetic()).obj("local_series")!!.obj("evolution")!!.arr("items")
        val day = items.filter { it.str("parameter") == "cin" && it.str("model")!!.contains("GFS") }.first { it.str("date_aest") == "2026-12-28" }
        val txt = day.str("text")!!
        assertTrue(txt, txt.contains("falling to 0") && txt.contains("(min)") && txt.contains("rising to") && txt.contains("(max)"))
        assertTrue(txt.indexOf("(min)") < txt.indexOf("(max)"))
        assertEquals("0", JsonWriter.canonical(day.obj("min")!!["value"]!!))
    }

    @Test fun surfaceWindAndSourceFreezingLevelAreShownWithTheirProvenance() {
        val input = synthetic()
        val ls = r(input).obj("local_series")!!
        assertEquals("above mean sea level (ASL)", ls.obj("dictionary")!!.obj("freezing_level_asl")!!.str("height_reference"))
        assertEquals("Freezing level (above sea level, source height)", ls.obj("dictionary")!!.obj("freezing_level_asl")!!.str("name"))
        val wind = ls.obj("evolution")!!.arr("items").first { it.str("parameter") == "wind_10m" && it.str("date_aest") == "2026-12-28" }
        assertTrue(wind.str("text")!!, wind.str("text")!!.contains("18 km/h from 40° (northeast)") && wind.str("text")!!.contains("18 km/h from 229° (southwest)"))
        for (f in listOf(Format.MARKDOWN, Format.TEXT)) {
            val out = InvestigationEngine.export(input, Profile.DEEP, f, t).content
            assertTrue(f.name, out.contains("10 m wind (km/h, direction from) — every hour"))
            assertTrue(f.name, out.contains("18 from 229° SW"))
        }
    }

    @Test fun seriesAwareTerminologyNeverSaysLocalGuidanceIsUnavailable() {
        val rep = r(Fixtures.series("mooloolah"))
        val inv = rep.obj("evidence_inventory")!!.arr("items").associateBy { it.str("id") }
        assertTrue(inv.getValue("B").str("status")!!.startsWith("present (4 models"))
        val missing = rep.obj("evidence")!!.arr("missing").map { it.str("text")!! }
        assertTrue(missing.none { it.contains("no time-aligned local comparison is available") })
        assertEquals(true, rep.obj("completeness")!!.obj("evidence")!!.bool("nearest-grid-point hourly series (Worker local_series)"))
        for (p in Profile.entries) for (a in listOf("toowoomba", "mooloolah")) {
            val v = r(Fixtures.series(a), p).obj("validation")!!
            assertTrue("$a ${p.id}: ${JsonWriter.canonical(v)}", v.bool("passed")!!)
        }
        assertTrue(r(synthetic()).obj("validation")!!.bool("passed")!!)
    }
}
