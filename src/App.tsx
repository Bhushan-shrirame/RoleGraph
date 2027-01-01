import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Factory, NodeConfig, NodeStatus, ProviderId } from './types/factory';
import type { ModelPricing } from './types/llm';
import type { ArtifactFile, RunLogEntry, RunState } from './types/run';
import { createDefaultFactory } from './data/defaultBlueprint';
import { BLUEPRINT_PRESETS } from './data/blueprints';
import {
  appendLog,
  clearArtifactsAndLogsForRun,
  deleteFactory,
  getArtifactsForRun,
  getLogsForRun,
  listFactories,
  listRunsForFactory,
  pruneOldRuns,
  saveArtifact,
  saveFactory,
  saveRun,
} from './storage/db';
import {
  acquireFactoryRunLockAsync,
  isFactoryLockedByOtherTab,
  releaseFactoryRunLock,
  renewFactoryRunLock,
  subscribeToLockChanges,
} from './storage/runLock';
import { getNodeSessionKey, getSessionKey, initDesktopVault } from './llm/keyVault';
import { loadPricingTable, savePricingTable } from './llm/pricing';
import { GeminiAdapter, runGeminiGroundedSearch } from './llm/geminiAdapter';
import { ClaudeAdapter } from './llm/claudeAdapter';
import { OpenAIAdapter } from './llm/openaiAdapter';
import { DemoAdapter } from './llm/demoAdapter';
import { getOpenAICompatBaseUrl, OpenAICompatAdapter } from './llm/openaiCompatAdapter';
import {
  VirtualWorkspaceRuntime,
  WebContainerWorkspaceRuntime,
  type WorkspaceRuntime,
} from './runtime/workspaceRuntime';
import { NativeWorkspaceRuntime } from './runtime/nativeWorkspaceRuntime';
import { getDesktopAPI, isElectronApp } from './electron/bridge';
import {
  createInitialRunState,
  FactoryOrchestrator,
  prepareReplayFromNode,
} from './engine/orchestrator';
import { TopBar, type AppView } from './components/TopBar';
import { HomeView } from './components/HomeView';
import { LandingPage } from './components/LandingPage';
import { CeoInteractionModal, OnboardingModal } from './components/Modals';
import { AuthModal } from './components/AuthModal';
import { TutorialModal } from './components/TutorialModal';
import { getActiveSessionUser, logoutUser, type AuthUser } from './auth/authStore';

const FactoryCanvas = lazy(() =>
  import('./components/FactoryCanvas').then((m) => ({ default: m.FactoryCanvas }))
);
const InspectorDrawer = lazy(() =>
  import('./components/InspectorDrawer').then((m) => ({ default: m.InspectorDrawer }))
);
const ProjectIntakeView = lazy(() =>
  import('./components/ProjectIntakeView').then((m) => ({ default: m.ProjectIntakeView }))
);
const ActivityFeedView = lazy(() =>
  import('./components/ActivityFeedView').then((m) => ({ default: m.ActivityFeedView }))
);
const WorkspaceExplorerView = lazy(() =>
  import('./components/WorkspaceExplorerView').then((m) => ({
    default: m.WorkspaceExplorerView,
  }))
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);

const ACTIVE_FACTORY_KEY = 'rolegraph:activeFactoryId';
const ONBOARDING_SEEN_KEY = 'rolegraph:onboardingSeen';

export function App() {
  const [factories, setFactories] = useState<Factory[]>([]);
  const [activeFactoryId, setActiveFactoryId] = useState<string>('');
  const [activeView, setActiveView] = useState<AppView>('home');
  const [dashboardTab, setDashboardTab] = useState<'factories' | 'connections'>('factories');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const [mode, setMode] = useState<'live' | 'demo'>('demo');
  const [projectIdea, setProjectIdea] = useState(
    'Build a clean TypeScript To-Do library ("TaskFlow") with add, toggle, remove, and Vitest unit tests.'
  );
  const [initialArtifacts, setInitialArtifacts] = useState<ArtifactFile[]>([]);

  const [runs, setRuns] = useState<RunState[]>([]);
  const [activeRun, setActiveRun] = useState<RunState | null>(null);
  const [logs, setLogs] = useState<RunLogEntry[]>([]);
  const [artifacts, setArtifacts] = useState<ArtifactFile[]>([]);
  const [streamBuffer, setStreamBuffer] = useState<Record<string, string>>({});

  const [pricing, setPricing] = useState<ModelPricing[]>(() => loadPricingTable());
  const [keyVersion, setKeyVersion] = useState(0);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => getActiveSessionUser());
  const [guestMode, setGuestMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const maybeOpenFirstTimeTutorial = useCallback((scope: string) => {
    const key = `rolegraph:tutorialSeen:${scope}`;
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, '1');
      setShowTutorial(true);
    }
  }, []);
  const [localWorkspacePath, setLocalWorkspacePath] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const ownerScope = currentUser?.id ?? 'guest';
  const [lockedByOtherTab, setLockedByOtherTab] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [terminalOutput, setTerminalOutput] = useState<string>('');

  const orchestratorRef = useRef<FactoryOrchestrator | null>(null);
  const runtimeRef = useRef<WorkspaceRuntime | null>(null);

  // Initial load & reload on ownerScope change from IndexedDB / Electron store
  useEffect(() => {
    let mounted = true;
    (async () => {
      const loadedDesktopVault = await initDesktopVault();
      if (loadedDesktopVault && mounted) {
        setKeyVersion((v) => v + 1);
      }
      let list = await listFactories(ownerScope);
      if (list.length === 0) {
        const def = { ...createDefaultFactory(), ownerId: ownerScope };
        await saveFactory(def);
        list = [def];
      }
      if (!mounted) return;
      setFactories(list);
      const savedId = localStorage.getItem(`${ACTIVE_FACTORY_KEY}:${ownerScope}`);
      const targetId = list.some((f) => f.id === savedId) ? savedId! : list[0].id;
      setActiveFactoryId(targetId);

      if (!localStorage.getItem(ONBOARDING_SEEN_KEY)) {
        setShowOnboarding(true);
        localStorage.setItem(ONBOARDING_SEEN_KEY, '1');
      }
    })();
    return () => {
      mounted = false;
    };
  }, [ownerScope]);

  const activeFactory = useMemo(
    () => factories.find((f) => f.id === activeFactoryId) ?? factories[0] ?? null,
    [factories, activeFactoryId]
  );

  // Load runs, logs, and artifacts whenever activeFactoryId changes
  useEffect(() => {
    if (!activeFactoryId) return;
    localStorage.setItem(`${ACTIVE_FACTORY_KEY}:${ownerScope}`, activeFactoryId);
    setLockedByOtherTab(isFactoryLockedByOtherTab(activeFactoryId));

    const unsub = subscribeToLockChanges((fid) => {
      if (fid === activeFactoryId) {
        setLockedByOtherTab(isFactoryLockedByOtherTab(activeFactoryId));
      }
    });

    (async () => {
      const factoryRuns = await listRunsForFactory(activeFactoryId);
      setRuns(factoryRuns);
      const latest = factoryRuns[0] ?? null;
      if (latest) {
        const normalized: RunState =
          latest.status === 'running' ? { ...latest, status: 'paused' } : latest;
        if (latest.status === 'running') await saveRun(normalized);
        setActiveRun(normalized);
        setLogs(await getLogsForRun(latest.id));
        setArtifacts(await getArtifactsForRun(latest.id));
      } else {
        setActiveRun(null);
        setLogs([]);
        setArtifacts([]);
      }
    })();

    return unsub;
  }, [activeFactoryId]);

  // Renew cross-tab lock while running
  useEffect(() => {
    if (!activeRun || activeRun.status !== 'running') return;
    const timer = setInterval(() => {
      renewFactoryRunLock(activeRun.factoryId, activeRun.id);
    }, 4000);
    return () => clearInterval(timer);
  }, [activeRun]);

  const geminiConnected = useMemo(() => Boolean(getSessionKey('gemini')), [keyVersion]);
  const claudeConnected = useMemo(() => Boolean(getSessionKey('claude')), [keyVersion]);
  const openaiConnected = useMemo(() => Boolean(getSessionKey('openai')), [keyVersion]);

  const handleUpdateFactory = useCallback(async (updated: Factory) => {
    const withTime = { ...updated, updatedAt: Date.now() };
    setFactories((prev) => prev.map((f) => (f.id === withTime.id ? withTime : f)));
    await saveFactory(withTime);
  }, []);

  const handleUpdateNode = useCallback(
    (updatedNode: NodeConfig) => {
      if (!activeFactory) return;
      const nextNodes = activeFactory.nodes.map((n) =>
        n.id === updatedNode.id ? updatedNode : n
      );
      void handleUpdateFactory({ ...activeFactory, nodes: nextNodes });
    },
    [activeFactory, handleUpdateFactory]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      if (!activeFactory) return;
      const deletedNode = activeFactory.nodes.find((n) => n.id === nodeId);
      const remainingNodes = activeFactory.nodes.filter((n) => n.id !== nodeId);

      // Determine which outputs are no longer produced by any remaining node
      const stillProduced = new Set<string>();
      for (const rn of remainingNodes) {
        for (const o of rn.outputs) stillProduced.add(o.replace(/^\.\//, '').replace(/\/$/, ''));
        for (const w of rn.allowedWritePaths) {
          stillProduced.add(w.replace(/^\.\//, '').replace(/\/$/, ''));
        }
      }
      const deletedExclusiveOutputs = new Set<string>();
      if (deletedNode) {
        for (const o of deletedNode.outputs) {
          const norm = o.replace(/^\.\//, '').replace(/\/$/, '');
          const coveredByRemaining = Array.from(stillProduced).some(
            (p) => p === norm || p.startsWith(`${norm}/`) || norm.startsWith(`${p}/`)
          );
          if (!coveredByRemaining) deletedExclusiveOutputs.add(norm);
        }
      }

      const nextNodes = remainingNodes.map((n) => ({
        ...n,
        rejectionTarget: n.rejectionTarget === nodeId ? undefined : n.rejectionTarget,
        reportsTo: n.reportsTo === nodeId ? 'CEO' : n.reportsTo,
        inputs: n.inputs.filter(
          (inp) => !deletedExclusiveOutputs.has(inp.replace(/^\.\//, '').replace(/\/$/, ''))
        ),
      }));

      const incomingParents = activeFactory.edges
        .filter((e) => e.kind === 'forward' && e.target === nodeId)
        .map((e) => e.source);
      const outgoingChildren = activeFactory.edges
        .filter((e) => e.kind === 'forward' && e.source === nodeId)
        .map((e) => e.target);

      const remainingEdges = activeFactory.edges.filter(
        (e) => e.source !== nodeId && e.target !== nodeId
      );

      // Bridge parent -> child forward edges so removing an intermediate node keeps the pipeline connected
      const bridged = [...remainingEdges];
      for (const p of incomingParents) {
        for (const c of outgoingChildren) {
          if (
            p !== c &&
            !bridged.some((e) => e.kind === 'forward' && e.source === p && e.target === c)
          ) {
            bridged.push({
              id: `e-${p}-${c}-${Date.now().toString(36)}`,
              source: p,
              target: c,
              kind: 'forward',
            });
          }
        }
      }

      setSelectedNodeId(null);
      void handleUpdateFactory({ ...activeFactory, nodes: nextNodes, edges: bridged });
    },
    [activeFactory, handleUpdateFactory]
  );

  const launchOrchestrator = useCallback(
    async (runState: RunState, seedArtifacts: ArtifactFile[]) => {
      if (!(await acquireFactoryRunLockAsync(runState.factoryId, runState.id))) {
        setLockedByOtherTab(true);
        return;
      }

      const onFileSaved = async (art: ArtifactFile) => {
        await saveArtifact(runState.id, art);
        setArtifacts(await getArtifactsForRun(runState.id));
      };

      let runtime: WorkspaceRuntime;
      const MAX_TERMINAL_CHARS = 200_000;
      const onTerminalChunk = (chunk: string) => {
        setTerminalOutput((prev) => {
          const next = prev + chunk;
          return next.length > MAX_TERMINAL_CHARS
            ? next.slice(next.length - MAX_TERMINAL_CHARS)
            : next;
        });
      };
      const desktop = getDesktopAPI();
      if (runState.mode === 'live' && desktop) {
        const wsRoot =
          localWorkspacePath ?? (await desktop.workspace.ensureRunWorkspace(runState.id));
        const nativeRt = new NativeWorkspaceRuntime(
          wsRoot,
          seedArtifacts,
          onFileSaved,
          onTerminalChunk
        );
        await nativeRt.init();
        runtime = nativeRt;
      } else if (
        runState.mode === 'live' &&
        typeof window !== 'undefined' &&
        window.crossOriginIsolated
      ) {
        const wcRuntime = new WebContainerWorkspaceRuntime(seedArtifacts, onFileSaved, {
          onServerReady: (_port, url) => setPreviewUrl(url),
          onTerminalChunk,
        });
        await wcRuntime.init();
        runtime = wcRuntime;
      } else {
        runtime = new VirtualWorkspaceRuntime(seedArtifacts, onFileSaved, onTerminalChunk);
      }
      runtimeRef.current = runtime;

      for (const art of seedArtifacts) {
        await saveArtifact(runState.id, art);
      }
      setArtifacts(await getArtifactsForRun(runState.id));

      const demoAdapter = new DemoAdapter();
      const resolveAdapter = (provider: ProviderId, _model: string, nodeId?: string) => {
        if (provider === 'demo') return demoAdapter;
        const nodeOverrideKey = nodeId ? getNodeSessionKey(nodeId) : undefined;
        if (provider === 'openai_compat') {
          return new OpenAICompatAdapter(
            getOpenAICompatBaseUrl(),
            nodeOverrideKey ?? getSessionKey('openai_compat')
          );
        }
        const key = nodeOverrideKey ?? getSessionKey(provider);
        if (!key) return null;
        if (provider === 'gemini') return new GeminiAdapter(key);
        if (provider === 'claude') return new ClaudeAdapter(key);
        return new OpenAIAdapter(key);
      };

      const geminiKey = getSessionKey('gemini');
      const webSearchFn =
        runState.mode === 'live' && geminiKey
          ? (q: string) => runGeminiGroundedSearch(geminiKey, q)
          : undefined;

      setStreamBuffer({});
      const orch = new FactoryOrchestrator(runState, runtime, resolveAdapter, pricing, {
        onStateChange: (next) => {
          setActiveRun(next);
          if (next.pendingInteraction && isElectronApp()) {
            const title =
              next.pendingInteraction.type === 'ceo_gate'
                ? `CEO Gate: ${next.pendingInteraction.nodeName}`
                : next.pendingInteraction.type === 'escalation'
                  ? 'Escalation: Retry Limit Reached'
                  : 'RoleGraph Needs Your Decision';
            void getDesktopAPI()?.notify(title, 'Open RoleGraph to review and continue the run.');
          }
          setRuns((prev) => {
            const idx = prev.findIndex((r) => r.id === next.id);
            if (idx === -1) return [next, ...prev];
            return prev.map((r) => (r.id === next.id ? next : r));
          });
        },
        onCheckpoint: async (next) => {
          await saveRun(next);
        },
        onLog: (entry) => {
          setLogs((prev) => [...prev, entry]);
          void appendLog(entry);
        },
        onStreamText: (nodeId, chunk) => {
          setStreamBuffer((prev) => {
            const next = (prev[nodeId] ?? '') + chunk;
            return {
              ...prev,
              [nodeId]: next.length > 64_000 ? next.slice(next.length - 64_000) : next,
            };
          });
        },
        webSearchFn,
      });

      orchestratorRef.current = orch;
      try {
        await orch.run();
      } finally {
        if (orch.getState().status !== 'running') {
          releaseFactoryRunLock(runState.factoryId);
        }
      }
    },
    [pricing]
  );

  const handleStartRun = async () => {
    if (!activeFactory) return;
    if (mode === 'live') {
      for (const n of activeFactory.nodes) {
        const p = n.provider ?? activeFactory.defaultProvider;
        const hasNodeKey = Boolean(getNodeSessionKey(n.id));
        if (p !== 'demo' && p !== 'openai_compat' && !hasNodeKey && !getSessionKey(p)) {
          setShowOnboarding(true);
          return;
        }
      }
    }

    const newRun = { ...createInitialRunState(activeFactory, projectIdea, mode), ownerId: ownerScope };
    await saveRun(newRun);
    void pruneOldRuns(activeFactory.id, 25);
    setActiveRun(newRun);
    setLogs([]);
    setActiveView('activity');
    void launchOrchestrator(newRun, initialArtifacts);
  };

  const handleResumeRun = async () => {
    if (!activeRun) return;
    const existingArts = await getArtifactsForRun(activeRun.id);
    setActiveView('activity');
    void launchOrchestrator(activeRun, existingArts);
  };

  const handleResetRun = async () => {
    if (!activeRun) return;
    await clearArtifactsAndLogsForRun(activeRun.id);
    setActiveRun(null);
    setLogs([]);
    setArtifacts([]);
    setStreamBuffer({});
    setPreviewUrl(null);
    setTerminalOutput('');
  };

  const handleReplayFromNode = async (nodeId: string) => {
    if (!activeRun) return;
    const { nextState, restoredFiles } = prepareReplayFromNode(activeRun, nodeId);
    await saveRun(nextState);
    setActiveRun(nextState);
    await launchOrchestrator(nextState, restoredFiles);
  };

  const handleSaveArtifactInline = async (path: string, content: string) => {
    if (!activeRun) return;
    const prev = artifacts.find((a) => a.path === path)?.content;
    const updated: ArtifactFile = {
      path,
      content,
      previousContent: prev,
      updatedAt: Date.now(),
      updatedByNodeId: 'ceo',
    };
    await saveArtifact(activeRun.id, updated);
    if (runtimeRef.current) {
      await runtimeRef.current.writeFile(path, content, 'ceo');
    }
    setArtifacts(await getArtifactsForRun(activeRun.id));
  };

  const handleAddAnnotation = async (path: string, line: number, comment: string) => {
    if (!activeRun) return;
    const note = `[CEO Annotation on ${path}:${line}]: ${comment}`;
    const nextRun: RunState = {
      ...activeRun,
      ceoGuidance: {
        ...activeRun.ceoGuidance,
        sde: [activeRun.ceoGuidance.sde, note].filter(Boolean).join('\n'),
      },
    };
    await saveRun(nextRun);
    setActiveRun(nextRun);
  };

  const handleRunTerminalCommand = async (cmd: string) => {
    if (!runtimeRef.current) {
      const rt = new VirtualWorkspaceRuntime(artifacts, undefined, (c) =>
        setTerminalOutput((p) => p + c)
      );
      await rt.runCommand(cmd, activeFactory?.limits.commandTimeoutMs ?? 30000);
      return;
    }
    await runtimeRef.current.runCommand(cmd, activeFactory?.limits.commandTimeoutMs ?? 30000);
  };

  const handleBootAndRunWebContainer = async () => {
    const appendTerm = (c: string) =>
      setTerminalOutput((p) => (p + c).slice(-200_000));
    const wc = new WebContainerWorkspaceRuntime(artifacts, undefined, {
      onServerReady: (_port, url) => {
        setPreviewUrl(url);
        showToast('WebContainer dev server ready!');
      },
      onTerminalChunk: appendTerm,
    });
    const ok = await wc.init();
    if (!ok) {
      appendTerm('WebContainer requires Cross-Origin Isolation (COOP/COEP headers). Falling back to virtual runtime.\n');
      const v = new VirtualWorkspaceRuntime(artifacts, undefined, appendTerm);
      await v.runCommand('npm test', 30_000);
      showToast('Ran in virtual workspace (COOP/COEP not active).');
      return;
    }
    runtimeRef.current = wc;
    showToast('WebContainer booted — running npm install...');
    const installRes = await wc.runCommand('npm install', 60_000);
    if (installRes.exitCode === 0) {
      await wc.runCommand('npm test', 45_000);
    }
  };

  if (!activeFactory) {
    return (
      <div className="h-screen w-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-sm">
        Loading RoleGraph...
      </div>
    );
  }

  const nodeStatuses: Record<string, NodeStatus> = activeRun?.nodeStatuses ?? {};
  const selectedNode = activeFactory.nodes.find((n) => n.id === selectedNodeId) ?? null;

  const isAuthenticatedOrGuest = Boolean(currentUser || guestMode);

  return (
    <div className="h-screen w-screen bg-zinc-950 text-zinc-100 flex flex-col overflow-hidden">
      {isAuthenticatedOrGuest && (
        <TopBar
          factories={factories}
          activeFactory={activeFactory}
          onSelectFactory={(id) => {
            setActiveFactoryId(id);
            setSelectedNodeId(null);
          }}
          activeView={activeView}
          onSelectView={setActiveView}
          mode={mode}
          activeRun={activeRun}
          geminiConnected={geminiConnected}
          claudeConnected={claudeConnected}
          openaiConnected={openaiConnected}
          currentUser={currentUser}
          onOpenAuth={() => setShowAuthModal(true)}
          onLogout={() => {
            logoutUser();
            setCurrentUser(null);
            setGuestMode(false);
            setActiveView('home');
          }}
          onOpenConnections={() => {
            setDashboardTab('connections');
            setActiveView('dashboard');
          }}
          onOpenTutorial={() => setShowTutorial(true)}
        />
      )}

      <div className="flex-1 flex overflow-hidden">
        <Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center text-xs text-zinc-500">
              Loading view...
            </div>
          }
        >
          {activeView === 'home' &&
            (currentUser || guestMode ? (
              <HomeView
                factories={factories}
                runs={runs}
                mode={mode}
                onChangeMode={setMode}
                onCreateProject={async ({ projectName, projectIdea: idea, blueprintId, openTarget }) => {
                  const preset =
                    BLUEPRINT_PRESETS.find((b) => b.id === blueprintId) ?? BLUEPRINT_PRESETS[0];
                  const baseFactory = preset.create();
                  const derivedName =
                    projectName ||
                    idea
                      .split(/\s+/)
                      .slice(0, 4)
                      .join(' ')
                      .replace(/[^\w\s-]/g, '')
                      .trim() ||
                    baseFactory.name;
                  const newFactory = {
                    ...baseFactory,
                    name: derivedName,
                    ownerId: ownerScope,
                  };
                  await saveFactory(newFactory);
                  setFactories((prev) => [newFactory, ...prev]);
                  setActiveFactoryId(newFactory.id);
                  setProjectIdea(idea);
                  setSelectedNodeId(null);
                  setActiveView(openTarget);
                  showToast(`Created "${newFactory.name}"`);
                }}
                onSelectFactory={(fid, target) => {
                  setActiveFactoryId(fid);
                  setSelectedNodeId(null);
                  setActiveView(target);
                }}
                onOpenConnections={() => {
                  setDashboardTab('connections');
                  setActiveView('dashboard');
                }}
              />
            ) : (
              <LandingPage
                onOpenAuth={() => setShowAuthModal(true)}
                onContinueAsGuest={() => {
                  setGuestMode(true);
                  maybeOpenFirstTimeTutorial('guest');
                }}
              />
            ))}

        {activeView === 'canvas' && (
          <>
            <FactoryCanvas
              factory={activeFactory}
              nodeStatuses={nodeStatuses}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              onUpdateFactory={handleUpdateFactory}
              mode={mode}
              initialFiles={initialArtifacts.map((a) => a.path)}
            />
            <InspectorDrawer
              factory={activeFactory}
              node={selectedNode}
              onClose={() => setSelectedNodeId(null)}
              onUpdateNode={handleUpdateNode}
              onUpdateEdge={(updatedEdge) =>
                handleUpdateFactory({
                  ...activeFactory,
                  edges: activeFactory.edges.map((e) =>
                    e.id === updatedEdge.id ? updatedEdge : e
                  ),
                })
              }
              onDeleteNode={handleDeleteNode}
              onKeysChanged={() => setKeyVersion((v) => v + 1)}
              onChatWithNode={async (node, userMessage) => {
                const prov =
                  mode === 'demo' ? 'demo' : node.provider ?? activeFactory.defaultProvider;
                const mod = node.model ?? activeFactory.defaultModel;
                const nodeKey = getNodeSessionKey(node.id);
                const adapter =
                  prov === 'demo'
                    ? new DemoAdapter()
                    : prov === 'openai_compat'
                      ? new OpenAICompatAdapter(
                          getOpenAICompatBaseUrl(),
                          nodeKey ?? getSessionKey('openai_compat')
                        )
                      : (() => {
                          const k = nodeKey ?? getSessionKey(prov);
                          if (!k) return null;
                          if (prov === 'gemini') return new GeminiAdapter(k);
                          if (prov === 'claude') return new ClaudeAdapter(k);
                          return new OpenAIAdapter(k);
                        })();
                if (!adapter) {
                  return `No API key configured for ${prov}. Add a key in AI Connections or switch to Demo Mode.`;
                }
                const contextFiles = artifacts
                  .slice(0, 8)
                  .map((a) => `- ${a.path} (${a.content.length} chars)`)
                  .join('\n');
                let reply = '';
                for await (const ev of adapter.generate({
                  system: `${node.systemPrompt}\n\nYou are answering a direct question from the CEO.`,
                  messages: [
                    {
                      role: 'user',
                      content: `Workspace files:\n${contextFiles || '(none)'}\n\nCEO question: ${userMessage}`,
                    },
                  ],
                  model: mod,
                  maxTokens: 1024,
                  signal: new AbortController().signal,
                })) {
                  if (ev.type === 'text') reply += ev.text;
                  if (ev.type === 'error') throw new Error(ev.error);
                }
                return reply || '(No response)';
              }}
            />
          </>
        )}

        {activeView === 'intake' && (
          <ProjectIntakeView
            factory={activeFactory}
            onUpdateFactory={handleUpdateFactory}
            projectIdea={projectIdea}
            onChangeIdea={setProjectIdea}
            mode={mode}
            onChangeMode={setMode}
            initialArtifacts={initialArtifacts}
            onSetInitialArtifacts={setInitialArtifacts}
            localWorkspacePath={localWorkspacePath}
            onSelectLocalWorkspace={setLocalWorkspacePath}
            activeRun={activeRun}
            lockedByOtherTab={lockedByOtherTab}
            onStart={handleStartRun}
            onPause={() => orchestratorRef.current?.requestPause()}
            onResume={handleResumeRun}
            onStop={() => {
              orchestratorRef.current?.requestStop();
              void getDesktopAPI()?.workspace.killAll();
            }}
            onReset={handleResetRun}
          />
        )}

        {activeView === 'activity' && (
          <ActivityFeedView
            activeRun={activeRun}
            logs={logs}
            streamBuffer={streamBuffer}
            onReplayFromNode={handleReplayFromNode}
          />
        )}

        {activeView === 'explorer' && (
          <WorkspaceExplorerView
            artifacts={artifacts}
            activeRun={activeRun}
            logs={logs}
            previewUrl={previewUrl}
            terminalOutput={terminalOutput}
            onRunCommand={handleRunTerminalCommand}
            onBootAndRunWebContainer={handleBootAndRunWebContainer}
            onAddAnnotation={handleAddAnnotation}
          />
        )}

        {activeView === 'dashboard' && (
          <DashboardView
            factories={factories}
            activeFactory={activeFactory}
            onSelectFactory={(id) => setActiveFactoryId(id)}
            onCreateFactory={async () => {
              const f = {
                ...createDefaultFactory(`Factory ${factories.length + 1}`),
                ownerId: ownerScope,
              };
              await saveFactory(f);
              setFactories((prev) => [f, ...prev]);
              setActiveFactoryId(f.id);
              showToast(`Created "${f.name}"`);
            }}
            onCreateFromBlueprint={async (bpFactory) => {
              const owned = { ...bpFactory, ownerId: ownerScope };
              await saveFactory(owned);
              setFactories((prev) => [owned, ...prev]);
              setActiveFactoryId(owned.id);
              setActiveView('canvas');
              showToast(`Created "${owned.name}"`);
            }}
            onDuplicateFactory={async (orig) => {
              const dup: Factory = {
                ...structuredClone(orig),
                id: crypto.randomUUID(),
                ownerId: ownerScope,
                name: `${orig.name} (Copy)`,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              await saveFactory(dup);
              setFactories((prev) => [dup, ...prev]);
              setActiveFactoryId(dup.id);
              showToast(`Duplicated "${orig.name}"`);
            }}
            onDeleteFactory={async (id) => {
              await deleteFactory(id);
              const next = factories.filter((f) => f.id !== id);
              setFactories(next);
              if (activeFactoryId === id && next[0]) {
                setActiveFactoryId(next[0].id);
              }
            }}
            onImportedFactory={(imported) => {
              setFactories((prev) => [imported, ...prev]);
              setActiveFactoryId(imported.id);
            }}
            onUpdateFactory={handleUpdateFactory}
            runs={runs}
            logs={logs}
            pricing={pricing}
            onUpdatePricing={(next) => {
              setPricing(next);
              savePricingTable(next);
            }}
            onKeysChanged={() => setKeyVersion((v) => v + 1)}
            ownerId={ownerScope}
            initialTab={dashboardTab}
          />
        )}
        </Suspense>
      </div>

      <OnboardingModal
        open={showOnboarding}
        onClose={() => setShowOnboarding(false)}
        onGoToConnections={() => {
          setShowOnboarding(false);
          setDashboardTab('connections');
          setActiveView('dashboard');
        }}
        onTryDemo={() => {
          setShowOnboarding(false);
          setMode('demo');
        }}
      />

      <CeoInteractionModal
        interaction={activeRun?.pendingInteraction ?? null}
        artifacts={artifacts}
        onSaveArtifact={handleSaveArtifactInline}
        onApproveGate={() => void orchestratorRef.current?.resolveCeoGate('approve')}
        onRejectGate={(c) => void orchestratorRef.current?.resolveCeoGate('reject', c)}
        onResolveEscalation={(a, g) =>
          void orchestratorRef.current?.resolveEscalation(a, g)
        }
        onResolveLimit={(a) => void orchestratorRef.current?.resolveLimitReached(a)}
        onResolveModel={(p, m) =>
          void orchestratorRef.current?.resolveModelUnavailable(p, m)
        }
        onResolveCommand={(approved, allowNetwork) =>
          void orchestratorRef.current?.resolveCommandApproval(approved, allowNetwork)
        }
      />
      <AuthModal
        open={showAuthModal}
        onClose={() => {
          setShowAuthModal(false);
          setGuestMode(true);
          maybeOpenFirstTimeTutorial('guest');
        }}
        onSuccess={(user) => {
          setCurrentUser(user);
          setGuestMode(false);
          setShowAuthModal(false);
          showToast(`Signed in as ${user.name}`);
          maybeOpenFirstTimeTutorial(user.id);
        }}
      />

      <TutorialModal
        open={showTutorial}
        onClose={() => setShowTutorial(false)}
        onNavigateView={(v) => setActiveView(v)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-zinc-900 border border-indigo-500/40 text-zinc-100 text-xs shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
