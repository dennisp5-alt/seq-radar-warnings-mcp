package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** AR2 corrections, stage A: issuer retrieval, absence semantics, malformed and contradictory fields, unknown relevance,
 *  stale qualification, validation before rendering, and consistency across formats. */
class Ar2WarningIntegrityTest {
    private val t = Instant.parse("2026-12-27T04:11:00Z")
    private val qld = "https://publiccontent-gis-psba-qld-gov-au.s3.ap-southeast-2.amazonaws.com/content/Feeds/StormFloodCycloneWarnings/StormWarnings_capau.xml"
    private val bom = "https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml"
    private fun r(i: InvestigationInput, p: Profile = Profile.DEEP) = InvestigationEngine.report(i, p, t)
    private fun w(rep: Json) = rep.obj("official_warnings")!!
    private fun src(rep: Json) = w(rep).obj("source")!!
    private fun feed(warnings: String, extra: String = "") =
        """{"status":"feed_retrieved","feed_ok":true,"checked_utc":"2026-12-27T04:01:51Z","errors":[],"sources_retrieved":[{"source":"$qld","entries":0},{"source":"$bom","entries":1}],"warnings":$warnings$extra}"""
    private fun entry(title: String?, relevance: Any?, more: String = "") =
        "{" + (if (title != null) "\"title\":\"$title\"," else "") + "\"relevance\":" + (if (relevance is String) "\"$relevance\"" else "null") +
            ",\"source\":\"$bom\",\"url\":\"https://reg.bom.gov.au/qld/warnings/x.shtml\"" +
            (if ("issued_utc" in more) "" else ",\"issued_utc\":\"2026-12-27T03:00:00Z\"") + (if ("validity" in more) "" else ",\"validity\":\"current_status_not_verified\"") + "$more}"
    private fun with(json: String) = Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to json))

    @Test fun eachIssuersRetrievalIsReportedSeparately() {
        val rep = r(Fixtures.toowoomba())
        val ir = src(rep).arr("issuer_retrieval").associate { it.str("issuer") to it.str("state") }
        assertEquals("retrieved", ir["Bureau of Meteorology"]); assertEquals("retrieved", ir["Queensland Government disaster-warning feed"])
        val failed = r(with("""{"status":"partial_feed_failure","feed_ok":true,"checked_utc":"2026-12-27T04:01:51Z","errors":[{"source":"$qld","error":"HTTP 503"}],
            "sources_retrieved":[{"source":"$bom","entries":6}],"warnings":[]}"""))
        assertEquals("feed_partial", src(failed).str("state"))
        val ir2 = src(failed).arr("issuer_retrieval").associate { it.str("issuer") to it.str("state") }
        assertEquals("failed", ir2["Queensland Government disaster-warning feed"]); assertEquals("retrieved", ir2["Bureau of Meteorology"])
        val sum = w(failed).str("summary")!!
        assertTrue(sum, sum.contains("Part of the feed failed (Queensland Government disaster-warning feed), so a warning from it may be missing.") && sum.contains(ReportBuilder.NOT_CONFIRMATION))
        assertTrue(InvestigationEngine.render(failed, Format.MARKDOWN).contains("Retrieval by issuer: Bureau of Meteorology: retrieved (6 entries); Queensland Government disaster-warning feed: failed — HTTP 503."))
    }

    @Test fun absenceIsDescribedOnlyForRetrievedEntriesAndNeverConfirmed() {
        val read = src(r(Fixtures.toowoomba()))
        assertEquals(true, read.bool("no_match_in_retrieved_entries")); assertEquals(false, read.bool("confirms_no_warnings_exist"))
        val notRead = src(r(with("""{"status":"unavailable_not_all_clear","checked_utc":"2026-12-27T04:01:51Z","warnings":[],"errors":[{"source":"$bom","error":"timeout"}]}""")))
        assertEquals("feed_not_read", notRead.str("state"))
        assertNull(notRead.bool("no_match_in_retrieved_entries")); assertEquals(false, notRead.bool("confirms_no_warnings_exist"))
        assertFalse(r(Fixtures.toowoomba()).toString().contains("absence_confirmed"))
    }

    @Test fun aWarningListThatIsNotAListIsUnreadableNotEmpty() {
        val rep = r(with("""{"status":"feed_retrieved","feed_ok":true,"warnings":{"oops":1}}"""))
        assertEquals("feed_unreadable", src(rep).str("state"))
        assertTrue(w(rep).str("summary")!!.contains(ReportBuilder.NOT_CONFIRMATION))
    }

    @Test fun malformedEntriesAreKeptAndFlagged() {
        val rep = r(with(feed("[" + entry(null, "town_named") + "," + entry("Flood Watch", "inside_official_polygon", ",\"issued_utc\":\"yesterday-ish\",\"active\":\"yes\"") + ", 42]")))
        val rel = w(rep).arr("relevant")
        assertEquals(2, rel.size)
        assertTrue(rel.any { it.str("title") == "(untitled entry)" && it.arr("malformed_fields").any { f -> (f as Json.Str).value == "title missing" } })
        assertTrue(rel.any { it.str("title") == "Flood Watch" && it.arr("malformed_fields").size == 2 })
        assertTrue(w(rep).str("summary")!!.contains("Source data quality: 2 entry(ies) with malformed fields"))
        assertEquals(2, src(rep).num("malformed_entry_count")!!.value.toInt())
    }

    @Test fun contradictoryStatusIsNotResolvedEitherWay() {
        val rep = r(with(feed("[" + entry("Severe Thunderstorm Warning", "district_includes_place", ",\"active\":true,\"validity\":\"past_stated_expiry\",\"expires\":\"2026-12-27T02:00:00Z\"") + "]")))
        // Active at the source's own check time, expired by the snapshot time: not a contradiction, just not current.
        val laterExpired = w(r(with(feed("[" + entry("Heatwave Warning", "town_named", ",\"active\":true,\"expires\":\"2026-12-27T04:05:00Z\"") + "]")))).arr("relevant").single()
        assertEquals("not current", laterExpired.str("currency"))
        val x = w(rep).arr("relevant").single()
        assertEquals("not verifiable", x.str("currency"))
        assertTrue(x.str("currency_basis")!!.startsWith("contradictory source status: the source marks it active but also past_stated_expiry"))
        assertTrue(w(rep).str("summary")!!.contains("1 with contradictory source status"))
        val unreadableExpiry = w(r(with(feed("[" + entry("Flood Warning", "town_named", ",\"expires\":\"next tuesday\"") + "]")))).arr("relevant").single()
        assertTrue(unreadableExpiry.str("currency_basis")!!.startsWith("the stated expiry is unreadable"))
    }

    @Test fun unknownRelevanceStaysProminent() {
        val rep = r(with(feed("[" + entry("Mystery Warning", "a_new_relevance_value") + "," + entry("No Relevance Warning", null) + "," + entry("Elsewhere", "not_matched") + "]")))
        val rel = w(rep).arr("relevant").map { it.str("title") to it.str("relevance") }
        assertTrue(rel.contains("Mystery Warning" to "relevance unknown")); assertTrue(rel.contains("No Relevance Warning" to "relevance unknown"))
        assertFalse(rel.any { it.first == "Elsewhere" })
        assertEquals(2, src(rep).num("unknown_relevance_count")!!.value.toInt())
        assertTrue(rep.obj("validation")!!.bool("passed")!!)
    }

    @Test fun staleAndAgedWarningInformationIsAlwaysQualified() {
        val fresh = w(r(Fixtures.toowoomba())).str("summary")!!
        assertTrue(fresh, Regex("Warning information as retrieved .+ \\(\\d+ minutes before the snapshot\\); warnings issued since then are not included\\.").containsMatchIn(fresh))
        val saved = w(r(Fixtures.toowoomba(saved = setOf(FeedKind.WARNINGS)))).str("summary")!!
        assertTrue(saved.contains("STALE: this is a saved or stale copy.") && saved.contains(ReportBuilder.NOT_CONFIRMATION))
    }

    @Test fun validationRunsBeforeRenderingAndCatchesContradictions() {
        val good = r(Fixtures.toowoomba())
        assertEquals(true, good.obj("validation")!!.bool("passed")); assertEquals(true, good.obj("validation")!!.bool("checked_before_rendering"))
        val bad = JsonParser.parse("""{"completeness":{"complete":true,"status":"complete","required_feeds":["warnings"],"missing_feeds":["warnings"],"unreadable_feeds":[],"evidence":{"official warning feed read":true}},
            "sources":[],"official_warnings":{"summary":"No active BOM warning matched this area.","source":{"warning_feed_read":false,"confirms_no_warnings_exist":true,"no_match_in_retrieved_entries":true,"stale_or_saved_copy":true},
            "not_current":[{"relevance":"relevance unknown"}],"not_current_count":3}}""")
        val rules = Validation.validate(bad).map { it.rule }.toSet()
        assertEquals(setOf("completeness-contradiction", "unavailable-warnings-as-none", "absence-confirmed", "absence-without-retrieval", "stale-warnings-unqualified",
            "warning-evidence-contradiction", "warning-count-mismatch", "unknown-relevance-hidden"), rules)
        val md = InvestigationEngine.render(good, Format.MARKDOWN)
        assertTrue(md.contains("Report validation: passed (${Validation.RULES} consistency rules checked before rendering)."))
    }

    @Test fun keyFactsAgreeAcrossTextMarkdownAndJson() {
        val variants = listOf(Fixtures.toowoomba(), Fixtures.pr61(), Fixtures.toowoomba(saved = setOf(FeedKind.WARNINGS)),
            Fixtures.toowoomba(drop = setOf(FeedKind.WARNINGS, FeedKind.SEVERE)), with(feed("[" + entry("Mystery Warning", "x") + "]")), Fixtures.pr61Full())
        for (i in variants) for (p in Profile.entries) {
            val rep = r(i, p)
            val json = JsonParser.parse(InvestigationEngine.render(rep, Format.JSON))
            assertEquals(JsonWriter.canonical(rep), JsonWriter.canonical(json))
            val facts = listOf(src(rep).str("label")!!, w(rep).str("summary")!!, rep.obj("completeness")!!.str("summary")!!, rep.obj("evidence_hash")!!.str("value")!!)
            for (f in listOf(Format.TEXT, Format.MARKDOWN)) {
                val out = InvestigationEngine.render(rep, f)
                for (fact in facts) assertTrue("$p/$f missing: ${fact.take(80)}", out.contains(fact))
                assertTrue(out.contains("Report validation: passed"))
            }
            assertTrue(rep.obj("validation")!!.bool("passed")!!)
        }
    }
}
