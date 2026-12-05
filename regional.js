// Stage 3C: regional verification preparation (not activated). Each location keeps its own archive rows,
// scores, biases and any future weights; nothing from Toowoomba is applied elsewhere.
import { STATIONS } from './observations.js';

// Area → BOM station used for its verification (all already in the observation archive).
export const REGIONAL_LOCATIONS=Object.freeze([
 {area:'brisbane',station:'brisbanecity',note:'Brisbane (city) station'},
 {area:'ipswich',station:'amberley',note:'Amberley, about 8 km south-west of Ipswich'},
 {area:'mooloolah',station:'nambour',note:'Nambour, about 14 km north of Mooloolah Valley (approximate: valley vs ridge, coastal rain gradient)'},
 {area:'sunshine',station:'sunshine',note:'Sunshine Coast Airport (coastal strip)'},
 {area:'warwick',station:'warwick',note:'Warwick'},
 {area:'kingaroy',station:'kingaroy',note:'Kingaroy'}
]);
// Open-Meteo counts a call by locations × (variables ÷ 10) × (days ÷ 14), each factor at least 1. With several
// models in one request every model's variables count, so variables = fields × models (the conservative
// reading). Several locations in one HTTP request cost one call each: they are not free.
export function weightedCalls({locations,fields,models=1,days}){
 return locations*Math.max(1,fields*models/10)*Math.max(1,days/14);
}
// The point archive's request (temperature, gust, precipitation; 4 models; 3 days), twice a day.
export function pointArchiveCost({regional=false}={}){
 const per=n=>weightedCalls({locations:n,fields:3,models:4,days:3});
 const now=per(1),withRegional=per(1+REGIONAL_LOCATIONS.length);
 return {per_request_now:now,per_request_with_regional:withRegional,per_day_now:2*now,per_day_with_regional:2*withRegional,
  added_per_day:2*(withRegional-now),active:regional,
  note:'Weighted Open-Meteo calls (not HTTP requests). One multi-location request costs one call per location.'};
}
// Coordinates for a capture request, Toowoomba first so its rows are unchanged.
export function regionalPoints(){
 return REGIONAL_LOCATIONS.map(l=>({station:l.station,latitude:STATIONS[l.station].latitude,longitude:STATIONS[l.station].longitude}));
}
