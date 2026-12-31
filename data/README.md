# Data and reproducibility

We used the Improved CIC-IDS2017 daily flow files. The five original CSVs total about 1.15 GB. Obtain the original dataset separately and check the filenames and SHA-256 digests in [raw-sha256.json](raw-sha256.json). Only the held-out data and the small prepared inference inputs are bundled.

The [held-out folder](held-out/) contains the 887 rows from the team's global preprocessing export. X_zeroday.csv has 86 features, y_zeroday.csv has binary and family labels, and meta_zeroday.csv has group IDs and attempt flags. Join by row position. Read group_id as an unsigned 64-bit integer. The Autoencoder uses a separate 83-field input pipeline. Prepared browser inputs are grouped by family in [models/browser](../models/browser/).

## Verify the ten-class MLP

Place the five original CSVs directly in this data folder. Use Node.js 24 and Python 3.13 in a fresh environment. From the repository root run the following commands with assertions enabled.

~~~sh
cd validation
python -m pip install -r requirements.txt
python prepare.py
python split.py
python multiclass.py
~~~

Preparation and splitting need several GB of free disk space and RAM. Generated files stay in validation/private. The verifier compares ordered group IDs, attempt flags and labels with [partitions.json](partitions.json), then checks the E0 and E1 validation reports. It evaluates the stronger validation checkpoint on the known-class test set and writes web/src/research/mlp.json. E0 used standard scaling and E1 also applied selected signed log transforms.

The validation and test sets contain 291,320 and 284,675 flows respectively. The E0 checkpoint comes from run 20261227_054319_489415 and E1 from 20261227_061814_728466. Both include Portscan. The binary labs use a separate MLP checkpoint, E2-A.

The Autoencoder notebook references local train, test and evaluation files that were unavailable. The original local split cannot be reconstructed from this package. The saved weights and browser inputs still support inference.
