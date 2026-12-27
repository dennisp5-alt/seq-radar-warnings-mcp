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
)

enum class Dim { ENERGY, TEMP, MOISTURE_MM, LAPSE, SPEED, HEIGHT, VELOCITY, RAIN_RATE, WIND_VECTOR, OTHER }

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
        Param("freezing_level_agl", "Freezing level", "height of 0 °C above ground", Dim.HEIGHT),
        Param("cloud_base_estimate", "Cloud base estimate", "above ground, from 2 m temperature and dew point", Dim.HEIGHT),
        Param("mean_wind_850_300", "Mean wind 850–300 hPa", "mean of the 850, 700, 500 and 300 hPa winds", Dim.WIND_VECTOR),
        Param("wind_700hpa", "700 hPa wind", "700 hPa pressure level", Dim.SPEED),
        Param("wind_300hpa", "300 hPa wind", "300 hPa pressure level", Dim.SPEED),
        Param("vertical_velocity_700hpa", "700 hPa vertical velocity", "700 hPa pressure level; positive = upward (provider)", Dim.VELOCITY),
        Param("model_rain", "Model rain", "grid-cell rain at this hour; not a storm rain rate", Dim.RAIN_RATE),
    )
    private val byKey = PARAMS.associateBy { it.key }
    fun param(key: String): Param = byKey[key] ?: Param(key, key, "layer not described by the source", Dim.OTHER)
    fun known(key: String) = key in byKey

    /** Exact conversion factor: 1 knot = 1.852 km/h. */
    const val KMH_PER_KNOT = "1.852"

    /** Layer depth above ground when the provider's method note states it ("… over 1.4 km above ground"). */
    fun depthKm(method: String?): String? =
        method?.let { Regex("over ([0-9]+(?:\\.[0-9]+)?) km above ground").find(it)?.groupValues?.get(1) }

    /** Source value types normalised to the four export statuses; the original word is kept beside it. */
    fun status(type: String?, hasValue: Boolean): String = when {
        !hasValue || type == "unavailable" -> "unavailable"
        type == "direct" -> "direct"
        type == "calculated" -> "calculated"
        type == "approximation" || type == "approximate" || type == "estimated" -> "approximate"
        type == null -> "not stated"
        else -> "not stated"
    }
}
