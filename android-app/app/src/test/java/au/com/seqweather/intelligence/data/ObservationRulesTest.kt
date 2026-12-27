package au.com.seqweather.intelligence.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.time.Instant
import java.time.LocalDate
import java.time.ZonedDateTime

/** Server responses as /api/observations returns them since PR #47 (station fallback) and #52 (rain field fallback). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ObservationRulesTest {
    private val now: ZonedDateTime = ZonedDateTime.of(2026, 12, 21, 18, 10, 0, 0, ForecastRules.ZONE)   // 08:10 UTC

    private fun obs(ownRain: String = "null", altStatus: String? = "alternative_station", altValue: String = "8.4",
                    altObserved: String = "2026-12-21T07:30:00Z", mainObserved: String = "2026-12-21T07:59:00Z",
                    altLabel: String = "Nambour") = JSONObject("""
        {"status":"ok","station":"sunshine","station_label":"Sunshine Coast Airport","observed_utc":"$mainObserved",
         "latest":{"time_utc":"$mainObserved","station_name":"Sunshine Coast Airport","temperature_c":23.2,"rain_since_9am_mm":$ownRain},
         ${altStatus?.let { """"field_fallbacks":{"rain_since_9am_mm":{"status":"$it","value_mm":$altValue,"station":"nambour",
           "station_label":"$altLabel","wmo":"95572","observed_utc":"$altObserved","observation_age_minutes":40}},""" } ?: ""}
         "reporting_station":{"key":"sunshine","wmo":"94569","label":"Sunshine Coast Airport"}}""")

    @Test fun ownRainPresentNeverReplaced() {
        assertNull(ObservationRules.alternativeRain(obs(ownRain = "3.2"), now))
        assertNull("a reported zero is a measurement", ObservationRules.alternativeRain(obs(ownRain = "0.0"), now))
    }

    @Test fun missingOwnRainUsesAttributedAlternative() {
        val r = ObservationRules.alternativeRain(obs(), now)
        assertNotNull(r); r!!
        assertEquals(8.4, r.valueMm, 1e-9); assertEquals("Nambour", r.stationLabel); assertEquals("95572", r.wmo)
        assertEquals(Instant.parse("2026-12-21T07:30:00Z"), r.observedUtc); assertEquals(40L, r.ageMinutes)
    }

    @Test fun genuineZeroFromAlternativeIsShown() {
        assertEquals(0.0, ObservationRules.alternativeRain(obs(altValue = "0"), now)!!.valueMm, 0.0)
    }

    @Test fun unavailableOrMissingAlternativeShowsNothing() {
        assertNull(ObservationRules.alternativeRain(obs(altStatus = "unavailable", altValue = "null"), now))
        assertNull(ObservationRules.alternativeRain(obs(altStatus = null), now))
        assertNull(ObservationRules.alternativeRain(obs(altValue = "null"), now))
        assertNull(ObservationRules.alternativeRain(obs(altValue = "-1"), now))
        assertNull(ObservationRules.alternativeRain(obs(altLabel = ""), now))
        assertNull(ObservationRules.alternativeRain(null, now))
    }

    @Test fun staleOrFutureAlternativeRejectedOnTheDevice() {
        // A saved copy shown later: 91 minutes old by the phone's clock is no longer shown.
        assertNull(ObservationRules.alternativeRain(obs(altObserved = "2026-12-21T06:39:00Z"), now))
        assertNotNull(ObservationRules.alternativeRain(obs(altObserved = "2026-12-21T06:41:00Z"), now))
        assertNull(ObservationRules.alternativeRain(obs(altObserved = "2026-12-21T08:20:00Z"), now))
    }

    @Test fun nineAmResetAndMatchingPeriods() {
        fun at(s: String) = ZonedDateTime.parse(s + "+10:00[Australia/Brisbane]").toInstant()
        assertEquals(LocalDate.of(2026, 12, 20), ObservationRules.rainPeriodStart(at("2026-12-21T08:59:00")))
        assertEquals(LocalDate.of(2026, 12, 20), ObservationRules.rainPeriodStart(at("2026-12-21T09:00:00")))
        assertEquals(LocalDate.of(2026, 12, 21), ObservationRules.rainPeriodStart(at("2026-12-21T09:01:00")))
        assertEquals(LocalDate.of(2026, 12, 21), ObservationRules.rainPeriodStart(at("2026-12-22T00:30:00")))
        // 9:10 am: Nambour's last reading is 9:00, yesterday's total. Rejected.
        val nineTen = ZonedDateTime.of(2026, 12, 22, 9, 10, 0, 0, ForecastRules.ZONE)
        assertNull(ObservationRules.alternativeRain(obs(altObserved = "2026-12-21T23:00:00Z", mainObserved = "2026-12-21T23:05:00Z"), nineTen))
        // 9:40 am with readings at 9:30 and 9:35: accepted.
        val nineForty = ZonedDateTime.of(2026, 12, 22, 9, 40, 0, 0, ForecastRules.ZONE)
        assertNotNull(ObservationRules.alternativeRain(obs(altObserved = "2026-12-21T23:30:00Z", mainObserved = "2026-12-21T23:35:00Z"), nineForty))
        // Main reading from 8:55 (old period) and Nambour's from 9:30: different periods. Rejected.
        assertNull(ObservationRules.alternativeRain(obs(altObserved = "2026-12-21T23:30:00Z", mainObserved = "2026-12-21T22:55:00Z"), nineForty))
    }

    @Test fun stationLineNamesTheReportingStationOnlyDuringAWholeStationFallback() {
        val place = WeatherPlace.MOOLOOLAH.stationLabel
        assertEquals(place, ObservationRules.stationLine(obs(), place))
        val fb = JSONObject("""{"status":"ok","station":"nambour","fallback":{"active":true,"requested_station":"sunshine",
            "requested_label":"Sunshine Coast Airport","reporting_station":"nambour","reporting_label":"Nambour"}}""")
        assertEquals("Nambour BOM station (standing in for Sunshine Coast Airport)", ObservationRules.stationLine(fb, place))
        val inactive = JSONObject("""{"status":"stale_observations","fallback":{"active":false,"tried":[]}}""")
        assertEquals(place, ObservationRules.stationLine(inactive, place))
        assertEquals(place, ObservationRules.stationLine(null, place))
        val brisbane = JSONObject("""{"fallback":{"active":true,"requested_label":"Brisbane Airport","reporting_label":"Archerfield"}}""")
        assertEquals("Archerfield BOM station (standing in for Brisbane Airport)", ObservationRules.stationLine(brisbane, WeatherPlace.BRISBANE.stationLabel))
    }
}
