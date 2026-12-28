import type { Factory, NodeConfig } from '../types/factory';
import {
  createDefaultEdges,
  createDefaultFactory,
  createDefaultNodes,
  DEFAULT_LIMITS,
} from './defaultBlueprint';

export interface BlueprintPreset {
  id: string;
  name: string;
  description: string;
  create: () => Factory;
}

export interface RoleTemplate {
  id: string;
  label: string;
  node: Omit<NodeConfig, 'id' | 'position'>;
}

export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    id: 'frontend-sde',
    label: 'Frontend SDE',
    node: {
      name: 'SDE Frontend',
      roleTitle: 'Senior Frontend Engineer',
      category: 'sde',
      avatar: 'FE',
      color: '#38bdf8',
      systemPrompt:
        'You are the Frontend SDE. Implement accessible React/TypeScript UI components in src/ui/ according to docs/PRD.md, docs/architecture.md, and tasks.json.',
      tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
      inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
      outputs: ['src/ui/'],
      allowedWritePaths: ['src/ui/', 'index.html'],
      reportsTo: 'architect',
      maxRetries: 3,
      ceoGateAfter: false,
    },
  },
  {
    id: 'backend-sde',
    label: 'Backend SDE',
    node: {
      name: 'SDE Backend',
      roleTitle: 'Senior Backend / Core Engineer',
      category: 'sde',
      avatar: 'BE',
      color: '#34d399',
      systemPrompt:
        'You are the Backend SDE. Implement core logic, APIs, and package.json in src/api/ and package.json according to docs/PRD.md, docs/architecture.md, and tasks.json.',
      tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
      inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
      outputs: ['src/api/', 'package.json'],
      allowedWritePaths: ['src/api/', 'package.json', 'tsconfig.json'],
      reportsTo: 'architect',
      maxRetries: 3,
      ceoGateAfter: false,
    },
  },
  {
    id: 'appsec-auditor',
    label: 'Security Auditor',
    node: {
      name: 'Security Auditor',
      roleTitle: 'Application Security Engineer',
      category: 'reviewer',
      avatar: 'SC',
      color: '#f43f5e',
      systemPrompt:
        'You are the Security Auditor. Inspect all source files for XSS, injection, unsafe path handling, and dependency risks. Write reports/security.md and return a structured JSON verdict.',
      tools: ['file_read', 'file_write', 'diff_viewer'],
      inputs: ['src/', 'package.json'],
      outputs: ['reports/security.md'],
      allowedWritePaths: ['reports/security.md'],
      reportsTo: 'CEO',
      rejectionTarget: 'sde',
      maxRetries: 3,
      ceoGateAfter: false,
      isReviewNode: true,
    },
  },
  {
    id: 'perf-engineer',
    label: 'Performance Engineer',
    node: {
      name: 'Perf Engineer',
      roleTitle: 'Performance & Bundle Engineer',
      category: 'custom',
      avatar: 'PF',
      color: '#c084fc',
      systemPrompt:
        'You are the Performance Engineer. Benchmark build output and bundle size, and write reports/perf.md.',
      tools: ['file_read', 'file_write', 'terminal'],
      inputs: ['src/', 'package.json'],
      outputs: ['reports/perf.md'],
      allowedWritePaths: ['reports/perf.md'],
      reportsTo: 'CEO',
      maxRetries: 2,
      ceoGateAfter: false,
    },
  },
];

export const BLUEPRINT_PRESETS: BlueprintPreset[] = [
  {
    id: 'default-7',
    name: 'Default 7-Node Software Factory',
    description:
      'Full lifecycle: Researcher → Architect → SDE → Code Reviewer → QA → Docs → Release Manager.',
    create: () => createDefaultFactory('Default Software Factory'),
  },
  {
    id: 'parallel-sde',
    name: 'Parallel Frontend + Backend SDEs',
    description:
      'Architect fans out to parallel SDE Frontend (src/ui/) and SDE Backend (src/api/) before Code Review.',
    create: () => {
      const now = Date.now();
      const base = createDefaultNodes().filter((n) => n.id !== 'sde');
      const fe: NodeConfig = {
        id: 'sde-frontend',
        name: 'SDE Frontend',
        roleTitle: 'Frontend Engineer',
        category: 'sde',
        avatar: 'FE',
        color: '#38bdf8',
        systemPrompt:
          'You are SDE Frontend. Implement UI code under src/ui/ per docs/PRD.md, docs/architecture.md, and tasks.json.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/ui/'],
        allowedWritePaths: ['src/ui/', 'index.html'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 80 },
      };
      const be: NodeConfig = {
        id: 'sde-backend',
        name: 'SDE Backend',
        roleTitle: 'Backend Engineer',
        category: 'sde',
        avatar: 'BE',
        color: '#34d399',
        systemPrompt:
          'You are SDE Backend. Implement core logic under src/api/ and package.json per docs/PRD.md, docs/architecture.md, and tasks.json.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/api/', 'package.json'],
        allowedWritePaths: ['src/api/', 'package.json', 'tsconfig.json'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 290 },
      };

      const reviewer = base.find((n) => n.id === 'reviewer')!;
      reviewer.inputs = ['src/ui/', 'src/api/', 'docs/PRD.md', 'docs/architecture.md'];
      reviewer.rejectionTarget = 'sde-frontend';

      const qa = base.find((n) => n.id === 'qa')!;
      qa.inputs = ['src/ui/', 'src/api/', 'docs/PRD.md', 'reports/review.md'];
      qa.rejectionTarget = 'sde-backend';

      const docs = base.find((n) => n.id === 'docs')!;
      docs.inputs = ['src/ui/', 'src/api/', 'reports/test-report.md'];

      const release = base.find((n) => n.id === 'release')!;
      release.inputs = ['src/ui/', 'src/api/', 'README.md', 'docs/api.md', 'docs/user-guide.md', 'reports/test-report.md'];
      release.rejectionTarget = 'sde-backend';

      return {
        id: crypto.randomUUID(),
        name: 'Parallel SDE Factory',
        description: 'Parallel Frontend & Backend SDEs with strict tasks.json ownership.',
        defaultProvider: 'gemini',
        defaultModel: 'gemini-4-neon',
        nodes: [...base, fe, be],
        edges: [
          { id: 'e-res-arch', source: 'researcher', target: 'architect', kind: 'forward' },
          { id: 'e-arch-fe', source: 'architect', target: 'sde-frontend', kind: 'forward' },
          { id: 'e-arch-be', source: 'architect', target: 'sde-backend', kind: 'forward' },
          { id: 'e-fe-rev', source: 'sde-frontend', target: 'reviewer', kind: 'forward' },
          { id: 'e-be-rev', source: 'sde-backend', target: 'reviewer', kind: 'forward' },
          { id: 'e-rev-qa', source: 'reviewer', target: 'qa', kind: 'forward' },
          { id: 'e-qa-docs', source: 'qa', target: 'docs', kind: 'forward' },
          { id: 'e-docs-rel', source: 'docs', target: 'release', kind: 'forward' },
          { id: 'r-rev-fe', source: 'reviewer', target: 'sde-frontend', kind: 'rejection' },
          { id: 'r-qa-be', source: 'qa', target: 'sde-backend', kind: 'rejection' },
          { id: 'r-rel-be', source: 'release', target: 'sde-backend', kind: 'rejection' },
        ],
        limits: { ...DEFAULT_LIMITS },
        createdAt: now,
        updatedAt: now,
      };
    },
  },
  {
    id: 'security-audit',
    name: 'Security Audit Pipeline',
    description: 'Adds a dedicated Security Auditor gate between Code Reviewer and QA.',
    create: () => {
      const now = Date.now();
      const base = createDefaultNodes();
      const secNode: NodeConfig = {
        id: 'security',
        name: 'Security Auditor',
        roleTitle: 'AppSec Engineer',
        category: 'reviewer',
        avatar: 'SC',
        color: '#f43f5e',
        systemPrompt:
          'You are the Security Auditor. Audit src/ and package.json for vulnerabilities, write reports/security.md, and return a structured JSON verdict.',
        tools: ['file_read', 'file_write', 'diff_viewer'],
        inputs: ['src/', 'reports/review.md'],
        outputs: ['reports/security.md'],
        allowedWritePaths: ['reports/security.md'],
        reportsTo: 'CEO',
        rejectionTarget: 'sde',
        maxRetries: 3,
        ceoGateAfter: false,
        isReviewNode: true,
        position: { x: 1100, y: 320 },
      };
      const edges = createDefaultEdges().filter((e) => e.id !== 'e-rev-qa');
      edges.push(
        { id: 'e-rev-sec', source: 'reviewer', target: 'security', kind: 'forward' },
        { id: 'e-sec-qa', source: 'security', target: 'qa', kind: 'forward' },
        { id: 'r-sec-sde', source: 'security', target: 'sde', kind: 'rejection' }
      );
      return {
        id: crypto.randomUUID(),
        name: 'Security Audit Factory',
        description: 'Includes dedicated Security Auditor node before QA.',
        defaultProvider: 'gemini',
        defaultModel: 'gemini-4-neon',
        nodes: [...base, secNode],
        edges,
        limits: { ...DEFAULT_LIMITS },
        createdAt: now,
        updatedAt: now,
      };
    },
  },
  {
    id: 'bugfix-refactor',
    name: 'Bug-Fix & Refactor Factory',
    description: 'Streamlined 4-node pipeline for existing codebases: Triage → SDE → Reviewer → QA.',
    create: () => {
      const now = Date.now();
      return {
        id: crypto.randomUUID(),
        name: 'Bug-Fix & Refactor Factory',
        description: 'Fast 4-node pipeline for fixing bugs or refactoring imported repositories.',
        defaultProvider: 'gemini',
        defaultModel: 'gemini-4-neon',
        nodes: [
          {
            id: 'triage',
            name: 'Triage Lead',
            roleTitle: 'Diagnostics & Planning',
            category: 'researcher',
            avatar: 'TR',
            color: '#38bdf8',
            systemPrompt:
              'You are the Triage Lead. Inspect the codebase and project idea, then write docs/triage.md with root cause and fix plan.',
            tools: ['file_read', 'file_write', 'terminal'],
            inputs: ['project_idea'],
            outputs: ['docs/triage.md'],
            allowedWritePaths: ['docs/triage.md'],
            reportsTo: 'CEO',
            maxRetries: 2,
            ceoGateAfter: false,
            position: { x: 80, y: 180 },
          },
          {
            id: 'sde',
            name: 'SDE',
            roleTitle: 'Senior Software Engineer',
            category: 'sde',
            avatar: 'SD',
            color: '#34d399',
            systemPrompt:
              'You are the SDE. Implement the fix described in docs/triage.md in src/ and package.json.',
            tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
            inputs: ['docs/triage.md'],
            outputs: ['src/'],
            allowedWritePaths: ['src/', 'package.json', 'tsconfig.json'],
            reportsTo: 'CEO',
            maxRetries: 3,
            ceoGateAfter: false,
            position: { x: 380, y: 180 },
          },
          {
            id: 'reviewer',
            name: 'Code Reviewer',
            roleTitle: 'Staff Code Reviewer',
            category: 'reviewer',
            avatar: 'CR',
            color: '#fbbf24',
            systemPrompt:
              'You are the Code Reviewer. Review the diff against docs/triage.md, write reports/review.md, and return a JSON verdict.',
            tools: ['file_read', 'file_write', 'diff_viewer'],
            inputs: ['src/', 'docs/triage.md'],
            outputs: ['reports/review.md'],
            allowedWritePaths: ['reports/review.md'],
            reportsTo: 'CEO',
            rejectionTarget: 'sde',
            maxRetries: 3,
            ceoGateAfter: false,
            isReviewNode: true,
            position: { x: 680, y: 180 },
          },
          {
            id: 'qa',
            name: 'QA / Tester',
            roleTitle: 'QA Engineer',
            category: 'qa',
            avatar: 'QA',
            color: '#f472b6',
            systemPrompt:
              'You are the QA / Tester. Run tests in tests/, verify exit code 0, write reports/test-report.md, and return a JSON verdict.',
            tools: ['file_read', 'file_write', 'terminal', 'test_runner'],
            inputs: ['src/', 'reports/review.md'],
            outputs: ['tests/', 'reports/test-report.md'],
            allowedWritePaths: ['tests/', 'reports/test-report.md'],
            reportsTo: 'CEO',
            rejectionTarget: 'sde',
            maxRetries: 3,
            ceoGateAfter: false,
            isReviewNode: true,
            requiresCommandVerification: true,
            position: { x: 980, y: 180 },
          },
        ],
        edges: [
          { id: 'e-tri-sde', source: 'triage', target: 'sde', kind: 'forward' },
          { id: 'e-sde-rev', source: 'sde', target: 'reviewer', kind: 'forward' },
          { id: 'e-rev-qa', source: 'reviewer', target: 'qa', kind: 'forward' },
          { id: 'r-rev-sde', source: 'reviewer', target: 'sde', kind: 'rejection' },
          { id: 'r-qa-sde', source: 'qa', target: 'sde', kind: 'rejection' },
        ],
        limits: { ...DEFAULT_LIMITS },
        createdAt: now,
        updatedAt: now,
      };
    },
  },
];
