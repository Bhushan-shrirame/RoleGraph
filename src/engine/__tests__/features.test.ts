// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildSandboxedSpawn } from '../../../electron/sandbox';
import { createInitialRunState, FactoryOrchestrator } from '../orchestrator';
import { loadFactoryMemory, saveFactoryMemory } from '../projectMemory';
import { VirtualWorkspaceRuntime } from '../../runtime/workspaceRuntime';
import { DEFAULT_PRICING_TABLE } from '../../llm/pricing';
import { buildSignedAuditTrail } from '../../storage/auditTrail';
import type { Factory } from '../../types/factory';
import type { GenerateRequest, LLMProviderAdapter, StreamEvent } from '../../types/llm';

function makeAdapter(
  handler: (req: GenerateRequest, callIdx: number) => StreamEvent[]
): LLMProviderAdapter {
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

describe('Advanced Features', () => {
  it('builds Docker sandbox command with --network=none by default and omits it when allowNetwork is true', () => {
    const offline = buildSandboxedSpawn('npm test', '/tmp/ws', {
      preferDocker: true,
      hasDocker: true,
      allowNetwork: false,
    });
    expect(offline.mode).toBe('docker');
    expect(offline.bin).toBe('docker');
    expect(offline.args).toContain('--network=none');
    expect(offline.args).toContain('/tmp/ws:/workspace');

    const online = buildSandboxedSpawn('npm install', '/tmp/ws', {
      preferDocker: true,
      hasDocker: true,
      allowNetwork: true,
    });
    expect(online.mode).toBe('docker');
    expect(online.args).not.toContain('--network=none');
  });

  it('skips downstream node when conditional edge evaluates to false and runs when true', async () => {
    const factory: Factory = {
      id: 'cond-factory',
      name: 'Conditional Factory',
      description: 'Test',
      defaultProvider: 'gemini',
      defaultModel: 'gemini-4-neon',
      limits: {
        tokenCap: 100000,
        costCapUsd: 5,
        maxModelCalls: 10,
        maxToolStepsPerNode: 4,
        commandTimeoutMs: 5000,
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
      nodes: [
        {
          id: 'sde',
          name: 'SDE',
          roleTitle: 'SDE',
          category: 'sde',
          avatar: 'SD',
          color: '#38bdf8',
          systemPrompt: 'Write code',
          tools: ['file_write'],
          inputs: [],
          outputs: ['src/ui.ts'],
          allowedWritePaths: ['src/'],
          maxRetries: 1,
          ceoGateAfter: false,
          position: { x: 0, y: 0 },
        },
        {
          id: 'sec',
          name: 'Security',
          roleTitle: 'Security',
          category: 'reviewer',
          avatar: 'SC',
          color: '#f43f5e',
          systemPrompt: 'Audit auth',
          tools: ['file_read'],
          inputs: [],
          outputs: [],
          allowedWritePaths: [],
          maxRetries: 1,
          ceoGateAfter: false,
          position: { x: 200, y: 0 },
        },
      ],
      edges: [
        {
          id: 'e1',
          source: 'sde',
          target: 'sec',
          kind: 'forward',
          condition: { type: 'path_changed', pattern: 'src/auth/' },
        },
      ],
    };

    let secCalled = false;
    const runtime = new VirtualWorkspaceRuntime();
    const adapter = makeAdapter((req) => {
      if (req.system.includes('Audit auth')) {
        secCalled = true;
        return [{ type: 'text', text: 'Audited' }, { type: 'done' }];
      }
      const hasTool = req.messages.some((m) => m.role === 'tool');
      if (!hasTool) {
        return [
          {
            type: 'tool_call',
            toolCall: {
              id: 'w1',
              name: 'file_write',
              arguments: { path: 'src/ui.ts', content: 'export const x = 1;' },
            },
          },
          { type: 'done' },
        ];
      }
      return [{ type: 'text', text: 'Done' }, { type: 'done' }];
    });

    const orch = new FactoryOrchestrator(
      createInitialRunState(factory, 'UI only change', 'live'),
      runtime,
      () => adapter,
      DEFAULT_PRICING_TABLE
    );
    const res = await orch.run();
    expect(res.status).toBe('completed');
    expect(secCalled).toBe(false);
    expect(res.nodeStatuses['sec']).toBe('Completed');
  });

  it('seeds persistent project memory (docs/memory.md) into workspace and prompts', async () => {
    saveFactoryMemory('mem-factory', 'Always use strict TypeScript and Vitest.');
    expect(loadFactoryMemory('mem-factory')).toContain('strict TypeScript');

    const factory: Factory = {
      id: 'mem-factory',
      name: 'Memory Factory',
      description: 'Test',
      defaultProvider: 'gemini',
      defaultModel: 'gemini-4-neon',
      limits: {
        tokenCap: 100000,
        costCapUsd: 5,
        maxModelCalls: 10,
        maxToolStepsPerNode: 4,
        commandTimeoutMs: 5000,
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
      nodes: [
        {
          id: 'sde',
          name: 'SDE',
          roleTitle: 'SDE',
          category: 'sde',
          avatar: 'SD',
          color: '#38bdf8',
          systemPrompt: 'Write code',
          tools: ['file_read'],
          inputs: [],
          outputs: [],
          allowedWritePaths: [],
          maxRetries: 1,
          ceoGateAfter: false,
          position: { x: 0, y: 0 },
        },
      ],
      edges: [],
    };

    let sawMemoryInPrompt = false;
    const runtime = new VirtualWorkspaceRuntime();
    const adapter = makeAdapter((req) => {
      if (req.messages.some((m) => m.content.includes('Always use strict TypeScript'))) {
        sawMemoryInPrompt = true;
      }
      return [{ type: 'text', text: 'Done' }, { type: 'done' }];
    });

    const orch = new FactoryOrchestrator(
      createInitialRunState(factory, 'Test memory', 'live'),
      runtime,
      () => adapter,
      DEFAULT_PRICING_TABLE
    );
    const res = await orch.run();
    expect(res.status).toBe('completed');
    expect(sawMemoryInPrompt).toBe(true);
    expect(await runtime.readFile('docs/memory.md')).toContain('strict TypeScript');
  });

  it('builds signed SHA-256 audit trail for run artifacts', async () => {
    const factory: Factory = {
      id: 'audit-factory',
      name: 'Audit Factory',
      description: 'Test',
      defaultProvider: 'demo',
      defaultModel: 'demo-sim',
      limits: {
        tokenCap: 100000,
        costCapUsd: 5,
        maxModelCalls: 10,
        maxToolStepsPerNode: 4,
        commandTimeoutMs: 5000,
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
      nodes: [],
      edges: [],
    };
    const run = createInitialRunState(factory, 'Audit test', 'demo');
    const trail = await buildSignedAuditTrail(
      run,
      [],
      [{ path: 'src/index.ts', content: 'export const ok = true;', updatedAt: Date.now() }]
    );
    expect(trail.schema).toBe('rolegraph-audit-trail/v1');
    expect(trail.artifacts[0]?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(trail.manifestSha256).toMatch(/^[a-f0-9]{64}$/);
  });
});
