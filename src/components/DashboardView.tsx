import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Upload,
  XCircle,
} from 'lucide-react';
import type { Factory, ProviderId } from '../types/factory';
import type { ModelInfo, ModelPricing } from '../types/llm';
import type { RunLogEntry, RunState } from '../types/run';
import {
  clearEncryptedSavedKeys,
  getSessionKey,
  hasEncryptedSavedKeys,
  maskApiKey,
  removeSessionKey,
  saveKeysEncrypted,
  setSessionKey,
  unlockEncryptedKeys,
} from '../llm/keyVault';
import { GeminiAdapter } from '../llm/geminiAdapter';
import { ClaudeAdapter } from '../llm/claudeAdapter';
import { OpenAIAdapter } from '../llm/openaiAdapter';
import {
  getOpenAICompatBaseUrl,
  OpenAICompatAdapter,
  setOpenAICompatBaseUrl,
} from '../llm/openaiCompatAdapter';
import { BLUEPRINT_PRESETS } from '../data/blueprints';
import { loadFactoryMemory, saveFactoryMemory } from '../engine/projectMemory';
import {
  exportFactoryBundle,
  importFactoryBundle,
  type RoleGraphExportBundle,
} from '../storage/exportImport';

interface DashboardViewProps {
  factories: Factory[];
  activeFactory: Factory;
  onSelectFactory: (id: string) => void;
  onCreateFactory: () => void;
  onCreateFromBlueprint: (factory: Factory) => void;
  onDuplicateFactory: (factory: Factory) => void;
  onDeleteFactory: (id: string) => void;
  onImportedFactory: (factory: Factory) => void;
  onUpdateFactory: (factory: Factory) => void;
  runs: RunState[];
  logs: RunLogEntry[];
  pricing: ModelPricing[];
  onUpdatePricing: (next: ModelPricing[]) => void;
  onKeysChanged: () => void;
  ownerId?: string;
  initialTab?: 'factories' | 'connections';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  factories,
  activeFactory,
  onSelectFactory,
  onCreateFactory,
  onCreateFromBlueprint,
  onDuplicateFactory,
  onDeleteFactory,
  onImportedFactory,
  onUpdateFactory,
  runs,
  logs,
  pricing,
  onUpdatePricing,
  onKeysChanged,
  ownerId = 'guest',
  initialTab = 'factories',
}) => {
  const [tab, setTab] = useState<'factories' | 'connections'>(initialTab);
  const [geminiInput, setGeminiInput] = useState(getSessionKey('gemini') ?? '');
  const [claudeInput, setClaudeInput] = useState(getSessionKey('claude') ?? '');
  const [openaiInput, setOpenaiInput] = useState(getSessionKey('openai') ?? '');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState(getOpenAICompatBaseUrl());
  const [openaiKeyInput, setOpenaiKeyInput] = useState(getSessionKey('openai_compat') ?? '');
  const [openaiStatus, setOpenaiStatus] = useState<{ ok?: boolean; msg?: string; loading?: boolean }>({});
  const [showGemini, setShowGemini] = useState(false);
  const [showClaude, setShowClaude] = useState(false);
  const [showOpenai, setShowOpenai] = useState(false);
  const [compareRunA, setCompareRunA] = useState<string>(runs[0]?.id ?? '');
  const [compareRunB, setCompareRunB] = useState<string>(runs[1]?.id ?? '');
  const [testStatus, setTestStatus] = useState<
    Record<'gemini' | 'claude' | 'openai', { ok?: boolean; msg?: string; loading?: boolean }>
  >({ gemini: {}, claude: {}, openai: {} });
  const [fetchedModels, setFetchedModels] = useState<Record<'gemini' | 'claude' | 'openai', ModelInfo[]>>({
    gemini: [],
    claude: [],
    openai: [],
  });

  const [passphrase, setPassphrase] = useState('');
  const [vaultMsg, setVaultMsg] = useState<string | null>(null);
  const [hasSavedVault, setHasSavedVault] = useState(hasEncryptedSavedKeys());
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [memoryDraft, setMemoryDraft] = useState(() => loadFactoryMemory(activeFactory.id));
  const [memorySavedMsg, setMemorySavedMsg] = useState<string | null>(null);
  const [shareCodeInput, setShareCodeInput] = useState('');
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  React.useEffect(() => {
    setMemoryDraft(loadFactoryMemory(activeFactory.id));
    setMemorySavedMsg(null);
  }, [activeFactory.id]);

  const handleAutoTierModels = () => {
    const nextNodes = activeFactory.nodes.map((n) => {
      if (n.category === 'architect' || n.category === 'reviewer') {
        return { ...n, provider: 'gemini' as ProviderId, model: 'gemini-4-carbon' };
      }
      if (n.category === 'researcher' || n.category === 'docs') {
        return { ...n, provider: 'gemini' as ProviderId, model: 'gemini-3.5-flash-lite' };
      }
      return { ...n, provider: 'gemini' as ProviderId, model: 'gemini-4-neon' };
    });
    onUpdateFactory({ ...activeFactory, nodes: nextNodes });
    setShareMsg('Applied Auto-Tiering: reasoning models for Architect/Reviewer, fast/low-cost for SDE/Docs/Research.');
  };

  const handleCopyShareCode = async () => {
    const payload = {
      v: 1,
      factory: { ...activeFactory, ownerId: undefined },
    };
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    const code = `RG1:${btoa(bin)}`;
    await navigator.clipboard?.writeText(code);
    setShareMsg('Copied shareable blueprint code (RG1:...) to clipboard!');
  };

  const handleImportShareCode = () => {
    try {
      const raw = shareCodeInput.trim();
      const b64 = raw.startsWith('RG1:') ? raw.slice(4) : raw;
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const parsed = JSON.parse(new TextDecoder().decode(bytes)) as { factory?: Factory };
      if (!parsed.factory || !Array.isArray(parsed.factory.nodes)) {
        setShareMsg('Invalid blueprint share code.');
        return;
      }
      const imported: Factory = {
        ...parsed.factory,
        id: crypto.randomUUID(),
        ownerId,
        name: `${parsed.factory.name} (Shared)`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      onCreateFromBlueprint(imported);
      setShareCodeInput('');
      setShareMsg(`Imported "${imported.name}"!`);
    } catch {
      setShareMsg('Could not decode blueprint share code.');
    }
  };

  const handleSaveKey = (provider: 'gemini' | 'claude' | 'openai') => {
    const val =
      provider === 'gemini' ? geminiInput : provider === 'claude' ? claudeInput : openaiInput;
    setSessionKey(provider, val);
    onKeysChanged();
    setTestStatus((prev) => ({
      ...prev,
      [provider]: { msg: 'Saved in session memory.' },
    }));
  };

  const handleRemoveKey = (provider: 'gemini' | 'claude' | 'openai') => {
    removeSessionKey(provider);
    if (provider === 'gemini') setGeminiInput('');
    else if (provider === 'claude') setClaudeInput('');
    else setOpenaiInput('');
    onKeysChanged();
    setTestStatus((prev) => ({ ...prev, [provider]: {} }));
  };

  const handleTestConnection = async (provider: 'gemini' | 'claude' | 'openai') => {
    const raw =
      provider === 'gemini' ? geminiInput : provider === 'claude' ? claudeInput : openaiInput;
    const key = raw.trim() || getSessionKey(provider);
    if (!key) {
      setTestStatus((prev) => ({
        ...prev,
        [provider]: { ok: false, msg: 'Enter an API key first.' },
      }));
      return;
    }
    setSessionKey(provider, key);
    onKeysChanged();
    setTestStatus((prev) => ({ ...prev, [provider]: { loading: true } }));

    const adapter =
      provider === 'gemini'
        ? new GeminiAdapter(key)
        : provider === 'claude'
          ? new ClaudeAdapter(key)
          : new OpenAIAdapter(key);
    const res = await adapter.testConnection();
    if (res.ok) {
      setTestStatus((prev) => ({
        ...prev,
        [provider]: { ok: true, msg: `Connected ✓ (${res.latencyMs}ms)` },
      }));
      try {
        const models = await adapter.listModels();
        setFetchedModels((prev) => ({ ...prev, [provider]: models }));
      } catch {
        // ignore model fetch failure after ok ping
      }
    } else {
      setTestStatus((prev) => ({
        ...prev,
        [provider]: { ok: false, msg: res.error || 'Connection failed' },
      }));
    }
  };

  const handleEncryptSave = async () => {
    setVaultMsg(null);
    try {
      await saveKeysEncrypted(passphrase);
      setHasSavedVault(true);
      setPassphrase('');
      setVaultMsg('Keys encrypted with WebCrypto AES-GCM and saved to this device.');
    } catch (err) {
      setVaultMsg(err instanceof Error ? err.message : 'Encryption failed.');
    }
  };

  const handleUnlock = async () => {
    setVaultMsg(null);
    try {
      const unlocked = await unlockEncryptedKeys(passphrase);
      if (unlocked.gemini) setGeminiInput(unlocked.gemini);
      if (unlocked.claude) setClaudeInput(unlocked.claude);
      if (unlocked.openai) setOpenaiInput(unlocked.openai);
      setPassphrase('');
      onKeysChanged();
      setVaultMsg('Keys unlocked into session memory.');
    } catch (err) {
      setVaultMsg(err instanceof Error ? err.message : 'Unlock failed.');
    }
  };

  const handleClearVault = () => {
    clearEncryptedSavedKeys();
    setHasSavedVault(false);
    setVaultMsg('Removed encrypted keys from this device.');
  };

  const handleExportFactory = async () => {
    const bundle = await exportFactoryBundle(activeFactory);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeFactory.name.toLowerCase().replace(/\s+/g, '-')}-rolegraph.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFactory = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportStatus(null);
    try {
      const text = await file.text();
      const bundle = JSON.parse(text) as RoleGraphExportBundle;
      const { factory, importedRuns } = await importFactoryBundle(bundle, ownerId);
      onImportedFactory(factory);
      setImportStatus(`Imported "${factory.name}" with ${importedRuns} run(s).`);
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      e.target.value = '';
    }
  };

  // Node metrics aggregated from logs
  const nodeMetrics = activeFactory.nodes.map((n) => {
    const nodeLogs = logs.filter((l) => l.nodeId === n.id);
    const tokens = nodeLogs.reduce((acc, l) => acc + (l.tokensIn ?? 0) + (l.tokensOut ?? 0), 0);
    const cost = nodeLogs.reduce((acc, l) => acc + (l.costUsd ?? 0), 0);
    const rejections = nodeLogs.filter((l) => l.level === 'verdict' && l.retryCount).length;
    const calls = nodeLogs.filter((l) => l.tokensIn || l.tokensOut).length;
    return { node: n, tokens, cost, rejections, calls };
  });

  return (
    <div className="flex-1 overflow-y-auto p-6 max-w-6xl mx-auto w-full flex flex-col gap-6">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('factories')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${
              tab === 'factories' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Factories & Run History
          </button>
          <button
            type="button"
            onClick={() => setTab('connections')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${
              tab === 'connections' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            AI Connections (BYOK)
          </button>
        </div>
      </div>

      {tab === 'factories' ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-zinc-200">Your Software Factories</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onCreateFactory}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                New Factory
              </button>
              <button
                type="button"
                onClick={handleExportFactory}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Import JSON
                <input type="file" accept=".json" onChange={handleImportFactory} className="hidden" />
              </label>
            </div>
          </div>

          {importStatus && <p className="text-xs text-emerald-400">{importStatus}</p>}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {factories.map((f) => {
              const isActive = f.id === activeFactory.id;
              return (
                <div
                  key={f.id}
                  className={`rounded-xl border p-4 flex flex-col gap-3 ${
                    isActive
                      ? 'border-indigo-500/60 bg-indigo-950/15'
                      : 'border-zinc-800 bg-zinc-900/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-zinc-100">{f.name}</div>
                      <div className="text-xs text-zinc-400 mt-0.5">{f.nodes.length} Nodes</div>
                    </div>
                    {isActive && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <span>Default:</span>
                    <span className="font-mono text-zinc-300">
                      {f.defaultProvider}/{f.defaultModel}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-zinc-800/80 mt-auto">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectFactory(f.id)}
                        className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
                      >
                        Switch
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDuplicateFactory(f)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
                    >
                      <Copy className="w-3 h-3" />
                      Duplicate
                    </button>
                    {factories.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteFactory(f.id)}
                        className="ml-auto p-1.5 rounded text-zinc-400 hover:text-rose-400 hover:bg-rose-950/40"
                        title="Delete Factory"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
                Run History ({runs.length})
              </h3>
              {runs.length === 0 ? (
                <p className="text-xs text-zinc-500">No runs recorded for this Factory yet.</p>
              ) : (
                <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
                  {runs.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between text-xs bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="text-zinc-200 font-medium truncate max-w-[240px]">
                          {r.projectIdea || 'Untitled Run'}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {new Date(r.startedAt).toLocaleString()} · {r.mode.toUpperCase()}
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px]">
                        <div className="text-zinc-300 uppercase">{r.status}</div>
                        <div className="text-zinc-500">
                          {(r.totalTokensIn + r.totalTokensOut).toLocaleString()} tok · ~$
                          {r.totalCostUsd.toFixed(3)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
                Node Performance (Active Run)
              </h3>
              <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
                {nodeMetrics.map(({ node, tokens, rejections, calls }) => (
                  <div
                    key={node.id}
                    className="flex items-center justify-between text-xs bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2"
                  >
                    <span className="text-zinc-200 font-medium">{node.name}</span>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-400">
                      <span>{calls} calls</span>
                      <span>{tokens.toLocaleString()} tok</span>
                      {rejections > 0 && (
                        <span className="text-amber-400">{rejections} rej</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Cost Heatmap & Model Auto-Tiering
                </h3>
                <button
                  type="button"
                  onClick={handleAutoTierModels}
                  className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium"
                >
                  Auto-Tier Models
                </button>
              </div>
              <div className="space-y-2">
                {(() => {
                  const maxCost = Math.max(
                    0.0001,
                    ...nodeMetrics.map((m) => m.cost)
                  );
                  return nodeMetrics.map(({ node, tokens, cost }) => (
                    <div key={node.id} className="text-xs space-y-1">
                      <div className="flex justify-between text-zinc-300">
                        <span>{node.name}</span>
                        <span className="font-mono text-zinc-400">
                          {tokens.toLocaleString()} tok · ~${cost.toFixed(4)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400"
                          style={{ width: `${Math.min(100, Math.round((cost / maxCost) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Persistent Project Memory (docs/memory.md)
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    saveFactoryMemory(activeFactory.id, memoryDraft);
                    setMemorySavedMsg('Saved memory for future runs.');
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium"
                >
                  Save Memory
                </button>
              </div>
              <textarea
                rows={4}
                value={memoryDraft}
                onChange={(e) => setMemoryDraft(e.target.value)}
                placeholder="Architecture conventions, API contracts, or lessons learned across runs..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 text-xs font-mono text-zinc-200"
              />
              {memorySavedMsg && <p className="text-[11px] text-emerald-400">{memorySavedMsg}</p>}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Shareable Blueprint Code (Zero-Secret)
              </h3>
              <button
                type="button"
                onClick={() => void handleCopyShareCode()}
                className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium"
              >
                Copy Share Code (RG1:...)
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={shareCodeInput}
                onChange={(e) => setShareCodeInput(e.target.value)}
                placeholder="Paste RG1:... share code to import a Factory blueprint"
                className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-200"
              />
              <button
                type="button"
                onClick={handleImportShareCode}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
              >
                Import Code
              </button>
            </div>
            {shareMsg && <p className="text-[11px] text-indigo-300">{shareMsg}</p>}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col gap-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Blueprint Marketplace
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {BLUEPRINT_PRESETS.map((bp) => {
                const previewFactory = bp.create();
                return (
                  <div
                    key={bp.id}
                    className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-zinc-100">{bp.name}</div>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 shrink-0">
                        {previewFactory.nodes.length} Nodes
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 flex-1">{bp.description}</p>
                    <button
                      type="button"
                      onClick={() => onCreateFromBlueprint(bp.create())}
                      className="mt-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-indigo-600 text-zinc-200 hover:text-white text-[11px] font-medium transition-colors"
                    >
                      Create Factory
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {runs.length >= 2 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Run-to-Run Diff & A/B Benchmark Comparison
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <select
                  value={compareRunA}
                  onChange={(e) => setCompareRunA(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-200"
                >
                  {runs.map((r) => (
                    <option key={r.id} value={r.id}>
                      Run A: {r.projectIdea.slice(0, 32)} ({r.mode})
                    </option>
                  ))}
                </select>
                <select
                  value={compareRunB}
                  onChange={(e) => setCompareRunB(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-200"
                >
                  {runs.map((r) => (
                    <option key={r.id} value={r.id}>
                      Run B: {r.projectIdea.slice(0, 32)} ({r.mode})
                    </option>
                  ))}
                </select>
              </div>
              {(() => {
                const runA = runs.find((r) => r.id === compareRunA) ?? runs[0];
                const runB = runs.find((r) => r.id === compareRunB) ?? runs[1];
                const rejA = Object.values(runA.retryCounts).reduce((a, b) => a + b, 0);
                const rejB = Object.values(runB.retryCounts).reduce((a, b) => a + b, 0);
                return (
                  <div className="grid grid-cols-3 gap-2 text-xs bg-zinc-950 border border-zinc-800 rounded-lg p-3 font-mono">
                    <div className="text-zinc-500">Metric</div>
                    <div className="text-indigo-300">Run A ({runA.mode})</div>
                    <div className="text-emerald-300">Run B ({runB.mode})</div>
                    <div className="text-zinc-400">Status</div>
                    <div>{runA.status}</div>
                    <div>{runB.status}</div>
                    <div className="text-zinc-400">Tokens</div>
                    <div>{(runA.totalTokensIn + runA.totalTokensOut).toLocaleString()}</div>
                    <div>{(runB.totalTokensIn + runB.totalTokensOut).toLocaleString()}</div>
                    <div className="text-zinc-400">Est. Cost</div>
                    <div>~${runA.totalCostUsd.toFixed(4)}</div>
                    <div>~${runB.totalCostUsd.toFixed(4)}</div>
                    <div className="text-zinc-400">Model Calls</div>
                    <div>{runA.totalModelCalls}</div>
                    <div>{runB.totalModelCalls}</div>
                    <div className="text-zinc-400">Rejections</div>
                    <div>{rejA}</div>
                    <div>{rejB}</div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
            <strong>Browser Security Notice:</strong> Keys used in the browser can be read by
            malicious scripts or browser extensions. We recommend using a{' '}
            <strong>dedicated API key with a spending limit</strong>. By default, keys are kept
            only in session memory and are never written to logs, exports, run history, or the
            WebContainer.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {(['gemini', 'claude', 'openai'] as const).map((provider) => {
              const isGemini = provider === 'gemini';
              const isClaude = provider === 'claude';
              const value = isGemini ? geminiInput : isClaude ? claudeInput : openaiInput;
              const setValue = isGemini
                ? setGeminiInput
                : isClaude
                  ? setClaudeInput
                  : setOpenaiInput;
              const show = isGemini ? showGemini : isClaude ? showClaude : showOpenai;
              const setShow = isGemini ? setShowGemini : isClaude ? setShowClaude : setShowOpenai;
              const status = testStatus[provider];
              const savedSession = getSessionKey(provider);

              return (
                <div
                  key={provider}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-zinc-100">
                        {isGemini ? 'Google Gemini' : isClaude ? 'Anthropic Claude' : 'OpenAI'}
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        {isGemini
                          ? 'Google AI Studio API key'
                          : isClaude
                            ? 'Anthropic Console key (direct browser access)'
                            : 'OpenAI Platform API key'}
                      </p>
                    </div>
                    {savedSession && (
                      <span className="text-[11px] font-mono text-emerald-400">
                        {maskApiKey(savedSession)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type={show ? 'text' : 'password'}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        placeholder={isGemini ? 'AIza...' : isClaude ? 'sk-ant-...' : 'sk-...'}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 pr-9 text-xs font-mono text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShow(!show)}
                        aria-label={show ? 'Hide key' : 'Show key'}
                        className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-200"
                      >
                        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSaveKey(provider)}
                      className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTestConnection(provider)}
                      disabled={status.loading}
                      className="px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs"
                    >
                      {status.loading ? 'Testing...' : 'Test Connection'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveKey(provider)}
                      className="px-3 py-1.5 rounded-md bg-zinc-900 hover:bg-rose-950/60 border border-zinc-800 text-zinc-400 hover:text-rose-300 text-xs ml-auto"
                    >
                      Remove
                    </button>
                  </div>

                  {status.msg && (
                    <div
                      className={`flex items-center gap-1.5 text-xs ${
                        status.ok === false
                          ? 'text-rose-400'
                          : status.ok
                            ? 'text-emerald-400'
                            : 'text-zinc-400'
                      }`}
                    >
                      {status.ok === true && <CheckCircle2 className="w-3.5 h-3.5" />}
                      {status.ok === false && <XCircle className="w-3.5 h-3.5" />}
                      <span>{status.msg}</span>
                    </div>
                  )}

                  {fetchedModels[provider].length > 0 && (
                    <div className="text-[11px] text-zinc-400">
                      Fetched {fetchedModels[provider].length} models.
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-zinc-200">
                  Factory Default Provider & Model
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Nodes inherit this unless overridden in the Inspector. Enter any custom model ID.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">Default Provider</span>
                <select
                  value={activeFactory.defaultProvider}
                  onChange={(e) =>
                    onUpdateFactory({
                      ...activeFactory,
                      defaultProvider: e.target.value as ProviderId,
                    })
                  }
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100"
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="claude">Anthropic Claude</option>
                  <option value="openai">OpenAI</option>
                  <option value="openai_compat">OpenAI-Compatible / Local Ollama</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">Default Model ID</span>
                <input
                  type="text"
                  value={activeFactory.defaultModel}
                  onChange={(e) =>
                    onUpdateFactory({ ...activeFactory, defaultModel: e.target.value })
                  }
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100 font-mono"
                />
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col gap-3">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                OpenAI-Compatible / Local Open-Weight Models
              </h3>
              <p className="text-[11px] text-zinc-400">
                Connect to local Ollama, LM Studio, vLLM, or any OpenAI-compatible endpoint.
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[
                  { label: 'Ollama (:11434)', url: 'http://localhost:11434/v1' },
                  { label: 'LM Studio (:1234)', url: 'http://localhost:1234/v1' },
                  { label: 'vLLM (:8000)', url: 'http://localhost:8000/v1' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setOpenaiBaseUrl(preset.url)}
                    className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-300 font-mono"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input
                type="url"
                value={openaiBaseUrl}
                onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                placeholder="http://localhost:11434/v1"
                className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 font-mono text-zinc-100"
              />
              <input
                type="password"
                value={openaiKeyInput}
                onChange={(e) => setOpenaiKeyInput(e.target.value)}
                placeholder="Optional Bearer API key"
                className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 font-mono text-zinc-100"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpenAICompatBaseUrl(openaiBaseUrl);
                  setSessionKey('openai_compat', openaiKeyInput);
                  onKeysChanged();
                  setOpenaiStatus({ msg: 'Saved endpoint configuration.' });
                }}
                className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
              >
                Save Endpoint
              </button>
              <button
                type="button"
                onClick={async () => {
                  setOpenAICompatBaseUrl(openaiBaseUrl);
                  setOpenaiStatus({ loading: true });
                  const adapter = new OpenAICompatAdapter(
                    openaiBaseUrl,
                    openaiKeyInput.trim() || undefined
                  );
                  const res = await adapter.testConnection();
                  setOpenaiStatus({
                    ok: res.ok,
                    msg: res.ok
                      ? `Connected ✓ (${res.latencyMs}ms, ${res.modelsCount ?? 0} models)`
                      : res.error,
                  });
                }}
                className="px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs"
              >
                {openaiStatus.loading ? 'Testing...' : 'Test Connection'}
              </button>
              {openaiStatus.msg && (
                <span
                  className={`text-xs ${
                    openaiStatus.ok === false
                      ? 'text-rose-400'
                      : openaiStatus.ok
                        ? 'text-emerald-400'
                        : 'text-zinc-400'
                  }`}
                >
                  {openaiStatus.msg}
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col gap-3">
            <h3 className="text-xs font-semibold text-zinc-200">
              Remember Keys on This Device (WebCrypto AES-GCM)
            </h3>
            <p className="text-[11px] text-zinc-400">
              Optional: encrypt your session keys with a passphrase before saving to localStorage.
              Your passphrase is never stored.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter passphrase (min 4 chars)"
                className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-100 min-w-[220px]"
              />
              <button
                type="button"
                onClick={handleEncryptSave}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs"
              >
                <Lock className="w-3.5 h-3.5" />
                Encrypt & Save
              </button>
              {hasSavedVault && (
                <>
                  <button
                    type="button"
                    onClick={handleUnlock}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Unlock Saved Keys
                  </button>
                  <button
                    type="button"
                    onClick={handleClearVault}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-rose-400 text-xs"
                  >
                    Forget Saved
                  </button>
                </>
              )}
            </div>
            {vaultMsg && <p className="text-xs text-indigo-300">{vaultMsg}</p>}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-zinc-200">
                Model Pricing Table (Estimates Only — USD per 1M tokens)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="py-1.5 pr-4">Model ID</th>
                    <th className="py-1.5 pr-4">Provider</th>
                    <th className="py-1.5 pr-4">Input $/1M</th>
                    <th className="py-1.5">Output $/1M</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {pricing.map((p, idx) => (
                    <tr key={`${p.provider}-${p.modelId}`}>
                      <td className="py-1.5 pr-4 font-mono text-zinc-200">{p.modelId}</td>
                      <td className="py-1.5 pr-4 text-zinc-400">{p.provider}</td>
                      <td className="py-1.5 pr-4">
                        <input
                          type="number"
                          step="0.01"
                          value={p.inputPer1MUsd}
                          onChange={(e) => {
                            const next = pricing.map((item, i) =>
                              i === idx
                                ? { ...item, inputPer1MUsd: Number(e.target.value) || 0 }
                                : item
                            );
                            onUpdatePricing(next);
                          }}
                          className="w-20 bg-zinc-950 border border-zinc-800 rounded px-2 py-0.5 font-mono text-zinc-200"
                        />
                      </td>
                      <td className="py-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={p.outputPer1MUsd}
                          onChange={(e) => {
                            const next = pricing.map((item, i) =>
                              i === idx
                                ? { ...item, outputPer1MUsd: Number(e.target.value) || 0 }
                                : item
                            );
                            onUpdatePricing(next);
                          }}
                          className="w-20 bg-zinc-950 border border-zinc-800 rounded px-2 py-0.5 font-mono text-zinc-200"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
