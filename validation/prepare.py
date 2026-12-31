"""Rebuild inputs from the daily CSVs using 01_Preprocessing_Global cells 5–24."""
import hashlib
import json
from pathlib import Path
import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent if (HERE.parent/'models/browser/trees.json').is_file() else HERE.parents[1]
OUT = HERE / 'private'
MODEL = ROOT / 'models/xgboost_global_binary.json'
if not MODEL.is_file():
    MODEL = ROOT / 'models/browser/trees.json'
DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
HOLD = ['Botnet','Web Attack - Brute Force','Web Attack - XSS',
        'Web Attack - SQL Injection','Infiltration','Heartbleed']
FEATURES = json.loads(MODEL.read_text())['learner']['feature_names']


def digest(path):
    with path.open('rb') as src:
        return hashlib.file_digest(src, 'sha256').hexdigest()


def prepare():
    OUT.mkdir(exist_ok=True)
    meta, hashes = [], {}
    offset = 0
    with (OUT/'inputs.f32').open('wb') as target:
        for day in DAYS:
            path = ROOT/'data'/(day+'.csv')
            hashes[path.name] = digest(path)
            print(day, flush=True)
            for df in pd.read_csv(path, chunksize=25000, low_memory=False):
                df.columns = df.columns.str.strip()
                attempted = (df['Attempted Category'] != -1) | df.Label.str.contains(
                    'Attempted', case=False, na=False)
                labels = df.Label.mask(attempted, 'BENIGN').str.strip()
                raw = df.loc[:, 'Protocol':'Total TCP Flow Time'].drop(columns='Timestamp')
                valid = np.isfinite(raw.to_numpy(dtype='float32')).all(axis=1)
                for col in ['Fwd Header Length','Bwd Header Length','Total TCP Flow Time']:
                    raw[col] = raw[col].clip(lower=0)
                raw['is_icmp'] = raw.Protocol.eq(1)
                for col in ['ICMP Code','ICMP Type']:
                    raw[col] = (raw[col]+1).clip(lower=0)
                raw = raw.astype('float32')
                raw[raw == 0] = 0.
                group = pd.util.hash_pandas_object(raw, index=False)
                protocol = raw.pop('Protocol')
                for value in (0., 1., 6., 17.):
                    raw[f'Protocol_{value}'] = (protocol == value).astype('float32')
                assert raw.columns.tolist() == FEATURES
                raw.to_numpy(dtype='<f4').tofile(target)
                meta.append(pd.DataFrame(dict(day=day, record=df.index+1, id=df.id,
                    label=labels, attempted=attempted, valid=valid, protocol=protocol,
                    group=group, encoded=pd.util.hash_pandas_object(raw,index=False),
                    source=np.arange(offset, offset+len(df)))))
                offset += len(df)
    data = pd.concat(meta, ignore_index=True)
    del meta
    # Unique (day,id) guarantees that no full source row was duplicated.
    assert not data.duplicated(['day','id']).any() and data.id.notna().all()
    print(len(data),data.attempted.sum(),(~data.valid).sum(),flush=True)
    clean = data.loc[data.valid].copy()
    conflict = clean.groupby('group',sort=False).label.transform('nunique') > 1
    print(clean.group.nunique(),conflict.sum(),flush=True)
    data['status'] = 'invalid'
    data.loc[clean.index,'status'] = np.where(conflict,'conflict','retained')
    data.to_parquet(OUT/'source.parquet',index=False)
    (OUT/'hashes.json').write_text(json.dumps(hashes,indent=2))


if __name__ == '__main__':
    prepare()
