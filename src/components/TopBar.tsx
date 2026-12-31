import React from 'react';
import {
  Activity,
  Cpu,
  FolderTree,
  HelpCircle,
  Home,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  Play,
  Workflow,
} from 'lucide-react';
import type { Factory } from '../types/factory';
import type { RunState } from '../types/run';
import type { AuthUser } from '../auth/authStore';
import { isElectronApp } from '../electron/bridge';

export type AppView = 'home' | 'canvas' | 'intake' | 'activity' | 'explorer' | 'dashboard';

interface TopBarProps {
  factories: Factory[];
  activeFactory: Factory;
  onSelectFactory: (id: string) => void;
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  mode: 'live' | 'demo';
  activeRun: RunState | null;
  geminiConnected: boolean;
  claudeConnected: boolean;
  openaiConnected: boolean;
  currentUser: AuthUser | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenConnections: () => void;
  onOpenTutorial: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  factories,
  activeFactory,
  onSelectFactory,
  activeView,
  onSelectView,
  mode,
  activeRun,
  geminiConnected,
  claudeConnected,
  openaiConnected,
  currentUser,
  onOpenAuth,
  onLogout,
  onOpenConnections,
  onOpenTutorial,
}) => {
  const navItems: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'canvas', label: 'Canvas', icon: <Workflow className="w-4 h-4" /> },
    { id: 'intake', label: 'Intake & Run', icon: <Play className="w-4 h-4" /> },
    { id: 'activity', label: 'Activity', icon: <Activity className="w-4 h-4" /> },
    { id: 'explorer', label: 'Explorer', icon: <FolderTree className="w-4 h-4" /> },
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  ];

  const totalTokens = (activeRun?.totalTokensIn ?? 0) + (activeRun?.totalTokensOut ?? 0);
  const costUsd = activeRun?.totalCostUsd ?? 0;

  return (
    <header className="h-14 border-b border-zinc-800 bg-zinc-950/95 px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 shrink-0 overflow-hidden">
      <div className="flex items-center gap-2 min-w-0 shrink">
        <button
          type="button"
          onClick={() => onSelectView('home')}
          className="flex items-center gap-2 font-semibold text-zinc-100 tracking-tight hover:opacity-90 shrink-0"
        >
          <div className="w-7 h-7 rounded-md bg-indigo-600 flex items-center justify-center text-white shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <span className="hidden sm:inline">RoleGraph</span>
        </button>

        <span className="text-zinc-700 hidden sm:inline shrink-0">/</span>

        <select
          aria-label="Active Factory"
          title="Switch Active Factory / Project"
          value={activeFactory.id}
          onChange={(e) => onSelectFactory(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-md px-2 py-1.5 max-w-[130px] sm:max-w-[190px] min-w-0 truncate focus:outline-none focus:ring-1 focus:ring-indigo-500"
        >
          {factories.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.nodes.length} nodes)
            </option>
          ))}
        </select>

        <span
          className={`hidden xl:inline-flex shrink-0 whitespace-nowrap text-[11px] font-medium px-2 py-0.5 rounded-full border ${
            mode === 'demo'
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
          }`}
        >
          {mode === 'demo' ? 'Demo Mode (Simulated)' : 'Live BYOK'}
        </span>

        {isElectronApp() && (
          <span className="hidden 2xl:inline-flex shrink-0 whitespace-nowrap text-[11px] font-medium px-2 py-0.5 rounded-full border bg-indigo-500/10 text-indigo-300 border-indigo-500/30">
            Desktop App
          </span>
        )}
      </div>

      <nav
        className="flex-1 min-w-0 flex items-center justify-center gap-1 overflow-x-auto"
        aria-label="Main navigation"
      >
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              title={item.label}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                active
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              {item.icon}
              <span className="hidden lg:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
        {activeRun && (
          <div className="hidden 2xl:flex items-center gap-2 text-xs text-zinc-400 bg-zinc-900/80 border border-zinc-800 px-2.5 py-1 rounded-md">
            <span className="font-mono">{totalTokens.toLocaleString()} tok</span>
            <span className="text-zinc-700">|</span>
            <span className="font-mono" title="Estimated cost">
              ~${costUsd.toFixed(4)}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onOpenTutorial}
          title="App Tutorial"
          aria-label="Open App Tutorial"
          className="p-1.5 rounded-md border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white transition-colors shrink-0"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenConnections}
          title={
            geminiConnected || claudeConnected || openaiConnected
              ? 'AI Connected'
              : 'Connect Keys'
          }
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-200 transition-colors shrink-0"
        >
          <KeyRound className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              geminiConnected || claudeConnected || openaiConnected
                ? 'bg-emerald-400'
                : 'bg-zinc-500'
            }`}
          />
          <span className="hidden sm:inline">
            {geminiConnected || claudeConnected || openaiConnected
              ? 'AI Connected'
              : 'Connect Keys'}
          </span>
        </button>

        {currentUser ? (
          <div className="flex items-center gap-1.5 pl-2 border-l border-zinc-800 shrink-0">
            <div
              className="w-7 h-7 rounded-full bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-[11px] font-semibold text-indigo-200 shrink-0"
              title={`${currentUser.name} (${currentUser.email})`}
            >
              {currentUser.name.slice(0, 2).toUpperCase()}
            </div>
            <span className="hidden xl:inline text-xs text-zinc-200 max-w-[100px] truncate">
              {currentUser.name}
            </span>
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            title="Sign In"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors shrink-0"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
};
