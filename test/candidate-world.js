// Synthetic Open-Meteo-shaped data for candidate-engine tests. One profile family (a warm, moist summer
// profile) with knobs for each behaviour under test. Not real model output.
const LV=[850,700,600,500,400,300];
const Z={850:1520,700:3160,600:4420,500:5890,400:7600,300:9700};
export function hourly({n=24,start='2026-12-07T00:00',t2=28,td2=18,lapse=6.0,t850=19,td850=13,tdDep=8,top=null,
 wind10=[10,300],wind850=[20,320],windMid=[40,280],provCape=1200,cin=-20,pw=30,precip=0.6,vv=0.06,fzl=4200,omit=[],per=null}={}){
 const h={time:[]};const set=(k,v)=>{(h[k]??=[]).push(v);};
 for(let i=0;i<n;i++){
  const t=new Date(Date.parse(start+':00Z')+i*3600000).toISOString().slice(0,16);h.time.push(t);
  const o=per?{t2,td2,t850,td850,lapse,provCape,cin,wind10,precip,...per(i)}:{t2,td2,t850,td850,lapse,provCape,cin,wind10,precip};
  set('temperature_2m',o.t2);set('dew_point_2m',o.td2);set('cape',o.provCape);set('convective_inhibition',o.cin);set('lifted_index',-3);
  set('precipitation',o.precip);set('freezing_level_height',fzl);set('wind_speed_10m',o.wind10[0]);set('wind_direction_10m',o.wind10[1]);set('wind_gusts_10m',30);
  set('total_column_integrated_water_vapour',pw);
  // Temperatures: 850 given, then the 700–500 lapse rate (°C/km), steeper aloft fixed.
  const t700=o.t850-6.2*(Z[700]-Z[850])/1000,t500=t700-o.lapse*(Z[500]-Z[700])/1000,t600=t700+(t500-t700)*(Z[600]-Z[700])/(Z[500]-Z[700]);
  const T={850:o.t850,700:t700,600:t600,500:t500,400:t500-7.2*1.71,300:t500-7.5*3.81};
  for(const p of LV){set('temperature_'+p+'hPa',T[p]);set('geopotential_height_'+p+'hPa',Z[p]);}
  set('dew_point_850hPa',o.td850);set('dew_point_700hPa',T[700]-tdDep);set('dew_point_600hPa',T[600]-tdDep-2);set('dew_point_500hPa',T[500]-tdDep-4);
  for(const p of [850,700,500,400,300]){const w=p===850?wind850:windMid;set('wind_speed_'+p+'hPa',w[0]);set('wind_direction_'+p+'hPa',w[1]);}
  set('vertical_velocity_700hPa',vv);set('vertical_velocity_500hPa',vv);
 }
 for(const k of omit)delete h[k];
 return h;
}
export const POINTS=[{id:'toowoomba',latitude:-27.56,longitude:151.95},{id:'dalby',latitude:-27.18,longitude:151.26},{id:'millmerran',latitude:-27.88,longitude:151.27},
 {id:'warwick',latitude:-28.22,longitude:152.03},{id:'gatton',latitude:-27.56,longitude:152.28},{id:'ipswich',latitude:-27.62,longitude:152.76}];
export const list=(o={},elev=690)=>POINTS.map(()=>({elevation:elev,latitude:0,longitude:0,hourly:hourly(o)}));
