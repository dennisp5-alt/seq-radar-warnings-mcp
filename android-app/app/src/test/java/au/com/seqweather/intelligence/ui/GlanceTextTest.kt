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

    @Test fun hourlySymbolsNeverOverstate() {
        assertEquals(GlanceText.Symbol.STORM, GlanceText.hourSymbol(90, 2.0, 3, 3, 2, false))
        assertEquals(GlanceText.Symbol.RAIN, GlanceText.hourSymbol(90, 2.0, 3, 3, 1, false))
        assertEquals(GlanceText.Symbol.CLEAR_NIGHT, GlanceText.hourSymbol(5, 0.0, 0, 3, 0, true))
        assertEquals(GlanceText.Symbol.SUN, GlanceText.hourSymbol(5, 0.0, 0, 3, 0, false))
        assertEquals(GlanceText.Symbol.UNKNOWN, GlanceText.hourSymbol(null, 0.0, 0, 3, 0, false))
        assertEquals(GlanceText.Symbol.UNKNOWN, GlanceText.hourSymbol(50, null, 0, 0, 0, false))
    }
    @Test fun rainCellsShowMedianAndWettestModel() {
        assertEquals("–", GlanceText.rainCell(null, null))
        assertEquals("0", GlanceText.rainCell(0.0, 0.1))
        assertEquals("0 (2.5)", GlanceText.rainCell(0.0, 2.5))
        assertEquals("1.5 (6)", GlanceText.rainCell(1.5, 6.0))
        assertEquals("2", GlanceText.rainCell(2.0, 2.5))
        assertEquals("1–6 mm across models", GlanceText.amountRange(1.0, 6.0))
        assertNull(GlanceText.amountRange(Double.NaN, 2.0))
    }
}
