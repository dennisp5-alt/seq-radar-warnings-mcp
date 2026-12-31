package au.com.seqweather.intelligence.data

import android.content.Context
import org.robolectric.RuntimeEnvironment
import au.com.seqweather.intelligence.investigation.FeedKind
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.time.Instant

/** AR2 stage E: the bounded on-device store of the previous model evidence. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class EvolutionStoreTest {
    private val prefs = RuntimeEnvironment.getApplication().getSharedPreferences("evo-test", Context.MODE_PRIVATE).also { it.edit().clear().commit() }
    private val now = 1_798_363_800_000L
    private fun payload(run: String, extra: Boolean = true, checked: String = if (run.startsWith("2026-12-27")) "2026-12-27T09:00:00Z" else "2026-12-27T03:00:00Z") = JSONObject("""{"status":"ok","checked_utc":"$checked",
        "official_warnings":{"text":"x"},"observations":{"stations":[]},"geography":[{"name":"Toowoomba","latitude":-27.56,"longitude":151.95}],
        "models":[{"model":"ecmwf_ifs025","label":"ECMWF","source_kind":"deterministic","status":"ok","fetched_utc":"2026-12-27T03:00:00Z","run":{"run_init_utc":"$run"}}]
        ${if (extra) ""","local_series":{"schema":"local-series-1","valid_utc":["2026-12-27T09:00:00Z"],"models":[]}""" else ""}}""")

    @Test fun keptOnlyWhenANewerRunReplacesIt() {
        EvolutionStore.remember(prefs, "severe_toowoomba", payload("2026-12-26T18:00:00.000Z"), now - 6 * 3_600_000, payload("2026-12-26T18:00:00.000Z"), now)
        assertNull(EvolutionStore.read(prefs, "severe_toowoomba", now))
        EvolutionStore.remember(prefs, "severe_toowoomba", payload("2026-12-26T18:00:00.000Z"), now - 6 * 3_600_000, payload("2026-12-27T00:00:00.000Z"), now)
        val stored = EvolutionStore.read(prefs, "severe_toowoomba", now)
        assertNotNull(stored)
        val j = JSONObject(stored!!.first)
        assertTrue(j.has("local_series") && j.has("models") && j.has("geography"))
        assertFalse("warnings and observations are never stored", j.has("official_warnings") || j.has("observations"))
        assertEquals(now - 6 * 3_600_000, stored.second)
    }

    @Test fun nothingStoredWithoutModelEvidence() {
        EvolutionStore.remember(prefs, "severe_toowoomba", payload("2026-12-26T18:00:00.000Z", extra = false), now - 1000, payload("2026-12-27T00:00:00.000Z"), now)
        assertNull(EvolutionStore.read(prefs, "severe_toowoomba", now))
    }

    @Test fun boundedByAgeAndNumberOfPlaces() {
        EvolutionStore.remember(prefs, "severe_toowoomba", payload("a", checked = "2026-12-27T03:00:00Z"), now - EvolutionStore.MAX_AGE_MS - 1, payload("b", checked = "2026-12-27T09:00:00Z"), now)
        assertNull("older than 72 h is not used", EvolutionStore.read(prefs, "severe_toowoomba", now))
        for (i in 1..10) EvolutionStore.remember(prefs, "severe_p$i", payload("a", checked = "2026-12-27T03:00:00Z"), now - 1000, payload("b", checked = "2026-12-27T09:00:00Z"), now)
        assertNull(EvolutionStore.read(prefs, "severe_p1", now)); assertNull(EvolutionStore.read(prefs, "severe_p2", now))
        assertNotNull(EvolutionStore.read(prefs, "severe_p10", now))
        assertEquals(EvolutionStore.MAX_PLACES, prefs.getString("index", "")!!.split(',').size)
    }

    @Test fun olderDataNeverReplacesNewerEvidence() {
        // The replaced response must be older than the new one.
        EvolutionStore.remember(prefs, "severe_toowoomba", payload("2026-12-26T18:00:00.000Z", checked = "2026-12-27T10:00:00Z"), now - 1000,
            payload("2026-12-27T00:00:00.000Z", checked = "2026-12-27T09:00:00Z"), now)
        assertNull(EvolutionStore.read(prefs, "severe_toowoomba", now))
        // Stored evidence from 06:00 is kept when a candidate from 03:00 arrives later (for example a restored cache).
        EvolutionStore.remember(prefs, "severe_toowoomba", payload("b", checked = "2026-12-27T06:00:00Z"), now - 1000, payload("c", checked = "2026-12-27T09:00:00Z"), now)
        EvolutionStore.remember(prefs, "severe_toowoomba", payload("a", checked = "2026-12-27T03:00:00Z"), now - 500, payload("c", checked = "2026-12-27T09:00:00Z"), now)
        assertEquals("2026-12-27T06:00:00Z", JSONObject(EvolutionStore.read(prefs, "severe_toowoomba", now)!!.first).getString("checked_utc"))
    }

    @Test fun snapshotCarriesTheStoredEvidenceOnlyWhenPresent() {
        val s = WeatherUiState()
        assertTrue(InvestigationSnapshot.from(s, "t", Instant.EPOCH).feeds.none { it.kind == FeedKind.PREVIOUS_MODEL_EVIDENCE })
        val withPrev = InvestigationSnapshot.from(s, "t", Instant.EPOCH, "{\"local_series\":{}}" to now)
        assertEquals("{\"local_series\":{}}", withPrev.feed(FeedKind.PREVIOUS_MODEL_EVIDENCE)!!.payloadJson)
    }
}
