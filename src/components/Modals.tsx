import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, KeyRound, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { ProviderId } from '../types/factory';
import type { ArtifactFile, PendingInteraction } from '../types/run';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onGoToConnections: () => void;
  onTryDemo: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onClose,
  onGoToConnections,
  onTryDemo,
}) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="onboarding-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-2xl"
    >
      <div className="flex items-center gap-3 mb-3">
        <div className="w-9 h-9 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
          <KeyRound className="w-5 h-5" />
        </div>
        <h1 id="onboarding-title" className="text-base font-semibold">
          Connect Your AI Keys
        </h1>
      </div>

      <p className="text-xs text-zinc-400 leading-relaxed mb-4">
        RoleGraph runs 100% in your browser with your own API keys (BYOK). Keys stay in session
        memory by default, or can be encrypted locally with a passphrase.
      </p>

      <div className="flex flex-col gap-2 mb-5 text-xs">
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between p-3 rounded-lg border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-900 text-zinc-200"
        >
          <span>Get a Google Gemini API Key (Google AI Studio)</span>
          <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
        </a>
        <a
          href="https://console.anthropic.com/settings/keys"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between p-3 rounded-lg border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-900 text-zinc-200"
        >
          <span>Get an Anthropic Claude API Key (Anthropic Console)</span>
          <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
        </a>
        <a
          href="https://platform.openai.com/api-keys"
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between p-3 rounded-lg border border-zinc-800 bg-zinc-900/60 hover:bg-zinc-900 text-zinc-200"
        >
          <span>Get an OpenAI API Key (OpenAI Platform)</span>
          <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
        </a>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onTryDemo}
          className="px-3.5 py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-medium"
        >
          Try Demo Mode
        </button>
        <button
          type="button"
          autoFocus
          onClick={onGoToConnections}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
        >
          Connect Keys
        </button>
      </div>
    </dialog>
  );
};

interface CeoInteractionModalProps {
  interaction: PendingInteraction | null;
  artifacts?: ArtifactFile[];
  onSaveArtifact?: (path: string, content: string) => void;
  onApproveGate: () => void;
  onRejectGate: (comment: string) => void;
  onResolveEscalation: (
    action: 'retry_with_guidance' | 'accept_known_issues' | 'stop',
    guidance?: string
  ) => void;
  onResolveLimit: (action: 'raise_cap' | 'stop') => void;
  onResolveModel: (provider: ProviderId, model: string) => void;
  onResolveCommand?: (approved: boolean, allowNetwork?: boolean) => void;
}

export const CeoInteractionModal: React.FC<CeoInteractionModalProps> = ({
  interaction,
  artifacts = [],
  onSaveArtifact,
  onApproveGate,
  onRejectGate,
  onResolveEscalation,
  onResolveLimit,
  onResolveModel,
  onResolveCommand,
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const [comment, setComment] = useState('');
  const [provider, setProvider] = useState<ProviderId>('gemini');
  const [model, setModel] = useState('gemini-4-neon');
  const [editingPath, setEditingPath] = useState<string>('');
  const [editingContent, setEditingContent] = useState<string>('');
  const [allowNetwork, setAllowNetwork] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (interaction && !dialog.open) {
      setComment('');
      setAllowNetwork(false);
      if (interaction.type === 'ceo_gate') {
        const firstPath = interaction.artifactPaths[0] ?? '';
        setEditingPath(firstPath);
        const found = artifacts.find((a) => a.path === firstPath);
        setEditingContent(found?.content ?? '');
      }
      if (interaction.type === 'model_unavailable') {
        setProvider(interaction.provider);
        setModel(interaction.model);
      }
      dialog.showModal();
    } else if (!interaction && dialog.open) {
      dialog.close();
    }
  }, [interaction, artifacts]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="ceo-modal-title"
      className="m-auto w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-2xl"
    >
      {interaction?.type === 'ceo_gate' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-purple-400" />
            <h1 id="ceo-modal-title" className="text-base font-semibold">
              CEO Gate: {interaction.nodeName}
            </h1>
          </div>
          <p className="text-xs text-zinc-300">{interaction.message}</p>

          {interaction.artifactPaths.length > 0 && onSaveArtifact && (
            <div className="flex flex-col gap-2 bg-zinc-900/60 border border-zinc-800 rounded-lg p-3">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={editingPath}
                  onChange={(e) => {
                    const p = e.target.value;
                    setEditingPath(p);
                    setEditingContent(artifacts.find((a) => a.path === p)?.content ?? '');
                  }}
                  className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs font-mono text-zinc-200"
                >
                  {interaction.artifactPaths.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onSaveArtifact(editingPath, editingContent)}
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200"
                >
                  Save Edit
                </button>
              </div>
              <textarea
                rows={6}
                value={editingContent}
                onChange={(e) => setEditingContent(e.target.value)}
                className="w-full rounded bg-zinc-950 border border-zinc-800 p-2 text-[11px] font-mono text-zinc-200"
              />
            </div>
          )}

          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional comment if rejecting back for rework (CEO rejections do not count against retry limits)..."
            className="w-full rounded-lg bg-zinc-900 border border-zinc-800 p-2.5 text-xs text-zinc-100"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onRejectGate(comment)}
              className="px-3.5 py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-200 text-xs font-medium"
            >
              Reject with Comment
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => {
                if (editingPath && onSaveArtifact && editingContent) {
                  onSaveArtifact(editingPath, editingContent);
                }
                onApproveGate();
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
            >
              Approve & Continue
            </button>
          </div>
        </div>
      )}

      {interaction?.type === 'escalation' && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-rose-400" />
            <h1 id="ceo-modal-title" className="text-base font-semibold">
              Escalation: Retry Limit Reached
            </h1>
          </div>
          <p className="text-xs text-zinc-300">
            <strong>{interaction.fromNodeName}</strong> rejected{' '}
            <strong>{interaction.toNodeName}</strong> ({interaction.retryCount}/
            {interaction.maxRetries} retries).
          </p>
          <div className="max-h-36 overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-lg p-3 text-xs space-y-1">
            {interaction.issues.map((iss, i) => (
              <div key={i} className="text-rose-300">
                [{iss.severity}] {iss.file}: {iss.description}
              </div>
            ))}
          </div>
          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Guidance for one more attempt..."
            className="w-full rounded-lg bg-zinc-900 border border-zinc-800 p-2.5 text-xs text-zinc-100"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => onResolveEscalation('stop')}
              className="px-3 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-medium"
            >
              Stop Run
            </button>
            <button
              type="button"
              onClick={() => onResolveEscalation('accept_known_issues')}
              className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-medium"
            >
              Accept with Known Issues
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => onResolveEscalation('retry_with_guidance', comment)}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              Allow +1 Attempt
            </button>
          </div>
        </div>
      )}

      {interaction?.type === 'limit_reached' && (
        <div className="flex flex-col gap-4">
          <h1 id="ceo-modal-title" className="text-base font-semibold text-amber-300">
            Run Cap Reached ({interaction.limitType})
          </h1>
          <p className="text-xs text-zinc-300">
            Current: {interaction.current} / Cap: {interaction.cap}. Raise the cap to continue or
            stop the run.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onResolveLimit('stop')}
              className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs"
            >
              Stop Run
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => onResolveLimit('raise_cap')}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs"
            >
              Raise Cap & Resume
            </button>
          </div>
        </div>
      )}

      {interaction?.type === 'model_unavailable' && (
        <div className="flex flex-col gap-4">
          <h1 id="ceo-modal-title" className="text-base font-semibold text-rose-300">
            Model Unavailable for {interaction.nodeName}
          </h1>
          <p className="text-xs text-zinc-400">{interaction.error}</p>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as ProviderId)}
              className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5"
            >
              <option value="gemini">Gemini</option>
              <option value="claude">Claude</option>
              <option value="openai">OpenAI</option>
              <option value="openai_compat">OpenAI-Compat</option>
              <option value="demo">Demo</option>
            </select>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 font-mono"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              autoFocus
              onClick={() => onResolveModel(provider, model)}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
            >
              Switch Model & Resume
            </button>
          </div>
        </div>
      )}

      {interaction?.type === 'command_approval' && onResolveCommand && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
            <h1 id="ceo-modal-title" className="text-base font-semibold">
              Approve Shell Command ({interaction.nodeName})
            </h1>
          </div>
          <p className="text-xs text-zinc-400">
            Review the exact command and working directory before executing on your machine:
          </p>
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 text-xs font-mono space-y-1.5">
            <div className="text-zinc-400">cwd: {interaction.cwd}</div>
            <div className="text-amber-300 break-all">$ {interaction.command}</div>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={allowNetwork}
              onChange={(e) => setAllowNetwork(e.target.checked)}
              className="rounded border-zinc-700 bg-zinc-900 text-emerald-500 focus:ring-emerald-500"
            />
            Allow outbound network inside OS sandbox (e.g. for npm install)
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onResolveCommand(false)}
              className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white text-xs font-medium"
            >
              Deny
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => onResolveCommand(true, allowNetwork)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
            >
              Approve & Run
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};
