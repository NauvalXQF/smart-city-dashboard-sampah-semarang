(function () {
  'use strict';

  // ---------- KONFIGURASI PERSONA, 2 TUGAS & 10 ITEM SUS ----------
  var PERSONA = {
    role: 'Analis / Staf Pengelola Data Persampahan Kota Semarang',
    context: 'Bayangkan Anda adalah Analis Data Dinas Lingkungan Hidup Kota Semarang yang diminta mengecek keandalan laporan sampah tahunan serta prioritas pemilahan sampah.'
  };

  var TASKS = [
    {
      id: 'task-1',
      code: 'Tugas 1 · CBQ 4 (Audit Anomali)',
      title: 'Temukan Tahun dengan Capaian Terkelola Terendah',
      prompt: 'Periksa tren capaian pengelolaan sampah. Temukan tahun dengan persentase tercatat terkelola paling rendah (<strong>27,5%</strong>), lalu klik batang tahun tersebut pada grafik <strong>Persentase Tercatat Terkelola per Tahun</strong> (atau baris tahunnya di tabel).',
      hint: 'Lihat grafik batang "Persentase Tercatat Terkelola per Tahun" atau tab "Ringkasan 2021–2025".',
      targets: ['chart:kelola:2024', 'chart:timbulan:terkelola:2024', 'chart:timbulan:timbulan:2024', 'row:yearly:2024']
    },
    {
      id: 'task-2',
      code: 'Tugas 2 · CBQ 1 (Kesenjangan)',
      title: 'Identifikasi Sampah Belum Tercatat (2025)',
      prompt: 'Pastikan filter aktif di tahun <strong>2025</strong>, lalu klik kartu atau komponen grafik yang menunjukkan volume/proporsi sampah yang <strong>belum tercatat terkelola</strong> (167.076 ton / 38,4%).',
      hint: 'Cek kartu KPI ke-3 ("Belum Tercatat Terkelola") atau segmen abu-abu pada grafik Donut.',
      requiredYear: 2025,
      wrongYearMsg: 'Filter tahun saat ini bukan 2025. Pilih tahun 2025 terlebih dahulu sebelum memilih komponen belum tercatat.',
      targets: ['kpi:belum', 'chart:donut:belum', 'breakdown:belum']
    },
    {
      id: 'task-3',
      code: 'Tugas 3 · CBQ 2 (Komposisi & Data Kosong)',
      title: 'Cari Kategori Berstatus NA pada Tahun 2021',
      prompt: 'Ubah filter tahun ke <strong>2021</strong>, lalu temukan dan klik kategori sampah yang berstatus <strong>NA (tidak tersedia di sumber)</strong> pada grafik atau tabel komposisi.',
      hint: 'Klik tombol tahun 2021 di header terlebih dahulu, lalu cek bagian paling bawah grafik "Komposisi Jenis Sampah" atau filter "NA" di tabel.',
      requiredYear: 2021,
      wrongYearMsg: 'Anda belum berada di tahun 2021. Ubah filter tahun ke 2021 terlebih dahulu (pada 2025 Kayu Ranting bernilai 2,0%).',
      targets: ['chart:komposisi:Kayu Ranting', 'row:komposisi:Kayu Ranting']
    },
    {
      id: 'task-4',
      code: 'Tugas 4 · CBQ 5 (Indeks Pertumbuhan)',
      title: 'Indikator yang Tumbuh Lebih Cepat (2025)',
      prompt: 'Pada grafik <strong>Indeks Timbulan vs Penduduk (2021 = 100)</strong>, klik titik tahun <strong>2025</strong> pada garis indikator yang tumbuh lebih cepat (+3,98%).',
      hint: 'Perhatikan grafik "Indeks Timbulan vs Penduduk" di kanan bawah, lalu klik titik tahun 2025 pada garis berwarna jingga (Penduduk).',
      targets: ['chart:indeks:penduduk:2025']
    },
    {
      id: 'task-5',
      code: 'Tugas 5 · Audit Validasi (Details on Demand)',
      title: 'Temukan Pemeriksaan Berstatus PERLU TINJAU',
      prompt: 'Buka panel <strong>Catatan &amp; Sumber</strong>, lalu temukan dan klik baris hasil validasi yang berstatus <strong>PERLU TINJAU</strong> pada tabel validasi.',
      hint: 'Klik tombol "Catatan & Sumber" di pojok kanan atas, gulir ke bagian paling bawah panel, lalu klik baris berstatus PERLU TINJAU.',
      targets: ['validasi:Keterbandingan definisi capaian 2024–2025']
    }
  ];

  // 10 Pernyataan SUS Standar (Bahasa Indonesia) — mudah diedit jika kelompok menyesuaikan redaksi
  var SUS_ITEMS = [
    { id: 1, polarity: 'pos', text: 'Saya rasa saya akan sering menggunakan dashboard ini.' },
    { id: 2, polarity: 'neg', text: 'Saya merasa dashboard ini terlalu rumit padahal seharusnya bisa lebih sederhana.' },
    { id: 3, polarity: 'pos', text: 'Saya merasa dashboard ini mudah digunakan.' },
    { id: 4, polarity: 'neg', text: 'Saya merasa membutuhkan bantuan orang teknis untuk dapat menggunakan dashboard ini.' },
    { id: 5, polarity: 'pos', text: 'Saya menemukan berbagai fitur pada dashboard ini terintegrasi dengan baik.' },
    { id: 6, polarity: 'neg', text: 'Saya merasa terlalu banyak ketidakkonsistenan dalam dashboard ini.' },
    { id: 7, polarity: 'pos', text: 'Saya membayangkan kebanyakan orang akan cepat belajar menggunakan dashboard ini.' },
    { id: 8, polarity: 'neg', text: 'Saya merasa dashboard ini sangat merepotkan atau canggung untuk digunakan.' },
    { id: 9, polarity: 'pos', text: 'Saya merasa sangat percaya diri saat menggunakan dashboard ini.' },
    { id: 10, polarity: 'neg', text: 'Saya perlu mempelajari banyak hal terlebih dahulu sebelum dapat menggunakan dashboard ini.' }
  ];

  var SESSION_DISMISS_KEY = 'ut_semarang_dismissed';
  var API_BASE = (window.location.hostname === 'dashboard-sampah.opankcs.com') ? '' : 'https://dashboard-sampah.opankcs.com';
  var API_ENDPOINT = API_BASE + '/api/results';

  // State machine: NORMAL | GATE | READY | RUNNING | PAUSED_ERROR | TASK_DONE | SUS_FORM | SUMMARY
  var utState = {
    phase: 'NORMAL',
    respondent: '',
    role: 'Mahasiswa',
    consent: false,
    consentAt: null,
    startedAt: null,
    finishedAt: null,
    taskIndex: 0,
    results: [], // [{ taskId, index, code, title, status: 'Berhasil'|'Gagal', durationMs, errors }]
    susAnswers: {}, // { 1: 1..5, ..., 10: 1..5 }
    susScore: null,
    comment: '',
    saveStatus: 'idle', // idle | saving | saved | error
    saveError: '',
    savedId: null,
    timer: {
      accumulatedMs: 0,
      runStartPerf: null,
      rafId: null,
      currentErrors: 0
    },
    hudPos: null,
    hudMinimized: false
  };

  var rootEl = null;

  // ---------- HELPERS ----------
  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function formatDuration(ms) {
    var safe = Math.max(0, ms || 0);
    var totalTenths = Math.floor(safe / 100);
    var tenths = totalTenths % 10;
    var totalSeconds = Math.floor(totalTenths / 10);
    var seconds = totalSeconds % 60;
    var minutes = Math.floor(totalSeconds / 60);
    var mm = minutes < 10 ? '0' + minutes : String(minutes);
    var ss = seconds < 10 ? '0' + seconds : String(seconds);
    return mm + ':' + ss + '.' + tenths;
  }

  function formatSec(ms) {
    return (ms / 1000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' dtk';
  }

  function currentElapsedMs() {
    var base = utState.timer.accumulatedMs;
    if (utState.phase === 'RUNNING' && utState.timer.runStartPerf !== null) {
      return base + (performance.now() - utState.timer.runStartPerf);
    }
    return base;
  }

  function ensureRoot() {
    if (!rootEl) {
      rootEl = document.createElement('div');
      rootEl.id = 'utRoot';
      rootEl.className = 'ut-root';
      document.body.appendChild(rootEl);
    }
    return rootEl;
  }

  function syncBodyClasses() {
    var locked = utState.phase === 'READY' || utState.phase === 'TASK_DONE';
    var running = utState.phase === 'RUNNING';
    var active = utState.phase !== 'NORMAL';
    var gateOpen = utState.phase === 'GATE' || utState.phase === 'PAUSED_ERROR' ||
      utState.phase === 'SUS_FORM' || utState.phase === 'SUMMARY';
    document.body.classList.toggle('ut-locked', locked);
    document.body.classList.toggle('ut-running', running);
    document.body.classList.toggle('ut-active', active && !gateOpen);
    document.body.classList.toggle('ut-gate-open', gateOpen);
  }

  function closeDetailsIfOpen() {
    var panel = document.getElementById('detailsPanel');
    var closeBtn = document.getElementById('detailsClose');
    if (panel && !panel.hidden && closeBtn) closeBtn.click();
  }

  // ---------- TIMER ENGINE ----------
  function stopTickLoop() {
    if (utState.timer.rafId) {
      window.clearInterval(utState.timer.rafId);
      utState.timer.rafId = null;
    }
  }

  function updateTimerDisplay() {
    var el = document.getElementById('utTimerValue');
    if (el) el.textContent = formatDuration(currentElapsedMs());
  }

  function startTickLoop() {
    stopTickLoop();
    updateTimerDisplay();
    utState.timer.rafId = window.setInterval(updateTimerDisplay, 100);
  }

  function resetTaskTimer() {
    stopTickLoop();
    utState.timer.accumulatedMs = 0;
    utState.timer.runStartPerf = null;
    utState.timer.currentErrors = 0;
  }

  function startTaskTimer() {
    utState.timer.accumulatedMs = 0;
    utState.timer.runStartPerf = performance.now();
    utState.timer.currentErrors = 0;
    startTickLoop();
  }

  function pauseTaskTimer() {
    if (utState.timer.runStartPerf !== null) {
      utState.timer.accumulatedMs += performance.now() - utState.timer.runStartPerf;
      utState.timer.runStartPerf = null;
    }
    stopTickLoop();
    updateTimerDisplay();
  }

  function resumeTaskTimer() {
    utState.timer.runStartPerf = performance.now();
    startTickLoop();
  }

  function finishTaskTimer() {
    pauseTaskTimer();
    return utState.timer.accumulatedMs;
  }

  // ---------- SUS CALCULATION ----------
  function calculateSusScore(answers) {
    var sum = 0;
    for (var i = 0; i < SUS_ITEMS.length; i += 1) {
      var item = SUS_ITEMS[i];
      var val = Number(answers[item.id]);
      if (!val || val < 1 || val > 5) return null;
      sum += item.polarity === 'pos' ? (val - 1) : (5 - val);
    }
    return Number((sum * 2.5).toFixed(1));
  }

  function susAdjective(score) {
    if (score === null || score === undefined) return '—';
    if (score >= 85) return 'Excellent (Sangat Baik)';
    if (score >= 70) return 'Good (Baik · Acceptable)';
    if (score >= 50) return 'OK (Marginal)';
    return 'Poor (Perlu Perbaikan)';
  }

  // ---------- TRANSITIONS ----------
  function openGate() {
    resetTaskTimer();
    utState.phase = 'GATE';
    utState.taskIndex = 0;
    utState.results = [];
    utState.susAnswers = {};
    utState.susScore = null;
    utState.comment = '';
    utState.saveStatus = 'idle';
    utState.saveError = '';
    utState.savedId = null;
    render();
  }

  function dismissToNormal() {
    resetTaskTimer();
    utState.phase = 'NORMAL';
    try { window.sessionStorage.setItem(SESSION_DISMISS_KEY, '1'); } catch (e) {}
    render();
  }

  function beginTesting(name, role, consented) {
    var cleanName = (name || '').trim();
    var errEl = document.getElementById('utGateError');
    if (!cleanName) {
      if (errEl) {
        errEl.textContent = 'Mohon isi nama atau inisial Anda terlebih dahulu.';
        errEl.hidden = false;
      }
      var nameInp = document.getElementById('utRespondentInput');
      if (nameInp) nameInp.focus();
      return;
    }
    if (!consented) {
      if (errEl) {
        errEl.textContent = 'Mohon centang persetujuan kesediaan menjadi responden untuk melanjutkan.';
        errEl.hidden = false;
      }
      var cb = document.getElementById('utConsentCheck');
      if (cb) cb.focus();
      return;
    }

    utState.respondent = cleanName;
    utState.role = (role || 'Mahasiswa').trim();
    utState.consent = true;
    utState.consentAt = new Date().toISOString();
    utState.startedAt = utState.consentAt;
    utState.finishedAt = null;
    utState.taskIndex = 0;
    utState.results = [];
    utState.susAnswers = {};
    utState.susScore = null;
    utState.comment = '';
    utState.saveStatus = 'idle';
    utState.hudMinimized = false;
    resetTaskTimer();
    utState.phase = 'READY';
    render();
  }

  function startCurrentTask() {
    if (utState.phase !== 'READY' && utState.phase !== 'TASK_DONE') return;
    utState.phase = 'RUNNING';
    utState.hudMinimized = false;
    startTaskTimer();
    render();
  }

  function pauseForError(customMsg) {
    if (utState.phase !== 'RUNNING') return;
    pauseTaskTimer();
    utState.timer.currentErrors += 1;
    utState.phase = 'PAUSED_ERROR';
    render(customMsg);
  }

  function resumeFromError() {
    if (utState.phase !== 'PAUSED_ERROR') return;
    utState.phase = 'RUNNING';
    resumeTaskTimer();
    render();
  }

  function finishCurrentTask(status) {
    if (utState.phase !== 'RUNNING') return;
    var durationMs = finishTaskTimer();
    var task = TASKS[utState.taskIndex];
    utState.results.push({
      taskId: task.id,
      index: utState.taskIndex + 1,
      code: task.code,
      title: task.title,
      status: status || 'Berhasil',
      durationMs: durationMs,
      errors: utState.timer.currentErrors
    });

    if (utState.taskIndex + 1 < TASKS.length) {
      utState.taskIndex += 1;
      resetTaskTimer();
      utState.phase = 'TASK_DONE';
      render();
    } else {
      closeDetailsIfOpen();
      utState.phase = 'SUS_FORM';
      render();
    }
  }

  function completeCurrentTask() {
    finishCurrentTask('Berhasil');
  }

  function failCurrentTask() {
    finishCurrentTask('Gagal');
  }

  function buildPayload(stats) {
    return {
      respondent: {
        name: utState.respondent,
        role: utState.role,
        consent: utState.consent,
        consentAt: utState.consentAt
      },
      persona: PERSONA.role,
      startedAt: utState.startedAt,
      finishedAt: utState.finishedAt,
      summary: {
        totalMs: Math.round(stats.totalMs),
        avgMs: Math.round(stats.avgMs),
        totalErrors: stats.totalErrors,
        passedCount: stats.passedCount,
        taskCount: stats.count,
        susScore: utState.susScore,
        susAdjective: susAdjective(utState.susScore)
      },
      tasks: utState.results.map(function (r) {
        return {
          index: r.index,
          taskId: r.taskId,
          code: r.code,
          title: r.title,
          status: r.status,
          durationMs: Math.round(r.durationMs),
          errors: r.errors
        };
      }),
      sus: SUS_ITEMS.map(function (item) {
        return {
          id: item.id,
          polarity: item.polarity,
          score: Number(utState.susAnswers[item.id])
        };
      }),
      comment: utState.comment
    };
  }

  function submitSusAndSave() {
    var score = calculateSusScore(utState.susAnswers);
    var errBox = document.getElementById('utSusError');
    if (score === null) {
      if (errBox) {
        errBox.textContent = 'Mohon jawab semua 10 pernyataan SUS (skala 1–5) sebelum mengirim.';
        errBox.hidden = false;
      }
      return;
    }

    var commentEl = document.getElementById('utSusComment');
    utState.comment = commentEl ? commentEl.value.trim() : '';
    utState.susScore = score;
    utState.finishedAt = new Date().toISOString();
    utState.saveStatus = 'saving';
    utState.saveError = '';
    utState.phase = 'SUMMARY';
    render();

    var stats = computeStats();
    var payload = buildPayload(stats);

    fetch(API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || !data.ok) throw new Error((data && data.error) || ('HTTP ' + res.status));
        utState.saveStatus = 'saved';
        utState.savedId = data.id || null;
        if (utState.phase === 'SUMMARY') render();
      });
    }).catch(function (err) {
      utState.saveStatus = 'error';
      utState.saveError = err && err.message ? err.message : 'Gagal menghubungi server';
      if (utState.phase === 'SUMMARY') render();
    });
  }

  // ---------- STATS & EXPORT HELPERS ----------
  function computeStats() {
    var results = utState.results.slice();
    var count = results.length || 1;
    var totalMs = results.reduce(function (sum, r) { return sum + r.durationMs; }, 0);
    var totalErrors = results.reduce(function (sum, r) { return sum + r.errors; }, 0);
    var avgMs = totalMs / count;
    var passedCount = results.filter(function (r) { return r.status === 'Berhasil'; }).length;
    var zeroErrorTasks = results.filter(function (r) { return r.status === 'Berhasil' && r.errors === 0; }).length;
    var successPct = (passedCount / count) * 100;
    var maxMs = Math.max.apply(null, results.map(function (r) { return r.durationMs; }).concat([1]));

    var fastest = results.slice().sort(function (a, b) { return a.durationMs - b.durationMs; })[0];
    var slowest = results.slice().sort(function (a, b) { return b.durationMs - a.durationMs; })[0];
    var mostErr = results.slice().sort(function (a, b) { return b.errors - a.errors; })[0];

    return {
      results: results,
      count: results.length,
      totalMs: totalMs,
      avgMs: avgMs,
      totalErrors: totalErrors,
      passedCount: passedCount,
      zeroErrorTasks: zeroErrorTasks,
      successPct: successPct,
      maxMs: maxMs,
      fastest: fastest,
      slowest: slowest,
      mostErr: mostErr
    };
  }

  function buildSummaryText(stats) {
    var lines = [
      'HASIL UJI USABILITY & SUS - DASHBOARD SAMPAH KOTA SEMARANG',
      'Responden: ' + utState.respondent + ' (' + utState.role + ')',
      'Kesediaan: Ya (' + utState.consentAt + ')',
      'Waktu Mulai: ' + utState.startedAt,
      'Waktu Selesai: ' + (utState.finishedAt || new Date().toISOString()),
      'Skor SUS: ' + (utState.susScore !== null ? utState.susScore + ' / 100 (' + susAdjective(utState.susScore) + ')' : '—'),
      'Total Waktu Tugas: ' + formatDuration(stats.totalMs) + ' (' + formatSec(stats.totalMs) + ')',
      'Rata-rata / Task: ' + formatSec(stats.avgMs),
      'Keberhasilan Task: ' + stats.passedCount + '/' + stats.count + ' berhasil',
      'Total Error: ' + stats.totalErrors,
      '',
      'Rincian Per Task:'
    ];
    stats.results.forEach(function (r) {
      lines.push('Task ' + r.index + ' [' + r.status + '] (' + r.title + '): ' + formatSec(r.durationMs) + ' | Error: ' + r.errors);
    });
    if (utState.comment) lines.push('', 'Komentar: ' + utState.comment);
    return lines.join('\n');
  }

  function buildCsvContent(stats) {
    var escCsv = function (v) {
      var s = String(v === null || v === undefined ? '' : v);
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var cols = [
      'timestamp_mulai', 'timestamp_selesai', 'nama', 'peran', 'bersedia', 'persona',
      'total_waktu_dtk', 'rata_rata_dtk', 'total_error', 'skor_sus', 'predikat_sus'
    ];
    TASKS.forEach(function (t, i) {
      cols.push('task' + (i + 1) + '_status', 'task' + (i + 1) + '_durasi_dtk', 'task' + (i + 1) + '_error');
    });
    SUS_ITEMS.forEach(function (s) { cols.push('sus_' + s.id); });
    cols.push('komentar');

    var vals = [
      escCsv(utState.startedAt),
      escCsv(utState.finishedAt || new Date().toISOString()),
      escCsv(utState.respondent),
      escCsv(utState.role),
      escCsv(utState.consent ? 'Ya' : 'Tidak'),
      escCsv(PERSONA.role),
      (stats.totalMs / 1000).toFixed(2),
      (stats.avgMs / 1000).toFixed(2),
      stats.totalErrors,
      utState.susScore !== null ? utState.susScore : '',
      escCsv(susAdjective(utState.susScore))
    ];
    TASKS.forEach(function (_, i) {
      var r = stats.results[i];
      vals.push(escCsv(r ? r.status : ''), r ? (r.durationMs / 1000).toFixed(2) : '', r ? r.errors : '');
    });
    SUS_ITEMS.forEach(function (s) {
      vals.push(utState.susAnswers[s.id] || '');
    });
    vals.push(escCsv(utState.comment));

    return '\uFEFF' + cols.join(',') + '\n' + vals.join(',');
  }

  function triggerDownload(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---------- RENDERERS ----------
  function renderGateHtml() {
    var roles = ['Mahasiswa', 'Masyarakat Umum', 'Peneliti / Akademisi', 'Staf / Pengelola Lingkungan'];
    var roleOptions = roles.map(function (r) {
      return '<option value="' + escapeHtml(r) + '"' + (utState.role === r ? ' selected' : '') + '>' + escapeHtml(r) + '</option>';
    }).join('');

    return '<div class="ut-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="utGateTitle">' +
      '<div class="ut-modal-card">' +
        '<span class="ut-modal-badge">Evaluasi Usability &amp; Kuesioner SUS</span>' +
        '<div>' +
          '<h2 id="utGateTitle" class="ut-modal-title">Uji Interaksi Dashboard Sampah Kota Semarang</h2>' +
          '<p class="ut-modal-desc" style="margin-top:6px;">Terima kasih telah meluangkan waktu. Anda akan mencoba <strong>' +
            TASKS.length + ' skenario tugas singkat</strong> pada dashboard asli, lalu mengisi kuesioner <strong>SUS (10 pertanyaan)</strong> di halaman ini.</p>' +
        '</div>' +
        '<div class="ut-persona-box">' +
          '<div class="ut-persona-kicker">Skenario Persona Anda</div>' +
          '<p>' + escapeHtml(PERSONA.context) + '</p>' +
        '</div>' +
        '<div class="ut-form-grid">' +
          '<div class="ut-field">' +
            '<label for="utRespondentInput">Nama / Inisial Responden <span class="ut-req">*</span></label>' +
            '<input id="utRespondentInput" type="text" class="ut-input" placeholder="Masukkan nama Anda" value="' + escapeHtml(utState.respondent) + '" autocomplete="name" />' +
          '</div>' +
          '<div class="ut-field">' +
            '<label for="utRoleSelect">Latar Belakang</label>' +
            '<select id="utRoleSelect" class="ut-input">' + roleOptions + '</select>' +
          '</div>' +
        '</div>' +
        '<label class="ut-consent-row" for="utConsentCheck">' +
          '<input id="utConsentCheck" type="checkbox"' + (utState.consent ? ' checked' : '') + ' />' +
          '<span>Saya bersedia menjadi responden secara sukarela dan menyetujui pencatatan waktu, keberhasilan/kesalahan tugas, serta jawaban kuesioner SUS untuk keperluan penelitian Kelompok 4 Undip.</span>' +
        '</label>' +
        '<div id="utGateError" class="ut-inline-error" hidden></div>' +
        '<div class="ut-modal-actions is-between">' +
          '<button type="button" class="ut-btn-secondary" data-ut-action="dismiss">Jelajah Dashboard Biasa</button>' +
          '<button type="button" class="ut-btn-primary" data-ut-action="begin">Mulai Pengujian</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderHudHtml() {
    var task = TASKS[utState.taskIndex];
    var isReady = utState.phase === 'READY';
    var isRunning = utState.phase === 'RUNNING';
    var isPaused = utState.phase === 'PAUSED_ERROR';
    var isDone = utState.phase === 'TASK_DONE';
    var prevResult = isDone && utState.results.length ? utState.results[utState.results.length - 1] : null;

    var timerCls = 'ut-timer-chip' + (isRunning ? ' is-running' : isPaused ? ' is-paused' : '');
    var hudCls = 'ut-hud' +
      (isRunning ? ' is-running' : '') +
      (isPaused ? ' is-paused' : '') +
      (utState.hudMinimized ? ' is-minimized' : '');

    var statusHtml = '';
    if (isReady) {
      statusHtml = '<div class="ut-hud-status"><span>Dashboard siap. Tekan tombol di bawah untuk menyalakan timer &amp; mulai.</span></div>';
    } else if (isDone && prevResult) {
      var isFail = prevResult.status === 'Gagal';
      statusHtml = '<div class="ut-hud-status ' + (isFail ? 'is-fail' : 'is-done') + '"><span>' +
        (isFail ? 'Task ' + prevResult.index + ' ditandai Gagal (' : '✓ Task ' + prevResult.index + ' Berhasil dalam ') +
        '<strong>' + formatDuration(prevResult.durationMs) + '</strong>, ' + prevResult.errors + ' error' +
        (isFail ? ')' : '') + '. Siap untuk tugas ke-' + (utState.taskIndex + 1) + '?</span></div>';
    } else if (isRunning) {
      statusHtml = '<div class="ut-hud-status is-running"><span><strong>Timer berjalan</strong> — klik langsung elemen jawaban pada dashboard.</span></div>';
    } else if (isPaused) {
      statusHtml = '<div class="ut-hud-status"><span>Timer dijeda sementara.</span></div>';
    }

    var leftAction;
    if (isReady || isDone) {
      leftAction = '<button type="button" class="ut-btn-primary ut-btn-sm" data-ut-action="start-task">▶ Start Task ' + (utState.taskIndex + 1) + '</button>';
    } else {
      leftAction = '<span class="ut-error-count' + (utState.timer.currentErrors > 0 ? ' has-errors' : '') + '">Kesalahan: ' + utState.timer.currentErrors + '</span>';
    }

    var rightAction = isRunning
      ? '<button type="button" class="ut-btn-secondary ut-btn-sm" data-ut-action="fail-task" title="Klik jika Anda tidak menemukan jawabannya (tercatat sebagai Gagal)">Lewati (Gagal)</button>'
      : '<button type="button" class="ut-btn-secondary ut-btn-sm" data-ut-action="dismiss">Keluar</button>';

    var minLabel = utState.hudMinimized ? 'Perbesar panel task' : 'Perkecil panel task';
    var minIcon = utState.hudMinimized ? '+' : '−';

    return '<section class="' + hudCls + '" id="utHud" aria-label="Panel Skenario Uji Usability">' +
      '<div class="ut-hud-head" id="utHudDrag">' +
        '<div class="ut-hud-head-left">' +
          '<span class="ut-drag-grip" aria-hidden="true">' +
            '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><circle cx="5" cy="4" r="1.2"/><circle cx="11" cy="4" r="1.2"/><circle cx="5" cy="8" r="1.2"/><circle cx="11" cy="8" r="1.2"/><circle cx="5" cy="12" r="1.2"/><circle cx="11" cy="12" r="1.2"/></svg>' +
          '</span>' +
          '<span class="ut-task-pill">Task ' + (utState.taskIndex + 1) + ' / ' + TASKS.length + '</span>' +
        '</div>' +
        '<div class="ut-hud-head-right">' +
          '<span class="' + timerCls + '"><span class="ut-timer-dot" aria-hidden="true"></span><span id="utTimerValue">' + formatDuration(currentElapsedMs()) + '</span></span>' +
          '<button type="button" class="ut-hud-icon-btn" data-ut-action="toggle-min" aria-label="' + minLabel + '" title="' + minLabel + '">' + minIcon + '</button>' +
          '<button type="button" class="ut-hud-icon-btn" data-ut-action="dismiss" aria-label="Keluar dari mode pengujian" title="Keluar ke mode normal">✕</button>' +
        '</div>' +
      '</div>' +
      '<div class="ut-hud-body">' +
        '<div class="ut-hud-meta"><span>' + escapeHtml(task.code) + '</span><span>Responden: ' + escapeHtml(utState.respondent) + '</span></div>' +
        '<h3 class="ut-hud-title">' + escapeHtml(task.title) + '</h3>' +
        '<p class="ut-hud-prompt">' + task.prompt + '</p>' +
        statusHtml +
        '<div class="ut-hud-actions">' + leftAction + rightAction + '</div>' +
      '</div>' +
    '</section>';
  }

  function renderErrorModalHtml(customMsg) {
    var task = TASKS[utState.taskIndex];
    var msg = customMsg || 'Elemen yang Anda pilih belum sesuai dengan target pertanyaan pada <strong>Task ' + (utState.taskIndex + 1) + '</strong>.';
    return '<div class="ut-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="utErrorTitle">' +
      '<div class="ut-modal-card">' +
        '<span class="ut-modal-badge is-danger">Kurang Tepat · Timer Dijeda</span>' +
        '<div>' +
          '<h2 id="utErrorTitle" class="ut-modal-title">Jawaban Kurang Tepat</h2>' +
          '<p class="ut-modal-desc" style="margin-top:6px;">' + msg + '</p>' +
        '</div>' +
        '<div class="ut-hud-status"><span><strong>Petunjuk:</strong> ' + escapeHtml(task.hint) + '</span></div>' +
        '<div class="ut-modal-actions is-between">' +
          '<span class="ut-error-count has-errors">Total error task ini: ' + utState.timer.currentErrors + '</span>' +
          '<button type="button" class="ut-btn-primary" data-ut-action="resume">Lanjut</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderSusFormHtml() {
    var answeredCount = Object.keys(utState.susAnswers).length;
    var itemsHtml = SUS_ITEMS.map(function (item) {
      var currentVal = Number(utState.susAnswers[item.id] || 0);
      var scaleBtns = [1, 2, 3, 4, 5].map(function (v) {
        return '<label class="ut-likert-opt' + (currentVal === v ? ' is-selected' : '') + '">' +
          '<input type="radio" name="sus_' + item.id + '" value="' + v + '"' + (currentVal === v ? ' checked' : '') + ' data-sus-id="' + item.id + '" />' +
          '<span>' + v + '</span>' +
        '</label>';
      }).join('');
      return '<div class="ut-sus-item">' +
        '<div class="ut-sus-q"><strong>' + item.id + '.</strong> ' + escapeHtml(item.text) + '</div>' +
        '<div class="ut-likert-row">' +
          '<span class="ut-likert-edge">Sangat Tidak Setuju</span>' +
          '<div class="ut-likert-group">' + scaleBtns + '</div>' +
          '<span class="ut-likert-edge">Sangat Setuju</span>' +
        '</div>' +
      '</div>';
    }).join('');

    return '<div class="ut-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="utSusTitle">' +
      '<div class="ut-modal-card ut-modal-wide">' +
        '<div class="ut-stats-head">' +
          '<span class="ut-modal-badge">Langkah Terakhir · Kuesioner SUS (<span id="utSusCounter">' + answeredCount + '</span>/' + SUS_ITEMS.length + ')</span>' +
          '<h2 id="utSusTitle" class="ut-modal-title" style="margin-top:8px;">Penilaian Pengalaman Pengguna (SUS)</h2>' +
          '<p class="ut-modal-desc" style="margin-top:4px;">Seluruh ' + TASKS.length + ' tugas telah selesai! Pilih skala <strong>1 (Sangat Tidak Setuju)</strong> hingga <strong>5 (Sangat Setuju)</strong> sesuai pengalaman Anda menggunakan dashboard.</p>' +
        '</div>' +
        '<div class="ut-sus-list">' + itemsHtml + '</div>' +
        '<div class="ut-field">' +
          '<label for="utSusComment">Saran / Komentar Singkat (opsional)</label>' +
          '<textarea id="utSusComment" class="ut-input ut-textarea" rows="2" placeholder="Apa yang paling membantu atau masih membingungkan di dashboard ini?">' + escapeHtml(utState.comment) + '</textarea>' +
        '</div>' +
        '<div id="utSusError" class="ut-inline-error" hidden></div>' +
        '<div class="ut-modal-actions is-between">' +
          '<span class="ut-stat-sub">Responden: <strong>' + escapeHtml(utState.respondent) + '</strong></span>' +
          '<button type="button" class="ut-btn-primary" data-ut-action="submit-sus">Kirim Jawaban &amp; Lihat Statistik</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderSummaryHtml() {
    var stats = computeStats();
    var rowsHtml = stats.results.map(function (r) {
      var widthPct = Math.max(4, (r.durationMs / stats.maxMs) * 100);
      var statusPill = r.status === 'Berhasil'
        ? '<span class="pill pill-success">Berhasil</span>'
        : '<span class="pill pill-danger">Gagal</span>';
      return '<tr>' +
        '<td><strong>Task ' + r.index + '</strong></td>' +
        '<td><div class="ut-stat-task-title">' + escapeHtml(r.title) + '</div><div class="ut-stat-task-code">' + escapeHtml(r.code) + '</div></td>' +
        '<td class="num"><div class="ut-dur-cell"><span>' + formatSec(r.durationMs) + '</span><span class="ut-dur-bar"><span style="width:' + widthPct.toFixed(1) + '%"></span></span></div></td>' +
        '<td class="num">' + r.errors + '</td>' +
        '<td>' + statusPill + '</td>' +
      '</tr>';
    }).join('');

    var syncBadge = '';
    if (utState.saveStatus === 'saving') {
      syncBadge = '<span class="ut-modal-badge">Menyimpan hasil ke server...</span>';
    } else if (utState.saveStatus === 'saved') {
      syncBadge = '<span class="ut-modal-badge is-success">✓ Tersimpan ke Server Rekap Kelompok</span>';
    } else if (utState.saveStatus === 'error') {
      syncBadge = '<span class="ut-modal-badge is-danger">Belum tersimpan ke server (' + escapeHtml(utState.saveError) + ') — gunakan Unduh CSV / Salin</span>';
    }

    return '<div class="ut-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="utStatsTitle">' +
      '<div class="ut-modal-card ut-modal-wide">' +
        '<div class="ut-stats-head">' +
          '<div class="ut-badges-row">' +
            '<span class="ut-modal-badge is-success">✓ Evaluasi Selesai</span>' +
            syncBadge +
          '</div>' +
          '<h2 id="utStatsTitle" class="ut-modal-title" style="margin-top:8px;">Statistik Pengujian &amp; Skor SUS</h2>' +
          '<p class="ut-modal-desc" style="margin-top:2px;">Terima kasih, <strong>' + escapeHtml(utState.respondent) + '</strong> · Selesai pukul ' + escapeHtml(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })) + '</p>' +
        '</div>' +

        '<div class="ut-stats-kpis">' +
          '<div class="ut-stat-box is-sus">' +
            '<span class="ut-stat-label">Skor SUS Anda</span>' +
            '<strong class="ut-stat-val">' + (utState.susScore !== null ? utState.susScore : '—') + '</strong>' +
            '<span class="ut-stat-sub">' + escapeHtml(susAdjective(utState.susScore)) + '</span>' +
          '</div>' +
          '<div class="ut-stat-box">' +
            '<span class="ut-stat-label">Total Waktu Tugas</span>' +
            '<strong class="ut-stat-val">' + formatDuration(stats.totalMs) + '</strong>' +
            '<span class="ut-stat-sub">Rata-rata ' + formatSec(stats.avgMs) + ' / tugas</span>' +
          '</div>' +
          '<div class="ut-stat-box">' +
            '<span class="ut-stat-label">Keberhasilan Tugas</span>' +
            '<strong class="ut-stat-val">' + stats.passedCount + ' / ' + stats.count + '</strong>' +
            '<span class="ut-stat-sub">' + Math.round(stats.successPct) + '% selesai</span>' +
          '</div>' +
          '<div class="ut-stat-box">' +
            '<span class="ut-stat-label">Total Error (Salah)</span>' +
            '<strong class="ut-stat-val ' + (stats.totalErrors > 0 ? 'is-danger' : 'is-success') + '">' + stats.totalErrors + '</strong>' +
            '<span class="ut-stat-sub">' + (stats.totalErrors === 0 ? 'Tanpa kesalahan klik' : 'Klik kurang tepat') + '</span>' +
          '</div>' +
        '</div>' +

        '<div class="ut-stats-table-wrap">' +
          '<table class="data-table ut-stats-table" aria-label="Rincian statistik per task">' +
            '<thead><tr><th scope="col">Task</th><th scope="col">Skenario</th><th scope="col" class="num">Durasi</th><th scope="col" class="num">Error</th><th scope="col">Status</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +

        '<div class="ut-modal-actions is-between">' +
          '<div class="ut-export-group">' +
            '<button type="button" class="ut-btn-secondary ut-btn-sm" id="utCopyBtn" data-ut-action="copy-stats">Salin Ringkasan</button>' +
            '<button type="button" class="ut-btn-secondary ut-btn-sm" data-ut-action="export-csv">Unduh CSV</button>' +
          '</div>' +
          '<div class="ut-export-group">' +
            '<button type="button" class="ut-btn-secondary ut-btn-sm" data-ut-action="restart">Ulangi</button>' +
            '<button type="button" class="ut-btn-primary ut-btn-sm" data-ut-action="dismiss">Selesai &amp; Jelajah</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function applyHudPosition() {
    var hud = document.getElementById('utHud');
    if (!hud || !utState.hudPos || window.innerWidth <= 640) return;
    hud.style.left = utState.hudPos.left + 'px';
    hud.style.top = utState.hudPos.top + 'px';
    hud.style.right = 'auto';
    hud.style.bottom = 'auto';
  }

  function bindHudDrag() {
    var handle = document.getElementById('utHudDrag');
    var hud = document.getElementById('utHud');
    if (!handle || !hud) return;

    handle.addEventListener('pointerdown', function (event) {
      if (window.innerWidth <= 640) return;
      if (event.target && event.target.closest && event.target.closest('button')) return;
      var rect = hud.getBoundingClientRect();
      var offsetX = event.clientX - rect.left;
      var offsetY = event.clientY - rect.top;

      function onMove(ev) {
        var maxX = Math.max(8, window.innerWidth - hud.offsetWidth - 8);
        var maxY = Math.max(8, window.innerHeight - hud.offsetHeight - 8);
        var left = Math.min(maxX, Math.max(8, ev.clientX - offsetX));
        var top = Math.min(maxY, Math.max(8, ev.clientY - offsetY));
        utState.hudPos = { left: left, top: top };
        applyHudPosition();
      }

      function onUp() {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
      }

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    });
  }

  function render(customErrorMsg) {
    var root = ensureRoot();
    syncBodyClasses();

    if (utState.phase === 'NORMAL') {
      root.innerHTML = '';
      return;
    }

    if (utState.phase === 'GATE') {
      root.innerHTML = renderGateHtml();
      var input = document.getElementById('utRespondentInput');
      if (input) input.focus();
      return;
    }

    if (utState.phase === 'SUS_FORM') {
      root.innerHTML = renderSusFormHtml();
      return;
    }

    if (utState.phase === 'SUMMARY') {
      root.innerHTML = renderSummaryHtml();
      return;
    }

    var html = renderHudHtml();
    if (utState.phase === 'PAUSED_ERROR') {
      html += renderErrorModalHtml(customErrorMsg);
    }
    root.innerHTML = html;
    applyHudPosition();
    bindHudDrag();
  }

  // ---------- TARGET EVALUATION ----------
  function findClosestAttr(node, selector) {
    var cur = node;
    while (cur && cur.nodeType === 1) {
      if (cur.matches && cur.matches(selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  function isSafeNavElement(node) {
    return !!findClosestAttr(
      node,
      '#utRoot, #yearPills, #yearSelect, #tabKomposisi, #tabTahunan, #komposisiToolbar, #komposisiPagination, .sort-btn, [data-reset-table], #detailsToggle, #glossaryToggle, #detailsClose, #detailsBackdrop, [data-open-details], .footer a, .skip-link'
    );
  }

  function evaluateTargetInteraction(event) {
    if (utState.phase !== 'RUNNING') return;
    var rawTarget = event.target;
    if (!rawTarget || rawTarget.nodeType !== 1) return;

    if (isSafeNavElement(rawTarget)) return;

    var answerEl = findClosestAttr(rawTarget, '[data-ut-target]');
    if (!answerEl) return;

    event.preventDefault();
    event.stopPropagation();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();

    var clickedKey = answerEl.getAttribute('data-ut-target');
    var task = TASKS[utState.taskIndex];
    var activeYear = window.DASHBOARD_UT_API ? window.DASHBOARD_UT_API.getYear() : null;
    var matchesTarget = task.targets.indexOf(clickedKey) !== -1;

    if (matchesTarget) {
      if (task.requiredYear && activeYear !== task.requiredYear) {
        pauseForError(task.wrongYearMsg);
        return;
      }
      completeCurrentTask();
      return;
    }

    if (task.requiredYear && activeYear !== task.requiredYear &&
        (clickedKey.indexOf('chart:komposisi:') === 0 || clickedKey.indexOf('row:komposisi:') === 0 ||
         clickedKey.indexOf('chart:donut:') === 0 || clickedKey.indexOf('kpi:') === 0)) {
      pauseForError(task.wrongYearMsg);
      return;
    }

    pauseForError();
  }

  // ---------- EVENTS ----------
  function bindEvents() {
    document.addEventListener('click', evaluateTargetInteraction, true);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        evaluateTargetInteraction(event);
      }
    }, true);

    var openBtn = document.getElementById('utOpenBtn');
    if (openBtn) {
      openBtn.addEventListener('click', function () {
        openGate();
      });
    }

    document.addEventListener('change', function (event) {
      var radio = event.target;
      if (!radio || !radio.getAttribute) return;
      var susId = radio.getAttribute('data-sus-id');
      if (!susId) return;
      utState.susAnswers[Number(susId)] = Number(radio.value);
      var group = radio.closest('.ut-likert-group');
      if (group) {
        Array.prototype.forEach.call(group.querySelectorAll('.ut-likert-opt'), function (lbl) {
          lbl.classList.toggle('is-selected', lbl.contains(radio));
        });
      }
      var counter = document.getElementById('utSusCounter');
      if (counter) counter.textContent = String(Object.keys(utState.susAnswers).length);
      var errBox = document.getElementById('utSusError');
      if (errBox && Object.keys(utState.susAnswers).length === SUS_ITEMS.length) errBox.hidden = true;
    });

    document.addEventListener('click', function (event) {
      var btn = event.target && event.target.closest ? event.target.closest('[data-ut-action]') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-ut-action');
      if (action === 'dismiss') {
        dismissToNormal();
      } else if (action === 'begin') {
        var inp = document.getElementById('utRespondentInput');
        var roleEl = document.getElementById('utRoleSelect');
        var cb = document.getElementById('utConsentCheck');
        beginTesting(inp ? inp.value : '', roleEl ? roleEl.value : '', cb ? cb.checked : false);
      } else if (action === 'start-task') {
        startCurrentTask();
      } else if (action === 'fail-task') {
        failCurrentTask();
      } else if (action === 'resume') {
        resumeFromError();
      } else if (action === 'submit-sus') {
        submitSusAndSave();
      } else if (action === 'toggle-min') {
        utState.hudMinimized = !utState.hudMinimized;
        render();
      } else if (action === 'restart') {
        openGate();
      } else if (action === 'copy-stats') {
        var text = buildSummaryText(computeStats());
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            btn.textContent = '✓ Tersalin!';
            window.setTimeout(function () { btn.textContent = 'Salin Ringkasan'; }, 1800);
          });
        }
      } else if (action === 'export-csv') {
        var slug = (utState.respondent || 'responden').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        triggerDownload('usability-sus-' + slug + '.csv', buildCsvContent(computeStats()), 'text/csv;charset=utf-8;');
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && utState.phase === 'GATE') {
        var active = document.activeElement;
        if (active && active.id === 'utRespondentInput') {
          event.preventDefault();
          var roleEl = document.getElementById('utRoleSelect');
          var cb = document.getElementById('utConsentCheck');
          beginTesting(active.value, roleEl ? roleEl.value : '', cb ? cb.checked : false);
        }
      }
    });
  }

  function shouldAutoOpenGate() {
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'test' || params.get('ut') === '1') {
        window.sessionStorage.removeItem(SESSION_DISMISS_KEY);
        return true;
      }
    } catch (e) {}
    try {
      return window.sessionStorage.getItem(SESSION_DISMISS_KEY) !== '1';
    } catch (e) {
      return true;
    }
  }

  function init() {
    bindEvents();
    if (shouldAutoOpenGate()) {
      openGate();
    }
  }

  window.DASHBOARD_UT = {
    PERSONA: PERSONA,
    TASKS: TASKS,
    SUS_ITEMS: SUS_ITEMS,
    getState: function () { return utState; },
    calculateSusScore: calculateSusScore,
    computeStats: computeStats,
    buildCsvContent: buildCsvContent,
    buildSummaryText: buildSummaryText,
    openGate: openGate,
    startCurrentTask: startCurrentTask,
    pauseForError: pauseForError,
    resumeFromError: resumeFromError,
    completeCurrentTask: completeCurrentTask,
    failCurrentTask: failCurrentTask
  };

  init();
})();
