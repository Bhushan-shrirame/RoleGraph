import { describe, expect, it } from 'vitest';
import { createInitialRunState, FactoryOrchestrator } from '../orchestrator';
import { VirtualWorkspaceRuntime } from '../../runtime/workspaceRuntime';
import { DEFAULT_PRICING_TABLE } from '../../llm/pricing';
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
