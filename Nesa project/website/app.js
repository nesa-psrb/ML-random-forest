(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const fmtID = new Intl.NumberFormat('id-ID');
  const fmtNum = (n, d = 2) => Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtRp = (n) => 'Rp ' + fmtID.format(Math.round(Number(n) || 0));
  const fmtPct = (n, d = 2) => fmtNum(n, d) + '%';

  const CHART_DATA = [
    { name: 'Cabai Merah Keriting', base: 15.62, mape: 3.38, short: ['Cabai M.', 'Keriting'] },
    { name: 'Bawang Merah', base: 15.58, mape: 3.44, short: ['Bawang', 'Merah'] },
    { name: 'Bawang Putih Honan', base: 14.73, mape: 3.09, short: ['Bawang P.', 'Honan'] },
    { name: 'Cabai Rawit Merah', base: 13.72, mape: 3.06, short: ['Cabai Rawit', 'Merah'] },
    { name: 'Gula Pasir Konsumsi', base: 10.6, mape: 2.03, short: ['Gula Pasir', 'Konsumsi'] },
    { name: 'Beras Premium', base: 10.52, mape: 2.55, short: ['Beras', 'Premium'] },
    { name: 'Minyak Goreng Kemasan Premium', base: 10.05, mape: 1.96, short: ['Minyak', 'Kemasan'] },
    { name: 'Telur Ayam Ras', base: 9.42, mape: 1.76, short: ['Telur', 'Ayam Ras'] },
    { name: 'Daging Ayam Ras', base: 9.04, mape: 1.88, short: ['Daging', 'Ayam Ras'] },
    { name: 'Daging Sapi Paha Belakang', base: 7.11, mape: 2.52, short: ['Daging Sapi', 'Belakang'] },
    { name: 'Minyak Goreng Minyakita', base: 4.41, mape: 2.55, short: ['Minyak', 'Minyakita'] },
    { name: 'Beras Medium', base: 3.19, mape: 1.99, short: ['Beras', 'Medium'] }
  ];

  const DOT_COLORS = ['#174c3c', '#1f7a5c', '#d9a441', '#e07a5f', '#2f9e77'];

  const ADV_FIELDS = [
    ['market_daily_inflow_volume_tons', 'advInflow'],
    ['logistics_freight_cost_per_kg_idr', 'advFreight'],
    ['trader_stock_holding_days', 'advHolding'],
    ['distance_to_production_hub_km', 'advDistance'],
    ['supply_pressure_index', 'advPressure']
  ];

  const STORE_HISTORY = 'nesa.demoHistory';

  const escapeHtml = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const initials = (text) => String(text || '?')
    .split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  function formatDateID(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    if (!m) return iso || '–';
    const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return Number(m[3]) + ' ' + bulan[Number(m[2]) - 1] + ' ' + m[1];
  }

  function smoothPath(pts, tension = 0.2) {
    if (!pts.length) return '';
    if (pts.length === 1) return 'M' + pts[0][0] + ',' + pts[0][1];
    let d = 'M' + pts[0][0].toFixed(2) + ',' + pts[0][1].toFixed(2);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) * tension;
      const c1y = p1[1] + (p2[1] - p0[1]) * tension;
      const c2x = p2[0] - (p3[0] - p1[0]) * tension;
      const c2y = p2[1] - (p3[1] - p1[1]) * tension;
      d += ' C' + c1x.toFixed(2) + ',' + c1y.toFixed(2) + ' ' + c2x.toFixed(2) + ',' + c2y.toFixed(2) + ' ' + p2[0].toFixed(2) + ',' + p2[1].toFixed(2);
    }
    return d;
  }

  function renderMainChart() {
    const host = $('#mainChart');
    if (!host) return;
    const wrap = $('#mainChartWrap');
    const tip = $('#chartTip');
    const W = 1040, H = 330;
    const m = { l: 46, r: 20, t: 16, b: 62 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const ymax = 17;
    const data = CHART_DATA;
    const x = (i) => m.l + (iw / (data.length - 1)) * i;
    const y = (v) => m.t + ih * (1 - v / ymax);

    let grid = '';
    [0, 4, 8, 12, 16].forEach((t) => {
      const yy = y(t);
      grid += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + yy.toFixed(2) + '" y2="' + yy.toFixed(2) + '" stroke="#e7efe9" stroke-width="1"/>';
      grid += '<text x="' + (m.l - 10) + '" y="' + (yy + 4).toFixed(2) + '" text-anchor="end" font-size="11" fill="#8a958f">' + t + '%</text>';
    });

    const basePts = data.map((d, i) => [x(i), y(d.base)]);
    const modelPts = data.map((d, i) => [x(i), y(d.mape)]);
    const baseLine = smoothPath(basePts);
    const modelLine = smoothPath(modelPts);
    const baseArea = baseLine + ' L' + x(data.length - 1).toFixed(2) + ',' + (m.t + ih) + ' L' + x(0).toFixed(2) + ',' + (m.t + ih) + ' Z';
    const modelArea = modelLine + ' L' + x(data.length - 1).toFixed(2) + ',' + (m.t + ih) + ' L' + x(0).toFixed(2) + ',' + (m.t + ih) + ' Z';

    let labels = '';
    data.forEach((d, i) => {
      labels += '<text x="' + x(i).toFixed(2) + '" y="' + (H - 36) + '" text-anchor="middle" font-size="10.5" fill="#8a958f">' +
        '<tspan x="' + x(i).toFixed(2) + '" dy="0">' + escapeHtml(d.short[0]) + '</tspan>' +
        '<tspan x="' + x(i).toFixed(2) + '" dy="14">' + escapeHtml(d.short[1]) + '</tspan></text>';
    });

    let dots = '';
    modelPts.forEach((p, i) => {
      dots += '<circle cx="' + p[0].toFixed(2) + '" cy="' + p[1].toFixed(2) + '" r="4" fill="#fff" stroke="' + DOT_COLORS[i % DOT_COLORS.length] + '" stroke-width="2.4"/>';
    });

    host.innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="presentation">' +
        '<defs>' +
          '<linearGradient id="gradBase" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#d9a441" stop-opacity=".16"/>' +
            '<stop offset="100%" stop-color="#d9a441" stop-opacity="0"/>' +
          '</linearGradient>' +
          '<linearGradient id="gradModel" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#1f7a5c" stop-opacity=".18"/>' +
            '<stop offset="100%" stop-color="#1f7a5c" stop-opacity="0"/>' +
          '</linearGradient>' +
        '</defs>' +
        grid +
        '<path d="' + baseArea + '" fill="url(#gradBase)"/>' +
        '<path d="' + modelArea + '" fill="url(#gradModel)"/>' +
        '<path d="' + baseLine + '" fill="none" stroke="#d9a441" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="6 5"/>' +
        '<path d="' + modelLine + '" fill="none" stroke="#174c3c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        dots +
        labels +
        '<line id="chartGuide" x1="0" x2="0" y1="' + m.t + '" y2="' + (m.t + ih) + '" stroke="#b7c9be" stroke-dasharray="4 4" visibility="hidden"/>' +
        '<circle id="chartDotBase" r="5" fill="#fff" stroke="#d9a441" stroke-width="2.5" visibility="hidden"/>' +
        '<circle id="chartDotModel" r="5.5" fill="#fff" stroke="#174c3c" stroke-width="3" visibility="hidden"/>' +
      '</svg>';

    const svg = host.querySelector('svg');
    const guide = svg.querySelector('#chartGuide');
    const dotBase = svg.querySelector('#chartDotBase');
    const dotModel = svg.querySelector('#chartDotModel');

    const showAt = (clientX) => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const sx = ((clientX - rect.left) * W) / rect.width;
      const step = iw / (data.length - 1);
      const idx = Math.max(0, Math.min(data.length - 1, Math.round((sx - m.l) / step)));
      const d = data[idx];
      const px = x(idx);
      const pb = y(d.base);
      const pm = y(d.mape);

      guide.setAttribute('x1', px.toFixed(2));
      guide.setAttribute('x2', px.toFixed(2));
      guide.setAttribute('visibility', 'visible');
      dotBase.setAttribute('cx', px.toFixed(2));
      dotBase.setAttribute('cy', pb.toFixed(2));
      dotBase.setAttribute('visibility', 'visible');
      dotModel.setAttribute('cx', px.toFixed(2));
      dotModel.setAttribute('cy', pm.toFixed(2));
      dotModel.setAttribute('visibility', 'visible');

      const drop = ((d.base - d.mape) / d.base) * 100;
      tip.innerHTML =
        '<b>' + escapeHtml(d.name) + '</b>' +
        '<i style="background:#d9a441"></i>Baseline ' + fmtPct(d.base) + '<br>' +
        '<i style="background:#174c3c"></i>Model ' + fmtPct(d.mape) + '<br>' +
        '<span style="color:#1f7a5c;font-weight:700">Error turun ' + fmtPct(drop, 1) + '</span>';
      tip.hidden = false;

      const wrapRect = wrap.getBoundingClientRect();
      const left = rect.left - wrapRect.left + (px / W) * rect.width;
      const top = rect.top - wrapRect.top + (Math.min(pb, pm) / H) * rect.height;
      const tipW = tip.offsetWidth;
      const maxLeft = wrap.clientWidth - tipW / 2 - 4;
      tip.style.left = Math.max(tipW / 2 + 4, Math.min(maxLeft, left)) + 'px';
      tip.style.top = Math.max(46, top) + 'px';
    };

    svg.addEventListener('mousemove', (e) => showAt(e.clientX));
    svg.addEventListener('mouseleave', () => {
      tip.hidden = true;
      guide.setAttribute('visibility', 'hidden');
      dotBase.setAttribute('visibility', 'hidden');
      dotModel.setAttribute('visibility', 'hidden');
    });
  }

  /* Toast and lightbox */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function initLightbox() {
    const box = $('#lightbox');
    const img = $('#lightboxImg');
    const cap = $('#lightboxCap');
    const close = $('#lightboxClose');
    if (!box) return;

    let lastFocus = null;

    const open = (source) => {
      lastFocus = source;
      img.src = source.currentSrc || source.src;
      img.alt = source.alt || '';
      const fig = source.closest('figure');
      const caption = fig ? fig.querySelector('figcaption') : null;
      const card = source.closest('.doc-card');
      const tag = card ? card.querySelector('.doc-tag') : null;
      const title = card ? card.querySelector('h3') : null;
      const docCaption = card && title
        ? [tag ? tag.textContent.trim() : '', title.textContent.trim()].filter(Boolean).join(' · ')
        : '';
      cap.textContent = caption ? caption.textContent : (docCaption || source.alt || '');
      box.hidden = false;
      document.body.style.overflow = 'hidden';
      close.focus();
    };
    const shut = () => {
      box.hidden = true;
      img.src = '';
      document.body.style.overflow = '';
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
      lastFocus = null;
    };

    $$('.fig-img').forEach((el) => {
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', 'Perbesar gambar: ' + (el.alt || 'dokumentasi'));
    });

    document.addEventListener('click', (e) => {
      const source = e.target.closest('.fig-img');
      if (source) open(source);
    });
    document.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('fig-img')) {
        e.preventDefault();
        open(e.target);
      }
    });
    close.addEventListener('click', shut);
    box.addEventListener('click', (e) => { if (e.target === box) shut(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !box.hidden) shut();
    });
  }

  /* Demo: model berjalan langsung di browser */
  function fillSelect(sel, items, placeholder) {
    sel.innerHTML = '';
    if (!items || !items.length) {
      sel.appendChild(new Option(placeholder || '–', ''));
      sel.disabled = true;
      return;
    }
    items.forEach((v) => sel.appendChild(new Option(v, v)));
    sel.disabled = false;
  }

  function updateAcuan() {
    const kom = $('#fKomoditas');
    const acuan = $('#fAcuan');
    if (!kom || !acuan) return;
    const tipikal = window.NesaModel.options.harga_tipikal[kom.value];
    if (tipikal != null) acuan.value = fmtID.format(Math.round(Number(tipikal)));
    else acuan.value = '';
  }

  function setTypicalPlaceholders() {
    const t = window.NesaModel.typical;
    const map = {
      advInflow: t.market_daily_inflow_volume_tons,
      advFreight: t.logistics_freight_cost_per_kg_idr,
      advHolding: t.trader_stock_holding_days,
      advDistance: t.distance_to_production_hub_km,
      advPressure: t.supply_pressure_index
    };
    Object.keys(map).forEach((id) => {
      const el = $('#' + id);
      if (el) el.placeholder = 'tipikal ' + fmtID.format(map[id]);
    });
  }

  function populateOptions() {
    const opsi = window.NesaModel.options;
    fillSelect($('#fKomoditas'), opsi.komoditas || [], 'Pilih komoditas');
    fillSelect($('#fProvinsi'), opsi.provinsi || [], 'Pilih provinsi');
    fillSelect($('#fPasar'), opsi.tipe_pasar || [], 'Pilih tipe pasar');
    const tgl = $('#fTanggal');
    if (tgl && !tgl.value) tgl.value = opsi.tanggal_default || '2026-10-19';
    const kom = $('#fKomoditas');
    if (kom && kom.options.length) kom.selectedIndex = 0;
    updateAcuan();
    const btn = $('#btnPredict');
    if (btn) btn.disabled = false;
  }

  function showError(msg) {
    const box = $('#demoError');
    if (!box) return;
    box.textContent = msg;
    box.hidden = false;
  }
  function hideError() {
    const box = $('#demoError');
    if (box) box.hidden = true;
  }

  function renderResult(res, payload) {
    const card = $('#resultCard');
    if (!card) return;
    card.hidden = false;

    const arah = res.arah || 'stabil';
    const persen = Number(res.perubahan_persen) || 0;
    const acuan = Number(res.harga_bulan_lalu) || 0;
    const pred = Number(res.prediksi) || 0;
    const max = Math.max(acuan, pred, 1);

    $('#resultTitle').textContent = 'Hasil prediksi: ' + payload.commodity_name;
    $('#resultSub').textContent = payload.province + ' · ' + payload.market_type + ' · ' + formatDateID(payload.tanggal);
    $('#resultPrice').textContent = fmtRp(pred);

    const pill = $('#resultPill');
    pill.className = 'pill ' + (arah === 'naik' ? 'pill-red' : arah === 'turun' ? 'pill-green' : 'pill-amber');
    pill.textContent = arah.charAt(0).toUpperCase() + arah.slice(1);

    $('#resultChange').textContent = (persen > 0 ? '+' : '') + fmtNum(persen, 2) + '% dibanding bulan lalu';
    $('#resultRange').textContent = 'Kisaran ' + fmtRp(res.kisaran_bawah) + ' – ' + fmtRp(res.kisaran_atas);
    $('#barAcuanLabel').textContent = fmtRp(acuan);
    $('#barPrediksiLabel').textContent = fmtRp(pred);
    $('#barAcuan').style.width = Math.max(4, Math.round((acuan / max) * 100)) + '%';
    $('#barPrediksi').style.width = Math.max(4, Math.round((pred / max) * 100)) + '%';
    $('#resultNote').textContent = 'Kisaran memakai MAPE komoditas pada data uji (±' + fmtNum(Number(res.mape_komoditas) || 0, 2) + '%). Prediksi bersifat statistik dan bukan jaminan harga di pasar.';

    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function loadHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORE_HISTORY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function renderHistory() {
    const body = $('#historyBody');
    const table = $('#historyTable');
    const empty = $('#historyEmpty');
    if (!body || !table || !empty) return;
    const list = loadHistory();
    body.innerHTML = list.map((h, i) => {
      const arah = h.arah || 'stabil';
      const pill = arah === 'naik' ? 'pill-red' : arah === 'turun' ? 'pill-green' : 'pill-amber';
      const colors = ['av-blue', 'av-green', 'av-amber', 'av-red'];
      const persen = Number(h.persen) || 0;
      return '<tr>' +
        '<td><div class="cell-commodity"><span class="cell-avatar ' + colors[i % colors.length] + '">' + escapeHtml(initials(h.komoditas)) + '</span>' + escapeHtml(h.komoditas) + '</div></td>' +
        '<td>' + escapeHtml(h.provinsi) + '</td>' +
        '<td>' + escapeHtml(formatDateID(h.tanggal)) + '</td>' +
        '<td class="num">' + fmtRp(h.prediksi) + '</td>' +
        '<td class="num">' + (persen > 0 ? '+' : '') + fmtNum(persen, 2) + '%</td>' +
        '<td><span class="pill ' + pill + '">' + escapeHtml(arah.charAt(0).toUpperCase() + arah.slice(1)) + '</span></td>' +
      '</tr>';
    }).join('');
    const has = list.length > 0;
    const scroller = table.closest('.table-scroll');
    if (scroller) scroller.hidden = !has;
    table.hidden = !has;
    empty.hidden = has;
  }

  function addHistory(res, payload) {
    const list = loadHistory();
    list.unshift({
      komoditas: payload.commodity_name,
      provinsi: payload.province,
      tanggal: payload.tanggal,
      acuan: Number(res.harga_bulan_lalu) || 0,
      prediksi: Number(res.prediksi) || 0,
      persen: Number(res.perubahan_persen) || 0,
      arah: res.arah || 'stabil',
      waktu: Date.now()
    });
    try { localStorage.setItem(STORE_HISTORY, JSON.stringify(list.slice(0, 12))); } catch (err) { /* localStorage bisa gagal di mode privat */ }
    renderHistory();
  }

  function initDemo() {
    const form = $('#demoForm');
    if (!form) return;

    setTypicalPlaceholders();
    populateOptions();
    renderHistory();

    $('#fKomoditas').addEventListener('change', updateAcuan);
    $('#fAcuan').addEventListener('blur', () => {
      const digits = $('#fAcuan').value.replace(/[^0-9]/g, '');
      if (digits) $('#fAcuan').value = fmtID.format(Number(digits));
    });

    $('#btnClearHistory').addEventListener('click', () => {
      try { localStorage.removeItem(STORE_HISTORY); } catch (err) { /* localStorage bisa gagal di mode privat */ }
      renderHistory();
      toast('Riwayat prediksi dihapus.');
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      hideError();

      const acuanDigits = $('#fAcuan').value.replace(/[^0-9]/g, '');
      if (!acuanDigits || Number(acuanDigits) <= 0) {
        showError('Isi harga bulan lalu dengan angka lebih dari nol.');
        return;
      }
      if (!$('#fTanggal').value) {
        showError('Tanggal prediksi belum diisi.');
        return;
      }

      const payload = {
        commodity_name: $('#fKomoditas').value,
        province: $('#fProvinsi').value,
        market_type: $('#fPasar').value,
        tanggal: $('#fTanggal').value,
        acuan: acuanDigits
      };
      ADV_FIELDS.forEach(([key, id]) => {
        const raw = $('#' + id).value.trim().replace(',', '.');
        if (raw !== '' && !Number.isNaN(Number(raw))) payload[key] = raw;
      });

      const btn = $('#btnPredict');
      const oldLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Menghitung…';

      try {
        const res = window.NesaModel.predict(payload);
        renderResult(res, payload);
        addHistory(res, payload);
        toast('Prediksi berhasil dihitung.');
      } catch (err) {
        showError(err.message);
      } finally {
        btn.textContent = oldLabel;
        btn.disabled = false;
      }
    });
  }

  function initNav() {
    const toggle = $('#navToggle');
    const links = $('#navLinks');
    if (!toggle || !links) return;
    const setOpen = (open) => {
      links.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.textContent = open ? 'Tutup' : 'Menu';
    };
    toggle.addEventListener('click', () => setOpen(!links.classList.contains('open')));
    links.addEventListener('click', (e) => {
      if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && links.classList.contains('open')) {
        setOpen(false);
        toggle.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && links.classList.contains('open')) setOpen(false);
    });
  }

  function initReveal() {
    $$('.reveal').forEach((el) => el.classList.add('visible'));
  }

  function init() {
    renderMainChart();
    initDemo();
    initLightbox();
    initNav();
    initReveal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
