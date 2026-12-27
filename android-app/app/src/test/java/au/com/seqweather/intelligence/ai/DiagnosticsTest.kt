package au.com.seqweather.intelligence.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Typed weather_diagnostics input (contract section 5) and the fixture comparison (W04, W05). JVM only, no device. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class DiagnosticsTest {
    private fun res(name: String) = javaClass.getResource("/aicore/$name")!!.readText()

    @Test fun shippedFixtureIsValidAndMatchesTheEmbeddedCopy() {
        assertTrue(Diagnostics.validate(AiFixture.INPUT).ok)
        assertTrue(Diagnostics.validate(res("weather-diagnostics-input.json")).ok)
        assertEquals(emptyList<String>(), CalcCheck.compare(AiFixture.EXPECTED, res("weather-diagnostics-expected.json")))
    }

    @Test fun w05BadInputsAreRefusedBeforeSending() {
        val good = AiFixture.INPUT
        val cases = mapOf(
            "missing" to good.replace(",\"pwat_mm\":48", ""),
            "unexpected" to good.replace("}", ",\"srh\":100}"),
            "duplicate" to good.replace("}", ",\"cape_j_kg\":100}"),
            "dew above temp" to good.replace("\"dewpoint_c\":23", "\"dewpoint_c\":32"),
            "positive CIN" to good.replace("\"cin_j_kg\":-25", "\"cin_j_kg\":25"),
            "quoted number" to good.replace("\"cape_j_kg\":2400", "\"cape_j_kg\":\"2400\""),
            "negative CAPE" to good.replace("\"cape_j_kg\":2400", "\"cape_j_kg\":-1"),
            "null" to good.replace("\"pwat_mm\":48", "\"pwat_mm\":null"),
            "NaN" to good.replace("\"pwat_mm\":48", "\"pwat_mm\":NaN"),
            "too precise" to good.replace("\"pwat_mm\":48", "\"pwat_mm\":48.0000000000001"),
            "nested" to good.replace("\"pwat_mm\":48", "\"pwat_mm\":{\"v\":48}"),
            "too long" to good.replace("}", ",\"x\":1" + " ".repeat(4100) + "}"),
        )
        for ((name, json) in cases) {
            val c = Diagnostics.validate(json)
            assertFalse("$name should be refused: ${c.problems}", c.ok)
        }
        assertTrue(Diagnostics.validate(good.replace("\"pwat_mm\":48", "\"pwat_mm\": 48.50")).ok)
    }

    @Test fun buildNeverZeroFills() {
        val values = mapOf("surface_temp_c" to 31.0, "dewpoint_c" to 23.0, "cape_j_kg" to 2400.0, "cin_j_kg" to -25.0,
            "shear_0_6km_kt" to 45.0, "shear_0_1km_kt" to 20.0, "pwat_mm" to 48.0, "freezing_level_m" to 4200.0)
        assertEquals(emptyList<String>(), CalcCheck.compare("{\"input\":${Diagnostics.build(values)}}", "{\"input\":${AiFixture.INPUT}}"))
        assertNull(Diagnostics.build(values - "shear_0_1km_kt"))
        assertNull(Diagnostics.build(values + ("shear_0_1km_kt" to null)))
    }

    @Test fun w04ComparisonIgnoresOrderAndWhitespaceButNotValues() {
        val reordered = """{ "storm_development_confirmed": false, "potential_only": true, "shear_0_1km_m_s": 10.29, "shear_0_6km_m_s": 23.15,
            "approx_surface_parcel_lcl_agl_m": 1000, "dewpoint_depression_c": 8, "limitations": ${org.json.JSONObject.quote(org.json.JSONObject(AiFixture.EXPECTED).getString("limitations"))},
            "input": {"freezing_level_m": 4200, "pwat_mm": 48, "shear_0_1km_kt": 20, "shear_0_6km_kt": 45, "cin_j_kg": -25, "cape_j_kg": 2400, "dewpoint_c": 23, "surface_temp_c": 31},
            "operation": "weather_diagnostics" }"""
        assertEquals(emptyList<String>(), CalcCheck.compare(reordered, AiFixture.EXPECTED))
        assertEquals(listOf("shear_0_6km_m_s differs"), CalcCheck.compare(reordered.replace("23.15", "23.2"), AiFixture.EXPECTED))
        assertEquals(listOf("storm_development_confirmed differs"), CalcCheck.compare(reordered.replace("\"storm_development_confirmed\": false", "\"storm_development_confirmed\": true"), AiFixture.EXPECTED))
        assertEquals(listOf("result is not JSON"), CalcCheck.compare("not json", AiFixture.EXPECTED))
    }

    @Test fun resultLabelsTreatValidatedFalseAsExpectedAndFlagTruncation() {
        val r = CoreResult.from(mapOf("profile" to "weather", "model" to "e2b", "backend" to "GPU", "raw" to "text", "validated" to false, "possiblyTruncated" to true, "totalMs" to 2357L))
        assertEquals("Advisory • factual validation not performed", r.advisoryLabels().first())
        assertTrue(r.advisoryLabels().any { it.startsWith("May be incomplete") })
        assertFalse(CoreResult.from(mapOf("possiblyTruncated" to false)).advisoryLabels().any { it.startsWith("May be incomplete") })
        assertTrue("unknown truncation is not assumed complete", CoreResult.from(emptyMap()).advisoryLabels().any { it.startsWith("May be incomplete") })
        assertEquals(2357L, r.totalMs)
    }
}
