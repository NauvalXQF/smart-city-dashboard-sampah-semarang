(function () {
  'use strict';

  // ---------- 5 TARGET TASKS ALIGNED WITH CBQ 1-5 & SUS ----------
  var TASKS = [
    {
      id: 'task-1',
      code: 'CBQ 4 · Audit Anomali',
      title: 'Temukan Tahun Capaian Terendah',
      prompt: 'Temukan tahun dengan persentase sampah tercatat terkelola paling rendah (<strong>27,5%</strong>), lalu klik batang tahun tersebut pada grafik <strong>Persentase Tercatat Terkelola per Tahun</strong> atau baris tahunnya di tabel.',
      hint: 'Lihat grafik batang "Persentase Tercatat Terkelola per Tahun" atau tab "Ringkasan 2021–2025".',
      targets: ['chart:kelola:2024', 'chart:timbulan:terkelola:2024', 'chart:timbulan:timbulan:2024', 'row:yearly:2024']
    },
    {
      id: 'task-2',
      code: 'CBQ 1 · Kesenjangan',
      title: 'Identifikasi Sampah Belum Tercatat (2025)',
      prompt: 'Pastikan filter aktif di tahun <strong>2025</strong>, lalu klik kartu atau komponen grafik yang menunjukkan volume/proporsi sampah yang <strong>belum tercatat terkelola</strong> (167.076 ton / 38,4%).',
      hint: 'Cek kartu KPI ke-3 ("Belum Tercatat Terkelola") atau segmen abu-abu pada grafik Donut.',
      requiredYear: 2025,
      wrongYearMsg: 'Filter tahun saat ini bukan 2025. Pilih tahun 2025 terlebih dahulu sebelum memilih komponen belum tercatat.',
      targets: ['kpi:belum', 'chart:donut:belum', 'breakdown:belum']
    },
    {
      id: 'task-3',
      code: 'CBQ 2 · Data Kosong (NA)',
      title: 'Cari Kategori Berstatus NA pada 2021',
      prompt: 'Ubah filter tahun ke <strong>2021</strong>, lalu klik kategori sampah yang berstatus <strong>NA (tidak tersedia di sumber)</strong> pada grafik atau tabel komposisi.',
      hint: 'Pilih tahun 2021 di header terlebih dahulu, lalu cek bagian paling bawah grafik "Komposisi Jenis Sampah" atau filter "NA" di tabel.',
      requiredYear: 2021,
      wrongYearMsg: 'Anda belum berada di tahun 2021. Ubah filter tahun ke 2021 terlebih dahulu (pada 2025 Kayu Ranting bernilai 2,0%).',
      targets: ['chart:komposisi:Kayu Ranting', 'row:komposisi:Kayu Ranting']
    },
    {
      id: 'task-4',
      code: 'CBQ 5 · Indeks Pertumbuhan',
      title: 'Indikator yang Tumbuh Lebih Cepat (2025)',
      prompt: 'Pada grafik <strong>Indeks Timbulan vs Penduduk (2021 = 100)</strong>, klik titik tahun <strong>2025</strong> pada garis indikator yang tumbuh lebih cepat (+3,98%).',
      hint: 'Perhatikan grafik "Indeks Timbulan vs Penduduk" di kanan bawah, lalu klik titik tahun 2025 pada garis berwarna jingga (Penduduk).',
      targets: ['chart:indeks:penduduk:2025']
    },
    {
      id: 'task-5',
      code: 'Audit Validasi · Details on Demand',
      title: 'Temukan Pemeriksaan Berstatus PERLU TINJAU',
      prompt: 'Buka panel <strong>Catatan &amp; Sumber</strong>, lalu temukan dan klik baris pemeriksaan validasi yang berstatus <strong>PERLU TINJAU</strong> pada tabel hasil validasi.',
      hint: 'Klik tombol "Catatan & Sumber" di pojok kanan atas, gulir ke bagian paling bawah panel, lalu klik baris berstatus PERLU TINJAU.',
      targets: ['validasi:Keterbandingan definisi capaian 2024–2025']
    }
  ];

  var SESSION_DISMISS_KEY = 'ut_semarang_dismissed';

  // State machine: NORMAL | GATE | READY | RUNNING | PAUSED_ERROR | TASK_DONE | SUMMARY
  var utState = {
    phase: 'NORMAL',
    respondent: '',
    taskIndex: 0,
    startedAt: null,
    results: [], // [{ taskId, title, code, durationMs, errors }]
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
    var gateOpen = utState.phase === 'GATE' || utState.phase === 'PAUSED_ERROR' || utState.phase === 'SUMMARY';
    document.body.classList.toggle('ut-locked', locked);
    document.body.classList.toggle('ut-running', running);
    document.body.classList.toggle('ut-active', active && utState.phase !== 'GATE' && utState.phase !== 'SUMMARY');
    document.body.classList.toggle('ut-gate-open', gateOpen);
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

  // ---------- TRANSITIONS ----------
  function openGate() {
    resetTaskTimer();
    utState.phase = 'GATE';
    utState.taskIndex = 0;
    utState.results = [];
    render();
  }

  function dismissToNormal() {
    resetTaskTimer();
    utState.phase = 'NORMAL';
    try { window.sessionStorage.setItem(SESSION_DISMISS_KEY, '1'); } catch (e) {}
    render();
  }

  function beginTesting(respondentName) {
    utState.respondent = (respondentName || '').trim() || 'Responden';
    utState.startedAt = new Date().toISOString();
    utState.taskIndex = 0;
    utState.results = [];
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

  function completeCurrentTask() {
    if (utState.phase !== 'RUNNING') return;
    var durationMs = finishTaskTimer();
    var task = TASKS[utState.taskIndex];
    utState.results.push({
      taskId: task.id,
      index: utState.taskIndex + 1,
      code: task.code,
      title: task.title,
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
      utState.phase = 'SUMMARY';
      render();
    }
  }

  function closeDetailsIfOpen() {
    var panel = document.getElementById('detailsPanel');
    var closeBtn = document.getElementById('detailsClose');
    if (panel && !panel.hidden && closeBtn) {
      closeBtn.click();
    }
  }

  // ---------- RENDERERS ----------
  function renderGateHtml() {
    return '<div class="ut-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="utGateTitle">' +
      '<div class="ut-modal-card">' +
        '<span class="ut-modal-badge">Mode Evaluasi Usability · SUS Task Runner</span>' +
        '<div>' +
          '<h2 id="utGateTitle" class="ut-modal-title">Uji Interaksi Dashboard Sampah Kota Semarang</h2>' +
          '<p class="ut-modal-desc" style="margin-top:6px;">Sebelum mengakses dashboard secara bebas, Anda akan diminta menyelesaikan <strong>' +
            TASKS.length + ' skenario tugas singkat</strong> untuk mengukur kemudahan navigasi dan kejelasan visual.</p>' +
        '</div>' +
        '<ul class="ut-gate-steps">' +
          '<li><span class="ut-step-num">1</span><span>Tekan <strong>Start Task</strong> untuk membuka interaksi dashboard dan menyalakan timer.</span></li>' +
          '<li><span class="ut-step-num">2</span><span>Gunakan filter tahun, grafik, tabel, atau panel detail secara normal, lalu klik <strong>elemen jawaban</strong> yang tepat.</span></li>' +
          '<li><span class="ut-step-num">3</span><span>Jika klik kurang tepat, timer otomatis berhenti sementara (<em>pause</em>) hingga Anda menekan <strong>Lanjut</strong>.</span></li>' +
        '</ul>' +
        '<div class="ut-field">' +
          '<label for="utRespondentInput">Nama / ID Responden (opsional)</label>' +
          '<input id="utRespondentInput" type="text" class="ut-input" placeholder="Contoh: Responden-01" value="' + escapeHtml(utState.respondent) + '" autocomplete="off" />' +
        '</div>' +
        '<div class="ut-modal-actions is-between">' +
          '<button type="button" class="ut-btn-secondary" data-ut-action="dismiss">Jelajah Dashboard Biasa</button>' +
          '<button type="button" class="ut-btn-primary" data-ut-action="begin">Mulai Pengujian →</button>' +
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
      statusHtml = '<div class="ut-hud-status"><span>Dashboard terkunci. Tekan tombol di bawah untuk mulai.</span></div>';
    } else if (isDone && prevResult) {
      statusHtml = '<div class="ut-hud-status is-done"><span>✓ Task ' + prevResult.index + ' selesai dalam <strong>' +
        formatDuration(prevResult.durationMs) + '</strong> (' + prevResult.errors + ' error). Siap untuk task berikutnya?</span></div>';
    } else if (isRunning) {
      statusHtml = '<div class="ut-hud-status is-running"><span><strong>Timer berjalan</strong> — klik jawaban langsung pada dashboard.</span></div>';
    } else if (isPaused) {
      statusHtml = '<div class="ut-hud-status"><span>Timer dijeda sementara.</span></div>';
    }

    var actionBtn = (isReady || isDone)
      ? '<button type="button" class="ut-btn-primary ut-btn-sm" data-ut-action="start-task">▶ Start Task ' + (utState.taskIndex + 1) + '</button>'
      : '<span class="ut-error-count' + (utState.timer.currentErrors > 0 ? ' has-errors' : '') + '">Kesalahan: ' + utState.timer.currentErrors + '</span>';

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
        '<div class="ut-hud-actions">' +
          actionBtn +
          '<button type="button" class="ut-btn-secondary ut-btn-sm" data-ut-action="dismiss">Keluar</button>' +
        '</div>' +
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
          '<button type="button" class="ut-btn-primary" data-ut-action="resume">Lanjut →</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function computeStats() {
    var results = utState.results.slice();
    var count = results.length || 1;
    var totalMs = results.reduce(function (sum, r) { return sum + r.durationMs; }, 0);
    var totalErrors = results.reduce(function (sum, r) { return sum + r.errors; }, 0);
    var avgMs = totalMs / count;
    var zeroErrorTasks = results.filter(function (r) { return r.errors === 0; }).length;
    var firstTryPct = (zeroErrorTasks / count) * 100;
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
      zeroErrorTasks: zeroErrorTasks,
      firstTryPct: firstTryPct,
      maxMs: maxMs,
      fastest: fastest,
      slowest: slowest,
      mostErr: mostErr
    };
  }

  function formatSec(ms) {
    return (ms / 1000).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' dtk';
  }

  function buildSummaryText(stats) {
    var lines = [
      'HASIL UJI USABILITY - DASHBOARD SAMPAH KOTA SEMARANG',
      'Responden: ' + utState.respondent,
      'Waktu Pengujian: ' + new Date().toLocaleString('id-ID'),
      'Total Waktu: ' + formatDuration(stats.totalMs) + ' (' + formatSec(stats.totalMs) + ')',
      'Rata-rata / Task: ' + formatSec(stats.avgMs),
      'Total Error: ' + stats.totalErrors,
      'First-Try Success Rate: ' + Math.round(stats.firstTryPct) + '% (' + stats.zeroErrorTasks + '/' + stats.count + ' task)',
      '',
      'Rincian Per Task:'
    ];
    stats.results.forEach(function (r) {
      lines.push('Task ' + r.index + ' (' + r.title + '): ' + formatSec(r.durationMs) + ' | Error: ' + r.errors);
    });
    return lines.join('\n');
  }

  function buildCsvContent(stats) {
    var escCsv = function (v) {
      var s = String(v === null || v === undefined ? '' : v);
      return '"' + s.replace(/"/g, '""') + '"';
    };
    var rows = [['responden', 'task_no', 'kode_cbq', 'judul_task', 'durasi_ms', 'durasi_detik', 'jumlah_error', 'total_waktu_detik', 'rata_rata_detik', 'total_error_keseluruhan', 'first_try_rate_persen'].join(',')];
    stats.results.forEach(function (r) {
      rows.push([
        escCsv(utState.respondent),
        r.index,
        escCsv(r.code),
        escCsv(r.title),
        Math.round(r.durationMs),
        (r.durationMs / 1000).toFixed(2),
        r.errors,
        (stats.totalMs / 1000).toFixed(2),
        (stats.avgMs / 1000).toFixed(2),
        stats.totalErrors,
        stats.firstTryPct.toFixed(1)
      ].join(','));
    });
    return rows.join('\n');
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

  function renderSummaryPlaceholderHtml() {
    var stats = computeStats();
    var rowsHtml = stats.results.map(function (r) {
      var widthPct = Math.max(4, (r.durationMs / stats.maxMs) * 100);
      var statusPill = r.errors === 0
        ? '<span class="pill pill-success">Tanpa error</span>'
        : '<span class="pill pill-warning">' + r.errors + '× salah</span>';
      return '<tr>' +
        '<td><strong>Task ' + r.index + '</strong></td>' +
        '<td><div class="ut-stat-task-title">' + escapeHtml(r.title) + '</div><div class="ut-stat-task-code">' + escapeHtml(r.code) + '</div></td>' +
        '<td class="num"><div class="ut-dur-cell"><span>' + formatSec(r.durationMs) + '</span><span class="ut-dur-bar"><span style="width:' + widthPct.toFixed(1) + '%"></span></span></div></td>' +
        '<td class="num">' + r.errors + '</td>' +
        '<td>' + statusPill + '</td>' +
      '</tr>';
    }).join('');

    var errHighlight = stats.totalErrors > 0 && stats.mostErr
      ? 'Task ' + stats.mostErr.index + ' (' + stats.mostErr.errors + ' error)'
      : 'Tidak ada kesalahan (0 error)';

    return '<div class="ut-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="utStatsTitle">' +
      '<div class="ut-modal-card ut-modal-wide">' +
        '<div class="ut-stats-head">' +
          '<div>' +
            '<span class="ut-modal-badge is-success">✓ Pengujian Selesai · ' + stats.count + ' / ' + TASKS.length + ' Task</span>' +
            '<h2 id="utStatsTitle" class="ut-modal-title" style="margin-top:8px;">Statistik Pengujian Usability</h2>' +
            '<p class="ut-modal-desc" style="margin-top:2px;">Responden: <strong>' + escapeHtml(utState.respondent) + '</strong> · Selesai pukul ' + escapeHtml(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })) + '</p>' +
          '</div>' +
        '</div>' +

        '<div class="ut-stats-kpis">' +
          '<div class="ut-stat-box">' +
            '<span class="ut-stat-label">Total Waktu</span>' +
            '<strong class="ut-stat-val">' + formatDuration(stats.totalMs) + '</strong>' +
            '<span class="ut-stat-sub">' + formatSec(stats.totalMs) + ' keseluruhan</span>' +
          '</div>' +
          '<div class="ut-stat-box">' +
            '<span class="ut-stat-label">Rata-rata / Task</span>' +
            '<strong class="ut-stat-val">' + formatSec(stats.avgMs) + '</strong>' +
            '<span class="ut-stat-sub">Dari ' + stats.count + ' skenario</span>' +
          '</div>' +
          '<div class="ut-stat-box">' +
            '<span class="ut-stat-label">Total Error (Salah)</span>' +
            '<strong class="ut-stat-val ' + (stats.totalErrors > 0 ? 'is-danger' : 'is-success') + '">' + stats.totalErrors + '</strong>' +
            '<span class="ut-stat-sub">' + (stats.totalErrors === 0 ? 'Akurasi sempurna' : 'Klik kurang tepat') + '</span>' +
          '</div>' +
          '<div class="ut-stat-box">' +
            '<span class="ut-stat-label">First-Try Success</span>' +
            '<strong class="ut-stat-val">' + Math.round(stats.firstTryPct) + '%</strong>' +
            '<span class="ut-stat-sub">' + stats.zeroErrorTasks + ' dari ' + stats.count + ' task mulus</span>' +
          '</div>' +
        '</div>' +

        '<div class="ut-stats-highlights">' +
          '<div><span>Task Tercepat:</span> <strong>' + (stats.fastest ? 'Task ' + stats.fastest.index + ' (' + formatSec(stats.fastest.durationMs) + ')' : '—') + '</strong></div>' +
          '<div><span>Task Terlama:</span> <strong>' + (stats.slowest ? 'Task ' + stats.slowest.index + ' (' + formatSec(stats.slowest.durationMs) + ')' : '—') + '</strong></div>' +
          '<div><span>Error Terbanyak:</span> <strong>' + errHighlight + '</strong></div>' +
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
            '<button type="button" class="ut-btn-secondary ut-btn-sm" data-ut-action="export-json">Unduh JSON</button>' +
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

    if (utState.phase === 'SUMMARY') {
      root.innerHTML = renderSummaryPlaceholderHtml();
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

  // ---------- TARGET EVALUATION (TAHAP 2) ----------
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

    // Never penalize HUD controls or safe navigation/filtering controls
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
    // Capture phase interception during active RUNNING phase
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

    document.addEventListener('click', function (event) {
      var btn = event.target && event.target.closest ? event.target.closest('[data-ut-action]') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-ut-action');
      if (action === 'dismiss') {
        dismissToNormal();
      } else if (action === 'begin') {
        var inp = document.getElementById('utRespondentInput');
        beginTesting(inp ? inp.value : '');
      } else if (action === 'start-task') {
        startCurrentTask();
      } else if (action === 'resume') {
        resumeFromError();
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
        triggerDownload('usability-test-' + slug + '.csv', buildCsvContent(computeStats()), 'text/csv;charset=utf-8;');
      } else if (action === 'export-json') {
        var jslug = (utState.respondent || 'responden').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        var payload = {
          respondent: utState.respondent,
          startedAt: utState.startedAt,
          finishedAt: new Date().toISOString(),
          summary: computeStats()
        };
        triggerDownload('usability-test-' + jslug + '.json', JSON.stringify(payload, null, 2), 'application/json');
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && utState.phase === 'GATE') {
        var active = document.activeElement;
        if (active && active.id === 'utRespondentInput') {
          event.preventDefault();
          beginTesting(active.value);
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

  // Public API for Tahap 2/3 target evaluation & QA
  window.DASHBOARD_UT = {
    TASKS: TASKS,
    getState: function () { return utState; },
    computeStats: computeStats,
    buildCsvContent: buildCsvContent,
    buildSummaryText: buildSummaryText,
    openGate: openGate,
    startCurrentTask: startCurrentTask,
    pauseForError: pauseForError,
    resumeFromError: resumeFromError,
    completeCurrentTask: completeCurrentTask
  };

  init();
})();
