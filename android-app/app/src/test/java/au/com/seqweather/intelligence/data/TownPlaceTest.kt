package au.com.seqweather.intelligence.data

import au.com.seqweather.intelligence.ui.radarUrl
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Phase 9: places from the device's approximate location. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class TownPlaceTest {
    private val roma = JSONObject("""{"status":"ok","area":"q:roma","kind":"town","label":"Roma","district":"Maranoa and Warrego",
        "rounded":{"latitude":-26.6,"longitude":148.8},"centre":{"latitude":-26.5674,"longitude":148.7875},"distance_km":4,
        "coverage":{"severe_verified":false,"storm_map":false,"note":"Severe-storm rules and the backtest come from the Toowoomba area; they have not been verified for Maranoa and Warrego."},
        "nearest_stations":[{"id":"bom:94515","label":"Roma Airport","distance_km":5}],
        "bom_page":"https://www.bom.gov.au/places/qld/roma/forecast/"}""")

    @Test fun roundsToAboutTenKilometres() {
        assertEquals(-27.6, ApproxLocation.round(-27.55432), 1e-9)
        assertEquals(152.0, ApproxLocation.round(151.95678), 1e-9)
    }

    @Test fun townPlaceFromServiceAnswer() {
        val p = WeatherPlace.fromPlaceResponse(roma)!!
        assertEquals("q:roma", p.id); assertEquals("Roma", p.label); assertTrue(p.isTown); assertFalse(p.hasStormMap)
        assertEquals("bom:94515", p.stationId); assertEquals("q:roma", p.warningArea); assertNull(p.skillStation)
        assertTrue(p.coverageNote!!.contains("not been verified")); assertTrue(p.fromLocation)
    }

    @Test fun curatedAreaKeepsItsFullSetUp() {
        val r = JSONObject("""{"status":"ok","area":"toowoomba","kind":"curated","label":"Toowoomba / Darling Downs"}""")
        assertEquals(WeatherPlace.TOOWOOMBA, WeatherPlace.fromPlaceResponse(r))
    }

    @Test fun rejectsOutsideCoverageAndBadIds() {
        assertNull(WeatherPlace.fromPlaceResponse(JSONObject("""{"status":"outside_coverage"}""")))
        assertNull(WeatherPlace.fromPlaceResponse(JSONObject("""{"status":"ok","area":"q:../../x","label":"X"}""")))
        val bad = JSONObject(roma.toString()).put("nearest_stations", org.json.JSONArray().put(JSONObject("""{"id":"x;alert(1)","label":"X"}""")))
            .put("bom_page", "https://evil.example/")
        val p = WeatherPlace.fromPlaceResponse(bad)!!
        assertEquals("", p.stationId); assertEquals("https://www.bom.gov.au/qld/", p.bomForecastUrl)
    }

    @Test fun storedTownPlaceRoundTrips() {
        val p = WeatherPlace.fromPlaceResponse(roma)!!
        assertEquals(p, WeatherPlace.fromJson(p.toJson()))
    }

    @Test fun radarUrlForTownAndCuratedPlaces() {
        val p = WeatherPlace.fromPlaceResponse(roma)!!
        val u = radarUrl(p)
        assertTrue(u, u.contains("?area=q%3Aroma&lat=-26.5674&lon=148.7875&label=Roma&station=bom%3A94515"))
        assertTrue(radarUrl(WeatherPlace.TOOWOOMBA).endsWith("/map?place=toowoomba"))
    }
}
