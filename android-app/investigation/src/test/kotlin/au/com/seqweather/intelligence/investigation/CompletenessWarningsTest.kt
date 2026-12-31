package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.Instant

/** Acceptance Review 2, stage A: completeness statements and warning-feed availability, and the semantic audit. */
class CompletenessWarningsTest {
    private val t = Instant.parse("2026-12-27T04:11:00Z")
    private fun r(i: InvestigationInput, p: Profile = Profile.DEEP) = InvestigationEngine.report(i, p, t)
    private fun md(rep: Json.Obj) = InvestigationEngine.render(rep, Format.MARKDOWN)
    private fun txt(rep: Json.Obj) = InvestigationEngine.render(rep, Format.TEXT)
    private fun ws(rep: Json) = rep.obj("official_warnings")!!
    private fun state(rep: Json) = ws(rep).obj("source")!!.str("state")
    private fun out(name: String) = File(Fixtures.ROOT.parentFile, "output-fixtures/$name")

    // ---------------------------------------------------------------- warning feed states
    @Test fun completeWarningFeedIsReadAndNeverConfirmsAbsence() {
        val rep = r(Fixtures.toowoomba())
        assertEquals("feed_read", state(rep))
        assertTrue(ws(rep).obj("source")!!.bool("warning_feed_read")!!)
        assertFalse(ws(rep).obj("source")!!.bool("confirms_no_warnings_exist")!!)
        assertTrue(ws(rep).obj("source")!!.bool("no_match_in_retrieved_entries")!!)
        assertTrue(ws(rep).str("summary")!!.startsWith("No matching warning was found for Toowoomba among the entries retrieved (this is not confirmation that no warning exists)."))
        assertTrue(md(rep).contains("Source: Official warning feed available and read."))
        assertFalse(ws(rep).obj("source")!!.bool("currency_independently_verifiable")!!) // BOM RSS has no expiry
    }

    @Test fun partialWarningFeedStatesTheGap() {
        val w = Fixtures.text("2026-12-27-toowoomba", "warnings")!!
            .replaceFirst("\"status\":", "\"status_was\":").replaceFirst("{", "{\"status\":\"partial_feed_failure\",")
            .replace("\"errors\":[]", "\"errors\":[{\"source\":\"qld\",\"error\":\"timeout\"}]")
        val rep = r(Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to w)))
        assertEquals("feed_partial", state(rep))
        val s = ws(rep).str("summary")!!
        assertTrue(s, s.contains("may be missing") && s.contains(ReportBuilder.NOT_CONFIRMATION))
    }

    @Test fun staleOrSavedWarningFeedIsQualified() {
        val rep = r(Fixtures.toowoomba(saved = setOf(FeedKind.WARNINGS)))
        assertEquals("feed_read", state(rep))
        assertTrue(ws(rep).obj("source")!!.bool("stale_or_saved_copy")!!)
        val s = ws(rep).str("summary")!!
        assertTrue(s, s.contains("saved or stale copy") && s.contains(ReportBuilder.NOT_CONFIRMATION))
    }

    @Test fun unreadableWarningFeedWithoutAnotherSummaryIsUnavailable() {
        val rep = r(Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to "{not json"), drop = setOf(FeedKind.SEVERE)))
        assertEquals("feed_unreadable", state(rep))
        assertTrue(ws(rep).str("summary")!!.contains(ReportBuilder.NOT_CONFIRMATION))
        assertTrue(ws(rep).arr("relevant").isEmpty())
        assertTrue(md(rep).contains("Relevant, other and expired warnings: not assessed"))
        assertFalse(md(rep).contains("Relevant to this place: none"))
    }

    @Test fun feedThatReportsUpstreamFailureIsNotRead() {
        val rep = r(Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to """{"status":"feed_error","feed_ok":false,"warnings":[],"errors":[{"error":"HTTP 503"}]}""")))
        assertEquals("feed_not_read", state(rep))
        assertFalse(rep.obj("completeness")!!.obj("evidence")!!.bool("official warning feed read")!!)
        assertTrue(ws(rep).str("summary")!!.contains(ReportBuilder.NOT_CONFIRMATION))
    }

    @Test fun entirelyUnavailableWarningInformation() {
        val rep = r(Fixtures.toowoomba(drop = setOf(FeedKind.WARNINGS, FeedKind.SEVERE)))
        assertEquals("unavailable", state(rep))
        val s = ws(rep).str("summary")!!
        assertTrue(s, s.contains("No warning information is in this snapshot") && s.contains(ReportBuilder.NOT_CONFIRMATION))
        assertTrue(ws(rep)["other_current_or_unverifiable_count"] == Json.Null && ws(rep)["not_current_count"] == Json.Null)
    }

    @Test fun summaryFromTheSevereResponseIsAttributedAndNotTreatedAsTheFeed() {
        val rep = r(Fixtures.pr61())
        assertEquals("summary_from_severe_feed", state(rep))
        val src = ws(rep).obj("source")!!
        assertTrue(src.bool("summary_from_other_endpoint")!!); assertFalse(src.bool("warning_feed_read")!!)
        assertFalse(src.bool("currency_independently_verifiable")!!)
        val s = ws(rep).str("summary")!!
        assertTrue(s, s.startsWith("The official warning feed is not in this snapshot.") && s.contains("\"No active BOM warning matched this area in the feed.\"") &&
            s.contains(ReportBuilder.NOT_CONFIRMATION))
        assertTrue(md(rep).contains("Source: Official warning feed unavailable; warning summary obtained from the cached severe-weather response."))
        assertFalse(md(rep).contains("Relevant to this place: none"))
    }

    @Test fun warningsNamedInTheSevereSummaryAreListedWithIssuerAndCurrency() {
        val sev = Fixtures.text("2026-12-26-pr61-toowoomba", "severe")!!.replace("\"local_warnings\": []",
            "\"local_warnings\": [{\"title\":\"Severe Thunderstorm Warning\",\"relevance\":\"inside_official_polygon\",\"issued_utc\":\"2026-12-26T00:10:00Z\",\"expires\":null," +
                "\"url\":\"https://reg.bom.gov.au/qld/warnings/sevthunder.shtml\",\"validity\":\"current_status_not_verified\",\"source\":\"https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml\"}]")
            .replace("\"local_warnings\":[]", "\"local_warnings\":[{\"title\":\"Severe Thunderstorm Warning\",\"relevance\":\"inside_official_polygon\",\"issued_utc\":\"2026-12-26T00:10:00Z\"," +
                "\"url\":\"https://reg.bom.gov.au/qld/warnings/sevthunder.shtml\",\"validity\":\"current_status_not_verified\",\"source\":\"https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml\"}]")
        val i = Fixtures.snapshot("2026-12-26-pr61-toowoomba", "toowoomba", "Toowoomba", "Darling Downs", Instant.parse("2026-12-26T00:26:00Z"),
            Instant.parse("2026-12-26T00:30:00Z"), override = mapOf(FeedKind.SEVERE to sev))
        val rep = r(i)
        val rel = ws(rep).arr("relevant")
        assertEquals(1, rel.size)
        assertEquals("Bureau of Meteorology", rel[0].str("issuer")); assertEquals("not verifiable", rel[0].str("currency"))
        assertTrue(md(rep).contains("Warnings named in the summary (currency not independently verifiable):"))
    }

    // ---------------------------------------------------------------- completeness statements
    @Test fun incompleteCacheNeverClaimsCompleteness() {
        val rep = r(Fixtures.pr61())
        val c = rep.obj("completeness")!!
        assertEquals("incomplete", c.str("status")); assertFalse(c.bool("complete")!!)
        assertTrue(c.str("complete_means")!!.startsWith("Not complete (required feeds missing or unreadable)."))
        for (f in listOf(md(rep), txt(rep))) assertFalse(Regex("(?m)^Every required feed is cached").containsMatchIn(f))
    }

    @Test fun staleCacheIsReportedAsStaleNotComplete() {
        val rep = r(Fixtures.toowoomba(reference = Instant.parse("2026-12-27T08:10:00Z")))
        val c = rep.obj("completeness")!!
        assertEquals("stale", c.str("status"))
        assertTrue(c.str("summary")!!, c.str("summary")!!.startsWith("STALE CACHE: stale under the app's rules: Severe weather ingredients (app assessment)"))
        assertTrue(c.str("complete_means")!!.startsWith("Not complete (a required feed is stale)."))
    }

    @Test fun completeCacheSaysWhatCompleteDoesNotMean() {
        val c = r(Fixtures.toowoomba()).obj("completeness")!!
        assertEquals("complete", c.str("status"))
        assertTrue(c.str("complete_means")!!.contains("does not mean that every atmospheric parameter is available"))
    }

    @Test fun incompleteSectionsAreExplainedNotEmpty() {
        val m = md(r(Fixtures.pr61()))
        assertTrue(m.contains("The cached severe response contains no app assessment"))
        assertTrue(m.contains("Bureau of Meteorology (official forecast): not in this snapshot."))
        assertTrue(m.contains("Today's model forecast: not in this snapshot."))
        assertTrue(m.contains("7-day model outlook: not in this snapshot."))
        assertFalse(m.contains("App confidence label: — ()"))
        val sev = md(r(Fixtures.pr61(), Profile.SEVERE))
        assertTrue(sev.contains("Observed gust: no cached station observation."))
    }

    // ---------------------------------------------------------------- semantic audit
    @Test fun semanticAuditDetectsThePreCorrectionPr61Contradictions() {
        val pre = JsonParser.parse(out("2026-12-26T0030Z-pr61-deep-engine-1.1.0-pre-AR2.json").readText())
        val found = ExportAudit.contradictions(pre, out("2026-12-26T0030Z-pr61-deep-engine-1.1.0-pre-AR2.md").readText())
        assertTrue(found.toString(), found.containsAll(setOf("completeness-contradiction", "unavailable-warnings-as-none", "empty-table", "unexplained-placeholder")))
    }

    @Test fun everyCorrectedExportPassesBothAudits() {
        val inputs = mapOf("toowoomba" to Fixtures.toowoomba(), "mooloolah" to Fixtures.mooloolah(), "pr61" to Fixtures.pr61(),
            "stale" to Fixtures.toowoomba(reference = Instant.parse("2026-12-27T08:10:00Z")),
            "no-warnings-no-severe" to Fixtures.toowoomba(drop = setOf(FeedKind.WARNINGS, FeedKind.SEVERE)),
            "unreadable-warnings" to Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to "{not json")),
            "saved-warnings" to Fixtures.toowoomba(saved = setOf(FeedKind.WARNINGS)),
            "only-severe" to Fixtures.toowoomba(drop = FeedKind.entries.toSet() - FeedKind.SEVERE))
        for ((name, i) in inputs) for (p in Profile.entries) {
            val rep = r(i, p)
            assertEquals("$name/$p", emptySet<String>(), ExportAudit.defects(rep))
            assertEquals("$name/$p", emptySet<String>(), ExportAudit.contradictions(rep, md(rep)))
        }
    }

    @Test fun auditFlagsAbsenceConfirmedAndCountMismatchAndLocalBasisWithoutRecords() {
        val bad = JsonParser.parse("""{"official_warnings":{"source":{"warning_feed_read":true,"confirms_no_warnings_exist":true},"other_current_or_unverifiable":[],"other_current_or_unverifiable_count":2},
            "model_evidence":{"alignment":{"basis":"local_common_hour"},"records":[{"role":"regional_pick"}]}}""")
        assertEquals(setOf("absence-confirmed", "warning-count-mismatch", "local-basis-without-local-records"), ExportAudit.contradictions(bad))
    }
}
