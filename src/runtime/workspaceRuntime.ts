import type { ArtifactFile } from '../types/run';
import { normalizePath } from '../engine/permissions';

export interface CommandResult {
  exitCode: number;
  output: string;
}

export interface WorkspaceRuntime {
  readFile(path: string): Promise<string | null>;
  writeFile(path: string, content: string, nodeId?: string): Promise<void>;
  listFiles(): Promise<string[]>;
  getArtifacts(): ArtifactFile[];
  runCommand(command: string, timeoutMs: number): Promise<CommandResult>;
  isWebContainerActive(): boolean;
}

export class VirtualWorkspaceRuntime implements WorkspaceRuntime {
  private files = new Map<string, ArtifactFile>();
  private onFileSaved?: (artifact: ArtifactFile) => Promise<void> | void;

  constructor(
    initialFiles: ArtifactFile[] = [],
    onFileSaved?: (artifact: ArtifactFile) => Promise<void> | void
  ) {
    this.onFileSaved = onFileSaved;
    for (const f of initialFiles) {
      this.files.set(normalizePath(f.path), { ...f, path: normalizePath(f.path) });
    }
  }

  async readFile(path: string): Promise<string | null> {
    const norm = normalizePath(path);
    return this.files.get(norm)?.content ?? null;
  }

  async writeFile(path: string, content: string, nodeId?: string): Promise<void> {
    const norm = normalizePath(path);
    const prev = this.files.get(norm)?.content;
    const artifact: ArtifactFile = {
      path: norm,
      content,
      previousContent: prev,
      updatedAt: Date.now(),
      updatedByNodeId: nodeId,
    };
    this.files.set(norm, artifact);
    await this.onFileSaved?.(artifact);
  }

  async listFiles(): Promise<string[]> {
    return Array.from(this.files.keys()).sort();
  }

  getArtifacts(): ArtifactFile[] {
    return Array.from(this.files.values()).sort((a, b) => a.path.localeCompare(b.path));
  }

  async runCommand(command: string, _timeoutMs: number): Promise<CommandResult> {
    // Simulated command runner for Demo Mode & headless tests
    const cmd = command.trim();
    const hasPackageJson = this.files.has('package.json');
    if (!hasPackageJson && (cmd.includes('npm') || cmd.includes('vitest') || cmd.includes('tsc'))) {
      return { exitCode: 1, output: 'Error: package.json not found in workspace.' };
    }
    return {
      exitCode: 0,
      output: `[VirtualRuntime] Executed "${cmd}" — exit code 0 (all checks passed).`,
    };
  }

  isWebContainerActive(): boolean {
    return false;
  }
}

type WebContainerInstance = import('@webcontainer/api').WebContainer;
let sharedWebContainer: Promise<WebContainerInstance> | null = null;

async function getOrBootWebContainer(): Promise<WebContainerInstance> {
  if (!sharedWebContainer) {
    const { WebContainer } = await import('@webcontainer/api');
    sharedWebContainer = WebContainer.boot();
  }
  return sharedWebContainer;
}

export class WebContainerWorkspaceRuntime implements WorkspaceRuntime {
  private wc: WebContainerInstance | null = null;
  private virtual: VirtualWorkspaceRuntime;
  private booted = false;

  constructor(
    initialFiles: ArtifactFile[] = [],
    onFileSaved?: (artifact: ArtifactFile) => Promise<void> | void
  ) {
    this.virtual = new VirtualWorkspaceRuntime(initialFiles, onFileSaved);
  }

  async init(): Promise<boolean> {
    if (typeof window === 'undefined' || !window.crossOriginIsolated) {
      return false;
    }
    try {
      this.wc = await getOrBootWebContainer();
      this.booted = true;
      // Sync initial files into WebContainer
      for (const art of this.virtual.getArtifacts()) {
        await this.ensureDirAndWrite(art.path, art.content);
      }
      return true;
    } catch {
      this.booted = false;
      return false;
    }
  }

  private async ensureDirAndWrite(path: string, content: string): Promise<void> {
    if (!this.wc) return;
    const parts = path.split('/');
    if (parts.length > 1) {
      const dir = parts.slice(0, -1).join('/');
      await this.wc.fs.mkdir(dir, { recursive: true });
    }
    await this.wc.fs.writeFile(path, content);
  }

  async readFile(path: string): Promise<string | null> {
    const norm = normalizePath(path);
    if (this.wc && this.booted) {
      try {
        return await this.wc.fs.readFile(norm, 'utf-8');
      } catch {
        return this.virtual.readFile(norm);
      }
    }
    return this.virtual.readFile(norm);
  }

  async writeFile(path: string, content: string, nodeId?: string): Promise<void> {
    const norm = normalizePath(path);
    await this.virtual.writeFile(norm, content, nodeId);
    if (this.wc && this.booted) {
      await this.ensureDirAndWrite(norm, content);
    }
  }

  async listFiles(): Promise<string[]> {
    return this.virtual.listFiles();
  }

  getArtifacts(): ArtifactFile[] {
    return this.virtual.getArtifacts();
  }

  async runCommand(command: string, timeoutMs: number): Promise<CommandResult> {
    if (!this.wc || !this.booted) {
      return {
        exitCode: 1,
        output: 'WebContainer is not active (requires Cross-Origin Isolation COOP/COEP headers).',
      };
    }

    const parts = command.trim().split(/\s+/);
    const bin = parts[0];
    const args = parts.slice(1);
    const proc = await this.wc.spawn(bin, args);

    let output = '';
    const reader = proc.output.getReader();
    const readLoop = (async () => {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        output += value;
      }
    })();

    let timedOut = false;
    const timeout = new Promise<number>((resolve) => {
      setTimeout(() => {
        timedOut = true;
        proc.kill();
        resolve(124);
      }, timeoutMs);
    });

    const exitCode = await Promise.race([proc.exit, timeout]);
    await readLoop.catch(() => {});

    if (timedOut) {
      output += `\n[Command timed out after ${timeoutMs}ms]`;
    }
    return { exitCode, output };
  }

  isWebContainerActive(): boolean {
    return this.booted;
  }
}
