package au.com.seqweather.intelligence.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.ZonedDateTime

/**
 * The real Now screen for Mooloolah Valley and Brisbane with the observation responses the server sends since PR #47
 * and #52: rain from another station only when the main station's own value is missing, always with that station's
 * name and reading time; the station line names the reporting station only during a whole-station fallback.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w412dp-h1600dp-xhdpi")
class NowRainAttributionTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val received = ZonedDateTime.of(2026, 12, 21, 18, 9, 0, 0, ForecastRules.ZONE).toInstant().toEpochMilli()

    @Before fun fixClock() { ForecastRules.clock = { ZonedDateTime.of(2026, 12, 21, 18, 10, 0, 0, ForecastRules.ZONE) } }
    @After fun resetClock() { ForecastRules.clock = { ZonedDateTime.now(ForecastRules.ZONE) } }

    private fun obs(station: String, label: String, wind: String, ownRain: String, extra: String = "",
                    observed: String = "2026-12-21T07:59:00Z") = JSONObject("""
        {"status":"ok","station":"$station","station_label":"$label","observed_utc":"$observed","observation_age_minutes":11,
         "latest":{"time_utc":"$observed","station_name":"$label","temperature_c":23.2,"relative_humidity_percent":85,"dew_point_c":20.5,
           "wind_kmh":9,"gust_kmh":15,"wind_direction":"$wind","pressure_msl_hpa":1012.1,"rain_since_9am_mm":$ownRain}$extra}""")
    private fun alt(station: String, label: String, wmo: String, value: String = "8.4", observed: String = "2026-12-21T07:30:00Z") =
        ""","field_fallbacks":{"rain_since_9am_mm":{"status":"alternative_station","value_mm":$value,"station":"$station",
           "station_label":"$label","wmo":"$wmo","observed_utc":"$observed","observation_age_minutes":40,
           "display":"Rain since 9 am: $value mm · Measured at $label"}}"""

    private fun render(place: WeatherPlace, o: JSONObject, name: String) {
        compose.mainClock.autoAdvance = false
        compose.setContent { WeatherTheme { Box(Modifier.fillMaxSize().background(Ink)) {
            NowScreen(WeatherUiState(observations = FeedData(o, received), place = place), {}, {}, {}, {}) } } }
        compose.mainClock.advanceTimeBy(1500)
        val view = compose.activity.findViewById<android.view.View>(android.R.id.content)
        val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(bmp)); File("build/screenshots").mkdirs()
        File("build/screenshots/rain-$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
    private fun has(text: String) = compose.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty()
    private fun assertHas(text: String) = check(has(text)) { "expected on screen: $text" }
    private fun assertNot(text: String) = check(!has(text)) { "must not be on screen: $text" }

    @Test fun mooloolahPrimaryRainMissingNambourAttributed() {
        render(WeatherPlace.MOOLOOLAH, obs("sunshine", "Sunshine Coast Airport", "E", "null", alt("nambour", "Nambour", "95572")), "mooloolah-field-fallback")
        assertHas("23.2")                                                    // primary measurements kept
        assertHas("Sunshine Coast Airport BOM station (regional)  ·  E")     // no whole-station fallback: built-in label
        assertHas("RAIN SINCE 9 AM · NAMBOUR")                               // the tile names the other station
        assertHas("Rain since 9 am: 8.4 mm · Measured at Nambour · 21 Dec 5:30 PM AEST (40 min old). Sunshine Coast Airport has no rain reading right now.")
        assertHas("Measured at Sunshine Coast Airport · 21 Dec 5:59 PM AEST")
    }

    @Test fun mooloolahAlternativeStaleOnThePhoneShowsUnavailable() {
        render(WeatherPlace.MOOLOOLAH, obs("sunshine", "Sunshine Coast Airport", "E", "null",
            alt("nambour", "Nambour", "95572", observed = "2026-12-21T06:30:00Z")), "mooloolah-stale-alternative")
        assertNot("NAMBOUR"); assertNot("Measured at Nambour"); assertHas("RAIN SINCE 9 AM")
    }

    @Test fun mooloolahGenuineZeroKept() {
        render(WeatherPlace.MOOLOOLAH, obs("sunshine", "Sunshine Coast Airport", "E", "0.0", alt("nambour", "Nambour", "95572")), "mooloolah-zero")
        assertNot("Measured at Nambour"); assertHas("RAIN SINCE 9 AM"); assertHas("0.0")
    }

    @Test fun mooloolahWholeStationFallbackNamesNambour() {
        val o = obs("nambour", "Nambour", "SE", "11.2", ""","requested_station":"sunshine","requested_station_label":"Sunshine Coast Airport",
            "fallback":{"active":true,"requested_station":"sunshine","requested_label":"Sunshine Coast Airport","reporting_station":"nambour","reporting_label":"Nambour"}""")
        o.getJSONObject("latest").put("station_name", "Nambour (standing in for Sunshine Coast Airport)")
        render(WeatherPlace.MOOLOOLAH, o, "mooloolah-station-fallback")
        assertHas("Nambour BOM station (standing in for Sunshine Coast Airport)  ·  SE")
        assertNot("Sunshine Coast Airport BOM station (regional)")
        assertHas("Measured at Nambour (standing in for Sunshine Coast Airport)")
    }

    // Brisbane's station is Brisbane city from 22 Dec 2026; Brisbane Airport is its first alternative.
    @Test fun brisbanePrimaryOperational() {
        render(WeatherPlace.BRISBANE, obs("brisbanecity", "Brisbane", "NE", "0.6"), "brisbane-primary")
        assertHas("Brisbane BOM station (city)  ·  NE"); assertHas("0.6"); assertNot("Measured at Brisbane Airport"); assertNot("·  NE  ·")
    }

    @Test fun brisbaneRainFromBrisbaneAirport() {
        render(WeatherPlace.BRISBANE, obs("brisbanecity", "Brisbane", "NE", "null", alt("brisbane", "Brisbane Airport", "94578", value = "2.6")), "brisbane-field-fallback")
        assertHas("RAIN SINCE 9 AM · BRISBANE AIRPORT")
        assertHas("Rain since 9 am: 2.6 mm · Measured at Brisbane Airport")
        assertHas("Brisbane has no rain reading right now.")
    }

    // Station distance and setting (owner request 22 Dec 2026): shown after the station name when the response gives
    // the reporting station; the other tests' responses carry no position, and then nothing is added.
    @Test fun stationLineShowsDistanceAndSetting() {
        val where = ""","reporting_station":{"key":"sunshine","wmo":"94569","label":"Sunshine Coast Airport"},"station_location":{"latitude":-26.6,"longitude":153.09}"""
        render(WeatherPlace.MOOLOOLAH, obs("sunshine", "Sunshine Coast Airport", "E", "3.4", where), "station-context")
        assertHas("Sunshine Coast Airport BOM station (regional) — 23 km away, coastal  ·  E")
    }
}
