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
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Forecast Accuracy on the Accuracy tab, from the report the real pipeline produces for 16 Nov 2026
 * (fixtures made by tools/make-android-fixtures.mjs). No placeholder values; insufficient samples say so.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35])
class AccuracyTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private fun fx(n: String) = JSONObject(javaClass.classLoader!!.getResource("fixtures/$n.json")!!.readText())
    private val report by lazy { fx("accuracy") }
    private val case by lazy { fx("accuracy-case") }

    @Test fun insufficientSamplesShowNoPercentages() {
        val hail = report.getJSONObject("severe").getJSONObject("d0").getJSONObject("hazards").getJSONObject("hail").getJSONObject("observed")
        assertEquals("0 hits · 1 missed · 0 false alarms · 0 correct no-event", AccuracyText.counts(hail))
        assertEquals("Insufficient evidence: 1 of 30 cases, 1 of 5 observed events", AccuracyText.scoreLine(hail, 30, 5))
        val ok = JSONObject("""{"status":"provisional","pod":0.667,"far":0.2,"csi":0.571,"bias":0.833}""")
        assertEquals("POD 0.67 · FAR 0.20 · CSI 0.57 · Bias 0.83 (provisional)", AccuracyText.scoreLine(ok, 30, 5))
    }

    @Test fun outcomesAreObservedNotObservedOrUnknown() {
        val o = report.getJSONArray("review").getJSONObject(0).getJSONObject("outcomes")
        assertEquals("observed", AccuracyText.observed(o.getJSONObject("hail")))
        assertEquals("observed", AccuracyText.observed(o.getJSONObject("wind")))
        assertEquals("unknown", AccuracyText.observed(o.getJSONObject("rain")))
        assertEquals("unknown", AccuracyText.observed(null))
        assertEquals("not observed", AccuracyText.observed(JSONObject("""{"observed":false}""")))
    }

    @Test fun timingAndRankingWording() {
        val t = report.getJSONArray("review").getJSONObject(0).getJSONObject("timing")
        assertEquals("+3.9 h after the forecast peak period", AccuracyText.timing(t))
        assertEquals("Inside the forecast peak period", AccuracyText.timing(JSONObject("""{"status":"scored","signed_hours":0}""")))
        assertEquals("Event time approximate: not scored", AccuracyText.timing(JSONObject("""{"status":"approximate_not_scored"}""")))
        val r = report.getJSONObject("models").getJSONObject("d0:temperature").getJSONObject("ranking")
        assertEquals("Not ranked: 0 of 7 days with identical samples", AccuracyText.ranking(r))
        assertEquals("no scored days", AccuracyText.modelCell(null, "°C"))
    }

    private fun clipped(): List<String> = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true)
        .fetchSemanticsNodes().mapNotNull { node ->
            val results = mutableListOf<TextLayoutResult>()
            node.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(results)
            val r = results.firstOrNull() ?: return@mapNotNull null
            val text = r.layoutInput.text.text
            if (r.lineCount == 0) null else if (r.getLineEnd(r.lineCount - 1, visibleEnd = true) < text.trimEnd().length) text else null
        }

    private fun scrollAll(prefix: String): Pair<Set<String>, Set<String>> {
        val list = compose.onNode(hasScrollToIndexAction())
        val count = list.fetchSemanticsNode().config[SemanticsProperties.CollectionInfo].rowCount
        val seen = mutableSetOf<String>(); val cut = mutableSetOf<String>()
        File("build/screenshots").mkdirs()
        for (i in 0 until count) {
            list.performScrollToIndex(i); compose.mainClock.advanceTimeBy(300)
            cut += clipped()
            seen += compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true)
                .fetchSemanticsNodes().flatMap { n -> n.config[SemanticsProperties.Text].map { it.text } }
            if (i < 14) {
                val view = compose.activity.findViewById<android.view.View>(android.R.id.content)
                val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888); view.draw(Canvas(bmp))
                File("build/screenshots/$prefix-%02d.png".format(i)).outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
            }
        }
        return seen to cut
    }

    @Test @Config(qualifiers = "w360dp-h800dp-xhdpi") fun accuracyTabAt130PercentFont() {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, 1.3f)) {
                WeatherTheme { Box(Modifier.fillMaxSize().background(Ink)) {
                    InsightsScreen(WeatherUiState(accuracy = FeedData(report, 1794878000000L), accuracyCase = FeedData(case, 1794878000000L)), {})
                } }
            }
        }
        compose.mainClock.advanceTimeBy(1500)
        val (seen, cut) = scrollAll("accuracy-severe-130")
        val blob = seen.joinToString("\n")
        for (s in listOf("Forecast accuracy", "AT A GLANCE", "INSUFFICIENT EVIDENCE", "Large hail", "Insufficient evidence: 1 of 30 cases, 1 of 5 observed events",
                "TIMING OF THE PEAK PERIOD", "RECURRING ERRORS"))
            assertTrue("missing: $s", blob.contains(s))
        assertFalse("no invented ratings", Regex("\\b(9\\d|100)\\s?%|\\d/10").containsMatchIn(blob))
        assertTrue("Clipped: $cut", cut.isEmpty())
        // Case study tab.
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(3); compose.mainClock.advanceTimeBy(300)
        compose.onNodeWithText("Case study").performClick(); compose.mainClock.advanceTimeBy(500)
        val (seen2, cut2) = scrollAll("accuracy-case-130")
        val blob2 = seen2.joinToString("\n")
        for (s in listOf("Toowoomba thunderstorms, 16 November 2026", "LOCAL REPORTED EVENT", "Large hail — miss (eyewitness-based)", "Damaging wind — hit (measured)", "FINDINGS"))
            assertTrue("missing: $s", blob2.contains(s))
        assertTrue("Clipped: $cut2", cut2.isEmpty())
    }
}
