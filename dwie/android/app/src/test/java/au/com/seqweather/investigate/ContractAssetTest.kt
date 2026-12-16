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
