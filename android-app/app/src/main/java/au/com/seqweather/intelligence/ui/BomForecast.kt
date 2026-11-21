package au.com.seqweather.intelligence.ui

import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

// One day of BOM's official town forecast, as BOM gave it. Nulls mean BOM did not say.
data class BomDay(
    val date: LocalDate,
    val precis: String?,
    val chance: Int?,
    val rainMin: Double?,
    val rainMax: Double?,
    val min: Int?,
    val max: Int?,
    val storm: Boolean,
    val districtText: String?
)

// What the at-a-glance card shows, built from BOM first and the models second.
data class Glance(
    val headline: String,
    val detail: String,
    val temperature: String,
    val temperatureNote: String,
    val gusts: String,
    val storms: String,
    val official: Boolean,
    val limited: Boolean
)

fun rainWords(chance: Int?, low: Double?, high: Double?): String? {
    val parts = mutableListOf<String>()
    if (chance != null) parts += "$chance% chance of rain"
    if (low != null && high != null) parts += "${low.toInt()}–${high.toInt()} mm"
    return parts.takeIf { it.isNotEmpty() }?.joinToString(" · ")
}

/**
 * BOM's forecast leads, because forecasters have already weighed the models. The models only add
 * timing and gusts. Without BOM, the card falls back to the models and says so.
 */
fun combineGlance(bom: BomDay?, models: PlainSummary?): Glance? {
    if (bom == null) {
        models ?: return null
        return Glance(models.headline, models.rainText, models.temperature, "Modelled maximum",
            models.gusts, models.storms, official = false, limited = true)
    }
    val headline = bom.precis ?: models?.headline ?: "Forecast wording unavailable"
    val rain = rainWords(bom.chance, bom.rainMin, bom.rainMax)
    val timing = models?.rainText?.takeIf { models.headline != "Rain forecast unavailable" }
    val detail = listOfNotNull(rain, timing?.let { "Models: $it" }).joinToString("\n").ifEmpty { "No rain details from BOM." }
    val (temperature, note) = when {
        bom.max != null -> ("Max ${bom.max} °C" + (bom.min?.let { " · min $it" } ?: "")) to "BOM forecast"
        models != null -> models.temperature to "Modelled maximum"
        else -> "Unavailable" to "BOM forecast"
    }
    val districtStorm = districtStormSentences(bom.districtText)
    val storms = when {
        bom.storm && models?.stormIngredients == true -> "BOM forecasts storms, and the models show storm ingredients. Check radar and warnings."
        bom.storm -> "BOM forecasts storms. Check radar and warnings."
        districtStorm.isNotEmpty() -> "BOM's town forecast does not mention storms, but its district forecast says: \u201c" + districtStorm.joinToString(" ") +
            "\u201d The district forecast covers a large area." + if (models?.stormIngredients == true) " Some model storm ingredients are present." else ""
        bom.districtText == null -> "BOM's town forecast does not mention storms; the district forecast was not available to check." +
            if (models?.stormIngredients == true) " Some model storm ingredients are present." else ""
        models?.stormIngredients == true -> "BOM does not mention storms, though some model storm ingredients are present."
        else -> "BOM's town and district forecasts do not mention storms. That is not a guarantee; warnings take priority if issued."
    }
    return Glance(headline, detail, temperature, note, models?.gusts ?: "Unavailable", storms,
        official = true, limited = false)
}

/** BOM's own thunderstorm sentences from the district forecast, verbatim. */
fun districtStormSentences(text: String?): List<String> = text?.split(Regex("(?<=[.!?])\\s+"))
    ?.map { it.trim() }?.filter { it.isNotEmpty() && Regex("thunder|storm", RegexOption.IGNORE_CASE).containsMatchIn(it) } ?: emptyList()

fun bomIssuedMs(feed: FeedData): Long? = runCatching {
    OffsetDateTime.parse(feed.payload?.optString("issued_local")).toInstant().toEpochMilli()
}.getOrNull()

/** BOM days, or none if BOM's own feed has stalled, so an old forecast is never shown as current. */
fun parseBom(feed: FeedData, nowMs: Long = System.currentTimeMillis()): List<BomDay> {
    if (feed.payload?.optString("status") != "ok") return emptyList()
    if (!ForecastRules.bomIssueFresh(bomIssuedMs(feed), nowMs)) return emptyList()
    val days = feed.payload.optJSONArray("days") ?: return emptyList()
    fun org.json.JSONObject.intOrNull(key: String) = optDouble(key, Double.NaN).takeIf { it.isFinite() }?.toInt()
    fun org.json.JSONObject.doubleOrNull(key: String) = optDouble(key, Double.NaN).takeIf { it.isFinite() }
    fun org.json.JSONObject.textOrNull(key: String) = optString(key, "").takeIf { it.isNotBlank() && it != "null" }
    return (0 until days.length()).mapNotNull { i ->
        val d = days.optJSONObject(i) ?: return@mapNotNull null
        val date = runCatching { LocalDate.parse(d.optString("date_aest")) }.getOrNull() ?: return@mapNotNull null
        BomDay(date, d.textOrNull("precis"), d.intOrNull("chance_of_rain_percent"), d.doubleOrNull("rain_min_mm"),
            d.doubleOrNull("rain_max_mm"), d.intOrNull("min_c"), d.intOrNull("max_c"),
            d.optBoolean("storm_mentioned", false), d.textOrNull("district_text"))
    }
}

// One status line per source, so BOM working while the models fail is never shown as all unavailable.
data class SourceHealth(val bom: String, val bomOk: Boolean, val models: String, val modelsOk: Boolean, val summary: String?)

fun sourceHealth(bomDays: Int, bomIssued: String?, bomSavedAt: String?, modelStatus: String?,
                 modelDays: Int, fallbacks: Int, modelSavedAt: String?): SourceHealth {
    val bomOk = bomDays > 0
    val bom = when {
        !bomOk -> "BOM forecast unavailable"
        bomSavedAt != null -> "BOM issued ${bomIssued ?: "time unknown"} · saved $bomSavedAt"
        else -> "BOM issued ${bomIssued ?: "time unknown"}"
    }
    val modelsOk = modelDays > 0
    val models = when {
        !modelsOk -> "Model guidance unavailable"
        modelSavedAt != null -> "Models saved $modelSavedAt"
        fallbacks > 0 -> "Models partial · $fallbacks ensemble fallback" + if (fallbacks > 1) "s" else ""
        modelStatus == "partial" -> "Models partial"
        else -> "Models available"
    }
    val summary = when {
        bomOk && !modelsOk -> "BOM forecast available; model guidance unavailable, so gusts and gap-filling figures are missing."
        !bomOk && modelsOk -> "BOM forecast unavailable; showing model guidance only."
        else -> null
    }
    return SourceHealth(bom, bomOk, models, modelsOk, summary)
}

/** "3:10 pm Sun" from BOM's issue time, or null. */
fun bomIssued(feed: FeedData): String? = runCatching {
    OffsetDateTime.parse(feed.payload?.optString("issued_local")).format(DateTimeFormatter.ofPattern("h:mm a EEE", Locale.US))
        .replace("AM", "am").replace("PM", "pm")
}.getOrNull()
