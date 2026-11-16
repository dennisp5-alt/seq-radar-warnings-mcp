package au.com.seqweather.intelligence.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Density
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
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
 * Phase 5A on the Models screen, from the real Open-Meteo response for Toowoomba captured on 16 Nov 2026
 * (fixture made by tools/make-android-fixtures.mjs). Checks per-model availability wording and that
 * nothing is clipped at 360×800 dp with 130 % font.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35])
class AtmosphereTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val payload by lazy { JSONObject(javaClass.classLoader!!.getResource("fixtures/atmosphere.json")!!.readText()) }

    @Before fun fixClock() { ForecastRules.clock = { ZonedDateTime.of(2026, 11, 16, 13, 5, 0, 0, ForecastRules.ZONE) } }
    @After fun resetClock() { ForecastRules.clock = { ZonedDateTime.now(ForecastRules.ZONE) } }

    private fun cells(section: JSONObject): List<Pair<AtmosText.Row, String>> {
        val models = (0 until payload.getJSONArray("models").length()).map { payload.getJSONArray("models").getJSONObject(it) }
        val per = (0 until section.getJSONArray("models").length()).map { section.getJSONArray("models").getJSONObject(it) }
        return AtmosText.ROWS.map { row ->
            row to AtmosText.rowLine(row, models.map { m ->
                m.optString("label") to (m.optJSONObject("fields")?.optString(row.field) to
                    per.firstOrNull { it.optString("label") == m.optString("label") }?.optJSONObject("summary"))
            })
        }
    }

    @Test fun eachModelShowsOnlyWhatItSupplies() {
        val today = cells(payload.getJSONObject("today")).associate { it.first.label to it.second }
        assertEquals("ECMWF 35 mm · GFS 40 mm · ICON not supplied", today["Precipitable water · highest"])
        assertEquals("ECMWF not supplied · GFS not supplied · ICON 12.7 km", today["Convective cloud top · highest"])
        assertTrue(today["Convective cloud · hours"]!!.endsWith("ICON 6 of 11 h"))
        assertEquals("ECMWF not supplied · GFS 3.6 km · ICON 3.9 km", today["Freezing level · lowest"])
        assertEquals("ECMWF not split · GFS 11% · ICON 100%", today["Share from convective showers"])
        assertEquals("ECMWF rain 7 h · GFS not supplied · ICON not supplied", today["Precipitation type"])
        assertTrue(today["Wet-bulb temperature · highest"]!!.matches(Regex("ECMWF \\d+ °C · GFS \\d+ °C · ICON \\d+ °C")))
    }

    @Test fun aDryDayIsSaidPlainly() {
        val tomorrow = cells(payload.getJSONObject("tomorrow")).associate { it.first.label to it.second }
        assertEquals("ECMWF not split · GFS no precipitation · ICON 100%", tomorrow["Share from convective showers"])
        assertEquals("ECMWF no precipitation · GFS not supplied · ICON not supplied", tomorrow["Precipitation type"])
        assertEquals("TODAY · MONDAY 16 NOVEMBER", AtmosText.heading("Today", "2026-11-16"))
    }

    @Test fun missingIsNeverZero() {
        assertEquals("not supplied", AtmosText.cell("not_supplied", "0 mm"))
        assertEquals("—", AtmosText.cell("available", null))
        assertEquals("not split", AtmosText.cell("not_split", "0%"))
        val row = AtmosText.ROWS.first()
        assertEquals("ECMWF unavailable", AtmosText.rowLine(row, listOf("ECMWF" to (null to null))))
    }

    @Test fun savedCopyFromYesterdayDropsItsOldToday() {
        assertEquals(listOf("2026-11-16", "2026-11-17"), AtmosText.currentSections(payload, "2026-11-16").map { it.optString("date_aest") })
        assertEquals(listOf("2026-11-17"), AtmosText.currentSections(payload, "2026-11-17").map { it.optString("date_aest") })
        assertTrue(AtmosText.currentSections(null, "2026-11-16").isEmpty())
    }

    @Test fun runTimesAreShown() {
        val models = (0 until payload.getJSONArray("models").length()).map { payload.getJSONArray("models").getJSONObject(it) }
        assertEquals("Model runs: ECMWF 16 Nov 10:00 AM AEST · GFS 16 Nov 10:00 AM AEST · ICON 16 Nov 10:00 AM AEST", AtmosText.runLine(models))
    }

    private fun clipped(): List<String> = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true)
        .fetchSemanticsNodes().mapNotNull { node ->
            val results = mutableListOf<TextLayoutResult>()
            node.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(results)
            val r = results.firstOrNull() ?: return@mapNotNull null
            val text = r.layoutInput.text.text
            if (r.lineCount == 0) null else if (r.getLineEnd(r.lineCount - 1, visibleEnd = true) < text.trimEnd().length) text else null
        }

    @Test @Config(qualifiers = "w360dp-h800dp-xhdpi") fun modelsScreenAt130PercentFont() {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, 1.3f)) {
                WeatherTheme { Box(Modifier.fillMaxSize().background(Ink)) {
                    ModelsScreen(WeatherUiState(atmosphere = FeedData(payload, 1794805500000L)), {})
                } }
            }
        }
        compose.mainClock.advanceTimeBy(1500)
        val list = compose.onNode(hasScrollToIndexAction())
        val count = list.fetchSemanticsNode().config[SemanticsProperties.CollectionInfo].rowCount
        val seen = mutableSetOf<String>(); val cut = mutableSetOf<String>()
        File("build/screenshots").mkdirs()
        for (i in 0 until count) {
            list.performScrollToIndex(i); compose.mainClock.advanceTimeBy(300)
            cut += clipped()
            seen += compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true)
                .fetchSemanticsNodes().flatMap { n -> n.config[SemanticsProperties.Text].map { it.text } }
            val view = compose.activity.findViewById<android.view.View>(android.R.id.content)
            val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888); view.draw(Canvas(bmp))
            File("build/screenshots/models-atmos-130-%02d.png".format(i)).outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
        val blob = seen.joinToString("\n")
        for (s in listOf("EXTRA MODEL FIELDS · EXPERIMENTAL", "TODAY · MONDAY 16 NOVEMBER", "TOMORROW · TUESDAY 17 NOVEMBER", "PRECIPITABLE WATER · HIGHEST", "ICON not supplied"))
            assertTrue("missing on screen: $s", blob.contains(s))
        assertTrue("risk wording must not appear", !Regex("\\b(risk|likely|chance)\\b", RegexOption.IGNORE_CASE).containsMatchIn(
            seen.filter { it.contains("Precipitable water peaks") || it.contains("convective cloud in") }.joinToString(" ")))
        assertTrue("Clipped text: $cut", cut.isEmpty())
    }
}
