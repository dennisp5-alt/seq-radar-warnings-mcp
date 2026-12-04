package au.com.seqweather.intelligence.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Timestamped copies of briefing posts, kept on the phone for later reference and verification. */
class BriefingStore(context: Context) {
    private val prefs = context.getSharedPreferences("briefing_copies", Context.MODE_PRIVATE)

    data class Copy(val savedMs: Long, val place: String, val options: String, val text: String, val edited: Boolean)

    fun all(): List<Copy> {
        val arr = runCatching { JSONArray(prefs.getString("copies", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            arr.optJSONObject(i)?.let { Copy(it.optLong("saved_ms"), it.optString("place"), it.optString("options"), it.optString("text"), it.optBoolean("edited")) }
        }
    }

    fun save(copy: Copy) {
        val list = (listOf(copy) + all()).take(MAX)
        val arr = JSONArray()
        list.forEach { arr.put(JSONObject().put("saved_ms", it.savedMs).put("place", it.place).put("options", it.options).put("text", it.text).put("edited", it.edited)) }
        prefs.edit().putString("copies", arr.toString()).apply()
    }

    fun delete(savedMs: Long) {
        val arr = JSONArray()
        all().filter { it.savedMs != savedMs }.forEach { arr.put(JSONObject().put("saved_ms", it.savedMs).put("place", it.place).put("options", it.options).put("text", it.text).put("edited", it.edited)) }
        prefs.edit().putString("copies", arr.toString()).apply()
    }

    companion object { const val MAX = 50 }
}
