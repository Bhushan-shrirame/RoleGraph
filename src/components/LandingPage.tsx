import React from 'react';
import { ArrowRight, Cpu, LogIn, Play } from 'lucide-react';

interface LandingPageProps {
  onOpenAuth: () => void;
  onContinueAsGuest: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenAuth,
  onContinueAsGuest,
}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-zinc-950 text-zinc-100 flex items-center justify-center p-6 relative">
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[260px] rounded-full bg-indigo-600/10 blur-3xl"
      />

      <div className="relative w-full max-w-md flex flex-col items-center text-center">
        <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-indigo-400 shadow-lg mb-6">
          <Cpu className="w-6 h-6" />
        </div>

        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-100">
          Welcome to RoleGraph
        </h1>

        <p className="text-xs sm:text-sm text-zinc-400 mt-2.5 leading-relaxed max-w-sm">
          Build and govern your own AI Software Factory. Direct specialized Nodes from idea to
          reviewed, tested code.
        </p>

        <div className="w-full flex flex-col gap-2.5 mt-8">
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors shadow-sm"
          >
            <LogIn className="w-4 h-4" />
            Sign In or Create Account
          </button>

          <button
            type="button"
            onClick={onContinueAsGuest}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800/90 border border-zinc-800 text-zinc-200 text-sm font-medium transition-colors"
          >
            <Play className="w-3.5 h-3.5 text-amber-400" />
            Try Demo as Guest
            <ArrowRight className="w-3.5 h-3.5 text-zinc-500" />
          </button>
        </div>

        <div className="w-full border-t border-zinc-900 mt-8 pt-6 flex items-center justify-center gap-4 text-[11px] text-zinc-500">
          <span>1. Choose Blueprint</span>
          <span className="text-zinc-700">·</span>
          <span>2. Direct CEO Gates</span>
          <span className="text-zinc-700">·</span>
          <span>3. Export ZIP</span>
        </div>
      </div>
    </div>
  );
};
