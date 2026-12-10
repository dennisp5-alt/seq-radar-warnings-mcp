"""Stage 4 parcel validation against MetPy, on COMPLETE and MODEL-SAMPLED reference profiles.

Run: python3 -I tools/validate-parcel-v2.py   (needs metpy) -> test/fixtures/candidate/metpy-v2-reference.json
Then: node tools/validate-parcel-v2.mjs        -> docs/PARCEL_VALIDATION_V2.md (JS v1 and v2 against these references)

Complete profiles: six observed radiosonde soundings (MetPy test data, test/fixtures/candidate/soundings) and the
Weisman-Klemp (1982) analytic sounding at sea level and at 690 m (Toowoomba). For each profile:
  complete      MetPy surface-based, 100 hPa mixed-layer and most-unstable (300 hPa) CAPE/CIN on every reported level;
  sampled_v2    the profile reduced to what Open-Meteo supplies for Stage 4 (surface pressure, 2 m, and 1000-100 hPa
                pressure levels above ground; dew point where the sounding has it), on the same 5 hPa ln-p grid the JS
                code uses, then MetPy on that grid (checks the JS algorithm independently of sampling);
  sampled_v1    the Stage 3 sampling (2 m, 850-300 hPa, dew point to 500 hPa) for comparison.
"""
import json, math, os, numpy as np
import metpy.calc as mpcalc
from metpy.units import units

HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE)
SND=os.path.join(ROOT,'test/fixtures/candidate/soundings')
G=9.80665; RD=287.04; CP=1005.7; EPS=0.622; KAPPA=RD/CP
V2=[1000,975,950,925,900,850,800,700,600,500,400,300,250,200,150,100]
V1=[850,700,600,500,400,300]
def esat(tc): return 6.112*np.exp(17.67*tc/(tc+243.5))
def rmix(p,td): e=esat(td); return EPS*e/(p-e)
def td_from_r(p,r): e=r*p/(EPS+r); x=np.log(e/6.112); return 243.5*x/(17.67-x)

def read_wyoming(path):
    P,Z,T,TD=[],[],[],[]
    for line in open(path):
        try: p=float(line[0:7]); z=float(line[7:14])
        except ValueError: continue
        t=line[14:21].strip(); td=line[21:28].strip()
        if not t: continue
        P.append(p); Z.append(z); T.append(float(t)); TD.append(float(td) if td else np.nan)
    P,Z,T,TD=map(np.array,(P,Z,T,TD)); o=np.argsort(-P)
    return P[o],Z[o],T[o],TD[o]

def wk82(zs=0.0, qv0=0.014, dz=10.0, ztop=17500.0):
    th0,thtr,ztr,ttr=300.0,343.0,12000.0,213.0
    z=np.arange(0,ztop+dz,dz)
    th=np.where(z<=ztr, th0+(thtr-th0)*(z/ztr)**1.25, thtr*np.exp(G/(CP*ttr)*(z-ztr)))
    rh=np.where(z<=ztr, 1-0.75*(z/ztr)**1.25, 0.25)
    p=np.empty_like(z); p[0]=1000.0; t=np.empty_like(z); r=np.empty_like(z)
    for k in range(len(z)):
        if k>0:
            tv=t[k-1]*(1+r[k-1]/EPS)/(1+r[k-1]); p[k]=p[k-1]*math.exp(-G*dz/(RD*tv))
        t[k]=th[k]*(p[k]/1000.0)**KAPPA
        rs=EPS*esat(t[k]-273.15)/(p[k]-esat(t[k]-273.15)); r[k]=min(qv0, rh[k]*rs)
    m=(z>=zs)&(np.arange(len(z))%20==0); m[np.argmax(z>=zs)]=True   # every 200 m, from the surface
    tc=t[m]-273.15; return p[m],z[m],tc,td_from_r(p[m],r[m])

def interp_lnp(P,X,pq):
    ok=~np.isnan(X);
    if pq>P[ok][0] or pq<P[ok][-1]: return None
    return float(np.interp(math.log(pq),np.log(P[ok][::-1]),X[ok][::-1]))

def sampled(P,Z,T,TD,levels,surface_pressure):
    """Open-Meteo-shaped single hour: 2 m = lowest report; levels above ground; dew point only where reported."""
    h={'time':['2026-01-01T00:00'],'temperature_2m':[float(T[0])],'dew_point_2m':[float(TD[0])]}
    if surface_pressure: h['surface_pressure']=[float(P[0])]
    for lv in levels:
        if lv>=P[0]: continue
        t=interp_lnp(P,T,lv); z=interp_lnp(P,Z,lv)
        if t is None or z is None: continue
        h[f'temperature_{lv}hPa']=[round(t,2)]; h[f'geopotential_height_{lv}hPa']=[round(z,1)]
        td=interp_lnp(P,TD,lv)
        if td is not None and (levels is V2 or lv>=500): h[f'dew_point_{lv}hPa']=[round(td,2)]
    return h

def js_grid(h,elev,levels):
    """The environment the JS code builds: surface, then levels above it, linear in ln p (T and mixing ratio)."""
    g=lambda k:(h.get(k) or [None])[0]
    ps=g('surface_pressure')
    L=[]
    for lv in levels:
        t,z=g(f'temperature_{lv}hPa'),g(f'geopotential_height_{lv}hPa')
        if t is None or z is None or z<=elev: continue
        L.append((lv,t,g(f'dew_point_{lv}hPa'),z))
    if ps is None:  # Stage 3 hypsometric estimate from the lowest above-ground level
        lv,t,td,z=next(x for x in L if x[3]>elev+20)
        r2=rmix(900,g('dew_point_2m')); rr=rmix(lv,td) if td is not None else 0
        tv=((g('temperature_2m')+273.15)*(1+r2/EPS)/(1+r2)+(t+273.15)*(1+rr/EPS)/(1+rr))/2
        ps=lv*math.exp(G*(z-elev)/(RD*tv))
    prof=[(ps,g('temperature_2m'),min(g('dew_point_2m'),g('temperature_2m')))]+[(lv,t,td) for lv,t,td,z in L if lv<ps-5]
    pp=np.array([x[0] for x in prof]); tt=np.array([x[1] for x in prof])
    rr=np.array([rmix(x[0],min(x[2],x[1])) if x[2] is not None else np.nan for x in prof])
    grid=[ps]+list(range(int(math.floor((ps-0.5)/5)*5),int(pp[-1]),-5))+[pp[-1]]
    gp=np.array(grid,float); lp=np.log(gp)
    gt=np.interp(-lp,-np.log(pp),tt)
    ok=~np.isnan(rr); top_r=pp[ok][-1]
    gr=np.where(gp>=top_r, np.interp(-lp,-np.log(pp[ok]),rr[ok]), 0.0)
    # Above the highest dew point the JS code tapers the mixing ratio to zero over one level interval.
    above=pp[pp<top_r]
    if len(above):
        nxt=above[0]; f=(np.log(top_r)-lp)/(np.log(top_r)-np.log(nxt))
        gr=np.where((gp<top_r)&(gp>=nxt), rr[ok][-1]*np.clip(1-f,0,1), gr)
    gr=np.maximum(gr,1e-7)
    return gp,gt,td_from_r(gp,gr)

def metpy_all(p,t,td):
    P=p*units.hPa; T=t*units.degC; TD=td*units.degC
    sb=mpcalc.surface_based_cape_cin(P,T,TD)
    ml=mpcalc.mixed_layer_cape_cin(P,T,TD,depth=100*units.hPa)
    mu=mpcalc.most_unstable_cape_cin(P,T,TD,depth=300*units.hPa)
    f=lambda x:[round(float(x[0].m)),round(float(x[1].m))]
    return {'sb':f(sb),'ml':f(ml),'mu':f(mu),'top_hpa':round(float(p[-1]),1)}

def main():
    cases=[]
    for fn in sorted(os.listdir(SND)):
        if not fn.endswith('.txt'): continue
        P,Z,T,TD=read_wyoming(os.path.join(SND,fn))
        ok=~np.isnan(TD); cases.append((fn.replace('.txt',''),P[ok],Z[ok],T[ok],TD[ok],P,Z,T,TD))
    for name,zs in [('wk82_sea_level',0.0),('wk82_690m',690.0)]:
        p,z,t,td=wk82(zs); cases.append((name,p,z,t,td,p,z,t,td))
    out=[]
    for name,Pc,Zc,Tc,TDc,P,Z,T,TD in cases:
        elev=float(Z[0]); rec={'name':name,'elevation_m':elev,'surface_hpa':float(P[0])}
        rec['complete']=metpy_all(Pc,Tc,TDc)
        for key,levels,sp in [('sampled_v2',V2,True),('sampled_v1',V1,False)]:
            h=sampled(P,Z,T,TD,levels,sp); gp,gt,gtd=js_grid(h,elev,levels)
            rec[key]={'hourly':h,'metpy_on_grid':metpy_all(gp,gt,gtd)}
        out.append(rec)
    dst=os.path.join(ROOT,'test/fixtures/candidate/metpy-v2-reference.json')
    json.dump({'metpy':__import__('metpy').__version__,'cases':out},open(dst,'w'),indent=1)
    for r in out: print(r['name'],'complete',r['complete'],'v2grid',r['sampled_v2']['metpy_on_grid'])

if __name__=='__main__': main()
