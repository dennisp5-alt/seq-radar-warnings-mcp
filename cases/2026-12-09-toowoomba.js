// Reviewed evidence record, approved by the app owner on 10 Dec 2026 (Stage 4 approval) and seeded once by
// migration 14. Toowoomba thunderstorm, afternoon and evening of 9 Dec 2026 (second December benchmark case).
//
// Provenance is kept separate and is never merged:
//   eyewitness            - the app owner, at one location (what was seen, heard or felt; estimates)
//   interpretation        - a meteorological interpretation of the owner's photos or video (not a measurement)
//   third_party_station   - USQ station readings supplied by the owner (provisional, not validated)
//   measured_bom          - BOM automatic weather station 95551 (checked against the app's own BOM record)
// USQ wind speed and gust readings are questionable and are NOT recorded or used for verification.
// The pea-sized hail (about 5–10 mm) is NOT severe hail (BOM: 20 mm or larger). The 48 km/h gust is NOT damaging
// wind (BOM: 90 km/h or more). Official warnings stay in severe_events (logged from BOM as issued).
const added='2026-12-10T00:48:00.000Z'; // approved 10 Dec 2026, 10:48 AEST
const DAY='2026-12-09';
const R=(id,o)=>({id:DAY+'-'+id,area:'toowoomba',day_aest:DAY,added_utc:added,...o});
const EYE='app owner (eyewitness)';
const BOM='BOM Toowoomba automatic weather station 95551';
const USQ='USQ Toowoomba station (reading supplied by the app owner)';
export const BOM_9AM_TOTAL_MM=13.8; // BOM 09:00 AEST 10 Dec observation (rain since 9 am), from the app's BOM record (fetched 10 Dec 01:30 UTC)
export default {
 id:'2026-12-09-toowoomba',status:'approved',
 title:'Toowoomba thunderstorm, afternoon and evening 9 Dec 2026',
 reports:[
  // ---- Eyewitness observations ----
  R('shower-1021',{kind:'rain_observation',time_utc:'2026-12-09T00:21:00.000Z',time_precision:'about 10:21 AEST',source:EYE,verification:'eyewitness',confidence:'high',
   description:'Brief shower with large raindrops.'}),
  R('thunder-south-1500',{kind:'thunder',time_utc:'2026-12-09T04:55:00.000Z',time_precision:'shortly before 15:00 AEST',source:EYE,verification:'eyewitness',confidence:'high',
   description:'Thunder heard to the south of Toowoomba.',details:{direction:'south'}}),
  R('wind-increase',{kind:'wind_observation',time_utc:'2026-12-09T06:50:00.000Z',time_precision:'16:50–16:54 AEST',source:EYE,verification:'eyewitness',confidence:'moderate',
   description:'Wind increasing. Speed not measured by the observer.',details:{window_aest:['16:50','16:54']}}),
  R('ear-pressure',{kind:'sensation',time_utc:'2026-12-09T06:55:00.000Z',time_precision:'about 16:55 AEST',source:EYE,verification:'eyewitness',confidence:'low',
   description:'Ear-pressure sensation. Subjective observation only; not evidence of a pressure change and not used for scoring.',details:{subjective:true,scored:false}}),
  R('wind-driven-rain',{kind:'rain_observation',time_utc:'2026-12-09T06:55:00.000Z',time_precision:'16:55 AEST (video)',source:EYE,verification:'eyewitness',confidence:'high',
   description:'Wind-driven rain, filmed.'}),
  R('hail',{kind:'hail',size_mm:5,time_utc:null,time_precision:'during the storm on 9 Dec, time not recorded by the observer',source:EYE,verification:'eyewitness',confidence:'moderate',
   description:'Pea-sized hail, about 5–10 mm, audible on the roof. Size estimated, not measured. Not severe hail (below 20 mm). size_mm holds the lower bound.',
   details:{size_range_mm:[5,10],measured:false,severe:false,criterion_mm:20}}),
  R('evening-thunder',{kind:'thunder',time_utc:null,time_precision:'evening of 9 Dec, including renewed thunder to the south after 21:00 AEST',source:EYE,verification:'eyewitness',confidence:'high',
   description:'Continuing thunder and lightning through the evening, with renewed thunder to the south after 21:00.',details:{renewed_south_after_aest:'21:00'}}),
  // ---- Meteorological interpretations of the owner's photos and video (not measurements) ----
  R('cloud-lowering',{kind:'cloud_feature',time_utc:'2026-12-09T06:45:00.000Z',time_precision:'about 16:45 AEST (photo)',source:'interpretation of the app owner\'s photo',verification:'interpretation',confidence:'moderate',
   description:'Pronounced cloud lowering to the south, photographed. Interpretation of a photo; the feature type is not confirmed.'}),
  R('outflow-boundary',{kind:'outflow_boundary',time_utc:'2026-12-09T06:48:00.000Z',time_precision:'16:48 AEST (video)',source:'interpretation of the app owner\'s video',verification:'interpretation',confidence:'low',
   description:'Possible outflow boundary, filmed. Interpretation only; the BOM wind shift and temperature fall at 17:00–17:08 are the measured evidence.'}),
  R('mammatus',{kind:'cloud_feature',time_utc:'2026-12-09T08:15:00.000Z',time_precision:'about 18:15 AEST (photo)',source:'interpretation of the app owner\'s photo',verification:'interpretation',confidence:'moderate',
   description:'Probable mammatus, photographed. Interpretation of a photo.'}),
  // ---- Third-party station (USQ): provisional; wind speed and gusts excluded as questionable ----
  R('usq-rain',{kind:'station_reading',time_utc:'2026-12-09T08:21:00.000Z',time_precision:'exact readings 17:01–18:21 AEST',source:USQ,verification:'third_party_station',confidence:'low',
   description:'Rain 9.6 mm by 17:01, 11.0 mm by 17:15, 12.0 mm by 17:33 and 12.2 mm by 18:21 AEST. Provisional, not validated, not used for scoring. USQ wind speed and gust readings are questionable and excluded.',
   details:{rain_mm:{'17:01':9.6,'17:15':11.0,'17:33':12.0,'18:21':12.2},provisional:true,wind_excluded:'questionable USQ wind speed and gust readings'}}),
  R('usq-temperature',{kind:'station_reading',time_utc:'2026-12-09T07:33:00.000Z',time_precision:'exact readings 15:17 and 17:33 AEST',source:USQ,verification:'third_party_station',confidence:'low',
   description:'Temperature fell from 27.2 °C at 15:17 to 18.5 °C at 17:33 AEST. Provisional, not validated.',details:{temperature_c:{'15:17':27.2,'17:33':18.5},provisional:true}}),
  // ---- BOM measurements (instrument), checked against the app's own BOM observation record ----
  R('bom-temperature',{kind:'station_reading',time_utc:'2026-12-09T07:08:00.000Z',time_precision:'exact (17:00 and 17:08 AEST)',source:BOM,verification:'measured_bom',confidence:'high',
   description:'Temperature fell from 24.4 °C at 17:00 to 20.3 °C at 17:08 AEST (18.1 °C by 17:17).',details:{temperature_c:{'17:00':24.4,'17:08':20.3,'17:17':18.1},station:'toowoomba',wmo:'95551'}}),
  R('bom-wind-shift',{kind:'station_reading',time_utc:'2026-12-09T07:08:00.000Z',time_precision:'exact (17:08 AEST)',source:BOM,verification:'measured_bom',confidence:'high',
   description:'Wind direction shifted from NNE before the storm to SSE at 17:08 AEST.',details:{from:'NNE',to:'SSE',station:'toowoomba',wmo:'95551'}}),
  R('bom-gust',{kind:'station_reading',time_utc:'2026-12-09T07:03:00.000Z',time_precision:'exact (17:03 and 17:08 AEST)',source:BOM,verification:'measured_bom',confidence:'high',
   description:'Measured gusts of 48 km/h at 17:03 and 17:08 AEST. Not damaging wind (BOM criterion 90 km/h) and below the 60 km/h strong convective gust category.',
   details:{gust_kmh:48,station:'toowoomba',wmo:'95551',meets_bom_severe_wind_criterion:false,criterion_kmh:90,strong_convective_60:false}}),
  R('bom-pressure',{kind:'station_reading',time_utc:'2026-12-09T07:03:00.000Z',time_precision:'exact (16:38 and 17:03 AEST)',source:BOM,verification:'measured_bom',confidence:'high',
   description:'Mean sea-level pressure rose from 1006.4 hPa at 16:38 to 1007.7 hPa at 17:03 AEST (a 1.3 hPa rise, consistent with storm outflow).',details:{mslp_hpa:{'16:38':1006.4,'17:03':1007.7},station:'toowoomba',wmo:'95551'}}),
  R('bom-rain',{kind:'station_reading',time_utc:'2026-12-09T23:00:00.000Z',time_precision:'exact (to 09:00 AEST 10 Dec)',source:BOM,verification:'measured_bom',confidence:'high',
   description:'Rain since 9 am: 2.4 mm by 17:08, 13.2 mm by 17:30, 13.6 mm by 17:40 and 13.8 mm by 21:30 AEST on 9 Dec; 13.8 mm at 08:00 on 10 Dec. Final 24-hour total to 9 am 10 Dec: 13.8 mm (retrieved separately from the 09:00 observation).',
   details:{rain_since_9am_mm:{'17:08':2.4,'17:30':13.2,'17:40':13.6,'21:30':13.8,'08:00 (10 Dec)':13.8,'09:00 (10 Dec)':13.8},final_9am_mm:BOM_9AM_TOTAL_MM,station:'toowoomba',wmo:'95551',max_10min_mm:'6.2 (17:08–17:17)'}})
 ],
 instruments:{
  toowoomba_95551:'16:38 26.2 °C, 1006.4 hPa, gusts 17 km/h. 17:00 24.4 °C, gust 33. 17:03 22.6 °C, gust 48, 1007.7 hPa. 17:08 20.3 °C, gust 48, wind NNE → SSE, 2.4 mm. 17:17 18.1 °C, 8.6 mm. 17:30 13.2 mm. 21:30 13.8 mm.'
 },
 excluded:['USQ wind speed and gust readings (questionable)','ear-pressure sensation (subjective; not scored)'],
 warnings:'Any BOM warnings for 9 Dec are logged in severe_events as issued; not stored here.'
};
