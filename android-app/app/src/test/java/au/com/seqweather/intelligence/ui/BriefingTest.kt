package au.com.seqweather.intelligence.ui

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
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

/**
 * Daily Forecast Briefing and sharing (Stage 3D). The draft (edit, Reset, copy without hashtags) is plain local
 * state, so these never reach the service; only Generate does. Fixture: briefing.js output for live 5 Dec data.
 */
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

    @Test fun draftEditsResetsAndStripsTagsLocally() {
        val d = BriefingDraft.from(fixture)!!
        assertTrue(d.generated.startsWith("SEQ Weather Intelligence · Toowoomba"))
        assertEquals("#Toowoomba #DarlingDowns #QLDweather", d.tags)
        assertFalse(d.isEdited)
        assertEquals(fixture.getString("text_without_hashtags"), d.withoutHashtags())
        val e = d.edit("Edited post #Toowoomba")
        assertTrue(e.isEdited); assertEquals("Edited post", e.withoutHashtags())
        assertEquals(d.generated, e.reset().edited); assertFalse(e.reset().isEdited)
        assertNull("an empty reply gives no draft", BriefingDraft.from(JSONObject("""{"status":"no_forecast_data","text":""}""")))
    }

    @Test fun screenShowsControlsAndSafeguardsBeforeAnyRequest() {
        var requests = 0
        compose.setContent { WeatherTheme { BriefingScreen(WeatherPlace.TOOWOOMBA) { requests++; FeedData(payload = fixture, receivedMs = 1L) } } }
        compose.onNodeWithText("Forecast briefing and sharing").assertExists()
        compose.onNodeWithText("nothing is posted automatically", substring = true).assertExists()
        compose.onNodeWithText("not an official forecast", substring = true).assertExists()
        for (label in listOf("Today", "Include BOM", "Independent vs BOM", "StormDesk", "Emojis", "Hashtags"))
            compose.onNodeWithText(label).assertExists()
        assertEquals("opening the screen makes no request", 0, requests)
        File("build/screenshots").mkdirs()
        val view = compose.activity.findViewById<android.view.View>(android.R.id.content)
        val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888); view.draw(Canvas(bmp))
        File("build/screenshots/briefing-01.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    @Test fun imageCardRendersAtEverySizeWithItsSafeguards() {
        val fields = fixture.getJSONObject("graphic").getJSONObject("fields")
        // Two days (the 48-hour card) is the tightest layout, especially square.
        val two = JSONObject(fields.toString()).apply { getJSONArray("days").put(JSONObject(getJSONArray("days").getJSONObject(0).toString()).put("label", "Sunday 6 December").put("storm_level", 1)) }
        assertTrue(fields.getString("warning").contains("BOM"))
        assertTrue(fields.getJSONArray("footer").join(" ").contains("Not a warning"))
        assertTrue(BriefingDraft.from(fixture)!!.caption.contains("Not a warning"))
        val old = JSONObject(fixture.toString()).apply { getJSONObject("graphic").put("fields", JSONObject().put("place", "Toowoomba")) }
        assertNull("no card without its warning line, footer and attribution", BriefingDraft.from(old)!!.card)
        File("build/screenshots").mkdirs()
        for (size in BriefingCard.Size.entries) for ((name, f) in listOf("today" to fields, "48h" to two)) {
            val bmp = BriefingCard.render(f, size)
            assertEquals(size.w, bmp.width); assertEquals(size.h, bmp.height)
            File("build/screenshots/card-$name-${size.w}x${size.h}.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }
}
