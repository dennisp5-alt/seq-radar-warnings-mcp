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
