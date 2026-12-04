// Stage 3C: additional hail and storm diagnostics, shadow mode only (owner-approved 5 Dec 2026).
// Computed from the model data the scheduled severe archive already downloads: no extra requests, and no
// effect on any class, threshold or text in the app. Every field says how it was obtained:
//   calculated  - from the model's own levels with a standard formula;
//   approximate - computed, but with an assumption stated in `method` (e.g. a standard-atmosphere pressure);
//   unavailable - the inputs needed are not in the request (never estimated from nothing).
export const DIAG_VERSION=1;
const num=x=>x===null||x===undefined||!Number.isFinite(Number(x))?null:Number(x);
const r1=x=>x===null?null:Math.round(x*10)/10;

// Saturation vapour pressure over water (hPa), Bolton (1980).
export const esat=tC=>6.112*Math.exp(17.67*tC/(tC+243.5));
// Wet-bulb temperature (°C) at pressure p (hPa) from T and dew point: solves the psychrometric equation
// e = es(Tw) − γ·p·(T − Tw) by bisection (γ = 6.6e-4·(1 + 0.00115·Tw)). Exact to 0.01 °C for the inputs.
export function wetBulb(tC,tdC,pHpa){
 if(tC===null||tdC===null||pHpa===null)return null;
 const e=esat(Math.min(tdC,tC));let lo=tdC-1,hi=tC;
 for(let k=0;k<60;k++){const m=(lo+hi)/2;const f=esat(m)-6.6e-4*(1+0.00115*m)*pHpa*(tC-m)-e;if(f>0)hi=m;else lo=m;}
 return (lo+hi)/2;
}
// Standard-atmosphere pressure at a height (m), for the 2 m level (station pressure is not requested).
export const pressureAt=zM=>1013.25*Math.pow(1-2.25577e-5*zM,5.25588);
// Pseudo-adiabatic lapse dT/dp (K per hPa) for a saturated parcel at T (K), p (hPa).
function moistDTdp(TK,p){
 const Rd=287.04,cp=1005.7,L=2.501e6,eps=0.622;
 const es=esat(TK-273.15),rs=eps*es/(p-es);
 return (Rd*TK+L*rs)/(p*(cp+(L*L*rs*eps)/(Rd*TK*TK)));
}
// A surface parcel (2 m T and dew point) lifted dry to its LCL (Bolton) and then moist to each pressure.
export function parcelTemps(t2,td2,pSfc,levels){
 if(t2===null||td2===null||pSfc===null)return null;
 const T=t2+273.15,Td=Math.min(td2,t2)+273.15;
 const Tl=1/(1/(Td-56)+Math.log(T/Td)/800)+56;   // LCL temperature, Bolton (1980) eq. 15
 const pl=pSfc*Math.pow(Tl/T,1/0.2854);
 const out={};
 for(const p of levels){
  if(p>=pl){out[p]=T*Math.pow(p/pSfc,0.2854)-273.15;continue;}
  let Tk=Tl,pp=pl;const step=-5;
  while(pp+step>p){Tk+=moistDTdp(Tk,pp)*step;pp+=step;}
  Tk+=moistDTdp(Tk,pp)*(p-pp);out[p]=Tk-273.15;
 }
 return {lcl_hpa:pl,temps:out};
}

// One hour at one point. h: Open-Meteo hourly arrays; i: index; elevation (m).
export function hourDiagnostics(h,i,elevation){
 const g=k=>num(h[k]?.[i]);
 const elev=num(elevation);
 const t2=g('temperature_2m'),td2=g('dew_point_2m');
 const lv={850:{t:g('temperature_850hPa'),td:g('dew_point_850hPa'),z:g('geopotential_height_850hPa')},
  700:{t:g('temperature_700hPa'),td:g('dew_point_700hPa'),z:g('geopotential_height_700hPa')},
  600:{t:g('temperature_600hPa'),z:g('geopotential_height_600hPa')},500:{t:g('temperature_500hPa'),z:g('geopotential_height_500hPa')}};
 // Wet-bulb zero: where the wet-bulb profile crosses 0 °C, from 2 m, 850 and 700 hPa (the only levels with a
 // dew point in the request). Above 700 hPa it cannot be resolved and is reported as such.
 let wbz={value:null,type:'unavailable',reason:'missing temperature, dew point or height'};
 const pts=[];
 if(t2!==null&&td2!==null&&elev!==null)pts.push({z:elev,tw:wetBulb(t2,td2,pressureAt(elev)),approx:true});
 for(const p of [850,700])if(lv[p].t!==null&&lv[p].td!==null&&lv[p].z!==null&&(elev===null||lv[p].z>elev))pts.push({z:lv[p].z,tw:wetBulb(lv[p].t,lv[p].td,p)});
 if(pts.length>=1&&elev!==null){
  if(pts[0].tw<=0)wbz={value:0,type:'calculated',method:'wet bulb at or below 0 °C at 2 m'};
  else{
   let done=false;
   for(let k=1;k<pts.length;k++){const a=pts[k-1],b=pts[k];
    if(b.tw<=0){const z=a.z+(b.z-a.z)*a.tw/(a.tw-b.tw);wbz={value:Math.round(z-elev),type:a.approx?'approximate':'calculated',
     method:'linear between the wet-bulb temperatures of the two bracketing levels'+(a.approx?' (2 m wet bulb uses a standard-atmosphere pressure)':'')+'; height above ground'};done=true;break;}}
   if(!done&&pts.length===3)wbz={value:null,type:'unavailable',lower_bound_agl_m:Math.round(pts[2].z-elev),reason:'wet bulb above 0 °C at 700 hPa; no dew point above 700 hPa in the request'};
  }
 }
 // Hail-growth zone (−10 to −30 °C) buoyancy: parcel minus environment at the requested levels whose
 // environmental temperature lies in the zone. The −30 °C level (near 300 hPa in summer) has no temperature in
 // the request, so this samples the lower part of the zone only.
 let hgz={value:null,type:'unavailable',reason:'missing surface or level temperatures'};
 const pS=elev!==null?pressureAt(elev):null;
 const parcel=parcelTemps(t2,td2,pS,[700,600,500]);
 if(parcel){
  const inZone=[600,500,700].filter(p=>lv[p].t!==null&&lv[p].t<=-10&&lv[p].t>=-30);
  if(inZone.length){
   const b=inZone.map(p=>({p,b:parcel.temps[p]-lv[p].t}));const best=b.reduce((x,y)=>y.b>x.b?y:x);
   hgz={value:r1(best.b),type:'approximate',levels_sampled_hpa:inZone.sort((x,y)=>y-x),
    method:'surface parcel (2 m), Bolton LCL and pseudo-adiabatic ascent; surface pressure from the standard atmosphere; no virtual-temperature correction; −30 °C level not sampled'};
  }else hgz={value:null,type:'unavailable',reason:'no requested level between −10 and −30 °C this hour'};
 }
 return {wbz_agl_m:wbz,hgz_buoyancy_c:hgz,
  lapse_600_500:lv[600].t!==null&&lv[500].t!==null&&lv[600].z!==null&&lv[500].z!==null?{value:r1((lv[600].t-lv[500].t)/((lv[500].z-lv[600].z)/1000)),type:'calculated'}:{value:null,type:'unavailable'}};
}

// Hourly evolution over the sampled points for one model: area extremes per hour, with the field labels.
export function modelDiagnostics(list,fromAest,toAest){
 const time=list[0]?.hourly?.time||[];
 const hours=[];
 for(let i=0;i<time.length;i++){
  if(time[i]<fromAest||time[i]>=toAest)continue;
  const per=list.map(l=>hourDiagnostics(l.hourly,i,l.elevation));
  const vals=k=>per.map(x=>x[k].value).filter(v=>v!==null);
  const g=k=>list.map(l=>num(l.hourly[k]?.[i])).filter(v=>v!==null);
  const max=a=>a.length?Math.max(...a):null,min=a=>a.length?Math.min(...a):null;
  hours.push({t:time[i],cape_max:max(g('cape')),cin_min:min(g('convective_inhibition')),
   wbz_min_agl_m:min(vals('wbz_agl_m')),hgz_buoyancy_max_c:max(vals('hgz_buoyancy_c')),lapse_600_500_max:max(vals('lapse_600_500')),
   fzl_min_asl_m:min(g('freezing_level_height')),pw_max_mm:max(g('total_column_integrated_water_vapour'))});
 }
 const sample=list.map(l=>hourDiagnostics(l.hourly,Math.max(0,time.indexOf(hours[0]?.t)),l.elevation))[0];
 return {diag_version:DIAG_VERSION,hours,
  fields:{wbz_min_agl_m:sample?sample.wbz_agl_m.type+' / see method':'unavailable',hgz_buoyancy_max_c:'approximate (lower hail-growth zone only)',
   lapse_600_500_max:'calculated',cape_max:'model field',cin_min:'model field',fzl_min_asl_m:'model field',pw_max_mm:'model field'},
  methods:sample?{wbz:sample.wbz_agl_m.method||sample.wbz_agl_m.reason,hgz:sample.hgz_buoyancy_c.method||sample.hgz_buoyancy_c.reason}:null};
}

export const DIAG_MIGRATION_SQL=['CREATE TABLE IF NOT EXISTS severe_diagnostics (area TEXT NOT NULL, valid_day_aest TEXT NOT NULL, lead TEXT NOT NULL, model TEXT NOT NULL, diag_version INTEGER NOT NULL, issued_utc TEXT NOT NULL, source_kind TEXT NOT NULL, hours_json TEXT NOT NULL, fields_json TEXT NOT NULL, computed_utc TEXT NOT NULL, PRIMARY KEY(area,valid_day_aest,lead,model,diag_version))',
 "CREATE TRIGGER IF NOT EXISTS severe_diagnostics_immutable_u BEFORE UPDATE ON severe_diagnostics BEGIN SELECT RAISE(ABORT,'archived diagnostics are immutable'); END",
 "CREATE TRIGGER IF NOT EXISTS severe_diagnostics_immutable_d BEFORE DELETE ON severe_diagnostics BEGIN SELECT RAISE(ABORT,'archived diagnostics are immutable'); END"];
