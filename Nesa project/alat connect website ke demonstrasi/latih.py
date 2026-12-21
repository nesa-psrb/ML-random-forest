"""
Melatih model dan membuat model_harga.pkl langsung dari file CSV (tanpa Colab).

Pemakaian:  python latih.py data.csv            -> menghasilkan model_harga.pkl
            python latih.py data.csv hasil.pkl

Isi dan urutannya sama dengan notebook (bagian A sampai G1). Kalau kamu sudah menjalankan notebook,
cukup unduh model_harga.pkl dari Google Drive dan skrip ini tidak diperlukan.
"""
import sys
import numpy as np, pandas as pd, joblib
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.ensemble import RandomForestRegressor
from sklearn.inspection import permutation_importance

CSV = sys.argv[1] if len(sys.argv) > 1 else "data.csv"
OUT = sys.argv[2] if len(sys.argv) > 2 else "model_harga.pkl"

TARGET, ACUAN, KOL_TANGGAL = "current_retail_price_idr", "previous_month_baseline_price_idr", "observation_date"
KOL_KOM = "commodity_name"
UTAMA = [KOL_KOM, "province", "market_type"]
KOL_BUANG = ["commodity_record_id", "price_volatility_mom_pct", "price_spread_vs_national_median_idr",
             "freight_cost_share_pct", "food_affordability_burden_score", "inflation_spike_risk_tier",
             "primary_inflation_driver", "cot_food_inflation_rationale",
             "market_intervention_effectiveness_score", "confidence_score"]
# Ganti dengan gs.best_params_ dari notebook (sel E4) kalau ingin hasil yang sama persis
PARAM_RF = dict(n_estimators=300, max_depth=12, min_samples_leaf=5)

# ---- muat dan bersihkan ----
df = pd.read_csv(CSV)
df[KOL_TANGGAL] = pd.to_datetime(df[KOL_TANGGAL], errors="coerce")
for k in [TARGET, ACUAN]: df[k] = pd.to_numeric(df[k], errors="coerce")
df = df.dropna(subset=[KOL_TANGGAL, TARGET, ACUAN])
df = df[(df[TARGET] > 0) & (df[ACUAN] > 0)].drop_duplicates()
df = df.sort_values(KOL_TANGGAL).reset_index(drop=True)
df["target"] = df[TARGET] / df[ACUAN] - 1          # persen perubahan yang diprediksi

# ---- fitur ----
df["bulan"] = df[KOL_TANGGAL].dt.month
df["minggu_ke"] = df[KOL_TANGGAL].dt.isocalendar().week.astype(int)
df["hari_bulan"] = df[KOL_TANGGAL].dt.day
kandidat = [c for c in df.columns if c not in KOL_BUANG + [TARGET, ACUAN, KOL_TANGGAL, "target"]]
for c in kandidat:
    if df[c].dtype == bool: df[c] = df[c].astype(int)
num_cols = [c for c in kandidat if pd.api.types.is_numeric_dtype(df[c])]
kat_cols = [c for c in kandidat if c not in num_cols and df[c].nunique() <= 60]
FITUR = num_cols + kat_cols
X = df[FITUR]

pra = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), num_cols),
    ("kat", make_pipeline(SimpleImputer(strategy="most_frequent"),
                          OneHotEncoder(handle_unknown="ignore", sparse_output=False)), kat_cols)])

# ---- split waktu 80:20, latih, evaluasi ----
batas = df[KOL_TANGGAL].quantile(0.8)
tr, te = df.index[df[KOL_TANGGAL] <= batas], df.index[df[KOL_TANGGAL] > batas]
model = Pipeline([("pra", pra), ("model", RandomForestRegressor(random_state=42, n_jobs=-1, **PARAM_RF))])
model.fit(X.loc[tr], df.loc[tr, "target"])

a_te, y_te = df.loc[te, ACUAN].values, df.loc[te, TARGET].values
p = a_te * (1 + model.predict(X.loc[te]))
mape = lambda y, q: float(np.mean(np.abs((y - q) / y)) * 100)
print(f"MAPE baseline (harga bulan lalu): {mape(y_te, a_te):.3f}%")
print(f"MAPE model Random Forest        : {mape(y_te, p):.3f}%")

per_kom = pd.DataFrame({"k": df.loc[te, KOL_KOM].values, "ape": np.abs((y_te - p) / y_te) * 100}).groupby("k")["ape"].mean()
pi = permutation_importance(model, X.loc[te], df.loc[te, "target"], n_repeats=3, random_state=42,
                            scoring="neg_mean_absolute_error", n_jobs=-1)
imp = pd.Series(pi.importances_mean, index=FITUR).sort_values()

# ---- simpan paket untuk app.py ----
TURUNAN = {c: df.groupby(KOL_KOM)[c].agg(lambda s: s.mode().iat[0]).to_dict()
           for c in kat_cols if c not in UTAMA and df.groupby(KOL_KOM)[c].nunique().max() == 1}
bundle = {
    "model": model, "fitur": FITUR, "num_cols": num_cols, "kat_cols": kat_cols,
    "utama": UTAMA, "turunan": TURUNAN,
    "pilihan": {c: sorted(df[c].dropna().astype(str).unique().tolist()) for c in kat_cols},
    "def_kat": {c: str(df[c].mode().iat[0]) for c in kat_cols},
    "def_num": {c: float(df[c].median()) for c in num_cols},
    "acuan_med": {k: float(v) for k, v in df.groupby(KOL_KOM)[ACUAN].median().round(-2).items()},
    "mape_kom": {k: float(v) for k, v in per_kom.items()},
    "top_fitur": imp.tail(5).index[::-1].tolist(),
    "tgl_default": str(df[KOL_TANGGAL].max().date()),
}
joblib.dump(bundle, OUT, compress=3)     # dikompres agar muat di Vercel / GitHub
import os, sklearn
ukuran = os.path.getsize(OUT) / 1e6
print(f"Tersimpan: {OUT} ({ukuran:.1f} MB)")
print("Tulis di requirements.txt:  scikit-learn==" + sklearn.__version__)
if ukuran > 90: print("PERINGATAN: di atas 90 MB. GitHub menolak file 100 MB ke atas. Kecilkan n_estimators / max_depth di PARAM_RF.")
