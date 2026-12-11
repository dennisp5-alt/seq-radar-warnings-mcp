// Convective inhibition, capping and initiation diagnostics: Stage 4 addendum (candidate engine version 3), SHADOW
// ONLY, EXPERIMENTAL. Owner-approved 11 Dec 2026.
//
// Separates "is there buoyant energy?" (instability) from "can parcels release it?" (initiation). Works on the Stage 4
// profiles (model surface pressure, up to 16 levels, below-ground levels excluded) and their parcels (surface-based,
// 100 hPa mixed layer, most unstable), all lifted with the virtual-temperature correction (MetPy conventions).
//
// Deliberately NOT a universal CIN threshold: inhibition is weighed against the lift available (model convection,
// boundaries, ascent, heating towards the convective temperature, upslope flow, moistening, cooling aloft), so strong
// lift can overcome strong inhibition. Every state below is experimental until validated.
import { mixingRatio, virtualK, liftParcel } from '../parcel.js';

const Rd=287.04,cp=1005.7,g0=9.80665,Lv=2.501e6,eps=0.622,KAPPA=Rd/cp;
const es=t=>6.112*Math.exp(17.67*t/(t+243.5));
const rsat=(p,tC)=>{const e=es(tC);return eps*e/Math.max(1e-6,p-e);};
const tdFromR=(p,r)=>{const e=r*p/(eps+r);if(!(e>0))return null;const x=Math.log(e/6.112);return 243.5*x/(17.67-x);};
export const INITIATION_SETTINGS=Object.freeze({
 cin_classes_jkg:[25,75,200],            // inhibition 0/1/2/3: weak / moderate / strong / very strong
 releasable_cape_jkg:250,
 stable_layer:{max_lapse_c_per_km:2,min_depth_hpa:20},
 dry:{rh_mean_min:45,rh_layer_dry:40,dilution_ratio_min:0.3},
 entrainment_per_km:0.15,
 elevated:{start_above_sfc_hpa:25,max_cin_jkg:50,min_sb_cin_jkg:150},
 orographic:{upslope_from_deg:[40,140],min_kmh:15},
 note:'Experimental until validated; no universal CIN threshold.'
});
const S=INITIATION_SETTINGS;

/** Heights (m) on the 5 hPa grid: hypsometric from the surface, using the grid's virtual temperatures. */
function gridHeights(prof){
 const G=prof._grid;if(G._z)return G._z;
 const z=new Float64Array(G.p.length);z[0]=prof.elevation_m;
 for(let j=1;j<G.p.length;j++)z[j]=z[j-1]+Rd*(G.tv[j]+G.tv[j-1])/2/g0*Math.log(G.p[j-1]/G.p[j]);
 G._z=z;return z;
}

/** Inversions and near-isothermal layers above the surface (from the model levels, not the interpolated grid). */
export function stableLayers(prof){
 const L=prof.levels,out=[];
 for(let k=0;k<L.length-1;k++){
  const a=L[k],b=L[k+1];if(a.z===null||b.z===null||b.z<=a.z)continue;
  const lapse=-(b.t-a.t)/((b.z-a.z)/1000); // °C per km (positive = cooling with height)
  if(lapse<=S.stable_layer.max_lapse_c_per_km&&a.p-b.p>=S.stable_layer.min_depth_hpa)
   out.push({base_hpa:Math.round(a.p),top_hpa:Math.round(b.p),base_agl_m:Math.round(a.z-prof.elevation_m),depth_m:Math.round(b.z-a.z),
    lapse_c_per_km:Math.round(lapse*10)/10,inversion:lapse<0,strength_c:Math.round((b.t-a.t)*10)/10,
    resolution:'between supplied model levels '+Math.round(a.p)+' and '+Math.round(b.p)+' hPa'});
 }
 return out;
}

/** Convective temperature: dry adiabat from the convective condensation level (surface mixing ratio meets the profile). */
export function convectiveTemperature(prof){
 const G=prof._grid,r0=G.r[0];
 if(!(r0>0))return null;
 for(let j=1;j<G.p.length;j++){
  const td=tdFromR(G.p[j],r0);if(td===null)continue;
  if(td>=G.t[j]){ // saturation mixing-ratio line meets the environment: the CCL
   const tc=(G.t[j]+273.15)*Math.pow(G.p[0]/G.p[j],KAPPA)-273.15;
   return {tc_c:Math.round(tc*10)/10,ccl_hpa:Math.round(G.p[j]),ccl_agl_m:Math.round(gridHeights(prof)[j]-prof.elevation_m)};
  }
 }
 return null;
}

/** Relative humidity through the column: mean and minimum from the LCL to 500 hPa, dry layers, moisture breaks. */
export function moistureProfile(prof,lclHpa){
 const L=prof.levels.filter(l=>l.td!==null);
 const rh=l=>Math.min(100,100*es(l.td)/es(l.t));
 const mid=L.filter(l=>l.p<=(lclHpa??L[0].p)&&l.p>=500);
 const dry=mid.filter(l=>rh(l)<S.dry.rh_layer_dry);
 const breaks=[];
 for(let k=0;k<L.length-1;k++){const a=L[k],b=L[k+1],da=a.t-a.td,db=b.t-b.td;if(db-da>=10)breaks.push({from_hpa:Math.round(a.p),to_hpa:Math.round(b.p),depression_jump_c:Math.round((db-da)*10)/10});}
 return {rh_mean_lcl_500:mid.length?Math.round(mid.reduce((s,l)=>s+rh(l),0)/mid.length):null,rh_min_lcl_500:mid.length?Math.round(Math.min(...mid.map(rh))):null,
  dry_levels_hpa:dry.map(l=>Math.round(l.p)),moisture_breaks:breaks,levels_with_humidity:L.length,
  top_humidity_hpa:L.length?Math.round(L.at(-1).p):null};
}

/**
 * Entraining plume (experimental): the parcel's moist static energy and total water mix with the environment at a
 * fixed fractional rate per km. Reported as a dilution ratio against the same calculation without mixing, so the
 * method's own approximations cancel. Condensate loading and ice are ignored.
 */
export function entrainingCape(prof,j0,{perKm=S.entrainment_per_km}={}){
 const G=prof._grid,z=gridHeights(prof);
 const run=eps0=>{
  let qt=G.r[j0],h=cp*(G.t[j0]+273.15)+g0*z[j0]+Lv*qt,cape=0,pos=false;
  for(let j=j0+1;j<G.p.length;j++){
   const dz=z[j]-z[j-1],he=cp*(G.t[j]+273.15)+g0*z[j]+Lv*G.r[j];
   h+=eps0*dz/1000*(he-h);qt+=eps0*dz/1000*(G.r[j]-qt);
   let T=(h-g0*z[j]-Lv*qt)/cp,qv=qt;                       // unsaturated
   if(qt>rsat(G.p[j],T-273.15)){                             // saturated: solve h = cp T + g z + Lv rs(T)
    for(let it=0;it<8;it++){const rs=rsat(G.p[j],T-273.15),f=cp*T+g0*z[j]+Lv*rs-h,d=cp+Lv*rs*17.67*243.5/Math.pow(T-273.15+243.5,2);T-=f/d;}
    qv=rsat(G.p[j],T-273.15);
   }
   const b=g0*(virtualK(T,qv)-G.tv[j])/G.tv[j];
   if(b>0){cape+=b*dz;pos=true;}else if(pos&&b<0&&G.t[j]<-20)break;
  }
  return cape;
 };
 const und=run(0),ent=run(perKm);
 return {undiluted_jkg:Math.round(und),entraining_jkg:Math.round(ent),ratio:und>50?Math.round(ent/und*100)/100:null,per_km:perKm,method:'entraining plume (moist static energy), experimental'};
}

/** Buoyancy above the LFC: a stable layer that cuts the parcel's buoyancy, and how deep the buoyant layer is. */
export function aboveLfc(samples,lfcHpa,elHpa){
 if(!samples||lfcHpa===null)return {restricted:null};
 const seg=samples.filter(s=>s.p<=lfcHpa&&(elHpa===null||s.p>=elHpa));
 if(seg.length<3)return {restricted:null};
 const bmax=Math.max(...seg.map(s=>s.b));let dip=null;
 for(let k=1;k<seg.length-1;k++){const s=seg[k];const before=Math.max(...seg.slice(0,k).map(x=>x.b));if(before-s.b>=Math.max(2,0.6*before)&&(!dip||before-s.b>dip.loss_k))dip={p_hpa:Math.round(s.p),loss_k:Math.round((before-s.b)*10)/10,b_k:Math.round(s.b*10)/10};}
 const elTe=elHpa===null?null:samples.find(s=>s.p<=elHpa)?.Te??null;
 return {max_buoyancy_k:Math.round(bmax*10)/10,dip,el_temp_c:elTe===null?null:Math.round(elTe),
  restricted:!!(dip&&dip.b_k<=0.5)||(elTe!==null&&elTe>-10)};
}

/**
 * 100 hPa mixed-layer parcel with MetPy's convention for CIN: the environment inside the mixed layer is replaced by the
 * parcel's own starting state (MetPy mixed_layer_cape_cin), so CIN is counted from the top of the layer. Version 2's
 * mixed-layer values (environment kept) are preserved for comparison.
 */
export function mixedLayerMetpy(prof){
 const G=prof._grid,top=prof.p_sfc_hpa-100;if(!G||G.p.at(-1)>=top)return null;
 let th=0,r=0,w=0;
 for(let j=0;j<G.p.length-1;j++){const a=G.p[j],b=G.p[j+1];if(a<=top)break;const lo=Math.max(b,top),dp=a-lo;
  const ta=(G.t[j]+273.15)*Math.pow(1000/a,KAPPA),tb=(G.t[j+1]+273.15)*Math.pow(1000/b,KAPPA);th+=(ta+tb)/2*dp;r+=(G.r[j]+G.r[j+1])/2*dp;w+=dp;}
 th/=w;r/=w;const T=th*Math.pow(prof.p_sfc_hpa/1000,KAPPA)-273.15,td=tdFromR(prof.p_sfc_hpa,r);if(td===null)return null;
 const sfc=prof.levels[0];
 const prof2={...prof,levels:[{...sfc,t:T,td:Math.min(td,T)},...prof.levels.slice(1).filter(l=>l.p<top)],_grid:undefined};
 const x=liftParcel(prof2,prof.p_sfc_hpa,T,Math.min(td,T));
 return {cape_jkg:x.cape_jkg,cin_jkg:x.cin_jkg,lcl_hpa:x.lcl_hpa,lfc_hpa:x.lfc_hpa,el_hpa:x.el_hpa,start_hpa:Math.round(prof.p_sfc_hpa),t_c:Math.round(T*10)/10,td_c:Math.round(td*10)/10,
  truncated:!!x.buoyant_at_top,no_lfc:x.no_lfc,samples:x.samples,method:'MetPy convention (mixed-layer environment replaced)'};
}

const cinClass=cin=>{const c=Math.abs(cin??0),t=S.cin_classes_jkg;return c<t[0]?0:c<t[1]?1:c<t[2]?2:3;};

/**
 * One hour, one point. phys: hourPhysicsV2 output (with .profile_obj, .parcels_full); ctx: lift ingredients and the
 * point's trend (previous hours). Returns the inhibition diagnostics and the initiation state (experimental).
 */
export function initiationHour(phys,ctx){
 const pc=phys.parcels_full,prof=phys.profile_obj;
 if(!pc?.ok||!prof?.ok)return {state:'unknown',cls:null,reason:'profile unavailable'};
 const mlm=mixedLayerMetpy(prof);
 const P={...pc.parcels,...(mlm?{ml:mlm}:{})},samples={...pc.samples,...(mlm?{ml:mlm.samples}:{})};
 const list=['sb','ml','mu'].filter(k=>P[k]).map(k=>({k,...P[k]}));
 const anyCape=Math.max(0,...list.map(x=>x.cape_jkg));
 // The easiest parcel to release: enough CAPE, least inhibition.
 const rel=list.filter(x=>x.cape_jkg>=S.releasable_cape_jkg).sort((a,b)=>Math.abs(a.cin_jkg)-Math.abs(b.cin_jkg))[0]||null;
 const sb=P.sb,mu=P.mu;
 const elevated=!!(mu&&mu.start_hpa<=prof.p_sfc_hpa-S.elevated.start_above_sfc_hpa&&mu.cape_jkg>=S.releasable_cape_jkg&&Math.abs(mu.cin_jkg)<S.elevated.max_cin_jkg
  &&(sb.no_lfc||Math.abs(sb.cin_jkg)>=S.elevated.min_sb_cin_jkg));
 const layers=stableLayers(prof),tc=convectiveTemperature(prof),moist=moistureProfile(prof,rel?.lcl_hpa??sb.lcl_hpa);
 const relKey=rel?.k??'sb',j0=prof._grid.p.findIndex(p=>Math.abs(p-(P[relKey].start_hpa))<=2.5);
 const ent=entrainingCape(prof,Math.max(0,j0));
 const above=rel?aboveLfc(samples[rel.k],rel.lfc_hpa,rel.el_hpa):{restricted:null};
 const inhibition=rel?cinClass(rel.cin_jkg):3;
 const t2=prof.levels[0].t,heatGap=tc?tc.tc_c-t2:null;
 // Lift available (each ingredient named, none decisive alone).
 const f=[];let F=0;
 const add=(w,why)=>{F+=w;f.push(why);};
 if(ctx.rain_signal)add(1.5,'model convective rain at this point');
 if(ctx.boundary)add(1,'wind-change boundary');
 if(ctx.ascent)add(1,'700 hPa ascent');
 if(heatGap!==null&&heatGap<=0.5)add(1,'surface at or above the convective temperature');else if(heatGap!==null&&heatGap<=2)add(0.5,'surface within 2 °C of the convective temperature');
 if(ctx.upslope)add(0.5,'easterly upslope flow onto the range');
 if(ctx.cin_weakening)add(0.5,'inhibition weakening over 3 h');
 if(ctx.moistening)add(0.5,'surface moistening over 3 h');
 if(ctx.cooling_aloft)add(0.5,'cooling at 500 hPa over 3 h');
 if(ctx.outflow)add(1,'outflow boundary from earlier model convection');
 const dry=(moist.rh_mean_lcl_500!==null&&moist.rh_mean_lcl_500<S.dry.rh_mean_min)||(ent.ratio!==null&&ent.ratio<S.dry.dilution_ratio_min);
 const restricted=above.restricted===true;
 let state,cls;
 if(anyCape<100){state='no instability';cls=0;}
 else if(elevated&&(sb.no_lfc||Math.abs(sb.cin_jkg)>=S.elevated.min_sb_cin_jkg)){state='elevated convection possible despite surface inhibition';cls=F>=1?2:1;}
 else if(!rel){state='convection suppressed';cls=0;}
 else{
  const margin=F-inhibition;
  const erosion=ctx.cin_weakening||(heatGap!==null&&heatGap<=2)||ctx.moistening||ctx.cooling_aloft||ctx.boundary||ctx.ascent;
  if(inhibition<=1&&margin>=1){state='initiation increasingly favourable';cls=F>=2.5?3:2;}
  else if(inhibition>=2&&erosion&&margin>=-1){state='potential cap erosion';cls=margin>=0?2:1;}
  else if(F>=0.5){state='convection possible but inhibited';cls=1;}
  else{state='convection suppressed';cls=0;}
 }
 const limits=[];
 if(restricted){limits.push(above.dip?`buoyancy cut by a stable layer near ${above.dip.p_hpa} hPa`:`equilibrium level warmer than −10 °C`);}
 if(dry)limits.push(`dry air aloft (mean RH ${moist.rh_mean_lcl_500 ?? '?'} % from cloud base to 500 hPa; entraining CAPE ${ent.ratio===null?'n/a':Math.round(ent.ratio*100)+' %'} of undiluted)`);
 if(cls!==null&&cls>=3&&(restricted||dry))cls=2; // deep, sustained convection less likely
 return {state,cls,inhibition,forcing:Math.round(F*10)/10,lift:f,limits,elevated,
  releasable:rel?{parcel:rel.k,cape_jkg:rel.cape_jkg,cin_jkg:rel.cin_jkg,lcl_hpa:rel.lcl_hpa,lfc_hpa:rel.lfc_hpa,el_hpa:rel.el_hpa,truncated:rel.truncated}:null,
  parcels:Object.fromEntries(list.map(x=>[x.k,{cape:x.cape_jkg,cin:x.cin_jkg,lcl:x.lcl_hpa,lfc:x.lfc_hpa,el:x.el_hpa,start:x.start_hpa}])),
  ml_stage4:pc.parcels.ml?{cape:pc.parcels.ml.cape_jkg,cin:pc.parcels.ml.cin_jkg}:null,
  convective_temperature:tc,heat_gap_c:heatGap===null?null:Math.round(heatGap*10)/10,stable_layers:layers,moisture:moist,entrainment:ent,above_lfc:above,
  levels_used:prof.levels.length-1,profile_note:prof.levels.length-1<8?'coarse profile: fewer than 8 levels above the ground':null};
}
export { cinClass };
