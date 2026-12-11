# Explainable Machine Learning for Failure Prediction in Industrial Equipment (AI4I 2020)

A reproducible, leakage-free research pipeline in a single Google Colab notebook: `AI4I_Explainable_PdM.ipynb`.

> When you run the notebook, it overwrites this file with a version that contains the actual configuration and results of your run (final model, hyperparameters, test metrics, dataset hash). Until then, values are shown as placeholders.

## Dataset
* **AI4I 2020 Predictive Maintenance Dataset**, UCI Machine Learning Repository, id 601 (S. Matzka, 2020), CC BY 4.0.
* 10,000 synthetic rows, each a snapshot of machine operating conditions.
* Features: product Type (L/M/H), air temperature [K], process temperature [K], rotational speed [rpm], torque [Nm], tool wear [min].
* Target: `Machine failure` (about 3.4 % positive).
* The identifiers UDI and Product ID, and the failure-mode flags TWF/HDF/PWF/OSF/RNF, are **excluded as predictors**. The flags define the target, so using them would leak the label.
* The dataset has no time dimension, so it supports *failure-risk classification*, not lead-time ("early") prediction.

## Installation
* **Colab:** nothing to install. The first cell installs any missing packages.
* **Locally (Python ≥ 3.10):**
```bash
pip install pandas numpy matplotlib seaborn scikit-learn xgboost lightgbm shap scipy joblib imbalanced-learn openpyxl
```

## Notebook execution order
1. Upload the notebook to Colab. Optionally upload `ai4i2020.csv`. If it isn't found, the notebook downloads it from UCI, then tries `ucimlrepo`, then asks you to upload it.
2. Choose `Runtime → Run all`. A full run takes roughly 25–45 minutes on a CPU runtime.
3. The phases run in order: 1 Environment → 2 Dataset → 3 Data quality → 4 Split + training-only EDA → 5 Class imbalance → 6 Baselines → 7 Tuning + threshold → 8 Final test → 9 Statistics → 10 SHAP → 11 Robustness → 12 Ablation → 13 Tables → 14 Artifacts → 15 Report.
4. `FAST_MODE = True` gives a quick smoke test. **Report numbers only from `FAST_MODE = False`.**

## Methodology
* **Split:** stratified 60/20/20 train/validation/test, seed 42. The test set is used once, in Phase 8.
* **Preprocessing inside pipelines:** standardization → ordinal Type → optional SMOTE-NC → one-hot Type → classifier. Everything is fitted on training folds only.
* **Imbalance handling:** none, class weights and SMOTE-NC are compared by 5-fold CV PR-AUC on the training split. The one-standard-error rule picks the strategy for each model.
* **Models:** Dummy, Logistic Regression, Decision Tree, Random Forest, XGBoost, LightGBM.
* **Tuning:** the top 3 models are tuned with RandomizedSearchCV (5-fold CV on training data, PR-AUC objective). The final model and its F1-optimal threshold are chosen on the validation set.
* **Test evaluation:** accuracy, balanced accuracy, precision, recall, specificity, F1, MCC, ROC-AUC, PR-AUC and Brier score, with 95 % stratified-bootstrap CIs. Recall is also broken down by failure mode.
* **Statistics:** corrected resampled t-test (Nadeau–Bengio) on repeated CV, Holm correction, Cohen's d_z, a Friedman test, paired bootstrap and exact McNemar on the test set.
* **SHAP (TreeExplainer):** bar, beeswarm, dependence and waterfall plots. Validation-set SHAP is used for decisions, test-set SHAP for reporting.
* **Robustness:** model seeds, CV partitions, class weight, SMOTE-NC ratio, minority-sample size and SHAP-ranking stability (Kendall's W).
* **Ablation:** five feature-set variants and leave-one-feature-out, evaluated by repeated CV on the development set.

## Model configuration
Filled in automatically after a run: final model, imbalance strategy, threshold and hyperparameters. They are written to `results/models/final_model_config.json` and `results/best_hyperparameters.json`.

## Reproduction
1. Run all cells and check the SHA-256 of the dataset printed in Phase 2.
2. Compare `results/results_summary.json` with the reference run.
3. Load the model:
```python
import joblib, json
pipe = joblib.load("results/models/final_model_pipeline.joblib")
thr = json.load(open("results/models/final_model_config.json"))["threshold"]
p = pipe.predict_proba(X_new)[:, 1]   # X_new columns: type, air_temp_k, process_temp_k, rot_speed_rpm, torque_nm, tool_wear_min
alarm = p >= thr
```

## Outputs (`results/`)
* `figures/`: fig00–fig18 as PNG (300 dpi) and PDF
* `tables/`: Tables 1–7, supplementary tables S0–S18, `all_tables.xlsx` and `all_tables.tex`
* `models/`: the final pipeline, all tuned pipelines, the preprocessing steps, the feature list and the configuration
* `logs/`: search results, CV fold scores and test predictions
* `splits/`: the split assignment
* `reports/`: `data_quality_report.md` and `research_report.md`
* Top level: `environment.json`, `requirements_frozen.txt`, `experiment_config.json`, `results_summary.json`
* Everything is zipped into `ai4i_xai_results.zip`.
