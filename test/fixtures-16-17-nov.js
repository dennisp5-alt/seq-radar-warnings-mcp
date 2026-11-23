// Regression case: Toowoomba, Monday 16 November 2026, 7:58 am AEST. Monday afternoon has storm
// ingredients 2–5 pm; Tuesday 17 November is cooler, drier and has none. Synthetic but shaped on the
// live 15–16 November model output.
import { resetReuse } from '../resilience.js';
export const NOW=Date.parse('2026-11-16T07:58:00+10:00');
export function caseValue(f,t,{cape=1,shear=1,blank=[],stormDay='2026-11-16'}={}){
 if(blank.includes(f))return null;
 const day=t.slice(0,10),h=Number(t.slice(11,13));
 const storm=day===stormDay&&h>=14&&h<17;
 const showers=day===stormDay&&h>=13&&h<19;
 const tue=day==='2026-11-17'&&stormDay!=='2026-11-17';
 const temp=tue?14+Math.max(0,Math.min(h-6,8))*1.2:h<6?17:h<14?18+(h-6)*1.3:h<17?25:20;
 const base={temperature_2m:round1(temp),dew_point_2m:tue?9:h<14?15:17,relative_humidity_2m:tue?45:70,cloud_cover:tue?25:showers?90:55,
  precipitation:showers?(storm?3:0.8):0,precipitation_probability:tue?8:showers?65:20,cape:storm?1600*cape:tue?40:300,
  convective_inhibition:-25,lifted_index:storm?-5:1,freezing_level_height:4200,wind_speed_10m:tue?18:12,wind_direction_10m:tue?160:290,
  wind_gusts_10m:tue?35:30,total_column_integrated_water_vapour:tue?20:38,
  temperature_850hPa:16,temperature_700hPa:5,temperature_600hPa:-2,temperature_500hPa:-11,dew_point_850hPa:11,dew_point_700hPa:-3,
  geopotential_height_850hPa:1500,geopotential_height_700hPa:3150,geopotential_height_600hPa:4400,geopotential_height_500hPa:5850,geopotential_height_400hPa:7550,
  wind_speed_850hPa:30*shear,wind_direction_850hPa:300,wind_speed_700hPa:45*shear,wind_direction_700hPa:280,
  wind_speed_500hPa:65*shear,wind_direction_500hPa:270,wind_speed_400hPa:80*shear,wind_direction_400hPa:270,
  wind_speed_300hPa:95*shear,wind_direction_300hPa:270,vertical_velocity_700hPa:storm?0.1:0,vertical_velocity_500hPa:0};
 return base[f]??null;
}
const round1=x=>Math.round(x*10)/10;
export function hourlyFor(fields,opts,start='2026-11-16'){
 const h={time:[]};
 for(let i=0;i<72;i++){
  const t=new Date(Date.parse(start+'T00:00:00Z')+i*3600000).toISOString().slice(0,16);
  h.time.push(t);for(const f of fields)(h[f]??=[]).push(caseValue(f,t,opts));
 }
 return h;
}
export const BOM={status:'ok',issued_local:'2026-11-16T04:40:00+10:00',days:[
 {date_aest:'2026-11-16',precis:'Showers increasing. Storm.',chance_of_rain_percent:80,rain_range:'1 to 15 mm',min_c:17,max_c:28,storm_mentioned:true},
 {date_aest:'2026-11-17',precis:'Partly cloudy.',chance_of_rain_percent:10,rain_range:null,min_c:13,max_c:24,storm_mentioned:false}]};
// Mock fetch for every upstream the services call. Models: names to options; meta run age 6 h.
export function installFetch({models={},warningsXml=null}={}){
 resetReuse(); // feed reuse is per isolate: each test starts cold
 globalThis.fetch=async(input)=>{
  const url=new URL(String(input));
  const send=(body,status=200)=>new Response(typeof body==='string'?body:JSON.stringify(body),{status});
  if(url.pathname.endsWith('/static/meta.json'))return send({last_run_initialisation_time:NOW/1000-6*3600,last_run_availability_time:NOW/1000-3*3600});
  if(url.hostname==='api.open-meteo.com'){
   const names=url.searchParams.get('models').split(','),fields=url.searchParams.get('hourly').split(',');
   const n=url.searchParams.get('latitude').split(',').length;
   if(names.length>1){ // combined request (glance): suffixed keys
    const h={time:hourlyFor(['temperature_2m'],{}).time};
    for(const m of names){if(!models[m])continue;const one=hourlyFor(fields,models[m]);for(const f of fields)h[f+'_'+m]=one[f];}
    return send({hourly:h});
   }
   if(!models[names[0]])return send({error:true,reason:'down'},503);
   const loc=()=>({latitude:-27.5,longitude:151.9,elevation:600,hourly:hourlyFor(fields,models[names[0]])});
   return send(n>1?Array.from({length:n},loc):loc());
  }
  if(warningsXml&&/StormWarnings_capau|IDZ00056/.test(url.href))return send(warningsXml);
  return send('unavailable',404);
 };
}
