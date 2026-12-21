"""
Aplikasi web demo prediksi harga pangan (Flask).

Jalankan lokal :  python app.py          -> buka http://localhost:5000
Vercel         :  taruh app.py, model_harga.pkl, requirements.txt, vercel.json di akar proyek lalu deploy.
                  Vercel otomatis mengenali variabel `app` (Flask) di file ini.

Butuh file model_harga.pkl di folder yang sama (atau set variabel lingkungan MODEL_PATH).
Halaman web : /  dan  /demo  (dua alamat yang sama)
API JSON    : POST /api/prediksi   |   GET /api/opsi   |   GET /health
"""
import os, re
import numpy as np, pandas as pd, joblib
from flask import Flask, request, render_template_string, jsonify

MODEL_PATH = os.environ.get("MODEL_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "model_harga.pkl"))
B = joblib.load(MODEL_PATH)
model = B["model"]

KOL_OTOMATIS = ("bulan", "minggu_ke", "hari_bulan")          # diturunkan dari tanggal
NUM_LANJUT = [c for c in B["num_cols"] if c not in KOL_OTOMATIS]
KAT_LANJUT = [c for c in B["kat_cols"] if c not in B["utama"] and c not in B["turunan"]]
KOM = B["utama"][0]


def rp(x):
    """61260.4 -> 'Rp 61.260'"""
    return "Rp " + f"{round(x):,}".replace(",", ".")


def ke_rupiah(t):
    """'Rp 60.000' -> 60000.0 (hanya mengambil digit)"""
    d = re.sub(r"[^0-9]", "", str(t))
    return float(d) if d else None


def ke_float(t, default):
    """'12,5' -> 12.5; kalau tidak valid pakai nilai default (median data latih)"""
    try: return float(str(t).replace(",", "."))
    except ValueError: return default


def hitung(form):
    """Isian formulir -> (hasil, error). Model memprediksi persen perubahan, lalu diubah ke rupiah."""
    kom = form.get(KOM)
    acuan = ke_rupiah(form.get("acuan"))
    if not acuan or acuan <= 0:
        return None, "Isi harga bulan lalu dengan angka lebih dari nol."
    tgl = pd.to_datetime(form.get("tanggal"), errors="coerce")
    if pd.isna(tgl):
        return None, "Tanggal tidak valid."

    baris = {}
    for c in B["utama"]:   baris[c] = form.get(c) or B["def_kat"][c]
    for c in B["turunan"]: baris[c] = B["turunan"][c].get(kom, B["def_kat"][c])
    for c in KAT_LANJUT:   baris[c] = form.get(c) or B["def_kat"][c]
    for c in NUM_LANJUT:   baris[c] = ke_float(form.get(c), B["def_num"][c])
    baris.update(bulan=tgl.month, minggu_ke=int(tgl.isocalendar().week), hari_bulan=tgl.day)

    perubahan = float(model.predict(pd.DataFrame([baris])[B["fitur"]])[0])
    prediksi = acuan * (1 + perubahan)
    persen = perubahan * 100
    mape = B["mape_kom"].get(kom, float(np.mean(list(B["mape_kom"].values()))))
    arah = "naik" if persen > 0.5 else "turun" if persen < -0.5 else "stabil"
    return {"prediksi": prediksi, "acuan": acuan, "persen": persen, "arah": arah,
            "persen_teks": f"{persen:+.1f}".replace(".", ",") + "%",
            "mape": mape, "bawah": prediksi * (1 - mape / 100), "atas": prediksi * (1 + mape / 100),
            "lebar_acuan": round(acuan / max(acuan, prediksi) * 100),
            "lebar_prediksi": round(prediksi / max(acuan, prediksi) * 100),
            "faktor": [f.replace("_", " ") for f in B["top_fitur"]]}, None


app = Flask(__name__)
app.jinja_env.filters["rp"] = rp

HTML = r"""
<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Prediksi Harga Pangan</title>
<style>
  :root{
    --bg:#F6F6F1; --card:#FEFEFA; --ink:#1F2A27; --muted:#6E726F; --line:#DADBD4;
    --accent:#E65F3F; --shadow:#DDE8DF; --naik:#D6452A; --turun:#2F7D55; --stabil:#B7791F;
  }
  *{box-sizing:border-box}
  body{margin:0; min-height:100vh; background:var(--bg); color:var(--ink);
       font-family:'Inter','Helvetica Neue',Arial,sans-serif; line-height:1.55; -webkit-font-smoothing:antialiased}
  .wrap{max-width:920px; margin:0 auto; padding:22px 24px 80px}
  header{display:flex; align-items:center; justify-content:space-between; padding-bottom:20px; border-bottom:1px solid var(--line)}
  .brand{display:flex; align-items:center; gap:10px}
  .logo{width:30px; height:30px; border-radius:50%; background:var(--ink); color:#fff; display:grid; place-items:center;
        font-family:ui-monospace,Menlo,Consolas,monospace; font-size:8px; font-weight:700; letter-spacing:.08em}
  .brand b{font-family:Georgia,'Times New Roman',serif; font-size:14px; display:block; line-height:1.2}
  .brand span{font-family:ui-monospace,Menlo,Consolas,monospace; font-size:8.5px; letter-spacing:.14em; text-transform:uppercase; color:var(--muted)}
  .status{font-family:ui-monospace,Menlo,Consolas,monospace; font-size:10px; color:var(--muted); display:flex; align-items:center; gap:8px}
  .status i{width:8px; height:8px; border-radius:50%; background:#4C9A6A; box-shadow:0 0 0 3px rgba(76,154,106,.18)}

  .hero{display:grid; grid-template-columns:1fr 386px; gap:56px; align-items:start; padding:70px 0 40px}
  .kicker{font-family:ui-monospace,Menlo,Consolas,monospace; font-size:10px; letter-spacing:.14em; text-transform:uppercase; color:var(--muted); margin-bottom:18px}
  .kicker b{color:var(--accent); font-weight:500; margin-right:8px}
  h1{font-family:Georgia,'Times New Roman',Times,serif; font-size:clamp(44px,8vw,66px); line-height:.94; font-weight:700; letter-spacing:-.055em; margin:0 0 26px}
  h1 em{color:var(--accent); font-weight:400; font-style:italic}
  .lede{color:var(--muted); font-size:14.5px; line-height:1.85; max-width:44ch; margin:0 0 26px}
  .tags{display:flex; gap:20px; flex-wrap:wrap}
  .tag{font-family:ui-monospace,Menlo,Consolas,monospace; font-size:10px}
  .tag b{color:var(--accent); margin-right:6px}

  .card{background:var(--card); border:1px solid var(--line); box-shadow:12px 12px 0 var(--shadow); padding:24px}
  .num{font-family:ui-monospace,Menlo,Consolas,monospace; font-size:13px; color:var(--accent)}
  h2{font-family:Georgia,'Times New Roman',serif; font-size:21px; font-weight:700; letter-spacing:-.02em; margin:6px 0 18px}
  label{display:block; font-family:ui-monospace,Menlo,Consolas,monospace; font-size:9px; letter-spacing:.14em;
        text-transform:uppercase; color:var(--muted); margin:14px 0 6px}
  input,select{width:100%; padding:10px 12px; font:inherit; font-size:14px; color:var(--ink); background:#fff;
        border:1px solid var(--ink); border-radius:0}
  input:focus,select:focus{outline:none; border-color:var(--accent); box-shadow:0 0 0 3px rgba(230,95,63,.15)}
  details{margin-top:18px; border-top:1px solid var(--line); padding-top:12px}
  summary{cursor:pointer; font-family:ui-monospace,Menlo,Consolas,monospace; font-size:10px; color:var(--muted)}
  summary:hover{color:var(--accent)}
  .grid2{display:grid; grid-template-columns:1fr 1fr; gap:0 12px}
  button{cursor:pointer; font-family:inherit; margin-top:22px; width:100%; padding:12px 14px; border:0; border-radius:0;
         background:var(--accent); color:#fff; font-size:12px; font-weight:700; transition:background .15s}
  button:hover{background:#D4512F}
  .err{margin-top:14px; padding:10px 12px; border:1px solid var(--naik); color:var(--naik); font-size:13px; background:#fff}

  .hasil{margin-top:34px}
  .big{font-family:Georgia,'Times New Roman',serif; font-size:clamp(40px,8vw,58px); font-weight:700; letter-spacing:-.04em; line-height:1; margin:8px 0 12px}
  .chip{display:inline-block; font-family:ui-monospace,Menlo,Consolas,monospace; font-size:11px; padding:4px 9px; border:1px solid var(--line); margin:0 6px 6px 0; background:#fff}
  .chip.naik{color:var(--naik); border-color:var(--naik)}
  .chip.turun{color:var(--turun); border-color:var(--turun)}
  .chip.stabil{color:var(--stabil); border-color:var(--stabil)}
  .bar{margin:16px 0 6px; font-family:ui-monospace,Menlo,Consolas,monospace; font-size:10px; color:var(--muted)}
  .track{height:12px; background:#ECECE6; margin:4px 0 10px}
  .track div{height:100%; background:var(--ink)}
  .track.p div{background:var(--accent)}
  .sub{font-family:ui-monospace,Menlo,Consolas,monospace; font-size:10px; color:var(--muted); margin:14px 0 6px}
  footer{margin-top:44px; padding-top:18px; border-top:1px solid var(--line); font-size:11.5px; color:var(--muted); line-height:1.7; max-width:70ch}
  @media (max-width:820px){ .hero{grid-template-columns:1fr; gap:34px; padding-top:40px} }
</style></head><body>
{% macro pilih(nama) %}
  <label>{{ nama|replace("_", " ") }}</label>
  <select name="{{ nama }}" id="{{ nama }}">
    {% for o in pilihan[nama] %}<option value="{{ o }}" {% if f[nama] == o %}selected{% endif %}>{{ o }}</option>{% endfor %}
  </select>
{% endmacro %}
<div class="wrap">
  <header>
    <div class="brand"><div class="logo">HRG</div><div><b>Harga Pangan</b><span>Prediksi berbasis ML</span></div></div>
    <div class="status"><i></i>model aktif</div>
  </header>

  <section class="hero">
    <div>
      <div class="kicker"><b>01</b>Regresi / Random Forest</div>
      <h1>Prediksi <em>harga</em> pangan</h1>
      <p class="lede">Pilih komoditas, wilayah, dan tanggal, lalu isi harga bulan lalu. Model memperkirakan harga bulan ini dari pola data harga sembako Indonesia.</p>
      <div class="tags">
        <div class="tag"><b>&#9679;</b>12 komoditas</div>
        <div class="tag"><b>&#9679;</b>38 provinsi</div>
        <div class="tag"><b>&#9679;</b>data 2026</div>
      </div>
    </div>

    <form method="post" class="card">
      <div class="num">01</div>
      <h2>Masukkan data</h2>
      {{ pilih(utama[0]) }}
      {{ pilih(utama[1]) }}
      {{ pilih(utama[2]) }}
      <div class="grid2">
        <div><label>Tanggal</label><input type="date" name="tanggal" value="{{ f.tanggal }}"></div>
        <div><label>Harga bulan lalu (Rp)</label><input type="text" name="acuan" id="acuan" inputmode="numeric" value="{{ f.acuan }}"></div>
      </div>
      {% if kat_lanjut or num_lanjut %}
      <details>
        <summary>Pengaturan lanjutan (opsional, sudah terisi nilai tipikal)</summary>
        {% for c in kat_lanjut %}{{ pilih(c) }}{% endfor %}
        <div class="grid2">
          {% for c in num_lanjut %}
          <div><label>{{ c|replace("_", " ") }}</label><input type="text" name="{{ c }}" inputmode="decimal" value="{{ f[c] }}"></div>
          {% endfor %}
        </div>
      </details>
      {% endif %}
      <button type="submit">Prediksi harga &rarr;</button>
      {% if error %}<div class="err">{{ error }}</div>{% endif %}
    </form>
  </section>

  {% if hasil %}
  <section class="card hasil">
    <div class="num">02</div>
    <h2>Hasil prediksi: {{ f[utama[0]] }}</h2>
    <div class="big">{{ hasil.prediksi|rp }}</div>
    <span class="chip {{ hasil.arah }}">{{ hasil.persen_teks }} dibanding bulan lalu ({{ hasil.arah }})</span>
    <span class="chip">kisaran {{ hasil.bawah|rp }} &ndash; {{ hasil.atas|rp }}</span>

    <div class="bar">Bulan lalu &middot; {{ hasil.acuan|rp }}</div>
    <div class="track"><div style="width:{{ hasil.lebar_acuan }}%"></div></div>
    <div class="bar">Prediksi &middot; {{ hasil.prediksi|rp }}</div>
    <div class="track p"><div style="width:{{ hasil.lebar_prediksi }}%"></div></div>

    <div class="sub">Faktor yang paling berpengaruh pada model secara umum</div>
    {% for k in hasil.faktor %}<span class="chip">{{ k }}</span>{% endfor %}
    <div class="sub">Kisaran memakai rata-rata kesalahan model untuk komoditas ini pada data uji (&plusmn;{{ "%.1f"|format(hasil.mape) }}%).</div>
  </section>
  {% endif %}

  <footer>
    <b>Catatan.</b> Model Random Forest, dilatih pada dataset harga sembako Indonesia 2026 (kemungkinan data simulasi). Prediksi bersifat statistik dan bukan jaminan harga di pasar.
  </footer>
</div>
<script>
  const ACUAN = {{ acuan_med|tojson }};
  const kom = document.getElementById('{{ utama[0] }}');
  const ac = document.getElementById('acuan');
  function fmt(n){ return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  kom.addEventListener('change', function(){ ac.value = fmt(ACUAN[kom.value] || 0); });
  if(!ac.value){ ac.value = fmt(ACUAN[kom.value] || 0); }
</script>
</body></html>
"""


@app.route("/", methods=["GET", "POST"])
@app.route("/demo", methods=["GET", "POST"])
def home():
    form = request.form if request.method == "POST" else {}
    f = {c: form.get(c, B["def_kat"][c]) for c in B["utama"] + KAT_LANJUT}
    f.update({c: form.get(c, f"{B['def_num'][c]:.4g}") for c in NUM_LANJUT})
    f["tanggal"] = form.get("tanggal", B["tgl_default"])
    f["acuan"] = form.get("acuan", "")
    hasil, error = None, None
    if request.method == "POST":
        hasil, error = hitung(form)
    return render_template_string(HTML, hasil=hasil, error=error, f=f, pilihan=B["pilihan"],
                                  utama=B["utama"], kat_lanjut=KAT_LANJUT, num_lanjut=NUM_LANJUT,
                                  acuan_med=B["acuan_med"])


# ---------- API JSON (untuk dipanggil dari website laporan lewat fetch) ----------
@app.route("/api/prediksi", methods=["POST", "OPTIONS"])
def api_prediksi():
    if request.method == "OPTIONS":
        return ("", 204)
    data = request.get_json(silent=True) or request.form
    hasil, error = hitung(data)
    if error:
        return jsonify(error=error), 400
    return jsonify(prediksi=round(hasil["prediksi"]), harga_bulan_lalu=round(hasil["acuan"]),
                   perubahan_persen=round(hasil["persen"], 2), arah=hasil["arah"],
                   kisaran_bawah=round(hasil["bawah"]), kisaran_atas=round(hasil["atas"]),
                   mape_komoditas=round(hasil["mape"], 2))


@app.route("/api/opsi")
def api_opsi():
    return jsonify(komoditas=B["pilihan"][KOM], provinsi=B["pilihan"][B["utama"][1]],
                   tipe_pasar=B["pilihan"][B["utama"][2]], harga_tipikal=B["acuan_med"],
                   tanggal_default=B["tgl_default"])


@app.route("/health")
def health():
    return jsonify(status="ok")


@app.after_request
def izinkan_cors(resp):
    """Izinkan website lain (website laporan) memanggil API. Ganti * dengan alamat websitemu agar lebih aman."""
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type, ngrok-skip-browser-warning"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return resp


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
