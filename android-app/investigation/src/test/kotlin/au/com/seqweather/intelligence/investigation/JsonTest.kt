package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.math.BigDecimal

class JsonTest {
    @Test fun numbersKeepTheirExactDecimalValue() {
        val j = JsonParser.parse("""{"a":6.25,"b":2030,"c":-0.01,"d":1e3,"e":45.20,"f":-0}""")
        assertEquals(BigDecimal("6.25"), j.num("a")!!.value)
        assertEquals("6.25", JsonWriter.canonical(j["a"]!!))
        assertEquals("1000", JsonWriter.canonical(j["d"]!!))
        assertEquals("45.2", JsonWriter.canonical(j["e"]!!))
        assertEquals("0", JsonWriter.canonical(j["f"]!!))
        assertEquals("-0.01", JsonWriter.canonical(j["c"]!!))
    }

    @Test fun canonicalFormSortsKeysAndHasNoWhitespace() {
        val a = JsonParser.parse("""{ "b": [1, 2, {"z":1,"a":null}], "a": "x" }""")
        val b = JsonParser.parse("""{"a":"x","b":[1,2,{"a":null,"z":1}]}""")
        assertEquals("""{"a":"x","b":[1,2,{"a":null,"z":1}]}""", JsonWriter.canonical(a))
        assertEquals(JsonWriter.canonical(a), JsonWriter.canonical(b))
    }

    @Test fun stringsRoundTripWithEscapes() {
        val s = "line1\nline2\t\"quoted\" \\ °C – 0–6 km \u0001"
        val out = JsonWriter.canonical(Json.Str(s))
        assertEquals(s, (JsonParser.parse(out) as Json.Str).value)
        assertTrue(out.contains("\\u0001"))
        assertEquals("\u00b0", (JsonParser.parse("\"\\u00b0\"") as Json.Str).value)
    }

    @Test fun prettyOutputParsesBackToTheSameValue() {
        val j = JsonParser.parse(Fixtures.text("2026-12-27-toowoomba", "severe")!!)
        assertEquals(JsonWriter.canonical(j), JsonWriter.canonical(JsonParser.parse(JsonWriter.pretty(j))))
    }

    @Test fun malformedInputIsRejectedNotGuessed() {
        val bad = listOf("", "{", "{\"a\":1,}", "[1,2", "{\"a\":01}", "{\"a\":1.}", "{\"a\":-}", "{\"a\" 1}", "{a:1}",
            "{\"a\":1}{\"b\":2}", "{\"a\":\"x\ny\"}", "{\"a\":tru}", "{\"a\":1,\"a\":2}", "\"\\x\"", "[" .repeat(70) + "]".repeat(70))
        for (b in bad) try { JsonParser.parse(b); fail("accepted: $b") } catch (e: JsonException) { /* expected */ }
    }

    @Test fun missingValuesStayMissing() {
        val j = JsonParser.parse("""{"v":null,"s":""}""")
        assertEquals(null, j.num("v"))
        assertEquals(null, j.str("s"))
        assertEquals(null, j.num("absent"))
    }
}
