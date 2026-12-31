from pathlib import Path
from copy import deepcopy

import numpy as np
import torch

from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler 

from torch import nn
from torch.utils.data import DataLoader, TensorDataset
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    fbeta_score,
    confusion_matrix,
    roc_auc_score,
    roc_curve,
    precision_recall_curve,
    average_precision_score,
    auc
)

class VanillaAutoencoder(nn.Module):

    def __init__(
        self,
        input_dim,
        hidden_dims=(128, 64, 32),
        latent_dim=16
    ):
        super().__init__()

        self.encoder = self._build_layers(
            [input_dim, *hidden_dims, latent_dim]
        )

        self.decoder = self._build_layers(
            [latent_dim, *reversed(hidden_dims), input_dim]
        )

    @staticmethod
    def _build_layers(dims):

        layers = []

        for i in range(len(dims) - 1):

            layers.append(
                nn.Linear(dims[i], dims[i + 1])
            )

            if i < len(dims) - 2:
                layers.append(nn.ReLU())

        return nn.Sequential(*layers)

    def encode(self, x):
        return self.encoder(x)

    def decode(self, z):
        return self.decoder(z)

    def forward(self, x):
        return self.decode(self.encode(x))


class AutoencoderModel:

    def __init__(
        self,
        scaler=None,
        pipeline=None,
        hidden_dims=(128, 64, 32),
        latent_dim=16,
        batch_size=1024,
        lr=1e-3,
        quantile=0.99, ## controls the sensitivity of our anomaly detector.
        random_state=42, 
        device=None
    ):

        if batch_size < 1 or not 0 < quantile < 1 or lr <= 0:
            raise ValueError(
                "Invalid batch size, quantile or learning rate."
            )

        # Preprocessing
        self.pipeline = (
            pipeline
            if pipeline is not None
            else self.make_pipeline(scaler)
        )

        # Hyperparameters
        self.hidden_dims = tuple(hidden_dims)
        self.latent_dim = latent_dim
        self.batch_size = batch_size
        self.lr = lr
        self.quantile = quantile
        self.random_state = random_state
        self.patience = None
        self.epochs = None
        self.min_delta = None

        # Device
        self.device = torch.device(
            device or (
                "cuda" if torch.cuda.is_available() else "cpu"
            )
        )

        # Model attributes
        self.model = None
        self.input_dim = None
        self.threshold = None

        # Training attributes
        self.best_epoch = None
        self.best_val_loss = float("inf")
        self.history = [] ## stores epoch number , train_loss , val_loss across all epochs 


    # ==========================================
    # PREPROCESSING
    # ==========================================

    @staticmethod
    def make_pipeline(scaler=None):

        return Pipeline([
            (
                "imputer",
                SimpleImputer(strategy="median")
            ),
            (
                "scaler",
                StandardScaler() if scaler is None else scaler
            )
        ])

    ## learn from train data then apply the learned statistics on the validation data 
    def _prepare(self, X, fit=False):

        if fit:
            X = self.pipeline.fit_transform(X)
        else:
            X = self.pipeline.transform(X)

        X = np.asarray(X, dtype=np.float32)

        if X.ndim != 2:
            raise ValueError("Expected a 2D feature matrix.")

        if X.shape[0] == 0 or X.shape[1] == 0:
            raise ValueError("Empty dataset.")

        if not np.isfinite(X).all():
            raise ValueError(
                "Features contain NaN or infinite values."
            )

        return X


    def _loader(self, X, shuffle=False):

        tensor = torch.from_numpy(X)

        dataset = TensorDataset(tensor)

        return DataLoader(
            dataset,
            batch_size=self.batch_size,
            shuffle=shuffle,
            pin_memory=self.device.type == "cuda"  
        )


    # ==========================================
    # MODEL INITIALIZATION
    # ==========================================

    def _build_model(self):

        ## model parameters should be initialized
        if self.input_dim is None:
            raise RuntimeError(
                "Input dimension has not been determined."
            )

        self.model = VanillaAutoencoder(
            self.input_dim,
            self.hidden_dims,
            self.latent_dim
        ).to(self.device)

        return self.model


    # ==========================================
    # RECONSTRUCTION SCORING
    # ==========================================
    ## memory-efficient alternative to the older torch.no_grad().
    @torch.inference_mode()
    def _score_loader(self, loader):

        if self.model is None:
            raise RuntimeError(
                "Train or load the model first."
            )

        self.model.eval()  ## inherited from torch.nn.Module

        scores = []

        for (x,) in loader: ## here each iteration over the loader returns an list , but using unpacking with (x,) it returns a tensor containing batch data

            x = x.to(
                self.device,
                non_blocking=self.device.type == "cuda"
            )

            reconstructed = self.model(x) # PyTorch automatically calls the forward() method defined in our VanillaAutoencoder

            error = (
                x - reconstructed
            ).square().mean(dim=1) ##build in method for torch tensors

            scores.append(error.cpu().numpy())

        scores = np.concatenate(scores)

        if not np.isfinite(scores).all():
            raise RuntimeError(
                "Non-finite reconstruction scores."
            )

        return scores


    # ==========================================
    # TRAINING
    # ==========================================

    def train(
        self,
        X_train,
        X_val,
        epochs=50,
        patience=10,
        fit_preprocessor=True,
        checkpoint_path=None, ## destination where we save model config and weights ....
        X_calibration=None , 
        min_delta=1e-4 , ## For 90% of Autoencoder tasks with standardized data, 0.0001 is the sweet spot. 
    ):

        if epochs < 1 or patience < 1:
            raise ValueError(
                "Epochs and patience must be positive."
            )

        torch.manual_seed(self.random_state)

        self.patience = patience
        self.epochs = epochs

        ## validation of min_delta
        if not np.isfinite(min_delta) or min_delta < 0:
            raise ValueError("min_delta must be finite and non-negative.")
        
        self.min_delta = min_delta

        # Prepare data
        X_train = self._prepare(
            X_train,
            fit=fit_preprocessor
        )

        X_val = self._prepare(
            X_val,
            fit=False
        )

        # Determine input dimension
        self.input_dim = X_train.shape[1]

        if X_val.shape[1] != self.input_dim:
            raise ValueError(
                "Training and validation dimensions differ."
            )

        # Initialize model
        model = self._build_model()

        # Create DataLoaders
        train_loader = self._loader(
            X_train,
            shuffle=True
        )

        val_loader = self._loader(
            X_val,
            shuffle=False
        )

        # Loss and optimizer
        criterion = nn.MSELoss() #We chose Mean Squared Error (MSE) because it penalizes large reconstruction errors more heavily than small ones.

        optimizer = torch.optim.Adam(
            model.parameters(),
            lr=self.lr
        )

        # Initialize training state
        self.history = []
        self.best_val_loss = float("inf")
        self.best_epoch = None
        self.threshold = None

        best_state = None
        counter = 0

        # Training loop
        for epoch in range(1, epochs + 1):

            model.train() ## switching to training mode

            total_loss = 0.0

            # iterate of each batch
            for (x,) in train_loader:

                x = x.to(
                    self.device,
                    non_blocking=self.device.type == "cuda"
                )

                optimizer.zero_grad(set_to_none=True)

                reconstructed = model(x)

                loss = criterion(reconstructed, x)

                if not torch.isfinite(loss):
                    raise RuntimeError(
                        f"Non-finite loss at epoch {epoch}."
                    )

                loss.backward()

                optimizer.step()

                total_loss += loss.item() * x.size(0) ## here loss already presents the average loss over an entire batch , so multiply with the number of observations in the current
                                                         ## batch will recover the sum of the individual  reconstruction scores

            train_loss = total_loss / len(X_train)

            # Validation
            val_scores = self._score_loader(val_loader) ## use the model with optimized weights to calculate  the reconstruction eroor.

            val_loss = float(
                val_scores.mean(dtype=np.float64)
            ) ## mean error across all network worflows in validation data

            print(
                f"Epoch {epoch}/{epochs} | "
                f"Train Loss: {train_loss:.6f} | "
                f"Val Loss: {val_loss:.6f}",
                flush=True
            )

            # Best model selection
            improved = val_loss < self.best_val_loss - self.min_delta
            if improved :
   
                self.best_val_loss = val_loss
                self.best_epoch = epoch

                best_state = deepcopy(
                    model.state_dict()
                )

                counter = 0

            else:

                counter += 1

            # Early stopping
            early_stopped = counter >= patience

            # Store training history
            self.history.append({
                "epoch": epoch,
                "train_loss": train_loss,
                "val_loss": val_loss,
                "best_epoch": self.best_epoch,
                "best_val_loss": self.best_val_loss,
                "patience_counter": counter,
                "improved": improved,
                "early_stopped": early_stopped
            })



            # Save the best model during training
            if improved and checkpoint_path is not None:

                if X_calibration is None:
                    self.threshold = float(
                        np.quantile(
                               val_scores,
                                self.quantile
                            )
                        )

                self.save(checkpoint_path)

            ## stop training
            if early_stopped:

                print(
                    f"Early stopping at epoch {epoch}",
                    flush=True
                )

                break

        # Restore best model
        if best_state is None:
            raise RuntimeError(
                "No valid model was obtained."
            )

        model.load_state_dict(best_state)

        model.eval()

        # Threshold calibration
        if X_calibration is None:

            scores = self._score_loader(val_loader)

            self.threshold = float(
                np.quantile(scores, self.quantile)
            )

        else:

            self.calibrate(X_calibration)

        # Save final calibrated best model
        if checkpoint_path is not None:
            self.save(checkpoint_path)

        return self


    # Alternative training method
    fit = train


    # ==========================================
    # ANOMALY DETECTION
    # ==========================================

    def anomaly_score(self, X):

        if self.model is None:
            raise RuntimeError(
                "Train or load the model first."
            )

        X = self._prepare(X, fit=False)

        if X.shape[1] != self.input_dim:
            raise ValueError(
                "Unexpected number of input features."
            )

        loader = self._loader(
            X,
            shuffle=False ## to keep the order between the original data and the reconstructed one .
            ## preserve the correspondence between the original dataset rows and their final reconstruction scores.
        )

        return self._score_loader(loader)

     ## determines the reconstruction error threshold that separates normal traffic from anomalous traffic.   
    def calibrate(self, X_calibration):

        scores = self.anomaly_score(X_calibration)

        self.threshold = float(
            np.quantile(scores, self.quantile)
        )

        return self.threshold  ## sensitivity of our anomaly detector


    def predict(self, X):

        if self.threshold is None:
            raise RuntimeError(
                "Calibrate the model first."
            )

        scores = self.anomaly_score(X)

        predictions = (
            scores > self.threshold
        ).astype(np.int64)

        return predictions


    def test(self, X, y_true=None):

        if self.threshold is None:
            raise RuntimeError("Calibrate the model first.")

        # =====================================
        # RECONSTRUCTION AND PREDICTION
        # =====================================

        scores = self.anomaly_score(X)

        predictions = (
            scores > self.threshold
        ).astype(np.int64)

        # Existing results
        results = {
            "scores": scores,
            "predictions": predictions,
            "mean_loss": float(
                scores.mean(dtype=np.float64)
            )
        }

        # Return if ground-truth labels are unavailable
        if y_true is None:
            return results

        y_true = np.asarray(y_true)

        # =====================================
        # LABEL VALIDATION
        # =====================================

        if y_true.ndim != 1 or len(y_true) != len(predictions):
            raise ValueError("Invalid ground-truth labels.")

        if not np.isin(y_true, [0, 1]).all():
            raise ValueError("Labels must be binary: 0 or 1.")

        y_true = y_true.astype(np.int64)

        # =====================================
        # CONFUSION MATRIX
        # =====================================

        cm = confusion_matrix(
            y_true,
            predictions,
            labels=[0, 1]
        )

        tn, fp, fn, tp = cm.ravel()

        # =====================================
        # BINARY CLASSIFICATION METRICS
        # =====================================

        metrics = {

            "accuracy": float(
                accuracy_score(y_true, predictions)
            ),

            "precision_binary": float(
                precision_score(
                    y_true,
                    predictions,
                    zero_division=0
                )
            ),

            "recall_binary": float(
                recall_score(
                    y_true,
                    predictions,
                    zero_division=0
                )
            ),

            "f1_binary": float(
                f1_score(
                    y_true,
                    predictions,
                    zero_division=0
                )
            ),

            "f2_binary": float(
                fbeta_score(
                    y_true,
                    predictions,
                    beta=2,
                    zero_division=0
                )
            ),

            "false_positive_rate": (
                float(fp / (fp + tn))
                if (fp + tn) > 0 else None
            )
        }

        # =====================================
        # MACRO METRICS
        # =====================================

        # Macro metrics are meaningful when both classes are present.

        if np.unique(y_true).size == 2:

            metrics.update({

                "precision_macro": float(
                    precision_score(
                        y_true,
                        predictions,
                        labels=[0, 1],
                        average="macro",
                        zero_division=0
                    )
                ),

                "recall_macro": float(
                    recall_score(
                        y_true,
                        predictions,
                        labels=[0, 1],
                        average="macro",
                        zero_division=0
                    )
                ),

                "f1_macro": float(
                    f1_score(
                        y_true,
                        predictions,
                        labels=[0, 1],
                        average="macro",
                        zero_division=0
                    )
                )
            })

            # =====================================
            # ROC-AUC
            # =====================================

            roc_auc = roc_auc_score(
                y_true,
                scores
            )

            roc_fpr, roc_tpr, roc_thresholds = roc_curve(
                y_true,
                scores
            )

            metrics["roc_auc"] = float(roc_auc)

            # =====================================
            # PRECISION-RECALL CURVE
            # =====================================

            pr_precision, pr_recall, pr_thresholds = (
                precision_recall_curve(
                    y_true,
                    scores
                )
            )

            # Trapezoidal PR-AUC
            pr_auc = auc(
                pr_recall,
                pr_precision
            )

            metrics["pr_auc"] = float(pr_auc)

            # Average Precision (step-wise PR integration)
            metrics["average_precision"] = float(
                average_precision_score(
                    y_true,
                    scores
                )
            )

            # Store curve coordinates for visualization
            results["curves"] = {

                "roc_fpr": roc_fpr,
                "roc_tpr": roc_tpr,
                "roc_thresholds": roc_thresholds,

                "pr_precision": pr_precision,
                "pr_recall": pr_recall,
                "pr_thresholds": pr_thresholds
            }

        else:

            # Ranking and macro metrics are not reported
            # when one of the two classes is absent.

            metrics.update({

                "precision_macro": None,
                "recall_macro": None,
                "f1_macro": None,

                "roc_auc": None,
                "pr_auc": None,
                "average_precision": None
            })

            results["curves"] = None

        # =====================================
        # FINAL RESULTS
        # =====================================

        results["metrics"] = metrics

        results["confusion_matrix"] = cm

        return results

    # ==========================================
    # SERIALIZATION
    # ==========================================

    @staticmethod
    def _checkpoint_file(path):

        path = Path(path)

        return (
            path
            if path.suffix == ".pt"
            else path / "model.pt"
        )

    ## This allows us to reload an expert later and perform anomaly detection without retraining it.
    def save(self, path):

        if self.model is None:
            raise RuntimeError("No model to save.")

        path = self._checkpoint_file(path)

        path.parent.mkdir(
            parents=True,
            exist_ok=True
        )

        checkpoint = {

            "config": {
                "hidden_dims": self.hidden_dims,
                "latent_dim": self.latent_dim,
                "batch_size": self.batch_size,
                "lr": self.lr,
                "quantile": self.quantile,
                "random_state": self.random_state
            },

            "patience": self.patience,

            "epochs": self.epochs,

            "min_delta": self.min_delta,

            "input_dim": self.input_dim,

            "state_dict": {
                k: v.detach().cpu()  ## To save the parameter tensors on the CPU, making the checkpoint portable between machines with and without GPUs.
                for k, v in self.model.state_dict().items()
            },

            "pipeline": self.pipeline,

            "threshold": self.threshold,

            "best_epoch": self.best_epoch,

            "best_val_loss": self.best_val_loss,

            "history": self.history
        }

        # Protect the previous checkpoint during saving
        temporary = path.with_suffix(
            path.suffix + ".tmp"
        )

        torch.save(checkpoint, temporary)

        temporary.replace(path)


    @classmethod
    def load(cls, path, device=None):

        checkpoint = torch.load(
            cls._checkpoint_file(path),
            map_location="cpu",
            weights_only=False
        )

        instance = cls(
            pipeline=checkpoint["pipeline"],
            device=device,
            **checkpoint["config"]
        )

        instance.input_dim = checkpoint["input_dim"]

        model = instance._build_model()

        model.load_state_dict(
            checkpoint["state_dict"]
        )

        instance.patience = checkpoint.get("patience")

        instance.epochs = checkpoint.get("epochs")

        instance.min_delta = checkpoint.get("min_delta")

        model.eval()

        instance.threshold = checkpoint["threshold"]

        instance.best_epoch = checkpoint["best_epoch"]

        instance.best_val_loss = checkpoint["best_val_loss"]

        instance.history = checkpoint["history"]

        return instance
