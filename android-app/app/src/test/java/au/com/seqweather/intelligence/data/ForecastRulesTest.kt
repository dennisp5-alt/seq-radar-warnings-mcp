package au.com.seqweather.intelligence.data

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate
import java.time.ZonedDateTime

class ForecastRulesTest {
    private fun at(hour: Int, minute: Int = 0) = ZonedDateTime.of(2026, 11, 15, hour, minute, 0, 0, ForecastRules.ZONE)
    private val today = LocalDate.of(2026, 11, 15)

    @Test fun forecastMovesToTomorrowAtEightPm() {
        assertEquals(today, ForecastRules.forecastDay(at(19, 59)))
        assertEquals(today.plusDays(1), ForecastRules.forecastDay(at(20, 0)))
        assertEquals(today.plusDays(1), ForecastRules.forecastDay(at(23, 30)))
        assertEquals(today, ForecastRules.forecastDay(at(0, 5)))
        assertTrue(ForecastRules.isTomorrow(ForecastRules.forecastDay(at(21)), at(21)))
    }
    @Test fun aForecastIsOnlyShownForItsOwnDay() {
        assertTrue(ForecastRules.matchesDay("2026-11-15", today))
        assertFalse(ForecastRules.matchesDay("2026-11-14", today))
        assertFalse(ForecastRules.matchesDay(null, today))
    }
    @Test fun anOutageKeepsOnlyASameDaySavedForecast() {
        assertTrue(ForecastRules.keepSaved("unavailable", "2026-11-15", "ok", today))
        assertTrue(ForecastRules.keepSaved("unavailable", "2026-11-15", "partial", today))
        assertFalse(ForecastRules.keepSaved("unavailable", "2026-11-14", "ok", today))
        assertFalse(ForecastRules.keepSaved("unavailable", "2026-11-15", "unavailable", today))
        assertFalse(ForecastRules.keepSaved("ok", "2026-11-15", "ok", today))
    }
    @Test fun aFailedOutlookKeepsTheLastGoodCopy() {
        assertTrue(ForecastRules.keepSavedFeed("unavailable", "ok"))
        assertTrue(ForecastRules.keepSavedFeed("unavailable", "partial"))
        assertFalse(ForecastRules.keepSavedFeed("unavailable", null))
        assertFalse(ForecastRules.keepSavedFeed("unavailable", "unavailable"))
        assertFalse(ForecastRules.keepSavedFeed("partial", "ok"))
    }
    @Test fun reopeningRefreshesOnlyStaleData() {
        assertTrue(ForecastRules.needsRefresh(0, 11 * 60_000L, false))
        assertFalse(ForecastRules.needsRefresh(0, 5 * 60_000L, false))
        assertFalse(ForecastRules.needsRefresh(0, 60 * 60_000L, true))
    }
}
