import { contextBridge, ipcRenderer } from 'electron';

export interface RoleGraphDesktopAPI {
  isElectron: true;
  platform: string;
  vault: {
    load: () => Promise<{ providers: Record<string, string>; nodes: Record<string, string> }>;
    save: (data: {
      providers: Record<string, string>;
      nodes: Record<string, string>;
    }) => Promise<{ ok: boolean; error?: string }>;
  };
  store: {
    read: (storeName: string) => Promise<unknown>;
    write: (storeName: string, payload: unknown) => Promise<{ ok: boolean }>;
  };
  workspace: {
    pickFolder: () => Promise<string | null>;
    ensureRunWorkspace: (runId: string) => Promise<string>;
    readFile: (workspaceRoot: string, relPath: string) => Promise<string | null>;
    writeFile: (
      workspaceRoot: string,
      relPath: string,
      content: string
    ) => Promise<{ ok: boolean }>;
    listFiles: (workspaceRoot: string) => Promise<string[]>;
    exec: (
      workspaceRoot: string,
      command: string,
      timeoutMs: number,
      options?: { allowNetwork?: boolean; preferDocker?: boolean }
    ) => Promise<{ exitCode: number; output: string }>;
    sandboxStatus: () => Promise<{ platform: string; sandboxed: boolean; hasDocker?: boolean; mode: string }>;
    gitInitRunBranch: (
      workspaceRoot: string,
      runId: string
    ) => Promise<{ ok: boolean; branch: string | null; message: string }>;
    gitCommitNode: (
      workspaceRoot: string,
      nodeName: string,
      summary: string
    ) => Promise<{ ok: boolean; message: string }>;
    gitDiff: (workspaceRoot: string) => Promise<{ ok: boolean; diff: string }>;
    killAll: () => Promise<void>;
    onTerminalChunk: (cb: (chunk: string) => void) => () => void;
  };
  notify: (title: string, body: string) => Promise<void>;
}

const api: RoleGraphDesktopAPI = {
  isElectron: true,
  platform: process.platform,
  vault: {
    load: () => ipcRenderer.invoke('rolegraph:vault-load'),
    save: (data) => ipcRenderer.invoke('rolegraph:vault-save', data),
  },
  store: {
    read: (storeName) => ipcRenderer.invoke('rolegraph:store-read', storeName),
    write: (storeName, payload) => ipcRenderer.invoke('rolegraph:store-write', storeName, payload),
  },
  workspace: {
    pickFolder: () => ipcRenderer.invoke('rolegraph:pick-folder'),
    ensureRunWorkspace: (runId) => ipcRenderer.invoke('rolegraph:ensure-run-workspace', runId),
    readFile: (root, relPath) => ipcRenderer.invoke('rolegraph:fs-read', root, relPath),
    writeFile: (root, relPath, content) =>
      ipcRenderer.invoke('rolegraph:fs-write', root, relPath, content),
    listFiles: (root) => ipcRenderer.invoke('rolegraph:fs-list', root),
    exec: (root, cmd, timeoutMs, options) =>
      ipcRenderer.invoke('rolegraph:exec', root, cmd, timeoutMs, options),
    sandboxStatus: () => ipcRenderer.invoke('rolegraph:sandbox-status'),
    gitInitRunBranch: (root, runId) =>
      ipcRenderer.invoke('rolegraph:git-init-run-branch', root, runId),
    gitCommitNode: (root, nodeName, summary) =>
      ipcRenderer.invoke('rolegraph:git-commit-node', root, nodeName, summary),
    gitDiff: (root) => ipcRenderer.invoke('rolegraph:git-diff', root),
    killAll: () => ipcRenderer.invoke('rolegraph:exec-kill'),
    onTerminalChunk: (cb) => {
      const handler = (_evt: Electron.IpcRendererEvent, chunk: string) => cb(chunk);
      ipcRenderer.on('rolegraph:terminal-chunk', handler);
      return () => ipcRenderer.removeListener('rolegraph:terminal-chunk', handler);
    },
  },
  notify: (title, body) => ipcRenderer.invoke('rolegraph:notify', title, body),
};

contextBridge.exposeInMainWorld('rolegraphDesktop', api);
