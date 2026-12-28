# RoleGraph — AI Software Factory Builder

**RoleGraph** is a browser-only **AI Software Factory Builder** where you act as the **CEO** over a customizable graph of AI employees called **Nodes**. Submit a project idea (or import an existing JavaScript/TypeScript codebase), and your Nodes collaborate through a validated directed acyclic graph (DAG) with review loops, CEO gates, and isolated WebContainer execution to produce research, product specs, architecture, code, reviews, tests, documentation, and a downloadable ZIP release.

---

## Table of Contents

- [Core Capabilities](#core-capabilities)
- [Default 7-Node Blueprint](#default-7-node-blueprint)
- [Orchestration & Governance Rules](#orchestration--governance-rules)
- [AI Connections (BYOK) & Adapters](#ai-connections-byok--adapters)
- [WebContainer Runtime & Security](#webcontainer-runtime--security)
- [Views & User Workflows](#views--user-workflows)
- [Blueprint Marketplace & Role Templates](#blueprint-marketplace--role-templates)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Testing & Verification](#testing--verification)

---

## Core Capabilities

- **Browser-Only Architecture:** Zero backend required. All state, runs, logs, and workspace artifacts persist locally in **IndexedDB**, while preferences and optional encrypted API keys live in `localStorage`.
- **Visual Factory Canvas (React Flow):** Drag-and-drop Node graph showing live Node statuses (`Idle`, `Queued`, `Working`, `Waiting for Review`, `Waiting for CEO`, `Rework`, `Completed`, `Failed`, `Escalated`), forward edges, dashed rejection loops, and validation error highlights.
- **Strict Engine-Enforced Permissions:** Tool access (`web_search`, `file_read`, `file_write`, `terminal`, `test_runner`, `diff_viewer`) and write-path allowlists are enforced by the orchestration engine—not by prompt instructions.
- **Parallel SDE Execution:** Supports multiple SDE Nodes (such as Frontend and Backend SDEs) working concurrently with strict `tasks.json` file-ownership enforcement; downstream Code Review waits until all upstream SDEs complete.
- **Time-Travel Snapshots & Replay:** Captures workspace snapshots after every Node so you can replay execution from any Node in the Activity Feed.
- **Offline Demo Mode:** Replays a complete simulated software factory run (including a Code Reviewer → SDE rejection loop and CEO gates) with zero network calls.
- **Export & Import:** Download generated projects as a `.zip`, import existing codebases via ZIP upload or public GitHub URL (with file-count and byte limits), and export/import full Factory + Run bundles as JSON.

---

## Default 7-Node Blueprint

| Node | Input Contract | Output Contract | Allowed Write Paths | Rejects To |
|---|---|---|---|---|
| **Researcher** | `project_idea` | `docs/research.md` | `docs/research.md` | — |
| **Architect / PM** | `docs/research.md` | `docs/PRD.md`, `docs/architecture.md`, `tasks.json` | `docs/PRD.md`, `docs/architecture.md`, `tasks.json` | — |
| **SDE** | `docs/PRD.md`, `docs/architecture.md`, `tasks.json` | `src/`, `package.json` | `src/`, `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html` | — |
| **Code Reviewer** | `src/`, `docs/PRD.md`, `docs/architecture.md` | `reports/review.md` | `reports/review.md` | `SDE` |
| **QA / Tester** | `src/`, `docs/PRD.md`, `reports/review.md` | `tests/`, `reports/test-report.md` | `tests/`, `reports/test-report.md` | `SDE` |
| **Docs** | `src/`, `reports/test-report.md` | `README.md`, `docs/api.md`, `docs/user-guide.md` | `README.md`, `docs/api.md`, `docs/user-guide.md` | — |
| **Release Manager** | `src/`, `README.md`, `docs/api.md`, `docs/user-guide.md`, `reports/test-report.md` | `reports/release.md` | `reports/release.md` | `SDE` |

---

## Orchestration & Governance Rules

- **Graph Validation:** Before any run starts, `validateFactoryGraph` verifies that forward edges form a DAG (no cycles), there are no orphan Nodes, every required input has an upstream producer, and every rejection target is strictly upstream.
- **Structured JSON Verdicts:** Reviewing Nodes (`Code Reviewer`, `QA / Tester`, `Release Manager`) must return strict JSON:
  ```json
  {
    "verdict": "approve" | "reject",
    "target": "sde",
    "issues": [{ "file": "src/...", "severity": "major", "description": "..." }]
  }
  ```
  Verdicts are never inferred from free text. Invalid JSON is retried once; a second failure marks the Node `Failed`. `QA / Tester` and `Release Manager` cannot approve unless their last executed command exited with code `0`.
- **Rework & Retry Escalation:** Retry limits count per rejection edge per run and do not reset. Any rework after rejection automatically re-queues downstream `Code Reviewer` and `QA / Tester` Nodes. When a retry limit is exceeded, the run pauses and escalates to the CEO to:
  1. Provide guidance and grant `+1` attempt,
  2. Accept with known issues (recorded in `reports/release.md`), or
  3. Stop the run.
- **CEO Gates & Inline Editing:** Optional gates after any Node (enabled by default after `Architect / PM` and `Release Manager`). At a gate, the CEO can inspect and edit output artifacts inline before approving, or reject with a comment (CEO rejections do not count against retry limits).
- **Run Controls & Safety Caps:**
  - **Pause:** Finishes in-flight model calls and starts no new ones.
  - **Stop:** Aborts in-flight calls via `AbortController` while preserving artifacts.
  - **Resume:** Checkpoints `RunState` to IndexedDB after every Node so runs can resume cleanly after page reload.
  - **Caps:** Configurable `tokenCap`, `costCapUsd`, `maxModelCalls`, `maxToolStepsPerNode`, and `commandTimeoutMs`. Reaching a cap pauses the run for CEO decision.
  - **Cross-Tab Run Lock:** Uses `BroadcastChannel` + `localStorage` lease to allow only one active run per Factory and prevent two tabs from driving the same run.

---

## AI Connections (BYOK) & Adapters

RoleGraph uses a unified `LLMProviderAdapter` interface (`testConnection`, `listModels`, `generate`):

- **Google Gemini (`GeminiAdapter`):** Direct browser REST/SSE streaming calls, model listing, latency check, and live `google_search` grounding for the `web_search` tool. Suggested models include `gemini-4-carbon`, `gemini-4-neon`, `gemini-helium`, and `gemini-3.5-flash-lite`.
- **Anthropic Claude (`ClaudeAdapter`):** Direct browser Messages API calls (`anthropic-dangerous-direct-browser-access: true`), SSE streaming, and tool use. Suggested models include `claude-fable-5-2`, `claude-opus-5-6`, `claude-sonnet-5-6`, and `claude-haiku-5-5`.
- **OpenAI-Compatible / Local Ollama (`OpenAICompatAdapter`):** Connects to local Ollama (`http://localhost:11434/v1`), LM Studio, or OpenRouter endpoints.
- **Offline Simulator (`DemoAdapter`):** Zero-network scripted run for testing and demos.
- **Retry & Error Policy:** Exponential backoff on rate limits (`429`) and server errors (`5xx` / `529`), never retrying authentication errors (`401` / `403`). Unavailable models pause the run and prompt the CEO rather than switching silently.
- **Key Storage & Pricing:** Keys stay in session memory by default and are never written to logs, exports, run history, or the WebContainer. Optional **"Remember on this device"** encrypts keys with a user passphrase using WebCrypto (`PBKDF2` + `AES-GCM`). Cost calculations use an editable pricing table labeled as estimates.

---

## WebContainer Runtime & Security

- **WebContainer Execution:** Generated JavaScript/TypeScript projects install dependencies, build, and run tests inside `@webcontainer/api`. When a dev server starts inside the WebContainer, its `server-ready` URL is rendered in the sandboxed **Live App** preview pane.
- **Cross-Origin Isolation:** `vite.config.ts` serves `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers in both dev and preview modes. When Cross-Origin Isolation is unavailable (or in Demo Mode), RoleGraph falls back cleanly to `VirtualWorkspaceRuntime`.
- **Untrusted Data & XSS Defense:** Uploaded code, web search results, and generated files are wrapped in `<untrusted_data>` delimiters so embedded text cannot alter Node permissions. Markdown previews are sanitized with **DOMPurify** before rendering.

---

## Views & User Workflows

1. **Canvas:** Visual React Flow graph, `+ Add Node` & Role Template picker, and right-hand **Inspector Drawer** for editing Node personas, tools, input/output contracts, write paths, provider/model overrides, rejection targets, and CEO gates.
2. **Intake & Run:** Project idea input, ZIP / public GitHub repository import (up to 120 text files / 2 MB), Demo vs. Live BYOK toggle, gate and limit configuration, and Start / Pause / Resume / Stop / Reset controls.
3. **Activity:** Real-time timeline of Node handoffs, tool calls, rejections with retry counts, tokens, estimated costs, live streaming output, and **Time-Travel Replay** buttons.
4. **Explorer:** File tree, syntax-highlighted code viewer with inline CEO annotations, sanitized Markdown preview, unified diffs, interactive **Terminal**, sandboxed **Live App** preview, and ZIP download.
5. **Dashboard:** Factory CRUD, JSON bundle export/import, **Blueprint Marketplace**, **Run History & Node Performance**, **Run-to-Run Diff & A/B Benchmark Comparison**, and **AI Connections (BYOK)**.

---

## Blueprint Marketplace & Role Templates

Built-in Factory presets available from **Dashboard → Blueprint Marketplace**:
- **Default 7-Node Software Factory**
- **Parallel Frontend + Backend SDEs** (fans out `Architect / PM` → `SDE Frontend` + `SDE Backend` → `Code Reviewer`)
- **Security Audit Pipeline** (inserts an `AppSec` reviewing Node before QA)
- **Bug-Fix & Refactor Factory** (streamlined 4-Node pipeline for existing repositories)

---

## Project Structure

```text
src/
├── components/
│   ├── ActivityFeedView.tsx      # Live timeline, streaming output, time-travel replay
│   ├── DashboardView.tsx         # Factories, blueprints, A/B run comparison, BYOK settings
│   ├── FactoryCanvas.tsx         # React Flow DAG canvas & role template picker
│   ├── InspectorDrawer.tsx       # Node configuration drawer
│   ├── Modals.tsx                # Native <dialog> Onboarding & CEO Gate/Escalation modals
│   ├── ProjectIntakeView.tsx     # Idea intake, ZIP/GitHub import, run controls
│   ├── TopBar.tsx                # Navigation, Factory switcher, token/cost meter
│   └── WorkspaceExplorerView.tsx # File tree, Markdown preview, diffs, Terminal, Live App
├── data/
│   ├── blueprints.ts             # Preset Factory blueprints & Node role templates
│   └── defaultBlueprint.ts       # Default 7-Node Factory definition
├── engine/
│   ├── __tests__/                # Automated Vitest suite for the orchestration engine
│   ├── graphValidator.ts         # DAG, orphan, producer, and rejection-target validation
│   ├── orchestrator.ts           # State machine, tool enforcement, verdicts, gates, replay
│   ├── permissions.ts            # Path normalization, allowlists, tasks.json ownership
│   └── verdictParser.ts          # Strict structured JSON verdict parser
├── llm/
│   ├── claudeAdapter.ts          # Anthropic Claude browser adapter
│   ├── demoAdapter.ts            # Offline scripted Demo Mode adapter
│   ├── geminiAdapter.ts          # Google Gemini adapter + google_search grounding
│   ├── keyVault.ts               # Session memory & WebCrypto AES-GCM key storage
│   ├── openaiCompatAdapter.ts    # OpenAI-compatible / Ollama adapter
│   ├── pricing.ts                # Suggested models & editable cost estimation table
│   └── retry.ts                  # Exponential backoff helper
├── runtime/
│   ├── codebaseImportExport.ts   # ZIP export/import & public GitHub repo fetcher
│   └── workspaceRuntime.ts       # WebContainer & VirtualWorkspaceRuntime
├── storage/
│   ├── db.ts                     # IndexedDB persistence (idb)
│   ├── exportImport.ts           # Factory & Run JSON bundle export/import
│   └── runLock.ts                # Cross-tab run lock (BroadcastChannel + localStorage)
├── types/                        # TypeScript domain contracts
└── utils/
    └── sanitizeHtml.ts           # DOMPurify-sanitized Markdown renderer
```

---

## Getting Started

### Prerequisites
- Node.js 20+ and npm 10+

### Installation & Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser. Vite is configured with COOP/COEP headers so WebContainer boots automatically in supported browsers.

### Production Build

```bash
npm run build
npm run preview
```

---

## Testing & Verification

Run the automated orchestration engine test suite:

```bash
npm test
```

The test suite in [src/engine/__tests__/orchestrator.test.ts](file:///Users/bhushanshrirame/Projects/RoleGraph/src/engine/__tests__/orchestrator.test.ts) verifies:
- Forward DAG cycle detection, orphan detection, missing producer checks, and upstream rejection target validation
- Path write-permission enforcement and parallel SDE `tasks.json` file ownership
- Strict JSON verdict parsing (never inferring from free text)
- Retry limits, escalation to CEO, and `+1` attempt with guidance
- CEO gate rejection without incrementing retry counters and checkpoint resume
- Full end-to-end Demo Mode run, Blueprint Marketplace validation, and time-travel Node replay

---

## Commercial & API Notes

- **WebContainer:** Commercial deployments of `@webcontainer/api` require a license from StackBlitz.
- **Browser BYOK Security:** API keys used in the browser can be read by malicious scripts or browser extensions; always use dedicated keys with spending limits.
