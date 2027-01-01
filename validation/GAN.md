# GAN discriminator

Mohamed Errahmouni's run `20261226_154530_661184` is stored under `gan/lab` in the shared project. The browser reuses the 86 ordered XGBoost features. The ONNX graph applies the saved float32 MinMaxScaler without clipping, runs the discriminator with dropout disabled, then returns `1 − D(x)`. The website raises an alert when the score strictly exceeds 0.001612544059753418. The original `threshold.json` remains unchanged at 0.005975993350148201 for comparison.

## Threshold selection

Following the training notebook, we evaluated seven percentiles of benign validation scores with NumPy's higher method. Among candidates with a validation false alarm rate at or below 5%, the 95th percentile had the highest validation F1 (0.872229). The test and held-out flows played no part in choosing the cutoff. The original 99th percentile baseline used linear interpolation.

| Measure | [Baseline](../results/gan-baseline.json) | [Optimized](../results/gan-evidence.json) |
| --- | ---: | ---: |
| Known attacks detected out of 56,967 | 27,624 | 49,847 |
| False alarms out of 227,708 | 2,337 | 11,327 |
| Held-out attacks detected out of 887 | 42 | 143 |

The original CSV in results/gan describes the baseline. The web labs apply both thresholds to the same live scores. The Arena keeps the original 61 examples in the same order.

## Verification

NumPy, saved scores and Chrome WebAssembly agreed on all decisions across 284,675 known-class flows and 887 held-out attacks. A separate native ONNX CPU replay rounded one score at test position 236028 up by one float32 step in the sigmoid output (about 0.00000006), triggering an extra alert. The validation script checks the magnitude and count of CPU ties separately. Browser decision agreement remains mandatory.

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
