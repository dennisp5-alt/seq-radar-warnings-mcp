// Stage 4 candidate (engine version 2), SHADOW ONLY: fuller model profiles and parcels.
//
// Differences from the Stage 3 parcel module (candidate/parcel.js, version 1, kept unchanged as the baseline):
//  - Levels: 1000, 975, 950, 925, 900, 850, 800, 700, 600, 500, 400, 300, 250, 200, 150 and 100 hPa, each used only
//    where the model supplies it (availability is reported per model, never assumed).
//  - Surface: the model's own surface pressure when supplied ('model'); otherwise the Stage 3 hypsometric estimate
//    ('hypsometric'). Every level at or below the surface (by pressure or by height) is excluded; a level within
//    5 hPa above the surface is dropped so the 2 m values are not doubled.
//  - Mixed layer: pressure-weighted mean potential temperature and mixing ratio over the lowest 100 hPa of the
//    5 hPa grid (as MetPy's mixed_layer), lifted from the surface.
//  - Most unstable: the grid level of highest equivalent potential temperature in the lowest 300 hPa (as MetPy's
//    most_unstable_parcel), not just 2 m / 850 / 700.
//  - CAPE is integrated to the equilibrium level where the data reach it. When the parcel is still buoyant at the
//    highest available level the value is reported as TRUNCATED, with that level.
//  - Precipitable water: integrated to the highest level with humidity, with the column's top and completeness
//    stated, and also to the common 300 hPa limit for like-for-like comparison with other sources.
// Lifting and integration reuse the version 1 functions (MetPy conventions), unchanged.
import { liftParcel, mixingRatio, virtualK, esat } from '../parcel.js';
export const PROFILE_VERSION=2;
export const LEVELS_V2=Object.freeze([1000,975,950,925,900,850,800,700,600,500,400,300,250,200,150,100]);
const Rd=287.04,cp=1005.7,eps=0.622,g0=9.80665,KAPPA=Rd/cp;
const num=x=>x===null||x===undefined||x===''||!Number.isFinite(Number(x))?null:Number(x);
const tdFromR=(p,r)=>{const e=r*p/(eps+r);if(!(e>0))return null;const x=Math.log(e/6.112);return 243.5*x/(17.67-x);};
// Equivalent potential temperature (K), Bolton (1980) eq. 43 (as MetPy).
export function thetaE(p,tC,tdC){
 const T=tC+273.15,Td=tdC+273.15,r=mixingRatio(p,tdC);if(r===null)return null;
 const Tl=1/(1/(Td-56)+Math.log(T/Td)/800)+56;
 const thl=T*Math.pow(1000/(p-r*p/(eps+r)),KAPPA)*Math.pow(T/Tl,0.28*r);
 return thl*Math.exp((3036/Tl-1.78)*r*(1+0.448*r));
}

export function buildProfileV2(h,i,elevation,{levels=LEVELS_V2}={}){
 const g=k=>num(h[k]?.[i]);
 const elev=num(elevation),t2=g('temperature_2m'),td2=g('dew_point_2m'),psModel=g('surface_pressure');
 if(elev===null||t2===null||td2===null)return {ok:false,reason:'missing 2 m temperature, dew point or grid elevation'};
 const lv=levels.map(p=>({p,t:g('temperature_'+p+'hPa'),td:g('dew_point_'+p+'hPa'),z:g('geopotential_height_'+p+'hPa'),
  ws:g('wind_speed_'+p+'hPa'),wd:g('wind_direction_'+p+'hPa')}));
 const supplied=lv.filter(l=>l.t!==null).map(l=>l.p);
 let pSfc,method;
 if(psModel!==null&&psModel>300&&psModel<1100){pSfc=psModel;method='model';}
 else{ // Stage 3 method: hypsometric from the lowest above-ground level with height
  const ref=lv.find(l=>l.t!==null&&l.z!==null&&l.z>elev+20);
  if(!ref)return {ok:false,reason:'no surface pressure and no level with height above the ground'};
  const r2=mixingRatio(900,td2)??0,rr=ref.td!==null?(mixingRatio(ref.p,ref.td)??0):0;
  pSfc=ref.p*Math.exp(g0*(ref.z-elev)/(Rd*(virtualK(t2+273.15,r2)+virtualK(ref.t+273.15,rr))/2));method='hypsometric';
 }
 const belowGround=lv.filter(l=>l.t!==null&&(l.p>=pSfc||(l.z!==null&&l.z<=elev))).map(l=>l.p);
 const nearSurface=lv.filter(l=>l.t!==null&&!belowGround.includes(l.p)&&l.p>=pSfc-5).map(l=>l.p);
 const out=[{p:pSfc,t:t2,td:Math.min(td2,t2),z:elev,src:'2 m',ws:g('wind_speed_10m'),wd:g('wind_direction_10m'),zw:elev+10}];
 for(const l of lv)if(l.t!==null&&l.p<pSfc-5&&!belowGround.includes(l.p))out.push({p:l.p,t:l.t,td:l.td!==null?Math.min(l.td,l.t):null,z:l.z,src:l.p+' hPa',ws:l.ws,wd:l.wd,zw:l.z});
 // Heights for levels without a model height: hypsometric from the level below (stated).
 let filled=0;
 for(let k=1;k<out.length;k++)if(out[k].z===null){const a=out[k-1],b=out[k];
  const ra=a.td!==null?(mixingRatio(a.p,a.td)??0):0,rb=b.td!==null?(mixingRatio(b.p,b.td)??0):0;
  b.z=a.z+Rd*(virtualK(a.t+273.15,ra)+virtualK(b.t+273.15,rb))/2/g0*Math.log(a.p/b.p);b.zw=b.z;filled++;}
 if(out.length<3)return {ok:false,reason:'fewer than two usable levels above the surface'};
 const withTd=out.filter(l=>l.td!==null);
 return {ok:true,version:PROFILE_VERSION,elevation_m:elev,p_sfc_hpa:pSfc,p_sfc_method:method,levels:out,top_hpa:out.at(-1).p,
  top_dew_point_hpa:withTd.at(-1).p,levels_supplied:supplied,levels_used:out.slice(1).map(l=>l.p),below_ground:belowGround,
  dropped_near_surface:nearSurface,heights_estimated:filled};
}
// Pressure-weighted layer mean of f over [pBottom, pTop] on the grid (trapezoid in p).
function layerMean(G,pBottom,pTop,f){
 let s=0,w=0;
 for(let j=0;j<G.p.length-1;j++){const a=G.p[j],b=G.p[j+1];if(b>=pBottom||a<=pTop)continue;
  const hi=Math.min(a,pBottom),lo=Math.max(b,pTop);if(hi<=lo)continue;
  const fa=f(j),fb=f(j+1);s+=(fa+fb)/2*(hi-lo);w+=hi-lo;}
 return w?s/w:null;
}
const zAt=(prof,p)=>{const L=prof.levels;if(p===null)return null;
 for(let k=0;k<L.length-1;k++){const a=L[k],b=L[k+1];if(p<=a.p&&p>=b.p&&a.z!==null&&b.z!==null)return a.z+(b.z-a.z)*Math.log(a.p/p)/Math.log(a.p/b.p);}
 return null;};
const tAt=(prof,p)=>{const L=prof.levels;if(p===null)return null;
 for(let k=0;k<L.length-1;k++){const a=L[k],b=L[k+1];if(p<=a.p&&p>=b.p)return a.t+(b.t-a.t)*Math.log(a.p/p)/Math.log(a.p/b.p);}
 return null;};
function describe(prof,r,extra){
 const {samples,...rest}=r;
 const lfcZ=zAt(prof,r.lfc_hpa),elZ=r.el_hpa!==null?zAt(prof,r.el_hpa):r.buoyant_at_top?prof.levels.at(-1).z:null;
 return {...rest,...extra,truncated:!!r.buoyant_at_top,integrated_to_hpa:Math.round(prof.top_hpa),
  el_temp_c:r.el_hpa!==null?Math.round(tAt(prof,r.el_hpa)*10)/10:null,
  lfc_agl_m:lfcZ===null?null:Math.round(lfcZ-prof.elevation_m),el_agl_m:elZ===null?null:Math.round(elZ-prof.elevation_m),
  depth_km:lfcZ!==null&&elZ!==null?Math.round((elZ-lfcZ)/100)/10:null};
}
// Surface-based, 100 hPa mixed-layer and most-unstable (max θe, lowest 300 hPa) parcels.
export function parcelsV2(prof,{virtual=true}={}){
 if(!prof.ok)return {ok:false,reason:prof.reason};
 const sfc=prof.levels[0],P={},S={};
 const lift=(k,p0,t,td,extra)=>{const r=liftParcel(prof,p0,t,td,{virtual});S[k]=r.samples;P[k]=describe(prof,r,{start_hpa:Math.round(p0),...extra});};
 lift('sb',sfc.p,sfc.t,sfc.td,{label:'surface-based (2 m)'});
 const G=prof._grid; // the 5 hPa environment grid liftParcel built (shared by every parcel)
 const top=prof.p_sfc_hpa-100;
 if(G.p.at(-1)<top){
  const th=layerMean(G,prof.p_sfc_hpa,top,j=>(G.t[j]+273.15)*Math.pow(1000/G.p[j],KAPPA));
  const rm=layerMean(G,prof.p_sfc_hpa,top,j=>G.r[j]);
  const T=th*Math.pow(sfc.p/1000,KAPPA)-273.15,td=tdFromR(sfc.p,rm);
  if(td!==null)lift('ml',sfc.p,T,Math.min(td,T),{label:'100 hPa mixed layer (pressure-weighted mean θ and mixing ratio)'});
 }
 let best=null;
 for(let j=0;j<G.p.length&&G.p[j]>=prof.p_sfc_hpa-300;j++){
  if(G.r[j]<=0)continue;const td=tdFromR(G.p[j],G.r[j]);if(td===null)continue;
  const te=thetaE(G.p[j],G.t[j],Math.min(td,G.t[j]));if(te!==null&&(!best||te>best.te))best={j,te,td:Math.min(td,G.t[j])};
 }
 if(best)lift('mu',G.p[best.j],G.t[best.j],best.td,{label:'most unstable (highest θe in the lowest 300 hPa)',theta_e_k:Math.round(best.te*10)/10});
 const strongest=Object.keys(P).reduce((a,b)=>P[b].cape_jkg>P[a].cape_jkg?b:a);
 return {ok:true,version:PROFILE_VERSION,p_sfc_hpa:Math.round(prof.p_sfc_hpa*10)/10,p_sfc_method:prof.p_sfc_method,top_hpa:Math.round(prof.top_hpa),
  parcels:P,mu:P.mu||P.sb,strongest,truncated:Object.values(P).some(x=>x.truncated),samples:S,
  levels_used:prof.levels_used,below_ground:prof.below_ground};
}
// Hail-growth zone on the full grid: buoyancy of the most-unstable parcel where the environment is −10 to −30 °C.
export function hailGrowthZone(pc){
 if(!pc?.ok)return {value:null,type:'unavailable',reason:'no profile'};
 const s=pc.samples.mu||pc.samples.sb;if(!s)return {value:null,type:'unavailable'};
 const zone=s.filter(v=>v.Te<=-10&&v.Te>=-30);
 if(!zone.length)return {value:null,type:'unavailable',reason:'profile does not reach −10 °C'};
 const pos=zone.filter(v=>v.b>0);
 return {value:Math.round(Math.max(...zone.map(v=>v.b))*10)/10,mean_k:Math.round(zone.reduce((a,v)=>a+v.b,0)/zone.length*10)/10,
  buoyant_fraction:Math.round(pos.length/zone.length*100)/100,complete:zone.some(v=>v.Te<=-29),type:'approximate'};
}
// Precipitable water (mm) from the surface to the highest level with humidity, and to the common 300 hPa limit.
export function precipitableWaterV2(prof){
 if(!prof.ok)return null;
 const L=prof.levels.filter(l=>l.td!==null);if(L.length<3)return null;
 const integ=pTop=>{let w=0;
  for(let k=0;k<L.length-1;k++){const a=L[k],b=L[k+1];if(a.p<=pTop)break;
   const lo=Math.max(b.p,pTop),n=Math.max(1,Math.ceil((a.p-lo)/5));
   const ra=mixingRatio(a.p,a.td),rb=mixingRatio(b.p,b.td);if(ra===null||rb===null)continue;
   const q=p=>{const f=Math.log(a.p/p)/Math.log(a.p/b.p),r=ra+(rb-ra)*f;return r/(1+r);};
   for(let s=0;s<n;s++){const p1=a.p-(a.p-lo)*s/n,p2=a.p-(a.p-lo)*(s+1)/n;w+=(q(p1)+q(p2))/2*(p1-p2)*100/g0;}}
  return Math.round(w*10)/10;};
 const top=L.at(-1).p;
 return {mm:integ(top),to_300_mm:top<=300?integ(300):null,top_hpa:top,complete_column:top<=300,
  levels_with_humidity:L.length-1,method:'specific humidity integrated from 2 m to '+top+' hPa (model levels)'};
}
// Wind vector (km/h, u/v) at a height (m ASL), linear in height between levels with wind.
export function windAtZ(prof,z){
 const L=prof.levels.filter(l=>l.ws!==null&&l.wd!==null&&l.zw!==null);
 for(let k=0;k<L.length-1;k++){const a=L[k],b=L[k+1];if(z>=a.zw&&z<=b.zw){const f=(z-a.zw)/(b.zw-a.zw);
  const va=vec(a),vb=vec(b);return {u:va.u+(vb.u-va.u)*f,v:va.v+(vb.v-va.v)*f};}}
 return null;
}
const vec=l=>{const r=l.wd*Math.PI/180;return {u:-l.ws*Math.sin(r),v:-l.ws*Math.cos(r)};};
// Approximate effective bulk shear: from the base of the most-unstable parcel's inflow (its start level, when it
// has CAPE ≥ 100 J/kg and CIN ≥ −250 J/kg) to half the distance to its equilibrium level. Null without an
// effective layer (then no effective shear is claimed; the 0–6 km value is used instead and labelled).
export function effectiveShear(prof,pc){
 if(!prof.ok||!pc.ok)return {kmh:null,type:'unavailable'};
 const mu=pc.mu;
 if(mu.cape_jkg<100||mu.cin_jkg<-250)return {kmh:null,type:'no effective inflow layer'};
 const zb=zAt(prof,mu.start_hpa)??prof.elevation_m,elAgl=mu.el_agl_m;
 if(elAgl===null)return {kmh:null,type:'no equilibrium level'};
 const zt=zb+(prof.elevation_m+elAgl-zb)/2;
 const lo=mu.start_hpa>=prof.p_sfc_hpa-1?vec(prof.levels[0]):windAtZ(prof,zb),hi=windAtZ(prof,zt);
 if(!lo||!hi||prof.levels[0].ws===null)return {kmh:null,type:'winds unavailable'};
 return {kmh:Math.round(Math.hypot(hi.u-lo.u,hi.v-lo.v)),type:'approximate',base_agl_m:Math.round(zb-prof.elevation_m),top_agl_m:Math.round(zt-prof.elevation_m)};
}
export { esat };
