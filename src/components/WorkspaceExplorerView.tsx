import React, { useMemo, useState } from 'react';
import { createTwoFilesPatch } from 'diff';
import { Code2, Download, Eye, FileText, GitCompare } from 'lucide-react';
import type { ArtifactFile } from '../types/run';
import { exportArtifactsAsZip } from '../runtime/codebaseImportExport';
import { renderSafeMarkdownHtml } from '../utils/sanitizeHtml';

interface WorkspaceExplorerViewProps {
  artifacts: ArtifactFile[];
}

export const WorkspaceExplorerView: React.FC<WorkspaceExplorerViewProps> = ({ artifacts }) => {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'code' | 'preview' | 'diff'>('code');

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

  return (
    <div className="flex-1 flex h-full overflow-hidden">
      <aside className="w-68 border-r border-zinc-800 bg-zinc-950 flex flex-col shrink-0">
        <div className="p-3 border-b border-zinc-800 flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-300">
            Workspace ({artifacts.length})
          </span>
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
        {!activeFile ? (
          <div className="flex-1 flex items-center justify-center text-sm text-zinc-500">
            Select a file to inspect code, sanitized Markdown preview, or diffs.
          </div>
        ) : (
          <>
            <div className="h-11 border-b border-zinc-800 px-4 flex items-center justify-between shrink-0">
              <div className="text-xs font-mono text-zinc-200 truncate">{activeFile.path}</div>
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
                    Preview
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
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {viewMode === 'preview' && isMarkdown ? (
                <div
                  className="prose prose-invert prose-sm max-w-3xl text-zinc-200 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:mb-3 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_code]:bg-zinc-900 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-zinc-900 [&_pre]:p-3 [&_pre]:rounded-lg"
                  dangerouslySetInnerHTML={{ __html: safeHtml }}
                />
              ) : viewMode === 'diff' ? (
                <pre className="text-xs font-mono text-zinc-300 whitespace-pre-wrap break-words bg-zinc-900/60 border border-zinc-800 rounded-lg p-4">
                  {diffPatch}
                </pre>
              ) : (
                <pre className="text-xs font-mono text-zinc-200 whitespace-pre-wrap break-words bg-zinc-900/40 border border-zinc-800 rounded-lg p-4">
                  {activeFile.content}
                </pre>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
};
