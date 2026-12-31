import React, { useEffect, useRef, useState } from 'react';
import { Lock, LogIn, UserPlus, X } from 'lucide-react';
import {
  loginUser,
  loginWithOAuthProfile,
  registerUser,
  type AuthUser,
} from '../auth/authStore';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
    />
  </svg>
);

const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current" aria-hidden="true">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onSuccess }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [oauthProvider, setOauthProvider] = useState<'google' | 'github' | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setError(null);
      setOauthProvider(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleOAuthClick = (provider: 'google' | 'github') => {
    setError(null);
    const googleClientId =
      (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ||
      localStorage.getItem('rolegraph:googleClientId');

    if (provider === 'google' && googleClientId) {
      const redirectUri = `${window.location.origin}/`;
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(googleClientId)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&response_type=token&scope=${encodeURIComponent('openid email profile')}`;
      const popup = window.open(authUrl, 'rolegraph-google-oauth', 'width=500,height=620');
      if (!popup) {
        setError('Popup blocked. Allow popups or use the local profile option below.');
        setOauthProvider('google');
        return;
      }
      const timer = setInterval(async () => {
        try {
          if (popup.closed) {
            clearInterval(timer);
            return;
          }
          if (popup.location.origin === window.location.origin && popup.location.hash) {
            const params = new URLSearchParams(popup.location.hash.slice(1));
            const accessToken = params.get('access_token');
            popup.close();
            clearInterval(timer);
            if (accessToken) {
              const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
              if (res.ok) {
                const profile = (await res.json()) as { name?: string; email?: string };
                if (profile.email) {
                  const user = await loginWithOAuthProfile('google', {
                    name: profile.name || profile.email,
                    email: profile.email,
                  });
                  onSuccess(user);
                }
              }
            }
          }
        } catch {
          // Cross-origin while on accounts.google.com
        }
      }, 400);
      return;
    }

    // Local OAuth profile fallback when OAuth Client ID / backend proxy is not configured
    setOauthProvider(provider);
  };

  const handleOAuthProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oauthProvider) return;
    setError(null);
    setLoading(true);
    try {
      const user = await loginWithOAuthProfile(oauthProvider, { name, email });
      setOauthProvider(null);
      onSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OAuth sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        mode === 'login'
          ? await loginUser(email, password)
          : await registerUser(name, email, password);
      setPassword('');
      onSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="auth-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
            <Lock className="w-4 h-4" />
          </div>
          <h1 id="auth-modal-title" className="text-base font-semibold">
            {oauthProvider
              ? `Continue with ${oauthProvider === 'google' ? 'Google' : 'GitHub'}`
              : mode === 'login'
                ? 'Sign In to RoleGraph'
                : 'Create CEO Account'}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="p-1 rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {oauthProvider ? (
        <form onSubmit={handleOAuthProfileSubmit} className="flex flex-col gap-3 text-xs">
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            {oauthProvider === 'google'
              ? 'Enter your Google profile details to create or resume your local workspace (set VITE_GOOGLE_CLIENT_ID for live Google SSO).'
              : 'Enter your GitHub profile details to create or resume your local workspace (GitHub OAuth requires a server proxy for live SSO).'}
          </p>
          <label className="flex flex-col gap-1">
            <span className="text-zinc-400">Display Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={oauthProvider === 'github' ? 'octocat' : 'Ada Lovelace'}
              className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-zinc-400">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={oauthProvider === 'github' ? 'dev@users.noreply.github.com' : 'you@gmail.com'}
              className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100"
            />
          </label>
          {error && <p className="text-rose-400 text-xs">{error}</p>}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setOauthProvider(null)}
              className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              {loading ? 'Signing in...' : 'Continue'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 mb-4">
            <button
              type="button"
              onClick={() => handleOAuthClick('google')}
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-100 transition-colors"
            >
              <GoogleIcon />
              Google
            </button>
            <button
              type="button"
              onClick={() => handleOAuthClick('github')}
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-100 transition-colors"
            >
              <GitHubIcon />
              GitHub
            </button>
          </div>

          <div className="relative flex items-center justify-center mb-4">
            <div className="border-t border-zinc-800 w-full" />
            <span className="bg-zinc-950 px-2.5 text-[11px] text-zinc-500 shrink-0">
              or with email
            </span>
            <div className="border-t border-zinc-800 w-full" />
          </div>

          <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 p-1 rounded-lg mb-4 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-1.5 rounded-md font-medium transition-colors ${
                mode === 'login'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-1.5 rounded-md font-medium transition-colors ${
                mode === 'register'
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3 text-xs">
            {mode === 'register' && (
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">Full Name</span>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100"
                />
              </label>
            )}

            <label className="flex flex-col gap-1">
              <span className="text-zinc-400">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ceo@company.com"
                className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-zinc-400">Password</span>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100"
              />
            </label>

            {error && <p className="text-rose-400 text-xs">{error}</p>}

            <p className="text-[11px] text-zinc-500">
              Accounts are stored locally in your browser&apos;s IndexedDB using salted
              PBKDF2-SHA256 hashes.
            </p>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs"
              >
                Continue as Guest
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium"
              >
                {mode === 'login' ? (
                  <LogIn className="w-3.5 h-3.5" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            </div>
          </form>
        </>
      )}
    </dialog>
  );
};
