import type { Factory, NodeConfig, EdgeConfig, RunLimits } from '../types/factory';

export const DEFAULT_LIMITS: RunLimits = {
  tokenCap: 500_000,
  costCapUsd: 5.0,
  maxModelCalls: 60,
  maxToolStepsPerNode: 15,
  commandTimeoutMs: 45_000,
};

export function createDefaultNodes(): NodeConfig[] {
  return [
    {
      id: 'researcher',
      name: 'Researcher',
      roleTitle: 'Product & Technical Researcher',
      category: 'researcher',
      avatar: 'RS',
      color: '#38bdf8',
      systemPrompt:
        'You are the Researcher. Analyze the project idea, evaluate user needs, technical feasibility, and JS/TS ecosystem choices, and write a concise, actionable report to docs/research.md.',
      tools: ['web_search', 'file_read', 'file_write'],
      inputs: ['project_idea'],
      outputs: ['docs/research.md'],
      allowedWritePaths: ['docs/research.md'],
      reportsTo: 'CEO',
      maxRetries: 3,
      ceoGateAfter: false,
      position: { x: 60, y: 180 },
    },
    {
      id: 'architect',
      name: 'Architect / PM',
      roleTitle: 'Principal Architect & Product Manager',
      category: 'architect',
      avatar: 'AR',
      color: '#a78bfa',
      systemPrompt:
        'You are the Architect / PM. Based on docs/research.md, author docs/PRD.md, docs/architecture.md, and tasks.json. In tasks.json, assign every file to a specific SDE node ID so there are no overlapping writes.',
      tools: ['file_read', 'file_write'],
      inputs: ['docs/research.md'],
      outputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
      allowedWritePaths: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
      reportsTo: 'CEO',
      maxRetries: 3,
      ceoGateAfter: true,
      position: { x: 340, y: 180 },
    },
    {
      id: 'sde',
      name: 'SDE',
      roleTitle: 'Senior Software Engineer',
      category: 'sde',
      avatar: 'SD',
      color: '#34d399',
      systemPrompt:
        'You are the SDE. Read docs/PRD.md, docs/architecture.md, and tasks.json. Implement clean, well-typed JavaScript/TypeScript code under src/, package.json, and config files. Ensure npm run build and tests can run cleanly.',
      tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
      inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
      outputs: ['src/', 'package.json'],
      allowedWritePaths: ['src/', 'package.json', 'tsconfig.json', 'vite.config.ts', 'index.html'],
      reportsTo: 'architect',
      maxRetries: 3,
      ceoGateAfter: false,
      position: { x: 640, y: 180 },
    },
    {
      id: 'reviewer',
      name: 'Code Reviewer',
      roleTitle: 'Staff Code Reviewer',
      category: 'reviewer',
      avatar: 'CR',
      color: '#fbbf24',
      systemPrompt:
        'You are the Code Reviewer. Inspect the diff, docs/PRD.md, and docs/architecture.md. Write your findings to reports/review.md and return a structured JSON verdict approving or rejecting back to SDE.',
      tools: ['file_read', 'file_write', 'diff_viewer'],
      inputs: ['src/', 'docs/PRD.md', 'docs/architecture.md'],
      outputs: ['reports/review.md'],
      allowedWritePaths: ['reports/review.md'],
      reportsTo: 'CEO',
      rejectionTarget: 'sde',
      maxRetries: 3,
      ceoGateAfter: false,
      isReviewNode: true,
      position: { x: 940, y: 180 },
    },
    {
      id: 'qa',
      name: 'QA / Tester',
      roleTitle: 'QA & Test Automation Engineer',
      category: 'qa',
      avatar: 'QA',
      color: '#f472b6',
      systemPrompt:
        'You are the QA / Tester. Write comprehensive tests in tests/, run them with test_runner / terminal, write reports/test-report.md, and return a structured JSON verdict. Never approve if tests or build fail.',
      tools: ['file_read', 'file_write', 'terminal', 'test_runner'],
      inputs: ['src/', 'docs/PRD.md', 'reports/review.md'],
      outputs: ['tests/', 'reports/test-report.md'],
      allowedWritePaths: ['tests/', 'reports/test-report.md'],
      reportsTo: 'CEO',
      rejectionTarget: 'sde',
      maxRetries: 3,
      ceoGateAfter: false,
      isReviewNode: true,
      requiresCommandVerification: true,
      position: { x: 1240, y: 180 },
    },
    {
      id: 'docs',
      name: 'Docs',
      roleTitle: 'Technical Writer',
      category: 'docs',
      avatar: 'DC',
      color: '#60a5fa',
      systemPrompt:
        'You are the Technical Writer. Read the final code and tests, and produce clear, accurate documentation in README.md, docs/api.md, and docs/user-guide.md.',
      tools: ['file_read', 'file_write'],
      inputs: ['src/', 'reports/test-report.md'],
      outputs: ['README.md', 'docs/api.md', 'docs/user-guide.md'],
      allowedWritePaths: ['README.md', 'docs/api.md', 'docs/user-guide.md'],
      reportsTo: 'CEO',
      maxRetries: 3,
      ceoGateAfter: false,
      position: { x: 1540, y: 180 },
    },
    {
      id: 'release',
      name: 'Release Manager',
      roleTitle: 'Release & Packaging Engineer',
      category: 'release',
      avatar: 'RM',
      color: '#fb7185',
      systemPrompt:
        'You are the Release Manager. Verify the build and test suite pass using terminal/test_runner, write reports/release.md summarizing the release and any known issues, and return a structured JSON verdict.',
      tools: ['file_read', 'file_write', 'terminal', 'test_runner', 'diff_viewer'],
      inputs: ['src/', 'README.md', 'docs/api.md', 'docs/user-guide.md', 'reports/test-report.md'],
      outputs: ['reports/release.md'],
      allowedWritePaths: ['reports/release.md'],
      reportsTo: 'CEO',
      rejectionTarget: 'sde',
      maxRetries: 3,
      ceoGateAfter: true,
      isReviewNode: true,
      requiresCommandVerification: true,
      position: { x: 1840, y: 180 },
    },
  ];
}

export function createDefaultEdges(): EdgeConfig[] {
  return [
    { id: 'e-res-arch', source: 'researcher', target: 'architect', kind: 'forward' },
    { id: 'e-arch-sde', source: 'architect', target: 'sde', kind: 'forward' },
    { id: 'e-sde-rev', source: 'sde', target: 'reviewer', kind: 'forward' },
    { id: 'e-rev-qa', source: 'reviewer', target: 'qa', kind: 'forward' },
    { id: 'e-qa-docs', source: 'qa', target: 'docs', kind: 'forward' },
    { id: 'e-docs-rel', source: 'docs', target: 'release', kind: 'forward' },
    // Rejection edges
    { id: 'r-rev-sde', source: 'reviewer', target: 'sde', kind: 'rejection' },
    { id: 'r-qa-sde', source: 'qa', target: 'sde', kind: 'rejection' },
    { id: 'r-rel-sde', source: 'release', target: 'sde', kind: 'rejection' },
  ];
}

export function createDefaultFactory(name = 'Default Software Factory'): Factory {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name,
    description:
      '7-node full-lifecycle AI software factory: Research -> Architecture -> SDE -> Code Review -> QA -> Docs -> Release.',
    defaultProvider: 'gemini',
    defaultModel: 'gemini-4-neon',
    nodes: createDefaultNodes(),
    edges: createDefaultEdges(),
    limits: { ...DEFAULT_LIMITS },
    createdAt: now,
    updatedAt: now,
  };
}
