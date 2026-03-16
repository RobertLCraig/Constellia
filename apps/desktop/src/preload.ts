/**
 * Electron preload script.
 *
 * Exposes a minimal, typed API surface to the renderer via contextBridge.
 * The renderer cannot access Node.js APIs directly (contextIsolation=true).
 */

import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("constelliaDesktop", {
  getAppVersion: (): Promise<string> => ipcRenderer.invoke("get-app-version") as Promise<string>,
  platform: process.platform,
  submitServerUrl: (url: string): void => {
    ipcRenderer.send("server-url-submitted", url);
  },
});

// Type declaration for the renderer (not imported at runtime)
declare global {
  interface Window {
    constelliaDesktop: {
      getAppVersion: () => Promise<string>;
      platform: string;
      submitServerUrl: (url: string) => void;
    };
  }
}
