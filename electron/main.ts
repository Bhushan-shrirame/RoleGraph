import { app, BrowserWindow, dialog, ipcMain, Notification, safeStorage, type IpcMainInvokeEvent } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { buildSandboxedSpawn, detectSandboxSupport } from './sandbox';

let mainWindow: BrowserWindow | null = null;
const approvedWorkspaces = new Set<string>();
const activeChildren = new Set<ChildProcess>();
const MAX_EXEC_OUTPUT_BYTES = 256 * 1024;

function assertTrustedSender(evt: IpcMainInvokeEvent): void {
  const url = evt.senderFrame?.url ?? '';
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl && url.startsWith(devUrl)) return;
  if (url.startsWith('file://')) return;
  throw new Error(`Untrusted IPC sender blocked: ${url}`);
}

function assertApprovedWorkspace(workspaceRoot: string): string {
  const realRoot = fsSync.realpathSync(path.resolve(workspaceRoot));
  if (!approvedWorkspaces.has(realRoot)) {
    throw new Error(`Unapproved workspace root blocked: ${workspaceRoot}`);
  }
  return realRoot;
}

function killProcessTree(child: ChildProcess): void {
  if (!child.pid) return;
  try {
    if (process.platform !== 'win32') {
      process.kill(-child.pid, 'SIGTERM');
      setTimeout(() => {
        try {
          if (child.pid) process.kill(-child.pid, 'SIGKILL');
        } catch {
          // already exited
        }
      }, 1500);
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // already exited
  }
}

function buildScrubbedEnv(realRoot: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '',
    HOME: realRoot,
    TMPDIR: realRoot,
    TEMP: realRoot,
    NODE_ENV: process.env.NODE_ENV ?? 'development',
    CI: 'true',
  };
}

function getUserDataFile(name: string): string {
  return path.join(app.getPath('userData'), name);
}

function resolveInsideWorkspace(workspaceRoot: string, relPath: string): string {
  const realRoot = assertApprovedWorkspace(workspaceRoot);
  const cleanRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const target = path.resolve(realRoot, cleanRel);
  if (target !== realRoot && !target.startsWith(realRoot + path.sep)) {
    throw new Error(`Path traversal blocked: ${relPath}`);
  }
  // Resolve existing ancestor to block symlink escapes
  let probe = target;
  while (!fsSync.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  const realProbe = fsSync.realpathSync(probe);
  if (realProbe !== realRoot && !realProbe.startsWith(realRoot + path.sep)) {
    throw new Error(`Symlink escape blocked: ${relPath}`);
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

ipcMain.handle('rolegraph:store-read', async (evt, storeName: string) => {
  assertTrustedSender(evt);
  try {
    const safeName = storeName.replace(/[^a-z0-9_-]/gi, '');
    const raw = await fs.readFile(getUserDataFile(`store-${safeName}.json`), 'utf-8');
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
});

ipcMain.handle('rolegraph:store-write', async (evt, storeName: string, payload: unknown) => {
  assertTrustedSender(evt);
  const safeName = storeName.replace(/[^a-z0-9_-]/gi, '');
  const finalPath = getUserDataFile(`store-${safeName}.json`);
  const tmpPath = `${finalPath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(payload), 'utf-8');
  await fs.rename(tmpPath, finalPath);
  return { ok: true };
});

// --- Native Workspace Filesystem & Shell Execution IPC ---

ipcMain.handle('rolegraph:pick-folder', async (evt) => {
  assertTrustedSender(evt);
  const res = await dialog.showOpenDialog({
    properties: ['openDirectory', 'createDirectory'],
    title: 'Select Project Workspace Folder',
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const real = fsSync.realpathSync(res.filePaths[0]);
  approvedWorkspaces.add(real);
  return real;
});

ipcMain.handle('rolegraph:ensure-run-workspace', async (evt, runId: string) => {
  assertTrustedSender(evt);
  const safeRunId = runId.replace(/[^a-z0-9_-]/gi, '');
  const dir = path.join(app.getPath('userData'), 'workspaces', safeRunId);
  await fs.mkdir(dir, { recursive: true });
  const real = fsSync.realpathSync(dir);
  approvedWorkspaces.add(real);
  return real;
});

ipcMain.handle('rolegraph:fs-read', async (evt, workspaceRoot: string, relPath: string) => {
  assertTrustedSender(evt);
  try {
    const target = resolveInsideWorkspace(workspaceRoot, relPath);
    return await fs.readFile(target, 'utf-8');
  } catch {
    return null;
  }
});

ipcMain.handle(
  'rolegraph:fs-write',
  async (evt, workspaceRoot: string, relPath: string, content: string) => {
    assertTrustedSender(evt);
    const target = resolveInsideWorkspace(workspaceRoot, relPath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, 'utf-8');
    return { ok: true };
  }
);

ipcMain.handle('rolegraph:fs-list', async (evt, workspaceRoot: string) => {
  assertTrustedSender(evt);
  const realRoot = assertApprovedWorkspace(workspaceRoot);
  return listFilesRecursive(realRoot);
});

ipcMain.handle('rolegraph:sandbox-status', (evt) => {
  assertTrustedSender(evt);
  const support = detectSandboxSupport();
  return {
    platform: process.platform,
    sandboxed: support.hasSandboxExec || support.hasBwrap || support.hasDocker,
    hasDocker: support.hasDocker,
    mode: support.hasSandboxExec
      ? 'macos-seatbelt'
      : support.hasBwrap
        ? 'linux-bwrap'
        : support.hasDocker
          ? 'docker'
          : 'unsandboxed',
  };
});

async function runGit(cwd: string, args: string[]): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const child = spawn('git', args, { cwd, shell: false });
    let output = '';
    child.stdout?.on('data', (d: Buffer) => {
      output += d.toString();
    });
    child.stderr?.on('data', (d: Buffer) => {
      output += d.toString();
    });
    child.on('close', (code) => resolve({ ok: code === 0, output: output.trim() }));
    child.on('error', (err) => resolve({ ok: false, output: err.message }));
  });
}

ipcMain.handle('rolegraph:git-init-run-branch', async (evt, workspaceRoot: string, runId: string) => {
  assertTrustedSender(evt);
  const realRoot = assertApprovedWorkspace(workspaceRoot);
  const inside = await runGit(realRoot, ['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok) return { ok: false, branch: null, message: 'Not a git repository' };
  const safeId = runId.replace(/[^a-z0-9_-]/gi, '').slice(0, 12);
  const branch = `rolegraph/run-${safeId}`;
  const res = await runGit(realRoot, ['checkout', '-B', branch]);
  return { ok: res.ok, branch: res.ok ? branch : null, message: res.output };
});

ipcMain.handle(
  'rolegraph:git-commit-node',
  async (evt, workspaceRoot: string, nodeName: string, summary: string) => {
    assertTrustedSender(evt);
    const realRoot = assertApprovedWorkspace(workspaceRoot);
    const inside = await runGit(realRoot, ['rev-parse', '--is-inside-work-tree']);
    if (!inside.ok) return { ok: false, message: 'Not a git repository' };
    await runGit(realRoot, ['add', '-A']);
    const msg = `rolegraph(${nodeName.replace(/[\r\n]/g, ' ')}): ${summary.replace(/[\r\n]/g, ' ').slice(0, 80)}`;
    const res = await runGit(realRoot, ['commit', '-m', msg]);
    return { ok: res.ok, message: res.output };
  }
);

ipcMain.handle('rolegraph:git-diff', async (evt, workspaceRoot: string) => {
  assertTrustedSender(evt);
  const realRoot = assertApprovedWorkspace(workspaceRoot);
  const inside = await runGit(realRoot, ['rev-parse', '--is-inside-work-tree']);
  if (!inside.ok) return { ok: false, diff: '' };
  const res = await runGit(realRoot, ['diff', 'HEAD']);
  return { ok: res.ok, diff: res.output.slice(0, 100_000) };
});

ipcMain.handle('rolegraph:exec-kill', (evt) => {
  assertTrustedSender(evt);
  for (const child of activeChildren) {
    killProcessTree(child);
  }
  activeChildren.clear();
});

ipcMain.handle(
  'rolegraph:exec',
  async (
    evt,
    workspaceRoot: string,
    command: string,
    timeoutMs: number,
    options?: { allowNetwork?: boolean; preferDocker?: boolean }
  ) => {
    assertTrustedSender(evt);
    const realRoot = assertApprovedWorkspace(workspaceRoot);
    const boundedTimeout = Math.min(Math.max(1000, timeoutMs || 30_000), 120_000);
    const spawnSpec = buildSandboxedSpawn(command, realRoot, {
      allowNetwork: Boolean(options?.allowNetwork),
      preferDocker: Boolean(options?.preferDocker),
    });

    return new Promise<{ exitCode: number; output: string }>((resolve) => {
      const child = spawn(spawnSpec.bin, spawnSpec.args, {
        cwd: realRoot,
        shell: spawnSpec.shell,
        detached: process.platform !== 'win32',
        env: buildScrubbedEnv(realRoot),
      });
      activeChildren.add(child);

      let output = '';
      let truncated = false;
      let settled = false;

      const sendChunk = (chunk: string) => {
        if (!truncated) {
          if (output.length + chunk.length > MAX_EXEC_OUTPUT_BYTES) {
            output += chunk.slice(0, MAX_EXEC_OUTPUT_BYTES - output.length) + '\n[Output truncated]\n';
            truncated = true;
          } else {
            output += chunk;
          }
        }
        mainWindow?.webContents.send('rolegraph:terminal-chunk', chunk);
      };

      sendChunk(
        `[Sandbox: ${spawnSpec.mode}${spawnSpec.sandboxed ? ` | network=${options?.allowNetwork ? 'on' : 'off'}` : ' (OS sandbox unavailable)'}]\n`
      );

      child.stdout?.on('data', (d: Buffer) => sendChunk(d.toString()));
      child.stderr?.on('data', (d: Buffer) => sendChunk(d.toString()));

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        activeChildren.delete(child);
        killProcessTree(child);
        sendChunk(`\n[Command timed out after ${boundedTimeout}ms]\n`);
        resolve({ exitCode: 124, output });
      }, boundedTimeout);

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeChildren.delete(child);
        resolve({ exitCode: code ?? 1, output });
      });

      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeChildren.delete(child);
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
