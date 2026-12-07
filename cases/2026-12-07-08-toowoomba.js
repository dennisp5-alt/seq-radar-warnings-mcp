// Reviewed evidence record, approved by the app owner on 8 Dec 2026 (09:45 AEST) and seeded once by migration 12.
// Toowoomba severe thunderstorm, evening of 7 Dec and early 8 Dec 2026.
//
// Provenance is kept separate and is never merged:
//   eyewitness            - the app owner, at one location (estimates, not measurements)
//   third_party_station   - USQ station reading supplied by the owner (provisional, not validated)
//   measured_bom          - BOM automatic weather station 95551 (from the BOM station record)
// Official warnings are not stored here: they stay in severe_events (logged from BOM as issued).
// The 82 km/h gust is below BOM's 90 km/h damaging-wind criterion and is NOT recorded as severe wind.
const added='2026-12-07T23:45:00.000Z'; // approved 8 Dec 2026, 09:45 AEST
const R=(id,o)=>({id:'2026-12-07-'+id,area:'toowoomba',day_aest:'2026-12-07',added_utc:added,...o});
export default {
 id:'2026-12-07-08-toowoomba',status:'approved',
 title:'Toowoomba severe thunderstorm, evening 7 Dec to early 8 Dec 2026',
 reports:[
  // Eyewitness: hail size estimated by eye; the time was not recorded, so it is not placed in a same-day window.
  R('hail',{kind:'hail',size_mm:24,time_utc:null,time_precision:'evening of 7 Dec, time not recorded by the observer',source:'app owner (eyewitness)',
   verification:'eyewitness',confidence:'moderate',
   description:'Hail estimated at about 24–32 mm, possibly larger. Size estimated by eye, not measured. size_mm holds the lower bound of the estimate.',
   details:{size_range_mm:[24,32],possibly_larger:true,measured:false}}),
  R('wind-driven-hail',{kind:'wind_driven_hail',size_mm:null,time_utc:null,time_precision:'evening of 7 Dec, time not recorded',source:'app owner (eyewitness)',
   verification:'eyewitness',confidence:'moderate',
   description:'Hail driven almost horizontally by the wind. Wind speed not measured by the observer.'}),
  R('storm-periods',{kind:'thunder',size_mm:null,time_utc:null,time_precision:'evening of 7 Dec into the night, times not recorded',source:'app owner (eyewitness)',
   verification:'eyewitness',confidence:'high',
   description:'At least two distinct periods of thunderstorm activity, with very frequent lightning.',details:{periods_min:2,lightning:'very frequent'}}),
  // Third-party station reading: provisional, kept apart from the BOM measurement.
  R('usq-rain',{kind:'station_reading',size_mm:null,time_utc:'2026-12-07T21:13:00.000Z',time_precision:'exact (07:13 AEST 8 Dec)',
   source:'USQ Toowoomba station (reading supplied by the app owner)',verification:'third_party_station',confidence:'low',
   description:'Rain 62.2 mm by 07:13 AEST on 8 Dec, provisional final total for the 9 am day of 7 Dec. Suspected temporary communications break and questionable wind readings at the station; not validated and not used for scoring.',
   details:{rain_mm:62.2,provisional:true,suspected_comms_break:true,wind_readings_questionable:true}}),
  // BOM measurements (instrument), recorded for provenance; station scoring still uses obs_records.
  R('bom-rain',{kind:'station_reading',size_mm:null,time_utc:'2026-12-07T23:00:00.000Z',time_precision:'exact (09:00 AEST 8 Dec, 24-hour total)',
   source:'BOM Toowoomba automatic weather station 95551',verification:'measured_bom',confidence:'high',
   description:'Measured 74.8 mm in the 24 hours to 9 am on 8 Dec: 62.2 mm from 21:55 to 22:55 AEST on 7 Dec (33.0 mm in 16 minutes, 22:06–22:22), then 11.4 mm from 23:26 to 02:30.',
   details:{rain_mm:74.8,station:'toowoomba',wmo:'95551',main_burst_mm:62.2,main_burst_aest:['2026-12-07T21:55','2026-12-07T22:55'],peak_16min_mm:33.0,second_period_aest:['2026-12-07T23:26','2026-12-08T02:30']}}),
  R('bom-gust',{kind:'station_reading',size_mm:null,time_utc:'2026-12-07T12:14:00.000Z',time_precision:'exact (22:14 and 22:22 AEST)',
   source:'BOM Toowoomba automatic weather station 95551',verification:'measured_bom',confidence:'high',
   description:'Measured peak gust 82 km/h at 22:14 and again at 22:22 AEST. Below BOM\'s 90 km/h damaging-wind criterion: not severe wind.',
   details:{gust_kmh:82,station:'toowoomba',wmo:'95551',meets_bom_severe_wind_criterion:false,criterion_kmh:90}})
 ],
 instruments:{
  toowoomba_95551:'Easterly change 21:22 AEST (gusts 59–61 km/h, 27 → 23 °C). Main storm 21:55–22:55: 82 km/h at 22:14 and 22:22, 62.2 mm, pressure jump 1015.9 → 1018.0 hPa. Second period 23:26–02:30, 11.4 mm. 74.8 mm to 9 am 8 Dec.',
  oakey_94552:'82 km/h at 22:32–22:48; 42.2 mm to 9 am.',
  wellcamp_99435:'76 km/h at 22:05; 29.2 mm to 9 am.'
 },
 warnings:'BOM severe thunderstorm warnings naming Toowoomba at 20:58, 21:31, 22:29, 23:14 (7 Dec) and 00:09, 00:45 (8 Dec), logged in severe_events.',
 forecast_context:'Archived experimental classes for 7 Dec (same day and day ahead): development 2, organised 1, hail 0, wind 1, rain 1; peak block 18:00–24:00.'
};
