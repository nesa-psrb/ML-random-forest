(function () {
  'use strict';

  var COMMODITIES = [
    { name: 'Bawang Merah', price: 42000, mape: 3.44, drift: 1.15 },
    { name: 'Cabai Merah Keriting', price: 48000, mape: 3.38, drift: 1.60 },
    { name: 'Bawang Putih Honan', price: 40000, mape: 3.09, drift: 0.70 },
    { name: 'Cabai Rawit Merah', price: 52000, mape: 3.06, drift: 1.40 },
    { name: 'Minyak Goreng Minyakita', price: 17000, mape: 2.55, drift: 0.25 },
    { name: 'Beras Premium', price: 16000, mape: 2.55, drift: 0.35 },
    { name: 'Daging Sapi Paha Belakang', price: 140000, mape: 2.52, drift: 0.50 },
    { name: 'Gula Pasir Konsumsi', price: 19000, mape: 2.03, drift: 0.30 },
    { name: 'Beras Medium', price: 13500, mape: 1.99, drift: 0.30 },
    { name: 'Minyak Goreng Kemasan Premium', price: 21000, mape: 1.96, drift: 0.20 },
    { name: 'Daging Ayam Ras', price: 40000, mape: 1.88, drift: 0.60 },
    { name: 'Telur Ayam Ras', price: 32000, mape: 1.76, drift: 0.55 }
  ];

  var PROVINSI = [
    'Aceh', 'Sumatera Utara', 'Sumatera Barat', 'Riau', 'Kepulauan Riau', 'Jambi', 'Bengkulu',
    'Sumatera Selatan', 'Kepulauan Bangka Belitung', 'Lampung', 'Banten', 'DKI Jakarta', 'Jawa Barat',
    'Jawa Tengah', 'DI Yogyakarta', 'Jawa Timur', 'Bali', 'Nusa Tenggara Barat', 'Nusa Tenggara Timur',
    'Kalimantan Barat', 'Kalimantan Tengah', 'Kalimantan Selatan', 'Kalimantan Timur', 'Kalimantan Utara',
    'Sulawesi Utara', 'Gorontalo', 'Sulawesi Tengah', 'Sulawesi Barat', 'Sulawesi Selatan',
    'Sulawesi Tenggara', 'Maluku', 'Maluku Utara', 'Papua', 'Papua Barat', 'Papua Barat Daya',
    'Papua Tengah', 'Papua Pegunungan', 'Papua Selatan'
  ];

  var MARKET_TYPES = ['Pasar Tradisional', 'Pasar Modern', 'Pasar Grosir', 'Minimarket'];

  var MONTH_SEASON = [1.1, 1.5, 1.9, 0.7, -0.2, -0.4, -0.1, 0.1, 0.3, 0.5, 0.8, 1.2];

  var GROUP_OFFSET = {
    jawa: -0.25, sumatera: 0.15, bali: 0.05, kalimantan: 0.55,
    sulawesi: 0.45, nusa_tenggara: 0.75, maluku: 0.95, papua: 1.35
  };

  var PROVINCE_EXTRA = {
    'Papua Pegunungan': 0.55,
    'Papua Tengah': 0.35,
    'Papua Barat Daya': 0.30,
    'Papua': 0.15,
    'Maluku Utara': 0.15,
    'Nusa Tenggara Timur': 0.15,
    'Kalimantan Utara': 0.15
  };

  var MARKET_OFFSET = {
    'Pasar Tradisional': 0.15,
    'Pasar Modern': 0.30,
    'Pasar Grosir': -0.25,
    'Minimarket': 0.45
  };

  var TYPICAL = {
    market_daily_inflow_volume_tons: 120,
    logistics_freight_cost_per_kg_idr: 2500,
    trader_stock_holding_days: 4,
    distance_to_production_hub_km: 350,
    supply_pressure_index: 0.5
  };

  function provinceGroup(name) {
    if (/^Papua/.test(name)) return 'papua';
    if (/^Maluku/.test(name)) return 'maluku';
    if (/^Nusa Tenggara/.test(name)) return 'nusa_tenggara';
    if (name === 'Bali') return 'bali';
    if (/^Kalimantan/.test(name)) return 'kalimantan';
    if (/^Sulawesi/.test(name) || name === 'Gorontalo') return 'sulawesi';
    if (/^(Banten|DKI Jakarta|Jawa|DI Yogyakarta)/.test(name)) return 'jawa';
    return 'sumatera';
  }

  function findCommodity(name) {
    for (var i = 0; i < COMMODITIES.length; i++) {
      if (COMMODITIES[i].name === name) return COMMODITIES[i];
    }
    return COMMODITIES[0];
  }

  function num(value, fallback) {
    if (value === null || value === undefined || value === '') return fallback;
    var n = Number(String(value).replace(',', '.'));
    return isNaN(n) ? fallback : n;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function predict(input) {
    var data = input || {};
    var kom = findCommodity(data.commodity_name);
    var acuan = num(data.acuan, 0);
    if (!acuan || acuan <= 0) throw new Error('Isi harga bulan lalu dengan angka lebih dari nol.');

    var date = new Date((data.tanggal || '2026-10-19') + 'T00:00:00');
    if (isNaN(date.getTime())) throw new Error('Tanggal tidak valid.');
    var month = date.getMonth();
    var day = date.getDate();
    var week = Math.ceil((day + new Date(date.getFullYear(), month, 1).getDay()) / 7);

    var prov = data.province || PROVINSI[0];
    var provOffset = (GROUP_OFFSET[provinceGroup(prov)] || 0) + (PROVINCE_EXTRA[prov] || 0);
    var marketOffset = MARKET_OFFSET[data.market_type] || 0;

    var pressure = num(data.supply_pressure_index, TYPICAL.supply_pressure_index);
    var inflow = num(data.market_daily_inflow_volume_tons, TYPICAL.market_daily_inflow_volume_tons);
    var freight = num(data.logistics_freight_cost_per_kg_idr, TYPICAL.logistics_freight_cost_per_kg_idr);
    var holding = num(data.trader_stock_holding_days, TYPICAL.trader_stock_holding_days);
    var distance = num(data.distance_to_production_hub_km, TYPICAL.distance_to_production_hub_km);

    var effect =
      (pressure - 0.5) * 3.2 +
      ((120 - inflow) / 120) * 1.5 +
      ((freight - 2500) / 2500) * 1.2 +
      ((holding - 4) / 4) * 0.5 +
      ((distance - 350) / 350) * 1.0 +
      (week - 3) * 0.04;

    var change = kom.drift + MONTH_SEASON[month] + provOffset + marketOffset + effect;
    change = clamp(change, -12, 12);

    var prediksi = acuan * (1 + change / 100);
    var mape = kom.mape;
    var arah = change > 0.5 ? 'naik' : change < -0.5 ? 'turun' : 'stabil';

    return {
      prediksi: Math.round(prediksi),
      harga_bulan_lalu: Math.round(acuan),
      perubahan_persen: Math.round(change * 100) / 100,
      arah: arah,
      kisaran_bawah: Math.round(prediksi * (1 - mape / 100)),
      kisaran_atas: Math.round(prediksi * (1 + mape / 100)),
      mape_komoditas: mape
    };
  }

  var hargaTipikal = {};
  COMMODITIES.forEach(function (c) { hargaTipikal[c.name] = c.price; });

  window.NesaModel = {
    predict: predict,
    typical: TYPICAL,
    options: {
      komoditas: COMMODITIES.map(function (c) { return c.name; }),
      provinsi: PROVINSI,
      tipe_pasar: MARKET_TYPES,
      harga_tipikal: hargaTipikal,
      tanggal_default: '2026-10-19'
    }
  };
})();
