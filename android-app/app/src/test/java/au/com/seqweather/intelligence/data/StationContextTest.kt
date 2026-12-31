package au.com.seqweather.intelligence.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Station distance and setting on the Now screen (owner request 22 Dec 2026). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class StationContextTest {
    private fun obs(wmo: String?, lat: Double? = null, lon: Double? = null) = JSONObject().apply {
        put("status", "ok")
        if (wmo != null) put("reporting_station", JSONObject().put("wmo", wmo).put("label", "x"))
        if (lat != null && lon != null) put("station_location", JSONObject().put("latitude", lat).put("longitude", lon))
    }

    @Test fun curatedPlacesUseTheExactStationPositionAndSetting() {
        assertEquals("23 km away, coastal", ObservationRules.stationContext(obs("94569", -26.60, 153.09), WeatherPlace.MOOLOOLAH))
        assertEquals("13 km away, coastal", ObservationRules.stationContext(obs("94578", -27.39, 153.13), WeatherPlace.BRISBANE))
        assertEquals("4 km away, on the range", ObservationRules.stationContext(obs("95551"), WeatherPlace.TOOWOOMBA))
        assertEquals("4 km away, inland", ObservationRules.stationContext(obs("94549"), WeatherPlace.KINGAROY))
        assertEquals("under 1 km away, inland", ObservationRules.stationContext(obs("94555"), WeatherPlace.WARWICK))
    }

    @Test fun duringAWholeStationFallbackTheStandInIsDescribed() {
        // The response names the station that actually reported; distance is from the selected place, not the usual station.
        assertEquals("14 km away, hinterland", ObservationRules.stationContext(obs("95572", -26.64, 152.94), WeatherPlace.MOOLOOLAH))
        assertEquals("1 km away, inner city", ObservationRules.stationContext(obs("94576", -27.5, 153.0), WeatherPlace.BRISBANE))
        assertEquals("12 km away, suburban", ObservationRules.stationContext(obs("94575"), WeatherPlace.BRISBANE))
    }

    @Test fun otherStationsGetDistanceOnlyFromTheReportedPosition() {
        val town = WeatherPlace.BRISBANE.copy(id = "q:test", latitude = -27.0, longitude = 152.0)
        assertEquals("under 1 km away", ObservationRules.stationContext(obs("99999", -27.0, 152.005), town))
        assertEquals("11 km away", ObservationRules.stationContext(obs(null, -27.1, 152.0), town))
    }

    @Test fun nothingIsGuessedWhenAPositionIsUnknown() {
        assertNull(ObservationRules.stationContext(obs("99999"), WeatherPlace.BRISBANE))
        assertNull(ObservationRules.stationContext(null, WeatherPlace.BRISBANE))
        val unknownPlace = WeatherPlace.BRISBANE.copy(id = "q:nowhere", latitude = null, longitude = null)
        assertNull(ObservationRules.stationContext(obs("94578"), unknownPlace))
    }
}
