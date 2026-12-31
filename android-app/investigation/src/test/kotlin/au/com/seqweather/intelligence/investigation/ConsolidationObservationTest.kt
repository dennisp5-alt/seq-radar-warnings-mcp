package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Consolidation directive (31 Dec 2026), priority A, station observations: the 9 am rain period is stated for the reading
 * time, and the Worker's attributed rain fallback from another station is carried beside the place station's own missing
 * value, never substituted into it.
 */
class ConsolidationObservationTest {
    @Test fun rainPeriodFollowsTheBureauNineAmReset() {
        // 08:30 AEST on 28 Dec: still the period that began at 9 am on 27 Dec.
        assertTrue(ReportBuilder.rainPeriod("2026-12-27T22:30:00Z")!!.startsWith("since 9 am AEST on 2026-12-27 (9 am yesterday"))
        // 09:00 AEST exactly closes the previous period.
        assertTrue(ReportBuilder.rainPeriod("2026-12-27T23:00:00Z")!!.startsWith("since 9 am AEST on 2026-12-27"))
        // 09:01 AEST starts the new one.
        assertTrue(ReportBuilder.rainPeriod("2026-12-27T23:01:00Z")!!.startsWith("since 9 am AEST on 2026-12-28 (9 am today"))
        assertEquals(null, ReportBuilder.rainPeriod(null))
    }

    private val fallback = """{"status":"alternative_station","value_mm":4.2,"period_start_aest":"2026-12-27 09:00","period_label":"Rain since 9 am",
        "station":"maroochydore","station_label":"Maroochydore Airport","wmo":"94569","observed_utc":"2026-12-27T03:30:00Z","observation_age_minutes":12,
        "source":"BOM automatic weather station Maroochydore Airport (94569), measured","reason":"Sunshine Coast Airport (94569) reports no rain since 9 am in its latest reading",
        "note":"Measured at Maroochydore Airport, not at the place itself.","tried":[{"station":"maroochydore","status":"ok","problems":[]}]}"""

    private fun withFallback(): InvestigationInput {
        val base = Fixtures.mooloolah()
        val obs = JsonParser.parse(base.feed(FeedKind.OBSERVATIONS)!!.payloadJson!!) as Json.Obj
        val latest = LinkedHashMap((obs["latest"] as Json.Obj).members).also { it["rain_since_9am_mm"] = Json.Null }
        val m = LinkedHashMap(obs.members).also { it["latest"] = Json.Obj(latest); it["field_fallbacks"] = Json.obj("rain_since_9am_mm" to JsonParser.parse(fallback)) }
        val text = JsonWriter.canonical(Json.Obj(m))
        return base.copy(feeds = base.feeds.map { if (it.kind == FeedKind.OBSERVATIONS) it.copy(payloadJson = text) else it })
    }

    @Test fun attributedRainFallbackIsCarriedBesideTheMissingValueNeverSubstituted() {
        for (p in Profile.entries) {
            val st = ReportBuilder.build(withFallback(), p, null).obj("observations")!!.obj("place_station")!!
            assertEquals(Json.Null, st["rain_since_9am_mm"])
            val ra = st.obj("rain_alternative")!!
            assertEquals("alternative_station", ra.str("status"))
            assertEquals("Maroochydore Airport", ra.str("station")); assertEquals("94569", ra.str("wmo"))
            assertTrue(ra.str("rule")!!.contains("not a measurement at the place"))
        }
        for (f in Format.entries) {
            val out = InvestigationEngine.export(withFallback(), Profile.DEEP, f, Fixtures.T_REF).content
            assertTrue(f.id, out.contains("Maroochydore Airport"))
        }
        val md = InvestigationEngine.export(withFallback(), Profile.STANDARD, Format.MARKDOWN, Fixtures.T_REF).content
        assertTrue(md.contains("Rain at another station (the place station reported none): Rain since 9 am 4.2 mm, measured at Maroochydore Airport (94569)"))
        // The alternative station is attributed like every other Bureau item (provenance record, layer 1).
        val rec = ReportBuilder.build(withFallback(), Profile.DEEP, null).obj("bom_provenance")!!.arr("records").first { it.str("shown_in") == "observations.place_station.rain_alternative" }
        assertEquals("2026-12-27T03:30:00Z", rec.str("observed_utc")); assertTrue(rec.str("item")!!.contains("Maroochydore Airport (94569)"))
        assertTrue(ReportBuilder.build(withFallback(), Profile.DEEP, null).obj("validation")!!.bool("passed")!!)
        // Without a fallback in the payload, nothing is invented.
        assertEquals(Json.Null, ReportBuilder.build(Fixtures.mooloolah(), Profile.DEEP, null).obj("observations")!!.obj("place_station")!!["rain_alternative"])
    }
}
