import type {
  ConnectionResult,
  GenerateRequest,
  LLMProviderAdapter,
  ModelInfo,
  StreamEvent,
} from '../types/llm';

/**
 * Simulated offline adapter for Demo Mode.
 * Makes zero network calls and replays a realistic multi-node software factory run,
 * including tool calls, a Code Reviewer -> SDE rejection loop, and CEO gates.
 */
export class DemoAdapter implements LLMProviderAdapter {
  private sdeAttempts = 0;
  private reviewerAttempts = 0;

  async testConnection(): Promise<ConnectionResult> {
    return { ok: true, latencyMs: 1, modelsCount: 1 };
  }

  async listModels(): Promise<ModelInfo[]> {
    return [
      {
        id: 'demo-simulator-v1',
        displayName: 'Demo Simulator (Offline)',
        provider: 'demo',
        description: 'Simulated software factory run — no network calls.',
      },
    ];
  }

  private detectRole(system: string): string {
    const s = system.toLowerCase();
    if (s.startsWith('you are the researcher')) return 'researcher';
    if (s.startsWith('you are the architect')) return 'architect';
    if (s.startsWith('you are the code reviewer')) return 'reviewer';
    if (s.startsWith('you are the qa')) return 'qa';
    if (s.startsWith('you are the technical writer')) return 'docs';
    if (s.startsWith('you are the release manager')) return 'release';
    return 'sde';
  }

  async *generate(req: GenerateRequest): AsyncIterable<StreamEvent> {
    if (req.signal.aborted) {
      yield { type: 'error', error: 'Aborted' };
      return;
    }

    // Small simulated delay
    await new Promise((r) => setTimeout(r, 120));

    const role = this.detectRole(req.system);
    const hasToolResults = req.messages.some((m) => m.role === 'tool');

    if (role === 'researcher') {
      if (!hasToolResults) {
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'docs/research.md',
              content: `# Research Report (Simulated Demo)\n\n## Project Scope\nBuild a clean, type-safe TypeScript To-Do application ("TaskFlow") with Vitest unit tests.\n\n## Recommendations\n- Use pure TypeScript state helpers in \`src/todoStore.ts\` for testability.\n- Validate and trim task titles to prevent empty entries.\n- Include Vitest for fast automated verification.\n`,
            },
          },
        };
      } else {
        yield { type: 'text', text: 'Completed research and saved `docs/research.md`.' };
      }
    } else if (role === 'architect') {
      if (!hasToolResults) {
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'docs/PRD.md',
              content: `# Product Requirements Document — TaskFlow\n\n## Goals\n- Add, toggle, filter, and delete tasks.\n- Reject empty or whitespace-only titles.\n- Persist tasks cleanly in memory / localStorage.\n`,
            },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'docs/architecture.md',
              content: `# Architecture\n\n- \`src/todoStore.ts\`: Pure state management functions (\`addTodo\`, \`toggleTodo\`, \`removeTodo\`).\n- \`src/index.ts\`: Public entry point.\n- \`tests/todoStore.test.ts\`: Vitest suite.\n`,
            },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'tasks.json',
              content: JSON.stringify(
                {
                  tasks: [
                    {
                      id: 't1',
                      title: 'Implement TaskFlow core store and entry point',
                      assigneeNodeId: 'sde',
                      files: ['package.json', 'tsconfig.json', 'src/todoStore.ts', 'src/index.ts'],
                    },
                  ],
                },
                null,
                2
              ),
            },
          },
        };
      } else {
        yield {
          type: 'text',
          text: 'Authored `docs/PRD.md`, `docs/architecture.md`, and `tasks.json`. Ready for CEO Gate.',
        };
      }
    } else if (role === 'sde') {
      if (!hasToolResults) {
        this.sdeAttempts++;
        const isRework = this.sdeAttempts > 1;
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'package.json',
              content: JSON.stringify(
                {
                  name: 'taskflow-demo',
                  version: '1.0.0',
                  type: 'module',
                  scripts: {
                    build: 'tsc --noEmit',
                    test: 'vitest run',
                  },
                  devDependencies: {
                    typescript: '^5.7.0',
                    vitest: '^3.0.0',
                  },
                },
                null,
                2
              ),
            },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'src/todoStore.ts',
              content: isRework
                ? `export interface Todo {\n  id: string;\n  title: string;\n  done: boolean;\n}\n\nexport function addTodo(list: Todo[], rawTitle: string): Todo[] {\n  const title = rawTitle.trim();\n  if (!title) {\n    throw new Error('Todo title cannot be empty');\n  }\n  return [...list, { id: String(list.length + 1), title, done: false }];\n}\n\nexport function toggleTodo(list: Todo[], id: string): Todo[] {\n  return list.map((t) => (t.id === id ? { ...t, done: !t.done } : t));\n}\n\nexport function removeTodo(list: Todo[], id: string): Todo[] {\n  return list.filter((t) => t.id !== id);\n}\n`
                : `export interface Todo {\n  id: string;\n  title: string;\n  done: boolean;\n}\n\nexport function addTodo(list: Todo[], title: string): Todo[] {\n  return [...list, { id: String(list.length + 1), title, done: false }];\n}\n\nexport function toggleTodo(list: Todo[], id: string): Todo[] {\n  return list.map((t) => (t.id === id ? { ...t, done: !t.done } : t));\n}\n`,
            },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'src/index.ts',
              content: `export * from './todoStore';\n`,
            },
          },
        };
      } else {
        yield { type: 'text', text: 'Implemented TaskFlow source files in `src/` and `package.json`.' };
      }
    } else if (role === 'reviewer') {
      if (!hasToolResults) {
        this.reviewerAttempts++;
        const rejectFirstPass = this.reviewerAttempts === 1;
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'reports/review.md',
              content: rejectFirstPass
                ? `# Code Review Report (Pass 1)\n\n## Status: REJECTED -> SDE\n- **Major** (\`src/todoStore.ts\`): \`addTodo\` accepts empty/whitespace titles and lacks \`removeTodo\`.\n`
                : `# Code Review Report (Pass 2)\n\n## Status: APPROVED\n- \`addTodo\` now trims and validates non-empty titles.\n- \`removeTodo\` and \`toggleTodo\` are pure and clean.\n`,
            },
          },
        };
      } else {
        const rejectFirstPass = this.reviewerAttempts === 1;
        const verdict = rejectFirstPass
          ? {
              verdict: 'reject',
              target: 'sde',
              issues: [
                {
                  file: 'src/todoStore.ts',
                  severity: 'major',
                  description:
                    'addTodo accepts empty or whitespace-only titles, and removeTodo is missing.',
                },
              ],
            }
          : { verdict: 'approve', issues: [] };
        yield { type: 'text', text: JSON.stringify(verdict) };
      }
    } else if (role === 'qa') {
      if (!hasToolResults) {
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'tests/todoStore.test.ts',
              content: `import { describe, it, expect } from 'vitest';\nimport { addTodo, toggleTodo, removeTodo } from '../src/todoStore';\n\ndescribe('todoStore', () => {\n  it('adds and trims valid todos', () => {\n    const res = addTodo([], '  Ship RoleGraph  ');\n    expect(res).toHaveLength(1);\n    expect(res[0].title).toBe('Ship RoleGraph');\n  });\n  it('rejects empty titles', () => {\n    expect(() => addTodo([], '   ')).toThrow();\n  });\n  it('toggles and removes todos', () => {\n    const list = addTodo([], 'Test');\n    const toggled = toggleTodo(list, list[0].id);\n    expect(toggled[0].done).toBe(true);\n    expect(removeTodo(toggled, list[0].id)).toHaveLength(0);\n  });\n});\n`,
            },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'test_runner',
            arguments: { command: 'npm test' },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'reports/test-report.md',
              content: `# QA Test Report\n\n- Command: \`npm test\` (exit code 0)\n- 3/3 tests passed in \`tests/todoStore.test.ts\`.\n`,
            },
          },
        };
      } else {
        yield { type: 'text', text: JSON.stringify({ verdict: 'approve', issues: [] }) };
      }
    } else if (role === 'docs') {
      if (!hasToolResults) {
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'README.md',
              content: `# TaskFlow (Demo Output)\n\nGenerated by **RoleGraph** in Demo Mode.\n\n## Scripts\n- \`npm test\`: Run unit tests\n- \`npm run build\`: Type-check\n`,
            },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'docs/api.md',
              content: `# API Reference\n\n- \`addTodo(list, rawTitle)\`\n- \`toggleTodo(list, id)\`\n- \`removeTodo(list, id)\`\n`,
            },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'docs/user-guide.md',
              content: `# User Guide\n\nImport functions from \`src/index.ts\` to manage tasks.\n`,
            },
          },
        };
      } else {
        yield { type: 'text', text: 'Generated `README.md`, `docs/api.md`, and `docs/user-guide.md`.' };
      }
    } else if (role === 'release') {
      if (!hasToolResults) {
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'test_runner',
            arguments: { command: 'npm run build && npm test' },
          },
        };
        yield {
          type: 'tool_call',
          toolCall: {
            id: crypto.randomUUID(),
            name: 'file_write',
            arguments: {
              path: 'reports/release.md',
              content: `# Release Summary\n\n- Build & Tests: Passed (exit code 0)\n- Known Issues: None\n- Package: Ready for ZIP download.\n`,
            },
          },
        };
      } else {
        yield { type: 'text', text: JSON.stringify({ verdict: 'approve', issues: [] }) };
      }
    }

    yield { type: 'usage', tokensIn: 420, tokensOut: 185 };
    yield { type: 'done', finishReason: 'stop' };
  }
}
