// Case study: Toowoomba thunderstorms, Monday 16 November 2026.
// A reviewed record kept in the repository (changes are auditable in git). Evidence is labelled by
// provenance: measured (BOM stations), third-party station (WeatherMation screenshot), eyewitness
// (the app owner), official warning (BOM), or replay (the engine re-run on the archived model runs).
const added='2026-11-16T08:30:00.000Z';
const R=(id,o)=>({id:'2026-11-16-'+id,area:'toowoomba',day_aest:'2026-11-16',added_utc:added,...o});
export default {
 id:'2026-11-16-toowoomba',
 title:'Toowoomba thunderstorms, 16 November 2026',
 label:'Local reported event: eyewitness reports and BOM measurements, kept separate',
 // Eyewitness and third-party reports. Times are not given precisely, so none is scored as exact.
 reports:[
  R('first-storm-thunder',{kind:'thunder',time_utc:null,time_precision:'unknown',source:'app owner (eyewitness)',verification:'eyewitness',confidence:'high',
   description:'First storm: frequent thunder and substantial thunderstorm-cloud development. Strongest activity appeared to pass south of the observation location.'}),
  R('first-storm-hail',{kind:'hail',size_mm:40,time_utc:null,time_precision:'unknown',source:'app owner (eyewitness)',verification:'eyewitness',confidence:'moderate',
   description:'Hail estimated at golf-ball size, about 40–45 mm, for several minutes but relatively sparse. Size estimated by eye, not measured.',details:{size_range_mm:[40,45]}}),
  R('second-storm-rain',{kind:'heavy_rain_report',time_utc:null,time_precision:'unknown',source:'app owner (eyewitness)',verification:'eyewitness',confidence:'high',
   description:'Second storm: very heavy rainfall with strong surface runoff down a driveway; no water entered the house. Intensity inferred from runoff, not measured.'}),
  R('second-storm-small-hail',{kind:'small_hail',size_mm:null,time_utc:null,time_precision:'unknown',source:'app owner (eyewitness)',verification:'eyewitness',confidence:'moderate',
   description:'Further smaller hail during the second storm; size not estimated.'}),
  R('second-storm-movement',{kind:'storm_movement',time_utc:null,time_precision:'unknown',source:'app owner (eyewitness)',verification:'eyewitness',confidence:'low',
   description:'Apparent east-to-north-east movement; not radar-verified. Rain then stopped and thunder became distant.'}),
  R('weathermation-usq',{kind:'station_reading',time_utc:'2026-11-16T06:16:24.000Z',time_precision:'exact',source:'WeatherMation USQ Toowoomba station (screenshot supplied by the app owner)',
   verification:'third_party_station',confidence:'moderate',
   description:'Rain since 9 am 10.6 mm, air temperature 17.9 °C, humidity 81.8 %, pressure 933.9 hPa at 16:16:24 AEST. A screenshot, not a validated archive; its soil temperature of −20 °C is implausible, so the sensor set needs checking.',
   details:{rain_since_9am_mm:10.6,temperature_c:17.9,relative_humidity_percent:81.8,station_pressure_hpa:933.9,soil_temperature_c:-20,
    note:'933.9 hPa is consistent with station-level pressure at about 690 m, not mean-sea-level pressure.'}})
 ],
 // The forecast as archived before the event (D1 severe_assessments, issued 2026-11-15T19:30:32Z = 05:30 AEST).
 archived_forecast:{lead:'d0',issued_utc:'2026-11-15T19:30:32.278Z',valid:'2026-11-16 05:30–24:00 AEST',
  levels:{development:2,organised:2,hail:0,wind:2,rain:1},confidence:'Moderate',peak_block_aest:'2026-11-16T06:00',
  runs:{ecmwf_ifs025:'2026-11-15T06:00Z',ncep_gfs_seamless:'2026-11-15T12:00Z',dwd_icon_global:'2026-11-15T12:00Z'},
  next_day_record:'No next-day (d1) record exists for 16 Nov: the archive started on 15 Nov after that slot had passed.'},
 // Engine replay on the same three runs (Open-Meteo single-runs API, tools/case-16nov.mjs). It reproduces the
 // archived daily classes exactly, so the per-block classes below are what the archived forecast contained.
 replay:{reproduces_archive:true,daily:{development:2,organised:2,hail:0,wind:2,rain:1},
  blocks:{'00:00–06:00':{development:0,organised:0,hail:0,wind:0,rain:0},'06:00–12:00':{development:2,organised:2,hail:0,wind:2,rain:1},
   '12:00–18:00':{development:2,organised:2,hail:0,wind:2,rain:1},'18:00–24:00':{development:1,organised:1,hail:0,wind:1,rain:1}},
  afternoon_per_model:{ECMWF:{hail:0,rain:2,lapse_c_per_km:[5.41,6.18],freezing_level_agl_m:[3368,4103],cape_jkg:[520,1830],shear_kmh:[72,104],pw_mm:[28.3,43.2]},
   GFS:{hail:1,rain:1,lapse_c_per_km:[5.08,6.91],freezing_level_agl_m:[3112,4281],cape_jkg:[10,1420],shear_kmh:[48,124],pw_mm:[27.9,45.2]},
   ICON:{hail:0,rain:null,lapse_c_per_km:[5.31,6.07],freezing_level_agl_m:[3379,4141],cape_jkg:[270,1960],shear_kmh:[64,108],pw_mm:null}},
  model_rain_toowoomba_09_18_mm:{ECMWF:10.3,GFS:1.9,ICON:15.8}},
 // Measured by BOM automatic weather stations (feed issued 18:21 AEST 16 Nov; fixtures in test/fixtures/cases).
 measured:{source:'BOM automatic weather stations, rolling feed issued 18:21 AEST 16 Nov 2026 (readings to 18:00)',
  facts:[
   'Wellcamp Airport: gust 91 km/h at 15:52 AEST (BOM severe-wind threshold is 90 km/h), with a 5 °C fall and rain onset.',
   'Toowoomba: wind change and 2.8 °C fall at 14:46 AEST; main storm from 16:03 with gusts to 72 km/h and 10.8 mm between 16:00 and 16:10.',
   'Toowoomba: 11.0 mm since 9 am by 16:15 (WeatherMation USQ: 10.6 mm at 16:16, consistent).',
   'Gatton 14.8 mm in an hour (15:00–16:00); no station reached the 30 mm-in-an-hour heavy-rain proxy.',
   'No BOM station measures hail.'],
  first_measured_severe:{time_utc:'2026-11-16T05:52:00.000Z',what:'Wellcamp Airport gust 91 km/h',precision:'measured'}},
 warnings:{first_local:'BOM Severe Thunderstorm Warning naming Toowoomba issued 13:10 AEST (logged 13:30); further updates through 16:52.',
  note:'Warnings are evidence that BOM judged severe storms likely; they are not proof of severe weather at any point.'},
 assessment:[
  {hazard:'development',forecast:'Elevated potential',observed:'Thunderstorms: eyewitness (frequent thunder, hail) and station convective signatures (Wellcamp 15:56, Toowoomba 16:05)',result:'hit'},
  {hazard:'organised',forecast:'Elevated potential',observed:'Severe: measured 91 km/h gust at Wellcamp; eyewitness 40–45 mm hail',result:'hit'},
  {hazard:'wind',forecast:'Elevated potential',observed:'Measured 91 km/h at Wellcamp Airport (Toowoomba station 72 km/h)',result:'hit (measured)'},
  {hazard:'hail',forecast:'Limited evidence (0 of 3)',observed:'Eyewitness 40–45 mm hail (not measured)',result:'miss (eyewitness-based)'},
  {hazard:'rain',forecast:'Some supportive ingredients (1 of 3)',observed:'No station reached 30 mm in an hour; very intense short burst (10.8 mm in 10 minutes) and eyewitness runoff',result:'consistent with the measured criterion; short bursts are not captured by it'},
  {hazard:'timing',forecast:'Peak 06:00–12:00 AEST',observed:'First measured severe gust 15:52 AEST; first local warning 13:10 AEST',result:'late by 3.9 h after the forecast peak period (measured event)'}],
 findings:[
  {title:'Peak period chosen by a tie, not by the forecast',evidence:'The replay shows the 06–12 and 12–18 blocks both at Elevated potential for development, organised and wind. The archive keeps the earliest of equal blocks, so it named the morning.',
   status:'Confirmed for this case (replay). Fixed going forward: Phase 7 stores every block’s classes, so ties are visible and the report names all equal blocks.'},
  {title:'Hail environment held at 0 by the lapse-rate gate',evidence:'All three models had a favourable freezing level (3.1–4.3 km above ground) but 700–500 hPa lapse rates of 5.1–6.9 °C/km. The rule takes the hail-growth class from the lapse rate when it exists; a low freezing level can only lower it. Only GFS crossed 6.5 °C/km (hail 1), so the consensus was 0.',
   status:'A candidate rule (better of lapse-rate and freezing-level classes) is evaluated on archived cases in the Accuracy report; it is not adopted from one case.'},
  {title:'Heavy-rain class rested on two models',evidence:'ICON supplies no precipitable water, so its rain class is unavailable; the consensus of ECMWF (2) and GFS (1) is 1.',
   status:'Reported as reduced model coverage for the rain class.'},
  {title:'Measured rain was a short, intense burst',evidence:'Toowoomba recorded 10.8 mm in 10 minutes but 11.0 mm in the hour; the one-hour proxy (30 mm) was not met. Model point rain 09–18 AEST: ECMWF 10.3, GFS 1.9, ICON 15.8 mm vs 11.0 mm observed (provisional: the rainfall day closes 09:00 17 Nov).',
   status:'Short-duration intensity needs sub-hourly criteria before it can be verified; recorded, not scored.'}],
 not_scored:['The storm-environment map (Phase 6) was first built after these storms, so it is not scored against them.',
  'Eyewitness times are approximate, so they are not used for timing scores.',
  'One case cannot establish skill; it contributes to the archive with its provenance.']
};
