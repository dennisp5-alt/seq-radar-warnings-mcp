#!/bin/bash
# Is Open-Meteo's hourly ensemble precipitation a share of a 3-hour total, or the total repeated?
B="https://ensemble-api.open-meteo.com/v1/ensemble?latitude=-27.56056&longitude=151.95386&timezone=Australia%2FBrisbane&forecast_days=3&hourly=precipitation"
for m in ecmwf_ifs025_ensemble ncep_gefs_seamless icon_global_eps; do
  curl -sS -m 40 "$B&models=$m" -o /tmp/h.json
  curl -sS -m 40 "$B&models=$m&temporal_resolution=native" -o /tmp/n.json
  M=$m python3 - <<'PY'
import json,os
h=json.load(open('/tmp/h.json'));n=json.load(open('/tmp/n.json'))
def members(d):
    H=d.get('hourly',{});return H.get('time',[]),{k:v for k,v in H.items() if k.startswith('precipitation')}
th,mh=members(h);tn,mn=members(n)
print('==',os.environ['M'],'hourly steps',len(th),'native steps',len(tn),'native first times',tn[:3], h.get('reason') or n.get('reason') or '')
if not th or not tn: raise SystemExit
k=sorted(mh,key=lambda s:(len(s),s))[1] if len(mh)>1 else next(iter(mh))
print(' member',k)
idx={t:i for i,t in enumerate(th)}
shown=0
for j,t in enumerate(tn):
    v=mn[k][j]
    if v and v>0.05 and j>0:
        prev=tn[j-1]; i0=idx[prev]+1; i1=idx[t]
        hours=[mh[k][i] for i in range(i0,i1+1)]
        print(f'  native {t} = {v}  hourly {th[i0][11:16]}..{t[11:16]} = {hours} sum {round(sum(x or 0 for x in hours),2)}')
        shown+=1
        if shown>=4: break
tot_h=sum(x or 0 for x in mh[k]); tot_n=sum(x or 0 for x in mn[k])
print(f' 3-day total for this member: hourly sum {tot_h:.1f}  native sum {tot_n:.1f}')
PY
done
echo "== deterministic, for comparison"
D="https://api.open-meteo.com/v1/forecast?latitude=-27.56056&longitude=151.95386&timezone=Australia%2FBrisbane&forecast_days=3&hourly=precipitation&daily=precipitation_sum"
for m in ecmwf_ifs025 ncep_gfs_seamless dwd_icon_global; do
  curl -sS -m 40 "$D&models=$m" -o /tmp/d.json
  M=$m python3 -c "
import json,os;d=json.load(open('/tmp/d.json'));h=d.get('hourly',{}).get('precipitation') or [];s=d.get('daily',{}).get('precipitation_sum') or []
print(os.environ['M'],'hourly day sums',[round(sum(x or 0 for x in h[i*24:(i+1)*24]),1) for i in range(3)],'daily_sum',s,d.get('reason',''))
print('  first wet hours',[x for x in h if x][:12])"
done
