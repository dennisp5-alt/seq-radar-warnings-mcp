package au.com.seqweather.intelligence.ui

import org.junit.Assert.*
import org.junit.Test

class GlanceTextTest {
    @Test fun bomTemperaturesLeadAndMissingValuesAreNotZero() {
        assertEquals("BOM: min 17°, max 27°. Warmest around 2 pm in the models.",
            GlanceText.temperatureLine(17, 27, 28, "Warmest around 2 pm in the models."))
        assertEquals("Models: around 28° at warmest.", GlanceText.temperatureLine(null, null, 28, null))
        assertEquals("Temperature guidance unavailable.", GlanceText.temperatureLine(null, null, null, null))
        assertNull(GlanceText.tempRange(null, null))
        assertEquals("Up to 27°", GlanceText.tempRange(null, 27))
    }
    @Test fun activeWarningsStayFirstAndProminent() {
        val lines = GlanceText.stormLines("BOM forecasts thunderstorms.", null, 2, "Mon afternoon (midday–6 pm)", 1)
        assertTrue(lines[0].second)
        assertTrue(lines[0].first.contains("takes precedence"))
        assertEquals("BOM forecasts thunderstorms.", lines[1].first)
    }
    @Test fun experimentalAssessmentIsSupplementaryAndNeverAChance() {
        val lines = GlanceText.stormLines("BOM does not mention thunderstorms.", "No storm ingredients in the models for this period.", 2, null, 0)
        assertFalse(lines.any { it.second })
        val exp = lines.last().first
        assertTrue(exp.startsWith("Experimental assessment"))
        assertFalse(exp.contains("%"))
        assertEquals(listOf("BOM forecast unavailable."), GlanceText.stormLines(null, null, null, null, 0).map { it.first })
    }
    @Test fun feelsLikeOnlyWhenBomSuppliesIt() {
        assertNull(GlanceText.feelsLike(null))
        assertEquals("24.3", GlanceText.feelsLike(24.3))
    }
}
