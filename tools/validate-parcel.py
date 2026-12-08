"""Reference values for the candidate engine's parcel calculation (candidate/parcel.js), from MetPy.

Run: python3 -I tools/validate-parcel.py   (needs metpy; writes test/fixtures/candidate/metpy-reference.json)

Profiles: the Weisman and Klemp (1982) analytic convective sounding (a standard reference profile), at three
surface elevations (sea level, Toowoomba 690 m, and 1600 m so that 850 hPa is below ground), plus moister,
drier and nocturnal-inversion variants. For each profile three kinds of reference are produced:
  same_grid  - MetPy on exactly the environment the JS code sees (the model levels, interpolated linearly in
               ln p to 5 hPa); MetPy's cape_cin applies the virtual-temperature correction (env from its dew point, parcel from its mixing ratio), as the JS default does: checks the algorithm (LCL, moist ascent,
               LFC/EL, integration) independently of sampling;
  dense      - MetPy on the full 5 hPa analytic profile (surface-based CAPE/CIN and complete MUCAPE over the
               lowest 300 hPa): measures the sampling error of using model levels only.
The JS test compares against both and reports the sampling error; it does not hide it.
"""
import json, math, numpy as np
import metpy.calc as mpcalc
from metpy.units import units

G=9.80665; RD=287.04; CP=1005.7; EPS=0.622; KAPPA=RD/CP
def esat(tc): return 6.112*np.exp(17.67*tc/(tc+243.5))
def td_from_r(p,r):
    e=r*p/(EPS+r); x=np.log(e/6.112); return 243.5*x/(17.67-x)

def wk82(qv0=0.014, dz=10.0, ztop=12500.0):
    th0,thtr,ztr,ttr=300.0,343.0,12000.0,213.0
    z=np.arange(0,ztop+dz,dz)
    th=np.where(z<=ztr, th0+(thtr-th0)*(z/ztr)**1.25, thtr*np.exp(G/(CP*ttr)*(z-ztr)))
    rh=np.where(z<=ztr, 1-0.75*(z/ztr)**1.25, 0.25)
    p=np.empty_like(z); p[0]=1000.0; t=np.empty_like(z); r=np.empty_like(z)
    for k in range(len(z)):
        if k>0:
            tv=t[k-1]*(1+r[k-1]/EPS)/(1+r[k-1])
            p[k]=p[k-1]*math.exp(-G*dz/(RD*tv))
        t[k]=th[k]*(p[k]/1000.0)**KAPPA
        rs=EPS*esat(t[k]-273.15)/(p[k]-esat(t[k]-273.15))
        r[k]=min(qv0, rh[k]*rs)
    return z,p,t-273.15,r

def cool_lowest(z,t,r,p,zs,depth=1200.0,dt=9.0):
    t=t.copy(); r=r.copy()
    m=(z>=zs)&(z<=zs+depth)
    t[m]-=dt*(1-(z[m]-zs)/depth)
    rs=EPS*esat(t)/(p-esat(t)); r=np.minimum(r,rs*0.97)
    return t,r

def at_z(arr,z,zq): return float(np.interp(zq,z,arr))
def at_p(arr,p,pq): return float(np.interp(math.log(pq),np.log(p[::-1]),arr[::-1]))

def model_levels(z,p,t,r,zs):
    """What Open-Meteo would supply: 2 m (surface) and 850..300 hPa with heights; dew points to 500 hPa."""
    ps=at_z(p,z,zs); ts=at_z(t,z,zs); rs=at_z(r,z,zs)
    h={'temperature_2m':[round(ts,2)],'dew_point_2m':[round(float(td_from_r(ps,rs)),2)]}
    for lv in [850,700,600,500,400,300]:
        zz=at_p(z,p,lv)
        h[f'geopotential_height_{lv}hPa']=[round(zz,1)]
        h[f'temperature_{lv}hPa']=[round(at_p(t,p,lv),2)]
        if lv>=500: h[f'dew_point_{lv}hPa']=[round(float(td_from_r(lv,at_p(r,p,lv))),2)]
    return h

def js_like_grid(h,elev,start=None):
    """Rebuild the environment exactly as candidate/parcel.js does (hypsometric p_sfc, ln-p interpolation)."""
    t2=h['temperature_2m'][0]; td2=h['dew_point_2m'][0]
    lv=[(L,h[f'temperature_{L}hPa'][0],h.get(f'dew_point_{L}hPa',[None])[0],h[f'geopotential_height_{L}hPa'][0]) for L in [850,700,600,500,400,300]]
    above=[x for x in lv if x[3]>elev+20]
    ref=above[0]
    def mr(pp,td): e=esat(td); return EPS*e/(pp-e)
    def tv(T,rr): return T*(1+rr/EPS)/(1+rr)
    r2=mr(900,td2); rr=mr(ref[0],ref[2]) if ref[2] is not None else 0
    tvm=(tv(t2+273.15,r2)+tv(ref[1]+273.15,rr))/2
    ps=ref[0]*math.exp(G*(ref[3]-elev)/(RD*tvm))
    levels=[(ps,t2,min(td2,t2))]+[(x[0],x[1],(min(x[2],x[1]) if x[2] is not None else None)) for x in above if x[0]<ps-5]
    top=levels[-1][0]
    p0=ps if start is None else start
    grid=list(np.arange(p0,top,-5.0))+[top]
    T=[];R=[]
    for pp in grid:
        for k in range(len(levels)-1):
            a,b=levels[k],levels[k+1]
            if pp<=a[0]+1e-9 and pp>=b[0]-1e-9:
                f=math.log(a[0]/pp)/math.log(a[0]/b[0]); T.append(a[1]+(b[1]-a[1])*f)
                ra=mr(a[0],a[2]) if a[2] is not None else None; rb=mr(b[0],b[2]) if b[2] is not None else None
                if ra is not None and rb is not None: R.append(ra+(rb-ra)*f)
                elif ra is not None: R.append(max(0.0,ra*(1-f)))
                else: R.append(0.0)
                break
    return np.array(grid),np.array(T),np.array(R),ps,levels

def metpy_cape(p,t,td,start_idx=0):
    P=p[start_idx:]*units.hPa; T=t[start_idx:]*units.degC; TD=td[start_idx:]*units.degC
    prof=mpcalc.parcel_profile(P,T[0],TD[0]).to('degC')
    cape,cin=mpcalc.cape_cin(P,T,TD,prof)
    return round(float(cape.m)),round(float(cin.m))

cases=[]
base=wk82()
moist=wk82(qv0=0.016); dry=wk82(qv0=0.011)
specs=[('wk82_sea_level',base,0.0,False),('wk82_toowoomba_690m',base,690.0,False),('wk82_1600m_850_below_ground',base,1600.0,False),
       ('wk82_moist_690m',moist,690.0,False),('wk82_dry_690m',dry,690.0,False),('wk82_nocturnal_inversion_690m',base,690.0,True)]
for name,(z,p,t,r),zs,cool in specs:
    if cool: t,r=cool_lowest(z,t,r,p,zs)
    h=model_levels(z,p,t,r,zs)
    g,T,R,ps,levels=js_like_grid(h,zs)
    TD=np.array([float(td_from_r(pp,max(rr,1e-6))) for pp,rr in zip(g,R)])
    TD=np.minimum(TD,T)
    out={'name':name,'elevation_m':zs,'hourly':h,'p_sfc_hpa_js_method':round(ps,1)}
    # same-grid references (non-virtual): surface parcel and elevated parcels starting at 850/700 where above ground
    sg={'sb':metpy_cape(g,T,TD,0)}
    for L in (850,700):
        if L<ps-5 and h[f'geopotential_height_{L}hPa'][0]>zs+20:
            g2,T2,R2,_,_=js_like_grid(h,zs,start=float(L))
            TD2=np.minimum(np.array([float(td_from_r(pp,max(rr,1e-6))) for pp,rr in zip(g2,R2)]),T2)
            sg[f'e{L}']=metpy_cape(g2,T2,TD2,0)
    out['same_grid']=sg
    # dense truth from the analytic profile, from the surface up (5 hPa)
    m=z>=zs; pd=p[m]; td_=t[m]; rd=r[m]
    sel=np.r_[0,np.where(np.diff(np.floor(pd/5)))[0]+1]
    pd=pd[sel]; td_=td_[sel]; rd=rd[sel]
    keep=pd>=300; pd,td_,rd=pd[keep],td_[keep],rd[keep]
    tdd=np.minimum(np.array([float(td_from_r(pp,max(rr,1e-6))) for pp,rr in zip(pd,rd)]),td_)
    sbc,sbn=metpy_cape(pd,td_,tdd,0)
    mu=mpcalc.most_unstable_cape_cin(pd*units.hPa,td_*units.degC,tdd*units.degC,depth=300*units.hPa)
    out['dense_to_300hpa']={'sb':[sbc,sbn],'mucape_complete':[round(float(mu[0].m)),round(float(mu[1].m))]}
    cases.append(out)
    print(name, 'p_sfc', round(ps,1), 'same-grid', sg, 'dense', out['dense_to_300hpa'])
json.dump({'generated_by':'tools/validate-parcel.py','metpy':__import__('metpy').__version__,'cases':cases},
          open('test/fixtures/candidate/metpy-reference.json','w'),indent=1)
