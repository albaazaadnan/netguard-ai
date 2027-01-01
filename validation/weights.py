"""Import only the reviewed tensor archives and fitted scikit-learn objects."""
import collections
import io
import pickle
import zipfile
import numpy as np
from joblib.numpy_pickle import NumpyUnpickler
from prepare import OUT, FEATURES, digest, ROOT
from ae_inputs import AE_FIELDS

DRIVE = ROOT/'models/checkpoints' if (ROOT/'models/checkpoints').is_dir() else OUT/'drive'
HASHES = {
    'gan/binary_scores.npz':'0504fe4c6c58a7114b8449fc0dba3e4de614b6f84dd98502ece9115dfa2b290c',
    'gan/gan.pt':'d43f629f80eea3eaff837167b633ead7611e88394907c940aabebbfdb27b8697',
    'gan/scaler.joblib':'ba5493d2a24d736f5b3f1f85472b6e8a80c981c77d69a14ab018b3b38b8ade54',
    'gan/threshold.json':'2b083d4be564f6640ae099ca905db547fb1cd13e45195abc2ee2bd61e1c804c8',
    'gan/zeroday_scores.npy':'95a8b2f740a33442031144c77104e2d73308a3739aa0627bd8ff5e98ccc11305',

    'model.pt':'a2b329e9c674fc1a1d51e73d46a40e7053f37a52f566184b0f104e3f0e58d9a7',
    'E2_A_log.pth':'ec7db97234fb3e51b6dec961078c8f12f1a63360dd6dccce9bcb08a72a7e29f6',
    'mlp_preprocessing.joblib':'189b447c44788faef6793eaeb7ac422b00d7ad929e0719c54374c1a8322de65d',
}


def checked(name):
    base = ROOT/'results' if name in ('gan/binary_scores.npz','gan/zeroday_scores.npy') else DRIVE
    path = base/name
    if digest(path)!=HASHES[name]:
        raise ValueError('Unexpected artifact: '+name)
    return path


class State:
    """Read fitted attributes without invoking version-specific estimator methods."""


class Restricted:
    def find_class(self,module,name):
        if (module,name) in {
            ('sklearn.pipeline','Pipeline'),('sklearn.impute._base','SimpleImputer'),
            ('sklearn.preprocessing._data','StandardScaler'),
            ('sklearn.preprocessing._data','MinMaxScaler'),
            ('sklearn.preprocessing._encoders','OneHotEncoder')
        }:
            return State
        if (module,name) in {
            ('numpy','ndarray'),('numpy','dtype'),('numpy','float32'),
            ('numpy._core.multiarray','_reconstruct'),('numpy._core.multiarray','scalar'),
            ('joblib.numpy_pickle','NumpyArrayWrapper'),('_codecs','encode')
        }:
            return super().find_class(module,name)
        if (module,name)==('torch._utils','_rebuild_tensor_v2'):
            return rebuild
        if (module,name)==('torch','FloatStorage'):
            return np.float32
        if (module,name)==('collections','OrderedDict'):
            return collections.OrderedDict
        raise ValueError((module,name))


class Bundle(Restricted,NumpyUnpickler):
    pass


def rebuild(storage,offset,shape,strides,*_):
    tensor = storage.reshape(shape)
    if offset or tensor.strides!=tuple(n*4 for n in strides):
        raise ValueError('Unsupported tensor layout')
    return tensor


class TensorReader(Restricted,pickle.Unpickler):
    def persistent_load(self,key):
        kind,dtype,idx,_,count = key
        if kind!='storage' or dtype!=np.float32:
            raise ValueError(key)
        return np.frombuffer(self.archive.read(self.root+'data/'+idx),'<f4',count=count)


def tensors(name):
    with zipfile.ZipFile(checked(name)) as archive:
        entry, = [p for p in archive.namelist() if p.endswith('/data.pkl')]
        reader = TensorReader(io.BytesIO(archive.read(entry)))
        reader.root = entry[:-8]
        reader.archive = archive
        return reader.load()


def load():
    path = checked('mlp_preprocessing.joblib')
    with path.open('rb') as file:
        pre = Bundle(str(path),file,True).load()
    ae = tensors('model.pt')
    mlp = tensors('E2_A_log.pth')
    imputer,scaler = [obj for key,obj in ae['pipeline'].steps]
    assert list(imputer.feature_names_in_)==AE_FIELDS
    assert list(pre['feature_names'])==FEATURES
    assert list(pre['scaler_log'].feature_names_in_)==FEATURES[:-4]
    assert np.array_equal(pre['encoder'].categories_[0],[0,1,6,17])
    assert int(pre['scaler_log'].n_samples_seen_)==1431951
    assert int(scaler.n_samples_seen_)==1020509
    return pre,mlp,ae,scaler


if __name__=='__main__':
    pre,mlp,ae,s=load()
    print(ae['threshold'],ae['config'],s.mean_[-3:],s.mean_[:2],len(pre['log_candidates']))
    print(pre['scaler_log']._sklearn_version)
