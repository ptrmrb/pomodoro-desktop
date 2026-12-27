const { app, BrowserWindow, ipcMain, Notification, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs/promises');

// Nome del file JSON salvato in app.getPath('userData')
const DATA_FILENAME = 'pomodoro-data.json';

const MODE_LABELS = {
  focus: 'Focus',
  shortBreak: 'Pausa breve',
  longBreak: 'Pausa lunga'
};

const VALID_SOUND_TYPES = new Set(['chime', 'chord', 'triple']);

// Stato predefinito usato al primo avvio o in caso di file danneggiato
const DEFAULT_DATA = {
  settings: {
    durations: {
      focus: 25,
      shortBreak: 5,
      longBreak: 15
    },
    sessionsBeforeLongBreak: 4,
    dailyGoalMinutes: 120,
    autoStart: true,
    soundEnabled: true,
    soundType: 'chime',
    soundVolume: 70,
    theme: 'dark'
  },
  presets: [
    {
      id: 'classic',
      name: 'Classico 25/5',
      focus: 25,
      shortBreak: 5,
      longBreak: 15,
      sessionsBeforeLongBreak: 4
    },
    {
      id: 'study',
      name: 'Studio 50/10',
      focus: 50,
      shortBreak: 10,
      longBreak: 20,
      sessionsBeforeLongBreak: 3
    },
    {
      id: 'deep-work',
      name: 'Deep Work 90/20',
      focus: 90,
      shortBreak: 20,
      longBreak: 30,
      sessionsBeforeLongBreak: 2
    }
  ],
  activePresetId: 'classic',
  // Mappa "YYYY-MM-DD" -> secondi totali di concentrazione
  history: {},
  // Mappa "YYYY-MM-DD" -> tempo e sessioni completate per preset
  presetHistory: {}
};

let mainWindow = null;
let tray = null;
let isQuitting = false;

// Mantiene sempre aggiornato lo stato anche quando il Tray non esiste
let trayState = {
  formattedTime: '25:00',
  mode: 'focus',
  isRunning: false
};

/**
 * Percorso assoluto del file di persistenza nella cartella userData.
 */
function getDataFilePath() {
  return path.join(app.getPath('userData'), DATA_FILENAME);
}

/**
 * Normalizza e valida i dati caricati unendoli ai valori predefiniti.
 */
function sanitizeData(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawSettings = source.settings && typeof source.settings === 'object' ? source.settings : {};
  const rawDurations = rawSettings.durations && typeof rawSettings.durations === 'object'
    ? rawSettings.durations
    : {};

  const clampInt = (val, min, max, fallback) => {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
  };

  const settings = {
    durations: {
      focus: clampInt(rawDurations.focus, 1, 180, DEFAULT_DATA.settings.durations.focus),
      shortBreak: clampInt(rawDurations.shortBreak, 1, 60, DEFAULT_DATA.settings.durations.shortBreak),
      longBreak: clampInt(rawDurations.longBreak, 1, 90, DEFAULT_DATA.settings.durations.longBreak)
    },
    sessionsBeforeLongBreak: clampInt(
      rawSettings.sessionsBeforeLongBreak,
      1,
      12,
      DEFAULT_DATA.settings.sessionsBeforeLongBreak
    ),
    dailyGoalMinutes: clampInt(
      rawSettings.dailyGoalMinutes,
      1,
      1440,
      DEFAULT_DATA.settings.dailyGoalMinutes
    ),
    autoStart: typeof rawSettings.autoStart === 'boolean'
      ? rawSettings.autoStart
      : DEFAULT_DATA.settings.autoStart,
    soundEnabled: typeof rawSettings.soundEnabled === 'boolean'
      ? rawSettings.soundEnabled
      : DEFAULT_DATA.settings.soundEnabled,
    soundType: VALID_SOUND_TYPES.has(rawSettings.soundType)
      ? rawSettings.soundType
      : DEFAULT_DATA.settings.soundType,
    soundVolume: clampInt(rawSettings.soundVolume, 0, 100, DEFAULT_DATA.settings.soundVolume),
    theme: rawSettings.theme === 'light' ? 'light' : 'dark'
  };

  let presets = DEFAULT_DATA.presets;
  if (Array.isArray(source.presets) && source.presets.length > 0) {
    presets = source.presets
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({
        id: p.id.slice(0, 64),
        name: p.name.trim().slice(0, 40) || 'Preset',
        focus: clampInt(p.focus, 1, 180, 25),
        shortBreak: clampInt(p.shortBreak, 1, 60, 5),
        longBreak: clampInt(p.longBreak, 1, 90, 15),
        sessionsBeforeLongBreak: clampInt(p.sessionsBeforeLongBreak, 1, 12, 4)
      }));
    if (presets.length === 0) {
      presets = DEFAULT_DATA.presets;
    }
  }

  const activePresetId = typeof source.activePresetId === 'string' &&
    presets.some((p) => p.id === source.activePresetId)
    ? source.activePresetId
    : null;

  // Valida lo storico giornaliero (mantiene al massimo gli ultimi 90 giorni registrati)
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const rawHistory = source.history && typeof source.history === 'object' ? source.history : null;
  const history = {};

  if (rawHistory) {
    const validKeys = Object.keys(rawHistory)
      .filter((key) => datePattern.test(key))
      .sort()
      .slice(-90);

    validKeys.forEach((key) => {
      const sec = clampInt(rawHistory[key], 0, 86400, 0);
      if (sec > 0) {
        history[key] = sec;
      }
    });
  } else if (
    source.dailyStats &&
    typeof source.dailyStats === 'object' &&
    typeof source.dailyStats.date === 'string' &&
    datePattern.test(source.dailyStats.date)
  ) {
    const legacyCompleted = clampInt(source.dailyStats.completed, 0, 999, 0);
    if (legacyCompleted > 0) {
      history[source.dailyStats.date] = clampInt(
        legacyCompleted * settings.durations.focus * 60,
        0,
        86400,
        0
      );
    }
  }

  const rawPresetHistory = source.presetHistory && typeof source.presetHistory === 'object'
    ? source.presetHistory
    : {};
  const presetHistory = {};
  Object.keys(rawPresetHistory)
    .filter((key) => datePattern.test(key))
    .sort()
    .slice(-90)
    .forEach((date) => {
      const dailyPresets = rawPresetHistory[date];
      if (!dailyPresets || typeof dailyPresets !== 'object') return;

      const cleanDailyPresets = {};
      Object.entries(dailyPresets).forEach(([id, record]) => {
        if (!record || typeof record !== 'object') return;

        const focusSeconds = clampInt(record.focusSeconds, 0, 86400, 0);
        const completedSessions = clampInt(record.completedSessions, 0, 999, 0);
        if (focusSeconds === 0 && completedSessions === 0) return;

        cleanDailyPresets[id.slice(0, 64)] = {
          name: typeof record.name === 'string'
            ? record.name.trim().slice(0, 40) || 'Preset'
            : 'Preset',
          focusSeconds,
          completedSessions
        };
      });

      if (Object.keys(cleanDailyPresets).length > 0) {
        presetHistory[date] = cleanDailyPresets;
      }
    });

  return {
    settings,
    presets,
    activePresetId,
    history,
    presetHistory
  };
}

/**
 * Carica il file JSON locale o crea il file iniziale se assente.
 */
async function loadData() {
  const filePath = getDataFilePath();
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return sanitizeData(JSON.parse(content));
  } catch (err) {
    const initial = sanitizeData(DEFAULT_DATA);
    await saveData(initial);
    return initial;
  }
}

/**
 * Scrive i dati su disco in modo atomico (file temporaneo + rename).
 */
async function saveData(data) {
  const clean = sanitizeData(data);
  const filePath = getDataFilePath();
  const tempPath = `${filePath}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(clean, null, 2), 'utf-8');
  await fs.rename(tempPath, filePath);
  return clean;
}

/* ============================================================================
   Menu applicazione nativo macOS (garantisce Cmd+Q, Cmd+W e copia/incolla)
   ============================================================================ */

function createApplicationMenu() {
  if (process.platform !== 'darwin') return;

  const template = [
    {
      label: 'Pomodoro',
      submenu: [
        { role: 'about', label: 'Informazioni su Pomodoro' },
        { type: 'separator' },
        { role: 'hide', label: 'Nascondi Pomodoro' },
        { role: 'hideOthers', label: 'Nascondi altre' },
        { role: 'unhide', label: 'Mostra tutte' },
        { type: 'separator' },
        {
          label: 'Esci da Pomodoro',
          accelerator: 'Command+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          }
        }
      ]
    },
    {
      label: 'Modifica',
      submenu: [
        { role: 'undo', label: 'Annulla' },
        { role: 'redo', label: 'Ripeti' },
        { type: 'separator' },
        { role: 'cut', label: 'Taglia' },
        { role: 'copy', label: 'Copia' },
        { role: 'paste', label: 'Incolla' },
        { role: 'selectAll', label: 'Seleziona tutto' }
      ]
    },
    {
      label: 'Finestra',
      submenu: [
        { role: 'minimize', label: 'Contrai' },
        { role: 'close', label: 'Chiudi finestra' }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ============================================================================
   Gestione visibilita icona nel Dock di macOS
   ============================================================================ */

async function setDockVisibility(visible) {
  if (process.platform !== 'darwin' || !app.dock) return;
  if (visible) {
    await app.dock.show();
  } else {
    app.dock.hide();
  }
}

function setDockIcon() {
  if (process.platform !== 'darwin' || !app.dock) return;
  const iconPath = path.join(__dirname, 'icon.png');
  const icon = nativeImage.createFromPath(iconPath);
  if (icon.isEmpty()) {
    console.error(`Unable to load application icon: ${iconPath}`);
    return;
  }
  app.dock.setIcon(icon);
}

/* ============================================================================
   Gestione Barra dei Menu (Tray) on-demand (solo quando la finestra e chiusa)
   ============================================================================ */

function getTrayTitle() {
  const emoji = trayState.mode === 'focus' ? '🍅' : '💤';
  return `${emoji} ${trayState.formattedTime}`;
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function showMainWindow() {
  await setDockVisibility(true);

  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow(true);
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  if (process.platform === 'darwin') {
    app.show();
    app.focus({ steal: true });
  }
  mainWindow.show();
  mainWindow.focus();
}

function buildTrayMenu() {
  const modeName = MODE_LABELS[trayState.mode] || 'Focus';

  return Menu.buildFromTemplate([
    {
      label: `${modeName} • ${trayState.formattedTime}`,
      enabled: false
    },
    { type: 'separator' },
    {
      label: trayState.isRunning ? 'Pausa' : 'Avvia',
      click: () => sendToRenderer('tray:action', 'toggle')
    },
    {
      label: 'Reset',
      click: () => sendToRenderer('tray:action', 'reset')
    },
    {
      label: 'Salta sessione',
      click: () => sendToRenderer('tray:action', 'skip')
    },
    { type: 'separator' },
    {
      label: 'Modalità',
      submenu: [
        {
          label: 'Focus',
          type: 'radio',
          checked: trayState.mode === 'focus',
          click: () => sendToRenderer('tray:switch-mode', 'focus')
        },
        {
          label: 'Pausa breve',
          type: 'radio',
          checked: trayState.mode === 'shortBreak',
          click: () => sendToRenderer('tray:switch-mode', 'shortBreak')
        },
        {
          label: 'Pausa lunga',
          type: 'radio',
          checked: trayState.mode === 'longBreak',
          click: () => sendToRenderer('tray:switch-mode', 'longBreak')
        }
      ]
    },
    { type: 'separator' },
    {
      label: 'Esci da Pomodoro',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
}

function createTray() {
  if (tray) return;
  tray = new Tray(nativeImage.createEmpty());
  tray.setIgnoreDoubleClickEvents(true);
  tray.setTitle(getTrayTitle(), { fontType: 'monospacedDigit' });
  tray.setToolTip(`${trayState.formattedTime} • ${MODE_LABELS[trayState.mode]} — Pomodoro`);

  // Tasto sinistro: apre la finestra (Control+clic apre il menu su macOS)
  tray.on('click', (event) => {
    if (event.ctrlKey) {
      tray.popUpContextMenu(buildTrayMenu());
      return;
    }
    showMainWindow();
  });

  // Tasto destro: apre il menu a tendina con i comandi rapidi
  tray.on('right-click', () => {
    tray.popUpContextMenu(buildTrayMenu());
  });
}

function destroyTray() {
  if (!tray) return;
  tray.destroy();
  tray = null;
}

/**
 * Crea la finestra principale e la mostra subito all'avvio.
 */
function createWindow(showOnReady = true) {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 592,
    minWidth: 380,
    minHeight: 552,
    maxWidth: 520,
    maxHeight: 692,
    frame: false,
    show: false,
    title: '25:00 • Focus — Pomodoro',
    backgroundColor: '#131418',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  if (showOnReady) {
    mainWindow.once('ready-to-show', () => {
      showMainWindow();
    });
  }

  // Chiudendo la finestra (X o Cmd+W), la finestra si nasconde e compare il Tray
  mainWindow.on('close', (event) => {
    if (process.platform === 'darwin' && !isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('show', () => {
    destroyTray();
    setDockVisibility(true);
  });

  mainWindow.on('hide', () => {
    if (!isQuitting) {
      createTray();
      setDockVisibility(false);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    if (process.platform === 'darwin' && !isQuitting) {
      createTray();
      setDockVisibility(false);
    }
  });
}

// Garantisce una sola istanza aperta dell'applicazione
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    destroyTray();
  });

  app.whenReady().then(() => {
    setDockIcon();
    createApplicationMenu();

    ipcMain.handle('store:load', async () => loadData());
    ipcMain.handle('store:save', async (_event, payload) => saveData(payload));

    ipcMain.on('window:set-title', (_event, title) => {
      if (mainWindow && !mainWindow.isDestroyed() && typeof title === 'string') {
        mainWindow.setTitle(title.slice(0, 120));
      }
    });

    ipcMain.on('window:close', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.close();
      }
    });

    ipcMain.on('tray:update-state', (_event, nextState) => {
      if (!nextState || typeof nextState !== 'object') return;

      if (typeof nextState.formattedTime === 'string') {
        trayState.formattedTime = nextState.formattedTime.slice(0, 12);
      }
      if (typeof nextState.mode === 'string' && MODE_LABELS[nextState.mode]) {
        trayState.mode = nextState.mode;
      }
      if (typeof nextState.isRunning === 'boolean') {
        trayState.isRunning = nextState.isRunning;
      }

      // Aggiorna testo e tooltip se il Tray e attualmente visibile
      if (tray) {
        tray.setTitle(getTrayTitle(), { fontType: 'monospacedDigit' });
        tray.setToolTip(`${trayState.formattedTime} • ${MODE_LABELS[trayState.mode]} — Pomodoro`);
      }
    });

    ipcMain.on('notify:send', (_event, payload) => {
      if (!Notification.isSupported() || !payload || typeof payload !== 'object') {
        return;
      }
      const title = typeof payload.title === 'string' ? payload.title.slice(0, 100) : 'Pomodoro';
      const body = typeof payload.body === 'string' ? payload.body.slice(0, 200) : '';
      const notification = new Notification({ title, body, silent: true });
      notification.show();
    });

    // Avvia con finestra aperta e senza icona nella barra dei menu
    createWindow(true);

    app.on('activate', () => {
      showMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}