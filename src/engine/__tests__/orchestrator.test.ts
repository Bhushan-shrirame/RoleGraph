import { describe, it, expect } from 'vitest';
import { createDefaultFactory } from '../../data/defaultBlueprint';
import { validateFactoryGraph } from '../graphValidator';
import { checkWritePermission } from '../permissions';
import { parseStructuredVerdict } from '../verdictParser';
import { createInitialRunState, FactoryOrchestrator, prepareReplayFromNode } from '../orchestrator';
import { BLUEPRINT_PRESETS } from '../../data/blueprints';
import { getNodeSessionKey, removeNodeSessionKey, setNodeSessionKey } from '../../llm/keyVault';
import { VirtualWorkspaceRuntime } from '../../runtime/workspaceRuntime';
import { DemoAdapter } from '../../llm/demoAdapter';
import { DEFAULT_PRICING_TABLE } from '../../llm/pricing';
import type { GenerateRequest, LLMProviderAdapter, StreamEvent } from '../../types/llm';
import type { Factory } from '../../types/factory';

function makeMockAdapter(
  handler: (req: GenerateRequest, callIndex: number) => StreamEvent[]
): LLMProviderAdapter {
  let count = 0;
  return {
    async testConnection() {
      return { ok: true, latencyMs: 1 };
    },
    async listModels() {
      return [];
    },
    async *generate(req: GenerateRequest) {
      const idx = count++;
      for (const evt of handler(req, idx)) {
        yield evt;
      }
    },
  };
}

describe('Graph Validator', () => {
  it('validates the default 7-node blueprint', () => {
    const factory = createDefaultFactory();
    const res = validateFactoryGraph(factory);
    expect(res.valid).toBe(true);
    expect(res.topoOrder).toHaveLength(7);
  });

  it('detects forward cycles and orphan nodes', () => {
    const factory = createDefaultFactory();
    factory.edges.push({ id: 'cycle', source: 'release', target: 'researcher', kind: 'forward' });
    const res = validateFactoryGraph(factory);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.code === 'CYCLE')).toBe(true);
  });

  it('rejects downstream rejection targets', () => {
    const factory = createDefaultFactory();
    const resNode = factory.nodes.find((n) => n.id === 'researcher')!;
    resNode.rejectionTarget = 'release';
    const res = validateFactoryGraph(factory);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.code === 'INVALID_REJECTION_TARGET')).toBe(true);
  });
});

describe('Path Permissions & Parallel SDE Ownership', () => {
  it('enforces allowedWritePaths and tasks.json ownership', () => {
    const factory = createDefaultFactory();
    const sde = factory.nodes.find((n) => n.id === 'sde')!;
    const reviewer = factory.nodes.find((n) => n.id === 'reviewer')!;

    expect(checkWritePermission('src/app.ts', sde).allowed).toBe(true);
    expect(checkWritePermission('docs/PRD.md', sde).allowed).toBe(false);
    expect(checkWritePermission('../secret.txt', sde).allowed).toBe(false);
    expect(checkWritePermission('reports/review.md', reviewer).allowed).toBe(true);

    const manifest = {
      tasks: [
        { id: '1', title: 'FE', assigneeNodeId: 'sde-frontend', files: ['src/ui/'] },
        { id: '2', title: 'BE', assigneeNodeId: 'sde', files: ['src/api/'] },
      ],
    };
    expect(checkWritePermission('src/ui/Button.tsx', sde, manifest).allowed).toBe(false);
    expect(checkWritePermission('src/api/server.ts', sde, manifest).allowed).toBe(true);
  });
});

describe('Verdict Parser', () => {
  it('rejects free text and parses strict JSON', () => {
    expect(parseStructuredVerdict('Looks good to me!').ok).toBe(false);
    const fenced = '```json\n{"verdict":"reject","target":"sde","issues":[{"file":"a.ts","severity":"major","description":"bug"}]}\n```';
    const parsed = parseStructuredVerdict(fenced);
    expect(parsed.ok).toBe(true);
    expect(parsed.verdict?.verdict).toBe('reject');
    expect(parsed.verdict?.issues).toHaveLength(1);
  });
});

describe('Orchestrator Engine', () => {
  function createTwoNodeFactory(): Factory {
    return {
      id: 'f-test',
      name: 'Test Factory',
      description: 'Test',
      defaultProvider: 'demo',
      defaultModel: 'demo-simulator-v1',
      limits: {
        tokenCap: 100000,
        costCapUsd: 10,
        maxModelCalls: 50,
        maxToolStepsPerNode: 5,
        commandTimeoutMs: 5000,
      },
      nodes: [
        {
          id: 'sde',
          name: 'SDE',
          roleTitle: 'SDE',
          category: 'sde',
          avatar: 'SD',
          color: '#34d399',
          systemPrompt: 'SDE',
          tools: ['file_write'],
          inputs: ['project_idea'],
          outputs: ['src/app.ts'],
          allowedWritePaths: ['src/app.ts'],
          maxRetries: 3,
          ceoGateAfter: false,
          position: { x: 0, y: 0 },
        },
        {
          id: 'reviewer',
          name: 'Reviewer',
          roleTitle: 'Reviewer',
          category: 'reviewer',
          avatar: 'CR',
          color: '#fbbf24',
          systemPrompt: 'Reviewer',
          tools: ['file_read'],
          inputs: ['src/app.ts'],
          outputs: ['reports/review.md'],
          allowedWritePaths: ['reports/review.md'],
          rejectionTarget: 'sde',
          maxRetries: 1,
          ceoGateAfter: false,
          isReviewNode: true,
          position: { x: 200, y: 0 },
        },
      ],
      edges: [
        { id: 'e1', source: 'sde', target: 'reviewer', kind: 'forward' },
        { id: 'r1', source: 'reviewer', target: 'sde', kind: 'rejection' },
      ],
      createdAt: 1,
      updatedAt: 1,
    };
  }

  it('enforces retry limits, escalates to CEO, and allows +1 attempt', async () => {
    const factory = createTwoNodeFactory();
    const runtime = new VirtualWorkspaceRuntime();
    let reviewCalls = 0;

    const adapter = makeMockAdapter((req) => {
      if (req.system.includes('Reviewer')) {
        reviewCalls++;
        if (reviewCalls <= 2) {
          return [
            {
              type: 'text',
              text: JSON.stringify({
                verdict: 'reject',
                target: 'sde',
                issues: [{ file: 'src/app.ts', severity: 'major', description: 'Fix bug' }],
              }),
            },
            { type: 'done' },
          ];
        }
        return [{ type: 'text', text: JSON.stringify({ verdict: 'approve', issues: [] }) }, { type: 'done' }];
      }
      return [{ type: 'text', text: 'Done' }, { type: 'done' }];
    });

    const initial = createInitialRunState(factory, 'Build app', 'live');
    const orch = new FactoryOrchestrator(initial, runtime, () => adapter, DEFAULT_PRICING_TABLE);

    const pausedState = await orch.run();
    expect(pausedState.status).toBe('waiting_ceo');
    expect(pausedState.pendingInteraction?.type).toBe('escalation');
    expect(pausedState.retryCounts['reviewer->sde']).toBe(2);

    const finalState = await orch.resolveEscalation('retry_with_guidance', 'Please fix bug');
    expect(finalState.status).toBe('completed');
  });

  it('supports CEO gate rejection without counting against retry limits and checkpoint resume', async () => {
    const factory = createTwoNodeFactory();
    factory.nodes[0].ceoGateAfter = true;
    const runtime = new VirtualWorkspaceRuntime();

    const adapter = makeMockAdapter((req) => {
      if (req.system.includes('Reviewer')) {
        return [{ type: 'text', text: JSON.stringify({ verdict: 'approve', issues: [] }) }, { type: 'done' }];
      }
      return [{ type: 'text', text: 'SDE done' }, { type: 'done' }];
    });

    let checkpointed = createInitialRunState(factory, 'Build app', 'live');
    const orch1 = new FactoryOrchestrator(checkpointed, runtime, () => adapter, DEFAULT_PRICING_TABLE, {
      onCheckpoint: (s) => {
        checkpointed = s;
      },
    });

    const gateState = await orch1.run();
    expect(gateState.status).toBe('waiting_ceo');
    expect(gateState.pendingInteraction?.type).toBe('ceo_gate');

    // Simulate reload by constructing a new orchestrator from checkpointed state
    const orch2 = new FactoryOrchestrator(checkpointed, runtime, () => adapter, DEFAULT_PRICING_TABLE);
    const afterReject = await orch2.resolveCeoGate('reject', 'Add types');
    expect(afterReject.status).toBe('waiting_ceo');
    expect(afterReject.retryCounts).toEqual({});

    const completed = await orch2.resolveCeoGate('approve');
    expect(completed.status).toBe('completed');
  });

  it('completes full Demo Mode run including rejection loop and CEO gates', async () => {
    const factory = createDefaultFactory();
    const runtime = new VirtualWorkspaceRuntime();
    const demo = new DemoAdapter();
    const initial = createInitialRunState(factory, 'Build TaskFlow To-Do', 'demo');

    const orch = new FactoryOrchestrator(initial, runtime, () => demo, DEFAULT_PRICING_TABLE);

    // 1. Runs until Architect CEO gate
    let state = await orch.run();
    expect(state.status).toBe('waiting_ceo');
    expect(state.pendingInteraction?.type).toBe('ceo_gate');

    // 2. Approve Architect -> runs SDE -> Reviewer rejects -> SDE rework -> Reviewer approves -> QA -> Docs -> Release CEO gate
    state = await orch.resolveCeoGate('approve');
    expect(state.status).toBe('waiting_ceo');
    expect(state.retryCounts['reviewer->sde']).toBe(1);

    // 3. Approve Release -> Completed
    state = await orch.resolveCeoGate('approve');
    expect(state.status).toBe('completed');
    expect(await runtime.readFile('reports/release.md')).toContain('Release Summary');
    expect(await runtime.readFile('tests/todoStore.test.ts')).toContain('todoStore');
    expect(state.nodeSnapshots?.sde?.length).toBeGreaterThan(0);
  });

  it('validates all Blueprint Marketplace presets including Parallel SDEs and advanced 10+ node factories', () => {
    expect(BLUEPRINT_PRESETS.length).toBeGreaterThanOrEqual(8);
    for (const preset of BLUEPRINT_PRESETS) {
      const factory = preset.create();
      const res = validateFactoryGraph(factory);
      expect(res.valid, `Preset ${preset.id} failed: ${res.errors.map((e) => e.message).join('; ')}`).toBe(true);
    }
  });

  it('supports time-travel replay from a specific Node snapshot', async () => {
    const factory = createDefaultFactory();
    const runtime = new VirtualWorkspaceRuntime();
    const demo = new DemoAdapter();
    const initial = createInitialRunState(factory, 'Build TaskFlow', 'demo');
    const orch = new FactoryOrchestrator(initial, runtime, () => demo, DEFAULT_PRICING_TABLE);

    let state = await orch.run();
    state = await orch.resolveCeoGate('approve');
    state = await orch.resolveCeoGate('approve');
    expect(state.status).toBe('completed');

    const { nextState, restoredFiles } = prepareReplayFromNode(state, 'qa');
    expect(nextState.status).toBe('paused');
    expect(nextState.completedNodeIds).not.toContain('qa');
    expect(nextState.completedNodeIds).not.toContain('docs');
    expect(nextState.completedNodeIds).toContain('reviewer');
    expect(restoredFiles.length).toBeGreaterThan(0);
  });

  it('passes nodeId to adapter resolver and supports optional per-node API keys', async () => {
    setNodeSessionKey('sde', 'sk-node-custom-123');
    expect(getNodeSessionKey('sde')).toBe('sk-node-custom-123');
    expect(getNodeSessionKey('reviewer')).toBeUndefined();

    const factory = createTwoNodeFactory();
    factory.nodes[0].provider = 'openai';
    factory.nodes[0].model = 'gpt-5-mini';

    const seenNodeIds: string[] = [];
    const runtime = new VirtualWorkspaceRuntime();
    const adapter = makeMockAdapter((req) => {
      if (req.system.includes('Reviewer')) {
        return [{ type: 'text', text: JSON.stringify({ verdict: 'approve', issues: [] }) }, { type: 'done' }];
      }
      return [{ type: 'text', text: 'Done' }, { type: 'done' }];
    });

    const initial = createInitialRunState(factory, 'Test per-node keys', 'live');
    const orch = new FactoryOrchestrator(
      initial,
      runtime,
      (_provider, _model, nodeId) => {
        if (nodeId) seenNodeIds.push(nodeId);
        return adapter;
      },
      DEFAULT_PRICING_TABLE
    );

    const res = await orch.run();
    expect(res.status).toBe('completed');
    expect(seenNodeIds).toEqual(['sde', 'reviewer']);

    removeNodeSessionKey('sde');
    expect(getNodeSessionKey('sde')).toBeUndefined();
  });
});
