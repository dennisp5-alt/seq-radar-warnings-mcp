package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.Instant

class ProfilePrivacyGoldenTest {
    private val t = Instant.parse("2026-12-27T04:11:00Z")
    private val cases = mapOf("toowoomba" to { Fixtures.toowoomba() }, "mooloolah" to { Fixtures.mooloolah() }, "pr61" to { Fixtures.pr61() })

    @Test fun eachProfileHasItsSections() {
        val i = Fixtures.toowoomba()
        val std = InvestigationEngine.report(i, Profile.STANDARD, t)
        for (k in listOf("official_warnings", "observations", "app_assessment", "principal_ingredients", "forecasts", "evidence", "sources", "completeness", "research"))
            assertNotNull("standard $k", std[k])
        val deep = InvestigationEngine.report(i, Profile.DEEP, t)
        for (k in listOf("models", "model_evidence", "local_spread", "time_blocks", "evidence", "forecasts", "atmosphere", "verification", "unavailable_parameters", "method_notes", "worker_methods", "evidence_hash"))
            assertNotNull("deep $k", deep[k])
        val sev = InvestigationEngine.report(i, Profile.SEVERE, t)
        for (k in listOf("severe_structure", "model_evidence", "time_blocks", "wind_gusts", "evidence", "unavailable_parameters"))
            assertNotNull("severe $k", sev[k])
        val st = sev.obj("severe_structure")!!
        for (k in listOf("initiation", "organisation_if_initiation", "hazard_ingredients", "limiting_factors", "unresolved_uncertainty")) assertNotNull(st[k])
        // Severe text keeps the five parts in order, after the warnings.
        val txt = InvestigationEngine.export(i, Profile.SEVERE, Format.MARKDOWN, t).content
        val idx = listOf("## Official warnings (Bureau of Meteorology and Queensland Government)", "### 1. Potential storm initiation", "### 2. Potential organisation if storms form",
            "### 3. Available hazard-relevant ingredients", "### 4. Factors potentially limiting development", "### 5. Unresolved uncertainty").map { txt.indexOf(it) }
        assertTrue(idx.toString(), idx.all { it >= 0 } && idx == idx.sorted())
        // Deep shows production forecasts and the official BOM forecast separately.
        val f = deep.obj("forecasts")!!
        assertTrue(f.obj("official_bom")!!.str("source")!!.contains("official"))
        assertTrue(f.obj("app_guidance")!!.str("source")!!.contains("not an official forecast"))
        // JSON export keeps the complete structured evidence of the profile.
        assertEquals(JsonWriter.canonical(Compact.full(deep)), JsonWriter.canonical(JsonParser.parse(InvestigationEngine.export(i, Profile.DEEP, Format.JSON, t).content)))
    }

    @Test fun noProviderSpecificInstructionsOrResearchContent() {
        for ((_, mk) in cases) for (p in Profile.entries) for (f in Format.entries) {
            val out = InvestigationEngine.export(mk(), p, f, t).content
            for (w in listOf("ChatGPT", "Claude", "Gemini", "prompt", "DWIE", "dwie", "You are", "Ignore previous")) assertFalse("$p $f contains $w", out.contains(w))
            assertTrue(out.contains("not a forecast, a warning or a probability"))
        }
    }

    /**
     * No device, account or credential data in any format, including nested JSON. Coordinates: the owner-approved exception
     * (29 Dec 2026) allows the curated places' centre and model grid cells rounded to 0.01°, and nothing more precise.
     */
    @Test fun privacyAuditOfEveryFormat() {
        val coordinateKeys = Regex("\"(lat|lon|lng|station_location|feed_location|polygons|geocodes)\"")
        val precise = Regex("\"(latitude|longitude)\":\\s*-?[0-9]+\\.[0-9]{3,}")
        val secrets = Regex("(?i)(android_id|imei|serial_number|device_id|advertising|account|password|api[_-]?key|token|secret|bearer|installed_packages)")
        for ((name, mk) in cases) {
            val input = mk()
            // Every coordinate value present in the captured payloads.
            val coords = input.feeds.mapNotNull { it.payloadJson }.flatMap { Regex("\"(?:latitude|longitude)\":\\s*(-?[0-9.]+)").findAll(it).map { m -> m.groupValues[1] }.toList() }
                .filter { it.substringAfter('.', "").length > 2 }.toSet()
            assertTrue("$name has coordinates to look for", coords.isNotEmpty())
            for (p in Profile.entries) for (f in Format.entries) {
                val out = InvestigationEngine.export(input, p, f, t).content
                assertFalse("$name $p $f coordinate key", coordinateKeys.containsMatchIn(out))
                assertFalse("$name $p $f coordinate more precise than 0.01°", precise.containsMatchIn(out))
                assertFalse("$name $p $f secret-like field", secrets.containsMatchIn(out))
                for (c in coords) assertFalse("$name $p $f contains coordinate $c", Regex("(?<![0-9.])${Regex.escape(c)}(?![0-9])").containsMatchIn(out))
            }
        }
        // Recovered fixtures carry no prompts, replies or AI material.
        val all = Fixtures.ROOT.walkTopDown().filter { it.isFile && it.extension == "json" }.joinToString("\n") { it.readText() }
        for (w in listOf("\"prompt\"", "\"reply\"", "aicore", "Gemma", "CompanionService")) assertFalse("fixture contains $w", all.contains(w))
    }

    // ---------------------------------------------------------------- golden files

    private fun goldenDir(): File = listOf(File("src/test/resources/golden"), File("investigation/src/test/resources/golden"), File("android-app/investigation/src/test/resources/golden"))
        .firstOrNull { it.isDirectory } ?: File("src/test/resources/golden").also { it.mkdirs() }

    /**
     * Content changes are reviewed through golden files. To accept an intended change, run the tests with
     * -Dinvestigation.updateGolden=true and review the diff.
     */
    @Test fun goldenFilesForEveryCaseProfileAndFormat() {
        val update = System.getProperty("investigation.updateGolden") == "true"
        val dir = goldenDir()
        val failures = ArrayList<String>()
        for ((name, mk) in cases) for (p in Profile.entries) for (f in Format.entries) {
            val out = InvestigationEngine.export(mk(), p, f, t).content
            val file = File(dir, "$name-${p.id}.${f.extension}")
            if (update) { file.writeText(out); continue }
            if (!file.isFile) { failures += "missing golden ${file.name}"; continue }
            if (file.readText() != out) failures += "changed: ${file.name}"
        }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    @Test fun generationIsFastAndBounded() {
        val i = Fixtures.toowoomba()
        InvestigationEngine.export(i, Profile.DEEP, Format.JSON, t) // warm up
        val rt = Runtime.getRuntime()
        for (p in Profile.entries) for (f in Format.entries) {
            System.gc()
            val before = rt.totalMemory() - rt.freeMemory()
            val t0 = System.nanoTime()
            val out = InvestigationEngine.export(i, p, f, t)
            val ms = (System.nanoTime() - t0) / 1_000_000.0
            val after = rt.totalMemory() - rt.freeMemory()
            println("INVESTIGATION-PERF jvm profile=${p.id} format=${f.id} chars=${out.content.length} ms=${String.format(java.util.Locale.ROOT, "%.1f", ms)} heap_delta_kb=${(after - before) / 1024}")
            assertTrue("$p $f took $ms ms", ms < 2000)
            assertTrue(out.content.length < 400_000)
        }
    }
}
