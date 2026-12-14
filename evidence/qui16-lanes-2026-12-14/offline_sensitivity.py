# Offline sensitivity analysis on lanes_extract.json (190 rows, D1 read 2026-12-14 ~05:15:46 UTC). No network.
import json,datetime as dt,math,random,collections,sys,hashlib
P=sys.argv[1]
raw=open(P,'rb').read(); print('sha256',hashlib.sha256(raw).hexdigest())
rows=json.loads(raw)['result'][0]['results']
D=lambda t:dt.datetime.fromtimestamp(t/1000,dt.UTC)
def ll(p,y): p=min(max(p,1e-6),1-1e-6); return -(y*math.log(p)+(1-y)*math.log(1-p))
coh=[]
for r in rows:
    if not r['lanes_json'] or r['realized_up'] not in (0,1): continue
    L=json.loads(r['lanes_json']); reg=[x for x in L['lanes'] if x['lane']=='regime'][0]
    if not reg.get('term'): continue
    r['L']=L; r['reg']=reg; coh.append(r)
print('cohort: resolved lane ticks with non-zero regime term, n=',len(coh))
def stats(rs):
    db=[(r['final_p_up']-r['realized_up'])**2-(r['baseline_p_up']-r['realized_up'])**2 for r in rs]
    dl=[ll(r['final_p_up'],r['realized_up'])-ll(r['baseline_p_up'],r['realized_up']) for r in rs]
    return len(rs),sum(db)/len(db),sum(dl)/len(dl)
n,b,l=stats(coh); print(f'FULL n={n} dBrier={b:+.4f} dLogLoss={l:+.4f}')
days=sorted({D(r['prediction_ts']).strftime('%Y-%m-%d') for r in coh})
print('\nLEAVE-ONE-DAY-OUT (day of prediction_ts, UTC)')
lodo=[]
for d in days:
    k=[r for r in coh if D(r['prediction_ts']).strftime('%Y-%m-%d')==d]
    rest=[r for r in coh if D(r['prediction_ts']).strftime('%Y-%m-%d')!=d]
    n2,b2,l2=stats(rest); _,bd,ld=stats(k); up=sum(r['realized_up'] for r in k)
    lodo.append(b2); print(f' omit {d}: day n={len(k)} day_dBrier={bd:+.4f} realised_up={up}/{len(k)} | rest n={n2} dBrier={b2:+.4f} dLogLoss={l2:+.4f}')
print(f' LODO dBrier range {min(lodo):+.4f} .. {max(lodo):+.4f}; all >0: {all(x>0 for x in lodo)}')
# day-level: per-day mean diff, sign test
dm=[stats([r for r in coh if D(r['prediction_ts']).strftime('%Y-%m-%d')==d])[1] for d in days]
pos=sum(1 for x in dm if x>0); print(f' days with dBrier>0: {pos}/{len(dm)}; two-sided sign-test p = {sum(math.comb(len(dm),k) for k in range(len(dm)+1) if abs(k-len(dm)/2)>=abs(pos-len(dm)/2))/2**len(dm):.3f}')
# tick vs day-block bootstrap
random.seed(7)
def boot(blocks,B=10000):
    out=[]
    for _ in range(B):
        s=random.choices(blocks,k=len(blocks)); x=[v for bl in s for v in bl]; out.append(sum(x)/len(x))
    out.sort(); return out[int(.025*B)],out[int(.975*B)]
dif=lambda r:(r['final_p_up']-r['realized_up'])**2-(r['baseline_p_up']-r['realized_up'])**2
print('\nDEPENDENCE')
print(' tick bootstrap 95%',[round(x,4) for x in boot([[dif(r)] for r in coh])])
print(' day-block bootstrap 95%',[round(x,4) for x in boot([[dif(r) for r in coh if D(r['prediction_ts']).strftime('%Y-%m-%d')==d] for d in days])])
ts=sorted(r['prediction_ts'] for r in coh); gaps=collections.Counter(round((b-a)/3.6e6) for a,b in zip(ts,ts[1:]))
print(' spacing between ticks (h):',dict(gaps),'-> each 24h outcome window overlaps up to', round(24/3)-1,'neighbours')
# 09:00 origins
org=[r for r in coh if D(r['prediction_ts']).hour==9]
n3,b3,l3=stats(org); print(f' daily 09:00 origin cohort (guard basis, served final): n={n3} dBrier={b3:+.4f} dLogLoss={l3:+.4f}; non-overlapping')
print('  origins:',[(D(r['prediction_ts']).strftime('%m-%d'),r['realized_up'],round(dif(r),4)) for r in org])
print('  origin bootstrap 95%',[round(x,4) for x in boot([[dif(r)] for r in org])])
# proposed vs applied
print('\nPROPOSED -> APPLIED (all lane rows with non-zero regime would_term, resolved or not)')
allr=[]
for r in rows:
    if not r['lanes_json']: continue
    L=json.loads(r['lanes_json']); reg=[x for x in L['lanes'] if x['lane']=='regime'][0]
    if not reg.get('would_term') and not reg.get('term'): continue
    allr.append((r,L,reg))
C=collections.Counter(); red=[]
for r,L,reg in allr:
    p0=r['baseline_p_up']; prop=(reg.get('p_a') or p0)-p0; wt=reg.get('would_term') or 0; t=reg.get('term') or 0; ap=r['applied'] or 0
    st=('lane_term_0' if t==0 else 'flip_capped' if L.get('flip_capped') else 'total_capped' if L.get('total_capped') else 'other_lane_added' if abs(ap-t)>1e-6 else 'applied_as_proposed')
    if abs(wt-prop)>1e-6: C['lane_cap_reduced_proposal']+=1
    C[st]+=1; red.append((abs(prop),abs(wt),abs(t),abs(ap)))
print(' n=',len(allr),dict(C))
m=lambda i:sum(x[i] for x in red)/len(red)
print(f' mean |delta|: proposed p_a-p0 {m(0):.4f} -> lane would_term {m(1):.4f} -> lane term {m(2):.4f} -> applied {m(3):.4f}')
print(' guard field sample:',json.dumps(allr[0][2].get('guard'))[:300])
print(' basis counts',collections.Counter(reg.get('basis') for _,_,reg in allr), 'train_n_dir range',min(reg.get('train_n_dir') or 0 for _,_,reg in allr),max(reg.get('train_n_dir') or 0 for _,_,reg in allr))
for r,L,reg in allr:
    if L.get('flip_capped') or abs((r['applied'] or 0)-(reg.get('term') or 0))>1e-6:
        print('  ',D(r['prediction_ts']).strftime('%m-%d %H:%M'),'p0',r['baseline_p_up'],'p_a',round(reg.get('p_a') or 0,4),'term',reg.get('term'),'applied',r['applied'],'final',r['final_p_up'],L['reason'],'g',L['terms']['g'])
