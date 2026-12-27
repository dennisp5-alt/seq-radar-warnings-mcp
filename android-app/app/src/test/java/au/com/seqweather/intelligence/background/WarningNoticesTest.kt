package au.com.seqweather.intelligence.background

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** Warning notifications: issuer attribution, expired or cancelled alerts, missing expiry, and per-place history. */
class WarningNoticesTest {
    private val now = Instant.parse("2026-12-27T04:10:00Z").toEpochMilli()
    private val bomRss = "https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml"
    private val qldCap = "https://publiccontent-gis-psba-qld-gov-au.s3.ap-southeast-2.amazonaws.com/content/Feeds/StormFloodCycloneWarnings/StormWarnings_capau.xml"

    private fun bom(title: String, issued: String = "2026-12-27T03:00:00Z", screen: String = "possible_regional_match") =
        WarningEntry(title, issued, bomRss, "https://reg.bom.gov.au/qld/warnings/x.shtml", screen, true, "current_status_not_verified", null)
    private fun qld(title: String, expires: String, active: Boolean = true, validity: String = "current") =
        WarningEntry(title, "2026-02-21T07:00:00Z", qldCap, "https://www.disaster.qld.gov.au/", "possible_regional_match", active, validity, expires)

    // ---------------------------------------------------------------- attribution
    @Test fun issuerComesFromEachEntrysOwnSource() {
        assertEquals(WarningIssuer.BOM, WarningIssuer.of(bomRss, null))
        assertEquals(WarningIssuer.QLD, WarningIssuer.of(qldCap, "https://www.disaster.qld.gov.au/"))
        assertEquals(WarningIssuer.UNKNOWN, WarningIssuer.of(null, "https://example.org/"))
    }

    @Test fun queenslandAlertIsNeverTitledBomWarning() {
        val a = qld("WATCH AND ACT - Flood - Toowoomba", expires = "2026-12-27T20:00:00+10:00")
        val plan = planNotices("toowoomba", listOf(a), now, emptyList(), setOf("toowoomba"))
        assertEquals(1, plan.notify.size)
        assertEquals("Queensland Government alert · Toowoomba", plan.notify[0].title("Toowoomba"))
        assertTrue(plan.notify[0].body().contains("Issued by: Queensland Government."))
        val b = planNotices("toowoomba", listOf(bom("Severe Thunderstorm Warning")), now, emptyList(), setOf("toowoomba"))
        assertEquals("BOM warning · Toowoomba", b.notify[0].title("Toowoomba"))
    }

    // ---------------------------------------------------------------- expired, cancelled, no expiry
    @Test fun expiredOrCancelledOrInactiveAlertsNeverNotify() {
        assertFalse(notifiable(qld("expired by time", expires = "2026-02-22T17:00:00+10:00"), now))
        assertFalse(notifiable(qld("worker says expired", expires = "2026-12-28T17:00:00+10:00", validity = "past_stated_expiry"), now))
        assertFalse(notifiable(qld("inactive", expires = "2026-12-28T17:00:00+10:00", active = false), now))
        assertFalse(notifiable(bom("Final Flood Warning for the Mary River").copy(validity = "final_or_cancellation_notice", active = false), now))
        assertFalse(notifiable(bom("Cancellation").copy(validity = "final_or_cancellation_notice"), now))
    }

    @Test fun missingExpiryNeverSuppressesAWarning() {
        assertTrue(notifiable(bom("Severe Thunderstorm Warning"), now))
        assertTrue(notifiable(bom("Severe Thunderstorm Warning").copy(active = null, validity = null), now))
    }

    @Test fun unmatchedEntriesNeverNotify() {
        assertFalse(notifiable(bom("Marine Wind Warning", screen = "region_not_confirmed_from_feed"), now))
    }

    // ---------------------------------------------------------------- history scoped to the place
    @Test fun firstInstallationRecordsWithoutNotifying() {
        val plan = planNotices("toowoomba", listOf(bom("Severe Thunderstorm Warning")), now, emptyList(), emptySet())
        assertTrue(plan.notify.isEmpty())
        assertEquals(setOf("toowoomba"), plan.initialisedPlaces)
        assertEquals(listOf("toowoomba|Severe Thunderstorm Warning|2026-12-27T03:00:00Z"), plan.seen)
    }

    @Test fun changingPlaceRecordsThatPlacesExistingWarningsWithoutNotifying() {
        // The February Queensland alerts are still in the feed; the Worker marks them inactive. Even if one were matched and
        // still active, a place change must not make it "new".
        val existing = listOf(bom("Flood Watch Burdekin"), qld("ADVICE - Burdekin", expires = "2026-12-28T17:00:00+10:00"))
        val p1 = planNotices("toowoomba", emptyList(), now, emptyList(), setOf("toowoomba"))
        val p2 = planNotices("q:burdekin", existing, now, p1.seen, p1.initialisedPlaces)
        assertTrue(p2.notify.isEmpty())
        assertEquals(setOf("toowoomba", "q:burdekin"), p2.initialisedPlaces)
        // Back to Toowoomba: its own history is intact, nothing re-notifies.
        val p3 = planNotices("toowoomba", emptyList(), now, p2.seen, p2.initialisedPlaces)
        assertTrue(p3.notify.isEmpty())
    }

    @Test fun expiredQueenslandAlertsAfterAPlaceChangeNeverNotifyEvenOnLaterChecks() {
        val expired = listOf(qld("WATCH AND ACT - Burdekin", expires = "2026-02-22T17:00:00+10:00", active = false, validity = "past_stated_expiry"))
        val p1 = planNotices("q:burdekin", expired, now, emptyList(), emptySet())
        val p2 = planNotices("q:burdekin", expired, now + 3_600_000, p1.seen, p1.initialisedPlaces)
        assertTrue(p1.notify.isEmpty() && p2.notify.isEmpty())
        assertTrue(p2.seen.isEmpty()) // never recorded, so it cannot turn up later as a revision either
    }

    @Test fun repeatedUpdatesDoNotRenotify() {
        val w = listOf(bom("Severe Thunderstorm Warning"))
        val p1 = planNotices("toowoomba", w, now, emptyList(), setOf("toowoomba"))
        assertEquals(1, p1.notify.size)
        val p2 = planNotices("toowoomba", w, now + 900_000, p1.seen, p1.initialisedPlaces)
        val p3 = planNotices("toowoomba", w, now + 1_800_000, p2.seen, p2.initialisedPlaces)
        assertTrue(p2.notify.isEmpty() && p3.notify.isEmpty())
    }

    @Test fun aRevisedWarningNotifiesAsAnUpdate() {
        val p1 = planNotices("toowoomba", listOf(bom("Severe Thunderstorm Warning", issued = "2026-12-27T03:00:00Z")), now, emptyList(), setOf("toowoomba"))
        val p2 = planNotices("toowoomba", listOf(bom("Severe Thunderstorm Warning", issued = "2026-12-27T04:00:00Z")), now, p1.seen, p1.initialisedPlaces)
        assertEquals(1, p2.notify.size)
        assertTrue(p2.notify[0].revision)
        assertEquals("BOM warning updated · Toowoomba", p2.notify[0].title("Toowoomba"))
    }

    @Test fun aGenuineNewWarningNotifiesOnce() {
        val p1 = planNotices("toowoomba", listOf(bom("Heatwave Warning")), now, emptyList(), setOf("toowoomba"))
        val p2 = planNotices("toowoomba", listOf(bom("Heatwave Warning"), bom("Severe Thunderstorm Warning")), now, p1.seen, p1.initialisedPlaces)
        assertEquals(listOf("Severe Thunderstorm Warning"), p2.notify.map { it.entry.title })
        assertFalse(p2.notify[0].revision)
    }

    @Test fun historyIsBounded() {
        val many = (1..400).map { bom("W$it") }
        val plan = planNotices("toowoomba", many, now, emptyList(), setOf("toowoomba"), limit = 300)
        assertEquals(300, plan.seen.size)
        assertEquals("toowoomba|W400|2026-12-27T03:00:00Z", plan.seen.last())
    }
}
