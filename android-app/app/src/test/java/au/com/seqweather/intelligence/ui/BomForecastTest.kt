package au.com.seqweather.intelligence.ui

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class BomForecastTest {
    private val today = LocalDate.of(2026, 11, 15)
    private val stormyAfternoon = BomDay(today, "Shower or two. Storm.", 60, null, null, null, null, true, null)
    private val tomorrow = BomDay(today.plusDays(1), "Showers increasing. Storm.", 80, 1.0, 15.0, 18, 28, true,
        "High chance of showers and storms.")
    private val models = PlainSummary("Showers are possible", "Available models show some rain around 5 pm.",
        "About 23–28 °C", "About 43–47 km/h", "Some storm ingredients are present, but storms may not form.",
        limited = true, stormIngredients = true)

    @Test fun bomLeadsAndModelsAddTiming() {
        val g = combineGlance(stormyAfternoon, models)!!
        assertEquals("Shower or two. Storm.", g.headline)
        assertTrue(g.detail.startsWith("60% chance of rain"))
        assertTrue(g.detail.contains("Models: Available models show some rain around 5 pm."))
        assertTrue(g.official)
        assertTrue(g.storms.startsWith("BOM forecasts storms"))
    }
    @Test fun bomTemperaturesWinWhenGiven() {
        val g = combineGlance(tomorrow, models)!!
        assertEquals("Max 28 °C · min 18", g.temperature)
        assertEquals("BOM forecast", g.temperatureNote)
        assertTrue(g.detail.startsWith("80% chance of rain · 1–15 mm"))
    }
    @Test fun lateInTheDayModelTemperatureFillsTheGap() {
        val g = combineGlance(stormyAfternoon, models)!!
        assertEquals("About 23–28 °C", g.temperature)
        assertEquals("Modelled maximum", g.temperatureNote)
    }
    @Test fun withoutBomItSaysItIsModelOnly() {
        val g = combineGlance(null, models)!!
        assertFalse(g.official)
        assertEquals("Showers are possible", g.headline)
        assertNull(combineGlance(null, null))
    }
    @Test fun outlookUsesBomAndMarksModelFigures() {
        val model = OutlookDay(today, listOf(28.0, 27.0, 29.0), listOf(16.0, 15.0, 17.0), listOf(3.0, 13.0, 5.0), listOf(47.0))
        val line = mergeOutlookDay(stormyAfternoon, model, today)!!
        assertEquals("~16° / ~28°", line.temps)
        assertEquals("60%", line.rain)
        assertEquals("Shower or two. Storm.", line.words)
        val next = mergeOutlookDay(tomorrow, null, today)!!
        assertEquals("Tomorrow", next.label)
        assertEquals("18° / 28°", next.temps)
        assertEquals("80% · 1–15 mm", next.rain)
        assertTrue(next.wet)
    }
    @Test fun aSoakingAfternoonReadsAsRainLikely() {
        val wet = PlainHour(15, 25.0, 2.0, 500.0, 40.0)
        val s = summarisePlainForecast(List(3) { PlainModel(false, listOf(wet, wet.copy(hour = 16), wet.copy(hour = 17))) }, 14)!!
        assertEquals("Rain likely", s.headline)
    }
    @Test fun bomAndModelHealthAreSeparate() {
        val modelsDown = sourceHealth(7, "3:10 pm Sun", null, "unavailable", 0, 0, null)
        assertTrue(modelsDown.bomOk)
        assertFalse(modelsDown.modelsOk)
        assertEquals("BOM issued 3:10 pm Sun", modelsDown.bom)
        assertEquals("Model guidance unavailable", modelsDown.models)
        assertTrue(modelsDown.summary!!.startsWith("BOM forecast available; model guidance unavailable"))
        val bomDown = sourceHealth(0, null, null, "ok", 7, 0, null)
        assertEquals("BOM forecast unavailable", bomDown.bom)
        assertTrue(bomDown.summary!!.startsWith("BOM forecast unavailable"))
        val fallback = sourceHealth(7, "3:10 pm Sun", "4:00 PM", "partial", 7, 3, null)
        assertEquals("BOM issued 3:10 pm Sun · saved 4:00 PM", fallback.bom)
        assertEquals("Models partial · 3 ensemble fallbacks", fallback.models)
        assertNull(fallback.summary)
    }

    // Fallback card: the district forecast's thunderstorm wording is shown, never replaced by "does not mention".
    @Test fun districtThunderstormWordingIsKept() {
        val d = BomDay(java.time.LocalDate.parse("2026-11-21"), "Possible shower.", 40, null, null, null, 24, false,
            "Partly cloudy. High chance of showers over the Granite Belt, medium chance elsewhere. The chance of a thunderstorm during this afternoon and evening. Winds north to northeasterly 15 to 20 km/h.")
        val g = combineGlance(d, null)!!
        assertTrue(g.storms.contains("\u201cThe chance of a thunderstorm during this afternoon and evening.\u201d"))
        assertTrue(g.storms.startsWith("BOM's town forecast does not mention storms, but its district forecast says"))
        assertEquals(listOf("The chance of a thunderstorm during this afternoon and evening."), districtStormSentences(d.districtText))
        val noDistrict = combineGlance(d.copy(districtText = null), null)!!
        assertTrue(noDistrict.storms.contains("district forecast was not available to check"))
        val neither = combineGlance(d.copy(districtText = "Partly cloudy. Winds northeasterly 15 to 25 km/h."), null)!!
        assertTrue(neither.storms.contains("not a guarantee"))
    }
}
