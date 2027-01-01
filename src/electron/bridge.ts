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
      options?: { allowNetwork?: boolean }
    ) => Promise<{ exitCode: number; output: string }>;
    sandboxStatus: () => Promise<{ platform: string; sandboxed: boolean; mode: string }>;
    killAll: () => Promise<void>;
    onTerminalChunk: (cb: (chunk: string) => void) => () => void;
  };
  notify: (title: string, body: string) => Promise<void>;
}

declare global {
  interface Window {
    rolegraphDesktop?: RoleGraphDesktopAPI;
  }
}

export function getDesktopAPI(): RoleGraphDesktopAPI | null {
  if (typeof window !== 'undefined' && window.rolegraphDesktop?.isElectron) {
    return window.rolegraphDesktop;
  }
  return null;
}

export function isElectronApp(): boolean {
  return getDesktopAPI() !== null;
}
