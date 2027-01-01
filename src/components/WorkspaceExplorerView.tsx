import React, { useMemo, useState } from 'react';
import { createTwoFilesPatch } from 'diff';
import {
  Code2,
  Columns2,
  Download,
  Eye,
  FileCheck2,
  FileText,
  GitCompare,
  Globe,
  MessageSquarePlus,
  Play,
  Terminal,
} from 'lucide-react';
import type { ArtifactFile, RunLogEntry, RunState } from '../types/run';
import { exportArtifactsAsZip } from '../runtime/codebaseImportExport';
import { downloadSignedAuditTrail } from '../storage/auditTrail';
import { renderSafeMarkdownHtml } from '../utils/sanitizeHtml';

interface WorkspaceExplorerViewProps {
  artifacts: ArtifactFile[];
  activeRun?: RunState | null;
  logs?: RunLogEntry[];
  previewUrl?: string | null;
  terminalOutput?: string;
  onRunCommand?: (cmd: string) => Promise<void>;
  onBootAndRunWebContainer?: () => Promise<void>;
  onAddAnnotation?: (path: string, line: number, comment: string) => void;
}

export const WorkspaceExplorerView: React.FC<WorkspaceExplorerViewProps> = ({
  artifacts,
  activeRun = null,
  logs = [],
  previewUrl,
  terminalOutput = '',
  onRunCommand,
  onBootAndRunWebContainer,
  onAddAnnotation,
}) => {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<
    'code' | 'preview' | 'diff' | 'live_app' | 'split' | 'terminal'
  >('code');
  const [cmdInput, setCmdInput] = useState('npm test');
  const [runningCmd, setRunningCmd] = useState(false);
  const [annoLine, setAnnoLine] = useState(1);
  const [annoText, setAnnoText] = useState('');
  const [annoSaved, setAnnoSaved] = useState(false);

  const activeFile = useMemo(() => {
    if (artifacts.length === 0) return null;
    return artifacts.find((a) => a.path === selectedPath) ?? artifacts[0];
  }, [artifacts, selectedPath]);

  const isMarkdown = activeFile?.path.toLowerCase().endsWith('.md');

  const safeHtml = useMemo(() => {
    if (!activeFile || !isMarkdown) return '';
    return renderSafeMarkdownHtml(activeFile.content);
  }, [activeFile, isMarkdown]);

  const diffPatch = useMemo(() => {
    if (!activeFile) return '';
    return createTwoFilesPatch(
      activeFile.path,
      activeFile.path,
      activeFile.previousContent ?? '',
      activeFile.content
    );
  }, [activeFile]);

  const handleExec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdInput.trim() || !onRunCommand) return;
    setRunningCmd(true);
    try {
      await onRunCommand(cmdInput.trim());
    } finally {
      setRunningCmd(false);
    }
  };

  const handleSaveAnnotation = () => {
    if (!activeFile || !annoText.trim() || !onAddAnnotation) return;
    onAddAnnotation(activeFile.path, annoLine, annoText.trim());
    setAnnoText('');
    setAnnoSaved(true);
    setTimeout(() => setAnnoSaved(false), 2000);
  };

  return (
    <div className="flex-1 flex h-full overflow-hidden">
      <aside className="w-68 border-r border-zinc-800 bg-zinc-950 flex flex-col shrink-0">
        <div className="p-3 border-b border-zinc-800 flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-300">
            Workspace ({artifacts.length})
          </span>
          <div className="flex items-center gap-1">
            {activeRun && (
              <button
                type="button"
                title="Download Signed SHA-256 Audit Trail"
                onClick={() => void downloadSignedAuditTrail(activeRun, logs, artifacts)}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium"
              >
                <FileCheck2 className="w-3 h-3 text-emerald-400" />
                Audit
              </button>
            )}
            <button
              type="button"
              disabled={artifacts.length === 0}
              onClick={() => exportArtifactsAsZip(artifacts)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[11px] font-medium"
            >
              <Download className="w-3 h-3" />
              ZIP
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-0.5">
          {artifacts.length === 0 ? (
            <div className="text-xs text-zinc-500 p-3">No workspace files yet.</div>
          ) : (
            artifacts.map((f) => {
              const selected = activeFile?.path === f.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => {
                    setSelectedPath(f.path);
                    if (f.path.endsWith('.md')) setViewMode('preview');
                    else setViewMode('code');
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left text-xs font-mono truncate transition-colors ${
                    selected
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0 text-zinc-500" />
                  <span className="truncate">{f.path}</span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      <main className="flex-1 flex flex-col bg-zinc-950 overflow-hidden">
        <div className="h-11 border-b border-zinc-800 px-4 flex items-center justify-between shrink-0 gap-2">
          <div className="text-xs font-mono text-zinc-200 truncate">
            {viewMode === 'terminal'
              ? 'Interactive Workspace Terminal'
              : viewMode === 'live_app'
                ? previewUrl || 'Live App Preview (WebContainer)'
                : activeFile?.path || 'No file selected'}
          </div>
          <div className="flex items-center gap-2">
            {onBootAndRunWebContainer && (
              <button
                type="button"
                disabled={artifacts.length === 0 || runningCmd}
                onClick={async () => {
                  setRunningCmd(true);
                  setViewMode('terminal');
                  try {
                    await onBootAndRunWebContainer();
                  } finally {
                    setRunningCmd(false);
                  }
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-medium"
              >
                <Play className="w-3 h-3" />
                Run in WebContainer
              </button>
            )}
            <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-0.5 rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('code')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] ${
                viewMode === 'code' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              <Code2 className="w-3 h-3" />
              Code
            </button>
            {isMarkdown && (
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] ${
                  viewMode === 'preview' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
                }`}
              >
                <Eye className="w-3 h-3" />
                Markdown
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode('diff')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] ${
                viewMode === 'diff' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              <GitCompare className="w-3 h-3" />
              Diff
            </button>
            <button
              type="button"
              onClick={() => setViewMode('live_app')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] ${
                viewMode === 'live_app' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              <Globe className="w-3 h-3" />
              Live App
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] ${
                viewMode === 'split' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode('terminal')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] ${
                viewMode === 'terminal' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              <Terminal className="w-3 h-3" />
              Terminal
            </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {viewMode === 'terminal' ? (
            <div className="flex-1 flex flex-col gap-3 h-full">
              <pre className="flex-1 bg-zinc-900/70 border border-zinc-800 rounded-lg p-3 text-xs font-mono text-zinc-200 whitespace-pre-wrap overflow-y-auto">
                {terminalOutput || 'Terminal ready. Run a command below (e.g. npm install, npm test, npm run dev).'}
              </pre>
              {onRunCommand && (
                <form onSubmit={handleExec} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={cmdInput}
                    onChange={(e) => setCmdInput(e.target.value)}
                    placeholder="npm test"
                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs font-mono text-zinc-100"
                  />
                  <button
                    type="submit"
                    disabled={runningCmd}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium"
                  >
                    {runningCmd ? 'Running...' : 'Run'}
                  </button>
                </form>
              )}
            </div>
          ) : viewMode === 'split' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 flex-1 min-h-[420px]">
              <pre className="text-xs font-mono text-zinc-200 whitespace-pre-wrap break-words bg-zinc-900/40 border border-zinc-800 rounded-lg p-4 overflow-y-auto">
                {activeFile ? activeFile.content : 'Select a file on the left to inspect code.'}
              </pre>
              {previewUrl ? (
                <iframe
                  title="WebContainer Split App Preview"
                  src={previewUrl}
                  sandbox="allow-scripts allow-same-origin"
                  className="w-full h-full min-h-[420px] rounded-lg border border-zinc-800 bg-white"
                />
              ) : (
                <div className="flex items-center justify-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg p-6 text-center">
                  Start a dev server (<code className="mx-1 px-1 bg-zinc-900 rounded">npm run dev</code>) in Terminal or click Run in WebContainer to preview live beside your code.
                </div>
              )}
            </div>
          ) : viewMode === 'live_app' ? (
            previewUrl ? (
              <iframe
                title="WebContainer Live App Preview"
                src={previewUrl}
                sandbox="allow-scripts allow-same-origin"
                className="w-full h-full min-h-[420px] rounded-lg border border-zinc-800 bg-white"
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-xl p-8 text-center">
                No live dev server detected yet. Start a server inside WebContainer (e.g., via Terminal: <code className="mx-1 px-1.5 py-0.5 bg-zinc-900 rounded">npm run dev</code>) in Live BYOK mode with Cross-Origin Isolation enabled.
              </div>
            )
          ) : !activeFile ? (
            <div className="flex-1 flex items-center justify-center text-sm text-zinc-500">
              Select a file to inspect code, sanitized Markdown preview, or diffs.
            </div>
          ) : viewMode === 'preview' && isMarkdown ? (
            <div
              className="prose prose-invert prose-sm max-w-3xl text-zinc-200 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:mb-3 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_code]:bg-zinc-900 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-zinc-900 [&_pre]:p-3 [&_pre]:rounded-lg"
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          ) : viewMode === 'diff' ? (
            <pre className="text-xs font-mono text-zinc-300 whitespace-pre-wrap break-words bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
              {diffPatch}
            </pre>
          ) : (
            <>
              <pre className="text-xs font-mono text-zinc-200 whitespace-pre-wrap break-words bg-zinc-900/40 border border-zinc-800 rounded-lg p-4 flex-1 overflow-y-auto">
                {activeFile.content}
              </pre>
              {onAddAnnotation && (
                <div className="flex flex-wrap items-center gap-2 bg-zinc-900/60 border border-zinc-800 rounded-lg p-2.5 text-xs">
                  <MessageSquarePlus className="w-4 h-4 text-purple-400 shrink-0" />
                  <input
                    type="number"
                    min={1}
                    value={annoLine}
                    onChange={(e) => setAnnoLine(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 bg-zinc-950 border border-zinc-800 rounded px-2 py-1 font-mono text-zinc-200"
                    title="Line number"
                  />
                  <input
                    type="text"
                    value={annoText}
                    onChange={(e) => setAnnoText(e.target.value)}
                    placeholder={`Add CEO annotation on ${activeFile.path}...`}
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1 text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={handleSaveAnnotation}
                    className="px-3 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white font-medium"
                  >
                    {annoSaved ? 'Saved ✓' : 'Attach Feedback'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
};
