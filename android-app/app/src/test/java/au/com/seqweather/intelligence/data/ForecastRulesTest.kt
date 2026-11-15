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
    @Test fun savedCopiesExpire() {
        val h = 3_600_000L
        val now = 100 * h
        assertTrue(ForecastRules.savedStillUsable("bom_toowoomba", now - 23 * h, now, now - 20 * h))
        assertFalse(ForecastRules.savedStillUsable("bom_toowoomba", now - 25 * h, now, now - 26 * h))
        assertFalse("A stalled BOM feed is refused even if fetched just now",
            ForecastRules.savedStillUsable("bom_toowoomba", now, now, now - 31 * h))
        assertTrue(ForecastRules.savedStillUsable("outlook_toowoomba", now - 11 * h, now))
        assertFalse(ForecastRules.savedStillUsable("outlook_toowoomba", now - 13 * h, now))
        assertTrue(ForecastRules.savedStillUsable("observations_toowoomba", now - 50 * h, now))
        assertTrue(ForecastRules.bomIssueFresh(null, now))
    }
    @Test fun reopeningRefreshesOnlyStaleData() {
        assertTrue(ForecastRules.needsRefresh(0, 11 * 60_000L, false))
        assertFalse(ForecastRules.needsRefresh(0, 5 * 60_000L, false))
        assertFalse(ForecastRules.needsRefresh(0, 60 * 60_000L, true))
    }

    @Test fun aSevereAssessmentWithoutModelsKeepsARecentGoodOne() {
        assertTrue(ForecastRules.keepSavedSevere("insufficient_environmental_data", "ok"))
        assertTrue(ForecastRules.keepSavedSevere("unavailable", "partial"))
        assertFalse(ForecastRules.keepSavedSevere("ok", "ok"))
        assertFalse(ForecastRules.keepSavedSevere("insufficient_environmental_data", "insufficient_environmental_data"))
    }
    @Test fun aSavedSevereAssessmentExpiresAfterThreeHours() {
        val now = 10_000_000_000L
        assertTrue(ForecastRules.savedStillUsable("severe_toowoomba", now - 2 * 3_600_000L, now))
        assertFalse(ForecastRules.savedStillUsable("severe_toowoomba", now - 4 * 3_600_000L, now))
    }

    @Test fun theDayAheadMovesAt6amNot8pm() {
        assertEquals(today.plusDays(1), ForecastRules.glanceFocusDay(at(14)))
        assertEquals(today.plusDays(1), ForecastRules.glanceFocusDay(at(21)))
        assertEquals(today, ForecastRules.glanceFocusDay(at(1)))
        assertEquals(today.plusDays(1), ForecastRules.glanceFocusDay(at(6)))
    }
    @Test fun aGlanceForTheWrongDayIsNotShown() {
        assertTrue(ForecastRules.glanceUsable("ok", "2026-11-16", at(21)))
        assertTrue("BOM part can still show", ForecastRules.glanceUsable("unavailable", "2026-11-16", at(21)))
        assertFalse(ForecastRules.glanceUsable("ok", "2026-11-15", at(21)))
        assertFalse(ForecastRules.glanceUsable("ok", "2026-11-16", at(2)))
        assertFalse(ForecastRules.glanceUsable("invalid_area", "2026-11-16", at(21)))
    }
    @Test fun missingAndOldObservationsAreLabelled() {
        assertEquals("No current observation", ForecastRules.observationAgeLabel(null, null))
        assertEquals("12 min ago", ForecastRules.observationAgeLabel("ok", 12))
        assertTrue(ForecastRules.observationAgeLabel("stale_observations", 140).startsWith("Old reading"))
    }
    @Test fun aSavedGlanceExpiresAfterTwoHours() {
        val now = 10_000_000_000L
        assertTrue(ForecastRules.savedStillUsable("glance_toowoomba", now - 3_600_000L, now))
        assertFalse(ForecastRules.savedStillUsable("glance_toowoomba", now - 3 * 3_600_000L, now))
    }
}
