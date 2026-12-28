# RoleGraph

**RoleGraph** is a browser-only AI Software Factory Builder where you act as CEO over a customizable graph of AI employees (Nodes) that research, architect, code, review, test, document, and package JavaScript/TypeScript projects.

## Features
- **Factory Canvas (React Flow):** Visual DAG of Nodes with forward & rejection edges, Node Inspector Drawer, and live graph validation.
- **Orchestration Engine:** Strict JSON verdicts, per-edge retry limits, rework propagation through Code Reviewer & QA, CEO Gates, Escalations, Pause/Stop/Resume checkpoints, and parallel SDE `tasks.json` file-ownership enforcement.
- **BYOK AI Connections:** Direct browser adapters for Google Gemini and Anthropic Claude (`anthropic-dangerous-direct-browser-access: true`), plus an offline **Demo Mode** simulator. Optional WebCrypto (`PBKDF2` + `AES-GCM`) passphrase key encryption.
- **WebContainer & Explorer:** JS/TS execution in WebContainer (with COOP/COEP headers) or virtual workspace fallback, sanitized Markdown preview, diffs, and ZIP import/export.

## Development

```bash
npm install
npm test
npm run build
npm run dev
```
