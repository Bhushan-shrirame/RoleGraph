import React from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  FileCode2,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { RunLogEntry, RunState } from '../types/run';

interface ActivityFeedViewProps {
  activeRun: RunState | null;
  logs: RunLogEntry[];
  streamBuffer: Record<string, string>;
  onReplayFromNode?: (nodeId: string) => void;
}

const LEVEL_ICON: Record<RunLogEntry['level'], React.ReactNode> = {
  info: <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400" />,
  warn: <AlertCircle className="w-3.5 h-3.5 text-amber-400" />,
  error: <AlertCircle className="w-3.5 h-3.5 text-rose-400" />,
  tool: <Wrench className="w-3.5 h-3.5 text-sky-400" />,
  verdict: <FileCode2 className="w-3.5 h-3.5 text-amber-300" />,
  gate: <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />,
  handoff: <ArrowRightLeft className="w-3.5 h-3.5 text-indigo-400" />,
};

export const ActivityFeedView: React.FC<ActivityFeedViewProps> = ({
  activeRun,
  logs,
  streamBuffer,
  onReplayFromNode,
}) => {
  const currentStream = activeRun?.currentNodeId ? streamBuffer[activeRun.currentNodeId] : '';

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-5xl mx-auto w-full flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <h1 className="text-lg font-semibold text-zinc-100">Activity Feed</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Live timeline of Node handoffs, tool calls, rejections, retry counts, tokens, and estimated cost.
          </p>
        </div>

        {activeRun && (
          <div className="flex items-center gap-4 text-xs bg-zinc-900 border border-zinc-800 rounded-lg px-3.5 py-2">
            <div>
              <span className="text-zinc-500">Status: </span>
              <span className="font-semibold text-zinc-200 uppercase">{activeRun.status}</span>
            </div>
            <div>
              <span className="text-zinc-500">Calls: </span>
              <span className="font-mono text-zinc-200">{activeRun.totalModelCalls}</span>
            </div>
            <div>
              <span className="text-zinc-500">Tokens: </span>
              <span className="font-mono text-zinc-200">
                {(activeRun.totalTokensIn + activeRun.totalTokensOut).toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-zinc-500">Est. Cost: </span>
              <span className="font-mono text-emerald-300">
                ~${activeRun.totalCostUsd.toFixed(4)}
              </span>
            </div>
          </div>
        )}
      </div>

      {currentStream && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-4">
          <div className="text-[11px] font-semibold text-indigo-300 uppercase tracking-wider mb-1.5">
            Live Output ({activeRun?.currentNodeId})
          </div>
          <pre className="text-xs font-mono text-zinc-200 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
            {currentStream}
          </pre>
        </div>
      )}

      {logs.length === 0 ? (
        <div className="text-center py-16 text-sm text-zinc-500 border border-dashed border-zinc-800 rounded-xl">
          No activity yet. Start a Factory run from Intake & Run to see live events.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-lg border border-zinc-800/80 bg-zinc-900/50 px-3.5 py-2.5 flex items-start gap-3 text-xs"
            >
              <div className="mt-0.5 shrink-0">{LEVEL_ICON[entry.level]}</div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-zinc-200 font-medium">{entry.message}</span>
                  <div className="flex items-center gap-2 text-[11px] text-zinc-500 font-mono">
                    {entry.provider && entry.model && (
                      <span>
                        {entry.provider}/{entry.model}
                      </span>
                    )}
                    {entry.retryCount !== undefined && (
                      <span className="text-amber-400">retry #{entry.retryCount}</span>
                    )}
                    {entry.costUsd !== undefined && entry.costUsd > 0 && (
                      <span className="text-emerald-400">~${entry.costUsd.toFixed(4)}</span>
                    )}
                    {entry.level === 'handoff' &&
                      entry.nodeId &&
                      onReplayFromNode &&
                      activeRun &&
                      activeRun.status !== 'running' && (
                        <button
                          type="button"
                          onClick={() => onReplayFromNode(entry.nodeId!)}
                          className="flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px]"
                          title="Time-travel replay from this Node"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          Replay
                        </button>
                      )}
                    <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                  </div>
                </div>
                {entry.detail && (
                  <pre className="mt-1.5 p-2 rounded bg-zinc-950 border border-zinc-800/80 text-[11px] font-mono text-zinc-400 whitespace-pre-wrap break-words max-h-32 overflow-y-auto">
                    {entry.detail}
                  </pre>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
