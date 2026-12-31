package au.com.seqweather.intelligence.data

import org.json.JSONObject

/**
 * A place the app shows weather for: one of the five curated areas, or (Phase 9) any Queensland town with
 * an official BOM forecast, chosen from the device's approximate location. Town places come only from the
 * weather service's /api/place answer (validated ids), never from free text.
 */
data class WeatherPlace(
    val id: String,
    val label: String,
    val region: String,
    val stationId: String,
    val stationLabel: String,
    val warningArea: String,
    /** Station with a model-skill history; null where none is recorded (town places). */
    val skillStation: String?,
    val radarPlace: String,
    val bomForecastUrl: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
    /** Shown for town places: what is not verified or not available there. */
    val coverageNote: String? = null,
    val fromLocation: Boolean = false
) {
    val isTown: Boolean get() = id.startsWith("q:")
    /** Storm map, accuracy and backtest numbers exist only for the curated SEQ areas. */
    val hasStormMap: Boolean get() = !isTown

    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id); put("label", label); put("region", region); put("stationId", stationId)
        put("stationLabel", stationLabel); put("warningArea", warningArea); put("skillStation", skillStation ?: JSONObject.NULL)
        put("radarPlace", radarPlace); put("bomForecastUrl", bomForecastUrl)
        latitude?.let { put("latitude", it) }; longitude?.let { put("longitude", it) }
        coverageNote?.let { put("coverageNote", it) }; put("fromLocation", fromLocation)
    }

    companion object {
        val TOOWOOMBA = WeatherPlace("toowoomba", "Toowoomba", "Darling Downs",
            "toowoomba", "Toowoomba BOM station", "toowoomba", "toowoomba", "toowoomba",
            "https://www.bom.gov.au/places/qld/toowoomba/forecast/")
        // Brisbane city station (BOM 94576) from 22 Dec 2026 (owner-approved); Brisbane Airport is its fallback on the server.
        val BRISBANE = WeatherPlace("brisbane", "Brisbane", "Greater Brisbane",
            "brisbanecity", "Brisbane BOM station (city)", "brisbane", "brisbane", "brisbane",
            "https://www.bom.gov.au/places/qld/brisbane/forecast/")
        val MOOLOOLAH = WeatherPlace("mooloolah", "Mooloolah Valley", "Sunshine Coast hinterland",
            "sunshine", "Sunshine Coast Airport BOM station (regional)",
            "sunshine", "sunshine", "sunshine",
            "https://www.bom.gov.au/places/qld/mooloolah-valley/forecast/")
        val KINGAROY = WeatherPlace("kingaroy", "Kingaroy", "South Burnett",
            "kingaroy", "Kingaroy BOM station", "kingaroy", "kingaroy", "kingaroy",
            "https://www.bom.gov.au/places/qld/kingaroy/forecast/")
        val WARWICK = WeatherPlace("warwick", "Warwick", "Southern Downs",
            "warwick", "Warwick BOM station", "warwick", "warwick", "toowoomba",
            "https://www.bom.gov.au/places/qld/warwick/forecast/")

        /** The curated areas, in menu order. */
        val entries: List<WeatherPlace> = listOf(TOOWOOMBA, BRISBANE, MOOLOOLAH, KINGAROY, WARWICK)

        fun fromId(id: String?): WeatherPlace = entries.firstOrNull { it.id == id } ?: TOOWOOMBA

        private val TOWN_ID = Regex("^q:[a-z0-9-]{1,40}$")
        private val STATION_ID = Regex("^bom:[0-9]{5}$")

        /** A stored town place, or null if the JSON is not a valid one. */
        fun fromJson(j: JSONObject?): WeatherPlace? {
            if (j == null) return null
            val id = j.optString("id")
            if (!TOWN_ID.matches(id)) return fromId(id).takeIf { it.id == id }
            val station = j.optString("stationId")
            return WeatherPlace(id, j.optString("label").take(40).ifBlank { return null }, j.optString("region").take(60),
                if (STATION_ID.matches(station)) station else "", j.optString("stationLabel").take(60),
                id, null, id, j.optString("bomForecastUrl").takeIf { it.startsWith("https://www.bom.gov.au/") } ?: "https://www.bom.gov.au/qld/",
                j.optDouble("latitude").takeIf { !it.isNaN() }, j.optDouble("longitude").takeIf { !it.isNaN() },
                j.optString("coverageNote").takeIf { it.isNotBlank() }, j.optBoolean("fromLocation", true))
        }

        /**
         * The weather service's answer to /api/place → a place. A curated area keeps its full set-up;
         * a town gets its nearest BOM station and a coverage note.
         */
        fun fromPlaceResponse(r: JSONObject): WeatherPlace? {
            if (r.optString("status") != "ok") return null
            val area = r.optString("area")
            entries.firstOrNull { it.id == area }?.let { return it }
            if (!TOWN_ID.matches(area)) return null
            val station = r.optJSONArray("nearest_stations")?.optJSONObject(0)
            val coverage = r.optJSONObject("coverage")
            val centre = r.optJSONObject("centre")
            return fromJson(JSONObject().apply {
                put("id", area); put("label", r.optString("label")); put("region", r.optString("district"))
                put("stationId", station?.optString("id") ?: "")
                put("stationLabel", station?.let { it.optString("label") + " BOM station · " + it.optInt("distance_km") + " km" } ?: "No BOM station nearby")
                put("bomForecastUrl", r.optString("bom_page"))
                centre?.let { put("latitude", it.optDouble("latitude")); put("longitude", it.optDouble("longitude")) }
                coverage?.optString("note")?.takeIf { it.isNotBlank() && it != "null" }?.let { put("coverageNote", it) }
                put("fromLocation", true)
            })
        }
    }
}
