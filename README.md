# NetGuard AI

[Open the app](https://albaazaadnan.github.io/netguard-ai/) · [v2.1.0](https://github.com/albaazaadnan/netguard-ai/releases/tag/v2.1.0)

An interactive network intrusion detection study from ENSA Tétouan. We compare binary decisions on familiar traffic and six rare attack families, then examine how well two separate classifiers identify ten traffic classes.

## Run locally

Use Node.js 24 and Google Chrome. From the repository root run these commands.

~~~sh
cd web
npm ci
npm run check
npm run preview
~~~

Open the local URL printed by Vite. Model Arena runs one flow at a time. Zero-Day Lab evaluates a whole family. Both load XGBoost, MLP, Autoencoder and the GAN discriminator only after **Run in browser**. The app uses local JavaScript and ONNX Runtime Web. The browser needs no API key or inference server.

## Explore the project

| Folder | Contents |
| --- | --- |
| [web](web/) | React and TypeScript source, styles, animations, and Chrome tests |
| [models/browser](models/browser/) | Four inference models, WebAssembly runtime and prepared inputs for 61 Arena examples and 887 family evaluations |
| [data](data/) | Aligned held-out features, labels, metadata, split fingerprints and original CSV checksums |
| [notebooks](notebooks/) | Shared preprocessing, XGBoost, MLP, Autoencoder and [GAN preprocessing and training notebooks](notebooks/gan/) with outputs removed |
| [models/checkpoints](models/checkpoints/) | Saved research weights, [GAN scaler and threshold](models/checkpoints/gan/), MLP preprocessing and ten-class validation evidence |
| [results](results/) | Aggregate evaluation evidence, [GAN training history and scores](results/gan/), browser agreement and XGBoost reports |
| [validation](validation/) | Split reconstruction, GAN replay and multiclass verification |
| [report](report/) | LaTeX source for the [draft project report](web/public/project-report-draft.pdf) |

The GAN uses the [saved discriminator and optimized threshold](validation/GAN.md) from run `20261226_154530_661184`. Historical notebooks retain their original paths and training settings. Review paths before running them in a separate working copy. The web build does not run any notebooks. Only the generated web/dist folder belongs on Pages. The test fixture with Python reference scores stays outside the web bundle.

## Reading the results

The binary models receive a normal-or-attack task. The Autoencoder uses its own preprocessing and has exploratory status because the exact local training membership is unavailable. Research Explorer explains the split and the evaluation limits.

For ten-class classification, XGBoost made 15 errors and the MLP made 272 on 284,675 known-class test flows. We selected E0 using the higher validation macro F1, then measured its test performance. The [MLP matrix](web/src/research/mlp.json) and [XGBoost matrix](web/src/research/figures.json) use the same label order. The six rare families are outside this task.

## Team

Adnan Al Baaza · XGBoost and platform design and development  
Hazem Douzi · MLP and Global Preprocessing  
Ayoub El-Moujahid · Autoencoder  
Mohamed Errahmouni · GAN  

Supervised by Dr. Anass Belcaid.

## License and citation

The [MIT License](LICENSE) covers the team's original software, including the web application, validation scripts and code in the notebooks.

This license excludes datasets, trained models, fitted preprocessing artifacts, evaluation data, reports and media. Third-party software, fonts and map data retain their own terms. See [third-party notices](THIRD_PARTY_NOTICES.txt).

If you use NetGuard AI in your research, please cite the four authors listed in [CITATION.cff](CITATION.cff).
