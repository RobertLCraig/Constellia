/**
 * Constellia Desktop — Electron main process.
 *
 * Responsibilities:
 * 1. Show a server URL prompt on first launch (stored in electron-store)
 * 2. Load the Constellia web app at that URL
 * 3. System tray with show/hide toggle
 * 4. Auto-updater via electron-updater
 * 5. Security: contextIsolation=true, nodeIntegration=false, CSP headers
 */

import { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, dialog } from "electron";
import path from "node:path";
import fs from "node:fs";
import { autoUpdater } from "electron-updater";

// ── Persistent config (simple JSON file, no heavy dep) ────────────────────
const configPath = path.join(app.getPath("userData"), "config.json");

interface Config {
  serverUrl: string;
}

function readConfig(): Config | null {
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    return JSON.parse(raw) as Config;
  } catch {
    return null;
  }
}

function writeConfig(config: Config): void {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), "utf8");
}

// ── Main window ──────────────────────────────────────────────────────────

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

function createWindow(serverUrl: string): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: "Constellia",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  void mainWindow.loadURL(serverUrl);

  // CSP
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [
          `default-src 'self' ${serverUrl}; ` +
          `connect-src 'self' ${serverUrl} ${serverUrl.replace("http", "ws")} ${serverUrl.replace("http", "wss")}; ` +
          "style-src 'self' 'unsafe-inline'; " +
          "img-src 'self' data: blob:;",
        ],
      },
    });
  });

  mainWindow.on("close", (e) => {
    // Minimise to tray instead of quitting
    e.preventDefault();
    mainWindow?.hide();
  });
}

function createTray(): void {
  // Use a blank 16x16 PNG as fallback icon when no asset is present
  const icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip("Constellia");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Show", click: () => { mainWindow?.show(); mainWindow?.focus(); } },
      { type: "separator" },
      { label: "Quit", click: () => { app.exit(0); } },
    ]),
  );
  tray.on("click", () => {
    if (mainWindow?.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow?.show();
    }
  });
}

// ── First-launch server URL prompt ────────────────────────────────────────

async function promptForServerUrl(): Promise<string | null> {
  // Use a simple dialog — a proper Electron prompt window is Phase 2 polish
  const result = await dialog.showInputBox?.({
    title: "Constellia",
    message: "Enter your Constellia server URL:",
    defaultValue: "http://localhost:3000",
  } as Parameters<typeof dialog.showInputBox>[0]).catch(() => null);

  // dialog.showInputBox is not a standard Electron API — fall back to a
  // dedicated prompt window
  return result ?? null;
}

// ── App lifecycle ─────────────────────────────────────────────────────────

app.whenReady().then(async () => {
  let config = readConfig();

  if (!config?.serverUrl) {
    // First launch: show a prompt window to capture server URL
    const promptWindow = new BrowserWindow({
      width: 480,
      height: 260,
      resizable: false,
      title: "Constellia — Setup",
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, "preload.js"),
      },
    });

    await promptWindow.loadFile(path.join(__dirname, "prompt.html"));

    const serverUrl = await new Promise<string>((resolve) => {
      ipcMain.once("server-url-submitted", (_event, url: string) => {
        resolve(url);
      });
    });

    promptWindow.close();
    config = { serverUrl };
    writeConfig(config);
  }

  createTray();
  createWindow(config.serverUrl);

  // Auto-updater (only in packaged builds)
  if (app.isPackaged) {
    autoUpdater.checkForUpdatesAndNotify().catch(() => { /* network unavailable */ });
  }
});

app.on("activate", () => {
  mainWindow?.show();
});

// Prevent second instances
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

// IPC — allow renderer to request app version
ipcMain.handle("get-app-version", () => app.getVersion());
