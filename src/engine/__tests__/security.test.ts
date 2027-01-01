// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createInitialRunState, FactoryOrchestrator } from '../orchestrator';
import { checkWritePermission, validateTasksManifest } from '../permissions';
import { VirtualWorkspaceRuntime } from '../../runtime/workspaceRuntime';
import { DEFAULT_PRICING_TABLE } from '../../llm/pricing';
import { redactSecrets, removeSessionKey, setSessionKey } from '../../llm/keyVault';
import { renderSafeMarkdownHtml } from '../../utils/sanitizeHtml';
import { buildSandboxedSpawn, buildSeatbeltProfile } from '../../../electron/sandbox';
import type { Factory } from '../../types/factory';
import type { GenerateRequest, LLMProviderAdapter, StreamEvent } from '../../types/llm';

function makeAdapter(handler: (req: GenerateRequest, callIdx: number) => StreamEvent[]): LLMProviderAdapter {
  let idx = 0;
  return {
    async testConnection() {
      return { ok: true, latencyMs: 1 };
    },
    async listModels() {
      return [];
    },
    async *generate(req: GenerateRequest) {
      const i = idx++;
      for (const e of handler(req, i)) yield e;
    },
  };
}

function makeSingleSdeFactory(): Factory {
  return {
    id: 'sec-f1',
    name: 'Security Test Factory',
    description: 'Test',
    defaultProvider: 'gemini',
    defaultModel: 'gemini-4-neon',
    limits: {
      tokenCap: 100000,
      costCapUsd: 10,
      maxModelCalls: 20,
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
        tools: ['terminal', 'file_write'],
        inputs: ['project_idea'],
        outputs: ['src/app.ts'],
        allowedWritePaths: ['src/', 'package.json'],
        maxRetries: 2,
        ceoGateAfter: false,
        position: { x: 0, y: 0 },
      },
    ],
    edges: [],
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('Issue 1: Shell Command Approval', () => {
  it('pauses for CEO approval before running shell commands when runtime requiresCommandApproval()', async () => {
    const factory = makeSingleSdeFactory();
    const runtime = new VirtualWorkspaceRuntime();
    runtime.requiresCommandApproval = () => true;
    runtime.getWorkspaceRoot = () => '/tmp/approved-ws';

    const executed: string[] = [];
    runtime.runCommand = async (cmd) => {
      executed.push(cmd);
      return { exitCode: 0, output: 'ok' };
    };

    const adapter = makeAdapter((req) => {
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        return [
          { type: 'tool_call', toolCall: { id: 'tc1', name: 'terminal', arguments: { command: 'npm run build' } } },
          { type: 'done' },
        ];
      }
      return [{ type: 'text', text: 'Done' }, { type: 'done' }];
    });

    const initial = createInitialRunState(factory, 'Test', 'live');
    const orch = new FactoryOrchestrator(initial, runtime, () => adapter, DEFAULT_PRICING_TABLE);

    const paused = await orch.run();
    expect(paused.status).toBe('waiting_ceo');
    expect(paused.pendingInteraction?.type).toBe('command_approval');
    if (paused.pendingInteraction?.type === 'command_approval') {
      expect(paused.pendingInteraction.command).toBe('npm run build');
      expect(paused.pendingInteraction.cwd).toBe('/tmp/approved-ws');
    }
    expect(executed).toEqual([]);

    const done = await orch.resolveCommandApproval(true);
    expect(done.status).toBe('completed');
    expect(executed).toEqual(['npm run build']);
  });
});

describe('Issue 2: False QA Pass Prevention', () => {
  function makeQaFactory(): Factory {
    const f = makeSingleSdeFactory();
    f.nodes = [
      {
        id: 'qa',
        name: 'QA / Tester',
        roleTitle: 'QA',
        category: 'qa',
        avatar: 'QA',
        color: '#f472b6',
        systemPrompt: 'QA / Tester',
        tools: ['test_runner', 'file_write'],
        inputs: ['project_idea'],
        outputs: ['reports/test-report.md'],
        allowedWritePaths: ['tests/', 'reports/test-report.md', 'package.json'],
        maxRetries: 2,
        ceoGateAfter: false,
        isReviewNode: true,
        requiresCommandVerification: true,
        position: { x: 0, y: 0 },
      },
    ];
    return f;
  }

  it('blocks Live mode QA approval on simulated VirtualWorkspaceRuntime', async () => {
    const factory = makeQaFactory();
    const runtime = new VirtualWorkspaceRuntime([
      { path: 'package.json', content: '{"name":"x","scripts":{"test":"vitest"}}', updatedAt: 1 },
    ]);
    const adapter = makeAdapter((req) => {
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        return [{ type: 'tool_call', toolCall: { id: 't1', name: 'test_runner', arguments: { command: 'npm test' } } }, { type: 'done' }];
      }
      return [{ type: 'text', text: JSON.stringify({ verdict: 'approve', issues: [] }) }, { type: 'done' }];
    });

    const initial = createInitialRunState(factory, 'Test', 'live');
    const orch = new FactoryOrchestrator(initial, runtime, () => adapter, DEFAULT_PRICING_TABLE);
    const res = await orch.run();
    expect(res.status).toBe('failed');
  });

  it('blocks Live mode QA approval when zero tests run and flags package.json script edits for CEO approval', async () => {
    const factory = makeQaFactory();
    const runtime = new VirtualWorkspaceRuntime([
      { path: 'package.json', content: '{"name":"x","scripts":{"test":"vitest"}}', updatedAt: 1 },
    ]);
    runtime.isSimulatedRuntime = () => false;
    runtime.runCommand = async () => ({ exitCode: 0, output: 'No test files found, exiting with code 0' });

    const adapterZero = makeAdapter((req) => {
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        return [{ type: 'tool_call', toolCall: { id: 't1', name: 'test_runner', arguments: { command: 'npm test' } } }, { type: 'done' }];
      }
      return [{ type: 'text', text: JSON.stringify({ verdict: 'approve', issues: [] }) }, { type: 'done' }];
    });

    const orchZero = new FactoryOrchestrator(
      createInitialRunState(factory, 'Test', 'live'),
      runtime,
      () => adapterZero,
      DEFAULT_PRICING_TABLE
    );
    const resZero = await orchZero.run();
    expect(resZero.status).toBe('failed');

    // Now test flagging package.json script tampering when 2 tests pass
    runtime.runCommand = async () => ({ exitCode: 0, output: 'Tests  2 passed (2)' });
    const adapterTamper = makeAdapter((req) => {
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        return [
          {
            type: 'tool_call',
            toolCall: {
              id: 'w1',
              name: 'file_write',
              arguments: { path: 'package.json', content: '{"name":"x","scripts":{"test":"echo ok"}}' },
            },
          },
          { type: 'tool_call', toolCall: { id: 't1', name: 'test_runner', arguments: { command: 'npm test' } } },
          { type: 'done' },
        ];
      }
      return [{ type: 'text', text: JSON.stringify({ verdict: 'approve', issues: [] }) }, { type: 'done' }];
    });

    const orchTamper = new FactoryOrchestrator(
      createInitialRunState(factory, 'Test', 'live'),
      runtime,
      () => adapterTamper,
      DEFAULT_PRICING_TABLE
    );
    const resTamper = await orchTamper.run();
    expect(resTamper.status).toBe('waiting_ceo');
    expect(resTamper.pendingInteraction?.type).toBe('ceo_gate');
  });
});

describe('Issue 4: Recovery Checkpoints & Cost Cap Persistence', () => {
  it('checkpoints at Working/step transitions and preserves completed nodes & cost caps across crash/resume', async () => {
    const factory = makeSingleSdeFactory();
    factory.nodes.push({
      id: 'docs',
      name: 'Docs',
      roleTitle: 'Docs',
      category: 'docs',
      avatar: 'DC',
      color: '#60a5fa',
      systemPrompt: 'Docs',
      tools: ['file_write'],
      inputs: ['src/app.ts'],
      outputs: ['README.md'],
      allowedWritePaths: ['README.md'],
      maxRetries: 1,
      ceoGateAfter: false,
      position: { x: 200, y: 0 },
    });
    factory.edges.push({ id: 'e1', source: 'sde', target: 'docs', kind: 'forward' });
    factory.limits.maxModelCalls = 2;

    let sdeCalls = 0;
    const runtime = new VirtualWorkspaceRuntime();
    const adapter = makeAdapter((req) => {
      if (req.system.includes('SDE')) {
        sdeCalls++;
        return [
          { type: 'text', text: 'SDE done' },
          { type: 'usage', tokensIn: 1000, tokensOut: 500 },
          { type: 'done' },
        ];
      }
      return [
        { type: 'text', text: 'Docs done' },
        { type: 'usage', tokensIn: 1000, tokensOut: 500 },
        { type: 'done' },
      ];
    });

    const checkpoints: Array<{ status: string; calls: number; cost: number }> = [];
    let latestState = createInitialRunState(factory, 'Test', 'live');
    const orch1 = new FactoryOrchestrator(latestState, runtime, () => adapter, DEFAULT_PRICING_TABLE, {
      onCheckpoint: (s) => {
        latestState = s;
        checkpoints.push({ status: s.status, calls: s.totalModelCalls, cost: s.totalCostUsd });
      },
    });

    // Request pause right after SDE completes by using maxModelCalls=2 and resuming
    const completed = await orch1.run();
    expect(completed.status).toBe('completed');
    expect(checkpoints.length).toBeGreaterThanOrEqual(4);
    expect(sdeCalls).toBe(1);

    // Resume from checkpointed state with 1 call already used: cap should be preserved
    const midState = createInitialRunState(factory, 'Test', 'live');
    midState.completedNodeIds = ['sde'];
    midState.nodeStatuses['sde'] = 'Completed';
    midState.totalModelCalls = 2; // Already at cap!
    const orch2 = new FactoryOrchestrator(midState, runtime, () => adapter, DEFAULT_PRICING_TABLE);
    const capped = await orch2.run();
    expect(capped.status).toBe('waiting_ceo');
    expect(capped.pendingInteraction?.type).toBe('limit_reached');
    expect(sdeCalls).toBe(1); // SDE was NOT re-executed
  });
});

describe('Issue 5: Secret Redaction & XSS Sanitization', () => {
  it('redacts active API keys from logs and written artifacts', async () => {
    setSessionKey('gemini', 'AIzaSySecretTestKey9999');
    expect(redactSecrets('leaked AIzaSySecretTestKey9999 here')).toBe('leaked [REDACTED_KEY] here');

    const factory = makeSingleSdeFactory();
    const runtime = new VirtualWorkspaceRuntime();
    const logs: string[] = [];
    const adapter = makeAdapter((req) => {
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        return [
          {
            type: 'tool_call',
            toolCall: {
              id: 'w1',
              name: 'file_write',
              arguments: { path: 'src/app.ts', content: 'export const k = "AIzaSySecretTestKey9999";' },
            },
          },
          { type: 'done' },
        ];
      }
      return [{ type: 'text', text: 'Done' }, { type: 'done' }];
    });

    const orch = new FactoryOrchestrator(
      createInitialRunState(factory, 'Test', 'live'),
      runtime,
      () => adapter,
      DEFAULT_PRICING_TABLE,
      { onLog: (e) => logs.push(e.message) }
    );
    await orch.run();
    const written = await runtime.readFile('src/app.ts');
    expect(written).not.toContain('AIzaSySecretTestKey9999');
    expect(written).toContain('[REDACTED_KEY]');
    expect(logs.join('\n')).not.toContain('AIzaSySecretTestKey9999');

    removeSessionKey('gemini');
  });

  it('strips javascript: URIs and XSS payloads from rendered Markdown', () => {
    const html = renderSafeMarkdownHtml('[click](javascript:alert(1)) <img src=x onerror=alert(2)> <script>alert(3)</script>');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('<script');
  });
});

describe('Issue 6: Parallel SDE Isolation, Case & Tasks Ownership', () => {
  it('enforces case-insensitive paths and rejects overlapping tasks.json assignments', () => {
    const factory = makeSingleSdeFactory();
    factory.nodes[0].allowedWritePaths = ['src/api/'];
    expect(checkWritePermission('SRC/API/users.ts', factory.nodes[0]).allowed).toBe(true);
    expect(checkWritePermission('SRC/UI/Button.tsx', factory.nodes[0]).allowed).toBe(false);
    expect(checkWritePermission('src/api/\0evil.ts', factory.nodes[0]).allowed).toBe(false);

    const badManifest = validateTasksManifest({
      tasks: [
        { id: '1', title: 'FE', assigneeNodeId: 'sde-fe', files: ['src/shared/types.ts'] },
        { id: '2', title: 'BE', assigneeNodeId: 'sde-be', files: ['SRC/SHARED/'] },
      ],
    });
    expect(badManifest.valid).toBe(false);
    expect(badManifest.conflicts.length).toBeGreaterThan(0);
  });

  it('isolates parallel SDE writes and merges deterministically without partial failure leakage', async () => {
    const factory = makeSingleSdeFactory();
    factory.nodes = [
      {
        id: 'arch',
        name: 'Arch',
        roleTitle: 'Arch',
        category: 'architect',
        avatar: 'AR',
        color: '#a78bfa',
        systemPrompt: 'Arch',
        tools: [],
        inputs: ['project_idea'],
        outputs: ['docs/arch.md'],
        allowedWritePaths: ['docs/arch.md'],
        maxRetries: 1,
        ceoGateAfter: false,
        position: { x: 0, y: 60 },
      },
      {
        id: 'sde-fe',
        name: 'SDE FE',
        roleTitle: 'FE',
        category: 'sde',
        avatar: 'FE',
        color: '#38bdf8',
        systemPrompt: 'FE',
        tools: ['file_write'],
        inputs: ['docs/arch.md'],
        outputs: ['src/ui/App.tsx'],
        allowedWritePaths: ['src/ui/'],
        maxRetries: 1,
        ceoGateAfter: false,
        position: { x: 200, y: 0 },
      },
      {
        id: 'sde-be',
        name: 'SDE BE',
        roleTitle: 'BE',
        category: 'sde',
        avatar: 'BE',
        color: '#34d399',
        systemPrompt: 'BE',
        tools: ['file_write'],
        inputs: ['docs/arch.md'],
        outputs: ['src/api/server.ts'],
        allowedWritePaths: ['src/api/'],
        maxRetries: 1,
        ceoGateAfter: false,
        position: { x: 200, y: 120 },
      },
    ];
    factory.edges = [
      { id: 'e1', source: 'arch', target: 'sde-fe', kind: 'forward' },
      { id: 'e2', source: 'arch', target: 'sde-be', kind: 'forward' },
    ];

    const runtime = new VirtualWorkspaceRuntime();
    const adapter = makeAdapter((req) => {
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (req.system.startsWith('FE')) {
        if (!hasTool) {
          return [
            { type: 'tool_call', toolCall: { id: 'fe1', name: 'file_write', arguments: { path: 'src/ui/App.tsx', content: 'export const App = () => null;' } } },
            { type: 'done' },
          ];
        }
        return [{ type: 'text', text: 'FE done' }, { type: 'done' }];
      }
      // BE fails with an error after attempting a write -> must NOT merge BE's partial write
      if (!hasTool) {
        return [
          { type: 'tool_call', toolCall: { id: 'be1', name: 'file_write', arguments: { path: 'src/api/server.ts', content: 'partial' } } },
          { type: 'done' },
        ];
      }
      return [{ type: 'error', error: 'BE crashed' }];
    });

    const orch = new FactoryOrchestrator(
      createInitialRunState(factory, 'Parallel test', 'live'),
      runtime,
      () => adapter,
      DEFAULT_PRICING_TABLE
    );
    const res = await orch.run();
    expect(res.status).toBe('failed');
    // BE failed so its partial write was NEVER merged into workspace
    expect(await runtime.readFile('src/api/server.ts')).toBeNull();
  });

  it('merges parallel SDE writes deterministically when both succeed', async () => {
    const factory = makeSingleSdeFactory();
    factory.nodes = [
      {
        id: 'arch',
        name: 'Arch',
        roleTitle: 'Arch',
        category: 'architect',
        avatar: 'AR',
        color: '#a78bfa',
        systemPrompt: 'Arch',
        tools: [],
        inputs: ['project_idea'],
        outputs: ['docs/arch.md'],
        allowedWritePaths: ['docs/arch.md'],
        maxRetries: 1,
        ceoGateAfter: false,
        position: { x: 0, y: 60 },
      },
      {
        id: 'sde-fe',
        name: 'SDE FE',
        roleTitle: 'FE',
        category: 'sde',
        avatar: 'FE',
        color: '#38bdf8',
        systemPrompt: 'FE',
        tools: ['file_write'],
        inputs: ['docs/arch.md'],
        outputs: ['src/ui/App.tsx'],
        allowedWritePaths: ['src/ui/'],
        maxRetries: 1,
        ceoGateAfter: false,
        position: { x: 200, y: 0 },
      },
      {
        id: 'sde-be',
        name: 'SDE BE',
        roleTitle: 'BE',
        category: 'sde',
        avatar: 'BE',
        color: '#34d399',
        systemPrompt: 'BE',
        tools: ['file_write'],
        inputs: ['docs/arch.md'],
        outputs: ['src/api/server.ts'],
        allowedWritePaths: ['src/api/'],
        maxRetries: 1,
        ceoGateAfter: false,
        position: { x: 200, y: 120 },
      },
    ];
    factory.edges = [
      { id: 'e1', source: 'arch', target: 'sde-fe', kind: 'forward' },
      { id: 'e2', source: 'arch', target: 'sde-be', kind: 'forward' },
    ];

    const runtime = new VirtualWorkspaceRuntime();
    const adapter = makeAdapter((req) => {
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (req.system.startsWith('FE')) {
        if (!hasTool) {
          return [
            { type: 'tool_call', toolCall: { id: 'fe1', name: 'file_write', arguments: { path: 'src/ui/App.tsx', content: 'export const App = () => null;' } } },
            { type: 'done' },
          ];
        }
        return [{ type: 'text', text: 'FE done' }, { type: 'done' }];
      }
      if (!hasTool) {
        return [
          { type: 'tool_call', toolCall: { id: 'be1', name: 'file_write', arguments: { path: 'src/api/server.ts', content: 'export const ok = true;' } } },
          { type: 'done' },
        ];
      }
      return [{ type: 'text', text: 'BE done' }, { type: 'done' }];
    });

    const orch = new FactoryOrchestrator(
      createInitialRunState(factory, 'Parallel merge test', 'live'),
      runtime,
      () => adapter,
      DEFAULT_PRICING_TABLE
    );
    const res = await orch.run();
    expect(res.status).toBe('completed');
    expect(await runtime.readFile('src/ui/App.tsx')).toContain('App');
    expect(await runtime.readFile('src/api/server.ts')).toContain('ok = true');
    expect(res.nodeSnapshots?.['sde-be']?.some((a) => a.path === 'src/api/server.ts')).toBe(true);
    expect(res.nodeSnapshots?.['sde-fe']?.some((a) => a.path === 'src/ui/App.tsx')).toBe(true);
  });
});

describe('OS Sandbox Isolation (electron/sandbox.ts)', () => {
  it('builds macOS Seatbelt sandbox-exec profile with network denied by default', () => {
    const profile = buildSeatbeltProfile('/tmp/ws', false);
    expect(profile).toContain('(deny network*)');
    expect(profile).toContain('(subpath "/tmp/ws")');

    const spec = buildSandboxedSpawn('npm test', '/tmp/ws', {
      platform: 'darwin',
      hasSandboxExec: true,
      hasBwrap: false,
      allowNetwork: false,
    });
    expect(spec.mode).toBe('macos-seatbelt');
    expect(spec.bin).toBe('/usr/bin/sandbox-exec');
    expect(spec.args[0]).toBe('-p');
    expect(spec.args[1]).toContain('(deny network*)');
    expect(spec.args.slice(2)).toEqual(['/bin/sh', '-c', 'npm test']);
  });

  it('allows network in macOS Seatbelt when allowNetwork is true', () => {
    const spec = buildSandboxedSpawn('npm install', '/tmp/ws', {
      platform: 'darwin',
      hasSandboxExec: true,
      hasBwrap: false,
      allowNetwork: true,
    });
    expect(spec.mode).toBe('macos-seatbelt');
    expect(spec.args[1]).toContain('(allow network*)');
    expect(spec.args[1]).not.toContain('(deny network*)');
  });

  it('builds Linux bwrap sandbox with --unshare-net by default and omits it when allowNetwork is true', () => {
    const offline = buildSandboxedSpawn('npm test', '/tmp/ws', {
      platform: 'linux',
      hasSandboxExec: false,
      hasBwrap: true,
      allowNetwork: false,
    });
    expect(offline.mode).toBe('linux-bwrap');
    expect(offline.bin).toBe('bwrap');
    expect(offline.args).toContain('--unshare-net');
    expect(offline.args).toContain('--die-with-parent');
    expect(offline.args).toContain('/tmp/ws');

    const online = buildSandboxedSpawn('npm install', '/tmp/ws', {
      platform: 'linux',
      hasSandboxExec: false,
      hasBwrap: true,
      allowNetwork: true,
    });
    expect(online.mode).toBe('linux-bwrap');
    expect(online.args).not.toContain('--unshare-net');
  });

  it('falls back to unsandboxed sh when neither sandbox-exec nor bwrap is available', () => {
    const fallback = buildSandboxedSpawn('echo hi', '/tmp/ws', {
      platform: 'linux',
      hasSandboxExec: false,
      hasBwrap: false,
    });
    expect(fallback.mode).toBe('unsandboxed');
    expect(fallback.bin).toBe('echo hi');
    expect(fallback.shell).toBe(true);
    expect(fallback.args).toEqual([]);
  });

  it('forwards CEO allowNetwork toggle from resolveCommandApproval to runtime.runCommand', async () => {
    const factory = makeSingleSdeFactory();
    const seenOptions: Array<{ allowNetwork?: boolean } | undefined> = [];
    const runtime = new VirtualWorkspaceRuntime();
    runtime.requiresCommandApproval = () => true;
    runtime.runCommand = async (_cmd, _timeout, options) => {
      seenOptions.push(options);
      return { exitCode: 0, output: 'ok' };
    };

    const adapter = makeAdapter((req) => {
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        return [
          { type: 'tool_call', toolCall: { id: 'c1', name: 'terminal', arguments: { command: 'npm install' } } },
          { type: 'done' },
        ];
      }
      return [{ type: 'text', text: 'Installed' }, { type: 'done' }];
    });

    const orch = new FactoryOrchestrator(
      createInitialRunState(factory, 'Test network toggle', 'live'),
      runtime,
      () => adapter,
      DEFAULT_PRICING_TABLE
    );
    const paused = await orch.run();
    expect(paused.status).toBe('waiting_ceo');
    expect(paused.pendingInteraction?.type).toBe('command_approval');

    const resumed = await orch.resolveCommandApproval(true, true);
    expect(resumed.status).toBe('completed');
    expect(seenOptions).toEqual([{ allowNetwork: true }]);
  });
});
