// Electron main process: thin desktop shell around the built web app (dist/).
// Loads the SPA from a privileged custom scheme so module workers, WASM, WebGPU,
// and fetch behave like a normal web origin (raw file:// gives a null origin and breaks them).
const { app, BrowserWindow, Menu, protocol, net, ipcMain, session, shell, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { collect: collectVram } = require('./vramCollect.cjs');
const { cudaSupport, nvidiaCards } = require('./nvidiaFacts.cjs');
const { evaluateCudaSupport } = require('./cudaSupport.cjs');
const { engineBackend, withDeviceSettings, createVramClassAsk } = require('./engineBackend.cjs');
const { createBackendChoice } = require('./engineBackendChoice.cjs');
const { createCudaInstall, driverVersions } = require('./cudaInstall.cjs');
const { createCudaStarts } = require('./cudaStart.cjs');
const { readEnginePin } = require('./enginePin.cjs');
// The engine runs in a utility process; this is its main-process face, with the same API the engine module
// exports. See llmEngineProxy.cjs.
const llmEngine = require('./llmEngineProxy.cjs');
const { selectEngineDevice, ENGINE_DEVICE_AUTO } = require('./engineDevice.cjs');
const llamaServer = require('./llamaServer.cjs');
const { overflowPolicy, DEFAULT_POLICY: DEFAULT_OVERFLOW_POLICY } = require('./contextOverflow.cjs');
const { binaryPath: llamaServerBinary, readServerDevices, deviceListing } = llamaServer;
const modelDownload = require('./modelDownload.cjs');
const { scanModels, resolveModelRef, isRootRef, projectorFileName } = require('./modelScan.cjs');
const modelMove = require('./modelMove.cjs');
const { createDownloadLoad } = require('./downloadLoad.cjs');
const { portableUserDataDir, migratePersistentStores } = require('./portableProfile.cjs');
const { mergeSource, writeMarker, SOURCE_STORES } = require('./profileMerge.cjs');
const { openSource } = require('./profileMergeSource.cjs');
const { readFields, fillField } = require('./profileMergeModelFolder.cjs');
const { modelSides, plannedModelsDir, sourceModelsDir } = require('./profileMergeModels.cjs');
const { createBackupFiles, registerBackupFiles } = require('./backupFiles.cjs');
const { samePath } = require('./samePath.cjs');
const { corsResponse } = require('./corsShim.cjs');
const { httpOrigin, stripOrigin } = require('./originStrip.cjs');
const { contextMenuTemplate } = require('./contextMenu.cjs');
const { confirmLeave } = require('./leavePrompt.cjs');
const { windowChromeOptions, setWindowSymbolColor, watchFullScreen, isFullScreen, leaveFullScreen } = require('./windowChrome.cjs');
const updater = require('./updater.cjs');
const perfMeter = require('./perfMeter.cjs');
const { launcherToRestartThrough, handOff, taskbarDetails } = require('./launcherHandoff.cjs');
const { startShellText, regionLocaleArg, listenForUiLanguage, shellT, useShellText } = require('./shellLanguage.cjs');
const { spawn } = require('node:child_process');

const APP_ID = 'dev.jakejames.formamorph';

// A direct start of `<root>/app/Formamorph.exe` restarts through the launcher. See launcherHandoff.cjs.
const handoffLauncher = launcherToRestartThrough({
  platform: process.platform,
  isPackaged: app.isPackaged,
  env: process.env,
  execPath: process.execPath,
  exists: fs.existsSync,
});
// Read before the first dialog can open, the launcher handoff notice below included.
const shellText = startShellText({ app, env: process.env, handoffLauncher });
useShellText(shellText);
// The engine host writes its own sentences, in the language this process picks.
llmEngine.setLanguage(shellText.pick());
shellText.onChange(() => llmEngine.setLanguage(shellText.pick()));
if (handoffLauncher) {
  try {
    handOff({
      launcher: handoffLauncher,
      argv: process.argv.slice(1),
      dialog,
      reveal: (file) => shell.showItemInFolder(file),
      spawn: (exe, argv) => spawn(exe, argv, { detached: true, stdio: 'ignore' })
        // eslint-disable-next-line i18next/no-literal-string -- an event name
        .on('error', (err) => console.error('Launcher handoff failed:', err))
        .unref(),
    });
    app.exit(0);
  } catch (err) {
    console.error('Launcher handoff failed:', err); // keep running unhandled rather than not start at all
  }
}
if (process.platform === 'win32' && process.env.FORMAMORPH_ROOT) app.setAppUserModelId(APP_ID);

// Portable/AppImage builds keep their whole profile (settings, saves, worlds, library) beside the exe so
// copying the folder carries everything; installed (mac dmg) and dev keep the OS-default userData (dev would
// otherwise dump the Chromium profile into the repo). Must run before app-ready — module load qualifies. On
// the first post-change launch, migrate the persistent stores out of the old default location once.
const portableProfile = portableUserDataDir();
// The AppData profile whose data the launcher start offers to merge. See profileMerge.cjs.
let mergeOffer = null;
if (portableProfile) {
  const defaultUserData = app.getPath('userData'); // capture BEFORE overriding
  const fresh = !fs.existsSync(portableProfile) || fs.readdirSync(portableProfile).length === 0;
  try { fs.mkdirSync(portableProfile, { recursive: true }); } catch { /* ignore */ }
  if (fresh && fs.existsSync(defaultUserData)) migratePersistentStores(defaultUserData, portableProfile);
  app.setPath('userData', portableProfile);
  mergeOffer = mergeSource({
    platform: process.platform, env: process.env, sourceDir: defaultUserData, targetDir: portableProfile, fsApi: fs,
  });
}

const DIST = path.join(__dirname, '..', 'dist');

// Where local GGUF models live (and where the model downloader will land them). A single window is
// tracked so engine status changes can be pushed to the renderer.
let mainWindow = null;

// Engine load options set by the renderer (from settings). Defaults match the renderer's defaults so a
// user who hasn't customized them never triggers a reload. contextSize bounds the KV cache (VRAM);
// gpuLayers null = auto-offload all that fit.
// gpuLayers -1 = AUTO (fit as many layers as VRAM allows); -2 = MAX (all layers); >=0 = literal count.
// Must match the renderer's DEFAULT_LOCAL_GPU_LAYERS so a fresh boot doesn't trigger a needless reload.
// gpuDevice is a device *name* (or 'auto'/'all'), which the engine resolves against `--list-devices` at each
// start — an index saved across a driver change would point at a different card.
// contextOverflow applies to the next request with no reload (llm-set-context-overflow).
// eslint-disable-next-line i18next/no-literal-string -- default engine option ids
let engineOptions = { contextSize: 8192, gpuLayers: -1, flashAttention: true, parallelRequests: 2, unifiedKvCache: true, kCacheType: 'f16', vCacheType: 'f16', kvCacheInRam: false, gpuDevice: ENGINE_DEVICE_AUTO, engineBackend: 'auto', contextOverflow: DEFAULT_OVERFLOW_POLICY };

// Every GPU llama-server can see, for the device picker. `--list-devices` initializes every backend, so it is
// read once and cached; each engine start reads its own copy and refreshes this one through its status.
// Keyed by binary: the bundled Vulkan build and the CUDA build list different devices.
const deviceEnumerations = new Map();
// One read at a time per binary: a desktop boot can ask twice at once (a model starting while the picker fills).
const devicesInFlight = new Map();

const deviceNames = (enumeration) => enumeration.devices.map((d) => d.name);

async function enumerationOf(bin) {
  const cached = deviceEnumerations.get(bin);
  if (cached) return cached;
  if (!devicesInFlight.has(bin)) {
    devicesInFlight.set(bin, readServerDevices({ bin }).then(({ ok, devices }) => deviceListing(devices, ok)).finally(() => devicesInFlight.delete(bin)));
  }
  const enumeration = await devicesInFlight.get(bin);
  // A failed listing and an empty CUDA listing are asked again next time: a reinstall at the same path can list devices.
  if (enumeration.listed && (enumeration.devices.length || bin === llamaServerBinary())) deviceEnumerations.set(bin, enumeration);
  return enumeration;
}

/** nvidia-smi's GPUs for Auto's pick; none without nvidia-smi, where the name patterns decide alone. */
async function nvidiaGpus() {
  try { return (await collectVram()).gpus; } catch { return []; }
}

const chooseBackend = createBackendChoice({
  platform: process.platform,
  install: cuda,
  readCards: nvidiaCards,
  vulkanDeviceNames: async () => deviceNames(await enumerationOf(llamaServerBinary())),
});
/** The backend the next start runs for `options`, the engine options by default. */
const backendChoice = (options = engineOptions) => chooseBackend(options);

/** The engine's load options for a model: the renderer's settings, the GPUs Auto picks among, and the CUDA build when the backend choice says CUDA. */
async function startOptions(modelPath) {
  const { cudaBinary } = await backendChoice();
  return { modelPath, ...engineOptions, nvidiaGpus: await nvidiaGpus(), cudaBinary };
}

// Starts that keep the CUDA failure record. Off Windows a start never runs CUDA, so it never falls back.
let cudaStarts = null;
const engineStarts = () => (cudaStarts ??= createCudaStarts({
  engine: llmEngine,
  install: cuda(),
  startOptions,
  nextBackend: async () => (await backendChoice()).backend,
  readCards: nvidiaCards,
}));
const startEngine = (modelPath) => engineStarts().start(modelPath);

// Keep the (multi-GB) models beside the app so a portable build stays self-contained — burying them in
// AppData orphans them for a portable exe with no uninstaller. Portable Windows builds run from a temp
// dir but expose PORTABLE_EXECUTABLE_DIR (the exe's real folder); AppImage exposes APPIMAGE; dev uses the
// project dir; an installed mac/other build falls back to the conventional userData path.
function appBaseDir() {
  if (process.env.FORMAMORPH_ROOT) return process.env.FORMAMORPH_ROOT; // Windows launcher root (app runs from <root>/app)
  if (process.env.PORTABLE_EXECUTABLE_DIR) return process.env.PORTABLE_EXECUTABLE_DIR;
  if (process.env.APPIMAGE) return path.dirname(process.env.APPIMAGE);
  if (!app.isPackaged) return app.getAppPath();
  return app.getPath('userData');
}
// The built-in default. Kept as the fallback rather than baked into the saved settings so a portable
// install that never changes it still resolves relative to wherever the folder was copied to.
const defaultModelsDir = () => path.join(appBaseDir(), 'models');

// Where downloads land and where we're allowed to delete: the user's chosen folder, or the default.
const modelsDir = () => modelLocations.downloadDir || defaultModelsDir();

// Model folders. downloadDir null = the built-in default. externalDir is an optional extra folder to look
// in (a user's existing LM Studio / Ollama library), read-only. Lives in userData — which portable builds
// redirect beside the exe — and is read in main because main is where the load path gets confined.
const locationsFile = () => path.join(app.getPath('userData'), 'model-locations.json');
let modelLocations = { downloadDir: null, externalDir: null, searchSubfolders: true };
try {
  const saved = JSON.parse(fs.readFileSync(locationsFile(), 'utf8'));
  modelLocations = {
    downloadDir: typeof saved.downloadDir === 'string' && saved.downloadDir ? saved.downloadDir : null,
    externalDir: typeof saved.externalDir === 'string' && saved.externalDir ? saved.externalDir : null,
    searchSubfolders: saved.searchSubfolders !== false,
  };
} catch { /* no saved locations yet */ }

// Ensure the download folder exists so the picker/downloader have somewhere to land files.
try { fs.mkdirSync(modelsDir(), { recursive: true }); } catch { /* ignore */ }

const scanOptions = () => ({ rootDir: modelsDir(), externalDir: modelLocations.externalDir, searchSubfolders: modelLocations.searchSubfolders });

/** Persist the current folder settings; a failed write only costs the setting on next launch. */
function saveLocations() {
  try {
    fs.mkdirSync(path.dirname(locationsFile()), { recursive: true });
    fs.writeFileSync(locationsFile(), JSON.stringify(modelLocations, null, 2));
  } catch { /* ignore */ }
}

/** The full folder picture the renderer renders, including whether each folder is reachable right now. */
const locationsPayload = () => ({
  rootDir: modelsDir(),
  defaultDir: defaultModelsDir(),
  isDefaultDir: !modelLocations.downloadDir,
  downloadDirMissing: !fs.existsSync(modelsDir()),
  freeBytes: modelMove.freeSpace(modelsDir()),
  externalDir: modelLocations.externalDir,
  searchSubfolders: modelLocations.searchSubfolders,
  externalMissing: !!modelLocations.externalDir && !fs.existsSync(modelLocations.externalDir),
  lmStudioDir: detectLmStudioDir(),
});

// Where LM Studio keeps its library, newest layout first. Probed (not assumed) so the quick-pick button
// only appears when there's really something to point at.
function detectLmStudioDir() {
  const home = os.homedir();
  const candidates = [
    path.join(home, '.lmstudio', 'models'),
    path.join(home, '.cache', 'lm-studio', 'models'),
  ];
  return candidates.find((dir) => { try { return fs.statSync(dir).isDirectory(); } catch { return false; } }) ?? null;
}

// Push every engine status change to the renderer (it also polls once on mount via 'llm-status').
llmEngine.onStatus((state) => {
  // A start read the device list afresh; keep the picker's copy of that backend in step, so a card added or removed shows.
  if (Array.isArray(state.gpuDeviceOptions)) {
    for (const [bin, enumeration] of deviceEnumerations) {
      if (enumeration.gpuBackend !== state.gpuBackend) continue;
      // A card new to this copy has no total yet, which the VRAM class reads as unknown.
      const devices = state.gpuDeviceOptions.map((name) => enumeration.devices.find((d) => d.name === name) ?? { name, totalMB: null });
      deviceEnumerations.set(bin, { ...enumeration, devices, listed: true });
    }
  }
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('llm-status', state);
});

protocol.registerSchemesAsPrivileged([
  // eslint-disable-next-line i18next/no-literal-string -- a protocol scheme
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

/** Recover a window whose renderer died (a crash or out of memory) or hung. A dead renderer leaves a blank
 *  window, so say what happened and reload; a hung one gets the choice to wait. */
function watchRenderer(win) {
  const contents = win.webContents;
  let hangPrompt = null;
  let killedByUser = false; // the hang prompt's Reload ends the renderer on purpose; skip the crash prompt
  let crashPrompted = false;

  contents.on('render-process-gone', async (_event, details) => {
    if (details.reason === 'clean-exit' || win.isDestroyed()) return;
    if (killedByUser) {
      killedByUser = false;
      contents.reload();
      return;
    }
    if (crashPrompted) return;
    crashPrompted = true;
    hangPrompt?.abort();
    await dialog.showMessageBox(win, {
      type: 'error',
      title: shellT(($) => $.shell.crashPrompt.title),
      message: details.reason === 'oom' ? shellT(($) => $.shell.crashPrompt.outOfMemory) : shellT(($) => $.shell.crashPrompt.stopped),
      detail: shellT(($) => $.shell.crashPrompt.detail),
      buttons: [shellT(($) => $.shell.crashPrompt.reload)],
    });
    crashPrompted = false;
    if (!win.isDestroyed()) contents.reload();
  });

  contents.on('unresponsive', async () => {
    if (hangPrompt || win.isDestroyed()) return;
    hangPrompt = new AbortController();
    const prompt = hangPrompt;
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      title: shellT(($) => $.shell.hangPrompt.title),
      message: shellT(($) => $.shell.hangPrompt.message),
      detail: shellT(($) => $.shell.hangPrompt.detail),
      buttons: [shellT(($) => $.shell.hangPrompt.wait), shellT(($) => $.shell.hangPrompt.reload)],
      defaultId: 0,
      cancelId: 0,
      signal: prompt.signal,
    });
    if (hangPrompt === prompt) hangPrompt = null;
    if (prompt.signal.aborted || response !== 1 || win.isDestroyed()) return;
    // A hung page can't reload itself: end its process, and the death handler reloads. The flag skips the
    // crash prompt for that death; the timer clears it if no death event comes.
    killedByUser = true;
    setTimeout(() => { killedByUser = false; }, 30000);
    contents.forcefullyCrashRenderer();
  });

  // The page recovered by itself: drop the prompt.
  contents.on('responsive', () => hangPrompt?.abort());
}

function createWindow() {
  const { webPreferences: chromePreferences, ...chrome } = windowChromeOptions(process.platform);
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    ...chrome,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      ...chromePreferences,
      additionalArguments: [...(chromePreferences?.additionalArguments ?? []), regionLocaleArg(app.getSystemLocale())],
    },
  });
  mainWindow = win;
  watchFullScreen(win, process.platform);
  const taskbar = taskbarDetails({ platform: process.platform, env: process.env, appId: APP_ID, execPath: process.execPath });
  if (taskbar) win.setAppDetails(taskbar);

  // External links (footer socials, the update dialog's "Full changelog") open in the system browser, not a
  // new in-app window — deny the popup and hand http(s) URLs to the OS.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    // eslint-disable-next-line i18next/no-literal-string -- a window-open action
    return { action: 'deny' };
  });

  // Spellcheck suggestions and clipboard actions. See contextMenu.cjs.
  win.webContents.on('context-menu', (_event, params) => {
    const template = contextMenuTemplate(params, {
      replaceMisspelling: (word) => win.webContents.replaceMisspelling(word),
      addToDictionary: (word) => win.webContents.session.addWordToSpellCheckerDictionary(word),
    });
    if (template.length) Menu.buildFromTemplate(template).popup({ window: win });
  });

  // Keep the window on its own origin. An in-window navigation away from app://local (or the dev server) —
  // e.g. a redirect from rendered/imported content — would run with the full preload bridge (net-fetch to
  // localhost, llm control) attached. Block it; http(s) targets still open in the system browser.
  win.webContents.on('will-navigate', (event, url) => {
    const dev = process.env.VITE_DEV_SERVER_URL;
    const allowed = dev ? url.startsWith(dev) : url.startsWith('app://local');
    if (!allowed) {
      event.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });

  watchRenderer(win);
  win.on('closed', () => { void closeMergeReader(); });

  // Closing the window with unsaved world edits: the page cancels the unload, so ask. See leavePrompt.cjs.
  win.webContents.on('will-prevent-unload', confirmLeave(win, dialog, shellText));

  // Dev: load the Vite dev server when its URL is provided; otherwise the packaged build.
  const devURL = process.env.VITE_DEV_SERVER_URL;
  if (devURL) win.loadURL(devURL);
  else win.loadURL('app://local/index.html');

  // Post-update health signal: when the Windows launcher relaunches us with --just-updated, drop a
  // launch-ok marker once the UI actually loads so the launcher knows the swapped /app booted (and won't
  // roll back). Harmless no-op on every other launch/platform.
  if (process.argv.includes('--just-updated')) {
    win.webContents.once('did-finish-load', () => {
      try {
        const dir = path.join(app.getPath('userData'), 'updates');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'launch-ok'), String(Date.now()));
      } catch { /* ignore */ }
    });
  }
}

listenForUiLanguage(ipcMain, shellText);
ipcMain.handle('window-symbol-color', (event, color) => {
  setWindowSymbolColor(BrowserWindow.fromWebContents(event.sender), color, process.platform);
});
// Sync, so a reload in full screen lays out without the room for the window buttons from its first frame.
ipcMain.on('window-is-full-screen', (event) => {
  event.returnValue = isFullScreen(BrowserWindow.fromWebContents(event.sender), process.platform);
});
ipcMain.handle('window-leave-full-screen', (event) => {
  leaveFullScreen(BrowserWindow.fromWebContents(event.sender), process.platform);
});

// Desktop-only network bridge: renderer → main HTTP fetch that isn't bound by browser CORS. Used by
// cloud image providers (OpenAI-style) whose APIs can't be reached directly from the web build.
ipcMain.handle('net-fetch', async (_event, { url, method = 'GET', headers = {}, body }) => {
  // Scheme allow-list: this bridge exists only for HTTP APIs. net.fetch would happily serve file:
  // (an arbitrary local-file read for anything that can script the renderer), so reject non-HTTP.
  const scheme = new URL(url).protocol;
  if (scheme !== 'http:' && scheme !== 'https:') {
    throw new Error(`net-fetch: unsupported URL scheme '${scheme}'`);
  }
  const res = await net.fetch(url, { method, headers, body });
  return { ok: res.ok, status: res.status, body: await res.text() };
});

// The ComfyUI server the Origin strip applies to, pushed by the renderer on every image-settings change.
let comfyOrigin = null;
ipcMain.handle('comfy-endpoint', (event, url) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return;
  comfyOrigin = typeof url === 'string' ? httpOrigin(url) : null;
});

// Desktop-native VRAM readout: run nvidia-smi in the main process so the Hardware tab works without a
// separate helper. Mirrors the standalone helper's "no GPU" payload when nvidia-smi is missing/errors.
ipcMain.handle('vram-stats', async () => {
  try {
    // selfPid lets the renderer pick our own row out of the per-process list, to attribute Formamorph's VRAM
    // share on the widget. Our VRAM is the llama-server model instance's; with no model there's nothing of ours.
    return { ...(await collectVram()), selfPid: llmEngine.getState().serverPid };
  } catch {
    return { error: 'nvidia-smi-not-found', gpus: [], processes: [], selfPid: llmEngine.getState().serverPid };
  }
});

// CUDA support verdict from its own nvidia-smi query, so the VRAM readout above is never affected by it.
ipcMain.handle('cuda-support', () => cudaSupport());

// The optional CUDA build, one folder per pinned tag under userData/engines. Windows only (spec Q2).
let cudaInstall = null;
// eslint-disable-next-line no-restricted-syntax -- engine status ids
const ENGINE_RUNS = new Set(['loading', 'ready']);
// Old tags' folders are deleted once the engine stops (Q16).
llmEngine.onStatus((state) => { if (!ENGINE_RUNS.has(state.status)) cudaInstall?.prune(); });
function cuda() {
  cudaInstall ??= createCudaInstall({
    enginesDir: path.join(app.getPath('userData'), 'engines'),
    pin: readEnginePin(),
    downloader: modelDownload.createDownloader({
      allowedHosts: ['github.com'],
      busyMessage: () => shellT(($) => $.shell.downloads.cudaBusy),
      hostMessage: () => shellT(($) => $.shell.downloads.cudaHost),
    }),
    // The row follows the VRAM query's NVIDIA list; the support verdict comes from the facts query.
    probe: async () => {
      const nvidia = process.platform === 'win32' && (await nvidiaGpus()).length > 0;
      if (!nvidia) return { nvidia, support: { supported: false, reason: 'no-nvidia-card' }, drivers: null };
      const cards = await nvidiaCards();
      return { nvidia, support: evaluateCudaSupport(cards), drivers: driverVersions(cards) };
    },
    stopEngine: () => llmEngine.stop(),
    engineRunning: () => ENGINE_RUNS.has(llmEngine.getState().status),
    freeSpace: modelMove.freeSpace,
    onStatus: (s) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('cuda-status', s); },
  });
  return cudaInstall;
}
ipcMain.handle('cuda-status', () => cuda().status({ refresh: true }));
ipcMain.handle('cuda-install', () => cuda().install());
ipcMain.handle('cuda-cancel', () => { cuda().cancel(); return true; });
ipcMain.handle('cuda-remove', () => cuda().remove());
// The row's Retry: forget the CUDA failure, and restart a model running on Vulkan when the next start is CUDA.
ipcMain.handle('cuda-retry', () => engineStarts().retry());

// Desktop-only local LLM: load a GGUF and serve an OpenAI-compatible endpoint on localhost. The renderer
// then points its normal OpenAI endpoint at it. Handlers return the engine's serializable state. Loading
// is filename-only and confined to the models folder — no arbitrary-path start is exposed over IPC.
// Load an installed model by ref (a bare filename in the models folder, or 'ext:<relative path>' in the
// user's external folder), using the current options. resolveModelRef confines the result to that folder.
ipcMain.handle('llm-load', async (_event, ref) => {
  const modelPath = resolveModelRef(ref, scanOptions());
  if (!modelPath) throw new Error(shellT(($) => $.shell.modelFolders.modelNotFound));
  await llmEngine.stop();
  return startEngine(modelPath);
});
ipcMain.handle('llm-stop', () => llmEngine.stop());
ipcMain.handle('llm-status', () => llmEngine.getState());
ipcMain.handle('llm-models-dir', () => modelsDir());

// Update engine load options (context size / GPU layers / GPU device). Reloads the current model if one is
// loaded and the options actually changed, so the new context/VRAM budget takes effect.
ipcMain.handle('llm-set-options', async (_event, opts) => {
  const next = {
    contextSize: opts.contextSize,
    gpuLayers: opts.gpuLayers,
    flashAttention: opts.flashAttention === true,
    parallelRequests: typeof opts.parallelRequests === 'number' ? opts.parallelRequests : engineOptions.parallelRequests,
    unifiedKvCache: typeof opts.unifiedKvCache === 'boolean' ? opts.unifiedKvCache : engineOptions.unifiedKvCache,
    kCacheType: llamaServer.cacheType(opts.kCacheType ?? engineOptions.kCacheType),
    vCacheType: llamaServer.cacheType(opts.vCacheType ?? engineOptions.vCacheType),
    kvCacheInRam: typeof opts.kvCacheInRam === 'boolean' ? opts.kvCacheInRam : engineOptions.kvCacheInRam,
    gpuDevice: typeof opts.gpuDevice === 'string' ? opts.gpuDevice : engineOptions.gpuDevice,
    engineBackend: engineBackend(opts.engineBackend ?? engineOptions.engineBackend),
    contextOverflow: engineOptions.contextOverflow,
  };
  // A quantized V cache needs Flash Attention; without it the stored V type is not usable.
  next.vCacheType = llamaServer.effectiveVCacheType(next.vCacheType, next.flashAttention);
  const changed = next.contextSize !== engineOptions.contextSize
    || next.gpuLayers !== engineOptions.gpuLayers
    || next.flashAttention !== engineOptions.flashAttention
    || next.parallelRequests !== engineOptions.parallelRequests
    || next.unifiedKvCache !== engineOptions.unifiedKvCache
    || next.kCacheType !== engineOptions.kCacheType
    || next.vCacheType !== engineOptions.vCacheType
    || next.kvCacheInRam !== engineOptions.kvCacheInRam
    || next.gpuDevice !== engineOptions.gpuDevice
    || next.engineBackend !== engineOptions.engineBackend;
  engineOptions = next;
  const loaded = llmEngine.getState().modelPath;
  if (changed && loaded) {
    await llmEngine.stop();
    return startEngine(loaded);
  }
  return llmEngine.getState();
});

// Context Overflow for the next chat request: kept for later starts and pushed to a running engine.
ipcMain.handle('llm-set-context-overflow', async (_event, policy) => {
  engineOptions = { ...engineOptions, contextOverflow: overflowPolicy(policy) };
  await llmEngine.setContextOverflow(engineOptions.contextOverflow);
  return engineOptions.contextOverflow;
});

// The next start with the current options: the panel's Restart on CUDA, once CUDA landed under a Vulkan run.
ipcMain.handle('llm-restart', async () => {
  const { status, modelPath: loaded } = llmEngine.getState();
  if (status !== 'ready' || !loaded) return llmEngine.getState();
  await llmEngine.stop();
  return startEngine(loaded);
});

/** The backend choice for `options` and the cached listing of the build that start would run. */
async function startEnumeration(options) {
  const { cudaBinary, ...picked } = await backendChoice(options);
  let choice = picked;
  let enumeration = cudaBinary ? await enumerationOf(cudaBinary) : null;
  // A CUDA build that lists no devices starts on Vulkan, so the picker lists Vulkan's.
  if (!enumeration?.devices.length) {
    if (cudaBinary) choice = { backend: 'vulkan', reason: 'no-cuda-devices' };
    enumeration = await enumerationOf(llamaServerBinary());
  }
  return { choice, enumeration };
}

// The shell's own copy of the options holds defaults until the engine is wanted, so the ask takes the saved ones.
const vramClassAsk = createVramClassAsk({ engineOptions: () => engineOptions, startEnumeration, nvidiaGpus });
ipcMain.handle('llm-vram-class', (_event, saved) => vramClassAsk(saved));

// Every GPU the engine could be pinned to, for the device picker: { backend, devices, autoPick, choice }. The
// devices are those of the backend the next start runs with `pending` (the panel's unsaved Backend and device
// settings), and `choice` is that backend with its reason. An empty list with a 'cpu' backend is a machine
// with no GPU, which the picker says rather than offering nothing. autoPick is the card Auto would use right
// now, so the dropdown can show it next to the word.
ipcMain.handle('llm-list-devices', async (_event, pending) => {
  const options = withDeviceSettings(engineOptions, pending);
  const { choice, enumeration } = await startEnumeration(options);
  let autoPick = null;
  const names = deviceNames(enumeration);
  if (names.length) {
    const pick = selectEngineDevice({ deviceNames: names, nvidiaGpus: await nvidiaGpus() });
    if (pick.index != null) autoPick = names[pick.index] ?? null;
  }
  return { backend: enumeration.gpuBackend, devices: names, autoPick, choice };
});

// Installed GGUF filenames across every searched folder (used where only names matter).
ipcMain.handle('llm-list-models', () => scanModels(scanOptions()).map((m) => m.fileName));

// Installed GGUFs with sizes and provenance, as [{ id, fileName, subpath, size, path, source }] — any GGUF
// in the models folder or the user's external folder, not just ones from our downloader.
ipcMain.handle('llm-list-installed', () => scanModels(scanOptions()));

// The searched folders: where downloads land (ours — deletable) and the user's optional extra library
// (read-only). lmStudioDir is a suggestion for the quick-pick button, null when LM Studio isn't installed.
ipcMain.handle('llm-get-locations', () => locationsPayload());

// Set the download folder and/or the external search folder, and persist the choice. A folder that doesn't
// exist is rejected here; one that disappears later is kept (an unmounted drive shouldn't wipe the setting).
// Only the keys present in `opts` change, so the UI can set one without restating the other.
ipcMain.handle('llm-set-locations', (_event, opts) => {
  /** `notFolder` is the error sentence for a value that is no folder. */
  const asFolder = (value, notFolder) => {
    if (!value) return null;
    const dir = String(value);
    let ok = false;
    try { ok = fs.statSync(dir).isDirectory(); } catch { /* not a folder */ }
    if (!ok) throw new Error(notFolder(dir));
    return dir;
  };

  const next = { ...modelLocations };
  if ('downloadDir' in opts) {
    next.downloadDir = asFolder(opts.downloadDir, (dir) => shellT(($) => $.shell.modelFolders.downloadFolderNotFolder, { dir }));
    // A download folder we can't write to would fail later, at the least recoverable moment.
    if (next.downloadDir) {
      try { fs.accessSync(next.downloadDir, fs.constants.W_OK); } catch {
        throw new Error(shellT(($) => $.shell.modelFolders.cannotWrite, { dir: next.downloadDir }));
      }
    }
  }
  if ('externalDir' in opts) next.externalDir = asFolder(opts.externalDir, (dir) => shellT(($) => $.shell.modelFolders.searchFolderNotFolder, { dir }));
  if ('searchSubfolders' in opts) next.searchSubfolders = opts.searchSubfolders !== false;

  modelLocations = next;
  saveLocations();
  try { fs.mkdirSync(modelsDir(), { recursive: true }); } catch { /* ignore */ }
  return locationsPayload();
});

// Native folder picker; resolves null when the user cancels. `title` distinguishes the two pickers.
ipcMain.handle('llm-pick-folder', async (_event, title) => {
  const opts = { properties: ['openDirectory', 'createDirectory'], title: title || shellT(($) => $.shell.modelFolders.chooseFolder) };
  const res = mainWindow && !mainWindow.isDestroyed()
    ? await dialog.showOpenDialog(mainWindow, opts)
    : await dialog.showOpenDialog(opts);
  return res.canceled ? null : (res.filePaths[0] ?? null);
});

// What a move would carry: models plus resumable partials, so the prompt can state a count and a size.
ipcMain.handle('llm-count-movable', (_event, dir) => modelMove.countMovable(dir));

// Move downloaded models between folders after the download folder changes. The loaded model is unloaded
// first (to release its file lock) and reloaded afterwards from wherever it ended up, so a move that fails
// for that one file doesn't leave the engine stopped.
ipcMain.handle('llm-move-models', async (_event, { from, to }) => {
  const loadedBefore = llmEngine.getState().modelPath;
  const wasInSource = loadedBefore && path.dirname(path.resolve(loadedBefore)) === path.resolve(from);
  if (wasInSource) await llmEngine.stop();

  const result = await modelMove.moveModels({ from, to }, (p) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('llm-move-progress', p);
  });

  if (wasInSource) {
    const name = path.basename(loadedBefore);
    // Reload from the new folder if it made the trip, otherwise from where it stayed.
    const back = result.moved.includes(name) ? path.join(to, name) : loadedBefore;
    if (fs.existsSync(back)) await startEngine(back);
  }
  return result;
});

ipcMain.handle('llm-move-cancel', () => { modelMove.cancel(); return true; });

// Free bytes on the volume holding a folder, for the "won't fit" warning. null when it can't be read.
ipcMain.handle('llm-free-space', (_event, dir) => modelMove.freeSpace(dir || modelsDir()));

// Download a catalog model from Hugging Face, then load it unless the renderer opts out or nothing uses the
// engine by then. Progress streams to the renderer. autoLoad defaults to true so an older renderer keeps the
// load-on-finish behavior.
// `projector` ({ url, sizeBytes }) is a vision entry's projector, fetched in the same job.
const downloadLoad = createDownloadLoad();
ipcMain.handle('llm-engine-wanted', (_event, wanted) => { downloadLoad.setEngineWanted(wanted); });
ipcMain.handle('llm-download-loads', (_event, fileName, loads) => { downloadLoad.setLoads(fileName, loads === true); });
ipcMain.handle('llm-download', async (_event, { url, fileName, projector = null, autoLoad = true }) => {
  // Refuse rather than silently redirecting to the default folder: a model landing somewhere the user
  // didn't choose can quietly fill the drive they moved downloads off in the first place.
  const dest = modelsDir();
  if (!fs.existsSync(dest)) {
    throw new Error(shellT(($) => $.shell.modelFolders.downloadFolderMissing, { dir: dest }));
  }
  const finalPath = await downloadLoad.run(
    { fileName, autoLoad: autoLoad !== false },
    () => modelDownload.downloadModel({ url, fileName, projector, destDir: dest }, (p) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('llm-download-progress', p);
    }),
    async (modelPath) => {
      await llmEngine.stop();
      await startEngine(modelPath);
    },
  );
  return { path: finalPath };
});
ipcMain.handle('llm-download-cancel', () => { modelDownload.cancel(); return true; });

// Partial (.part) downloads waiting to be resumed, as [{ fileName, received }].
ipcMain.handle('llm-list-partials', () => modelDownload.listPartials(modelsDir()));
// Throw away a partial download.
ipcMain.handle('llm-discard-partial', (_event, fileName) => modelDownload.discardPartial(modelsDir(), fileName));

// Delete an installed model (stopping the engine first if it's the loaded one, to release the file lock).
// Also clears any leftover .part for that model, and its `mmproj-<file name>` projector.
// Deleting is root-only: models found in the user's external folder belong to whatever app put them there.
ipcMain.handle('llm-delete-model', async (_event, fileName) => {
  if (!isRootRef(fileName)) return false;
  const target = path.join(modelsDir(), path.basename(fileName));
  if (llmEngine.getState().modelPath === target) await llmEngine.stop();
  const projector = projectorFileName(fileName);
  modelDownload.discardPartial(modelsDir(), fileName);
  modelDownload.discardPartial(modelsDir(), projector);
  try { fs.unlinkSync(path.join(modelsDir(), projector)); } catch { /* the model has none */ }
  try { fs.unlinkSync(target); return true; } catch { return false; }
});

// Auto backups, outside the profile that a wipe takes.
registerBackupFiles(ipcMain, createBackupFiles({
  // eslint-disable-next-line i18next/no-literal-string -- an Electron path name
  documentsDir: () => app.getPath('documents'),
  userDataDir: () => app.getPath('userData'),
  fsApi: fs.promises,
}));

// Profile merge: the renderer reads the AppData profile's records through these and writes them itself.
let mergeReader = null;
const openMergeReader = () => {
  mergeReader ??= openSource({ electron: { session, BrowserWindow }, dir: mergeOffer.dir })
    .catch((err) => { mergeReader = null; throw err; });
  return mergeReader;
};
// The hidden window would keep the app running once the main window closes.
function closeMergeReader() {
  const pending = mergeReader;
  mergeReader = null;
  return pending ? pending.then((reader) => reader.close(), () => {}) : Promise.resolve();
}
// Not Now, or a merge that stopped, holds the offer until the next start.
let mergeLater = false;
ipcMain.handle('merge-offer', () => (mergeOffer && !mergeLater ? { merged: mergeOffer.merged } : null));
ipcMain.handle('merge-summaries', async (_event, categories) => {
  if (!mergeOffer || !Array.isArray(categories)) return {};
  const stores = categories.filter((key) => Object.hasOwn(SOURCE_STORES, key)).map((key) => ({ key, ...SOURCE_STORES[key] }));
  return (await openMergeReader()).summaries(stores);
});
ipcMain.handle('merge-record', async (_event, { category, id }) => {
  if (!mergeOffer || !Object.hasOwn(SOURCE_STORES, category) || typeof id !== 'string') return null;
  return (await openMergeReader()).record({ ...SOURCE_STORES[category], id });
});
ipcMain.handle('merge-settings', async () => (mergeOffer ? (await openMergeReader()).settings() : {}));
ipcMain.handle('merge-model-folder', () => (
  mergeOffer ? { source: readFields(mergeOffer.dir, fs), target: readFields(app.getPath('userData'), fs) } : { source: {}, target: {} }
));
ipcMain.handle('merge-model-folder-fill', (_event, field) => {
  if (!mergeOffer) throw new Error(shellT(($) => $.shell.profileMerge.otherCopyClosed));
  const merged = fillField({ sourceDir: mergeOffer.dir, targetDir: app.getPath('userData'), field, fsApi: fs });
  modelLocations = { ...modelLocations, ...merged };
  try { fs.mkdirSync(modelsDir(), { recursive: true }); } catch { /* the picker reports a missing folder */ }
});
// Local models: the files each side holds, and a one-file move into the folder's models directory.
ipcMain.handle('merge-models', () => {
  if (!mergeOffer) return { source: [], target: [] };
  // Planned before the model-folder fill runs, so the destination is the one the fill will leave.
  const targetModelsDir = plannedModelsDir({
    chosen: modelLocations.downloadDir, sourceDir: mergeOffer.dir, defaultDir: defaultModelsDir(), fsApi: fs,
  });
  return modelSides({ sourceDir: mergeOffer.dir, targetModelsDir, fsApi: fs });
});
ipcMain.handle('merge-model-move', async (event, name) => {
  if (!mergeOffer || typeof name !== 'string') throw new Error(shellT(($) => $.shell.profileMerge.otherCopyClosed));
  const from = sourceModelsDir(mergeOffer.dir, fs);
  if (samePath(from, modelsDir())) return;
  await modelMove.moveFile({ from, to: modelsDir(), name }, (bytes) => {
    if (!event.sender.isDestroyed()) event.sender.send('merge-model-progress', bytes);
  });
});
// The app reads settings once at load; relaunching keeps FORMAMORPH_ROOT, so it stays a launcher start.
ipcMain.handle('merge-restart', () => {
  app.relaunch();
  app.exit(0);
});
ipcMain.handle('merge-later', () => {
  mergeLater = true;
  return closeMergeReader();
});
ipcMain.handle('merge-mark', async (_event, { state, categories }) => {
  if (!mergeOffer) return false;
  writeMarker(mergeOffer.dir, state, fs, Array.isArray(categories) ? categories : []);
  mergeOffer = null;
  await closeMergeReader();
  return true;
});

// Desktop auto-updater IPC (per-platform download/apply; detection is renderer-side). getWindow returns the
// live window so progress events reach the current renderer.
updater.init({ getWindow: () => mainWindow });

app.whenReady().then(() => {
  // Desktop CORS shim: the renderer lives at app://local, so its fetches to an external endpoint (a user's
  // custom LLM server, the community server, Hugging Face) are browser-CORS-gated. Servers that send no CORS
  // headers (e.g. LM Studio with CORS off) fail the preflight, which shows in-app as "Failed to process AI
  // request". A native app has no reason to be CORS-bound, so rewrite external responses to carry permissive
  // CORS headers and force an ok status onto the OPTIONS preflight — keeps streaming + webSecurity. See corsShim.cjs.
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback(corsResponse(details));
  });
  // ComfyUI's Origin check refuses our window. See originStrip.cjs.
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const own = !!mainWindow && !mainWindow.isDestroyed() && details.webContentsId === mainWindow.webContents.id;
    callback({ requestHeaders: stripOrigin(details.url, details.requestHeaders, comfyOrigin, own) });
  });

  // Map app://local/<path> → dist/<path>, defaulting to index.html. Files are kept inside DIST.
  // eslint-disable-next-line i18next/no-literal-string -- a protocol scheme
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
    const filePath = path.join(DIST, rel);
    // Containment must be a path check, not a string prefix: `startsWith(DIST)` also passes a sibling like
    // `<DIST>-evil`. `path.relative` yields a `..`-leading (or absolute) path when filePath escapes DIST.
    const relToDist = path.relative(DIST, filePath);
    // eslint-disable-next-line i18next/no-literal-string -- the body of a 404 for a file outside the app
    if (relToDist.startsWith('..') || path.isAbsolute(relToDist)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(filePath).toString());
  });

  createWindow();
  // A pin bump replaces an installed CUDA build in the background; old folders go first.
  if (process.platform === 'win32') void Promise.resolve().then(() => cuda().startup()).catch(() => { /* the row shows the status */ });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Opt-in responsiveness meter (`npm run desktop:perf`). A no-op without the flag, and its renderer half is
// injected rather than bundled, so nothing reaches a normal build.
const stopPerfMeter = perfMeter.start({
  getWindow: () => mainWindow,
  getEnginePid: () => llmEngine.enginePid(),
});

// Free the model + close the local server before the process exits. Kill rather than await a stop: quit
// won't wait for the round trip, and ending the engine child is what releases the model either way.
app.on('will-quit', () => { stopPerfMeter(); llmEngine.dispose(); });
