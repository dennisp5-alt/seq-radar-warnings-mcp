package au.com.seqweather.intelligence.ui

// Plain wording rules for the Now screen, free of Android so they can be unit tested.
object GlanceText {
    fun tempRange(min: Int?, max: Int?): String? = when {
        min != null && max != null -> "$min–$max°"
        max != null -> "Up to $max°"
        min != null -> "Down to $min°"
        else -> null
    }

    /** BOM's min/max lead; the model maximum is added only when BOM has none. */
    fun temperatureLine(bomMin: Int?, bomMax: Int?, modelMax: Int?, warmest: String?): String {
        val main = when {
            bomMin != null && bomMax != null -> "BOM: min $bomMin°, max $bomMax°."
            bomMax != null -> "BOM: max $bomMax°."
            modelMax != null -> "Models: around $modelMax° at warmest."
            else -> "Temperature guidance unavailable."
        }
        return listOfNotNull(main, warmest).joinToString(" ")
    }

    /**
     * Thunderstorm lines with emphasis flags. Official information first; the experimental assessment
     * is supplementary and never stated as a chance of storms.
     */
    fun stormLines(bom: String?, models: String?, organisedLevel: Int?, period: String?, activeWarnings: Int): List<Pair<String, Boolean>> {
        val out = mutableListOf<Pair<String, Boolean>>()
        if (activeWarnings > 0) out += "A BOM warning in the feed matches this area. It takes precedence: check it now." to true
        out += (bom ?: "BOM forecast unavailable.") to false
        models?.let { out += "Models: $it" to false }
        when {
            organisedLevel == null -> {}
            organisedLevel >= 2 -> out += ("Experimental assessment: the environment could support organised severe storms" +
                (period?.let { ", mainly $it" } ?: "") + ". Exact location and timing remain uncertain.") to false
            organisedLevel == 1 -> out += "Experimental assessment: some ingredients for organised storms, but not a strong setup." to false
            else -> out += "Experimental assessment: little support for organised severe storms." to false
        }
        return out
    }

    /** Only show feels-like when BOM supplies it; it is never calculated here. */
    fun feelsLike(apparent: Double?): String? = apparent?.let { String.format(java.util.Locale.US, "%.1f", it) }
}
