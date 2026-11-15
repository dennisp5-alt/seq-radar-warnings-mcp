package au.com.seqweather.intelligence.data

// Only area IDs supported by the existing Cloudflare Worker; not device geolocation.
enum class WeatherPlace(
    val id: String,
    val label: String,
    val region: String,
    val stationId: String,
    val stationLabel: String,
    val warningArea: String,
    val skillStation: String,
    val radarPlace: String,
    val bomForecastUrl: String
) {
    TOOWOOMBA("toowoomba", "Toowoomba", "Darling Downs",
        "toowoomba", "Toowoomba BOM station", "toowoomba", "toowoomba", "toowoomba",
        "https://www.bom.gov.au/places/qld/toowoomba/forecast/"),
    BRISBANE("brisbane", "Brisbane", "Greater Brisbane",
        "brisbane", "Brisbane Airport BOM station", "brisbane", "brisbane", "brisbane",
        "https://www.bom.gov.au/places/qld/brisbane/forecast/"),
    MOOLOOLAH("mooloolah", "Mooloolah Valley", "Sunshine Coast hinterland",
        "sunshine", "Sunshine Coast Airport BOM station (regional)",
        "sunshine", "sunshine", "sunshine",
        "https://www.bom.gov.au/places/qld/mooloolah-valley/forecast/"),
    KINGAROY("kingaroy", "Kingaroy", "South Burnett",
        "kingaroy", "Kingaroy BOM station", "kingaroy", "kingaroy", "kingaroy",
        "https://www.bom.gov.au/places/qld/kingaroy/forecast/"),
    WARWICK("warwick", "Warwick", "Southern Downs",
        "warwick", "Warwick BOM station", "toowoomba", "warwick", "toowoomba",
        "https://www.bom.gov.au/places/qld/warwick/forecast/");

    companion object {
        fun fromId(id: String?): WeatherPlace =
            entries.firstOrNull { it.id == id } ?: TOOWOOMBA
    }
}
