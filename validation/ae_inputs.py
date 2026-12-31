"""Recover raw AE inputs by actual source row. Never substitute XGBoost's cleaned columns."""
import json
import numpy as np
import pandas as pd
from prepare import ROOT, OUT, DAYS, FEATURES, digest

AE_FIELDS = ['id','Protocol'] + FEATURES[:-5]

if __name__ == '__main__':
    ref = pd.read_parquet(OUT/'manifest.parquet',columns=['day','record','id','status','position'])
    hashes = json.loads((OUT/'hashes.json').read_text())
    for name in ('test','zeroday'):
        n = int(ref.status.eq(name).sum())
        array = np.memmap(OUT/(name+'.ae'),dtype='<f8',mode='w+',shape=(n,83))
        array[:] = np.nan
        del array
    for day in DAYS:
        path = ROOT/'data'/(day+'.csv')
        assert digest(path)==hashes[path.name]
        part = ref[ref.day.eq(day)].reset_index(drop=True)
        print(day,flush=True)
        for frame in pd.read_csv(path,usecols=AE_FIELDS,chunksize=25000,low_memory=False):
            source = part.iloc[frame.index]
            assert np.array_equal(source.id,frame.id)
            assert np.array_equal(source.record,frame.index+1)
            for name in ('test','zeroday'):
                take = source.status.eq(name)
                dest = np.memmap(OUT/(name+'.ae'),dtype='<f8',mode='r+').reshape(-1,83)
                dest[source.loc[take,'position']] = frame.loc[take,AE_FIELDS].to_numpy()
                del dest
    for name in ('test','zeroday'):
        assert np.isfinite(np.memmap(OUT/(name+'.ae'),dtype='<f8',mode='r')).all()
