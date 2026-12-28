import type { EdgeConfig, Factory, NodeConfig } from '../types/factory';

export interface GraphValidationError {
  nodeId?: string;
  edgeId?: string;
  code: 'CYCLE' | 'ORPHAN' | 'MISSING_PRODUCER' | 'INVALID_REJECTION_TARGET' | 'EMPTY_GRAPH';
  message: string;
}

export interface GraphValidationResult {
  valid: boolean;
  errors: GraphValidationError[];
  topoOrder: string[];
}

function normalizeContract(p: string): string {
  return p.replace(/^\.\//, '').replace(/\/$/, '').trim();
}

function contractMatches(produced: string, required: string): boolean {
  const p = normalizeContract(produced);
  const r = normalizeContract(required);
  if (!p || !r) return false;
  if (p === r) return true;
  if (produced.endsWith('/') && r.startsWith(p + '/')) return true;
  if (required.endsWith('/') && p.startsWith(r + '/')) return true;
  if (p === 'source_code' && (r === 'src' || r.startsWith('src/'))) return true;
  return false;
}

export function getForwardEdges(factory: Factory): EdgeConfig[] {
  return factory.edges.filter((e) => e.kind === 'forward');
}

export function getAllRejectionEdges(factory: Factory): EdgeConfig[] {
  const explicit = factory.edges.filter((e) => e.kind === 'rejection');
  const seen = new Set(explicit.map((e) => `${e.source}->${e.target}`));
  const fromNodes: EdgeConfig[] = [];
  for (const n of factory.nodes) {
    if (n.rejectionTarget && !seen.has(`${n.id}->${n.rejectionTarget}`)) {
      fromNodes.push({
        id: `rej-${n.id}-${n.rejectionTarget}`,
        source: n.id,
        target: n.rejectionTarget,
        kind: 'rejection',
      });
    }
  }
  return [...explicit, ...fromNodes];
}

export function validateFactoryGraph(
  factory: Factory,
  initialFiles: string[] = []
): GraphValidationResult {
  const errors: GraphValidationError[] = [];
  const nodes = factory.nodes;
  if (nodes.length === 0) {
    return {
      valid: false,
      errors: [{ code: 'EMPTY_GRAPH', message: 'Factory has no Nodes.' }],
      topoOrder: [],
    };
  }

  const nodeMap = new Map<string, NodeConfig>(nodes.map((n) => [n.id, n]));
  const forwardEdges = getForwardEdges(factory).filter(
    (e) => nodeMap.has(e.source) && nodeMap.has(e.target)
  );

  // 1. Orphan check (when > 1 node, every node must participate in at least 1 forward edge)
  if (nodes.length > 1) {
    const connected = new Set<string>();
    for (const e of forwardEdges) {
      connected.add(e.source);
      connected.add(e.target);
    }
    for (const n of nodes) {
      if (!connected.has(n.id)) {
        errors.push({
          nodeId: n.id,
          code: 'ORPHAN',
          message: `Node "${n.name}" is disconnected (orphan). Connect it with a forward edge.`,
        });
      }
    }
  }

  // 2. Cycle detection & topological sort (Kahn's algorithm)
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of forwardEdges) {
    adj.get(e.source)!.push(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const topoOrder: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    topoOrder.push(cur);
    for (const next of adj.get(cur) ?? []) {
      const nd = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nd);
      if (nd === 0) queue.push(next);
    }
  }

  if (topoOrder.length !== nodes.length) {
    const inCycle = nodes.filter((n) => !topoOrder.includes(n.id));
    for (const n of inCycle) {
      errors.push({
        nodeId: n.id,
        code: 'CYCLE',
        message: `Forward cycle detected involving "${n.name}". Forward edges must form a DAG.`,
      });
    }
  }

  // Compute ancestors for each node in the forward DAG
  const ancestors = new Map<string, Set<string>>();
  for (const id of topoOrder) {
    ancestors.set(id, new Set());
  }
  for (const id of topoOrder) {
    const myAnc = ancestors.get(id)!;
    for (const next of adj.get(id) ?? []) {
      const nextAnc = ancestors.get(next);
      if (nextAnc) {
        nextAnc.add(id);
        for (const a of myAnc) nextAnc.add(a);
      }
    }
  }

  // 3. Every required input has an upstream producer (or initial file / project_idea)
  for (const n of nodes) {
    if (!topoOrder.includes(n.id)) continue;
    const myAncestors = ancestors.get(n.id) ?? new Set<string>();
    const producedUpstream = new Set<string>(['project_idea', ...initialFiles]);
    for (const ancId of myAncestors) {
      const anc = nodeMap.get(ancId);
      if (anc) {
        for (const out of anc.outputs) producedUpstream.add(out);
        for (const wp of anc.allowedWritePaths) producedUpstream.add(wp);
      }
    }

    for (const reqInput of n.inputs) {
      if (reqInput === 'project_idea' || reqInput === 'everything') continue;
      let found = false;
      for (const prod of producedUpstream) {
        if (contractMatches(prod, reqInput)) {
          found = true;
          break;
        }
      }
      if (!found) {
        errors.push({
          nodeId: n.id,
          code: 'MISSING_PRODUCER',
          message: `Node "${n.name}" requires input "${reqInput}", which has no upstream producer.`,
        });
      }
    }
  }

  // 4. Every rejection target must be strictly upstream
  const rejectionEdges = getAllRejectionEdges(factory);
  for (const rej of rejectionEdges) {
    const srcNode = nodeMap.get(rej.source);
    const tgtNode = nodeMap.get(rej.target);
    if (!srcNode || !tgtNode) {
      errors.push({
        nodeId: rej.source,
        edgeId: rej.id,
        code: 'INVALID_REJECTION_TARGET',
        message: `Rejection target "${rej.target}" does not exist.`,
      });
      continue;
    }
    const srcAncestors = ancestors.get(rej.source);
    if (srcAncestors && !srcAncestors.has(rej.target)) {
      errors.push({
        nodeId: rej.source,
        edgeId: rej.id,
        code: 'INVALID_REJECTION_TARGET',
        message: `Rejection target "${tgtNode.name}" is not upstream of "${srcNode.name}".`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    topoOrder,
  };
}
