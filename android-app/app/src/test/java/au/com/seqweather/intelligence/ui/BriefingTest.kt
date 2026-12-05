package au.com.seqweather.intelligence.ui

import android.content.ClipboardManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherPlace
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Daily Forecast Briefing and sharing (Stage 3D): one request per Generate; editing, copying, Reset and Save stay on the phone. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w360dp-h800dp-xhdpi")
class BriefingTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val fixture by lazy { JSONObject(javaClass.classLoader!!.getResource("fixtures/briefing.json")!!.readText()) }

    @Test fun copyWithoutHashtagsKeepsTheEdits() {
        val text = "Storms possible this afternoon. My note.\n\n#Toowoomba #DarlingDowns #QLDweather"
        assertEquals("Storms possible this afternoon. My note.", withoutTags(text, "#Toowoomba #DarlingDowns #QLDweather"))
        assertEquals("Hi #Toowoombans", withoutTags("Hi #Toowoombans #Toowoomba", "#Toowoomba"))
    }

    @Test fun generateOnceThenEditCopyResetAndSaveWithoutFurtherRequests() {
        var requests = 0; var lastQuery = ""
        compose.mainClock.autoAdvance = false
        compose.setContent {
            WeatherTheme {
                BriefingScreen(WeatherPlace.TOOWOOMBA) { q -> requests++; lastQuery = q; FeedData(payload = fixture, receivedMs = 1L) }
            }
        }
        tap("Generate")
        // The request runs in a coroutine started by the click; let it run and recompose.
        settle()
        assertEquals("one request per Generate", 1, requests)
        assertTrue(lastQuery, lastQuery.contains("period=today") && lastQuery.contains("mode=independent") && lastQuery.contains("hashtags=1"))
        compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("Preview (editable)"))
        compose.onNodeWithText("Preview (editable)").assertExists()
        shot("briefing-01")

        val field = compose.onNode(hasSetTextAction())
        field.performTextReplacement("Edited post #Toowoomba")
        settle()
        compose.onNodeWithText("edited", substring = true).assertExists()
        tap("Copy without hashtags")
        val cm = compose.activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        assertEquals("Edited post", cm.primaryClip!!.getItemAt(0).text.toString())

        tap("Reset")
        tap("Save copy"); settle()
        compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("Saved copies"))
        compose.onNodeWithText("Saved copies").assertExists()
        assertEquals("editing, copying, Reset and Save make no request", 1, requests)
        shot("briefing-02")
    }

    private fun tap(label: String) {
        compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(label))
        compose.onNodeWithText(label).performSemanticsAction(SemanticsActions.OnClick)
        settle()
    }

    private fun settle() { repeat(10) { compose.mainClock.advanceTimeBy(100); compose.waitForIdle() } }

    private fun shot(name: String) {
        File("build/screenshots").mkdirs()
        val view = compose.activity.findViewById<android.view.View>(android.R.id.content)
        val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888); view.draw(Canvas(bmp))
        File("build/screenshots/$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}
