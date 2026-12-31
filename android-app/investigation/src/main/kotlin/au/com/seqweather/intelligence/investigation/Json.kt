package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal

/**
 * A small, strict JSON model for the standalone engine. The engine does not use Android's JSON classes, so this
 * module runs unchanged on any JVM. Numbers keep their original decimal value (BigDecimal), so values are
 * never rounded or turned into binary floating point on the way through.
 *
 * Object members keep insertion order for readable output; [canonical] sorts them for hashing.
 */
sealed class Json {
    object Null : Json()
    data class Bool(val value: Boolean) : Json()
    /** [text] is the literal as written in the source (or produced by [num]); [value] is its exact decimal. */
    data class Num(val value: BigDecimal, val text: String) : Json()
    data class Str(val value: String) : Json()
    data class Arr(val items: List<Json>) : Json()
    class Obj(val members: LinkedHashMap<String, Json>) : Json() {
        override fun equals(other: Any?) = other is Obj && other.members == members
        override fun hashCode() = members.hashCode()
        override fun toString() = "Obj(${members.keys})"
    }

    // ---- navigation helpers: absent or wrong-typed values are null, never a default number or zero
    operator fun get(key: String): Json? = (this as? Obj)?.members?.get(key)
    fun obj(key: String): Obj? = get(key) as? Obj
    fun arr(key: String): List<Json> = (get(key) as? Arr)?.items ?: emptyList()
    fun str(key: String): String? = (get(key) as? Str)?.value?.takeIf { it.isNotBlank() }
    fun num(key: String): Num? = get(key) as? Num
    fun bool(key: String): Boolean? = (get(key) as? Bool)?.value

    companion object {
        fun num(v: BigDecimal): Num = Num(v, plain(v))
        fun num(v: Long): Num = num(BigDecimal.valueOf(v))
        fun str(v: String?): Json = if (v == null) Null else Str(v)
        fun obj(vararg pairs: Pair<String, Json?>): Obj =
            Obj(LinkedHashMap<String, Json>().apply { pairs.forEach { (k, v) -> put(k, v ?: Null) } })
        fun arr(items: List<Json>): Arr = Arr(items)

        /** Shortest plain decimal: no exponent, no trailing zeros, "-0" written as "0". */
        fun plain(v: BigDecimal): String {
            if (v.signum() == 0) return "0"
            val s = v.stripTrailingZeros()
            return (if (s.scale() < 0) s.setScale(0) else s).toPlainString()
        }
    }
}

class JsonException(message: String) : Exception(message)

/** Strict RFC 8259 parser with size and depth limits. Never returns partial results: malformed input throws. */
object JsonParser {
    const val MAX_CHARS = 8_000_000
    const val MAX_DEPTH = 64

    fun parse(text: String): Json {
        if (text.length > MAX_CHARS) throw JsonException("input larger than $MAX_CHARS characters")
        val p = P(text)
        p.ws()
        val v = p.value(0)
        p.ws()
        if (p.i != text.length) throw JsonException("unexpected trailing content at ${p.i}")
        return v
    }

    private class P(val s: String) {
        var i = 0
        fun ws() { while (i < s.length && (s[i] == ' ' || s[i] == '\n' || s[i] == '\r' || s[i] == '\t')) i++ }
        fun fail(msg: String): Nothing = throw JsonException("$msg at $i")

        fun value(depth: Int): Json {
            if (depth > MAX_DEPTH) fail("nesting deeper than $MAX_DEPTH")
            if (i >= s.length) fail("unexpected end")
            return when (val c = s[i]) {
                '{' -> obj(depth)
                '[' -> arr(depth)
                '"' -> Json.Str(string())
                't' -> lit("true", Json.Bool(true))
                'f' -> lit("false", Json.Bool(false))
                'n' -> lit("null", Json.Null)
                else -> if (c == '-' || c in '0'..'9') number() else fail("unexpected character '$c'")
            }
        }

        fun lit(word: String, v: Json): Json {
            if (!s.startsWith(word, i)) fail("invalid literal")
            i += word.length; return v
        }

        fun obj(depth: Int): Json {
            i++; ws()
            val m = LinkedHashMap<String, Json>()
            if (i < s.length && s[i] == '}') { i++; return Json.Obj(m) }
            while (true) {
                ws(); if (i >= s.length || s[i] != '"') fail("expected member name")
                val k = string(); ws()
                if (i >= s.length || s[i] != ':') fail("expected ':'")
                i++; ws()
                if (m.containsKey(k)) fail("duplicate member \"$k\"")
                m[k] = value(depth + 1); ws()
                if (i >= s.length) fail("unexpected end in object")
                when (s[i]) { ',' -> i++; '}' -> { i++; return Json.Obj(m) }; else -> fail("expected ',' or '}'") }
            }
        }

        fun arr(depth: Int): Json {
            i++; ws()
            val items = ArrayList<Json>()
            if (i < s.length && s[i] == ']') { i++; return Json.Arr(items) }
            while (true) {
                ws(); items += value(depth + 1); ws()
                if (i >= s.length) fail("unexpected end in array")
                when (s[i]) { ',' -> i++; ']' -> { i++; return Json.Arr(items) }; else -> fail("expected ',' or ']'") }
            }
        }

        fun string(): String {
            i++
            val b = StringBuilder()
            while (true) {
                if (i >= s.length) fail("unterminated string")
                val c = s[i++]
                when {
                    c == '"' -> return b.toString()
                    c == '\\' -> {
                        if (i >= s.length) fail("bad escape")
                        when (val e = s[i++]) {
                            '"' -> b.append('"'); '\\' -> b.append('\\'); '/' -> b.append('/')
                            'b' -> b.append('\b'); 'f' -> b.append('\u000C'); 'n' -> b.append('\n')
                            'r' -> b.append('\r'); 't' -> b.append('\t')
                            'u' -> {
                                if (i + 4 > s.length) fail("bad unicode escape")
                                val h = s.substring(i, i + 4)
                                if (!h.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }) fail("bad unicode escape")
                                b.append(h.toInt(16).toChar()); i += 4
                            }
                            else -> fail("bad escape '\\$e'")
                        }
                    }
                    c < ' ' -> fail("control character in string")
                    else -> b.append(c)
                }
            }
        }

        fun number(): Json {
            val start = i
            if (s[i] == '-') i++
            if (i >= s.length) fail("bad number")
            if (s[i] == '0') i++ else if (s[i] in '1'..'9') { while (i < s.length && s[i].isDigit()) i++ } else fail("bad number")
            if (i < s.length && s[i] == '.') { i++; val d = i; while (i < s.length && s[i].isDigit()) i++; if (i == d) fail("bad fraction") }
            if (i < s.length && (s[i] == 'e' || s[i] == 'E')) {
                i++; if (i < s.length && (s[i] == '+' || s[i] == '-')) i++
                val d = i; while (i < s.length && s[i].isDigit()) i++; if (i == d) fail("bad exponent")
            }
            val t = s.substring(start, i)
            val v = try { BigDecimal(t) } catch (e: NumberFormatException) { fail("bad number") }
            return Json.Num(v, t)
        }
    }
}

/** Output: canonical (hashing) and pretty (export) forms. Both are deterministic and locale-independent. */
object JsonWriter {
    /**
     * Canonical form used for the evidence hash:
     * UTF-8; no insignificant whitespace; object members sorted by key (Java String order, i.e. UTF-16 code units);
     * array order kept; numbers in shortest plain decimal form (no exponent, no trailing zeros, -0 as 0);
     * strings escaped with the minimal JSON escapes plus \u00XX for other control characters; non-ASCII kept as is.
     */
    fun canonical(v: Json): String = StringBuilder().also { write(it, v, sorted = true, indent = null, level = 0) }.toString()

    /** Readable export form: 2-space indentation, members in the engine's documented order. */
    /** No whitespace, keys in their own order (unlike [canonical], which sorts them). */
    fun dense(v: Json): String = StringBuilder().also { write(it, v, sorted = false, indent = null, level = 0) }.toString()
    fun pretty(v: Json): String = StringBuilder().also { write(it, v, sorted = false, indent = "  ", level = 0); it.append('\n') }.toString()

    private fun write(b: StringBuilder, v: Json, sorted: Boolean, indent: String?, level: Int) {
        when (v) {
            Json.Null -> b.append("null")
            is Json.Bool -> b.append(if (v.value) "true" else "false")
            is Json.Num -> b.append(Json.plain(v.value))
            is Json.Str -> quote(b, v.value)
            is Json.Arr -> {
                if (v.items.isEmpty()) { b.append("[]"); return }
                // Pretty form: an array of plain values (numbers, strings, booleans, nulls) stays on one line, which removes
                // the per-value line breaks of hourly series without changing any value (AR3: structural repetition).
                if (indent != null && v.items.all { it !is Json.Arr && it !is Json.Obj }) {
                    b.append('['); v.items.forEachIndexed { n, x -> if (n > 0) b.append(", "); write(b, x, sorted, indent, level + 1) }; b.append(']'); return
                }
                b.append('[')
                v.items.forEachIndexed { n, x ->
                    if (n > 0) b.append(',')
                    nl(b, indent, level + 1); write(b, x, sorted, indent, level + 1)
                }
                nl(b, indent, level); b.append(']')
            }
            is Json.Obj -> {
                if (v.members.isEmpty()) { b.append("{}"); return }
                b.append('{')
                val keys = if (sorted) v.members.keys.sorted() else v.members.keys.toList()
                keys.forEachIndexed { n, k ->
                    if (n > 0) b.append(',')
                    nl(b, indent, level + 1); quote(b, k); b.append(':'); if (indent != null) b.append(' ')
                    write(b, v.members.getValue(k), sorted, indent, level + 1)
                }
                nl(b, indent, level); b.append('}')
            }
        }
    }

    private fun nl(b: StringBuilder, indent: String?, level: Int) {
        if (indent == null) return
        b.append('\n'); repeat(level) { b.append(indent) }
    }

    fun quote(b: StringBuilder, s: String) {
        b.append('"')
        for (c in s) when {
            c == '"' -> b.append("\\\"")
            c == '\\' -> b.append("\\\\")
            c == '\n' -> b.append("\\n")
            c == '\r' -> b.append("\\r")
            c == '\t' -> b.append("\\t")
            c == '\b' -> b.append("\\b")
            c == '\u000C' -> b.append("\\f")
            c < ' ' -> b.append("\\u").append(String.format(java.util.Locale.ROOT, "%04x", c.code))
            else -> b.append(c)
        }
        b.append('"')
    }
}
