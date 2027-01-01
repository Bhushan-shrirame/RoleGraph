import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, MessageSquare, Send, Trash2, X } from 'lucide-react';
import type {
  EdgeCondition,
  EdgeConfig,
  Factory,
  NodeConfig,
  NodeRoleCategory,
  ProviderId,
  ToolName,
} from '../types/factory';
import {
  SUGGESTED_CLAUDE_MODELS,
  SUGGESTED_GEMINI_MODELS,
  SUGGESTED_OPENAI_MODELS,
} from '../llm/pricing';
import {
  getNodeSessionKey,
  maskApiKey,
  removeNodeSessionKey,
  setNodeSessionKey,
} from '../llm/keyVault';

interface InspectorDrawerProps {
  factory: Factory;
  node: NodeConfig | null;
  onClose: () => void;
  onUpdateNode: (updated: NodeConfig) => void;
  onUpdateEdge?: (updated: EdgeConfig) => void;
  onDeleteNode: (nodeId: string) => void;
  onKeysChanged?: () => void;
  onChatWithNode?: (node: NodeConfig, userMessage: string) => Promise<string>;
}

const ALL_TOOLS: Array<{ id: ToolName; label: string }> = [
  { id: 'web_search', label: 'Web Search' },
  { id: 'file_read', label: 'File Read' },
  { id: 'file_write', label: 'File Write' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'test_runner', label: 'Test Runner' },
  { id: 'diff_viewer', label: 'Diff Viewer' },
];

const CATEGORIES: NodeRoleCategory[] = [
  'researcher',
  'architect',
  'sde',
  'reviewer',
  'qa',
  'docs',
  'release',
  'custom',
];

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  factory,
  node,
  onClose,
  onUpdateNode,
  onUpdateEdge,
  onDeleteNode,
  onKeysChanged,
  onChatWithNode,
}) => {
  const [tab, setTab] = useState<'config' | 'chat'>('config');
  const [nodeKeyInput, setNodeKeyInput] = useState('');
  const [showNodeKey, setShowNodeKey] = useState(false);
  const [nodeKeySavedMsg, setNodeKeySavedMsg] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'ceo' | 'node'; text: string }>>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);

  useEffect(() => {
    if (node) {
      setNodeKeyInput(getNodeSessionKey(node.id) ?? '');
      setShowNodeKey(false);
      setNodeKeySavedMsg(null);
      setChatHistory([]);
      setChatInput('');
    }
  }, [node?.id]);

  if (!node) return null;

  const otherNodes = factory.nodes.filter((n) => n.id !== node.id);
  const effectiveProvider = node.provider ?? factory.defaultProvider;
  const modelSuggestions =
    effectiveProvider === 'claude'
      ? SUGGESTED_CLAUDE_MODELS
      : effectiveProvider === 'openai'
        ? SUGGESTED_OPENAI_MODELS
        : SUGGESTED_GEMINI_MODELS;
  const existingNodeKey = getNodeSessionKey(node.id);

  const toggleTool = (tool: ToolName) => {
    const has = node.tools.includes(tool);
    onUpdateNode({
      ...node,
      tools: has ? node.tools.filter((t) => t !== tool) : [...node.tools, tool],
    });
  };

  return (
    <aside className="w-96 border-l border-zinc-800 bg-zinc-950 h-full overflow-y-auto p-4 flex flex-col gap-4 shrink-0">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div className="flex items-center gap-2">
          <div
            className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold text-zinc-950"
            style={{ backgroundColor: node.color }}
          >
            {node.avatar}
          </div>
          <h2 className="text-sm font-semibold text-zinc-100">Node Inspector</h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('config')}
            className={`px-2 py-1 rounded text-[11px] font-medium ${
              tab === 'config' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Config
          </button>
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium ${
              tab === 'chat' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <MessageSquare className="w-3 h-3" />
            Chat
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {tab === 'chat' ? (
        <div className="flex flex-col flex-1 gap-3 min-h-0">
          <p className="text-[11px] text-zinc-400">
            Ask <strong className="text-zinc-200">{node.name}</strong> about its design choices,
            outputs, or issues.
          </p>
          <div className="flex-1 overflow-y-auto space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/50 p-2.5 text-xs min-h-[240px]">
            {chatHistory.length === 0 ? (
              <div className="text-zinc-500 text-center py-8">
                Start a conversation with {node.name}...
              </div>
            ) : (
              chatHistory.map((m, i) => (
                <div
                  key={i}
                  className={`p-2 rounded-lg whitespace-pre-wrap ${
                    m.role === 'ceo'
                      ? 'bg-indigo-600/20 border border-indigo-500/30 text-indigo-100 ml-4'
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-200 mr-4'
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 mb-0.5">
                    {m.role === 'ceo' ? 'CEO' : node.name}
                  </div>
                  {m.text}
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const q = chatInput.trim();
              if (!q || chatBusy) return;
              setChatInput('');
              setChatHistory((h) => [...h, { role: 'ceo', text: q }]);
              setChatBusy(true);
              try {
                const reply = onChatWithNode
                  ? await onChatWithNode(node, q)
                  : `[${node.name}] Chat handler unavailable in this view.`;
                setChatHistory((h) => [...h, { role: 'node', text: reply }]);
              } catch (err) {
                setChatHistory((h) => [
                  ...h,
                  {
                    role: 'node',
                    text: `Error: ${err instanceof Error ? err.message : 'Chat failed'}`,
                  },
                ]);
              } finally {
                setChatBusy(false);
              }
            }}
            className="flex gap-1.5"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={`Ask ${node.name}...`}
              className="flex-1 bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <button
              type="submit"
              disabled={chatBusy || !chatInput.trim()}
              className="px-2.5 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-zinc-400">Name</span>
          <input
            type="text"
            value={node.name}
            onChange={(e) => onUpdateNode({ ...node, name: e.target.value })}
            className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-zinc-400">Category</span>
          <select
            value={node.category}
            onChange={(e) =>
              onUpdateNode({ ...node, category: e.target.value as NodeRoleCategory })
            }
            className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex flex-col gap-1 text-xs">
        <span className="text-zinc-400">Role Title</span>
        <input
          type="text"
          value={node.roleTitle}
          onChange={(e) => onUpdateNode({ ...node, roleTitle: e.target.value })}
          className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-zinc-400">Avatar Badge</span>
          <input
            type="text"
            maxLength={4}
            value={node.avatar}
            onChange={(e) => onUpdateNode({ ...node, avatar: e.target.value })}
            className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-zinc-400">Color</span>
          <input
            type="color"
            value={node.color}
            onChange={(e) => onUpdateNode({ ...node, color: e.target.value })}
            className="h-8 w-full bg-zinc-900 border border-zinc-800 rounded-md px-1 py-0.5"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-xs">
        <span className="text-zinc-400">System Instructions / Persona</span>
        <textarea
          rows={4}
          value={node.systemPrompt}
          onChange={(e) => onUpdateNode({ ...node, systemPrompt: e.target.value })}
          className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100 font-mono text-[11px]"
        />
      </label>

      <div className="flex flex-col gap-1.5 text-xs">
        <span className="text-zinc-400">Allowed Tools (Engine-Enforced)</span>
        <div className="grid grid-cols-2 gap-1.5">
          {ALL_TOOLS.map((t) => (
            <label
              key={t.id}
              className="flex items-center gap-2 bg-zinc-900/70 border border-zinc-800 rounded-md px-2 py-1.5 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={node.tools.includes(t.id)}
                onChange={() => toggleTool(t.id)}
                className="accent-indigo-500"
              />
              <span className="text-zinc-200">{t.label}</span>
            </label>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1 text-xs">
        <span className="text-zinc-400">Inputs (comma-separated paths)</span>
        <input
          type="text"
          value={node.inputs.join(', ')}
          onChange={(e) =>
            onUpdateNode({
              ...node,
              inputs: e.target.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
          className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100 font-mono text-[11px]"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs">
        <span className="text-zinc-400">Outputs (comma-separated paths)</span>
        <input
          type="text"
          value={node.outputs.join(', ')}
          onChange={(e) =>
            onUpdateNode({
              ...node,
              outputs: e.target.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
          className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100 font-mono text-[11px]"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs">
        <span className="text-zinc-400">Allowed Write Paths (comma-separated)</span>
        <input
          type="text"
          value={node.allowedWritePaths.join(', ')}
          onChange={(e) =>
            onUpdateNode({
              ...node,
              allowedWritePaths: e.target.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
          className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100 font-mono text-[11px]"
        />
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-zinc-400">Provider Override</span>
          <select
            value={node.provider ?? ''}
            onChange={(e) =>
              onUpdateNode({
                ...node,
                provider: e.target.value ? (e.target.value as ProviderId) : undefined,
              })
            }
            className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100"
          >
            <option value="">Inherit ({factory.defaultProvider})</option>
            <option value="gemini">Gemini</option>
            <option value="claude">Claude</option>
            <option value="openai">OpenAI</option>
            <option value="openai_compat">OpenAI-Compat / Ollama</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-zinc-400">Model Override</span>
          <input
            type="text"
            list={`models-${node.id}`}
            placeholder={`Inherit (${factory.defaultModel})`}
            value={node.model ?? ''}
            onChange={(e) =>
              onUpdateNode({ ...node, model: e.target.value || undefined })
            }
            className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100 font-mono text-[11px]"
          />
          <datalist id={`models-${node.id}`}>
            {modelSuggestions.map((m) => (
              <option key={m.id} value={m.id} />
            ))}
          </datalist>
        </label>
      </div>

      <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 flex flex-col gap-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-zinc-300 font-medium flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
            Optional Node API Key
          </span>
          {existingNodeKey && (
            <span className="text-[10px] font-mono text-emerald-400">
              {maskApiKey(existingNodeKey)}
            </span>
          )}
        </div>
        <p className="text-[11px] text-zinc-500">
          Leave blank to use the global {effectiveProvider} key. Kept in session memory (never exported).
        </p>
        <div className="relative">
          <input
            type={showNodeKey ? 'text' : 'password'}
            value={nodeKeyInput}
            onChange={(e) => setNodeKeyInput(e.target.value)}
            placeholder={`Optional ${effectiveProvider} key for ${node.name}...`}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1.5 pr-8 font-mono text-[11px] text-zinc-100"
          />
          <button
            type="button"
            onClick={() => setShowNodeKey(!showNodeKey)}
            aria-label={showNodeKey ? 'Hide node key' : 'Show node key'}
            className="absolute right-2 top-1.5 text-zinc-400 hover:text-zinc-200"
          >
            {showNodeKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNodeSessionKey(node.id, nodeKeyInput);
              onKeysChanged?.();
              setNodeKeySavedMsg(nodeKeyInput.trim() ? 'Node key saved.' : 'Cleared.');
            }}
            className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium"
          >
            Save Key
          </button>
          {existingNodeKey && (
            <button
              type="button"
              onClick={() => {
                removeNodeSessionKey(node.id);
                setNodeKeyInput('');
                onKeysChanged?.();
                setNodeKeySavedMsg('Node key removed (using global key).');
              }}
              className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[11px]"
            >
              Clear
            </button>
          )}
          {nodeKeySavedMsg && (
            <span className="text-[11px] text-emerald-400 ml-auto">{nodeKeySavedMsg}</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-zinc-400">Rejection Target</span>
          <select
            value={node.rejectionTarget ?? ''}
            onChange={(e) =>
              onUpdateNode({ ...node, rejectionTarget: e.target.value || undefined })
            }
            className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100"
          >
            <option value="">None</option>
            {otherNodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-zinc-400">Max Retries</span>
          <input
            type="number"
            min={0}
            max={10}
            value={node.maxRetries}
            onChange={(e) =>
              onUpdateNode({ ...node, maxRetries: Math.max(0, Number(e.target.value) || 0) })
            }
            className="bg-zinc-900 border border-zinc-800 rounded-md px-2.5 py-1.5 text-zinc-100"
          />
        </label>
      </div>

      <div className="flex flex-col gap-2 text-xs pt-1">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={node.ceoGateAfter}
            onChange={(e) => onUpdateNode({ ...node, ceoGateAfter: e.target.checked })}
            className="accent-purple-500"
          />
          <span className="text-zinc-200">Require CEO Gate after this Node</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(node.isReviewNode)}
            onChange={(e) => onUpdateNode({ ...node, isReviewNode: e.target.checked })}
            className="accent-amber-500"
          />
          <span className="text-zinc-200">Reviewing Node (requires structured JSON verdict)</span>
        </label>
      </div>

      {onUpdateEdge &&
        factory.edges.some((e) => e.kind === 'forward' && e.source === node.id) && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-2.5 flex flex-col gap-2">
            <div className="text-[11px] font-medium text-zinc-300">
              Outgoing Edge Conditions
            </div>
            {factory.edges
              .filter((e) => e.kind === 'forward' && e.source === node.id)
              .map((edge) => {
                const targetNode = factory.nodes.find((n) => n.id === edge.target);
                const condType = edge.condition?.type ?? 'always';
                return (
                  <div key={edge.id} className="flex flex-col gap-1 text-[11px]">
                    <span className="text-zinc-400">
                      To: <strong className="text-zinc-200">{targetNode?.name ?? edge.target}</strong>
                    </span>
                    <div className="flex gap-1.5">
                      <select
                        value={condType}
                        onChange={(e) =>
                          onUpdateEdge({
                            ...edge,
                            condition: {
                              type: e.target.value as EdgeCondition['type'],
                              pattern: edge.condition?.pattern,
                            },
                          })
                        }
                        className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-200 flex-1"
                      >
                        <option value="always">Always run</option>
                        <option value="path_changed">If path changed</option>
                        <option value="file_exists">If file exists</option>
                        <option value="verdict_has_issues">If verdict has issues</option>
                      </select>
                      {(condType === 'path_changed' || condType === 'file_exists') && (
                        <input
                          value={edge.condition?.pattern ?? ''}
                          onChange={(e) =>
                            onUpdateEdge({
                              ...edge,
                              condition: { type: condType, pattern: e.target.value },
                            })
                          }
                          placeholder="e.g. src/auth/"
                          className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-zinc-200 w-28 font-mono"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}

      <div className="pt-3 border-t border-zinc-800 mt-auto">
        <button
          type="button"
          onClick={() => onDeleteNode(node.id)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 border border-rose-500/30 text-rose-200 text-xs font-medium transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Delete Node
        </button>
      </div>
        </>
      )}
    </aside>
  );
};
