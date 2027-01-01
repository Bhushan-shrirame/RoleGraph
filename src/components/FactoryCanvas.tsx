import React, { useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
  type Connection,
  type NodeChange,
  type EdgeChange,
} from '@xyflow/react';
import { AlertTriangle, Plus, ShieldCheck } from 'lucide-react';
import type { EdgeConfig, Factory, NodeConfig, NodeStatus } from '../types/factory';
import { getAllRejectionEdges, validateFactoryGraph } from '../engine/graphValidator';
import { MACRO_TEMPLATES, ROLE_TEMPLATES } from '../data/blueprints';

interface FactoryNodeData extends Record<string, unknown> {
  node: NodeConfig;
  status: NodeStatus;
  effectiveProvider: string;
  effectiveModel: string;
  hasError: boolean;
  selected: boolean;
}

const STATUS_BADGE: Record<NodeStatus, string> = {
  Idle: 'bg-zinc-800 text-zinc-400 border-zinc-700',
  Queued: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Working: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40 animate-pulse',
  'Waiting for Review': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'Waiting for CEO': 'bg-purple-500/20 text-purple-300 border-purple-400/40',
  Rework: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
  Completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Failed: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  Escalated: 'bg-red-500/20 text-red-300 border-red-500/50',
};

const FactoryNodeCard: React.FC<NodeProps<Node<FactoryNodeData>>> = ({ data }) => {
  const { node, status, effectiveProvider, effectiveModel, hasError, selected } = data;
  return (
    <div
      className={`w-60 rounded-xl border bg-zinc-900/95 shadow-lg transition-all ${
        hasError
          ? 'border-rose-500 ring-2 ring-rose-500/30'
          : selected
            ? 'border-indigo-400 ring-2 ring-indigo-500/25'
            : 'border-zinc-800 hover:border-zinc-700'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!w-2.5 !h-2.5 !bg-zinc-400 !border-zinc-900" />
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-zinc-950 shrink-0"
              style={{ backgroundColor: node.color }}
            >
              {node.avatar}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-100 truncate">{node.name}</div>
              <div className="text-[11px] text-zinc-400 truncate">{node.roleTitle}</div>
            </div>
          </div>
          {node.ceoGateAfter && (
            <span title="CEO Gate after this Node" className="text-purple-400 shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${STATUS_BADGE[status]}`}>
            {status}
          </span>
          <span className="text-[10px] font-mono text-zinc-400 truncate max-w-[115px]">
            {effectiveProvider}/{effectiveModel}
          </span>
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="!w-2.5 !h-2.5 !bg-indigo-400 !border-zinc-900" />
    </div>
  );
};

const nodeTypes = { factoryNode: FactoryNodeCard };

interface FactoryCanvasProps {
  factory: Factory;
  nodeStatuses: Record<string, NodeStatus>;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onUpdateFactory: (updated: Factory) => void;
  mode: 'live' | 'demo';
  initialFiles: string[];
}

export const FactoryCanvas: React.FC<FactoryCanvasProps> = ({
  factory,
  nodeStatuses,
  selectedNodeId,
  onSelectNode,
  onUpdateFactory,
  mode,
  initialFiles,
}) => {
  const validation = useMemo(
    () => validateFactoryGraph(factory, initialFiles),
    [factory, initialFiles]
  );

  const errorNodeIds = useMemo(() => {
    const s = new Set<string>();
    for (const err of validation.errors) {
      if (err.nodeId) s.add(err.nodeId);
    }
    return s;
  }, [validation]);

  const rfNodes: Node<FactoryNodeData>[] = useMemo(
    () =>
      factory.nodes.map((n) => ({
        id: n.id,
        type: 'factoryNode',
        position: n.position,
        data: {
          node: n,
          status: nodeStatuses[n.id] ?? 'Idle',
          effectiveProvider: mode === 'demo' ? 'demo' : n.provider ?? factory.defaultProvider,
          effectiveModel: mode === 'demo' ? 'demo-sim' : n.model ?? factory.defaultModel,
          hasError: errorNodeIds.has(n.id),
          selected: selectedNodeId === n.id,
        },
      })),
    [factory, nodeStatuses, mode, errorNodeIds, selectedNodeId]
  );

  const rfEdges: Edge[] = useMemo(() => {
    const forward = factory.edges
      .filter((e) => e.kind === 'forward')
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'smoothstep',
        animated: nodeStatuses[e.source] === 'Working',
        label:
          e.condition && e.condition.type !== 'always'
            ? `if: ${e.condition.type}${e.condition.pattern ? `(${e.condition.pattern})` : ''}`
            : undefined,
        labelStyle: { fill: '#a5b4fc', fontSize: 10 },
        labelBgStyle: { fill: '#18181b', fillOpacity: 0.9 },
        style: {
          stroke: e.condition && e.condition.type !== 'always' ? '#38bdf8' : '#6366f1',
          strokeWidth: 2,
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
      }));

    const rejections = getAllRejectionEdges(factory).map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      label: 'reject',
      labelStyle: { fill: '#f59e0b', fontSize: 10 },
      labelBgStyle: { fill: '#18181b', fillOpacity: 0.9 },
      style: { stroke: '#f59e0b', strokeWidth: 1.5, strokeDasharray: '5 4' },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#f59e0b' },
    }));

    return [...forward, ...rejections];
  }, [factory, nodeStatuses]);

  const handleNodesChange = (changes: NodeChange[]) => {
    let changed = false;
    const nextNodes = factory.nodes.map((n) => ({ ...n }));
    for (const c of changes) {
      if (c.type === 'position' && c.position) {
        const target = nextNodes.find((x) => x.id === c.id);
        if (target) {
          target.position = c.position;
          changed = true;
        }
      }
    }
    if (changed) {
      onUpdateFactory({ ...factory, nodes: nextNodes });
    }
  };

  const handleEdgesChange = (changes: EdgeChange[]) => {
    const removedIds = new Set(
      changes.filter((c) => c.type === 'remove').map((c) => c.id)
    );
    if (removedIds.size > 0) {
      onUpdateFactory({
        ...factory,
        edges: factory.edges.filter((e) => !removedIds.has(e.id)),
      });
    }
  };

  const handleConnect = (conn: Connection) => {
    if (!conn.source || !conn.target || conn.source === conn.target) return;
    const exists = factory.edges.some(
      (e) => e.source === conn.source && e.target === conn.target && e.kind === 'forward'
    );
    if (exists) return;
    const newEdge: EdgeConfig = {
      id: `e-${conn.source}-${conn.target}-${Date.now()}`,
      source: conn.source,
      target: conn.target,
      kind: 'forward',
    };
    onUpdateFactory({ ...factory, edges: [...factory.edges, newEdge] });
  };

  const handleAddNode = (templateId?: string) => {
    const idx = factory.nodes.length + 1;
    const tpl = ROLE_TEMPLATES.find((t) => t.id === templateId);
    const newNode: NodeConfig = tpl
      ? {
          ...structuredClone(tpl.node),
          id: `${tpl.id}-${Date.now().toString(36)}`,
          position: { x: 240 + (idx % 4) * 260, y: 360 },
        }
      : {
          id: `node-${Date.now().toString(36)}`,
          name: `Custom Node ${idx}`,
          roleTitle: 'Specialist Engineer',
          category: 'custom',
          avatar: `N${idx}`,
          color: '#2dd4bf',
          systemPrompt: 'You are a specialist AI employee in the software factory.',
          tools: ['file_read', 'file_write'],
          inputs: ['docs/architecture.md'],
          outputs: [`src/module-${idx}.ts`],
          allowedWritePaths: [`src/module-${idx}.ts`],
          reportsTo: 'CEO',
          maxRetries: 3,
          ceoGateAfter: false,
          position: { x: 240 + (idx % 4) * 260, y: 360 },
        };
    onUpdateFactory({ ...factory, nodes: [...factory.nodes, newNode] });
    onSelectNode(newNode.id);
  };

  const handleInsertMacro = (macroId: string) => {
    const macro = MACRO_TEMPLATES.find((m) => m.id === macroId);
    if (!macro) return;
    const suffix = Date.now().toString(36);
    const baseX = 260 + (factory.nodes.length % 3) * 180;
    const baseY = 380;
    const idMap = new Map<string, string>();
    const newNodes: NodeConfig[] = macro.nodes.map((mn) => {
      const id = `${mn.localId}-${suffix}`;
      idMap.set(mn.localId, id);
      const { localId: _l, offsetX, offsetY, ...rest } = mn;
      return {
        ...structuredClone(rest),
        id,
        position: { x: baseX + offsetX, y: baseY + offsetY },
      };
    });
    const newEdges: EdgeConfig[] = macro.edges.map((me, i) => ({
      id: `macro-${suffix}-${i}`,
      source: idMap.get(me.sourceLocalId)!,
      target: idMap.get(me.targetLocalId)!,
      kind: me.kind,
    }));
    onUpdateFactory({
      ...factory,
      nodes: [...factory.nodes, ...newNodes],
      edges: [...factory.edges, ...newEdges],
    });
    if (newNodes[0]) onSelectNode(newNodes[0].id);
  };

  return (
    <div className="relative flex-1 h-full bg-zinc-950">
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => handleAddNode()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shadow-md transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Node
        </button>

        <select
          aria-label="Add Node from Role Template"
          value=""
          onChange={(e) => {
            if (e.target.value) handleAddNode(e.target.value);
          }}
          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 text-xs shadow-md"
        >
          <option value="">+ Role Template...</option>
          {ROLE_TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Insert Macro Subgraph"
          value=""
          onChange={(e) => {
            if (e.target.value) handleInsertMacro(e.target.value);
          }}
          className="px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-sky-300 text-xs shadow-md"
        >
          <option value="">+ Insert Macro...</option>
          {MACRO_TEMPLATES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>

        {!validation.valid && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-950/90 border border-rose-500/40 text-rose-200 text-xs max-w-xl">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="truncate">{validation.errors[0]?.message}</span>
            {validation.errors.some(
              (e) => e.code === 'MISSING_PRODUCER' || e.code === 'INVALID_REJECTION_TARGET'
            ) && (
              <button
                type="button"
                onClick={() => {
                  const missingByNode = new Map<string, Set<string>>();
                  const invalidRejNodes = new Set<string>();
                  for (const err of validation.errors) {
                    if (err.code === 'MISSING_PRODUCER' && err.nodeId) {
                      const m = err.message.match(/requires input "([^"]+)"/);
                      if (m?.[1]) {
                        if (!missingByNode.has(err.nodeId)) {
                          missingByNode.set(err.nodeId, new Set());
                        }
                        missingByNode.get(err.nodeId)!.add(m[1]);
                      }
                    }
                    if (err.code === 'INVALID_REJECTION_TARGET' && err.nodeId) {
                      invalidRejNodes.add(err.nodeId);
                    }
                  }
                  const fixedNodes = factory.nodes.map((n) => ({
                    ...n,
                    inputs: n.inputs.filter((inp) => !missingByNode.get(n.id)?.has(inp)),
                    rejectionTarget: invalidRejNodes.has(n.id) ? undefined : n.rejectionTarget,
                  }));
                  const nodeIds = new Set(fixedNodes.map((n) => n.id));
                  const fixedEdges = factory.edges.filter(
                    (e) => nodeIds.has(e.source) && nodeIds.has(e.target)
                  );
                  onUpdateFactory({ ...factory, nodes: fixedNodes, edges: fixedEdges });
                }}
                className="ml-1 px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-medium shrink-0"
              >
                Auto-Fix
              </button>
            )}
          </div>
        )}
      </div>

      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeClick={(_e, node) => onSelectNode(node.id)}
        onPaneClick={() => onSelectNode(null)}
        fitView
        colorMode="dark"
      >
        <Background color="#27272a" gap={20} />
        <Controls />
        <MiniMap
          nodeColor={(n) =>
            (n.data as FactoryNodeData | undefined)?.node?.color ?? '#6366f1'
          }
        />
      </ReactFlow>

      <div className="absolute bottom-3 left-14 z-10 hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-zinc-900/90 border border-zinc-800 text-[11px] text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-indigo-500 inline-block" />
          Forward DAG
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 border-t border-dashed border-amber-500 inline-block" />
          Rejection Loop
        </span>
        <span className="flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
          CEO Gate
        </span>
      </div>
    </div>
  );
};
