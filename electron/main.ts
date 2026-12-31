import { app, BrowserWindow, dialog, ipcMain, Notification, safeStorage } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

let mainWindow: BrowserWindow | null = null;

function getUserDataFile(name: string): string {
  return path.join(app.getPath('userData'), name);
}

function resolveInsideWorkspace(workspaceRoot: string, relPath: string): string {
  const cleanRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolvedRoot = path.resolve(workspaceRoot);
  const target = path.resolve(resolvedRoot, cleanRel);
  if (target !== resolvedRoot && !target.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Path traversal blocked: ${relPath}`);
  }
  return target;
}

async function listFilesRecursive(rootDir: string, currentDir = rootDir): Promise<string[]> {
  const entries = await fs.readdir(currentDir, { withFileTypes: true }).catch(() => []);
  const results: string[] = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await listFilesRecursive(rootDir, full)));
    } else if (entry.isFile()) {
      results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#09090b',
    title: 'RoleGraph — AI Software Factory',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

// --- OS Keychain (safeStorage) Vault IPC ---

ipcMain.handle('rolegraph:vault-load', async () => {
  try {
    const raw = await fs.readFile(getUserDataFile('vault.enc.json'), 'utf-8');
    const parsed = JSON.parse(raw) as { encryptedBase64?: string };
    if (!parsed.encryptedBase64) return { providers: {}, nodes: {} };
    if (!safeStorage.isEncryptionAvailable()) return { providers: {}, nodes: {} };
    const decrypted = safeStorage.decryptString(Buffer.from(parsed.encryptedBase64, 'base64'));
    return JSON.parse(decrypted) as {
      providers: Record<string, string>;
      nodes: Record<string, string>;
    };
  } catch {
    return { providers: {}, nodes: {} };
  }
});

ipcMain.handle(
  'rolegraph:vault-save',
  async (_evt, data: { providers: Record<string, string>; nodes: Record<string, string> }) => {
    if (!safeStorage.isEncryptionAvailable()) {
      return { ok: false, error: 'OS safeStorage encryption unavailable.' };
    }
    const encrypted = safeStorage.encryptString(JSON.stringify(data));
    await fs.writeFile(
      getUserDataFile('vault.enc.json'),
      JSON.stringify({ encryptedBase64: encrypted.toString('base64') }),
      'utf-8'
    );
    return { ok: true };
  }
);

// --- Native App Data Store IPC (Factories, Runs, Logs, Artifacts, Users) ---

ipcMain.handle('rolegraph:store-read', async (_evt, storeName: string) => {
  try {
    const safeName = storeName.replace(/[^a-z0-9_-]/gi, '');
    const raw = await fs.readFile(getUserDataFile(`store-${safeName}.json`), 'utf-8');
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
});

ipcMain.handle('rolegraph:store-write', async (_evt, storeName: string, payload: unknown) => {
  const safeName = storeName.replace(/[^a-z0-9_-]/gi, '');
  await fs.writeFile(
    getUserDataFile(`store-${safeName}.json`),
    JSON.stringify(payload),
    'utf-8'
  );
  return { ok: true };
});

// --- Native Workspace Filesystem & Shell Execution IPC ---

ipcMain.handle('rolegraph:pick-folder', async () => {
  const res = await dialog.showOpenDialog({
    properties: ['openDirectory', 'createDirectory'],
    title: 'Select Project Workspace Folder',
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  return res.filePaths[0];
});

ipcMain.handle('rolegraph:ensure-run-workspace', async (_evt, runId: string) => {
  const safeRunId = runId.replace(/[^a-z0-9_-]/gi, '');
  const dir = path.join(app.getPath('userData'), 'workspaces', safeRunId);
  await fs.mkdir(dir, { recursive: true });
  return dir;
});

ipcMain.handle('rolegraph:fs-read', async (_evt, workspaceRoot: string, relPath: string) => {
  try {
    const target = resolveInsideWorkspace(workspaceRoot, relPath);
    return await fs.readFile(target, 'utf-8');
  } catch {
    return null;
  }
});

ipcMain.handle(
  'rolegraph:fs-write',
  async (_evt, workspaceRoot: string, relPath: string, content: string) => {
    const target = resolveInsideWorkspace(workspaceRoot, relPath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, 'utf-8');
    return { ok: true };
  }
);

ipcMain.handle('rolegraph:fs-list', async (_evt, workspaceRoot: string) => {
  await fs.mkdir(workspaceRoot, { recursive: true });
  return listFilesRecursive(workspaceRoot);
});

ipcMain.handle(
  'rolegraph:exec',
  async (_evt, workspaceRoot: string, command: string, timeoutMs: number) => {
    await fs.mkdir(workspaceRoot, { recursive: true });
    return new Promise<{ exitCode: number; output: string }>((resolve) => {
      const child = spawn(command, {
        cwd: workspaceRoot,
        shell: true,
        env: { ...process.env },
      });

      let output = '';
      let settled = false;

      const sendChunk = (chunk: string) => {
        output += chunk;
        mainWindow?.webContents.send('rolegraph:terminal-chunk', chunk);
      };

      child.stdout.on('data', (d: Buffer) => sendChunk(d.toString()));
      child.stderr.on('data', (d: Buffer) => sendChunk(d.toString()));

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill('SIGTERM');
        sendChunk(`\n[Command timed out after ${timeoutMs}ms]\n`);
        resolve({ exitCode: 124, output });
      }, timeoutMs);

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ exitCode: code ?? 1, output });
      });

      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        sendChunk(`\n[Spawn error: ${err.message}]\n`);
        resolve({ exitCode: 1, output });
      });
    });
  }
);

// --- Native OS Notification ---

ipcMain.handle('rolegraph:notify', (_evt, title: string, body: string) => {
  if (Notification.isSupported()) {
    new Notification({ title, body }).show();
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
