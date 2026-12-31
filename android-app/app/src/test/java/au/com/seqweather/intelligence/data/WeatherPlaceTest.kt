package au.com.seqweather.intelligence.data

import org.junit.Assert.*
import org.junit.Test

class WeatherPlaceTest {
    @Test fun placeKeysMatchService() {
        assertEquals(listOf("toowoomba","brisbane","mooloolah","kingaroy","warwick"),
            WeatherPlace.entries.map { it.id })
    }
    @Test fun stationAndWarningKeysAreAllowlisted() {
        val stations=setOf("toowoomba","brisbanecity","sunshine","kingaroy","warwick")
        val warningAreas=setOf("toowoomba","warwick","brisbane","sunshine","kingaroy")
        val radarAreas=setOf("toowoomba","brisbane","sunshine","kingaroy")
        for(place in WeatherPlace.entries) {
            assertTrue(place.stationId in stations)
            assertTrue(place.warningArea in warningAreas)
            assertTrue(place.radarPlace in radarAreas)
            assertTrue(place.bomForecastUrl.startsWith("https://www.bom.gov.au/places/qld/"))
        }
    }
    @Test fun warwickScreensItsOwnWarnings() {
        assertEquals("warwick", WeatherPlace.WARWICK.warningArea)
    }
    @Test fun badStoredLocationDefaultsSafely() {
        assertEquals(WeatherPlace.TOOWOOMBA,WeatherPlace.fromId("invalid"))
        assertEquals(WeatherPlace.TOOWOOMBA,WeatherPlace.fromId(null))
        assertEquals(WeatherPlace.MOOLOOLAH,WeatherPlace.fromId("mooloolah"))
    }
}
