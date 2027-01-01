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
  {
    id: 'shared-sde',
    label: 'Shared Types / Infra SDE',
    node: {
      name: 'SDE Shared & Infra',
      roleTitle: 'Platform & Shared Types Engineer',
      category: 'sde',
      avatar: 'IN',
      color: '#2dd4bf',
      systemPrompt:
        'You are SDE Shared & Infra. Implement shared TypeScript interfaces in src/shared/ and package.json/tsconfig.json.',
      tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
      inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
      outputs: ['src/shared/', 'package.json'],
      allowedWritePaths: ['src/shared/', 'package.json', 'tsconfig.json'],
      reportsTo: 'architect',
      maxRetries: 3,
      ceoGateAfter: false,
    },
  },
  {
    id: 'red-team',
    label: 'Red-Team / Safety Tester',
    node: {
      name: 'Red-Team Tester',
      roleTitle: 'Adversarial & Safety Reviewer',
      category: 'reviewer',
      avatar: 'RT',
      color: '#fb7185',
      systemPrompt:
        'You are the Red-Team Tester. Probe prompts, inputs, and edge cases for injection or unsafe behavior, write reports/redteam.md, and return a structured JSON verdict.',
      tools: ['file_read', 'file_write', 'terminal'],
      inputs: ['src/', 'docs/PRD.md'],
      outputs: ['reports/redteam.md'],
      allowedWritePaths: ['reports/redteam.md'],
      reportsTo: 'CEO',
      rejectionTarget: 'sde',
      maxRetries: 3,
      ceoGateAfter: false,
      isReviewNode: true,
    },
  },
  {
    id: 'compliance-verifier',
    label: 'Compliance Verifier',
    node: {
      name: 'Compliance Verifier',
      roleTitle: 'Audit & Policy Engineer',
      category: 'reviewer',
      avatar: 'CP',
      color: '#eab308',
      systemPrompt:
        'You are the Compliance Verifier. Verify audit logging, data handling, and policy checks, write reports/compliance.md, and return a structured JSON verdict.',
      tools: ['file_read', 'file_write', 'diff_viewer'],
      inputs: ['src/', 'reports/security.md'],
      outputs: ['reports/compliance.md'],
      allowedWritePaths: ['reports/compliance.md'],
      reportsTo: 'CEO',
      rejectionTarget: 'sde',
      maxRetries: 2,
      ceoGateAfter: false,
      isReviewNode: true,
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
  {
    id: 'enterprise-squad-10',
    name: 'Enterprise Full-Stack Squad (10 Nodes)',
    description:
      '3 parallel SDEs (Frontend, Backend, Shared/Infra) + Code Review + Security Audit + QA + Docs + Release.',
    create: () => {
      const now = Date.now();
      const base = createDefaultNodes().filter((n) => n.id !== 'sde');
      const sharedSde: NodeConfig = {
        id: 'sde-shared',
        name: 'SDE Shared & Infra',
        roleTitle: 'Platform & Shared Types Engineer',
        category: 'sde',
        avatar: 'IN',
        color: '#2dd4bf',
        systemPrompt:
          'You are SDE Shared & Infra. Implement shared types in src/shared/ and package.json/tsconfig.json per tasks.json.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/shared/', 'package.json'],
        allowedWritePaths: ['src/shared/', 'package.json', 'tsconfig.json', 'vite.config.ts'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 20 },
      };
      const feSde: NodeConfig = {
        id: 'sde-frontend',
        name: 'SDE Frontend',
        roleTitle: 'Senior Frontend Engineer',
        category: 'sde',
        avatar: 'FE',
        color: '#38bdf8',
        systemPrompt:
          'You are SDE Frontend. Build UI modules in src/ui/ and index.html per tasks.json.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/ui/'],
        allowedWritePaths: ['src/ui/', 'index.html'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 180 },
      };
      const beSde: NodeConfig = {
        id: 'sde-backend',
        name: 'SDE Backend',
        roleTitle: 'Senior Backend Engineer',
        category: 'sde',
        avatar: 'BE',
        color: '#34d399',
        systemPrompt:
          'You are SDE Backend. Build API and domain logic in src/api/ per tasks.json.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/api/'],
        allowedWritePaths: ['src/api/'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 340 },
      };
      const secNode: NodeConfig = {
        id: 'security',
        name: 'Security Auditor',
        roleTitle: 'AppSec Engineer',
        category: 'reviewer',
        avatar: 'SC',
        color: '#f43f5e',
        systemPrompt:
          'You are the Security Auditor. Audit src/shared/, src/ui/, and src/api/, write reports/security.md, and return a JSON verdict.',
        tools: ['file_read', 'file_write', 'diff_viewer'],
        inputs: ['src/shared/', 'src/ui/', 'src/api/', 'reports/review.md'],
        outputs: ['reports/security.md'],
        allowedWritePaths: ['reports/security.md'],
        reportsTo: 'CEO',
        rejectionTarget: 'sde-backend',
        maxRetries: 3,
        ceoGateAfter: false,
        isReviewNode: true,
        position: { x: 1120, y: 300 },
      };

      const reviewer = base.find((n) => n.id === 'reviewer')!;
      reviewer.inputs = ['src/shared/', 'src/ui/', 'src/api/', 'docs/PRD.md', 'docs/architecture.md'];
      reviewer.rejectionTarget = 'sde-frontend';

      const qa = base.find((n) => n.id === 'qa')!;
      qa.inputs = ['src/shared/', 'src/ui/', 'src/api/', 'reports/security.md'];
      qa.rejectionTarget = 'sde-backend';
      qa.position = { x: 1360, y: 180 };

      const docs = base.find((n) => n.id === 'docs')!;
      docs.inputs = ['src/shared/', 'src/ui/', 'src/api/', 'reports/test-report.md'];
      docs.position = { x: 1620, y: 180 };

      const release = base.find((n) => n.id === 'release')!;
      release.inputs = ['src/shared/', 'src/ui/', 'src/api/', 'README.md', 'docs/api.md', 'docs/user-guide.md', 'reports/test-report.md'];
      release.rejectionTarget = 'sde-backend';
      release.position = { x: 1880, y: 180 };

      return {
        id: crypto.randomUUID(),
        name: 'Enterprise Full-Stack Squad',
        description:
          '10-node squad with 3 parallel SDEs, Code Review, Security Audit, QA, Docs, and Release Manager.',
        defaultProvider: 'gemini',
        defaultModel: 'gemini-4-neon',
        nodes: [...base, sharedSde, feSde, beSde, secNode],
        edges: [
          { id: 'e-res-arch', source: 'researcher', target: 'architect', kind: 'forward' },
          { id: 'e-arch-sh', source: 'architect', target: 'sde-shared', kind: 'forward' },
          { id: 'e-arch-fe', source: 'architect', target: 'sde-frontend', kind: 'forward' },
          { id: 'e-arch-be', source: 'architect', target: 'sde-backend', kind: 'forward' },
          { id: 'e-sh-rev', source: 'sde-shared', target: 'reviewer', kind: 'forward' },
          { id: 'e-fe-rev', source: 'sde-frontend', target: 'reviewer', kind: 'forward' },
          { id: 'e-be-rev', source: 'sde-backend', target: 'reviewer', kind: 'forward' },
          { id: 'e-rev-sec', source: 'reviewer', target: 'security', kind: 'forward' },
          { id: 'e-sec-qa', source: 'security', target: 'qa', kind: 'forward' },
          { id: 'e-qa-docs', source: 'qa', target: 'docs', kind: 'forward' },
          { id: 'e-docs-rel', source: 'docs', target: 'release', kind: 'forward' },
          { id: 'r-rev-fe', source: 'reviewer', target: 'sde-frontend', kind: 'rejection' },
          { id: 'r-sec-be', source: 'security', target: 'sde-backend', kind: 'rejection' },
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
    id: 'ai-agentic-factory',
    name: 'AI & Agentic App Factory (9 Nodes)',
    description:
      'Parallel Core SDE + Prompt/Eval Engineer, Code Review, Red-Team Safety Tester, QA, Docs, and Release.',
    create: () => {
      const now = Date.now();
      const base = createDefaultNodes().filter((n) => n.id !== 'sde');
      const coreSde: NodeConfig = {
        id: 'sde-core',
        name: 'Core AI SDE',
        roleTitle: 'AI Application Engineer',
        category: 'sde',
        avatar: 'AI',
        color: '#34d399',
        systemPrompt:
          'You are Core AI SDE. Build the TypeScript agent runtime and tools in src/core/ and package.json.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/core/', 'package.json'],
        allowedWritePaths: ['src/core/', 'package.json', 'tsconfig.json'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 90 },
      };
      const evalSde: NodeConfig = {
        id: 'sde-evals',
        name: 'Prompt & Eval Engineer',
        roleTitle: 'Prompts & Evaluation Specialist',
        category: 'sde',
        avatar: 'EV',
        color: '#a855f7',
        systemPrompt:
          'You are Prompt & Eval Engineer. Author system prompts and eval datasets in src/prompts/ per tasks.json.',
        tools: ['file_read', 'file_write', 'terminal'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/prompts/'],
        allowedWritePaths: ['src/prompts/'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 280 },
      };
      const redTeam: NodeConfig = {
        id: 'red-team',
        name: 'Red-Team Tester',
        roleTitle: 'Adversarial & Safety Reviewer',
        category: 'reviewer',
        avatar: 'RT',
        color: '#fb7185',
        systemPrompt:
          'You are Red-Team Tester. Probe src/prompts/ and src/core/ for prompt injection and unsafe outputs, write reports/redteam.md, and return a JSON verdict.',
        tools: ['file_read', 'file_write', 'terminal'],
        inputs: ['src/core/', 'src/prompts/', 'reports/review.md'],
        outputs: ['reports/redteam.md'],
        allowedWritePaths: ['reports/redteam.md'],
        reportsTo: 'CEO',
        rejectionTarget: 'sde-evals',
        maxRetries: 3,
        ceoGateAfter: false,
        isReviewNode: true,
        position: { x: 1120, y: 280 },
      };

      const reviewer = base.find((n) => n.id === 'reviewer')!;
      reviewer.inputs = ['src/core/', 'src/prompts/', 'docs/PRD.md', 'docs/architecture.md'];
      reviewer.rejectionTarget = 'sde-core';

      const qa = base.find((n) => n.id === 'qa')!;
      qa.inputs = ['src/core/', 'src/prompts/', 'reports/redteam.md'];
      qa.rejectionTarget = 'sde-core';
      qa.position = { x: 1360, y: 180 };

      const docs = base.find((n) => n.id === 'docs')!;
      docs.inputs = ['src/core/', 'src/prompts/', 'reports/test-report.md'];
      docs.position = { x: 1620, y: 180 };

      const release = base.find((n) => n.id === 'release')!;
      release.inputs = ['src/core/', 'src/prompts/', 'README.md', 'docs/api.md', 'docs/user-guide.md', 'reports/test-report.md'];
      release.rejectionTarget = 'sde-core';
      release.position = { x: 1880, y: 180 };

      return {
        id: crypto.randomUUID(),
        name: 'AI & Agentic App Factory',
        description:
          '9-node factory with parallel Core AI SDE + Prompt/Eval Engineer and dedicated Red-Team Safety Tester.',
        defaultProvider: 'gemini',
        defaultModel: 'gemini-4-neon',
        nodes: [...base, coreSde, evalSde, redTeam],
        edges: [
          { id: 'e-res-arch', source: 'researcher', target: 'architect', kind: 'forward' },
          { id: 'e-arch-core', source: 'architect', target: 'sde-core', kind: 'forward' },
          { id: 'e-arch-eval', source: 'architect', target: 'sde-evals', kind: 'forward' },
          { id: 'e-core-rev', source: 'sde-core', target: 'reviewer', kind: 'forward' },
          { id: 'e-eval-rev', source: 'sde-evals', target: 'reviewer', kind: 'forward' },
          { id: 'e-rev-rt', source: 'reviewer', target: 'red-team', kind: 'forward' },
          { id: 'e-rt-qa', source: 'red-team', target: 'qa', kind: 'forward' },
          { id: 'e-qa-docs', source: 'qa', target: 'docs', kind: 'forward' },
          { id: 'e-docs-rel', source: 'docs', target: 'release', kind: 'forward' },
          { id: 'r-rev-core', source: 'reviewer', target: 'sde-core', kind: 'rejection' },
          { id: 'r-rt-eval', source: 'red-team', target: 'sde-evals', kind: 'rejection' },
          { id: 'r-qa-core', source: 'qa', target: 'sde-core', kind: 'rejection' },
          { id: 'r-rel-core', source: 'release', target: 'sde-core', kind: 'rejection' },
        ],
        limits: { ...DEFAULT_LIMITS },
        createdAt: now,
        updatedAt: now,
      };
    },
  },
  {
    id: 'fintech-compliance-11',
    name: 'High-Compliance FinTech Factory (11 Nodes)',
    description:
      'Parallel Ledger & UI SDEs, Code Review, AppSec, Compliance Verifier, QA, Perf Benchmark, Docs, and Release.',
    create: () => {
      const now = Date.now();
      const base = createDefaultNodes().filter((n) => n.id !== 'sde');
      const ledgerSde: NodeConfig = {
        id: 'sde-ledger',
        name: 'Ledger & API SDE',
        roleTitle: 'Core Financial Systems Engineer',
        category: 'sde',
        avatar: 'LG',
        color: '#34d399',
        systemPrompt:
          'You are Ledger & API SDE. Implement deterministic arithmetic, validation, and package.json in src/ledger/.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/ledger/', 'package.json'],
        allowedWritePaths: ['src/ledger/', 'package.json', 'tsconfig.json'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 80 },
      };
      const uiSde: NodeConfig = {
        id: 'sde-ui',
        name: 'UI & Auth SDE',
        roleTitle: 'Frontend Security Engineer',
        category: 'sde',
        avatar: 'UI',
        color: '#38bdf8',
        systemPrompt:
          'You are UI & Auth SDE. Implement accessible, sanitized UI components in src/ui/ per tasks.json.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/PRD.md', 'docs/architecture.md', 'tasks.json'],
        outputs: ['src/ui/'],
        allowedWritePaths: ['src/ui/', 'index.html'],
        reportsTo: 'architect',
        maxRetries: 3,
        ceoGateAfter: false,
        position: { x: 640, y: 280 },
      };
      const secNode: NodeConfig = {
        id: 'security',
        name: 'AppSec Auditor',
        roleTitle: 'Application Security Engineer',
        category: 'reviewer',
        avatar: 'SC',
        color: '#f43f5e',
        systemPrompt:
          'You are AppSec Auditor. Audit src/ledger/ and src/ui/ for injection, overflow, and auth flaws, write reports/security.md, and return a JSON verdict.',
        tools: ['file_read', 'file_write', 'diff_viewer'],
        inputs: ['src/ledger/', 'src/ui/', 'reports/review.md'],
        outputs: ['reports/security.md'],
        allowedWritePaths: ['reports/security.md'],
        reportsTo: 'CEO',
        rejectionTarget: 'sde-ledger',
        maxRetries: 3,
        ceoGateAfter: false,
        isReviewNode: true,
        position: { x: 1120, y: 90 },
      };
      const complianceNode: NodeConfig = {
        id: 'compliance',
        name: 'Compliance Verifier',
        roleTitle: 'Audit & Policy Engineer',
        category: 'reviewer',
        avatar: 'CP',
        color: '#eab308',
        systemPrompt:
          'You are Compliance Verifier. Verify audit trails and policy controls, write reports/compliance.md, and return a JSON verdict.',
        tools: ['file_read', 'file_write'],
        inputs: ['src/ledger/', 'reports/security.md'],
        outputs: ['reports/compliance.md'],
        allowedWritePaths: ['reports/compliance.md'],
        reportsTo: 'CEO',
        rejectionTarget: 'sde-ledger',
        maxRetries: 2,
        ceoGateAfter: false,
        isReviewNode: true,
        position: { x: 1120, y: 290 },
      };
      const perfNode: NodeConfig = {
        id: 'perf',
        name: 'Perf Engineer',
        roleTitle: 'Performance & Bundle Engineer',
        category: 'custom',
        avatar: 'PF',
        color: '#c084fc',
        systemPrompt:
          'You are Perf Engineer. Measure build and test timings and write reports/perf.md.',
        tools: ['file_read', 'file_write', 'terminal'],
        inputs: ['src/ledger/', 'src/ui/', 'reports/test-report.md'],
        outputs: ['reports/perf.md'],
        allowedWritePaths: ['reports/perf.md'],
        reportsTo: 'CEO',
        maxRetries: 2,
        ceoGateAfter: false,
        position: { x: 1620, y: 320 },
      };

      const reviewer = base.find((n) => n.id === 'reviewer')!;
      reviewer.inputs = ['src/ledger/', 'src/ui/', 'docs/PRD.md', 'docs/architecture.md'];
      reviewer.rejectionTarget = 'sde-ui';

      const qa = base.find((n) => n.id === 'qa')!;
      qa.inputs = ['src/ledger/', 'src/ui/', 'reports/compliance.md'];
      qa.rejectionTarget = 'sde-ledger';
      qa.position = { x: 1380, y: 180 };

      const docs = base.find((n) => n.id === 'docs')!;
      docs.inputs = ['src/ledger/', 'src/ui/', 'reports/test-report.md'];
      docs.position = { x: 1620, y: 110 };

      const release = base.find((n) => n.id === 'release')!;
      release.inputs = [
        'src/ledger/',
        'src/ui/',
        'README.md',
        'docs/api.md',
        'docs/user-guide.md',
        'reports/perf.md',
      ];
      release.rejectionTarget = 'sde-ledger';
      release.position = { x: 1900, y: 180 };

      return {
        id: crypto.randomUUID(),
        name: 'High-Compliance FinTech Factory',
        description:
          '11-node enterprise pipeline with AppSec, Compliance Verifier, and Performance benchmarking.',
        defaultProvider: 'gemini',
        defaultModel: 'gemini-4-neon',
        nodes: [...base, ledgerSde, uiSde, secNode, complianceNode, perfNode],
        edges: [
          { id: 'e-res-arch', source: 'researcher', target: 'architect', kind: 'forward' },
          { id: 'e-arch-lg', source: 'architect', target: 'sde-ledger', kind: 'forward' },
          { id: 'e-arch-ui', source: 'architect', target: 'sde-ui', kind: 'forward' },
          { id: 'e-lg-rev', source: 'sde-ledger', target: 'reviewer', kind: 'forward' },
          { id: 'e-ui-rev', source: 'sde-ui', target: 'reviewer', kind: 'forward' },
          { id: 'e-rev-sec', source: 'reviewer', target: 'security', kind: 'forward' },
          { id: 'e-sec-cmp', source: 'security', target: 'compliance', kind: 'forward' },
          { id: 'e-cmp-qa', source: 'compliance', target: 'qa', kind: 'forward' },
          { id: 'e-qa-docs', source: 'qa', target: 'docs', kind: 'forward' },
          { id: 'e-qa-perf', source: 'qa', target: 'perf', kind: 'forward' },
          { id: 'e-docs-rel', source: 'docs', target: 'release', kind: 'forward' },
          { id: 'e-perf-rel', source: 'perf', target: 'release', kind: 'forward' },
          { id: 'r-rev-ui', source: 'reviewer', target: 'sde-ui', kind: 'rejection' },
          { id: 'r-sec-lg', source: 'security', target: 'sde-ledger', kind: 'rejection' },
          { id: 'r-cmp-lg', source: 'compliance', target: 'sde-ledger', kind: 'rejection' },
          { id: 'r-qa-lg', source: 'qa', target: 'sde-ledger', kind: 'rejection' },
          { id: 'r-rel-lg', source: 'release', target: 'sde-ledger', kind: 'rejection' },
        ],
        limits: { ...DEFAULT_LIMITS },
        createdAt: now,
        updatedAt: now,
      };
    },
  },
  {
    id: 'library-sdk-8',
    name: 'Library & SDK Publisher (8 Nodes)',
    description:
      'API Designer → SDK Core → Type/API Review → Unit & Compat QA → API Docs → Bundle Auditor → Release.',
    create: () => {
      const now = Date.now();
      const base = createDefaultNodes();
      const perfNode: NodeConfig = {
        id: 'bundle-audit',
        name: 'Bundle & Tree-Shake Auditor',
        roleTitle: 'SDK Packaging Engineer',
        category: 'custom',
        avatar: 'BA',
        color: '#c084fc',
        systemPrompt:
          'You are the Bundle & Tree-Shake Auditor. Verify ESM/CJS exports and bundle size in reports/bundle.md.',
        tools: ['file_read', 'file_write', 'terminal'],
        inputs: ['src/', 'package.json', 'README.md'],
        outputs: ['reports/bundle.md'],
        allowedWritePaths: ['reports/bundle.md'],
        reportsTo: 'CEO',
        maxRetries: 2,
        ceoGateAfter: false,
        position: { x: 1540, y: 340 },
      };
      const release = base.find((n) => n.id === 'release')!;
      release.inputs = [...release.inputs, 'reports/bundle.md'];
      const edges = [
        ...createDefaultEdges(),
        { id: 'e-docs-ba', source: 'docs', target: 'bundle-audit', kind: 'forward' as const },
        { id: 'e-ba-rel', source: 'bundle-audit', target: 'release', kind: 'forward' as const },
      ];
      return {
        id: crypto.randomUUID(),
        name: 'Library & SDK Publisher',
        description: '8-node pipeline tailored for npm packages, TypeScript SDKs, and libraries.',
        defaultProvider: 'gemini',
        defaultModel: 'gemini-4-neon',
        nodes: [...base, perfNode],
        edges,
        limits: { ...DEFAULT_LIMITS },
        createdAt: now,
        updatedAt: now,
      };
    },
  },
  {
    id: 'hardened-devsecops-8',
    name: 'Hardened DevSecOps + E2E (8 Nodes)',
    description:
      'Adds a dedicated Security Auditor (OWASP/XSS/dependency audit) and Playwright E2E QA before Release.',
    create: () => {
      const now = Date.now();
      const base = createDefaultNodes();
      const secNode: NodeConfig = {
        id: 'security-auditor',
        name: 'Security Auditor',
        roleTitle: 'Application Security Engineer',
        category: 'reviewer',
        avatar: 'SC',
        color: '#f43f5e',
        systemPrompt:
          'You are the Security Auditor. Audit source code and package.json for XSS, injection, hardcoded secrets, and unsafe dependencies. Run npm audit if available. Write reports/security.md and return a structured JSON verdict.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['src/', 'package.json'],
        outputs: ['reports/security.md'],
        allowedWritePaths: ['reports/security.md'],
        reportsTo: 'CEO',
        rejectionTarget: 'sde',
        maxRetries: 3,
        ceoGateAfter: false,
        isReviewNode: true,
        position: { x: 1020, y: 340 },
      };
      const qaNode = base.find((n) => n.id === 'qa');
      if (qaNode) {
        qaNode.systemPrompt +=
          ' Also generate and run Playwright or Vitest E2E/integration tests when applicable.';
      }
      const release = base.find((n) => n.id === 'release')!;
      release.inputs = [...release.inputs, 'reports/security.md'];
      const edges = [
        ...createDefaultEdges(),
        {
          id: 'e-rev-sec',
          source: 'reviewer',
          target: 'security-auditor',
          kind: 'forward' as const,
        },
        {
          id: 'e-sec-qa',
          source: 'security-auditor',
          target: 'qa',
          kind: 'forward' as const,
        },
        {
          id: 'r-sec-sde',
          source: 'security-auditor',
          target: 'sde',
          kind: 'rejection' as const,
        },
      ];
      return {
        id: crypto.randomUUID(),
        name: 'Hardened DevSecOps + E2E Factory',
        description:
          '8-node security-hardened pipeline with Security Auditor and E2E QA.',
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
];

export interface MacroTemplate {
  id: string;
  label: string;
  description: string;
  nodes: Array<Omit<NodeConfig, 'id' | 'position'> & { localId: string; offsetX: number; offsetY: number }>;
  edges: Array<{ sourceLocalId: string; targetLocalId: string; kind: 'forward' | 'rejection' }>;
}

export const MACRO_TEMPLATES: MacroTemplate[] = [
  {
    id: 'impl-review-qa',
    label: 'SDE → Reviewer → QA Loop',
    description: 'Reusable 3-node implementation, code review, and QA subgraph.',
    nodes: [
      {
        localId: 'sde',
        offsetX: 0,
        offsetY: 0,
        name: 'Feature SDE',
        roleTitle: 'Software Engineer',
        category: 'sde',
        avatar: 'SD',
        color: '#38bdf8',
        systemPrompt: 'Implement the assigned feature cleanly in src/feature/.',
        tools: ['file_read', 'file_write', 'terminal', 'diff_viewer'],
        inputs: ['docs/architecture.md'],
        outputs: ['src/feature/'],
        allowedWritePaths: ['src/feature/'],
        maxRetries: 3,
        ceoGateAfter: false,
      },
      {
        localId: 'rev',
        offsetX: 280,
        offsetY: 0,
        name: 'Feature Reviewer',
        roleTitle: 'Code Reviewer',
        category: 'reviewer',
        avatar: 'RV',
        color: '#fbbf24',
        systemPrompt: 'Review src/feature/ and output reports/feature-review.md with JSON verdict.',
        tools: ['file_read', 'file_write', 'diff_viewer'],
        inputs: ['src/feature/'],
        outputs: ['reports/feature-review.md'],
        allowedWritePaths: ['reports/feature-review.md'],
        isReviewNode: true,
        maxRetries: 3,
        ceoGateAfter: false,
      },
      {
        localId: 'qa',
        offsetX: 560,
        offsetY: 0,
        name: 'Feature QA',
        roleTitle: 'QA Engineer',
        category: 'qa',
        avatar: 'QA',
        color: '#34d399',
        systemPrompt: 'Write and run tests for src/feature/ and output reports/feature-qa.md.',
        tools: ['file_read', 'file_write', 'test_runner', 'terminal'],
        inputs: ['src/feature/', 'reports/feature-review.md'],
        outputs: ['reports/feature-qa.md'],
        allowedWritePaths: ['tests/', 'reports/feature-qa.md'],
        isReviewNode: true,
        requiresCommandVerification: true,
        maxRetries: 3,
        ceoGateAfter: false,
      },
    ],
    edges: [
      { sourceLocalId: 'sde', targetLocalId: 'rev', kind: 'forward' },
      { sourceLocalId: 'rev', targetLocalId: 'qa', kind: 'forward' },
      { sourceLocalId: 'rev', targetLocalId: 'sde', kind: 'rejection' },
      { sourceLocalId: 'qa', targetLocalId: 'sde', kind: 'rejection' },
    ],
  },
  {
    id: 'sec-e2e-gate',
    label: 'Security + E2E Gate',
    description: 'Security Auditor followed by E2E Test Runner.',
    nodes: [
      {
        localId: 'sec',
        offsetX: 0,
        offsetY: 0,
        name: 'Security Gate',
        roleTitle: 'AppSec Auditor',
        category: 'reviewer',
        avatar: 'SC',
        color: '#f43f5e',
        systemPrompt: 'Audit src/ for security vulnerabilities and write reports/security.md.',
        tools: ['file_read', 'file_write', 'terminal'],
        inputs: ['src/'],
        outputs: ['reports/security.md'],
        allowedWritePaths: ['reports/security.md'],
        isReviewNode: true,
        maxRetries: 2,
        ceoGateAfter: false,
      },
      {
        localId: 'e2e',
        offsetX: 280,
        offsetY: 0,
        name: 'E2E Runner',
        roleTitle: 'Playwright QA',
        category: 'qa',
        avatar: 'E2',
        color: '#a78bfa',
        systemPrompt: 'Run end-to-end tests and write reports/e2e-report.md.',
        tools: ['file_read', 'file_write', 'test_runner', 'terminal'],
        inputs: ['src/', 'reports/security.md'],
        outputs: ['reports/e2e-report.md'],
        allowedWritePaths: ['tests/', 'reports/e2e-report.md'],
        isReviewNode: true,
        requiresCommandVerification: true,
        maxRetries: 2,
        ceoGateAfter: false,
      },
    ],
    edges: [{ sourceLocalId: 'sec', targetLocalId: 'e2e', kind: 'forward' }],
  },
];
