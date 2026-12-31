import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FolderTree,
  KeyRound,
  Layers,
  Play,
  Workflow,
  X,
} from 'lucide-react';
import type { AppView } from './TopBar';

interface TutorialModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateView: (view: AppView) => void;
}

interface TutorialStep {
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  icon: React.ReactNode;
  targetView: AppView;
  actionLabel: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: 'Welcome to RoleGraph — You Are the CEO',
    subtitle: 'Overview of Your AI Software Factory',
    description:
      'RoleGraph turns a project idea (or existing codebase) into researched specs, architecture, code, reviews, tests, documentation, and a packaged ZIP using specialized AI employees called Nodes.',
    highlights: [
      'Forward edges form a validated DAG; dashed amber edges are rejection loops.',
      'Tool access and file write paths are strictly enforced by the engine.',
      'Runs checkpoint after every Node so you can pause, resume, or replay anytime.',
    ],
    icon: <Cpu className="w-5 h-5 text-indigo-400" />,
    targetView: 'home',
    actionLabel: 'Stay on Home',
  },
  {
    title: '1. Create a Project from a Blueprint',
    subtitle: 'Home & Blueprint Marketplace',
    description:
      'Start on the Home page by describing what you want to build and picking a Factory blueprint—from the 7-Node Default to 10–11 Node Parallel SDE and Security Audit squads.',
    highlights: [
      'Choose Demo Mode (offline simulator) or Live BYOK (real AI models).',
      'Click "Create Project & Customize Canvas" or jump straight to Run Control.',
      'All your saved Factories are isolated per signed-in account.',
    ],
    icon: <Layers className="w-5 h-5 text-sky-400" />,
    targetView: 'home',
    actionLabel: 'Go to Home',
  },
  {
    title: '2. Customize Nodes on the Factory Canvas',
    subtitle: 'Canvas & Inspector Drawer',
    description:
      'Click any Node on the React Flow canvas to open the Inspector Drawer. Customize its persona, allowed tools, input/output contracts, write paths, provider/model, and optional per-Node API key.',
    highlights: [
      'Use "+ Add Node" or "+ Role Template..." to add Frontend/Backend SDEs or Auditors.',
      'Toggle "Require CEO Gate after this Node" to pause for your approval.',
      'Graph validation blocks Start if there are cycles, orphans, or missing producers.',
    ],
    icon: <Workflow className="w-5 h-5 text-emerald-400" />,
    targetView: 'canvas',
    actionLabel: 'Open Canvas',
  },
  {
    title: '3. Connect AI Keys or Try Demo Mode',
    subtitle: 'Dashboard → AI Connections (BYOK)',
    description:
      'Connect your own API keys for Google Gemini, Anthropic Claude, OpenAI, or a local Ollama / OpenAI-compatible server. No keys? Demo Mode simulates a full run offline.',
    highlights: [
      'Keys stay in session memory (or OS Keychain in the Electron desktop app).',
      'Test Connection verifies latency and fetches available models at zero cost.',
      'You can also set an optional API key override on individual Nodes.',
    ],
    icon: <KeyRound className="w-5 h-5 text-amber-400" />,
    targetView: 'dashboard',
    actionLabel: 'Open AI Connections',
  },
  {
    title: '4. Launch, Govern & Time-Travel Replay',
    subtitle: 'Intake & Run + Activity Feed',
    description:
      'In Intake & Run, enter your idea (or upload a ZIP / public GitHub repo / local folder) and click Start Factory Run. Watch live handoffs, tool calls, and token/cost meters in Activity.',
    highlights: [
      'CEO Gates let you edit generated specs inline before approving or rejecting.',
      'When a review retry limit is reached, RoleGraph escalates to you for guidance.',
      'Click "Replay" on any Node handoff in Activity to fork and re-run from that point.',
    ],
    icon: <Activity className="w-5 h-5 text-purple-400" />,
    targetView: 'intake',
    actionLabel: 'Go to Intake & Run',
  },
  {
    title: '5. Inspect, Test, Preview & Export ZIP',
    subtitle: 'Workspace Explorer',
    description:
      'Browse every generated file in Explorer: view code, attach inline CEO feedback, inspect unified diffs, read sanitized Markdown previews, run tests in the Terminal, and download a ZIP.',
    highlights: [
      'Click "Run in WebContainer" (browser) or use native shell (Electron desktop).',
      'Preview running web apps directly inside the sandboxed Live App tab.',
      'Download your finished project anytime with the ZIP button.',
    ],
    icon: <FolderTree className="w-5 h-5 text-rose-400" />,
    targetView: 'explorer',
    actionLabel: 'Open Explorer',
  },
];

export const TutorialModal: React.FC<TutorialModalProps> = ({
  open,
  onClose,
  onNavigateView,
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setStepIdx(0);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const step = TUTORIAL_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TUTORIAL_STEPS.length - 1;

  return (
    <dialog
      ref={ref}
      aria-labelledby="tutorial-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-full max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
            {step.icon}
          </div>
          <div>
            <div className="text-[11px] font-mono text-indigo-400 uppercase tracking-wider">
              Step {stepIdx + 1} of {TUTORIAL_STEPS.length} · {step.subtitle}
            </div>
            <h1 id="tutorial-title" className="text-base font-semibold text-zinc-100 mt-0.5">
              {step.title}
            </h1>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close tutorial"
          className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Progress dots */}
      <div className="flex items-center gap-1.5 mb-4">
        {TUTORIAL_STEPS.map((s, i) => (
          <button
            key={s.title}
            type="button"
            onClick={() => setStepIdx(i)}
            aria-label={`Go to step ${i + 1}`}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              i === stepIdx
                ? 'bg-indigo-500'
                : i < stepIdx
                  ? 'bg-indigo-500/40'
                  : 'bg-zinc-800'
            }`}
          />
        ))}
      </div>

      <p className="text-xs text-zinc-300 leading-relaxed mb-4">{step.description}</p>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 flex flex-col gap-2 mb-5">
        {step.highlights.map((item) => (
          <div key={item} className="flex items-start gap-2 text-xs text-zinc-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>{item}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200"
          >
            Skip Tutorial
          </button>
          {stepIdx > 0 && (
            <button
              type="button"
              onClick={() => {
                onNavigateView(step.targetView);
                onClose();
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-200"
            >
              <Play className="w-3 h-3 text-indigo-400" />
              {step.actionLabel}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!isFirst && (
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
          {!isLast ? (
            <button
              type="button"
              autoFocus
              onClick={() => setStepIdx((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1))}
              className="flex items-center gap-1 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Finish & Start Building
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
};
