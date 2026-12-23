/* Sela Tugas v2.0 Landing Page — Hardware-Adaptive 3D Motion & Live Parser Sandbox */

(() => {
  const root = document.documentElement;
  root.classList.add('has-js');

  // 1. Hardware-tier detection ("HP kentang friendly"):
  // Automatically disables continuous 3D parallax & heavy effects on low-RAM / Save-Data / reduced-motion devices.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const lowMemory = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2;
  const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  const isLite = reducedMotion || saveData || lowMemory || (coarsePointer && lowCores);

  if (isLite) {
    root.dataset.perf = 'lite';
  }

  // 2. Scroll Reveal (IntersectionObserver — lightweight, runs once per element)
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
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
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

  // 4. Interactive Smart Indonesian Parser Sandbox (mirrors @sela/core rules)
  const parserInput = document.querySelector('#parser-input');
  const parserBtn = document.querySelector('#parser-try-btn');
  const presetChips = document.querySelectorAll('.preset-chip');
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
  const cardPriority = document.querySelector('#card-priority');
  const cardDuration = document.querySelector('#card-duration');
  const cardStatus = document.querySelector('#card-status');

  function parseStudentSentence(raw) {
    let text = String(raw || '').trim();
    let course = 'Umum';
    let priority = 'medium';
    let minutes = 25;
    let dueDay = null;
    let dueTime = null;

    // #Course
    const courseMatch = text.match(/#([A-Za-z0-9_-]{1,32})/);
    if (courseMatch) {
      course = courseMatch[1];
      text = text.replace(courseMatch[0], ' ');
    }

    // !priority
    const prioMatch = text.match(/!(tinggi|sedang|rendah|high|medium|low)/i);
    if (prioMatch) {
      const p = prioMatch[1].toLowerCase();
      if (p === 'tinggi' || p === 'high') priority = 'high';
      else if (p === 'rendah' || p === 'low') priority = 'low';
      else priority = 'medium';
      text = text.replace(prioMatch[0], ' ');
    }

    // ~duration
    const durMatch = text.match(/~(\d{1,3})\s*(m|menit|j|jam)\b/i);
    if (durMatch) {
      const n = Number(durMatch[1]);
      const unit = durMatch[2].toLowerCase();
      minutes = unit.startsWith('j') ? Math.min(180, n * 60) : Math.max(5, Math.min(180, n));
      text = text.replace(durMatch[0], ' ');
    }

    // HH:MM or jam HH
    const timeMatch = text.match(/\b(?:jam\s*)?([01]?\d|2[0-3])[:.]([0-5]\d)\b/i);
    if (timeMatch) {
      dueTime = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
      text = text.replace(timeMatch[0], ' ');
    }

    // Indonesian relative days / weekdays
    const dayMatch = text.match(/\b(hari ini|besok|lusa|senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/i);
    if (dayMatch) {
      const d = dayMatch[1].toLowerCase();
      dueDay = d.charAt(0).toUpperCase() + d.slice(1);
      text = text.replace(dayMatch[0], ' ');
    }

    const title = text.replace(/\s+/g, ' ').trim() || 'Catatan cepat';
    const hasDeadline = Boolean(dueDay || dueTime);
    const dueLabel = hasDeadline
      ? `${dueDay || 'Hari ini'} · ${dueTime || '23:59'} WIB`
      : 'Tanpa tanggal (Inbox)';
    const shortDue = hasDeadline
      ? `${dueDay || 'Hari ini'} ${dueTime || '23:59'}`
      : 'Inbox';

    return {
      title,
      course,
      priority,
      priorityLabel: priority === 'high' ? 'Tinggi' : priority === 'low' ? 'Rendah' : 'Sedang',
      minutes,
      dueLabel,
      shortDue,
      statusLabel: hasDeadline ? 'Timeline Aktif' : 'Inbox Cepat',
      hasDeadline
    };
  }

  function renderParser(raw, animateCard) {
    if (!outTitle) return;
    const result = parseStudentSentence(raw);

    outTitle.textContent = result.title;
    outCourse.textContent = result.course;
    outDue.textContent = result.dueLabel;
    outPriority.textContent = result.priorityLabel;
    outDuration.textContent = `${result.minutes} menit`;
    outStatus.textContent = result.statusLabel;

    cardCourse.textContent = result.course;
    cardDue.textContent = result.shortDue;
    cardDue.className = `hang-badge tabular ${
      result.priority === 'high'
        ? 'hang-badge-high'
        : result.priority === 'low'
          ? 'hang-badge-low'
          : 'hang-badge-med'
    }`;
    cardTitle.textContent = result.title;
    cardPriority.textContent = `Prioritas ${result.priorityLabel.toLowerCase()}`;
    cardDuration.textContent = `Cicilan ${result.minutes}m`;
    cardStatus.textContent = result.hasDeadline ? 'HP · Web · Laptop' : 'Simpan cepat ke Inbox';

    if (animateCard && hangCard && !isLite) {
      hangCard.classList.remove('is-swinging');
      void hangCard.offsetWidth;
      hangCard.classList.add('is-swinging');
    }
  }

  if (parserInput) {
    renderParser(parserInput.value, false);
    parserInput.addEventListener('input', () => {
      presetChips.forEach((btn) => btn.classList.remove('is-active'));
      renderParser(parserInput.value, false);
    });
    parserInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        renderParser(parserInput.value, true);
      }
    });
  }

  if (parserBtn && parserInput) {
    parserBtn.addEventListener('click', () => renderParser(parserInput.value, true));
  }

  presetChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const value = chip.getAttribute('data-preset') || '';
      presetChips.forEach((c) => c.classList.toggle('is-active', c === chip));
      if (parserInput) parserInput.value = value;
      renderParser(value, true);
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

  // 6. Windows Download Link Handoff Helper (existing feature preserved)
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
