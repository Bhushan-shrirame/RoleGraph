import React, { useState } from 'react';
import {
  ArrowRight,
  Cpu,
  KeyRound,
  Layers,
  Play,
  Plus,
  Sparkles,
  Workflow,
} from 'lucide-react';
import type { Factory } from '../types/factory';
import type { RunState } from '../types/run';
import { BLUEPRINT_PRESETS } from '../data/blueprints';

interface HomeViewProps {
  factories: Factory[];
  runs: RunState[];
  mode: 'live' | 'demo';
  onChangeMode: (mode: 'live' | 'demo') => void;
  onCreateProject: (opts: {
    projectName: string;
    projectIdea: string;
    blueprintId: string;
    openTarget: 'canvas' | 'intake';
  }) => Promise<void>;
  onSelectFactory: (factoryId: string, targetView: 'canvas' | 'intake') => void;
  onOpenConnections: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  factories,
  runs,
  mode,
  onChangeMode,
  onCreateProject,
  onSelectFactory,
  onOpenConnections,
}) => {
  const [projectName, setProjectName] = useState('');
  const [idea, setIdea] = useState(
    'Build a clean TypeScript To-Do library ("TaskFlow") with add, toggle, remove, and Vitest unit tests.'
  );
  const [selectedBlueprintId, setSelectedBlueprintId] = useState(BLUEPRINT_PRESETS[0].id);
  const [creating, setCreating] = useState(false);

  const handleCreate = async (openTarget: 'canvas' | 'intake') => {
    if (!idea.trim()) return;
    setCreating(true);
    try {
      await onCreateProject({
        projectName: projectName.trim(),
        projectIdea: idea.trim(),
        blueprintId: selectedBlueprintId,
        openTarget,
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-zinc-950 p-6 md:p-10">
      <div className="max-w-6xl mx-auto flex flex-col gap-10">
        {/* Hero */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-zinc-800/80 pb-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-medium mb-3">
              <Cpu className="w-3.5 h-3.5" />
              Browser-Only AI Software Factory
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-zinc-100 tracking-tight">
              Start a New Project in RoleGraph
            </h1>
            <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
              Describe what you want to build, choose an AI Software Factory blueprint, and direct
              your Nodes from research and architecture to code, review, QA, docs, and ZIP release.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeMode('demo')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  mode === 'demo'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Demo Mode
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('live')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  mode === 'live'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Live BYOK
              </button>
            </div>
            <button
              type="button"
              onClick={onOpenConnections}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200"
            >
              <KeyRound className="w-3.5 h-3.5 text-zinc-400" />
              AI Connections
            </button>
          </div>
        </section>

        {/* New Project Builder */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 flex flex-col gap-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            1. Name &amp; Describe Your Project
          </div>

          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="Project / Factory Name (optional, e.g. TaskFlow App)"
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />

          <textarea
            rows={4}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="e.g. Build a TypeScript REST client with retries, rate-limit handling, and Vitest tests..."
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 p-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />

          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Layers className="w-4 h-4 text-indigo-400" />
              2. Choose a Factory Blueprint
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {BLUEPRINT_PRESETS.map((bp) => {
                const preview = bp.create();
                const selected = bp.id === selectedBlueprintId;
                return (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => setSelectedBlueprintId(bp.id)}
                    className={`text-left rounded-xl border p-3.5 flex flex-col gap-2 transition-all ${
                      selected
                        ? 'border-indigo-500 bg-indigo-950/25 ring-1 ring-indigo-500/40'
                        : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100">{bp.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 shrink-0">
                        {preview.nodes.length} Nodes
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{bp.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-zinc-800/80">
            <button
              type="button"
              disabled={creating || !idea.trim()}
              onClick={() => void handleCreate('canvas')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Project & Customize Canvas
            </button>

            <button
              type="button"
              disabled={creating || !idea.trim()}
              onClick={() => void handleCreate('intake')}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold transition-colors"
            >
              <Play className="w-4 h-4" />
              Create & Go to Run Control
            </button>
          </div>
        </section>

        {/* Existing Factories */}
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-200">
              Your Saved Factories ({factories.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {factories.map((f) => {
              const latestRun = runs.find((r) => r.factoryId === f.id);
              return (
                <div
                  key={f.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-zinc-100">{f.name}</div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {f.nodes.length} Nodes · {f.defaultProvider}/{f.defaultModel}
                      </div>
                    </div>
                    {latestRun && (
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                        {latestRun.status}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 line-clamp-2">{f.description}</p>
                  <div className="flex items-center gap-2 pt-2 border-t border-zinc-800/80 mt-auto">
                    <button
                      type="button"
                      onClick={() => onSelectFactory(f.id, 'canvas')}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs"
                    >
                      <Workflow className="w-3.5 h-3.5" />
                      Open Canvas
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectFactory(f.id, 'intake')}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs ml-auto"
                    >
                      Run
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
