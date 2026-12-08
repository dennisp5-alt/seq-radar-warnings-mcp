// Candidate engine (Stage 2, shadow only): parcel CAPE and CIN from a model's own pressure levels.
//
// What this is: an APPROXIMATE parcel calculation on the handful of levels Open-Meteo supplies (2 m, then
// 850/700/600/500/400/300 hPa where above ground). The environment is interpolated linearly in ln p between
// those levels and the parcel is lifted on a 5 hPa grid. Terrain is handled explicitly: the surface pressure is
// derived hypsometrically from the model's own lowest above-ground level, and any pressure level at or below
// the surface (below ground) is dropped, never used.
// What this is not: a full-resolution sounding. Inversions and moist layers between the supplied levels are
// invisible, so values carry sampling error (quantified against MetPy in tools/validate-parcel.py and
// test/candidate-parcel.test.js). The most-unstable value searches only the parcels at 2 m, 850 and 700 hPa:
// it is labelled approximate elevated-parcel CAPE, not a complete MUCAPE. Integration stops at the highest
// supplied level (300 hPa when requested); buoyancy above it is not counted, so CAPE is a lower bound there.
// Provider CAPE is never assumed to be surface-based: it is reported beside these values, with its own label.
export const PARCEL_VERSION=1;
const Rd=287.04,cp=1005.7,eps=0.622,Lv=2.501e6,g0=9.80665,KAPPA=Rd/cp;
const num=x=>x===null||x===undefined||x===''||!Number.isFinite(Number(x))?null:Number(x);
export const esat=tC=>6.112*Math.exp(17.67*tC/(tC+243.5));                 // hPa, Bolton (1980)
export const mixingRatio=(p,tdC)=>{const e=esat(tdC);return e>=p?null:eps*e/(p-e);}; // kg/kg
export const virtualK=(TK,r)=>TK*(1+r/eps)/(1+r);
export const LEVELS=Object.freeze([850,700,600,500,400,300]);

// Pseudo-adiabatic dT/dp (K per hPa) for a saturated parcel at T (K) and p (hPa).
function moistDTdp(TK,p){
 const es=esat(TK-273.15),rs=eps*es/(p-es);
 return (Rd*TK+Lv*rs)/(p*(cp+(Lv*Lv*rs*eps)/(Rd*TK*TK)));
}
// Pseudo-adiabat table, built once per isolate (about 2 ms): T and saturated virtual temperature on the
// pseudo-adiabats with θw (parcel temperature at 1000 hPa) from −10 to 36 °C every 0.5 K, at every 5 hPa from
// 1100 to 100 hPa, by RK4 in 5 hPa steps. A parcel's moist ascent is then a lookup (bilinear; checked against
// MetPy in the tests). Parcels outside the table fall back to direct integration, never to extrapolation.
const TW0=-10,TW_STEP=0.5,NTW=93,P_HI=1100,P_STEP=5,NP=201;
let TT=null,TV=null;
function table(){
 if(TT)return;
 TT=new Float64Array(NTW*NP);TV=new Float64Array(NTW*NP);
 const rk4=(T,p,dp)=>{const k1=moistDTdp(T,p),k2=moistDTdp(T+k1*dp/2,p+dp/2),k3=moistDTdp(T+k2*dp/2,p+dp/2),k4=moistDTdp(T+k3*dp,p+dp);return T+(k1+2*k2+2*k3+k4)*dp/6;};
 const j1000=(P_HI-1000)/P_STEP;
 for(let a=0;a<NTW;a++){
  const put=(j,T)=>{const p=P_HI-j*P_STEP;TT[a*NP+j]=T;const rs=mixingRatio(p,T-273.15);TV[a*NP+j]=rs===null?T:virtualK(T,rs);};
  let T=TW0+a*TW_STEP+273.15;put(j1000,T);
  for(let j=j1000+1;j<NP;j++){T=rk4(T,P_HI-(j-1)*P_STEP,-P_STEP);put(j,T);}
  T=TW0+a*TW_STEP+273.15;
  for(let j=j1000-1;j>=0;j--){T=rk4(T,P_HI-(j+1)*P_STEP,P_STEP);put(j,T);}
 }
}
const rowOf=p=>{const j=Math.max(0,Math.min(NP-2,Math.floor((P_HI-p)/P_STEP)));const p1=P_HI-j*P_STEP;return {j,f:Math.log(p1/p)/Math.log(p1/(p1-P_STEP))};};
function lookup(arr,a,row){
 const ai=Math.max(0,Math.min(NTW-2,Math.floor(a))),fa=a-ai,j=row.j,f=row.f;
 const v=k=>arr[k*NP+j]+(arr[k*NP+j+1]-arr[k*NP+j])*f;
 return v(ai)+(v(ai+1)-v(ai))*fa;
}
// Fractional θw index of the pseudo-adiabat through (T K, p hPa), or null outside the table.
export function thetaWIndex(TK,p){
 table();const row=rowOf(p);
 let lo=0,hi=NTW-1;
 if(lookup(TT,lo,row)>TK||lookup(TT,hi,row)<TK)return null;
 for(let k=0;k<24;k++){const m=(lo+hi)/2;if(lookup(TT,m,row)>TK)hi=m;else lo=m;}
 return (lo+hi)/2;
}

// LCL temperature (K) from T and Td (K), Bolton (1980) eq. 15, and its pressure from Poisson's equation.
export function lcl(TK,TdK,p){
 const Tl=1/(1/(TdK-56)+Math.log(TK/TdK)/800)+56;
 return {T:Tl,p:p*Math.pow(Tl/TK,1/KAPPA)};
}

// Builds the environmental profile for one hour at one point.
// h: Open-Meteo hourly arrays; i: hour index; elevation: model grid elevation (m).
export function buildProfile(h,i,elevation){
 const g=k=>num(h[k]?.[i]);
 const elev=num(elevation),t2=g('temperature_2m'),td2=g('dew_point_2m');
 const lv=LEVELS.map(p=>({p,t:g('temperature_'+p+'hPa'),td:g('dew_point_'+p+'hPa'),z:g('geopotential_height_'+p+'hPa')}));
 const notes=[];
 if(elev===null||t2===null||td2===null)return {ok:false,reason:'missing 2 m temperature, dew point or grid elevation'};
 // Lowest level with height and temperature that lies above the ground.
 const above=lv.filter(l=>l.t!==null&&l.z!==null&&l.z>elev+20);
 const below=lv.filter(l=>l.z!==null&&l.z<=elev+20).map(l=>l.p);
 if(below.length)notes.push('below ground, not used: '+below.join(', ')+' hPa');
 if(!above.length)return {ok:false,reason:'no pressure level with temperature and height above the ground'};
 const ref=above[0];
 // Hypsometric surface pressure from the reference level: mean virtual temperature of the layer from the
 // 2 m and reference-level values (dew point where available).
 const r2=mixingRatio(900,td2)??0,rr=ref.td!==null?(mixingRatio(ref.p,ref.td)??0):0;
 const tvMean=(virtualK(t2+273.15,r2)+virtualK(ref.t+273.15,rr))/2;
 const pSfc=ref.p*Math.exp(g0*(ref.z-elev)/(Rd*tvMean));
 // Profile levels: surface, then every above-ground level with a temperature, in descending pressure.
 const levels=[{p:pSfc,t:t2,td:Math.min(td2,t2),z:elev,src:'2 m'}];
 for(const l of above)if(l.p<pSfc-5)levels.push({p:l.p,t:l.t,td:l.td!==null?Math.min(l.td,l.t):null,z:l.z,src:l.p+' hPa'});
 const missingT=LEVELS.filter(p=>!above.some(l=>l.p===p)&&!below.includes(p));
 if(missingT.length)notes.push('no temperature or height at '+missingT.join(', ')+' hPa');
 const topTd=levels.filter(l=>l.td!==null).at(-1);
 return {ok:true,elevation_m:elev,p_sfc_hpa:pSfc,levels,top_hpa:levels.at(-1).p,top_dew_point_hpa:topTd.p,notes,
  p_sfc_method:'hypsometric from '+ref.p+' hPa height and the 2 m to '+ref.p+' hPa mean virtual temperature'};
}

// Environment on a fixed grid: the surface pressure, then every multiple of 5 hPa below it, then the top.
// Temperature linear in ln p between profile levels; mixing ratio linear in ln p where dew points exist and
// tapering to zero above the highest dew point (stated in the result). Computed once per profile and shared by
// every parcel, so 850 and 700 hPa (multiples of 5) are exact grid points for the elevated parcels.
const ROWS=new Map(),LN=new Map();
const rowCached=p=>{let r=ROWS.get(p);if(!r){r=rowOf(p);if(p%5===0)ROWS.set(p,r);}return r;};
const lnCached=p=>{let v=LN.get(p);if(v===undefined){v=Math.log(p);if(p%5===0)LN.set(p,v);}return v;};
function envGrid(prof){
 if(prof._grid)return prof._grid;
 const L=prof.levels.map(l=>({p:l.p,t:l.t,ln:Math.log(l.p),r:l.td!==null?mixingRatio(l.p,l.td):null}));
 const ps=[prof.p_sfc_hpa];
 for(let p=Math.floor((prof.p_sfc_hpa-0.5)/5)*5;p>prof.top_hpa;p-=5)ps.push(p);
 ps.push(prof.top_hpa);
 const n=ps.length,t=new Float64Array(n),r=new Float64Array(n),tv=new Float64Array(n),rows=new Array(n);
 let k=0;
 for(let j=0;j<n;j++){
  const p=ps[j];
  while(k<L.length-2&&p<L[k+1].p)k++;
  const a=L[k],b=L[k+1],f=(a.ln-lnCached(p))/(a.ln-b.ln);
  t[j]=a.t+(b.t-a.t)*f;
  r[j]=a.r!==null&&b.r!==null?a.r+(b.r-a.r)*f:a.r!==null?Math.max(0,a.r*(1-f)):0;
  tv[j]=virtualK(t[j]+273.15,r[j]);rows[j]=rowCached(p);
 }
 prof._grid={p:ps,t,r,tv,rows};
 return prof._grid;
}

// Lifts a parcel from (p0, T0, Td0) through the profile; returns CAPE, CIN, LCL, LFC, EL and buoyancy samples.
// p0 must be a grid pressure (the surface, or 850/700 hPa). virtual: virtual-temperature correction (default).
export function liftParcel(prof,p0,t0C,td0C,{virtual=true}={}){
 const G=envGrid(prof);
 let j0=G.p.findIndex(p=>Math.abs(p-p0)<1e-6);
 if(j0<0)j0=G.p.findIndex(p=>p<=p0);
 const T0=t0C+273.15,Td0=Math.min(td0C,t0C)+273.15;
 const r0=mixingRatio(p0,Td0-273.15)??0;
 const L=lcl(T0,Td0,p0);
 let Tm=null,Td=0,pd=0;const samples=[];
 for(let j=j0;j<G.p.length;j++){
  const p=G.p[j];let Tp,rp;
  if(p>=L.p){Tp=T0*Math.pow(p/p0,KAPPA);rp=r0;}
  else if(Tm!==false){
   if(Tm===null){Tm=thetaWIndex(L.T,L.p);if(Tm===null){Tm=false;Td=L.T;pd=L.p;}}
   if(Tm!==false){Tp=lookup(TT,Tm,G.rows[j]);const tv=lookup(TV,Tm,G.rows[j]);
    const Te=G.t[j]+273.15;samples.push({p,b:virtual?tv-G.tv[j]:Tp-Te,Tp:Tp-273.15,Te:G.t[j]});continue;}
  }
  if(Tm===false&&p<L.p){ // outside the table: direct RK2 integration
   const n=Math.max(1,Math.ceil((pd-p)/2.5)),dp=(p-pd)/n;
   for(let q=0;q<n;q++){const k1=moistDTdp(Td,pd);Td+=moistDTdp(Td+k1*dp/2,pd+dp/2)*dp;pd+=dp;}
   Tp=Td;rp=mixingRatio(p,Tp-273.15)??0;
  }
  const Te=G.t[j]+273.15;
  const b=virtual?virtualK(Tp,rp)-G.tv[j]:Tp-Te;
  samples.push({p,b,Tp:Tp-273.15,Te:G.t[j]});
 }
 // Integration follows MetPy's cape_cin conventions: zero crossings are inserted (linear in ln p); the LFC is
 // the first rise to positive buoyancy at or above the LCL (the LCL itself when already buoyant there); the EL is
 // the last fall to negative buoyancy above the LFC, or the top of the data when still buoyant there; CAPE is
 // the integral of buoyancy between LFC and EL; CIN the integral between the start and the LFC (never positive).
 const xs=[],ys=[];
 for(let k=0;k<samples.length;k++){
  const a=samples[k];
  if(k>0){const c=samples[k-1];if((c.b<0&&a.b>0)||(c.b>0&&a.b<0)){const f=c.b/(c.b-a.b);xs.push(c.p*Math.exp(-f*Math.log(c.p/a.p)));ys.push(0);}}
  xs.push(a.p);ys.push(a.b);
 }
 const lx=xs.map(Math.log);
 const yAt=(k,lp)=>ys[k]+(ys[k+1]-ys[k])*(lx[k]-lp)/(lx[k]-lx[k+1]);
 const integ=(hi,lo)=>{const lh=Math.log(hi),ll=Math.log(lo);let s2=0;
  for(let k=0;k<xs.length-1;k++){
   if(xs[k+1]>=hi||xs[k]<=lo)continue;
   const a1=xs[k]>hi?lh:lx[k],a2=xs[k+1]<lo?ll:lx[k+1];
   const y1=xs[k]>hi?yAt(k,lh):ys[k],y2=xs[k+1]<lo?yAt(k,ll):ys[k+1];
   s2+=(y1+y2)/2*(a2-a1)*-1;}
  return Rd*s2;};
 let lfc=null;
 const atLcl=xs.findIndex(p=>p<=L.p);
 if(atLcl>=0){
  if(ys[atLcl]>0)lfc=L.p; // already buoyant at the LCL: the LFC is the LCL (as MetPy)
  else for(let k=atLcl;k<xs.length-1;k++)if(ys[k]<=0&&ys[k+1]>0){lfc=ys[k]===0?xs[k]:xs[k+1];break;}
 }
 let el=null,buoyantTop=false;
 if(lfc!==null){
  buoyantTop=ys.at(-1)>0;
  if(buoyantTop)el=xs.at(-1);
  else for(let k=xs.length-1;k>0;k--)if(xs[k]<lfc&&ys[k]<=0&&ys[k-1]>0){el=xs[k];break;}
  if(el===null)el=xs.at(-1);
 }
 const cape=lfc!==null?Math.max(0,integ(lfc,el)):0;
 // No LFC: no CAPE, and CIN is reported as 0 with no_lfc true (MetPy's convention), never as a cap.
 const cin=lfc!==null?Math.min(0,integ(p0,lfc)):0;
 return {cape_jkg:Math.round(cape),cin_jkg:Math.round(cin),
  lcl_hpa:Math.round(L.p),lfc_hpa:lfc!==null?Math.round(lfc):null,el_hpa:lfc!==null&&!buoyantTop?Math.round(el):null,
  buoyant_at_top:buoyantTop,no_lfc:lfc===null,top_hpa:prof.top_hpa,samples};
}

// Parcels for one hour: surface-based, an approximate 100 hPa mixed layer, and elevated parcels starting at
// 850 and 700 hPa where those levels are above ground and have a dew point. The profile is built once; the
// most-unstable parcel's buoyancy samples are kept (not stored) for the hail-growth-zone check.
export function parcels(h,i,elevation,{virtual=true,prof=null}={}){
 prof=prof||buildProfile(h,i,elevation);
 if(!prof.ok)return {ok:false,reason:prof.reason};
 const sfc=prof.levels[0],P={},S={};
 const keep=(k,r,extra)=>{const {samples,...rest}=r;S[k]=samples;P[k]={...rest,...extra};};
 keep('sb',liftParcel(prof,sfc.p,sfc.t,sfc.td,{virtual}),{start_hpa:Math.round(sfc.p),label:'surface-based (2 m)'});
 const ml=prof.levels.filter(l=>l.p>=sfc.p-100&&l.td!==null);
 if(ml.length>=2){
  const th=ml.reduce((s2,l)=>s2+(l.t+273.15)*Math.pow(1000/l.p,KAPPA),0)/ml.length;
  const rm=ml.reduce((s2,l)=>s2+mixingRatio(l.p,l.td),0)/ml.length;
  const T=th*Math.pow(sfc.p/1000,KAPPA)-273.15;
  const e=rm*sfc.p/(eps+rm),x=Math.log(e/6.112),td=243.5*x/(17.67-x);
  keep('ml',liftParcel(prof,sfc.p,T,Math.min(td,T),{virtual}),{start_hpa:Math.round(sfc.p),label:'approximate mixed layer (2 m and levels within 100 hPa)',levels_mixed:ml.map(l=>l.src)});
 }
 for(const p of [850,700]){
  const l=prof.levels.find(x=>x.p===p);
  if(l&&l.td!==null)keep('e'+p,liftParcel(prof,l.p,l.t,l.td,{virtual}),{start_hpa:p,label:'elevated parcel from '+p+' hPa'});
 }
 const best=Object.keys(P).reduce((a,b)=>P[b].cape_jkg>P[a].cape_jkg?b:a);
 return {ok:true,version:PARCEL_VERSION,p_sfc_hpa:Math.round(prof.p_sfc_hpa*10)/10,top_hpa:prof.top_hpa,integrated_to_hpa:prof.top_hpa,
  truncated:Object.values(P).some(x=>x.buoyant_at_top),profile_notes:prof.notes,parcels:P,
  mu_approx:{...P[best],parcel:best,label:'approximate elevated-parcel CAPE: most unstable of the parcels at 2 m, 850 and 700 hPa (not a complete MUCAPE)'},
  mu_samples:S[best]};
}
// Buoyancy (K) of the most unstable parcel at the given pressures (from parcels()), with the environment there.
export function buoyancyFrom(pc,pressures){
 if(!pc?.ok)return null;
 const s=pc.mu_samples;
 return {start_hpa:pc.mu_approx.start_hpa,values:pressures.map(p=>{const x=s.find(v=>Math.abs(v.p-p)<1e-6);return {p,b:x?x.b:null,te:x?x.Te:null};})};
}
// Precipitable water (mm) integrated from the surface to the highest level with a dew point. Approximate:
// moisture above that level is not counted (normally small above 500 hPa), stated in `top_hpa`.
export function precipitableWater(h,i,elevation,prof=null){
 prof=prof||buildProfile(h,i,elevation);if(!prof.ok)return null;
 const L=prof.levels.filter(l=>l.td!==null);
 if(L.length<3)return null;
 let w=0;
 for(let k=0;k<L.length-1;k++){
  const a=L[k],b=L[k+1];
  // Integrate on 5 hPa steps with mixing ratio linear in ln p (specific humidity ≈ mixing ratio here).
  const n=Math.max(1,Math.ceil((a.p-b.p)/5));
  for(let s=0;s<n;s++){
   const p1=a.p-(a.p-b.p)*s/n,p2=a.p-(a.p-b.p)*(s+1)/n;
   const q=p=>{const f=Math.log(a.p/p)/Math.log(a.p/b.p);const ra=mixingRatio(a.p,a.td),rb=mixingRatio(b.p,b.td);const r=ra+(rb-ra)*f;return r/(1+r);};
   w+=(q(p1)+q(p2))/2*(p1-p2)*100/g0;
  }
 }
 return {mm:Math.round(w*10)/10,top_hpa:L.at(-1).p,method:'integrated specific humidity from 2 m to '+L.at(-1).p+' hPa (model levels); moisture above not counted'};
}
