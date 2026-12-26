package au.com.seqweather.intelligence.ai

import org.json.JSONObject
import java.math.BigDecimal

/**
 * Optional local AI (Dennis AI Core v0.4.0, protocol 1). Pure logic: typed-input checks, the fixture comparison and
 * reply parsing. Nothing here talks to Core, the network or the weather pipeline.
 */
object Diagnostics {
    const val OPERATION = "weather_diagnostics"
    const val MAX_CHARS = 4096

    /** The exact eight keys of Core's weather_diagnostics contract, with units and allowed ranges. */
    val RANGES: Map<String, ClosedFloatingPointRange<Double>> = linkedMapOf(
        "surface_temp_c" to -80.0..65.0,
        "dewpoint_c" to -100.0..65.0,
        "cape_j_kg" to 0.0..15000.0,
        "cin_j_kg" to -2000.0..0.0,
        "shear_0_6km_kt" to 0.0..200.0,
        "shear_0_1km_kt" to 0.0..200.0,
        "pwat_mm" to 0.0..150.0,
        "freezing_level_m" to 0.0..12000.0,
    )
    val KEYS: List<String> = RANGES.keys.toList()

    data class Check(val ok: Boolean, val problems: List<String>)

    private val NUMBER = Regex("-?(0|[1-9][0-9]*)(\\.[0-9]+)?([eE][+-]?[0-9]+)?")

    /**
     * Checks the exact text that would be sent: a flat JSON object with exactly the eight keys, each a bare finite
     * number in range (no quoted numbers, nulls, extras or duplicates), dew point not above temperature, CIN signed
     * negative, within Core's precision rules and at most 4,096 characters. Anything else is refused before sending.
     */
    fun validate(json: String): Check {
        val problems = mutableListOf<String>()
        if (json.length > MAX_CHARS) return Check(false, listOf("longer than $MAX_CHARS characters"))
        val pairs = flatPairs(json) ?: return Check(false, listOf("not a flat JSON object of numbers"))
        val seen = mutableMapOf<String, Double>()
        for ((key, raw) in pairs) {
            if (key in seen) { problems += "duplicate key $key"; continue }
            if (key !in RANGES) { problems += "unexpected key $key"; continue }
            if (raw.startsWith("\"")) { problems += "$key is quoted, not a number"; continue }
            if (!NUMBER.matches(raw)) { problems += "$key is not a number"; continue }
            val bd = runCatching { BigDecimal(raw).stripTrailingZeros() }.getOrNull()
            if (bd == null || bd.scale() !in -12..12 || bd.precision() > 20) { problems += "$key has unsupported precision"; continue }
            val v = bd.toDouble()
            if (!v.isFinite()) { problems += "$key is not finite"; continue }
            if (v !in RANGES.getValue(key)) problems += "$key out of range"
            seen[key] = v
        }
        for (k in KEYS) if (k !in seen && pairs.none { it.first == k }) problems += "missing $k"
        val t = seen["surface_temp_c"]; val td = seen["dewpoint_c"]
        if (t != null && td != null && td > t) problems += "dew point above temperature"
        seen["cin_j_kg"]?.let { if (it > 0) problems += "CIN must be signed negative" }
        return Check(problems.isEmpty(), problems.distinct())
    }

    /** Builds the typed JSON only when all eight compatible values exist; otherwise null (never zero-filled). */
    fun build(values: Map<String, Double?>): String? {
        if (KEYS.any { values[it] == null }) return null
        val body = KEYS.joinToString(",") { k -> "\"$k\":" + BigDecimal(values.getValue(k).toString()).stripTrailingZeros().toPlainString() }
        val json = "{$body}"
        return json.takeIf { validate(it).ok }
    }

    /** Minimal strict scanner for a flat {"key": value, ...} object; keeps duplicates so they can be refused. */
    private fun flatPairs(text: String): List<Pair<String, String>>? {
        val s = text.trim()
        if (!s.startsWith("{") || !s.endsWith("}")) return null
        val inner = s.substring(1, s.length - 1).trim()
        if (inner.isEmpty()) return emptyList()
        val out = mutableListOf<Pair<String, String>>()
        var i = 0
        while (i < inner.length) {
            while (i < inner.length && inner[i].isWhitespace()) i++
            if (i >= inner.length || inner[i] != '"') return null
            val keyEnd = inner.indexOf('"', i + 1); if (keyEnd < 0) return null
            val key = inner.substring(i + 1, keyEnd)
            i = keyEnd + 1
            while (i < inner.length && inner[i].isWhitespace()) i++
            if (i >= inner.length || inner[i] != ':') return null
            i++
            while (i < inner.length && inner[i].isWhitespace()) i++
            val start = i
            if (i < inner.length && inner[i] == '"') {
                val end = inner.indexOf('"', i + 1); if (end < 0) return null; i = end + 1
            } else {
                while (i < inner.length && inner[i] != ',' && !inner[i].isWhitespace()) i++
            }
            val raw = inner.substring(start, i)
            if (raw.isEmpty() || raw.startsWith("{") || raw.startsWith("[")) return null
            out += key to raw
            while (i < inner.length && inner[i].isWhitespace()) i++
            if (i < inner.length) { if (inner[i] != ',') return null; i++ }
        }
        return out
    }
}

/** The hypothetical test fixture shipped with Core v0.4.0 (TEST ONLY, never live data), and its exact expected result. */
object AiFixture {
    const val LABEL = "TEST / hypothetical fixture, not a live forecast"
    const val INPUT = """{"surface_temp_c":31,"dewpoint_c":23,"cape_j_kg":2400,"cin_j_kg":-25,"shear_0_6km_kt":45,"shear_0_1km_kt":20,"pwat_mm":48,"freezing_level_m":4200}"""
    const val EXPECTED = """{"operation":"weather_diagnostics","input":{"surface_temp_c":31,"dewpoint_c":23,"cape_j_kg":2400,"cin_j_kg":-25,"shear_0_6km_kt":45,"shear_0_1km_kt":20,"pwat_mm":48,"freezing_level_m":4200},"dewpoint_depression_c":8,"approx_surface_parcel_lcl_agl_m":1000,"shear_0_6km_m_s":23.15,"shear_0_1km_m_s":10.29,"potential_only":true,"storm_development_confirmed":false,"limitations":"LCL is a rough surface-parcel approximation, not actual cloud base. Bulk shear alone does not establish storm-relative helicity. High freezing level may increase hail melting, not limit updraft height. PWAT measures column moisture, not rainfall totals. No live observations or warnings inferred."}"""
    val PROMPT = """
        HYPOTHETICAL TEST ONLY — not a live forecast.
        Interpret the supplied atmospheric sample. Surface-based values where applicable.
        Additional hypothetical forcing: approaching surface trough.
        No radar, lightning, satellite or official warning observations supplied.
        Use the independently calculated reference values unchanged.
        In at most 100 words:
        - Ingredients and conditional storm organisation.
        - Conditional hazards and limiting factors.
        - Missing evidence, uncertainty, and whether development is confirmed from the supplied data.
        Do not invent observations, assign risk percentages, issue warnings or claim a storm exists.
    """.trimIndent()
}

/** Compares a calculation result with the expected one as parsed JSON (order and whitespace do not matter). */
object CalcCheck {
    fun compare(actualJson: String?, expectedJson: String): List<String> {
        val actual = actualJson?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return listOf("result is not JSON")
        val expected = JSONObject(expectedJson)
        val problems = mutableListOf<String>()
        fun same(a: Any?, b: Any?): Boolean = when {
            a is Number && b is Number -> Math.abs(a.toDouble() - b.toDouble()) < 1e-9
            a is JSONObject && b is JSONObject -> a.length() == b.length() && b.keys().asSequence().all { k -> a.has(k) && same(a.opt(k), b.opt(k)) }
            else -> a == b
        }
        for (k in expected.keys()) if (!actual.has(k)) problems += "missing $k" else if (!same(actual.opt(k), expected.opt(k))) problems += "$k differs"
        return problems
    }
}

/** A parsed Core reply bundle, from a plain map so it can be tested without Android. */
data class CoreResult(
    val profile: String?, val model: String?, val backend: String?, val raw: String?, val text: String?,
    val validated: Boolean?, val validation: String?, val proposal: String?, val fallbackUsed: Boolean?,
    val possiblyTruncated: Boolean?, val verifiedCalculations: String?,
    val loadMs: Long?, val generationMs: Long?, val totalMs: Long?, val reused: Boolean?, val ttftMs: Long?,
    val context: Int?, val max: Int?, val chars: Int?,
    /** Output token count, when Core reports one (the key name is not fixed in the v0.4.0 contract). */
    val outputTokens: Int? = null, val outputTokensKey: String? = null,
    /** Every key in the reply (names only, no values), so a report shows what Core actually sent. */
    val keys: List<String> = emptyList(),
) {
    companion object {
        val TOKEN_KEYS = listOf("outputTokens", "generatedTokens", "completionTokens", "tokensGenerated", "decodeTokens", "outputTokenCount", "tokens")
        fun from(m: Map<String, Any?>): CoreResult {
            fun s(k: String) = m[k] as? String
            fun b(k: String) = m[k] as? Boolean
            fun l(k: String) = (m[k] as? Number)?.toLong()
            fun i(k: String) = (m[k] as? Number)?.toInt()
            return CoreResult(s("profile"), s("model"), s("backend"), s("raw"), s("text"), b("validated"), s("validation"),
                s("proposal"), b("fallbackUsed"), b("possiblyTruncated"), s("verified_calculations"),
                l("loadMs"), l("generationMs"), l("totalMs"), b("reused"), l("ttftMs"), i("context"), i("max"), i("chars"),
                TOKEN_KEYS.firstNotNullOfOrNull { i(it) }, TOKEN_KEYS.firstOrNull { i(it) != null }, m.keys.sorted())
        }
    }

    /** Labels that must accompany advisory text. validated=false is expected for weather and is not an error. */
    fun advisoryLabels(): List<String> = buildList {
        add("Advisory • factual validation not performed")
        val c = CompletenessInfo.assess(this@CoreResult)
        add(c.label)
        if (fallbackUsed == true) add("Core used a model fallback")
    }
}

/** What Core says it can do, from the READY reply. */
data class ReadyInfo(val version: Int?, val coreVersion: String?, val engineeringMath: Boolean, val e2b: Boolean, val e4b: Boolean, val waiting: Int?) {
    val compatible: Boolean get() = version == 1 && engineeringMath
    val tested: Boolean get() = coreVersion == "0.4.0"
    companion object {
        fun from(m: Map<String, Any?>) = ReadyInfo((m["version"] as? Number)?.toInt(), m["coreVersion"] as? String,
            m["engineeringMath"] == true, m["e2b"] == true, m["e4b"] == true, (m["waiting"] as? Number)?.toInt())
    }
}
