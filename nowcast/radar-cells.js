// Radar cell identification and tracking: Stage 4 PROTOTYPE (owner-approved 10 Dec 2026). NOWCASTING ONLY.
//
// Kept apart from the independent pre-event forecast: nothing here is imported by the production engine or by
// either candidate engine (checked by test/radar-cells.test.js), and it writes nothing. Frames are processed in
// memory and discarded; no radar image is stored (no archiving without the source's permission). Only derived
// numbers (cell positions, sizes, intensities, motion) are returned to the caller, and the caller does not store
// them either until derived-feature retention is approved by the data owner.
//
// Input frame: {time_utc, width, height, km_per_px, radar:{x,y} (pixel of the radar), dbz: Float32Array (row-major,
// NaN = no data)}. Any source (BOM transparencies, RainViewer tiles) must first be decoded to reflectivity.
//
// Artefact protection, all reported (never silently dropped):
//  near_radar_gap  pixels within gap_km of the radar are "no data", never "no rain"; a cell touching the gap is
//                  flagged and its intensity treated as uncertain.
//  ring            echo arranged as an arc or ring centred on the radar (narrow spread of range, wide angular
//                  coverage) is classed as an artefact, e.g. the circular feature near Marburg on 9 Dec 2026.
//  stationary      pixels with echo in nearly every frame of the sequence and a component that does not move
//                  (ground clutter, anomalous propagation) are masked.
export const MARBURG={id:'IDR50',name:'Marburg',lat:-27.608,lon:152.539};
export const SETTINGS=Object.freeze({threshold_dbz:40,min_area_km2:8,gap_km:4,
 ring:{min_range_km:2,max_range_spread_frac:0.12,min_angle_deg:100},
 stationary:{min_frames:4,presence_frac:0.85,max_move_km:1.5},
 track:{max_speed_kmh:120,max_gap_min:20}});

const idx=(f,x,y)=>y*f.width+x;
const rangeKm=(f,x,y)=>Math.hypot(x-f.radar.x,y-f.radar.y)*f.km_per_px;
// Connected components (8-neighbour) of pixels at or above the threshold, outside the masks.
export function identifyCells(f,{threshold_dbz=SETTINGS.threshold_dbz,min_area_km2=SETTINGS.min_area_km2,gap_km=SETTINGS.gap_km,mask=null}={}){
 const seen=new Uint8Array(f.width*f.height),cells=[],px2=f.km_per_px*f.km_per_px;
 let gapPixels=0;
 for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++)if(rangeKm(f,x,y)<gap_km)gapPixels++;
 for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++){
  const i=idx(f,x,y);if(seen[i])continue;seen[i]=1;
  const v=f.dbz[i];if(!(v>=threshold_dbz)||rangeKm(f,x,y)<gap_km)continue;
  const stack=[[x,y]],pix=[];
  while(stack.length){const [cx,cy]=stack.pop();pix.push([cx,cy]);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=f.width||ny>=f.height)continue;
    const j=idx(f,nx,ny);if(seen[j])continue;
    if(f.dbz[j]>=threshold_dbz&&rangeKm(f,nx,ny)>=gap_km){seen[j]=1;stack.push([nx,ny]);}}}
  const area=pix.length*px2;if(area<min_area_km2)continue;
  let sw=0,sx=0,sy=0,mx=-Infinity,masked=0;const ranges=[],angles=[];let touchesGap=false;
  for(const [px,py] of pix){const d=f.dbz[idx(f,px,py)],w=Math.pow(10,d/10);sw+=w;sx+=px*w;sy+=py*w;mx=Math.max(mx,d);
   const r=rangeKm(f,px,py);ranges.push(r);angles.push(Math.atan2(py-f.radar.y,px-f.radar.x));
   if(r<gap_km+1.5*f.km_per_px)touchesGap=true;if(mask&&mask[idx(f,px,py)])masked++;}
  cells.push({x:sx/sw,y:sy/sw,area_km2:Math.round(area),max_dbz:Math.round(mx*10)/10,pixels:pix.length,
   ...ringTest(ranges,angles),stationary:masked>=0.5*pix.length,touches_gap:touchesGap,pix});
 }
 return {time_utc:f.time_utc,cells:cells.map(c=>({...c,artefact:c.ring?'ring':c.stationary?'stationary':null,intensity_uncertain:c.touches_gap})),
  no_data_km2:Math.round(gapPixels*px2),note:'near-radar gap is no data, not no rain'};
}
// An arc or ring centred on the radar: little spread in range, wide angular coverage.
export function ringTest(ranges,angles,R=SETTINGS.ring){
 const n=ranges.length,mean=ranges.reduce((a,b)=>a+b,0)/n;
 const sd=Math.sqrt(ranges.reduce((a,b)=>a+(b-mean)**2,0)/n);
 const bins=new Set(angles.map(a=>Math.floor(((a*180/Math.PI)+360)%360/5)));
 const cover=bins.size*5;
 return {range_km:Math.round(mean*10)/10,range_spread_frac:mean?Math.round(sd/mean*100)/100:null,angular_cover_deg:cover,
  ring:mean>=R.min_range_km&&sd/mean<=R.max_range_spread_frac&&cover>=R.min_angle_deg};
}
// Stationary echo mask from a sequence of frames (same grid), in memory only.
export function stationaryMask(frames,{threshold_dbz=SETTINGS.threshold_dbz,S=SETTINGS.stationary}={}){
 if(frames.length<S.min_frames)return {mask:null,pixels:0,note:'too few frames for a stationary-echo test'};
 const n=frames[0].width*frames[0].height,count=new Uint16Array(n);
 for(const f of frames)for(let i=0;i<n;i++)if(f.dbz[i]>=threshold_dbz)count[i]++;
 const mask=new Uint8Array(n);let px=0;
 for(let i=0;i<n;i++)if(count[i]>=S.presence_frac*frames.length){mask[i]=1;px++;}
 return {mask,pixels:px};
}
// Match cells between two times: nearest predicted position within the speed limit.
export function track(prev,cur,dtMin,{T=SETTINGS.track,km_per_px=1}={}){
 if(!prev||dtMin<=0||dtMin>T.max_gap_min)return cur.map(c=>({...c,motion:null}));
 const maxKm=T.max_speed_kmh*dtMin/60,used=new Set();
 return cur.map(c=>{
  let best=null;
  for(const [k,p] of prev.entries()){if(used.has(k))continue;
   const px=p.x+(p.motion?p.motion.dx_px_per_min*dtMin:0),py=p.y+(p.motion?p.motion.dy_px_per_min*dtMin:0);
   const d=Math.hypot(c.x-px,c.y-py)*km_per_px;if(d<=maxKm&&(!best||d<best.d))best={k,p,d};}
  if(!best)return {...c,motion:null,track_id:null};
  used.add(best.k);
  const dx=(c.x-best.p.x)/dtMin,dy=(c.y-best.p.y)/dtMin,kmh=Math.hypot(dx,dy)*km_per_px*60;
  const toward=(Math.atan2(dx,-dy)*180/Math.PI+360)%360; // grid y increases southward
  return {...c,track_id:best.p.track_id??best.k,motion:{dx_px_per_min:dx,dy_px_per_min:dy,speed_kmh:Math.round(kmh),toward_deg:Math.round(toward)}};
 });
}
// Whole sequence (oldest first): mask stationary echo, find cells, track, flag artefacts. Nothing is stored.
export function processSequence(frames,opts={}){
 const st=stationaryMask(frames,opts);
 let prev=null,prevT=null;const out=[];
 for(const f of frames){
  const id=identifyCells(f,{...opts,mask:st.mask});
  const real=id.cells.filter(c=>!c.artefact).map((c,k)=>({...c,track_id:prev?null:`${f.time_utc}#${k}`}));
  const t=prevT===null?0:(Date.parse(f.time_utc)-prevT)/60000;
  const tracked=track(prev,real,t,{km_per_px:f.km_per_px}).map((c,k)=>({...c,track_id:c.track_id??`${f.time_utc}#${k}`}));
  out.push({time_utc:f.time_utc,cells:tracked.map(({pix,...c})=>c),artefacts:id.cells.filter(c=>c.artefact).map(({pix,...c})=>c),no_data_km2:id.no_data_km2});
  prev=tracked;prevT=Date.parse(f.time_utc);
 }
 return {layer:'radar nowcast (prototype; not stored; separate from the pre-event forecast)',stationary_mask_pixels:st.pixels,frames:out};
}
// Time until a tracked cell's extrapolated centre passes within radius_km of a target pixel (straight line).
export function etaMinutes(cell,target,{radius_km=10,horizon_min=90,km_per_px=1}={}){
 if(!cell.motion)return null;
 for(let m=0;m<=horizon_min;m+=5){const x=cell.x+cell.motion.dx_px_per_min*m,y=cell.y+cell.motion.dy_px_per_min*m;
  if(Math.hypot(x-target.x,y-target.y)*km_per_px<=radius_km)return m;}
 return null;
}
