package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.math.BigDecimal
import java.time.Instant

/**
 * AR3 owner decisions (29 Dec 2026) on the local-series draft: rounded coordinates never decide grid identity; cloud
 * cover and pressure from the At a Glance request; the station pressure tendency; the Compact investigation view of
 * the hourly series. Deterministic fixtures only.
 */
class Ar3DecisionsSeriesTest {
    private val t = Instant.parse("2026-12-27T09:30:00Z")
    private fun r(i: InvestigationInput, p: Profile = Profile.DEEP) = InvestigationEngine.report(i, p, t)

    private fun model(lat: String, lon: String) = SeriesModel("m", "M", "deterministic", "2026-12-27T00:00:00Z", false, BigDecimal.ONE, Json.num(600L),
        BigDecimal(lat), BigDecimal(lon), true, "grid", "dem", listOf(1L), "N", mapOf("cape" to listOf(BigDecimal.TEN)), emptyMap(), emptyMap())

    @Test fun roundedCoordinatesNeverDecideGridIdentity() {
        val a = model("-26.7612", "152.9521"); val b = model("-26.7589", "152.9539")
        assertEquals(Fmt.coord2(a.gridLat!!), Fmt.coord2(b.gridLat!!)) // both -26.76 when rounded…
        assertEquals(Fmt.coord2(a.gridLon!!), Fmt.coord2(b.gridLon!!))
        assertNotEquals("verified", GridIdentity.compare(a, b).status) // …but the cells are not the same
        assertEquals("verified", GridIdentity.compare(a, model("-26.7612", "152.9521")).status)
    }

    @Test fun seriesGridCoordinatesAreRoundedForCuratedPlacesOnly() {
        val ls = r(Fixtures.series("mooloolah")).obj("local_series")!!
        val g = ls.arr("models").first().obj("grid_cell_centre_rounded")!!
        assertTrue(Regex("^-?[0-9]+(\\.[0-9]{1,2})?$").matches(JsonWriter.canonical(g["latitude"]!!)))
        val town = Fixtures.series("mooloolah").copy(place = PlaceRef("q:nambour", "Nambour", "Sunshine Coast", true))
        val tl = r(town).obj("local_series")!!
        assertTrue(tl.arr("models").all { it["grid_cell_centre_rounded"] == null || it["grid_cell_centre_rounded"] == Json.Null })
        assertTrue(r(town).obj("validation")!!.bool("passed")!!)
    }

    /** The series fixture with a Worker investigation_surface block in its glance copy (layered cloud and pressure requested). */
    private fun withSurface(extras: Boolean): InvestigationInput {
        val g = JsonParser.parse(Fixtures.text("2026-12-27-series-mooloolah", "glance")!!) as Json.Obj
        val times = (0 until 48).map { k -> java.time.LocalDateTime.parse("2026-12-27T20:00").plusHours(k.toLong()).toString() }
        fun arr(f: (Int) -> Number?) = Json.arr((0 until 48).map { i -> f(i)?.let { Json.num(BigDecimal(it.toString())) } ?: Json.Null })
        val values = LinkedHashMap<String, Json>().apply {
            put("cloud_cover", arr { i -> if (i < 20) 30 else 90 })
            if (extras) { put("cloud_cover_low", arr { 10 }); put("cloud_cover_mid", arr { 40 }); put("cloud_cover_high", arr { 70 })
                put("pressure_msl", arr { i -> 1012.0 - i * 0.1 }); put("surface_pressure", arr { 1005 }); put("pressure_tendency_3h", arr { i -> if (i < 3) null else -0.3 }) }
        }
        g.members["investigation_surface"] = Json.obj("schema" to Json.Str("surface-1"), "source" to Json.Str("At a Glance request (test)"),
            "valid_aest" to Json.arr(times.map { Json.Str(it) }), "requested_extras" to Json.Bool(extras),
            "models" to Json.arr(listOf(Json.obj("model" to Json.Str("ecmwf_ifs025"), "label" to Json.Str("ECMWF"), "source_kind" to Json.Str("deterministic"),
                "resolution" to Json.Str((0 until 48).joinToString("") { i -> if ((20 + i - 10) % 3 == 0) "N" else "I" }),
                "unavailable" to Json.arr(if (extras) emptyList() else listOf("cloud_cover_low", "pressure_msl").map { Json.Str(it) }),
                "values" to Json.Obj(values)))),
            "dictionary" to Json.obj("cloud_cover" to Json.obj("unit" to Json.Str("%"), "type" to Json.Str("direct"), "definition" to Json.Str("total cloud cover")),
                "pressure_msl" to Json.obj("unit" to Json.Str("hPa"), "type" to Json.Str("direct"), "definition" to Json.Str("mean sea-level pressure")),
                "pressure_tendency_3h" to Json.obj("unit" to Json.Str("hPa"), "type" to Json.Str("derived"), "definition" to Json.Str("same model, three hours earlier"))),
            "resolution_legend" to Json.Str("N native; I interpolated; U unknown"), "note" to Json.Str("Descriptive investigation evidence only."))
        val o = JsonParser.parse(Fixtures.text("2026-12-27-series-mooloolah", "observations")!!) as Json.Obj
        o.members["pressure_tendency_3h"] = Json.obj("value_hpa" to Json.num(BigDecimal("-1.9")), "from_utc" to Json.Str("2026-12-27T06:00:00Z"),
            "to_utc" to Json.Str("2026-12-27T09:00:00Z"), "method" to Json.Str("latest MSL pressure minus the same station's reading nearest to three hours earlier"), "type" to Json.Str("derived"))
        return Fixtures.series("mooloolah").let { b -> b.copy(feeds = b.feeds.map { f -> when (f.kind) {
            FeedKind.GLANCE -> f.copy(payloadJson = JsonWriter.canonical(g)); FeedKind.OBSERVATIONS -> f.copy(payloadJson = JsonWriter.canonical(o)); else -> f } }) }
    }

    @Test fun cloudAndPressureAreShownWithSourceResolutionAndDerivation() {
        val sc = r(withSurface(true)).obj("surface_cloud_pressure")!!
        assertEquals(true, sc.bool("available")); assertEquals(true, sc.bool("layered_cloud_and_pressure_requested"))
        assertEquals("derived", sc.obj("dictionary")!!.obj("pressure_tendency_3h")!!.str("type"))
        val ev = sc.obj("evolution")!!.arr("items").map { it.str("text")!! }
        assertTrue(ev.toString(), ev.any { it.contains("cloud_cover") || it.contains("Total cloud") || it.contains("(%)") })
        assertEquals("-1.9", JsonWriter.canonical(sc.obj("station_pressure_tendency_3h")!!["value_hpa"]!!))
        assertTrue(sc.str("comparability")!!.contains("never combined"))
        val md = InvestigationEngine.export(withSurface(true), Profile.DEEP, Format.MARKDOWN, t).content
        assertTrue(md.contains("### Cloud cover and pressure (At a Glance request, place grid point)"))
        assertTrue(md, md.contains("30 (10/40/70) · 1012") && md.contains("[-0.3]"))
        assertTrue(md.contains("Station MSL pressure change over 3 hours: -1.9 hPa"))
        // Without the extras: total cloud only, layered cloud and pressure reported as not requested.
        val off = r(withSurface(false)).obj("surface_cloud_pressure")!!
        assertEquals(false, off.bool("layered_cloud_and_pressure_requested"))
        assertTrue(InvestigationEngine.export(withSurface(false), Profile.DEEP, Format.MARKDOWN, t).content.contains("| 30"))
        // Without the Worker block: unavailable, never invented.
        assertEquals(false, r(Fixtures.series("mooloolah")).obj("surface_cloud_pressure")!!.bool("available"))
        for (x in listOf(withSurface(true), withSurface(false))) for (p in Profile.entries) assertTrue(r(x, p).obj("validation")!!.bool("passed")!!)
    }

    @Test fun compactViewSummarisesTheHourlyTablesWithoutChangingEvidence() {
        val input = withSurface(true)
        val full = InvestigationEngine.export(input, Profile.SEVERE, Format.JSON, t, Detail.FULL)
        val compact = InvestigationEngine.export(input, Profile.SEVERE, Format.JSON, t, Detail.COMPACT)
        assertEquals(full.evidenceHash, compact.evidenceHash)
        val f = JsonParser.parse(full.content); val c = JsonParser.parse(compact.content)
        for (k in listOf("summary", "evolution", "dictionary", "valid_utc", "run_provenance"))
            assertEquals(k, JsonWriter.canonical(f.obj("local_series")!![k]!!), JsonWriter.canonical(c.obj("local_series")!![k]!!))
        assertTrue(c.obj("local_series")!!.arr("models").all { it["values"] == null })
        assertTrue(c.obj("local_series")!!.arr("models").all { it["resolution_counts"] != null && it["grid_identity"] != null })
        assertTrue(c.obj("surface_cloud_pressure")!!.arr("models").all { it["values"] == null })
        assertEquals(JsonWriter.canonical(f.obj("surface_cloud_pressure")!!["evolution"]!!), JsonWriter.canonical(c.obj("surface_cloud_pressure")!!["evolution"]!!))
        val sm = c.obj("export_detail")!!.arr("summarised").map { it.str("section")!! }
        assertTrue(sm.containsAll(listOf("local_series.models[].values", "surface_cloud_pressure.models[].values")))
        assertTrue("compact ${compact.content.length} vs full ${full.content.length}", compact.content.length * 10 < full.content.length * 7)
        val md = InvestigationEngine.export(input, Profile.SEVERE, Format.MARKDOWN, t, Detail.COMPACT).content
        assertFalse(md.contains("— every hour"))
        assertTrue(md.contains("Forecast evolution within the window (descriptive)") && md.contains("every parameter at every hour is in the Full evidence export"))
        assertTrue(InvestigationEngine.export(input, Profile.SEVERE, Format.MARKDOWN, t, Detail.FULL).content.contains("### CAPE (J/kg) — every hour"))
    }
}
