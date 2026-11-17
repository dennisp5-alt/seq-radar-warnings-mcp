package au.com.seqweather.intelligence.ui

import au.com.seqweather.intelligence.data.FeedData
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Atmosphere reliability (17 Nov 2026): retrieval time, last good copy, cached models and manual retry. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AtmosphereRetrievalTest {
    private fun p(json: String) = JSONObject(json)

    @Test fun liveShowsRetrievalTime() {
        val line = AtmosText.retrievalLine(p("""{"status":"ok","retrieval":{"mode":"live","retrieved_utc":"2026-11-17T08:42:00Z","age_minutes":0}}"""))
        assertEquals("Retrieved 6:42 PM AEST", line)
    }

    @Test fun lastGoodCopySaysHowOldAndWhy() {
        val line = AtmosText.retrievalLine(p("""{"status":"ok","retrieval":{"mode":"last_good","retrieved_utc":"2026-11-17T08:42:00Z","age_minutes":35,
            "reason":"Weather upstream skipped: recently slow (api.open-meteo.com timed out in the last 5 min)"}}"""))!!
        assertTrue(line.startsWith("Showing the last good copy, retrieved 6:42 PM AEST (35 min ago)."))
        assertTrue(line.contains("Open-Meteo was slow a few minutes ago"))
    }

    @Test fun nothingWithinThreeHours() {
        val line = AtmosText.retrievalLine(p("""{"status":"unavailable","retrieval":{"mode":"none","retrieved_utc":"2026-11-17T02:00:00Z","max_age_minutes":180,"reason":"Upstream HTTP 503"}}"""))!!
        assertTrue(line, line.startsWith("No data in the last 3 hours (last retrieved 12:00 PM AEST). Upstream HTTP 503."))
    }

    @Test fun modelsFilledFromLastGoodCopyAreNamed() {
        val line = AtmosText.cachedModelsLine(p("""{"retrieval":{"mode":"live"},"models":[
            {"label":"ECMWF","status":"ok","from_cache":false},{"label":"ICON","status":"ok","from_cache":true,"fetched_utc":"2026-11-17T08:12:00Z"}]}"""))
        assertEquals("ICON from the copy retrieved 6:12 PM AEST (missing from the latest update).", line)
        assertNull(AtmosText.cachedModelsLine(p("""{"retrieval":{"mode":"live"},"models":[{"label":"ECMWF","status":"ok","from_cache":false}]}""")))
    }

    @Test fun retryShownOnlyWhenUseful() {
        assertFalse(AtmosText.showRetry(FeedData(p("""{"status":"ok","retrieval":{"mode":"live"}}"""))))
        assertTrue(AtmosText.showRetry(FeedData(p("""{"status":"ok","retrieval":{"mode":"last_good"}}"""))))
        assertTrue(AtmosText.showRetry(FeedData(p("""{"status":"unavailable"}"""))))
        assertTrue(AtmosText.showRetry(FeedData(error = "Weather service timed out")))
        assertEquals("Updated less than a minute ago. Try again in 42 s.",
            AtmosText.refreshRefused(p("""{"refresh":{"accepted":false,"retry_after_s":42}}""")))
        assertNull(AtmosText.refreshRefused(p("""{"refresh":{"accepted":true}}""")))
    }
}
