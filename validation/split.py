"""Reconstruct the original shuffled StratifiedGroupKFold, including legacy indexing."""
import json
import subprocess
import tempfile
from pathlib import Path
import numpy as np
import pandas as pd
from prepare import OUT, HERE, HOLD


def folds(data, k):
    labels, y, totals = np.unique(data.label.to_numpy(dtype=str),return_inverse=True,return_counts=True)
    assert len(labels) == 10
    _, first, inverse, sizes = np.unique(data.group.to_numpy(),return_index=True,
                                         return_inverse=True,return_counts=True)
    classes = y[first]
    assert (classes[inverse] == y).all()
    # 1.7.1 shuffles the count matrix without re-indexing group membership.
    order = np.random.RandomState(42).permutation(len(first))
    classes, sizes = classes[order], sizes[order]
    # Reuse the exact row std for identical count patterns.
    keys, mapping = np.unique(sizes*10+classes,return_inverse=True)
    rows = np.eye(10)[keys%10]*(keys//10)[:,None]
    sorted_idx = np.argsort(-rows.std(axis=1)[mapping],kind='stable')
    with tempfile.TemporaryDirectory(dir=OUT) as temp:
        src, dst = Path(temp)/'counts', Path(temp)/'folds'
        np.column_stack((sorted_idx,classes[sorted_idx],sizes[sorted_idx])).astype('<i4').tofile(src)
        subprocess.run(['node', HERE/'folds.mjs', str(k), json.dumps(totals.tolist()),src,dst],check=True)
        return np.fromfile(dst,dtype=np.uint8)[inverse]


def split():
    df = pd.read_parquet(OUT/'source.parquet')
    keep = df.status.eq('retained')
    held = df.label.isin(HOLD)
    main = df.loc[keep & ~held,['label','group']]
    f = folds(main,7)
    temp = main.iloc[np.r_[np.flatnonzero(f==0),np.flatnonzero(f==1)]]
    g = folds(temp,2)
    parts = {'train':main.index[f>=2], 'val':temp.index[g==1],
             'test':temp.index[g==0], 'zeroday':df.index[keep & held]}
    df['position'] = -1
    for name, ids in parts.items():
        df.loc[ids,'position'] = np.arange(len(ids))
        df.loc[ids,'status'] = name
    print(pd.crosstab(df.label,df.status).to_string())
    print(df.groupby('status').group.agg(['size','nunique']))
    df.to_parquet(OUT/'manifest.parquet',index=False)


if __name__ == '__main__':
    split()
