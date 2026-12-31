package au.com.seqweather.intelligence.investigation

/**
 * Names, units and layer definitions for the model values the severe feed supplies (key = the Worker's field name).
 * Layer definitions are as precise as the source allows. Deep-layer shear and 10 m–850 hPa shear are separate
 * parameters, never merged or relabelled, and nothing here is ever described as 0–1 km shear (the app has none).
 * Unknown future fields are still exported, named by their key with "layer not described by the source".
 */
data class Param(
    val key: String,
    val name: String,
    val layer: String,
    /** Unit family, so values are only ever compared with values of the same family. */
    val dim: Dim,
    /** For heights: "above ground level (AGL)" or "above mean sea level (ASL)"; null for other quantities. */
    val heightReference: String? = null,
)

enum class Dim { ENERGY, TEMP, MOISTURE_MM, LAPSE, SPEED, HEIGHT, VELOCITY, RAIN_RATE, WIND_VECTOR, OTHER }

const val AGL = "above ground level (AGL)"
const val ASL = "above mean sea level (ASL)"

object Catalogue {
    val PARAMS: List<Param> = listOf(
        Param("cape", "CAPE", "provider CAPE; parcel type not stated by the provider (surface-based or most-unstable)", Dim.ENERGY),
        Param("cin", "CIN", "provider CIN; sign as supplied by the provider", Dim.ENERGY),
        Param("lifted_index", "Lifted index", "provider lifted index", Dim.TEMP),
        Param("temperature", "2 m temperature", "model, 2 m above ground", Dim.TEMP),
        Param("dew_point", "2 m dew point", "model, 2 m above ground", Dim.TEMP),
        Param("dew_point_850hpa", "850 hPa dew point", "850 hPa pressure level", Dim.TEMP),
        Param("precipitable_water", "Precipitable water", "whole atmospheric column; column moisture, not rainfall", Dim.MOISTURE_MM),
        Param("lapse_rate_700_500", "700–500 hPa lapse rate", "between the 700 and 500 hPa levels", Dim.LAPSE),
        Param("bulk_shear_0_6km", "Deep-layer shear (0–6 km)", "10 m wind vs wind at 6 km above ground", Dim.SPEED),
        Param("wind_difference_10m_500hpa", "10 m–500 hPa wind difference", "10 m to the 500 hPa level; NOT 0–6 km shear", Dim.SPEED),
        Param("low_level_shear", "10 m–850 hPa bulk vector shear",
            "10 m to the 850 hPa level, variable height above ground; NOT 0–1 km shear", Dim.SPEED),
        Param("freezing_level_agl", "Freezing level (above ground)", "height of 0 °C above ground level (AGL)", Dim.HEIGHT, AGL),
        Param("cloud_base_estimate", "Cloud base estimate (above ground)", "above ground level (AGL), from 2 m temperature and dew point", Dim.HEIGHT, AGL),
        Param("mean_wind_850_300", "Mean wind 850–300 hPa", "mean of the 850, 700, 500 and 300 hPa winds", Dim.WIND_VECTOR),
        Param("wind_700hpa", "700 hPa wind", "700 hPa pressure level", Dim.SPEED),
        Param("wind_300hpa", "300 hPa wind", "300 hPa pressure level", Dim.SPEED),
        Param("vertical_velocity_700hpa", "700 hPa vertical velocity", "700 hPa pressure level; positive = upward (provider)", Dim.VELOCITY),
        Param("model_rain", "Model rain", "grid-cell rain at this hour; not a storm rain rate", Dim.RAIN_RATE),
    )
    private val byKey = PARAMS.associateBy { it.key }
    /** Names for parameters that appear only in the local hourly series (their layers come from the series dictionary). */
    private val SERIES_ONLY = listOf(
        Param("freezing_level_asl", "Freezing level (above sea level, source height)", "height of 0 °C above mean sea level (ASL)", Dim.HEIGHT, ASL),
        Param("low_level_shear_depth", "Depth of the 10 m–850 hPa layer", "height of 850 hPa above ground", Dim.HEIGHT, AGL),
        Param("mean_wind_850_300_speed", "Mean wind 850–300 hPa (speed)", "mean of the 850, 700, 500 and 300 hPa winds", Dim.SPEED),
        Param("mean_wind_850_300_from", "Mean wind 850–300 hPa (direction from)", "mean of the 850, 700, 500 and 300 hPa winds", Dim.OTHER),
        Param("wind_10m_speed", "10 m wind speed", "10 m above ground", Dim.SPEED),
        Param("wind_10m_from", "10 m wind direction (from)", "10 m above ground", Dim.OTHER),
        Param("dew_point_700hpa", "700 hPa dew point", "700 hPa pressure level", Dim.TEMP),
        Param("wind_850hpa", "850 hPa wind speed", "850 hPa pressure level", Dim.SPEED),
        Param("wind_850hpa_from", "850 hPa wind direction (from)", "850 hPa pressure level", Dim.OTHER),
        Param("wind_700hpa_from", "700 hPa wind direction (from)", "700 hPa pressure level", Dim.OTHER),
        Param("wind_500hpa", "500 hPa wind speed", "500 hPa pressure level", Dim.SPEED),
        Param("wind_500hpa_from", "500 hPa wind direction (from)", "500 hPa pressure level", Dim.OTHER),
    ).associateBy { it.key }
    fun param(key: String): Param = byKey[key] ?: SERIES_ONLY[key] ?: Param(key, key, "layer not described by the source", Dim.OTHER)
    fun known(key: String) = key in byKey

    /** Exact conversion factor: 1 knot = 1.852 km/h. */
    const val KMH_PER_KNOT = "1.852"

    /** Layer depth above ground when the provider's method note states it ("… over 1.4 km above ground"). */
    fun depthKm(method: String?): String? =
        method?.let { Regex("over ([0-9]+(?:\\.[0-9]+)?) km above ground").find(it)?.groupValues?.get(1) }

    /**
     * Source value types normalised to the export statuses; the original word is kept beside it. A value the source calls
     * "direct" but whose method describes an adjustment (e.g. "provider freezing level minus ground height") is "derived".
     */
    fun status(type: String?, hasValue: Boolean, method: String? = null): String = when {
        !hasValue || type == "unavailable" -> "unavailable"
        type == "direct" && method != null && Regex("(?i)\\b(minus|plus|interpolated|adjusted)\\b").containsMatchIn(method) -> "derived"
        type == "direct" -> "direct"
        type == "calculated" -> "calculated"
        type == "approximation" || type == "approximate" || type == "estimated" -> "approximate"
        type == null -> "not stated"
        else -> "not stated"
    }
}

/**
 * Whether values of one parameter from different models can be compared directly, beyond matching place and hour.
 * Notes come from the parameter definition and from the method notes the source attaches to each value.
 */
object Comparability {
    private val NOTES = mapOf(
        "cape" to "provider CAPE: the parcel definition (surface-based or most-unstable) is not stated and may differ between models",
        "cin" to "provider CIN: sign conventions differ between models (compared as magnitude); the parcel definition is not stated",
        "lifted_index" to "provider lifted index: definition not stated",
        "bulk_shear_0_6km" to "same calculation for every model, but from each model's own pressure levels (vertical resolution differs)",
        "low_level_shear" to "approximation; the 10 m–850 hPa layer depth varies with terrain and pressure",
        "wind_difference_10m_500hpa" to "approximation; not 0–6 km shear",
        "lapse_rate_700_500" to "same formula for every model",
        "precipitable_water" to "provider column value; broadly comparable",
        "cloud_base_estimate" to "estimate from 2 m temperature and dew point",
    )
    fun note(key: String): String? = NOTES[key]

    fun assess(p: Param, values: List<ValueRec>): String {
        val methods = values.map { it.method ?: "(no method note)" }.distinct()
        val types = values.map { it.status }.distinct()
        val base = when {
            methods.size > 1 -> "methods differ: " + methods.joinToString(" | ")
            types.size > 1 -> "value types differ: " + types.joinToString(", ")
            methods == listOf("(no method note)") -> "no method note from the source"
            else -> "same method"
        }
        return listOfNotNull(base, NOTES[p.key]).joinToString("; ")
    }
}
