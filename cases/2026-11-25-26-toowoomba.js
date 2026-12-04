// Reviewed evidence record, approved by the app owner on 5 Dec 2026 and seeded once by migration 8.
// Prepared in Stage 3B from the owner's account and the archived station and warning records.
//
// Provenance is kept separate: eyewitness (the owner, at one location), third-party (unconfirmed reports),
// instrument (BOM stations, from the archive), and unknown. Nothing here is treated as a measurement unless
// it came from an instrument.
const added='2026-12-04T23:30:00.000Z'; // approved 5 Dec 2026, 09:30 AEST
const R=(id,o)=>({id:'2026-11-26-'+id,area:'toowoomba',day_aest:'2026-11-26',added_utc:added,...o});
export default {
 id:'2026-11-25-26-toowoomba',status:'approved',
 title:'Toowoomba overnight 25–26 November 2026: light rain, no thunderstorm seen at one location',
 reports:[
  R('no-thunder-seen',{kind:'no_thunder_observed',time_utc:null,time_precision:'overnight 25–26 Nov',source:'app owner (eyewitness)',verification:'eyewitness',confidence:'moderate',
   description:'No thunderstorm noticed overnight at the owner\'s location. This covers one place only: it does not show that no thunderstorm occurred anywhere in the Toowoomba verification area.'}),
  R('overnight-spits',{kind:'light_rain_report',time_utc:null,time_precision:'overnight',source:'app owner (eyewitness)',verification:'eyewitness',confidence:'moderate',
   description:'A few spits of rain overnight. Amount not measured.'}),
  R('morning-shower',{kind:'rain_report',time_utc:null,time_precision:'morning of 26 Nov (time not recorded)',source:'app owner (eyewitness)',verification:'eyewitness',confidence:'low',
   description:'Rain the following morning; it looked like a shower. Amount and duration not measured.'}),
  // Instrument measurement, kept as its own record so it is never merged with the unconfirmed reports.
  R('toowoomba-station-rain',{kind:'station_reading',size_mm:null,time_utc:'2026-11-25T19:30:00.000Z',time_precision:'window 02:00–05:30 AEST (archived half-hourly readings)',
   source:'BOM Toowoomba automatic weather station 95551 (verification archive, obs_records)',verification:'measured_bom',confidence:'high',
   description:'Measured 2.6 mm at the Toowoomba station between about 02:00 and 05:30 AEST on 26 Nov (rain since 9 am 0.2 → 1.6 → 2.4 → 2.6 mm). No rain recorded after 09:00 to at least 15:00 AEST. Wellcamp and Oakey recorded none.',
   details:{rain_mm:2.6,station:'toowoomba',wmo:'95551',window_aest:['2026-11-26T02:00','2026-11-26T05:30'],nearby_zero:['wellcamp','oakey']}}),
  R('third-party-5mm',{kind:'rain_amount_report',size_mm:null,time_utc:null,time_precision:'unknown',source:'third-party reports relayed by the app owner (unconfirmed)',verification:'third_party_unconfirmed',confidence:'low',
   description:'Reports of about 5 mm in some places. Not independently confirmed; the places and the gauges are unknown. Not a verified rainfall measurement, and separate from the 2.6 mm measured at the Toowoomba station.',details:{reported_mm_approx:5,confirmed:false,not_a_measurement:true}})
 ],
 // From the production archive (read-only, 5 Dec 2026). Instrument evidence, kept apart from the reports above.
 instruments:{
  toowoomba_95551:'2.6 mm in all, between about 02:00 and 05:30 AEST on 26 Nov (rain since 9 am 0.2 → 1.6 → 2.4 → 2.6 mm at 02, 03, 04 and 05 AEST). No rain after 09:00 to at least 15:00 AEST. Highest gust 46 km/h.',
  wellcamp_and_oakey:'No rain recorded in the same period.',
  hazard_outcomes:'25 and 26 Nov: no gust ≥ 90 km/h, no ≥ 30 mm in an hour, thunderstorm occurrence unknown (no station signature, no report).',
  warnings:'No BOM thunderstorm warning screened to Toowoomba on 25 or 26 Nov (48 of 48 half-hourly checks each day).',
  radar:'Radar frames are not archived, so radar evidence cannot be checked after the event.'
 },
 consistency:'The station\'s pre-dawn 2.6 mm fits the owner\'s "few spits overnight" and possibly an early shower. The station recorded no rain after 09:00, so a later-morning shower at the owner\'s location, if it happened, was too local or too light to reach the station. The about 5 mm reports are not supported by the three stations and stay unconfirmed.',
 forecast_context:'Archived experimental class for 26 Nov: same day development 1 (Possible), next day 0; for 25 Nov same day development 1, rain 1. BOM storm wording: 25 Nov same day yes, 26 Nov no.'
};
