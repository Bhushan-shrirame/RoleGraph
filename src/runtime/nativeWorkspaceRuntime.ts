import { getDesktopAPI } from '../electron/bridge';
import { normalizePath } from '../engine/permissions';
import type { ArtifactFile } from '../types/run';
import type { CommandResult, WorkspaceRuntime } from './workspaceRuntime';

export class NativeWorkspaceRuntime implements WorkspaceRuntime {
  private rootPath: string;
  private artifacts = new Map<string, ArtifactFile>();
  private onFileSaved?: (artifact: ArtifactFile) => Promise<void> | void;
  private onTerminalChunk?: (chunk: string) => void;
  private unsubTerminal: (() => void) | null = null;

  constructor(
    rootPath: string,
    initialFiles: ArtifactFile[] = [],
    onFileSaved?: (artifact: ArtifactFile) => Promise<void> | void,
    onTerminalChunk?: (chunk: string) => void
  ) {
    this.rootPath = rootPath;
    this.onFileSaved = onFileSaved;
    this.onTerminalChunk = onTerminalChunk;
    for (const f of initialFiles) {
      this.artifacts.set(normalizePath(f.path), { ...f, path: normalizePath(f.path) });
    }
  }

  async init(): Promise<void> {
    const desktop = getDesktopAPI();
    if (!desktop) return;

    if (this.onTerminalChunk) {
      this.unsubTerminal = desktop.workspace.onTerminalChunk(this.onTerminalChunk);
    }

    // Write staged initial files to disk if not already present
    for (const art of this.artifacts.values()) {
      await desktop.workspace.writeFile(this.rootPath, art.path, art.content);
    }

    // Index existing files on disk (e.g., when user selected an existing local repo folder)
    const diskFiles = await desktop.workspace.listFiles(this.rootPath);
    for (const rel of diskFiles) {
      if (!this.artifacts.has(rel)) {
        const content = await desktop.workspace.readFile(this.rootPath, rel);
        if (content !== null) {
          const art: ArtifactFile = {
            path: rel,
            content,
            updatedAt: Date.now(),
          };
          this.artifacts.set(rel, art);
          await this.onFileSaved?.(art);
        }
      }
    }
  }

  dispose(): void {
    this.unsubTerminal?.();
    this.unsubTerminal = null;
  }

  async readFile(path: string): Promise<string | null> {
    const norm = normalizePath(path);
    const desktop = getDesktopAPI();
    if (desktop) {
      const content = await desktop.workspace.readFile(this.rootPath, norm);
      if (content !== null) return content;
    }
    return this.artifacts.get(norm)?.content ?? null;
  }

  async writeFile(path: string, content: string, nodeId?: string): Promise<void> {
    const norm = normalizePath(path);
    const prev = this.artifacts.get(norm)?.content;
    const desktop = getDesktopAPI();
    if (desktop) {
      await desktop.workspace.writeFile(this.rootPath, norm, content);
    }
    const artifact: ArtifactFile = {
      path: norm,
      content,
      previousContent: prev,
      updatedAt: Date.now(),
      updatedByNodeId: nodeId,
    };
    this.artifacts.set(norm, artifact);
    await this.onFileSaved?.(artifact);
  }

  async listFiles(): Promise<string[]> {
    const desktop = getDesktopAPI();
    if (desktop) {
      return desktop.workspace.listFiles(this.rootPath);
    }
    return Array.from(this.artifacts.keys()).sort();
  }

  getArtifacts(): ArtifactFile[] {
    return Array.from(this.artifacts.values()).sort((a, b) => a.path.localeCompare(b.path));
  }

  async replaceAllFiles(files: ArtifactFile[]): Promise<void> {
    this.artifacts.clear();
    const desktop = getDesktopAPI();
    for (const f of files) {
      const norm = normalizePath(f.path);
      this.artifacts.set(norm, { ...f, path: norm });
      if (desktop) {
        await desktop.workspace.writeFile(this.rootPath, norm, f.content);
      }
    }
  }

  async runCommand(
    command: string,
    timeoutMs: number,
    options?: { allowNetwork?: boolean; preferDocker?: boolean }
  ): Promise<CommandResult> {
    const desktop = getDesktopAPI();
    if (!desktop) {
      return { exitCode: 1, output: 'Native desktop API unavailable.' };
    }
    this.onTerminalChunk?.(`$ ${command}\n`);
    return desktop.workspace.exec(this.rootPath, command, timeoutMs, options);
  }

  async initGitRunBranch(runId: string) {
    const desktop = getDesktopAPI();
    if (!desktop) return { ok: false, branch: null, message: 'Desktop API unavailable' };
    return desktop.workspace.gitInitRunBranch(this.rootPath, runId);
  }

  async commitGitNode(nodeName: string, summary: string) {
    const desktop = getDesktopAPI();
    if (!desktop) return { ok: false, message: 'Desktop API unavailable' };
    return desktop.workspace.gitCommitNode(this.rootPath, nodeName, summary);
  }

  async getGitDiff() {
    const desktop = getDesktopAPI();
    if (!desktop) return { ok: false, diff: '' };
    return desktop.workspace.gitDiff(this.rootPath);
  }

  isWebContainerActive(): boolean {
    return false;
  }

  requiresCommandApproval(): boolean {
    return true;
  }

  getWorkspaceRoot(): string {
    return this.rootPath;
  }

  getPreviewUrl(): string | null {
    return null;
  }
}
