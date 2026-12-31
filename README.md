# RoleGraph — AI Software Factory Builder

**RoleGraph** is a **Hybrid Desktop (Electron) & Browser-Only AI Software Factory Builder** where you act as the **CEO** over a customizable graph of AI employees called **Nodes**. Submit a project idea, select a local folder on disk, or import an existing codebase, and your Nodes collaborate through a validated directed acyclic graph (DAG) with review loops, CEO gates, and isolated execution to produce research, product specs, architecture, code, reviews, tests, documentation, and a downloadable ZIP release.

---

## Table of Contents

- [Core Capabilities](#core-capabilities)
- [Desktop (Electron) vs. Browser Mode](#desktop-electron-vs-browser-mode)
- [Default 7-Node Blueprint & Marketplace](#default-7-node-blueprint--marketplace)
- [Orchestration & Governance Rules](#orchestration--governance-rules)
- [AI Connections (BYOK) & Per-Node Keys](#ai-connections-byok--per-node-keys)
- [Authentication & Per-User Isolation](#authentication--per-user-isolation)
- [Views & User Workflows](#views--user-workflows)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Testing & Verification](#testing--verification)

---

## Core Capabilities

- **Hybrid Desktop + Web Architecture:** Run as a native **Electron Desktop App** (with OS Keychain `safeStorage`, native filesystem & shell execution, local folder picker, and OS notifications) or as a **100% browser-only** static web app backed by IndexedDB and WebContainer.
- **Two-Stage Home Experience:** Includes a public **Landing Page** explaining what RoleGraph does and how to use it before sign-in, plus an authenticated **Project Home** for creating projects from blueprints and managing saved Factories.
- **Visual Factory Canvas (React Flow):** Drag-and-drop Node graph showing live Node statuses (`Idle`, `Queued`, `Working`, `Waiting for Review`, `Waiting for CEO`, `Rework`, `Completed`, `Failed`, `Escalated`), forward edges, dashed rejection loops, and a mini-legend.
- **Strict Engine-Enforced Permissions:** Tool access (`web_search`, `file_read`, `file_write`, `terminal`, `test_runner`, `diff_viewer`) and write-path allowlists are enforced by the orchestration engine—never left to prompt promises.
- **Parallel SDE Execution:** Supports multiple SDE Nodes (e.g., Frontend, Backend, Shared/Infra) working concurrently with strict `tasks.json` file-ownership enforcement; downstream Code Review waits until all upstream SDEs complete.
- **Time-Travel Snapshots & Replay:** Captures workspace snapshots after every Node so you can replay execution from any Node in the Activity Feed.
- **Offline Demo Mode:** Replays a complete simulated software factory run (including a Code Reviewer → SDE rejection loop and CEO gates) with zero network calls.
- **Export & Import:** Download generated projects as `.zip`, import existing codebases via ZIP upload or public GitHub URL (up to 120 text files / 2 MB), and export/import full Factory + Run JSON bundles.

---

## Desktop (Electron) vs. Browser Mode

| Capability | Electron Desktop App | Browser Web App |
|---|---|---|
| **Workspace Runtime** | `NativeWorkspaceRuntime` (any language/runtime via native FS & shell) | `WebContainerWorkspaceRuntime` (JS/TS with COOP/COEP) or `VirtualWorkspaceRuntime` |
| **Local Repo Access** | **Select Local Folder** dialog directly on disk | ZIP upload or public GitHub URL import |
| **API Key Storage** | OS Keychain via Electron `safeStorage` (`userData/vault.enc.json`) | Session memory or WebCrypto `PBKDF2` + `AES-GCM` in `localStorage` |
| **Persistence** | `userData/store-*.json` mirrored with IndexedDB | IndexedDB (`rolegraph-db`) with automatic old-run pruning |
| **Notifications** | Native OS notifications on CEO Gates & Escalations | In-app toast notifications & `<dialog>` modals |

---

## Default 7-Node Blueprint & Marketplace

### Default 7-Node Blueprint

| Node | Input Contract | Output Contract | Allowed Write Paths | Rejects To |
|---|---|---|---|---|
| **Researcher** | `project_idea` | `docs/research.md` | `docs/research.md` | — |
| **Architect / PM** | `docs/research.md` | `docs/PRD.md`, `docs/architecture.md`, `tasks.json` | `docs/PRD.md`, `docs/architecture.md`, `tasks.json` | — |
| **SDE** | `docs/PRD.md`, `docs/architecture.md`, `tasks.json` | `src/`, `package.json` | `src/`, `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html` | — |
| **Code Reviewer** | `src/`, `docs/PRD.md`, `docs/architecture.md` | `reports/review.md` | `reports/review.md` | `SDE` |
| **QA / Tester** | `src/`, `docs/PRD.md`, `reports/review.md` | `tests/`, `reports/test-report.md` | `tests/`, `reports/test-report.md` | `SDE` |
| **Docs** | `src/`, `reports/test-report.md` | `README.md`, `docs/api.md`, `docs/user-guide.md` | `README.md`, `docs/api.md`, `docs/user-guide.md` | — |
| **Release Manager** | `src/`, `README.md`, `docs/api.md`, `docs/user-guide.md`, `reports/test-report.md` | `reports/release.md` | `reports/release.md` | `SDE` |

### Blueprint Marketplace Presets
Available in **Home** and **Dashboard → Blueprint Marketplace**:
- **Default 7-Node Software Factory**
- **Parallel Frontend + Backend SDEs** (8 Nodes)
- **Security Audit Pipeline** (8 Nodes)
- **Bug-Fix & Refactor Factory** (4 Nodes)
- **Enterprise Full-Stack Squad** (10 Nodes: 3 parallel SDEs + Code Review + Security Audit + QA + Docs + Release)
- **AI & Agentic App Factory** (9 Nodes: Core AI SDE + Prompt/Eval Engineer + Red-Team Safety Tester)
- **High-Compliance FinTech Factory** (11 Nodes: Ledger & UI SDEs + AppSec + Compliance Verifier + Perf Engineer)
- **Library & SDK Publisher** (8 Nodes: includes Bundle & Tree-Shake Auditor)

---

## Orchestration & Governance Rules

- **Graph Validation:** `validateFactoryGraph` enforces forward DAG acyclicity, no orphan Nodes, upstream producers for every required input, and upstream-only rejection targets.
- **Structured JSON Verdicts:** Reviewing Nodes must return strict JSON (`{ "verdict": "approve" | "reject", "target": nodeId, "issues": [...] }`). Invalid JSON is retried once, then marked `Failed`. `QA / Tester` and `Release Manager` cannot approve without a `0` command exit code.
- **Rework & Escalation:** Retry limits count per rejection edge per run and do not reset. Rework re-queues downstream `Code Reviewer` and `QA / Tester`. Exceeding a limit pauses and escalates to the CEO (`+1` attempt with guidance, accept with known issues, or stop).
- **CEO Gates & Inline Editing:** At any gate, the CEO can inspect and edit output artifacts inline before approving, or reject with a comment (without counting against retry limits).
- **Run Controls & Safety Caps:** Pause, Stop, Resume from IndexedDB checkpoints, `tokenCap`, `costCapUsd`, `maxModelCalls`, `maxToolStepsPerNode`, `commandTimeoutMs`, and cross-tab run locking (`BroadcastChannel` + `localStorage` lease).

---

## AI Connections (BYOK) & Per-Node Keys

- **Supported Providers:**
  - **Google Gemini (`GeminiAdapter`):** Direct streaming + live `google_search` grounding for `web_search`.
  - **Anthropic Claude (`ClaudeAdapter`):** Direct Messages API (`anthropic-dangerous-direct-browser-access: true`) with SSE streaming and tool use.
  - **OpenAI (`OpenAIAdapter`):** Direct OpenAI API (`gpt-5`, `gpt-5-mini`, `o4-mini`, `gpt-4.1`).
  - **OpenAI-Compatible / Local Ollama (`OpenAICompatAdapter`):** Connects to Ollama (`http://localhost:11434/v1`), LM Studio, or OpenRouter.
  - **Offline Demo Simulator (`DemoAdapter`):** Zero-network simulated run.
- **Optional Per-Node API Keys:** Any Node in the **Inspector Drawer** can optionally specify its own API key override (kept in session memory / OS `safeStorage`, never exported), falling back to the global provider key when blank.
- **Retry Policy & Pricing:** Exponential backoff on `429` / `5xx` / `529`, never retrying `401` / `403`. Cost estimates use an editable pricing table.

---

## Authentication & Per-User Isolation

- Local CEO Sign In / Registration ([src/auth/authStore.ts](file:///Users/bhushanshrirame/Projects/RoleGraph/src/auth/authStore.ts)) using salted **WebCrypto `PBKDF2`** (120,000 iterations, `SHA-256`) stored in IndexedDB (`users` store) and mirrored to Electron `userData`.
- Factories and Runs are scoped by `ownerId` so multiple CEO accounts on the same device stay isolated, with a **Continue as Guest** option for quick demos.

---

## Views & User Workflows

1. **Landing Page / Home:** Public overview & 4-step guide before sign-in; project creation & saved Factories after sign-in or Guest entry.
2. **Canvas:** React Flow DAG, `+ Add Node` & Role Template picker, and **Inspector Drawer**.
3. **Intake & Run:** Project idea input, ZIP / public GitHub import, Electron **Select Local Folder** picker, Live/Demo toggle, CEO Gates, Safety Limits, and Run Controls.
4. **Activity:** Real-time timeline of handoffs, tool calls, rejections, tokens, estimated cost, live streaming output, and **Time-Travel Replay**.
5. **Explorer:** File tree, code viewer with inline CEO annotations, sanitized Markdown preview (`DOMPurify`), unified diffs, interactive **Terminal**, **Run in WebContainer** button, sandboxed **Live App** preview, and ZIP download.
6. **Dashboard:** Factory CRUD, JSON bundle export/import, **Blueprint Marketplace**, **Run History & Node Performance**, **Run-to-Run Diff & A/B Benchmark Comparison**, and **AI Connections (BYOK)**.

---

## Project Structure

```text
electron/
├── main.ts                       # Electron main process, safeStorage vault, native FS/shell IPC
└── preload.ts                    # Sandboxed contextBridge API (window.rolegraphDesktop)
public/
└── _headers                      # Cloudflare Pages / Netlify COOP, COEP & immutable cache headers
src/
├── auth/                         # WebCrypto PBKDF2 local CEO auth & tests
├── components/                   # Responsive TopBar, LandingPage, HomeView, Canvas, Explorer, etc.
├── data/                         # Default 7-node blueprint & 8 Blueprint Marketplace presets
├── electron/                     # Typed Electron IPC bridge (isElectronApp / getDesktopAPI)
├── engine/                       # Graph validator, permissions, verdict parser, orchestrator & tests
├── llm/                          # Gemini, Claude, OpenAI, OpenAI-Compat, Demo adapters & keyVault
├── runtime/                      # NativeWorkspaceRuntime, WebContainer & VirtualWorkspaceRuntime
├── storage/                      # IndexedDB + Electron userData sync, export/import, cross-tab lock
├── types/                        # TypeScript domain contracts
└── utils/                        # DOMPurify-sanitized Markdown renderer
```

---

## Getting Started

### Prerequisites
- Node.js 20+ and npm 10+

### Web App (Development & Production)

```bash
npm install
npm run dev       # Starts Vite on http://localhost:5173/ with COOP/COEP headers
npm run build     # Type-checks and builds code-split dist/ for Vercel / Cloudflare Pages
```

### Electron Desktop App

```bash
npm run electron:dev     # Starts Vite + launches Electron desktop window
npm run electron:build   # Builds distributable installers (.dmg / .exe / .AppImage) in release/
```

---

## Testing & Verification

Run the automated test suite (`vitest`):

```bash
npm test
```

**13/13 tests** across [src/engine/__tests__/orchestrator.test.ts](file:///Users/bhushanshrirame/Projects/RoleGraph/src/engine/__tests__/orchestrator.test.ts) and [src/auth/__tests__/authStore.test.ts](file:///Users/bhushanshrirame/Projects/RoleGraph/src/auth/__tests__/authStore.test.ts) cover:
- Forward DAG validation, cycle/orphan/producer checks, and upstream rejection targets
- Path write-permission enforcement and parallel SDE `tasks.json` file ownership
- Strict JSON verdict parsing, retry limits, CEO escalation, CEO gates, and checkpoint resume
- Full end-to-end Demo Mode run, all 8 Blueprint Marketplace presets, time-travel Node replay, and per-Node API key resolution
- Salted PBKDF2 registration/login and per-user `ownerId` IndexedDB isolation

---

## License & Notes

- **License:** [MIT](file:///Users/bhushanshrirame/Projects/RoleGraph/LICENSE)
- **WebContainer:** Commercial browser deployments of `@webcontainer/api` require a license from StackBlitz (not required when running in Electron desktop mode via `NativeWorkspaceRuntime`).
