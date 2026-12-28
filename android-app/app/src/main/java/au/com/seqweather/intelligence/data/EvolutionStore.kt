package au.com.seqweather.intelligence.data

import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * A bounded, on-device copy of the previous severe response's model evidence, kept so an Investigation can compare
 * forecast runs without any network request or backend storage (AR2 stage E). One entry per place; kept only when a
 * newer model run replaces it; at most [MAX_PLACES] places, [MAX_CHARS] characters each, [MAX_AGE_MS] old.
 */
object EvolutionStore {
    const val MAX_PLACES = 8
    const val MAX_CHARS = 400_000
    const val MAX_AGE_MS = 72L * 3_600_000L
    private val KEEP = listOf("checked_utc", "geography", "local_series", "local_evidence")

    /** The set of model initialisation times in a severe response, e.g. "ecmwf_ifs025=2026-12-27T00:00:00.000Z|…". */
    fun runKey(p: JSONObject): String {
        val models = p.optJSONArray("models") ?: return ""
        return (0 until models.length()).mapNotNull { i -> models.optJSONObject(i)?.let { m -> m.optString("model") + "=" + (m.optJSONObject("run")?.optString("run_init_utc") ?: "") } }
            .sorted().joinToString("|")
    }

    private fun checked(p: JSONObject): Long? = p.optString("checked_utc").takeIf { it.isNotBlank() }?.let { runCatching { java.time.Instant.parse(it).toEpochMilli() }.getOrNull() }

    /** Only the model evidence: no warnings, observations or anything about the person. */
    fun compact(p: JSONObject): JSONObject {
        val out = JSONObject()
        for (k in KEEP) if (p.has(k)) out.put(k, p.get(k))
        val models = p.optJSONArray("models")
        if (models != null) out.put("models", JSONArray().apply {
            for (i in 0 until models.length()) models.optJSONObject(i)?.let { m ->
                put(JSONObject().put("model", m.optString("model")).put("label", m.optString("label")).put("source_kind", m.optString("source_kind"))
                    .put("status", m.optString("status")).put("fetched_utc", m.opt("fetched_utc") ?: JSONObject.NULL).put("run", m.optJSONObject("run") ?: JSONObject.NULL))
            }
        })
        return out
    }

    /** Called when a new severe response is about to replace [previous]. Keeps [previous] only if its model runs differ. */
    fun remember(prefs: SharedPreferences, cacheKey: String, previous: JSONObject?, previousMs: Long, next: JSONObject, nowMs: Long = System.currentTimeMillis()) {
        if (previous == null || previousMs <= 0) return
        if (!previous.has("local_series") && !previous.has("local_evidence")) return
        val a = runKey(previous); val b = runKey(next)
        if (a.isEmpty() || a == b) return
        // Never keep data that is not older than the response replacing it, and never let older data overwrite newer stored evidence.
        val pc = checked(previous); val nc = checked(next)
        if (pc == null || (nc != null && pc >= nc)) return
        prefs.getString("prev_$cacheKey", null)?.let { stored -> runCatching { checked(JSONObject(stored)) }.getOrNull()?.let { sc -> if (sc >= pc) return } }
        val text = compact(previous).toString()
        if (text.length > MAX_CHARS) return
        val index = (prefs.getString("index", "") ?: "").split(',').filter { it.isNotBlank() && it != cacheKey }
        val keep = (index + cacheKey).takeLast(MAX_PLACES)
        val e = prefs.edit()
        (index - keep.toSet()).forEach { e.remove("prev_$it").remove("prev_${it}_time") }
        e.putString("prev_$cacheKey", text).putLong("prev_${cacheKey}_time", previousMs).putString("index", keep.joinToString(",")).apply()
    }

    /** The stored previous evidence for this place, or null (none stored, or older than [MAX_AGE_MS]). */
    fun read(prefs: SharedPreferences, cacheKey: String, nowMs: Long = System.currentTimeMillis()): Pair<String, Long>? {
        val text = prefs.getString("prev_$cacheKey", null) ?: return null
        val at = prefs.getLong("prev_${cacheKey}_time", 0L)
        if (at <= 0 || nowMs - at > MAX_AGE_MS) return null
        return text to at
    }
}
