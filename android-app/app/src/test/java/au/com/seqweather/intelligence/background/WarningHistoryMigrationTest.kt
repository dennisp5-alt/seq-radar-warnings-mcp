package au.com.seqweather.intelligence.background

import android.content.Context
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherPlace
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** The released app's history in real SharedPreferences is migrated once by the first check after the update. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class WarningHistoryMigrationTest {
    private val c: Context = RuntimeEnvironment.getApplication()
    private val p = c.getSharedPreferences("seq_warning_alerts", Context.MODE_PRIVATE).also { it.edit().clear().commit() }
    private fun feed(status: String = "feed_retrieved", cached: Boolean = false) = FeedData(JSONObject("""{"status":"$status","feed_ok":true,"warnings":[
        {"title":"Heatwave Warning","issued":"26/13:10 EST","source":"https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml","regional_screen":"possible_regional_match","active":true,"validity":"current_status_not_verified"},
        {"title":"Severe Thunderstorm Warning","issued":"27/14:00 EST","source":"https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml","regional_screen":"possible_regional_match","active":true,"validity":"current_status_not_verified"}]}"""),
        System.currentTimeMillis(), isCached = cached)

    @Test fun releasedHistoryIsMigratedOnceAndKeptPlaceIndependent() {
        p.edit().putStringSet("seen", setOf("Heatwave Warning|26/13:10 EST")).putBoolean("initialised", true).commit()
        WarningAlerts.check(c, feed(), WeatherPlace.TOOWOOMBA, notify = false)
        assertTrue(p.getBoolean("migrated_v2", false))
        assertFalse(p.contains("seen")); assertFalse(p.contains("initialised"))
        assertEquals(setOf("Heatwave Warning|26/13:10 EST"), p.getStringSet("legacy_seen", null))
        assertEquals(setOf("toowoomba"), p.getStringSet("initialised_places", null))
        assertTrue(p.getStringSet("consolidate_places", emptySet())!!.isEmpty())
        assertTrue(p.getString("seen_v2", "")!!.contains("toowoomba|Severe Thunderstorm Warning|27/14:00 EST"))
    }

    @Test fun unreadableReleasedHistoryMarksTheCurrentPlaceForOneConsolidatedNotice() {
        p.edit().putString("seen", "not a set").putBoolean("initialised", true).commit()
        // A background check without notification permission still records; the consolidated flag is then cleared,
        // because the plan was made. The pure planner tests cover what the notice says.
        val st = migrateLegacy(null, true, readable = false, currentPlaceId = "toowoomba")
        assertEquals(setOf("toowoomba"), st.consolidatePlaces)
        WarningAlerts.check(c, feed(), WeatherPlace.TOOWOOMBA, notify = false)
        assertTrue(p.getBoolean("migrated_v2", false))
    }

    @Test fun savedCopiesAndFailedRetrievalsLeaveTheHistoryUntouched() {
        p.edit().putStringSet("seen", setOf("Heatwave Warning|26/13:10 EST")).putBoolean("initialised", true).commit()
        WarningAlerts.check(c, feed(cached = true), WeatherPlace.TOOWOOMBA, notify = false)
        WarningAlerts.check(c, feed(status = "unavailable_not_all_clear"), WeatherPlace.TOOWOOMBA, notify = false)
        assertFalse(p.getBoolean("migrated_v2", false))
        assertEquals(setOf("Heatwave Warning|26/13:10 EST"), p.getStringSet("seen", null))
    }
}
