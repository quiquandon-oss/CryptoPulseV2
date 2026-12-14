# Row-level proposed -> applied path for every lane row with a non-zero regime would_term or term. Offline only.
import json,datetime as dt,collections,sys,csv
rows=json.load(open(sys.argv[1]))['result'][0]['results']
D=lambda t:dt.datetime.fromtimestamp(t/1000,dt.UTC).strftime('%Y-%m-%d %H:%M')
out=[];C=collections.Counter();X=collections.Counter()
for r in sorted(rows,key=lambda r:r['prediction_ts']):
    if not r['lanes_json']: continue
    L=json.loads(r['lanes_json']); reg=[x for x in L['lanes'] if x['lane']=='regime'][0]
    wt=reg.get('would_term') or 0; t=reg.get('term') or 0
    if not wt and not t: continue
    p0=r['baseline_p_up']; prop=(reg['p_a']-p0) if reg.get('p_a') is not None else None
    g=L['terms'].get('g') or 0; raw=L.get('raw'); tot=L.get('total'); ap=r['applied'] or 0
    lane_cap=prop is not None and abs(prop-wt)>1e-6
    guard_off=abs(wt-t)>1e-6
    nf=bool(L.get('flip_capped')); tc=bool(L.get('total_capped'))
    # regime share of applied: no-flip scales the combined total; LM rows have no no-flip in this set
    if ap==0 and (t or g): path='fully_blocked'
    elif nf: path='no_flip_partial'
    elif g: path='lm_added'
    elif abs(ap-t)<=1e-6: path='unchanged_lane_term'
    else: path='other'
    C[path]+=1; X[(path,'lane_cap' if lane_cap else 'no_lane_cap')]+=1
    if guard_off: X[('guard_or_direction_changed_term',)]+=1
    if tc: X[('total_capped',)]+=1
    out.append(dict(ts=D(r['prediction_ts']),p0=p0,p_a=reg.get('p_a'),proposed=round(prop,6) if prop is not None else None,
        lane_capped=wt,term=t,lm_g=g,raw=raw,total=tot,no_flip=nf,total_capped=tc,applied=ap,final=r['final_p_up'],
        realized_up=r['realized_up'],basis=reg.get('basis'),train_n_dir=reg.get('train_n_dir'),path=path,reason=L.get('reason')))
print('n',len(out)); print('paths',dict(C)); print('cross',dict(X))
w=csv.DictWriter(open(sys.argv[2],'w',newline=''),fieldnames=list(out[0])); w.writeheader(); w.writerows(out)
for o in out:
    if o['path']!='unchanged_lane_term': print(o['ts'],o['path'],'prop',o['proposed'],'capped',o['lane_capped'],'g',o['lm_g'],'applied',o['applied'],'final',o['final'])
