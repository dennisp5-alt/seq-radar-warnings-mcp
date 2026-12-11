// Reviewed evidence record, approved by the app owner on 11 Dec 2026 (Stage 4 addendum) and seeded once by migration
// 15. Toowoomba, 10 Dec 2026: substantial convective cloud without a locally reported thunderstorm (third December
// benchmark: suspected inhibition or unsuccessful deep convection; the cause is NOT confirmed here).
//
// Provenance is kept separate and is never merged:
//   eyewitness            - the app owner, at one location (what was seen; no instruments)
//   interpretation        - a meteorological reading of what was seen (not a measurement, not confirmed)
//   third_party_station   - USQ station readings supplied by the owner (provisional; USQ wind excluded as questionable)
//   measured_bom          - BOM automatic weather stations, from the app's own BOM record
//   model_guidance        - what the owner saw the models show during the day (context only; the archived forecasts
//                           themselves are the record and are never changed)
// Nothing here is evidence that a thunderstorm did or did not occur outside the station coverage.
const added='2026-12-11T00:23:00.000Z'; // approved 11 Dec 2026, 10:23 AEST
const DAY='2026-12-10';
const R=(id,o)=>({id:DAY+'-'+id,area:'toowoomba',day_aest:DAY,added_utc:added,...o});
const EYE='app owner (eyewitness)';
const USQ='USQ Toowoomba station (reading supplied by the app owner)';
export default {
 id:'2026-12-10-toowoomba',status:'approved',
 title:'Toowoomba, 10 Dec 2026: towering cumulus without a local thunderstorm',
 reports:[
  // ---- Eyewitness ----
  R('sky-morning',{kind:'sky_observation',time_utc:'2026-12-10T01:00:00.000Z',time_precision:'morning to early afternoon',source:EYE,verification:'eyewitness',confidence:'high',
   description:'Mostly clear morning and early afternoon.'}),
  R('towers',{kind:'cloud_observation',time_utc:'2026-12-10T05:00:00.000Z',time_precision:'afternoon',source:EYE,verification:'eyewitness',confidence:'high',
   description:'Substantial cumulus during the afternoon, with towering cumulus to the north, south and east. Several towers grew vertically, then flattened, spread sideways or dissipated; ragged edges and towers losing definition were photographed.',
   details:{directions:['north','south','east']}}),
  R('no-storm',{kind:'no_thunderstorm',time_utc:null,time_precision:'afternoon and evening',source:EYE,verification:'eyewitness',confidence:'high',
   description:'No thunderstorm at the observer\'s location during the afternoon or evening. Says nothing about storms away from that location.',details:{scope:'one location'}}),
  // ---- Interpretation (not confirmed) ----
  R('east-cb',{kind:'cloud_feature',time_utc:'2026-12-10T07:00:00.000Z',time_precision:'late afternoon',source:'interpretation of the app owner\'s photos',verification:'interpretation',confidence:'low',
   description:'Some eastern clouds showed possible cumulonimbus or anvil-like structures. Not confirmed; local thunderstorm initiation not confirmed.'}),
  R('hypothesis',{kind:'interpretation',time_utc:null,time_precision:'whole day',source:'working hypothesis (app owner)',verification:'interpretation',confidence:'low',
   description:'Working hypothesis: convective inhibition or an elevated stable layer prevented sustained initiation. Alternatives: dry-air entrainment, insufficient lift, stable mid-level layers, weakening heating, unfavourable moisture distribution. NOT confirmed; to be tested against model profiles.',
   details:{confirmed:false}}),
  // ---- USQ (provisional; wind excluded) ----
  R('usq',{kind:'station_reading',time_utc:'2026-12-10T07:56:00.000Z',time_precision:'exact readings 13:54, 15:55 and 17:56 AEST',source:USQ,verification:'third_party_station',confidence:'low',
   description:'13:54 28.8 °C, 60 % RH, dew point 20.3 °C, 934.9 hPa station pressure; 15:55 29.6 °C, 53.2 %, 19.0 °C, 934.3 hPa; 17:56 28.1 °C, 57.7 %, 19.0 °C, 935.0 hPa; rain 0 mm throughout. Dew points calculated by the owner. Provisional; USQ wind excluded.',
   details:{readings:{'13:54':{t:28.8,rh:60,td:20.3,p_station:934.9,rain:0},'15:55':{t:29.6,rh:53.2,td:19.0,p_station:934.3,rain:0},'17:56':{t:28.1,rh:57.7,td:19.0,p_station:935.0,rain:0}},provisional:true,wind_excluded:'questionable USQ wind readings'}}),
  // ---- BOM measured (from the app's own BOM record) ----
  R('bom-toowoomba',{kind:'station_reading',time_utc:'2026-12-10T13:00:00.000Z',time_precision:'exact (hourly readings 12:00–23:00 AEST)',source:'BOM Toowoomba automatic weather station 95551',verification:'measured_bom',confidence:'high',
   description:'No rain all day (0 mm since 9 am at 23:00). Max 30.0 °C at 17:00; dew point 16.8–19.7 °C through the afternoon. Mean sea-level pressure 1009.6 hPa at 16:00–17:00 rising to 1012.1 hPa by 21:00.',
   details:{rain_mm:0,t_c:{'12:00':27.6,'14:00':29.1,'15:00':29.6,'16:00':28.9,'17:00':30.0,'18:00':28.8},td_c:{'12:00':19.7,'15:00':19.3,'17:00':16.8,'19:00':17.6},mslp_hpa:{'17:00':1009.6,'21:00':1012.1},station:'toowoomba',wmo:'95551'}}),
  R('bom-area',{kind:'station_reading',time_utc:'2026-12-10T13:00:00.000Z',time_precision:'exact (to 23:00 AEST)',source:'BOM area stations (Wellcamp, Oakey, Gatton, Dalby, Warwick, Applethorpe, Amberley)',verification:'measured_bom',confidence:'high',
   description:'No rain at any area station except 0.4 mm at Wellcamp between 16:00 and 16:30 with no temperature fall or gust (a light shower, not a storm signature). From 17:00 a moist change: Oakey dew point 18.3 → 24.1 °C (17:00–19:00) and Gatton 35.5 → 28.7 °C (16:00–19:00), with light winds; no storm gust or sudden temperature fall recorded.',
   details:{wellcamp_rain_mm:0.4,wellcamp_window_aest:['16:00','16:30'],oakey_td:{'17:00':18.3,'18:00':22.8,'19:00':24.1},gatton_t:{'16:00':35.5,'19:00':28.7},storm_signature:false}}),
  // ---- Model guidance as seen during the day (context only) ----
  R('guidance',{kind:'model_guidance',time_utc:'2026-12-10T07:57:00.000Z',time_precision:'during the day, last check about 17:57 AEST',source:'app owner\'s account of model output shown in the app',verification:'model_guidance',confidence:'moderate',
   description:'Operational next-day rating: development 3 (same-day morning rating 2). ECMWF first showed late-afternoon rain and cooling, later removed; ICON later showed evening rain, cooling and stronger gusts; by about 17:57 all four models showed no further evening rain; instability remained in several models; UKMO showed an evening CAPE of about 8,800 J/kg. The archived forecasts are the record; this note is context only.',
   details:{ukmo_cape_reported_jkg:8800,production:{d1:3,d0:2}}})
 ],
 truth_note:'Verification area: no storm signature, thunder report or rain above 0.4 mm at any area station; a possible cumulonimbus to the east is unconfirmed. Development is treated as not observed in the area (provisional until outcome v2 finalises), not as certain absence everywhere.',
 excluded:['USQ wind readings (questionable)']
};
