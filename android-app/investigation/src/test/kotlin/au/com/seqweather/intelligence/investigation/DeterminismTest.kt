package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.Instant
import java.util.Locale
import java.util.TimeZone

class DeterminismTest {
    private val t1 = Instant.parse("2026-12-27T04:11:00Z")
    private val t2 = Instant.parse("2026-12-28T09:30:00Z")

    @Test fun sameSnapshotSameOutputForEveryProfileAndFormat() {
        val input = Fixtures.toowoomba()
        for (p in Profile.entries) for (f in Format.entries) {
            assertEquals("$p $f", InvestigationEngine.export(input, p, f, t1).content, InvestigationEngine.export(Fixtures.toowoomba(), p, f, t1).content)
        }
    }

    @Test fun onlyTheLabelledExportTimeDiffers() {
        val input = Fixtures.toowoomba()
        for (p in Profile.entries) for (f in Format.entries) {
            val a = InvestigationEngine.export(input, p, f, t1).content.lines()
            val b = InvestigationEngine.export(input, p, f, t2).content.lines()
            assertEquals(a.size, b.size)
            val diff = a.indices.filter { a[it] != b[it] }
            assertEquals("$p $f: exactly one line differs", 1, diff.size)
            assertTrue(a[diff[0]].contains(t1.toString()) && b[diff[0]].contains(t2.toString()))
            assertTrue(a[diff[0]].contains("export", ignoreCase = true))
        }
    }

    @Test fun outputDoesNotDependOnDefaultLocaleOrTimeZone() {
        val input = Fixtures.mooloolah()
        val reference = Profile.entries.flatMap { p -> Format.entries.map { f -> InvestigationEngine.export(input, p, f, t1).content } }
        val savedL = Locale.getDefault(); val savedZ = TimeZone.getDefault()
        try {
            for ((l, z) in listOf(Locale.GERMANY to "Europe/Berlin", Locale.forLanguageTag("ar-EG") to "Africa/Cairo", Locale.forLanguageTag("hi-IN") to "Asia/Kolkata")) {
                Locale.setDefault(l); TimeZone.setDefault(TimeZone.getTimeZone(z))
                val again = Profile.entries.flatMap { p -> Format.entries.map { f -> InvestigationEngine.export(input, p, f, t1).content } }
                assertEquals("locale $l", reference, again)
            }
        } finally { Locale.setDefault(savedL); TimeZone.setDefault(savedZ) }
    }

    @Test fun evidenceHashIsTheSameForEveryProfileAndFormatAndIgnoresExportTime() {
        val input = Fixtures.toowoomba()
        val hashes = Profile.entries.flatMap { p -> Format.entries.flatMap { f -> listOf(t1, t2).map { InvestigationEngine.export(input, p, f, it).evidenceHash } } }.toSet()
        assertEquals(1, hashes.size)
        assertEquals(64, hashes.first().length)
    }

    @Test fun evidenceHashIgnoresFormattingOfThePayloadButNotItsValues() {
        val raw = Fixtures.text("2026-12-27-toowoomba", "severe")!!
        val reformatted = JsonWriter.pretty(JsonParser.parse(raw))
        val base = ReportBuilder.evidenceHash(Fixtures.toowoomba())
        assertEquals(base, ReportBuilder.evidenceHash(Fixtures.toowoomba(override = mapOf(FeedKind.SEVERE to reformatted))))
        val changed = raw.replaceFirst("\"value\":2030", "\"value\":2031")
        assertNotEquals(raw, changed)
        assertNotEquals(base, ReportBuilder.evidenceHash(Fixtures.toowoomba(override = mapOf(FeedKind.SEVERE to changed))))
        assertNotEquals(base, ReportBuilder.evidenceHash(Fixtures.toowoomba(reference = Fixtures.T_REF.plusSeconds(60))))
    }

    @Test fun canonicalInputIsTheDocumentedForm() {
        val c = ReportBuilder.canonicalInput(Fixtures.toowoomba())
        assertTrue(c.startsWith("{\"feeds\":[{\"error\":null,\"feed\":\"atmosphere\","))
        assertTrue(c.contains("\"schema\":\"inv-1-input\""))
        assertEquals("canonical form is a fixed point", c, JsonWriter.canonical(JsonParser.parse(c)))
    }

    /** The engine reads no clock and opens no connection: checked in its source, not only by behaviour. */
    @Test fun engineSourceHasNoClockNetworkOrAndroidAccess() {
        val src = listOf(File("src/main/kotlin"), File("investigation/src/main/kotlin"), File("android-app/investigation/src/main/kotlin")).first { it.isDirectory }
        val text = src.walkTopDown().filter { it.extension == "kt" }.joinToString("\n") { it.readText() }
        for (banned in listOf("currentTimeMillis", "nanoTime", "Instant.now", "LocalDateTime.now", "ZonedDateTime.now", "Clock.", "java.net", "URL(", "Socket",
            "HttpURLConnection", "import android", "org.json", "Locale.getDefault", "TimeZone.getDefault", "dwie", "DWIE"))
            assertTrue("engine source must not contain '$banned'", !text.contains(banned))
    }
}
