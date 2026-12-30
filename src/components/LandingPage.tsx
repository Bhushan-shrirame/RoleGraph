import React from 'react';
import {
  ArrowRight,
  Cpu,
  FolderArchive,
  GitBranch,
  KeyRound,
  Layers,
  LogIn,
  Play,
  ShieldCheck,
  Terminal,
  Workflow,
} from 'lucide-react';

interface LandingPageProps {
  onOpenAuth: () => void;
  onContinueAsGuest: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onContinueAsGuest,
}) => {
  const steps = [
    {
      num: '01',
      title: 'Sign In & Connect AI Keys',
      desc: 'Create a local CEO account and add your Gemini, Claude, OpenAI, or local Ollama key—or start immediately in offline Demo Mode.',
      icon: <KeyRound className="w-4 h-4 text-indigo-400" />,
    },
    {
      num: '02',
      title: 'Choose or Customize a Factory',
      desc: 'Pick from 8+ Factory blueprints (7-Node Default, Parallel Frontend/Backend SDEs, Security Audit, FinTech) and customize Nodes on the Canvas.',
      icon: <Workflow className="w-4 h-4 text-sky-400" />,
    },
    {
      num: '03',
      title: 'Submit Idea & Direct CEO Gates',
      desc: 'Describe your JS/TS project or import a ZIP/GitHub repo. Approve or edit specs at CEO Gates while Reviewer & QA enforce quality loops.',
      icon: <ShieldCheck className="w-4 h-4 text-purple-400" />,
    },
    {
      num: '04',
      title: 'Test, Preview & Export ZIP',
      desc: 'Inspect code, unified diffs, sanitized Markdown docs, run commands in the WebContainer Terminal, preview the live app, and download a ZIP.',
      icon: <FolderArchive className="w-4 h-4 text-emerald-400" />,
    },
  ];

  const capabilities = [
    {
      title: 'Visual DAG & Rework Loops',
      desc: 'Forward edges form a validated DAG while rejection edges route bugs back from Code Reviewer, Security Auditor, or QA to SDEs.',
      icon: <GitBranch className="w-4 h-4 text-amber-400" />,
    },
    {
      title: 'Engine-Enforced Permissions',
      desc: 'Write paths, tool access, and parallel SDE file ownership (tasks.json) are enforced in code—never left to prompt promises.',
      icon: <Layers className="w-4 h-4 text-indigo-400" />,
    },
    {
      title: 'Browser-Only WebContainer',
      desc: 'Generated TypeScript/JavaScript projects install, build, and run tests inside an isolated WebContainer with zero backend servers.',
      icon: <Terminal className="w-4 h-4 text-emerald-400" />,
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-zinc-950 text-zinc-100">
      <div className="max-w-6xl mx-auto px-6 py-12 flex flex-col gap-14">
        {/* Hero */}
        <section className="flex flex-col items-start gap-6 border-b border-zinc-800/80 pb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-medium">
            <Cpu className="w-3.5 h-3.5" />
            RoleGraph — AI Software Factory Builder
          </div>

          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-zinc-100 max-w-3xl leading-tight">
            Staff, govern, and run your own{' '}
            <span className="text-indigo-400">AI Software Factory</span> in the browser.
          </h1>

          <p className="text-sm md:text-base text-zinc-400 max-w-2xl leading-relaxed">
            You are the <strong className="text-zinc-200">CEO</strong>. Submit a project idea or an
            existing codebase, and specialized AI employees (<strong className="text-zinc-200">Nodes</strong>)
            collaborate through research, architecture, coding, code review, QA testing,
            documentation, and release packaging.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-lg shadow-indigo-950/50 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Sign In / Create Account
            </button>
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm font-medium transition-colors"
            >
              <Play className="w-4 h-4 text-amber-400" />
              Try Demo as Guest
              <ArrowRight className="w-4 h-4 text-zinc-400" />
            </button>
          </div>
        </section>

        {/* How It Works */}
        <section className="flex flex-col gap-5">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">How to Use RoleGraph</h2>
            <p className="text-xs text-zinc-400 mt-1">
              From raw idea to tested, documented ZIP release in four governed stages.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {steps.map((s) => (
              <div
                key={s.num}
                className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-zinc-500">STEP {s.num}</span>
                  {s.icon}
                </div>
                <h3 className="text-sm font-semibold text-zinc-100">{s.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Architecture Highlights */}
        <section className="flex flex-col gap-5">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100">What It Does Under the Hood</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Built for deterministic governance, BYOK privacy, and edge-CDN scale.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {capabilities.map((c) => (
              <div
                key={c.title}
                className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-5 flex flex-col gap-2.5"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                  {c.icon}
                  <span>{c.title}</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{c.desc}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
