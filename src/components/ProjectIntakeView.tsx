import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  FolderOpen,
  Github,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Upload,
} from 'lucide-react';
import { getDesktopAPI, isElectronApp } from '../electron/bridge';
import type { Factory } from '../types/factory';
import type { ArtifactFile, RunState } from '../types/run';
import { validateFactoryGraph } from '../engine/graphValidator';
import {
  importPublicGithubRepo,
  importZipFile,
  MAX_IMPORT_FILES,
  MAX_IMPORT_TOTAL_BYTES,
} from '../runtime/codebaseImportExport';

interface ProjectIntakeViewProps {
  factory: Factory;
  onUpdateFactory: (updated: Factory) => void;
  projectIdea: string;
  onChangeIdea: (idea: string) => void;
  mode: 'live' | 'demo';
  onChangeMode: (mode: 'live' | 'demo') => void;
  initialArtifacts: ArtifactFile[];
  onSetInitialArtifacts: (files: ArtifactFile[]) => void;
  localWorkspacePath?: string | null;
  onSelectLocalWorkspace?: (path: string | null) => void;
  activeRun: RunState | null;
  lockedByOtherTab: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onReset: () => void;
}

export const ProjectIntakeView: React.FC<ProjectIntakeViewProps> = ({
  factory,
  onUpdateFactory,
  projectIdea,
  onChangeIdea,
  mode,
  onChangeMode,
  initialArtifacts,
  onSetInitialArtifacts,
  localWorkspacePath,
  onSelectLocalWorkspace,
  activeRun,
  lockedByOtherTab,
  onStart,
  onPause,
  onResume,
  onStop,
  onReset,
}) => {
  const [githubUrl, setGithubUrl] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const initialFilePaths = useMemo(
    () => initialArtifacts.map((a) => a.path),
    [initialArtifacts]
  );

  const validation = useMemo(
    () => validateFactoryGraph(factory, initialFilePaths),
    [factory, initialFilePaths]
  );

  const isRunning = activeRun?.status === 'running';
  const isPaused = activeRun?.status === 'paused';
  const isWaitingCeo = activeRun?.status === 'waiting_ceo';

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setImporting(true);
    try {
      const files = await importZipFile(file);
      onSetInitialArtifacts(files);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'ZIP import failed.');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleGithubImport = async () => {
    if (!githubUrl.trim()) return;
    setImportError(null);
    setImporting(true);
    try {
      const files = await importPublicGithubRepo(githubUrl);
      onSetInitialArtifacts(files);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'GitHub import failed.');
    } finally {
      setImporting(false);
    }
  };

  const toggleGate = (nodeId: string) => {
    onUpdateFactory({
      ...factory,
      nodes: factory.nodes.map((n) =>
        n.id === nodeId ? { ...n, ceoGateAfter: !n.ceoGateAfter } : n
      ),
    });
  };

  const coiSupported = typeof window !== 'undefined' && window.crossOriginIsolated;

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto w-full flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <h1 className="text-lg font-semibold text-zinc-100">Project Intake & Run Control</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Submit your project idea or existing JS/TS codebase, configure CEO gates, and launch the factory.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 p-1 rounded-lg">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => onChangeMode('demo')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              mode === 'demo'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Demo Mode (Simulated)
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => onChangeMode('live')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              mode === 'live'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Live BYOK
          </button>
        </div>
      </div>

      {lockedByOtherTab && (
        <div className="flex items-center gap-2.5 p-3 rounded-lg bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Another browser tab currently holds the active run lock for this Factory.</span>
        </div>
      )}

      {!coiSupported && !isElectronApp() && mode === 'live' && (
        <div className="flex items-center gap-2.5 p-3 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-300 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Cross-Origin Isolation (COOP/COEP) is not active in this window; WebContainer execution will fall back to the virtual workspace.
          </span>
        </div>
      )}

      {isElectronApp() && onSelectLocalWorkspace && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-indigo-950/20 border border-indigo-500/30 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <FolderOpen className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="text-zinc-300">
              Native Workspace:{' '}
              <span className="font-mono text-indigo-200">
                {localWorkspacePath || 'Managed App Data Folder (default)'}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const picked = await getDesktopAPI()?.workspace.pickFolder();
                if (picked) onSelectLocalWorkspace(picked);
              }}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
            >
              Select Local Folder
            </button>
            {localWorkspacePath && (
              <button
                type="button"
                onClick={() => onSelectLocalWorkspace(null)}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
              >
                Use Default
              </button>
            )}
          </div>
        </div>
      )}

      {!validation.valid && (
        <div className="p-3.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex flex-col gap-1.5">
          <div className="font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            Factory Graph Validation Failed (Start Blocked)
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-rose-300">
            {validation.errors.map((err, i) => (
              <li key={i}>{err.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-zinc-300">Project Idea / Specification</span>
            <textarea
              rows={6}
              value={projectIdea}
              onChange={(e) => onChangeIdea(e.target.value)}
              placeholder="Describe the JS/TS application you want your AI Software Factory to build..."
              className="w-full rounded-lg bg-zinc-900 border border-zinc-800 p-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </label>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">
                Optional Existing Codebase Import
              </span>
              <span className="text-[11px] text-zinc-500">
                Limit: {MAX_IMPORT_FILES} files / {Math.round(MAX_IMPORT_TOTAL_BYTES / 1024 / 1024)} MB
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>{importing ? 'Importing...' : 'Upload ZIP'}</span>
                <input
                  type="file"
                  accept=".zip"
                  onChange={handleZipUpload}
                  className="hidden"
                />
              </label>

              <div className="flex-1 flex items-center gap-2 min-w-[240px]">
                <div className="relative flex-1">
                  <Github className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2" />
                  <input
                    type="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/owner/public-repo"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-200"
                  />
                </div>
                <button
                  type="button"
                  disabled={importing || !githubUrl.trim()}
                  onClick={handleGithubImport}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-xs text-zinc-200"
                >
                  Fetch
                </button>
              </div>
            </div>

            {importError && <p className="text-xs text-rose-400">{importError}</p>}

            {initialArtifacts.length > 0 && (
              <div className="flex items-center justify-between text-xs bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2">
                <span className="flex items-center gap-2 text-emerald-300">
                  <FileArchive className="w-3.5 h-3.5" />
                  {initialArtifacts.length} file(s) staged in workspace
                </span>
                <button
                  type="button"
                  onClick={() => onSetInitialArtifacts([])}
                  className="text-zinc-400 hover:text-zinc-200"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {!isRunning && !isPaused && !isWaitingCeo && (
              <button
                type="button"
                disabled={!validation.valid || lockedByOtherTab || !projectIdea.trim()}
                onClick={onStart}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-medium transition-colors"
              >
                <Play className="w-4 h-4" />
                Start Factory Run
              </button>
            )}

            {isRunning && (
              <button
                type="button"
                onClick={onPause}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-medium"
              >
                <Pause className="w-4 h-4" />
                Pause
              </button>
            )}

            {isPaused && (
              <button
                type="button"
                disabled={lockedByOtherTab}
                onClick={onResume}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium"
              >
                <Play className="w-4 h-4" />
                Resume
              </button>
            )}

            {(isRunning || isPaused || isWaitingCeo) && (
              <button
                type="button"
                onClick={onStop}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-sm font-medium"
              >
                <Square className="w-4 h-4" />
                Stop
              </button>
            )}

            {activeRun && !isRunning && (
              <>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Working State
                  </button>
                ) : (
                  <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs">
                    <span className="text-zinc-300">Clear current run state?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReset(false);
                        onReset();
                      }}
                      className="text-rose-400 font-semibold hover:underline"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="text-zinc-400 hover:text-zinc-200"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              CEO Gates
            </h2>
            <div className="flex flex-col gap-2">
              {factory.nodes.map((n) => (
                <label
                  key={n.id}
                  className="flex items-center justify-between text-xs bg-zinc-950/70 border border-zinc-800 rounded-lg px-3 py-2 cursor-pointer"
                >
                  <span className="text-zinc-200">After {n.name}</span>
                  <input
                    type="checkbox"
                    checked={n.ceoGateAfter}
                    onChange={() => toggleGate(n.id)}
                    className="accent-purple-500"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Safety Limits
            </h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">Token Cap</span>
                <input
                  type="number"
                  value={factory.limits.tokenCap}
                  onChange={(e) =>
                    onUpdateFactory({
                      ...factory,
                      limits: { ...factory.limits, tokenCap: Number(e.target.value) || 50000 },
                    })
                  }
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-zinc-100 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">Cost Cap ($)</span>
                <input
                  type="number"
                  step="0.5"
                  value={factory.limits.costCapUsd}
                  onChange={(e) =>
                    onUpdateFactory({
                      ...factory,
                      limits: { ...factory.limits, costCapUsd: Number(e.target.value) || 1 },
                    })
                  }
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-zinc-100 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">Max Model Calls</span>
                <input
                  type="number"
                  value={factory.limits.maxModelCalls}
                  onChange={(e) =>
                    onUpdateFactory({
                      ...factory,
                      limits: { ...factory.limits, maxModelCalls: Number(e.target.value) || 10 },
                    })
                  }
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-zinc-100 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">Cmd Timeout (ms)</span>
                <input
                  type="number"
                  step="1000"
                  value={factory.limits.commandTimeoutMs}
                  onChange={(e) =>
                    onUpdateFactory({
                      ...factory,
                      limits: {
                        ...factory.limits,
                        commandTimeoutMs: Number(e.target.value) || 10000,
                      },
                    })
                  }
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-zinc-100 font-mono"
                />
              </label>
            </div>
            {validation.valid && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 pt-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Graph valid ({validation.topoOrder.length} nodes)
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
