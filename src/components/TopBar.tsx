import React from 'react';
import {
  Activity,
  Cpu,
  FolderTree,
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
    <header className="h-14 border-b border-zinc-800 bg-zinc-950/95 px-4 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onSelectView('home')}
          className="flex items-center gap-2 font-semibold text-zinc-100 tracking-tight hover:opacity-90"
        >
          <div className="w-7 h-7 rounded-md bg-indigo-600 flex items-center justify-center text-white">
            <Cpu className="w-4 h-4" />
          </div>
          <span>RoleGraph</span>
        </button>

        <span className="text-zinc-700">/</span>

        <select
          aria-label="Active Factory"
          value={activeFactory.id}
          onChange={(e) => onSelectFactory(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs rounded-md px-2.5 py-1.5 max-w-[200px] truncate focus:outline-none focus:ring-1 focus:ring-indigo-500"
        >
          {factories.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>

        <span
          className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
            mode === 'demo'
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
              : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
          }`}
        >
          {mode === 'demo' ? 'Demo Mode (Simulated)' : 'Live BYOK'}
        </span>
      </div>

      <nav
        className="flex items-center gap-1 overflow-x-auto no-scrollbar"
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
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium transition-colors shrink-0 ${
                active
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              {item.icon}
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-3">
        {activeRun && (
          <div className="hidden xl:flex items-center gap-2 text-xs text-zinc-400 bg-zinc-900/80 border border-zinc-800 px-2.5 py-1 rounded-md">
            <span className="font-mono">{totalTokens.toLocaleString()} tok</span>
            <span className="text-zinc-700">|</span>
            <span className="font-mono" title="Estimated cost">
              ~${costUsd.toFixed(4)}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={onOpenConnections}
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-200 transition-colors"
        >
          <KeyRound className="w-3.5 h-3.5 text-zinc-400" />
          <span className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                geminiConnected || claudeConnected || openaiConnected
                  ? 'bg-emerald-400'
                  : 'bg-zinc-500'
              }`}
            />
            {geminiConnected || claudeConnected || openaiConnected
              ? 'AI Connected'
              : 'Connect Keys'}
          </span>
        </button>

        {currentUser ? (
          <div className="flex items-center gap-2 pl-2 border-l border-zinc-800">
            <div
              className="w-7 h-7 rounded-full bg-indigo-600/30 border border-indigo-500/40 flex items-center justify-center text-[11px] font-semibold text-indigo-200"
              title={`${currentUser.name} (${currentUser.email})`}
            >
              {currentUser.name.slice(0, 2).toUpperCase()}
            </div>
            <span className="hidden lg:inline text-xs text-zinc-200 max-w-[110px] truncate">
              {currentUser.name}
            </span>
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In
          </button>
        )}
      </div>
    </header>
  );
};
