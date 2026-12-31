"""Verify Hazem's ten-class runs on validation before evaluating the selected checkpoint."""
import hashlib
import json
import numpy as np
import pandas as pd
from prepare import FEATURES, HERE, OUT, ROOT
from weights import DRIVE, HASHES, tensors, load


def fingerprint(rows):
    ordered = rows.sort_values('position')
    key = hashlib.sha256()
    key.update(ordered.group.to_numpy(dtype='<u8').tobytes())
    key.update(ordered.attempted.to_numpy(dtype='uint8').tobytes())
    key.update('\n'.join(ordered.label).encode())
    return key.hexdigest()

HASHES.update({
    'E0_model.pth':'cd991c0ed7f4d3e4c9d050e65eb700f1ae379ec216f5b9c0af2473eecb5af2d6',
    'E1_model.pth':'c3cb80a67bd11c98517ccb3219690d493c74a41b1935d737143ddf1756f48a3e'
})


def evaluate(run, rows, pre, inputs, labels):
    cfg = json.loads((DRIVE/f'{run}_config.json').read_text())
    assert cfg['classes'] == labels and cfg['output_dim'] == len(labels) == 10
    log = cfg['data_version'] == 'log_standard'
    scaler = pre['scaler_log' if log else 'scaler_standard']
    assert list(scaler.feature_names_in_) == FEATURES[:-4]
    assert scaler.n_samples_seen_ == 1431951
    columns = [FEATURES.index(f) for f in pre['log_candidates']]
    state = tensors(run+'_model.pth')
    actual = pd.Categorical(rows.label, categories=labels).codes.astype(int)
    assert actual.min() >= 0
    matrix = np.zeros((10,10),dtype=int)
    for start in range(0,len(rows),8192):
        sl = slice(start,start+8192)
        x = inputs[rows.source.to_numpy()[sl]]
        if log:
            x[:,columns] = np.sign(x[:,columns])*np.log1p(np.abs(x[:,columns]))
        x[:,:82] -= scaler.mean_
        x[:,:82] /= scaler.scale_
        for layer in ('0','2','4'):
            x = x @ state[layer+'.weight'].T + state[layer+'.bias']
            if layer != '4':
                np.maximum(x,0,out=x)
        assert np.isfinite(x).all()
        np.add.at(matrix,(actual[sl],x.argmax(axis=1)),1)
    correct = matrix.diagonal()
    support = matrix.sum(axis=1)
    predicted = matrix.sum(axis=0)
    f1 = 2*correct/(support+predicted)
    scores = np.column_stack((correct/predicted,correct/support,f1,support))
    return dict(matrix=matrix.tolist(),accuracy=float(correct.sum()/matrix.sum()),
                macroF1=float(f1.mean()),errors=int(matrix.sum()-correct.sum())), scores


def main():
    packaged = (ROOT/'data/partitions.json').is_file()
    if not packaged:
        from verify_drive import verify
        verify()
    dest = (ROOT if packaged else HERE.parent)/'web/src/research'
    original = json.loads((dest/'figures.json').read_text())['multi']
    labels = original['labels']
    rows = pd.read_parquet(OUT/'manifest.parquet',columns=['status','position','source','label','group','attempted'])
    if packaged:
        expected = json.loads((ROOT/'data/partitions.json').read_text())
        for part, signature in expected.items():
            assert fingerprint(rows[rows.status==part]) == signature, part
    inputs = np.memmap(OUT/'inputs.f32',mode='r',dtype='<f4',shape=(len(rows),len(FEATURES)))
    pre = load()[0]
    val = rows[rows.status=='val'].sort_values('position')
    validation = {}
    for run in ['E0','E1']:
        result, scores = evaluate(run,val,pre,inputs,labels)
        report = pd.read_csv(DRIVE/f'{run}_classification_report.csv',index_col=0)
        np.testing.assert_allclose(scores,report.loc[labels].values,atol=1e-12,rtol=0)
        if run == 'E0':
            matrix = pd.read_csv(DRIVE/'E0_confusion_matrix.csv',index_col=0)
            np.testing.assert_array_equal(result['matrix'],matrix.loc[labels,labels])
        validation[run] = result['macroF1']
        print(run,'validation',result['accuracy'],result['macroF1'],result['errors'])
    best = max(validation,key=validation.get)
    test = rows[rows.status=='test'].sort_values('position')
    result, scores = evaluate(best,test,pre,inputs,labels)
    np.testing.assert_array_equal(scores[:,3],np.sum(original['matrix'],axis=1))
    print(best,'test',result)
    (dest/'mlp.json').write_text(json.dumps(dict(checkpoint=best,labels=labels,
        validationMacroF1=validation,**result),indent=2)+'\n')


if __name__ == '__main__':
    main()
