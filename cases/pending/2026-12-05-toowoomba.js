// PENDING evidence record (not seeded). BOM rainfall finalised with the 24-hour totals to 09:00 AEST 6 Dec (the
// 9 am period for 5 Dec). Awaiting approval by the app owner, then seeded once by a migration (insert-once,
// immutable), like the 16 Nov and 25–26 Nov records.
//
// Provenance is kept separate: eyewitness (the owner, Kearneys Spring), instrument (BOM stations from the
// verification archive; the USQ WeatherMation station from an owner-supplied screenshot), official warnings, and
// interpretation. Nothing here is a measurement unless it came from an instrument. No forecast record changes.
const added=null; // set when approved
const R=(id,o)=>({id:'2026-12-05-'+id,area:'toowoomba',day_aest:'2026-12-05',added_utc:added,...o});
export default {
 id:'2026-12-05-toowoomba',status:'pending_approval',
 title:'Toowoomba 5 December 2026: thunder east of Kearneys Spring, gust front at the BOM station, light rain',
 reports:[
  R('thunder-heard',{kind:'thunder',time_utc:'2026-12-05T06:52:00.000Z',time_precision:'reported 4:52 pm AEST',source:'app owner (eyewitness, Kearneys Spring)',verification:'eyewitness',confidence:'high',
   description:'Audible thunder to the east of Kearneys Spring at 4:52 pm.',details:{direction:'east',observer_location:'Kearneys Spring'}}),
  R('wind-and-drops',{kind:'wind_and_rain_onset',time_utc:'2026-12-05T07:13:00.000Z',time_precision:'approximately 5:13 pm AEST',source:'app owner (eyewitness, Kearneys Spring)',verification:'eyewitness',confidence:'moderate',
   description:'Increasing wind and scattered raindrops at about 5:13 pm. Wind speed not measured.'}),
  R('light-rain-large-drops',{kind:'rain_report',time_utc:'2026-12-05T08:03:00.000Z',time_precision:'reported 6:03 pm AEST',source:'app owner (eyewitness, Kearneys Spring)',verification:'eyewitness',confidence:'moderate',
   description:'Light rain, with initially large droplets, at 6:03 pm. Amount not measured.'}),
  // Instruments, each its own record so nothing is merged with the eyewitness reports.
  R('toowoomba-station',{kind:'station_reading',time_utc:'2026-12-05T07:30:00.000Z',time_precision:'archived readings 14:30–23:00 AEST 5 Dec; live reading 06:00 AEST 6 Dec',
   source:'BOM Toowoomba automatic weather station 95551 (verification archive, obs_records; live feed for 06:00 6 Dec)',verification:'measured_bom',confidence:'high',
   description:'Highest sampled temperature 30.5 °C (14:30 and 16:00). Peak gust 52 km/h at 17:30–17:31. Temperature 28.7 °C at 17:08, 26.4 °C at 17:21, 22.0 °C at 17:41 and 21.3 °C at 17:52, with MSL pressure rising 1015.5 → 1017.5 hPa. Rain since 9 am 0.2 mm by 19:00 and 0.6 mm by 20:00; 24-hour total to 9 am 6 Dec 0.6 mm (09:00 reading, equal to 08:30, so not yet reset).',
   details:{station:'toowoomba',wmo:'95551',t_max_sampled_c:30.5,gust_max_kmh:52,gust_max_at_aest:'2026-12-05T17:30',t_drop:{from_c:28.7,from_aest:'17:08',to_c:21.3,to_aest:'17:52'},pressure_rise_hpa:2.0,rain_since_9am_mm:0.6,rain_as_of_aest:'2026-12-06T09:00',rain_reading_used:'09:00 (08:30 0.6 mm, 09:00 0.6 mm)',preliminary:false}}),
  R('usq-station-rain',{kind:'station_reading',time_utc:'2026-12-05T19:18:00.000Z',time_precision:'5:18 am AEST 6 Dec (screenshot time)',
   source:'WeatherMation Live, USQ Toowoomba Ag Plot station (owner-supplied screenshot)',verification:'third_party_station',confidence:'moderate',
   description:'1.0 mm rain since 9 am at 5:18 am on 6 Dec, from an owner-supplied WeatherMation screenshot (preliminary; no final USQ 9 am total has been supplied). A different site from the BOM station, so it is kept separate and not averaged with it.',
   details:{rain_since_9am_mm:1.0,preliminary:true,station:'USQ Toowoomba Ag Plot (Flume Compound since 1 Feb 2023)',screenshot:'owner-supplied; not attached to this record'}})
 ],
 // Gusts and temperatures from the production archive (read-only, 6 Dec 2026). Rainfall: BOM 24-hour totals to 09:00
 // AEST 6 Dec from the IDQ60901 station feeds. Each 09:00 reading was at least the 08:30 reading (not yet reset), so
 // the 09:00 value is the total; no reading after 09:00 was used.
 instruments:{
  toowoomba_95551:'Max 30.5 °C; gust 52 km/h at 17:30; 28.7 → 21.3 °C between 17:08 and 17:52 with pressure +2.0 hPa; rain 0.6 mm (24 h to 09:00 6 Dec, final).',
  nearby:'Wellcamp gust 57 km/h (17:47), rain 0.6 mm; Oakey gust 74 km/h (18:15), rain 3.8 mm; Warwick gust 69 km/h (16:26), rain 2.8 mm; Gatton gust 44 km/h, rain 0.2 mm (rain: 24 h to 09:00 6 Dec, final; 09:00 readings used).',
  rain_9am_readings:{reading_used_aest:'2026-12-06T09:00',rule:'09:00 value used when at least the 08:30 value; otherwise the last reading before 09:00',
   toowoomba_95551:{at_0830:0.6,at_0900:0.6,total_mm:0.6},wellcamp_99435:{at_0830:0.6,at_0900:0.6,total_mm:0.6},oakey_94552:{at_0830:3.8,at_0900:3.8,total_mm:3.8},
   warwick_94555:{at_0830:2.8,at_0900:2.8,total_mm:2.8},gatton_94562:{at_0830:0.2,at_0900:0.2,total_mm:0.2}},
  warnings:'BOM Severe Thunderstorm Warnings naming Toowoomba at 17:18 and 18:04 AEST; possible regional matches at 15:03, 15:41, 15:44, 16:27, 17:15 and 17:59.',
  radar:'Radar frames are not archived, so radar evidence cannot be checked after the event.'
 },
 // Meteorological interpretation, labelled as such; not a measurement.
 interpretation:'The sharp fall of 7.4 °C in 44 minutes with a 2 hPa pressure rise and the 52 km/h gust at the BOM station between about 17:20 and 17:40 has the signature of a thunderstorm gust front or outflow passing. Thunder heard east of Kearneys Spring at 16:52 places storm activity nearby beforehand. Stronger cells were measured elsewhere (Oakey 74 km/h, Warwick 69 km/h). No Toowoomba instrument met a severe criterion (gust 90 km/h or more, 30 mm or more in an hour).',
 forecast_context:'Archived experimental class for 5 Dec: same day development 3 (the highest class), organised 0, wind 1, rain 1; next day development 2. Existing forecast records are unchanged.',
 to_finalise:['Owner approval, then seed by migration'],
 finalised:{bom_rainfall_aest:'2026-12-06T09:00',usq:'1.0 mm at 05:18 kept as preliminary supplementary evidence (screenshot only; integration deferred)'}
};
