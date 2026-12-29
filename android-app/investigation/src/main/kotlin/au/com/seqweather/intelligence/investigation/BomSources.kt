package au.com.seqweather.intelligence.investigation

/**
 * Bureau of Meteorology sources and the five evidence layers (owner decision "BOM integration and source attribution",
 * 29 Dec 2026).
 *
 * Every BOM-derived item in an export carries its provenance: provider, product id, source address, model and level where
 * relevant, initialisation and valid time, observation or publication time, retrieval time and freshness, and the reuse
 * terms. The official BOM material is kept apart from the app's own diagnostics and interpretation, and nothing here
 * ever presents an app assessment as a BOM product or suggests that the Bureau endorses the app.
 *
 * Access is classified, never assumed:
 *  - [Access.RETRIEVED]: a published BOM feed the app's Worker already reads (no new feed or route was added for this work);
 *  - [Access.VIEWER_LINK]: the app opens BOM's own page in the browser when the user taps it; nothing is fetched,
 *    copied, cached or redistributed by the app;
 *  - [Access.NOT_USED]: a documented BOM product the app does not collect (restricted, paid, or its terms not reviewed).
 * Public web access alone is never treated as permission to scrape, bulk-download or republish.
 */
enum class Layer(val id: String, val number: Int, val title: String, val rule: String) {
    OFFICIAL_BOM("official_bom", 1, "Official Bureau of Meteorology information",
        "Observations, forecasts, warnings, analyses and ACCESS model charts as the Bureau published them. Reproduced with provenance; never modified, reworded into a warning or merged with app output."),
    MODEL_GUIDANCE("model_guidance", 2, "Other numerical weather model guidance",
        "ECMWF, GFS, ICON, UKMO and other models' values retrieved through Open-Meteo (CC BY 4.0), attributed per model, run and valid time."),
    APP_DIAGNOSTICS("app_diagnostics", 3, "App calculated diagnostics",
        "Values the app calculated from layers 1 and 2 (classes, tendencies, alignments, coverage). Labelled as the app's calculation, never as a BOM product."),
    APP_INTERPRETATION("app_interpretation", 4, "App scientific interpretation",
        "The app's reading of the evidence: supporting, limiting and conflicting findings and official-versus-app comparisons. Independent of the Bureau, which has not endorsed it."),
    EXTERNAL_AI("external_ai", 5, "External AI interpretation",
        "Not part of this export. Anything an external AI system writes from this export is layer 5: it must be labelled as such, kept apart from layers 1–4, and never presented as Bureau information or as the app's own finding."),
}

/** What a BOM item is, so observations, model output and meteorologist-issued products are never confused. */
enum class BomKind(val id: String, val label: String) {
    OBSERVATION("observation", "Measured observation (BOM station)"),
    REMOTE_SENSING("remote_sensing", "Radar or satellite imagery (remotely sensed observation)"),
    RAIN_RIVER("rain_river", "Rain-gauge and river-height observations (some supplied to BOM by other agencies; mostly unchecked automatic data)"),
    OFFICIAL_FORECAST("official_forecast", "Forecast issued by Bureau meteorologists"),
    OFFICIAL_WARNING("official_warning", "Warning or watch issued by the Bureau"),
    ANALYSIS("analysis", "Analysis chart prepared by Bureau meteorologists"),
    MODEL_GUIDANCE("model_guidance", "Computer model guidance (ACCESS): no forecaster input and not an official forecast"),
}

enum class Access(val id: String, val label: String) {
    RETRIEVED("retrieved_by_app", "Read automatically by the app's Worker from a published BOM feed (already in use; no new feed added)"),
    VIEWER_LINK("viewer_link", "Link to the Bureau's own page only: the app fetches, copies, stores and redistributes nothing"),
    NOT_USED("not_used", "Documented BOM product the app does not collect"),
}

data class BomResource(
    val id: String,
    val title: String,
    val kind: BomKind,
    val access: Access,
    val productIds: List<String> = emptyList(),
    /** The Bureau's own page for a person to open (always on www.bom.gov.au, per the Bureau's brand policy). */
    val page: String? = null,
    /** For RETRIEVED only: the feed address the Worker reads. */
    val feed: String? = null,
    val model: String? = null,
    val levels: String? = null,
    /** Issue, run or update timing as the Bureau describes it. */
    val timing: String? = null,
    val terms: String = BomSources.DEFAULT_TERMS,
    val note: String? = null,
    /** Place ids (curated) or region words this link is chosen for; empty means every place. */
    val places: Set<String> = emptySet(),
)

object BomSources {
    const val PROVIDER = "Bureau of Meteorology"

    const val DEFAULT_TERMS = "Bureau default copyright terms (bom.gov.au/copyright): personal use or use within your organisation; " +
        "not to be supplied to any other person or used commercially without the Bureau's permission."
    const val CC_BY_FLOOD = "The Bureau's Queensland rainfall and river pages state their material is licensed under Creative Commons Attribution (Australia); " +
        "some rainfall and most river-height data are supplied to the Bureau by other agencies."
    const val VIEWER_TERMS = "Viewed on the Bureau's site under its terms. The app does not copy, cache, store or redistribute the chart or page."

    const val NO_ENDORSEMENT = "Bureau of Meteorology material is identified for provenance only. The Bureau has not reviewed, approved or endorsed this app, " +
        "its diagnostics or its interpretation, and no app class, finding or comparison is a Bureau product."
    const val ATTRIBUTION_IMAGE = "The Bureau's attribution image is not included in this build. Its brand and trademark display policy " +
        "(bom.gov.au/data-access/brand-trademark-display-policy.shtml) must be accepted by the owner before use; until then the app adds no BOM logo or artwork."
    const val TEXT_ATTRIBUTION_OPEN = "Open question for the Bureau: its brand policy asks third-party apps to attribute through the attribution image rather than added text. " +
        "The provenance fields here are factual source records for scientific traceability in a personal export; whether they are acceptable alongside, or instead of, the image is to be confirmed with the Bureau before any public release."
    const val SUPPLIED_RULE = "Chart notes are the user's own record of a Bureau chart they viewed on the Bureau's site. The app has not seen the chart, " +
        "has not verified the note and stores no chart image. Each note keeps the chart's identity and times as the user entered them, which should be read from the chart's own heading (model, level, run, valid time and, for rainfall, the 3- or 6-hour period), not from the viewer's menu or time-zone selector. " +
        "Notes never enter the app's findings or agreement counts, and several charts from one model (for example ACCESS-G at 850, 700 and 500 hPa) are one model source, not independent agreement."

    private const val CHARTS = "https://www.bom.gov.au/australia/charts/"
    const val LINK_CHECK = "Each address was seen on the Bureau's site in 2026 (the Bureau is moving to a new website, so a link may redirect). Links open in the user's browser; the app never fetches them."

    /** Reuse terms, stated once per export and referred to by id. */
    val TERMS: Map<String, String> = linkedMapOf("bom_default" to DEFAULT_TERMS, "bom_cc_by_rain_river" to CC_BY_FLOOD, "bom_viewer" to VIEWER_TERMS)
    fun termsId(text: String): String = TERMS.entries.firstOrNull { it.value == text }?.key ?: text

    private val SUNSHINE = setOf("mooloolah", "sunshine coast", "sunshine coast hinterland", "wide bay")
    private val DOWNS = setOf("toowoomba", "warwick", "kingaroy", "darling downs", "southern downs", "south burnett", "granite belt")
    private val BRISBANE = setOf("brisbane", "greater brisbane", "southeast coast", "gold coast", "logan", "ipswich", "redlands", "moreton bay")

    val CATALOGUE: List<BomResource> = listOf(
        // ---- Already retrieved by the Worker (unchanged by this work).
        BomResource("town_precis", "Queensland town forecasts (précis)", BomKind.OFFICIAL_FORECAST, Access.RETRIEVED, listOf("IDQ11295"),
            page = "https://www.bom.gov.au/qld/forecasts/index.shtml", feed = "https://reg.bom.gov.au/fwo/IDQ11295.xml",
            timing = "Issued routinely by the Queensland Regional Office; each product states its own issue time."),
        BomResource("district_forecast", "Queensland public district forecasts", BomKind.OFFICIAL_FORECAST, Access.RETRIEVED, listOf("IDQ10606"),
            page = "https://www.bom.gov.au/qld/forecasts/index.shtml", feed = "https://reg.bom.gov.au/fwo/IDQ10606.xml",
            timing = "Issued routinely; each district section states its own issue time."),
        BomResource("qld_warnings", "Queensland warnings summary feed", BomKind.OFFICIAL_WARNING, Access.RETRIEVED, listOf("IDZ00056"),
            page = "https://www.bom.gov.au/qld/warnings.shtml", feed = "https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml",
            timing = "Updated whenever a warning is issued, renewed or cancelled; each entry carries its own product id and issue time.",
            note = "Includes tropical cyclone, severe thunderstorm, severe weather and flood warnings. Entries are shown exactly as published and never reclassified."),
        BomResource("station_observations", "Station observations (latest 72 hours, JSON)", BomKind.OBSERVATION, Access.RETRIEVED, listOf("IDQ60801", "IDQ60901"),
            page = "https://www.bom.gov.au/qld/observations/index.shtml", feed = "https://reg.bom.gov.au/fwo/IDQ60801/IDQ60801.<station>.json",
            timing = "Usually every 10 to 30 minutes; each reading carries its own observation time."),
        BomResource("rain_gauges", "Queensland rainfall bulletins (1-hour and daily gauge totals)", BomKind.RAIN_RIVER, Access.RETRIEVED, listOf("IDQ60337", "IDQ60361"),
            page = "https://www.bom.gov.au/qld/flood/", feed = "https://reg.bom.gov.au/fwo/IDQ60337.html",
            timing = "Hourly and daily gauge tables; unchecked automatic data.", terms = DEFAULT_TERMS,
            note = "Second table: https://reg.bom.gov.au/fwo/IDQ60361.html"),

        // ---- Bureau viewers: links only.
        BomResource("mslp_analysis", "Mean sea level pressure (MSLP) analysis, Australian region", BomKind.ANALYSIS, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/australia/charts/synoptic_col.shtml", terms = VIEWER_TERMS,
            timing = "Each chart states its analysis time (UTC).",
            note = "Fronts, troughs and highs drawn by Bureau meteorologists."),
        BomResource("forecast_maps_4day", "Official weather system forecast maps, next 4 days", BomKind.OFFICIAL_FORECAST, Access.VIEWER_LINK,
            page = CHARTS, terms = VIEWER_TERMS, timing = "Each map states its valid date and time.",
            note = "Forecast maps prepared by Bureau meteorologists, linked from the Bureau's Weather Maps page."),
        BomResource("access_charts", "ACCESS model charts (Interactive Weather and Wave Forecast Maps)", BomKind.MODEL_GUIDANCE, Access.VIEWER_LINK,
            page = CHARTS, model = "ACCESS (ACCESS-G global, APS4; the viewer chooses the model by element, area and period)",
            levels = "ACCESS-G, per the Bureau's ACCESS page: wind at 10 m, 850, 700, 500 and 200 hPa; geopotential height, temperature and relative humidity at 850, 700, 500 and 200 hPa; MSLP and rainfall",
            timing = "ACCESS-G runs at 00, 06, 12 and 18 UTC; the Bureau lists the 00 UTC run as available about 06:45 UTC and the 12 UTC run about 18:45 UTC. Each chart states its base (initialisation) and valid time.",
            terms = VIEWER_TERMS,
            note = "Computer-generated, with no forecaster input; the Bureau's forecasters use them to prepare official forecasts. Rainfall charts show the amount forecast over the preceding 3 or 6 hours, " +
                "stated in the chart heading as '3 hrly' or '6 hrly': not a rate. ACCESS is based on the UK Met Office Unified Model, so ACCESS and UKMO guidance are not independent. " +
                "Charts at several levels from one run are one model source. About the viewer: https://www.bom.gov.au/australia/charts/about/about_mapviewer.shtml; about ACCESS: https://www.bom.gov.au/australia/charts/about/about_access.shtml"),
        BomResource("chart_archive", "Analysis chart archive (MSLP and upper-level analyses)", BomKind.ANALYSIS, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/australia/charts/archive/index.shtml", terms = VIEWER_TERMS,
            note = "Past MSLP analyses for case studies."),
        BomResource("meteye", "MetEye (official 7-day forecast grids and observations)", BomKind.OFFICIAL_FORECAST, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/australia/meteye/", terms = VIEWER_TERMS,
            timing = "Official gridded forecasts, routinely updated twice a day.",
            note = "Forecast grids prepared by meteorologists from blended model data."),
        BomResource("radar_marburg", "Radar loop: Brisbane (Marburg), 128 km", BomKind.REMOTE_SENSING, Access.VIEWER_LINK, listOf("IDR503"),
            page = "https://www.bom.gov.au/products/IDR503.loop.shtml", terms = VIEWER_TERMS, timing = "Each image states its time.",
            places = DOWNS + BRISBANE),
        BomResource("radar_stapylton", "Radar loop: Brisbane (Mt Stapylton), 128 km", BomKind.REMOTE_SENSING, Access.VIEWER_LINK, listOf("IDR663"),
            page = "https://www.bom.gov.au/products/IDR663.loop.shtml", terms = VIEWER_TERMS, timing = "Each image states its time.",
            places = BRISBANE + SUNSHINE),
        BomResource("radar_gympie", "Radar loop: Gympie (Mt Kanigan), 128 km", BomKind.REMOTE_SENSING, Access.VIEWER_LINK, listOf("IDR083"),
            page = "https://www.bom.gov.au/products/IDR083.loop.shtml", terms = VIEWER_TERMS, timing = "Each image states its time.",
            note = "The Bureau's page shows when this radar is out of service.", places = SUNSHINE),
        BomResource("satellite", "Satellite images (Himawari, interactive viewer)", BomKind.REMOTE_SENSING, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/australia/satellite/", terms = VIEWER_TERMS, timing = "Latest images for the past 24 hours; each image states its time.",
            ),
        BomResource("qld_observations", "All Queensland observations and the 9 am daily weather bulletin", BomKind.OBSERVATION, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/qld/observations/index.shtml", terms = VIEWER_TERMS,
            note = "9 am bulletin: https://www.bom.gov.au/qld/observations/9am_bulletin.shtml."),
        BomResource("rain_river_qld", "Queensland rainfall and river conditions", BomKind.RAIN_RIVER, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/qld/flood/", terms = CC_BY_FLOOD,
            note = "River heights, 1-hour, 3-hour and 24-hour rainfall maps and tables, flood warnings and catchment maps. Map data are unchecked automatic readings."),
        BomResource("rain_river_brisbane", "Brisbane River rainfall and river conditions (includes the Lockyer and Bremer)", BomKind.RAIN_RIVER, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/qld/flood/brisbane.shtml", terms = CC_BY_FLOOD, places = BRISBANE + setOf("toowoomba")),
        BomResource("rain_river_mary", "Mary, Maroochy and Noosa Rivers rainfall and river conditions", BomKind.RAIN_RIVER, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/qld/flood/mary.shtml", terms = CC_BY_FLOOD,
            note = "Catchments as the Bureau names them; check the Bureau's map for your own creek or river.", places = SUNSHINE),
        BomResource("warnings_tc", "Queensland warnings summary, including tropical cyclone warnings and outlooks", BomKind.OFFICIAL_WARNING, Access.VIEWER_LINK,
            page = "https://www.bom.gov.au/qld/warnings.shtml", terms = VIEWER_TERMS,
            note = "Tropical cyclone outlooks and the 7-day tropical cyclone forecast are linked from the Bureau's Queensland pages."),

        // ---- Documented but not collected.
        BomResource("access_grids", "ACCESS-G gridded data files (for example IDY25000 pressure-level series)", BomKind.MODEL_GUIDANCE, Access.NOT_USED,
            listOf("IDY25000", "IDY25001", "IDY25006"), page = "https://www.bom.gov.au/nwp/doc/access/docs/ACCESS-G.pop-flds.500.pressure.shtml",
            model = "ACCESS-G (APS4)", levels = "pressure levels", terms = "Access route and terms not established in this round.",
            note = "Not collected. The Bureau documents these files for its data services; ACCESS-G through Open-Meteo has not updated since 26 Jun 2025."),
        BomResource("bom_api", "Bureau weather API (api.weather.bom.gov.au)", BomKind.OFFICIAL_FORECAST, Access.NOT_USED,
            terms = "The Bureau states the API must not be used, copied or shared without its express permission.", note = "Never used by the app."),
        BomResource("adfd_bundles", "ADFD location forecast bundles (for example IDBZ0026)", BomKind.OFFICIAL_FORECAST, Access.NOT_USED, listOf("IDBZ0026"),
            terms = "Paid registered-user product.", note = "Not purchased: no paid subscription is authorised. Mooloolah Valley is not a précis location in that bundle."),
        BomResource("ftp_imagery", "Radar and satellite images on the anonymous FTP service (IDR, IDE series)", BomKind.REMOTE_SENSING, Access.NOT_USED, listOf("IDR", "IDE"),
            terms = "Anonymous FTP products follow the Bureau's default copyright terms; the Bureau asks users who intend to publish its data to do so as Registered Users.",
            note = "Not collected: the app's radar frames come from RainViewer, and collecting Bureau images through the public Worker would need a permission review first."),
    )

    fun byId(id: String): BomResource? = CATALOGUE.firstOrNull { it.id == id }

    private fun keys(place: PlaceRef) = setOf(place.id.lowercase(), place.label.lowercase(), place.region.lowercase())

    /** The Bureau viewers that apply to a place: every general viewer, plus radar and river pages chosen for its area. */
    fun viewers(place: PlaceRef): List<BomResource> {
        val k = keys(place)
        val chosen = CATALOGUE.filter { it.access == Access.VIEWER_LINK && (it.places.isEmpty() || it.places.any { p -> p in k }) }
        // A place outside the known areas still gets the Brisbane-area radars rather than none.
        return if (chosen.none { it.kind == BomKind.REMOTE_SENSING && it.productIds.isNotEmpty() })
            chosen + CATALOGUE.filter { it.id == "radar_stapylton" || it.id == "radar_marburg" } else chosen
    }

    /** The BOM product id in a Bureau address (…/products/IDQ60801/…, …/fwo/IDQ11295.xml, …IDQ20885.html), or null. */
    fun productFromUrl(url: String?): String? = url?.takeIf { "bom.gov.au" in it }?.let { Regex("\\b(ID[A-Z][0-9]{5}|ID[A-Z][0-9]{2}[A-Z0-9]{1,2})\\b").find(it)?.groupValues?.get(1) }

    /** Chart kinds a user may record a note against: the viewer entries, by id. */
    val CHART_IDS: List<String> get() = CATALOGUE.filter { it.access == Access.VIEWER_LINK }.map { it.id }
}

/**
 * A user's note about a Bureau chart they viewed on the Bureau's site (user-supplied evidence). The app never fetches the
 * chart; the note records which chart, its times and what the user saw, so an investigation can cite it with provenance.
 */
data class SuppliedChart(
    /** A [BomSources.CATALOGUE] viewer id, e.g. "access_charts" or "mslp_analysis". */
    val resourceId: String,
    /** What the chart showed, e.g. "850 hPa wind and temperature" or "MSLP analysis". */
    val chart: String,
    val level: String? = null,
    /** Model base (initialisation) time in UTC, ISO 8601, for model charts. */
    val initUtc: String? = null,
    /** Valid time (or analysis time) in UTC, ISO 8601. */
    val validUtc: String? = null,
    /** When the user viewed it, UTC ISO 8601. */
    val viewedUtc: String? = null,
    /** The user's own observation, in their words. */
    val note: String,
)
