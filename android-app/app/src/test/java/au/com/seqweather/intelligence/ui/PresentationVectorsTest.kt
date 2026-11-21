package au.com.seqweather.intelligence.ui

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * The phone's own wording must match the service's copy in presentation.js, which read-only diagnostic tools
 * (MCP get_app_*) use to show what the app shows. Both implementations are checked against the same vectors,
 * fixtures/presentation-vectors.json; this test fails if the phone's text drifts from them.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PresentationVectorsTest {
    private val v = JSONObject(javaClass.classLoader!!.getResource("fixtures/presentation-vectors.json")!!.readText())
    private fun JSONObject.strOrNull(k: String): String? = if (isNull(k)) null else getString(k)
    private fun JSONArray.strings(): List<String> = (0 until length()).map { getString(it) }
    private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }

    @Test fun issuedLine() = v.getJSONArray("issued").objects().forEach { c ->
        assertEquals(c.strOrNull("expected"), GlanceText.issuedLine(c.strOrNull("town"), c.strOrNull("issued_local"), c.getLong("now_ms")))
    }

    @Test fun warningStatusLine() = v.getJSONArray("warning_status").objects().forEach { c ->
        val kind = c.getString("kind")
        // The phone's line comes from its banner classification; each kind is reproduced with a matching item.
        val items = when (kind) {
            "local" -> listOf(SevereText.WarningItem("Severe Thunderstorm Warning", "", false, "current", "2026-11-21T04:00:00Z", "town_named", true))
            "regional" -> listOf(SevereText.WarningItem("Severe Thunderstorm Warning", "", true, "current", "2026-11-21T04:00:00Z", "district_includes_place", true))
            else -> emptyList()
        }
        assertEquals(c.getString("expected"), SevereText.warningStatusLine(items, kind != "feed_down", c.getString("place"), c.strOrNull("checked"), c.getBoolean("cached")))
    }

    @Test fun scalesLine() = v.getJSONArray("scales").objects().forEach { c ->
        assertEquals(c.getString("expected"), GlanceText.scalesLine(c.strOrNull("town"), c.strOrNull("district"), c.getJSONArray("points").strings()))
    }

    @Test fun periodNow() = v.getJSONArray("period_now").objects().forEach { c ->
        assertEquals(c.strOrNull("expected"), GlanceText.periodNow(c.strOrNull("label"), c.strOrNull("from"), c.strOrNull("to"), c.getString("now")))
    }

    @Test fun whyDifferent() = assertEquals(v.getString("why_different"), GlanceText.WHY_DIFFERENT)

    @Test fun stormSection() = v.getJSONArray("storm_section").objects().forEach { c ->
        val i = c.getJSONObject("input")
        val e = c.getJSONObject("expected")
        val s = GlanceText.stormSection(i.strOrNull("bom"), i.strOrNull("models"), if (i.isNull("organisedLevel")) null else i.getInt("organisedLevel"),
            i.strOrNull("period"), i.getInt("activeWarnings"), bomLines = i.getJSONArray("bomLines").strings(), modelsStatus = i.strOrNull("modelsStatus"),
            where = i.getJSONArray("where").strings(), severeInsufficient = i.getBoolean("severeInsufficient"), warningStatus = i.strOrNull("warningStatus"),
            developmentLevel = if (i.isNull("developmentLevel")) null else i.getInt("developmentLevel"), place = i.strOrNull("place"), scales = i.strOrNull("scales"))
        val name = c.getString("name")
        assertEquals(name, e.strOrNull("alert"), s.alert)
        assertEquals(name, e.getBoolean("alert_strong"), s.alertStrong)
        assertEquals(name, e.strOrNull("summary"), s.summary)
        assertEquals(name, e.getJSONArray("official").strings(), s.official)
        assertEquals(name, e.getJSONArray("shown").strings(), s.shown)
        assertEquals(name, e.getJSONArray("details").strings(), s.details)
    }
}
