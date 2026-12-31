package au.com.seqweather.intelligence.ui

import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.time.ZonedDateTime

/**
 * AR2 stage C: the current production app reading a PR #61 severe payload (captured from the PR #61 Worker on 27 Dec)
 * shows exactly what it shows without local_evidence: the new field is ignored, nothing breaks.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class Pr61CompatibilityTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val received = 1_798_363_200_000L // 2026-12-27T09:20:00Z
    private fun raw() = javaClass.classLoader!!.getResource("fixtures/severe-pr61.json")!!.readText()

    @Before fun fixClock() { ForecastRules.clock = { ZonedDateTime.of(2026, 12, 27, 19, 25, 0, 0, ForecastRules.ZONE) } }
    @After fun resetClock() { ForecastRules.clock = { ZonedDateTime.now(ForecastRules.ZONE) } }

    private val state = androidx.compose.runtime.mutableStateOf(WeatherUiState())

    private fun collect(): List<String> {
        val list = compose.onNode(hasScrollToIndexAction())
        val count = list.fetchSemanticsNode().config[SemanticsProperties.CollectionInfo].rowCount
        val seen = LinkedHashSet<String>()
        for (i in 0 until count) {
            list.performScrollToIndex(i); compose.mainClock.advanceTimeBy(300)
            seen += compose.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text), useUnmergedTree = true)
                .fetchSemanticsNodes().flatMap { n -> n.config[SemanticsProperties.Text].map { it.text } }
        }
        list.performScrollToIndex(0); compose.mainClock.advanceTimeBy(300)
        return seen.toList()
    }

    @Test fun severeScreenIgnoresLocalEvidence() {
        val full = JSONObject(raw())
        assertTrue(full.has("local_evidence"))
        compose.mainClock.autoAdvance = false
        state.value = WeatherUiState(severe = FeedData(full, received))
        compose.setContent { WeatherTheme { Box(Modifier.fillMaxSize().background(Ink)) { SevereScreen(state.value, {}, {}) } } }
        compose.mainClock.advanceTimeBy(1500)
        val withField = collect()
        assertTrue(withField.toString(), withField.size > 20)
        state.value = WeatherUiState(severe = FeedData(JSONObject(raw()).apply { remove("local_evidence") }, received))
        compose.mainClock.advanceTimeBy(1500)
        val without = collect()
        assertEquals(without.sorted(), withField.sorted())
    }

    @Test fun appSourceNeverReadsTheNewFields() {
        val src = listOf(File("src/main/java"), File("app/src/main/java")).first { it.isDirectory }
        val hits = src.walkTopDown().filter { it.isFile && it.extension == "kt" }.filter { f -> f.name != "EvolutionStore.kt" && f.readText().let { "local_evidence" in it || "local_series" in it } }.toList()
        // EvolutionStore (AR2 stage E) only copies these fields into its on-device store; it never interprets or displays them.
        assertEquals(emptyList<File>(), hits)
    }
}
