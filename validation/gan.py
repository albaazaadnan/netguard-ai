"""Replay Mohamed's saved run on the aligned splits. No training or generator needed."""
import json
import numpy as np
import pandas as pd
from dense import export, forward
from prepare import OUT, FEATURES, digest
from weights import Bundle, checked, tensors, HASHES

config = json.loads(checked('gan/threshold.json').read_text())
threshold = config['threshold']
assert config['score']=='1-D(x)' and config['percentile']==99
checkpoint = tensors('gan/gan.pt')
path = checked('gan/scaler.joblib')
with path.open('rb') as stream:
    scaler = Bundle(str(path),stream,True).load()
assert checkpoint['features']==FEATURES==scaler.feature_names_in_.tolist()
assert not scaler.clip and scaler.feature_range==(0,1) and scaler.n_samples_seen_==1140495
state = checkpoint['discriminator']
net = [(state[f'model.{i}.weight'],state[f'model.{i}.bias'],i!=15) for i in range(0,16,3)]
assert len(state)==12 and [w.shape[0] for w,_,_ in net]==[256,128,128,128,128,1]
session = export('gan',net,scaler)
report = dict(checkpoints={k:v for k,v in HASHES.items() if k.startswith('gan/')},
              onnx=digest(OUT/'gan.onnx'), thresholds={'gan':threshold}, splits={})
saved = np.load(checked('gan/binary_scores.npz'))
manifest = pd.read_parquet(OUT/'manifest.parquet',columns=['source','position','status','label'])
matrix = np.memmap(OUT/'inputs.f32',dtype='<f4',mode='r',shape=(len(manifest),len(FEATURES)))
for split,n in [('test',284675),('zeroday',887)]:
    rows = manifest[manifest.status==split].sort_values('position')
    assert np.array_equal(rows.position,np.arange(n))
    x = matrix[rows.source.to_numpy()]
    y = (rows.label.to_numpy()!='BENIGN').astype(int)
    original = saved['test'] if split=='test' else np.load(checked('gan/zeroday_scores.npy'))
    assert original.shape==(n,) and np.isfinite(original).all() and np.isfinite(x).all()
    preds,onnx = [],[]
    for start in range(0,n,4096):
        batch = np.ascontiguousarray(x[start:start+4096])
        normalized = batch * scaler.scale_ + scaler.min_
        preds.append(forward(net,normalized,'gan'))
        onnx.append(session.run(None,{'input':batch})[0].ravel())
    score = np.concatenate(preds)
    flags = score>threshold
    stats = dict(count=n,matrix=np.bincount(2*y+flags,minlength=4).reshape(2,2).tolist())
    for name,other in [('saved',original),('cpu',np.concatenate(onnx))]:
        stats[name] = dict(max_abs=float(np.max(abs(score-other))),
                           changed=int(np.sum(flags!=(other>threshold))))
    assert all(stats[k]['changed']==0 and stats[k]['max_abs']<=1e-6 for k in ('saved','cpu'))
    print(split,stats,flush=True)
    report['splits'][split] = {'gan':stats}
    x.tofile(OUT/(split+'.gan.bin'))
    score.tofile(OUT/(split+'.gan.scores'))
(OUT/'gan.json').write_text(json.dumps(report,indent=2))
