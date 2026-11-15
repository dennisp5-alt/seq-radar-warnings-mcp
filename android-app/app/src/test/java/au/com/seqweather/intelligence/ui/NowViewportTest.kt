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
import org.junit.Assert.assertTrue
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
 * Realistic phone viewports (360×800 and 412×892 dp) at 100 % and 130 % font. Scrolls the real Now
 * screen item by item and fails if any visible text is clipped or a key section cannot be reached.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35])
class NowViewportTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val received = 1794779880000L

    private fun fixture(name: String) = JSONObject(javaClass.classLoader!!.getResource("fixtures/$name.json")!!.readText())
    private fun state() = WeatherUiState(
        observations = FeedData(fixture("observations"), received), glance = FeedData(fixture("glance"), received),
        severe = FeedData(fixture("severe"), received), warnings = FeedData(fixture("warnings"), received))

    @Before fun fixClock() { ForecastRules.clock = { ZonedDateTime.of(2026, 11, 16, 7, 58, 0, 0, ForecastRules.ZONE) } }
    @After fun resetClock() { ForecastRules.clock = { ZonedDateTime.now(ForecastRules.ZONE) } }

    private fun render(fontScale: Float) {
        compose.mainClock.autoAdvance = false
        compose.setContent {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, fontScale)) {
                WeatherTheme { Box(Modifier.fillMaxSize().background(Ink)) { NowScreen(state(), {}, {}, {}, {}) } }
            }
        }
        compose.mainClock.advanceTimeBy(1500)
    }

    private fun save(name: String) {
        val view = compose.activity.findViewById<android.view.View>(android.R.id.content)
        val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(bmp))
        File("build/screenshots").mkdirs()
        File("build/screenshots/$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    /** Texts on screen that are cut short (more characters than fit in the allowed lines). */
    private fun clippedTexts(): List<String> = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true)
        .fetchSemanticsNodes().mapNotNull { node ->
            val results = mutableListOf<TextLayoutResult>()
            node.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(results)
            val r = results.firstOrNull() ?: return@mapNotNull null
            // Characters cut off: the last laid-out line ends before the text does (maxLines reached).
            // (hasVisualOverflow is unreliable here: Robolectric font metrics flag nearly every text.)
            val text = r.layoutInput.text.text
            if (r.lineCount == 0) return@mapNotNull null
            val end = r.getLineEnd(r.lineCount - 1, visibleEnd = true)
            if (end < text.trimEnd().length) text else null
        }

    /** Texts currently laid out and inside the window. */
    private fun visibleTexts(): List<String> = compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true)
        .fetchSemanticsNodes().filter { n -> n.boundsInWindow.let { it.height > 0 && it.bottom > 0 && it.top < compose.activity.window.decorView.height } }
        .flatMap { n -> n.config[SemanticsProperties.Text].map { it.text } }

    /**
     * Scrolls item by item with instant index scrolling (animated scrolls never finish under the manual
     * test clock). Returns clipped texts and every text seen on screen. Saves frames when asked.
     */
    private fun scrollThrough(prefix: String?): Pair<Set<String>, Set<String>> {
        val list = compose.onNode(hasScrollToIndexAction())
        val count = list.fetchSemanticsNode().config[SemanticsProperties.CollectionInfo].rowCount
        val clipped = mutableSetOf<String>()
        val seen = mutableSetOf<String>()
        for (i in 0 until count) {
            list.performScrollToIndex(i)
            compose.mainClock.advanceTimeBy(300)
            clipped += clippedTexts()
            seen += visibleTexts()
            if (prefix != null) save("$prefix-%02d".format(i))
        }
        return clipped to seen
    }

    private fun check(label: String, prefix: String?) {
        val (clipped, seen) = scrollThrough(prefix)
        val blob = seen.joinToString("\n")
        val missing = listOf("Monday 16 November", "NEXT 12 HOURS", "HOURLY · NEXT 48 HOURS", "Tuesday 17 November", "Next 7 days")
            .filter { !blob.contains(it) }
        assertTrue("Sections not reachable by scrolling at $label: $missing", missing.isEmpty())
        assertTrue("Clipped text at $label: $clipped", clipped.isEmpty())
    }

    @Test @Config(qualifiers = "w360dp-h800dp-xhdpi") fun phone360x800Font130() {
        render(1.3f); check("360×800, 130 %", "viewport-360x800-font130")
    }
    @Test @Config(qualifiers = "w360dp-h800dp-xhdpi") fun phone360x800Font100() {
        render(1f); check("360×800, 100 %", null)
    }
    @Test @Config(qualifiers = "w412dp-h892dp-xhdpi") fun phone412x892Font130() {
        render(1.3f); save("viewport-412x892-font130-first"); check("412×892, 130 %", null)
    }
    @Test @Config(qualifiers = "w412dp-h892dp-xhdpi") fun phone412x892Font100() {
        render(1f); check("412×892, 100 %", null)
    }
}
