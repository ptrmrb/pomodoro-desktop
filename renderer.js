(() => {
  'use strict';

  // Costanti geometriche dell'anello SVG a 60 asticelle radiali
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const RING_CENTER = 130;
  const RING_TICK_COUNT = 60;
  const RING_INNER_RADIUS = 103;
  const RING_TICK_MAX_LENGTH = 20;
  const RING_TICK_MIN_LENGTH = 5;

  const MODE_LABELS = {
    focus: 'Focus',
    shortBreak: 'Pausa breve',
    longBreak: 'Pausa lunga'
  };

  const MODE_GLOW_COLORS = {
    focus: 'var(--accent-focus)',
    shortBreak: 'var(--accent-short)',
    longBreak: 'var(--accent-long)'
  };

  const GLOW_STATE_CLASSES = ['is-starting'];

  const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];

  // Riferimenti DOM
  const htmlEl = document.documentElement;
  const startGlowEl = document.getElementById('start-glow');
  const presetPicker = document.getElementById('preset-picker');
  const presetTrigger = document.getElementById('preset-trigger');
  const presetCurrentLabel = document.getElementById('preset-current-label');
  const presetMenu = document.getElementById('preset-menu');
  const btnStats = document.getElementById('btn-stats');
  const btnTheme = document.getElementById('btn-theme');
  const btnSettings = document.getElementById('btn-settings');
  const btnHideWindow = document.getElementById('btn-hide-window');
  const modeButtons = Array.from(document.querySelectorAll('.mode-btn'));

  const timerContainer = document.getElementById('timer-container');
  const timerRingSvg = timerContainer.querySelector('.timer-ring');
  const timerReadout = timerContainer.querySelector('.timer-readout');
  const ringInnerGlowCircle = document.getElementById('ring-inner-glow-circle');
  const ringTicksTrackGroup = document.getElementById('ring-ticks-track');
  const ringTicksActiveGroup = document.getElementById('ring-ticks-active');
  const modeLabelEl = document.getElementById('mode-label');
  const timeDisplayEl = document.getElementById('time-display');
  const cycleDotsEl = document.getElementById('cycle-dots');

  const btnReset = document.getElementById('btn-reset');
  const btnToggle = document.getElementById('btn-toggle');
  const toggleIconPlay = document.getElementById('toggle-icon-play');
  const toggleIconPause = document.getElementById('toggle-icon-pause');
  const toggleLabel = document.getElementById('toggle-label');
  const btnSkip = document.getElementById('btn-skip');

  const todayFocusEl = document.getElementById('today-focus');

  const statsOverlay = document.getElementById('stats-overlay');
  const btnCloseStats = document.getElementById('btn-close-stats');
  const statsWeekTotalEl = document.getElementById('stats-week-total');
  const statsWeekAvgEl = document.getElementById('stats-week-avg');
  const statsStreakEl = document.getElementById('stats-streak');
  const statsBestDayEl = document.getElementById('stats-best-day');
  const statsPeriodLabelEl = document.getElementById('stats-period-label');
  const statsGoalValueEl = document.getElementById('stats-goal-value');
  const dailyGoalProgressEl = document.getElementById('daily-goal-progress');
  const dailyGoalProgressFillEl = document.getElementById('daily-goal-progress-fill');
  const dailyGoalProgressTextEl = document.getElementById('daily-goal-progress-text');
  const statsMonthLabelEl = document.getElementById('stats-month-label');
  const monthlyChartEl = document.getElementById('monthly-chart');
  const presetComparisonEl = document.getElementById('preset-comparison');

  const settingsOverlay = document.getElementById('settings-overlay');
  const btnCloseSettings = document.getElementById('btn-close-settings');
  const inputFocus = document.getElementById('input-focus');
  const inputShort = document.getElementById('input-short');
  const inputLong = document.getElementById('input-long');
  const inputSessions = document.getElementById('input-sessions');
  const inputDailyGoal = document.getElementById('input-daily-goal');
  const inputAutoStart = document.getElementById('input-autostart');
  const inputSound = document.getElementById('input-sound');
  const soundOptionsEl = document.getElementById('sound-options');
  const inputSoundType = document.getElementById('input-sound-type');
  const btnPreviewSound = document.getElementById('btn-preview-sound');
  const inputSoundVolume = document.getElementById('input-sound-volume');
  const soundVolumeValueEl = document.getElementById('sound-volume-value');
  const presetForm = document.getElementById('preset-form');
  const inputPresetName = document.getElementById('input-preset-name');
  const settingsFeedback = document.getElementById('settings-feedback');
  const presetListEl = document.getElementById('preset-list');

  // Stato persistente (sincronizzato con pomodoro-data.json)
  let store = null;

  // Stato runtime del timer basato su timestamp
  let currentMode = 'focus';
  let isRunning = false;
  let totalDurationMs = 25 * 60 * 1000;
  let remainingMs = totalDurationMs;
  let endTimestamp = null;
  let cycleCount = 0;

  // Tracciamento preciso dei secondi di concentrazione trascorsi
  let focusSegmentStart = null;
  let focusResidualMs = 0;
  let focusSessionPreset = null;
  let lastRenderedFocusDate = '';
  let lastRenderedTodayMinutes = -1;

  let tickIntervalId = null;
  let rafId = null;
  let autoStartTimeoutId = null;
  let feedbackTimeoutId = null;
  let isPresetMenuOpen = false;
  let isPresetSelecting = false;
  let presetSelectTimeoutId = null;
  let presetCloseRebuildTimeoutId = null;
  let presetSwitchAnimTimeoutId = null;
  let presetReadoutAnimTimeoutId = null;
  let lastWindowTitle = '';
  let lastTrayKey = '';
  let audioCtx = null;
  let ringTicks = [];

  /* ========================================================================
     Utility di base
     ======================================================================== */

  function formatDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getLocalDateKey() {
    return formatDateKey(new Date());
  }

  function formatTime(ms) {
    const clampedMs = Math.max(0, ms);
    const totalSeconds = Math.ceil(clampedMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function formatHoursMinutes(totalSeconds) {
    const totalMinutes = Math.floor(Math.max(0, totalSeconds) / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')} h`;
  }

  function getModeDurationMs(mode) {
    const minutes = store.settings.durations[mode] || 25;
    return minutes * 60 * 1000;
  }

  function getTodayFocusSeconds() {
    const today = getLocalDateKey();
    return (store.history && store.history[today]) || 0;
  }

  async function persistStore() {
    store = await window.pomodoroAPI.saveData(store);
  }

  function getFocusPresetSnapshot() {
    return {
      id: store.activePresetId || 'custom',
      name: getActivePresetLabel()
    };
  }

  function ensurePresetHistoryRecord(date, preset) {
    if (!store.presetHistory || typeof store.presetHistory !== 'object') {
      store.presetHistory = {};
    }
    if (!store.presetHistory[date] || typeof store.presetHistory[date] !== 'object') {
      store.presetHistory[date] = {};
    }
    if (!store.presetHistory[date][preset.id]) {
      store.presetHistory[date][preset.id] = {
        name: preset.name,
        focusSeconds: 0,
        completedSessions: 0
      };
    }
    return store.presetHistory[date][preset.id];
  }

  function syncTrayState(formattedTime) {
    const key = `${formattedTime}|${currentMode}|${isRunning}`;
    if (key === lastTrayKey) return;
    lastTrayKey = key;
    window.pomodoroAPI.updateTrayState({
      formattedTime,
      mode: currentMode,
      isRunning
    });
  }

  /**
   * Accumula i secondi reali trascorsi in modalita Focus nella data corrente.
   * Salva su disco automaticamente a ogni nuovo minuto completato o su richiesta.
   */
  function flushFocusTime(now = Date.now(), forcePersist = false) {
    if (currentMode !== 'focus' || focusSegmentStart === null) {
      return;
    }

    const deltaMs = Math.max(0, now - focusSegmentStart);
    focusSegmentStart = now;

    const totalMs = focusResidualMs + deltaMs;
    const wholeSeconds = Math.floor(totalMs / 1000);
    focusResidualMs = totalMs % 1000;

    if (wholeSeconds <= 0) {
      return;
    }

    const today = getLocalDateKey();
    const prevSeconds = store.history[today] || 0;
    const nextSeconds = Math.min(86400, prevSeconds + wholeSeconds);
    const addedSeconds = nextSeconds - prevSeconds;
    store.history[today] = nextSeconds;

    if (addedSeconds > 0) {
      const preset = focusSessionPreset || getFocusPresetSnapshot();
      const record = ensurePresetHistoryRecord(today, preset);
      record.focusSeconds = Math.min(86400, record.focusSeconds + addedSeconds);
    }

    const prevMinutes = Math.floor(prevSeconds / 60);
    const nextMinutes = Math.floor(nextSeconds / 60);

    if (nextMinutes !== prevMinutes || today !== lastRenderedFocusDate) {
      renderDailyFocusTime();
      if (!document.hidden && statsOverlay.classList.contains('is-open')) {
        renderStats();
      }
      persistStore();
    } else if (forcePersist) {
      persistStore();
    }
  }

  /* ========================================================================
     Suono sintetizzato via Web Audio API (nessun file esterno)
     ======================================================================== */

  function ensureAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        audioCtx = new AudioContextClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  const SOUND_PRESETS = {
    chime: [
      { freq: 523.25, start: 0, duration: 0.45, type: 'sine', weight: 1 },
      { freq: 783.99, start: 0.16, duration: 0.65, type: 'sine', weight: 1 }
    ],
    chord: [
      { freq: 440.0, start: 0, duration: 0.72, type: 'triangle', weight: 0.68 },
      { freq: 554.37, start: 0.06, duration: 0.76, type: 'sine', weight: 0.78 },
      { freq: 659.25, start: 0.12, duration: 0.85, type: 'sine', weight: 0.82 }
    ],
    triple: [
      { freq: 880.0, start: 0, duration: 0.22, type: 'sine', weight: 0.85 },
      { freq: 880.0, start: 0.16, duration: 0.22, type: 'sine', weight: 0.85 },
      { freq: 1046.5, start: 0.32, duration: 0.45, type: 'sine', weight: 0.95 }
    ]
  };

  function playSound(soundType, volumePercent) {
    const safeVolume = Math.max(0, Math.min(100, Number(volumePercent) || 0));
    if (safeVolume <= 0) return;

    ensureAudioContext();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const baseGain = (safeVolume / 100) * 0.16;
    const notes = SOUND_PRESETS[soundType] || SOUND_PRESETS.chime;

    notes.forEach(({ freq, start, duration, type = 'sine', weight = 1 }) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const peak = Math.max(0.001, baseGain * weight);

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);

      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.linearRampToValueAtTime(peak, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now + start);
      osc.stop(now + start + duration + 0.05);
    });
  }

  function playCompletionChime() {
    if (!store.settings.soundEnabled) return;
    playSound(store.settings.soundType, store.settings.soundVolume);
  }

  function previewSelectedSound() {
    const type = inputSoundType ? inputSoundType.value : store.settings.soundType;
    const volume = inputSoundVolume ? Number(inputSoundVolume.value) : store.settings.soundVolume;
    playSound(type, volume);
  }

  /* ========================================================================
     Aggiornamento interfaccia e statistiche settimanali
     ======================================================================== */

  function syncRingAnimationState() {
    // Disattiva l'animazione CSS "ring-pulse" quando la finestra e nascosta
    timerContainer.classList.toggle('is-running', isRunning && !document.hidden);
  }

  function initRadialTicks() {
    ringTicksTrackGroup.innerHTML = '';
    ringTicksActiveGroup.innerHTML = '';
    ringTicks = [];

    const angleStep = (2 * Math.PI) / RING_TICK_COUNT;
    const trackFrag = document.createDocumentFragment();
    const activeFrag = document.createDocumentFragment();

    for (let i = 0; i < RING_TICK_COUNT; i += 1) {
      // Partenza dalle ore 12 (-PI/2) con avanzamento in senso antiorario
      const angle = -Math.PI / 2 - i * angleStep;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      // Estremo interno fisso (x1, y1); estremo esterno (x2, y2) si accorcia verso l'interno
      const x1 = RING_CENTER + RING_INNER_RADIUS * cos;
      const y1 = RING_CENTER + RING_INNER_RADIUS * sin;
      const initOuterRadius = RING_INNER_RADIUS + RING_TICK_MAX_LENGTH;
      const x2 = RING_CENTER + initOuterRadius * cos;
      const y2 = RING_CENTER + initOuterRadius * sin;

      const x1Str = x1.toFixed(2);
      const y1Str = y1.toFixed(2);
      const x2Str = x2.toFixed(2);
      const y2Str = y2.toFixed(2);

      const trackLine = document.createElementNS(SVG_NS, 'line');
      trackLine.setAttribute('class', 'timer-tick-track');
      trackLine.setAttribute('x1', x1Str);
      trackLine.setAttribute('y1', y1Str);
      trackLine.setAttribute('x2', x2Str);
      trackLine.setAttribute('y2', y2Str);
      trackLine.setAttribute('opacity', '0');

      const activeLine = document.createElementNS(SVG_NS, 'line');
      activeLine.setAttribute('class', 'timer-tick-active');
      activeLine.setAttribute('x1', x1Str);
      activeLine.setAttribute('y1', y1Str);
      activeLine.setAttribute('x2', x2Str);
      activeLine.setAttribute('y2', y2Str);
      activeLine.setAttribute('opacity', '1');

      trackFrag.appendChild(trackLine);
      activeFrag.appendChild(activeLine);

      ringTicks.push({
        cos,
        sin,
        trackLine,
        activeLine,
        lastShrink: -1
      });
    }

    ringTicksTrackGroup.appendChild(trackFrag);
    ringTicksActiveGroup.appendChild(activeFrag);
  }

  function updateRingProgress(msLeft) {
    if (document.hidden) return;
    const ratio = totalDurationMs > 0
      ? Math.max(0, Math.min(1, msLeft / totalDurationMs))
      : 0;
    const elapsedTicks = (1 - ratio) * RING_TICK_COUNT;
    const lengthSpan = RING_TICK_MAX_LENGTH - RING_TICK_MIN_LENGTH;

    if (ringInnerGlowCircle) {
      ringInnerGlowCircle.setAttribute('opacity', ratio.toFixed(3));
    }

    for (let i = 0; i < ringTicks.length; i += 1) {
      const tick = ringTicks[i];
      const shrink = Math.max(0, Math.min(1, elapsedTicks - i));
      const isBoundaryTransition =
        (shrink === 0 && tick.lastShrink !== 0) ||
        (shrink === 1 && tick.lastShrink !== 1);

      if (!isBoundaryTransition && Math.abs(shrink - tick.lastShrink) < 0.0005) {
        continue;
      }
      tick.lastShrink = shrink;

      const length = RING_TICK_MAX_LENGTH - shrink * lengthSpan;
      const outerRadius = RING_INNER_RADIUS + length;
      const x2Str = (RING_CENTER + outerRadius * tick.cos).toFixed(2);
      const y2Str = (RING_CENTER + outerRadius * tick.sin).toFixed(2);

      const activeOpacity = shrink >= 1 ? 0 : 1 - shrink * shrink;
      const trackOpacity = shrink <= 0 ? 0 : shrink;

      tick.activeLine.setAttribute('x2', x2Str);
      tick.activeLine.setAttribute('y2', y2Str);
      tick.activeLine.setAttribute('opacity', activeOpacity.toFixed(3));

      tick.trackLine.setAttribute('x2', x2Str);
      tick.trackLine.setAttribute('y2', y2Str);
      tick.trackLine.setAttribute('opacity', trackOpacity.toFixed(3));
    }
  }

  function updateClockAndTitle(msLeft) {
    const formatted = formatTime(msLeft);
    if (!document.hidden) {
      timeDisplayEl.textContent = formatted;
    }

    const modeName = MODE_LABELS[currentMode];
    const nextTitle = `${formatted} • ${modeName} — Pomodoro`;
    if (nextTitle !== lastWindowTitle) {
      lastWindowTitle = nextTitle;
      document.title = nextTitle;
      window.pomodoroAPI.setWindowTitle(nextTitle);
    }

    syncTrayState(formatted);
  }

  function renderCycleDots() {
    const total = store.settings.sessionsBeforeLongBreak;

    if (cycleDotsEl.childElementCount !== total) {
      cycleDotsEl.innerHTML = '';
      for (let i = 0; i < total; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'cycle-dot';
        if (i < cycleCount) {
          dot.classList.add('is-filled');
        }
        cycleDotsEl.appendChild(dot);
      }
      return;
    }

    const canAnimate = !document.hidden && !prefersReducedMotion();
    const dots = cycleDotsEl.children;
    for (let i = 0; i < total; i += 1) {
      const dot = dots[i];
      const wasFilled = dot.classList.contains('is-filled');
      const shouldFill = i < cycleCount;

      dot.classList.toggle('is-filled', shouldFill);

      if (!wasFilled && shouldFill && canAnimate) {
        dot.classList.remove('is-just-filled');
        void dot.offsetWidth;
        dot.classList.add('is-just-filled');
        dot.addEventListener(
          'animationend',
          () => dot.classList.remove('is-just-filled'),
          { once: true }
        );
      } else if (!shouldFill) {
        dot.classList.remove('is-just-filled');
      }
    }
  }

  function renderDailyFocusTime() {
    const today = getLocalDateKey();
    const todaySeconds = getTodayFocusSeconds();
    const todayMinutes = Math.floor(todaySeconds / 60);

    lastRenderedFocusDate = today;
    lastRenderedTodayMinutes = todayMinutes;
    todayFocusEl.textContent = formatHoursMinutes(todaySeconds);
  }

  function buildLast7DaysData() {
    const days = [];
    const anchor = new Date();
    anchor.setHours(12, 0, 0, 0);

    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(anchor);
      d.setDate(anchor.getDate() - offset);
      const key = formatDateKey(d);
      const seconds = (store.history && store.history[key]) || 0;

      days.push({
        key,
        weekday: WEEKDAY_SHORT[d.getDay()],
        dayNum: d.getDate(),
        seconds,
        isToday: offset === 0
      });
    }

    return days;
  }

  function buildLast30DaysData() {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const todayKey = formatDateKey(today);
    const days = [];

    for (let offset = 29; offset >= 0; offset -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - offset);
      const key = formatDateKey(date);
      days.push({
        key,
        date,
        seconds: (store.history && store.history[key]) || 0,
        isToday: key === todayKey
      });
    }

    return days;
  }

  function formatDateRange(start, end) {
    const weekday = (date) => new Intl.DateTimeFormat('it-IT', { weekday: 'short' }).format(date);
    const month = (date) => new Intl.DateTimeFormat('it-IT', { month: 'short' }).format(date);
    const year = (date) => String(date.getFullYear());
    const day = (date) => String(date.getDate()).padStart(2, '0');
    const sameDate = formatDateKey(start) === formatDateKey(end);
    const sameMonth = start.getMonth() === end.getMonth() &&
      start.getFullYear() === end.getFullYear();
    const sameYear = start.getFullYear() === end.getFullYear();

    if (sameDate) {
      return `${weekday(start)} ${day(start)} ${month(start)}${sameYear ? '' : ` ${year(start)}`}`;
    }

    let startLabel = `${weekday(start)} ${day(start)}`;
    let endLabel = `${weekday(end)} ${day(end)}`;
    if (!sameMonth) {
      startLabel += ` ${month(start)}`;
      endLabel += ` ${month(end)}`;
    }
    if (!sameYear) {
      startLabel += ` ${year(start)}`;
      endLabel += ` ${year(end)}`;
    }

    return `${startLabel} – ${endLabel}`;
  }

  function formatRollingDateRange(start, end) {
    const shortDate = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short' });
    const endDate = new Intl.DateTimeFormat('it-IT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
    const startYear = start.getFullYear() === end.getFullYear()
      ? ''
      : ` ${start.getFullYear()}`;
    return `${shortDate.format(start)}${startYear} – ${endDate.format(end)}`;
  }

  function groupDaysByWeek(days) {
    const weeks = [];
    days.forEach((day) => {
      const mondayOffset = (day.date.getDay() + 6) % 7;
      const weekStart = new Date(day.date);
      weekStart.setDate(day.date.getDate() - mondayOffset);
      const weekKey = formatDateKey(weekStart);
      let week = weeks[weeks.length - 1];
      if (!week || week.key !== weekKey) {
        week = { key: weekKey, days: [] };
        weeks.push(week);
      }
      week.days.push(day);
    });
    return weeks;
  }

  function buildCurrentMonthPresetData() {
    const currentMonth = getLocalDateKey().slice(0, 7);
    const presets = new Map();

    store.presets.forEach((preset) => {
      presets.set(preset.id, {
        id: preset.id,
        name: preset.name,
        focusSeconds: 0,
        completedSessions: 0
      });
    });

    Object.entries(store.presetHistory || {}).forEach(([date, dailyPresets]) => {
      if (!date.startsWith(`${currentMonth}-`) || !dailyPresets) return;

      Object.entries(dailyPresets).forEach(([id, record]) => {
        if (!presets.has(id)) {
          presets.set(id, {
            id,
            name: record.name || 'Preset eliminato',
            focusSeconds: 0,
            completedSessions: 0
          });
        }
        const total = presets.get(id);
        total.focusSeconds += record.focusSeconds || 0;
        total.completedSessions += record.completedSessions || 0;
        if (record.name) {
          total.name = record.name;
        }
      });
    });

    return Array.from(presets.values()).sort((a, b) =>
      b.focusSeconds - a.focusSeconds ||
      b.completedSessions - a.completedSessions ||
      a.name.localeCompare(b.name, 'it')
    );
  }

  function renderDailyGoalProgress() {
    const goalSeconds = store.settings.dailyGoalMinutes * 60;
    const todaySeconds = getTodayFocusSeconds();
    const percentage = Math.min(100, Math.round((todaySeconds / goalSeconds) * 100));
    const remainingSeconds = Math.max(0, goalSeconds - todaySeconds);

    statsGoalValueEl.textContent = formatHoursMinutes(goalSeconds);
    dailyGoalProgressEl.setAttribute('aria-valuenow', String(percentage));
    dailyGoalProgressFillEl.style.width = `${percentage}%`;
    dailyGoalProgressTextEl.textContent = todaySeconds >= goalSeconds
      ? `Obiettivo raggiunto · ${formatHoursMinutes(todaySeconds)} / ${formatHoursMinutes(goalSeconds)}`
      : `${formatHoursMinutes(todaySeconds)} / ${formatHoursMinutes(goalSeconds)} · restano ${formatHoursMinutes(remainingSeconds)}`;
  }

  function renderMonthlyChart() {
    const days = buildLast30DaysData();
    const maxSeconds = Math.max(...days.map((day) => day.seconds), 0);
    const scaleMax = Math.max(maxSeconds, store.settings.dailyGoalMinutes * 60, 3600);
    const weeks = groupDaysByWeek(days);

    statsMonthLabelEl.textContent = formatRollingDateRange(
      days[0].date,
      days[days.length - 1].date
    );
    monthlyChartEl.innerHTML = '';
    monthlyChartEl.style.removeProperty('grid-template-columns');

    weeks.forEach((week) => {
      const weekEl = document.createElement('div');
      weekEl.className = 'month-week';

      const barsEl = document.createElement('div');
      barsEl.className = 'month-week-bars';

      week.days.forEach((day) => {
        const col = document.createElement('div');
        col.className = 'month-day';
        col.setAttribute('role', 'img');
        if (day.isToday) col.classList.add('is-today');
        if (day.seconds > 0) col.classList.add('has-data');
        col.title = `${day.date.toLocaleDateString('it-IT', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        })}: ${formatHoursMinutes(day.seconds)}`;
        col.setAttribute('aria-label', col.title);

        const track = document.createElement('div');
        track.className = 'month-day-track';

        const bar = document.createElement('div');
        bar.className = 'month-day-bar';
        const heightPct = day.seconds > 0
          ? Math.min(100, Math.max(4, (day.seconds / scaleMax) * 100))
          : 0;
        bar.style.height = `${heightPct.toFixed(1)}%`;
        track.appendChild(bar);
        col.appendChild(track);
        barsEl.appendChild(col);
      });

      const weekLabel = document.createElement('span');
      weekLabel.className = 'month-week-label';
      weekLabel.textContent = formatDateRange(
        week.days[0].date,
        week.days[week.days.length - 1].date
      );

      weekEl.appendChild(barsEl);
      weekEl.appendChild(weekLabel);
      monthlyChartEl.appendChild(weekEl);
    });
  }

  function renderPresetComparison() {
    const presets = buildCurrentMonthPresetData();
    const maxSeconds = Math.max(...presets.map((preset) => preset.focusSeconds), 3600);
    presetComparisonEl.innerHTML = '';

    presets.forEach((preset) => {
      const row = document.createElement('div');
      row.className = 'preset-comparison-row';

      const details = document.createElement('div');
      details.className = 'preset-comparison-details';

      const name = document.createElement('strong');
      name.className = 'preset-comparison-name';
      name.textContent = preset.name;

      const metrics = document.createElement('span');
      metrics.className = 'preset-comparison-metrics';
      const sessionLabel = preset.completedSessions === 1 ? 'sessione' : 'sessioni';
      metrics.textContent = `${formatHoursMinutes(preset.focusSeconds)} Focus · ${preset.completedSessions} ${sessionLabel}`;

      const track = document.createElement('div');
      track.className = 'preset-comparison-track';

      const bar = document.createElement('div');
      bar.className = 'preset-comparison-bar';
      bar.style.width = `${Math.min(100, (preset.focusSeconds / maxSeconds) * 100).toFixed(1)}%`;
      track.appendChild(bar);

      details.appendChild(name);
      details.appendChild(metrics);
      row.appendChild(details);
      row.appendChild(track);
      presetComparisonEl.appendChild(row);
    });
  }

  function hasFocusOnDate(date) {
    const seconds = (store.history && store.history[formatDateKey(date)]) || 0;
    return Math.floor(seconds / 60) > 0;
  }

  function calculateStreak() {
    const anchor = new Date();
    anchor.setHours(12, 0, 0, 0);

    let startOffset = -1;
    if (hasFocusOnDate(anchor)) {
      startOffset = 0;
    } else {
      const yesterday = new Date(anchor);
      yesterday.setDate(anchor.getDate() - 1);
      if (hasFocusOnDate(yesterday)) {
        startOffset = 1;
      }
    }

    if (startOffset === -1) return 0;

    let streak = 0;
    for (let offset = startOffset; offset < 365; offset += 1) {
      const d = new Date(anchor);
      d.setDate(anchor.getDate() - offset);
      if (!hasFocusOnDate(d)) break;
      streak += 1;
    }

    return streak;
  }

  function findBestDay(days) {
    let bestDay = null;
    days.forEach((day) => {
      if (Math.floor(day.seconds / 60) <= 0) return;
      if (!bestDay || day.seconds >= bestDay.seconds) {
        bestDay = day;
      }
    });
    return bestDay;
  }

  function renderStats() {
    const days = buildLast7DaysData();
    const totalSeconds = days.reduce((acc, item) => acc + item.seconds, 0);
    const avgSeconds = Math.round(totalSeconds / 7);
    const streak = calculateStreak();
    const bestDay = findBestDay(days);
    const monthName = new Intl.DateTimeFormat('it-IT', {
      month: 'long',
      year: 'numeric'
    }).format(new Date());

    statsPeriodLabelEl.textContent = `Ultimi 7 giorni · ${monthName}`;
    statsWeekTotalEl.textContent = formatHoursMinutes(totalSeconds);
    statsWeekAvgEl.textContent = formatHoursMinutes(avgSeconds);
    statsStreakEl.textContent = streak === 1 ? '1 giorno' : `${streak} giorni`;
    statsBestDayEl.textContent = bestDay
      ? `${bestDay.isToday ? 'Oggi' : bestDay.weekday} · ${formatHoursMinutes(bestDay.seconds)}`
      : '—';

    renderDailyGoalProgress();
    renderMonthlyChart();
    renderPresetComparison();
  }

  function renderModeUI() {
    htmlEl.setAttribute('data-mode', currentMode);
    modeLabelEl.textContent = MODE_LABELS[currentMode];
    modeButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mode === currentMode);
    });
    syncTrayState(formatTime(remainingMs));
  }

  function renderToggleButton() {
    syncRingAnimationState();
    toggleIconPlay.classList.toggle('is-hidden', isRunning);
    toggleIconPause.classList.toggle('is-hidden', !isRunning);
    toggleLabel.textContent = isRunning ? 'Pausa' : 'Avvia';
    syncTrayState(formatTime(remainingMs));
  }

  function applyTheme() {
    htmlEl.setAttribute('data-theme', store.settings.theme);
  }

  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function getActivePresetLabel() {
    if (store.activePresetId) {
      const active = store.presets.find((p) => p.id === store.activePresetId);
      if (active) {
        return active.name;
      }
    }
    return 'Personalizzato';
  }

  function getSelectablePresets() {
    return store.presets.filter((preset) => preset.id !== store.activePresetId);
  }

  function createPresetOptionTrail() {
    const trail = document.createElement('span');
    trail.className = 'preset-option-trail';
    trail.setAttribute('aria-hidden', 'true');

    const arrowSvg = document.createElementNS(SVG_NS, 'svg');
    arrowSvg.setAttribute('class', 'preset-option-arrow');
    arrowSvg.setAttribute('viewBox', '0 0 24 24');
    arrowSvg.setAttribute('width', '14');
    arrowSvg.setAttribute('height', '14');
    arrowSvg.setAttribute('fill', 'none');
    arrowSvg.setAttribute('stroke', 'currentColor');
    arrowSvg.setAttribute('stroke-width', '2');
    arrowSvg.setAttribute('stroke-linecap', 'round');
    arrowSvg.setAttribute('stroke-linejoin', 'round');

    const arrowLine = document.createElementNS(SVG_NS, 'polyline');
    arrowLine.setAttribute('points', '9 18 15 12 9 6');
    arrowSvg.appendChild(arrowLine);

    const checkSvg = document.createElementNS(SVG_NS, 'svg');
    checkSvg.setAttribute('class', 'preset-option-check');
    checkSvg.setAttribute('viewBox', '0 0 24 24');
    checkSvg.setAttribute('width', '15');
    checkSvg.setAttribute('height', '15');
    checkSvg.setAttribute('fill', 'none');
    checkSvg.setAttribute('stroke', 'currentColor');
    checkSvg.setAttribute('stroke-width', '2.3');
    checkSvg.setAttribute('stroke-linecap', 'round');
    checkSvg.setAttribute('stroke-linejoin', 'round');

    const checkLine = document.createElementNS(SVG_NS, 'polyline');
    checkLine.setAttribute('points', '20 6 9 17 4 12');
    checkSvg.appendChild(checkLine);

    trail.appendChild(arrowSvg);
    trail.appendChild(checkSvg);
    return trail;
  }

  function renderPresetTriggerLabel(animate = false) {
    presetCurrentLabel.textContent = getActivePresetLabel();

    if (animate && !prefersReducedMotion()) {
      clearTimeout(presetSwitchAnimTimeoutId);
      presetPicker.classList.remove('is-switching');
      void presetPicker.offsetWidth;
      presetPicker.classList.add('is-switching');
      presetSwitchAnimTimeoutId = setTimeout(() => {
        presetPicker.classList.remove('is-switching');
        presetSwitchAnimTimeoutId = null;
      }, 460);
    }
  }

  function triggerPresetReadoutAnimation() {
    if (!timerReadout || document.hidden || prefersReducedMotion()) return;
    clearTimeout(presetReadoutAnimTimeoutId);
    timerReadout.classList.remove('is-preset-changing');
    void timerReadout.offsetWidth;
    timerReadout.classList.add('is-preset-changing');
    presetReadoutAnimTimeoutId = setTimeout(() => {
      timerReadout.classList.remove('is-preset-changing');
      presetReadoutAnimTimeoutId = null;
    }, 300);
  }

  function renderPresetMenuOptions() {
    presetMenu.classList.remove('is-selecting-item');
    presetMenu.innerHTML = '';

    const choices = getSelectablePresets();
    if (choices.length === 0) {
      const emptyBtn = document.createElement('button');
      emptyBtn.type = 'button';
      emptyBtn.className = 'preset-menu-empty';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'preset-menu-empty-title';
      titleSpan.textContent = "Nessun'altra modalità salvata";

      const subSpan = document.createElement('span');
      subSpan.className = 'preset-menu-empty-sub';
      subSpan.textContent = 'Gestisci preset in Impostazioni';

      emptyBtn.appendChild(titleSpan);
      emptyBtn.appendChild(subSpan);
      emptyBtn.addEventListener('click', () => {
        closePresetMenu({ restoreFocus: false });
        openSettings();
      });
      presetMenu.appendChild(emptyBtn);
      return;
    }

    const frag = document.createDocumentFragment();
    choices.forEach((preset) => {
      const optionBtn = document.createElement('button');
      optionBtn.type = 'button';
      optionBtn.className = 'preset-option';
      optionBtn.setAttribute('role', 'option');
      optionBtn.setAttribute('aria-selected', 'false');
      optionBtn.dataset.presetId = preset.id;

      const infoSpan = document.createElement('span');
      infoSpan.className = 'preset-option-info';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'preset-option-name';
      nameSpan.textContent = preset.name;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'preset-option-meta';
      metaSpan.textContent = `${preset.focus}/${preset.shortBreak}/${preset.longBreak} min • ${preset.sessionsBeforeLongBreak} cicli`;

      infoSpan.appendChild(nameSpan);
      infoSpan.appendChild(metaSpan);

      optionBtn.appendChild(infoSpan);
      optionBtn.appendChild(createPresetOptionTrail());

      optionBtn.addEventListener('click', (event) => {
        const viaKeyboard = event.detail === 0;
        handlePresetMenuSelect(preset.id, optionBtn, viaKeyboard);
      });

      frag.appendChild(optionBtn);
    });

    presetMenu.appendChild(frag);
  }

  function renderSettingsPresetList() {
    presetListEl.innerHTML = '';
    store.presets.forEach((preset) => {
      const li = document.createElement('li');
      li.className = 'preset-item';
      if (preset.id === store.activePresetId) {
        li.classList.add('is-selected');
      }

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'preset-item-btn';
      selectBtn.addEventListener('click', () => applyPreset(preset.id));

      const nameSpan = document.createElement('span');
      nameSpan.className = 'preset-item-name';
      nameSpan.textContent = preset.name;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'preset-item-meta';
      metaSpan.textContent = `${preset.focus}/${preset.shortBreak}/${preset.longBreak} min • ${preset.sessionsBeforeLongBreak} cicli`;

      selectBtn.appendChild(nameSpan);
      selectBtn.appendChild(metaSpan);
      li.appendChild(selectBtn);

      if (store.presets.length > 1) {
        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'preset-delete-btn';
        deleteBtn.setAttribute('aria-label', `Elimina preset ${preset.name}`);
        deleteBtn.textContent = '×';
        deleteBtn.addEventListener('click', () => deletePreset(preset.id));
        li.appendChild(deleteBtn);
      }

      presetListEl.appendChild(li);
    });
  }

  function renderPresetSelectors() {
    renderPresetTriggerLabel(false);
    renderPresetMenuOptions();
    renderSettingsPresetList();
  }

  function openPresetMenu({ focusPosition = null } = {}) {
    if (presetSelectTimeoutId !== null) {
      clearTimeout(presetSelectTimeoutId);
      presetSelectTimeoutId = null;
    }
    const needsFreshOptions =
      isPresetSelecting ||
      presetCloseRebuildTimeoutId !== null ||
      presetMenu.classList.contains('is-selecting-item') ||
      presetMenu.childElementCount === 0;

    isPresetSelecting = false;

    if (presetCloseRebuildTimeoutId !== null) {
      clearTimeout(presetCloseRebuildTimeoutId);
      presetCloseRebuildTimeoutId = null;
    }

    if (needsFreshOptions) {
      renderPresetMenuOptions();
      void presetMenu.offsetHeight;
    }

    presetPicker.classList.remove('is-switching');
    isPresetMenuOpen = true;
    presetPicker.classList.add('is-open');
    presetTrigger.setAttribute('aria-expanded', 'true');
    presetMenu.setAttribute('aria-hidden', 'false');

    if (focusPosition) {
      const items = Array.from(presetMenu.querySelectorAll('.preset-option, .preset-menu-empty'));
      if (items.length > 0) {
        const target = focusPosition === 'last' ? items[items.length - 1] : items[0];
        target.focus({ preventScroll: true });
      }
    }
  }

  function closePresetMenu({ restoreFocus = false, deferRebuild = false } = {}) {
    if (presetSelectTimeoutId !== null) {
      clearTimeout(presetSelectTimeoutId);
      presetSelectTimeoutId = null;
    }
    const wasSelecting = isPresetSelecting;
    isPresetSelecting = false;

    const focusInsideMenu = Boolean(
      document.activeElement && presetMenu.contains(document.activeElement)
    );

    if (restoreFocus) {
      presetTrigger.focus({ preventScroll: true });
    } else if (focusInsideMenu && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    if (isPresetMenuOpen) {
      isPresetMenuOpen = false;
      presetPicker.classList.remove('is-open');
      presetTrigger.setAttribute('aria-expanded', 'false');
      presetMenu.setAttribute('aria-hidden', 'true');
    }

    if (presetCloseRebuildTimeoutId !== null) {
      clearTimeout(presetCloseRebuildTimeoutId);
      presetCloseRebuildTimeoutId = null;
    }

    if (deferRebuild || wasSelecting) {
      if (prefersReducedMotion()) {
        renderPresetMenuOptions();
      } else {
        presetCloseRebuildTimeoutId = setTimeout(() => {
          presetCloseRebuildTimeoutId = null;
          if (!isPresetMenuOpen) {
            renderPresetMenuOptions();
          }
        }, 220);
      }
    }
  }

  function togglePresetMenu() {
    if (isPresetMenuOpen && !isPresetSelecting) {
      closePresetMenu({ restoreFocus: false });
    } else {
      openPresetMenu();
    }
  }

  function handlePresetMenuSelect(presetId, optionEl, viaKeyboard = false) {
    if (isPresetSelecting) return;

    if (prefersReducedMotion()) {
      applyPreset(presetId, { fromDropdown: false });
      closePresetMenu({ restoreFocus: viaKeyboard, deferRebuild: false });
      return;
    }

    isPresetSelecting = true;
    presetMenu.classList.add('is-selecting-item');
    optionEl.classList.add('is-selecting');
    optionEl.setAttribute('aria-selected', 'true');

    applyPreset(presetId, { fromDropdown: true });

    presetSelectTimeoutId = setTimeout(() => {
      presetSelectTimeoutId = null;
      closePresetMenu({ restoreFocus: viaKeyboard, deferRebuild: true });
    }, 185);
  }

  function syncSettingsInputs() {
    inputFocus.value = String(store.settings.durations.focus);
    inputShort.value = String(store.settings.durations.shortBreak);
    inputLong.value = String(store.settings.durations.longBreak);
    inputSessions.value = String(store.settings.sessionsBeforeLongBreak);
    inputDailyGoal.value = String(store.settings.dailyGoalMinutes);
    inputAutoStart.checked = store.settings.autoStart;
    inputSound.checked = store.settings.soundEnabled;
    if (inputSoundType) {
      inputSoundType.value = store.settings.soundType || 'chime';
    }
    if (inputSoundVolume) {
      const volume = Number.isFinite(store.settings.soundVolume) ? store.settings.soundVolume : 70;
      inputSoundVolume.value = String(volume);
      if (soundVolumeValueEl) {
        soundVolumeValueEl.textContent = `${volume}%`;
      }
    }
    if (soundOptionsEl) {
      soundOptionsEl.classList.toggle('is-disabled', !store.settings.soundEnabled);
    }
  }

  function triggerCompletionAnimation() {
    if (document.hidden) return;
    timerContainer.classList.remove('is-completed');
    void timerContainer.offsetWidth;
    timerContainer.classList.add('is-completed');
    setTimeout(() => {
      timerContainer.classList.remove('is-completed');
    }, 700);
  }

  function getRingGlowGeometry() {
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const targetEl = timerRingSvg || timerContainer;
    const rect = targetEl ? targetEl.getBoundingClientRect() : null;
    const hasRect = Boolean(rect && (rect.width > 0 || rect.height > 0));

    const viewBox = timerRingSvg && timerRingSvg.viewBox ? timerRingSvg.viewBox.baseVal : null;
    const vbWidth = viewBox && viewBox.width > 0 ? viewBox.width : RING_CENTER * 2;
    const vbHeight = viewBox && viewBox.height > 0 ? viewBox.height : RING_CENTER * 2;

    const centerX = hasRect ? rect.left + rect.width / 2 : viewportWidth / 2;
    const centerY = hasRect ? rect.top + rect.height / 2 : viewportHeight * 0.46;
    const renderScale = hasRect
      ? Math.min(rect.width / vbWidth, rect.height / vbHeight)
      : 1;
    const innerRadius = RING_INNER_RADIUS * renderScale;

    const maxDistX = Math.max(centerX, viewportWidth - centerX);
    const maxDistY = Math.max(centerY, viewportHeight - centerY);
    const outerRadius = Math.ceil(Math.hypot(maxDistX, maxDistY) * 1.48);

    return {
      centerX,
      centerY,
      innerRadius,
      outerRadius
    };
  }

  function triggerBgGlow(stateClass, originEl, colorVar) {
    if (document.hidden || !startGlowEl || prefersReducedMotion()) {
      return;
    }

    let centerX;
    let centerY;
    let innerRadius = 0;
    let outerRadius;

    if (stateClass === 'is-starting' || stateClass === 'is-pausing') {
      ({ centerX, centerY, innerRadius, outerRadius } = getRingGlowGeometry());
    } else {
      if (!originEl) return;
      const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
      const rect = originEl.getBoundingClientRect();
      const hasRect = rect.width > 0 || rect.height > 0;

      centerX = hasRect ? rect.left + rect.width / 2 : viewportWidth / 2;
      centerY = hasRect ? rect.top + rect.height / 2 : viewportHeight * 0.78;

      const maxDistX = Math.max(centerX, viewportWidth - centerX);
      const maxDistY = Math.max(centerY, viewportHeight - centerY);
      outerRadius = Math.ceil(Math.hypot(maxDistX, maxDistY) * 1.15);
    }

    const innerScale = Math.max(0.05, outerRadius > 0 ? innerRadius / outerRadius : 0.05);

    startGlowEl.style.setProperty('--glow-x', `${centerX.toFixed(1)}px`);
    startGlowEl.style.setProperty('--glow-y', `${centerY.toFixed(1)}px`);
    startGlowEl.style.setProperty('--glow-radius', `${outerRadius}px`);
    startGlowEl.style.setProperty('--glow-inner-radius', `${innerRadius.toFixed(1)}px`);
    startGlowEl.style.setProperty('--glow-inner-scale', innerScale.toFixed(4));

    if (colorVar) {
      startGlowEl.style.setProperty('--glow-color', colorVar);
    } else {
      startGlowEl.style.removeProperty('--glow-color');
    }

    startGlowEl.classList.remove(...GLOW_STATE_CLASSES);
    void startGlowEl.offsetWidth;
    startGlowEl.classList.add(stateClass);
  }

  function showSettingsFeedback(message) {
    settingsFeedback.textContent = message;
    clearTimeout(feedbackTimeoutId);
    feedbackTimeoutId = setTimeout(() => {
      settingsFeedback.textContent = '';
    }, 2400);
  }

  /* ========================================================================
     Motore del timer (basato su Date.now() + ottimizzazione background)
     ======================================================================== */

  function stopAnimationLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startAnimationLoop() {
    if (!isRunning || document.hidden || rafId !== null) return;
    rafId = requestAnimationFrame(animationLoop);
  }

  function clearTimers() {
    if (tickIntervalId !== null) {
      clearInterval(tickIntervalId);
      tickIntervalId = null;
    }
    stopAnimationLoop();
    if (autoStartTimeoutId !== null) {
      clearTimeout(autoStartTimeoutId);
      autoStartTimeoutId = null;
    }
  }

  function checkTimerTick() {
    if (!isRunning || endTimestamp === null) return;

    const now = Date.now();
    const msLeft = endTimestamp - now;

    if (msLeft <= 0) {
      // Limita l'accumulo al timestamp di fine reale (evita gonfiamenti da standby)
      if (currentMode === 'focus') {
        flushFocusTime(endTimestamp, true);
        focusSegmentStart = null;
        focusResidualMs = 0;
      }
      remainingMs = 0;
      updateClockAndTitle(0);
      updateRingProgress(0);
      handleSessionComplete(false);
      return;
    }

    if (currentMode === 'focus') {
      flushFocusTime(now, false);
    }

    remainingMs = msLeft;
    updateClockAndTitle(msLeft);
    updateRingProgress(msLeft);
  }

  function animationLoop() {
    rafId = null;
    if (!isRunning || document.hidden) return;
    checkTimerTick();
    if (isRunning && !document.hidden) {
      rafId = requestAnimationFrame(animationLoop);
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      // Finestra nascosta nella barra dei menu: ferma 60 FPS e animazione CSS
      closePresetMenu({ restoreFocus: false });
      stopAnimationLoop();
      syncRingAnimationState();
      return;
    }

    // Finestra di nuovo visibile: riallinea subito UI, anello SVG e riprende RAF se attivo
    if (isRunning) {
      checkTimerTick();
    }
    updateClockAndTitle(remainingMs);
    updateRingProgress(remainingMs);
    syncRingAnimationState();

    if (statsOverlay.classList.contains('is-open')) {
      renderStats();
    }
    if (isRunning) {
      startAnimationLoop();
    }
  }

  function startTimer() {
    if (isRunning) return;
    ensureAudioContext();
    clearTimers();

    if (remainingMs <= 0) {
      totalDurationMs = getModeDurationMs(currentMode);
      remainingMs = totalDurationMs;
    }

    const now = Date.now();
    isRunning = true;
    endTimestamp = now + remainingMs;
    if (currentMode === 'focus') {
      if (!focusSessionPreset) {
        focusSessionPreset = getFocusPresetSnapshot();
      }
      focusSegmentStart = now;
    }
    renderToggleButton();
    triggerBgGlow('is-starting', timerContainer, MODE_GLOW_COLORS[currentMode]);

    // Il tick da 250 ms resta attivo anche a finestra nascosta per barra dei menu e notifiche
    tickIntervalId = setInterval(checkTimerTick, 250);
    startAnimationLoop();
  }

  function pauseTimer() {
    if (!isRunning) {
      clearTimers();
      return;
    }
    const now = Date.now();
    const effectiveNow = endTimestamp !== null ? Math.min(now, endTimestamp) : now;
    if (currentMode === 'focus') {
      flushFocusTime(effectiveNow, true);
      focusSegmentStart = null;
    }

    remainingMs = Math.max(0, endTimestamp - now);
    endTimestamp = null;
    isRunning = false;
    clearTimers();
    renderToggleButton();
    updateClockAndTitle(remainingMs);
    updateRingProgress(remainingMs);
  }

  function toggleTimer() {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  }

  function resetTimer() {
    if (isRunning && currentMode === 'focus') {
      const effectiveNow = endTimestamp !== null ? Math.min(Date.now(), endTimestamp) : Date.now();
      flushFocusTime(effectiveNow, true);
    }
    focusSessionPreset = null;
    focusSegmentStart = null;
    focusResidualMs = 0;

    clearTimers();
    isRunning = false;
    endTimestamp = null;
    totalDurationMs = getModeDurationMs(currentMode);
    remainingMs = totalDurationMs;
    renderToggleButton();
    updateClockAndTitle(remainingMs);
    updateRingProgress(remainingMs);
  }

  function switchMode(newMode) {
    if (isRunning && currentMode === 'focus') {
      const effectiveNow = endTimestamp !== null ? Math.min(Date.now(), endTimestamp) : Date.now();
      flushFocusTime(effectiveNow, true);
    }
    focusSessionPreset = null;
    focusSegmentStart = null;
    focusResidualMs = 0;

    clearTimers();
    if (startGlowEl) {
      startGlowEl.classList.remove(...GLOW_STATE_CLASSES);
    }
    isRunning = false;
    endTimestamp = null;
    currentMode = newMode;
    totalDurationMs = getModeDurationMs(currentMode);
    remainingMs = totalDurationMs;

    renderModeUI();
    renderToggleButton();
    updateClockAndTitle(remainingMs);
    updateRingProgress(remainingMs);
  }

  async function handleSessionComplete(wasSkipped) {
    const completedPreset = currentMode === 'focus'
      ? (focusSessionPreset || getFocusPresetSnapshot())
      : null;

    if (wasSkipped && isRunning && currentMode === 'focus') {
      const effectiveNow = endTimestamp !== null ? Math.min(Date.now(), endTimestamp) : Date.now();
      flushFocusTime(effectiveNow, true);
    }
    focusSegmentStart = null;
    focusResidualMs = 0;

    clearTimers();
    isRunning = false;
    endTimestamp = null;

    const finishedMode = currentMode;
    if (finishedMode === 'focus' && !wasSkipped && completedPreset) {
      const record = ensurePresetHistoryRecord(getLocalDateKey(), completedPreset);
      record.completedSessions = Math.min(999, record.completedSessions + 1);
      await persistStore();
    }
    focusSessionPreset = null;
    let nextMode = 'focus';

    if (finishedMode === 'focus') {
      if (!wasSkipped) {
        cycleCount += 1;
      }

      if (cycleCount >= store.settings.sessionsBeforeLongBreak) {
        nextMode = 'longBreak';
      } else {
        nextMode = 'shortBreak';
      }
    } else if (finishedMode === 'longBreak') {
      cycleCount = 0;
      nextMode = 'focus';
    } else {
      nextMode = 'focus';
    }

    renderCycleDots();
    renderDailyFocusTime();
    if (!document.hidden && statsOverlay.classList.contains('is-open')) {
      renderStats();
    }

    if (!wasSkipped) {
      playCompletionChime();
      triggerCompletionAnimation();

      const notificationBody = finishedMode === 'focus'
        ? `Sessione Focus completata. Ora: ${MODE_LABELS[nextMode]}.`
        : 'Pausa terminata. Pronto a tornare in Focus.';

      window.pomodoroAPI.sendNotification({
        title: `${MODE_LABELS[finishedMode]} completata`,
        body: notificationBody
      });
    }

    switchMode(nextMode);

    if (!wasSkipped && store.settings.autoStart) {
      autoStartTimeoutId = setTimeout(() => {
        autoStartTimeoutId = null;
        startTimer();
      }, 650);
    }
  }

  /* ========================================================================
     Pannelli Statistiche e Impostazioni
     ======================================================================== */

  function isAnyModalOpen() {
    return settingsOverlay.classList.contains('is-open') ||
      statsOverlay.classList.contains('is-open');
  }

  function openStats() {
    closePresetMenu({ restoreFocus: false });
    closeSettings();
    if (isRunning && currentMode === 'focus') {
      const effectiveNow = endTimestamp !== null ? Math.min(Date.now(), endTimestamp) : Date.now();
      flushFocusTime(effectiveNow, false);
    }
    renderStats();
    statsOverlay.classList.add('is-open');
    statsOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeStats() {
    statsOverlay.classList.remove('is-open');
    statsOverlay.setAttribute('aria-hidden', 'true');
  }

  function openSettings() {
    closePresetMenu({ restoreFocus: false });
    closeStats();
    syncSettingsInputs();
    renderPresetSelectors();
    settingsOverlay.classList.add('is-open');
    settingsOverlay.setAttribute('aria-hidden', 'false');
  }

  function closeSettings() {
    settingsOverlay.classList.remove('is-open');
    settingsOverlay.setAttribute('aria-hidden', 'true');
  }

  async function handleDurationOrCycleChange() {
    const clamp = (value, min, max, fallback) => {
      const parsed = parseInt(value, 10);
      if (Number.isNaN(parsed)) return fallback;
      return Math.min(max, Math.max(min, parsed));
    };

    store.settings.durations.focus = clamp(inputFocus.value, 1, 180, store.settings.durations.focus);
    store.settings.durations.shortBreak = clamp(inputShort.value, 1, 60, store.settings.durations.shortBreak);
    store.settings.durations.longBreak = clamp(inputLong.value, 1, 90, store.settings.durations.longBreak);
    store.settings.sessionsBeforeLongBreak = clamp(
      inputSessions.value,
      1,
      12,
      store.settings.sessionsBeforeLongBreak
    );

    store.activePresetId = null;

    if (cycleCount > store.settings.sessionsBeforeLongBreak) {
      cycleCount = 0;
    }

    await persistStore();
    syncSettingsInputs();
    renderPresetSelectors();
    renderCycleDots();

    if (!isRunning) {
      resetTimer();
    }
  }

  async function handleDailyGoalChange() {
    const parsed = parseInt(inputDailyGoal.value, 10);
    const fallback = store.settings.dailyGoalMinutes;
    store.settings.dailyGoalMinutes = Number.isNaN(parsed)
      ? fallback
      : Math.min(1440, Math.max(1, parsed));
    inputDailyGoal.value = String(store.settings.dailyGoalMinutes);
    await persistStore();
    if (statsOverlay.classList.contains('is-open')) {
      renderStats();
    }
  }

  async function applyPreset(presetId, { fromDropdown = false } = {}) {
    const preset = store.presets.find((p) => p.id === presetId);
    if (!preset) return;

    store.activePresetId = preset.id;
    store.settings.durations.focus = preset.focus;
    store.settings.durations.shortBreak = preset.shortBreak;
    store.settings.durations.longBreak = preset.longBreak;
    store.settings.sessionsBeforeLongBreak = preset.sessionsBeforeLongBreak;

    cycleCount = 0;
    syncSettingsInputs();
    renderPresetTriggerLabel(fromDropdown);
    if (!fromDropdown) {
      renderPresetMenuOptions();
    }
    renderSettingsPresetList();
    renderCycleDots();
    resetTimer();
    if (fromDropdown) {
      triggerPresetReadoutAnimation();
    }
    await persistStore();
  }

  async function saveCustomPreset(event) {
    event.preventDefault();
    const name = inputPresetName.value.trim();
    if (!name) {
      showSettingsFeedback('Inserisci un nome per il preset.');
      inputPresetName.focus();
      return;
    }

    const newPreset = {
      id: `custom-${Date.now()}`,
      name,
      focus: store.settings.durations.focus,
      shortBreak: store.settings.durations.shortBreak,
      longBreak: store.settings.durations.longBreak,
      sessionsBeforeLongBreak: store.settings.sessionsBeforeLongBreak
    };

    store.presets.push(newPreset);
    store.activePresetId = newPreset.id;
    inputPresetName.value = '';

    await persistStore();
    renderPresetSelectors();
    showSettingsFeedback(`Preset "${newPreset.name}" salvato.`);
  }

  async function deletePreset(presetId) {
    if (store.presets.length <= 1) return;
    store.presets = store.presets.filter((p) => p.id !== presetId);
    if (store.activePresetId === presetId) {
      store.activePresetId = null;
    }
    await persistStore();
    renderPresetSelectors();
    showSettingsFeedback('Preset eliminato.');
  }

  async function toggleTheme() {
    store.settings.theme = store.settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    await persistStore();
  }

  /* ========================================================================
     Event listener e inizializzazione
     ======================================================================== */

  function bindEvents() {
    document.addEventListener('visibilitychange', handleVisibilityChange);

    modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetMode = btn.dataset.mode;
        if (targetMode && targetMode !== currentMode) {
          switchMode(targetMode);
        }
      });
    });

    if (startGlowEl) {
      startGlowEl.addEventListener('animationend', (event) => {
        if (event.target === startGlowEl) {
          startGlowEl.classList.remove(...GLOW_STATE_CLASSES);
        }
      });
    }

    btnToggle.addEventListener('click', toggleTimer);
    btnReset.addEventListener('click', resetTimer);
    btnSkip.addEventListener('click', () => handleSessionComplete(true));

    btnStats.addEventListener('click', openStats);
    btnCloseStats.addEventListener('click', closeStats);
    statsOverlay.addEventListener('click', (event) => {
      if (event.target === statsOverlay) {
        closeStats();
      }
    });

    btnTheme.addEventListener('click', toggleTheme);
    btnSettings.addEventListener('click', openSettings);
    btnHideWindow.addEventListener('click', () => {
      window.pomodoroAPI.closeWindow();
    });
    btnCloseSettings.addEventListener('click', closeSettings);
    settingsOverlay.addEventListener('click', (event) => {
      if (event.target === settingsOverlay) {
        closeSettings();
      }
    });

    presetTrigger.addEventListener('click', togglePresetMenu);

    presetPicker.addEventListener('keydown', (event) => {
      const items = Array.from(presetMenu.querySelectorAll('.preset-option, .preset-menu-empty'));

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (!isPresetMenuOpen) {
          openPresetMenu({ focusPosition: 'first' });
          return;
        }
        if (items.length > 0) {
          const currentIndex = items.indexOf(document.activeElement);
          const nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
          items[nextIndex].focus({ preventScroll: true });
        }
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (!isPresetMenuOpen) {
          openPresetMenu({ focusPosition: 'last' });
          return;
        }
        if (items.length > 0) {
          const currentIndex = items.indexOf(document.activeElement);
          const prevIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
          items[prevIndex].focus({ preventScroll: true });
        }
      } else if (event.key === 'Home' && isPresetMenuOpen && items.length > 0) {
        event.preventDefault();
        items[0].focus({ preventScroll: true });
      } else if (event.key === 'End' && isPresetMenuOpen && items.length > 0) {
        event.preventDefault();
        items[items.length - 1].focus({ preventScroll: true });
      } else if (event.key === 'Escape' && isPresetMenuOpen) {
        event.preventDefault();
        event.stopPropagation();
        closePresetMenu({ restoreFocus: true });
      } else if (event.key === 'Tab' && isPresetMenuOpen) {
        closePresetMenu({ restoreFocus: false });
      }
    });

    document.addEventListener('pointerdown', (event) => {
      if (isPresetMenuOpen && !presetPicker.contains(event.target)) {
        closePresetMenu({ restoreFocus: false });
      }
    });

    window.addEventListener('blur', () => {
      if (isPresetMenuOpen) {
        closePresetMenu({ restoreFocus: false });
      }
    });

    [inputFocus, inputShort, inputLong, inputSessions].forEach((input) => {
      input.addEventListener('change', handleDurationOrCycleChange);
    });
    inputDailyGoal.addEventListener('change', handleDailyGoalChange);

    inputAutoStart.addEventListener('change', async () => {
      store.settings.autoStart = inputAutoStart.checked;
      await persistStore();
    });

    inputSound.addEventListener('change', async () => {
      store.settings.soundEnabled = inputSound.checked;
      if (soundOptionsEl) {
        soundOptionsEl.classList.toggle('is-disabled', !inputSound.checked);
      }
      await persistStore();
    });

    if (inputSoundType) {
      inputSoundType.addEventListener('change', async () => {
        store.settings.soundType = inputSoundType.value;
        await persistStore();
      });
    }

    if (inputSoundVolume) {
      inputSoundVolume.addEventListener('input', () => {
        if (soundVolumeValueEl) {
          soundVolumeValueEl.textContent = `${inputSoundVolume.value}%`;
        }
      });

      inputSoundVolume.addEventListener('change', async () => {
        store.settings.soundVolume = Number(inputSoundVolume.value);
        await persistStore();
      });
    }

    if (btnPreviewSound) {
      btnPreviewSound.addEventListener('click', previewSelectedSound);
    }

    presetForm.addEventListener('submit', saveCustomPreset);

    // Azioni ricevute dal menu nella barra dei menu di macOS
    window.pomodoroAPI.onTrayAction((action) => {
      if (action === 'toggle') {
        toggleTimer();
      } else if (action === 'reset') {
        resetTimer();
      } else if (action === 'skip') {
        handleSessionComplete(true);
      }
    });

    window.pomodoroAPI.onTraySwitchMode((mode) => {
      if (mode && MODE_LABELS[mode] && mode !== currentMode) {
        switchMode(mode);
      }
    });

    // Aggiorna il contatore giornaliero se passa la mezzanotte a timer fermo
    setInterval(() => {
      const today = getLocalDateKey();
      const todayMinutes = Math.floor(getTodayFocusSeconds() / 60);
      if (today !== lastRenderedFocusDate || todayMinutes !== lastRenderedTodayMinutes) {
        renderDailyFocusTime();
        if (!document.hidden && statsOverlay.classList.contains('is-open')) {
          renderStats();
        }
      }
    }, 30000);

    // Scorciatoie da tastiera: Spazio per Avvia/Pausa, Esc per chiudere menu e pannelli
    window.addEventListener('keydown', (event) => {
      const modalOpen = isAnyModalOpen();

      if (event.key === 'Escape') {
        if (isPresetMenuOpen) {
          closePresetMenu({ restoreFocus: true });
          return;
        }
        if (modalOpen) {
          closeSettings();
          closeStats();
          return;
        }
      }

      if (event.code === 'Space' && !event.repeat && !modalOpen) {
        if (
          isPresetMenuOpen ||
          (document.activeElement && presetPicker.contains(document.activeElement))
        ) {
          return;
        }
        const tag = document.activeElement ? document.activeElement.tagName : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          return;
        }
        event.preventDefault();
        toggleTimer();
      }
    });
  }

  async function init() {
    initRadialTicks();

    store = await window.pomodoroAPI.loadData();
    if (!store.history || typeof store.history !== 'object') {
      store.history = {};
    }
    if (!store.presetHistory || typeof store.presetHistory !== 'object') {
      store.presetHistory = {};
    }

    applyTheme();
    syncSettingsInputs();
    renderPresetSelectors();
    renderModeUI();
    renderCycleDots();
    renderDailyFocusTime();

    totalDurationMs = getModeDurationMs(currentMode);
    remainingMs = totalDurationMs;
    renderToggleButton();
    updateClockAndTitle(remainingMs);
    updateRingProgress(remainingMs);

    bindEvents();
  }

  init();
})();