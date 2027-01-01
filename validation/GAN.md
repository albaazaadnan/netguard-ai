# GAN discriminator

Mohamed Errahmouni's run `20261226_154530_661184` is stored under `gan/lab` in the shared project. The browser reuses the 86 ordered XGBoost features. The ONNX graph applies the saved float32 MinMaxScaler without clipping, runs the discriminator with dropout disabled, then returns `1 − D(x)`. Only scores strictly above 0.005975993350148201 trigger an alert. This is the saved 99th percentile of benign validation scores. The notebook also explores a different threshold.

## Verification

The [replay evidence](../results/gan-evidence.json) records file hashes, confusion matrices in benign/attack order and numerical differences. The NumPy replay, original saved predictions, ONNX CPU and Chrome WebAssembly agreed on every decision across 284,675 known-class flows and 887 held-out attacks. The largest Chrome score difference from NumPy was 0.000000716 (rounded up).

The GAN flagged 27,624 of 56,967 known attacks and 2,337 of 227,708 benign flows. It detected 42 held-out attacks, including 23 Botnet, 15 Infiltration, 3 Web Attack - Brute Force and 1 Web Attack - SQL Injection. It missed all Heartbleed and XSS flows.

## Local replay

The browser tests use the packaged model and a separate reference fixture. For a full replay, run the [dataset preparation and split](../data/README.md) first. Install the web dependencies with `npm ci` in web and use Chrome.

The replay reads the [checkpoint, scaler and threshold](../models/checkpoints/gan/) and [original scores, metrics and training history](../results/gan/) from this checkout. The [training notebook](../notebooks/gan/GAN.ipynb) uses the global features and fits its own scaler. Its original save cell writes `nvidia_gan.pt`, while its load cell expects the shared filename `gan.pt`. Use the latter name when reloading a new run.

From validation, with Python assertions enabled, run

```sh
python -m pip install joblib==1.5.2 onnxruntime==1.20.1 onnx==1.18.0 protobuf==5.29.5
python gan.py
node neural-parity.mjs --gan
```

The exporter checks SHA-256 digests and reads the checkpoint through the restricted tensor reader. It writes `private/gan.onnx` and compares predictions with the saved arrays. The Chrome check writes `gan-evidence.json` locally. Compare the model hash and decision counts with the checked-in evidence before replacing any packaged asset.
