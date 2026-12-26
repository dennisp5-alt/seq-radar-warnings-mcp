package au.com.seqweather.intelligence.ai

import org.json.JSONArray
import org.json.JSONObject

/**
 * TEST scenarios for the local AI checks: a frozen replay of the 26 Dec 2026 snapshot ff98c4b6 (the first on-phone run,
 * W12) and hypothetical, clearly labelled atmospheres chosen to expose parameter confusion. None of these is live data;
 * each prompt starts "TEST SCENARIO" and the card labels the result as a test.
 */
data class AiScenario(val key: String, val title: String, val placeId: String, val placeLabel: String, val observations: JSONObject?, val severe: JSONObject,
                      val frozenNow: Long = FROZEN_NOW) {
    fun snapshot(nowMs: Long = frozenNow): WeatherSnapshot = SnapshotBuilder.build(placeId, placeLabel, observations, severe, nowMs, scenario = title)
    companion object { const val FROZEN_NOW = 1798236720000L }   // 2026-12-25T22:12:00Z (Sat 26 Dec 08:12 AEST)
}

object AiScenarios {
    private fun v(x: Double?, type: String = "direct", unit: String = "") =
        JSONObject().put("value", x ?: JSONObject.NULL).put("type", if (x == null) "unavailable" else type).put("unit", unit)

    /** Values in the app's units: J/kg, °C, mm, km/h, m, °C/km. */
    private data class M(val cape: Double?, val cin: Double?, val t: Double?, val td: Double?, val pw: Double?, val deepKmh: Double?, val lowKmh: Double?, val fz: Double?, val lapse: Double?)

    private fun model(id: String, label: String, run: String, valid: String, point: String, lat: Double, lon: Double, elev: Int, m: M) = JSONObject()
        .put("model", id).put("label", label).put("source_kind", "deterministic").put("run_init_utc", run).put("point", point)
        .put("grid", JSONObject().put("latitude", lat).put("longitude", lon).put("elevation_m", elev))
        .put("aligned", JSONObject().put("valid_time_aest", valid)
            .put("cape", v(m.cape, unit = "J/kg")).put("cin", v(m.cin, unit = "J/kg")).put("temperature", v(m.t, unit = "°C"))
            .put("dew_point", v(m.td, unit = "°C")).put("precipitable_water", v(m.pw, unit = "mm"))
            .put("bulk_shear_0_6km", v(m.deepKmh, "calculated", "km/h")).put("low_level_shear", v(m.lowKmh, "approximation", "km/h"))
            .put("freezing_level_agl", v(m.fz, "calculated", "m")).put("lapse_rate_700_500", v(m.lapse, "calculated", "°C/km")))

    private fun severe(checked: String, models: List<JSONObject>, geography: List<Triple<String, Double, Double>>, warnings: JSONArray = JSONArray(),
                       warningText: String = "No active BOM warning matched this area in the feed.", period: String = "Sun evening (6 pm–midnight)") = JSONObject()
        .put("checked_utc", checked)
        .put("official_warnings", JSONObject().put("checked_utc", checked).put("feed_ok", true).put("local_warnings", warnings).put("text", warningText))
        .put("timing", JSONObject().put("most_important_period", JSONObject().put("label", period)))
        .put("geography", JSONArray(geography.map { (n, la, lo) -> JSONObject().put("id", n.lowercase().substringBefore(' ')).put("name", n).put("latitude", la).put("longitude", lo) }))
        .put("evidence", JSONArray(models))

    private fun obs(station: String, timeUtc: String, age: Int, t: Double, td: Double, wind: Double, dir: String, lat: Double? = null, lon: Double? = null) = JSONObject()
        .put("observation_age_minutes", age).put("station_label", station)
        .also { o -> if (lat != null && lon != null) o.put("station_location", JSONObject().put("latitude", lat).put("longitude", lon)) }
        .put("latest", JSONObject().put("station_name", station).put("time_utc", timeUtc).put("temperature_c", t).put("dew_point_c", td).put("wind_kmh", wind).put("wind_direction", dir))

    private const val RUN = "2026-12-25T12:00:00.000Z"
    private val MOOLOOLAH = Triple("Mooloolah Valley", -26.76551, 152.95871)
    private val CABOOLTURE = Triple("Caboolture", -27.08465, 152.9511)
    private val ECMWF_FF98 = M(960.0, null, 24.4, 22.9, 43.3, 37.8, 6.0, 4953.0, 5.87)
    private val GFS_FF98 = M(970.0, 10.0, 25.7, 23.2, 36.7, 42.9, 3.4, 4869.0, 6.29)
    private val ICON_FF98 = M(360.0, null, 24.5, 22.5, null, 39.5, 10.7, 4986.0, 5.66)
    private val UKMO_FF98 = M(1060.0, -42.0, 25.5, 22.2, null, 50.2, 20.5, 5052.0, 5.14)
    private val FF98_OBS = obs("Sunshine Coast Airport", "2026-12-25T22:00:00Z", 12, 25.6, 19.9, 9.0, "NW")

    private fun ecmwf(m: M, valid: String = "2026-12-27T20:00", point: String = "Mooloolah Valley") = model("ecmwf_ifs025", "ECMWF IFS 0.25°", RUN, valid, point, -26.75, 153.0, 44, m)
    private fun gfs(m: M, valid: String = "2026-12-27T18:00", point: String = "Caboolture") = model("ncep_gfs_seamless", "NOAA GFS", RUN, valid, point, -27.120071, 152.92969, 21, m)

    /** The exact data behind W12 (ECMWF at Mooloolah Valley 20:00, GFS at Caboolture 18:00), frozen. */
    val FF98_REPLAY = AiScenario("ff98-replay", "Frozen replay of snapshot ff98c4b6 (26 Dec 2026 data)", "mooloolah", "Mooloolah Valley", FF98_OBS,
        severe("2026-12-25T22:12:00Z", listOf(ecmwf(ECMWF_FF98), gfs(GFS_FF98)), listOf(MOOLOOLAH, CABOOLTURE)))

    /** The same runs with all four models, as the live feed carried them: alignment picks ICON (same time and point). */
    val FF98_ALL_MODELS = AiScenario("ff98-all", "Frozen ff98c4b6 data, all four models (alignment)", "mooloolah", "Mooloolah Valley", FF98_OBS,
        severe("2026-12-25T22:12:00Z", listOf(ecmwf(ECMWF_FF98), gfs(GFS_FF98),
            model("dwd_icon_global", "DWD ICON Global", RUN, "2026-12-27T20:00", "Mooloolah Valley", -26.786436, 153.01001, 44, ICON_FF98),
            model("ukmo_global_deterministic_10km", "UK Met Office Global 10 km", RUN, "2026-12-27T18:00", "Caboolture", -27.09375, 153.0, 21, UKMO_FF98)),
            listOf(MOOLOOLAH, CABOOLTURE)))

    private val TEST_PLACE = Triple("Test Valley", -27.0, 152.9)
    private fun hypothetical(key: String, title: String, a: M, b: M, observation: JSONObject, validB: String = "2026-12-27T20:00", pointB: String = "Test Valley",
                             warnings: JSONArray = JSONArray(), text: String = "No active BOM warning matched this area in the feed.") =
        AiScenario(key, title, "test", "Test Valley", observation,
            severe("2026-12-25T22:12:00Z", listOf(ecmwf(a, point = "Test Valley"), gfs(b, valid = validB, point = pointB)),
                listOf(TEST_PLACE, Triple("Test Ridge", -27.2, 152.9)), warnings, text))

    val STRONG_DEEP_WEAK_LOW = hypothetical("deep-strong-low-weak", "Hypothetical: strong deep-layer shear, weak low-level shear",
        M(1500.0, -20.0, 30.0, 21.0, 38.0, 100.0, 7.0, 4400.0, 6.8), M(1300.0, -35.0, 29.5, 20.5, 36.0, 93.0, 6.0, 4450.0, 7.0),
        obs("Test Station", "2026-12-25T22:00:00Z", 12, 29.8, 19.5, 15.0, "N"))

    val WEAK_DEEP_STRONG_LOW = hypothetical("deep-weak-low-strong", "Hypothetical: weak deep-layer shear, strong low-level shear",
        M(800.0, -10.0, 27.0, 23.5, 55.0, 26.0, 46.0, 4900.0, 5.6), M(650.0, -15.0, 26.5, 23.0, 52.0, 30.0, 42.0, 4850.0, 5.8),
        obs("Test Station", "2026-12-25T22:00:00Z", 12, 26.8, 23.1, 30.0, "SE"))

    val HIGH_CAPE_STRONG_CAP = hypothetical("cape-high-cap-strong", "Hypothetical: high CAPE, strong cap, drier observation",
        M(3200.0, -180.0, 33.0, 22.0, 34.0, 70.0, 18.0, 4100.0, 7.6), M(2900.0, -150.0, 32.5, 21.5, 32.0, 65.0, 15.0, 4150.0, 7.4),
        obs("Test Station", "2026-12-25T22:00:00Z", 12, 31.5, 14.0, 12.0, "NW"))

    val STABLE_WARNING = hypothetical("stable-warning", "Hypothetical: stable profile, official warning in force, models not aligned",
        M(0.0, null, 19.0, 9.0, 18.0, 30.0, 10.0, 3600.0, 5.0), M(20.0, null, 19.5, 9.5, 20.0, 25.0, 8.0, 3700.0, 5.2),
        obs("Test Station", "2026-12-25T22:00:00Z", 12, 18.4, 8.2, 45.0, "SW"), validB = "2026-12-27T15:00", pointB = "Test Ridge",
        warnings = JSONArray().put(JSONObject().put("title", "Severe Weather Warning (TEST)")), text = "TEST: Severe Weather Warning for damaging winds.")

    /** The exact data behind the 26 Dec 09:18 Toowoomba run (ce6d2405): GFS at Toowoomba 02:00, ECMWF at Ipswich 00:00. */
    val TOOWOOMBA_CE6D = AiScenario("toowoomba-ce6d", "Frozen replay of snapshot ce6d2405 (Toowoomba, 26 Dec 2026 data)", "toowoomba", "Toowoomba",
        obs("Toowoomba", "2026-12-25T23:00:00Z", 19, 22.5, 14.6, 9.0, "N", -27.54, 151.91),
        severe("2026-12-25T23:18:00Z", listOf(
            gfs(M(780.0, 65.0, 20.8, 20.0, 32.1, 43.4, 12.6, 4072.0, 5.77), valid = "2026-12-28T02:00", point = "Toowoomba").put("grid", JSONObject().put("latitude", -27.589).put("longitude", 151.992).put("elevation_m", 598)),
            ecmwf(M(1040.0, null, 21.8, 21.8, 31.9, 43.9, 13.6, 4795.0, 5.86), valid = "2026-12-28T00:00", point = "Ipswich").put("grid", JSONObject().put("latitude", -27.5).put("longitude", 152.75).put("elevation_m", 39))),
            listOf(Triple("Toowoomba", -27.5598, 151.9507), Triple("Ipswich", -27.6144, 152.7608)), period = "Mon overnight (midnight–6 am)"),
        frozenNow = 1798240680000L)   // 2026-12-25T23:18:00Z

    /** Two models at the place, valid 3 h apart: local, not aligned in time. */
    val LOCAL_DIFFERENT_TIMES = hypothetical("local-times", "Hypothetical: two local models, valid times 3 h apart",
        M(1200.0, -30.0, 29.0, 20.0, 40.0, 60.0, 15.0, 4500.0, 6.6), M(900.0, -60.0, 28.0, 19.0, 37.0, 55.0, 12.0, 4600.0, 6.4),
        obs("Test Station", "2026-12-25T22:00:00Z", 12, 28.0, 18.5, 12.0, "NE", -27.01, 152.9), validB = "2026-12-27T17:00")

    /** Observation 1 h before the local valid time at the same place: a direct comparison is appropriate. */
    val OBS_MATCHED = AiScenario("obs-matched", "Hypothetical: observation 1 h before the forecast valid time", "test", "Test Valley",
        obs("Test Station", "2026-12-25T23:00:00Z", 10, 27.0, 16.0, 15.0, "NW", -27.01, 152.9),
        severe("2026-12-25T23:10:00Z", listOf(ecmwf(M(1400.0, -40.0, 28.0, 20.5, 36.0, 65.0, 14.0, 4400.0, 6.9), valid = "2026-12-26T10:00", point = "Test Valley"),
            gfs(M(1250.0, -50.0, 28.5, 20.0, 35.0, 60.0, 12.0, 4450.0, 6.8), valid = "2026-12-26T10:00", point = "Test Valley")),
            listOf(TEST_PLACE, Triple("Test Ridge", -27.2, 152.9)), period = "Sat morning (6 am–midday)"),
        frozenNow = 1798240200000L)   // 2026-12-25T23:10:00Z

    /** The exact data behind the 26 Dec 10:09 Toowoomba run (7368f5ab): no model's evidence point was Toowoomba (regional only). */
    val TOOWOOMBA_7368 = AiScenario("toowoomba-7368", "Frozen replay of snapshot 7368f5ab (Toowoomba, regional only, 26 Dec 2026 data)", "toowoomba", "Toowoomba",
        obs("Toowoomba", "2026-12-26T00:00:00Z", 9, 23.3, 10.0, 17.0, "N", -27.54, 151.91),
        severe("2026-12-26T00:09:00Z", listOf(
            gfs(M(1160.0, 12.0, 28.5, 22.0, 40.4, 38.9, 7.7, 4580.0, 6.22), valid = "2026-12-28T09:00", point = "Gatton").put("grid", JSONObject().put("latitude", -27.589).put("longitude", 152.227).put("elevation_m", 110)),
            model("ukmo_global_deterministic_10km", "UK Met Office Global 10 km", RUN, "2026-12-28T06:00", "Ipswich", -27.656, 152.719, 39, M(670.0, 0.0, 23.5, 21.6, null, 37.2, 13.9, 4765.0, 5.25)),
            ecmwf(M(1160.0, null, 28.1, 23.2, 41.4, 48.4, 8.8, 4766.0, 5.65), valid = "2026-12-28T09:00", point = "Ipswich").put("grid", JSONObject().put("latitude", -27.5).put("longitude", 152.75).put("elevation_m", 39)),
            model("dwd_icon_global", "DWD ICON Global", "2026-12-25T18:00:00.000Z", "2026-12-28T09:00", "Ipswich", -27.55, 152.76, 39, M(900.0, null, 28.7, 23.4, null, 38.6, 7.9, 4631.0, 5.77))),
            listOf(Triple("Toowoomba", -27.56056, 151.95386), Triple("Gatton", -27.55873, 152.27618), Triple("Ipswich", -27.62343, 152.76067)), period = "Mon morning (6 am–midday)"),
        frozenNow = 1798243740000L)   // 2026-12-26T00:09:00Z

    /** Aligned local investigation: every model at Toowoomba at one common hour (Worker PR #61 output, captured before deployment). */
    val TOOWOOMBA_ALIGNED_PR61 = AiScenario("toowoomba-aligned", "Frozen aligned local evidence for Toowoomba (Worker PR #61, pre-deployment capture 26 Dec)", "toowoomba", "Toowoomba",
        obs("Toowoomba", "2026-12-26T00:00:00Z", 26, 23.3, 10.0, 17.0, "N", -27.54, 151.91),
        JSONObject(AiScenarioData.TOOWOOMBA_LOCAL_EVIDENCE_PR61), frozenNow = 1798244760000L)   // 2026-12-26T00:26:00Z

    /** The exact data behind the 27 Dec 09:35 Toowoomba run (336a3fd0): GFS local, ECMWF/ICON/UKMO at Gatton. */
    val TOOWOOMBA_336 = AiScenario("toowoomba-336", "Frozen replay of snapshot 336a3fd0 (Toowoomba, 27 Dec 2026 data)", "toowoomba", "Toowoomba",
        obs("Toowoomba", "2026-12-26T23:30:00Z", 6, 24.2, 19.1, 15.0, "ENE", -27.54, 151.91),
        severe("2026-12-26T23:35:00Z", listOf(
            model("ncep_gfs_seamless", "NOAA GFS", "2026-12-26T12:00:00.000Z", "2026-12-28T19:00", "Toowoomba", -27.589, 151.992, 598, M(1280.0, 30.0, 24.3, 20.1, 44.8, 49.9, 3.4, 4102.0, 5.88)),
            model("ecmwf_ifs025", "ECMWF IFS 0.25°", "2026-12-26T12:00:00.000Z", "2026-12-28T19:00", "Gatton", -27.5, 152.25, 110, M(1950.0, null, 27.6, 23.4, 46.8, 39.6, 14.1, 4597.0, 6.24)),
            model("dwd_icon_global", "DWD ICON Global", "2026-12-26T18:00:00.000Z", "2026-12-28T18:00", "Gatton", -27.61, 152.281, 110, M(1300.0, null, 30.6, 22.5, null, 40.6, 6.0, 4540.0, 5.95)),
            model("ukmo_global_deterministic_10km", "UK Met Office Global 10 km", "2026-12-26T12:00:00.000Z", "2026-12-28T19:00", "Gatton", -27.563, 152.297, 110, M(2700.0, -52.0, 29.4, 22.9, null, 49.1, 16.4, 4572.0, 6.14))),
            listOf(Triple("Toowoomba", -27.56056, 151.95386), Triple("Gatton", -27.55873, 152.27618), Triple("Ipswich", -27.62343, 152.76067)), period = "Mon evening (6 pm–midnight)"),
        frozenNow = 1798328100000L)   // 2026-12-26T23:35:00Z

    val ALL = listOf(FF98_REPLAY, TOOWOOMBA_CE6D, TOOWOOMBA_7368, TOOWOOMBA_336, TOOWOOMBA_ALIGNED_PR61, FF98_ALL_MODELS, LOCAL_DIFFERENT_TIMES, OBS_MATCHED, STRONG_DEEP_WEAK_LOW, WEAK_DEEP_STRONG_LOW, HIGH_CAPE_STRONG_CAP, STABLE_WARNING)
}
