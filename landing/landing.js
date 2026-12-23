/* Sela Tugas v2.0 Landing Page — Hardware-Adaptive 3D Motion & Interactive Auto-Summary Alchemy */

(() => {
  const root = document.documentElement;
  root.classList.add('has-js');

  // 1. Hardware-tier detection ("HP kentang friendly")
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const lowMemory = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2;
  const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  const isLite = reducedMotion || saveData || lowMemory || (coarsePointer && lowCores);

  if (isLite) {
    root.dataset.perf = 'lite';
  }

  // 2. Scroll Reveal (lightweight IntersectionObserver, runs once per element)
  const revealNodes = document.querySelectorAll('[data-reveal]');
  if (!isLite && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );
    revealNodes.forEach((el) => io.observe(el));
  } else {
    revealNodes.forEach((el) => el.classList.add('is-in'));
  }

  // 3. Hero 3D Pointer Parallax (desktop fine pointer only, auto-paused off-screen)
  const heroStage = document.querySelector('#hero-3d-stage');
  const heroRig = document.querySelector('#hero-3d-rig');
  if (!isLite && !coarsePointer && heroStage && heroRig) {
    let targetRx = 4;
    let targetRy = -8;
    let currentRx = 4;
    let currentRy = -8;
    let rafId = 0;
    let stageVisible = true;

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          stageVisible = Boolean(entries[0] && entries[0].isIntersecting);
          if (!stageVisible && rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        },
        { threshold: 0.05 }
      ).observe(heroStage);
    }

    const animate = () => {
      if (!stageVisible) {
        rafId = 0;
        return;
      }
      currentRx += (targetRx - currentRx) * 0.12;
      currentRy += (targetRy - currentRy) * 0.12;
      heroRig.style.setProperty('--rx', `${currentRx.toFixed(2)}deg`);
      heroRig.style.setProperty('--ry', `${currentRy.toFixed(2)}deg`);
      if (Math.abs(targetRx - currentRx) > 0.05 || Math.abs(targetRy - currentRy) > 0.05) {
        rafId = requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    const schedule = () => {
      if (!rafId && stageVisible) rafId = requestAnimationFrame(animate);
    };

    heroStage.addEventListener('pointermove', (event) => {
      const rect = heroStage.getBoundingClientRect();
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      targetRy = -8 + nx * 16;
      targetRx = 4 - ny * 12;
      schedule();
    });

    heroStage.addEventListener('pointerleave', () => {
      targetRx = 4;
      targetRy = -8;
      schedule();
    });
  }

  // 4. Interactive 3D Auto-Summary Alchemy Lab (mirrors @sela/core hardened rules!)
  const SOURCES = {
    wa: {
      badge: 'Tempel Chat WA',
      text: [
        '[08:15, 23/12/2026] Pak Andi: Assalamualaikum teman-teman',
        'Selamat pagi, mohon perhatian untuk tugas minggu ini ya.',
        'Mata Kuliah: Interaksi Manusia & Komputer',
        'Tugas: Evaluasi Heuristik Aplikasi Kampus',
        '1. Pilih 1 aplikasi layanan mahasiswa',
        '2. Analisis 5 prinsip usability Bab 2.15',
        '3. Buat tabel temuan bug & rekomendasi',
        '4. Kumpulkan format PDF maksimal 26 Desember 2026 jam 23:59 WIB di Google Classroom.',
        'Terima kasih, semangat!'
      ].join('\n')
    },
    docx: {
      badge: 'Ekstrak Word (.docx)',
      text: [
        'Mata Kuliah: Rekayasa Perangkat Lunak',
        'Tugas: Laporan Pengujian Black-Box & Usability',
        '1. Susun 10 skenario uji fungsional utama',
        '2. Rekam hasil uji internal bersama tim di GitHub',
        '3. Kumpulkan umpan balik minimal 5 mahasiswa luar tim',
        'Deadline 30 Desember 2026 jam 20:00 WIB dalam format PDF di LMS.'
      ].join('\n')
    },
    pdf: {
      badge: 'Ekstrak PDF (.pdf)',
      text: [
        'Pertemuan tanggal 23/12/2026 membahas materi keamanan jaringan.',
        'Mata Kuliah: Jaringan Komputer',
        'Tugas: Analisis Protokol TLS 1.3 (Bab 4.20)',
        '1. Tangkap paket handshake menggunakan Wireshark',
        '2. Bandingkan latensi TLS 1.2 vs TLS 1.3',
        'Deadline pengumpulan 28 Desember 2026 jam 21.00 WIB.'
      ].join('\n')
    },
    quick: {
      badge: 'Ketik Cepat 1 Baris',
      text: 'Slide presentasi jaringan jumat 09:00 #Jarkom !tinggi ~25m'
    }
  };

  const parserInput = document.querySelector('#parser-input');
  const parserBtn = document.querySelector('#parser-try-btn');
  const sourceTiles = document.querySelectorAll('.source-tile');
  const sourceBadge = document.querySelector('#active-source-badge');
  const latencyEl = document.querySelector('#alchemy-latency');
  const engineOrb = document.querySelector('#engine-orb-3d');
  const hangCard = document.querySelector('#hang-card-3d');

  const outTitle = document.querySelector('#out-title');
  const outCourse = document.querySelector('#out-course');
  const outDue = document.querySelector('#out-due');
  const outPriority = document.querySelector('#out-priority');
  const outDuration = document.querySelector('#out-duration');
  const outStatus = document.querySelector('#out-status');

  const cardCourse = document.querySelector('#card-course');
  const cardDue = document.querySelector('#card-due');
  const cardTitle = document.querySelector('#card-title');
  const cardReq = document.querySelector('#card-req');
  const cardChecklist = document.querySelector('#card-checklist');
  const cardProgressFill = document.querySelector('#card-progress-fill');
  const cardProgressPct = document.querySelector('#card-progress-pct');
  const cardAlarmTone = document.querySelector('#card-alarm-tone');
  const cardDuration = document.querySelector('#card-duration');
  const cardStatus = document.querySelector('#card-status');

  const GREETING_RE =
    /^(?:ass?alam\w*|selamat\s+(?:pagi|siang|sore|malam)|halo\b|hai\b|mohon\s+perhatian|terima\s+kasih|makasih|semangat\b)/i;
  const REQ_RE = /\b(pdf|docx?|word|ppt|format|google\s+classroom|gcr|lms|kelompok|individu)\b/i;

  function estimateMinutes(step) {
    const low = step.toLowerCase();
    if (/\b(kumpul|upload|unggah|pilih)\b/.test(low)) return 10;
    if (/\b(makalah|laporan|bab|aplikasi|desain|rekam)\b/.test(low)) return 30;
    if (/\b(analisis|bandingkan|tabel|skenario|tangkap)\b/.test(low)) return 25;
    return 20;
  }

  function extractTime(windowText) {
    const colon = windowText.match(/(?:^|[\s(,])(?:jam|pukul|pkl\.?)?\s*([01]?\d|2[0-3]):([0-5]\d)(?:\s*(?:wib|wita|wit))?(?=$|[\s.,;)\n])/i);
    if (colon) return `${colon[1].padStart(2, '0')}:${colon[2]}`;
    const dotPref = windowText.match(/\b(?:jam|pukul|pkl\.?)\s*([01]?\d|2[0-3])\.([0-5]\d)(?=$|[\s,;)\n])/i);
    if (dotPref) return `${dotPref[1].padStart(2, '0')}:${dotPref[2]}`;
    const dotZone = windowText.match(/\b([01]?\d|2[0-3])\.([0-5]\d)\s*(?:wib|wita|wit)\b/i);
    if (dotZone) return `${dotZone[1].padStart(2, '0')}:${dotZone[2]}`;
    const spoken = windowText.match(/\b(?:jam|pukul)\s*([01]?\d|2[0-3])(?:\s*(pagi|siang|sore|malam))?\b/i);
    if (spoken) {
      let h = Number(spoken[1]);
      const p = (spoken[2] || '').toLowerCase();
      if (p === 'malam' && h === 12) return '23:59';
      if ((p === 'sore' || p === 'malam') && h >= 1 && h <= 11) h += 12;
      return `${String(h).padStart(2, '0')}:00`;
    }
    return null;
  }

  function extractDateLabel(text) {
    const findIn = (slice) => {
      const named = slice.match(/\b([0-3]?\d)\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|juni|jun|juli|jul|agustus|agt|september|sep|oktober|okt|november|nov|desember|des)(?:\s+(20\d{2}))?\b/i);
      if (named) {
        const m = named[2].slice(0, 3);
        const capM = m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
        return `${named[1]} ${capM}${named[3] ? ' ' + named[3] : ''}`;
      }
      const dmy = slice.match(/\b([0-3]?\d)[/-]([01]?\d)[/-](20\d{2})\b/);
      if (dmy) return `${dmy[1]}/${dmy[2]}/${dmy[3]}`;
      const rel = slice.match(/\b(hari ini|besok|lusa|senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/i);
      if (rel) return rel[1].charAt(0).toUpperCase() + rel[1].slice(1).toLowerCase();
      return null;
    };

    const cueRe = /\b(?:deadline|tenggat|batas|paling\s+lambat|maks(?:imal)?|sebelum|dikumpul\w*|kumpul\w*)\b/gi;
    let m;
    while ((m = cueRe.exec(text)) !== null) {
      const hit = findIn(text.slice(m.index, m.index + 96));
      if (hit) return hit;
    }
    return findIn(text);
  }

  function summarizeLive(raw) {
    const t0 = performance.now();
    const cleaned = String(raw || '')
      .replace(/\r\n/g, '\n')
      .replace(/^\s*\[\d{1,2}[:.]\d{2}(?:,\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)?\]\s*[^:\n]{1,40}:\s*/gm, '')
      .trim();

    const lines = cleaned
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !GREETING_RE.test(l));

    // Course
    let course = 'Umum';
    const hashCourse = cleaned.match(/#([A-Za-z0-9_-]{1,32})/);
    const labelCourse = cleaned.match(/(?:^|\n)\s*(?:mata\s+kuliah|matkul|mk)\s*[:\-]\s*([^\n,;]{2,80})/i);
    if (hashCourse) course = hashCourse[1];
    else if (labelCourse) {
      course = labelCourse[1].replace(/\s*\([^)]*(?:deadline|tenggat|20\d{2})[^)]*\)/gi, '').trim();
    }

    // Due date & time (prioritising deadline window)
    const dueDay = extractDateLabel(cleaned);
    let dueTime = null;
    const cueRe = /\b(?:deadline|tenggat|batas|paling\s+lambat|maks(?:imal)?|sebelum|kumpul\w*)\b/gi;
    let cm;
    while ((cm = cueRe.exec(cleaned)) !== null) {
      const hit = extractTime(cleaned.slice(cm.index, cm.index + 96));
      if (hit) { dueTime = hit; break; }
    }
    if (!dueTime) dueTime = extractTime(cleaned);

    // Priority
    let priority = 'medium';
    const prioTag = cleaned.match(/!(tinggi|sedang|rendah|high|medium|low)/i);
    if (prioTag) {
      const v = prioTag[1].toLowerCase();
      priority = v === 'tinggi' || v === 'high' ? 'high' : v === 'rendah' || v === 'low' ? 'low' : 'medium';
    } else if (/\b(uas|uts|wajib|urgent|penting|presentasi|maksimal|deadline)\b/i.test(cleaned)) {
      priority = 'high';
    }

    // Subtasks
    const subtasks = [];
    for (const line of lines) {
      if (/^\s*(?:\d+[.)]|[a-z][.)]|[-*•])\s+\S/i.test(line)) {
        const title = line.replace(/^\s*(?:\d+[.)]|[a-z][.)]|[-*•])\s+/i, '').replace(/[.]+$/, '').trim();
        if (title.length >= 4 && subtasks.length < 4) {
          subtasks.push({ title, minutes: estimateMinutes(title), done: false });
        }
      }
    }

    // Requirements
    const reqParts = [];
    if (/\bpdf\b/i.test(cleaned)) reqParts.push('Format PDF');
    else if (/\bdocx?|word\b/i.test(cleaned)) reqParts.push('Format Word');
    if (/google\s+classroom|\bgcr\b/i.test(cleaned)) reqParts.push('Google Classroom');
    else if (/\blms\b/i.test(cleaned)) reqParts.push('LMS');
    if (subtasks.length === 0 && lines.some((l) => REQ_RE.test(l))) reqParts.push('Ketentuan terdeteksi');

    // Clean Title
    let title = 'Catatan cepat';
    const explicitTitle = lines.find((l) => /^(?:tugas|judul|topik)\s*[:\-]\s*/i.test(l));
    if (explicitTitle) {
      title = explicitTitle.replace(/^(?:tugas|judul|topik)\s*[:\-]\s*/i, '').trim();
    } else {
      const contentLine = lines.find(
        (l) => !/^(?:mata\s+kuliah|matkul|mk|deadline|tenggat|pertemuan|\d+[.)]|[-*•])/i.test(l)
      ) || lines[0] || '';
      title = contentLine
        .replace(/#[A-Za-z0-9_-]+/g, '')
        .replace(/!(?:tinggi|sedang|rendah|high|medium|low)/gi, '')
        .replace(/~\d+\s*(?:m|menit|j|jam)\b/gi, '')
        .replace(/\b(?:hari ini|besok|lusa|senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/gi, '')
        .replace(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g, '')
        .replace(/\s+/g, ' ')
        .trim() || 'Catatan cepat';
    }

    // Duration
    const durTag = cleaned.match(/~(\d{1,3})\s*(m|menit|j|jam)\b/i);
    let minutes = 25;
    if (durTag) {
      minutes = durTag[2].toLowerCase().startsWith('j') ? Number(durTag[1]) * 60 : Number(durTag[1]);
    } else if (subtasks.length > 0) {
      minutes = subtasks.reduce((s, x) => s + x.minutes, 0);
    }

    const hasDeadline = Boolean(dueDay || dueTime);
    const elapsedMs = Math.max(0.05, performance.now() - t0);

    return {
      title: title.slice(0, 120),
      course: course.slice(0, 60),
      dueLabel: hasDeadline ? `${dueDay || 'Hari ini'} · ${dueTime || '23:59'} WIB` : 'Tanpa tanggal (Inbox)',
      shortDue: hasDeadline ? `${(dueDay || 'Hari ini').replace(/\s+20\d{2}/, '')} · ${dueTime || '23:59'}` : 'Inbox',
      priority,
      priorityLabel: priority === 'high' ? 'Tinggi' : priority === 'low' ? 'Rendah' : 'Sedang',
      minutes,
      subtasks,
      requirementText: reqParts.length > 0 ? `Ketentuan: ${reqParts.join(' · ')}` : 'Siap dicicil langsung di Mode Sela',
      statusLabel: hasDeadline ? 'Timeline Aktif' : 'Inbox Cepat',
      hasDeadline,
      elapsedMs
    };
  }

  let currentSteps = [];
  let currentPriority = 'high';

  function updateChecklistMetrics() {
    if (!cardProgressFill || !cardProgressPct || !cardAlarmTone) return;
    const total = currentSteps.length;
    const done = currentSteps.filter((s) => s.done).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    cardProgressFill.style.width = `${pct}%`;
    cardProgressPct.textContent = `${pct}%`;

    if (pct >= 75) {
      cardAlarmTone.textContent = 'Progres ≥ 75% · Nada Halus';
      cardAlarmTone.classList.add('is-calm');
    } else if (currentPriority === 'high') {
      cardAlarmTone.textContent = 'Alarm · Nada Mendesak';
      cardAlarmTone.classList.remove('is-calm');
    } else {
      cardAlarmTone.textContent = 'Alarm · Nada Sedang';
      cardAlarmTone.classList.add('is-calm');
    }
  }

  function renderChecklist() {
    if (!cardChecklist) return;
    cardChecklist.innerHTML = '';
    const list = currentSteps.length > 0
      ? currentSteps
      : [{ title: 'Mulai cicilan pertama (Mode Sela 25 menit)', minutes: 25, done: false }];
    currentSteps = list;

    list.forEach((step, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hang-check-btn${step.done ? ' is-done' : ''}`;
      btn.setAttribute('aria-pressed', String(step.done));
      btn.innerHTML = `
        <span class="hang-check-box" aria-hidden="true">${
          step.done
            ? '<svg width="11" height="11" viewBox="0 0 16 16" fill="none"><path d="M3.5 8.5 6.5 11.5 12.5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
            : ''
        }</span>
        <span class="hang-check-label"></span>
        <span class="hang-check-min tabular">${step.minutes}m</span>
      `;
      btn.querySelector('.hang-check-label').textContent = step.title;
      btn.addEventListener('click', () => {
        currentSteps[idx].done = !currentSteps[idx].done;
        renderChecklist();
      });
      li.appendChild(btn);
      cardChecklist.appendChild(li);
    });

    updateChecklistMetrics();
  }

  function runAlchemy(raw, animate) {
    if (!outTitle) return;
    const res = summarizeLive(raw);
    currentPriority = res.priority;
    currentSteps = res.subtasks;

    outTitle.textContent = res.title;
    outCourse.textContent = res.course;
    outDue.textContent = res.dueLabel;
    outPriority.textContent = res.priorityLabel;
    outDuration.textContent = `${res.minutes} menit`;
    outStatus.textContent = res.statusLabel;

    cardCourse.textContent = res.course;
    cardDue.textContent = res.shortDue;
    cardDue.className = `hang-badge tabular ${
      res.priority === 'high' ? 'hang-badge-high' : res.priority === 'low' ? 'hang-badge-low' : 'hang-badge-med'
    }`;
    cardTitle.textContent = res.title;
    cardReq.textContent = res.requirementText;
    cardDuration.textContent = `Slot Mode Sela · ${res.minutes}m`;
    cardStatus.textContent = res.hasDeadline ? 'HP · Laptop · Web' : 'Masuk Inbox Cepat';
    if (latencyEl) {
      latencyEl.textContent = `Diproses offline · ${res.elapsedMs.toFixed(2)} ms`;
    }

    renderChecklist();

    if (animate && !isLite) {
      if (hangCard) {
        hangCard.classList.remove('is-swinging');
        void hangCard.offsetWidth;
        hangCard.classList.add('is-swinging');
      }
      if (engineOrb) {
        engineOrb.classList.add('is-pulsing');
        setTimeout(() => engineOrb.classList.remove('is-pulsing'), 340);
      }
    }
  }

  if (parserInput) {
    runAlchemy(parserInput.value, false);
    parserInput.addEventListener('input', () => {
      if (sourceBadge) sourceBadge.textContent = 'Ketikan Sendiri';
      runAlchemy(parserInput.value, false);
    });
  }

  if (parserBtn && parserInput) {
    parserBtn.addEventListener('click', () => runAlchemy(parserInput.value, true));
  }

  sourceTiles.forEach((tile) => {
    tile.addEventListener('click', () => {
      const key = tile.getAttribute('data-source');
      const preset = SOURCES[key];
      if (!preset) return;
      sourceTiles.forEach((t) => t.classList.toggle('is-active', t === tile));
      if (sourceBadge) sourceBadge.textContent = preset.badge;
      if (parserInput) parserInput.value = preset.text;
      runAlchemy(preset.text, true);
    });
  });

  // 5. Interactive 3-Platform Feature Switcher
  const tabButtons = document.querySelectorAll('.feature-tab');
  const panels = document.querySelectorAll('.feature-panel');
  const frames = document.querySelectorAll('.showcase-frame');

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      tabButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      panels.forEach((panel) => {
        panel.hidden = panel.id !== `panel-${target}`;
      });
      frames.forEach((frame) => {
        frame.classList.toggle('is-visible', frame.getAttribute('data-panel') === target);
      });
    });
  });

  // 6. Windows Download Link Handoff Helper
  const handoff = document.querySelector('#handoff');
  const copyButton = document.querySelector('#copy-windows');
  const feedback = document.querySelector('#copy-status');
  const manualCopy = document.querySelector('#copy-fallback');
  const manualLink = document.querySelector('#windows-link');

  if (handoff && copyButton && feedback && manualCopy && manualLink) {
    handoff.hidden = false;
    copyButton.addEventListener('click', async () => {
      const link = new URL('./#windows', window.location.href).href;
      feedback.textContent = '';
      try {
        await navigator.clipboard.writeText(link);
        manualCopy.hidden = true;
        feedback.textContent = 'Link Windows disalin. Tinggal kirim ke laptopmu.';
      } catch {
        manualLink.value = link;
        manualCopy.hidden = false;
        manualLink.focus();
        manualLink.select();
        feedback.textContent = 'Salin link Windows dari kolom di bawah.';
      }
    });
  }
})();
