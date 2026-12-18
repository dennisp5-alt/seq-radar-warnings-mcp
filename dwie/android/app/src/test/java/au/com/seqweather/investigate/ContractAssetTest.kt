package au.com.seqweather.investigate

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File

/** The bundled stored results are dwie-contracts-1 responses, labelled experimental, and missing values stay missing. */
class ContractAssetTest {
    private fun asset(name: String) = JSONObject(File("src/main/assets/dwie/$name.json").readText())

    @Test fun everyBundledSectionIsAVersionedExperimentalContract() {
        for (s in listOf("overview", "evolution", "diagnostics", "observations", "report")) {
            val e = asset(s)
            assertEquals("dwie-contracts-1", e.getString("version"))
            assertTrue(e.getBoolean("experimental"))
            assertTrue(e.getString("label").startsWith("EXPERIMENTAL"))
            assertFalse(e.getBoolean("fetch_triggered"))
        }
    }

    @Test fun officialWarningsComeFirstAndAreNotRetrievedHere() {
        val d = asset("overview").getJSONObject("data")
        assertEquals("not retrieved in this view", d.getJSONObject("official_warnings").getString("status"))
    }

    @Test fun missingNumbersStayMissing() {
        val o = JSONObject("{\"a\": null, \"b\": 2.5}")
        assertNull(o.number("a")); assertNull(o.number("c")); assertEquals(2.5, o.number("b")!!, 0.0)
        assertEquals("–", pretty(null))
    }

    @Test fun syntheticObservationsAreLabelled() {
        val e = asset("observations")
        assertTrue(e.getBoolean("synthetic")); assertTrue(e.getString("label").contains("SYNTHETIC"))
    }
}

class SourceConfigTest {
    @Test fun physicalPhoneUsesUsbReverseNotTheEmulatorAddress() {
        assertNull(Source.BUNDLED.url)
        assertTrue(Source.USB.url!!.startsWith("http://127.0.0.1:8790/"))
        assertTrue(Source.EMULATOR.url!!.startsWith("http://10.0.2.2:8790/"))
        assertTrue(Source.EMULATOR.label.contains("emulator"))
    }

    @Test fun bundleCarriesEveryVersionAndPlaceAndTheSameContracts() {
        val b = JSONObject(File("src/main/assets/dwie/bundle.json").readText())
        val versions = b.a("versions").strs()
        assertTrue(versions.containsAll(listOf("v1", "v2", "v3", "v4")))
        for (p in listOf("mooloolah_valley", "toowoomba")) for (v in versions) {
            val ov = b.o("places").o(p).o("overview").o(v)!!
            assertEquals("dwie-contracts-1", ov.getString("version")); assertFalse(ov.getBoolean("fetch_triggered"))
            assertNotNull(b.o("places").o(p).o("report").o(v)); assertNotNull(b.o("places").o(p).o("diagnostics").o(v))
        }
        assertEquals("Awaiting Phase 7 validation", b.o("accuracy").o("data").o("dwie").s("status"))
    }

    @Test fun missingHelpersNeverTurnNullIntoZero() {
        val o = JSONObject("{\"x\": null}")
        assertNull(o.n("x")); assertEquals("–", num(null)); assertEquals("1.5 mm", num(1.5, 1, "mm"))
    }
}

class Phase7bAppTest {
    @Test fun basemapIsPublicDomainCoastlineWithIslands() {
        val m = JSONObject(File("src/main/assets/dwie/basemap.json").readText())
        assertTrue(m.getString("licence").contains("public domain"))
        val rings = m.getJSONArray("rings")
        assertTrue(rings.length() >= 5)
        var kgari = false
        for (i in 0 until rings.length()) { val r = rings.getJSONArray(i); var lo = 999.0; var hi = -999.0; var la = 999.0; var lb = -999.0
            for (j in 0 until r.length()) { val p = r.getJSONArray(j); lo = minOf(lo, p.getDouble(0)); hi = maxOf(hi, p.getDouble(0)); la = minOf(la, p.getDouble(1)); lb = maxOf(lb, p.getDouble(1)) }
            assertFalse("antimeridian strip", hi - lo > 10 && lb - la < 1)
            if (lo > 152.8 && hi < 153.5 && la > -26.0 && lb < -24.5) kgari = true }
        assertTrue("K'gari present", kgari)
    }

    @Test fun draftsAreCheckedAndNeverRun() {
        val today = java.time.LocalDate.of(2026, 12, 17)
        assertTrue(checkDraft("Gatton", -27.55, 152.28, today.plusDays(5), today).ok)
        assertFalse(checkDraft("", -27.55, 152.28, today.plusDays(5), today).ok)
        assertFalse(checkDraft("Somewhere", 27.55, 152.28, today.plusDays(5), today).ok)
        assertFalse(checkDraft("Past", -27.55, 152.28, today.minusDays(1), today).ok)
        assertTrue(checkDraft("Far", -27.55, 152.28, today.plusDays(20), today).notes.any { it.contains("beyond") })
        val t = draftTarget("Gatton", -27.55, 152.28, today.plusDays(5), true)
        assertEquals(0, t.getInt("api_calls_on_save")); assertTrue(t.getString("status").startsWith("draft"))
        assertEquals("2026-12-22", t.getString("focus_day")); assertEquals(4, t.getJSONArray("days_aest").length())
    }

    @Test fun bundleCarriesReadableNamesAndPerVersionTropical() {
        val b = JSONObject(File("src/main/assets/dwie/bundle.json").readText())
        assertEquals("Central Coral Sea (20°S 156°E)", b.o("names").o("offshore").s("coral_sea_central"))
        assertEquals(4, b.o("tropical_by_version")!!.length())
        assertEquals("report15-4", b.o("places").o("toowoomba").o("report").o("v4").o("data").s("report_version"))
    }
}
