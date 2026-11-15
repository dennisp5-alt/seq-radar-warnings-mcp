package au.com.seqweather.intelligence.ui

import org.junit.Assert.*
import org.junit.Test

class SimpleForecastTest {
    @Test fun unavailableAndExpiredProduceNoSummary() {
        assertNull(summarisePlainForecast(emptyList(), 14))
        assertNull(summarisePlainForecast(
            listOf(PlainModel(false, listOf(PlainHour(17, rain = 2.0)))), 21))
    }
    @Test fun dryDoesNotPromiseNoStorms() {
        val data = PlainHour(15, 27.0, 0.0, 100.0, 28.0)
        val result = summarisePlainForecast(List(3) { PlainModel(false,listOf(data)) },14)!!
        assertTrue(result.headline.contains("Mostly dry"))
        assertFalse(result.limited)
        assertFalse(result.storms.contains("no storms", true))
    }
    @Test fun disagreementAndFallbackAreVisible() {
        val wet = PlainHour(17, 26.0, 4.0, 1800.0, 46.0)
        val dry = PlainHour(17, 25.0, 0.0, 1500.0, 42.0)
        val result = summarisePlainForecast(listOf(PlainModel(false,listOf(wet)),
            PlainModel(false,listOf(dry)),PlainModel(true,listOf(dry))),13)!!
        assertTrue(result.headline.contains("shower", true))
        assertTrue(result.rainText.contains("One model"))
        assertTrue(result.storms.contains("may not form"))
        assertTrue(result.limited)
    }
    @Test fun pastRainIsNotCountedAsFutureRain() {
        val rows = listOf(PlainHour(11, rain = 3.0),PlainHour(17, rain = 0.0))
        val result = summarisePlainForecast(List(3) { PlainModel(false,rows) },16)!!
        assertTrue(result.headline.contains("Mostly dry"))
    }
}
